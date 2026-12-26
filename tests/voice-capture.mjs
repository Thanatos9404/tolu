// Use Chrome's actual media recorder with a Web Audio oscillator as the input.
// The microphone permission is denied. Audio is never connected to speakers.
import {chromium} from 'playwright';
import {strict as assert} from 'node:assert';
import {helpWords} from '../public/lib/help-words.js';
import {wav} from '../src/worker.js';

const browser=await chromium.launch({channel:'chrome',headless:true}),failures=[],clips=[];
const host='http://127.0.0.1:8787';
try{
  const c=await browser.newContext({serviceWorkers:'block',viewport:{width:320,height:568},permissions:[]});
  await c.addInitScript(()=>{
    window.tone={streams:[],pending:false};
    Object.defineProperty(navigator.mediaDevices,'getUserMedia',{value:async()=>{
      const ctx=new AudioContext();
      const destination=ctx.createMediaStreamDestination();
      const tone=ctx.createOscillator();
      tone.frequency.value=287;
      tone.connect(destination);tone.start();await ctx.resume();
      window.tone.streams.push({ctx,track:destination.stream.getAudioTracks()[0]});
      if(window.tone.pending)await new Promise(resolve=>{window.tone.release=resolve;});
      return destination.stream;
    }});
  });
  await c.route('**/*',r=>{
    const req=r.request(),u=new URL(req.url());
    if(u.origin===host){
      if(req.method()==='GET'&&!u.pathname.startsWith('/api/'))return r.continue();
      if(req.method()==='POST'&&u.pathname==='/api/listen'){
        const bytes=wav(Buffer.from(req.postDataJSON().data,'base64'));
        clips.push(bytes);return r.fulfill({json:{transcript:'test tone'}});
      }
    }
    failures.push(u.pathname);return r.abort();
  });
  const p=await c.newPage();
  p.setDefaultTimeout(7500);
  p.on('pageerror',e=>failures.push(e.message));
  const t=helpWords('en');
  const d=p.locator('dialog[open]'),sound=d.locator('audio');
  const press=(name,root=d)=>root.getByRole('button',{name,exact:true}).click();
  const begin=async()=>{
    await press(t.speak,p.locator('#assist'));
    await press(t.record);
  };
  const done=async()=>{
    await p.waitForFunction(()=>window.tone.streams.every(({track})=>track.readyState==='ended'));
    await p.evaluate(async()=>{
      for(const {ctx} of window.tone.streams)if(ctx.state!=='closed')await ctx.close();
    });
  };
  const close=async()=>{
    await p.keyboard.press('Escape');
    await d.waitFor({state:'hidden'});
    await p.waitForFunction(()=>!document.querySelector('.tolu-clip audio'));
  };
  await p.goto(host+'/packs/?new=1&lang=en');
  await begin();
  await d.locator('.tolu-recording').waitFor();
  await close();await done();
  await p.evaluate(()=>window.tone.pending=true);
  await begin();await p.waitForFunction(()=>!!window.tone.release);
  await close();
  await p.evaluate(()=>{window.tone.release();window.tone.pending=false;});
  await done();
  await begin();await d.locator('.tolu-recording').waitFor();
  await p.waitForFunction(()=>document.querySelector('.tolu-recording').textContent.includes('18s'));
  await d.locator('.tolu-recording').click();
  await sound.waitFor();await done();
  await p.waitForFunction(()=>!!document.querySelector('.tolu-clip audio')?.duration);
  const preview=await sound.evaluate(a=>a.duration);
  assert.ok(preview>=1&&preview<5,preview);
  assert.equal(clips.length,0);
  await press(t.transcribe);
  await d.locator('textarea').waitFor();
  assert.equal(clips.length,1);
  assert.equal(preview,(clips[0].length-44)/32000);
  assert.ok(clips[0].slice(45).some(v=>v!==0));
  await close();
  await begin();
  await sound.waitFor({timeout:30000});
  await done();
  await p.waitForFunction(()=>!!document.querySelector('.tolu-clip audio')?.duration);
  const length=await sound.evaluate(a=>a.duration);
  assert.ok(length>=18&&length<=20,length);
  await close();assert.equal(clips.length,1);
  assert.deepEqual(failures,[]);
  console.log('PASS real MediaRecorder on a local test tone, cancel and delayed access, manual stop '+preview+' s, auto-stop '+length+' s, no real microphone or paid call');
}finally{await browser.close();}
