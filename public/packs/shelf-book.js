import { shelfSamples } from '../lib/shelf-samples.js';
import { exampleWords, sampleAction } from '../lib/example-words.js';
import { getLang, langTag } from '../lib/language.js';

const title = () => sampleAction[getLang()];
const has = code => Object.hasOwn(shelfSamples,code);

// Loading a language or inspecting a saved answer is a local action. The
// live button below is the only path from this view to an API request.
function entry({ pane, heading, code, dialog, focusStep, show, process, button, el, row, picker, api, preview, t, back }) {
  const w=exampleWords[getLang()];
  const language=picker(has(code)?code:getLang());
  let chosen=language.value;
  const label=el('label','',w.exampleLanguage+' (23)');
  label.append(language);
  const area=el('textarea','shelf-note');
  area.rows=4;
  area.dir='auto';
  area.maxLength=950;
  area.setAttribute('aria-label',w.exampleNote);
  const note=el('div','shelf-actions');
  const live=el('div','shelf-actions');
  live.dataset.online='';
  const savedHint=el('p','',w.savedHint), liveHint=el('p','',w.liveHint);
  savedHint.id=heading.id+'-saved';liveHint.id=heading.id+'-live';
  const saved=button(w.savedDraft,()=>{
    const sample=shelfSamples[chosen];
    if(area.value!==sample.text)return;
    show();
    preview(sample,null,restore,sample.text,chosen);
    focusStep();
  },'tolu-primary');
  saved.setAttribute('aria-describedby',savedHint.id);
  const send=button(w.liveButton,()=>{
    if(!area.value.trim()){area.focus();show(t.emptyText,true);return;}
    const input=area.value.trim(),origin=area.value===shelfSamples[chosen].text?'sample':'edited';
    process(async signal=>{
      const result=await api('read',{kind:'packs',text:input},signal);
      if(!signal.aborted)preview(result,null,restore,input,null,origin);
    },t.reading);
  });
  send.setAttribute('aria-describedby',liveHint.id);
  const reset=button(t.sample,()=>confirmReplace(chosen),'tolu-sample');
  const controls=el('div','shelf-choices');
  note.append(saved,savedHint);
  live.append(send,liveHint);
  controls.append(note,live,reset);
  const ask=el('div','shelf-confirm');
  ask.hidden=true;
  ask.setAttribute('role','group');
  ask.setAttribute('aria-label',w.replaceNote);
  const editable=()=>{
    const edited=area.value!==shelfSamples[chosen].text;
    note.hidden=edited;
    reset.hidden=!edited;
    live.hidden=!navigator.onLine;
    area.lang=edited?'':langTag(chosen);
    send.classList.toggle('tolu-primary',edited);
  };
  const select=next=>{
    chosen=language.value=next;
    area.value=shelfSamples[chosen].text;
    area.scrollTop=0;
    language.lang=langTag(chosen);
    editable();show();
  };
  function confirmReplace(next){
    // Changing a select or going back should never silently erase an edit.
    language.value=chosen;
    const finish=()=>{
      ask.hidden=true;controls.hidden=false;
      area.readOnly=false;language.disabled=false;
      language.focus();
    };
    const yes=button(t.sample,()=>{finish();select(next);},'tolu-primary');
    const no=button(t.back,()=>{finish();area.focus();});
    ask.replaceChildren(el('p','',w.replaceNote),row(no,yes));
    ask.hidden=false;controls.hidden=true;
    area.readOnly=true;language.disabled=true;
    no.focus();
  }
  language.addEventListener('change',()=>{
    const next=language.value;
    if(area.value!==shelfSamples[chosen].text && area.value.trim())confirmReplace(next);
    else select(next);
  });
  area.addEventListener('input',()=>{editable();show();});
  function restore(){
    if(!dialog.open)return;
    heading.textContent=w.exampleNote;
    heading.removeAttribute('aria-describedby');
    pane.replaceChildren(label,area,controls,ask);
    if(back)pane.append(button(t.back,back,'tolu-sample'));
    editable();show();focusStep();
  }
  select(chosen);
  restore();
}

export const shelfBook={entry,has,title,tag:langTag,
  badge:()=>exampleWords[getLang()].fromSample,
  hint:()=>exampleWords[getLang()].savedHint
};
