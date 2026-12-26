// One GET-only load, then all comparisons run offline. A total match must
// never imply that every packet came through at the planned price.
import { chromium } from 'playwright';
import { strict as assert } from 'node:assert';
import { languages } from '../public/lib/language.js';
import { words } from '../public/bill/words.js';

const base=process.argv.find(v=>/^https?:/.test(v))||'http://127.0.0.1:8787';
const browser=await chromium.launch({channel:'chrome',headless:true});
const issues=[];
try{
  const ctx=await browser.newContext({viewport:{width:390,height:800},isMobile:true,hasTouch:true,reducedMotion:'reduce'});
  await ctx.route('**/*',r=>{
    const req=r.request(),url=new URL(req.url());
    if(req.method()==='GET' && url.origin===base && !url.pathname.startsWith('/api/'))return r.continue();
    issues.push(url.pathname);
    return r.abort();
  });
  await ctx.addInitScript(()=>Object.defineProperty(window,'speechSynthesis',{value:{getVoices:()=>[]}}));
  const p=await ctx.newPage();
  p.setDefaultTimeout(6800);
  p.on('pageerror',err=>issues.push(err.message));
  const id=n=>p.locator('#'+n), text=n=>id(n).innerText();
  const field=(row,k)=>p.locator('[data-path="items.'+row+'.'+k+'"]');
  const save=async name=>{
    if(!process.argv.includes('--screenshots'))return;
    await id('answer').scrollIntoViewIfNeeded();
    await id('answer').screenshot({path:'test-results/rates/'+name+'.png',animations:'disabled'});
  };
  await p.goto(base+'/list/?demo=trip&lang=en');
  await p.waitForFunction(()=>navigator.serviceWorker?.controller);
  await ctx.setOffline(true);
  await id('checkout').click();
  await id('copy-plan').click();
  await field(2,'qty').fill('1');
  await field(2,'price').fill('25');
  await id('add').click();
  await field(4,'name').fill('Milk 500 ml');
  await field(4,'price').fill('37');
  await id('total').fill('493');
  await id('check').click();
  assert.equal(await id('answer').getAttribute('data-tone'),'pending');
  assert.ok(await id('changes').isHidden());
  await id('edit').click();
  await id('lines-verified').check();
  await id('check').click();
  assert.equal(await text('meaning'),words('en').samePricesTotal);
  assert.equal(await text('figure'),'₹493');
  assert.ok(await id('counter-open').isHidden());
  assert.match(await text('changes'),/2 × ₹31[^\n]*1 × ₹25 \+ 1 × ₹37/);
  await save('trip');
  await p.locator('#changes .change').click();
  assert.ok(await field(2,'price').evaluate(el=>el===document.activeElement));

  let checks=0;
  for(const lang of Object.keys(languages)){
    const t=words(lang);
    await p.goto(base+'/bill/?demo=milk&lang='+lang);
    assert.equal(await text('meaning'),t.samePricesTotal);
    assert.equal(await text('figure'),'₹62');
    assert.equal(await id('answer').getAttribute('data-tone'),'review');
    assert.match(await text('changes'),/₹31/);
    assert.match(await text('changes'),/₹25 \+ 1 × ₹37/);
    assert.ok(await id('counter-open').isHidden());
    await id('speak').click();
    const caption=await p.locator('.tolu-read-status').innerText();
    for (const price of [31,25,37]) assert.ok(caption.includes(String(price)),lang+' '+caption);
    for(const width of [320,360,390,768,1280]){
      await p.setViewportSize({width,height:760});
      const problems=await p.evaluate(async()=>{
        await document.fonts.ready;
        const checks=['#answer','#changes','#meaning','.change','.change-meta','.repeat'];
        const bad=checks.filter(s=>{
          const n=document.querySelector(s);
          return !n || !n.clientWidth || n.clientWidth+1<n.scrollWidth;
        });
        if(document.documentElement.scrollWidth>innerWidth+1)bad.push('viewport');
        return bad;
      });
      assert.deepEqual(problems,[],lang+' '+width);
      checks++;
      if(width===390 && ['hi','en'].includes(lang))await save(lang);
    }
    await field(0,'price').fill('31');await field(1,'price').fill('31');
    await id('check').click();
    assert.equal(await text('meaning'),t.equal);
    assert.equal(await id('changes').locator('.change').count(),0);
    assert.equal(await id('changes').locator('.repeat').count(),1);
    await id('example').click();
    assert.equal(await text('meaning'),t.samePricesTotal);
  }
  await p.goto(base+'/bill/?demo=milk&lang=en');
  for(const i of [0,1]){
    await field(i,'qty').fill('0.5');
    await field(i,'price').fill('1.01');
  }
  await id('plan-toggle').click();
  await p.locator('[data-path="expected.0.qty"]').fill('1');
  await p.locator('[data-path="expected.0.price"]').fill('1.01');
  await id('plan-done').click();
  await id('total').fill('1.02');await id('check').click();
  assert.equal(await text('figure'),'₹0.01');
  assert.match(await text('changes'),/Rounding on separate lines/);
  assert.doesNotMatch(await text('changes'),/Price changed/);
  assert.deepEqual(issues,[]);
  console.log('PASS '+checks+' price checks, family list, original total, offsetting prices, targeted editing, one paisa rounding and no uploads.');
}finally{await browser.close();}
