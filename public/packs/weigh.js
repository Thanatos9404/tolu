// Optional Pack Picker controls. A unit comparison printed by a retailer
// never creates a loose offer. The shopper supplies a rate and a scale step.
import {parseMoney, parseQuantity, normalDigits, lineAmount} from '../lib/audit.js';
import {reviewWeight} from '../lib/weigh-order.js';
import {looseWords} from '../lib/loose-words.js';
import {weighReview} from '../lib/weigh-review.js';
import {getLang} from '../lib/language.js';
import {listWords} from '../list/words.js';
import {tripWords} from '../lib/trip-words.js';

const $=id=>document.getElementById(id);
const el=(tag,cls='',text='')=>{const n=document.createElement(tag);n.className=cls;n.textContent=text;return n;};
const fields=['rate','step','minimum','stock'];
const control=k=>$('weigh-'+k);
export const weighing=s=>s.weigh?.enabled===true&&['g','kg'].includes(s.unit);
export const scale=(rate='',step='')=>({enabled:true,rate,step,minimum:'',stock:'',mix:false});
export function validScale(s){
  return s.weigh==null||(['g','kg'].includes(s.unit)&&typeof s.weigh.enabled==='boolean'&&
    typeof s.weigh.mix==='boolean'&&fields.every(k=>typeof s.weigh[k]==='string'&&s.weigh[k].length<=15));
}

export function showScale(s,t,linked){
  const enabled=weighing(s),w=looseWords[getLang()];
  for(const n of document.querySelectorAll('[data-w]'))n.textContent=w[n.dataset.w];
  $('weigh-section').hidden=!['g','kg'].includes(s.unit);
  $('weigh').checked=enabled;
  $('weigh').setAttribute('aria-expanded',String(enabled));
  $('weigh-fields').hidden=!enabled;
  $('weigh-sample').hidden=linked||s.source==='rice';
  $('weigh-mix').checked=enabled&&s.weigh.mix;
  for(const key of fields){
    const value=s.weigh?.[key]||'';
    if(control(key).value!==value)control(key).value=value;
    control(key).disabled=!enabled;
  }
  $('addpack').hidden=s.offers.length>=(enabled?5:6);
  document.querySelector('[data-i="compare"]').textContent=enabled?w.compare:t.compare;
  document.querySelector('[data-i="why"]').textContent=enabled?w.why:t.why;
}

export function bindScale({current,remember,changed,render,mix,rehearse}){
  $('weigh').onchange=()=>{
    remember();
    const s=current();
    s.weigh={...(s.weigh||scale()),enabled:$('weigh').checked,mix:false};
    changed();render();
    if(weighing(s)&&!s.weigh.rate)control('rate').focus();
  };
  $('weigh-sample').onclick=rehearse;
  for(const key of fields)control(key).oninput=()=>{
    if(!weighing(current()))return;
    current().weigh[key]=control(key).value;
    changed();
  };
  $('weigh-mix').onchange=()=>{
    const s=current();
    if(!weighing(s))return;
    remember();s.weigh.mix=$('weigh-mix').checked;
    mix();
  };
}

function fail(key,field){
  throw Object.assign(Error(key),{field,scaleError:true});
}
export function readScale(s,offers){
  if(!offers.length||offers.length>5)fail('packsError',$('offers').querySelector('[data-key="size"]'));
  const {rate,step,minimum,stock,mix}=s.weigh;
  function grams(value,key,zero=false){
    if(zero&&/^0+(?:\.0{0,3})?$/.test(normalDigits(value).trim()))return 0;
    let n;
    try{n=parseQuantity(value);}catch{}
    if(!Number.isInteger(n)||n<1||n>100000)fail(key+'Error',control(key));
    return n;
  }
  let paise;
  try{paise=parseMoney(rate);}catch{}
  if(!paise||paise>100000000)fail('rateError',control('rate'));
  const increment=grams(step,'step');
  const min=minimum.trim()?grams(minimum,'minimum'):increment;
  if(min%increment)fail('minimumError',control('minimum'));
  if(min*paise<500)fail('tinyError',control('minimum'));
  const available=stock.trim()?grams(stock,'stock',true):null;
  return {loose:{rate:paise,step:increment,minimum:min,stock:available},allowMix:mix===true};
}

export function showComparison(input,result,t,fmt,money){
  const w=looseWords[getLang()],target=$('weigh-choices');
  target.replaceChildren();
  const option=(label,p)=>{
    const card=el('div','weight-option');
    const title=el('span','quote',label);
    if(p)title.append(el('small','',fmt(p.quantity,'g')));
    card.append(title,el('span','sum',p?money(p.cost):t.noStock));
    if(p&&result.withinBudget&&p.cost===result.best.cost&&p.quantity===result.best.quantity&&
       p.loose===result.best.loose)card.classList.add('winner');
    target.append(card);
  };
  option(w.packOnly,result.packOnly);
  option(w.looseOnly,result.looseOnly);
  const best=result.best;
  if(input.allowMix&&best?.loose&&best.counts.some(Boolean))option(w.mixed,best);
  $('math').replaceChildren(el('p','',w.explain),el('p','',weighReview[getLang()].quote));
  $('why').hidden=false;
}

export function describeLoose(plan,offer,fmt,money){
  return looseWords[getLang()].looseLine.replace('{weight}',fmt(plan.loose,'g')).replace('{rate}',money(offer.rate));
}

