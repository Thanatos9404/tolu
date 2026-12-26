// Build a reviewable quote for one weighed grocery. Nothing is saved until a
// separate confirmation. Expire the review if the quote or list has changed.
import {solveLoose} from './loose.js';
import {BillError,lineAmount} from './audit.js';
import {checkedList,forBill,readList,totals,writeList} from './list.js';
import {readMeasure,resumeMatch,targetFields} from './list-target.js';
import {packSource,productName,sameWeightSource,weightGroup,weightPreset,weightRow} from './weigh-row.js';

function requireState(ok,message){if(!ok)throw new RangeError(message);}
const copy=value=>structuredClone(value);
function stamp(q) {
  // Only held in this tab's active review. Never put this in the URL or a cart.
  return JSON.stringify([q.name,q.preset,q.looseLabel,q.example,q.unit,q.need,q.budget,
    q.allowMix,q.loose.rate,q.loose.step,q.loose.minimum,q.loose.stock,
    q.offers.map(o=>[o.size,o.price,o.limit])]);
}

function linkedTarget(storage,id,source){
  if(id==null)return null;
  const active=resumeMatch(storage);
  requireState(active&&active.id===id,'expired');
  const target=targetFields(active);
  requireState(weightGroup(target.name)===source,'different-item');
  requireState(['kg','g'].includes(target.unit)&&target.need!=='','unknown-weight');
  return {at:active.at,grams:Math.round(Number(target.need)*(target.unit==='kg'?1000:1))};
}

function sameOrder(a,b) {
  // Display names and translated loose labels do not change an order.
  const key=row=>{
    const {source,label,...terms}=row.weigh;
    return JSON.stringify([terms.preset?null:weightGroup(source),terms,!!row.example]);
  };
  return key(a)===key(b);
}

function projection(storage,target,rows,quantity) {
  const before=readList(storage);
  const identity=rows[0].weigh;
  const members=[],similar=[];
  before.items.forEach((row,i)=>{
    if(row.weigh){
      if(sameWeightSource(row.weigh,identity))members.push(i);
    }else if(i!==target?.at){
      if(row.fromPicker||row.presetKey){
        if(sameWeightSource(identity,packSource(row)))throw new BillError('weighed','items');
      }else {
        const parsed=readMeasure(row.name);
        const origin=parsed?['kg','g'].includes(parsed.unit)?{source:parsed.name}:null:packSource(row);
        if(sameWeightSource(identity,origin))similar.push(i);
      }
    }
  });
  requireState(!target||!members.length,'existing-order');
  const remove=target?[target.at]:members;
  const previous=remove.map(i=>before.items[i]);
  const repeat=!target&&previous.length===rows.length&&rows.every((r,i)=>sameOrder(r,previous[i]));
  const locked=previous.some(row=>row.checked)&&!repeat;
  const items=before.items.filter((_,i)=>!remove.includes(i));
  items.splice(remove[0]??items.length,0,...rows);
  // Replacing the entire example order with verified prices clears its
  // marker. Keep a pre-existing list-level marker for other sample items.
  const sample=before.sample&&!(previous.length===before.items.length&&previous.every(row=>row.example));
  const next=repeat?before:checkedList({...before,items,sample});
  // Detect unpatched clients before they can lose the constraint metadata.
  requireState(next.items.filter(r=>r.keepQty&&sameWeightSource(r.weigh,identity)).length===rows.length,
    'weight-support-required');
  const sums=totals(next),known=sums.total??sums.subtotal;
  const overBy=next.budget===null?0:Math.max(0,known-next.budget);
  const shortage=target?Math.max(0,target.grams-quantity):0;
  return {before,next,previous,repeat,locked,similar,sums,overBy,shortage,
    action:repeat?'same':remove.length?'replace':'add',canSave:repeat||(!locked&&!overBy)};
}

/**
 * input includes the solveLoose fields plus a grocery name, a localized
 * looseLabel and the explicit Boolean example flag. The chosen option is the
 * full plan in budget, or only the largest legal partial if that fails.
 */
export function reviewWeight(input){
  requireState(typeof input.example==='boolean','mark-example');
  const name=productName(input.name),label=productName(input.looseLabel);
  const preset=weightPreset(input.preset);
  const result=solveLoose(input);
  const plan=result.withinBudget?result.best:result.affordable;
  requireState(plan?.quantity>0,'empty-order');
  const token=stamp(input),source=weightGroup(name);
  const items=[];
  plan.counts.forEach((qty,i)=>{
    if(!qty)return;
    const {size,price,limit}=input.offers[i];
    items.push(weightRow({source:name,preset,kind:'pack',grams:qty*size,size,rate:price,stock:limit}));
  });
  if(plan.loose){
    const {rate,step,minimum,stock}=input.loose;
    items.push(weightRow({source:name,preset,kind:'loose',grams:plan.loose,rate,step,minimum:minimum??step,stock,label}));
  }
  if(input.example)for(const row of items)row.example=true;
  const rows=items;
  const cart=forBill({items,budget:null,sample:input.example});
  if(input.example)for(const line of cart)line.example=true;
  const quantity=rows.reduce((n,r)=>n+r.weigh.grams,0);
  const cost=cart.reduce((n,r)=>n+lineAmount(r.qty,r.price),0);
  const missing=Math.max(0,input.need-quantity);
  requireState(quantity===plan.quantity&&cost===plan.cost&&(input.budget==null||cost<=input.budget),'invalid-order');

  function check(current,flags,linkedGap=0){
    requireState(stamp(current)===token,'expired');
    requireState(flags?.confirmed===true,'confirm');
    requireState(!(missing||linkedGap)||flags.acceptShort===true,'confirm-short');
  }

  return {
    result,plan,rows:copy(rows),cost,quantity,missing,
    toBill(storage,current,flags){
      check(current,flags);
      storage.setItem('tolu.cart.v1',JSON.stringify(cart));
    },
    list(storage,matchId=null){
      const target=linkedTarget(storage,matchId,source);
      const pending=projection(storage,target,rows,quantity);
      return {...copy(pending),save(current,flags){
        check(current,flags,pending.shortage);
        requireState(JSON.stringify(linkedTarget(storage,matchId,source))===JSON.stringify(target),'expired');
        requireState(JSON.stringify(readList(storage))===JSON.stringify(pending.before),'expired');
        if(pending.repeat)return 'same';
        requireState(!pending.locked,'picked');
        requireState(!pending.overBy,'over-budget');
        requireState(!pending.similar.length||flags.allowAlongside===true,'confirm-existing');
        writeList(storage,pending.next);
        return pending.action;
      }};
    }
  };
}
