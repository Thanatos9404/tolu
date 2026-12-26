// All fixtures run in memory. No real account, paid calls or network access.
import test from 'node:test';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { readFile } from 'node:fs/promises';
import worker, { plan, jpeg, wav } from '../src/worker.js';
import { Quota, dayOf, weights } from '../src/quota.js';
import { ServiceError, normalizeMoney, cleanDraft, sarvam } from '../src/sarvam.js';
import { pcmWav } from '../public/lib/media.js';

const origin='https://example.invalid';
const makeRequest=(path,body,attrs={})=>{
  const raw=JSON.stringify(body);
  return new Request(origin+path,{method:'POST',body:raw,headers:{
    'Content-Type':'application/json','Content-Length':String(Buffer.byteLength(raw)),
    Origin:origin,'Sec-Fetch-Site':'same-origin','X-Tolu':'1','cf-connecting-ip':'192.0.2.6',...attrs
  }});
};
const sample={kind:'packs',text:'Two 1 kg packs, 55 each.'};
function meter(){
  const db=new DatabaseSync(':memory:');
  let alarm=null,counter=0;
  const storage={
    sql:{exec(statement,...args){
      const query=db.prepare(statement);
      if(!statement.startsWith('SELECT'))return query.run(...args);
      const rows=query.all(...args);
      return {one:()=>{assert.equal(rows.length,1);return rows[0]},toArray:()=>rows};
    }},
    transactionSync(fn){
      db.exec('BEGIN');
      try {const r=fn();db.exec('COMMIT');return r;}
      catch(e){db.exec('ROLLBACK');throw e}
    },
    async getAlarm(){return alarm},
    async setAlarm(time){alarm=time}
  };
  const quota=new Quota({storage});
  const stub={fetch:(url,init)=>quota.fetch(new Request(url,init))};
  const env={SARVAM_API_KEY:'fixture',METER_SALT:'memory',ASSIST_UNTIL:'2099-01-01T00:00:00Z',
    PUBLIC_ORIGIN:origin,QUOTA:{idFromName:n=>n,get:()=>stub}};
  const promises=[];
  const ctx={waitUntil:p=>promises.push(p)};
  const time=()=>alarm;
  const post=(id,action,ticket,cooldown)=>stub.fetch('https://meter.invalid/',{method:'POST',body:JSON.stringify({id,action,ticket,cooldown})});
  const done=(id,ticket,cooldown=0)=>post(id,'done',ticket,cooldown);
  const reserve=async(id,action='text',finish=true)=>{
    const ticket=String(++counter);
    const r=await post(id,action,ticket);
    const {retry}=await r.json();
    if(!retry && finish && action!=='mcp')await done(id,ticket);
    return {retry,ticket};
  };
  return {db,storage,quota,reserve,done,time,env,ctx,settle:()=>Promise.all(promises)};
}

test('The local SQLite meter serializes concurrent reservations and frees only completed work',async()=>{
  const {reserve,db,done}=meter();
  const trials=await Promise.all(Array.from({length:6},()=>reserve('one','text',false)));
  assert.equal(trials.filter(x=>!x.retry).length,2);
  for(const client of ['two','three','four'])assert.equal((await reserve(client,'voice',false)).retry,0);
  assert.equal((await reserve('five','text',false)).retry,8);
  await done('one',trials[0].ticket);
  assert.equal((await reserve('five','text',false)).retry,0);
  assert.equal(db.prepare('SELECT COUNT(*) AS n FROM inflight').get().n,5);
  assert.equal(db.prepare("SELECT n FROM meter WHERE k='campaign'").get().n,3*weights.text+3*weights.voice);
  db.close();
});

test('Midnight IST rotates daily quotas and deletes expired client rows, retaining the global budget',async t=>{
  const {reserve,db,time,quota}=meter();
  let now=Date.parse('2026-12-26T18:28:15Z');
  t.mock.method(Date,'now',()=>now);
  for(let i=0;i<3;i++)assert.equal((await reserve('one','bill')).retry,0);
  assert.equal((await reserve('two','bill')).retry,45);
  now+=60000;
  assert.equal((await reserve('one','bill')).retry,0);
  assert.equal((await reserve('one','bill')).retry,45);
  assert.equal(time(),Date.parse('2026-12-26T18:30:01Z'));
  const oldDay=dayOf(now);
  now=time();await quota.alarm();
  assert.equal(dayOf(now),oldDay+1);
  const rows=db.prepare('SELECT * FROM meter').all();
  assert.equal(rows.length,1);assert.equal(rows[0].k,'campaign');assert.equal(rows[0].n,4*weights.bill);
  assert.equal((await reserve('rotated','bill')).retry,0);
  db.close();
});

