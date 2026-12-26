// Real client JS and bundled assets. No service worker, dev server or network.
// All API responses are synthetic and all other requests stop at the router.
import {strict as assert} from 'node:assert';
import {fileURLToPath} from 'node:url';
import {extname,relative,resolve} from 'node:path';
import {readFile} from 'node:fs/promises';
import {chromium} from 'playwright';
import {helpWords} from '../public/lib/help-words.js';
import {words as packWords} from '../public/packs/words.js';
import {words as billWords} from '../public/bill/words.js';
import {listWords} from '../public/list/words.js';
import {languages} from '../public/lib/language.js';
import {noteWords} from '../public/list/note-words.js';
import {clipWords} from '../public/list/saved-clip.js';
import {exampleWords,sampleAction} from '../public/lib/example-words.js';
import {reviewChecklist} from '../public/list/shared-note.js';
import {listText} from '../public/lib/list.js';

import {weightRow} from '../public/lib/weigh-row.js';
import {looseWords} from '../public/lib/loose-words.js';
import {weighReview} from '../public/lib/weigh-review.js';

const root=fileURLToPath(new URL('../public/',import.meta.url));
const origin='https://tolu.example',en=helpWords('en'),t=noteWords.en;
const packs={name:'Atta',unit:'g',need:7000,budget:40000,offers:[
  {size:2000,price:11900},{size:5000,price:27800},{size:10000,price:50150}
]};
const bill={items:[{name:'Atta 5 kg',qty:1,price:27800},{name:'Atta 2 kg',qty:2,price:11900}],
  total:51600,fees:0,discount:0};
const list={items:[{name:'Milk 500 ml',qty:2},{name:'Tea',qty:1}]};
const mime={'.jpg':'image/jpeg','.mp3':'audio/mpeg','.html':'text/html; charset=utf-8',
  '.js':'text/javascript; charset=utf-8','.svg':'image/svg+xml','.webp':'image/webp',
  '.json':'application/json','.css':'text/css','.woff2':'font/woff2','.png':'image/png','.webmanifest':'application/manifest+json'};
