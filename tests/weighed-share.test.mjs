import test from 'node:test';
import assert from 'node:assert/strict';
import {weightRow} from '../public/lib/weigh-row.js';
import {listText} from '../public/lib/list.js';
import {languages} from '../public/lib/language.js';
import {looseWords} from '../public/lib/loose-words.js';
import {listWords} from '../public/list/words.js';
import {sharedNote,reviewChecklist} from '../public/list/shared-note.js';

// The visible total is enough to shop with. It cannot prove a quote's
// minimum, stock, mixing consent, or whether a pack is quantity-locked.
for(const lang of Object.keys(languages)){
  test(lang+' weighed exports remain human-readable and cannot be imported as ordinary items',()=>{
    const label=looseWords[lang].weighed,source=looseWords[lang].rice;
    const sealed=weightRow({kind:'pack',source,size:1000,grams:1000,rate:5500,stock:4});
    const loose=weightRow({kind:'loose',source,label,grams:250,rate:6200,step:50,minimum:100,stock:350});
    const plain={name:sealed.name,qty:1,price:5500,checked:false};
    const words=listWords(lang);
    for(const sample of [true,false]){
      for(const items of [[sealed],[loose],[sealed,loose],[plain,loose]]){
        const text=listText({items,budget:987654,sample},words);
        assert.ok(text.split('\n')[0].endsWith(' · '+label));
        assert.equal(text.split('\n')[0].includes(' · '+words.sample+' · '),sample);
        assert.doesNotMatch(text,/9,876|step|minimum|stock|preset|consent|keepQty/);
        assert.throws(()=>sharedNote(text),/weighed/);
        assert.throws(()=>reviewChecklist(text.replaceAll('\n','\r\n')),/weighed/);
        if(items.length===2)assert.match(text,/₹70\.50/);
      }
      const ordinary=listText({items:[plain],budget:null,sample},words);
      assert.equal(sharedNote(ordinary)[0].name,plain.name);
      assert.equal(!!sharedNote(ordinary)[0].example,sample);
    }
  });
}
