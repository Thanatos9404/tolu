// Open a public example, go offline and use real muted audio. No microphone.
import {chromium} from 'playwright';
import {strict as assert} from 'node:assert';
import {mkdir} from 'node:fs/promises';
import {clipWords,savedVoice} from '../public/list/saved-clip.js';
import {noteWords} from '../public/list/note-words.js';
import {listKey} from '../public/lib/list.js';
import {languages} from '../public/lib/language.js';
const base=process.argv.find(s=>s.startsWith('http'))||'http://127.0.0.1:8787';
assert.ok(['http://127.0.0.1:8787','https://tolu.ringback-cloud.workers.dev'].includes(base));
const output='test-results/saved-note/';
await mkdir(output,{recursive:true});
const browser=await chromium.launch({headless:true,channel:'chrome'});
const issues=[];
let checks=0;
try{
  const c=await browser.newContext({viewport:{width:320,height:568},isMobile:true,hasTouch:true,reducedMotion:'reduce'});
  await c.route('**/*',r=>{
    const req=r.request(),url=new URL(req.url());
    if(url.origin===base&&req.method()==='GET'&&!url.pathname.startsWith('/api/'))return r.continue();
    issues.push(url.pathname);return r.abort();
  });
  const p=await c.newPage();
  p.setDefaultTimeout(8200);
  p.on('pageerror',e=>issues.push(e.message));
  const el=name=>p.locator('#'+name);
  const d=p.locator('.tolu-dialog[open]'),audio=d.locator('audio');
  const saved=()=>p.evaluate(k=>JSON.parse(sessionStorage.getItem(k)),listKey);
  const click=(name,root=d)=>root.getByRole('button',{name,exact:true}).click();
  const fits=async(width,height)=>{
    await p.setViewportSize({width,height});
    const issues=await d.evaluate(async dialog=>{
      await document.fonts.ready;
      return [dialog,...dialog.querySelectorAll('p,div,button,audio,label,span,strong,h2')]
      .filter(n=>n.clientWidth>0&&n.scrollWidth>n.clientWidth+2)
      .map(n=>[n.className,n.clientWidth,n.scrollWidth]);
    });
    assert.deepEqual(issues,[]);checks++;
  };
  const close=async()=>{
    await p.keyboard.press('Escape');
    await d.waitFor({state:'hidden'});
    await p.waitForFunction(()=>!document.querySelector('.tolu-clip audio'));
  };
  const ready=async()=>{
    await p.waitForFunction(()=>!!document.querySelector('.tolu-clip audio')?.duration);
    assert.ok(await audio.evaluate(a=>a.currentTime===0&&a.paused&&a.duration>7&&a.duration<8));
  };
  const play=async()=>audio.evaluate(async a=>{
    a.muted=true;
    await a.play();
    await new Promise(r=>a.addEventListener('timeupdate',r,{once:true}));
    a.pause();return a.currentTime;
  });
  await p.goto(base+'/list/?lang=en');
  await p.waitForFunction(()=>navigator.serviceWorker?.controller,null,{timeout:26000});
  await el('budget').fill('160');await el('budget').blur();
  const before=await saved();
  assert.equal(before.budget,16000);
  await c.setOffline(true);
  assert.deepEqual(Object.keys(clipWords).sort(),Object.keys(languages).sort());
  for(const [i,code] of Object.keys(clipWords).entries()){
    const t=clipWords[code];
    await p.goto(base+'/list/?note=voice&lang='+code);
    assert.equal(await d.locator('h2').textContent(),t.saved);
    assert.equal(await d.locator('.saved-transcript').textContent(),savedVoice.transcript);
    assert.equal(await d.locator('.saved-transcript').getAttribute('lang'),'hi');
    await ready();
    for(const [w,h] of [[320,568],[390,844],[1024,768]])await fits(w,h);
    if(i===0||code==='hi'){
      await p.setViewportSize({width:390,height:844});
      await p.screenshot({path:output+'example-'+code+'.png'});
      assert.ok(await play()>0);
    }
    const src=await audio.getAttribute('src');
    await click(t.rows);
    await d.locator('.note-rows').waitFor();
    assert.equal(await audio.getAttribute('src'),src);
    for(const [w,h] of [[320,568],[390,844],[1024,768]])await fits(w,h);
    const boxes=d.locator('.note-item');
    assert.equal(await boxes.count(),3);
    assert.deepEqual(await boxes.evaluateAll(ns=>ns.map(n=>{
      const [name,count]=n.querySelectorAll('.note-fields input');
      return {name:name.value,qty:Number(count.value)};
    })),savedVoice.items);
    await boxes.first().locator('.note-fields input').last().fill('३');
    await boxes.last().locator('.note-keep').click();
    assert.deepEqual(await saved(),before);
    if(i===0||code==='hi'){
      await p.setViewportSize({width:390,height:844});
      await p.screenshot({path:output+'items-'+code+'.png'});
      assert.ok(await play()>0);
    }
    await click(noteWords[code].add);
    await d.waitFor({state:'hidden'});
    const list=await saved();
    assert.deepEqual(list.items.map(r=>r.qty),[3,1]);
    assert.equal(list.budget,16000);
    assert.equal(list.sample,true);
    assert.ok(list.items.every(row=>row.price===null&&row.example));
    assert.ok(await el('sample').isVisible());
    assert.ok(!JSON.stringify(list).includes('blob:'));
    await el('undo').click();assert.deepEqual(await saved(),before);
    await click(t.tryClip,el('shopping-note'));
    await ready();
    await close();assert.deepEqual(await saved(),before);
  }
  // Remove only the public example from this isolated browser's disposable cache.
  await p.evaluate(async()=>{
    const name=(await caches.keys()).find(name=>name.startsWith('tolu-'));
    await (await caches.open(name)).delete('/assets/voice/shopping-hi.mp3');
  });
  await p.goto(base+'/list/?note=voice&lang=en');
  await d.getByText(clipWords.en.noClip,{exact:true}).waitFor();
  await click(clipWords.en.rows);
  await d.locator('.note-rows').waitFor();
  await close();
  assert.deepEqual(await saved(),before);
  assert.deepEqual(issues,[]);
  console.log('PASS '+checks+' offline layouts, 11 interfaces, original recording and transcript, edited quantities, skip, undo, missing audio, budget unchanged, zero model requests');
}finally{await browser.close();}