const browser=await chromium.launch({channel:'chrome',headless:true});
const context=await browser.newContext({serviceWorkers:'block',viewport:{width:320,height:640},reducedMotion:'reduce'});
const blocked=[],errors=[];
let failNext=false,clarify=false,requests=0;
await context.route('**/*',async route=>{
  const req=route.request(),url=new URL(req.url()),path=url.pathname;
  const reject=()=>{blocked.push(path);return route.abort();};
  if(url.origin!==origin)return reject();
  if(req.method()==='POST'&&['/api/read','/api/photo','/api/listen'].includes(path)){
    requests++;
    const body=req.postDataJSON(),{kind}=body;
    // Provenance is local UI state. Never trust or send an API flag.
    if('origin' in body||'sample' in body||'example' in body)return reject();
    if(failNext){failNext=false;return route.fulfill({status:503,json:{error:'unavailable'}});}
    if(path==='/api/listen')return route.fulfill({json:{transcript:kind==='bill'?en.billExample:kind==='list'?t.example:en.packExample}});
    const draft=clarify?{...packs,review:'stock'}:{packs,bill,list}[kind];
    return route.fulfill({json:{draft,terms:{}}});
  }
  if(req.method()!=='GET'||path.startsWith('/api/'))return reject();
  const file=resolve(root,path.slice(1)+(path.endsWith('/')?'index.html':''));
  if(relative(root,file).startsWith('..'))return reject();
  try{return await route.fulfill({body:await readFile(file),contentType:mime[extname(file)]||'application/octet-stream'});}
  catch{return reject();}
});
const p=await context.newPage();
p.setDefaultTimeout(5000);
p.on('pageerror',e=>errors.push(e.message));
await p.addInitScript(()=>{
  Object.defineProperty(navigator,'share',{configurable:true,value:async({text})=>{window.copied=text;}});
});
const at=selector=>p.locator(selector);
const dialog=at('.tolu-dialog'),txt=s=>at(s).textContent(),area=dialog.locator('textarea');
const press=(name,scope=dialog)=>scope.getByRole('button',{name,exact:true}).click();
const click=selector=>at(selector).click(),visible=s=>at(s).isVisible();
const nameFor=k=>'tolu.'+k+'.v1';
const state=k=>p.evaluate(key=>JSON.parse(sessionStorage.getItem(key)),nameFor(k));
const go=async (kind,query='',reset=true)=>{
  if(reset&&p.url().startsWith(origin))await p.evaluate(()=>sessionStorage.clear());
  await p.goto(origin+'/'+kind+'/?lang=en'+query);
  await at((kind==='list'?'#shopping-note':'#assist')+' .tolu-actions').waitFor();
};
const act=(name,kind='packs')=>press(name,at(kind==='list'?'#shopping-note':'#assist'));
const accept=async()=>{await press(en.accept);await dialog.waitFor({state:'hidden'});};
const voice=async(kind,tryAgain=false)=>{
  await act(kind==='list'?t.speak:en.speak,kind);
  const demo=kind==='bill'?en.billDemo:en.noteDemo;
  await press(demo);
  if(tryAgain){await press(en.again);await press(demo);}
  await press(en.transcribe);await area.waitFor();
};
const demoText=async(kind,edit=false)=>{
  await act(kind==='list'?t.paste:en.paste,kind);
  await press(en.sample);
  if(edit)await area.fill((await area.inputValue())+' ');
};
const shown=async(selector,expected=true)=>assert.equal(await visible(selector),expected,selector);
const packBadge=async (expected=true)=>{
  assert.equal(await txt('#mark'),expected?packWords('en').sample:packWords('en').draft);
  await shown('#sample-info',expected);
};
const billBadge=async(expected=true)=>{
  assert.equal((await visible('#badge'))&&(await txt('#badge'))===billWords('en').sample,expected);
};
const sampleAtCounter=async()=>{
  await click('#counter-open');
  await shown('#counter-example');
  await click('#counter-close');
};
try{
  await go('packs');await demoText('packs');
  failNext=true;
  await press(en.readPrices);await dialog.locator('.tolu-message.bad').waitFor();
  await press(en.readPrices);await press(en.back);await press(en.readPrices);await accept();
  await packBadge();await sampleAtCounter();
  await click('#share');assert.match(await p.evaluate(()=>window.copied),/^Tolu · ₹397 · Example/);
  await click('#send');await at('#copy-plan').waitFor();await billBadge();
  assert.ok((await state('cart')).every(row=>row.example));
  // A new, non-example receipt should leave the example plan alone.
  await act(en.paste);await area.fill('Two flour packs and one larger pack.');await press(en.readBill);await accept();
  const fresh=await state('bill');
  assert.equal(fresh.expected.length,2);
  assert.equal(fresh.exampleCart,true);assert.equal(fresh.exampleReceipt,false);
  await billBadge();await click('#check');await shown('#outcome-badge');await sampleAtCounter();
  await p.reload();await at('#plan-toggle').waitFor();await billBadge();
  await click('#plan-toggle');await click('#plan-clear');
  await billBadge(false);await shown('#sample-check',false);await shown('#outcome-badge',false);
  await click('#undo');await billBadge();await at('#example-verified').check();await billBadge(false);
  await click('#plan-toggle');await at('#expected .price').first().fill('276');
  await billBadge();assert.ok(!await at('#example-verified').isChecked());
  await click('#plan-done');
  // Once copied, removing the source must not make the copied numbers real.
  await go('packs','&demo=atta');await click('#send');
  await click('#copy-plan');await at('#lines-verified').check();
  await click('#plan-toggle');await click('#plan-clear');await billBadge();
  assert.equal((await state('bill')).exampleReceipt,true);
  await at('#example-verified').check();await billBadge(false);
  await at('#items .price').first().fill('279');await billBadge();
  await click('#clear');await shown('#badge',false);await shown('#sample-check',false);
  console.log('PASS failed retry, back, shared label, cart and independent receipt confirmation');

  await go('packs');await demoText('packs',true);await press(en.readPrices);await accept();
  await packBadge();
  for (const id of ['keep','share','send'])assert.ok(await at('#'+id).isDisabled());
  await at('#shelf-checked').check();await packBadge(false);
  await at('#budget').fill('405');await click('.go-find');
  await packBadge();assert.ok(await at('#send').isDisabled());
  await p.reload();await at('#pay').waitFor();await packBadge();assert.ok(await at('#keep').isDisabled());
  await at('#shelf-checked').check();await click('#keep');await at('#groceries input').first().waitFor();
  assert.equal((await state('list')).sample,false);
  await go('packs');await act(en.paste);await press(sampleAction.en);await press(exampleWords.en.liveButton);await accept();
  await packBadge();
  await act(en.paste);await press(sampleAction.en);await area.fill('Atta 7 kg and ₹400');
  await press(exampleWords.en.liveButton);await accept();await packBadge();
  assert.ok(await at('#send').isDisabled());
  await act(en.paste);await press(sampleAction.en);await press(exampleWords.en.savedDraft);await accept();
  assert.equal(await txt('#mark'),exampleWords.en.fromSample);
  await click('#clear');await shown('#sample-info',false);
  await demoText('packs');clarify=true;await press(en.readPrices);await press('Enter by hand');clarify=false;
  assert.equal((await state('packs')).fromSample,true);
  await at('#need').fill('2');await at('#offers [data-key=size]').first().fill('2');
  await at('#offers [data-key=price]').first().fill('119');await click('.go-find');
  await shown('#shelf-review');assert.ok(await at('#send').isDisabled());
  console.log('PASS fresh and saved shelf notes, edited sample gates, reset and manual fallback');

  for(const kind of ['packs','bill']){
    const photo=kind==='packs'?'shelf.jpg':'bill.jpg',send=kind==='packs'?en.readPrices:en.readBill;
    const badge=kind==='packs'?packBadge:billBadge;
    await go(kind);
    await act(en.photo);await press(en.sample);
    await dialog.locator('input[type=range]').first().press('ArrowRight');
    await press(send);await press(en.back);await press(send);await accept();await badge();
    await act(en.photo);await press(en.sample);await press(en.change);
    await dialog.locator('input[type=file]').setInputFiles(resolve(root,'assets',photo));
    await press(send);await accept();await badge(false);
    await voice(kind,true);await press(send);await press(en.back);
    await area.fill((await area.inputValue())+' edited');await press(send);await accept();
    await badge();
    if(kind==='packs')assert.ok(await at('#keep').isDisabled());
    else {await at('#example-verified').check();await badge(false);await at('#total').fill('515');await badge();}
    await act(en.speak);await press(kind==='packs'?en.noteDemo:en.billDemo);await press(en.again);
    const clip=kind==='packs'?'offer-hi.mp3':'receipt-en.mp3';
    await dialog.locator('input[type=file]').setInputFiles(resolve(root,'assets/voice',clip));
    await press(en.transcribe);await press(send);await accept();await badge(false);
  }
  console.log('PASS two crops, file changes, retakes and edited live voice transcripts for Pack Picker and Bill Check');

  await go('bill','&demo=atta');
  await act(en.paste);await area.fill('A real receipt');await press(en.readBill);await accept();await billBadge();
  await demoText('bill');await press(en.readBill);await accept();
  assert.ok((await state('bill')).exampleReceipt);
  await click('#plan-toggle');await click('#plan-clear');await billBadge();await shown('#sample-check');
  await act(en.paste);await area.fill('A different real receipt');await press(en.readBill);await accept();
  await billBadge(false);await shown('#sample-check',false);
  console.log('PASS replacing a built-in receipt, dropping the plan, replacing an example with a real scan');

  for(const mode of ['typed','cloud','voice','saved']){
    await go('list');
    if(mode==='saved'){
      const before=requests;
      await act(clipWords.en.tryClip,'list');await press(clipWords.en.rows);
      assert.equal(requests,before);
    }else{
      if(mode==='voice')await voice('list');
      else await demoText('list');
      await press(mode==='typed'?t.local:t.online);
      await press(t.edit);await area.fill('Milk 500 ml × 2\nTea');await press(t.local);
    }
    await press(t.add);await shown('#sample');
    assert.ok((await state('list')).items.every(row=>row.example===true));
    await at('#groceries input').first().click();await at('#price').fill('31');await click('#save');
    assert.ok((await state('list')).items[0].example);
    await click('#share');
    const message=await p.evaluate(()=>window.copied);
    assert.ok(message.split('\n')[0].endsWith(' · Sample'));
    assert.ok(reviewChecklist(message).items.every(row=>row.example===true));
    await at('#picked-only').check();await click('#checkout');await at('#copy-plan').waitFor();await billBadge();
  }
  await go('list');await demoText('list');await p.keyboard.press('Escape');
  await act(t.paste,'list');await area.fill('Tea');await press(t.online);await press(t.add);
  assert.equal((await state('list')).sample,false);
  console.log('PASS local, cloud, transcribed and saved example lists, edit note, tick, share, checkout and dismiss');

  await go('list');await act(t.paste,'list');await area.fill('Atta 7 kg');await press(t.local);await press(t.add);
  await click('#compare');await click('#open-items button');await at('#list-origin').waitFor();
  await demoText('packs');await press(en.readPrices);await accept();await click('#keep');
  await click('#replace-pick');await shown('#sample');
  assert.ok((await state('list')).items.every(row=>row.example));
  console.log('PASS linked replacement retains provenance');

  for(const code of Object.keys(languages)){
    const h=helpWords(code);
    await go('bill');await at('#language').selectOption(code);
    await act(h.paste);await press(h.sample);await press(h.readBill);await press(h.accept);
    await shown('#sample-check');assert.equal(await txt('#badge'),billWords(code).sample);
    assert.ok(await at('#sample-check').evaluate(n=>n.scrollWidth<=n.clientWidth+1));
    await at('#example-verified').check();
    assert.equal(await txt('#badge'),billWords(code).draft);
    const example=listText({budget:null,sample:true,items:[{name:'Milk',qty:2,price:3100,checked:false}]},listWords(code));
    assert.ok(reviewChecklist(example).items.every(row=>row.example));
  }
  const past=requests;
  for(const code of Object.keys(languages)){
    const n=noteWords[code],d=looseWords[code],source=d.rice;
    const pack=weightRow({kind:'pack',source,size:1000,grams:1000,rate:5500,stock:4});
    const loose=weightRow({kind:'loose',source,label:d.weighed,grams:250,rate:6200,step:50,minimum:100,stock:350});
    await go('list');await at('#language').selectOption(code);
    await act(n.paste,'list');
    for(const items of [[pack],[pack,loose]]){
      const message=listText({items,sample:items.length===2,budget:987654},listWords(code));
      await area.fill(message);
      for(const button of [n.local,n.online]){
        await press(button);
        assert.equal(await dialog.locator('.tolu-message.bad').textContent(),weighReview[code].fixed);
        assert.equal(await area.inputValue(),message);
        assert.equal(await state('list'),null);
        assert.equal(requests,past);
      }
    }
    await p.keyboard.press('Escape');
  }
  console.log('PASS 44 local and online weighed import attempts, no uploads, original text preserved');
  assert.deepEqual(blocked,[]);assert.deepEqual(errors,[]);
  console.log('PASS 11 localized confirmations at 320px and re-import in 11 languages.',requests,'mock requests, no external requests or page errors.');
}finally{await browser.close();}
