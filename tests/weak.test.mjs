// node --test tests/weak.test.mjs
// Exercise the actual worker script without a network, browser or credentials.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {runInNewContext} from 'node:vm';

const source=await readFile(new URL('../public/sw.js',import.meta.url),'utf8');
const origin='https://shop.example';
const image='/family/cover.jpg';

function worker({fail=[],stall}={}){
  const events={},saved=new Set(),actions=[],attempts=[],loads=[];
  const older='tolu-previous',other='unrelated',keys=new Set([older,other]);
  let deadline=0;
  class LocalRequest extends Request {
    constructor(path,options){super(new URL(path,origin),options);}
  }
  const cache={
    async addAll(paths){
      if(paths.some(path=>fail.includes(path))) throw Error('missing required file');
      for(const path of paths)saved.add(path);
    },
    async add(request){
      const url=new URL(request.url);
      assert.equal(request.method,'GET');
      assert.equal(url.origin,origin);
      assert.equal(url.search,'');
      attempts.push(url.pathname);
      if(fail.includes(url.pathname))throw Error('connection lost');
      if(stall===url.pathname){
        return new Promise((_,reject)=>request.signal.addEventListener('abort',()=>{
          actions.push('aborted');
          reject(Error('network timeout'));
        },{once:true}));
      }
      saved.add(url.pathname);
    },
    async match(path){return saved.has(path)?path:undefined;}
  };
  runInNewContext(source,{
    URL,Request:LocalRequest,AbortController,
    // Once all optional requests have started, simulate the timer firing.
    setTimeout(fn,ms){deadline=ms;queueMicrotask(fn);return 1;},
    clearTimeout(){},
    async fetch(request){loads.push(request.url);return 'network';},
    caches:{
      async open(key){keys.add(key);return cache;},
      async keys(){return [...keys];},
      async delete(key){return keys.delete(key);}
    },
    self:{
      location:{origin},
      addEventListener(name,callback){events[name]=callback;},
      async skipWaiting(){actions.push('installed');},
      clients:{async claim(){actions.push('claimed');}}
    }
  });
  function run(name){
    let done;
    events[name]({waitUntil(promise){done=promise;}});
    assert.ok(done);
    return done;
  }
  function get(path,method='GET'){
    let response;
    events.fetch({request:new LocalRequest(path,{method}),respondWith(promise){response=promise;}});
    return response;
  }
  return {run,get,saved,attempts,actions,loads,keys,older,other,deadline:()=>deadline};
}

test('one failed poster retains the tools, saved data, and other images',async()=>{
  const w=worker({fail:[image]});
  await w.run('install');
  assert.ok(w.attempts.includes(image));
  assert.ok(!w.saved.has(image));
  for(const path of ['/','/packs/','/bill/','/list/','/lib/check-example.js','/lib/audit.js',
    '/lib/optimizer.js','/lib/counter-questions.js','/lib/shelf-samples.js','/assets/cashier.json','/assets/share.jpg']){
    assert.ok(w.saved.has(path),path);
  }
  assert.ok(w.keys.has(w.older));
  await w.run('activate');
  assert.deepEqual(w.actions,['installed','claimed']);
  assert.ok(!w.keys.has(w.older));
  assert.ok(w.keys.has(w.other));
});

test('a stalled optional transfer cannot hold the worker indefinitely',async()=>{
  const w=worker({stall:image});
  await w.run('install');
  assert.ok(w.deadline()>0&&w.deadline()<5000);
  assert.deepEqual(w.actions,['aborted','installed']);
  assert.equal(await w.get('/packs/?lang=te'),'/packs/');
});

test('a missing calculator prevents promotion and leaves the working cache alone',async()=>{
  const w=worker({fail:['/lib/optimizer.js']});
  await assert.rejects(w.run('install'),/missing required/);
  assert.equal(w.saved.size,0);
  assert.ok(w.keys.has(w.older));
  assert.deepEqual(w.actions,[]);
  assert.deepEqual(w.attempts,[]);
});

test('only approved GETs read the cache, and query strings never enter it',async()=>{
  const w=worker({fail:[image]});
  await w.run('install');
  const before=[...w.saved];
  for(const path of before){
    assert.match(path,/^\/(?!\/)/);
    if(path==='/assets/voice/shopping-hi.mp3')continue; // Public, bundled example only.
    assert.doesNotMatch(path,/[?#]|^\/(?:api|mcp)(?:\/|$)|\.(?:mp3|mp4|wav)$/);
  }
  assert.equal(await w.get('/bill/?cart=1&lang=hi'),'/bill/');
  for(const path of ['/api/speak','/mcp','/private.jpg','/assets/voice/en.mp3','/assets/voice/offer-hi.mp3','/assets/launch.mp4','https://other.example/packs/']){
    assert.equal(w.get(path),undefined);
  }
  for(const method of ['POST','HEAD','DELETE'])assert.equal(w.get('/packs/',method),undefined);
  assert.deepEqual(w.loads,[]);
  assert.equal(await w.get(image),'network');
  assert.deepEqual(w.loads,[origin+image]);
  assert.deepEqual([...w.saved],before);
});
