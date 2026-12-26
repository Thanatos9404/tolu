"""Optional one-shot Hindi dub for Tolu's own synthetic 36 s narration.
Run with no arguments to inspect an offline plan. --start bills one job.
--resume polls/downloads the existing job only. Never call from a web client.
"""
from __future__ import annotations
import argparse
import json
import os
from pathlib import Path
import re
import sys
import time
from urllib.parse import urlsplit
import wave

BASE=Path(__file__).resolve().parent
SRC=BASE/'narration.wav'
STATE=BASE/'dub-active.local.json'
OUT=BASE/'download'
JOB_ROOT='https://api.sarvam.ai/dubbing/jobs'
SETTINGS={
    'src_lang':'en-IN', 'target_langs':['hi-IN'],
    'export_options':['audio','srt'], 'num_speakers':1,
    'voice_cloning':False, 'voice_id':'ishita', 'pace_preset':'normal',
    'register':'modern-colloquial', 'editor_flow':False,
    'job_name':'Tolu Hindi - 36 second checkout example'
}
class Stop(Exception): pass

def preflight():
    with wave.open(str(SRC),'rb') as source:
        seconds=source.getnframes()/source.getframerate()
        if source.getnchannels() not in (1,2) or source.getframerate() not in (24000,48000) or seconds!=36:
            raise Stop('Use the unmodified 36 second synthetic voice stem.')
    if (SETTINGS.get('num_speakers')!=1 or SETTINGS.get('voice_cloning') is not False
        or SETTINGS.get('voice_id')!='ishita' or SETTINGS.get('editor_flow') is not False
        or SETTINGS.get('target_langs')!=['hi-IN']):
        raise Stop('Single-speaker, preset-only, Hindi-only configuration required.')
    print('36 second voice stem. 1 Hindi output. Preset Ishita. ~INR 24 at PAYG before tax.')

def signed_address(address):
    parsed=urlsplit(address)
    host=parsed.hostname or ''
    allowed=bool(re.fullmatch(
        r'(?:[a-z0-9-]+\.)+(?:sarvam\.ai|blob\.core\.windows\.net|blob\.storage\.azure\.net|r2\.cloudflarestorage\.com)|'
        r'(?:[a-z0-9.-]+\.)?storage\.googleapis\.com|'
        r'(?:[a-z0-9.-]+\.)?s3(?:[.-][a-z0-9-]+)?\.amazonaws\.com',host))
    if (not allowed or parsed.scheme!='https' or parsed.username or parsed.password
        or parsed.port not in (443,None) or not parsed.query or parsed.fragment):
        raise Stop('Unrecognized signed media location or format. Check the current Sarvam documentation.')
    return address

def parse_id(value):
    if not re.fullmatch(r'[A-Za-z0-9_-]{4,128}',str(value or '')):
        raise Stop('Missing or invalid job identifier.')
    return value

class Studio:
    def __init__(self,api_key):
        # Imported only when the operator deliberately starts/resumes one job.
        import requests
        self.client=requests.Session()
        self.client.trust_env=False
        self.key=api_key

    def request(self,method,url,**opts):
        try:
            r=self.client.request(method,url,allow_redirects=False,timeout=(12,65),**opts)
        except Exception:
            raise Stop('Network error. Check the existing job before any retry.') from None
        if r.status_code//100!=2:
            status=r.status_code
            r.close()
            raise Stop('HTTP '+str(status)+'. Stopped without retries. Check access, quota and current project status.')
        return r

    def api(self,method,relpath,body=None):
        if relpath and not re.fullmatch(r'/[A-Za-z0-9_-]{4,128}/(start|live-status|export-status)',relpath):
            raise Stop('Unknown API route.')
        options={'json':body} if body is not None else {}
        with self.request(method,JOB_ROOT+relpath,headers={'api-subscription-key':self.key},**options) as response:
            obj=response.json()
        if not isinstance(obj.get('data'),dict) or obj.get('status') not in ('success',None):
            raise Stop('Studio did not confirm the request.')
        return obj['data']

    def upload(self,address):
        # Signed uploads never carry the account API key.
        with SRC.open('rb') as src:
            with self.request('PUT',signed_address(address),data=src,
                              headers={'Content-Type':'audio/wav','x-ms-blob-type':'BlockBlob'}):
                pass

    def download(self,address,kind):
        if kind not in ('audio','srt'): raise Stop('Unexpected output type.')
        cap=32_000_000 if kind=='audio' else 150_000
        with self.request('GET',signed_address(address),stream=True) as response:
            data=bytearray()
            for block in response.iter_content(65536):
                data.extend(block)
                if len(data)>cap: raise Stop('Output too large. Review in Studio.')
        if kind=='audio':
            if data[:4]!=b'RIFF' or data[8:12]!=b'WAVE':
                raise Stop('Expected a WAV download.')
            name='studio-hi.wav'
        else:
            if '-->' not in data.decode('utf-8-sig'): raise Stop('Expected a UTF-8 SRT.')
            name='studio-hi.srt'
        OUT.mkdir(exist_ok=True)
        (OUT/name).write_bytes(data)
        print('Downloaded',name,'for review.')

