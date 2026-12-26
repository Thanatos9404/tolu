/**
 * Test both tools at the narrowest supported width. Run
 *   node tests/dialogs.mjs [hi te ...]
 * with the existing keyless dev server at 127.0.0.1:8787.
 * Loads the app's JavaScript, blocks Internet requests, and mocks
 * the read/photo APIs. Does not test upstream service correctness.
 */
import {chromium} from 'playwright';
import {mkdir,writeFile} from 'node:fs/promises';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import assert from 'node:assert/strict';
import {helpByLanguage} from '../public/lib/help-words.js';
const base='http://127.0.0.1:8787',here=path.dirname(fileURLToPath(import.meta.url));
const reports=path.join(here,'..','test-results','dialogs');
await mkdir(reports,{recursive:true});
const browser=await chromium.launch({channel:'chrome',headless:true});
const result={browser:browser.version(),passed:[],errors:[],overflow:[],blocked:[],mocks:0,layouts:0};
const requested=new Set(process.argv.slice(2));
const settings={viewport:{width:320,height:640},isMobile:true,hasTouch:true,serviceWorkers:'block',reducedMotion:'reduce',deviceScaleFactor:1};
const ctx=await browser.newContext(settings);
await ctx.route('**/*', async route=>{
  const req=route.request(),url=new URL(req.url());
  if(url.origin!==base){result.blocked.push(url.origin);return route.abort();}
  if(/^\/api\/(read|photo)$/.test(url.pathname)&&req.method()==='POST'){
    const {kind}=req.postDataJSON();
    const draft=kind==='packs'?
      {unit:'g',name:'Atta',need:7000,budget:40000,offers:[{size:2000,price:11900},{size:5000,price:27800},{size:10000,price:50150}]}:
      {items:[{name:'Whole wheat atta 5 kg',price:27800,qty:1},{name:'Atta 2 kg',price:11900,qty:2}],total:51600,fees:0,discount:0,boxes:[[.44375,.48375],[.53875,.57875]]};
    result.mocks++;
    return route.fulfill({json:{draft,terms:{conditions:false,mixed:false}}});
  }
  if(req.method()!=='GET'||url.pathname.startsWith('/api/')){
    result.blocked.push(url.pathname);
    return route.abort();
  }
  return route.continue();
});
const page=await ctx.newPage();
page.setDefaultTimeout(3500);
let active='';
page.on('pageerror',e=>result.errors.push([active,e.message]));
const dialog=page.locator('dialog.tolu-dialog');
const btn=(name,root=dialog)=>root.getByRole('button',{name,exact:true});
async function inspect(stage){
  await page.evaluate(()=>document.fonts.ready);
  const wide=await dialog.evaluate(node=>[node,...node.querySelectorAll('.tolu-preview,.tolu-pane,.tolu-row,.tolu-head,button,textarea,p')]
    .filter(el=>el.clientWidth>0&&el.scrollWidth>el.clientWidth+2)
    .map(el=>[el.className||el.tagName,el.scrollWidth-el.clientWidth,el.textContent.slice(0,42)]));
  result.layouts++;
  if(wide.length){
    result.overflow.push([active,stage,wide]);
    await page.screenshot({path:path.join(reports,active+'-'+stage+'.png'),animations:'disabled'});
  }
}
async function openPanel(label){
  const opener=btn(label,page.locator('#assist'));
  await opener.focus();
  await page.keyboard.press('Enter');
  await dialog.waitFor();
  assert.ok(await dialog.locator('h2').evaluate(el=>document.activeElement===el),'Heading focus');
}
async function closePanel(label){
  await page.keyboard.press('Escape');
  await dialog.waitFor({state:'hidden'});
  assert.ok(await btn(label,page.locator('#assist')).evaluate(el=>document.activeElement===el),'Return focus');
}
try {
  for(const [lang,t] of Object.entries(helpByLanguage)){
    if(requested.size&&!requested.has(lang))continue;
    for(const kind of ['packs','bill']){
      active=lang+'-'+kind;
      const packs=kind==='packs',read=packs?t.readPrices:t.readBill;
      try{
        await page.goto(base+'/'+kind+'/?demo=atta&lang='+lang);
        await openPanel(t.paste);
        await btn(t.sample).click();
        assert.equal(await dialog.locator('textarea').inputValue(),packs?t.packExample:t.billExample);
        await inspect('paste');
        await btn(read).click();
        await btn(t.accept).waitFor();
        assert.ok((await dialog.locator('.tolu-preview').innerText()).includes(packs?'₹501.50':'₹119'));
        await inspect('review');
        await closePanel(t.paste);
        await openPanel(t.photo);
        await inspect('photo');
        await btn(t.sample).click();
        const top=dialog.locator('input[type=range]').first();
        await top.focus();
        await page.keyboard.press('ArrowRight');
        await inspect('crop');
        await btn(read).click();
        await btn(t.accept).waitFor();
        if(!packs)await dialog.locator('.tolu-preview button').last().click();
        await inspect('scan');
        await btn(t.back).click();
        assert.equal(await top.inputValue(),'1');
        await closePanel(t.photo);
        await openPanel(t.speak);
        await inspect('voice');
        await btn(packs?t.noteDemo:t.billDemo).click();
        await btn(t.transcribe).waitFor();
        await inspect('recording');
        await closePanel(t.speak);
        result.passed.push(active);
      }catch(e){
        result.errors.push([active,e.message.slice(0,220)]);
        await page.screenshot({path:path.join(reports,active+'-failure.png')});
      }
    }
  }
}finally{
  await browser.close();
  await writeFile(path.join(reports,'report.json'),JSON.stringify(result,null,2));
}
console.log({flows:result.passed.length,layouts:result.layouts,simulated:result.mocks,
  errors:result.errors.slice(0,3),overflow:result.overflow.slice(0,3),blocked:result.blocked});
if(!result.passed.length||result.errors.length||result.blocked.length||result.overflow.length)process.exitCode=1;
