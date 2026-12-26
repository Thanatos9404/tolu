import {getLang,mountLanguages} from '../lib/language.js';
import {familyErrand,shelfChoices} from '../lib/errand.js';
import {totals,money} from '../lib/list.js';
import {listWords} from '../list/words.js';
import {familyWords} from './family-words.js';
const $=id=>document.getElementById(id);
const set=(id,txt)=>{$(id).textContent=txt;};
const video=$('short');

function calculate() {
  const code=getLang(), t=familyWords[code];
  const choice=document.querySelector('input[name="amount"]:checked').value;
  const list=familyErrand(code,choice);
  const {total,subtotal,balance}=totals(list);
  const price=shelfChoices[choice];
  set('tea',price===null?'?':money(price));
  set('label',total==null?t.chips:t.total);
  set('subtotal',money(total??subtotal));
  set('result',total==null?t.cap.replace('{amount}',money(list.budget-subtotal)):
    balance<0?t.over.replace('{amount}',money(-balance)):t.fits);
  $('answer').classList.toggle('over',balance<0);
  $('sample').href='/list/?demo='+choice+'&lang='+code;
}
function localize(){
  const code=getLang(), t=familyWords[code], l=listWords(code);
  document.title=t.title+' · Tolu';
  $('language').setAttribute('aria-label',l.language);
  $('play').setAttribute('aria-label',t.film);
  video.setAttribute('aria-label',t.film);
  $('unknown').previousElementSibling.setAttribute('aria-label',t.unpriced);
  for(const node of document.querySelectorAll('[data-i]'))node.textContent=t[node.dataset.i];
  for(const [id,label] of Object.entries({packs:l.packs,list:l.nav,bill:l.bill,privacy:l.privacy})){
    $(id).textContent=label;
    if(id!=='privacy')$(id).href='/'+id+'/?lang='+code;
  }
  $('own').href='/list/?note=1&lang='+code;
  document.querySelector('.brand').href='/?lang='+code;
  calculate();
}
function mediaError(){
  $('play').hidden=false;
  $('fail').hidden=false;
}
function availability(){
  $('play').hidden=!navigator.onLine||!video.paused;
  if(!navigator.onLine){
    video.pause();
    $('fail').hidden=true;
    document.querySelector('details').open=true;
  }
}
$('play').addEventListener('click',async()=>{
  if(video.error)video.load();
  try {await video.play();} catch {mediaError();}
});
video.addEventListener('play',()=>{$('play').hidden=$('fail').hidden=true;});
video.addEventListener('ended',()=>{$('play').hidden=false;});
video.addEventListener('error',mediaError);
window.addEventListener('offline',availability);
window.addEventListener('online',availability);
window.addEventListener('pagehide',()=>video.pause());
for(const radio of document.querySelectorAll('input[name="amount"]'))radio.addEventListener('change',calculate);
mountLanguages($('language'),localize);
localize();availability();
if ('serviceWorker' in navigator)navigator.serviceWorker.register('/sw.js').catch(()=>{});
