// A narrow regression check for the amounts in four recorded replies.
// Input is a manual transcription of selected phrases from published images.
// No OCR, speech recognition or agent call. Use the images to check the copy.
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';
import { replay } from './verify.mjs';

export async function readExcerpts() {
  return JSON.parse(await readFile(new URL('./replies.json', import.meta.url), 'utf8'));
}

// This tiny vocabulary covers only the excerpts. Reject any unrecognised
// framing or unit instead of treating an unknown phrase as a zero.
const values = new Map(Object.entries({
  'एक':1, 'दो':2, 'तीन':3, 'चार':4, 'पाँच':5, 'छह':6, 'सात':7, 'आठ':8, 'नौ':9,
  'सत्तावन':57, 'नब्बे':90, 'सत्तानवे':97
}));
function normalize(fragment) {
  const mapped = fragment.normalize('NFC').trim().split(/\s+/u)
    .map(word => values.get(word) ?? word).join(' ');
  return mapped.replace(/(\d+) सौ (\d+)/gu, (_, n, rest) => String(100 * Number(n) + Number(rest)));
}
function read(fragment, pattern) {
  const found = normalize(fragment).match(pattern);
  assert.ok(found, 'Check the manually transcribed phrase and its units: ' + fragment);
  return found.slice(1).map(Number);
}

// Each phrase has an assigned meaning visible in the screenshots. Check the
// numbers with their units, preserving which basket is full or affordable.
export function checkReply(record, turn) {
  const {round, source, fragments: f} = record;
  const {input, output} = turn;
  const full = output.cheapest, part = output.max_under_budget;
  const plan = part ?? full;
  assert.equal(round, turn.round);
  assert.equal(source, turn.source);
  assert.equal(output.status, part ? 'over_budget' : 'meets_target');
  let i = 0, numbers = 0;
  function phrase(pattern, ...expected) {
    assert.ok(f[i], 'Missing recorded phrase for ' + round);
    const actual = read(f[i],pattern);
    assert.deepEqual(actual, expected, round + ' · ' + f[i]);
    numbers += actual.length;
    i++;
  }
  const [one, two] = plan.packs;
  const left = input.budget_rupees - plan.total_rupees;
  const missing = output.need - plan.quantity;
  if (round === 'atta') {
    assert.equal(output.unit,'g');
    assert.equal(plan.packs.length,2);
    phrase(/^(\d+) (\d+) किलो वाला pack और (\d+) (\d+) किलो वाला pack$/u,
      one.count,one.size/1000,two.count,two.size/1000);
    phrase(/^कुल (\d+) किलो$/u, plan.quantity/1000);
    phrase(/^cost (\d+) रुपये$/u, plan.total_rupees);
    phrase(/^(\d+) रुपये बच जाएंगे$/u, left);
  } else if (round === 'tight') {
    assert.equal(output.unit,'g');
    assert.equal(plan.packs.length,1);
    phrase(/^(\d+) किलो आटे के लिए आपको (\d+) रुपये चाहिए$/u, output.need/1000,full.total_rupees);
    phrase(/^budget से (\d+) रुपये ज़्यादा$/u, output.shortfall_rupees);
    phrase(/^(\d+) रुपये के अंदर$/u, input.budget_rupees);
    phrase(/^(\d+) (\d+) किलो वाले pack$/u, one.count,one.size/1000);
    phrase(/^कुल (\d+) किलो$/u, plan.quantity/1000);
    phrase(/^cost (\d+) रुपये$/u, plan.total_rupees);
    phrase(/^(\d+) किलो कम$/u, missing/1000);
  } else if (round === 'milk') {
    assert.equal(output.unit,'ml');
    assert.equal(plan.packs.length,1);
    phrase(/^(\d+) × (\d+) ml @ ₹(\d+) प्रत्येक = ₹(\d+) में (\d+) L$/u,
      one.count,one.size,one.price_rupees,plan.total_rupees,plan.quantity/1000);
    phrase(/^₹(\d+) के अंदर$/u, input.budget_rupees);
    phrase(/^₹(\d+) बचेंगे$/u, left);
    phrase(/^₹(\d+) वाला (\d+) L$/u, input.offers[1].price_rupees,input.offers[1].size);
  } else if (round === 'last') {
    assert.equal(output.unit,'ml');
    assert.equal(plan.packs.length,1);
    phrase(/^₹(\d+) में आपको केवल (\d+) ml मिल सकता है$/u, input.budget_rupees,plan.quantity);
    phrase(/^कमी: (\d+) ml$/u, missing);
    phrase(/^(\d+) L पाने के लिए सबसे सस्ता विकल्प (\d+) L का पैक है जिसकी कीमत ₹(\d+) है$/u,
      output.need/1000,full.packs[0].size/1000,full.total_rupees);
    phrase(/^बजट से ₹(\d+) अधिक$/u, output.shortfall_rupees);
    phrase(/^(\d+) × (\d+) ml @ ₹(\d+)$/u, one.count,one.size,one.price_rupees);
    phrase(/^आइटम कुल: (\d+) ml \(आंशिक\) के लिए ₹(\d+)$/u, plan.quantity,plan.total_rupees);
    phrase(/^बचा हुआ पैसा: ₹(\d+)$/u, left);
  } else {
    assert.fail('No recorded reply for round ' + round);
  }
  assert.equal(i, f.length);
  return {round, source, image:record.image, phrases:i, numbers,
    cost:plan.total_rupees, quantity:plan.quantity, unit:output.unit, missing};
}

export async function checkAll(records = null) {
  const replies = records ?? await readExcerpts();
  const turns = await replay();
  assert.deepEqual(replies.map(r => r.round), ['atta','tight','milk','last']);
  assert.equal(replies.length,turns.length);
  return replies.map((record,i) => checkReply(record,turns[i]));
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const rows = await checkAll();
  console.log('Offline check of selected Hindi phrases against four local calculator results.');
  for (const r of rows) {
    console.log(r.image + ' · ' + r.phrases + ' phrases · ' + r.numbers + ' numbers · ' +
      r.quantity + ' ' + r.unit + ' for ₹' + r.cost + (r.missing ? ' · short ' + r.missing + ' ' + r.unit : ''));
  }
  console.log('No agent, network or OCR ran. Compare the excerpts with each original screenshot.');
}
