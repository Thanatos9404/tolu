import { builtInNote, fixedQuestion, questionChoices, showQuestion } from './counter-questions.js';
import { deviceVoice, recordingLabel } from './check-example.js';
import { readout, offlineNotice, packSpeechRequest } from './readout.js';
import { words as billWords } from '../bill/words.js';
import { helpWords } from './help-words.js';
import { amountWords } from '../bill/amount-words.js';
import { replayWords } from '../bill/replay-words.js';
import { keyFor } from './audit.js';
import { reviewOf } from './review.js';
import { questions } from './questions.js';
import { getLang, allLanguages, langTag } from './language.js';
import { cropImage, photo, toWav, toBase64 } from './media.js';
if('serviceWorker' in navigator)navigator.serviceWorker.register('/sw.js').catch(()=>{});

const labelsByIndex=['photo','speak','paste','accept','readPrices','readBill','review','ask','listen','stop','sample'];
const words=()=>helpWords(getLang());
const tr=i=>words()[labelsByIndex[i]];
const sizeLabel=(n,unit,t)=>{
  const known=['g','ml','pcs'].includes(unit);
  if(!n || !known)return (n??'?')+' '+(known?t[unit]:'?');
  if(n>=1000 && unit!=='pcs')return (n/1000)+' '+(unit==='g'?t.kg:t.L);
  return n+' '+t[unit];
};
const paths=[
 'M4 6h3l1.7-2h6.6L17 6h3a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2ZM16 13a4 4 0 1 1-8 0 4 4 0 1 1 8 0Z',
 'M9 5a3 3 0 0 1 6 0v7a3 3 0 0 1-6 0ZM5 11v1a7 7 0 0 0 14 0v-1M12 19v3M9 22h6',
 'M9 5H6a2 2 0 0 0-2 2v13a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7a2 2 0 0 0-2-2h-3M9 3h6v4H9ZM8 12h8M8 16h6',
 'M5 5l14 14M19 5 5 19'
];
const el=(tag,cls='',txt='')=>{const n=document.createElement(tag);if(cls)n.className=cls;n.textContent=txt;return n;};
function icon(i){
  const ns='http://www.w3.org/2000/svg',s=document.createElementNS(ns,'svg'),p=document.createElementNS(ns,'path');
  s.setAttribute('viewBox','0 0 24 24');s.setAttribute('aria-hidden','true');p.setAttribute('d',paths[i]);s.append(p);return s;
}
function button(text,click,style='') {
  const b=el('button',style,text);b.type='button';b.addEventListener('click',click);return b;
}
const row=(...items)=>{const r=el('div','tolu-row');r.append(...items);return r;};
function picker(value,isAuto=false){
  const select=el('select');
  if(isAuto)select.add(new Option(words().auto,'auto'));
  for(const [code,name] of Object.entries(allLanguages)){
    const option=new Option(name,code);
    option.lang=langTag(code);option.dir='auto';select.add(option);
  }
  select.value=value;return select;
}
function friendly(err) {
  const t=words();
  if(err?.message==='clipSize')return t.clipSize;
  return t['err_'+err?.message]||t['err_'+err?.name]||t.err_unavailable;
}
async function api(name,body,signal){
  if(navigator.onLine===false)throw new Error('offline');
  const r=await fetch('/api/'+name,{method:'POST',signal,headers:{'Content-Type':'application/json','X-Tolu':'1'},body:JSON.stringify(body),cache:'no-store'});
  const data=await r.json();
  if(!r.ok)throw new Error(data.error||'unavailable');
  return data;
}
const rs=n=>n==null?'?':'₹'+(n/100).toLocaleString('en-IN',{
  minimumFractionDigits:n%100===0?0:2,maximumFractionDigits:2
});
let count=0;
export function mountAssist(host,{kind,onResult,onManual,notes,book}) {
  const packs=kind==='packs', shopping=kind==='list';
  const labelFor=i=>shopping?(i===2?notes.words().paste:notes.words().speak):tr(i);
  const actions=el('div','tolu-actions'),dialog=el('dialog','tolu-dialog');
  const header=el('div','tolu-head'),title=el('h2'),close=button('',()=>dialog.close(),'tolu-close');
  close.append(icon(3));title.id='tolu-assist-'+(++count);title.tabIndex=-1;
  header.append(title,close);dialog.setAttribute('aria-labelledby',title.id);
  const pane=el('div','tolu-pane'),message=el('p','tolu-message'),notice=el('p','tolu-disclosure');
  message.setAttribute('role','status');message.setAttribute('aria-atomic','true');
  notice.id=title.id+'-privacy';dialog.setAttribute('aria-describedby',notice.id);
  const replay=el('div','tolu-clip');
  replay.hidden=true;
  dialog.append(header,replay,pane,message,notice);document.body.append(dialog);host.replaceChildren(actions);
  let state,recorder,stream,timer,cutoff,clipUrl;
  function discardClip(){
    const audio=replay.querySelector('audio');
    if(audio){audio.pause();audio.removeAttribute('src');audio.load();}
    if(clipUrl){URL.revokeObjectURL(clipUrl);clipUrl=null;}
    replay.hidden=true;replay.replaceChildren();replay.classList.remove('saved-example');
  }
  function show(msg='',error=false){message.textContent=msg;message.classList.toggle('bad',error);}
  // Replacing a focused control would otherwise strand keyboard focus on the
  // page body. Announce the new step and keep the close button one Tab away.
  function focusStep(){
    if(!dialog.open)return;
    dialog.scrollTop=0;
    title.focus({preventScroll:true});
  }
  function release(){
    clearInterval(timer);clearTimeout(cutoff);if(recorder?.state==='recording'){recorder.onstop=null;recorder.stop()}
    stream?.getTracks().forEach(t=>t.stop());stream=null;
    discardClip();
    title.removeAttribute('aria-describedby');
    state?.abort();state=null;pane.replaceChildren();show();
  }
  dialog.addEventListener('close',()=>{if(!dialog.open)release();});
  dialog.addEventListener('click',e=>{if(e.target!==dialog)return;const b=dialog.getBoundingClientRect();if(e.clientX<b.left||e.clientX>b.right||e.clientY<b.top||e.clientY>b.bottom)dialog.close()});
  async function process(task,loading=words().working) {
    const token=state;
    if(!token||pane.inert)return;
    const previous=pane.firstElementChild,focus=document.activeElement;
    replay.querySelector('audio')?.pause();
    pane.inert=true;show(loading);pane.setAttribute('aria-busy','true');
    try{await task(token.signal);if(token===state)show();}
    catch(e){if(token===state)show(shopping?notes.error(e)||friendly(e):friendly(e),true);}
    finally{
      if(token===state&&dialog.open){
        pane.inert=false;pane.removeAttribute('aria-busy');
        if(previous!==pane.firstElementChild)focusStep();
        else if(pane.contains(focus))focus.focus({preventScroll:true});
      }
    }
  }
  function openBook(code,back){
    if(!book || !packs)return;
    book.entry({pane,heading:title,code,dialog,focusStep,show,process,button,el,row,picker,api,preview,t:words(),back});
  }
  function audioPlayer(blob,label){
    discardClip();
    const player=el('audio');
    player.controls=true;player.preload='metadata';
    player.controlsList?.add('nodownload','noremoteplayback');
    player.disableRemotePlayback=true;
    player.setAttribute('aria-label',label);
    player.src=clipUrl=URL.createObjectURL(blob);
    replay.append(el('span','',label),player);replay.hidden=false;
    return player;
  }
  async function savedClip(){
    const token=state,copy=notes.clip();
    // The bundled note is a public, pre-recorded example. It never enters
    // the live transcription path, even with a network connection.
    notes.example({pane,title,dialog,focusStep,show,button,el,row,onResult});
    replay.hidden=false;replay.replaceChildren(el('span','',copy.saved));
    replay.classList.add('saved-example');
    const unavailable=()=>{
      if(token!==state)return;
      discardClip();
      replay.replaceChildren(el('span','',copy.saved),el('p','',copy.noClip));
      replay.classList.add('saved-example');replay.hidden=false;
    };
    try{
      const response=await fetch('/assets/voice/shopping-hi.mp3',{signal:token.signal});
      if(!response.ok)throw new Error('audio');
      const blob=await response.blob();
      if(token!==state||!dialog.open)return;
      const audio=audioPlayer(blob,copy.saved);
      replay.classList.add('saved-example');
      audio.addEventListener('error',unavailable,{once:true});
    }catch{unavailable();}
  }
  function open(i,code){
    const saved=i===3&&book&&packs;
    const savedNote=i===4&&shopping;
    if(navigator.onLine===false&&!saved&&!savedNote&&!(shopping&&i===2)){labels();return;}
    release();state=new AbortController();pane.inert=false;pane.removeAttribute('aria-busy');
    title.textContent=saved?book.title():labelFor(i);
    const t=words();close.setAttribute('aria-label',t.close);
    notice.textContent=savedNote?'':t.disclosure+' ';
    const a=el('a','',t.privacy);a.href='/privacy/';a.target='_blank';a.rel='noopener';notice.append(a);
    if(savedNote){dialog.showModal();savedClip();focusStep();return;}
    if(saved){dialog.showModal();openBook(code);return;}
    if(i===0)picture();else if(i===1)voice();else textEntry();
    dialog.showModal();focusStep();
  }
  function labels(){
    if(!shopping&&navigator.onLine===false){
      const local=el('p','tolu-local',words().err_unavailable);
      local.setAttribute('role','status');
      actions.replaceChildren(local);
      if(book&&packs){
        const replay=button(book.title(),()=>open(3,getLang()),'tolu-replay');
        replay.setAttribute('aria-haspopup','dialog');
        actions.append(replay);
      }
      return;
    }
    const menu=shopping?(navigator.onLine===false?[2]:[2,1]):[0,1,2];
    actions.replaceChildren(...menu.map(i=>{
      const b=button(labelFor(i),()=>open(i));
      b.prepend(icon(i));b.setAttribute('aria-haspopup','dialog');return b;
    }));
    if(shopping){
      const saved=button(notes.clip().tryClip,()=>open(4),'tolu-saved-clip');
      saved.setAttribute('aria-haspopup','dialog');
      actions.append(saved);
    }
  }
  labels();document.addEventListener('tolu:language',labels);
  window.addEventListener('pagehide',()=>{
    if(dialog.open)dialog.close();
    release();
  });
  window.addEventListener('online',()=>{
    labels();
    if(dialog.open&&message.textContent===words().err_unavailable)show();
    pane.querySelectorAll('[data-online]').forEach(n=>n.hidden=false);
  });
  window.addEventListener('offline',()=>{
    labels();
    pane.querySelectorAll('[data-online]').forEach(n=>n.hidden=true);
    if(dialog.open&&!replay.classList.contains('saved-example')&&!pane.querySelector('.shelf-note,.saved-source,.tolu-preview')&&(!shopping||!pane.querySelector('textarea,.note-rows')))show(words().err_unavailable,true);
  });
  window.addEventListener('pageshow',e=>{if(e.persisted)labels();});

  // Only the control that provided the data sets its origin. Keep it in
  // the current edit or retry closure, never in an API request or reply.
  function textEntry(transcript='',fromSpeech=false,origin){
    if(shopping)return notes.entry({pane,title,dialog,transcript,fromSpeech,origin,focusStep,show,process,
      button,el,row,api,common:words(),onResult});
    const t=words(),example=packs?t.packExample:t.billExample;
    pane.replaceChildren();title.textContent=fromSpeech?t.heard:tr(2);
    const area=el('textarea'),label=el('label','',fromSpeech?t.editSpeech:packs?t.packHint:t.billHint);
    area.maxLength=950;area.placeholder=example;area.dir='auto';area.value=transcript;area.rows=5;
    label.append(area);
    area.oninput=()=>{if(origin)origin='edited';};
    const sample=button(tr(10),()=>{area.value=example;origin='sample';show();area.focus();},'tolu-sample');
    const submit=button(tr(packs?4:5),()=>{
      if(!area.value.trim()){area.focus();show(t.emptyText,true);return;}
      process(async signal=>{
        const result=await api('read',{kind,text:area.value.trim()},signal);
        if(!signal.aborted)preview(result,null,()=>textEntry(area.value,fromSpeech,origin),area.value,null,origin);
      },t.reading);
    },'tolu-primary');
    pane.append(label,fromSpeech?submit:row(sample,submit));
    if(packs&&book&&!fromSpeech){
      const other=button(book.title(),()=>openBook(getLang(),()=>textEntry(area.value,fromSpeech,origin)),'shelf-open');
      pane.append(other);
    }
    if(!pane.inert)focusStep();
  }
  function preview({draft,terms},canvas,back,originalText='',savedCode,origin){
    const t=words();pane.replaceChildren();title.textContent=savedCode?book.badge():t.draft;
    if(savedCode)pane.append(el('p','saved-source',book.hint()));
    else if(origin)title.textContent+=' · '+billWords(getLang()).sample;
    const reason=packs?reviewOf(draft,terms,!!canvas):null;
    const q=questions[getLang()]||questions.en;
    const prompt=el('p',reason?'tolu-message bad tolu-check':'',reason?q[reason]:tr(6));
    if(reason){
      prompt.dataset.reason=reason;
      prompt.id=title.id+'-question';
      title.setAttribute('aria-describedby',prompt.id);
    }
    pane.append(prompt);
    if(originalText){
      const note=el('details','tolu-original'),copy=el('p','',originalText);
      copy.dir='auto';
      if(savedCode)copy.lang=book.tag(savedCode);
      note.append(el('summary','',t.original),copy);
      note.open=!!savedCode||!!draft.checkSizes||!!reason||!!draft.advisory;
      pane.append(note);
    }
    if(canvas){
      canvas.setAttribute('role','img');canvas.setAttribute('aria-label',packs?t.packPhoto:t.billPhoto);
      pane.append(canvas);
    }
    if(reason){
      // No automatic transfer from an uncertain draft. Only the original
      // note can be kept for reference, in this document, never in storage.
      const revise=button(canvas?t.back:q.revise,()=>{
        title.removeAttribute('aria-describedby');
        back();
        pane.querySelector('textarea')?.focus();
      },'tolu-primary');
      const enter=button(q.manual,()=>{
        dialog.close();
        onManual({reason,originalText,origin:savedCode?'sample':origin});
      });
      pane.append(row(enter,revise));
      return;
    }
    if(draft.checkSizes)pane.append(el('p','tolu-message bad',t.sizeWarning));
    else if(draft.advisory)pane.append(el('p','tolu-message tolu-reminder',draft.advisory==='amount'?t.caution:t.mixed));
    const list=el('div','tolu-preview');
    list.setAttribute('role','region');list.setAttribute('aria-label',t.draft);list.tabIndex=0;
    if(packs){
      const head=el('p','tolu-measures'),name=el('bdi','',draft.name||'');
      if(savedCode)name.lang=book.tag(savedCode);
      if(draft.name)head.append(name,' · ');
      head.append(draft.need&&draft.unit?sizeLabel(draft.need,draft.unit,t):t.setAmount);
      if(draft.budget!=null)head.append(' · '+t.budget+' '+rs(draft.budget));
      pane.append(head);
    }
    const pricing=amountWords[getLang()]||amountWords.en;
    const entries=packs?draft.offers:draft.items;
    const seenLabels=new Set();let repeated=false;
    if(canvas&&draft.boxes?.some(Boolean))pane.append(el('p','',t.highlight));
    const original=canvas?.getContext('2d').getImageData(0,0,canvas.width,canvas.height);
    entries.forEach((item,i)=>{
      const name=packs?sizeLabel(item.size,draft.unit,t):(item.name||t.item)+' × '+(item.qty??'?');
      const box=draft.boxes?.[i];
      const key=packs?'':keyFor(item.name);
      const line=canvas&&box?button('',()=>{
        const p=canvas.getContext('2d');p.putImageData(original,0,0);
        const y=box[0]*canvas.height,h=(box[1]-box[0])*canvas.height;
        p.fillStyle='rgba(245,187,20,.36)';p.fillRect(0,y-4,canvas.width,h+8);
        list.querySelectorAll('button').forEach(b=>b.setAttribute('aria-pressed',String(b===line)));
      }):el('p');
      if(canvas&&box)line.setAttribute('aria-pressed','false');
      if(draft.checkSizes?.rows?.includes(i))line.classList.add('tolu-missing');
      if(key&&seenLabels.has(key)){line.classList.add('tolu-missing');repeated=true;}
      if(key)seenLabels.add(key);
      const label=el('span','',name+'  ');label.dir='auto';
      const amount=rs(item.price);
      const numbers=packs?amount:t.each.replace('{price}',amount);
      if(!packs && ['line','review'].includes(item.basis)){
        line.classList.add('tolu-basis');
        const totals=el('span','',(item.basis==='review'?numbers+' · ':'')+replayWords[getLang()].totalLine+' '+rs(item.lineAmount));
        if(item.basis==='review') {
          line.classList.add('tolu-missing');
          totals.append(el('small','',pricing.basis));
        }
        line.append(label,totals);
      } else line.append(label,el('span','',numbers));
      list.append(line);
    });
    pane.append(list);
    if(!packs){
      if(repeated)pane.append(el('p','tolu-message tolu-reminder',replayWords[getLang()].duplicate));
      const round=draft.roundOff?' · '+pricing.round.replace(/,?\s*₹$/u,'')+' '+(draft.roundOff<0?'−':'+')+rs(Math.abs(draft.roundOff)):'';
      pane.append(el('p','',t.printed+' '+rs(draft.total)+' · '+t.fees+' '+rs(draft.fees)+' · '+t.discount+' '+rs(draft.discount)+round));
    }
    pane.append(row(button(t.back,back),button(tr(3),()=>{dialog.close();onResult(draft,terms,savedCode,origin);},'tolu-primary')));
    dialog.scrollTop=0;
  }
  function picture(){
    const t=words();show();title.textContent=t.photo;
    const choose=el('input');choose.type='file';choose.accept='image/jpeg,image/png,image/webp,image/heic,image/heif';
    const load=async (file,signal,cropValues=[0,0],origin)=>{
      const image=await photo(file);
      if(signal.aborted)return;
      title.textContent=t.photo;
      pane.replaceChildren();const previewImage=el('canvas');
      const crop=el('div','tolu-crop');
      previewImage.setAttribute('role','img');previewImage.setAttribute('aria-label',t.trim);
      const sliders=[t.top,t.bottom].map((name,i)=>{
        const label=el('label','',name),slider=el('input');slider.type='range';slider.min=0;slider.max=48;slider.value=cropValues[i];
        slider.addEventListener('input',draw);label.append(slider);crop.append(label);return slider;
      });
      function draw(){
        const [top,bottom]=sliders.map(s=>{
          s.setAttribute('aria-valuetext',s.value+'%');
          return Number(s.value);
        });
        previewImage.width=image.width;previewImage.height=image.height;
        const p=previewImage.getContext('2d');p.drawImage(image,0,0);p.fillStyle='#172821dc';
        p.fillRect(0,0,image.width,image.height*top/100);
        p.fillRect(0,image.height*(1-bottom/100),image.width,image.height*bottom/100);
      }
      draw();
      const send=button(tr(packs?4:5),()=>process(async signal=>{
        const cuts=sliders.map(s=>Number(s.value));
        const data=cropImage(image,...cuts);
        const result=await api('photo',{data,kind},signal);
        if(signal.aborted)return;
        const c=el('canvas'), pic=new Image();pic.src='data:image/jpeg;base64,'+data;await pic.decode();
        if(signal.aborted)return;
        c.width=pic.width;c.height=pic.height;c.getContext('2d').drawImage(pic,0,0);
        preview(result,c,()=>process(next=>load(file,next,cuts,origin)),'',null,origin);
      },packs?t.scanShelf:t.scanBill),'tolu-primary');
      pane.append(el('p','',t.trim),previewImage,crop,row(button(t.change,picture),send));
    };
    const sample=button(tr(10),()=>process(async signal=>{
      const r=await fetch('/assets/'+(packs?'shelf':'bill')+'.jpg',{signal});
      await load(await r.blob(),signal,[0,0],'sample');
    }),'tolu-sample');
    choose.onchange=()=>{if(choose.files[0])process(signal=>load(choose.files[0],signal));};
    pane.replaceChildren(el('p','',packs?t.packPhoto:t.billPhoto),choose,button(t.take,()=>choose.click(),'tolu-primary'),sample);focusStep();
  }
  function voice(){
    const t=words();show();
    discardClip();
    const which=picker('auto',true),label=el('label','',t.speechLang);label.append(which);
    const file=el('input');file.type='file';file.accept='audio/*';
    const record=button(t.record,start,'tolu-primary'),pick=button(t.audio,()=>file.click());
    const sample=button(packs||shopping?t.noteDemo:t.billDemo,()=>process(async signal=>{
      const r=await fetch('/assets/voice/'+(shopping?'shopping-hi':packs?'offer-hi':'receipt-en')+'.mp3',{signal});
      const blob=await r.blob();if(signal.aborted)return;
      which.value=packs||shopping?'hi':'en';await review(blob,signal,'sample');
    }),'tolu-sample');
    file.onchange=()=>{
      const blob=file.files[0];file.value='';
      if(blob)process(signal=>review(blob,signal));
    };
    async function review(blob,signal,origin){
      if(signal.aborted)return;
      if(blob.size>5000000)throw new Error('clipSize');
      // Review and send the same mono WAV. An unsupported clip cannot be sent.
      const audio=await toWav(blob);
      if(signal.aborted||!dialog.open)return;
      audioPlayer(new Blob([audio],{type:'audio/wav'}),recordingLabel[getLang()]);
      const send=button(t.transcribe,()=>process(async signal=>{
        const result=await api('listen',{kind,data:toBase64(audio),lang:which.value},signal);
        if(!signal.aborted)textEntry(result.transcript,true,origin);
      },t.listening),'tolu-primary');
      pane.replaceChildren(label,row(button(t.again,voice),send));
    }
    async function start(){
      if(recorder?.state==='recording'){record.disabled=true;recorder.stop();return;}
      const token=state;
      record.disabled=true;
      try{
        if(!navigator.mediaDevices?.getUserMedia||!window.MediaRecorder)throw new Error('mic');
        const incoming=await navigator.mediaDevices.getUserMedia({audio:true});
        if(state!==token){incoming.getTracks().forEach(t=>t.stop());return;}
        stream=incoming;
        recorder=new MediaRecorder(stream);const chunks=[],active=recorder;
        active.ondataavailable=e=>{if(e.data?.size)chunks.push(e.data);};
        active.onstop=()=>{
          incoming.getTracks().forEach(t=>t.stop());
          if(state!==token||recorder!==active||!dialog.open)return;
          clearInterval(timer);clearTimeout(cutoff);
          recorder=null;stream=null;record.disabled=false;
          pick.hidden=sample.hidden=false;
          record.textContent=t.record;record.classList.remove('tolu-recording');
          process(signal=>review(new Blob(chunks,{type:active.mimeType}),signal));
        };
        recorder.start();pick.hidden=sample.hidden=true;show();
        let left=20;
        const tick=()=>{record.textContent=t.stop+' · '+t.seconds.replace('{n}',left);};
        record.classList.add('tolu-recording');tick();
        timer=setInterval(()=>{left=Math.max(1,left-1);tick();},1000);
        // Allow room for the encoder's last frame. Delayed timers still pass
        // through the same duration check, so no final word is silently lost.
        cutoff=setTimeout(()=>{
          if(token===state&&active.state==='recording'){record.disabled=true;active.stop();}
        },19750);
      }catch(e){if(state===token){stream?.getTracks().forEach(t=>t.stop());show(friendly(e),true);}}
      finally{
        record.disabled=false;
        if(state===token&&recorder?.state==='recording')record.focus({preventScroll:true});
      }
    }
    pane.replaceChildren(el('p','',(shopping?notes.words().private:packs?t.packHint:t.billHint)+' '+t.replay),label,row(record,pick),file,sample);focusStep();
  }
  return code=>{if(book&&book.has(code))open(3,code);};
}


