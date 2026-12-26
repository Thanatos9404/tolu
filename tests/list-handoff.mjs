// Cross-language household handoff. A fake clipboard stays inside the test page.
import {chromium} from 'playwright';
import {mkdir,writeFile} from 'node:fs/promises';
import assert from 'node:assert/strict';
import {fileURLToPath} from 'node:url';
const root=fileURLToPath(new URL('../test-results/handoff/',import.meta.url)),origin='http://127.0.0.1:8787';
await mkdir(root,{recursive:true});
const bot=await chromium.launch({channel:'chrome',headless:true});
const logs={intercepted:[],errors:[]};
const session=async (width=360,height=640,mobile=true)=>{
  const c=await bot.newContext({viewport:{width,height},deviceScaleFactor:1,isMobile:mobile,hasTouch:mobile,reducedMotion:'reduce',serviceWorkers:'block'});
  await c.addInitScript(()=>{Object.defineProperty(Navigator.prototype,'share',{get:()=>undefined});Object.defineProperty(Navigator.prototype,'clipboard',{get:()=>({writeText:async text=>{window.__simulatedCopy=text}})});});
  await c.route('**/*',route=>{
    const r=route.request(),u=new URL(r.url());
    if(u.origin===origin&&r.method()==='GET'&&!u.pathname.startsWith('/api/'))return route.continue();
    logs.intercepted.push(u.pathname);return route.abort();
  });
  const p=await c.newPage();p.setDefaultTimeout(4600);p.on('pageerror',e=>logs.errors.push(e.message));
  await p.goto(origin+'/list/?lang=en');
  return p;
};
const go=(p,label)=>p.getByRole('button',{name:label,exact:true}).click();
const screenshot=async(p,name)=>p.screenshot({path:root+name+'.png',animations:'disabled'});
const rows=p=>p.locator('.note-item').evaluateAll(nodes=>nodes.map(n=>{const [keep,name,count]=n.querySelectorAll('input');return [keep.checked,name.value,count.value,n.querySelector('.note-duplicate').hidden?'':n.querySelector('.note-duplicate').innerText]}));
const chosen=p=>p.locator('#groceries li').allInnerTexts();
const warning=p=>p.locator('dialog.tolu-dialog .tolu-message').innerText();
const close=p=>p.keyboard.press('Escape');

import {noteWords} from '../public/list/note-words.js';
const langs=Object.keys(noteWords);
let p;
const fits=async()=>assert.deepEqual(await p.evaluate(()=>Array.from(document.querySelectorAll('dialog[open],dialog[open] button,dialog[open] .note-item,dialog[open] .note-head,dialog[open] label,dialog[open] p,.workspace,.sheet')).filter(n=>n.clientWidth>0&&n.scrollWidth>n.clientWidth+2).map(n=>n.className)),[]);
const tail=async()=>p.locator('#groceries li').evaluateAll(ns=>ns.map(n=>[n.querySelector('bdi').innerText,n.querySelector('input').checked,!!n.querySelector('.pending')]));
const g=async(name)=>p.locator('#'+name).click(),switchTo=async lang=>p.locator('#language').selectOption(lang),copy=async()=>{
 await g('share');
 return p.evaluate(()=>window.__simulatedCopy);
};
const paste=async(t,txt)=>{await go(p,t.paste);await p.locator('dialog textarea').fill(txt)};
const cases=[];
let match=0;
try{
 p=await session(320,568);
 for(const [i,src] of langs.entries()){
   const dest=langs[(i+4)%langs.length],t=noteWords[src],u=noteWords[dest];
   logs.case=src+'-'+dest;
   await switchTo(src);
   await p.locator('#budget').fill('160');await p.locator('#budget').blur();
   await paste(t,t.example);await go(p,t.local);
   const before=await rows(p);assert.deepEqual(before.map(x=>x[2]),['2','1','1']);
   await go(p,t.add);
   const initial=await copy();assert.ok(!initial.includes('160'));
   await p.locator('#groceries input').nth(0).click();
   await p.locator('#price').fill('31');await g('save');
   await p.locator('#groceries button.edit').nth(1).click();
   await p.locator('#price').fill('34');await g('save');
   const mixed=await copy();assert.ok(!mixed.includes('160'));
   await g('clear');await switchTo(dest);
   await p.locator('#budget').fill('210');await p.locator('#budget').blur();
   await paste(u,mixed);
   await go(p,u.online);assert.equal(await warning(p),u.localShare);
   await fits();assert.deepEqual(logs.intercepted,[]);
   if(i===0)await screenshot(p,'app-kept-local');
   await p.context().setOffline(true);await go(p,u.local);await fits();
   const imported=await rows(p);
   assert.deepEqual(imported.map(x=>x[0]),[false,true,true]);assert.deepEqual(imported.map(x=>x.slice(1,3)),before.map(x=>x.slice(1,3)));
   if([0,1,10].includes(i))await screenshot(p,'transfer-'+src+'-'+dest);
   await go(p,u.add);assert.deepEqual(await tail(),before.slice(1).map(x=>[x[1],false,true]));assert.equal(await p.locator('#budget').inputValue(),'210');
   await g('undo');assert.equal((await chosen(p)).length,0);assert.equal(await p.locator('#budget').inputValue(),'210');
   await paste(u,initial);await go(p,u.local);assert.deepEqual(await rows(p),before);await go(p,u.add);
   assert.deepEqual(await tail(),before.map(x=>[x[1],false,true]));
   await paste(u,mixed);await go(p,u.local);assert.deepEqual((await rows(p)).map(x=>x[0]),[false,false,false]);await fits();await close(p);
   await g('clear');await p.context().setOffline(false);
   cases.push([src,dest]);match++;
 }
 assert.deepEqual(logs.errors,[]);assert.deepEqual(logs.intercepted,[]);
} catch(e){logs.failure=e.message.slice(0,600);if(p)await screenshot(p,'fail');throw e;}finally{logs.cases=cases;await bot.close();await writeFile(root+'handoff.json',JSON.stringify(logs,null,2));if(!logs.failure)console.log('PASS',match,'cross-language list handoffs at 320px');}
