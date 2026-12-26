// Run with node tests/keep-quantity.mjs. Only local static files are served.
// After first load, all edits, reloads and the bill handoff run offline.
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';
import { languages } from '../public/lib/language.js';
import { listWords } from '../public/list/words.js';

const root = fileURLToPath(new URL('../public/', import.meta.url));
const types = { '.html':'text/html', '.css':'text/css', '.js':'text/javascript', '.svg':'image/svg+xml',
  '.webmanifest':'application/manifest+json', '.woff2':'font/woff2', '.json':'application/json',
  '.png':'image/png', '.jpg':'image/jpeg', '.webp':'image/webp', '.mp3':'audio/mpeg' };
const errors = [];
const server = createServer(async (req, res) => {
  const url = new URL(req.url, 'http://127.0.0.1');
  const file = path.resolve(root, '.' + url.pathname + (url.pathname.endsWith('/') ? 'index.html' : ''));
  try {
    assert.ok(file.startsWith(root) && req.method === 'GET' && types[path.extname(file)]);
    const body = await readFile(file);
    res.writeHead(200, { 'Content-Type': types[path.extname(file)] }).end(body);
  } catch {
    errors.push(req.method + ' ' + url.pathname);
    res.writeHead(404).end();
  }
});
const browser = await chromium.launch({ channel: 'chrome', headless: true });
try {
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  const base = 'http://127.0.0.1:' + server.address().port;
  const ctx = await browser.newContext({
    viewport:{width:320, height:568}, hasTouch:true, isMobile:true, reducedMotion:'reduce'
  });
  await ctx.route('**/*', route => {
    const req = route.request(), url = new URL(req.url());
    if (url.origin === base && req.method() === 'GET' && !url.pathname.startsWith('/api/')) return route.continue();
    errors.push(req.method() + ' ' + url.pathname);
    return route.abort();
  });
  const page = await ctx.newPage();
  page.setDefaultTimeout(6500);
  page.on('pageerror', e => errors.push(e.message));
  const el = s => page.locator(s), tap = s => el(s).tap(), text = s => el(s).innerText();
  const store = () => page.evaluate(() => JSON.parse(sessionStorage.getItem('tolu.list.v1')));
  const layout = async label => {
    await page.evaluate(() => document.fonts.ready);
    const issues = await page.evaluate(() => [...document.querySelectorAll('html, main *, dialog[open], dialog[open] *')]
      .filter(e => e.clientWidth && !e.matches('input, select, textarea, svg, use') && e.scrollWidth > e.clientWidth + 2)
      .map(e => e.id || e.className || e.tagName));
    assert.deepEqual(issues, [], label);
  };
  const shot = async (name,fullPage=true) => {
    if (!process.argv.includes('--screenshots')) return;
    if (fullPage) await page.evaluate(() => window.scrollTo({top:0,behavior:'instant'}));
    await page.waitForTimeout(300); // Wait for the native touch highlight to fade.
    await page.screenshot({
      path:'output/playwright/keep-' + name + '.png', animations:'disabled', fullPage
    });
  };
  await page.goto(base + '/list/?lang=en');
  await page.waitForFunction(() => navigator.serviceWorker.controller !== null);
  await ctx.setOffline(true);
  const edit = '#groceries li:first-child .edit', tick = '#groceries li:first-child input';
  const marker = '#groceries li:first-child .kept-qty';
  for (const [item,qty,price] of [['Milk 500 ml','२','31'],['Tea 100 g','1','68'],['Soap','1','34']]) {
    await tap('#add');
    assert.ok(await el('#keep-field').isHidden());
    await page.fill('#item',item);
    await page.fill('#qty',qty);
    assert.equal(await el('#keep-field').isVisible(),qty==='२');
    await page.fill('#price',price);
    await tap('#save');
  }
  await page.fill('#budget','160');
  await el('#budget').press('Enter');
  assert.equal(await text('#grand'),'₹164');
  assert.equal(await text('#reduce'),'Reduce to 1');
  assert.equal(await text('#keep-current'),'Keep 2');
  await shot('proposal');
  await tap('#keep-current');
  assert.equal(await text(marker),'Full quantity needed');
  assert.equal(await text('#grand'),'₹164');
  assert.ok(await el('#adjustment').isHidden());
  assert.deepEqual((await store()).items[0],{name:'Milk 500 ml',qty:2,price:3100,checked:false,keepQty:true});
  assert.ok(await el('#revert').evaluate(button => {
    const range = document.createRange();
    range.selectNodeContents(button);
    return range.getClientRects().length===1 && button.offsetWidth>=44;
  }), 'Undo must stay on one line with a full touch target.');
  await shot('saved');
  await tap('#revert');
  assert.equal(await el(marker).count(),0);
  assert.equal(await page.evaluate(()=>document.activeElement.id),'keep-current');
  await tap('#reduce');
  assert.equal(await text('#grand'),'₹133');
  await tap('#revert');
  assert.equal(await text('#grand'),'₹164');
  await tap(tick);
  assert.ok(await el('#adjustment').isHidden());
  await tap(tick);
  assert.ok(await el('#adjustment').isVisible());
  console.log('PASS keep, undo, reduce, undo and picked quantity at ₹160');

  for (const code of Object.keys(languages)) {
    await page.selectOption('#language',code);
    const t = listWords(code);
    assert.equal(await text('#keep-current'),t.keepCurrent.replace('{qty}',2));
    assert.equal(await text('#reduce'),t.apply.replace('{qty}',1));
    await layout(code + ' actions');
    for (const id of ['#keep-current','#reduce']) assert.ok((await el(id).boundingBox()).height>=44);
    if (['hi','ml','ta'].includes(code)) await shot(code+'-proposal');
    await tap(edit);
    assert.equal(await text('#keep-label'),t.keepQty);
    assert.equal(await text('#keep-hint'),t.keepHint);
    assert.ok(!await el('#keep-qty').isChecked());
    await tap('#keep-label');
    await layout(code + ' editor');
    if (['en','hi','ml'].includes(code)) await shot(code+'-editor',false);
    await tap('#save');
    assert.equal(await text(marker),t.qtyKept);
    await layout(code + ' saved');
    await tap('#undo');
  }
  console.log('PASS editor, row marker and both actions in all eleven languages at 320px');
  await page.selectOption('#language','en');
  for (const width of [360,390,820,822,1280]) {
    await page.setViewportSize({width,height:844});
    await layout(width+'px summary');
    if (width===390 || width===1280) await shot('proposal-'+width);
  }
  await page.setViewportSize({width:390,height:844});
  await tap(edit);
  await page.fill('#qty','2.5');
  assert.ok(await el('#keep-field').isHidden());
  await page.fill('#qty','2');
  await tap('#keep-label');
  await tap('#cancel');
  assert.equal(await el(marker).count(),0);
  await tap(edit);
  assert.ok(!await el('#keep-qty').isChecked());
  await tap('#keep-label');
  await page.fill('#price','');
  await tap('#save');
  assert.equal(await text('#grand'),'₹102');
  assert.ok(await el('#adjustment').isHidden());
  assert.equal((await store()).items[0].price,null);
  assert.ok((await page.reload()).fromServiceWorker());
  assert.equal(await text(marker),'Full quantity needed');
  await tap(tick);
  assert.ok(await el('#keep-field').isHidden());
  await page.fill('#price','0');
  await tap('#save');
  assert.deepEqual((await store()).items[0],{name:'Milk 500 ml',qty:2,price:0,checked:true,keepQty:true});
  await tap(tick);
  await tap(edit);
  assert.ok(await el('#keep-qty').isChecked());
  await page.fill('#price','31');
  await tap('#keep-label');
  await tap('#save');
  assert.ok(await el('#adjustment').isVisible());
  assert.ok(!Object.hasOwn((await store()).items[0],'keepQty'));
  await tap('#keep-current');
  await tap('#groceries li:nth-child(2) .edit');
  assert.ok(await el('#keep-field').isHidden());
  await page.fill('#price','64');
  await tap('#save');
  assert.equal(await text('#grand'),'₹160');
  await tap('#all');
  await shot('ready');
  await tap('#checkout');
  await page.waitForURL('**/bill/**');
  assert.deepEqual(await page.evaluate(()=>JSON.parse(sessionStorage.getItem('tolu.cart.v1'))[0]),
    {name:'Milk 500 ml',qty:2,price:3100});
  assert.deepEqual(errors,[]);
  console.log('PASS cancel, fractional quantity, missing vs zero, offline reload, unlocking and bill handoff');
} finally {
  await browser.close();
  server.close();
}
