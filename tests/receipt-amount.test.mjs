// Synthetic only. Both provider paths below use an in-memory fetch mock.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { audit, BillError, billLimits, parseMoney, parseRoundOff, rowAmount } from '../public/lib/audit.js';
import { cleanDraft, extract, readBill, ServiceError } from '../src/sarvam.js';

const each = (qty,price,name='Tea') => ({name,qty,price});
const line = (qty,lineAmount,name='Tea') => ({name,qty,price:null,basis:'line',lineAmount});
const read = (row,fields={}) => cleanDraft('bill',{items:[row],...fields});
const fails = (fn,code,field) => assert.throws(fn,e => e instanceof BillError && e.code === code && e.field === field);
const unreadable = fn => assert.throws(fn,e => e instanceof ServiceError && e.message === 'unreadable');

test('old drafts retain unit prices, repeated labels, rate buckets and all historical deltas',()=>{
  const items=[each(1,2500),each(1,3700)], expected=[each(2,3100)];
  const old={items,total:6251,fees:100,discount:50,expected};
  const original=structuredClone(old);
  assert.deepEqual(audit(old),{
    subtotal:6200,fees:100,discount:50,roundOff:0,calculated:6250,total:6251,
    hasLineAmounts:false,expected:6200,mathDelta:1,planDelta:51,itemDelta:0,
    repeats:[{name:'Tea',lines:[0,1]}],links:[],
    differences:[{name:'Tea',kind:'rates',quantity:2,plannedQty:2,
      amount:6200,plannedAmount:6200,delta:0,billedLines:[0,1],plannedLines:[0],
      plannedRates:[{qty:2,price:3100}],billedRates:[{qty:1,price:2500},{qty:1,price:3700}]}]
  });
  assert.deepEqual(old,original);
  const legacy=read(each(2,31),{total:62});
  assert.deepEqual(legacy,{items:expected,total:6200,fees:0,discount:0,roundOff:0});
  assert.deepEqual(legacy,read({...each(2,31),lineAmount:-1},{total:62,roundOff:''}));
  assert.deepEqual(legacy,read({...each(2,31),lineAmount:62},{total:62}));
  assert.equal(audit(legacy).mathDelta,0);
});

test('a ₹100 line for three packets never creates a ₹33.33 rate or a one-paisa mismatch',()=>{
  for (const price of [undefined,null,-1]) {
    const draft=read({...each(3,price),lineAmount:100},{total:100});
    assert.deepEqual(draft.items,[line(3,10000)]);
    assert.equal(rowAmount(draft.items[0]),10000);
    const result=audit(draft);
    assert.equal(result.subtotal,10000);
    assert.equal(result.mathDelta,0);
    assert.equal(result.hasLineAmounts,true);
  }
  assert.equal(audit({items:[line(1,7132,'Biscuits 3 × 150 g')]}).subtotal,7132);
  assert.equal(audit({items:[line(1,0)],total:0}).mathDelta,0);
  assert.equal(audit({items:[line(3,10000,'')]}).hasLineAmounts,true);
  assert.equal(audit({items:[line(3,10000)]}).mathDelta,null);
});

test('a real one-paisa conflict keeps both choices and blocks an unconfirmed total',()=>{
  const draft=read({...each(3,33.33),lineAmount:100},{total:100});
  const row=draft.items[0];
  assert.deepEqual(row,{...each(3,3333),basis:'review',lineAmount:10000});
  fails(()=>audit(draft),'basis','items.0.price');
  fails(()=>audit({items:[{...row,basis:undefined}]}),'basis','items.0.price');
  fails(()=>audit({items:[{...row,basis:'auto'}]}),'basis','items.0.price');
  assert.equal(audit({...draft,items:[{...row,basis:'each'}]}).mathDelta,1);
  assert.equal(audit({...draft,items:[{...row,basis:'line'}]}).mathDelta,0);
  assert.equal(audit({...draft,items:[line(3,10000)]}).mathDelta,0);
  assert.equal(audit({...draft,items:[each(3,3333)]}).mathDelta,1);
  assert.equal(rowAmount({...each(3,3333),lineAmount:9999}),9999);
  assert.equal(row.basis,'review');
});

test('a discounted line is an explicit choice and never duplicated as invoice discount',()=>{
  const draft=read({...each(2,42),lineAmount:77},{total:78,fees:3,discount:-2});
  assert.deepEqual(draft.items,[{...each(2,4200),basis:'review',lineAmount:7700}]);
  const chosen=basis=>audit({...draft,items:[{...draft.items[0],basis}]});
  assert.equal(chosen('each').mathDelta,-700);
  assert.equal(chosen('line').mathDelta,0);
  assert.equal(chosen('line').discount,200);
  const free=read({...each(2,42),lineAmount:0});
  assert.equal(free.items[0].basis,'review');
  assert.equal(rowAmount({...free.items[0],basis:'line'}),0);
});