def create(studio):
    # An exclusive slot prevents accidental repeated starts and duplicate charges.
    with STATE.open('x',encoding='utf-8') as f:
        json.dump({'phase':'creating'},f)
    data=studio.api('POST','',SETTINGS)
    job=parse_id(data.get('job_id'))
    STATE.write_text(json.dumps({'phase':'created','job':job}),encoding='utf-8')
    if data.get('voice_cloning') is not False or data.get('processing_started') is True:
        raise Stop('Preset-only mode was not confirmed. No media was uploaded.')
    studio.upload(data['upload_url'])
    info=studio.api('POST','/'+job+'/start')
    if info.get('job_id',job)!=job: raise Stop('Studio reported a different job.')
    STATE.write_text(json.dumps({'phase':'started','job':job}),encoding='utf-8')
    return job

def monitor(studio,job,sleep=time.sleep):
    prefix='/'+parse_id(job)+'/'
    for _ in range(40):
        sleep(12)
        live=studio.api('GET',prefix+'live-status')
        stage=live.get('status')
        if stage=='completed': break
        if stage in ('failed','cancelled','canceled','error','rejected'):
            raise Stop('Studio could not complete the job. Inspect its status in the account.')
    else: raise Stop('Still running. Use --resume to check this same job later.')
    received=set()
    for _ in range(15):
        exports=studio.api('GET',prefix+'export-status').get('exports',[])
        for item in exports:
            kind=item.get('export_type')
            if item.get('target_language')!='hi-IN' or kind not in ('audio','srt') or kind in received: continue
            if item.get('status')=='failed': raise Stop('A requested export failed.')
            if item.get('status')=='completed' and item.get('download_url') and not item.get('is_stale'):
                studio.download(item['download_url'],kind)
                received.add(kind)
        if received=={'audio','srt'}:
            print('Review Hindi names, prices and timing before mixing or publishing.')
            return
        sleep(10)
    raise Stop('Output is not ready. Use --resume to check this same job later.')

def main():
    parser=argparse.ArgumentParser(description=__doc__)
    group=parser.add_mutually_exclusive_group()
    group.add_argument('--start',action='store_true')
    group.add_argument('--resume',action='store_true')
    opts=parser.parse_args()
    preflight()
    if not opts.start and not opts.resume:
        print('Plan only. No credentials read, network requests or job created.')
        return
    if opts.start and STATE.exists(): raise Stop('A job slot already exists. Inspect it. No new job created.')
    if opts.resume and not STATE.exists(): raise Stop('No staged job exists.')
    key=os.getenv('SARVAM_API_KEY')
    if not key: raise Stop('Provide SARVAM_API_KEY in the environment only.')
    studio=Studio(key)
    if opts.start: job=create(studio)
    else:
        data=json.loads(STATE.read_text(encoding='utf-8'))
        if data.get('phase')!='started': raise Stop('The job was not confirmed as started. Review its account status.')
        job=parse_id(data['job'])
    monitor(studio,job)

if __name__=='__main__':
    try: main()
    except Stop as e:
        print(str(e),file=sys.stderr)
        sys.exit(1)
    except Exception as e:
        # Raw transport exceptions can contain signed media URLs.
        print('Stopped safely ('+type(e).__name__+'). Check existing job before retrying.',file=sys.stderr)
        sys.exit(1)
