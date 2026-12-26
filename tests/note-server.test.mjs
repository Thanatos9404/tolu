// These tests exercise the Worker with a mock provider and a mock reservation
// endpoint. No recording, credentials, browser, or external connection needed.
import test from 'node:test';
import assert from 'node:assert/strict';
import worker, {plan} from '../src/worker.js';
import {listIssue, cleanList} from '../src/note.js';
import {pcmWav} from '../public/lib/media.js';

const origin='https://example.invalid';
const source='Milk 500 ml × 2\nSoap\nTea 250 g';
const spoken='सुनो, आते वक्त दूध के दो पैकेट ले आना, पाँच सौ मिलीलीटर वाले। एक साबुन और ढाई सौ ग्राम चाय पत्ती भी।';
const sample={kind:'list',text:source};
const row=(name,qty=1)=>({name,qty});
const items=[row('Milk 500 ml',2),row('Soap'),row('Tea 250 g')];
const ok=items=>({status:'ok',items});
const recording=Buffer.from(pcmWav(new Float32Array(16000),16000)).toString('base64');
const clip={kind:'list',data:recording,lang:'hi'};
const completed=(rows,finish_reason='stop')=>Response.json({choices:[{finish_reason,message:{content:JSON.stringify(rows)}}]});
function fixture(t,respond,retry=0){
  const meter=[],pending=[];
  const net=t.mock.method(globalThis,'fetch',respond);
  const env={SARVAM_API_KEY:'fixture',METER_SALT:'memory',ASSIST_UNTIL:'2099-01-01',PUBLIC_ORIGIN:origin,
    QUOTA:{idFromName:x=>x,get:()=>({fetch:async(_,init)=>{
      meter.push(JSON.parse(init.body));
      return Response.json({retry});
    }})}};
  const ctx={waitUntil:p=>pending.push(p)};
  async function send(body=sample,route='read',headers={}){
    const raw=JSON.stringify(body);
    const request=new Request(origin+'/api/'+route,{method:'POST',body:raw,headers:{
      Origin:origin,'Content-Type':'application/json','Content-Length':String(Buffer.byteLength(raw)),
      'X-Tolu':'1','cf-connecting-ip':'192.0.2.12','Sec-Fetch-Site':'same-origin',...headers
    }});
    const result=await worker.fetch(request,env,ctx);
    await Promise.all(pending);
    assert.equal(result.headers.get('cache-control'),'no-store');
    return result;
  }
  return {send,net,meter};
}

test('A family note gets one bounded extraction, through the same text quota and no second model',async t=>{
  const {send,net,meter}=fixture(t,async()=>completed(ok(items)));
  const result=await send();
  assert.equal(result.status,200);
  assert.deepEqual(await result.json(),{draft:{items}});
  assert.equal(net.mock.callCount(),1);
  const [url,init]=net.mock.calls[0].arguments;
  assert.equal(url,'https://api.sarvam.ai/v2/chat/completions');
  const req=JSON.parse(init.body);
  assert.equal(req.model,'sarvam-105b-conversations');
  assert.ok(req.max_tokens<=550&&req.max_tokens>0);
  assert.equal(req.temperature,0);
  assert.equal(req.tools,undefined);
  assert.equal(req.messages.length,2);
  assert.equal(req.messages[0].role,'system');
  assert.deepEqual(req.messages[1],{role:'user',content:source});
  assert.equal(req.response_format.type,'json_schema');
  const {strict,schema}=req.response_format.json_schema;
  assert.equal(strict,true);
  assert.equal(schema.additionalProperties,false);
  assert.equal(schema.properties.items.items.additionalProperties,false);
  assert.deepEqual(schema.properties.items.items.required,['name','qty']);
  assert.equal(schema.properties.items.items.properties.qty.type,'integer');
  assert.deepEqual(meter.map(x=>x.action),['text','done']);
  assert.equal(meter[0].ticket,meter[1].ticket);
  assert.doesNotMatch(JSON.stringify(meter),/Soap|Milk|192\.0\.2\.12|fixture/);
});

test('Saaras returns only a plain transcript until the shopper explicitly requests extraction',async t=>{
  const {send,net,meter}=fixture(t,async()=>Response.json({transcript:spoken,user:'ignored'}));
  const res=await send(clip,'listen');
  assert.equal(res.status,200);
  assert.deepEqual(await res.json(),{transcript:spoken});
  assert.equal(net.mock.callCount(),1);
  const [url,init]=net.mock.calls[0].arguments;
  assert.equal(url,'https://api.sarvam.ai/speech-to-text');
  assert.equal(init.body.get('language_code'),'hi-IN');
  assert.equal(init.body.get('model'),'saaras:v4');
  assert.equal(init.body.get('mode'),'transcribe');
  assert.equal(init.body.get('file').size,32044);
  assert.deepEqual(meter.map(x=>x.action),['voice','done']);
  assert.doesNotMatch(JSON.stringify(meter),/पैकेट|fixture/);
  assert.equal(plan('listen',{...clip,lang:'auto'}).action,'voice');
  assert.throws(()=>plan('listen',{...clip,lang:'bad'}));
  assert.throws(()=>plan('listen',{...clip,data:'bad'}));
});

