// Synthetic data only. Tests call the real request planner, never the provider.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readout, packSpeechRequest } from '../public/lib/readout.js';
import { solveLoose } from '../public/lib/loose.js';
import { sentence } from '../src/speech.js';
import { plan } from '../src/worker.js';
import { locales, ServiceError } from '../src/sarvam.js';

const mixed = {
  kind:'packs', lang:'en', unit:'g', need:1250,
  rows:[{size:1000,count:1}], loose:250, budget:7100, total:7050
};
const partial = {...mixed, loose:200, budget:7000, total:6740, fullTotal:7050};
const looseOnly = {...mixed, rows:[], loose:1250, budget:null, total:7750};
const labels = {
  en:'loose', hi:'खुला सामान', bn:'খোলা', gu:'છૂટું', kn:'ಬಿಡಿಯಾಗಿ',
  ml:'തൂക്കി വാങ്ങുന്നത്', mr:'सुटं', od:'ଖୋଲାରେ', pa:'ਖੁੱਲ੍ਹਾ',
  ta:'எடை போட்டு', te:'విడిగా తూచింది'
};
const numbers = s => s.match(/\d+(?:\.\d+)?/g).sort();
function verify(d) {
  const rendered = readout(d);
  assert.ok(rendered.length <= 340, rendered);
  assert.doesNotMatch(rendered, /undefined|null|\$\d|NaN|Infinity|private/);
  assert.equal(sentence(d), rendered);
  assert.deepEqual(plan('speak',d), {action:'speak',text:rendered});
  assert.equal(readout(packSpeechRequest(d)), rendered);
  return rendered;
}
function allLanguages(input) {
  const english = verify(input);
  assert.deepEqual(Object.keys(labels),locales);
  for (const lang of locales) {
    const text=verify({...input,lang});
    assert.deepEqual(numbers(text),numbers(english),text);
    assert.equal(text.split(labels[lang]).length,2,text);
    if (lang!=='en') assert.doesNotMatch(text,/[a-z]/i);
  }
  return english;
}

test('one weighed quantity, one sealed pack, total quantity and 50 paise left',()=>{
  const text=allLanguages(mixed);
  assert.equal(text,'1 pack of 1 kilo. 250 grams loose. 1250 grams in all. Total 70.50 rupees. 50 paise left.');
});

test('loose-only baskets say the weight once without a phantom pack',()=>{
  assert.equal(allLanguages(looseOnly),'1250 grams loose. Total 77.50 rupees.');
  assert.equal(allLanguages({...looseOnly,loose:1,need:1,total:1}),'1 gram loose. Total 1 paisa.');
  assert.equal(allLanguages({...looseOnly,loose:100000,need:100000,total:999999999}),'100 kilos loose. Total 9999999.99 rupees.');
  assert.match(allLanguages({...looseOnly,loose:1300}),/^1300 grams loose\. 50 grams extra\./);
  assert.match(allLanguages({...looseOnly,loose:1000}),/^1 kilo loose\. 250 grams short\./);
});

test('budget and stock shortages remain separate, including a full-price budget gap',()=>{
  assert.equal(allLanguages(partial),'1 pack of 1 kilo. 200 grams loose. 1200 grams in all. 50 grams short. Total 67.40 rupees. 2.60 rupees left. The full quantity costs 70.50 rupees, 50 paise over budget.');
  assert.equal(allLanguages({...looseOnly,loose:1100,budget:7100,total:6820,fullTotal:7750}),'1100 grams loose. 150 grams short. Total 68.20 rupees. 2.80 rupees left. The full quantity costs 77.50 rupees, 6.50 rupees over budget.');
  assert.match(allLanguages({...partial,budget:7049}),/1 paisa over budget\.$/);
  assert.doesNotMatch(allLanguages({...partial,budget:null,fullTotal:undefined}),/budget|left|full quantity/);
});

test('the browser and Worker expose no product names, notes or other extra fields',()=>{
  const dirty={...mixed, name:'private', note:'private', text:'private',
    rows:[{...mixed.rows[0],name:'private',price:5500}], step:50, rate:6200 };
  assert.deepEqual(packSpeechRequest(dirty),mixed);
  assert.equal(verify(dirty),readout(mixed));
  const {loose,...sealed}=mixed;
  assert.deepEqual(packSpeechRequest({...sealed,name:'private'}),sealed);
  assert.doesNotMatch(verify(sealed),/loose/);
});

test('reject invalid weights, row counts, missing targets, invalid units and contradictory gaps',()=>{
  const invalid = [
    ...[0,-1,0.5,100001,NaN,Infinity,null,undefined,'250',true,{},[]].map(loose=>({...mixed,loose})),
    {...mixed,unit:'pcs'}, {...mixed,unit:'ml'}, {...mixed,unit:'kg'},
    {...mixed,rows:undefined}, {...mixed,rows:null}, {...mixed,rows:{}},
    {...mixed,rows:[null]}, {...mixed,rows:new Array(1)},
    {...mixed,rows:[{size:1000,count:0}]}, {...mixed,rows:[{size:100001,count:1}]},
    {...mixed,rows:[{size:1,count:100001}]}, {...mixed,rows:Array(6).fill(mixed.rows[0])},
    {...mixed,rows:[{size:100000,count:1}],loose:1250},
    {...mixed,need:undefined}, {...mixed,need:null}, {...mixed,need:100001},
    {...mixed,need:1.25}, {...mixed,total:1e9}, {...mixed,total:-1}, {...mixed,budget:1e9},
    {...mixed,fullTotal:8000}, {...partial,fullTotal:7000}, {...partial,total:7001},
    {...partial,fullTotal:1e9}, {...partial,budget:null}, {...partial,fullTotal:'7050'},
    {...mixed,kind:'bill',calculated:7050}, {...mixed,lang:'unknown'}
  ];
  for(const d of invalid) {
    assert.throws(()=>readout(d),RangeError);
    assert.throws(()=>packSpeechRequest(d),RangeError);
    assert.throws(()=>plan('speak',d),e=>e instanceof ServiceError && e.message==='invalid' && e.status===400);
  }
});

