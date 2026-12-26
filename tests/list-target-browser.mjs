// One public asset load, then every link, price change and checkout runs offline.
import { chromium } from 'playwright';
import assert from 'node:assert/strict';
import { languages } from '../public/lib/language.js';
import { words } from '../public/packs/words.js';
import { tripWords } from '../public/lib/trip-words.js';

const base = process.argv.find(v=>/^https?:/.test(v)) || 'http://127.0.0.1:8787';
const browser=await chromium.launch({channel:'chrome',headless:true});
const failures=[];
let screens=0;
try {
  const c=await browser.newContext({viewport:{width:360,height:748},isMobile:true,hasTouch:true,reducedMotion:'reduce'});
  await c.route('**/*',r=>{
    const req=r.request(), url=new URL(req.url());
    if(url.origin===base && req.method()==='GET' && !url.pathname.startsWith('/api/'))return r.continue();
    failures.push(req.method()+' '+url.pathname);
    return r.abort();
  });
  const p=await c.newPage();
  p.setDefaultTimeout(7000);
  p.on('pageerror',e=>failures.push(e.message));
  const el=q=>p.locator(q), click=q=>el(q).click(), fill=(q,s)=>el(q).fill(s), text=q=>el(q).innerText();
  const list=()=>p.evaluate(()=>JSON.parse(sessionStorage.getItem('tolu.list.v1')));
  const shot=async id=>{
    if(process.argv.includes('--screenshots'))await p.screenshot({path:'test-results/list-target/pick-'+id+'.png',animations:'disabled'});
  };
  const fit=async label=>{
    const bad=await p.evaluate(async()=>{
      await document.fonts.ready;
      const targets='dialog[open],dialog[open] button,dialog[open] a,dialog[open] p,#list-origin,#origin-hint,.product-info,#grand,#allowance,#cap,#keep-label,#summary';
      const problems=[...document.querySelectorAll(targets)].filter(x=>x.clientWidth>2 && x.scrollWidth>x.clientWidth+2).map(x=>x.id||x.tagName);
      if(document.documentElement.scrollWidth>innerWidth)problems.push('page');
      return problems;
    });
    assert.deepEqual(bad,[],label);
    screens++;
  };
  const add=async(name,qty='1',price='')=>{
    await click('#add');await fill('#item',name);await fill('#qty',qty);await fill('#price',price);await click('#save');
    assert.ok(await el('#editor').isHidden());
  };
  const choose=async(idx=0)=>{
    await click('#compare');
    await el('#choose-item[open]').waitFor();
    await el('#open-items button').nth(idx).click();
    await el('#list-origin').waitFor();
  };
  const price=async(index,size,cost)=>{
    const row=el('#offers .p-row').nth(index);
    await row.locator('[data-key="size"]').fill(size);
    await row.locator('[data-key="price"]').fill(cost);
  };
  const review=async()=>{
    await click('#keep');
    await el('#revision[open]').waitFor();
    assert.deepEqual(await p.evaluate(()=>sessionStorage.getItem('tolu.pick.v1')),null);
  };
  await p.goto(base+'/list/?lang=en');
  await p.waitForFunction(()=>navigator.serviceWorker.controller!==null);
  await c.setOffline(true);
  assert.ok((await p.reload()).fromServiceWorker());
  await fill('#budget','500');
  await add('Soap','1','34');await add('Atta 7 kg');await add('Milk 500ml','2','31');
  await click('#groceries li:first-child input');
  const before=await list();
  assert.equal(await text('#cap'),'Up to ₹404 for 1 × Atta 7 kg');
  await click('#compare');
  assert.equal(await text('#choose-title'),'Which grocery?');
  assert.equal(await el('#open-items button').count(),1);
  await shot('chooser');
  await p.keyboard.press('Escape');
  await el('#choose-item').waitFor({state:'hidden'});
  assert.ok(await el('#compare').evaluate(n=>n===document.activeElement));
  await choose();
  assert.ok(!/Atta|404|500|7%/i.test(p.url()));
  assert.deepEqual(await Promise.all(['#item','#need','#targetUnit','#budget'].map(q=>el(q).inputValue())),['Atta','7','kg','404']);
  await price(0,'5','278');
  await price(1,'2','119');
  await p.reload();
  assert.equal(await text('#pay'),'₹397');
  assert.equal(await text('#keep-label'),'Review changes');
  await shot('picker');
  await review();
  assert.deepEqual(await list(),before);
  assert.match(await text('#incoming-rows'),/Atta 5 kg/);
  assert.match(await text('#incoming-rows'),/Atta 2 kg/);
  assert.equal(await text('#replace-pick strong'),'₹493');
  assert.match(await text('#keep-both small'),/Prices to check · 1/);
  await shot('review');
  await click('#decline-pick');
  assert.deepEqual(await list(),before);
  await p.goBack();
  await el('#list-origin').waitFor();
  assert.equal(await text('#pay'),'₹397');
  await review();
  await click('#keep-both');
  assert.equal((await list()).items.length,5);
  assert.equal(await text('#remaining'),'1');
  await click('#undo');
  assert.deepEqual(await list(),before);
  await p.goBack();
  await review();
  await click('#replace-pick');
  assert.equal(await text('#grand'),'₹493');
  assert.ok(await el('#groceries li:first-child input').isChecked());
  assert.deepEqual((await list()).items.map(i=>i.name),['Soap','Atta 5 kg','Atta 2 kg','Milk 500ml']);
  assert.equal(await text('#balance'),'₹7 left');
  await shot('replaced');
  await click('#undo');
  assert.deepEqual(await list(),before);
  await p.goBack();
  await fill('#budget','390');
  await p.waitForFunction(()=>document.querySelector('#pay').textContent==='₹357');
  await review();
  assert.match(await text('#revision-note'),/1 kg short/);
  await click('#decline-pick');
  await p.goBack();
  await fill('#budget','404');
  await p.waitForFunction(()=>document.querySelector('#pay').textContent==='₹397');
  await review();await click('#replace-pick');
  if(await el('#picked-only').isChecked())await click('#picked-only');
  await click('#checkout');
  await el('#plan-total').waitFor();
  assert.equal(await text('#plan-total'),'₹493');

  for(const lang of Object.keys(languages)){
    const t=words(lang);
    await p.goto(base+'/list/?lang='+lang);
    await el('#groceries li').first().waitFor();
    await click('#clear');
    await fill('#budget','500');
    await add(t.flour+' ७ '+t.kg);
    await add(t.milk+' 500 '+t.ml,'2');
    await add(t.soap,'1','34');
    const original=await list();
    assert.match(await text('#allowance'),/₹466/);
    assert.equal(await el('#cap').isHidden(),true);
    await click('#compare');
    assert.equal(await text('#choose-title'),tripWords[lang].choose);
    for(const width of [320,390,1024]){
      await p.setViewportSize({width,height:730});
      await fit(lang+' choose '+width);
    }
    await el('#open-items button').first().click();
    await el('#list-origin').waitFor();
    assert.equal(await el('#need').inputValue(),'7');
    assert.equal(await el('#budget').inputValue(),'');
    assert.equal(await el('#item').inputValue(),t.flour);
    assert.equal(await text('#keep-label'),tripWords[lang].review);
    for(const width of [1024,390,320]){
      await p.setViewportSize({width,height:730});
      await fit(lang+' fields '+width);
    }
    await price(0,'5','278');await price(1,'2','119');
    await p.waitForFunction(()=>document.querySelector('#pay').textContent==='₹397');
    await review();
    for(const width of [1024,320,390]){
      await p.setViewportSize({width,height:730});
      await fit(lang+' review '+width);
    }
    if(lang==='hi')await shot('hindi-review');
    assert.deepEqual(await list(),original);
    await click('#replace-pick');
    assert.match(await text('#cap'),/₹69/);
    assert.equal(await el('#allowance').isHidden(),true);
    await choose();
    assert.equal(await el('#need').inputValue(),'1000');
    assert.equal(await el('#targetUnit').inputValue(),'ml');
    assert.equal(await el('#budget').inputValue(),'69');
    await click('#origin-link');
    await el('#compare').waitFor();
    assert.equal((await list()).items.length,4);
  }
  await click('#compare');await click('#other-item');
  await el('#item').waitFor();
  assert.equal(await el('#item').inputValue(),'');
  assert.ok(await el('#list-origin').isHidden());
  await p.goto(base+'/privacy/');
  await click('#forget');
  await p.waitForURL(base+'/');
  assert.equal(await p.evaluate(()=>sessionStorage.getItem('tolu.match.v1')),null);
  await p.goto(base+'/packs/?from=list');
  await p.waitForURL('**/list/?lang=*');
  assert.equal(await el('#groceries li').count(),0);
  assert.deepEqual(failures,[]);
  console.log('PASS '+screens+' linked-item layouts, 11 languages, quantity, budget, shortfall, review, cancel, undo, both, ₹493 Bill Check and privacy clear. No network after first visit.');
} finally { await browser.close(); }
