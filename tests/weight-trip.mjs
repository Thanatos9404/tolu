// Full shopping flow. Use a fresh headless browser. GET the app once, then
// exercise cached routes offline. No inference calls or personal account data.
import {chromium} from 'playwright';
import assert from 'node:assert/strict';
import {mkdir} from 'node:fs/promises';
import {allLanguages,languages} from '../public/lib/language.js';
import {looseWords} from '../public/lib/loose-words.js';
import {weighReview} from '../public/lib/weigh-review.js';
import {weighQuestion} from '../public/packs/counter.js';

const host=process.argv.find(a=>/^https?:/.test(a))||'http://127.0.0.1:8787';
const shots=process.argv.includes('--shots');
const dir='test-results/weight';
if(shots)await mkdir(dir,{recursive:true});
const browser=await chromium.launch({channel:'chrome',headless:true});
let count=0,cc=0;
const errors=[];
try{
  const c=await browser.newContext({viewport:{width:320,height:600},isMobile:true,hasTouch:true,reducedMotion:'reduce'});
  c.on('request',req=>{
    const u=new URL(req.url());
    if(req.method()!=='GET'||u.pathname.startsWith('/api/')||u.origin!==host)errors.push(req.method()+' '+u.pathname);
  });
  const p=await c.newPage();
  p.setDefaultTimeout(6300);
  p.on('pageerror',e=>errors.push(e.message));
  await p.addInitScript(()=>{
    Object.defineProperty(navigator,'share',{configurable:true,value:async ({text})=>{window.shared=text;}});
  });
  const q=s=>p.locator(s),id=s=>q('#'+s),tap=s=>id(s).tap(),read=s=>id(s).innerText();
  const visible=s=>id(s).isVisible();
  const fill=(s,v)=>id(s).fill(v);
  const list=()=>p.evaluate(()=>JSON.parse(sessionStorage.getItem('tolu.list.v1')));
  const expectPay=async value=>{
    await p.waitForFunction(val=>!document.getElementById('plan-panel').hidden&&document.getElementById('pay').innerText==='₹'+val,value);
  };
  const fit=async (label,sel='body')=>{
    await p.evaluate(()=>document.fonts.ready);
    const bad=await p.evaluate(selector=>{
      const nodes=[document.documentElement,document.querySelector(selector),...document.querySelectorAll(
        selector+' button,'+selector+' .weight-option,'+selector+' .weight-total,'+selector+' .weight-item,'+selector+' .plan-line-item')];
      return nodes.filter(n=>n.clientWidth&&n.scrollWidth>n.clientWidth+2).map(n=>[n.id||n.className,n.clientWidth,n.scrollWidth]);
    },sel);
    assert.deepEqual(bad,[],label+' '+JSON.stringify(bad));
    assert.deepEqual(errors,[],label);
    count++;
    if(shots&&['en-mixed','hi-mixed','ta-review','manual','counter-ur','shelf'].includes(label)){
      if(sel==='body')await p.screenshot({path:dir+'/'+label+'.png',fullPage:true});
      else await q(sel).screenshot({path:dir+'/'+label+'.png'});
    }
  };
  const go=async (path='?demo=rice',code='en')=>{
    await p.goto(host+'/packs/'+path+'&lang='+code);
    await p.waitForFunction(()=>!document.getElementById('picker').inert);
  };
  const reset=async()=>{await p.evaluate(()=>sessionStorage.clear());await go();};
  const mix=async()=>{await tap('weigh-mix');await expectPay('70.50');};
  const offer=(index,key)=>q('#offers .p-row').nth(index).locator('[data-key="'+key+'"]');
  const check=s=>id(s).check();
  const confirmShort=async()=>{
    assert.ok(await id('weight-accept').isDisabled());
    await q('#weight-short input').check();
    assert.ok(await id('weight-accept').isEnabled());
  };
  const openList=async()=>{
    await tap('weight-accept');await p.waitForURL('**/list/**');await id('grand').waitFor();
  };
  await p.goto(host+'/');
  await p.waitForFunction(()=>navigator.serviceWorker?.controller!=null,null,{timeout:22500});
  await c.setOffline(true);
  for(const code of Object.keys(languages)){
    const w=looseWords[code];
    await p.evaluate(()=>sessionStorage.clear());
    await go('?demo=rice',code);
    assert.equal(await id('item').inputValue(),w.rice);
    assert.equal(await id('weigh-mix').isChecked(),false);
    await expectPay('68.20');
    assert.match(await read('summary'),/150/);
    assert.match(await read('weigh-choices'),/₹85/);
    assert.match(await read('weigh-choices'),/₹77.50/);
    await fit(code+'-initial');
    await tap('keep');
    await confirmShort();
    await tap('weight-cancel');assert.equal(await list(),null);
    await mix();
    assert.match(await read('take'),/₹15.50/);
    assert.match(await read('summary'),/1.25/);
    assert.equal(await q('#weigh-choices .winner').count(),1);
    assert.ok((await read('weigh-choices')).includes(w.mixed));
    await fit(code+'-mixed','#plan-panel');
    await tap('counter-open');
    for(const lang of Object.keys(allLanguages)){
      await id('counter-language').selectOption(lang);
      assert.equal((await read('counter-request')).trim(),weighQuestion(lang));
      assert.equal(await read('counter-price'),'₹70.50');
      assert.doesNotMatch(await read('counter-card'),/₹71|₹0[.]50|₹85/);
      if(code==='en')await fit('counter-'+lang,'#counter-card');
      cc++;
    }
    await tap('counter-close');
    await tap('share');
    const message=await p.evaluate(()=>window.shared);
    assert.match(message,/₹70.50/);assert.match(message,/250/);assert.match(message,/₹15.50/);
    assert.doesNotMatch(message,/₹71|₹0[.]50|₹85/);
    await tap('keep');
    assert.equal(await visible('weight-example'),true);
    assert.equal(await visible('weight-short'),false);
    await fit(code+'-review','#weight-dialog');
    await openList();
    const cart=await list();
    assert.equal(cart.sample,true);
    assert.deepEqual(cart.items.map(r=>[r.qty,r.price,r.keepQty,r.weigh.grams]),[[1,5500,true,1000],[0.25,6200,true,250]]);
    assert.match(await read('grand'),/70.5/);
    await fit(code+'-list');
    await q('#groceries button.edit').last().tap();
    assert.ok((await read('line-amount')).includes(weighReview[code].fixed));
    await tap('cancel');
    await tap('checkout');
    await p.waitForURL('**/bill/**');
    await tap('copy-plan');
    await fill('total','70.50');await tap('check');
    await check('lines-verified');await tap('check');
    await fit(code+'-bill');
    assert.equal(await q('#items .shopping-line').count(),2);
    assert.equal(await q('[data-path="items.1.qty"]').inputValue(),'0.25');
    await go('?demo=milk',code);
    assert.equal(await visible('weigh-section'),false);
    assert.equal(await visible('weigh-summary'),false);
  }
  console.log('PASS 11 offline shelf, card, partial consent, share, list, receipt and litre flows, '+cc+' cashier translations');
  // From demo to own shop. Indian digits, one rounding at the total,
  // consent for combining, cancel and reload all follow the actual controls.
  await reset();
  const edit=async()=>{
    await tap('weigh-mix');
    assert.equal(await id('weigh-mix').isChecked(),true);
    await fill('item','Household grain');
    assert.equal(await id('weigh-mix').isChecked(),false);
    await fill('weigh-rate','६२.३०');
    await fill('weigh-step','५०');
    await tap('weigh-mix');
    await expectPay('70.58');
    for(const button of ['send','share','keep'])assert.ok(await id(button).isDisabled());
    await check('shelf-checked');
    assert.ok(await id('keep').isEnabled());
  };
  await edit();
  await p.reload();
  await expectPay('70.58');assert.ok(await id('weigh-mix').isChecked());
  await fit('manual');
  await tap('counter-open');
  assert.equal(await read('counter-price'),'₹70.58');
  assert.doesNotMatch(await read('counter-card'),/Household grain|₹71/);
  assert.equal(await visible('counter-example'),false);
  await tap('counter-close');
  await tap('keep');
  assert.equal(await visible('weight-example'),false);
  assert.match(await read('weight-detail'),/₹15.58/);
  await openList();
  const original=await list();
  assert.equal(original.sample,false);
  assert.equal(original.items[1].weigh.rate,6230);
  await p.goto(host+'/packs/');
  await expectPay('70.58');
  await fill('weigh-rate','62');
  assert.equal(await id('weigh-mix').isChecked(),false);
  await mix();
  await check('shelf-checked');
  await tap('keep');
  assert.match(await read('weight-detail'),/₹15.58/);
  assert.match(await read('weight-detail'),/₹15.50/);
  // Another action changes this tab's budget while the review is open.
  const mutate=async change=>p.evaluate(mutator=>{
    const key='tolu.list.v1',before=JSON.parse(sessionStorage.getItem(key));
    if(mutator.checked)before.items[0].checked=true;
    if('budget' in mutator)before.budget=mutator.budget;
    sessionStorage.setItem(key,JSON.stringify(before));
  },change);
  await mutate({budget:7000});
  await tap('weight-accept');
  assert.ok(await visible('weight-error'));
  assert.ok(await id('weight-accept').isDisabled());
  assert.deepEqual((await list()).items,original.items);
  await tap('weight-cancel');
  await tap('keep');
  assert.ok(await id('weight-accept').isDisabled());
  assert.match(await read('weight-detail'),/₹0.50/);
  await tap('weight-cancel');
  await mutate({checked:true,budget:null});
  await tap('keep');
  assert.ok(await id('weight-accept').isDisabled());
  await tap('weight-cancel');
  await tap('weigh');
  await check('shelf-checked');
  await tap('keep');
  assert.equal(await read('hand-msg'),weighReview.en.conflict);
  assert.deepEqual((await list()).items[1],original.items[1]);

  // Same example in a different alphabet cannot create a second order.
  await reset();await mix();await tap('keep');await openList();
  await go('?demo=rice','hi');await mix();await tap('keep');await openList();
  const localized=await list();
  assert.equal(localized.items.length,2);
  assert.ok((await read('groceries')).includes(looseWords.hi.rice));
  assert.match(await read('grand'),/70.5/);
  console.log('PASS edited sample, reload, Indian digits, half-paisa, private card, conflict, lock, expiry and language switch');

  await reset();await mix();
  await fill('budget','70');await expectPay('67.40');
  assert.match(await read('summary'),/50 g/);
  assert.match(await read('under'),/₹0.50/);
  await check('shelf-checked');await tap('send');
  await confirmShort();await tap('weight-accept');
  await p.waitForURL('**/bill/**');
  await tap('copy-plan');
  assert.equal(await q('[data-path="items.1.qty"]').inputValue(),'0.2');
  await reset();
  await tap('limits');
  for(const i of [0,1])await offer(i,'limit').fill('0');
  await fill('weigh-stock','४००');
  await fill('budget','');await expectPay('24.80');
  assert.match(await read('summary'),/850 g/);
  await check('shelf-checked');
  await tap('keep');await confirmShort();await openList();
  const loose=await list();
  assert.equal(loose.items.length,1);
  assert.equal(loose.items[0].weigh.grams,400);
  assert.equal(loose.items[0].weigh.stock,400);
  await p.goto(host+'/packs/');
  await fill('weigh-stock','०');await q('button.go-find').tap();
  for(const name of ['keep','share','send','counter-open','speak'])assert.equal(await visible(name),false,name);
  assert.equal(await read('pay'),'—');
  await fill('weigh-stock','0.5');
  const invalid=async(key,value,expected)=>{
    if(value!=null)await fill('weigh-'+key,value);
    await q('button.go-find').tap();
    assert.equal(await read('error'),looseWords.en[expected||key+'Error']);
    assert.equal(await id('weigh-'+key).getAttribute('aria-invalid'),'true');
    assert.equal(await visible('plan-panel'),false);
  };
  await invalid('stock',null);await fill('weigh-stock','');
  await invalid('minimum','55');await fill('weigh-minimum','');
  await invalid('step','');await invalid('step','-1');await invalid('step','0.5');
  await fill('weigh-step','1');await invalid('rate','-1');await invalid('rate','0');await invalid('rate','1.001');
  await fill('weigh-rate','0.01');await invalid('minimum','1','tinyError');
  await fill('weigh-minimum','500');await fill('weigh-rate','62');await fill('weigh-step','50');
  await expectPay('77.50');
  await fill('item','');await check('shelf-checked');
  await tap('keep');assert.equal(await read('hand-msg'),weighReview.en.needName);
  assert.equal(await visible('weight-dialog'),false);
  await id('targetUnit').selectOption('L');assert.equal(await visible('weigh-section'),false);
  await id('targetUnit').selectOption('g');assert.equal(await id('weigh').isChecked(),false);
  assert.equal(await id('weigh-rate').inputValue(),'');
  console.log('PASS shortfall, less-by-consent, sold out, loose only, zero, invalid minimum, price, stock, step and dimension change');
  // An unpriced list row sets a larger target. Lowering the editable
  // target must not silently discard that difference at either handoff.
  const blankList=async ()=>{
    await p.evaluate(()=>sessionStorage.clear());
    await p.goto(host+'/list/?lang=en');
  };
  const add=async (name,price='')=>{
    await tap('add');await fill('item',name);await fill('qty','1');await fill('price',price);
    await tap('save');
  };
  await blankList();
  await add('Soap','10');
  await add('Rice 1.5 kg');
  await fill('budget','81');
  await tap('compare');await q('#open-items button').first().tap();
  await id('list-origin').waitFor();
  assert.equal(await id('item').inputValue(),'Rice');
  assert.equal(await id('need').inputValue(),'1.5');
  assert.equal(await id('budget').inputValue(),'71');
  await fill('need','1.25');
  await offer(0,'size').fill('1');await offer(0,'price').fill('55');
  await offer(1,'size').fill('0.5');await offer(1,'price').fill('30');
  await tap('weigh');
  await fill('weigh-rate','62');await fill('weigh-step','50');
  await expectPay('68.20');await mix();
  assert.equal(await visible('weigh-sample'),false);
  await tap('send');await confirmShort();
  assert.match(await read('weight-short'),/250 g/);
  await tap('weight-cancel');
  await tap('keep');await confirmShort();
  assert.match(await read('weight-short'),/250 g/);
  assert.match(await read('weight-detail'),/₹80.50/);
  await fit('linked','#weight-dialog');
  await openList();
  const trip=await list();
  assert.equal(trip.items[0].name,'Soap');
  assert.equal(trip.items.length,3);
  assert.equal(trip.budget,8100);
  assert.equal(trip.sample,false);
  assert.match(await read('grand'),/80.5/);
  await blankList();await add('Rice 2 kg','96');
  await go();await mix();await tap('keep');
  assert.equal(await visible('weight-similar'),true);
  assert.ok(await id('weight-accept').isDisabled());
  await q('#weight-similar input').check();
  await openList();
  assert.equal((await list()).items.length,3);
  await reset();
  await fill('weigh-rate','25');await tap('weigh-mix');await expectPay('31.25');
  assert.ok((await q('#weigh-choices .winner').innerText()).includes(looseWords.en.looseOnly));
  await p.setViewportSize({width:1290,height:850});
  await reset();await mix();await fit('shelf');
  console.log('PASS linked shortfall consent at both exits, keep both, full trip and all three comparison types');
  assert.deepEqual(errors,[]);
  console.log('PASS '+count+' layouts. No calls to app APIs.');
}finally{
  if(errors.length)console.error(errors.slice(0,4));
  await browser.close();
}
