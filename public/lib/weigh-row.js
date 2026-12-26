// Validate the minimum information kept on a weighed shopping-list line.
// Only a regular name, quantity and price are passed through to Bill Check.
import {billLimits,BillError} from './audit.js';

function valid(test){
  if(!test)throw new BillError('invalid','items.weigh');
}
export function productName(raw){
  valid(typeof raw==='string'&&!/[\p{Cc}\u2028\u2029\u202a-\u202e\u2066-\u2069]/u.test(raw));
  const name=raw.trim().normalize('NFC').replace(/\s+/gu,' ');
  valid(name.length>0&&name.length<=billLimits.name);
  return name;
}
export const weightGroup=name=>productName(name).toLowerCase();
const int=(v,min,max)=>Number.isSafeInteger(v)&&v>=min&&v<=max;

// Preset identity survives changing the display language. A renamed product
// has no preset and matches only the same normalized grocery name.
export function weightPreset(value){
  if(value==null)return null;
  valid(value==='rice'||value==='atta'||value==='flour');
  return value==='flour'?'atta':value;
}
export function sameWeightSource(a,b){
  if(!a||!b)return false;
  if(a.preset&&b.preset)return a.preset===b.preset;
  return weightGroup(a.source)===weightGroup(b.source);
}

// Pack Picker appends a size, even to brand names containing digits. For
// presets the displayed unit is translated, so take the unit from the key.
export function packSource(row){
  const [kind,unit]=row.presetKey?.split('/')||[];
  if(kind){
    if(unit!=='g'||!['rice','atta','flour'].includes(kind))return null;
    return {preset:weightPreset(kind),source:row.name.replace(/\s\d+(?:\.\d+)?\s.+$/u,'')};
  }
  const parts=/^(.+)\s\d+(?:\.\d{1,3})?\s*(kg|g|ml|L|pcs)$/u.exec(row.name);
  if(parts&&!['kg','g'].includes(parts[2]))return null;
  return {source:parts?.[1]||row.name};
}

export function weightRow(data) {
  const {kind,grams,rate,stock=null}=data??{};
  const source=productName(data?.source);
  valid(int(rate,1,100000000));
  const weigh={source,kind,grams,rate,stock};
  const preset=weightPreset(data.preset);
  if(preset)weigh.preset=preset;
  let qty,name;
  if(kind==='loose'){
    const {step,minimum}=data, label=productName(data.label);
    valid(int(step,1,100000)&&int(minimum,step,100000)&&minimum%step===0);
    valid(stock===null||int(stock,0,100000));
    valid(int(grams,minimum,stock??100000)&&grams%step===0&&minimum*rate>=500);
    Object.assign(weigh,{label,step,minimum});
    name=source+' · '+label+' /kg';
    qty=grams/1000;
  }else{
    const size=data.size;
    valid(kind==='pack'&&int(size,1,100000)&&int(grams,1,199999));
    valid(stock===null||int(stock,0,1000000));
    qty=grams/size;
    valid(int(qty,1,Math.min(stock??100000,100000)));
    weigh.size=size;
    name=source+' '+(size>=1000 ? size/1000+' kg' : size+' g');
  }
  valid(name.length<=billLimits.name);
  return {name,qty,price:rate,keepQty:true,checked:false,weigh};
}

export function checkedWeight(row,metadata){
  const clean=weightRow(metadata);
  valid(row.name===clean.name&&row.qty===clean.qty&&row.price===clean.price);
  return clean.weigh;
}
