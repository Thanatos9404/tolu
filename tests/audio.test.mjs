import test from 'node:test';
import {strict as assert} from 'node:assert';
import {pcmWav,toWav} from '../public/lib/media.js';
import {wav} from '../src/worker.js';
import {transcribe,ServiceError} from '../src/sarvam.js';

// The old converter silently dropped the last half-second of this clip.
test('A last-word correction at 20.5 seconds cannot become a silent 20-second upload',()=>{
  for (const rate of [8000,16000,44100,48000]){
    const long=new Float32Array(rate*20.5);
    long.fill(.5,rate*20);
    assert.throws(()=>pcmWav(long,rate),/length/);
    assert.throws(()=>pcmWav(long.subarray(0,rate*20+1),rate),/length/);
    assert.throws(()=>pcmWav(long.subarray(0,rate-1),rate),/audio/);
    for(const seconds of [1,20]){
      const input=new Float32Array(seconds*rate);input.fill(.5,rate*(seconds-.25));
      const bytes=pcmWav(input,rate);
      assert.equal(bytes.length,44+seconds*32000);
      assert.equal(wav(bytes),bytes);
      assert.ok(new DataView(bytes.buffer).getInt16(bytes.length-2,true)>15000);
    }
  }
});
test('Server and converter both accept 1 to 20 seconds inclusive',()=>{
  const correct=pcmWav(new Float32Array(16000),16000);
  const short=correct.slice(0,-2);
  const view=new DataView(short.buffer);
  view.setUint32(4,short.length-8,true);view.setUint32(40,short.length-44,true);
  assert.throws(()=>wav(short),ServiceError);
  assert.throws(()=>wav(new Uint8Array(640046)),ServiceError);
  assert.throws(()=>pcmWav(new Float32Array(16000),0),/audio/);
});
test('Speech in the right channel survives the mono preview',async()=>{
  const native=globalThis.OfflineAudioContext;
  try{
    globalThis.OfflineAudioContext=class {
      async decodeAudioData(){
        return {numberOfChannels:2,duration:1,sampleRate:16000,length:16000,
          getChannelData:c=>new Float32Array(16000).fill(c===1 ? 0.65 : 0)};
      }
    };
    const bytes=await toWav(new Blob(['stereo']));
    assert.equal(wav(bytes),bytes);
    assert.ok(new DataView(bytes.buffer).getInt16(46,true)>10000);
    await assert.rejects(()=>toWav(new Blob()),/audio/);
    await assert.rejects(()=>toWav(new Blob([new Uint8Array(5000001)])),/audio/);
  }finally{
    if(native)globalThis.OfflineAudioContext=native;else delete globalThis.OfflineAudioContext;
  }
});
test('Receipt and pack voice imports never silently clip an overlong transcript',async t=>{
  let output;
  t.mock.method(globalThis,'fetch',async()=>Response.json({transcript:output,text:output}));
  for(const kind of ['bill','packs']){
    const run=()=>transcribe('synthetic',kind,new Uint8Array(1),'hi');
    output='a'.repeat(950);
    assert.equal(await run(),output);
    output+='2';
    await assert.rejects(run,/too_many/);
  }
});
