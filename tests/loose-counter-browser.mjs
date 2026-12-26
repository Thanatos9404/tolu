// Headless browser, local static files, synthetic orders. No worker or network.
// Pass the path to a public tree when only the patch is under test.
import {strict as assert} from 'node:assert';
import {readFile,mkdir} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import {join,resolve,sep,extname} from 'node:path';
import {chromium} from 'playwright';
import {languages,allLanguages,langTag} from '../public/lib/language.js';
import {priceCard} from '../public/lib/counter-questions.js';
import {looseWords} from '../public/lib/loose-words.js';
import {words} from '../public/packs/words.js';
import {weighQuestion} from '../public/packs/counter.js';
const root=fileURLToPath(new URL('../public/',import.meta.url));
const from=process.argv.slice(2).find(s=>!s.startsWith('--'));
const source=from?resolve(from)+sep:root;
const shots=process.argv.includes('--shots');
const out=fileURLToPath(new URL('../test-results/loose-counter',import.meta.url));
if(shots)await mkdir(out,{recursive:true});
const origin='https://counter.example',errors=[],blocked=[];
const mime={'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.json':'application/json','.css':'text/css','.woff2':'font/woff2','.webp':'image/webp','.jpg':'image/jpeg','.png':'image/png','.svg':'image/svg+xml','.webmanifest':'application/manifest+json'};
const browser=await chromium.launch({channel:'chrome',headless:true});
const full={unit:'g',name:'secret-name',budget:933791,rows:[{count:1,size:1000,price:5500,note:'secret-name'}],
  loose:{grams:250,rate:6200,cost:933791},partial:false,tag:'sample'};
