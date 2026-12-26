// The first page loads from the selected server. Subsequent comparisons
// run offline. An optional local-only simulation uses a recorded Hindi draft.
import { chromium } from 'playwright';
import { readFile } from 'node:fs/promises';
import assert from 'node:assert/strict';
import { words, dictionaries } from '../public/bill/words.js';
import { helpWords } from '../public/lib/help-words.js';
import { replayWords } from '../public/bill/replay-words.js';
const base=process.argv.find(a=>/^https?:/.test(a))||'http://127.0.0.1:8787';
const local = new URL(base).hostname==='127.0.0.1';
const recorded=JSON.parse(await readFile(new URL('./synthetic-bill-hi.json',import.meta.url),'utf8'));
const browser=await chromium.launch({channel:'chrome',headless:true});
const errors=[];
let checks=0, simulated=0;
try{
  const ctx=await browser.newContext({viewport:{width:320,height:600},isMobile:true,hasTouch:true,reducedMotion:'reduce'});
  await ctx.route('**/*',r=>{
    const req=r.request(),u=new URL(req.url());
    if(u.origin===base){
      if(req.method()==='GET' && !u.pathname.startsWith('/api/'))return r.continue();
      if(local && req.method()==='POST' && u.pathname==='/api/read' && req.postDataJSON().kind==='bill'){
        simulated++;
        return r.fulfill({json:{draft:recorded.draft}});
      }
    }
    errors.push(req.method()+' '+u.pathname);return r.abort();
  });
  const p=await ctx.newPage();
  p.setDefaultTimeout(7000);
  p.on('pageerror',err=>errors.push(err.message));
  const q=s=>p.locator(s), click=s=>q(s).click(), text=s=>q(s).innerText();
  const row=i=>q('#items .shopping-line').nth(i);
  const choose=(i,k)=>row(i).locator('[data-basis='+k+']');
  const fill=(i,key,value)=>row(i).locator('.'+key).fill(value);
  const price=i=>row(i).locator('.price');
  const check=async label=>{
    const overflow=await p.evaluate(()=>[document.documentElement,...document.querySelectorAll(
      '.paper,.shopping-line,.basis-control,.basis-option,.basis-hint,.round-panel,.row-buttons,#extras-toggle,#round-sign,#answer,.finding,.duplicate-note,.tolu-preview,.tolu-preview p,.tolu-basis span')]
      .filter(e=>e.clientWidth>0&&e.scrollWidth>e.clientWidth+3)
      .map(e=>[e.id||e.className,e.scrollWidth-e.clientWidth]));
    assert.deepEqual(overflow,[],label);checks++;
  };
  const shot=async(selector,file)=>{
    if(!process.argv.includes('--screenshots'))return;
    await q(selector).screenshot({path:'test-results/amounts/'+file+'.png',animations:'disabled'});
  };
  await p.goto(base+'/bill/?demo=paper&lang=en');
  await p.waitForFunction(()=>navigator.serviceWorker?.controller);
  await p.waitForFunction(()=>document.getElementById('paper-photo').naturalWidth>100);
  await ctx.setOffline(true);
  const paper=lang=>p.goto(base+'/bill/?demo=paper&lang='+lang);
  for(const lang of Object.keys(dictionaries)){
    const t=words(lang);
    if(lang!=='en')await paper(lang);
    assert.equal(await price(0).inputValue(),'100');
    assert.equal(await row(0).locator('.qty').inputValue(),'3');
    assert.equal(await row(0).locator('output').innerText(),'₹100');
    assert.equal(await price(1).isDisabled(),true);
    assert.equal(await text('#estimate'),'—');
    assert.equal(await q('#roundOff').inputValue(),'−0.45');
    assert.ok((await text('#paper')).includes(replayWords[lang].saved));
    assert.ok(await q('#paper-photo').evaluate(img=>img.naturalWidth>0));
    for (const width of [320,390,430,820,822,1360]) {
      await p.setViewportSize({width,height:width>820?920:785});
      await p.waitForFunction(compact=>document.querySelector('#paper').parentElement.classList.contains('workspace')===compact,width<=820);
      assert.equal(await q('#paper-text').isVisible(),width<=460);
      if(width<=460)assert.ok((await text('#paper-text')).includes('₹179'));
      await check('review '+lang+' '+width);
      if(lang==='en'&&width===1360)await shot('.workspace','paper');
      if(lang==='hi'&&width===390)await shot('#receipt-form','hi');
    }
    await p.setViewportSize({width:320,height:640});
    await click('#check');
    assert.equal(await text('#error'),t.basis);
    assert.ok(await choose(1,'each').evaluate(e=>e===document.activeElement));
    await p.keyboard.press('Enter');
    assert.equal(await text('#estimate'),'₹186');
    await click('#check');
    assert.equal(await text('#figure'),'₹7');
    assert.equal(await q('#answer').getAttribute('data-tone'),'review');
    await choose(1,'line').click();
    assert.equal(await text('#figure'),'₹179');
    assert.equal(await q('#answer').getAttribute('data-tone'),'good');
    assert.ok((await text('#finding')).includes(t.unknownRate));
    assert.ok((await text('#finding')).includes('−₹0.45'));
    assert.equal((await text('#finding')).split('₹').length,2);
    assert.ok(await q('#counter-open').isHidden());
    await check('resolved '+lang);
    await click('#undo');
    assert.equal(await text('#figure'),'₹7');
    await choose(1,'line').click();
    await p.reload();
    assert.equal(await price(1).inputValue(),'77');
    assert.equal(await text('#figure'),'₹179');
    await click('#round-sign');
    assert.equal(await text('#estimate'),'₹179.90');
    await click('#undo');
    assert.equal(await text('#figure'),'₹179');
    assert.equal(await q('#roundOff').inputValue(),'−0.45');
    assert.equal(await price(1).inputValue(),'77');
    await q('#roundOff').fill('−45 पैसे');
    assert.equal(await text('#estimate'),'₹179');
    await q('#total').fill('179.01');
    assert.equal(await text('#figure'),'₹0.01');
    await q('#roundOff').fill('−−0.45');
    await click('#check');
    assert.equal(await text('#error'),t.roundError);
    assert.ok(await q('#roundOff').evaluate(e=>e===document.activeElement));
    await check('rounding '+lang);
  }
  console.log('PASS',checks,'offline layouts, 11 interfaces, fixed line amounts, conflict, rounding, sign button, undo and reload.');
  await paper('en');
  await choose(1,'line').click();
  await click('#check');
  await click('#plan-toggle');
  const setPlanned = async(i,name,qty,price)=>{
    for (const [k,v] of Object.entries({name,qty,price}))await q('[data-path="expected.'+i+'.'+k+'"]').fill(v);
  };
  await setPlanned(0,'Biscuits 80 g','3','33');
  await click('#plan-add');
  await setPlanned(1,'Soap 100 g','2','40');
  await click('#plan-done');
  assert.equal(await text('#meaning'),words('en').differentLines);
  assert.equal(await text('#figure'),'₹179');
  assert.match(await text('#changes'),/₹99/);
  assert.ok(await q('#counter-open').isHidden());
  await click('#clear');
  await fill(0,'price','50');
  await click('#extras-toggle');
  await q('#roundOff').fill('200');
  await q('#total').fill('250');
  await click('#check');
  assert.equal(await text('#figure'),'₹250');
  assert.ok(await q('#round-alert').isVisible());
  assert.equal(await text('#meaning'),words('en').checkRound);
  assert.ok((await text('#finding')).includes(words('en').largeRound));
  assert.equal(await q('#answer').getAttribute('data-tone'),'review');
  assert.ok(await q('#counter-open').isHidden());
  await p.goto(base+'/bill/?demo=atta&lang=en');
  assert.match(await text('#plan-summary'),/Atta 2 kg/);
  assert.equal(await q('#plan-summary .plan-line').count(),2);
  await choose(1,'line').click();
  assert.equal(await price(1).inputValue(),'');
  await fill(1,'price','238');
  assert.equal(await text('#estimate'),'₹516');
  assert.ok(await q('#counter-open').isHidden());
  await fill(1,'qty','1');
  assert.equal(await text('#estimate'),'₹516');
  assert.ok((await text('#changes')).includes(words('en').change));
  await choose(1,'each').click();
  assert.equal(await price(1).inputValue(),'119');
  await click('#clear');
  assert.ok(await q('#try-paper').isVisible());
  await click('#try-paper');
  assert.equal(await price(1).isDisabled(),true);
  await choose(1,'line').click();
  await click('#undo');
  assert.ok(await choose(1,'each').evaluate(e=>e===document.activeElement));
  await choose(1,'line').click();
  await fill(1,'name','Pears');
  await choose(1,'each').click();
  assert.equal(await price(1).inputValue(),'');
  await click('#example');
  await choose(1,'line').click();
  await click('#example');
  assert.ok(await q('#paper summary').evaluate(e=>e===document.activeElement));
  assert.equal(await price(1).isDisabled(),true);
  await click('#clear');
  await p.reload();
  assert.equal(await q('#total').inputValue(),'');
  await fill(0,'qty','3');
  await choose(0,'line').click();
  await fill(0,'price','100');
  await q('#total').fill('100');
  await click('#check');
  assert.equal(await text('#estimate'),'₹100');
  assert.equal(await text('#figure'),'₹100');
  await choose(0,'each').click();
  assert.equal(await price(0).inputValue(),'');
  await fill(0,'price','33.33');
  assert.equal(await text('#figure'),'₹0.01');
  await choose(0,'line').click();
  assert.equal(await price(0).inputValue(),'100');
  assert.equal(await text('#figure'),'₹100');
  console.log('PASS editable basis retains both prices separately, unresolved amounts stay empty. The plan and receipt remain separate.');
  if (local) {
    await ctx.setOffline(false);
    await click('#clear');
    const hw=helpWords('en'),dlg=q('dialog.tolu-dialog');
    const button=(e,name)=>e.getByRole('button',{name,exact:true});
    await button(q('#assist'),hw.paste).click();
    await dlg.locator('textarea').fill(recorded.input);
    await button(dlg,hw.readBill).click();
    await dlg.locator('.tolu-preview').waitFor();
    assert.ok((await dlg.innerText()).includes(replayWords.en.duplicate));
    await check('repeated draft');
    await button(dlg,hw.accept).click();
    assert.equal(await q('#items .duplicate-note:visible').count(),1);
    await choose(2,'line').click();
    await click('#check');
    assert.equal(await text('#estimate'),'₹263');
    assert.equal(await text('#figure'),'₹84');
    assert.ok(await q('#counter-open').isHidden());
    await row(1).locator('.remove').click();
    assert.equal(await q('#items .duplicate-note:visible').count(),0);
    assert.equal(await text('#estimate'),'₹179');
    assert.equal(await text('#figure'),'₹179');
    await click('#undo');
    assert.equal(await q('#items .duplicate-note:visible').count(),1);
    assert.equal(simulated,1);
    console.log('PASS recorded Hindi extraction, ₹84 repeated item, original row correction, undo and one local mock.');
  }
  assert.deepEqual(errors,[]);
}finally{await browser.close()}
