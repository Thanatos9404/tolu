import { chromium } from 'playwright';
import { mkdir } from 'node:fs/promises';
import assert from 'node:assert/strict';
const base = process.argv[2] || 'http://127.0.0.1:8787';
assert.ok(['http://127.0.0.1:8787', 'https://tolu.ringback-cloud.workers.dev'].includes(base));
const browser = await chromium.launch({channel:'chrome', headless:true});
const path='test-results/practice';
await mkdir(path,{recursive:true});
const errors=[];
try {
 for (const width of [390, 320, 360, 768, 1024, 1360]) {
  const ctx=await browser.newContext({viewport:{width,height:width<500?844:920},reducedMotion:'reduce',hasTouch:width<500,isMobile:width<500});
  const p=await ctx.newPage();
  p.setDefaultTimeout(8500);
  p.on('pageerror',e=>errors.push(e.message));
  p.on('request',r=>{if(r.method()!=='GET'||/\/api\//.test(r.url()))errors.push(r.method()+' unexpected URL');});
  await p.goto(base+'/practice/');
  await p.locator('#practice').waitFor({state:'visible'});
  await p.evaluate(async()=>{await document.fonts.ready; await navigator.serviceWorker.ready;});
  const check=async (id, expected) => assert.equal(await p.locator('#'+id).innerText(),expected,id);
  const layout=async (name)=>{
    await p.evaluate(()=>scrollTo({top:0,behavior:'instant'}));
    const switchUsable=await p.locator('#practice-language').evaluate(e=>{
      const s=getComputedStyle(e);
      return s.color!==s.backgroundColor && e.clientHeight>=40 && e.textContent.length>0;
    });
    assert.ok(switchUsable,'Language switch text must be visible');
    const issues=await p.evaluate(()=>[...document.querySelectorAll('#practice *')].filter(e=>e.clientWidth&&e.scrollWidth>e.clientWidth+2).map(e=>e.id||e.className||e.tagName));
    await p.screenshot({path:path+'/'+width+'-'+name+'.png',fullPage:true});
    assert.deepEqual(issues,[],width+' '+name+' '+issues.join(', '));
    assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
  };
  const click=id=>p.locator('#'+id).click();
  const button=i=>p.locator('.add').nth(i);
  await button(2).press('Enter');
  await check('total','₹501.50');
  await check('left','₹101.50 over budget');
  await p.locator('#reset').press('Enter');
  assert.equal(await p.evaluate(()=>document.activeElement.id),'reset');
  await button(0).click();await button(1).click();
  await check('total','₹397');
  await check('qty','7 kg');await check('left','₹3 left');
  await layout('atta');
  await click('swap');
  await check('left','₹7 over budget');
  await click('show');
  await check('missing','1 kg short');await check('total','₹357');
  await click('practice-language');
  await check('missing','1 किलो कम');
  await layout('tight');
  await p.locator('[data-kind=milk]').click();
  await check('total','₹0');
  await click('show');
  await check('total','₹68');
  await check('qty','1 लीटर');
  await click('swap');
  await check('total','₹34');
  await check('missing','500 मिली कम');
  await check('left','₹35 बचे');
  await layout('last');
  assert.equal(await button(0).getAttribute('aria-disabled'),'true');
  await click('practice-language');
  await click('swap');
  await button(0).press('Space');
  await check('total','₹68');await check('left','₹1 left');
  await layout('milk');
  await p.evaluate(()=>sessionStorage.setItem('tolu.packs.v1','saved earlier'));
  await ctx.setOffline(true);
  for(const [round,cost] of [['milk','₹68'],['last','₹34'],['atta','₹397'],['tight','₹357']]) {
    await p.goto(base+'/practice/?round='+round);
    await click('show');await check('total',cost);
    await click('edit');await p.locator('#pay').waitFor({state:'visible'});
    await check('pay',cost);
    assert.equal(await p.evaluate(()=>sessionStorage.getItem('tolu.packs.v1')),'saved earlier');
  }
  await ctx.close();
  console.log('PASS practice · '+width+'px · Hindi, English, keyboard, four offline handoffs');
 }
 assert.deepEqual(errors,[]);
} finally {await browser.close();}
