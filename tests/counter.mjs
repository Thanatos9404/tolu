/**
 * Counter display tests for Chrome. Start the local dev server and run
 * node tests/counter.mjs. Screenshots and a report go in test-results/counter.
 * Fixtures only. Block external and service requests. Simulate audio playback.
 */
import { chromium } from 'playwright';
import { strict as assert } from 'node:assert';
import { mkdir, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { join } from 'node:path';

const origin = 'http://127.0.0.1:8787';
const output = fileURLToPath(new URL('../test-results/counter/', import.meta.url));
await mkdir(output, { recursive: true });
const browser = await chromium.launch({ channel: 'chrome', headless: true });
const context = await browser.newContext({
  viewport: { width: 390, height: 844 }, reducedMotion: 'reduce',
  deviceScaleFactor: 1, hasTouch: true, isMobile: true
});
const log = { checks: [], layout: [], blocked: [], scripts: [], networkDuringCard: [] };
const languages = ['en', 'hi', 'bn', 'gu', 'kn', 'ml', 'mr', 'od', 'pa', 'ta', 'te'];
const widths = [[320,568],[360,620],[390,844],[412,915],[768,1024],[1280,800]];
let openCard = false;
await context.route('**/*', route => {
  const req = route.request(), url = new URL(req.url());
  if (url.origin !== origin || req.method() !== 'GET' || /^\/(api|mcp)/.test(url.pathname)) {
    log.blocked.push([req.method(), url.hostname, url.pathname]);
    return route.abort('blockedbyclient');
  }
  return route.continue();
});
const p = await context.newPage();
p.setDefaultTimeout(7000);
p.on('pageerror', event => log.scripts.push(event.message));
p.on('request', req => {
  if(openCard) log.networkDuringCard.push(new URL(req.url()).pathname);
});
p.on('requestfailed', req => {
  if (req.resourceType()==='script') console.error(new URL(req.url()).pathname, req.failure()?.errorText);
});
// Test the sample readout without starting any real audio.
await p.addInitScript(() => {
  window.audioCheck = { played:false, paused:false, removed:false };
  window.Audio = class {
    async play() { window.audioCheck.played = true; }
    pause() { window.audioCheck.paused = true; }
    removeAttribute(key) { window.audioCheck.removed = key === 'src'; }
  };
});
const element = id => p.locator('#' + id);
const text = id => element(id).innerText();
const click = id => element(id).click();
const fill = (id, value) => element(id).fill(value);
const value = id => element(id).inputValue();
const photo = name => p.screenshot({ path:join(output, name + '.png'), animations:'disabled' });
const card = element('counter-card');
const lang = code => element('counter-language').selectOption(code);
const resize = ([width,height]) => p.setViewportSize({width,height});
const check = label => { log.checks.push(label); console.log('PASS', label); };
async function start(query) {
  assert.equal((await p.goto(origin + '/packs/?' + query)).status(), 200);
  await p.waitForSelector('#offers input');
  await p.evaluate(() => document.fonts.ready);
}
async function open() {
  openCard = true;
  await click('counter-open');
  await card.waitFor({state:'visible'});
  assert.equal(await card.evaluate(d => d.matches(':modal')),true);
  assert.equal(await element('counter-close').evaluate(b => b === document.activeElement),true);
  assert.equal(await p.getByRole('textbox').count(),0);
  assert.equal(await p.getByRole('dialog').count(),1);
}
async function close(escape=false) {
  if(escape) await p.keyboard.press('Escape');
  else await click('counter-close');
  await card.waitFor({state:'hidden'});
  await p.waitForFunction(() => document.activeElement.id === 'counter-open');
  openCard = false;
}
async function result() {
  await p.locator('.go-find').click();
  await element('plan-panel').waitFor({state:'visible'});
}
async function layout(state) {
  const info=await card.evaluate(d => {
    const nodes = [d,...d.querySelectorAll('div,li,p,span,h2,button,select,strong,small,b')];
    const issues = [];
    for(const n of nodes) {
      if(n.hidden || !n.getClientRects().length) continue;
      const {left,right}=n.getBoundingClientRect();
      if((n.clientWidth && n.scrollWidth > n.clientWidth+2 && n.tagName!=='SELECT') || left< -1 || right>innerWidth+1) {
        issues.push([n.id || n.className || n.tagName, n.clientWidth, n.scrollWidth, left, right]);
      }
    }
    return { width: innerWidth, height: innerHeight, lang:d.lang, scroll:d.scrollHeight - d.clientHeight, issues };
  });
  log.layout.push({ state, ...info });
  if(info.issues.length) console.log('OVERFLOW',state,JSON.stringify(info));
}
async function states(state, screenshots) {
  for (const dims of widths) {
    await resize(dims);
    for (const code of languages) {
      await lang(code);
      await layout(state);
      assert.equal(await card.getAttribute('lang'),code==='od'?'or':code);
      const visible=await card.innerText();
      assert(!/undefined|null|NaN|\[object/.test(visible));
      for(const id of ['counter-name','counter-quantity','counter-total','counter-price','counter-request']) {
        assert((await text(id)).trim());
      }
      if(screenshots.includes(dims[0]+'-'+code)) await photo(state+'-'+dims[0]+'-'+code);
    }
  }
  await lang('en');
  await resize([390,844]);
}
try {
  await start('demo=atta&lang=en');
  await p.waitForFunction(() => !!navigator.serviceWorker.controller, null, {timeout:20000});
  await context.setOffline(true);
  await p.reload();
  await element('counter-open').waitFor({state:'visible'});
  await click('speak');
  await p.waitForFunction(() => window.audioCheck.played);
  await element('counter-open').focus();
  await p.keyboard.press('Enter');
  await card.waitFor({state:'visible'});
  assert.deepEqual(await p.evaluate(() => window.audioCheck),{played:true,paused:true,removed:true});
  assert.equal(await p.locator('.tolu-read-status').innerText(),'');
  await p.keyboard.press('Shift+Tab');
  assert.equal(await p.evaluate(()=>document.activeElement.id),'counter-language');
  await p.keyboard.press('Tab');
  assert.equal(await p.evaluate(()=>document.activeElement.id),'counter-close');
  await p.evaluate(()=>document.getElementById('budget').focus());
  assert.equal(await p.evaluate(()=>document.activeElement.id),'counter-close');
  await close(true);
  check('Opening by keyboard stops sample playback and traps focus inside the card');
  await open();
  assert.equal(await text('counter-name'),'Atta');
  assert.equal(await text('counter-price'),'₹397');
  assert.equal(await text('counter-quantity'),'7 kg');
  assert((await text('counter-lines')).includes('5 kg'));
  assert((await text('counter-lines')).includes('2 kg'));
  assert(!/400|₹3\b|501|476|budget|left|stock|short/.test(await card.innerText()));
  assert.equal(await element('counter-partial').isVisible(),false);
  assert(await element('counter-example').isVisible());
  check('Offline reload, exact atta basket, no budget or alternative offers');
  await states('atta',['320-en','320-ml','320-te','320-ta','390-hi','390-en','1280-en']);
  await lang('hi');
  assert.equal(await text('counter-name'),'आटा');
  assert.equal(await value('language'),'en');
  assert.equal(await p.evaluate(()=>localStorage.getItem('tolu.language')),'en');
  assert.equal(await p.evaluate(()=>document.documentElement.lang),'en');
  assert.equal(await p.evaluate(()=>new URL(location.href).searchParams.get('lang')),'en');
  await p.emulateMedia({media:'print'});
  const printText=await p.locator('body').innerText();
  assert(!/₹400|₹3\b|501|budget|left|stock|short/i.test(printText));
  assert(printText.includes('₹397'));
  await p.emulateMedia({media:'screen'});
  await close(true);
  assert.equal(await value('budget'),'400');
  await open();
  assert.equal(await value('counter-language'),'en');
  await close();
  check('Language switch, print privacy, focus return, close and Escape');
  await fill('budget','390');
  await result();
  await open();
  assert.equal(await text('counter-price'),'₹357');
  assert.equal(await text('counter-quantity'),'6 kg');
  assert.equal(await element('counter-lines').locator('li').count(),1);
  const partial=await card.innerText();
  assert(partial.includes('3 ×') && partial.includes('2 kg') && partial.includes('₹119 / pack'));
  assert(!/390|397|7 kg|budget|left|stock|₹33|₹7\b/.test(partial));
  assert(await element('counter-partial').isVisible());
  await states('partial',['320-ta','390-hi','390-en']);
  await close();
  check('Lower budget chooses only the affordable partial basket');
  await fill('budget','0');
  await result();
  assert(!(await element('counter-open').isVisible()));
  await fill('budget','');
  await element('limits').check();
  const stocks = p.locator('#offers .stock');
  for(const i of [0,1,2]) await stocks.nth(i).fill(i===0 ? '1' : '0');
  await result();
  await open();
  assert.equal(await text('counter-price'),'₹119');
  assert.equal(await text('counter-quantity'),'2 kg');
  assert(await element('counter-partial').isVisible());
  await close();
  await stocks.first().fill('0');
  await result();
  assert(!(await element('counter-open').isVisible()));
  check('No card for empty basket, partial marker for stock-only shortfall');
  await start('demo=milk&lang=en');
  await open();
  assert.equal(await text('counter-name'),'Milk');
  assert.equal(await text('counter-quantity'),'1.2 L');
  assert.equal(await text('counter-price'),'₹76');
  await lang('te');
  assert.equal(await text('counter-name'),'పాలు');
  await photo('milk-te');
  await close();
  await start('demo=soap&lang=hi');
  await open();
  assert.equal(await text('counter-name'),'साबुन');
  assert.equal(await text('counter-quantity'),'5 नग');
  await lang('en');
  assert.equal(await text('counter-name'),'Soap');
  assert.equal(await text('counter-quantity'),'5 pcs');
  await close();
  check('Mixed ml/L offers and piece-count units, sample labels across languages');
  await start('round=last&lang=hi');
  await open();
  assert.equal(await text('counter-name'),'दूध');
  assert.equal(await text('counter-price'),'₹34');
  assert.equal(await text('counter-quantity'),'500 मिली');
  assert(await element('counter-partial').isVisible());
  assert(await element('counter-example').isVisible());
  assert(!/₹69|₹80|₹35|₹11/.test(await card.innerText()));
  await states('last',['320-hi','320-ta','390-en']);
  await close();
  check('The last-carton practice link shows exactly one half litre for ₹34');
  await start('demo=atta&lang=en');
  await fill('item','Private contact 555-0123 · ₹458');
  await fill('budget','00458');
  await result();
  await open();
  assert(!/Private|555|0123|458|Atta|400/.test(await card.innerText()));
  assert.equal(await text('counter-name'),'These packs');
  await close();
  await fill('need','');
  await p.locator('.go-find').click();
  assert(!(await element('counter-open').isVisible()));
  check('Private custom text stays off the counter, invalid input hides previous result');
  await start('new=1&lang=en');
  await fill('need','10');
  await fill('budget','600');
  await p.locator('#offers [data-key=size]').first().fill('10');
  await p.locator('#offers [data-key=price]').first().fill('501.50');
  await result();
  await open();
  assert.equal(await text('counter-price'),'₹501.50');
  assert(!/600|98\.50/.test(await card.innerText()));
  await close();
  await fill('budget','');
  await fill('need','100');
  await p.locator('#offers [data-key=size]').first().fill('0.001');
  await p.locator('#offers [data-key=price]').first().fill('1000000');
  await result();
  await open();
  assert.equal(await text('counter-price'),'₹1,00,00,00,00,000');
  assert.equal(await text('counter-quantity'),'100 kg');
  await states('big',['320-ta','320-en','390-hi']);
  await close();
  check('Half rupee and stress case with 100,000 one-gram packs');
  await start('new=1&lang=en');
  await element('targetUnit').selectOption('g');
  await fill('need','2100');
  await fill('budget','311.25');
  await element('limits').check();
  for(let i=2;i<6;i++) await click('addpack');
  const all=p.locator('#offers .p-row');
  for(let i=0;i<6;i++) {
    const row=all.nth(i);
    await row.locator('select').selectOption('g');
    await row.locator('[data-key=size]').fill(String((i+1)*100));
    await row.locator('[data-key=price]').fill(String(10+i));
    await row.locator('[data-key=limit]').fill('1');
  }
  await result();
  await open();
  assert.equal(await text('counter-price'),'₹75');
  assert.equal(await text('counter-quantity'),'2.1 kg');
  assert.equal(await element('counter-lines').locator('li').count(),6);
  assert(!/311|236/.test(await card.innerText()));
  await resize([320,568]);
  await photo('six-packs-en');
  await lang('ta');
  await layout('six');
  await element('counter-price').scrollIntoViewIfNeeded();
  assert(await element('counter-price').evaluate(node=>{
    const box=node.getBoundingClientRect();
    return box.top >= 0 && box.bottom <= innerHeight;
  }));
  await close();
  await resize([390,844]);
  check('Six limited offers, quantity conversion and access to a scrolling total');
  await start('demo=atta&lang=en');
  // Do both in the same tick to stay ahead of the normal input debounce.
  await p.evaluate(()=>{
    const input = document.getElementById('budget');
    input.value='390';
    input.dispatchEvent(new Event('input',{bubbles:true}));
    document.getElementById('counter-open').click();
  });
  await card.waitFor({state:'visible'});
  assert.equal(await text('counter-price'),'₹357');
  await close();
  check('Immediate click during a pending calculation uses the fresh result');
  assert.deepEqual(log.blocked,[]);
  assert.deepEqual(log.scripts,[]);
  assert.deepEqual(log.networkDuringCard,[]);
  assert.equal(log.layout.filter(v=>v.issues.length).length,0);
  assert.equal(log.layout.filter(v=>v.state==='atta' && v.scroll>0).length,0);
  check(log.layout.length+' layout checks and zero service calls from the card');
} catch(error) {
  await photo('counter-failure').catch(()=>{});
  console.error(error.stack);
  process.exitCode=1;
} finally {
  await writeFile(join(output, 'counter-report.json'), JSON.stringify(log, null, 2));
  await browser.close();
}
