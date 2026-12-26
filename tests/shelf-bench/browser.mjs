// Route the recorded, synthetic drafts through the real mobile UI. The only
// server requests here are local GETs. Never send case IDs or answers to AI.
import {chromium} from 'playwright';
import {strict as assert} from 'node:assert';
import {mkdir,readFile,writeFile} from 'node:fs/promises';
import {trial} from './score.mjs';
import {cases} from '../language-bench/bench.mjs';
import {guardNote,packText} from '../../src/pack-text.js';
import {normalizeMoney} from '../../src/sarvam.js';
import {languages} from '../../public/lib/language.js';
import {helpWords} from '../../public/lib/help-words.js';
import {reviewOf} from '../../public/lib/review.js';
import {questions} from '../../public/lib/questions.js';
const base='http://127.0.0.1:8787',out='test-results/shelf';
const speak=JSON.parse(await readFile(new URL('../language-bench/with-review.json',import.meta.url)));
const flour=cases.map(c=>{
  const {draft,terms}=speak.find(r=>r.lang===c.lang);
  const checked=guardNote(draft,packText(normalizeMoney(c.text)));
  return {id:'atta-'+c.lang,c,lang:c.lang,kind:'answer',shown:true,reason:reviewOf(checked,terms),
    response:{draft:checked,terms},correct:{status:'full',checkout:39700,quantity:7000}};
});
const plan=[...trial('rerun',{current:true}),...trial('fresh',{current:true}),...flour];
await mkdir(out,{recursive:true});
const browser=await chromium.launch({channel:'chrome',headless:true});
const ctx=await browser.newContext({viewport:{width:350,height:650},reducedMotion:'reduce',serviceWorkers:'block',isMobile:true,hasTouch:true,deviceScaleFactor:1});
const p=await ctx.newPage();
p.setDefaultTimeout(4000);
const result={answered:0,held:0,rerouted:0,overflows:[],blocked:[],errors:[]};
let test;
p.on('pageerror',e=>result.errors.push([test?.id,e.message]));
await ctx.route('**/*',async route=>{
  const req=route.request(),url=new URL(req.url());
  if(url.origin===base){
    if(req.method()==='POST'&&url.pathname==='/api/read'){
      assert.equal(req.postDataJSON().text,test.c.text.trim());
      const {draft,terms}=test.response;
      result.rerouted++;
      return route.fulfill({json:{draft,terms}});
    }
    if (req.method()==='GET'&&!url.pathname.startsWith('/api/'))return route.continue();
  }
  result.blocked.push(url.origin);
  return route.abort();
});
const dialog=p.locator('dialog.tolu-dialog');
const button=(name,root=dialog)=>root.getByRole('button',{name,exact:true});
const rs=paise=>'₹'+(paise/100).toLocaleString('en-IN',{maximumFractionDigits:2});
try {
  for(test of plan){
    const prefix=test.lang.split('-')[0];
    const lang=Object.hasOwn(languages,prefix)?prefix:'en';
    const t=helpWords(lang);
    await p.goto(base+'/packs/?new&lang='+lang);
    await button(t.paste,p.locator('#assist')).click();
    await dialog.locator('textarea').fill(test.c.text);
    await button(t.readPrices).click();
    const action=test.shown?t.accept:questions[lang].revise;
    await button(action).waitFor();
    const overflow=await dialog.evaluate(n=>[n,...n.querySelectorAll('.tolu-pane,.tolu-row,.tolu-check,.tolu-original,.tolu-preview,p,button')].filter(e=>e.clientWidth>0&&e.scrollWidth>e.clientWidth+2).map(e=>e.tagName));
    if(overflow.length)result.overflows.push([test.id,...overflow]);
    assert.equal(await dialog.locator('.tolu-original p').textContent(),test.c.text);
    if (['FS-03','FS-05','FS-20','BS-11','BS-29','atta-te'].includes(test.id))await p.screenshot({path:out+'/'+test.id+'.png'});
    if (!test.shown) {
      assert.equal(await button(t.accept).count(),0,test.id);
      assert.equal(await dialog.locator('.tolu-check').textContent(),questions[lang][test.reason],test.id);
      await button(action).click();
      assert.equal(await dialog.locator('textarea').inputValue(),test.c.text);
      assert.equal(await p.locator('#plan-panel').isVisible(),false,test.id);
      result.held++;
    } else {
      assert.equal(test.kind,'answer',test.id);
      const {correct}=test;
      await button(t.accept).click();
      await p.locator('#plan-panel').waitFor();
      const cannot=correct.status==='none';
      const total=rs(cannot?correct.minimumCost:correct.checkout);
      assert.equal(await p.locator('#pay').innerText(),total,test.id);
      assert.equal(await p.locator('#keep').isVisible(),!cannot,test.id);
      assert.equal(await p.locator('#send').isVisible(),!cannot,test.id);
      assert.equal(await p.locator('#plan-panel').evaluate(el=>el.classList.contains('warn')),correct.status!=='full',test.id);
      if (correct.status==='partial')assert.ok((await p.locator('#under').innerText()).includes(rs(correct.minimumCost)),test.id);
      result.answered++;
    }
    if (await p.evaluate(()=>document.documentElement.scrollWidth>innerWidth+2))result.overflows.push([test.id,'page']);
  }
  assert.equal(result.answered,58);
  assert.equal(result.held,21);
  assert.equal(result.rerouted,79);
  assert.deepEqual(result.errors,[]);
  assert.deepEqual(result.blocked,[]);
  assert.deepEqual(result.overflows,[]);
  console.log('PASS 79 recorded drafts in Chromium',result);
}catch(e){
  console.log('FAIL',test?.id,result);
  await p.screenshot({path:out+'/failure.png'});
  throw e;
}finally{
  await writeFile(out+'/replay.json',JSON.stringify(result,null,2)+'\n');
  await browser.close();
}
