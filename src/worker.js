import { extract, transcribe, flagTerms, question, readBill, synthesize, ServiceError, inputs, questions } from './sarvam.js';
import { sentence } from './speech.js';
import { listIssue } from './note.js';
import { dayOf } from './quota.js';
import { handleMcp } from './mcp.js';
import { films, serveFilm } from './film.js';
export { Quota } from './quota.js';

const MAX_BYTES=1_500_000;
const fail=(code='invalid',status=400)=>{throw new ServiceError(code,status)};
const json=(body,status=200,more={})=>Response.json(body,{status,headers:{
  'cache-control':'no-store','x-content-type-options':'nosniff',
  'cross-origin-resource-policy':'same-origin',...more
}});
async function payload(r,limit) {
  const length=r.headers.get('Content-Length');
  if(!length || !/^\d+$/.test(length) || Number(length)>limit || r.headers.has('Content-Encoding'))fail('too_large',413);
  if(r.headers.get('Content-Type')?.split(';')[0] !=='application/json')fail('format',415);
  let d;
  try { d=await r.json(); }catch { fail(); }
  if(!d || typeof d!=='object' || Array.isArray(d))fail();
  return d;
}

export function wav(b) {
  // Accept one canonical mono, 16 kHz, 16-bit PCM stream of 1 to 20 seconds.
  if(b.length<32000+44||b.length>640000+44)fail('audio');
  const v=new DataView(b.buffer,b.byteOffset,b.byteLength);
  const u=i=>v.getUint32(i,true),s=i=>v.getUint16(i,true);
  if(u(0)!==0x46464952||u(4)!==b.length-8||u(8)!==0x45564157||u(12)!==0x20746d66||
    u(16)!==16||s(20)!==1||s(22)!==1||u(24)!==16000||u(28)!==32000||s(32)!==2||
    s(34)!==16||u(36)!==0x61746164||u(40)!==b.length-44||b.length%2!==0)fail('audio');
  return b;
}
export function jpeg(b) {
  if(b.length<160||b.length>1050000||b[0]!==255||b[1]!==216||b.at(-2)!==255||b.at(-1)!==217)fail('photo');
  // Browsers recode photos as a single frame, discarding EXIF and location.
  const word=i=>b[i]*256+b[i+1];
  for(let i=2;i<b.length-9;){
    if(b[i]!==255||word(i+2)<2)break;
    const marker=b[i+1];
    if(marker===192||marker===194) {
      const w=word(i+7),h=word(i+5);
      if(w>=50&&h>=50&&w<=1600&&h<=1600&&w*h<=2560000)return b;
      break;
    }
    if(marker===218||marker===225)break;
    i+=2+word(i+2);
  }
  fail('photo');
}
function binary(s) {
  if(typeof s!=='string'||s.length>1400000)fail('too_large',413);
  try {return Uint8Array.from(atob(s),c=>c.charCodeAt(0));} catch{fail('format');}
}
export function plan(route,d) {
  if(d.kind==='list') {
    if(route==='read'){
      if(Object.keys(d).some(k=>!['kind','text'].includes(k)))fail();
      const issue=listIssue(d.text);
      if(issue)fail(issue,issue==='too_large'?413:400);
      return {action:'text',text:d.text.trim()};
    }
    if(route!=='listen'||Object.keys(d).some(k=>!['kind','lang','data'].includes(k)))fail();
  }
  if(route==='speak') return {action:'speak',text:sentence(d)};
  if(route==='ask') {
    if(!Object.hasOwn(questions,d.id)||typeof d.id!=='string'||!inputs.includes(d.lang))fail();
    return {action:'ask'};
  }
  if(!['packs','bill','list'].includes(d.kind))fail();
  if(route==='photo'){
    const bytes=jpeg(binary(d.data));
    return {action:d.kind==='packs'?'shelf':'bill',bytes};
  }
  if(route==='listen'){
    if(d.lang!=='auto'&&!inputs.includes(d.lang))fail();
    return {action:'voice',bytes:wav(binary(d.data))};
  }
  if(route==='read'){
    if(typeof d.text!=='string'||!d.text.trim()||d.text.length>950||!/[0-9\p{N}\p{L}]/u.test(d.text))fail();
    return {action:'text',text:d.text.trim()};
  }
  fail('missing',404);
}