test('Bad input, contact information, extra fields and unrelated list routes stop before reservation',async t=>{
  const {send,net,meter}=fixture(t,async()=>{throw Error('unexpected call')});
  for(const text of ['Milk +91 ९८७६५ ४३२१०','চা ৯৮৭৬৫-৪৩২১০','ಗೋಧಿ ೯೮೭೬೫೪೩೨೧೦','Milk ٩٨٧٦٥٤٣٢١٠',
    'Soap 9.8.7.6.5.4.3.2.1.0','Soap 98\u200b765\u200b43210','Soap ＋９１ ９８７６５－４３２１０',
    'Milk person@example.invalid','Milk http://example.invalid','Milk, Flat 45','Tea, home address 10 High Street','दूध मोबाइल नंबर']){
    const r=await send({kind:'list',text});
    assert.equal(r.status,400);
    assert.deepEqual(await r.json(),{error:'private'});
  }
  for(const body of [{...sample,data:recording.slice(0,30)},{...sample,image:'not a list'},{...sample,text:3},
    {...sample,text:''},{...sample,text:'   '},{...sample,text:'123/45'},{...sample,tools:['unknown']}]) {
    assert.equal((await send(body)).status,400);
  }
  assert.equal((await send({...sample,text:'x'.repeat(951)})).status,413);
  assert.equal((await send({...sample,text:'Milk\n'.repeat(13)})).status,400);
  assert.equal((await send(sample,'read',{Origin:'https://elsewhere.invalid'})).status,403);
  for(const route of ['ask','speak','photo'])assert.equal((await send({...sample,id:'price',lang:'en'},route)).status,400);
  assert.equal(net.mock.callCount(),0);
  assert.equal(meter.length,0);
  assert.equal(listIssue('x'.repeat(950)),null);
  assert.equal(listIssue('Milk\n'.repeat(12)),null);
});

test('Over-limit or private speech is never silently truncated, forwarded or echoed',async t=>{
  const samples=[['','silence'],['a'.repeat(951),'too_large'],['दूध ९८७६५ ४३२१०','private'],['Tea\n'.repeat(13),'too_many']];
  let transcript;
  const {send,net}=fixture(t,async()=>Response.json({transcript}));
  for(const [text,error] of samples){
    transcript=text;
    const r=await send(clip,'listen');
    assert.equal(r.status,422);
    assert.deepEqual(await r.json(),{error});
  }
  assert.equal(net.mock.callCount(),samples.length);
});

test('Words, spoken quantities, native digits and compact pack labels stay separate',()=>{
  const Hindi=[row('दूध 500 ml',2),row('साबुन'),row('चाय पत्ती 250 g')];
  for (const text of [spoken,spoken.replace('पाँच सौ','500').replace('ढाई सौ','250'),spoken.replace('पाँच सौ','५००').replace('ढाई सौ','२५०'),
    spoken.replace('पाँच सौ मिलीलीटर','पांच सौ एम एल').replace('ढाई सौ','दो सौ पचास')]){
    assert.deepEqual(cleanList(ok(Hindi),text),{items:Hindi});
  }
  const verbal=[row('पाँच सौ मिलीलीटर दूध',2),row('साबुन'),row('ढाई सौ ग्राम चाय पत्ती')];
  assert.deepEqual(cleanList(ok(verbal),spoken),{items:verbal});
  const compact=[row('দুধ ৫০০ মিলি',2),row('চা ২৫০ গ্রাম')];
  assert.deepEqual(cleanList(ok(compact),'দুধ ৫০০মিলি × ২, চা ২৫০গ্রাম'),{items:compact});
  const milk=[row('Milk 1.5 L')];
  assert.deepEqual(cleanList(ok(milk),'Please bring Milk 1.5 L'),{items:milk});
  const counted=[row('soap',999)];
  assert.deepEqual(cleanList(ok(counted),'soap × 999'),{items:counted});
  const limit=[row('a'.repeat(80))];
  assert.deepEqual(cleanList(ok(limit),limit[0].name),{items:limit});
  const dozen=Array.from({length:12},()=>row('Soap'));
  assert.deepEqual(cleanList(ok(dozen),'Soap\n'.repeat(12)),{items:dozen});
});

