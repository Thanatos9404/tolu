// Run all 23 saved samples with the network disconnected. The optional
// fresh-response interaction is tested locally by intercepting the POST.
import { strict as assert } from 'node:assert';
import { chromium } from 'playwright';
import { shelfSamples } from '../public/lib/shelf-samples.js';
import { sampleAction, exampleWords } from '../public/lib/example-words.js';
import { helpWords } from '../public/lib/help-words.js';
import { langTag, languages } from '../public/lib/language.js';

const base=process.argv.find(v=>/^https?:/.test(v))||'http://127.0.0.1:8787';
const b=await chromium.launch({channel:'chrome',headless:true});
const fail=[],sent=[];
let layouts=0;
try {
  const ctx=await b.newContext({viewport:{width:360,height:740},isMobile:true,hasTouch:true,reducedMotion:'reduce'});
  const inspect=async r=>{
    const req=r.request(),u=new URL(req.url());
    if(u.origin===base&&req.method()==='GET'&&!u.pathname.startsWith('/api/'))return r.continue();
    fail.push(req.method()+' '+u.pathname);
    return r.abort();
  };
  await ctx.route('**/*',inspect);
  const p=await ctx.newPage();
  p.setDefaultTimeout(6500);
  p.on('pageerror',e=>fail.push(e.message));
  const el=q=>p.locator(q),click=q=>el(q).click(),txt=q=>el(q).innerText();
  const d=el('dialog.tolu-dialog[open]'), area=d.locator('textarea'), lang=d.locator('select');
  const press=name=>d.getByRole('button',{name,exact:true}).click();
  const snap=async name=>{
    if(process.argv.includes('--screenshots'))await p.screenshot({path:'test-results/book/'+name+'.png',animations:'disabled'});
  };
  const check=async tag=>{
    const errors=await p.evaluate(async()=>{
      await document.fonts.ready;
      const bad=[];
      const nodes='dialog[open],dialog[open] :is(button,h2,.tolu-pane,p,select,label,summary,.shelf-actions),#mark,.section-title,#pay,#take,#summary';
      for (const n of document.querySelectorAll(nodes)){
        if(!n.clientWidth)continue;
        if(n.scrollWidth>n.clientWidth+3)bad.push([n.tagName,n.id,n.className,n.scrollWidth-n.clientWidth]);
      }
      if(document.documentElement.scrollWidth>innerWidth+2)bad.push(['page',innerWidth]);
      return bad;
    });
    assert.deepEqual(errors,[],tag+' '+JSON.stringify(errors));
    layouts++;
  };
  await p.goto(base+'/?lang=hi');
  await p.waitForFunction(()=>navigator.serviceWorker?.controller);
  await ctx.setOffline(true);
  await p.selectOption('#lang','ta');
  assert.equal(await txt('#notes-link'),sampleAction.hi);
  const url=new URL(await el('#notes-link').getAttribute('href'),base);
  assert.equal(url.searchParams.get('lang'),'hi');
  assert.equal(url.searchParams.get('note'),'ta');
  await click('#notes-link');
  await d.waitFor();
  assert.equal(await lang.inputValue(),'ta');
  assert.equal(await area.inputValue(),shelfSamples.ta.text);
  assert.equal(await p.locator('html').getAttribute('lang'),'hi');
  assert.ok(!p.url().includes('note='));
  await p.keyboard.press('Escape');
  await d.waitFor({state:'hidden'});

  // Opening and then cancelling an example must preserve the previous shelf.
  await p.goto(base+'/packs/?demo=milk&lang=en');
  await el('#budget').fill('75.25');
  const saved=()=>p.evaluate(()=>sessionStorage.getItem('tolu.packs.v1'));
  const before=await saved();
  await click('#assist .tolu-replay');
  await lang.selectOption('sat');
  await press(exampleWords.en.savedDraft);
  await p.keyboard.press('Escape');
  assert.equal(await saved(),before);

  for (const [i,[code,sample]] of Object.entries(shelfSamples).entries()){
    const ui=Object.keys(languages)[i%11];
    const w=exampleWords[ui],t=helpWords(ui);
    await p.goto(base+'/packs/?lang='+ui+'&note='+code);
    await d.waitFor();
    assert.equal(await lang.locator('option').count(),23);
    assert.equal(await lang.inputValue(),code);
    assert.equal(await area.inputValue(),sample.text);
    assert.equal(await area.getAttribute('lang'),langTag(code));
    assert.equal(await d.locator('[data-online]').isVisible(),false);
    if(['ur','ks','sd'].includes(code))assert.equal(await area.evaluate(e=>getComputedStyle(e).direction),'rtl');
    assert.equal(await d.locator('h2').innerText(),w.exampleNote);
    for(const width of [320,390,1024]){
      await p.setViewportSize({width,height:width===320?620:815});
      await check('entry '+code+' '+width);
      if(width===390&&['te','mni','ur','sat','hi'].includes(code))await snap(code);
    }
    await press(w.savedDraft);
    assert.equal(await txt('dialog[open] h2'),w.fromSample);
    assert.equal(await txt('.saved-source'),w.savedHint);
    assert.equal(await txt('.tolu-original p'),sample.text);
    assert.match(await txt('.tolu-preview'),/₹501\.50/);
    assert.equal(await d.locator('.tolu-reminder').count(),sample.draft.advisory?1:0);
    for(const width of [1024,320,390]){
      await p.setViewportSize({width,height:width===320?620:815});
      await check('review '+code+' '+width);
      if(width===390 && ['te','mni','ur','sat','hi'].includes(code))await snap(code+'-review');
    }
    await press(t.back);
    assert.equal(await area.inputValue(),sample.text);
    assert.equal(await lang.inputValue(),code);
    await press(w.savedDraft);
    await press(t.accept);
    assert.equal(await txt('#pay'),'₹397',code);
    assert.equal(await el('#item').inputValue(),sample.draft.name);
    assert.equal(await txt('#mark'),w.fromSample);
    assert.equal(await el('#need').inputValue(),'7');
    assert.equal(await el('#budget').inputValue(),'400');
    assert.equal(await el('#language').inputValue(),ui);
    await check('accepted '+code);
    await click('#undo');
    assert.equal(await el('#budget').inputValue(),'75.25');
    assert.equal(await saved(),before);
  }
  await p.goto(base+'/packs/?lang=en&note=bn');
  await d.waitFor();
  await area.fill('My own shelf note');
  assert.equal(await d.locator('.shelf-actions:not([data-online])').isHidden(),true);
  await lang.selectOption('hi');
  assert.equal(await txt('.shelf-confirm p'),exampleWords.en.replaceNote);
  await p.locator('.shelf-confirm button').first().click();
  assert.equal(await area.inputValue(),'My own shelf note');
  assert.equal(await lang.inputValue(),'bn');
  await lang.selectOption('sd');
  await click('.shelf-confirm .tolu-primary');
  assert.equal(await area.inputValue(),shelfSamples.sd.text);
  await ctx.setOffline(false);
  await d.locator('[data-online]').waitFor();
  await ctx.setOffline(true);
  await d.locator('[data-online]').waitFor({state:'hidden'});
  assert.equal(await area.inputValue(),shelfSamples.sd.text);
  await d.locator('.tolu-close').click();
  await p.goto(base+'/packs/?lang=en&note=unknown');
  assert.equal(await d.count(),0);
  assert.equal(await saved(),before);
  await ctx.close();

  // No live APIs. Exercise errors, resuming an edit and the distinction
  // between fresh and recorded using a local synthetic service stub.
  if(new URL(base).hostname==='127.0.0.1'){
    const local=await b.newContext({viewport:{width:360,height:765},serviceWorkers:'block',reducedMotion:'reduce'});
    await local.route('**/*',r=>{
      const req=r.request();
      if(req.url()===base+'/api/read'&&req.method()==='POST'){
        sent.push(req.postDataJSON());
        if(sent.length===1)return r.fulfill({status:503,json:{error:'unavailable'}});
        const sample=shelfSamples.en;
        return r.fulfill({json:{draft:{...sample.draft,budget:40500},terms:sample.terms}});
      }
      return inspect(r);
    });
    const q=await local.newPage();
    q.setDefaultTimeout(6500);
    q.on('pageerror',e=>fail.push(e.message));
    await q.goto(base+'/packs/?lang=en');
    const dialog=q.locator('dialog.tolu-dialog[open]');
    const btn=name=>dialog.getByRole('button',{name,exact:true});
    const input=dialog.locator('textarea');
    await q.getByRole('button',{name:'Paste text',exact:true}).click();
    await input.fill('Do not send this old note');
    await btn(sampleAction.en).click();
    await dialog.locator('select').selectOption('te');
    await btn('Back').click();
    assert.equal(await input.inputValue(),'Do not send this old note');
    await btn(sampleAction.en).click();
    assert.equal(sent.length,0);
    await btn(exampleWords.en.liveButton).click();
    await dialog.locator('.tolu-message.bad').waitFor();
    assert.equal(await input.inputValue(),shelfSamples.en.text);
    assert.equal(await btn(exampleWords.en.savedDraft).isVisible(),true);
    const changed=shelfSamples.en.text.replace('₹400','₹405');
    await input.fill(changed);
    assert.equal(await btn(exampleWords.en.savedDraft).count(),0);
    await btn(exampleWords.en.liveButton).click();
    await dialog.locator('.tolu-preview').waitFor();
    assert.match(await dialog.locator('.tolu-measures').innerText(),/405/);
    assert.equal(await dialog.locator('.saved-source').count(),0);
    assert.deepEqual(sent,[{kind:'packs',text:shelfSamples.en.text},{kind:'packs',text:changed}]);
    await btn('Back').click();
    assert.equal(await input.inputValue(),changed);
    await btn(exampleWords.en.liveButton).click();
    await btn('Use these numbers').click();
    assert.equal(await q.locator('#budget').inputValue(),'405');
    assert.notEqual(await q.locator('#mark').innerText(),exampleWords.en.fromSample);
    await local.close();
  }
  assert.deepEqual(fail,[]);
  console.log('PASS',layouts,'layouts · 23 notes · 11 interfaces · ₹397 from every saved record · undo, RTL and edits · simulated requests',sent.length);
}finally{await b.close();}
