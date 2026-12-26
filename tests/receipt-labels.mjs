// One GET-only install, then challenge a cashier comparison with the network off.
import { chromium } from 'playwright';
import { strict as assert } from 'node:assert';
import { dictionaries } from '../public/packs/words.js';

const base=process.argv.find(v=>/^https?:/.test(v))||'http://127.0.0.1:8787';
const browser=await chromium.launch({channel:'chrome',headless:true});
try {
  const ctx=await browser.newContext({viewport:{width:320,height:568},isMobile:true,hasTouch:true,reducedMotion:'reduce'});
  const errors=[];
  await ctx.route('**/*',route=>{
    const req=route.request(), u=new URL(req.url());
    if(req.method()==='GET' && u.origin===base && !u.pathname.startsWith('/api/'))return route.continue();
    errors.push([req.method(),u.pathname]);return route.abort();
  });
  const p=await ctx.newPage();
  p.on('pageerror',err=>errors.push(err.message));
  p.setDefaultTimeout(5800);
  const name=p.locator('[data-path="items.1.name"]'), card=p.locator('#counter-open');
  const pick=p.locator('.match-choice select'), suggest=p.locator('.match-suggestion');
  const linked=p.locator('#linked'), cost=p.locator('#figure');
  const layout=async(label)=>{
    const over=await p.evaluate(()=>[document.documentElement,...document.querySelectorAll('.matched,.change,.change-text,.match-suggestion,.confirmed,.match-choice,#answer')]
      .filter(e=>e.clientWidth>0&&e.scrollWidth>e.clientWidth+3).map(e=>[e.id||e.className,e.scrollWidth-e.clientWidth]));
    assert.deepEqual(over,[],label);
  };
  await p.goto(base+'/bill/?demo=atta&lang=en');
  await p.waitForFunction(()=>navigator.serviceWorker?.controller);
  await ctx.setOffline(true);
  let checks=0;
  for(const [lang,t] of Object.entries(dictionaries)){
    if(lang!=='en')await p.goto(base+'/bill/?demo=atta&lang='+lang);
    const good=t.flour+' 2000 g';
    for(const bad of [t.milk+' 2 kg', t.flour+' 2 L', t.flour+' 2 × 1000 g', 'X'.repeat(75)+' 2 kg']){
      await name.fill(bad);
      assert.equal(await suggest.count(),0,bad);
      assert.ok(await pick.isVisible());
      assert.ok(await card.isHidden());
      assert.equal(await linked.innerText(),'');
      assert.equal(await cost.innerText(),'₹119');
      await layout(bad);checks++;
    }
    await name.fill('दूध २ किलो');
    await pick.selectOption('Atta 2 kg');
    assert.ok(await card.isHidden());
    assert.match(await linked.innerText(),/दूध/);
    await p.locator('#linked button').click();
    assert.equal(await suggest.count(),0);
    await name.fill(good);
    assert.equal(await linked.innerText(),'');
    assert.ok(await card.isHidden());
    assert.ok((await suggest.innerText()).includes('Atta 2 kg'));
    await layout(lang);
    await suggest.click();
    assert.equal(await name.inputValue(),good);
    assert.ok((await linked.innerText()).includes(good));
    assert.equal(await cost.innerText(),'₹119');
    await layout('linked '+lang);
    await p.reload();
    assert.equal(await name.inputValue(),good);
    assert.ok((await linked.innerText()).includes(good));
    await p.locator('#linked button').click();
    assert.equal(await linked.innerText(),'');
    await p.locator('#undo').click();
    assert.ok((await linked.innerText()).includes(good));
    await name.fill(t.soap+' 2 kg');
    assert.equal(await linked.innerText(),'');
    assert.equal(await suggest.count(),0);
    assert.ok(await card.isHidden());
    checks+=2;
  }
  assert.deepEqual(errors,[]);
  console.log('PASS',checks,'offline receipt checks in 11 languages. Separate labels, manual linking, reload, undo and no external requests.');
} finally {await browser.close()}