function addShopkeeper(host,id) {
  if(!host)return;
  if(!id){host.replaceChildren();delete host.dataset.current;return;}
  const tag=id+getLang();if(host.dataset.current===tag)return;host.dataset.current=tag;
  const details=el('details','tolu-help'),summary=el('summary','',tr(7));
  const local=getLang(),t=helpWords(local);
  const select=el('select'),label=el('label','',t.show);
  questionChoices(select);select.value=local;
  const q=el('div','tolu-question'),source=el('p'),out=el('p');
  out.setAttribute('role','status');out.setAttribute('aria-atomic','true');
  const choices=el('select');
  for(const code of id==='extra'||id==='math'?['extra','math']:['price','offer'])choices.add(new Option(t[code],code));
  choices.value=id;choices.setAttribute('aria-label',t.chooseQuestion);
  const note=el('p','tolu-saved',builtInNote[local]);
  const btn=button(t.translate,()=>show(true));
  const saved=new Map();
  let request=0;
  async function show(fetchNow=false){
    const code=select.value,active=choices.value,index=++request;
    source.textContent=fixedQuestion(local,active);
    source.hidden=code===local;
    note.hidden=source.hidden;
    const key=active+code;
    const bundled=fixedQuestion(code,active);
    // All 92 supported pairs display immediately. A future missing pair
    // needs a separate deliberate tap before a fixed prompt can leave the phone.
    if(bundled||saved.has(key)){
      btn.hidden=true;
      note.textContent=builtInNote[local];
      showQuestion(out,code,bundled||saved.get(key));
      return;
    }
    btn.hidden=false;btn.disabled=fetchNow;
    note.textContent=t.questionNote;
    showQuestion(out,local,fetchNow?t.translating:'');
    if(!fetchNow)return;
    try{
      const {translation}=await api('ask',{lang:code,id:active});
      saved.set(key,translation);
      if(index===request){showQuestion(out,code,translation);btn.hidden=true;}
    }catch(e){if(index===request)showQuestion(out,local,friendly(e));}
    finally{if(index===request)btn.disabled=false;}
  }
  label.append(select);q.append(choices,source,label,out,btn,note);
  details.append(summary,q);host.replaceChildren(details);
  details.ontoggle=()=>{if(details.open)show();};
  select.onchange=choices.onchange=()=>show();
}
export function mountQuestion(host,id='price'){addShopkeeper(host,id);}
let billState=null;
document.addEventListener('tolu:bill',e=>{
  billState=e.detail;
  addShopkeeper(document.getElementById('ask-shopkeeper'),billState?(billState.total!==billState.calculated?'math':'extra'):null);
});
document.addEventListener('tolu:language',()=>{
  if(billState)addShopkeeper(document.getElementById('ask-shopkeeper'),billState.total!==billState.calculated?'math':'extra');
});

