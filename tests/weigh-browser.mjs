// This mobile UI test intercepts every request and serves files in memory.
// The optional source directory fills gaps when testing just a patch.
import {strict as assert} from 'node:assert';
import {readFile} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import {resolve,sep,extname} from 'node:path';
import {chromium} from 'playwright';
import {languages} from '../public/lib/language.js';

const root=fileURLToPath(new URL('../public/',import.meta.url));
const source=process.argv[2]?resolve(process.argv[2])+sep:root;
const host='https://weigh.example';
const errors=[],blocked=[];
const browser=await chromium.launch({channel:'chrome',headless:true});
const mime={'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.json':'application/json','.css':'text/css','.woff2':'font/woff2','.webp':'image/webp','.jpg':'image/jpeg','.png':'image/png','.svg':'image/svg+xml','.webmanifest':'application/manifest+json'};
try{
 const c=await browser.newContext({serviceWorkers:'block',viewport:{width:320,height:568},isMobile:true,hasTouch:true,reducedMotion:'reduce'});
 await c.route('**/*',async r=>{
   const req=r.request(),url=new URL(req.url()),path=url.pathname;
   if(url.origin!==host||req.method()!=='GET'||path.startsWith('/api/')){
     blocked.push(path);return r.abort();
   }
   const rel=path.slice(1)+(path.endsWith('/')?'index.html':'');
   const file=resolve(root,rel),fallback=resolve(source,rel);
   if(!file.startsWith(root)||!fallback.startsWith(source)||!mime[extname(file)]){
     blocked.push(path);return r.abort();
   }
   try{
     const body=await readFile(file).catch(()=>readFile(fallback));
     return r.fulfill({body,contentType:mime[extname(file)]});
   }catch{blocked.push(path);return r.abort();}
 });
 const p=await c.newPage();
 p.on('pageerror',e=>errors.push(e.message));
 p.setDefaultTimeout(7500);
 await p.addInitScript(()=>{document.addEventListener('tolu:bill',e=>window.hear=e.detail)});
 const id=s=>p.locator('#'+s);
 const get=s=>id(s).innerText();
 const go=path=>p.goto(host+path);
 const qty=i=>p.locator('[data-path="items.'+i+'.qty"]');
 const okSize=async()=>assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),true);
 const check=async(i,actual,total,unit,amount)=>{
   await id('copy-plan').tap();
   await qty(i).fill(actual);await id('total').fill(total);
   await p.evaluate(()=>document.fonts.ready);
   await id('check').tap();
   await id('lines-verified').check();await id('check').tap();
   await id('changes').locator('button').first().waitFor();
   assert.equal(await get('figure'),amount);
   if(unit)assert.ok((await get('changes')).includes(unit));
   assert.equal(await id('counter-open').isVisible(),!unit);
   assert.equal(await p.evaluate(()=>!!window.hear?.quantityChange),!unit);
   await okSize();
 };
 for(const language of Object.keys(languages)){
   await go('/list/?lang='+language);
   assert.equal(await p.evaluate(()=>document.documentElement.lang),language==='od'?'or':language);
   await p.evaluate(async lang=>{
     sessionStorage.clear();
     const {reviewWeight}=await import('/lib/weigh-order.js');
     const input={unit:'g',name:lang==='hi'?'चावल':lang==='te'?'బియ్యం':'Rice',looseLabel:lang==='hi'?'खुला':'Loose',example:false,
       need:1250,budget:7100,allowMix:true,
       offers:[{size:1000,price:5500},{size:500,price:3000}],loose:{rate:6230,step:50}};
     reviewWeight(input).list(sessionStorage).save(input,{confirmed:true});
   },language);
   await p.reload();
   await id('grand').filter({hasText:'70.58'}).waitFor();
   assert.ok((await get('groceries')).includes('0.25 kg'));
   await okSize();
   await p.locator('#groceries button.edit').last().tap();
   for(const k of ['item','qty','price'])assert.equal(await id(k).evaluate(el=>el.readOnly),true);
   assert.ok(await id('keep-qty').isDisabled());
   await id('save').tap();
   await id('add').tap();
   assert.equal(await id('qty').evaluate(el=>el.readOnly),false);
   assert.equal(await id('keep-qty').isDisabled(),false);
   await id('cancel').tap();
   await id('checkout').tap();
   await check(1,'0.3','73.69','0.25 kg','₹3.11');
   await go('/list/?lang='+language);
   for(const loose of [true,false]){
     await p.evaluate(async onlyLoose=>{
       sessionStorage.clear();
       const {reviewWeight}=await import('/lib/weigh-order.js');
       const input={unit:'g',name:'Rice',looseLabel:'Loose',example:true,
         need:2000,budget:12000,allowMix:false,
         offers:[{size:1000,price:5000,limit:onlyLoose?0:2}],
         loose:{rate:5000,step:250,minimum:1500,stock:onlyLoose?2000:0}};
       reviewWeight(input).toBill(sessionStorage,input,{confirmed:true});
     },loose);
     await go('/bill/?cart=1&lang='+language);
     await check(0,'3','150',loose?'2 kg':null,'₹50');
     await go('/list/?lang='+language);
   }
   console.log('PASS '+language+' · 320×568 px · weighed list, fractional rate, whole kg, ordinary pack');
 }
 // Mixed basket with a bilingual label containing a slash. The 2 kg loose
 // row uses a ₹50/kg rate. When billed as ₹150 for 3 kg it must remain
 // ₹150, and the cashier card must never ask about three packets.
 for(const [change,asLine] of [['loose',false],['loose',true],['soap',true],['soap',false]]){
   await go('/list/?lang=ml');
   await p.evaluate(async()=>{
     sessionStorage.clear();
     const {reviewWeight}=await import('/lib/weigh-order.js');
     const {writeList}=await import('/lib/list.js');
     writeList(sessionStorage,{items:[{name:'Soap',qty:2,price:1200,checked:false}],budget:18000,sample:false});
     const q={unit:'g',name:'Rice / അരി',looseLabel:'തൂക്കി',example:false,
       need:3000,allowMix:true,offers:[{size:1000,price:4500,limit:1}],
       loose:{rate:5000,minimum:500,step:250,stock:3000}};
     reviewWeight(q).list(sessionStorage).save(q,{confirmed:true});
   });
   await p.reload();
   await id('grand').filter({hasText:'169'}).waitFor();
   assert.ok((await get('groceries')).includes('Rice / അരി · തൂക്കി /kg'));
   await id('checkout').tap();
   await id('copy-plan').tap();
   const price=p.locator('[data-path="items.2.price"]');
   assert.equal(await qty(2).inputValue(),'2');
   assert.equal(await price.inputValue(),'50');
   const weighed=change==='loose',card=!weighed&&!asLine;
   await qty(weighed?2:0).fill('3');
   if(asLine){
     const line=id('items').locator('.shopping-line').nth(2).locator('[data-basis="line"]');
     await line.tap();
     assert.equal(await line.getAttribute('aria-pressed'),'true');
     assert.equal(await price.inputValue(),'');
     await price.fill(weighed?'150':'100');
   }
   await id('total').fill(weighed?'219':'181');
   await id('lines-verified').check();
   await id('check').tap();
   await id('changes').locator('button').first().waitFor();
   assert.equal(await get('figure'),weighed?'₹50':'₹12');
   const changes=await get('changes');
   if(weighed){
     assert.ok(changes.includes('2 kg')&&changes.includes('3 kg'),changes);
     if(asLine)assert.ok(changes.includes('₹100')&&changes.includes('₹150'),changes);
   }else assert.ok(!changes.includes('3 kg'),changes);
   assert.equal(await id('counter-open').isVisible(),card);
   const speech=await p.evaluate(()=>window.hear);
   assert.equal(speech.calculated,weighed?21900:18100);
   assert.equal(speech.expected,16900);
   assert.equal(!!speech.quantityChange,card);
   if(card)assert.deepEqual(speech.quantityChange,{line:1,planned:2,billed:3});
   assert.ok(!speech.splitPrices);
   assert.ok(!JSON.stringify(speech).includes('അരി'));
   await okSize();
   console.log('PASS Malayalam · Rice / അരി, pack, loose and soap · changed '+change+' · '+(asLine?'line amount':'unit rate'));
 }
 assert.deepEqual(errors,[]);assert.deepEqual(blocked,[]);
 console.log('PASS no page errors, no network traffic, no paid requests');
}finally{await browser.close();}
