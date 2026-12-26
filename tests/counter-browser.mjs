/**
 * Display every question for each supported combination of interface and
 * question language offline. Only the app's public files load from the host.
 */
import {chromium} from 'playwright';
import {strict as assert} from 'node:assert';
import {mkdir} from 'node:fs/promises';
import {languages,allLanguages,langTag} from '../public/lib/language.js';
import {fixedQuestion,builtInNote,priceCard} from '../public/lib/counter-questions.js';
const base=process.argv.find(v=>v.startsWith('http'))||'http://127.0.0.1:8787';
assert.ok(['http://127.0.0.1:8787','https://tolu.ringback-cloud.workers.dev'].includes(base));
const browser=await chromium.launch({channel:'chrome',headless:true}),errors=[];
const shots=process.argv.includes('--screenshots');
const path='test-results/language-counter/';
if(shots)await mkdir(path,{recursive:true});
let checks=0,cards=0;
try{
  const context=await browser.newContext({viewport:{width:320,height:568},reducedMotion:'reduce',isMobile:true,hasTouch:true});
  const p=await context.newPage();
  p.setDefaultTimeout(9000);
  p.on('pageerror',e=>errors.push(e.message));
  await context.route('**/*',r=>{
    const req=r.request(), url=new URL(req.url());
    if(url.origin===base&&!url.pathname.startsWith('/api/')&&req.method()==='GET')return r.continue();
    errors.push(url.pathname);return r.abort();
  });
  const id=n=>p.locator('#'+n);
  const article=p.locator('.tolu-question');
  const summary=id('ask-shopkeeper').locator('summary');
  const language=article.locator('label select'),choice=article.locator(':scope > select');
  await p.goto(base+'/packs/?demo=atta&lang=en');
  await p.waitForFunction(()=>!!navigator.serviceWorker?.controller,null,{timeout:22000});
  await context.setOffline(true);
  for(const [page,kinds] of [['packs',['price','offer']],['bill',['extra','math']]]){
    await p.goto(base+'/'+page+'/?demo=atta&lang=en');
    await summary.waitFor();
    for(const ui of Object.keys(languages)){
      await id('language').selectOption(ui);
      await summary.focus();await p.keyboard.press('Enter');
      await language.waitFor();
      assert.equal(await language.locator('option').count(),23);
      for(const kind of kinds){
        await choice.selectOption(kind);
        for(const code of Object.keys(allLanguages)){
          await language.selectOption(code);
          const val=await article.evaluate(async n=>{
            await document.fonts.ready;
            const answer=n.querySelector('[role=status]'),src=n.querySelector('p'),note=n.querySelector('.tolu-saved');
            return {
              value:answer.textContent,lang:answer.lang,dir:getComputedStyle(answer).direction,
              src:src.hidden?'':src.textContent,note:note.hidden?'':note.textContent,
              button:!!n.querySelector('button:not([hidden])'),
              fit:[n,answer,src,note].every(e=>e.hidden||e.scrollWidth<=e.clientWidth+2)&&document.documentElement.scrollWidth<=innerWidth+1,
              selected:document.querySelector('#language').value
            };
          });
          const expected=fixedQuestion(code,kind);
          assert.deepEqual(val,{
            value:expected,lang:langTag(code,expected),dir:['ks','ur'].includes(code)?'rtl':'ltr',
            src:code===ui?'':fixedQuestion(ui,kind),note:code===ui?'':builtInNote[ui],button:false,fit:true,selected:ui
          },ui+'-'+code+'-'+kind);
          if(shots&&ui==='hi'&&['sd','mni','ks','sat'].includes(code)&&kind===kinds[1]){
            await article.screenshot({path:path+kind+'-'+code+'.png'});
          }
          checks++;
        }
      }
      await summary.click();
    }
  }
  await p.goto(base+'/packs/?demo=atta&lang=hi');
  await id('counter-open').focus();await p.keyboard.press('Enter');
  await id('counter-card').waitFor();
  const sel=id('counter-language');
  assert.equal(await sel.locator('option').count(),23);
  assert.ok((await sel.locator('[value=sd]').textContent()).includes('Devanagari'));
  for(const [width,height] of [[320,568],[390,844],[1024,780]]){
    await p.setViewportSize({width,height});
    for(const code of Object.keys(allLanguages)){
      await sel.selectOption(code);
      const q=id('counter-request'),expected=priceCard(code);
      assert.equal(await q.innerText(),expected);
      assert.equal(await q.getAttribute('lang'),langTag(code,expected));
      assert.equal(await id('counter-price').innerText(),'₹397');
      assert.ok(!/400|₹3\b|501/.test(await id('counter-card').innerText()));
      assert.equal(await id('language').inputValue(),'hi');
      assert.equal(await id('counter-card').evaluate(d=>d.scrollHeight-d.clientHeight),0,'two-pack card '+code+' '+width);
      assert.ok(await q.evaluate(async e=>{
        await document.fonts.ready;
        const r=e.getBoundingClientRect();
        return e.scrollWidth<=e.clientWidth+2&&r.left>=-1&&r.right<=innerWidth+1&&r.bottom<=innerHeight+1&&r.top>=-1;
      }),'question outside card '+code+' '+width);
      if(shots&&width===390&&['ur','mni','sat','sd'].includes(code))await p.screenshot({path:path+'card-'+code+'.png'});
      cards++;
    }
  }
  await p.keyboard.press('Escape');
  await id('counter-card').waitFor({state:'hidden'});
  assert.equal(await p.evaluate(()=>document.activeElement.id),'counter-open');
  await p.setViewportSize({width:320,height:568});
  await id('language').selectOption('ta');
  await id('counter-open').click();
  for(const code of Object.keys(allLanguages)){
    await sel.selectOption(code);
    assert.equal(await id('counter-card').evaluate(async d=>{
      await document.fonts.ready;
      return d.scrollHeight-d.clientHeight;
    }),0,'two-pack card ta-'+code);
    cards++;
  }
  await p.keyboard.press('Escape');
  assert.deepEqual(errors,[]);
  console.log('PASS '+checks+' offline question displays, '+cards+' shopkeeper cards, no API requests, keyboard and script directions');
}finally{await browser.close();}
