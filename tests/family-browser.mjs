import {strict as assert} from 'node:assert';
import {chromium} from 'playwright';
import {mkdir} from 'node:fs/promises';
import {familyWords} from '../public/family/family-words.js';

const base=process.argv[2]||'http://127.0.0.1:8787',prod=base.startsWith('https:'),out='test-results/family'+(prod?'-live':'');
assert.ok(['http://127.0.0.1:8787','https://tolu.ringback-cloud.workers.dev'].includes(base));
await mkdir(out,{recursive:true});
const b=await chromium.launch({channel:'chrome',headless:true});
const ctx=await b.newContext({viewport:{width:390,height:845},isMobile:true,reducedMotion:'reduce',hasTouch:true});
const errors=[],spills=[],forbidden=[];
ctx.on('request',req=>{
  const u=new URL(req.url());
  if(u.origin!==base||u.pathname.startsWith('/api/')||req.method()!=='GET')forbidden.push(u.pathname);
});
const p=await ctx.newPage(),id=name=>p.locator('#'+name);
p.setDefaultTimeout(prod?22000:8000);
p.on('pageerror',err=>errors.push(err.message));
let screens=0;
const choose=async v=>p.locator('input[value="'+v+'"]').check();
async function fit(tag){
  const results=await p.evaluate(()=>{
    const list='main,header,footer,nav,fieldset,legend,button,.choices,#result,.actions a,details,summary,.shop,.intro,h1,h2,#answer,footer a,.products,.shelf,.eyebrow,p';
    return [document.documentElement,...document.querySelectorAll(list)].filter(n=>n.clientWidth&&n.scrollWidth>n.clientWidth+2).map(n=>[n.tagName,n.id,n.className,n.scrollWidth-n.clientWidth]);
  });
  if(results.length)spills.push([tag,results]);screens++;
}
try{
  await p.goto(base+'/family/',{waitUntil:'networkidle'});
  await p.waitForFunction(()=>navigator.serviceWorker?.controller,null,{timeout:45000});
  assert.equal(await id('label').innerText(),familyWords.en.chips);
  await id('play').click();
  await p.waitForFunction(()=>document.querySelector('video').currentTime>.16);
  const v=id('short');
  const meta=await v.evaluate(n=>[n.videoWidth,n.videoHeight,n.duration,n.textTracks.length]);
  assert.deepEqual(meta,[720,1280,30,1]);
  await v.evaluate(n=>{n.pause();n.currentTime=23.85;n.textTracks[0].mode='hidden';});
  await p.waitForFunction(()=>{const v=document.querySelector('video');return !v.seeking&&v.readyState>=2&&v.textTracks[0].activeCues?.length;});
  assert.match(await v.evaluate(n=>n.textTracks[0].activeCues[0].text),/₹5/);
  await p.reload();await id('play').waitFor();
  const variants=[['tea','₹96','₹64'],['fit','₹160',null],['gap','₹165','₹5']];
  for(const [lang,t] of Object.entries(familyWords)){
    await id('language').selectOption(lang);
    assert.equal(await id('headline').innerText(),t.headline);
    for(const width of [320,360,390,540,768,861,1024,1440]){
      await p.setViewportSize({width,height:width<600?810:888});
      for(const [v,sum,amount] of variants){
        await choose(v);
        assert.equal(await id('subtotal').innerText(),sum);
        if(amount)assert.ok((await id('result').innerText()).includes(amount));
        else assert.equal(await id('result').innerText(),t.fits);
        assert.equal(await id('sample').getAttribute('href'),'/list/?demo='+v+'&lang='+lang);
        await fit([width,lang,v]);
        if(([320,1440].includes(width)&&['ml','en','hi'].includes(lang)&&v==='tea')||(width===390&&lang==='hi'&&v==='gap')){
          await p.screenshot({path:out+'/'+width+'-'+lang+'-'+v+'.png',fullPage:true});
        }
      }
    }
  }
  if(spills.length)console.log('Layout issues',JSON.stringify(spills.slice(0,5)));
  assert.equal(spills.length,0);
  await ctx.setOffline(true);
  await p.reload();
  assert.equal(await id('language').inputValue(),'te');
  assert.ok(await p.locator('details').evaluate(n=>n.open));
  assert.ok(await id('play').isHidden());
  for(const [index,lang] of ['en','bn','hi'].entries()){
    const [v,sum]=variants[index];
    await id('language').selectOption(lang);await choose(v);
    const [child]=await Promise.all([ctx.waitForEvent('page'),id('sample').click()]);
    await child.locator('#grand').filter({hasText:sum}).waitFor();
    assert.equal(await child.locator('#groceries li').count(),3);
    assert.equal(await child.locator('#budget').inputValue(),'160');
    assert.equal(await child.locator('#language').inputValue(),lang);
    assert.equal(await child.evaluate(()=>window.opener===null),true);
    assert.equal(await child.locator('#sample').isVisible(),true);
    if(v==='tea'){
      assert.match(await child.locator('#cap').innerText(),/64/);
      await child.locator('#groceries input').last().click();await child.fill('#price','64');await child.click('#save');
      assert.equal(await child.locator('#grand').innerText(),'₹160');
    }
    if(v==='gap')assert.ok(await child.locator('#adjustment').isHidden());
    await child.close();
    assert.equal(await p.evaluate(()=>sessionStorage.getItem('tolu.list.v1')),null);
  }
  await id('own').click();await p.locator('dialog.tolu-dialog textarea').waitFor();
  assert.equal(await p.locator('dialog textarea').inputValue(),'');
  await p.keyboard.press('Escape');await p.fill('#budget','210');await p.locator('#budget').blur();
  await p.goto(base+'/list/?demo=tea');
  assert.equal(await id('budget').inputValue(),'210');assert.equal(await p.locator('#groceries li').count(),0);
  assert.deepEqual(forbidden,[]);assert.deepEqual(errors,[]);
  console.log('PASS',screens,'layouts, 11 languages, 30s playback, Hindi captions, offline transcript and three isolated handoffs. Existing budget protected.');
}finally{await b.close();}