test('An expired in-flight ticket frees capacity, a living cooldown stops paid calls only',async t=>{
  const {reserve,db,done}=meter();
  let now=Date.parse('2026-12-26T12:05:10Z');
  t.mock.method(Date,'now',()=>now);
  await reserve('a','text',false);await reserve('a','voice',false);
  now+=91000;
  const r=await reserve('a','shelf',false);assert.equal(r.retry,0);
  await done('a',r.ticket,120);
  assert.equal((await reserve('b')).retry,120);
  assert.equal((await reserve('b','mcp')).retry,0);
  now+=121000;
  assert.equal((await reserve('b')).retry,0);
  db.close();
});

test('A request over the per-minute cap does not consume a partial reservation',async t=>{
  let now=Date.parse('2026-12-26T12:00:15Z');
  t.mock.method(Date,'now',()=>now);
  const {reserve,db}=meter();
  for(const id of ['user1','user2']){
    for(let n=0;n<8;n++)assert.equal((await reserve(id)).retry,0);
    assert.equal((await reserve(id)).retry,45);
  }
  assert.equal((await reserve('user3')).retry,45);
  assert.equal(db.prepare("SELECT n FROM meter WHERE k='campaign'").get().n,16*weights.text);
  assert.equal(db.prepare("SELECT COUNT(*) AS n FROM meter WHERE k LIKE '%user3%'").get().n,0);
  now+=60000;
  assert.equal((await reserve('user3')).retry,0);
  db.close();
});

test('User, day and whole-demo ceilings remain independent of free MCP work',async t=>{
  let now=Date.parse('2026-12-26T06:00:10Z');
  t.mock.method(Date,'now',()=>now);
  const {reserve,db}=meter();
  for(let i=0;i<48;i++){
    if(i%8===0)now+=60000;
    assert.equal((await reserve('one')).retry,0);
  }
  now+=60000;
  assert.ok((await reserve('one')).retry>30000);
  const day=dayOf(now);
  db.prepare("UPDATE meter SET n=10500 WHERE k=?").run('units#'+day);
  assert.ok((await reserve('other')).retry>30000);
  now+=86400000;
  db.prepare("UPDATE meter SET n=49995 WHERE k='campaign'").run();
  assert.equal((await reserve('new-day')).retry,86400);
  assert.equal((await reserve('new-day','mcp')).retry,0);
  db.close();
});

test('Unavailable configuration, disabled assistance, and wrong origins fail closed before spending',async t=>{
  const {env,ctx,db}=meter();
  const network=t.mock.method(globalThis,'fetch',async()=>{throw Error('unexpected network')});
  const send=(body,attrs={},config=env)=>worker.fetch(makeRequest('/api/read',body,attrs),config,ctx);
  for(const conf of [{SARVAM_API_KEY:null},{QUOTA:null},{METER_SALT:''},{ASSIST_UNTIL:'2020-01-01'},{ASSIST_UNTIL:'invalid'}]){
    const res=await send(sample,{},{...env,...conf});assert.equal(res.status,503);
  }
  for(const attrs of [{Origin:'https://other.invalid'},{'Sec-Fetch-Site':'cross-site'},{'X-Tolu':'0'}])
    assert.equal((await send(sample,attrs)).status,403);
  assert.equal((await send(sample,{'Content-Type':'text/plain'})).status,415);
  assert.equal((await send(sample,{'Content-Encoding':'gzip'})).status,413);
  assert.equal((await send({kind:'packs',text:'x'.repeat(6001)})).status,413);
  assert.equal((await send({kind:'bill',text:''})).status,400);
  assert.equal((await send({kind:'bill',text:'x'.repeat(951)})).status,400);
  assert.equal(network.mock.callCount(),0);assert.equal(db.prepare('SELECT COUNT(*) AS n FROM meter').get().n,0);
  db.close();
});

