import test from 'node:test';
import assert from 'node:assert/strict';
import {helpWords,helpByLanguage} from '../public/lib/help-words.js';
import {languages} from '../public/lib/language.js';
const scripts={en:'Latin',hi:'Devanagari',mr:'Devanagari',bn:'Bengali',gu:'Gujarati',kn:'Kannada',
  ml:'Malayalam',od:'Oriya',pa:'Gurmukhi',ta:'Tamil',te:'Telugu'};
const keys=x=>Object.keys(x).sort();
const amounts=s=>s.match(/\d+(?:\.\d+)?/g);
test('Online help covers the core interface languages without gaps',()=>{
  assert.deepEqual(keys(helpByLanguage),keys(languages));
  assert.deepEqual(helpWords('xx'),helpWords('en'));
  assert.deepEqual(helpWords('__proto__'),helpWords('en'));
  for(const [code,t] of Object.entries(helpByLanguage)){
    assert.deepEqual(keys(t),keys(helpByLanguage.en),code);
    const native=new RegExp('\\p{Script='+scripts[code]+'}','u');
    for(const [field,phrase] of Object.entries(t)){
      const id=code+'.'+field;
      assert.equal(phrase,phrase.trim(),id);
      assert.doesNotMatch(phrase,/[<>\x00-\x1F\uFFFD]/u,id);
      assert.match(phrase,native,id);
      assert.deepEqual(phrase.match(/\{[a-z]+\}/g),helpByLanguage.en[field].match(/\{[a-z]+\}/g),id);
      if(code!=='en'){
        const ordinary=phrase.replace(/Sarvam AI|Sarvam|JPG|PNG|WebP|MB|\{[a-z]+\}/g,'');
        assert.doesNotMatch(ordinary,/[a-z]/i,id);
      }
    }
    assert.match(t.disclosure,/Sarvam AI/);
    assert.match(t.questionNote,/Sarvam/);
    assert.equal(new Set([t.kg,t.g,t.L,t.ml,t.pcs]).size,5);
    assert.equal(new Set([t.photo,t.speak,t.paste]).size,3);
  }
});
test('Every help language preserves the same pack prices, paise, bill and limits',()=>{
  for(const [code,t] of Object.entries(helpByLanguage)){
    for(const k of keys(t)){
      assert.deepEqual(amounts(t[k]),amounts(helpByLanguage.en[k]),code+'.'+k);
    }
    assert.deepEqual(t.packExample.match(/₹[0-9.]+/g)?.map(x=>x.replace(/\.$/,'')),['₹400','₹119','₹278','₹501.50']);
    assert.deepEqual(t.billExample.match(/₹[0-9]+/g),['₹278','₹119','₹516']);
    assert.match(t.each,/\{price\}/u);
    assert.match(t.seconds,/\{n\}/u);
  }
});
test('The English demo actions keep their accessible names',()=>{
  const t=helpByLanguage.en;
  assert.deepEqual([t.photo,t.paste,t.speak,t.noteDemo,t.billDemo,t.sample,t.transcribe,t.readPrices,t.readBill,t.accept,t.translate],
    ['Photo','Paste text','Speak','Try a Hindi voice note','Try a spoken bill','Try the example','Transcribe','Read prices','Read bill','Use these numbers','Translate']);
});
