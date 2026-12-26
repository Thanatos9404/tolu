import test from 'node:test';
import {strict as assert} from 'node:assert';
import {readFile} from 'node:fs/promises';
import {shelfSamples} from '../public/lib/shelf-samples.js';
import {allLanguages,languages,langTag} from '../public/lib/language.js';
import {exampleWords,sampleAction} from '../public/lib/example-words.js';
import {reviewOf} from '../public/lib/review.js';
import {solve} from '../public/lib/optimizer.js';

const data=async src=>JSON.parse(await readFile(new URL('./language-bench/'+src,import.meta.url),'utf8'));
test('the offline examples are the original 23 requests with their saved answers and warnings',async()=>{
  const cases=await data('cases.json'), results=await data('with-review.json');
  assert.deepEqual(Object.keys(shelfSamples).sort(),Object.keys(allLanguages).sort());
  assert.equal(Object.keys(shelfSamples).length,23);
  let flagged=0;
  for(const {lang,text} of cases){
    const item=shelfSamples[lang], source=results.find(row=>row.lang===lang);
    assert.deepEqual(item,{text,draft:source.draft,terms:source.terms});
    assert.equal(reviewOf(item.draft,item.terms),null);
    if(item.draft.advisory)flagged++;
    const result=solve(item.draft);
    assert.equal(result.withinBudget,true);
    assert.equal(result.best.cost,39700);
    assert.equal(result.best.quantity,7000);
    assert.equal(item.draft.offers.find(row=>row.size===10000).price,50150);
  }
  assert.equal(flagged,21);
});
test('each interface distinguishes the live request, local result and confirmation',()=>{
  assert.equal(langTag('mni'),'mni-Mtei');
  assert.equal(langTag('od'),'or');
  for(const code of Object.keys(languages)){
    const w=exampleWords[code];
    assert.equal(Object.keys(w).length,8);
    assert.ok(Object.values(w).every(text=>text?.trim().length>=3));
    assert.ok(sampleAction[code].length>8);
    assert.notEqual(w.savedHint,w.liveHint);
    assert.notEqual(w.savedDraft,w.liveButton);
  }
});
test('offline resources include the static book and font subsets',async()=>{
  const script=await readFile(new URL('../public/sw.js',import.meta.url),'utf8');
  for(const asset of ['lib/example-words.js','lib/shelf-samples.js','packs/shelf-book.js',
     ...['arabic','ol-chiki','meetei-mayek'].map(k=>'assets/scripts/'+k+'.woff2')]){
    assert.ok(script.includes("'/" + asset + "'"),asset);
    if(!asset.endsWith('.woff2')) continue;
    const font=await readFile(new URL('../public/'+asset,import.meta.url));
    const license=await readFile(new URL('../public/'+asset.replace('.woff2','-LICENSE.txt'),import.meta.url),'utf8');
    assert.equal(font.subarray(0,4).toString(),'wOF2');
    assert.match(license,/SIL OPEN FONT LICENSE/);
  }
});
