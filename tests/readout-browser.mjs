// Browser handoff, offline caption and interruption tests, loopback only.
// The Worker formatter is real, all speech
// generation and audio playback are mocked. No microphone or API key.
import {chromium} from 'playwright';
import {plan} from '../src/worker.js';
import {locales} from '../src/sarvam.js';
import {offlineNotice} from '../public/lib/readout.js';
import {createServer} from 'node:http';
import {readFile,mkdir,writeFile} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import {join,resolve,extname,sep} from 'node:path';
import assert from 'node:assert/strict';
const root=fileURLToPath(new URL('../public/',import.meta.url));
const reports=fileURLToPath(new URL('../test-results/readout/',import.meta.url));
await mkdir(reports,{recursive:true});
const mime={'.html':'text/html','.css':'text/css','.js':'text/javascript','.json':'application/json','.svg':'image/svg+xml','.webmanifest':'application/manifest+json','.jpg':'image/jpeg','.png':'image/png','.webp':'image/webp','.mp3':'audio/mpeg','.woff2':'font/woff2'};
const results={calls:[],external:[],unexpectedRequests:[],unhandled:[],checks:[],assets:[]};
const server=createServer(async(req,res)=>{
 const pathname=new URL(req.url,'http://127.0.0.1/').pathname;
 const target=resolve(root,'.'+pathname+(pathname.endsWith('/')?'index.html':''));
 if(!target.startsWith(root)||req.method!=='GET'||pathname.startsWith('/api/')){
   results.unexpectedRequests.push(pathname);res.writeHead(405).end();return;
 }
 try{
   const bytes=await readFile(target);const ext=extname(target);
   if(ext==='.mp3')results.assets.push(pathname);
   res.writeHead(200,{'Content-Type':mime[ext]||'application/octet-stream'});res.end(bytes);
 }catch{res.writeHead(404).end()}
});
await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
const host='http://127.0.0.1:'+server.address().port;
const browser=await chromium.launch({channel:'chrome',headless:true});
const ctx=await browser.newContext({viewport:{width:320,height:640},isMobile:true,hasTouch:true,serviceWorkers:'allow',reducedMotion:'reduce'});
const page=await ctx.newPage();page.setDefaultTimeout(6500);
let fail=false,delay=false,delayed;
await ctx.route('**/*',async r=>{
 const req=r.request(),url=new URL(req.url());
 if(url.origin!==host){results.external.push(url.origin);return r.abort();}
 if(url.pathname==='/api/speak'&&req.method()==='POST'){
   const input=req.postDataJSON();
   const {text}=plan('speak',input);
   results.calls.push({input,text});
   if(fail)return r.fulfill({status:429,json:{error:'busy'}});
   if(delay)await new Promise(resolve=>delayed=resolve);
   return r.fulfill({json:{audio:'U3ludGhldGlj',caption:text}}).catch(()=>{});
 }
 if(url.pathname.startsWith('/api/')||req.method()!=='GET'){results.unexpectedRequests.push(url.pathname);return r.abort()}
 return r.continue();
});
page.on('pageerror',e=>results.unhandled.push(e.message));
await page.addInitScript(()=>{
 window.testAudio=[];
 // Never activate actual speech on the computer running browser tests.
 const state=window.voices={available:[],spoken:[],cancelled:0};
 Object.defineProperty(window,'speechSynthesis',{value:{
   getVoices:()=>state.available,
   speak(speech){state.spoken.push([speech.lang,speech.text]);state.live=speech;speech.onstart?.();},
   cancel(){state.cancelled++;state.live=null;}
 }});
 Object.defineProperty(window,'SpeechSynthesisUtterance',{value:class {
   constructor(text){this.text=text;}
 }});
 window.Audio=class {
   constructor(src){this.src=src}
   async play(){
     window.testAudio.push(this.src);
     if(!navigator.onLine&&this.src.startsWith('/assets/'))throw Error('Missing public sample while offline');
   }
   pause(){}
   removeAttribute(k){if(k==='src')this.src=''}
 };
});
const loc=s=>page.locator(s);
const say=async()=>{
 await loc('#speak').click();
 await page.waitForFunction(()=>!document.querySelector('#speak').hasAttribute('aria-busy')&&Boolean(document.querySelector('.tolu-read-status')?.textContent));
 return loc('.tolu-read-status').innerText();
};
const stop=async()=>{await loc('#speak').click();assert.equal(await loc('.tolu-read-status').innerText(),'')};
const go=async path=>{await page.goto(host+path);await loc('#speak').waitFor();};
const sample='/packs/?demo=atta&lang=en';
const pass=name=>{console.log('PASS',name);results.checks.push(name)};
const shot=name=>page.screenshot({path:join(reports,name+'.png'),animations:'disabled'});
const compare=async()=>{await loc('button.go-find').click();await loc('#plan-panel').waitFor()};
const last=()=>results.calls.at(-1).input;
try{
 await go(sample);
 await page.waitForFunction(()=>!!navigator.serviceWorker.controller,null,{timeout:12000});
 const offlineURLs=await page.evaluate(async()=>{const c=await caches.open((await caches.keys()).find(n=>n.startsWith('tolu-')));return (await c.keys()).map(r=>new URL(r.url).pathname)});
 assert.ok(offlineURLs.includes('/lib/readout.js'));
 assert.deepEqual(offlineURLs.filter(p=>p.includes('.mp3')||p.includes('/api/')),['/assets/voice/shopping-hi.mp3']);
 assert.match(await say(),/397/);
 assert.equal(results.calls.length,0);
 assert.deepEqual(await page.evaluate(()=>window.testAudio),['/assets/voice/en.mp3']);
 await stop();
 pass('Exact 7 kg sample bypasses paid speech, no automatic readout downloads');
 await loc('#need').fill('8');await loc('#item').fill('Private example');
 await compare();
 assert.equal(await loc('#pay').textContent(),'₹397');
 assert.match(await say(),/1 kilo short.*476 rupees, 76 rupees over budget/);
 assert.equal(last().need,8000);assert.equal(last().fullTotal,47600);
 assert.ok(!JSON.stringify(last()).includes('Private example'));
 await shot('eight-kilo');await stop();
 pass('Same ₹397 spend for an 8 kg target bypasses the canned recording');
 await loc('#need').fill('7');await loc('#budget').fill('390');await compare();
 assert.match(await say(),/6 kilos in all.*1 kilo short.*33 rupees left.*397 rupees, 7 rupees over budget/);
 assert.equal(last().total,35700);assert.equal(last().fullTotal,39700);
 await shot('english-short');await stop();
 pass('Partial quantity and budget gap are precise');
 await loc('#budget').fill('75');await loc('#need').fill('1');await compare();
 assert.match(await say(),/1 kilo extra.*44 rupees over budget/);
 assert.equal(last().fullTotal,undefined);
 await stop();pass('Even the cheapest full basket outside budget is called out');
 await go('/packs/?round=last&lang=hi');
 assert.match(await say(),/500 मिलीलीटर कम.*34 रुपये.*35 रुपये बचे.*80 रुपये चाहिए.*11 रुपये ज़्यादा/);
 assert.equal(last().need,1000);await shot('hindi-milk');await stop();
 pass('One remaining milk carton gives 500 ml shortfall');
 await go('/bill/?demo=atta&lang=en');
 assert.match(await say(),/adds up.*119 rupees more.*Row 2.*planned 1.*lists 2/);
 assert.deepEqual(last().quantityChange,{line:2,planned:1,billed:2});
 assert.ok(!JSON.stringify(last()).includes('Atta'));
 await shot('bill');await stop();
 await loc('#total').fill('517');await loc('#check').click();
 assert.match(await say(),/1 rupee above the calculation.*120 rupees more/);
 assert.equal(last().quantityChange,undefined);await stop();
 pass('A single matched receipt row stays distinct from a sum mismatch');
 await go('/bill/?demo=atta&lang=en');
 await loc('#items .qty').first().fill('2');await loc('#total').fill('794');await loc('#check').click();
 assert.match(await say(),/397 rupees more/);assert.equal(last().quantityChange,undefined);
 await stop();
 await loc('#items .qty').first().fill('1');await loc('#items .qty').last().fill('1.5');await loc('#total').fill('456.50');await loc('#check').click();
 assert.match(await say(),/59\.50 rupees more/);assert.equal(last().quantityChange,undefined);await stop();
 pass('Multiple changed rows and fractional quantities do not produce a single-row hint');
 fail=true;await go('/packs/?round=tight&lang=en');
 const busy=await say();assert.match(busy,/1 kilo short/);assert.equal(await loc('.tolu-read-status').evaluate(n=>n.classList.contains('bad')),true);
 assert.equal(await loc('#speak').getAttribute('aria-busy'),null);
 await loc('#budget').fill('365');assert.equal(await loc('.tolu-read-status').innerText(),'');fail=false;
 pass('A busy service leaves a local caption and edits clear it');
 delay=true;await compare();
 const pending=page.waitForRequest(req=>new URL(req.url()).pathname==='/api/speak');
 await loc('#speak').click();await pending;
 await loc('#budget').fill('380');
 if(delayed)delayed();delay=false;
 await compare();
 assert.equal(await loc('.tolu-read-status').innerText(),'');
 pass('A changed price request cannot leave a stale answer');
 const online=results.calls.length;
 await ctx.setOffline(true);
 await go(sample);
 assert.match(await say(),/^Connect to hear.*397/);
 await shot('disconnected-sample');
 await loc('#budget').fill('390');assert.equal(await loc('.tolu-read-status').innerText(),'');
 await compare();
 for(const lang of locales){
  await loc('#language').selectOption(lang);
  const caption=await say();
  assert.ok(caption.includes(offlineNotice(lang))&&caption.includes('357')&&caption.includes('33'));
  assert.ok(caption.includes('7 ')&&caption.includes('1 '),caption);
  assert.equal(await loc('.tolu-read-status').getAttribute('role'),'status');
  assert.ok(await loc('.tolu-read-status').evaluate(n=>n.scrollWidth<=n.clientWidth+1&&document.documentElement.scrollWidth<=320));
  if(lang==='hi')await shot('disconnected-hindi');
 }
 await page.setViewportSize({width:320,height:568});
 await page.evaluate(()=>{window.voices.available=[
   {lang:'hi-IN',localService:false},{lang:'en-US',localService:true},
   {lang:'hi-Latn-IN',localService:true}
 ];});
 await loc('#language').selectOption('hi');
 await compare();
 await loc('#speak').evaluate(n=>n.scrollIntoView({block:'end'}));
 assert.ok((await say()).includes(offlineNotice('hi')));
 const visible=()=>loc('.tolu-read-status').evaluate(n=>{
   const r=n.getBoundingClientRect();return r.top>=-1&&r.bottom<=innerHeight+1;
 });
 await page.waitForFunction(()=>document.querySelector('.tolu-read-status').getBoundingClientRect().bottom<=innerHeight+1);
 assert.equal(await visible(),true);
 assert.equal(await page.evaluate(()=>window.voices.spoken.length),0);
 await page.evaluate(()=>window.voices.available.push({lang:'hi-IN',localService:true}));
 assert.match(await say(),/डिवाइस/);
 const [local,spoken]=await page.evaluate(()=>window.voices.spoken[0]);
 assert.equal(local,'hi-IN');
 assert.match(spoken,/357/);
 assert.ok(!spoken.includes(offlineNotice('hi')));
 await loc('#budget').fill('389');
 assert.equal(await page.evaluate(()=>window.voices.cancelled),1);
 assert.equal(await loc('.tolu-read-status').innerText(),'');
 await compare();
 await say();await page.evaluate(()=>window.voices.live.onerror());
 assert.ok((await loc('.tolu-read-status').innerText()).startsWith(offlineNotice('hi')));
 await say();await stop();
 assert.equal(await page.evaluate(()=>window.voices.cancelled),3);
 pass('Only a matching installed voice gets numbers offline, 320×568 visible caption, errors, edits and stop');
 await go('/bill/?demo=atta&lang=hi');
 let caption=await say();assert.match(caption,/119 रुपये.*पंक्ति 2/);assert.ok(caption.includes(offlineNotice('hi')));
 await loc('#total').fill('517');assert.equal(await loc('.tolu-read-status').innerText(),'');
 assert.equal(results.calls.length,online);assert.deepEqual(results.assets,['/assets/voice/shopping-hi.mp3']);
 pass('Disconnected exact sample, 11 languages, Hindi bill and stale-caption cleanup');
 assert.deepEqual(results.unhandled,[]);assert.deepEqual(results.external,[]);assert.deepEqual(results.unexpectedRequests,[]);
} catch(e){await shot('failed');throw e}
finally{
 if(delayed)delayed();
 await writeFile(join(reports,'browser.json'),JSON.stringify(results,null,2));
 console.log('Checks',results.checks.length,'synthetic speech requests',results.calls.length,'external requests',results.external.length);
 await browser.close();server.close();
}
