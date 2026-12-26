// This is a small fixed demonstration. Private baskets, household spending
// and arbitrary item names never enter its links.
import { noteWords } from '../list/note-words.js';
import { splitNote } from './note-list.js';
import { checkedList } from './list.js';

export const shelfChoices=Object.freeze({tea:null, fit:6400, gap:6900});
export function familyErrand(code,variant='tea') {
  if (!Object.hasOwn(shelfChoices,variant)) throw new TypeError('Unknown example');
  const {example}=Object.hasOwn(noteWords,code)?noteWords[code]:noteWords.en;
  const prices=[3100,3400,shelfChoices[variant]];
  const items=splitNote(example).map((row,i)=>({
    ...row, checked:false, price:prices[i],
    // The note asks for both pouches. Cutting this to one would change the request.
    ...(i===0?{keepQty:true}:{})
  }));
  return checkedList({sample:true,budget:16000,items});
}