export function reviewMessage(error,t){
  const code=getLang(),r=weighReview[code],l=listWords(code);
  if(error.code==='weighed')return r.conflict;
  if(error.code==='name'||(error.code==='invalid'&&error.field==='items.weigh'))return l.itemError;
  if(error.code==='rows')return l.errRows;
  if(error.code==='large')return l.errLarge;
  if(error.scaleError||error.field instanceof Element)return tripWords[code].expired;
  return ({
    expired:tripWords[code].expired,'different-item':r.different,'unknown-weight':r.different,
    'existing-order':r.conflict,picked:l.locked,'empty-order':r.different,'missing-name':r.needName
  })[error.message]||t.noStorage;
}

// Open a fresh projection on each tap. Closing, going back or changing any
// figure leaves both My list and the checkout basket as they were.
export function reviewOrder({mode,quote,fmt,money,t,match,save}){
  const d=$('weight-dialog'),code=getLang(),r=weighReview[code],l=listWords(code);
  if(d.open)return;
  const forList=mode==='list';
  let q,order,pending;
  try{
    q=quote();
    if(!q.name)throw Error('missing-name');
    order=reviewWeight(q);
    if(forList||match)pending=order.list(sessionStorage,match?.id);
  }catch(error){
    $('hand-msg').textContent=reviewMessage(error,t);
    if(error.message==='missing-name')$('item').focus();
    return;
  }
  const detail=$('weight-detail'),warning=$('weight-error');
  const title=$('weight-title'),accept=$('weight-accept'),cancel=$('weight-cancel');
  title.textContent=forList?tripWords[code].review:t.check;
  cancel.textContent=l.cancel;
  $('weight-example').hidden=!q.example;
  $('weight-example').textContent=t.sample;
  detail.replaceChildren();warning.hidden=true;
  const addGroup=(heading,rows)=>{
    if(!rows?.length)return;
    detail.append(el('h3','',heading));
    const lines=el('div','weight-lines');
    for(const row of rows){
      const line=el('div','weight-item');
      const n=el('span','');
      n.append(el('bdi','',row.name));
      const known=row.price!=null;
      const loose=row.weigh?.kind==='loose';
      n.append(el('small','',loose?describeLoose({loose:row.weigh.grams},row.weigh,fmt,money):
        String(row.qty)+(known?' × '+money(row.price):'')));
      line.append(n,el('b','',known?money(lineAmount(row.qty,row.price)):'—'));
      lines.append(line);
    }
    detail.append(lines);
  };
  if(forList&&!pending.repeat)addGroup(l.previous,pending.previous);
  const opening=forList&&pending.repeat?l.previous:l.latest;
  addGroup(opening,order.rows);
  const total=(label,cost)=>{
    const row=el('div','weight-total');
    row.append(el('span','',label),el('strong','',money(cost)));
    detail.append(row);
  };
  total(t.total+' · '+fmt(order.quantity,'g'),order.cost);
  if(forList){
    const {before,similar,sums,locked,overBy}=pending;
    if(!pending.repeat)addGroup(l.previous,similar.map(i=>before.items[i]));
    if(sums.unpriced){
      total(l.knownTotal,sums.subtotal);
      detail.append(el('p','',l.pricesToCheck+' · '+sums.unpriced));
    }else total(l.total,sums.total);
    if(locked)detail.append(el('p','weight-warn',l.locked));
    if(overBy)detail.append(el('p','weight-warn',r.moreThan.replace('{amount}',money(overBy))));
  }
  const gap=Math.max(order.missing,pending?.shortage||0);
  const short=$('weight-short'),existing=$('weight-similar');
  const less=short.querySelector('input'),both=existing.querySelector('input');
  short.hidden=!gap;
  short.querySelector('span').textContent=r.takeLess.replace('{amount}',fmt(gap,'g'));
  existing.hidden=!(forList&&!pending.repeat&&pending.similar.length);
  existing.querySelector('span').textContent=r.also;
  less.checked=both.checked=false;
  const refresh=()=>{accept.disabled=!warning.hidden||(forList&&!pending.canSave)||
      (!short.hidden&&!less.checked)||(!existing.hidden&&!both.checked);};
  less.onchange=both.onchange=refresh;
  accept.textContent=!forList?t.check:pending.repeat?l.nav:pending.previous.length?l.replace:r.save;
  refresh();
  cancel.onclick=()=>d.close();
  accept.onclick=()=>{
    refresh();
    if(accept.disabled)return;
    try{
      const latest=quote();
      const flags={confirmed:true,acceptShort:less.checked,allowAlongside:both.checked};
      if(!forList&&match){
        const now=order.list(sessionStorage,match.id);
        if(now.shortage!==pending.shortage||JSON.stringify(now.before)!==JSON.stringify(pending.before))throw Error('expired');
      }
      save();
      if(forList)pending.save(latest,flags);
      else order.toBill(sessionStorage,latest,flags);
      accept.disabled=true;
      d.close();
      location.assign((forList?'/list/?lang=':'/bill/?cart=1&lang=')+code);
    }catch(error){
      warning.hidden=false;
      warning.textContent=reviewMessage(error,t);
      refresh();
      warning.scrollIntoView({block:'nearest'});
    }
  };
  d.onclose=()=>{accept.onclick=cancel.onclick=less.onchange=both.onchange=null;};
  d.showModal();d.scrollTop=0;
}
