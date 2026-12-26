/**
 * A shopper-reported pair of pack prices, a hypothetical demand and a
 * synthetic receipt. No store access, AI calls or sign-in. See docs/field-examples.md.
 */
import {chromium} from 'playwright';
import {mkdir} from 'node:fs/promises';
import {strict as assert} from 'node:assert';
const base=process.argv[2]||'http://127.0.0.1:8787';
assert.ok(['http://127.0.0.1:8787','https://tolu.ringback-cloud.workers.dev'].includes(base));
const browser=await chromium.launch({channel:'chrome',headless:true});
const dir='test-results/masala';
await mkdir(dir,{recursive:true});
try{
  for(const width of [375,1250]){
    const blocked=[],errors=[];
    const c=await browser.newContext({viewport:{width,height:820},deviceScaleFactor:1,reducedMotion:'reduce',hasTouch:width<500});
    await c.route('**/*',r=>{
      const req=r.request(),u=new URL(req.url());
      if(req.method()==='GET'&&u.origin===base&&!u.pathname.startsWith('/api/'))return r.continue();
      blocked.push(u.pathname);return r.abort();
    });
    const p=await c.newPage();
    p.setDefaultTimeout(6000);
    p.on('pageerror',e=>errors.push(e.message));
    const el=s=>p.locator(s),read=s=>el(s).innerText();
    const fill=(id,t)=>el('#'+id).fill(t);
    const shot=async(s,what)=>{
      await el(s).scrollIntoViewIfNeeded();
      await el(s).screenshot({path:dir+'/'+width+'-'+what+'.png',animations:'disabled'});
    };
    await p.goto(base+'/packs/?new&lang=en');
    await p.waitForFunction(()=>navigator.serviceWorker?.controller,null,{timeout:30000});
    await c.setOffline(true);
    await fill('item','Garam masala');
    await el('#targetUnit').selectOption('g');await fill('need','50');
    await fill('budget','40');
    for(const [i,[size,price]] of [['12','10'],['50','60']].entries()){
      const row=el('#offers .p-row').nth(i);
      await row.locator('select').selectOption('g');
      await row.locator('[data-key=size]').fill(size);
      await row.locator('[data-key=price]').fill(price);
    }
    await el('#picker button[type=submit]').click();
    assert.equal(await read('#pay'),'₹40');
    assert.match(await read('#take'),/4 ×/);
    assert.match(await read('#summary'),/48 g/);
    assert.match(await read('#summary'),/2 g short/);
    assert.match(await read('#under'),/₹50.*₹10/);
    await shot('#plan-panel','short');
    await fill('budget','50');await el('#picker button[type=submit]').click();
    assert.equal(await read('#pay'),'₹50');
    assert.match(await read('#take'),/5 ×/);
    assert.match(await read('#summary'),/60 g/);
    assert.match(await read('#summary'),/10 g extra/);
    await shot('#plan-panel','enough');
    await el('#send').click();await el('#copy-plan').click();
    await fill('total','60');await el('#check').click();
    assert.equal(await read('#figure'),'₹10');
    assert.equal(await read('#meaning'),'more than planned');
    assert.match(await read('#finding'),/Only the totals/);
    assert.equal(await el('#counter-open').isVisible(),false);
    await el('[data-path="items.0.qty"]').fill('6');
    await el('#lines-verified').check();await el('#check').click();
    assert.equal(await read('#figure'),'₹10');
    assert.match(await read('#changes'),/Garam masala 12 g/);
    assert.match(await read('#finding'),/adds up/);
    await shot('#answer','counter');
    await el('#counter-open').click();
    assert.equal(await read('#counter-planned-count'),'5');
    assert.equal(await read('#counter-billed-count'),'6');
    assert.equal(await read('#counter-price'),'+₹10');
    assert.doesNotMatch(await read('#counter-card'),/Garam|masala|₹60|₹50/);
    await shot('#counter-card','private');
    assert.deepEqual(blocked,[]);assert.deepEqual(errors,[]);
    console.log('PASS',width,'offline masala · ₹40 → 48g · ₹50 → 60g · ₹60 = one extra pack on sample receipt');
    await c.close();
  }
}finally{await browser.close()}
