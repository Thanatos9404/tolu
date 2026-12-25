import { getLang, allLanguages } from './language.js';
import { cropImage, photo, toWav, toBase64 } from './media.js';
if('serviceWorker' in navigator)navigator.serviceWorker.register('/sw.js').catch(()=>{});

const copy={
  en:['Photo','Speak','Paste text','Use these numbers','Read prices','Read bill','Check the numbers against the original. You can edit them next.','Ask the shopkeeper','Listen','Stop','Try the example'],
  hi:['फ़ोटो','बोलें','लिखें','ये आँकड़े लें','दाम पढ़ें','बिल पढ़ें','मूल से मिलाएँ। आप अगले चरण में सुधार सकते हैं।','दुकानदार से पूछें','सुनें','रोकें','उदाहरण देखें'],
  bn:['ছবি','বলুন','লিখুন','এই তথ্য নিন','দাম পড়ুন','বিল পড়ুন','মূলের সঙ্গে মিলিয়ে নিন। পরে বদলাতে পারবেন।','দোকানিকে জিজ্ঞাসা করুন','শুনুন','থামুন','উদাহরণ দেখুন'],
  gu:['ફોટો','બોલો','લખો','આ આંકડા લો','ભાવ વાંચો','બિલ વાંચો','મૂળ સાથે મેળવો. આગળ સુધારી શકશો.','દુકાનદારને પૂછો','સાંભળો','રોકો','ઉદાહરણ જુઓ'],
  kn:['ಫೋಟೋ','ಮಾತನಾಡಿ','ಬರೆಯಿರಿ','ಈ ಸಂಖ್ಯೆಗಳನ್ನು ಬಳಸಿ','ಬೆಲೆ ಓದಿ','ಬಿಲ್ ಓದಿ','ಮೂಲದೊಂದಿಗೆ ಪರಿಶೀಲಿಸಿ. ಮುಂದೆ ಬದಲಾಯಿಸಬಹುದು.','ಅಂಗಡಿಯವರನ್ನು ಕೇಳಿ','ಆಲಿಸಿ','ನಿಲ್ಲಿಸಿ','ಉದಾಹರಣೆ ನೋಡಿ'],
  ml:['ഫോട്ടോ','പറയൂ','എഴുതൂ','ഈ വിവരങ്ങൾ ഉപയോഗിക്കുക','വില വായിക്കുക','ബിൽ വായിക്കുക','പരിശോധിക്കുക. അടുത്ത ഘട്ടത്തിൽ തിരുത്താം.','കടക്കാരനോട് ചോദിക്കൂ','കേൾക്കൂ','നിർത്തൂ','ഉദാഹരണം'],
  mr:['फोटो','बोला','लिहा','हे आकडे वापरा','भाव वाचा','बिल वाचा','मूळ आकडे तपासा. पुढे बदल करता येईल.','दुकानदाराला विचारा','ऐका','थांबा','उदाहरण पाहा'],
  od:['ଫଟୋ','କୁହନ୍ତୁ','ଲେଖନ୍ତୁ','ଏହି ତଥ୍ୟ ନିଅନ୍ତୁ','ଦାମ ପଢ଼ନ୍ତୁ','ବିଲ୍ ପଢ଼ନ୍ତୁ','ମୂଳ ସହ ମିଳାନ୍ତୁ। ପରେ ବଦଳାଇ ପାରିବେ।','ଦୋକାନୀଙ୍କୁ ପଚାରନ୍ତୁ','ଶୁଣନ୍ତୁ','ବନ୍ଦ','ଉଦାହରଣ'],
  pa:['ਫੋਟੋ','ਬੋਲੋ','ਲਿਖੋ','ਇਹ ਅੰਕ ਵਰਤੋ','ਕੀਮਤ ਪੜ੍ਹੋ','ਬਿੱਲ ਪੜ੍ਹੋ','ਅਸਲ ਨਾਲ ਮਿਲਾਓ। ਅੱਗੇ ਸੋਧ ਕਰ ਸਕਦੇ ਹੋ।','ਦੁਕਾਨਦਾਰ ਨੂੰ ਪੁੱਛੋ','ਸੁਣੋ','ਰੋਕੋ','ਮਿਸਾਲ ਦੇਖੋ'],
  ta:['படம்','பேசவும்','எழுதவும்','இந்த எண்களைப் பயன்படுத்து','விலை படி','பில் படி','சரிபார்க்கவும். பிறகு திருத்தலாம்.','கடைக்காரரிடம் கேளுங்கள்','கேளுங்கள்','நிறுத்து','உதாரணம்'],
  te:['ఫోటో','చెప్పండి','రాయండి','ఈ వివరాలు వాడండి','ధర చదవండి','బిల్లు చదవండి','అసలుతో పోల్చండి. తరువాత మార్చవచ్చు.','దుకాణదారుని అడగండి','వినండి','ఆపండి','ఉదాహరణ']
};
const tr=i=>copy[getLang()][i];
const bi=(en,hi)=>getLang()==='hi'?hi:en;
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
  if(isAuto)select.add(new Option('Auto · Detect language','auto'));
  for(const [code,name] of Object.entries(allLanguages))select.add(new Option(name,code));
  select.value=value;return select;
}
function friendly(err) {
  const problems={
    busy:'Too many requests. Give it a minute or enter the numbers yourself.',
    daily:'Today’s online allowance is used up. You can still enter the numbers yourself.',
    audio:'Use an audio clip between 1 and 20 seconds.',
    length:'That clip is too long. Try a clip under 20 seconds.',
    silence:'No speech detected. Try again closer to the mic.',
    photo:'Choose a clear JPG, PNG or WebP under 15 MB.',
    empty:'No usable prices found. Try a clearer picture or enter them yourself.',
    too_many:'Too many lines. Try up to 6 offers or 24 bill lines at a time.',
    unreadable:'We couldn’t read that. Check the input or use manual entry.',
    slow:'That scan took too long. Enter the numbers manually.',
    NotAllowedError:'Microphone unavailable. Choose a recording or paste the words instead.',
    mic:'Recording isn’t supported here. Choose a short voice clip instead.',
    play:'Audio could not play. Check your sound or try again.',
    AbortError:'This is taking too long. You can still enter the numbers yourself.'
  };
  const code=err.message in problems?err.message:err.name;
  return problems[code]||bi('Online help is unavailable. You can still type the numbers directly.','ऑनलाइन सुविधा अभी उपलब्ध नहीं है। आप आँकड़े खुद भर सकते हैं।');
}
async function api(name,body,signal){
  const r=await fetch('/api/'+name,{method:'POST',signal,headers:{'Content-Type':'application/json','X-Tolu':'1'},body:JSON.stringify(body),cache:'no-store'});
  const data=await r.json();
  if(!r.ok)throw new Error(data.error||'unavailable');
  return data;
}
const rs=n=>n==null?'?':'₹'+(n/100).toLocaleString('en-IN',{maximumFractionDigits:2});
const eg={
  packs:'I need 7 kg of atta. Budget ₹400. 2 kg costs ₹119, 5 kg costs ₹278, and 10 kg costs ₹501.50.',
  bill:'Atta 5 kg, one for ₹278. Atta 2 kg, two at ₹119 each. Printed total ₹516.'
};
const srcHint={
  packs:'Say the amount you need, your budget, and each size and price.',
  bill:'Read each item, quantity and price, then the printed total.'
};
let count=0;
export function mountAssist(host,{kind,onResult}) {
  const packs=kind==='packs';
  const actions=el('div','tolu-actions'),dialog=el('dialog','tolu-dialog');
  const header=el('div','tolu-head'),title=el('h2'),close=button('',()=>dialog.close(),'tolu-close');
  close.append(icon(3));close.setAttribute('aria-label','Close');title.id='tolu-assist-'+(++count);
  header.append(title,close);dialog.setAttribute('aria-labelledby',title.id);
  const pane=el('div','tolu-pane'),message=el('p','tolu-message'),notice=el('p','tolu-disclosure');
  message.setAttribute('role','status');
  dialog.append(header,pane,message,notice);document.body.append(dialog);host.replaceChildren(actions);
  let state,recorder,stream,timer,clipUrl;
  function show(msg='',error=false){message.textContent=msg;message.classList.toggle('bad',error);}
  function release(){
    clearInterval(timer);if(recorder?.state==='recording'){recorder.onstop=null;recorder.stop()}
    stream?.getTracks().forEach(t=>t.stop());stream=null;
    if(clipUrl){URL.revokeObjectURL(clipUrl);clipUrl=null;}
    state?.abort();state=null;pane.replaceChildren();show();
  }
  dialog.addEventListener('close',release);
  dialog.addEventListener('click',e=>{if(e.target!==dialog)return;const b=dialog.getBoundingClientRect();if(e.clientX<b.left||e.clientX>b.right||e.clientY<b.top||e.clientY>b.bottom)dialog.close()});
  async function process(task,loading='Working…') {
    const token=state;
    if(!token||pane.inert)return;
    pane.inert=true;show(loading);pane.setAttribute('aria-busy','true');
    try{await task(token.signal);if(token===state)show();}
    catch(e){if(token===state)show(friendly(e),true);}
    finally{if(token===state){pane.inert=false;pane.removeAttribute('aria-busy');}}
  }
  function open(i){
    release();state=new AbortController();pane.inert=false;pane.removeAttribute('aria-busy');
    title.textContent=tr(i);
    notice.textContent=bi('Online help sends the input you choose to Sarvam AI. Remove names, phone numbers and payment details first. ','ऑनलाइन मदद के लिए चुना हुआ डेटा Sarvam AI को भेजा जाएगा। पहले नाम, फ़ोन और भुगतान की जानकारी हटा दें। ');
    const a=el('a','','Privacy');a.href='/privacy/';a.target='_blank';a.rel='noopener';notice.append(a);
    if(i===0)picture();else if(i===1)voice();else textEntry();
    dialog.showModal();
  }
  function labels(){
    actions.replaceChildren(...[0,1,2].map(i=>{const b=button(tr(i),()=>open(i));b.prepend(icon(i));return b;}));
  }
  labels();document.addEventListener('tolu:language',labels);

  function textEntry(words=''){
    pane.replaceChildren();title.textContent=words?'Review what we heard':tr(2);
    const area=el('textarea'),label=el('label','',words?'Edit the transcript first':srcHint[kind]);
    area.maxLength=950;area.placeholder=eg[kind];area.dir='auto';area.value=words;area.rows=5;
    label.append(area);
    const sample=button(tr(10),()=>{area.value=eg[kind];area.focus();},'tolu-sample');
    const submit=button(tr(packs?4:5),()=>{
      if(!area.value.trim()){area.focus();show('Enter some prices first.',true);return;}
      process(async signal=>{
        const result=await api('read',{kind,text:area.value.trim()},signal);
        if(!signal.aborted)preview(result,null,()=>textEntry(area.value));
      },'Reading the amounts…');
    },'tolu-primary');
    pane.append(label,row(sample,submit));
  }
  function preview({draft,terms},canvas,back){
    pane.replaceChildren();title.textContent=bi('Check the draft','जानकारी जाँचें');
    const prompt=el('p','',tr(6));pane.append(prompt);
    if(terms?.conditions || terms?.mixed || terms?.unchecked || draft.caution){
      const reason=terms?.mixed?'Different products or units may be present. Compare only matching products.':
        terms?.conditions?'Check the conditions. A discount or a stock limit may apply.':'Check pack sizes, discounts and quantities before comparing.';
      pane.append(el('p','tolu-message bad',reason));
    }
    if(canvas)pane.append(canvas);
    const list=el('div','tolu-preview');
    if(packs)pane.append(el('p','',[draft.name,draft.need&&draft.unit?draft.need+' '+draft.unit:'Set amount next',draft.budget!=null?'Budget '+rs(draft.budget):''].filter(Boolean).join(' · ')));
    const entries=packs?draft.offers:draft.items;
    if(canvas&&draft.boxes?.some(Boolean))pane.append(el('p','','Tap an item to see its line on the receipt.'));
    const original=canvas?.getContext('2d').getImageData(0,0,canvas.width,canvas.height);
    entries.forEach((item,i)=>{
      const name=packs?(item.size??'?')+' '+(draft.unit||'?'):(item.name||'Item')+' × '+(item.qty??'?');
      const box=draft.boxes?.[i];
      const line=canvas&&box?button('',()=>{
        const p=canvas.getContext('2d');p.putImageData(original,0,0);
        const y=box[0]*canvas.height,h=(box[1]-box[0])*canvas.height;
        p.fillStyle='rgba(245,187,20,.36)';p.fillRect(0,y-4,canvas.width,h+8);
        list.querySelectorAll('button').forEach(b=>b.setAttribute('aria-pressed',String(b===line)));
      }):el('p');
      line.append(el('span','',name+'  '),el('span','',rs(item.price)+(packs?'':' each')));
      list.append(line);
    });
    pane.append(list);
    if(!packs)pane.append(el('p','','Printed total '+rs(draft.total)+' · Fees '+rs(draft.fees)+' · Discount '+rs(draft.discount)));
    pane.append(row(button('Back',back),button(tr(3),()=>{dialog.close();onResult(draft,terms);},'tolu-primary')));
    dialog.scrollTop=0;
  }
  function picture(){
    const choose=el('input');choose.type='file';choose.accept='image/jpeg,image/png,image/webp,image/heic,image/heif';
    const load=async (file,signal)=>{
      const image=await photo(file);
      if(signal.aborted)return;
      pane.replaceChildren();const previewImage=el('canvas');
      const crop=el('div','tolu-crop');
      const sliders=['Trim top','Trim bottom'].map(name=>{
        const label=el('label','',name),slider=el('input');slider.type='range';slider.min=0;slider.max=48;slider.value=0;
        slider.addEventListener('input',draw);label.append(slider);crop.append(label);return slider;
      });
      function draw(){
        const [top,bottom]=sliders.map(s=>Number(s.value));
        previewImage.width=image.width;previewImage.height=image.height;
        const p=previewImage.getContext('2d');p.drawImage(image,0,0);p.fillStyle='#172821dc';
        p.fillRect(0,0,image.width,image.height*top/100);
        p.fillRect(0,image.height*(1-bottom/100),image.width,image.height*bottom/100);
      }
      draw();
      const send=button(tr(packs?4:5),()=>process(async signal=>{
        const data=cropImage(image,...sliders.map(s=>Number(s.value)));
        const result=await api('photo',{data,kind},signal);
        if(signal.aborted)return;
        const c=el('canvas'), pic=new Image();pic.src='data:image/jpeg;base64,'+data;await pic.decode();
        if(signal.aborted)return;
        c.width=pic.width;c.height=pic.height;c.getContext('2d').drawImage(pic,0,0);
        preview(result,c,()=>process(next=>load(file,next)));
      },packs?'Reading the shelf…':'Reading your bill. This can take about 30 seconds.'),'tolu-primary');
      pane.append(el('p','','Trim personal details. Only the bright area will be sent.'),previewImage,crop,row(button('Change photo',picture),send));
    };
    const sample=button(tr(10),()=>process(async signal=>{
      const r=await fetch('/assets/'+(packs?'shelf':'bill')+'.jpg',{signal});
      await load(await r.blob(),signal);
    }),'tolu-sample');
    choose.onchange=()=>{if(choose.files[0])process(signal=>load(choose.files[0],signal));};
    pane.replaceChildren(el('p','',packs?'Photograph comparable packs of one grocery. Include each size and selling price.':'Choose a clear bill with all item rows and the total. Up to 24 rows.'),choose,button('Choose or take a photo',()=>choose.click(),'tolu-primary'),sample);
  }
  function voice(){
    const which=picker('auto',true),label=el('label','','Speech language · 22 Indian languages + English');label.append(which);
    const file=el('input');file.type='file';file.accept='audio/*';
    const record=button('Record · 20s max',start,'tolu-primary'),pick=button('Choose audio',()=>file.click());
    const sample=button(packs?'Try a Hindi voice note':'Try a spoken bill',()=>process(async signal=>{
      const r=await fetch('/assets/voice/'+(packs?'offer-hi':'receipt-en')+'.mp3',{signal});
      which.value=packs?'hi':'en';review(await r.blob());
    }),'tolu-sample');
    file.onchange=()=>{if(file.files[0])review(file.files[0]);};
    function review(blob){
      if(!state)return;
      if(blob.size>5000000){show('Choose a clip under 5 MB.',true);return;}
      if(clipUrl)URL.revokeObjectURL(clipUrl);
      const player=el('audio');player.controls=true;player.src=clipUrl=URL.createObjectURL(blob);
      const send=button('Transcribe',()=>process(async signal=>{
        player.pause();
        const audio=await toWav(blob);
        if(signal.aborted)return;
        const result=await api('listen',{kind,data:toBase64(audio),lang:which.value},signal);
        if(!signal.aborted)textEntry(result.transcript);
      },'Listening…'),'tolu-primary');
      pane.replaceChildren(player,label,row(button('Start again',()=>{player.pause();voice();}),send));
    }
    async function start(){
      if(recorder?.state==='recording'){recorder.stop();return;}
      const token=state;
      record.disabled=true;
      try{
        if(!navigator.mediaDevices?.getUserMedia||!window.MediaRecorder)throw new Error('mic');
        const incoming=await navigator.mediaDevices.getUserMedia({audio:true});
        if(state!==token){incoming.getTracks().forEach(t=>t.stop());return;}
        stream=incoming;
        recorder=new MediaRecorder(stream);const chunks=[];
        recorder.ondataavailable=e=>{if(e.data?.size)chunks.push(e.data);};
        recorder.onstop=()=>{
          clearInterval(timer);incoming.getTracks().forEach(t=>t.stop());
          if(state===token)review(new Blob(chunks,{type:recorder.mimeType}));
        };
        recorder.start();pick.hidden=sample.hidden=true;show();
        let left=20;record.classList.add('tolu-recording');record.textContent=tr(9)+' · 20s';
        timer=setInterval(()=>{record.textContent=tr(9)+' · '+(--left)+'s';if(!left&&recorder.state==='recording')recorder.stop();},1000);
      }catch(e){if(state===token){stream?.getTracks().forEach(t=>t.stop());show(friendly(e),true);}}
      finally{record.disabled=false;}
    }
    pane.replaceChildren(el('p','',srcHint[kind]+' Review the recording before sending.'),label,row(record,pick),file,sample);
  }
}


