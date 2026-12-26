import test from 'node:test';
import assert from 'node:assert/strict';
import {checkAll, checkReply, readExcerpts} from '../integrations/check-replies.mjs';
import {replay} from '../integrations/verify.mjs';

const records = await readExcerpts();
const turns = await replay();

test('Four screenshot excerpts agree with the offline calculator', async () => {
  const rows = await checkAll();
  assert.deepEqual(rows.map(r=>[r.phrases,r.numbers,r.cost,r.quantity,r.unit,r.missing]),[
    [4,7,397,7000,'g',0], [7,9,357,6000,'g',1000],
    [4,9,68,1000,'ml',0], [7,13,34,500,'ml',500]
  ]);
  assert.deepEqual(rows.map(r=>r.image), [
    'voice/Tolu-voice-400.jpg','voice/Tolu-voice-390.jpg',
    'cowork/Tolu-cowork-first.jpg','cowork/Tolu-cowork-shortfall.jpg'
  ]);
});

test('A wrong value in any one of the 38 positions fails the reply check', () => {
  const numeric = /तीन सौ (?:सत्तानवे|सत्तावन|नब्बे)|एक|दो|तीन|पाँच|छह|सात|\d+/gu;
  let changes = 0;
  for (const [i,record] of records.entries()) {
    for (const [j,line] of record.fragments.entries()) {
      for (const match of line.matchAll(numeric)) {
        const changed = structuredClone(record);
        // 8 is different from every single value in these excerpts.
        changed.fragments[j] = line.slice(0,match.index) + '8' + line.slice(match.index + match[0].length);
        assert.throws(() => checkReply(changed,turns[i]), assert.AssertionError);
        changes++;
      }
    }
  }
  assert.equal(changes,38);
});

test('A changed unit, direction, stale quote or missing qualifier is rejected', async () => {
  for (const [i,j,from,to] of [[0,0,'किलो','ग्राम'], [1,6,'कम','अधिक'],
    [2,0,'ml','L'], [3,3,'अधिक','कम'], [3,5,'(आंशिक)','']]) {
    const changed = structuredClone(records[i]);
    changed.fragments[j] = changed.fragments[j].replace(from,to);
    assert.throws(() => checkReply(changed,turns[i]), assert.AssertionError);
  }
  const stale = structuredClone(records);
  stale[1] = stale[0];
  await assert.rejects(checkAll(stale), assert.AssertionError);
  await assert.rejects(checkAll(records.slice(0,3)), assert.AssertionError);
});
