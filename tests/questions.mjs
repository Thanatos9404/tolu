// Browser-level replay of clarification states without making any AI requests.
import {chromium} from 'playwright';
import {mkdir} from 'node:fs/promises';
import {strict as assert} from 'node:assert';
import {helpByLanguage} from '../public/lib/help-words.js';
import {reasons} from '../public/lib/review.js';
import {questions} from '../public/lib/questions.js';

const base='http://127.0.0.1:8787',art='test-results/questions';
await mkdir(art,{recursive:true});
const browser=await chromium.launch({headless:true,channel:'chrome'});
const ctx=await browser.newContext({viewport:{width:320,height:590},reducedMotion:'reduce',serviceWorkers:'block',isMobile:true,hasTouch:true});
const page=await ctx.newPage();
page.setDefaultTimeout(4000);
let reason='stock',original='',count=0,errors=[],blocked=[];
const reject=route=>{blocked.push(new URL(route.request().url()).pathname);return route.abort();};
page.on('pageerror',e=>errors.push(e.message));
await ctx.route('**/*',async route=>{
  const req=route.request(),url=new URL(req.url());
  if(url.origin!==base)return reject(route);
  if(url.pathname==='/api/read'&&req.method()==='POST'){
    assert.equal(req.postDataJSON().text,original);
    const draft={name:'Milk',unit:'ml',need:1000,budget:7000,offers:[{size:500,price:3400},{size:1000,price:8000}]};
    if(reason!=='clear'&&reason!=='condition')draft.review=reason;
    count++;
    return route.fulfill({json:{draft,terms:{mixed:false,conditions:reason==='condition'}}});
  }
  if(req.method()!=='GET'||url.pathname.startsWith('/api/'))return reject(route);
  return route.continue();
});
const d=page.locator('dialog.tolu-dialog'),btn=(name,root=d)=>root.getByRole('button',{name,exact:true});
const tInput=d.locator('textarea');
async function fit(){
  const spills=await d.evaluate(n=>[n,...n.querySelectorAll('.tolu-pane,.tolu-row,.tolu-check,.tolu-original,p,button')].filter(e=>e.clientWidth>0&&e.scrollWidth>e.clientWidth+2).map(e=>e.className));
  assert.deepEqual(spills,[]);
}
try{
  for(const [lang,q] of Object.entries(questions)){
    const t=helpByLanguage[lang];
    await page.goto(base+'/packs/?lang='+lang+'&demo=atta');
    await btn(t.paste,page.locator('#assist')).click();
    const seq=reasons.filter(code=>!['stock','clear'].includes(code)).concat('stock');
    for(reason of seq){
      original=reason==='stock'?'1 L milk. 500 ml ₹34, 1 L ₹80. Only one small pack is left.':
        '1 L milk. <b>Do not guess this amount</b> '+'न'.repeat(120);
      await tInput.fill(original);
      await btn(t.readPrices).click();
      await btn(q.revise).waitFor();
      assert.equal(await d.locator('.tolu-check').textContent(),q[reason]);
      assert.equal(await btn(t.accept).count(),0);
      assert.equal(await d.locator('.tolu-original p').textContent(),original);
      assert.equal(await d.locator('.tolu-original b').count(),0);
      assert.ok(await d.locator('h2').evaluate(n=>document.activeElement===n));
      await fit();
      if(reason!=='stock'){
        await btn(q.revise).click();
        assert.ok(await tInput.evaluate(n=>document.activeElement===n));
        assert.equal(await tInput.inputValue(),original);
      }
    }
    if(['en','hi','te'].includes(lang))await page.screenshot({path:art+'/stock-'+lang+'.png'});
    await btn(q.manual).click();
    assert.ok(await page.isChecked('#limits'));
    assert.equal(await page.locator('#reference p').textContent(),original);
    assert.ok(await page.locator('#reference').isVisible());
    assert.equal(await page.locator('#need').inputValue(),'');
    assert.equal(await page.locator('#budget').inputValue(),'');
    assert.equal(await page.locator('#item').inputValue(),'');
    assert.equal(await page.locator('#offers input').evaluateAll(ns=>ns.some(n=>n.value!=='')),false);
    assert.equal(await page.locator('#plan-panel').isVisible(),false);
    assert.equal(await page.evaluate(s=>JSON.stringify([sessionStorage,localStorage]).includes(s),original),false);
    await page.locator('#undo').click();
    assert.equal(await page.locator('#reference p').textContent(),'');
    assert.equal(await page.locator('#pay').innerText(),'₹397');
    await btn(t.paste,page.locator('#assist')).click();
    original='Milk 1 L. Only one 500 ml pack costs ₹34, 1 L ₹80.';
    await tInput.fill(original);
    await btn(t.readPrices).click();
    await btn(q.revise).click();
    reason='clear';original='Milk 1 L, 500 ml ₹34, 1 L ₹80. Up to ₹70.';
    await tInput.fill(original);await btn(t.readPrices).click();
    await btn(t.accept).click();
    assert.equal(await page.locator('#pay').innerText(),'₹68');
    assert.equal(await page.locator('#reference p').textContent(),'');
    assert.equal(await page.locator('#limits').isChecked(),false);
    assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth+2),false);
    console.log('PASS',lang,seq.length,'questions · manual stock · undo · corrected note');
  }
  assert.equal(count,Object.keys(questions).length*(reasons.length+1));
  assert.deepEqual(errors,[]);assert.deepEqual(blocked,[]);
}finally{await browser.close();}
