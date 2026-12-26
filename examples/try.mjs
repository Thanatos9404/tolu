// Local single-shot demonstration. Only synthetic data is sent, and only
// when --live is explicit. Never runs in the browser or in normal tests.
import { readFile } from 'node:fs/promises';
import { plannedBasket, sample } from './basket.mjs';
import { audit } from '../public/lib/audit.js';
import { extract, flagTerms, readBill } from '../src/sarvam.js';

const live=process.argv.includes('--live');
const key=process.env.SARVAM_API_KEY;
if (live&&!key) throw new Error('Set SARVAM_API_KEY to try the live demo.');
const text='मुझे 7 किलो आटा चाहिए, बजट 400 रुपये। 2 किलो 119 में, 5 किलो 278 में और 10 किलो 501.50 रुपये में।';
const draft=live?await extract(key,'packs',text):sample;
console.log(live?'Live Hindi extraction':'Offline fixture',draft);
const terms=live?await flagTerms(key,text):{};
if(live) console.log('Price conditions and incompatible products',terms);
const {best,expected}=plannedBasket(draft,terms);
console.log('Pack counts in shelf order',best.counts,'Pay ₹'+best.cost/100);
console.log('The selected rows, in paise',expected);
const bill=live?await readBill(key,await readFile(new URL('../public/assets/bill.jpg',import.meta.url))):
  {items:[{name:'Atta 5 kg',qty:1,price:27800},{name:'Atta 2 kg',qty:2,price:11900}],total:51600,fees:0,discount:0};
console.log('Receipt vs planned basket, in paise',audit({...bill,expected}));
