import test from 'node:test';
import {readFile} from 'node:fs/promises';
import assert from 'node:assert/strict';
import {languages,allLanguages,langTag} from '../public/lib/language.js';
import {fixedQuestion,fields,builtInNote} from '../public/lib/counter-questions.js';
import {questions} from '../src/sarvam.js';

const readJSON=async path=>JSON.parse(await readFile(new URL(path,import.meta.url),'utf8'));
const keys=o=>Object.keys(o).sort();

test('Four distinct offline questions in 23 languages with the expected scripts',()=>{
  const script={
    en:'Latin',hi:'Devanagari',bn:'Bengali',gu:'Gujarati',kn:'Kannada',ml:'Malayalam',
    mr:'Devanagari',od:'Oriya',pa:'Gurmukhi',ta:'Tamil',te:'Telugu',as:'Bengali',brx:'Devanagari',
    doi:'Devanagari',ks:'Arabic',kok:'Devanagari',mai:'Devanagari',mni:'Meetei_Mayek',ne:'Devanagari',
    sa:'Devanagari',sat:'Ol_Chiki',sd:'Devanagari',ur:'Arabic'
  };
  assert.deepEqual(keys(questions),keys(fields));
  assert.deepEqual(keys(allLanguages),keys(script));
  assert.deepEqual(keys(languages),keys(builtInNote));
  let count=0;
  for(const [code,name] of Object.entries(script)){
    const pattern=new RegExp('\\p{Script='+name+'}','u');
    if(Object.hasOwn(languages,code))assert.match(builtInNote[code],pattern);
    const texts=new Set();
    for(const key of keys(fields)){
      const q=fixedQuestion(code,key);
      assert.equal(q,q.trim());
      assert.match(q,pattern);
      assert.doesNotMatch(q,/[\p{Nd}<>₹@\x00-\x1f\u202a-\u202e\ufffd]/u);
      assert.ok(q.length<170);
      if(code==='en')assert.equal(q,questions[key]);
      if(code==='sd')assert.equal(langTag(code,q),'sd-Deva');
      texts.add(q);count++;
    }
    assert.equal(texts.size,4);
  }
  assert.equal(count,92);
  for(const [code,id] of [['en','bad'],['toString','extra'],['unknown','math'],['ne','__proto__']]){
    assert.equal(fixedQuestion(code,id),'');
  }
});

test('The 48 additional language records keep a transparent list of wording changes',async()=>{
  const saved=await readJSON('language-bench/questions.json');
  const extra=await readJSON('../public/assets/cashier.json');
  const changed=[];
  assert.deepEqual(keys(saved),keys(allLanguages).filter(c=>!Object.hasOwn(languages,c)));
  for(const [code,record] of Object.entries(saved)){
    assert.equal(record.extra,extra[code]);
    assert.deepEqual(keys(record),keys(questions));
    for(const [key,original] of Object.entries(record)){
      if(fixedQuestion(code,key)!==original)changed.push(code+'-'+key);
    }
  }
  assert.deepEqual(changed.sort(),[
    'doi-extra','doi-offer','kok-extra','ks-price','sa-extra','sa-math','sa-price','sd-extra','ur-math','ur-price'
  ]);
});
