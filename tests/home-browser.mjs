// Run with node tests/home-browser.mjs. Optional --pics saves diagnostic screenshots.
// Uses a private loopback port and serves only static files from public.
import { chromium } from 'playwright';
import { createServer } from 'node:http';
import { fileURLToPath } from 'node:url';
import { dirname, extname, resolve, sep } from 'node:path';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { strict as assert } from 'node:assert';
import { homeWords } from '../public/landing-words.js';
import { languages } from '../public/lib/language.js';
const root=dirname(fileURLToPath(import.meta.url)),app=resolve(root,'../public'), out=resolve(root,'../test-results/home');
await mkdir(out,{recursive:true});
const mime={'.css':'text/css','.html':'text/html','.js':'text/javascript','.mp4':'video/mp4','.mp3':'audio/mpeg','.json':'application/json','.woff2':'font/woff2','.vtt':'text/vtt','.webmanifest':'application/manifest+json','.svg':'image/svg+xml','.png':'image/png','.jpg':'image/jpeg','.webp':'image/webp'};
const errors=[],rejected=[],issues=[],layouts=[];
const server=createServer(async(req,res)=>{
  try {
    const requestPath = new URL(req.url, 'http://127.0.0.1').pathname;
    const filename = requestPath.slice(1)+(requestPath.endsWith('/')?'index.html':'');
    const base=app;
    const source=resolve(base,filename);
    if(!['GET','HEAD'].includes(req.method)||!source.startsWith(base+sep)||!mime[extname(source)]) throw Error('unreachable');
    let body=await readFile(source);
    let status=200;
    const headers={'Content-Type':mime[extname(source)],'Cache-Control':'public,max-age=60','Accept-Ranges':'bytes'};
    const range=/^bytes=(\d+)-(\d*)$/.exec(req.headers.range||'');
    if(range){
      const a=+range[1],b=range[2]?Math.min(+range[2],body.length-1):body.length-1;
      status=206;headers['Content-Range']='bytes '+a+'-'+b+'/'+body.length;
      body=body.subarray(a,b+1);
    }
    res.writeHead(status,{...headers,'Content-Length':body.length});res.end(body);
  }catch(e){errors.push([req.url,e.message]);res.writeHead(404).end();}
});
await new Promise(ok=>server.listen(0,'127.0.0.1',ok));
const url='http://127.0.0.1:'+server.address().port;
const b=await chromium.launch({channel:'chrome',headless:true});
const check=async(page,tag,width=390)=>{
  await page.setViewportSize({width,height:width>768?940:825});
  const info=await page.evaluate(async()=>{
    await document.fonts.ready;
    const html=document.documentElement;
    const rect=n=>n.getBoundingClientRect();
    const tokens=(name)=>document.querySelector(name);
    const check=[];
    for(const node of document.querySelectorAll('.trip-slip span')){
      if(!node.offsetWidth || !node.textContent.includes('₹')) continue;
      const line=document.createRange();
      line.selectNodeContents(node);
      if(line.getClientRects().length>1) check.push(['price wrapped',node.textContent]);
    }
    const outerWidths=[html.scrollWidth,innerWidth];
    if(outerWidths[0]>outerWidths[1]) check.push(['html',...outerWidths]);
    const names='header,header nav,.actions,.subline,.wrap a,.wrap button,.wrap p,.watch,.hear,.controls,select,.trip,.trip-copy,.trip-slip,.verdict,.guide,.sample,.steps,h1,h2,h3,.receipt,footer nav,.speech,.film-bar';
    for(const node of document.querySelectorAll(names)) {
      const box=rect(node);
      if(!box.width||!box.height)continue;
      const id=node.id||node.classList[0]||node.dataset.copy||node.localName;
      if(box.left< -2||box.right>innerWidth+2)check.push([id,'outside',Math.round(box.left),Math.round(box.right)]);
      if(node.clientWidth>0&&node.scrollWidth>node.clientWidth+2)check.push([id,'overflow',node.clientWidth,node.scrollWidth]);
    }
    const main=tokens('h1'),lineH=parseFloat(getComputedStyle(main).lineHeight),lines=Math.round(rect(main).height/lineH);
    if(lines!==2)check.push(['h1','lines',lines]);
    const first = document.createRange();first.selectNodeContents(main.firstChild);
    const width = Math.max(first.getBoundingClientRect().width,rect(main.querySelector('span')).width);
    if(width>rect(main).width+1)check.push(['h1','overlong',Math.round(width),Math.round(rect(main).width)]);
    const safe = rect(tokens('.mascot')).left;
    if(innerWidth>760 && rect(main).left+width>safe)check.push(['h1','scene-overlap',Math.round(rect(main).left+width-safe)]);
    const heights=[...document.querySelectorAll('h2')].map(n=>Math.round(rect(n).height/parseFloat(getComputedStyle(n).lineHeight)));
    const header = tokens('header'),watch = rect(tokens('.watch')),lang=rect(tokens('#page-lang')),list=rect(tokens('.nav-list'));
    if(list.right>lang.left+1||lang.right>watch.left+1||watch.right>rect(header).right+2)check.push(['header','too wide',Math.round(watch.right-rect(header).right)]);
    if(tokens('.nav-list').offsetWidth<1)check.push(['missing list']);
    const pageSelect=tokens('#page-lang');
    const shadow=document.createElement('span');
    shadow.style.cssText='font:'+getComputedStyle(pageSelect).font+';position:fixed;visibility:hidden;white-space:nowrap';
    shadow.textContent=pageSelect.selectedOptions[0].text;document.body.append(shadow);
    const inner=pageSelect.clientWidth-parseFloat(getComputedStyle(pageSelect).paddingLeft)-parseFloat(getComputedStyle(pageSelect).paddingRight);
    if(shadow.getBoundingClientRect().width>inner+3)check.push(['language label',Math.round(rect(shadow).width),inner]);
    shadow.remove();
    const bot = Math.round(rect(tokens('.actions')).bottom+scrollY);
    const audioRows=Math.round(tokens('.controls').clientHeight/46);
    const htmlLang=html.lang;
    return {heights,check,bot,audioRows,htmlLang,lines};
  });
  if(info.check.length)issues.push([tag,width,info.check]);
  layouts.push([tag,width,info.heights,info.bot,info.audioRows]);
};
const context=async(init={})=>{
  const c=await b.newContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true,deviceScaleFactor:1,reducedMotion:'reduce',...init});
  await c.route('**/*',r=>{
    const u=new URL(r.request().url());
    if(u.origin===url&&!u.pathname.startsWith('/api/'))return r.continue();
    rejected.push(u.pathname);return r.abort();
  });
  const p=await c.newPage();
  p.setDefaultTimeout(6200);p.on('pageerror',e=>errors.push(e.message));return {c,p};
};
const args=process.argv.slice(2);
const snap=async (p,f,fullPage=true)=>p.screenshot({path:out+'/'+f+'.png',fullPage,animations:'disabled'});
try{
const {p,c}=await context({serviceWorkers:'block'});
await p.goto(url+'/');await p.locator('#page-lang').waitFor();
assert.equal(await p.locator('#lang').inputValue(),'hi');
assert.equal(await p.locator('#page-lang').inputValue(),'en');
assert.equal(await p.locator('a[href="/list/?demo=trip"]').count(),1);
assert.equal(await p.evaluate(()=>localStorage.getItem('tolu.language')),null);
const locales=Object.keys(homeWords);
assert.deepEqual(locales,Object.keys(languages));
assert.equal(await p.locator('#page-lang option').count(),locales.length);
for(const code of locales) {
  const t=homeWords[code],tag=code==='od'?'or':code;
  assert.deepEqual(Object.keys(t),Object.keys(homeWords.en));
  assert.ok(Object.values(t).flat().every(value=>typeof value==='string'&&value.trim()));
  assert.match(t.pair[0],/397/);
  assert.match(t.big[1],/101\.50/);
  assert.match(t.small[1],/76/);
  assert.match(t.gap,/119/);
  assert.match(t.wallet,/400/);
  assert.match(t.cash,/500/);
  assert.equal(await p.locator('#page-lang option[value='+code+']').textContent(),languages[code]);
  await p.locator('#page-lang').selectOption(code);
  await p.waitForFunction(code=>document.querySelector('#lang').value===code,code);
  const probe=await p.evaluate(()=>({
    lang:document.documentElement.lang,local:localStorage.getItem('tolu.language'),
    links:[...document.links].filter(a=>['/packs/','/bill/','/list/'].includes(a.pathname)).map(a=>a.getAttribute('href')),
    labels:[...document.querySelectorAll('[data-label]')].map(n=>[n.dataset.label,n.ariaLabel]),
    copy:[...document.querySelectorAll('[data-copy]')].map(n=>[n.dataset.copy,[...n.childNodes].find(s=>s.nodeType===Node.TEXT_NODE&&s.textContent.trim())?.textContent]),
    voice:document.querySelector('audio').getAttribute('src'),
    dub:document.querySelector('[data-dub][aria-pressed=true]').dataset.dub
  }));
  assert.equal(probe.lang,tag);assert.equal(probe.local,code);assert.ok(probe.links.every(link=>link.endsWith('lang='+code)));
  assert.ok(probe.links.includes('/list/?note=1&lang='+code));
  assert.ok(probe.links.includes('/packs/?note='+code+'&lang='+code));
  assert.ok(probe.links.includes('/list/?demo=trip&lang='+code));
  assert.ok(probe.links.includes('/packs/?demo=atta&lang='+code));
  assert.ok(probe.links.includes('/bill/?demo=atta&lang='+code));
  for(const [k,val] of probe.labels)assert.equal(val,t[k],code+k);
  for(const [k,val] of probe.copy)assert.equal(val,t[k]+(k==='tour'?' · 1:17':''),code+k);
  assert.equal(probe.voice,'/assets/voice/'+code+'.mp3');
  assert.equal(probe.dub,code==='hi'?'hi':'en');
  for(const width of [320,339,355,356,369,375,389,390,392,410,411,420,430,445,446,450,456,480,560,565,620,621,680,760,761,768,810,920,921,930,1024,1100,1101,1160,1280,1440,1960]){
    await check(p,code,width);
    if(args.includes('--pics')&&[320,390,1280].includes(width))await snap(p,code+'-'+width);
  }
  await p.setViewportSize({width:320,height:750});
  for(const key of ['big','small','pair']) {
    await p.locator('[data-mix='+key+']').click();
    assert.equal(await p.locator('#amount').textContent(),t[key][0]);
    assert.equal(await p.locator('#breakdown').textContent(),t[key][1]);
  }
  await p.locator('[data-show=counter]').click();
  await check(p,code+'-bill',320);
  assert.match(await p.locator('.receipt').textContent(),/₹516/);
  if(args.includes('--pics'))await p.locator('#counter').screenshot({path:out+'/'+code+'-receipt.png'});
  await p.locator('[data-show=shelf]').click();
  const other=code==='en'?'te':'en';
  await p.locator('#lang').selectOption(other);
  assert.equal(await p.locator('#page-lang').inputValue(),code);
  assert.equal(await p.locator('#language-link').getAttribute('href'),'/packs/?demo=atta&lang='+other);
  assert.equal(await p.evaluate(()=>localStorage.getItem('tolu.language')),code);
}
console.log('Finished',layouts.length,'layouts. Problems',issues.length);
await writeFile(out+'/layouts.json',JSON.stringify({issues,layouts}));
if(issues.length)console.log(issues.slice(0,5).map(row=>JSON.stringify(row)).join('\n'));
await c.close();
{
  const {p,c}=await context();
  await p.goto(url+'/?lang=od');
  await p.locator('#page-lang').waitFor();
  assert.equal(await p.locator('html').getAttribute('lang'),'or');
  await p.evaluate(()=>navigator.serviceWorker.ready);
  await p.locator('#page-lang').selectOption('hi');
  await p.goto(url+'/');
  assert.equal(await p.locator('#page-lang').inputValue(),'hi');
  await p.locator('.watch').click();
  await p.waitForFunction(()=>document.querySelector('video').currentTime>.6);
  const v=p.locator('video');
  assert.ok((await v.getAttribute('src')).endsWith('launch-hi.mp4'));
  await p.locator('[data-dub=en]').click();
  await p.waitForFunction(()=>document.querySelector('video').currentTime>.75&&!document.querySelector('video').paused);
  assert.equal(await v.evaluate(n=>n.textTracks.length),2);
  await p.locator('#close-film').click();
  await p.locator('#hear').click();
  await p.waitForFunction(()=>document.querySelector('#voice').currentTime>.2);
  assert.equal(await p.locator('#hear').innerText(),homeWords.hi.pause);
  await p.locator('#hear').click();
  await p.locator('#lang').selectOption('te');
  assert.equal(await p.locator('#page-lang').inputValue(),'hi');
  await p.goto(url+'/?lang=ta');
  assert.equal(await p.locator('#page-lang').inputValue(),'ta');
  await c.setOffline(true);
  await p.reload();
  assert.equal(await p.locator('#page-lang').inputValue(),'ta');
  await p.locator('#page-lang').selectOption('ml');
  await p.locator('.trip-copy .paste-list').click();
  await p.locator('dialog.tolu-dialog[open] textarea').waitFor();
  assert.equal(await p.locator('dialog.tolu-dialog textarea').inputValue(),'');
  assert.equal(await p.locator('#language').inputValue(),'ml');
  assert.equal(new URL(p.url()).searchParams.has('note'),false);
  await p.keyboard.press('Escape');
  await p.goto(url+'/');
  await p.locator('.trip-copy .button').click();
  await p.locator('#grand').filter({hasText:'493'}).waitFor();
  assert.equal(await p.locator('#language').inputValue(),'ml');
  await c.close();
  console.log('PASS saved + URL precedence, launch dub, captions, independent audio and offline blank editor + ₹493 list');
  const {p:q,c:k}=await context({serviceWorkers:'block'});
  await q.addInitScript(()=>Object.defineProperty(window,'localStorage',{get(){throw new DOMException('blocked','SecurityError')}}));
  await q.goto(url+'/?lang=unknown#example');
  assert.equal(await q.locator('#page-lang').inputValue(),'en');
  await q.locator('#page-lang').selectOption('kn');
  assert.equal(new URL(q.url()).hash,'#example');
  await q.locator('.actions .primary').click();
  await q.locator('#empty-plan').waitFor();
  assert.equal(await q.locator('#item').inputValue(),'');
  assert.equal(await q.locator('#language').inputValue(),'kn');
  await k.close();
  console.log('PASS denied storage, invalid query and transfer');
  for (const [locale,code] of [['hi-IN','hi'],['te-IN','te'],['or-IN','od'],['en-IN','en'],['pa-PK','en'],['fr-FR','en']]) {
    const {p,c}=await context({locale,serviceWorkers:'block'});
    await p.goto(url+'/');
    assert.equal(await p.locator('#page-lang').inputValue(),code,locale);
    assert.equal(await p.locator('#lang').inputValue(),code==='en'?'hi':code,locale);
    assert.equal(await p.evaluate(()=>localStorage.getItem('tolu.language')),null);
    await p.goto(url+'/packs/');
    assert.equal(await p.locator('#language').inputValue(),code,locale);
    await p.goto(url+'/?lang=bn');
    assert.equal(await p.locator('#page-lang').inputValue(),'bn');
    await p.locator('#page-lang').selectOption('en');
    await p.goto(url+'/');
    assert.equal(await p.locator('#page-lang').inputValue(),'en');
    await c.close();
  }
  console.log('PASS first visit device language, Odia, script fallback and explicit override');
}
assert.deepEqual(errors,[]);assert.deepEqual(rejected,[]);assert.equal(issues.length,0);
}finally{
  if(errors.length||rejected.length)console.log('errors',errors.slice(0,8),'rejected',rejected.slice(0,8));
  await b.close(); server.closeAllConnections();server.close();
}
