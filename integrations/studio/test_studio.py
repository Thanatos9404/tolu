"""Offline checks with synthetic API responses. Never uses keys or the network."""
import json
from pathlib import Path
import re
from tempfile import TemporaryDirectory
import unittest
import dub

class Local:
    def __init__(self,clone=False):
        self.requests=[]
        self.clone=clone
        self.progress=0
    def api(self,method,path,data=None):
        self.requests.append((method,path))
        if not path:
            assert data['voice_cloning'] is False and data['num_speakers']==1
            return {'job_id':'demo_1','upload_url':'not-a-request','voice_cloning':self.clone}
        if path.endswith('/start'):return {'job_id':'demo_1','status':'processing'}
        if path.endswith('/live-status'):
            self.progress+=1
            return {'status':'completed' if self.progress>1 else 'in_progress'}
        if path.endswith('/export-status'):
            return {'exports':[
                {'target_language':'hi-IN','export_type':'audio','status':'completed','is_stale':True,'download_url':'stale'},
                {'target_language':'ta-IN','export_type':'audio','status':'completed','download_url':'wronglang'},
                {'target_language':'hi-IN','export_type':'audio','status':'completed','download_url':'audio'},
                {'target_language':'hi-IN','export_type':'srt','status':'completed','download_url':'srt'}]}
        raise AssertionError(path)
    def upload(self,url):
        self.requests.append(('upload',url))
    def download(self,url,kind):
        self.requests.append(('download',url,kind))

class TestStudio(unittest.TestCase):
    def setUp(self):
        self.temp=TemporaryDirectory(dir=dub.BASE)
        self.old=dub.STATE
        dub.STATE=Path(self.temp.name)/'state.json'
    def tearDown(self):
        dub.STATE=self.old
        self.temp.cleanup()
    def test_preflight(self):
        dub.preflight()
    def test_no_clone(self):
        for value in [True,None,0,'false']:
            s=Local(value)
            dub.STATE.unlink(missing_ok=True)
            with self.assertRaises(dub.Stop): dub.create(s)
            self.assertEqual(s.requests,[('POST','')])
    def test_no_replay(self):
        s=Local()
        job=dub.create(s)
        with self.assertRaises(FileExistsError): dub.create(s)
        self.assertEqual(s.requests.count(('POST','')),1)
        self.assertEqual(s.requests.count(('POST','/demo_1/start')),1)
        self.assertEqual(json.loads(dub.STATE.read_text()),{'phase':'started','job':job})
        dub.monitor(s,job,lambda _:None)
        self.assertEqual([e for e in s.requests if e[0]=='download'],
                         [('download','audio','audio'),('download','srt','srt')])
    def test_storage_links(self):
        for url in ['http://api.sarvam.ai/dubbing/media?q=1','https://invalid.example/export?q=1','https://api.sarvam.ai/dubbing/media']:
            with self.assertRaises(dub.Stop): dub.signed_address(url)
        address='https://api.sarvam.ai/dubbing/media?sig=example'
        self.assertEqual(dub.signed_address(address),address)
    def test_captions(self):
        en=(dub.BASE.parent.parent/'public/assets/launch.vtt').read_text(encoding='utf-8')
        hi=(dub.BASE.parent.parent/'public/assets/launch-hi.vtt').read_text(encoding='utf-8')
        srt=(dub.BASE/'hi.srt').read_text(encoding='utf-8').replace(',','.')
        times=lambda s:re.findall(r'\d+:\d+:\d+\.\d{3} --> \d+:\d+:\d+\.\d{3}',s)
        self.assertEqual(times(en),times(hi))
        self.assertEqual(times(en),times(srt))
        self.assertEqual(len(times(hi)),16)
        self.assertEqual(re.findall(r'₹\d+',en),re.findall(r'₹\d+',hi))
        self.assertLessEqual(max(map(len,hi.splitlines())),39)

if __name__=='__main__': unittest.main()
