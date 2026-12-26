// Numeric list and speech-review rehearsal. Network access is restricted to
// static assets and two fixed mocks. No live model or API key is involved.
import {chromium} from 'playwright';
import assert from 'node:assert/strict';
import {mkdir} from 'node:fs/promises';
import {noteWords} from '../public/list/note-words.js';
import {helpWords} from '../public/lib/help-words.js';
import {splitNote} from '../public/lib/note-list.js';
import {listText} from '../public/lib/list.js';
import {listWords} from '../public/list/words.js';
const base=process.argv[2]||'http://127.0.0.1:8787',out='test-results/note';
assert.ok(['http://127.0.0.1:8787','https://tolu.ringback-cloud.workers.dev'].includes(base));
await mkdir(out,{recursive:true});
const browser=await chromium.launch({channel:'chrome',headless:true});
const ctx=await browser.newContext({viewport:{width:320,height:650},deviceScaleFactor:1,isMobile:true,hasTouch:true,reducedMotion:'reduce',serviceWorkers:'block'});
let lang='en',mock=false;
const calls=[], errors=[],blocked=[],transcript='दूध के दो पैकेट 500 मिली, साबुन और 250 ग्राम चाय।';
await ctx.route('**/*',async route=>{
  const r=route.request(),u=new URL(r.url());
  if(u.origin===base&&r.method()==='GET'&&!u.pathname.startsWith('/api/'))return route.continue();
  if(mock&&u.origin===base&&r.method()==='POST'){
    const d=r.postDataJSON();
    assert.equal(d.kind,'list');
    assert.equal(r.headers()['x-tolu'],'1');
    calls.push(u.pathname);
    if(u.pathname==='/api/listen') {
      assert.equal(d.lang,'hi');assert.ok(d.data.length>60000);
      return route.fulfill({json:{transcript}});
    }
    if(u.pathname==='/api/read'){
      assert.equal(d.text,transcript);
      return route.fulfill({json:{draft:{items:splitNote(noteWords.hi.example)}}});
    }
  }
  blocked.push(u.pathname);return route.abort();
});
const p=await ctx.newPage();
p.on('pageerror',e=>errors.push(e.message));p.setDefaultTimeout(5500);
const id=name=>p.locator('#'+name), dialog=p.locator('dialog.tolu-dialog');
const click=(name,scope=dialog)=>scope.getByRole('button',{name,exact:true}).click();
const data=()=>p.evaluate(()=>JSON.parse(sessionStorage.getItem('tolu.list.v1')));
const take=(name)=>p.screenshot({path:out+'/'+name+'.png',animations:'disabled'});
const entry=dialog.locator('textarea'),boxes=dialog.locator('.note-item');
let layouts=0;
async function fit() {
  const spill=await p.evaluate(()=>[document.documentElement,...document.querySelectorAll('#shopping-note button,.tolu-dialog,.tolu-pane,.tolu-pane p,.tolu-pane label,.tolu-pane button,.tolu-head,.note-rows,.note-item,.note-fields,.note-cloud,.tolu-disclosure')].filter(n=>n.clientWidth>0&&n.scrollWidth>n.clientWidth+2).map(n=>[n.className,n.scrollWidth-n.clientWidth]));
  assert.deepEqual(spill,[],lang+' '+JSON.stringify(spill));layouts++;
}
try{
  for (lang of Object.keys(noteWords)){
    const t=noteWords[lang],h=helpWords(lang);
    await ctx.setOffline(false);await p.goto(base+'/list/?lang='+lang);
    await id('budget').fill('160');
    await id('budget').blur();
    await fit();
    await click(t.paste,id('shopping-note'));await fit();
    await click(h.sample);
    assert.equal(await entry.inputValue(),t.example);
    await ctx.setOffline(true);
    await dialog.locator('.note-cloud').waitFor({state:'hidden'});
    await click(t.local);await fit();
    if(['en','hi','ta'].includes(lang))await take(lang+'-rows');
    assert.equal(await boxes.count(),3);assert.equal((await data()).items.length,0);
    await click(t.edit);assert.equal(await entry.inputValue(),t.example);
    assert.equal(await dialog.locator('.note-entry-actions').isVisible(),false);
    await entry.fill(t.example+'!');
    assert.equal(await dialog.locator('.note-entry-actions').isVisible(),true);
    await entry.fill(t.example);
    await click(t.review);
    await click(t.more);assert.equal(await boxes.count(),4);
    await click(t.add);assert.equal(await dialog.locator('.tolu-message').textContent(),t.invalid);
    await click(t.remove,boxes.last());await fit();
    await click(t.add);
    const list=await data();
    assert.equal(list.budget,16000);assert.deepEqual(list.items.map(x=>x.qty),[2,1,1]);
    assert.ok(list.items.every(x=>x.price===null&&!x.checked));
    await id('undo').click();
    assert.equal((await data()).items.length,0);assert.equal((await data()).budget,16000);
    await click(t.paste,id('shopping-note'));
    await click(h.sample);await click(t.local);await click(t.add);
    await click(t.paste,id('shopping-note'));
    await click(h.sample);await click(t.local);
    assert.equal(await boxes.locator('.note-duplicate:visible').count(),3);
    assert.equal(await boxes.locator('input:checked').count(),0);
    await click(t.add);assert.equal(await dialog.locator('.tolu-message').textContent(),t.choose);
    await boxes.first().locator('.note-keep').click();
    await click(t.add);assert.equal((await data()).items.length,4);
    await id('undo').click();
    for (const [index,price] of [[0,31],[1,34],[2,64]]){
      await p.locator('#groceries input').nth(index).click();
      await id('price').fill(String(price));await id('save').click();
      if(index===1){assert.match(await id('cap').innerText(),/64/);await fit();}
    }
    assert.equal(await id('grand').innerText(),'₹160');
    assert.ok((await data()).items.every(x=>x.checked));
    await id('clear').click();
  }
  lang='en';
  await ctx.setOffline(false);
  await p.goto(base+'/list/?lang=en&note=1');
  const t=noteWords.en,h=helpWords('en');
  await entry.waitFor();
  assert.ok(!p.url().includes('note='));
  assert.equal(await entry.inputValue(),'');
  const copied=listText({budget:14000,sample:false,items:[
    {name:'Milk 500 ml',qty:2,checked:true,price:3100},
    {name:'Soap',qty:1,checked:false,price:3400},
    {name:'Tea 250 g',qty:1,checked:false,price:null}
  ]},listWords('hi'));
  await entry.fill(copied);await click(t.online);
  assert.equal(await dialog.locator('.tolu-message').textContent(),t.localShare);
  await click(t.local);await fit();
  assert.equal(await boxes.count(),3);
  assert.equal(await boxes.first().locator('.note-duplicate').innerText(),t.completed);
  assert.equal(await boxes.first().locator('.note-keep input').isChecked(),false);
  await boxes.last().locator('.note-fields input').last().fill('२');
  await click(t.edit);assert.equal(await entry.inputValue(),copied);
  await click(t.review);
  assert.equal(await boxes.last().locator('.note-fields input').last().inputValue(),'२');
  await click(t.add);
  assert.deepEqual((await data()).items.map(x=>[x.name,x.qty,x.price]),[['Soap',1,null],['Tea 250 g',2,null]]);
  assert.equal((await data()).budget,null);
  await id('clear').click();await click(t.paste,id('shopping-note'));
  for(const [text,msg] of [['https://example.test',t.private],['a'.repeat(951),t.limit],['',t.empty]]){
    await entry.fill(text);await click(t.online);
    assert.equal(await dialog.locator('.tolu-message').textContent(),msg);
    await fit();
  }
  assert.deepEqual(calls,[]);
  await p.keyboard.press('Escape');mock=true;
  await click(t.speak,id('shopping-note'));await fit();
  await click(h.noteDemo);await fit();await click(h.transcribe);
  await entry.waitFor();
  assert.equal(await entry.inputValue(),transcript);
  await fit();assert.deepEqual(calls,['/api/listen']);
  await click(t.online);await boxes.first().waitFor();await fit();
  assert.equal(await data(),null);
  await boxes.first().locator('.note-fields input').last().fill('३');
  await boxes.last().locator('.note-keep').click();
  await click(t.add);
  assert.deepEqual((await data()).items.map(x=>x.qty),[3,1]);
  assert.equal(await p.evaluate(s=>JSON.stringify(sessionStorage).includes(s),transcript),false);
  assert.deepEqual(calls,['/api/listen','/api/read']);
  assert.deepEqual(blocked,[]);assert.deepEqual(errors,[]);
  console.log('PASS shopping notes',Object.keys(noteWords).length,'languages',layouts,'layouts. Offline entry, duplicates, 1-step undo, ₹160, private text guards, mock audio + read.');
}finally{await browser.close()}
