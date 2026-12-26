/**
 * Replay saved responses. No API key, network or new model inference.
 * Compare input fidelity separately from whether a comparison is allowed.
 */
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {pathToFileURL} from 'node:url';
import {strict as assert} from 'node:assert';
import {solve} from '../../public/lib/optimizer.js';
import {reviewOf} from '../../public/lib/review.js';
import {guardNote,packText} from '../../src/pack-text.js';
import {normalizeMoney} from '../../src/sarvam.js';

const raw=name=>readFileSync(new URL(name,import.meta.url));
const json=name=>JSON.parse(raw(name));
const digest=name=>createHash('sha256').update(raw(name)).digest('hex');
const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
const key=offers=>offers?.map(o=>[o.size,o.price,o.limit??null].join('/')).sort();
const checks=['minimumCost','quantity','checkout','status'];
export function outcome(d) {
  if (!d?.unit || !d.need || !d.offers?.length || d.checkSizes ||
     d.offers.some(o=>!o.size||!o.price))return null;
  const {best,withinBudget,affordable}=solve(d);
  const chosen=withinBudget?best:affordable;
  return {minimumCost:best?.cost??null,checkout:chosen?.cost??0,quantity:chosen?.quantity??0,
    status:withinBudget?'full':chosen?.quantity?'partial':'none'};
}
function expected(c,fresh) {
  if (c.kind!=='answer')return null;
  if (!fresh)return c.expected;
  const {full,affordable}=fresh.find(r=>r.id===c.id);
  const chosen=affordable??full;
  return {minimumCost:full.cost,checkout:chosen.cost,quantity:chosen.quantity,
    status:affordable?(affordable.quantity?'partial':'none'):'full'};
}
export function trial(name,{current=false}={}) {
  assert.ok(['pilot','rerun','fresh'].includes(name));
  const dir=name==='fresh'?'fresh/':'development/';
  const seal=json(dir+name+'-seal.json');
  assert.equal(digest(dir+'cases.json'),seal.hash);
  const data=json(dir+'cases.json'),answers=name==='fresh'?json(dir+'expected.json'):null;
  const runName=name==='rerun'&&!current?'replay':name;
  const rows=raw(dir+runName+'.jsonl').toString().trim().split(/\r?\n/).map(s=>JSON.parse(s));
  assert.equal(data.length,seal.count);
  assert.equal(rows.length,data.length);
  const known=new Set(rows.map(r=>r.id));
  assert.equal(known.size,data.length);
  return data.map((c,i)=>{
    const response=rows[i];
    assert.equal(response.id,c.id);
    const {terms,status,code}=response;
    let {draft}=response;
    // Same saved model call, with only the local follow-up checks replayed.
    // No second chances or changes to these recorded numbers.
    if(draft&&current&&name!=='pilot')draft=guardNote(draft,packText(normalizeMoney(c.text)));
    const unavailable=(status!=null && (status!==422||!['empty','too_many'].includes(code)));
    const flag=!!(draft?.checkSizes||draft?.caution||terms?.mixed||terms?.conditions||terms?.unchecked);
    const reason=unavailable?'unavailable':name==='pilot'?null:reviewOf(draft,terms);
    const result=outcome(draft);
    const shown=!reason&&!!result;
    const correct=expected(c,answers);
    const diff=correct?['need','unit','budget'].filter(k=>draft?.[k]!==c[k]):[];
    if(correct&&!same(key(c.offers),key(draft?.offers)))diff.push('offers');
    const checkoutMatches=!!(correct && result && checks.every(k=>result[k]===correct[k]));
    const exact=checkoutMatches&&!diff.length;
    return {id:c.id,lang:c.lang,kind:c.kind,c,response:{...response,draft},
      unavailable,flag,reason,shown,correct,result,checkoutMatches,exact,diff};
  });
}

export function report(name,options){
  const rows=trial(name,options),sum=(array,fn)=>array.filter(fn).length;
  const answer=rows.filter(c=>c.kind==='answer'),review=rows.filter(c=>c.kind==='review');
  const latency=rows.map(r=>r.response.extractMs).filter(Number.isFinite).sort((a,b)=>a-b);
  return {trial:name,attempted:rows.length,unavailable:sum(rows,r=>r.unavailable),
    answer:answer.length,fieldsAndDecision:sum(answer,r=>r.exact),
    checkoutMatches:sum(answer,r=>r.checkoutMatches),
    exactAvailable:sum(answer,r=>r.shown&&r.exact),
    incorrectAvailable:sum(answer,r=>r.shown&&!r.exact),
    heldComplete:sum(answer,r=>!r.unavailable&&!r.shown),
    warningsOnAvailable:sum(answer,r=>r.shown&&r.flag),
    review:review.length,held:sum(review,r=>!r.unavailable&&!r.shown),
    warningOnly:sum(review,r=>r.shown&&r.flag),unflagged:sum(review,r=>r.shown&&!r.flag),
    extractMedianMs:latency[Math.ceil(latency.length*.5)-1],extractP95Ms:latency[Math.ceil(latency.length*.95)-1]};
}
if (process.argv[1] && pathToFileURL(process.argv[1]).href===import.meta.url) {
  for(const name of ['pilot','rerun','fresh']){
    const options={current:process.argv.includes('--current')&&name!=='pilot'};
    console.log(options.current?'Current checks · saved outputs':'As recorded',report(name,options));
    for(const r of trial(name,options)){
      if(r.kind==='review'?!r.shown&&!r.unavailable:r.exact&&r.shown)continue;
      console.log(r.id,r.lang,r.kind,r.reason||'available',r.diff.join(',')||'');
    }
  }
}
