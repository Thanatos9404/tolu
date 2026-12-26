import { weighReview } from '../lib/weigh-review.js';
import { getLang } from '../lib/language.js';
import { billLimits } from '../lib/audit.js';
import { sharedNote, sharedEntry, reviewChecklist } from './shared-note.js';
import { maxNote, checkNote, checkedEntry, checkBatch, noteKey } from '../lib/note-list.js';
import { noteWords } from './note-words.js';
import { clipWords, savedVoice } from './saved-clip.js';
import { listWords } from './words.js';

const words=()=>noteWords[getLang()]||noteWords.en;
function error(e) {
  const code=({too_many:'tooMany',too_large:'limit',prices:'noPrices'})[e.message]||e.message;
  if (code==='weighed') return weighReview[getLang()].fixed;
  if (code==='errRows') return listWords(getLang()).errRows;
  if (Object.hasOwn(words(),code)) return words()[code];
}

export function shoppingNotes(current) {
  function entry(ui,resume) {
    const {pane,title,transcript,fromSpeech,focusStep,show,process,button,el,row,api,common}=ui;
    const t=words();
    title.textContent=fromSpeech?common.heard:t.title;
    const area=el('textarea'),label=el('label','',fromSpeech?common.editSpeech:t.hint);
    area.placeholder=t.example;area.dir='auto';area.value=transcript;area.rows=4;
    area.autocomplete='off';area.spellcheck=false;
    // Check the full pasted string. Silently clipping a long note would lose groceries.
    label.append(area);
    const sample=button(common.sample,()=>{area.value=t.example;ui={...ui,origin:'sample'};show();area.focus();},'tolu-sample');
    const back=resume&&button(t.review,resume,'tolu-primary');

    const localReview=source=>{
      const {items,mode}=reviewChecklist(source);
      review(ui,source,items,mode);
    };
    const split=button(t.local,()=>{
      try { localReview(area.value); }
      catch (e) { area.focus();show(error(e)||t.invalid,true); }
    },fromSpeech?'':'tolu-primary');
    const online=button(t.online,()=>{
      let text;
      try {
        text=checkNote(area.value);
        // Tolu exports include prices and completed rows. Keep them local
        // even when someone taps the online action by mistake.
        if (sharedNote(text)) throw new Error('localShare');
        if (/^(?:\s*(?:[-•*]\s+)?)?(?:\[[xX ]?\]|[☑☐✅✓✔□])/mu.test(text)) {
          localReview(text);
          return;
        }
      }
      catch (e) { area.focus();show(error(e)||t.invalid,true);return; }
      process(async signal=>{
        const {draft}=await api('read',{kind:'list',text},signal);
        if(!signal.aborted)review(ui,text,draft?.items);
      },common.reading);
    },fromSpeech?'tolu-primary':'');
    const cloud=el('div','note-cloud');
    cloud.dataset.online='';cloud.hidden=navigator.onLine===false;
    cloud.append(el('p','',t.recognize),online);
    const local=row(...(fromSpeech?[split]:[sample,split]));
    pane.replaceChildren(label);
    const actions=el('div','note-entry-actions');
    if (fromSpeech) actions.append(cloud,el('p','',t.hint),local);
    else actions.append(local,cloud);
    if(back){
      pane.append(back);
      sample.hidden=true;
      area.oninput=()=>{
        back.hidden=area.value!==transcript;
        actions.hidden=!back.hidden;
        show();
      };
      area.oninput();
    }
    pane.append(actions);
    show();
    if(!pane.inert)focusStep();
  }

  function review(ui,source,items,mode='read') {
    const {pane,title,dialog,focusStep,show,button,el,row,onResult}=ui;
    const t=words(), l=listWords(getLang());
    // Revalidate structured results before placing them in editable inputs.
    const validate=mode==='shared'?sharedEntry:checkedEntry;
    const rows=checkBatch(items,maxNote.rows,validate);
    const saved=mode==='example',copy=clipWords[getLang()];
    // A live example can still be edited or sent back to the note editor.
    // Only the prerecorded clip gets the saved Hindi transcript treatment.
    const example=saved||!!ui.origin||items.some(item=>item.example===true);
    const heading=t.review+(example?' · '+l.sample:'');
    const original=el('details','tolu-original'),text=el('p','',source);
    text.dir='auto';text.style.whiteSpace='pre-wrap';
    if(saved)text.lang='hi';
    original.append(el('summary','',saved?copy.transcript:t.note),text);
    const list=el('div','note-rows'), controls=[];
    const existing=new Set(current().items.map(x=>noteKey(x.name)));
    const more=button(t.more,()=>{create({name:'',qty:1});controls.at(-1).name.focus();});
    const edit=button(t.edit,()=>{
      // Reopen the same edited rows when the original note has not changed.
      const saved=[...pane.childNodes];
      entry({...ui,transcript:source,origin:example?'sample':undefined},()=>{
        pane.replaceChildren(...saved);title.textContent=heading;show();focusStep();
      });
      pane.querySelector('textarea').focus();
    });
    const add=button(t.add,()=>{
      const selected=controls.filter(c=>c.keep.checked);
      if (!selected.length) {
        (controls[0]?.keep||more).focus();show(t.choose,true);return;
      }
      const undecided=selected.find(c=>c.pendingCount);
      if(undecided) {
        undecided.box.scrollIntoView({block:'center'});
        undecided.checkCount.focus({preventScroll:true});
        show(t.confirmCount,true);return;
      }
      let active;
      try {
        const lines=selected.map(c=>{
          active=c;
          return c.validate(c.name.value,c.qty.value);
        });
        const result=checkBatch(lines,billLimits.rows-current().items.length,validate);
        dialog.close();onResult(example?result.map(row=>({...row,example:true})):result);
      } catch(e) {
        if(e.message==='errRows')add.focus();
        else {
          let field=active?.name;
          try { checkedEntry(active?.name.value,'1');field=active.qty; }catch{}
          if(field){field.setAttribute('aria-invalid','true');field.focus();}
        }
        const qtyMessage=active?.validate===sharedEntry?l.errQty:t.numbers;
        show(active?.qty===document.activeElement&&e.message!=='errRows'?qtyMessage:error(e)||t.invalid,true);
      }
    },'tolu-primary');
    function refresh() {
      const seen=new Set(existing);
      for (const c of controls) {
        const key=noteKey(c.name.value);
        const duplicate=!!key&&seen.has(key);
        if (duplicate&&!c.duplicate)c.keep.checked=false;
        else if (!duplicate&&c.duplicate&&!c.touched)c.keep.checked=true;
        c.duplicate=duplicate;
        c.warning.hidden=!duplicate&&!c.completed;
        c.box.classList.toggle('skipped',!c.keep.checked);
        c.updateChoice?.();
        if(key&&c.keep.checked)seen.add(key);
      }
      more.hidden=controls.length>=maxNote.rows;
      show();
    }
    function create(item,validateEntry=checkedEntry) {
      const box=el('div','note-item'),keep=el('input'),name=el('input'),qty=el('input');
      const toggle=el('label','note-keep'),product=el('label','',l.item),amount=el('label','',t.count);
      keep.type='checkbox';keep.checked=!item.completed;
      name.value=item.name;name.dir='auto';name.autocomplete='off';
      qty.value=String(item.qty);qty.inputMode=validateEntry===sharedEntry?'decimal':'numeric';qty.autocomplete='off';
      toggle.append(keep,el('span','',t.choose));product.append(name);amount.append(qty);
      const warning=el('p','note-duplicate',item.completed?t.completed:t.duplicates);
      const c={box,name,qty,keep,warning,validate:validateEntry,completed:item.completed,touched:item.completed};controls.push(c);
      keep.onchange=()=>{c.touched=true;refresh();};
      for (const field of [name,qty])field.oninput=()=>{
        field.removeAttribute('aria-invalid');refresh();
      };
      const remove=button(t.remove,()=>{
        const index=controls.indexOf(c);
        box.remove();controls.splice(index,1);refresh();
        (controls[index]?.name||controls.at(-1)?.name||more).focus();
      },'note-remove');
      const head=el('div','note-head'),fields=el('div','note-fields');
      head.append(toggle,remove);fields.append(product,amount);
      box.append(head,fields,warning);
      if (item.choice) {
        // The two choices are reversible. A shopper can also type a
        // different name or quantity. Never apply an old choice over edits.
        const {choice}=item;
        const group=el('div','note-count-choice');
        group.setAttribute('role','group');
        group.setAttribute('aria-label',t.confirmCount);
        let answer=null;
        function choose(value) {
          answer=value;
          name.value=value.name;
          qty.value=String(value.qty);
          refresh();
          if(!keep.checked)keep.focus();
        }
        const use=button(choice.qty+' × '+choice.name,()=>choose(choice));
        const retain=button(t.keepName,()=>choose(item));
        group.append(el('p','',t.confirmCount),use,retain);
        box.append(group);
        c.checkCount=use;
        c.updateChoice=()=>{
          const matches=value=>name.value===value.name && qty.value===String(value.qty);
          if (answer&&!matches(answer))answer=null;
          group.hidden=!keep.checked||(!answer&&!matches(item));
          c.pendingCount=!group.hidden&&!answer;
          use.setAttribute('aria-pressed',String(answer===choice));
          retain.setAttribute('aria-pressed',String(answer===item));
        };
      }
      list.append(box);refresh();
    }
    title.textContent=heading;
    rows.forEach((x,i)=>create({...x,completed:items[i].completed===true,choice:mode==='local'&&items[i].choice},validate));
    pane.replaceChildren(el('p','',t.prices),original,list,more,saved?add:row(edit,add));
    if(!pane.inert)focusStep();
  }
  function example(ui) {
    const {title,pane,button,el}=ui;
    const copy=clipWords[getLang()];
    title.textContent=copy.saved;
    const transcript=el('p','saved-transcript',savedVoice.transcript);
    transcript.lang='hi';
    pane.replaceChildren(el('p','',copy.info),el('strong','',copy.transcript),transcript,
      button(copy.rows,()=>review(ui,savedVoice.transcript,savedVoice.items,'example'),'tolu-primary'));
  }
  return {entry,words,error,example,clip:()=>clipWords[getLang()]};
}