test('agreement uses the existing half-up extension once, even for weighed groceries',()=>{
  const draft=read({...each(0.425,123.4),lineAmount:52.45},{total:52.45});
  assert.deepEqual(draft.items,[each(0.425,12340)]);
  assert.equal(audit(draft).mathDelta,0);
  const half=read({...each(0.5,0.01),lineAmount:0.01});
  assert.deepEqual(half.items,[each(0.5,1)]);
  assert.equal(audit(half).subtotal,1);
  assert.equal(rowAmount(line(0.425,5245)),5245);
});

test('a missing count and an overflowing rate preserve both readings until a choice',()=>{
  const missing=read({...each(-1,12),lineAmount:24}).items[0];
  assert.deepEqual(missing,{...each(null,1200),basis:'review',lineAmount:2400});
  fails(()=>rowAmount({...missing,basis:'line'},'items.2'),'quantity','items.2.qty');
  fails(()=>rowAmount({...missing,basis:'each'},'items.2'),'quantity','items.2.qty');
  const large=read({...each(2,9999999.99),lineAmount:99}).items[0];
  assert.deepEqual(large,{...each(2,billLimits.paise),basis:'review',lineAmount:9900});
  fails(()=>rowAmount({...large,basis:'each'},'items.3'),'large','items.3.price');
  assert.equal(rowAmount({...large,basis:'line'}),9900);
  assert.equal(read(each(1,-1)).items[0].price,null);
  fails(()=>audit(read(each(1,-1))),'money','items.0.price');
});

test('line amounts require an explicit basis, valid paise and quantity on the visible row controls',()=>{
  const raw={...line(3,10000),basis:undefined};
  fails(()=>audit({items:[raw]}),'basis','items.0.price');
  for (const value of [undefined,null,'10',-1,0.5,Infinity,NaN,billLimits.paise+1]) {
    fails(()=>audit({items:[line(2,value)]}),'money','items.0.price');
  }
  for (const qty of [null,'3',0,-1,1.0001,Infinity,NaN,billLimits.qty+1]) {
    fails(()=>audit({items:[line(qty,10)]}),'quantity','items.0.qty');
  }
  fails(()=>audit({items:[line(2,billLimits.paise),line(1,1)]}),'large','items.1.price');
  fails(()=>audit({items:[line(3,10)],expected:[{...line(3,10),basis:'review'}]}),'basis','expected.0.price');
  fails(()=>audit({items:[line(1,5,'a'.repeat(81))]}),'name','items.0.name');
  for (const invalid of [false,'12',-2,12.001,Infinity,10000000]) {
    unreadable(()=>read({...each(3,12),lineAmount:invalid}));
    unreadable(()=>read({...each(3,invalid),lineAmount:12}));
  }
});

test('groups containing one unknown rate only compare quantity and combined spend',()=>{
  const items=[each(1,3000),line(2,6200)];
  const expected=[each(1,2900),each(2,3150)];
  const same=audit({items,expected});
  assert.equal(same.hasLineAmounts,true);
  assert.deepEqual(same.differences,[]);
  assert.deepEqual(same.repeats,[{name:'Tea',lines:[0,1]}]);
  const changed=audit({items,expected:[each(3,3100)]});
  assert.deepEqual(changed.differences,[{name:'Tea',kind:'amount',lineBased:true,
    quantity:3,plannedQty:3,amount:9200,plannedAmount:9300,delta:-100,
    billedLines:[0,1],plannedLines:[0]}]);
  const reverse=audit({items:[each(3,3100)],expected});
  assert.equal(reverse.hasLineAmounts,false);
  assert.equal(reverse.differences[0].kind,'price');
  assert.ok(reverse.differences[0].plannedRates);
  assert.equal(audit({items:[each(3,3100)],expected:items}).differences[0].kind,'amount');
});

