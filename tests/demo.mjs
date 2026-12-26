/**
 * Checks only public static media and browser navigation.
 * No microphone, receipt upload or API key needed.
 */
import { chromium } from 'playwright';
import { mkdir } from 'node:fs/promises';
import assert from 'node:assert/strict';
const base = process.argv[2] || 'http://127.0.0.1:8787';
assert.ok(['http://127.0.0.1:8787', 'https://tolu.ringback-cloud.workers.dev'].includes(base));
const browser = await chromium.launch({ channel: 'chrome', headless: true });
const results = 'test-results/demo';
await mkdir(results, { recursive: true });
const errors = [];
try {
  for (const width of [390, 320, 768, 1024, 1360]) {
    const ctx = await browser.newContext({
      viewport: { width, height: width < 500 ? 844 : 936 },
      isMobile: width < 500, hasTouch: width < 500, reducedMotion: 'reduce'
    });
    const p = await ctx.newPage();
    p.on('pageerror', e => errors.push(e.message));
    p.on('request', r => { if (r.method() !== 'GET' || r.url().includes('/api/')) errors.push(r.method() + ' ' + r.url()); });
    p.setDefaultTimeout(14000);
    await p.goto(base + '/');
    await p.evaluate(() => navigator.serviceWorker.ready);
    await p.locator('.full-trip').click();
    await p.waitForURL(base + '/demo/');
    await p.evaluate(() => document.fonts.ready);
    await p.waitForFunction(() => !!document.querySelector('video').duration);
    const cta = await p.locator('header .watch').evaluate(el => {
      const r=document.createRange(); r.selectNodeContents(el);
      const outer=el.getBoundingClientRect(),inner=r.getBoundingClientRect();
      return outer.width>=80 && inner.left>=outer.left-1 && inner.right<=outer.right+1 && inner.bottom<=outer.bottom+1;
    });
    assert.ok(cta, 'The demonstration link should contain its entire label at '+width+'px');
    const video = p.locator('video');
    const snapshot = await video.evaluate(v => ({ duration: v.duration, paused: v.paused, track: v.textTracks[0].language }));
    assert.ok(snapshot.duration > 77 && snapshot.duration < 78);
    assert.equal(snapshot.paused, true);
    assert.equal(snapshot.track, 'en');
    assert.equal(await p.locator('#error').innerText(), '');
    await p.evaluate(() => scrollTo(0, 0));
    await p.screenshot({ path: results + '/tour-' + width + '.png', fullPage: true });
    const buttons = p.locator('[data-time]');
    assert.equal(await buttons.count(), 7);
    const sequence = width === 390 ? [6, 2, 3, 0, 4, 1, 5] : [6];
    for (const i of sequence) {
      const button = buttons.nth(i), start = Number(await button.getAttribute('data-time'));
      if (width === 1360) await button.press('Enter');
      else await button.click();
      await p.waitForFunction(start => {
        const v = document.querySelector('video');
        return !v.paused && !v.seeking && v.currentTime > start + .05;
      }, start);
      assert.equal(await button.getAttribute('aria-current'), 'step');
      assert.equal(await p.locator('[aria-current]').count(), 1);
      assert.equal(await p.locator('#error').innerText(), '');
    }
    await video.evaluate(v => v.pause());
    await p.locator('summary').click();
    assert.match(await p.locator('details').innerText(), /₹516/);
    assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    await ctx.setOffline(true);
    await p.reload({ waitUntil: 'domcontentloaded' });
    await p.locator('summary').click();
    assert.match(await p.locator('details').innerText(), /₹501.50/);
    await p.locator('.next .primary').click();
    await p.waitForSelector('#pay');
    assert.match(await p.locator('#pay').innerText(), /397/);
    console.log('PASS', width, 'px · media, captions, chapters, offline transcript + sample');
    await ctx.close();
  }
  assert.deepEqual(errors, []);
} finally { await browser.close(); }