test('compact 340-character readouts retain every sealed size, loose amount and both gaps',()=>{
  const rows=Array.from({length:5},(_,i)=>({size:10123+i,count:1}));
  const d={...mixed,need:100000,rows,loose:10111,total:123456789,budget:567890123,fullTotal:999999999};
  let compact=0;
  for (const lang of locales) {
    const s=verify({...d,lang});
    if(s.includes('×')) compact++;
    assert.equal(s.split(labels[lang]).length,2,s);
    assert.doesNotMatch(s,/× 10111/);
    for (const value of [...rows.map(r=>String(r.size)), '10111','60736','39264','1234567.89','4444333.34','9999999.99','4321098.76']) {
      assert.ok(numbers(s).includes(value),s);
    }
  }
  assert.ok(compact>0);
});

test('rice solver selections can be read directly with and without mixing',()=>{
  const shelf={need:1250,unit:'g',offers:[{size:1000,price:5500},{size:500,price:3000}],loose:{rate:6200,step:50}};
  for(const [budget,allowMix,expected] of [[7100,true,mixed],[7000,true,partial],[7100,false,{...looseOnly,loose:1100,budget:7100,total:6820,fullTotal:7750}]]){
    const result=solveLoose({...shelf,budget,allowMix});
    const picked=result.withinBudget?result.best:result.affordable;
    const rows=picked.counts.flatMap((count,i)=>count?[{size:shelf.offers[i].size,count}]:[]);
    const d={kind:'packs',lang:'en',unit:shelf.unit,need:shelf.need,budget,rows,loose:picked.loose,total:picked.cost};
    if(result.shortfall>0)d.fullTotal=result.best.cost;
    assert.deepEqual(d,expected);
    allLanguages(d);
  }
});

// Run the actual click handler with small DOM and audio doubles. No browser,
// network listener, provider, prerecorded file or microphone is needed.
test('a weighed row bypasses the 7 kg recording and stays distinct in the audio cache',async t=>{
  const requests=[],played=[],online={onLine:true};
  const original=new Map();
  const override=(key,value)=>{
    original.set(key,Object.getOwnPropertyDescriptor(globalThis,key));
    Object.defineProperty(globalThis,key,{value,configurable:true});
  };
  t.after(()=>{
    for(const [key,desc] of original) {
      if(desc)Object.defineProperty(globalThis,key,desc);
      else delete globalThis[key];
    }
  });
  class FakeNode {
    childNodes=[];
    classList={remove(){},toggle(){}};
    setAttribute(){}
    removeAttribute(){}
    replaceChildren(){}
    scrollIntoView(){}
    after(node){this.status=node;}
    addEventListener(event,listener){if(event==='click')this.click=listener;}
  }
  override('document',{createElement:()=>new FakeNode(),addEventListener(){}});
  override('window',{addEventListener(){}});
  override('location',{href:'https://example.invalid/packs/?lang=en'});
  override('localStorage',{getItem:()=>null});
  override('navigator',online);
  override('Audio',class {
    constructor(src){this.src=src;}
    async play(){played.push(this.src);}
    pause(){}
    removeAttribute(){}
  });
  override('fetch',async (path,init)=>{
    requests.push({path,body:init?.body&&JSON.parse(init.body)});
    if(path==='/assets/voice/atta.json')return {ok:true,json:async()=>({en:'Sealed sample'})};
    if(path!=='/api/speak')throw Error('Unexpected route');
    const {text}=plan('speak',JSON.parse(init.body));
    return {ok:true,json:async()=>({audio:'AA==',caption:text})};
  });
  const {bindSpeech}=await import('../public/lib/assist.js');
  const button=new FakeNode();
  const sample={kind:'packs',unit:'g',need:7000,budget:40000,total:39700,rows:[{size:2000,count:1},{size:5000,count:1}]};
  let input=sample;
  const stop=bindSpeech(button,()=>input);
  await button.click();
  assert.deepEqual(requests.map(x=>x.path),['/assets/voice/atta.json']);
  assert.deepEqual(played,['/assets/voice/en.mp3']);
  assert.equal(button.status.textContent,'Sealed sample');
  stop();
  input={...sample,loose:250,note:'private',rows:sample.rows.map(r=>({...r,name:'private'}))};
  await button.click();
  assert.deepEqual(requests[1],{path:'/api/speak',body:{...sample,loose:250,lang:'en'}});
  assert.match(button.status.textContent,/250 grams loose\. 7250 grams in all\. 250 grams extra\./);
  assert.match(played[1],/^data:audio/);
  stop();
  await button.click();
  assert.equal(requests.length,2);
  assert.match(button.status.textContent,/250 grams loose/);
  stop();
  input={...input,loose:500};
  await button.click();
  assert.equal(requests.length,3);
  assert.match(button.status.textContent,/500 grams loose/);
  stop();
  input={...input,loose:'private'};
  await button.click();
  assert.equal(requests.length,3);
  assert.equal(played.length,4);
  assert.doesNotMatch(button.status.textContent,/private/);
  stop();
  online.onLine=false;
  input=partial;
  await button.click();
  assert.equal(requests.length,3);
  assert.equal(played.length,4);
  assert.ok(button.status.textContent.endsWith(readout(partial)));
  stop();
});