async function call(key,d,p) {
  switch(p.action) {
    case 'voice': {
      const transcript=await transcribe(key,d.kind,p.bytes,d.lang);
      if(!transcript)fail('silence',422);
      return {transcript};
    }
    case 'text':{
      if(d.kind==='list')return {draft:await extract(key,'list',p.text)};
      const [draft,terms]=await Promise.all([extract(key,d.kind,p.text),d.kind==='packs'?
        flagTerms(key,p.text).catch(()=>({unchecked:true})):null]);
      return {draft,terms};
    }
    case 'shelf':return {draft:await extract(key,'packs','',d.data)};
    case 'bill':return {draft:await readBill(key,p.bytes)};
    case 'ask':return {translation:await question(key,d.id,d.lang)};
    case 'speak':return {audio:await synthesize(key,p.text,d.lang),caption:p.text};
    default:fail();
  }
}
async function metered(r,env,ctx,action,run) {
  const url=new URL(r.url);
  const local=['localhost','127.0.0.1'].includes(url.hostname);
  const ip=r.headers.get('cf-connecting-ip')||(local?'local':null);
  if(!ip||!env.QUOTA||(!local&&!env.METER_SALT))fail('unavailable',503);
  const namespace=env.QUOTA, stub=namespace.get(namespace.idFromName('tolu-quota-v1'));
  const digest=await crypto.subtle.digest('SHA-256',new TextEncoder().encode([env.METER_SALT||'local',dayOf(Date.now()),ip].join('|')));
  const id=Array.from(new Uint8Array(digest).slice(0,16),b=>b.toString(16).padStart(2,'0')).join('');
  const ticket=crypto.randomUUID();
  const meter=(command,cooldown=0)=>stub.fetch('https://meter.local/',{method:'POST',body:JSON.stringify({id,action:command,ticket,cooldown})});
  const reservation=await meter(action);
  if(!reservation.ok)fail('unavailable',503);
  const {retry}=await reservation.json();
  if(!Number.isFinite(retry)||retry<0)fail('unavailable',503);
  if(retry)return json({error:retry>75?'daily':'busy',retry},429,{'Retry-After':String(retry)});
  let cooldown=0;
  try {return await run();} catch(error) {
    if(error instanceof ServiceError)cooldown=error.cooldown;
    throw error;
  } finally {
    if(action!=='mcp'){
      const release=meter('done',cooldown).then(r=>r.body?.cancel()).catch(()=>{});
      if(cooldown)await release;else ctx.waitUntil(release);
    }
  }
}
export async function serve(r,env,ctx){
  const url=new URL(r.url), path=url.pathname;
  if(path==='/mcp')return metered(r,env,ctx,'mcp',()=>handleMcp(r));
  if(Object.hasOwn(films,path))return serveFilm(r,env.ASSETS,path);
  if(!path.startsWith('/api/'))return env.ASSETS.fetch(r);
  const local=['localhost','127.0.0.1'].includes(url.hostname);
  const available=!!env.SARVAM_API_KEY && !!env.QUOTA && (local || (!!env.METER_SALT && url.origin===env.PUBLIC_ORIGIN)) && Date.now()<Date.parse(env.ASSIST_UNTIL);
  if(path==='/api/status'&&r.method==='GET')return json({ready:available});
  if(r.method!=='POST')fail('method',405);
  const route=path.slice(5);
  if(!['listen','read','photo','ask','speak'].includes(route))fail('missing',404);
  if((!local&&url.origin!==env.PUBLIC_ORIGIN)||r.headers.get('Origin')!==url.origin||
    (r.headers.has('Sec-Fetch-Site')&&r.headers.get('Sec-Fetch-Site')!=='same-origin')||
    r.headers.get('X-Tolu')!=='1')fail('origin',403);
  if(!available)fail('unavailable',503);
  const d=await payload(r,['listen','photo'].includes(route)?MAX_BYTES:6000);
  const p=plan(route,d);
  return metered(r,env,ctx,p.action,async()=>json(await call(env.SARVAM_API_KEY,d,p)));
}
export default {async fetch(r,env,ctx) {
  try{return await serve(r,env,ctx);}
  catch(e) {
    if(e instanceof ServiceError)return json({error:e.message},e.status,e.status===429?{'Retry-After':String(e.cooldown||60)}:{});
    return json({error:'unavailable'},503);
  }
}};