const variants=[
  ['mixed',full,'₹70.50',2],
  ['partial',{...full,partial:true},'₹70.50',2],
  ['loose',{...full,rows:[],loose:{grams:250,rate:6230},partial:true,tag:'draft'},'₹15.58',1],
  ['packs',{unit:'ml',rows:[{size:500,count:2,price:3500}],name:'milk',tag:'sample'},'₹70',1]
];
const codes=Object.keys(allLanguages);
try{
  const c=await browser.newContext({serviceWorkers:'block',viewport:{width:320,height:568},isMobile:true,hasTouch:true,reducedMotion:'reduce'});
  await c.route('**/*',async route=>{
    const req=route.request(),url=new URL(req.url()),path=url.pathname;
    if(url.origin!==origin||req.method()!=='GET'||path.startsWith('/api/')){
      blocked.push(path);return route.abort();
    }
    const rel=path.slice(1)+(path.endsWith('/')?'index.html':'');
    const file=resolve(root,rel),fallback=resolve(source,rel);
    if(!file.startsWith(root)||!fallback.startsWith(source)||!mime[extname(file)]){
      blocked.push(path);return route.abort();
    }
    try{
      let body=await readFile(file).catch(()=>readFile(fallback));
      // Expose the existing private setter only in this intercepted test copy.
      if(path==='/packs/app.js')body=Buffer.concat([body,Buffer.from('\nwindow.acceptOrder=setCounterPlan;\n')]);
      return route.fulfill({body,contentType:mime[extname(file)]});
    }catch{blocked.push(path);return route.abort();}
  });
  const page=await c.newPage();
  page.on('pageerror',e=>errors.push(e.message));
  page.setDefaultTimeout(6000);
  const id=n=>page.locator('#counter-'+n);
  const read=n=>id(n).innerText();
  const set=data=>page.evaluate(d=>window.acceptOrder(d),data);
  const open=async()=>{await id('open').tap();await id('card').waitFor()};
  const close=async()=>{await id('close').tap();await id('card').waitFor({state:'hidden'})};
  const shot=async n=>{if(shots)await page.screenshot({path:join(out,n+'.png')})};
  await page.goto(origin+'/packs/?demo=atta&lang=en');
  await page.waitForFunction(()=>typeof window.acceptOrder==='function');
  await page.evaluate(()=>document.fonts.ready);
  await open();
  assert.equal(await id('language').locator('option').count(),23);
  assert.equal(await read('name'),'Atta');
  assert.equal(await read('request'),priceCard('en'));
  await close();
  const scroll={},priceScroll={},fail=[];
  let count=0;
  for(const ui of Object.keys(languages)){
    await page.locator('#language').selectOption(ui);
    for(const [kind,input,price,size] of variants){
      await set(input);
      await open();
      assert.equal(await id('language').inputValue(),ui);
      const rows=await page.evaluate(async entries=>{
        await document.fonts.ready;
        const id=s=>document.getElementById('counter-'+s);
        const dialog=id('card'), select=id('language');
        return entries.map(code=>{
          select.value=code;
          select.dispatchEvent(new Event('change',{bubbles:true}));
          const question=id('request'),slip=dialog.querySelector('.counter-slip');
          const items=Array.from(id('lines').children);
          const tail=items.at(-1);
          return {
            code,lang:dialog.lang,question:question.textContent,tag:question.lang,dir:getComputedStyle(question).direction,
            title:id('name').textContent,amount:id('quantity').textContent,
            lines:items.length,total:id('price').textContent,
            line:tail.querySelector('strong').textContent,rate:tail.querySelector(':scope > div:last-child > small')?.textContent,
            weight:tail.querySelector(':scope > div:first-child small')?.textContent,
            sample:id('example').hidden?'':id('example').textContent,
            partial:!id('partial').hidden&&!!id('partial').textContent,
            masked:getComputedStyle(document.querySelector('main')).visibility==='hidden',
            leaked:/secret-name|933791|9,337|9,33,791|undefined|NaN/.test(dialog.textContent),
            overflow:dialog.scrollWidth-dialog.clientWidth,
            scroll:dialog.scrollHeight-dialog.clientHeight,
            priceScroll:id('price').getBoundingClientRect().bottom-innerHeight,
            cropped:[...slip.querySelectorAll('li,div,span,strong,p,small,h2')].filter(n=>n.clientWidth>0&&n.scrollWidth>n.clientWidth+2).map(n=>n.id||n.tagName)
          };
        });
      },codes);
      for(const row of rows){
        const code=row.code;
        const local=Object.hasOwn(languages,code)?code:ui;
        const w=looseWords[local],t=words(local);
        const key=ui+'/'+code+'/'+kind;
        assert.equal(row.lang,local==='od'?'or':local,key);
        assert.equal(row.question,input.loose?weighQuestion(code):priceCard(code),key);
        assert.equal(row.tag,langTag(code,row.question),key);
        assert.equal(row.dir,/\p{Script=Arabic}/u.test(row.question)?'rtl':'ltr',key);
        assert.equal(row.title,(kind==='mixed'||kind==='partial')?w.mixed:kind==='loose'?w.looseOnly:t.milk,key);
        assert.equal(row.amount,(kind==='mixed'||kind==='partial')?'1.25 '+t.kg:kind==='loose'?'250 '+t.g:'1 '+t.L,key);
        assert.equal(row.total,price,key);assert.equal(row.lines,size,key);
        assert.equal(row.sample,t[input.tag],key);assert.equal(row.partial,!!input.partial,key);
        if(input.loose){
          assert.equal(row.line,(kind==='mixed'||kind==='partial')?'₹15.50':'₹15.58',key);
          assert.equal(row.rate,((kind==='mixed'||kind==='partial')?'₹62':'₹62.30')+' / '+t.kg,key);
          assert.equal(row.weight,w.weighed,key);
        }
        assert.ok(row.masked&&!row.leaked,key);
        if(row.overflow>1||row.cropped.length||row.priceScroll>1)fail.push({key,overflow:row.overflow,cropped:row.cropped,priceScroll:row.priceScroll});
        if(row.scroll>(scroll[kind]||0))console.log('Scrollable',key,row.scroll);
        scroll[kind]=Math.max(row.scroll,scroll[kind]||0);
        priceScroll[kind]=Math.max(Math.ceil(row.priceScroll),priceScroll[kind]||0);
        count++;
      }
      if(shots&&['en','ml','ta','te'].includes(ui)&&kind!=='packs'){
        await id('language').selectOption(ui);await shot(ui+'-'+kind);
        if(ui==='en'){await id('language').selectOption('ur');await shot('ur-'+kind);}
      }
      await close();
      assert.equal(await page.locator('#language').inputValue(),ui);
    }
  }
  let resized=0;
  await page.locator('#language').selectOption('ta');
  const big={unit:'g',rows:[{count:1,size:1000,price:100000000}],
    loose:{grams:99000,rate:100000000},partial:false};
  for(const [width,height] of [[320,568],[360,620],[390,844],[412,915],[768,1024],[1280,800]]){
    await page.setViewportSize({width,height});
    for(const [order,expected] of [[full,'₹70.50'],[big,'₹10,00,00,000']]){
      await set(order);await open();
      assert.equal(await read('price'),expected);
      const layout=await id('card').evaluate(d=>({
        width:d.scrollWidth-d.clientWidth,scroll:d.scrollHeight-d.clientHeight,
        priceBottom:document.getElementById('counter-price').getBoundingClientRect().bottom-innerHeight
      }));
      assert.ok(layout.width<=1,JSON.stringify({width,height,layout}));
      if(order===full)assert.ok(layout.priceBottom<=1,JSON.stringify({width,height,layout}));
      if(shots&&width===320&&order===big)await shot('extreme');
      await close();resized++;
    }
  }
  console.log('PASS '+resized+' phone and desktop layouts with normal and maximum rates');
  await page.setViewportSize({width:320,height:568});
  await set({...full,rows:[1,2,3,4,5].map(n=>({count:1,size:n*100,price:n*1000}))});
  await open();
  assert.equal(await id('lines').locator('li').count(),6);
  assert.equal(await read('price'),'₹165.50');
  await id('price').scrollIntoViewIfNeeded();
  assert.ok(await id('price').evaluate(el=>{
    const b=el.getBoundingClientRect();return b.top>=0&&b.bottom<=innerHeight+1;
  }));
  await set({unit:'g',rows:[],loose:{grams:0,rate:5000}});
  assert.equal(await id('card').isVisible(),false);
  assert.equal(await id('open').isVisible(),false);
  console.log(JSON.stringify({count,scroll,priceScroll,clipping:fail.slice(0,5)}));
  assert.equal(count,1012);assert.equal(fail.length,0);
  assert.deepEqual(errors,[]);assert.deepEqual(blocked,[]);
  console.log('PASS all 11 interfaces × 23 question languages × four orders, 320 × 568 px. No external requests.');
}finally{await browser.close()}
