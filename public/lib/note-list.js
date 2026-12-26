import { billLimits, normalDigits } from './audit.js';

// Split a checklist on the device. Numbers next to a unit, an unmarked
// leading number and a brand like '5 Star' all stay in the name. Only an
// explicit multiplication sign sets a count. No price enters from a note.
export const maxNote = Object.freeze({ text:950, rows:12, qty:999 });
const fail = code => { throw new Error(code); };
export function checkNote(input) {
  if (typeof input !== 'string' || !input.trim()) fail('empty');
  if (input.length > maxNote.text) fail('limit');
  const digits = normalDigits(input);
  if (/@|https?:\/\/|www\.|(?:\d[ \t.()+-]*){9}|[\u202A-\u202E\u2066-\u2069]/iu.test(digits)) fail('private');
  return input.trim();
}
export function checkedEntry(label, count) {
  if (typeof label !== 'string') fail('invalid');
  const name = label.trim().replace(/[ \t]+/g,' '), qty = normalDigits(count).trim();
  if (name.length > billLimits.name) fail('tooLong');
  if (!/\p{L}/u.test(name) || /[\p{Cc}<>]/u.test(name)) fail('invalid');
  checkNote(name);
  if (/\p{Sc}|(?:^|\s)(?:rs\.?|inr)\s*\d|रुपये|रुपए|रुपया|पैसे/iu.test(normalDigits(name))) fail('prices');
  if (!/^[1-9]\d{0,2}$/.test(qty) || Number(qty) > maxNote.qty) fail('invalid');
  return { name, qty:Number(qty) };
}
export function splitNote(input) {
  const lines = checkNote(input).split(/\r\n?|\n|\u2028|\u2029/).map(l => l.trim()).filter(Boolean);
  if (lines.length > maxNote.rows) fail('tooMany');
  return lines.map(line => {
    const clean = line.replace(/^(?:[-•–▪*]|\p{Nd}{1,2}[.)])\s+/u,'').replace(/^\[[xX ]?\]\s+/u,'');
    // Reject marked fractions and negative counts as a whole. Treat leading
    // '2xMilk' as two while keeping an ordinary '1.5 kg' in the label.
    if (/^(?:[-−]\s*\p{Nd}+|\p{Nd}+[.,\/]\p{Nd}+)\s*[×*x]|(?:[×*]|\sx)\s*(?:[-−]\s*\p{Nd}+|\p{Nd}+[.,\/]\p{Nd}+)\s*$/iu.test(clean)) fail('whole');
    const first = /^(\p{Nd}+)\s*[×*xX]\s*(.+)$/u.exec(clean);
    const last = /^(.+?)\s*(?:[×*]|\s[xX])\s*(\p{Nd}+)$/u.exec(clean);
    if (first && last) fail('invalid');
    // Unsigned integer counts only. Preserve an ordinary weight in the label.
    if (first) return checkedEntry(first[2],first[1]);
    if (last) return checkedEntry(last[1],last[2]);
    return checkedEntry(clean,'1');
  });
}
export function noteKey(value) {
  return normalDigits(value).toLowerCase().replace(/\s+/gu,'').normalize('NFC');
}
export function checkBatch(input, slots) {
  if (!Array.isArray(input)||!input.length) fail('invalid');
  if (input.length > maxNote.rows) fail('tooMany');
  if (input.length > slots) fail('errRows');
  return input.map(x=>({...checkedEntry(x?.name,x?.qty), price:null, checked:false}));
}