test('manual links keep printed names and quantity reasons, with no invented rates',()=>{
  const name='Milk 500 ml';
  const linked={...line(3,9000,'दूध ५०० मिली'),match:name};
  const result=audit({items:[linked],expected:[each(2,3100,name)]});
  assert.deepEqual(result.links,[{index:0,printed:linked.name,planned:name}]);
  const [extra]=result.differences;
  assert.equal(extra.kind,'extra');
  assert.equal(extra.lineBased,true);
  assert.equal(extra.billedRates,undefined);
  assert.equal(extra.plannedRates,undefined);
  assert.equal(audit({items:[linked],expected:[each(4,3100,name)]}).differences[0].kind,'fewer');
  const unlinked=audit({items:[line(1,2000)],expected:[each(2,3100,name)]});
  assert.deepEqual(unlinked.differences.map(d=>[d.kind,d.lineBased]),[['unplanned',true],['missing',undefined]]);
});

test('invoice rounding accepts one sign, a single currency prefix and supported local digits',()=>{
  for (const [raw,paise] of [[null,null],[undefined,null],[' ',null],['+₹0.45',45],['₹−०.४५',-45],
      ['(-) 0.60',-60],['Rs. (+).৫০',50],['-INR .25',-25],['−۰٫۴۵',-45],['0.4',40],
      ['(-)₹0.00',0],['+0',0],[-0.45,-45],[0.45,45],['+99,99,999.99',billLimits.paise]]) {
    assert.equal(parseRoundOff(raw),paise,String(raw));
    assert.equal(read(each(1,12),{roundOff:raw}).roundOff,paise??0);
  }
  fails(()=>parseMoney('-0.45'),'money','price');
  assert.equal(audit({items:[each(1,21)],roundOff:null}).roundOff,0);
});

test('visibly malformed or out-of-range adjustments fail instead of vanishing or changing sign',()=>{
  for (const raw of ['−','₹','+','-0.','1.234','0.001','.','0,45','1,20,00','0.4.5','+₹−0.60',
      '₹-₹0.45','₹-Rs.0.45','(+)-0.5','-+0.50','--0.50','(0.45)','(-0.45)','0.45-',
      '0.45 DR','0.45 CR','0 45','- 0\n.45','1e2','NaN','INR 1,00,00,000.00','9'.repeat(50),
      false,true,{},['-0.45'],NaN,Infinity,0.001]) {
    fails(()=>parseRoundOff(raw),'money','roundOff');
    unreadable(()=>read(each(1,20),{roundOff:raw}));
  }
  fails(()=>parseRoundOff('+-1','custom'),'money','custom');
  for (const raw of [false,'-45',0.45,NaN,Infinity,billLimits.paise+1,-billLimits.paise-1]) {
    fails(()=>audit({items:[each(1,100)],roundOff:raw}),'money','roundOff');
  }
  fails(()=>audit({items:[each(1,20)],roundOff:-21}),'negative','roundOff');
  fails(()=>audit({items:[line(1,billLimits.paise)],roundOff:1}),'large','roundOff');
  fails(()=>audit({items:[line(1,10)],discount:11,roundOff:1}),'negative','discount');
});

test('explicit round-off changes the payable sum only and does not excuse an unrelated paisa',()=>{
  for (const [row,raw,total] of [[82.45,'-0.45',82],[82.55,'+0.45',83],[82.60,'(-)0.60',82]]) {
    const rounded=read(each(1,row),{roundOff:raw,total});
    assert.equal(audit(rounded).mathDelta,0);
    const missing=read(each(1,row),{total});
    assert.equal(audit(missing).mathDelta,parseRoundOff(raw));
    assert.equal(audit({...rounded,total:rounded.total+1}).mathDelta,1);
  }
  const result=audit({items:[line(3,10000)],fees:163,discount:218,roundOff:-45,total:9901,
    expected:[each(3,3300)]});
  assert.equal(result.calculated,9900);
  assert.equal(result.itemDelta,100);
  assert.equal(result.planDelta,1);
  assert.equal(result.mathDelta,1);
  assert.equal(result.itemDelta+result.fees-result.discount+result.roundOff+result.mathDelta,result.planDelta);
});

test('2,000 synthetic bills agree with an integer reference and preserve both delta identities',()=>{
  let seed=3467;
  const draw=n=>((seed=(Math.imul(1664525,seed)+1013904223)>>>0)%n);
  for(let i=0;i<2000;i++){
    const units=1+draw(9000),price=1+draw(99999),printed=1000+draw(50000);
    const cost=Number((BigInt(units)*BigInt(price)+500n)/1000n)+printed;
    const fees=draw(999),discount=draw(500),roundOff=draw(199)-99;
    const total=cost+fees-discount+roundOff+draw(21)-10;
    const items=[each(units/1000,price),line(1+draw(10),printed)];
    const result=audit({items,fees,discount,roundOff,total,expected:[each(1,5000)]});
    assert.equal(result.subtotal,cost);
    assert.equal(result.calculated,cost+fees-discount+roundOff);
    assert.equal(result.mathDelta,total-result.calculated);
    assert.equal(result.planDelta,result.itemDelta+fees-discount+roundOff+result.mathDelta);
    assert.equal(result.differences.reduce((n,d)=>n+d.delta,0),result.itemDelta);
  }
});

