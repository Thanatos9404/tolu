// Local-only check. No cookies or shopping notes leave this browser context.
import {chromium} from 'playwright';
import assert from 'node:assert/strict';
import {noteWords} from '../public/list/note-words.js';
import {listWords} from '../public/list/words.js';
import {listText} from '../public/lib/list.js';

const base='http://127.0.0.1:8787';
const browser=await chromium.launch({channel:'chrome',headless:true});
const ctx=await browser.newContext({viewport:{width:320,height:660},serviceWorkers:'block',reducedMotion:'reduce'});
const errors=[],blocked=[];
await ctx.route('**/*',async r=>{
  const req=r.request(),url=new URL(req.url());
  if(url.origin===base&&req.method()==='GET'&&!url.pathname.startsWith('/api/'))return r.continue();
  blocked.push(url.pathname);return r.abort();
});
const page=await ctx.newPage();
page.on('pageerror',e=>errors.push(e.message));
page.setDefaultTimeout(4300);
const id=s=>page.locator('#'+s),dialog=page.locator('dialog.tolu-dialog');
const boxes=dialog.locator('.note-item'),messages=dialog.locator('.tolu-message');
const choiceAt=i=>boxes.nth(i).locator('.note-count-choice');
const fields=i=>boxes.nth(i).locator('.note-fields input');
const state=()=>page.evaluate(()=>JSON.parse(sessionStorage.getItem('tolu.list.v1')));
let t,layouts=0;
const click=(name,scope=dialog)=>scope.getByRole('button',{name,exact:true}).click();
async function open(lang){
  t=noteWords[lang];
  await ctx.setOffline(false);
  await page.goto(base+'/list/?lang='+lang);
  await id('shopping-note').getByRole('button',{name:t.paste,exact:true}).waitFor();
  await ctx.setOffline(true);
}
async function paste(text){
  await click(t.paste,id('shopping-note'));
  await dialog.locator('textarea').fill(text);
  await click(t.local);
}
async function fit(){
  const spill=await dialog.evaluate(d=>[d,...d.querySelectorAll('.note-fields,.note-count-choice,.note-item,.note-count-choice p,button')].filter(n=>n.clientWidth>0&&n.scrollWidth>n.clientWidth+2).map(n=>[n.className,n.scrollWidth-n.clientWidth]));
  assert.deepEqual(spill,[]);layouts++;
}
async function price(value,total) {
  await page.locator('#groceries input').first().click();
  await id('price').fill(value);
  await id('save').click();
  assert.equal(await id('grand').innerText(),total);
}
try {
  for(const lang of Object.keys(noteWords)){
    await open(lang);
    const soap=t.example.split('\n')[1];
    await paste('3 '+soap);
    const group=choiceAt(0);
    assert.equal(await group.getAttribute('aria-label'),t.confirmCount);
    assert.equal(await fields(0).last().inputValue(),'1');
    await fit();
    if(process.env.TOLU_REVIEW_OUT&&['en','hi','ta'].includes(lang))await page.screenshot({path:process.env.TOLU_REVIEW_OUT+'/count-'+lang+'.png'});
    await click(t.add);
    assert.equal(await state(),null);
    assert.equal(await messages.textContent(),t.confirmCount);
    assert.equal(await page.evaluate(()=>document.activeElement.textContent),'3 × '+soap);
    await page.keyboard.press('Enter');
    assert.equal(await fields(0).first().inputValue(),soap);
    assert.equal(await fields(0).last().inputValue(),'3');
    await fit();
    await click(t.keepName,group);
    assert.equal(await fields(0).first().inputValue(),'3 '+soap);
    assert.equal(await fields(0).last().inputValue(),'1');
    await fit();
    await click('3 × '+soap,group);
    await click(t.edit);await click(t.review);
    assert.equal(await fields(0).last().inputValue(),'3');
    await click(t.add);
    assert.deepEqual((await state()).items,[{name:soap,qty:3,price:null,checked:false}]);
    await price('34','₹102');
    await id('clear').click();
  }
  await open('en');
  await paste('2 milk\nMilk 2 packets\n5 Star\nAtta 7 kg\n☑ 3 साबुन');
  assert.equal(await dialog.locator('.note-count-choice:visible').count(),2);
  await click('2 × milk',choiceAt(0));
  await click('2 × Milk',choiceAt(1));
  assert.equal(await boxes.nth(1).locator('.note-keep input').isChecked(),false);
  assert.equal(await boxes.nth(1).locator('.note-duplicate').isVisible(),true);
  await click(t.add);
  assert.deepEqual((await state()).items.map(x=>[x.name,x.qty]),[['milk',2],['5 Star',1],['Atta 7 kg',1]]);
  await id('undo').click();
  await paste('Milk 2 packets\n3 Eggs');
  await click(t.keepName,choiceAt(0));
  await fields(1).first().fill('Eggs');
  await fields(1).last().fill('४');
  await click(t.add);
  assert.deepEqual((await state()).items.map(x=>[x.name,x.qty]),[['Milk 2 packets',1],['Eggs',4]]);
  await id('clear').click();
  const copied=listText({sample:false,budget:8000,items:[
    {name:'Aloo kg',price:4000,qty:0.5,checked:false}
  ]},listWords('hi'));
  await paste(copied);
  const qty=fields(0).last();
  assert.equal(await qty.getAttribute('inputmode'),'decimal');
  assert.equal(await qty.inputValue(),'0.5');
  for(const bad of ['0','0.0001','100001','']){
    await qty.fill(bad);await click(t.add);
    assert.equal(await messages.textContent(),listWords('en').errQty);
    assert.equal(await state(),null);
  }
  await qty.fill('०.५');await click(t.more);
  await fields(1).first().fill('Sugar');
  await fields(1).last().fill('0.25');
  await click(t.add);
  assert.equal(await messages.textContent(),t.numbers);
  await click(t.remove,boxes.nth(1));await fit();await click(t.add);
  assert.deepEqual(await state(),{budget:null,sample:false,items:[{name:'Aloo kg',qty:0.5,price:null,checked:false}]});
  await price('40','₹20');
  assert.deepEqual(errors,[]);assert.deepEqual(blocked,[]);
  console.log('PASS',layouts,'offline layouts, 11 languages, ambiguous quantities, duplicate checks, manual edits, exports, ₹102 and ₹20.');
} finally {await browser.close();}
