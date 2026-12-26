/**
 * node tests/cashier.mjs starts an isolated static server, checks the real
 * browser flow and closes the server. No credentials, internet or mic needed.
 */
import { chromium } from 'playwright';
import { strict as assert } from 'node:assert';
import { mkdir, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { serve } from './cashier-server.mjs';
import {fixedQuestion} from '../public/lib/counter-questions.js';
import { allLanguages, languages } from '../public/lib/language.js';
import { helpWords } from '../public/lib/help-words.js';
import { words } from '../public/bill/words.js';

const output = fileURLToPath(new URL('../test-results/cashier/',import.meta.url));
await mkdir(output,{ recursive:true });
const browser = await chromium.launch({channel:'chrome',headless:true,ignoreDefaultArgs:['--disable-back-forward-cache']});
const {server,origin} = await serve();
const ctx = await browser.newContext({
  reducedMotion:'reduce', viewport:{width:390,height:844}, deviceScaleFactor:1, isMobile:true,hasTouch:true
});
const log = { browser:browser.version(), checks:[], layouts:[], errors:[], blocked:[], cardRequests:[] };
let cardActive = false;
await ctx.route('**/*', async route => {
  const req = route.request(), u = new URL(req.url());
  if (req.method() !== 'GET' || u.origin !== origin || /^(\/api|\/mcp)/.test(u.pathname)) {
    log.blocked.push([req.method(),u.host,u.pathname]);
    return route.abort('blockedbyclient');
  }
  return route.continue();
});
const p = await ctx.newPage();
p.setDefaultTimeout(6000);
p.on('pageerror', e => log.errors.push(e.message));
p.on('requestfailed', req => {
  if (req.resourceType()==='script' || req.resourceType()==='stylesheet') {
    const detail = [new URL(req.url()).pathname,req.failure()?.errorText];
    log.errors.push(detail); console.error('Failed resource',detail);
  }
});
p.on('request', req => { if (cardActive) log.cardRequests.push(new URL(req.url()).pathname); });
await p.addInitScript(() => {
  // Audible feedback is replaced here. Neither a fetch nor playback leaves
  // this page. Check the original controller's stop and cancellation logic.
  const real = window.fetch;
  window.mock = {plays:0,stops:0,removed:false,aborts:0};
  window.fetch = (url,init) => {
    if (url !== '/api/speak') return real(url,init);
    if (mock.pending) return new Promise((_ok,reject) => {
      mock.waiting = true;
      init.signal.addEventListener('abort', () => { mock.aborts++; reject(new Error('aborted')); });
    });
    return Promise.resolve(Response.json({audio:'AA==',caption:'PRIVATE AUDIO CAPTION 516'}));
  };
  window.Audio = class {
    async play() { mock.plays++; }
    pause() { mock.stops++; }
    removeAttribute(key) { mock.removed = key === 'src'; }
  };
});
const id = s => p.locator('#'+s);
const read = s => id(s).innerText();
const click = s => id(s).click();
const field = s => p.locator('[data-path="'+s+'"]');
const fill = (s,value) => field(s).fill(value);
const focus = () => p.evaluate(() => document.activeElement.id);
const capture = s => p.screenshot({path:output + s + '.png', animations:'disabled'});
const card = id('counter-card'), button = id('counter-open'), select = id('counter-language');
const lang = code => select.selectOption(code);
const ui = code => id('language').selectOption(code);
const check = msg => { console.log('PASS',msg);log.checks.push(msg); };
const resize = ([width,height]) => p.setViewportSize({width,height});
const dims = [[320,568],[360,640],[390,844],[412,915],[768,1024],[812,375],[1280,800]];
const sw = () => p.evaluate(async () => { await navigator.serviceWorker.ready; });
async function load(path='/bill/?demo=atta&lang=en') {
  assert.equal((await p.goto(origin+path)).status(),200);
  await p.waitForSelector('#items input');
  await p.evaluate(() => document.fonts.ready);
}
async function open(key) {
  cardActive = true;
  if (key) { await button.focus(); await p.keyboard.press(key); } else await button.click();
  await card.waitFor({state:'visible'});
  assert.equal(await card.evaluate(d => d.matches(':modal')),true);
  assert.equal(await focus(),'counter-close');
  assert.equal(await p.getByRole('textbox').count(),0);
  assert.equal(await p.getByRole('dialog').count(),1);
  assert.equal(await id('workspace').isVisible(),false);
}
async function close(escape=false) {
  if (escape) await p.keyboard.press('Escape'); else await click('counter-close');
  await card.waitFor({state:'hidden'});
  await p.waitForFunction(() => document.activeElement.id === 'counter-open');
  await empty();
  cardActive = false;
}
async function empty() {
  assert.equal(await card.locator('[data-clear]').evaluateAll(nodes=>nodes.every(n=>!n.textContent)),true);
}
async function concealed() {
  assert.equal(await button.isVisible(),false);
  assert.equal(await card.isVisible(),false);
  await empty();
}
async function layout(code,kind='sample') {
  const info = await card.evaluate(d => {
    const issues = [];
    for (const n of [d,...d.querySelectorAll('div,p,span,dd,dt,h2,select,button,strong')]) {
      if (n.hidden || !n.getClientRects().length) continue;
      const {left,right} = n.getBoundingClientRect();
      if ((n.clientWidth && n.scrollWidth > n.clientWidth + 2 && n.tagName !== 'SELECT') ||
           left < -1 || right > innerWidth + 1) issues.push([n.id || n.className,n.clientWidth,n.scrollWidth,left,right]);
    }
    const lower = document.getElementById('counter-request').getBoundingClientRect().bottom;
    return {width:innerWidth,height:innerHeight,scroll:d.scrollHeight-d.clientHeight,cut:Math.max(0,Math.ceil(lower-innerHeight)),issues};
  });
  log.layouts.push({code,kind,...info});
  if (info.issues.length) console.warn('OVERFLOW',code,kind,info);
}
try {
  await load();
  await sw();
  await p.waitForFunction(() => navigator.serviceWorker.controller !== null);
  await click('speak');
  await p.waitForFunction(() => mock.plays === 1);
  await open('Enter');
  assert.deepEqual(await p.evaluate(() => mock),{plays:1,stops:1,removed:true,aborts:0});
  assert.equal(await p.locator('.tolu-read-status').innerText(),'');
  await p.keyboard.press('Shift+Tab');
  assert.equal(await focus(),'counter-language');
  await p.keyboard.press('Tab');
  assert.equal(await focus(),'counter-close');
  await id('total').evaluate(el=>el.focus());
  assert.equal(await focus(),'counter-close');
  await close(true);
  await ui('hi'); // A different language deliberately misses the first readout's memory cache.
  await p.evaluate(() => {mock.pending=true;});
  await click('speak');
  await p.waitForFunction(() => mock.waiting);
  await open('Space');
  await p.waitForFunction(() => mock.aborts === 1);
  await close();
  await ui('en');
  check('Keyboard open, inert background, Escape and close focus return, playing and pending speech stopped');

  await ctx.setOffline(true);
  assert.equal((await p.reload()).fromServiceWorker(),true);
  await button.waitFor();
  const pageBefore = p.url();
  assert.equal(await read('figure'),'₹119');
  assert.equal(await read('plan-total'),'₹397');
  assert.equal(await id('total').inputValue(),'516');
  await empty();
  await capture('before-show');
  await open();
  assert.equal(await read('counter-name'),'Line 2');
  assert.equal(await read('counter-quantity'),'Atta · 2 kg');
  assert.equal(await read('counter-example'),'Sample');
  assert.equal(await read('counter-price'),'+₹119');
  assert.equal(await select.locator('option').count(),23);
  assert.equal(await select.getAttribute('aria-label'),'Question language');
  assert(!/397|516|278|5 kg|PRIVATE|receipt|budget/.test(await card.innerText()));
  await p.emulateMedia({media:'print'});
  assert(await card.isVisible());
  for (const element of ['main','header','footer','.counter-tools','form']) assert(!(await p.locator(element).first().isVisible()));
  assert.equal(await read('counter-price'),'+₹119');
  await capture('print-only');
  await p.emulateMedia({media:'screen'});
  check('Offline service-worker reload, sample, one line only, no unrelated totals, print-only card');

  const examples = ['320-en','320-ta','320-ml','320-as','390-en','390-hi','390-sat','390-mni','390-sd','390-ur','390-ks','390-te','812-ta','812-en','1280-en'];
  for (const size of dims) {
    await resize(size);
    for (const code of Object.keys(allLanguages)) {
      await lang(code);
      const ui = Object.hasOwn(languages,code)?code:'en';
      const t = words(ui), q = id('counter-request');
      assert.equal(await q.getAttribute('lang'),({od:'or',mni:'mni-Mtei',sd:'sd-Deva',sat:'sat-Olck',ks:'ks-Arab'})[code] || code);
      assert.equal(await q.getAttribute('dir'),['ks','ur'].includes(code)?'rtl':'ltr');
      assert.equal(await q.innerText(),Object.hasOwn(languages,code)?helpWords(code).qExtra:fixedQuestion(code,'extra'));
      assert.equal(await read('counter-planned'),t.planned);
      assert.equal(await read('counter-billed'),t.billed);
      assert.equal(await read('counter-planned-count'),'1');
      assert.equal(await read('counter-billed-count'),'2');
      assert.equal(await read('counter-price'),'+₹119');
      assert(!/undefined|null|NaN|397|516|278/.test(await card.innerText()));
      await layout(code);
      if(examples.includes(size[0]+'-'+code)) await capture('sample-'+size[0]+'-'+code);
    }
  }
  assert.equal(p.url(),pageBefore);
  await close(true);
  assert.equal(await id('language').inputValue(),'en');
  await open();
  assert.equal(await select.inputValue(),'en');
  await close();
  check('23 fixed questions across 7 viewports, correct script and RTL tags, 11 sets of local labels, no preference or URL changes');

  await resize([320,568]);
  for(const code of Object.keys(languages)){
    await ui(code);
    assert((await button.innerText()).trim());
    assert(await button.evaluate(n=>n.clientWidth >= n.scrollWidth-1 && n.getBoundingClientRect().right<=innerWidth+1));
    await open();
    assert.equal(await select.inputValue(),code);
    assert.equal(await id('counter-close').getAttribute('aria-label'),helpWords(code).close);
    await lang('sd');
    assert.equal(await read('counter-planned'),words(code).planned);
    await close();
  }
  await ui('en');
  await resize([390,844]);
  await fill('items.1.name','आटा २ किलो');
  await concealed();
  await p.locator('.match-suggestion').click();
  await open();
  await lang('hi');
  assert.equal(await read('counter-quantity'),'आटा · 2 किलो');
  await close();
  await p.locator('#linked button').click();
  await concealed();
  await click('undo');
  assert(await button.isVisible());
  await fill('items.1.name','दूध २ किलो');
  assert.equal(await p.locator('.match-suggestion').count(),0);
  await p.locator('.match-choice select').selectOption('Atta 2 kg');
  await concealed();
  await fill('items.1.name','Atta 2 L');
  await p.locator('.match-choice select').selectOption('Atta 2 kg');
  await concealed();
  check('11 UI labels, explicit mixed-script match, unlink and undo, same-size product mismatch and wrong-unit manual choice withheld');

  await click('example');
  await fill('items.1.qty','1');
  await click('add');
  await fill('items.2.name','ATTA २kg');
  await fill('items.2.price','119');
  assert(await p.locator('#changes .repeat').isVisible());
  await concealed();
  await click('example');
  await fill('total','517');
  await concealed();
  await fill('items.1.qty','1');
  await fill('items.1.price','239');
  await concealed();
  await click('example');
  await click('extras-toggle');
  await fill('fees','10');
  await fill('total','526');
  await open();
  assert(!(await id('counter-sum').isVisible()));
  assert(!/₹/.test(await card.innerText()));
  await close();
  check('Two duplicate lines, total mismatch and price-only changes withheld, extra charges hide the signed amount');

  await click('clear');
  await concealed();
  await fill('items.0.name','PRIVATE NOTE 555 <b>onions</b>');
  await fill('items.0.price','19.25');
  await fill('items.0.qty','1');
  await fill('total','19.25');
  await click('plan-toggle');
  await fill('expected.0.name','PRIVATE NOTE 555 <b>onions</b>');
  await fill('expected.0.price','19.25');
  await fill('expected.0.qty','3');
  await click('plan-done');
  await concealed();
  await click('check');
  await open();
  assert.equal(await read('counter-name'),'Line 1');
  assert.equal(await read('counter-price'),'−₹38.50');
  assert(!(await id('counter-quantity').isVisible()));
  assert(!(await id('counter-example').isVisible()));
  assert(!/PRIVATE|555|onion|19\.25|57\.75/.test(await card.evaluate(n=>n.outerHTML)));
  assert(!/PRIVATE|555|onion|19\.25|57\.75/.test(await p.locator('body').ariaSnapshot()));
  await capture('fewer-private');
  await close();
  await fill('items.0.qty','100000');
  await click('plan-toggle');
  await fill('expected.0.qty','9999');
  await click('plan-done');
  await fill('total','1925000');
  await resize([320,568]);
  await open();
  assert.equal(await read('counter-billed-count'),'100000');
  for (const code of Object.keys(languages)) { await lang(code); await layout(code,'large'); }
  await lang('en');
  await capture('large-value');
  await close();
  check('Manual checkout before and after check, no free text in DOM or accessible view, fewer items with paise, six-digit counts');

  await open();
  cardActive=false;
  await p.goto(origin+'/list/');
  await p.goBack();
  await button.waitFor();
  await empty();
  assert(!(await card.isVisible()));
  await click('clear');
  await concealed();
  await p.reload();
  await p.waitForSelector('#items input');
  await concealed();
  assert.equal(await id('total').inputValue(),'');
  check('Navigation, back, Start over and offline refresh keep the card closed and its fields empty');
  await p.goto(origin+'/packs/?demo=atta&lang=en');
  await click('send');
  await p.waitForURL('**/bill/?cart=1**');
  await click('copy-plan');
  await fill('total','397');
  await click('check');
  await concealed();
  await fill('items.1.qty','2');
  await fill('total','516');
  await click('check');
  await concealed();
  assert.equal(await id('speak').isVisible(),false);
  await click('lines-verified');
  await open();
  assert.equal(await read('counter-quantity'),'Atta · 2 kg');
  assert.equal(await read('counter-price'),'+₹119');
  assert(!/397|516|400|278/.test(await card.innerText()));
  // A late form update during a display must invalidate the visible result.
  await id('total').evaluate(el=>{
    el.value='515';
    el.dispatchEvent(new Event('input',{bubbles:true}));
  });
  await concealed();
  cardActive=false;
  check('Offline Pack Picker checkout, equal and changed quantities, stale card removed on a late edit');
  assert.deepEqual(log.errors,[]);
  assert.deepEqual(log.blocked,[]);
  assert.deepEqual(log.cardRequests,[]);
  assert.deepEqual(log.layouts.filter(l=>l.issues.length),[]);
  check('No script errors, network requests while showing the card, off-origin/API attempts or width overflow');
  assert.deepEqual(log.layouts.filter(l=>l.cut),[]);
  check('Question fully visible in every layout');
} catch(error) {
  await capture('failure').catch(()=>{});
  throw error;
} finally {
  await writeFile(output+'report.json',JSON.stringify(log,null,2));
  await browser.close();
  server.close();
}
