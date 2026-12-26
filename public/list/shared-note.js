import {parseMoney,parseQuantity} from '../lib/audit.js';
import {languages} from '../lib/language.js';
import {listText} from '../lib/list.js';
import {checkNote,checkedEntry,maxNote,splitNote} from '../lib/note-list.js';
import {listWords} from './words.js';

const formats=Object.keys(languages).map(listWords);
const sep=' · ';
const fail=code=>{throw new Error(code);};

// Only called for a row from an exact Tolu export. Keep ordinary checks
// on the name, but accept the same precise quantities as the manual editor.
export function sharedEntry(label,quantity) {
  const {name}=checkedEntry(label,'1');
  const qty=parseQuantity(quantity);
  if(qty===null)fail('invalid');
  return {name,qty};
}

// A Tolu checklist is a person-readable message. Only treat it as an
// export if the rows, amounts and totals reproduce the message exactly.
// Keep prices on this device while checking the format, then drop them.
export function sharedNote(source) {
  const text=checkNote(source).replace(/\r\n?/g,'\n');
  const lines=text.split('\n'), first=lines[0];
  // A message cannot prove the scale step, stock, minimum, or consent
  // to mix. Never turn that order into editable list rows or upload it.
  if (formats.some(t=>['Tolu'+sep+t.title,'Tolu'+sep+t.title+sep+t.sample].some(
      title=>first===title+sep+t.weighed))) fail('weighed');
  const words=formats.find(t=>first==='Tolu'+sep+t.title||first==='Tolu'+sep+t.title+sep+t.sample);
  if (!words) {
    // A damaged header or a partial copy should never add the heading,
    // totals, or quantities written inside a product name as groceries.
    if (lines.some(line=>/^\s*Tolu\s*[·:|–—-]/iu.test(line) ||
        (/^\s*[☑☐]/u.test(line) && line.includes(sep)) ||
        formats.some(t=>[t.total,t.knownTotal,t.pricesToCheck].some(label=>line.startsWith(label+sep))))) fail('shared');
    return null;
  }
  const rows=lines.slice(1).filter(line=>/^[☐☑] /u.test(line));
  if (!rows.length) fail('shared');
  if (rows.length>maxNote.rows) fail('tooMany');
  let items,canonical;
  try {
    items=rows.map(line=>{
      const checked=line.startsWith('☑ ');
      const bits=line.slice(2).split(sep);
      const last=bits.pop();
      if (last===words.checkPrice) {
        const label=bits.pop(), prefix=words.qty+' ';
        if (checked||!label?.startsWith(prefix)) fail('shared');
        return {name:bits.join(sep),qty:parseQuantity(label.slice(prefix.length)),price:null,checked};
      }
      const m=/^([0-9.]+) × (₹[0-9.,]+)(?: = ₹[0-9.,]+)?$/u.exec(last);
      if (!m) fail('shared');
      return {name:bits.join(sep),qty:parseQuantity(m[1]),price:parseMoney(m[2]),checked};
    });
    canonical=listText({items,budget:null,sample:first!=='Tolu'+sep+words.title},words);
  } catch { fail('shared'); }
  if (canonical!==text) fail('shared');
  return items.map(({name,qty,checked})=>{
    const row=sharedEntry(name,qty);
    if(first!=='Tolu'+sep+words.title)row.example=true;
    return checked ? {...row,completed:true} : row;
  });
}

// Plain checklists copied from a notes app often include finished goods.
// Preserve their status for review, never silently treat them as new needs.
export function splitChecklist(source) {
  return sharedNote(source) || plainLines(source);
}
export function reviewChecklist(source) {
  const shared=sharedNote(source);
  if (shared) return {items:shared,mode:'shared'};
  return {items:plainLines(source,{reviewCounts:true}),mode:'local'};
}
function plainLines(source,options) {
  const lines=source.split(/\r\n?|\n|\u2028|\u2029/).map(l=>l.trim()).filter(Boolean);
  if (lines.length>maxNote.rows) fail('tooMany');
  return lines.map(line=>{
    const mark=/^(?:(?:[-•–▪*]|\p{Nd}{1,2}[.)])\s+)?(\[[xX ]?\]|[☐☑□✅✓✔])\uFE0F?\s*(.*)$/u.exec(line);
    const [row]=splitNote(mark?mark[2]:line,options);
    return mark&&/[xX☑✅✓✔]/u.test(mark[1]) ? {...row,completed:true} : row;
  });
}
