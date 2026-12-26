import { test } from 'node:test';
import { strict as assert } from 'node:assert';
import { audit } from '../public/lib/audit.js';
import { dictionaries } from '../public/packs/words.js';
import { cashierView } from '../public/bill/cashier.js';

const pack = (name, qty, price = 11900, match) => ({name, qty, price, match});
const expected = [pack('Atta 5 kg',1,27800),pack('Atta 2 kg',1)];
const items = [expected[0],pack('Atta 2 kg',2)];
const view = (overrides = {}) => cashierView(audit({items,expected,total:51600,...overrides}));
const core = {
  line:2,planned:1,billed:2,pack:{key:'flour',size:2,unit:'kg'},delta:11900
};
test('₹516 vs ₹397 produces only the one numeric change and the trusted label key', () => {
  assert.deepEqual(view(),core);
  assert.deepEqual(view({items:[items[1],items[0]]}),{...core,line:1});
  assert.deepEqual(view({items:expected,expected:items,total:39700}),{
    ...core,planned:2,billed:1,delta:-11900
  });
  assert.deepEqual(view({fees:250,total:51850}),{...core,delta:null});
  assert.deepEqual(view({discount:120,total:51480}),{...core,delta:null});
  assert.deepEqual(view({items:[pack('X',2,0)],expected:[pack('X',1,0)],total:0}),{
    line:1,planned:1,billed:2,pack:null,delta:null
  });
});
test('missing totals, broken maths, no plan, price changes and grouped rows are withheld', () => {
  for (const overrides of [
    {expected:[]}, {total:null}, {total:51599}, {items:expected,total:39700},
    {items:[expected[0],pack('Atta 2 kg',1,23800)]},
    {items:[expected[0],pack('Atta 2 kg',2,11950)],total:51700},
    {items:[...expected,pack('ATTA २kg',1)]},
    {items:[pack('Atta 5 kg',.5,27800),pack('Atta 5 kg',.5,27800),items[1]]},
    {expected:[expected[0],pack('Atta 2 kg',.5),pack('ATTA 2kg',.5)]},
    {items:[expected[0],pack('Atta 2 kg',1.5)],total:45650},
    {items:[pack('Atta 5 kg',2,27800),items[1]],total:79400},
    {items:[pack('Other item',2,13900),items[1]]},
    {items:[items[1]],total:23800}
  ]) assert.equal(view(overrides),null,JSON.stringify(overrides));
  assert.equal(cashierView(null),null);
});
test('mixed-script names require a confirmed match and a known size, product and unit', () => {
  const linked = (label, match='Atta 2 kg') => view({items:[expected[0],pack(label,2,11900,match)]});
  assert.equal(linked('आटा २ किलो',null),null);
  assert.deepEqual(linked('आटा २ किलो'),core);
  for (const t of Object.values(dictionaries)) assert.deepEqual(linked(t.flour+' 2 '+t.kg),core);
  for (const wrong of ['Unknown 2 kg','दूध 2 किलो','Atta 2 L','आटा २ ग्राम','आटा ५ किलो','Soap','आटा २']) {
    assert.equal(linked(wrong),null,wrong);
  }
  assert.equal(linked('आटा २ किलो','Atta 5 kg'),null);
});
test('custom names including notes always resolve to a line number alone', () => {
  for(const label of ['Private note 2 kg','<b>my note</b>','milk 2 L private 1 kg','निजी आटा 2 kg']) {
    assert.deepEqual(view({
      items:[expected[0],pack(label,2)],expected:[expected[0],pack(label,1)]
    }),{...core,pack:null});
  }
});
