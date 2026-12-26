import {test} from 'node:test';
import assert from 'node:assert/strict';
import {listText} from '../public/lib/list.js';
import {languages} from '../public/lib/language.js';
import {listWords} from '../public/list/words.js';
import {sharedEntry,sharedNote,splitChecklist,reviewChecklist} from '../public/list/shared-note.js';

const trip=[
  {name:'दूध ५०० मिली',qty:2,price:3100,checked:true},
  {name:'Soap · Original',qty:1,price:3450,checked:false},
  {name:'Tea 250 g',qty:1,price:null,checked:false}
];
const message=(items=trip,lang='en')=>listText({items,budget:16000,sample:false},listWords(lang));
const expected=rows=>rows.map(({name,qty,checked})=>checked?{name,qty,completed:true}:{name,qty});
for(const code of Object.keys(languages)){
  test(code+' round trips unpriced, mixed and fully priced checklists without importing prices',()=>{
    const lists=[trip,trip.map(row=>({...row,checked:false,price:null})),
      trip.map(row=>({...row,price:row.price??0})),trip.map(row=>({...row,checked:true,price:row.price??6400})),
      [{name:'Atta 2 kg',qty:22,price:5689090,checked:false},{name:'Tea',qty:999,price:0,checked:false}]];
    for(const items of lists){
      const raw=message(items,code);
      assert.deepEqual(sharedNote(raw),expected(items));
      assert.deepEqual(splitChecklist('  '+raw.replaceAll('\n','\r\n')+'\r\n'),expected(items));
      assert.throws(()=>sharedNote(raw.slice(0,raw.lastIndexOf('\n'))),/shared/);
      assert.throws(()=>sharedNote(raw.slice(raw.indexOf('\n')+1)),/shared/);
      assert.throws(()=>sharedNote('Tolu · Unknown\n'+raw.slice(raw.indexOf('\n')+1)),/shared/);
    }
  });
}
test('edits, lost rows, appended chatter and invalid arithmetic cannot produce a partial import',()=>{
  const raw=message();
  for(const text of [raw.replace('₹31','₹30'),raw.replace('₹62','₹61'),raw.replace('2 ×','3 ×'),raw.replace('Qty 1','Qty 2.5555'),
      raw.replace('Qty 1','Qty 0'),raw.replace('Qty 1','Qty zero'),raw.replace('☐ Tea','☑ Tea'),
      raw.replace('☐ Soap','- Soap'),raw.replace('Check price','other'),raw.replace('Tolu ·','Tolu —'),
      raw.replace('Known subtotal','Balance'),raw.replace('Prices to check · 1','Prices to check · 2'),
      raw.split('\n')[1],raw.split('\n').filter((_,k)=>k!==2).join('\n'),raw+'\nExtra row',raw+'\n'+raw,
      raw.replace('Soap · Original','<img>'),raw.replace('Soap · Original','Milk ₹77')]){
      assert.throws(()=>splitChecklist(text),/shared|invalid|prices/);
  }
});
test('verified exports retain manual quantities and strip prices in every language',()=>{
  for(const lang of Object.keys(languages)) {
    for(const qty of [0.001,0.5,1.25,999.999,1000,100000]){
      for(const price of [null,9]){
        const items=[...trip,{name:'Carrots',qty,price,checked:false}];
        const text=message(items,lang);
        assert.deepEqual(splitChecklist(text),expected(items));
        assert.deepEqual(reviewChecklist(text),{items:expected(items),mode:'shared'});
      }
    }
  }
  const items=[{name:'Aloo kg',qty:0.5,price:4000,checked:false}];
  const text=message(items);
  assert.match(text,/☐ Aloo kg · 0\.5 × ₹40 = ₹20/);
  assert.deepEqual(sharedNote(text),[{name:'Aloo kg',qty:0.5}]);
  for (const bad of ['0.0001','0','-1','100001','0.50','500','0.6']) {
    assert.throws(()=>reviewChecklist(text.replace('0.5',bad)),/shared/);
  }
  assert.deepEqual(sharedEntry('Aloo kg','०.५'),{name:'Aloo kg',qty:0.5});
  for(const bad of ['','0','1.0009','-1','1e3','100001','1,2'])assert.throws(()=>sharedEntry('Aloo kg',bad));
  for(const bad of ['Milk 0.5 × 2.5','2.5 × Milk','Milk × 1000'])assert.throws(()=>reviewChecklist(bad));
});
test('all rows survive or none do, including long lists and invalid headers',()=>{
  const rows=Array.from({length:12},(_,i)=>({name:'soap '+i,qty:i+1,price:null,checked:false}));
  assert.deepEqual(splitChecklist(message(rows)),expected(rows));
  assert.throws(()=>splitChecklist(message([...rows,rows[0]])),/tooMany/);
  assert.throws(()=>splitChecklist('A'.repeat(951)),/limit/);
  assert.throws(()=>splitChecklist(message().replace('Soap · Original','person@example.test')),/private/);
});
test('plain text remains local and completed Markdown and emoji rows retain their status',()=>{
  const text='- [x] Milk 500 ml × २\n- [ ] Soap\n☑ Bread\n☐ Salt\n✅ Tea\n1. [X] ২ x ডিম\nTolu flour';
  assert.equal(sharedNote(text),null);
  assert.deepEqual(splitChecklist(text),[
    {name:'Milk 500 ml',qty:2,completed:true},{name:'Soap',qty:1},{name:'Bread',qty:1,completed:true},
    {name:'Salt',qty:1},{name:'Tea',qty:1,completed:true},{name:'ডিম',qty:2,completed:true},{name:'Tolu flour',qty:1}
  ]);
  assert.deepEqual(splitChecklist('2 x milk\nTea 250 g'),[{name:'milk',qty:2},{name:'Tea 250 g',qty:1}]);
  assert.throws(()=>splitChecklist('☑\nSoap'),/empty/);
});