function addShopkeeper(host,id) {
  if(!host)return;
  if(!id){host.replaceChildren();delete host.dataset.current;return;}
  const tag=id+getLang();if(host.dataset.current===tag)return;host.dataset.current=tag;
  const details=el('details','tolu-help'),summary=el('summary','',tr(7));
  const select=picker(getLang()),label=el('label','','Show in · 22 Indian languages + English');
  const q=el('div','tolu-question'),english=el('p'),out=el('p');
  const choices=el('select');
  const messages={
    extra:'Could you please check the quantities on this bill against my basket?',
    math:'Could you please check the total, including any discounts or extra charges?',
    price:'Could you please confirm the price of each pack before I pay?',
    offer:'Does this price require a membership, a coupon, or a minimum purchase?'
  };
  const names={extra:'Check quantities',math:'Check the total',price:'Check pack prices',offer:'Check an offer'};
  for(const code of id==='extra'||id==='math'?['extra','math']:['price','offer'])choices.add(new Option(names[code],code));
  choices.value=id;choices.setAttribute('aria-label','Question to ask');
  const btn=button('Translate',()=>show(true));
  const note=el('p','','Uses Sarvam for the question only. No personal details or bill lines are sent.');
  const saved=new Map();
  let request=0;
  async function show(fetchNow=false){
    const code=select.value,active=choices.value,index=++request;
    const key=active+code;
    english.textContent=messages[active];out.lang=code==='od'?'or':code;
    out.dir='auto';out.textContent='';btn.disabled=false;
    btn.hidden=code==='en';english.hidden=false;
    if(code==='en'){out.textContent=messages[active];english.hidden=true;return;}
    if(active==='extra'&&!saved.has(key)){
      try{const all=await (await fetch('/assets/cashier.json')).json();for(const [l,phrase] of Object.entries(all))saved.set('extra'+l,phrase);}catch{}
    }
    if(index!==request)return;
    if(fetchNow&&!saved.has(key)){
      btn.disabled=true;out.textContent='Translating…';
      try{const {translation}=await api('ask',{lang:code,id:active});saved.set(key,translation);}
      catch(e){if(index===request)out.textContent=friendly(e);}
      finally{if(index===request)btn.disabled=false;}
    }
    if(index===request&&saved.has(key)){out.textContent=saved.get(key);btn.hidden=true;}
  }
  label.append(select);q.append(choices,english,label,out,btn,note);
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

export function bindSpeech(button,getData) {
  const status=el('div','tolu-read-status');status.setAttribute('role','status');button.after(status);
  let player,active,snapshot,old;
  const cache=new Map();
  const stop=()=>{
    active?.abort();active=null;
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
    snapshot=current();const payload=JSON.parse(snapshot),token=new AbortController();
    active=token;old=[...button.childNodes];button.textContent=tr(9);button.setAttribute('aria-busy','true');
    status.classList.remove('bad');status.textContent=bi('Preparing audio…','आवाज़ तैयार हो रही है…');
    try {
      let src,caption;
      if(payload.kind==='packs'&&payload.unit==='g'&&payload.total===39700&&payload.budget===40000&&
        payload.rows.length===2&&payload.rows.every(r=>r.count===1)&&payload.rows.map(r=>r.size).sort((a,b)=>a-b).join(',')==='2000,5000'){
        src='/assets/voice/'+payload.lang+'.mp3';
        caption=(await (await fetch('/assets/voice/atta.json')).json())[payload.lang];
      } else {
        let result=cache.get(snapshot);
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
    }catch(e){
      if(token!==active)return;
      stop();status.textContent=friendly(e);status.classList.add('bad');
    }
  });
  return stop;
}

