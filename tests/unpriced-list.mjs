/**
 * Run with node tests/unpriced-list.mjs. No keys or running dev server needed.
 * The worker is installed from the local static assets. All interactions after
 * the first visit run offline, including reloads, revisions and Bill Check.
 */
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';
import { languages } from '../public/lib/language.js';
import { listWords, localItem } from '../public/list/words.js';

const root = fileURLToPath(new URL('../public/', import.meta.url));
const types = {
  '.html':'text/html', '.css':'text/css', '.js':'text/javascript', '.svg':'image/svg+xml',
  '.webmanifest':'application/manifest+json', '.woff2':'font/woff2', '.json':'application/json',
  '.png':'image/png', '.jpg':'image/jpeg', '.webp':'image/webp', '.mp3':'audio/mpeg'
};
const errors = [];
const server = createServer(async (req, res) => {
  const url = new URL(req.url, 'http://127.0.0.1');
  const file = path.resolve(root, '.' + url.pathname + (url.pathname.endsWith('/') ? 'index.html' : ''));
  try {
    if (!file.startsWith(root) || req.method !== 'GET' || !types[path.extname(file)]) throw new Error('blocked');
    const body = await readFile(file);
    res.writeHead(200, { 'Content-Type': types[path.extname(file)] });
    res.end(body);
  } catch {
    errors.push(req.method + ' ' + url.pathname);
    res.writeHead(404).end();
  }
});
const browser = await chromium.launch({ channel: 'chrome', headless: true });
try {
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  const base = 'http://127.0.0.1:' + server.address().port;
  const context = await browser.newContext({
    viewport: { width: 320, height: 568 }, hasTouch: true, isMobile: true, reducedMotion: 'reduce'
  });
  await context.route('**/*', route => {
    const request = route.request(), url = new URL(request.url());
    if (url.origin === base && request.method() === 'GET' && !url.pathname.startsWith('/api/')) return route.continue();
    errors.push(request.method() + ' ' + url.pathname);
    return route.abort();
  });
  await context.addInitScript(() => {
    // Capture the preview in the test page only. Never invoke a device share sheet.
    Object.defineProperty(navigator, 'share', { value: async data => { window.shared = data.text; } });
  });
  const page = await context.newPage();
  page.setDefaultTimeout(6500);
  page.on('pageerror', error => errors.push(error.message));
  const loc = selector => page.locator(selector);
  const text = selector => loc(selector).innerText();
  const click = selector => loc(selector).click();
  const focus = selector => loc(selector).evaluate(el => document.activeElement === el);
  const list = () => page.evaluate(() => JSON.parse(sessionStorage.getItem('tolu.list.v1')));
  const layout = async label => {
    await page.evaluate(() => document.fonts.ready);
    const issues = await page.evaluate(() => {
      const all = [...document.querySelectorAll('main *, dialog[open], dialog[open] *')];
      const clipped = all.filter(el => el.clientWidth && el.scrollWidth > el.clientWidth + 2 &&
        !el.matches('input, select, textarea, svg, use'));
      const names = clipped.map(el => el.id || el.className || el.tagName);
      if (document.documentElement.scrollWidth > innerWidth) names.push('viewport');
      return names;
    });
    assert.deepEqual(issues, [], label);
  };
  const snapshot = async name => {
    if (process.argv.includes('--screenshots')) {
      await page.screenshot({ path: 'output/playwright/' + name + '.png', fullPage: true, animations: 'disabled' });
    }
  };
  const add = async (name, qty, price = '') => {
    await click('#add');
    assert.ok(await focus('#item'));
    assert.equal(await loc('#price').getAttribute('required'), null);
    assert.ok(await loc('#price').getAttribute('placeholder'));
    await page.fill('#item', name);
    await page.fill('#qty', qty);
    await page.fill('#price', price);
    await click('#save');
    assert.ok(await loc('#editor').isHidden());
  };

  await page.goto(base + '/list/?lang=en');
  await page.waitForFunction(() => navigator.serviceWorker.controller !== null);
  await context.setOffline(true);
  assert.ok((await page.reload()).fromServiceWorker());
  const milk = 'Amul Taaza 500ml', first = '#groceries li:first-child input';
  await add(milk, '२');
  assert.deepEqual((await list()).items, [{ name: milk, qty: 2, price: null, checked: false }]);
  assert.match(await text('#groceries'), /Check price/);
  assert.doesNotMatch(await text('#groceries'), /₹0/);
  assert.equal(await text('#grand'), '—');
  assert.equal(await text('#remaining'), '1');
  assert.ok(await loc('#all').isHidden());
  assert.ok(await loc('#checkout').isDisabled());
  await click('#share');
  assert.doesNotMatch(await page.evaluate(() => window.shared), /₹|Full list total/);
  await add('Soap', '2', '18');
  await add('Cloth bag', '1', '0');
  await page.fill('#budget', '35');
  assert.equal(await text('#grand'), '₹36');
  assert.equal(await text('#full-total'), 'Known subtotal');
  assert.equal(await text('#cap'), 'Known subtotal · ₹1 over budget');
  assert.ok(await loc('#balance').isHidden());
  assert.ok(await loc('#adjustment').isHidden());
  await page.fill('#budget', '35.123');
  assert.ok(await loc('#budget-error').isVisible());
  assert.ok(await loc('#cap').isHidden());
  await page.fill('#budget', '100');
  await loc('#budget').press('Enter');
  assert.equal(await text('#cap'), 'Up to ₹64 for 2 × ' + milk);
  await add('Tea', '1.25');
  assert.equal(await text('#remaining'), '2');
  assert.ok(await loc('#cap').isHidden());
  await click('#undo');
  assert.ok((await page.reload()).fromServiceWorker());
  assert.equal((await list()).items[0].price, null);
  assert.equal(await text('#cap'), 'Up to ₹64 for 2 × ' + milk);
  await layout('320px list');
  await snapshot('pending');
  await click('#all');
  assert.equal(await text('#progress-label'), '2 / 3');
  assert.equal(await loc(first).isChecked(), false);
  assert.ok(await loc('#partial').isVisible());
  assert.ok(!await loc('#picked-only').isChecked());
  assert.ok(await loc('#checkout').isDisabled());
  assert.equal(await text('#bill-cost'), '');
  await click('#picked-only');
  assert.equal(await text('#bill-cost'), '₹36');
  assert.ok(await loc('#checkout').isEnabled());
  await click('#picked-only');
  assert.ok(await loc('#checkout').isDisabled());
  await click('#share');
  const shared = await page.evaluate(() => window.shared);
  assert.match(shared, /Amul Taaza 500ml · Qty 2 · Check price/);
  assert.match(shared, /Known subtotal · ₹36/);
  assert.match(shared, /☑ Cloth bag · 1 × ₹0/);
  assert.doesNotMatch(shared, /100|64|budget|Full list total/);

  const before = await list();
  await loc(first).press('Space');
  assert.ok(await focus('#price'));
  assert.equal(await loc('#price').inputValue(), '');
  assert.ok(await loc('#price').evaluate(el => el.required));
  assert.equal(await text('#shelf-item'), 'Up to ₹64 for 2 × ' + milk);
  assert.ok(await loc('#qty').isHidden());
  await page.keyboard.press('Escape');
  assert.ok(await focus(first));
  assert.deepEqual(await list(), before);
  assert.ok(!await loc(first).isChecked());
  await click('#groceries .price-tag');
  for (const price of ['', '₹०.९५३', '4999999.99']) {
    await page.fill('#price', price);
    await click('#save');
    assert.ok(await loc('#editor-error').isVisible(), 'Invalid price ' + price);
    assert.ok(await focus('#price'));
    assert.deepEqual(await list(), before);
  }
  await click('#cancel');
  assert.deepEqual(await list(), before);
  await loc(first).press('Space');
  await page.fill('#price', '₹३१.२५');
  assert.match(await text('#line-amount'), /₹62\.50/);
  await layout('320px shelf');
  await snapshot('shelf');
  await page.keyboard.press('Enter');
  assert.ok(await focus(first));
  assert.ok(await loc(first).isChecked());
  assert.equal(await text('#grand'), '₹98.50');
  assert.equal(await text('#full-total'), 'Full list total');
  assert.equal(await text('#balance'), '₹1.50 left');
  assert.equal(await text('#bill-cost'), '₹98.50');
  await click('#undo');
  assert.deepEqual(await list(), before);

  const editFirst = '#groceries li:first-child .edit';
  await click(editFirst);
  assert.equal(await loc('#price').inputValue(), '');
  await page.fill('#price', '0');
  await click('#save');
  assert.equal((await list()).items[0].price, 0);
  assert.ok(!await loc(first).isChecked());
  await loc(first).check();
  assert.ok(await loc('#editor').isHidden());
  await click(editFirst);
  await page.fill('#price', '');
  assert.match(await text('#line-amount'), /untick/);
  await click('#save');
  assert.deepEqual(await list(), before);
  await click('#undo');
  assert.ok(await loc(first).isChecked());
  assert.equal((await list()).items[0].price, 0);
  await click('#undo');
  await click('#undo');
  assert.deepEqual(await list(), before);
  await click(editFirst);
  await click('#remove');
  assert.equal((await list()).items.length, 2);
  await click('#undo');
  assert.deepEqual(await list(), before);
  await click('#clear');
  assert.equal(await list(), null);
  await click('#undo');
  assert.deepEqual(await list(), before);
  await loc('#picked-only').check();
  await click('#checkout');
  await page.waitForSelector('#plan-total');
  assert.equal(await text('#plan-total'), '₹36');
  assert.deepEqual(await page.evaluate(() => JSON.parse(sessionStorage.getItem('tolu.cart.v1'))), [
    { name: 'Soap', qty: 2, price: 1800 }, { name: 'Cloth bag', qty: 1, price: 0 }
  ]);
  assert.deepEqual(await list(), before);
  console.log('PASS offline add, subtotal, budget cap, share, cancellation, shelf price, Undo and picked-only checkout');


  // First make a preset pending via its editor. Changing languages must
  // relabel just this preset and preserve the shopper's manually typed name.
  await click('#list-link');
  await click('#clear');
  await click('#example');
  await click(editFirst);
  await page.fill('#price', '');
  await click('#save');
  const preset = (await list()).items[0];
  assert.equal(preset.price, null);
  assert.equal(preset.presetKey, 'atta/g/5000');
  const incoming = [{ name: 'Atta 2 kg', presetKey: 'atta/g/2000', qty: 3, price: 11900 }];
  const review = async code => {
    await page.evaluate(items => sessionStorage.setItem('tolu.pick.v1', JSON.stringify(items)), incoming);
    assert.ok((await page.goto(base + '/list/?lang=' + code + '&review=1')).fromServiceWorker());
    await page.waitForSelector('#revision[open]');
    assert.ok(await focus('#revision-title'));
    assert.ok(await loc('.projected').isHidden());
    assert.equal(await text('#prior-rows .price-tag'), listWords(code).checkPrice);
    assert.equal(await text('#replace-pick strong'), '₹453');
    assert.equal(await text('#keep-both strong'), '₹572');
    assert.equal(await page.evaluate(() => sessionStorage.getItem('tolu.pick.v1')), null);
  };
  await review('en');
  assert.equal(await text('#replace-pick small'), 'Full list total');
  assert.equal(await text('#keep-both small'), 'Known subtotal · Prices to check · 1');
  await layout('320px mixed revision');
  await snapshot('revision');
  await click('#replace-pick');
  assert.equal(await text('#grand'), '₹453');
  assert.equal(await text('#full-total'), 'Full list total');
  await click('#undo');
  assert.equal((await list()).items[0].price, null);
  await review('en');
  await click('#keep-both');
  assert.equal(await text('#grand'), '₹572');
  assert.equal(await text('#full-total'), 'Known subtotal');
  assert.equal(await text('#remaining'), '1');
  assert.ok(await loc('#checkout').isDisabled());
  await click('#undo');
  assert.equal((await list()).items[0].price, null);
  await add(milk, '2');

  for (const code of Object.keys(languages)) {
    const t = listWords(code);
    await page.selectOption('#language', code);
    const label = localItem(preset, code).name;
    assert.equal(await text('#groceries li:first-child bdi'), label);
    assert.equal(await text('#groceries li:last-child bdi'), milk);
    assert.equal(await text('#groceries li:first-child .price-tag'), t.checkPrice);
    assert.equal(await text('#full-total'), t.knownTotal);
    assert.equal(await text('#remaining'), '2');
    assert.ok(await loc('#cap').isHidden());
    await layout(code + ' summary');
    await click('#add');
    assert.equal(await text('#line-amount'), t.priceLater);
    assert.equal(await loc('#price').getAttribute('placeholder'), t.optional);
    await layout(code + ' add');
    await click('#cancel');
    await loc(first).press('Space');
    assert.ok(await focus('#price'));
    assert.equal(await text('#shelf-item'), '1 × ' + label);
    assert.equal(await text('#save'), t.saveTick);
    await page.fill('#price', '12.999');
    await click('#save');
    assert.equal(await text('#editor-error'), t.errMoney);
    await layout(code + ' shelf error');
    await click('#cancel');
    const original = await list();
    await review(code);
    assert.equal(await text('#replace-pick small'), t.knownTotal + ' · ' + t.pricesToCheck + ' · 1');
    assert.equal(await text('#keep-both small'), t.knownTotal + ' · ' + t.pricesToCheck + ' · 2');
    await layout(code + ' revision');
    if (['hi','ml'].includes(code)) await snapshot('revision-' + code);
    await click('#decline-pick');
    assert.deepEqual(await list(), original);
  }
  console.log('PASS offline revisions, script changes and 320px layout in all eleven languages');

  await page.selectOption('#language', 'en');
  await review('en');
  await click('#replace-pick');
  assert.equal(await text('#grand'), '₹453');
  assert.equal(await text('#cap'), 'Up to ₹47 for 2 × ' + milk);
  assert.equal((await list()).items.at(-1).price, null);
  await loc('#groceries li:last-child input').press('Space');
  await page.fill('#price', '22.50');
  await click('#save');
  assert.equal(await text('#grand'), '₹498');
  assert.equal(await text('#balance'), '₹2 left');
  await click('#undo');
  assert.equal((await list()).items.at(-1).price, null);
  for (const width of [360, 390, 768, 822, 1280]) {
    await page.setViewportSize({ width, height: 844 });
    await layout('remaining price at ' + width);
    if (width === 1280) await snapshot('desktop');
  }
  console.log('PASS revision with unrelated errand and layouts through desktop');

  await page.setViewportSize({ width: 320, height: 568 });
  await click('#clear');
  await add('A'.repeat(80), '1.25');
  await add('Rice', '1', '999.99');
  await layout('320px long name and decimal subtotal');
  assert.equal(await text('#grand'), '₹999.99');
  assert.ok(await loc('#grand').evaluate(el =>
    el.clientHeight <= parseFloat(getComputedStyle(el).lineHeight) + 1), 'Keep the paise on the same line');
  await loc(first).press('Space');
  await page.fill('#price', '८०.१०');
  assert.match(await text('#line-amount'), /₹100\.13/);
  await page.keyboard.press('Enter');
  assert.equal(await text('#grand'), '₹1,100.12');
  assert.ok((await page.reload()).fromServiceWorker());
  assert.ok(await loc(first).isChecked());
  assert.equal((await list()).items[0].price, 8010);
  assert.equal(await text('#grand'), '₹1,100.12');
  console.log('PASS long item names, paise and weighted shelf prices after offline reload');

  assert.deepEqual(errors, []);
} finally {
  await browser.close();
  server.close();
}
