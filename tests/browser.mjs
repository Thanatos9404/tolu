/**
 * Tolu local-only browser QA, no API keys required.
 * From the repo root, run npm run test:browser [-- suite...]
 * Playwright, locally installed Chrome and the dev server at :8787 are required.
 * Explicitly abort all POST requests and nonlocal requests. Fixture inputs only.
 */
import {chromium} from 'playwright';
import {mkdir,writeFile} from 'node:fs/promises';
import assert from 'node:assert/strict';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
const base='http://127.0.0.1:8787',dir=path.join(path.dirname(fileURLToPath(import.meta.url)),'..','test-results','qa');
await mkdir(dir,{recursive:true});
const languages=['en','hi','bn','gu','kn','ml','mr','od','pa','ta','te'];
const widths=[320,360,390,412,768,820,822,1024,1280,1440];
const browser=await chromium.launch({channel:'chrome',headless:true,ignoreDefaultArgs:['--disable-back-forward-cache']});
const log={version:browser.version(),when:new Date().toISOString(),checks:[],errors:[],notes:[],layouts:[],requests:[],unwanted:[],clipping:[]};
const chosen=new Set(process.argv.slice(2));
const snapshot=async(p,id,fullPage=false)=>p.screenshot({path:path.join(dir,id+'.png'),fullPage,animations:'disabled'});
async function test(label,fn,{width=390,height=844,offline=false}={}){
  if(chosen.size&&!chosen.has(label))return;
  const ctx=await browser.newContext({viewport:{width,height},reducedMotion:'reduce',deviceScaleFactor:1,hasTouch:width<600,isMobile:width<600,serviceWorkers:offline?'allow':'block'});
  await ctx.route('**/*',async r=>{
    const request=r.request(),u=new URL(request.url());
    if(u.origin!==base){log.unwanted.push(u.origin);return r.abort('blockedbyclient');}
    if(request.method()!=='GET'||u.pathname.startsWith('/api/')){log.requests.push([label,u.pathname]);return r.abort('internetdisconnected');}
    return r.continue();
  });
  const p=await ctx.newPage();
  p.setDefaultTimeout(4500);
  p.on('pageerror',e=>log.errors.push([label,e.message]));
  p.on('response',r=>{if(r.status()>=400)log.notes.push([label,'status',r.status(),new URL(r.url()).pathname]);});
  const start=Date.now();
  try{
    await fn(p,ctx);
    log.checks.push([label,'pass',Date.now()-start]);
    console.log('PASS',label,Date.now()-start);
  }catch(e){
    const msg=e.stack.split('\n').slice(0,9).join('\n');
    console.log('FAIL',label,msg.slice(0,620));
    log.checks.push([label,'fail',msg]);
    await snapshot(p,'failed-'+label).catch(()=>{});
  }finally{await ctx.close();}
}
const go=async(p,url)=>{const r=await p.goto(base+url);assert.equal(r.status(),200);await p.evaluate(async()=>{await document.fonts.ready});};
const txt=(p,s)=>p.locator(s).innerText();
const val=(p,s)=>p.locator(s).inputValue();
const focus=(p,s)=>p.locator(s).evaluate(node=>node===document.activeElement);
const layout=async(p,kind,lang,width)=>{
  const result=await p.evaluate(()=>{
    const nodes=[...document.querySelectorAll('button:not([hidden]),a,select,input:not([hidden]),summary,h1,h2,.plan-line-item,.plan-line,span,b,dd,strong')].filter(n=>n.getBoundingClientRect().width>4&&!n.matches('input[type=checkbox],.skip:not(:focus),.flour.twins[aria-hidden=true]'));
    const describe=n=>[n.id||n.className||n.tagName,n.innerText?.slice(0,32)||n.getAttribute('aria-label')?.slice(0,32),Math.ceil(n.getBoundingClientRect().width),Math.ceil(n.scrollWidth)];
    const outside=nodes.filter(n=>{
      const b=n.getBoundingClientRect();return (b.left < -2 || b.right > document.documentElement.clientWidth+2)&&b.bottom>1;
    });
    const clips=nodes.filter(n=>n.clientWidth>0&&n.scrollWidth>n.clientWidth+3&& !n.matches('input,select')&&getComputedStyle(n).overflowX!=='scroll');
    return {width:document.documentElement.clientWidth,scroll:document.documentElement.scrollWidth,overflow:outside.map(describe),clips:clips.map(describe)};
  });
  if(result.scroll>result.width+2||result.overflow.length||result.clips.length)log.clipping.push([kind,lang,width,result]);
  log.layouts.push([kind,lang,width,result.width,result.scroll]);
};
const field=(p,i,k,area='items')=>p.locator('[data-path="'+area+'.'+i+'.'+k+'"]');
const offer=(p,i,k)=>p.locator('#offers .p-row').nth(i).locator('[data-key="'+k+'"]');
const checkPack=async(p,amount)=>{
  await p.click('#picker button[type=submit]');
  assert.equal(await p.isVisible('#plan-panel'),true,await txt(p,'#error'));
  assert.equal(await txt(p,'#pay'),amount);
};
const checkBill=async(p,amount)=>{
  await p.click('#check');
  assert.equal(await p.isVisible('#details'),true,await txt(p,'#error'));
  assert.equal(await txt(p,'#figure'),amount);
};
try{
await test('landing',async p=>{
  await go(p,'/');
  assert.equal(await txt(p,'#amount'),'7 kg for ₹397');
  await p.click('[data-mix=big]');assert.match(await txt(p,'#amount'),/501.50/);
  await p.click('[data-mix=small]');assert.match(await txt(p,'#amount'),/476/);
  await p.click('[data-show=counter]');assert.match(await txt(p,'#counter'),/119/);
  for(const lang of languages){
    await p.selectOption('#lang',lang);
    assert.equal(new URL(await p.locator('#language-link').evaluate(n=>n.href)).searchParams.get('lang'),lang);
    await p.click('#hear');
    await p.waitForFunction(()=>document.querySelector('#voice').currentTime>0);
    assert.match(await txt(p,'#hear'),/Pause/i);
    await p.click('#hear');await p.waitForFunction(()=>document.querySelector('#hear').textContent.trim().includes('Listen'));
  }
  await p.click('#language-link');
  await p.waitForSelector('#language option[value=te]',{state:'attached'});
  assert.equal(await val(p,'#language'),'te');
  assert.equal(await txt(p,'#pay'),'₹397');
});
await test('keyboard',async p=>{
  await go(p,'/packs/?demo=atta');
  await p.keyboard.press('Tab');assert.match(await p.evaluate(()=>document.activeElement.href),/#workspace$/);
  await p.keyboard.press('Enter');
  await p.focus('#assist button');await p.keyboard.press('Enter');
  assert(await p.isVisible('.tolu-dialog[open]'));
  await p.keyboard.press('Escape');
  assert(await focus(p,'#assist button:first-child'));
  await p.focus('#budget');await p.keyboard.press('Enter');
  assert(await focus(p,'#plan-panel'));
  await p.focus('#send');await p.keyboard.press('Enter');
  await p.waitForURL('**/bill/?cart=1**');
  await p.focus('#copy-plan');await p.keyboard.press('Enter');assert(await focus(p,'#total'));
  await p.keyboard.type('397');await p.keyboard.press('Enter');assert(await focus(p,'#answer'));
  assert.equal(await p.locator('#answer').getAttribute('data-tone'),'pending');
  await p.focus('#lines-verified');await p.keyboard.press('Space');
  assert.equal(await p.locator('#answer').getAttribute('data-tone'),'good');
  await p.focus('#edit');await p.keyboard.press('Enter');assert(await focus(p,'[data-path="items.0.name"]'));
},{width:1366,height:790});
await test('samples',async p=>{
  await go(p,'/packs/?demo=atta');await checkPack(p,'₹397');
  await p.click('[data-s=milk]');await checkPack(p,'₹76');
  await p.click('[data-s=soap]');await checkPack(p,'₹149');
  await p.click('#undo');await checkPack(p,'₹76');
  await p.click('#clear');assert(await focus(p,'#item'));assert(await p.isVisible('#empty-plan'));
  await p.click('#picker button[type=submit]');assert(await p.isVisible('#error'));
  await p.click('#example');await checkPack(p,'₹397');
  await p.fill('#need','७');await p.fill('#budget','₹४००');
  await offer(p,0,'price').fill('११९');await offer(p,1,'price').fill('२७८');await offer(p,2,'price').fill('५०१.५०');
  await checkPack(p,'₹397');
  await p.reload();assert.equal(await val(p,'#need'),'७');await checkPack(p,'₹397');
  await p.fill('#budget','412.999');await p.click('#picker button[type=submit]');assert(await p.isVisible('#error'));
  await p.fill('#budget','४००');await p.fill('#need','0.0004');await p.click('#picker button[type=submit]');assert(await p.isVisible('#error'));
});
await test('resolve-field-errors',async p=>{
  await go(p,'/packs/?demo=atta');
  const price=offer(p,1,'price');
  await price.fill('');
  await p.locator('#picker button[type=submit]').press('Enter');
  assert(await price.evaluate(e=>e===document.activeElement));
  assert.equal(await price.getAttribute('aria-invalid'),'true');
  assert.equal(await price.getAttribute('aria-describedby'),'error');
  assert.match(await txt(p,'#error'),/Price .*2/);
  await price.fill('278');
  assert.equal(await price.getAttribute('aria-invalid'),null);
  await p.fill('#budget','abc');
  await p.locator('#picker button[type=submit]').press('Enter');
  assert.equal(await p.evaluate(()=>document.activeElement.id),'budget');
  await p.fill('#budget','400');
  await checkPack(p,'₹397');
  await go(p,'/bill/?demo=atta');
  assert.ok(await p.locator('.receipt .shopping-line .name').first().evaluate(e=>e.scrollWidth<=e.clientWidth+1));
},{width:320});
await test('manual-packs',async p=>{
  await go(p,'/packs/?new=1');await p.fill('#item','Milk');await p.selectOption('#targetUnit','L');
  await p.fill('#need','1.2');await p.fill('#budget','100');
  await p.locator('#offers .p-row select').first().selectOption('ml');await offer(p,0,'size').fill('200');await offer(p,0,'price').fill('14');
  await offer(p,1,'size').fill('0.5');await offer(p,1,'price').fill('31');await checkPack(p,'₹76');
  for(let i=2;i<6;i++){await p.click('#addpack');assert(await offer(p,i,'size').evaluate(e=>e===document.activeElement));}
  assert(!await p.isVisible('#addpack'));await checkPack(p,'₹76');
  await p.locator('#offers .discard').last().click();assert(await p.isVisible('#addpack'));
  await p.selectOption('#targetUnit','pcs');
  assert.equal(await offer(p,0,'size').inputValue(),'');
  await p.fill('#need','1.5');await offer(p,0,'size').fill('1');await offer(p,1,'size').fill('2');await p.click('#picker button[type=submit]');assert(await p.isVisible('#error'));
  await p.fill('#need','3');await checkPack(p,'₹42');
});
await test('stock',async p=>{
  await go(p,'/packs/?demo=atta');await p.check('#limits');
  await offer(p,1,'limit').fill('0');await checkPack(p,'₹357');
  assert.match(await txt(p,'#summary'),/1 kg short/);assert.match(await txt(p,'#under'),/₹76/);
  await offer(p,0,'limit').fill('1');await checkPack(p,'₹119');
  await offer(p,2,'limit').fill('0');await checkPack(p,'₹119');
    assert.match(await txt(p,'#plan-title'), /stock/i);
    await p.fill('#budget','100');await checkPack(p,'—');
    assert.match(await txt(p,'#left'),/budget/i);
    await p.fill('#budget','400');
  await offer(p,0,'limit').fill('0');await checkPack(p,'—');
    assert.match(await txt(p,'#left'),/sold out/i);
  assert(!await p.isVisible('#send'));assert(!await p.isVisible('#share'));
  await p.uncheck('#limits');await checkPack(p,'₹397');
  await p.fill('#budget','0');await checkPack(p,'₹397');assert(!await p.isVisible('#share'));assert.match(await txt(p,'#under'),/No pack/);
  await p.fill('#budget','');await checkPack(p,'₹397');
  await p.check('#limits');await offer(p,0,'limit').fill('1');await checkPack(p,'₹119');assert.match(await txt(p,'#summary'),/5 kg short/);
  log.notes.push(['stock','limited to 2 kg and no budget',await txt(p,'#plan-title'),await txt(p,'#under')]);
});
await test('handoff',async p=>{
  await go(p,'/packs/?demo=atta');await p.click('#send');await p.waitForURL('**/bill/?cart=1**');
  assert.equal(await txt(p,'#plan-total'),'₹397');
  await p.click('#copy-plan');await p.fill('#total','397');await checkBill(p,'₹397');
  assert.equal(await p.locator('#answer').getAttribute('data-tone'),'pending');
  assert.match(await txt(p,'#finding'),/Only the totals/);
  await p.check('#lines-verified');
  assert.equal(await p.locator('#answer').getAttribute('data-tone'),'good');
  await field(p,1,'qty').fill('2');await p.fill('#total','516');await checkBill(p,'₹119');
  assert.equal(await p.isChecked('#lines-verified'),false);
  assert.equal(await txt(p,'#changes'),'');
  await p.check('#lines-verified');assert.match(await txt(p,'#changes'),/2 kg/);
  await p.click('#changes .change');assert(await field(p,1,'qty').evaluate(e=>e===document.activeElement));
  await field(p,1,'name').fill('आटा २ किलो');await checkBill(p,'₹119');
  assert.equal(await p.isChecked('#lines-verified'),false);
  assert.equal(await p.isVisible('.match-suggestion'),false);
  await p.check('#lines-verified');
  assert(await p.isVisible('.match-suggestion'));await p.click('.match-suggestion');assert.match(await txt(p,'#linked'),/आटा/);
  await snapshot(p,'bill-cross-script',true);
  await p.reload();assert.match(await txt(p,'#linked'),/आटा/);
  await p.click('#linked button');assert(await p.isVisible('.match-suggestion'));
  await p.click('#undo');assert.match(await txt(p,'#linked'),/आटा/);
  await field(p,1,'name').fill('Other');assert.equal((await txt(p,'#linked')).trim(),'');
  await p.click('#clear');await p.reload();assert.equal(await val(p,'#total'),'');assert.equal(await txt(p,'#plan-total'),'');
});
await test('resume-bill',async p=>{
  await go(p,'/bill/');await field(p,0,'name').fill('Moong');
  await field(p,0,'price').fill('६४');await p.fill('#total','64');
  await p.click('#list-link');await p.click('#bill-link');
  assert.equal(await field(p,0,'name').inputValue(),'Moong');
  assert.equal(await val(p,'#total'),'64');
  await go(p,'/bill/?demo=atta');
  assert.equal(await val(p,'#total'),'516');
  await p.click('#undo');assert.equal(await val(p,'#total'),'64');
  await p.click('#clear');await p.click('#list-link');await p.click('#bill-link');
  assert.equal(await val(p,'#total'),'');
});
await test('repeat-basket',async p=>{
  await go(p,'/packs/?demo=atta&lang=hi');await p.click('#keep');
  await p.waitForSelector('#groceries .product-info');
  assert.equal(await txt(p,'#grand'),'₹397');
  assert.match(await txt(p,'#groceries'),/आटा/);
  await p.locator('#groceries input').first().check();
  await p.locator('#groceries button.edit').first().click();
  await p.locator('#item-form button[type=submit]').click();
  await p.click('#packs-link');await p.waitForSelector('#offers [data-key=size]');
  await p.fill('#budget','४०१');await checkPack(p,'₹397');await p.check('#shelf-checked');
  await p.click('#keep');await p.waitForSelector('#groceries .product-info');assert.equal(await txt(p,'#grand'),'₹397');
  await p.selectOption('#language','en');
  await p.click('#packs-link');await p.waitForSelector('#offers [data-key=size]');await p.click('#keep');
  await p.waitForSelector('#groceries .product-info');
  assert.equal(await txt(p,'#grand'),'₹397');
  assert.ok(await p.locator('#groceries input').first().isChecked());
});
await test('change-plan',async p=>{
  const choose=async()=>{
    await go(p,'/packs/?round=tight');
    await p.click('#keep');
    await p.waitForSelector('#revision[open]');
    assert.equal(await p.evaluate(()=>sessionStorage.getItem('tolu.pick.v1')),null);
    assert.ok(!p.url().includes('review'));
  };
  await go(p,'/packs/?round=atta');
  await p.click('#keep');await p.waitForSelector('#groceries .product-info');
  assert.equal(await txt(p,'#grand'),'₹397');
  await choose();
  assert.equal(await txt(p,'#replace-pick strong'),'₹357');
  assert.equal(await txt(p,'#keep-both strong'),'₹754');
  assert.equal(await p.evaluate(()=>document.activeElement.id),'revision-title');
  await snapshot(p,'change-plan-320');
  await p.keyboard.press('Escape');
  assert.equal(await txt(p,'#grand'),'₹397');
  await choose();
  await p.locator('#replace-pick').press('Enter');
  assert.equal(await txt(p,'#grand'),'₹357');
  assert.equal(await p.locator('#groceries li').count(),1);
  await p.click('#undo');
  assert.equal(await txt(p,'#grand'),'₹397');
  await choose();await p.click('#keep-both');
  assert.equal(await txt(p,'#grand'),'₹754');
  await p.click('#undo');await p.locator('#groceries input').first().check();
  await choose();
  assert.equal(await p.isVisible('#replace-pick'),false);
  assert.match(await txt(p,'#revision-note'),/tick/);
  await p.click('#decline-pick');
  assert.equal(await txt(p,'#grand'),'₹397');
  assert.ok(await p.locator('#groceries input').first().isChecked());
  await p.selectOption('#language','hi');
  assert.match(await txt(p,'#groceries'),/आटा/);
  await p.locator('#groceries input').first().uncheck();
  await choose();await snapshot(p,'change-plan-hi');
  await p.click('#replace-pick');await p.click('#checkout');
  await p.waitForFunction(()=>document.querySelector('#plan-total')?.textContent.includes('357'));
  assert.equal(await txt(p,'#plan-total'),'₹357');
},{width:320,height:630});
await test('proposal-scripts',async p=>{
  await go(p,'/list/?demo=trip');
  for(const code of languages){
    await go(p,'/packs/?round=tight&lang='+code);
    await p.click('#keep');
    await p.waitForSelector('#revision[open]');
    assert.equal(await txt(p,'#replace-pick strong'),'₹453');
    assert.equal(await txt(p,'#keep-both strong'),'₹850');
    const wide=await p.locator('#revision').evaluate(d=>[d,...d.querySelectorAll('*')].filter(e=>e.clientWidth>0&&e.scrollWidth>e.clientWidth+2).map(e=>e.id||e.tagName));
    assert.deepEqual(wide,[],code+' '+wide.join(','));
    await p.click('#decline-pick');
    assert.equal(await txt(p,'#grand'),'₹493');
  }
},{width:320,height:568});
await test('measure-warning',async p=>{
  const original='7 kg atta. 2 kg ₹119, 5 kg ₹278, 10 kg ₹501.50';
  await p.route(base+'/api/read',async route=>{
    assert.equal(route.request().postDataJSON().text,original);
    await route.fulfill({json:{draft:{name:'Atta',unit:'g',need:7000,budget:40000,
      offers:[{size:null,price:11900},{size:5000,price:27800},{size:10000,price:50150}],
      checkSizes:{rows:[0],target:false},caution:true}}});
  });
  await go(p,'/packs/?new');
  await p.locator('#assist').getByText('Paste text',{exact:true}).click();
  await p.locator('dialog textarea').fill(original);
  await p.getByRole('button',{name:'Read prices',exact:true}).click();
  await p.waitForSelector('.tolu-missing');
  assert.equal(await txt(p,'.tolu-original p'),original);
  assert.match(await txt(p,'.tolu-missing'),/₹119/);
  await p.getByRole('button',{name:'Use these numbers',exact:true}).click();
  await p.waitForSelector('#offers [aria-invalid=true]');
  assert.equal(await offer(p,0,'size').inputValue(),'');
  assert.equal(await p.isVisible('#plan-panel'),false);
  await offer(p,0,'size').fill('2000');await checkPack(p,'₹397');
});
await test('field-examples',async p=>{
  await go(p,'/packs/?demo=cartons');await checkPack(p,'₹68');
  await go(p,'/packs/?demo=flour');await checkPack(p,'₹348');
  await p.fill('#need','9');await checkPack(p,'₹444');
});
await test('manual-bill',async p=>{
  await go(p,'/bill/');await p.click('#check');assert(await p.isVisible('#error'));assert(await field(p,0,'price').evaluate(e=>e===document.activeElement));
  await field(p,0,'name').fill('Rice');await field(p,0,'qty').fill('१.२५');await field(p,0,'price').fill('₹४२.५०');
  await p.click('#add');assert(await field(p,1,'name').evaluate(e=>e===document.activeElement));
  await field(p,1,'name').fill('Ghee');await field(p,1,'qty').fill('1');await field(p,1,'price').fill('45');
  await p.click('#extras-toggle');await p.fill('#fees','3.5');await p.fill('#discount','5.00');
  assert.equal(await txt(p,'#estimate'),'₹96.63');await p.fill('#total','96.63');await checkBill(p,'₹96.63');
  await p.fill('#total','96.64');await checkBill(p,'₹0.01');
  await p.fill('#discount','999');await p.click('#check');assert(await p.isVisible('#error'));assert(await focus(p,'#discount'));
  await p.fill('#discount','5.00');await p.fill('#total','96.63');await field(p,1,'name').fill('Rice');
  await checkBill(p,'₹96.63');assert(await p.isVisible('.repeat'));
  await p.locator('#items .remove').last().click();assert.equal(await txt(p,'#estimate'),'₹51.63');
  await p.click('#undo');assert.equal(await txt(p,'#estimate'),'₹96.63');
});
await test('manual-list',async p=>{
  await go(p,'/bill/');await p.click('#plan-toggle');await p.click('#plan-done');assert(!await p.isVisible('#plan-edit'));
  await p.click('#plan-toggle');await field(p,0,'name','expected').fill('Rice');await p.click('#plan-done');assert(await p.isVisible('#plan-error'));
  await field(p,0,'price','expected').fill('25');await p.click('#plan-done');assert.equal(await txt(p,'#plan-total'),'₹25');
  await p.click('#copy-plan');await field(p,0,'name').fill('Wheat');await p.check('#lines-verified');await p.fill('#total','25');await checkBill(p,'₹25');
  assert.equal(await p.locator('#answer').getAttribute('data-tone'),'review');
  assert.equal(await p.locator('#changes .change').count(),2);
  await p.click('#plan-toggle');await p.click('#plan-clear');assert.equal(await txt(p,'#plan-total'),'');
});
await test('assist',async p=>{
  await go(p,'/packs/?demo=atta');await p.click('#assist button:nth-child(3)');await p.click('.tolu-sample');
  await p.click('.tolu-dialog .tolu-primary');await p.waitForSelector('.tolu-message.bad');
  assert.match(await txt(p,'.tolu-message'),/type|numbers|online/i);await p.keyboard.press('Escape');await checkPack(p,'₹397');
  await p.click('#assist button:nth-child(2)');await p.click('.tolu-sample');await p.waitForSelector('.tolu-dialog audio');
  assert.equal(await p.locator('.tolu-dialog select option').count(),24);await p.keyboard.press('Escape');
  await p.selectOption('#language','hi');await p.click('#assist button:first-child');await p.click('.tolu-sample');
  await p.waitForSelector('.tolu-dialog canvas');await snapshot(p,'photo-hi');
  const action=await txt(p,'.tolu-dialog .tolu-primary');log.notes.push(['assist','Hindi photo action',action]);
  assert.match(action,/\p{Script=Devanagari}/u);
});
await test('privacy',async p=>{
  const restores=[];
  p.on('console',m=>{if(m.text().startsWith('qa.pageshow:'))restores.push(m.text().slice(12));});
  await p.addInitScript(()=>window.addEventListener('pageshow',event=>console.log('qa.pageshow:'+event.persisted)));
  await go(p,'/packs/?demo=atta&lang=ta');await p.fill('#item','Test-only ginger');await checkPack(p,'₹397');await p.check('#shelf-checked');await p.click('#send');await p.click('#copy-plan');
  await p.fill('#total','397');await checkBill(p,'₹397');
  await go(p,'/privacy/');await p.click('#forget');await p.waitForURL(base+'/');
  const storage=await p.evaluate(()=>[Object.keys(sessionStorage),Object.keys(localStorage)]);
  assert(!storage.flat().some(k=>['tolu.language','tolu.packs.v1','tolu.bill.v1','tolu.cart.v1'].includes(k)));
  await p.goBack();assert(!await p.locator('body').innerText().then(t=>t.includes('Test-only ginger')));
  await p.waitForSelector('#receipt-form:not([inert])');
  assert.equal(await p.evaluate(()=>sessionStorage.getItem('tolu.bill.v1')),null);
  assert.equal(await field(p,0,'name').inputValue(),'');
  await p.goBack();assert.notEqual(await val(p,'#item'),'Test-only ginger');
  log.notes.push(['privacy','language after back',await val(p,'#language')]);
  log.notes.push(['privacy','bfcache pageshow flags',restores]);
});
await test('denied-storage',async p=>{
  await p.addInitScript(()=>{for(const key of ['localStorage','sessionStorage'])Object.defineProperty(window,key,{get(){throw new DOMException('Storage disabled for this fixture','SecurityError');}});});
  await go(p,'/packs/?demo=atta');await p.fill('#need','७');await checkPack(p,'₹397');await p.check('#shelf-checked');
  await p.click('#send');assert.match(await txt(p,'#hand-msg'),/storage|tab/i);
  await go(p,'/bill/?cart=1');assert(await p.isVisible('#notice'));
  await field(p,0,'name').fill('Rice');await field(p,0,'price').fill('19.98');await p.fill('#total','20');await checkBill(p,'₹0.02');
  await go(p,'/privacy/');await p.click('#forget');assert.match(await txt(p,'#result'),/storage|blocked/i);
});
await test('digits',async p=>{
  const zeroes=[0x966,0x9e6,0xae6,0xa66,0xce6,0xd66,0xb66,0xbe6,0xc66,0x660,0x6f0,0xabf0,0x1c50];
  await go(p,'/packs/?demo=atta');const number=(n,z)=>String(n).replace(/\d/g,d=>String.fromCodePoint(z+Number(d)));
  for(const z of zeroes){await p.fill('#need',number(7,z));await p.fill('#budget',number(400,z));await offer(p,0,'price').fill(number('119.50',z));await offer(p,1,'price').fill(number(278,z));await checkPack(p,'₹397.50');}
  await go(p,'/bill/');await field(p,0,'name').fill('आटा');
  for(const z of zeroes){await field(p,0,'qty').fill(number('2',z));await field(p,0,'price').fill(number('119.50',z));await p.fill('#total',number(239,z));await checkBill(p,'₹239');}
});
await test('edge-packs',async p=>{
  await go(p,'/packs/?new=1');await p.selectOption('#targetUnit','g');await p.fill('#need','100000');
  await p.locator('#offers .p-row select').first().selectOption('g');
  await offer(p,0,'size').fill('1');await offer(p,0,'price').fill('0.01');await checkPack(p,'₹1,000');
  await p.fill('#need','100001');await p.click('#picker button[type=submit]');assert(await p.isVisible('#error'));
  await p.fill('#need','5');await offer(p,0,'price').fill('0.001');await p.click('#picker button[type=submit]');assert(await p.isVisible('#error'));
  await offer(p,0,'price').fill('0.50');await checkPack(p,'₹2.50');
  await p.check('#limits');await offer(p,0,'limit').fill('0.5');await p.click('#picker button[type=submit]');assert(await p.isVisible('#error'));
  await offer(p,0,'limit').fill('5');await checkPack(p,'₹2.50');
  await p.fill('#budget','2.49');await checkPack(p,'₹2');assert.match(await txt(p,'#under'),/₹0.01/);
});
await test('handoff-variants',async p=>{
  for(const [key,value] of [['milk','₹76'],['soap','₹149']]){
    await go(p,'/packs/?demo='+key+'&lang=ml');await checkPack(p,value);
    await p.click('#send');await p.waitForSelector('#copy-plan');
    assert.equal(await val(p,'#language'),'ml');assert.equal(await txt(p,'#plan-total'),value);
    await p.click('#copy-plan');await p.fill('#total',value.slice(1));await checkBill(p,value);
    assert.equal(await p.locator('#answer').getAttribute('data-tone'),'pending');
    await p.check('#lines-verified');
    assert.equal(await p.locator('#answer').getAttribute('data-tone'),'good');
  }
});
await test('offline',async(p,ctx)=>{
  await go(p,'/');await p.waitForFunction(()=>navigator.serviceWorker?.controller!=null,null,{timeout:18000});
  const keys=await p.evaluate(async()=>{const ns=await caches.keys();return (await Promise.all(ns.map(async n=>(await (await caches.open(n)).keys()).map(r=>r.url)))).flat();});
  assert(keys.some(k=>k.endsWith('/packs/')));assert(keys.some(k=>k.endsWith('/bill/')));assert(!keys.some(k=>k.includes('/api/')));
  log.notes.push(['offline','cached resources',keys.length]);await ctx.setOffline(true);
  await go(p,'/packs/?demo=atta&lang=hi');await checkPack(p,'₹397');
  await p.fill('#budget','390');await checkPack(p,'₹357');await p.fill('#budget','400');await checkPack(p,'₹397');await p.check('#shelf-checked');
  await p.click('#send');await p.click('#copy-plan');await field(p,1,'qty').fill('२');await p.check('#lines-verified');await p.fill('#total','५१६');await checkBill(p,'₹119');
  await p.click('#ask-shopkeeper summary');const sel=p.locator('#ask-shopkeeper label select');
  const codes=await sel.locator('option').evaluateAll(options=>options.map(o=>o.value));
  assert.equal(codes.length,23);
  for(const code of codes){
    await sel.selectOption(code);
    const tag=({od:'or',mni:'mni-Mtei',sat:'sat-Olck',ks:'ks-Arab',sd:'sd-Deva'})[code]||code;
    await p.waitForFunction(lang=>!!document.querySelector('.tolu-question p[lang="'+lang+'"]')?.textContent,tag);
  }
  await snapshot(p,'offline-shopkeeper',true);
  await p.reload();await checkBill(p,'₹119');
  await go(p,'/privacy/');assert(await p.isVisible('#forget'));await go(p,'/');assert(await p.isVisible('#amount'));
},{offline:true});
await test('layout',async p=>{
  for(const [kind,url] of [['home','/'],['privacy','/privacy/'],['packs','/packs/?demo=atta'],['bill','/bill/?demo=atta']]){
    await go(p,url);
    const app=kind==='packs'||kind==='bill';
    for(const lang of (app?languages:['en'])){
      if(app)await p.selectOption('#language',lang);
      if(app)assert.equal(await txt(p,kind==='packs'?'#pay':'#figure'),kind==='packs'?'₹397':'₹119');
      if(kind==='packs')assert.equal(await val(p,'#item'),await txt(p,'[data-s=atta]'));
      for(const width of widths){
        await p.setViewportSize({width,height:width>768?900:812});
        await p.evaluate(async()=>{await document.fonts.ready;});
        await layout(p,kind,lang,width);
        if((width===320&&['ml','ta','en'].includes(lang))||(width===390&&lang==='hi')||(width===822&&lang==='te')||(width===1280&&lang==='en'))await snapshot(p,kind+'-'+lang+'-'+width,true);
      }
    }
  }
  console.log('Layout states',log.layouts.length,'offscreen or clipped',log.clipping.length);
  assert.equal(log.layouts.filter(([, , ,w,scroll])=>scroll>w+2).length,0);
},{width:1366,height:820});
await test('stress',async p=>{
  await go(p,'/packs/?demo=atta');await p.setViewportSize({width:320,height:700});
  await p.fill('#item','P'.repeat(45));await p.check('#limits');await p.click('#why summary');
  for(const lang of ['en','ta','ml','kn','te']){
    await p.selectOption('#language',lang);await layout(p,'stock+long-item',lang,320);
    assert(await p.locator('.plan-line-item strong').evaluateAll(nodes=>nodes.length>0&&nodes.every(n=>n.getBoundingClientRect().height<parseFloat(getComputedStyle(n).fontSize)*2)));
  }
  await snapshot(p,'extreme-stock',true);
  assert(await p.locator('#send').isDisabled());await p.check('#shelf-checked');
  await p.click('#send');await p.click('#copy-plan');await p.click('#extras-toggle');await p.click('#plan-toggle');
  await field(p,1,'name').fill('X'.repeat(80));await p.fill('#total','1000000.99');await checkBill(p,'₹9,99,603.99');
  for(const lang of ['en','ta','ml','kn','te']){await p.selectOption('#language',lang);await layout(p,'bill+long-item',lang,320);}
  await snapshot(p,'extreme-bill',true);
  assert.equal(log.layouts.filter(([kind,, ,w,scroll])=>kind.includes('+')&&scroll>w+2).length,0);
});
}finally{
  await browser.close();const target=path.join(dir,'report'+(chosen.size?'-'+Array.from(chosen).join('-'):'')+'.json');
  await writeFile(target,JSON.stringify(log,null,2));
  console.log('Summary',log.checks.length,'cases,',log.errors.length,'JS errors,',log.unwanted.length,'nonlocal requests,',log.clipping.length,'possible layout issues. Report at',target);
  if(log.checks.some(([,status])=>status==='fail')||log.errors.length||log.unwanted.length)process.exitCode=1;
}