test('text extraction asks for explicit line and round-off fields using one mocked request',async t=>{
  let calls=0;
  const result={items:[{...each(3,-1),lineAmount:100}],roundOff:'-0.45',total:99.55,fees:0,discount:0};
  t.mock.method(globalThis,'fetch',async (url,options)=>{
    calls++;
    assert.ok(url.endsWith('/v2/chat/completions'));
    const body=JSON.parse(options.body);
    const {strict,schema}=body.response_format.json_schema;
    assert.equal(strict,true);
    assert.equal(body.max_tokens,1250);
    assert.equal(schema.properties.roundOff.type,'string');
    assert.equal(schema.properties.items.items.properties.lineAmount.type,'number');
    assert.ok(schema.required.includes('roundOff'));
    assert.ok(schema.properties.items.items.required.includes('lineAmount'));
    assert.equal(schema.additionalProperties,false);
    return Response.json({choices:[{message:{content:JSON.stringify(result)}}]});
  });
  const draft=await extract('','bill','Three packs of tea for ₹100. Round-off −₹0.45. Total ₹99.55.');
  assert.deepEqual(draft.items,[line(3,10000)]);
  assert.equal(draft.roundOff,-45);
  assert.equal(audit(draft).mathDelta,0);
  assert.equal(calls,1);
});

test('mocked receipt extraction keeps line-only coordinates and omits provider metadata',async t=>{
  const calls=[];
  t.mock.method(globalThis,'setTimeout',fn=>queueMicrotask(fn));
  t.mock.method(globalThis,'fetch',async (url,options)=>{
    calls.push(url);
    if (url.endsWith('/extract')) {
      const schema=JSON.parse(options.body.get('schema'));
      assert.equal(schema.properties.roundOff.type,'string');
      assert.equal(schema.properties.items.items.properties.lineAmount.type,'number');
      assert.equal(schema.required,undefined);
      return Response.json({job_id:'synthetic-job'});
    }
    if (url.endsWith('/status')) return Response.json({status:'completed'});
    assert.ok(url.endsWith('/results'));
    const source=bbox_norm=>({sources:[{bbox_norm}]});
    return Response.json({results:[{
      result:{items:[{...each(3,33.33),lineAmount:100},{...each(1,-1),lineAmount:23}],total:123},
      annotations:{items:[
        {name:source([0.1,0.2,0.3,0.4]),lineAmount:source([0.7,0.3,0.8,0.5])},
        {lineAmount:source([0.7,0.6,0.9,0.8])}
      ]},metadata:'synthetic'
    }]});
  });
  const draft=await readBill('',new Uint8Array([1,2,3]));
  assert.equal(calls.length,3);
  assert.deepEqual(draft,{items:[{...each(3,3333),basis:'review',lineAmount:10000},line(1,2300)],
    roundOff:0,discount:0,fees:0,total:12300,boxes:[[0.2,0.5],[0.6,0.8]]});
});

test('explicit subunits and partial drafts keep a spoken invoice reviewable',()=>{
  for (const input of ['−45 पैसे', 'माइनस ४५ पैसे', 'minus 45 paise', '(-) 45 പൈസ', '-৪৫ পয়সা']) {
    assert.equal(parseRoundOff(input),-45);
  }
  assert.equal(parseRoundOff('प्लस ५ पैसे'),5);
  assert.equal(parseRoundOff('45'),4500);
  assert.equal(parseRoundOff('−45'),-4500);
  for (const value of ['+₹45 paise', '−0.45 पैसे', '--5 paise', '5 45 पैसे']) {
    fails(()=>parseRoundOff(value),'money','roundOff');
  }
  const draft=cleanDraft('bill',{items:[
    {name:'Biscuits',qty:3,price:-1,lineAmount:100},
    {name:'Soap',qty:2,price:42,lineAmount:-1},
    {name:'Soap',qty:-1,price:-1,lineAmount:77}
  ],fees:2.45,discount:7,roundOff:'-45 पैसे',total:179});
  assert.equal(draft.roundOff,-45);
  assert.equal(draft.items[2].qty,null);
  fails(()=>audit(draft),'quantity','items.2.qty');
});
