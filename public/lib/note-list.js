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
// A bare number can be a price, a brand or a size. Only offer a choice
// for a short, ordinary product name or an explicit count noun. A choice
// is a preview. It never changes the draft quantity on its own.
const groceries = new Set((
  'milk soap soaps egg eggs tea bread banana bananas onion onions potato potatoes tomato tomatoes apple apples lemon lemons curd '+
  'दूध साबुन साबण अंडा अंडे अंडी चाय चहा प्याज़ प्याज आलू केला केले कांदे बटाटे '+
  'দুধ সাবান ডিম চা আলু কলা পেঁয়াজ '+
  'દૂધ સાબુ ઈંડાં ચા કેળાં બટાકા '+
  'ಹಾಲು ಸಾಬೂನು ಮೊಟ್ಟೆ ಚಹಾ ಬಾಳೆಹಣ್ಣು ಈರುಳ್ಳಿ '+
  'പാൽ സോപ്പ് മുട്ട ചായപ്പൊടി പഴം ഉള്ളി '+
  'କ୍ଷୀର ସାବୁନ ଅଣ୍ଡା ଚା ଆଳୁ କଦଳୀ '+
  'ਦੁੱਧ ਸਾਬਣ ਅੰਡੇ ਚਾਹ ਆਲੂ ਕੇਲੇ '+
  'பால் சோப்பு முட்டை தேயிலை வாழைப்பழம் வெங்காயம் '+
  'పాలు సబ్బు గుడ్లు అరటిపండ్లు ఉల్లిపాయలు'
).normalize('NFC').split(' '));
const containers = new Set((
  'pack packs packet packets pkt pkts pouch pouches bottle bottles bar bars carton cartons piece pieces pcs box boxes '+
  'पैकेट पैकेट्स पैक पाउच बोतल बोतलें डिब्बे पाकीट पाकिटे बाटल्या '+
  'প্যাকেট বোতল પેકેટ બોટલ ಪ್ಯಾಕೆಟ್ ಬಾಟಲಿ പാക്കറ്റ് കുപ്പി ପ୍ୟାକେଟ ବୋତଲ '+
  'ਪੈਕਟ ਬੋਤਲ பாக்கெட் பாட்டில் ప్యాకెట్ ప్యాకెట్లు సీసాలు'
).normalize('NFC').split(' '));
export function countChoice(name) {
  const parts=name.trim().split(/\s+/u);
  if (parts.length<2 || parts.length>3) return null;
  const key=parts.map(s=>s.normalize('NFC').toLowerCase());
  // Do not read a trailing bare number as a count. It may be a price.
  const index=parts.length===3 && containers.has(key[2]) ? 1 : 0;
  if (!/^\p{Nd}{1,3}$/u.test(parts[index])) return null;
  const digits=normalDigits(parts[index]);
  if (!/^[1-9]\d{0,2}$/.test(digits) || Number(digits)<2) return null;
  const product=index===1 ? 0 : parts.length-1;
  if (parts.length===3 && !containers.has(key[index+1])) return null;
  if (!groceries.has(key[product])) return null;
  return {name:parts[product],qty:Number(digits)};
}
export function splitNote(input,{reviewCounts=false}={}) {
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
    const item=checkedEntry(clean,'1');
    const choice=reviewCounts && countChoice(item.name);
    return choice ? {...item,choice} : item;
  });
}
export function noteKey(value) {
  return normalDigits(value).toLowerCase().replace(/\s+/gu,'').normalize('NFC');
}
export function checkBatch(input, slots, validate=checkedEntry) {
  if (!Array.isArray(input)||!input.length) fail('invalid');
  if (input.length > maxNote.rows) fail('tooMany');
  if (input.length > slots) fail('errRows');
  return input.map(x=>({...validate(x?.name,x?.qty), price:null, checked:false}));
}
