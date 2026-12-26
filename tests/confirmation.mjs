// Run against the keyless dev server. External and assisted requests fail
// the test. Distinguish copied rows from independently checked receipt lines.
import {strict as assert} from 'node:assert';
import {mkdir} from 'node:fs/promises';
import {chromium} from 'playwright';
import {receiptCheck} from '../public/bill/confirmation.js';
import {words} from '../public/bill/words.js';
import {words as packWords} from '../public/packs/words.js';
import {languages} from '../public/lib/language.js';
import {helpWords} from '../public/lib/help-words.js';

const base='http://127.0.0.1:8787',out='test-results/verification';
await mkdir(out,{recursive:true});
const browser=await chromium.launch({channel:'chrome',headless:true});
const ctx=await browser.newContext({viewport:{width:320,height:650},isMobile:true,hasTouch:true,reducedMotion:'reduce',deviceScaleFactor:1});
const errors=[],blocked=[];
await ctx.route('**/*',route=>{
  const u=new URL(route.request().url());
  if (u.origin!==base||u.pathname.startsWith('/api/')||route.request().method()!=='GET'){
    blocked.push(u.pathname);return route.abort();
  }
  return route.continue();
});
const p=await ctx.newPage();
p.on('pageerror',e=>errors.push(e.message));
p.setDefaultTimeout(6500);
const id=name=>p.locator('#'+name);
const txt=name=>id(name).innerText();
const visible=name=>id(name).isVisible();
const checks=async ()=>{
  const width=await p.evaluate(()=>document.documentElement.scrollWidth-innerWidth);
  assert.ok(width<=2,'width '+width);
  const clipped=await p.locator('#answer,#copy-check,#check,#confirm-label,#finding,#meaning,#copied-label').evaluateAll(els=>els.filter(e=>e.clientWidth>0&&e.scrollWidth>e.clientWidth+2).map(e=>e.id));
  assert.deepEqual(clipped,[]);
};
async function quiet(){
  assert.equal(await visible('speak'),false);
  assert.equal(await visible('counter-open'),false);
  assert.equal(await id('ask-shopkeeper').locator('summary').count(),0);
  assert.equal(await id('changes').locator('button').count(),0);
}
async function typeTotal(value){
  await id('total').fill(value);
  await id('check').click();
}
async function field(k,v){
  await p.locator('[data-path="items.1.'+k+'"]').fill(v);
}
try{
  for(const width of [320,355,390,760,1120]){
    await p.setViewportSize({width,height:710});
    await p.goto(base+'/');
    const list=p.locator('header a[href="/list/"]');
    assert.ok(await list.isVisible());
    const b=await list.boundingBox();
    assert.ok(b.x>=0&&b.x+b.width<=width && b.y+b.height<120);
    assert.ok(await p.evaluate(()=>{
      const els=Array.from(document.querySelectorAll('header a')).filter(a=>a.offsetWidth).map(a=>a.getBoundingClientRect());
      return els.every((r,i)=>!i||r.left>=els[i-1].right);
    }));
    if(width===390)await p.screenshot({path:out+'/mobile.png'});
  }
  await p.waitForFunction(()=>navigator.serviceWorker?.controller);
  await p.setViewportSize({width:320,height:666});
  await ctx.setOffline(true);
  for(const lang of Object.keys(languages)){
    await p.goto(base+'/packs/?demo=atta&lang='+lang);
    await p.locator('#assist .tolu-local').waitFor();
    assert.equal(await p.locator('#assist .tolu-local').innerText(),helpWords(lang).err_unavailable);
    assert.equal(await id('assist').locator('button:not(.tolu-replay)').count(),0);
    assert.equal(await id('assist').locator('.tolu-replay').count(),1);
    await id('send').click();
    await id('copy-plan').click();
    const t=words(lang),copy=receiptCheck[lang];
    assert.equal(await p.locator('#assist .tolu-local').innerText(),helpWords(lang).err_unavailable);
    assert.equal(await txt('copied-label'),copy[0]);
    assert.equal(await txt('confirm-label'),copy[1]);
    assert.equal((await txt('check')).trim(),copy[3]);
    assert.equal(await id('lines-verified').isChecked(),false);
    await typeTotal('397');
    assert.equal(await id('answer').getAttribute('data-tone'),'pending');
    assert.equal(await txt('figure'),'₹397');
    assert.equal(await txt('meaning'),t.matches);
    assert.equal(await txt('finding'),copy[2]);
    await quiet();await checks();
    if(lang==='en')await p.screenshot({path:out+'/totals.png',fullPage:true});
    await typeTotal('402');
    assert.equal(await txt('figure'),'₹5');
    assert.equal(await txt('meaning'),t.more);
    assert.equal(await txt('finding'),copy[2]);
    await quiet();
    if(lang==='hi')await p.screenshot({path:out+'/above-hi.png'});
    await field('qty','2');
    await typeTotal('516');
    await quiet();
    assert.equal(await txt('figure'),'₹119');
    await id('lines-verified').check();
    assert.equal((await txt('check')).trim(),t.check);
    await typeTotal('516');
    assert.equal(await txt('figure'),'₹119');
    assert.ok(await visible('speak'));
    assert.ok(await visible('counter-open'));
    const pack=packWords(lang);
    assert.ok((await txt('changes')).includes(pack.flour+' 2 '+pack.kg),lang);
    await checks();
    await field('qty','1');
    assert.equal(await id('lines-verified').isChecked(),false);
    await quiet();
    await p.reload();
    assert.equal(await id('lines-verified').isChecked(),false);
    await typeTotal('397');
    await quiet();
    await id('lines-verified').focus();
    await p.keyboard.press('Space');
    assert.equal(await id('answer').getAttribute('data-tone'),'good');
    assert.equal(await txt('finding'),t.mathOK);
    await id('lines-verified').uncheck();
    await quiet();
    await id('clear').click();
    assert.ok(!await visible('copy-check'));
    console.log('PASS',lang,'offline · totals · ₹5 · ₹119 · edit · reload · verify · reset');
  }
  await ctx.setOffline(false);
  await id('assist').locator('button').first().waitFor();
  await p.selectOption('#language','en');
  await id('assist').getByText('Paste text',{exact:true}).click();
  await p.locator('dialog textarea').fill('Keep this draft');
  await ctx.setOffline(true);
  await p.locator('#assist .tolu-local').waitFor();
  assert.equal(await p.locator('dialog textarea').inputValue(),'Keep this draft');
  await p.getByRole('button',{name:'Read bill',exact:true}).click();
  assert.equal(await p.locator('dialog .tolu-message.bad').innerText(),helpWords('en').err_unavailable);
  await ctx.setOffline(false);
  await id('assist').locator('button').first().waitFor();
  assert.equal(await p.locator('dialog textarea').inputValue(),'Keep this draft');
  assert.deepEqual(errors,[]);assert.deepEqual(blocked,[]);
  console.log('PASS mobile navigation, reconnection, preserved draft and no server activity');
}catch(e){await p.screenshot({path:out+'/failure.png',fullPage:true});throw e;}
finally{await browser.close()}
