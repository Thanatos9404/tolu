import {test} from 'node:test';
import assert from 'node:assert/strict';
import {countChoice,splitNote,checkBatch} from '../public/lib/note-list.js';
import {sharedNote,reviewChecklist} from '../public/list/shared-note.js';
import {listText} from '../public/lib/list.js';
import {listWords} from '../public/list/words.js';
import {noteWords} from '../public/list/note-words.js';

test('ordinary notes get suggestions only on request and keep their original rows',()=>{
  const raw='3 साबुन\n2 milk\nMilk 2 packets';
  const original=raw.split('\n').map(name=>({name,qty:1}));
  assert.deepEqual(splitNote(raw),original);
  const {items,mode}=reviewChecklist(raw);
  assert.equal(mode,'local');
  assert.deepEqual(items.map(r=>r.choice),[{qty:3,name:'साबुन'},{qty:2,name:'milk'},{qty:2,name:'Milk'}]);
  assert.deepEqual(checkBatch(items,3),original.map(row=>({...row,price:null,checked:false})));
  for (const s of ['Milk २ packets','2 packs Milk','٢ Milk','२ Milk','૨ Milk','2 Milk']) {
    assert.deepEqual(countChoice(s),{name:'Milk',qty:2},s);
  }
  assert.deepEqual(reviewChecklist('☑ 3 साबुन').items[0],
    {completed:true,name:'3 साबुन',qty:1,choice:{name:'साबुन',qty:3}});
});
test('all 11 interfaces show explicit multipliers and support local milk and soap labels',()=>{
  const digits={en:'3',hi:'३',bn:'৩',gu:'૩',kn:'೩',ml:'൩',mr:'३',od:'୩',pa:'੩',ta:'௩',te:'౩'};
  for(const [code,t] of Object.entries(noteWords)){
    assert.match(t.hint,/× 2/);
    assert.ok(t.confirmCount.length>8 && t.keepName.includes('1'));
    const [milk,soap]=t.example.split('\n');
    for (const name of [milk.split(' ')[0],soap]) {
      const source=digits[code]+' '+name;
      assert.deepEqual(countChoice(source),{name,qty:3},code+' '+source);
    }
    assert.deepEqual(reviewChecklist(t.example).items,splitNote(t.example));
  }
});
test('brand names, sizes, fractions, prices, ordinals and explicit counts never become quantity suggestions',()=>{
  for(const s of ['5 Star','5 Star chocolate','99 tea bags','7 Up','Tea 500 ml','Atta 7 kg','2 kg rice','3 L Milk',
      '३ किलो दूध','1.5 kg dal','0.5 milk','½ milk','2nd milk','₹30 milk','Milk 35','3/4 milk','5/- soap',
      '2 X Soap','2×milk','3 milk × 1','1','0 milk','01 milk','1 milk','1000 milk','3 biscuits 2 bars',
      '5 packs of sugar 500g','soap × 3','2 milk packets 500 ml','-2 milk','2 milk 3 tea']) {
    assert.equal(countChoice(s),null,s);
  }
  for(const s of ['3 milk × 1','2 × 3 milk','Soap × 2','Tea 500 ml × 3','Atta 7 kg','5 Star']){
    assert.deepEqual(reviewChecklist(s).items,splitNote(s));
  }
  const exported=listText({budget:null,sample:false,items:[{name:'2 milk',qty:1,price:400,checked:false}]},listWords('en'));
  assert.deepEqual(reviewChecklist(exported),{items:sharedNote(exported),mode:'shared'});
  assert.deepEqual(sharedNote(exported),[{name:'2 milk',qty:1}]);
});
