// Local single-shot demonstration. Only synthetic data is sent, and only
// when --live is explicit. Never runs in the browser or in normal tests.
import { readFile } from 'node:fs/promises';
import { solve } from '../public/lib/optimizer.js';
import { audit } from '../public/lib/audit.js';
import { extract, flagTerms, readBill } from '../src/sarvam.js';

const live=process.argv.includes('--live');
const key=process.env.SARVAM_API_KEY;
if (live&&!key) throw new Error('Set SARVAM_API_KEY to try the live demo.');
const text='मुझे 7 किलो आटा चाहिए, बजट 400 रुपये। 2 किलो 119 में, 5 किलो 278 में और 10 किलो 501.50 रुपये में।';
const sample={name:'Atta',need:7000,budget:40000,unit:'g',offers:[{size:2000,price:11900},{size:5000,price:27800},{size:10000,price:50150}]};
const draft=live?await extract(key,'packs',text):sample;
console.log(live?'Live Hindi extraction':'Offline fixture',draft);
if(live) console.log('Price conditions and incompatible products',await flagTerms(key,text));
const best=solve(draft).best;
if(!best) throw new Error('No basket meets this target');
console.log('Pack counts in order',best.counts,'Pay ₹'+best.cost/100);
const expected=[{name:'Atta 5 kg',qty:1,price:27800},{name:'Atta 2 kg',qty:1,price:11900}];
const bill=live?await readBill(key,await readFile(new URL('../public/assets/bill.jpg',import.meta.url))):
  {items:[expected[0],{...expected[1],qty:2}],total:51600,fees:0,discount:0};
console.log('Receipt vs planned basket, in paise',audit({...bill,expected}));