test('Only a fixed question is translated, only approved amounts can be spoken',async t=>{
  const {env,ctx,db,settle}=meter();
  const network=t.mock.method(globalThis,'fetch',async (url,init)=>{
    assert.equal(url,'https://api.sarvam.ai/translate');
    assert.equal(init.redirect,'manual');
    const body=JSON.parse(init.body);assert.equal(body.model,'mayura:v1');
    assert.equal(body.input,'Could you please confirm the price of each pack before I pay?');
    assert.ok(!JSON.stringify(body).includes('unrelated'));
    return Response.json({translated_text:'क्या आप दाम जाँच सकते हैं?'});
  });
  const res=await worker.fetch(makeRequest('/api/ask',{id:'price',lang:'hi',text:'unrelated'}),env,ctx);
  await settle();assert.equal(res.status,200);assert.equal(res.headers.get('cache-control'),'no-store');
  assert.deepEqual(await res.json(),{translation:'क्या आप दाम जाँच सकते हैं?'});
  assert.equal(network.mock.callCount(),1);
  assert.equal(db.prepare('SELECT COUNT(*) AS n FROM inflight').get().n,0);
  const stored=JSON.stringify(db.prepare('SELECT * FROM meter').all());
  for(const raw of ['192.0.2.6','unrelated','दाम','fixture'])assert.ok(!stored.includes(raw));
  assert.throws(()=>plan('ask',{id:'nonexistent',lang:'hi'}),ServiceError);
  assert.throws(()=>plan('speak',{lang:'en',kind:'bill',calculated:-1}),ServiceError);
  const p=plan('speak',{lang:'en',kind:'bill',calculated:50050,total:50050,text:'unrelated'});
  assert.match(p.text,/500\.5/);assert.doesNotMatch(p.text,/unrelated/);
  db.close();
});

test('Back pressure is honored, no automatic retries, provider details never reach a shopper',async t=>{
  const {env,ctx,db}=meter();
  const network=t.mock.method(globalThis,'fetch',async()=>new Response('private upstream message',{status:429,headers:{'Retry-After':'99'}}));
  const send=()=>worker.fetch(makeRequest('/api/ask',{id:'price',lang:'hi'}),env,ctx);
  const r=await send();assert.equal(r.status,429);assert.equal(r.headers.get('retry-after'),'99');
  assert.deepEqual(await r.json(),{error:'busy'});
  const next=await send();assert.equal(next.status,429);assert.ok(+next.headers.get('retry-after')>=98);
  assert.equal(network.mock.callCount(),1);
  db.close();
});

test('Offline media checks accept canonical sample audio and one small JPEG only',async()=>{
  const audio=pcmWav(new Float32Array(16000),16000);
  assert.equal(wav(audio),audio);assert.throws(()=>wav(audio.slice(0,-1)),ServiceError);
  assert.throws(()=>wav(new Uint8Array(640046)),ServiceError);
  const shelf=new Uint8Array(await readFile(new URL('../public/assets/shelf.jpg',import.meta.url)));
  assert.equal(jpeg(shelf),shelf);
  assert.throws(()=>jpeg(new Uint8Array(512)),ServiceError);
  assert.throws(()=>jpeg(shelf.slice(0,-3)),ServiceError);
  assert.throws(()=>plan('photo',{kind:'packs',data:''}),ServiceError);
});

test('Rupees plus paise retain their precision across scripts, with a quantity kept separate',()=>{
  const phrases=['501 रुपये 50 पैसे','५०१ रुपये और ५० पैसे','501 rupees and 50 paise',
    '৫০১ টাকা ৫০ পয়সা','૫૦૧ રૂપિયા ૫૦ પૈસા','੫੦੧ ਰੁਪਏ ੫੦ ਪੈਸੇ','೫೦೧ ರೂಪಾಯಿ ೫೦ ಪೈಸೆ',
    '൫൦൧ രൂപ ൫൦ പൈസ','௫௦௧ ரூபாய் ௫௦ பைசா','౫౦౧ రూపాయలు ౫౦ పైసలు',
    '୫୦୧ ଟଙ୍କା ୫୦ ପଇସା','۵۰۱ روپے ۵۰ پیسے'];
  for(const s of phrases)assert.equal(normalizeMoney(s),'₹501.50',s);
  assert.equal(normalizeMoney('₹27 रुपये 5 पैसे'),'₹27.05');
  assert.equal(normalizeMoney('10 rupees 50 pieces'),'10 rupees 50 pieces');
  assert.equal(normalizeMoney('10 rupees 500 paise'),'10 rupees 500 paise');
  assert.equal(normalizeMoney('5 kg ₹501.50'),'5 kg ₹501.50');
  const draft=cleanDraft('packs',{name:'Atta',unit:'g',offers:[{size:10000,price:501.50}]});
  assert.equal(draft.offers[0].price,50150);
});

test('No provider redirects are followed',async t=>{
  const network=t.mock.method(globalThis,'fetch',async(_,opts)=>{
    assert.equal(opts.redirect,'manual');return Response.redirect('https://other.invalid/',302);
  });
  await assert.rejects(()=>sarvam('fixture','/translate',{}),{status:503});
  assert.equal(network.mock.callCount(),1);
});
