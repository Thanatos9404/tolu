// Rebuild just the public picker from the frozen, synthetic language checks.
// No requests to Sarvam are needed.
import { readFile, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import assert from 'node:assert/strict';
const here=new URL('./',import.meta.url);
const notes=JSON.parse(await readFile(new URL('cases.json',here),'utf8'));
const results=JSON.parse(await readFile(new URL('with-review.json',here),'utf8'));
assert.equal(notes.length,23);
assert.equal(results.length,notes.length);
const samples={};
for(const {lang,text} of notes){
  const entry=results.find(row=>row.lang===lang);
  assert.ok(entry && !Object.hasOwn(samples,lang));
  const {draft,terms}=entry;
  // Keep offer order, name and cautions intact. Durations and case metadata
  // belong to the benchmark, outside the shopping interface.
  samples[lang]={text,draft,terms};
}
const out=new URL('../../public/lib/shelf-samples.js',here);
const source='// Earlier Sarvam outputs from tests/language-bench. Rebuild with build-samples.mjs.\n'+
  'export const shelfSamples = {\n'+
  Object.entries(samples).map(([code,entry])=>'  '+code+': '+JSON.stringify(entry)).join(',\n')+'\n};\n';
if(process.argv.includes('--check')){
  assert.equal((await readFile(out,'utf8')).replaceAll('\r\n','\n'),source);
}else await writeFile(out,source);
console.log('Verified '+notes.length+' recorded notes in '+fileURLToPath(out));
