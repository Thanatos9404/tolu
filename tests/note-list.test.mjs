import {strict as assert} from 'node:assert';
import test from 'node:test';
import {checkedEntry, checkNote, splitNote, checkBatch, noteKey} from '../public/lib/note-list.js';
import {noteWords} from '../public/list/note-words.js';
import {languages} from '../public/lib/language.js';
import {checkedList,totals} from '../public/lib/list.js';

test('every localized example becomes two pouches, soap and tea without importing a price',()=>{
  assert.deepEqual(Object.keys(noteWords).sort(),Object.keys(languages).sort());
  for (const t of Object.values(noteWords)) {
    const data=splitNote(t.example);
    const items=checkBatch(data,3);
    assert.deepEqual(items.map(row=>row.qty),[2,1,1]);
    assert.ok(items.every(row=>row.price===null&&!row.checked));
    assert.match(items[0].name,/500/);assert.match(items.at(-1).name,/250/);
    const list=checkedList({items,sample:false,budget:16000});
    assert.equal(totals(list).unpriced,3);
    assert.equal(totals(list).total,null);
  }
});
test('list markers and whole pack multipliers survive scripts without guessing the meaning of a number',()=>{
  assert.deepEqual(splitNote('  • Soap x2\n२. दूध ५०० मिली × ३\r\n- [ ] ৪ x চাল ১ কেজি\n\n- 5 Star\n 1.5 kg dal\r2 * tea 250g'),[
    {name:'Soap',qty:2},{name:'दूध ५०० मिली',qty:3},{name:'চাল ১ কেজি',qty:4},{name:'5 Star',qty:1},
    {name:'1.5 kg dal',qty:1},{name:'tea 250g',qty:2}
  ]);
  assert.deepEqual(splitNote('2xMilk 500 ml'),[{name:'Milk 500 ml',qty:2}]);
  for(const s of ['Tea × 2.5','2.5 x milk','चाय × १.५','Tea × -1','1/2 × Soap'])assert.throws(()=>splitNote(s),/whole/);
  assert.equal(splitNote('500 ml milk')[0].qty,1);
  assert.equal(splitNote('Milk 2L')[0].qty,1);
  assert.equal(splitNote('Tea 250 g')[0].qty,1);
  assert.equal(splitNote('Box2')[0].qty,1);
  assert.equal(splitNote('Basmati 1121')[0].qty,1);
  assert.equal(checkedEntry('Tea','௧௨').qty,12);
  assert.equal(noteKey('SOAP'),noteKey(' Soap '));
  assert.equal(noteKey('Milk ५०० mL'),noteKey('milk 500ml'));
});
test('malformed notes, contacts, unsupported prices, overflow and inaccurate counts stay outside My list',()=>{
  for(const raw of [undefined,'','  '])assert.throws(()=>splitNote(raw),/empty/);
  for(const raw of ['call १२३ ४५६ ७८९०','name@example.test','www.example.test','https://example.test','\u202emilk'])
    assert.throws(()=>checkNote(raw),/private/);
  for(const raw of ['Milk ₹50','मक्खन ५० रुपये', 'Milk Rs.99'])assert.throws(()=>splitNote(raw),/prices/);
  for(const raw of ['Soap x 0','1000 x Milk','2 x Milk x 3','*','<b>eggs</b>'])assert.throws(()=>splitNote(raw),/invalid/);
  assert.throws(()=>splitNote('a'.repeat(81)),/tooLong/);
  assert.throws(()=>splitNote('a'.repeat(951)),/limit/);
  assert.equal(splitNote('Milk\n'.repeat(12)).length,12);
  assert.throws(()=>splitNote('Milk\n'.repeat(13)),/tooMany/);
  assert.throws(()=>checkBatch([],12),/invalid/);
  assert.throws(()=>checkBatch(splitNote('Tea\nMilk'),1),/errRows/);
  for(const qty of ['0','03','2.5','-1','1e3','9999',false,undefined])
    assert.throws(()=>checkedEntry('Soap',qty),/invalid/);
  const item=checkBatch([{name:'Milk',qty:1,price:99,checked:true,budget:400,presetKey:'milk/ml/500'}],1);
  assert.deepEqual(item,[{name:'Milk',qty:1,price:null,checked:false}]);
});
