import { solveLoose } from '../lib/loose.js';
import { looseWords } from '../lib/loose-words.js';
import { weighReview } from '../lib/weigh-review.js';
import { weighing,scale,validScale,showScale,bindScale,readScale,showComparison,describeLoose,reviewOrder } from './weigh.js';
import { solve } from '../lib/optimizer.js';
import { example } from '../lib/practice.js';
import { parseMoney, parseQuantity } from '../lib/audit.js';
import { mountLanguages, getLang } from '../lib/language.js';
import { mountAssist, bindSpeech, mountQuestion } from '../lib/assist.js';
import { words } from './words.js';
import { checkExample } from '../lib/check-example.js';
import { helpWords } from '../lib/help-words.js';
import { mountCounter } from './counter.js';
import { shelfBook } from './shelf-book.js';
import { preparePick } from '../lib/list.js';
import { listWords, localItem } from '../list/words.js';
import { resumeMatch, keepMatch, queueReview, targetFields } from '../lib/list-target.js';
import { tripWords } from '../lib/trip-words.js';

const $=id=>document.getElementById(id);
const el=(tag,cls='',text='')=>{const n=document.createElement(tag);n.className=cls;n.textContent=text;return n;};
const money=n=>'₹'+(n/100).toLocaleString('en-IN',{minimumFractionDigits:n%100?2:0,maximumFractionDigits:2});
const factors={kg:1000,g:1,L:1000,ml:1,pcs:1};
const base=u=>u==='kg'?'g':u==='L'?'ml':u;
const family=u=>Object.keys(factors).filter(k=>base(k)===base(u));
const blankRow=unit=>({unit,size:'',price:'',limit:''});
const fromRs=n=>n==null?'':String(n/100);
const convert=(value,unit)=>value==null?'':String(value/factors[unit]);
const spec=(n,u)=>n>=1000&&u!=='pcs'?(u==='ml'?'L':'kg'):u;
const samples={
  rice:['Rice','1.25','kg','71',[['1','kg','55'],['500','g','30']]],
  atta:['Atta','7','kg','400',[['2','kg','119'],['5','kg','278'],['10','kg','501.50']]],
  milk:['Milk','1.2','L','80',[['200','ml','14'],['500','ml','31'],['1','L','65']]],
  cartons:['Milk','1','L','80',[['200','ml','15'],['500','ml','34'],['1','L','80']]],
  flour:['Atta','7','kg','450',[['1','kg','54'],['5','kg','240'],['10','kg','444']]],
  soap:['Soap','5','pcs','150',[['1','pcs','34'],['3','pcs','93'],['5','pcs','149']]]
};
function preset(key){
  const [name,need,unit,budget,offers]=samples[key];
  return {name,need,unit,budget,...(key==='rice'?{weigh:scale('62','50')}:{}),offers:offers.map(([size,unit,price])=>({size,unit,price,limit:''})),source:key,sampleName:key,limited:false};
}
function empty(){
  return {name:'',need:'',unit:'kg',budget:'',offers:[blankRow('kg'),blankRow('kg')],source:'manual',limited:false};
}
const storage='tolu.packs.v1';
let match=null;
function linkedShelf(){
  const fields=targetFields(match);
  return {...empty(),...fields,...(match.row.example?{fromSample:true}:{}),offers:[blankRow(fields.unit),blankRow(fields.unit)]};
}
function load(){
  const query=new URL(location.href).searchParams;
  const practice=example(query.get('round'));
  if(practice)return practice;
  if(Object.hasOwn(samples,query.get('demo')))return preset(query.get('demo'));
  if(query.has('new'))return empty();
  try{
    if(query.get('from')==='list'){
      match=resumeMatch(sessionStorage);
      if(!match)throw Error('expired');
    }
    const v=match ? match.draft : JSON.parse(sessionStorage.getItem(storage));
    if(v&&validScale(v)&&typeof v.name==='string'&&Object.hasOwn(factors,v.unit)&&Array.isArray(v.offers)&&v.offers.length&&v.offers.length<=6&&
      v.offers.every(o=>o&&family(v.unit).includes(o.unit)&&['size','price','limit'].every(k=>typeof o[k]==='string')))return v;
  }catch{
    if(query.get('from')==='list'){
      // A shared URL or a cleared tab has no grocery or budget to recover.
      location.replace('/list/?lang='+getLang());
      return empty();
    }
  }
  return match ? linkedShelf() : empty();
}
let state=load(),t=words(getLang()),selection=null,undo=[],timer,lastBefore,focusBefore;
const isSample=()=>Object.hasOwn(samples,state.source);
// A partial edit can leave example prices, quantities or the sample budget.
const editedExample=()=>state.fromSample===true && !state.shelfChecked;
const examplePrices=()=>isSample()||!!state.savedCode||state.liveSample===true||editedExample();
function reviewShelf(){
  const review=state.fromSample===true, pending=editedExample();
  $('shelf-review').hidden=!review;
  $('shelf-checked').checked=review&&!!state.shelfChecked;
  const [hint,confirm]=checkExample[getLang()];
  $('shelf-warning').textContent=hint;
  $('shelf-confirm').textContent=confirm;
  for(const id of ['keep','share','send'])$(id).disabled=pending;
}
// Keep a preset's identity stable across languages until its name is edited.
// Otherwise changing just the budget could add the same flour to a list twice.
const itemLabel=()=>{
  const key=isSample()?state.source:state.sampleName;
  return Object.hasOwn(samples,key)?t[key==='atta'?'flour':key==='cartons'?'milk':key]:state.name;
};
function save(){
  try{
    if(match)keepMatch(sessionStorage,match,state);
    else sessionStorage.setItem(storage,JSON.stringify(state));
  }catch{ /* Revalidate the target at handoff, including after back navigation. */ }
  const url=new URL(location.href);
  if(url.searchParams.has('demo')||url.searchParams.has('new')||url.searchParams.has('round')){
    for(const key of ['demo','new','round'])url.searchParams.delete(key);
    history.replaceState(null,'',url);
  }
}
function remember(old=state){
  if(!old)return;
  const s=JSON.stringify(old);
  if(undo.at(-1)!==s)undo.push(s);
  if(undo.length>25)undo.shift();
  $('undo').hidden=false;
}
function capture(){if(!focusBefore)focusBefore=JSON.stringify(state);}
function checkpoint(){
  if(focusBefore&&focusBefore!==JSON.stringify(state))remember(JSON.parse(focusBefore));
  focusBefore=null;
}
function fmt(amount,u,local=true) {
  const unit=spec(amount,u);return (amount/factors[unit])+' '+(local?t[unit]:unit);
}
function options(select,value,all=false){
  select.replaceChildren(...(all?Object.keys(factors):family(value)).map(key=>new Option(t[key],key)));
  select.value=value;
}
function field(row,key,i){
  const input=el('input',key==='limit'?'stock':'');input.value=row[key];input.type='text';
  input.maxLength=key==='price'?15:12;input.autocomplete='off';
  input.placeholder=key==='price'?'0.00':key==='limit'?'∞':'0';
  input.inputMode=key==='limit'?'numeric':'decimal';
  input.setAttribute('aria-label',t[key==='limit'?'stock':key]+' '+(i+1));
  input.dataset.key=key;
  input.oninput=()=>{row[key]=input.value;changed();};
  return input;
}
function renderOffers(){
  $('offers').replaceChildren(...state.offers.map((o,i)=>{
    const row=el('div','p-row'),number=el('span','num',i+1);
    const twin=el('span','twin'),units=el('select');
    options(units,o.unit);
    units.setAttribute('aria-label',t.unit+' '+(i+1));
    units.onchange=()=>{remember();o.unit=units.value;changed();};
    const remove=el('button','discard','×');
    remove.type='button';remove.setAttribute('aria-label',t.remove+' '+(i+1));remove.disabled=state.offers.length===1;
    remove.onclick=()=>{remember();state.offers.splice(i,1);if(state.weigh)state.weigh.mix=false;editedSample();save();draw();
      $('offers').children[Math.min(i,state.offers.length-1)].querySelector('input').focus();};
    twin.append(field(o,'size',i),units);
    row.append(number,twin,field(o,'price',i),field(o,'limit',i),remove);
    return row;
  }));
  $('addpack').hidden=state.offers.length>=(weighing(state)?5:6);
  $('packs').classList.toggle('limited',state.limited);$('stock-hint').hidden=!state.limited;
}
function labels(){
  t=words(getLang());t.rice=looseWords[getLang()].rice;
  for(const n of document.querySelectorAll('[data-i]'))n.textContent=t[n.dataset.i];
  showScale(state,t,!!match);
  $('language').setAttribute('aria-label',t.language);$('item').placeholder=t.placeholder;
  const locale=getLang(),trip=listWords(locale);
  $('list-link').textContent=trip.nav;$('list-link').href='/list/?lang='+locale;
  $('bill-link').href='/bill/?lang='+locale;
  $('keep-label').textContent=match ? tripWords[locale].review : trip.savePick;
  $('list-origin').hidden=!match;
  if(match){
    const row=localItem(match.row,locale);
    $('origin-link').href=$('list-link').href;
    $('origin-link').replaceChildren('← '+trip.nav+' · '+row.qty+' × ',el('bdi','',row.name));
    $('origin-hint').textContent=tripWords[locale].check;
    $('item').maxLength=80;
  }
  $('targetUnit').setAttribute('aria-label',t.unit);$('budget').placeholder=t.optional;
  $('share').textContent=navigator.share?t.share:t.copy;
  $('mark').textContent=state.savedCode?shelfBook.badge():examplePrices()?t.sample:state.source==='assist'?t.draft:t.edited;
  $('mark').hidden=!examplePrices()&&state.source!=='assist';
  reviewShelf();
  $('samples').hidden=!!match||(!isSample()&&!state.fromSample);
  $('example').hidden=!!match||isSample()||!!state.fromSample;
  $('sample-info').hidden=!examplePrices();
  for(const b of $('samples').children)b.setAttribute('aria-pressed',String(b.dataset.s===state.source));
  $('caution').hidden=state.source!=='assist';
  $('reference').querySelector('summary').textContent=helpWords(getLang()).original;
  $('undo').hidden=!undo.length;
}
function draw(){
  clearTimeout(timer);labels();
  $('item').value=itemLabel();$('need').value=state.need;$('budget').value=state.budget;
  $('limits').checked=state.limited;options($('targetUnit'),state.unit,true);
  renderOffers();update(false);
}
function editedSample(renamed=false){
  if(state.savedCode||state.liveSample){
    delete state.savedCode;
    delete state.liveSample;
    state.fromSample=true;
  }
  if(isSample()){
    state.sampleName=state.source;
    state.source='manual';
    state.fromSample=true;
  }
  if(state.fromSample)delete state.shelfChecked;
  if(renamed)delete state.sampleName;
}
function changed(renamed=false,keepMix=false){
  clearFieldError();
  if(!keepMix&&state.weigh){
    state.weigh.mix=false;
    $('weigh-mix').checked=false;
  }
  if(examplePrices()||state.fromSample||renamed){editedSample(renamed);labels();}
  $('hand-msg').textContent='';selection=null;lastBefore=null;setCounterPlan(null);
  stopSpeech();save();clearTimeout(timer);
  timer=setTimeout(()=>update(false),95);
}
function quantity(val,u){
  const n=parseQuantity(val);
  if(n==null||!Number.isInteger(Math.round(n*factors[u]*1000)/1000))throw Error('alert');
  const amount=Math.round(n*factors[u]);
  if(amount<=0||amount>100000)throw Error('range');
  return amount;
}
function clearFieldError(){
  for(const input of $('picker').querySelectorAll('[aria-invalid="true"]')){
    input.removeAttribute('aria-invalid');
    if(input.getAttribute('aria-describedby')==='error')input.removeAttribute('aria-describedby');
  }
  $('error').hidden=true;
}
function checkedField(input,read){
  try{return read();}
  catch(error){error.field=input;throw error;}
}
function parsed(){
  const need=checkedField($('need'),()=>quantity(state.need,state.unit));
  const budget=checkedField($('budget'),()=>{
    const value=parseMoney(state.budget);
    if(value>100000000)throw Error('range');
    return value;
  });
  const offers=[];
  for (const [i,o] of state.offers.entries()){
    if(!o.size.trim()&&!o.price.trim()&&!(state.limited&&o.limit.trim()))continue;
    const field=key=>$('offers').children[i].querySelector('[data-key="'+key+'"]');
    const size=checkedField(field('size'),()=>quantity(o.size,o.unit));
    const price=checkedField(field('price'),()=>{
      const value=parseMoney(o.price);
      if(!value)throw Error('alert');
      if(value>100000000)throw Error('range');
      return value;
    });
    let limit=null;
    if(state.limited&&o.limit.trim()){
      limit=checkedField(field('limit'),()=>{
        const stock=parseMoney(o.limit);
        if(stock==null||stock%100!==0||stock>100000000)throw Error('alert');
        return stock/100;
      });
    }
    offers.push({size,price,limit});
  }
  if(weighing(state))return {need,budget,offers,unit:'g',...readScale(state,offers)};
  if(!offers.length)throw Object.assign(Error('noPrice'),{field:$('offers').querySelector('[data-key="size"]')});
  return {need,budget,offers,unit:base(state.unit)};
}
function weightQuote(input=parsed()){
  const key=isSample()?state.source:state.sampleName;
  return {...input,name:itemLabel().trim(),looseLabel:looseWords[getLang()].weighed,example:examplePrices(),
    ...(['rice','atta','flour'].includes(key)?{preset:key}:{})};
}
function handoff(mode){
  const current=weightQuote();
  if(JSON.stringify(current)!==JSON.stringify(lastBefore.quote)){update(true);return;}
  reviewOrder({mode,quote:weightQuote,fmt,money,t,match,save});
}
function explanation(input,result){
  const {offers,unit}=input,{best,singles,runnerUp}=result;
  const math=$('math');math.replaceChildren();
  const per=unit==='pcs'?1:1000;
  const unitPrice=o=>o.price*per/o.size;
  const ranked=offers.map((o,i)=>({i,o})).filter(v=>v.o.limit!==0).sort((a,b)=>unitPrice(a.o)-unitPrice(b.o));
  const line=(left,right)=>{
    const div=el('div','explain-line');div.append(el('span','',left),el('b','',right));math.append(div);
  };
  for(const {o} of ranked)line(fmt(o.size,unit)+' · '+money(o.price),money(Math.round(unitPrice(o)))+' / '+fmt(per,unit).replace(/^1 /,''));
  const cheapest=ranked[0],single=cheapest&&singles[cheapest.i];
  if(single&&best&&single.cost>best.cost){
    math.append(el('p','',t.cheapestRate+' · '+fmt(cheapest.o.size,unit)+'. '+t.only+' · '+fmt(single.quantity,unit)+' · '+money(single.cost)+' ('+money(single.cost-best.cost)+' '+t.excess+').'));
  }
  if(runnerUp&&best){
    const mix=runnerUp.counts.map((c,i)=>c?c+' × '+fmt(offers[i].size,unit):'').filter(Boolean).join(' + ');
    line(t.alternative+' · '+mix,money(runnerUp.cost));
  }
  $('why').hidden=!ranked.length;
}
function display(input,result){
  const {need,budget,offers,unit}=input,{best,withinBudget,affordable}=result;
  // If there's no budget and stock falls short, all remaining packs together
  // are the largest possible partial basket. Show the actual shortfall.
  let stockOnly=null;
  if(!input.loose&&!best&&budget==null&&offers.every(o=>o.limit!=null)&&offers.some(o=>o.limit>0)){
    stockOnly={counts:offers.map(o=>o.limit),quantity:offers.reduce((n,o)=>n+o.size*o.limit,0),
      cost:offers.reduce((n,o)=>n+o.price*o.limit,0)};
  }
  const fallback=!withinBudget&&affordable?.quantity>0;
  const plan=fallback?affordable:best||stockOnly;
  const panel=$('plan-panel');
  $('empty-plan').hidden=true;panel.hidden=false;panel.classList.toggle('warn',!withinBudget);
  const emptyShelf=offers.every(o=>o.limit===0)&&(!input.loose||input.loose.stock===0);
  const w=looseWords[getLang()];
  $('weigh-summary').hidden=!input.loose;
  if(input.loose)showComparison(input,result,t,fmt,money);
  $('plan-title').textContent=withinBudget?(input.loose?w.best:t.choose):!best?t.noStock:fallback?t.less:t.cheapest;
  const pay=$('pay');pay.textContent=plan?money(plan.cost):'—';pay.classList.toggle('long',pay.textContent.length>8);
  $('left').textContent=!plan?(emptyShelf?t.sold:t.cannot):budget==null?fmt(plan.quantity,unit):money(Math.abs(budget-plan.cost))+' '+(plan.cost>budget?t.over:t.left);
  $('take').replaceChildren();$('summary').replaceChildren();$('take').hidden=!plan;$('summary').hidden=!plan;
  $('under').hidden=withinBudget||!best&&!fallback;
  $('under').textContent=withinBudget?'':[
    fallback?(budget==null?t.noStock:t.lessHint):best?t.cannot:t.noStock,
    best?t.atLeast+' '+fmt(need,unit)+' · '+money(best.cost)+(input.loose?' · '+w.more.replace('{amount}',money(result.shortfall)):' ('+money(result.shortfall)+' '+t.over+').'):''
  ].filter(Boolean).join(' ');
  const sendable=!!(plan&&(withinBudget||fallback||stockOnly));
  $('keep').hidden=$('send').hidden=$('share').hidden=!sendable;$('speak').hidden=!plan||plan.cost>999999999;
  $('hand-msg').textContent='';
  $('ask-shopkeeper').hidden=!plan||!!plan.loose;
  if(!plan){$('why').hidden=!input.loose;return;}
  const rows=plan.counts.map((count,i)=>({count,...offers[i]})).filter(o=>o.count).sort((a,b)=>b.size-a.size);
  for(const o of rows){
    const line=el('div','plan-line-item'),label=el('span');
    label.append(el('b','',o.count+' ×'),document.createTextNode(fmt(o.size,unit)+(itemLabel().trim()?' '+itemLabel().trim():'')));
    line.append(label,el('strong','',money(o.count*o.price)));$('take').append(line);
  }
  if(plan.loose){
    const line=el('div','plan-line-item'),label=el('span');
    label.append(el('bdi','',describeLoose(plan,input.loose,fmt,money)+(itemLabel().trim()?' · '+itemLabel().trim():'')));
    line.append(label,el('strong','',money(plan.looseCost)));$('take').append(line);
  }
  const diff=plan.quantity-need;
  if(sendable) {
    const key=isSample()?state.source:state.sampleName;
    setCounterPlan({
      ...(plan.loose?{loose:{grams:plan.loose,rate:input.loose.rate}}:{}),
      unit, partial:diff<0, rows:rows.map(({count,size,price})=>({count,size,price})),
      name:['atta','flour'].includes(key)?'flour':['milk','cartons'].includes(key)?'milk':key==='soap'?'soap':null,
      tag:examplePrices()?'sample':state.source==='assist'?'draft':null
    });
  }
  $('summary').append(el('span','',t.total+' · '+fmt(plan.quantity,unit)),
    el('span','',!diff?t.exact:fmt(Math.abs(diff),unit)+' '+(diff>0?t.extra:t.short)));
  selection={kind:'packs',unit,need,...(plan.loose?{loose:plan.loose}:{}),rows:rows.map(({count,size})=>({count,size})),budget,total:plan.cost};
  if(diff<0 && budget!=null && best && best.cost>budget && best.cost<=999999999){
    selection.fullTotal=best.cost;
  }
  const presetKey=isSample()?state.source:state.sampleName;
  const presetRow=Object.hasOwn(samples,presetKey);
  lastBefore={cost:plan.cost,...(input.loose?{quote:weightQuote(input),plan}:{}),items:rows.map(o=>({
    name:(itemLabel().trim()||'Pack')+' '+fmt(o.size,unit,presetRow),qty:o.count,price:o.price,
    ...(examplePrices()?{example:true}:{}),
    ...(presetRow?{presetKey:presetKey+'/'+unit+'/'+o.size}:{fromPicker:true})
  }))};
  if(!input.loose)explanation(input,result);
  if(!plan.loose)mountQuestion($('ask-shopkeeper'),'price');
}
function update(explicit){
  clearTimeout(timer);selection=null;lastBefore=null;setCounterPlan(null);
  clearFieldError();
  try {
    const input=parsed();const result=input.loose?solveLoose(input):solve(input);display(input,result);
    if(explicit){
      $('plan-panel').focus({preventScroll:true});
      if(matchMedia('(max-width:820px)').matches)$('plan-panel').scrollIntoView({block:'start'});
    }
  }catch(e){
    $('empty-plan').hidden=false;$('plan-panel').hidden=$('why').hidden=true;
    if(explicit){
      const label=e.field?.getAttribute('aria-label')||({need:t.target,budget:t.budget})[e.field?.id];
      const message=e.scaleError?looseWords[getLang()][e.message]:['range','noPrice'].includes(e.message)?t[e.message]:t.alert;
      $('error').textContent=label ? label+' · '+message : message;
      $('error').hidden=false;
      if(e.field){
        e.field.setAttribute('aria-invalid','true');
        e.field.setAttribute('aria-describedby','error');
        e.field.focus({preventScroll:true});
        e.field.scrollIntoView({block:'center'});
      }else $('error').scrollIntoView({block:'nearest'});
    }
  }
}
function forgetNote(){
  const details=$('reference');
  details.hidden=true;details.open=false;details.querySelector('p').textContent='';
}
function enterManually({reason,originalText,origin}){
  const next=match?linkedShelf():empty();
  next.limited=reason==='stock';
  if(origin)next.fromSample=true;
  if(reason==='loose'&&base(next.unit)==='g')next.weigh=scale();
  replace(next,'new');
  if(originalText){
    const details=$('reference');
    details.querySelector('p').textContent=originalText;
    details.hidden=false;details.open=true;
    details.scrollIntoView({block:'nearest'});
  }
}
window.addEventListener('pagehide',()=>{forgetNote();if($('weight-dialog').open)$('weight-dialog').close();});
function replace(next,kind='sample'){
  forgetNote();
  checkpoint();remember();stopSpeech();state=next;save();draw();
  if(kind==='new')$('item').focus();
  if(kind==='assist'){$('caution').scrollIntoView({block:'nearest'});if(!state.need)$('need').focus();}
}
function importDraft(d,_terms,savedCode,origin){
  const unit=d.unit||'g',next=empty();next.source='assist';next.name=d.name||'';
  if(savedCode)next.savedCode=savedCode;
  else if(origin==='sample')next.liveSample=true;
  else if(origin==='edited')next.fromSample=true;
  next.unit=spec(d.need??(unit==='pcs'?1:1000),unit);
  next.need=convert(d.need,next.unit);next.budget=fromRs(d.budget);
  if(match){
    const fields=targetFields(match);
    if(!next.name)next.name=fields.name;
    if(!next.budget)next.budget=fields.budget;
    if(match.row.example&&!origin)next.fromSample=true;
    // A missing or uncertain amount still needs an explicit decision.
  }
  next.offers=d.offers.map(o=>{
    const u=spec(o.size||0,unit);
    return {unit:u,size:convert(o.size,u),price:fromRs(o.price),limit:''};
  });
  replace(next,'assist');
  if(d.checkSizes){
    const missing=d.checkSizes.target?$('need'):$('offers').children[d.checkSizes.rows[0]]?.querySelector('[data-key="size"]');
    if(missing){missing.setAttribute('aria-invalid','true');missing.focus();
      missing.addEventListener('input',()=>missing.removeAttribute('aria-invalid'),{once:true});}
  }
}
$('picker').addEventListener('focusin',e=>{if(e.target.matches('input[type=text],input:not([type])'))capture();});
$('picker').addEventListener('focusout',checkpoint);
for(const [id,key] of [['item','name'],['need','need'],['budget','budget']]){
  $(id).oninput=()=>{state[key]=$(id).value;changed(key==='name',key!=='name');};
}
$('targetUnit').onchange=()=>{
  remember();const prior=state.unit;state.unit=$('targetUnit').value;
  if(base(prior)!==base(state.unit)){
    delete state.weigh;
    for(const o of state.offers){o.unit=state.unit;o.size='';}
    renderOffers();
  }
  changed();showScale(state,t,!!match);
};
$('limits').onchange=()=>{remember();state.limited=$('limits').checked;renderOffers();changed();};
$('addpack').onclick=()=>{
  if(state.offers.length>=(weighing(state)?5:6))return;
  remember();state.offers.push(blankRow(state.unit));renderOffers();changed();
  $('offers').lastElementChild.querySelector('input').focus();
};
bindScale({
  current:()=>state,remember,changed,render:()=>showScale(state,t,!!match),
  mix:()=>{stopSpeech();save();update(false);},rehearse:()=>{if(!match)replace(preset('rice'));}
});
$('clear').onclick=()=>replace(empty(),'new');
$('example').onclick=()=>replace(preset('atta'));
for(const b of $('samples').children)b.onclick=()=>replace(preset(b.dataset.s));
$('undo').onclick=()=>{if(undo.length){stopSpeech();forgetNote();state=JSON.parse(undo.pop());save();draw();}};
$('shelf-checked').onchange=()=>{
  if(!state.fromSample)return;
  remember();stopSpeech();
  state.shelfChecked=$('shelf-checked').checked;
  save();labels();update(false);
};
$('picker').onsubmit=e=>{e.preventDefault();stopSpeech();save();update(true);};
$('keep').onclick=()=>{
  if(editedExample()||!lastBefore||!selection)return;
  if(lastBefore.cost>999999999){$('hand-msg').textContent=t.tooBig;return;}
  if(lastBefore.quote){handoff('list');return;}
  if(match){
    try{
      if(!queueReview(sessionStorage,match,lastBefore.items)){
        $('hand-msg').textContent=listWords(getLang()).errRows;
        return;
      }
      save();
      location.assign('/list/?lang='+getLang()+'&review=item');
    }catch(error){
      $('hand-msg').textContent=error.message==='expired'?tripWords[getLang()].expired:
        error.code==='weighed'?weighReview[getLang()].conflict:
        error.code==='name'?listWords(getLang()).itemError:t.noStorage;
    }
    return;
  }
  try{
    const action=preparePick(sessionStorage,lastBefore.items);
    if(action!=='failed'){
      save();
      location.assign('/list/?lang='+getLang()+(action==='review'?'&review=1':''));
      return;
    }
  }catch(error){
    if(error.code==='weighed'){$('hand-msg').textContent=weighReview[getLang()].conflict;return;}
  }
  $('hand-msg').textContent=t.noStorage;
};
$('send').onclick=()=>{
  if(editedExample()||!lastBefore||!selection)return;
  if(lastBefore.cost>999999999){$('hand-msg').textContent=t.tooBig;return;}
  if(lastBefore.quote){handoff('bill');return;}
  try{sessionStorage.setItem('tolu.cart.v1',JSON.stringify(lastBefore.items));}
  catch{$('hand-msg').textContent=t.noStorage;return;}
  location.assign('/bill/?cart=1&lang='+getLang());
};
$('share').onclick=async()=>{
  if(!lastBefore||!selection)return;
  if(editedExample())return;
  const {unit,need,rows}=selection;
  const amount=rows.reduce((sum,row)=>sum+row.count*row.size,selection.loose||0);
  const weighed=selection.loose?[(itemLabel().trim()?itemLabel().trim()+' · ':'')+
    describeLoose(lastBefore.plan,lastBefore.quote.loose,fmt,money)+' · '+money(lastBefore.plan.looseCost)]:[];
  const text=['Tolu · '+money(lastBefore.cost)+(examplePrices()?' · '+t.sample:''),
    ...(amount<need?[fmt(need-amount,unit)+' '+t.short]:[]),
    ...lastBefore.items.map(o=>o.qty+' × '+o.name+' @ '+money(o.price)),...weighed].join('\n');
  try{
    if(navigator.share)await navigator.share({title:'Tolu',text});
    else {await navigator.clipboard.writeText(text);$('hand-msg').textContent=t.copied;}
  }catch(e){if(e.name!=='AbortError')$('hand-msg').textContent=text;}
};
mountLanguages($('language'),()=>{stopSpeech();draw();});
const showSample=mountAssist($('assist'),{kind:'packs',book:match?null:shelfBook,onResult:importDraft,onManual:enterManually});
const stopSpeech=bindSpeech($('speak'),()=>selection);
const setCounterPlan=mountCounter(()=>{
  stopSpeech();
  if(!selection)update(false);
});
window.addEventListener('pageshow',e=>{if(e.persisted&&!document.body.hidden){$('language').value=getLang();draw();}});
draw();
$('picker').inert=false;
// This public link can open a recorded request. No data enters the shelf
// unless the shopper accepts it, and no model runs without a separate tap.
const sampleURL=new URL(location.href);
if(sampleURL.searchParams.has('note')){
  const code=sampleURL.searchParams.get('note');
  sampleURL.searchParams.delete('note');
  history.replaceState(history.state,'',sampleURL);
  if(!match&&shelfBook.has(code))showSample(code);
}