test('Refuse invented items, extra or missing fields, unsupported counts, prices and lost sizes',()=>{
  for (const bad of [[row('Milk',500),...items.slice(1)],[row('Milk 500 ml',500),...items.slice(1)],
    [row('Milk 500 g'),...items.slice(1)],[row('Milk 500 ml',2),row('Soap',2),items[2]],
    [row('Milk'),...items.slice(1)], [...items,row('Soap')],[...items,row('Coffee')],[...items,row('')],
    [{...items[0],price:55},...items.slice(1)],[{...items[0],address:'Street 1'},...items.slice(1)],
    [row('Milk ₹100')],[row('Soap\na')],[row('<b>Milk</b>')],[row('a'.repeat(81))],
    [row('Soap',9999)],[row('Soap',2.5)],[row('Soap',0)],[row('Soap','2')],[row('Soap',true)],
    [{name:'Soap'}],[null],[]]){
    assert.equal(cleanList(ok(bad),source).error,'unreadable');
  }
  for (const bad of [null,{items},{status:'ok'}, {...ok(items),total:45}, {...ok(items),status:'unclear'}]){
    assert.equal(cleanList(bad,source).error,'unreadable');
  }
  assert.equal(cleanList(ok([row('Soap',45)]),'Soap ₹45').error,'unreadable');
  assert.equal(cleanList(ok([row('Soap 45')]),'Soap 45').error,'unreadable');
  assert.equal(cleanList(ok([row('Soap budget')]),'Soap budget').error,'unreadable');
  assert.equal(cleanList(ok([row('soap',1000)]),'soap × 1000').error,'unreadable');
  assert.equal(cleanList(ok([row('a'.repeat(81))]),'a'.repeat(81)).error,'unreadable');
  assert.equal(cleanList(ok(Array.from({length:13},()=>row('Soap'))),'Soap\n'.repeat(13)).error,'too_many');
});

test('An explicit multiplier stays on its own line, separate from prices and other pack sizes',()=>{
  for (const text of ['Milk 500 ml × 2 ₹68', '2 x Milk 500 ml', 'Milk 500 ml x2']){
    assert.deepEqual(cleanList(ok([items[0]]),text),{items:[items[0]]});
    assert.equal(cleanList(ok([row('Milk 500 ml')]),text).error,'unreadable');
  }
  assert.equal(cleanList(ok([row('Milk 250 g',2),row('Soap'),row('Tea 500 ml')]),source).error,'unreadable');
  assert.equal(cleanList(ok([row('Milk 500 ml'),row('Soap',2),row('Tea 250 g')]),source).error,'unreadable');
});

test('Truncated, private, over-limit and malformed model results never become partial drafts',async t=>{
  const cases=[
    [()=>completed(ok(items),'length'),'unreadable'],
    [()=>completed(ok(items),'content_filter'),'unreadable'],
    [()=>completed({status:'private',items:[]}), 'private'],
    [()=>completed({status:'too_many',items:[]}), 'too_many'],
    [()=>Response.json({choices:[{message:{content:'malformed'}}]}),'unreadable'],
    [()=>Response.json({choices:[]}), 'unreadable'],
    [()=>completed(ok([...items,row('Coffee')])), 'unreadable']
  ];
  let reply;
  const {send,net,meter}=fixture(t,async()=>reply());
  for(const [response,error] of cases){
    reply=response;
    const res=await send();
    assert.equal(res.status,422);
    assert.deepEqual(await res.json(),{error});
  }
  assert.equal(net.mock.callCount(),cases.length);
  assert.equal(meter.filter(m=>m.action==='done').length,cases.length);
});

test('A shared quota refusal covers both text and speech without contacting the provider',async t=>{
  const {send,net,meter}=fixture(t,async()=>{throw Error('unexpected call')},44);
  for(const [body,route] of [[sample,'read'],[clip,'listen']]){
    const res=await send(body,route);
    assert.equal(res.status,429);
    assert.equal(res.headers.get('Retry-After'),'44');
    assert.deepEqual(await res.json(),{error:'busy',retry:44});
  }
  assert.deepEqual(meter.map(m=>m.action),['text','voice']);
  assert.equal(net.mock.callCount(),0);
});

test('A provider cooldown is propagated once and no external error body is returned',async t=>{
  const {send,net,meter}=fixture(t,async()=>new Response('upstream detail',{status:429,headers:{'Retry-After':'91'}}));
  const res=await send();
  assert.equal(res.status,429);
  assert.equal(res.headers.get('Retry-After'),'91');
  assert.deepEqual(await res.json(),{error:'busy'});
  assert.equal(meter[1].cooldown,91);
  assert.equal(net.mock.callCount(),1);
});
