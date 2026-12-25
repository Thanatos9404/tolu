import assert from 'node:assert/strict';
import test from 'node:test';
import { readFile } from 'node:fs/promises';
import { languages, allLanguages } from '../public/lib/language.js';
import { dictionaries as packs, words as packWords } from '../public/packs/words.js';
import { dictionaries as bill, words as billWords } from '../public/bill/words.js';
import { inputs, locales } from '../src/sarvam.js';

const asset = file => new URL('../public/' + file, import.meta.url);
const json = async file => JSON.parse(await readFile(asset(file), 'utf8'));
const keys = obj => Object.keys(obj).sort();
const scripts = {
  en: 'Latin', hi: 'Devanagari', bn: 'Bengali', gu: 'Gujarati',
  kn: 'Kannada', ml: 'Malayalam', mr: 'Devanagari', od: 'Oriya',
  pa: 'Gurmukhi', ta: 'Tamil', te: 'Telugu', as: 'Bengali',
  brx: 'Devanagari', doi: 'Devanagari', ks: 'Arabic', kok: 'Devanagari',
  mai: 'Devanagari', mni: 'Meetei_Mayek|Bengali', ne: 'Devanagari',
  sa: 'Devanagari', sat: 'Ol_Chiki', sd: 'Arabic|Devanagari', ur: 'Arabic'
};

function nativeText(value, lang, field) {
  assert.equal(typeof value, 'string', field);
  assert.ok(value.trim(), field);
  assert.doesNotMatch(value, /[<>\u0000-\u0008\u000b-\u001f\ufffd]/u, field);
  const pattern = scripts[lang].split('|').map(script => '\\p{Script=' + script + '}').join('|');
  assert.match(value, new RegExp(pattern, 'u'), field);
}

test('The language menus and Sarvam adapter agree on input and speech coverage', () => {
  assert.deepEqual(keys(allLanguages), keys(scripts));
  assert.deepEqual(keys(languages), [...locales].sort());
  assert.deepEqual(keys(allLanguages), [...inputs].sort());
  assert.equal(keys(languages).length, 11);
  assert.equal(keys(allLanguages).length, 23);
});

for (const [page, dict, words, attribute] of [
  ['packs', packs, packWords, 'data-i'],
  ['bill', bill, billWords, 'data-msg']
]) {
  test(page + ' has translated every label, including all HTML bindings', async () => {
    assert.deepEqual(keys(dict), keys(languages));
    const html = await readFile(asset(page + '/index.html'), 'utf8');
    const names = [...html.matchAll(new RegExp(attribute + '="([^"]+)"', 'g'))].map(match => match[1]);
    assert.ok(names.length > 0, 'Expected language bindings on ' + page);
    for (const k of names) assert.ok(Object.hasOwn(dict.en, k), page + '.' + k);
    for (const [language, table] of Object.entries(dict)) {
      // Check the original dictionary. A fallback can hide missing translations.
      assert.deepEqual(keys(table), keys(dict.en), page + '.' + language);
      assert.deepEqual(words(language), table);
      for (const [field, content] of Object.entries(table)) {
        nativeText(content, language, page + '.' + language + '.' + field);
      }
    }
    assert.deepEqual(words('xx'), dict.en);
    const snapshot = words('hi');
    snapshot.title = '';
    assert.ok(words('hi').title, 'One component must not mutate the shared dictionary');
  });
}

test('Pack sizes preserve all five distinct units and navigation labels agree', () => {
  for (const [lang, words] of Object.entries(packs)) {
    const units = ['kg', 'g', 'L', 'ml', 'pcs'].map(k => words[k]);
    assert.equal(new Set(units).size, 5, lang);
    assert.match(words.budget, /₹/u, lang);
    assert.match(words.price, /₹/u, lang);
    assert.equal(words.bill, bill[lang].bill);
    assert.equal(words.language, bill[lang].language);
    // Hindi uses the long and short forms of ‘pack’ in the respective apps.
    if (lang !== 'hi') assert.equal(words.name, bill[lang].packs);
  }
});

test('The offline shopkeeper prompt covers all 22 scheduled languages and English', async () => {
  const phrases = await json('assets/cashier.json');
  assert.deepEqual(keys(phrases), keys(allLanguages));
  for (const [lang, phrase] of Object.entries(phrases)) nativeText(phrase, lang, lang + ' cashier');
});

test('Each spoken example has a matching caption and a distinct MP3 asset', async () => {
  const phrases = await json('assets/voice/atta.json');
  assert.deepEqual(keys(phrases), keys(languages));
  const clips = [];
  for (const [lang, phrase] of Object.entries(phrases)) {
    nativeText(phrase, lang, lang + ' example');
    const mp3 = await readFile(asset('assets/voice/' + lang + '.mp3'));
    assert.ok(mp3.length > 1000, lang + ' empty clip');
    assert.ok(mp3.toString('ascii', 0, 3) === 'ID3' ||
      (mp3[0] === 0xff && (mp3[1] & 0xe0) === 0xe0), lang + ' expected MP3 header');
    assert.ok(!clips.some(other => other.equals(mp3)), lang + ' repeats another recording');
    clips.push(mp3);
  }
});