// Use only a matching voice that the browser identifies as installed locally.
// Never send the text to an online browser voice when Sarvam is unreachable.
function localVoice(lang) {
  try {
    const target=new Intl.Locale(langTag(lang)+'-IN').maximize();
    return window.speechSynthesis?.getVoices().find(v=>{
      if(v.localService!==true)return false;
      try{
        const use=new Intl.Locale(v.lang.replaceAll('_','-')).maximize();
        return use.language===target.language && use.script===target.script;
      }catch{return false;}
    });
  }catch{return null;}
}
export function bindSpeech(button,getData) {
  const status=el('div','tolu-read-status');status.setAttribute('role','status');button.after(status);
  let player,active,snapshot,old,utterance,timeout;
  const reveal=()=>status.scrollIntoView({block:'nearest',inline:'nearest'});
  function stopLocal(){
    clearTimeout(timeout);
    if(!utterance)return;
    utterance.onend=utterance.onerror=utterance.onstart=null;
    utterance=null;
    try{window.speechSynthesis.cancel();}catch{}
  }
  const cache=new Map();
  const stop=()=>{
    active?.abort();active=null;
    stopLocal();
    if(player){player.onended=null;player.pause();player.removeAttribute('src');player=null;}
    if(old){button.replaceChildren(...old);old=null;}
    snapshot=null;button.removeAttribute('aria-busy');status.textContent='';
  };
  const current=()=>JSON.stringify({...getData(),lang:getLang()});
  function changed(){if(snapshot&&snapshot!==current())stop();}
  document.addEventListener('input',changed);
  document.addEventListener('tolu:bill',changed);
  document.addEventListener('tolu:language',stop);
  window.addEventListener('pagehide',stop);
  button.addEventListener('click',async()=>{
    if(active){stop();return;}
    if(!getData())return;
    snapshot=current();const token=new AbortController();
    let payload=JSON.parse(snapshot);
    active=token;old=[...button.childNodes];button.textContent=tr(9);button.setAttribute('aria-busy','true');
    status.classList.remove('bad');status.textContent=words().preparing;
    // Voice enumeration can complete asynchronously during a tap.
    if(navigator.onLine===false)localVoice(payload.lang);
    let caption;
    try {
      let src;
      if(payload.kind==='packs')payload=packSpeechRequest(payload);
      if(payload.kind==='packs'&&payload.loose===undefined&&payload.unit==='g'&&payload.need===7000&&payload.total===39700&&payload.budget===40000&&
        payload.rows.length===2&&payload.rows.every(r=>r.count===1)&&payload.rows.map(r=>r.size).sort((a,b)=>a-b).join(',')==='2000,5000'){
        src='/assets/voice/'+payload.lang+'.mp3';
        caption=(await (await fetch('/assets/voice/atta.json')).json())[payload.lang];
      } else {
        let result=cache.get(snapshot);
        if(!result && navigator.onLine===false)throw new Error('offline');
        if(!result)result=await api('speak',payload,token.signal);
        if(token!==active)return;
        if(cache.size>=5)cache.delete(cache.keys().next().value);
        cache.set(snapshot,result);src='data:audio/mpeg;base64,'+result.audio;caption=result.caption;
      }
      if(token!==active)return;
      if(snapshot!==current()){stop();return;}
      status.textContent=caption;
      player=new Audio(src);player.onended=stop;
      button.removeAttribute('aria-busy');
      await player.play().catch(()=>{throw new Error('play');});
      if(token===active)reveal();
    }catch(e){
      if(token!==active)return;
      if(snapshot!==current()){stop();return;}
      // Preserve the answer, even for a disconnected shopper or muted media.
      // Keep its snapshot so the next edit also clears this local caption.
      const attempted=snapshot;
      const disconnected=navigator.onLine===false||e.message==='offline';
      const note=disconnected?offlineNotice(payload.lang):friendly(e);
      try{caption=caption||readout(payload);}catch{}
      const displayText=()=>{
        if(token!==active)return;
        stop();snapshot=attempted;
        status.textContent=disconnected?[note,caption].filter(Boolean).join(' '):[caption,note].filter(Boolean).join(' ');
        status.classList.toggle('bad',!disconnected);
        reveal();
      };
      const voice=disconnected&&caption&&localVoice(payload.lang);
      if(!voice||!window.SpeechSynthesisUtterance)return displayText();
      try{
        const speech=new SpeechSynthesisUtterance(caption);
        speech.voice=voice;speech.lang=voice.lang;
        speech.onend=()=>{if(token===active)stop();};
        speech.onerror=displayText;
        speech.onstart=()=>clearTimeout(timeout);
        utterance=speech;
        button.removeAttribute('aria-busy');
        status.textContent=deviceVoice[payload.lang]+' '+caption;
        reveal();
        timeout=setTimeout(displayText,4500);
        window.speechSynthesis.speak(speech);
      }catch{displayText();}
    }
  });
  return stop;
}

