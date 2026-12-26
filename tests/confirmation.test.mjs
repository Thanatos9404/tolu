import test from 'node:test';
import {strict as assert} from 'node:assert';
import {pendingCheck,compareTotals,receiptCheck} from '../public/bill/confirmation.js';
import {languages} from '../public/lib/language.js';

test('An explicit confirmation is required when receipt entries come from a shopping list',()=>{
  assert.equal(pendingCheck({copied:true}),true);
  assert.equal(pendingCheck({copied:true,linesVerified:false,checked:true}),true);
  assert.equal(pendingCheck({copied:true,linesVerified:'yes'}),true);
  assert.equal(pendingCheck({copied:true,linesVerified:true}),false);
  assert.equal(pendingCheck({copied:false,checked:true}),false);
  assert.equal(pendingCheck({source:'sample'}),false);
});
test('Only signed comparisons to the planned total are available before the shopper checks the lines',()=>{
  for (const [plan,entry,total,amount,meaning,tone] of [
    [16000,16000,16000,16000,'equal','pending'],
    [16000,16000,16500,500,'more','review'],
    [16000,16500,16000,16000,'equal','pending'],
    [16000,16500,15499,501,'less','review'],
    [0,16500,300,300,'more','review'],
    [0,0,0,0,'equal','pending'],
    [null,16000,16000,16000,'matches','pending'],
    [null,16000,15899,101,'lower','review']
  ]){
    assert.deepEqual(compareTotals({expected:plan,calculated:entry,total}),
      {amount,tone,meaning,baseline:plan??entry,label:plan===null?'calculated':'planned'});
  }
});
test('Every interface has a provenance label, confirmation, limitation and button',()=>{
  assert.deepEqual(Object.keys(receiptCheck).sort(),Object.keys(languages).sort());
  for (const [code,labels] of Object.entries(receiptCheck)){
    assert.equal(labels.length,4);
    assert.equal(new Set(labels).size,4);
    for (const text of labels){
      assert.ok(text.trim()===text&&text.length>5);
      if(code!=='en')assert.doesNotMatch(text,/[a-z]/i);
    }
  }
});
