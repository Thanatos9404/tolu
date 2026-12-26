// Real browser decoding and audio elements with intercepted server replies.
// No requests leave this machine. No microphone or clipboard access.
import {chromium} from 'playwright';
import {strict as assert} from 'node:assert';
import {mkdir} from 'node:fs/promises';
import {helpWords} from '../public/lib/help-words.js';
import {noteWords} from '../public/list/note-words.js';
import {pcmWav} from '../public/lib/media.js';
import {wav} from '../src/worker.js';
const base='http://127.0.0.1:8787';
const browser=await chromium.launch({channel:'chrome',headless:true});
const problems=[],reads=[],uploads=[];
const spoken='दो दूध, साबुन और चाय';
const out='test-results/voice-preview';
await mkdir(out,{recursive:true});
let checks=0;
function wavClip(seconds){
  const raw=Buffer.alloc(44+32000*seconds);
  raw.set(pcmWav(new Float32Array(16000),16000).slice(0,44));
  raw.writeUInt32LE(raw.length-8,4);raw.writeUInt32LE(raw.length-44,40);
  for(let i=raw.length-6400;i<raw.length;i+=2)raw.writeInt16LE(Math.round(Math.sin(i/15)*17000),i);
  return {name:'local-sample.wav',mimeType:'audio/wav',buffer:raw};
}
try{
  const context=await browser.newContext({viewport:{width:320,height:568},reducedMotion:'reduce',isMobile:true,hasTouch:true,serviceWorkers:'block'});
  const replies={
    packs:{name:'Atta',need:7000,unit:'g',budget:40000,offers:[{size:5000,price:27800},{size:2000,price:11900}]},
    bill:{items:[{name:'Whole wheat atta 5 kg',price:27800,qty:1},{name:'Atta 2 kg',price:11900,qty:2}],total:51600,fees:0,discount:0},
    list:{items:[{name:'दूध 500 मिलीलीटर',qty:2},{name:'साबुन',qty:1},{name:'चाय पत्ती 250 ग्राम',qty:1}]}
  };
  await context.route('**/*',async route=>{
    const req=route.request(),u=new URL(req.url());
    if(u.origin===base){
      if(req.method()==='GET'&&!u.pathname.startsWith('/api/'))return route.continue();
      if(req.method()==='POST'&&u.pathname==='/api/listen'){
        const body=req.postDataJSON();
        uploads.push(body);
        return route.fulfill({json:{transcript:spoken}});
      }
      if(req.method()==='POST'&&u.pathname==='/api/read'){
        const body=req.postDataJSON();reads.push(body);
        return route.fulfill({json:{draft:replies[body.kind],terms:{conditions:false,mixed:false}}});
      }
    }
    problems.push(u.pathname);return route.abort();
  });
  await context.addInitScript(()=>{
    const create=URL.createObjectURL.bind(URL),revoke=URL.revokeObjectURL.bind(URL);
    const recordings=window.recordings=new Map();
    URL.createObjectURL=b=>{
      const u=create(b);recordings.set(u,b);return u;
    };
    URL.revokeObjectURL=u=>{recordings.delete(u);revoke(u);};
  });
  const p=await context.newPage();
  p.setDefaultTimeout(9500);
  p.on('pageerror',error=>problems.push(error.message));
  const d=p.locator('.tolu-dialog[open]'),sound=d.locator('audio');
  const btn=(name,root=d)=>root.getByRole('button',{name,exact:true});
  const current=()=>sound.getAttribute('src');
  const click=async name=>btn(name).click();
  async function close(){
    await p.keyboard.press('Escape');
    await d.waitFor({state:'hidden'});
    await p.waitForFunction(()=>!window.recordings.size);
    assert.equal(await p.locator('.tolu-clip audio').count(),0);
    assert.equal(await p.evaluate(()=>JSON.stringify([localStorage,sessionStorage]).includes('blob:')),false);
  }
  async function checkPlayback(src){
    assert.equal(await current(),src);
    await sound.evaluate(async el=>{
      el.muted=true;el.currentTime=0;await el.play();
      await new Promise(resolve=>el.addEventListener('timeupdate',resolve,{once:true}));
      el.pause();
    });
    assert.ok(await sound.evaluate(el=>el.duration>=1&&el.duration<=20&&el.currentTime>0));
    assert.equal(await d.evaluate(n=>n.scrollWidth<=n.clientWidth+1),true);
    checks++;
  }
  for(const [kind,lang] of [['packs','hi'],['bill','te'],['list','en']]){
    const t=helpWords(lang),notes=noteWords[lang];
    const open=()=>btn(kind==='list'?notes.speak:t.speak,p.locator(kind==='list'?'#shopping-note':'#assist')).click();
    await p.goto(base+'/'+kind+'/?lang='+lang);
    await open();
    const before=uploads.length;
    await click(kind==='bill'?t.billDemo:t.noteDemo);
    await btn(t.transcribe).waitFor();
    const src=await current();
    await checkPlayback(src);
    const base64=await p.evaluate(async url=>{
      const b=window.recordings.get(url);
      const bytes=new Uint8Array(await b.arrayBuffer());
      let s='';
      for(let i=0;i<bytes.length;i+=4096)s+=String.fromCharCode(...bytes.subarray(i,i+4096));
      return btoa(s);
    },src);
    assert.equal(uploads.length,before);
    await click(t.transcribe);
    await d.locator('textarea').waitFor();
    assert.equal(await d.locator('textarea').inputValue(),spoken);
    assert.equal(uploads.length,before+1);
    assert.equal(uploads.at(-1).data,base64);
    assert.equal(uploads.at(-1).kind,kind);
    assert.equal(uploads.at(-1).lang,kind==='bill'?'en':'hi');
    wav(Buffer.from(base64,'base64'));
    await checkPlayback(src);
    await d.locator('textarea').fill(spoken+' पत्ती');
    await click(kind==='list'?notes.online:kind==='packs'?t.readPrices:t.readBill);
    await d.locator(kind==='list'?'.note-rows':'.tolu-preview').waitFor();
    assert.deepEqual(reads.at(-1),{kind,text:spoken+' पत्ती'});
    await context.setOffline(true);
    await checkPlayback(src);
    await p.screenshot({path:out+'/'+kind+'.png'});
    await click(kind==='list'?notes.edit:t.back);
    assert.equal(await d.locator('textarea').inputValue(),spoken+' पत्ती');
    await checkPlayback(src);
    assert.equal(uploads.length,before+1);
    assert.ok(!await p.evaluate(text=>JSON.stringify(sessionStorage).includes(text),spoken));
    await close();
    await context.setOffline(false);
    await open();await click(kind==='bill'?t.billDemo:t.noteDemo);
    await click(t.again);
    assert.equal(await p.evaluate(()=>window.recordings.size),0);
    await close();
  }
  await p.goto(base+'/packs/?lang=en');
  const t=helpWords('en');
  await btn(t.speak,p.locator('#assist')).click();
  const file=d.locator('input[type=file]');
  const cases=[[wavClip(.5),t.err_audio],[wavClip(20.5),t.err_length],
    [{name:'bad.wav',mimeType:'audio/wav',buffer:Buffer.from('bad audio')},t.err_audio],
    [{name:'large.wav',mimeType:'audio/wav',buffer:Buffer.alloc(5000001)},t.clipSize]];
  for(const [clip,error] of cases){
    await file.setInputFiles(clip);
    await d.getByText(error,{exact:true}).waitFor();
    assert.equal(await sound.count(),0);
    assert.equal(await btn(t.transcribe).count(),0);
  }
  for(const seconds of [1,20]){
    await file.setInputFiles(wavClip(seconds));
    await btn(t.transcribe).waitFor();
    await p.waitForFunction(()=>!!document.querySelector('.tolu-clip audio')?.duration);
    assert.equal(await sound.evaluate(n=>n.duration),seconds);
    await click(t.again);
  }
  await close();
  assert.equal(uploads.length,3);assert.equal(reads.length,3);
  assert.deepEqual(problems,[]);
  console.log('PASS '+checks+' real muted playback checks, byte-identical preview and upload, draft edits, offline Back, close, restart, 1–20 s, 4 rejected clips, 6 mock requests');
}finally{await browser.close();}
