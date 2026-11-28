import { createHash } from 'node:crypto';
import { auditTemporalEvents } from './chronos-r0.mjs';

export const EPOCH='chronos/recovery/1';
const fail = message => { throw new Error('RECOVERY_REFUSE: '+message); };
const sha = x => createHash('sha256').update(JSON.stringify(x)).digest('hex');
const idOK = x => typeof x==='string' && /^[A-Za-z][A-Za-z0-9_/-]{0,79}$/.test(x);
const integer = x => Number.isSafeInteger(x) && Math.abs(x)<=1000000000;
const keys = (x,s) => x && typeof x==='object' && !Array.isArray(x) &&
 Object.keys(x).sort().join(',')===s;
function step(state,e) {
 if(e.op==='EXTERNAL') return state; // marker only; never performs an effect
 const v=e.op==='ADD'?state+e.arg:state*e.arg;
 if(!integer(v))fail('state bound');
 return v;
}

// Explicit observed replay; input order is evidence, not an arbitrary
// topological sort. No mutable store or external effects.
export function recordHistory({initial,events}={}) {
 if(!integer(initial)||!Array.isArray(events)||events.length<1||events.length>128)fail('history bounds');
 const seen=new Set(), normalized=[];
 for(const e of events) {
  if(!keys(e,'actor,arg,deps,id,op,source,tick')||!idOK(e.source)||
    !['ADD','MUL','EXTERNAL'].includes(e.op)||!integer(e.arg)||
    (e.op==='EXTERNAL'&&e.arg!==0)||!Array.isArray(e.deps)||seen.has(e.id))fail('event schema or duplicate');
  seen.add(e.id);
  normalized.push({id:e.id,actor:e.actor,tick:e.tick,deps:[...e.deps].sort(),op:e.op,arg:e.arg,source:e.source});
 }
 const audit=auditTemporalEvents(normalized.map(({id,actor,tick,deps})=>({id,actor,tick,deps})));
 const rows=new Map(audit.events.map(e=>[e.id,e])), admitted=new Set(), receipts=[];
 let state=initial, previous=sha({epoch:EPOCH,initial});
 for(const e of normalized){
  if(!rows.get(e.id).effectiveDeps.every(d=>admitted.has(d)))fail('observed replay violates causality');
  admitted.add(e.id);
  const before=state;state=step(state,e);
  const body={epoch:EPOCH,index:receipts.length+1,event:e,beforeDigest:sha(before),
   afterDigest:sha(state),previous};
  const digest=sha(body);receipts.push({...body,digest});previous=digest;
 }
 return {epoch:EPOCH,evidence:'SIMULATED',authority:'NONE',initial,events:normalized,
  causalDigest:audit.digest,finalState:state,receipts,head:previous};
}
function checked(history){
 if(!history||history.epoch!==EPOCH)fail('history epoch');
 const reference=recordHistory({initial:history.initial,events:history.events});
 if(JSON.stringify(reference)!==JSON.stringify(history))fail('history integrity');
 return reference;
}
function prefixState(h,index){
 let value=h.initial;
 for(const e of h.events.slice(0,index))value=step(value,e);
 return value;
}
export function checkpoint(history,index){
 const h=checked(history);
 if(!Number.isSafeInteger(index)||index<0||index>h.events.length)fail('checkpoint index');
 const state=prefixState(h,index);
 const body={epoch:EPOCH,historyHead:h.head,index,state,
  prefixHead:index?h.receipts[index-1].digest:sha({epoch:EPOCH,initial:h.initial})};
 return {...body,digest:sha(body)};
}
export function recoverCheckpoint(history,snapshot){
 const h=checked(history);
 if(!snapshot||JSON.stringify(checkpoint(h,snapshot.index))!==JSON.stringify(snapshot))fail('checkpoint integrity');
 let state=snapshot.state;
 for(const e of h.events.slice(snapshot.index))state=step(state,e);
 if(state!==h.finalState)fail('recovery mismatch');
 return {epoch:EPOCH,authority:'NONE',historyHead:h.head,checkpointDigest:snapshot.digest,replayed:h.events.length-snapshot.index,state};
}

// Counterfactual recomputation, not in-place rollback or a live inverse.
// Close the invalidation set under all causal descendants. Preserve observed
// order of survivors; do not infer convergence of concurrent shared writes.
export function planCompensation(history,{target,maxInvalidated,maxReplay}={}){
 const h=checked(history);
 if(!idOK(target)||!h.events.some(e=>e.id===target))fail('unknown target');
 if(!Number.isSafeInteger(maxInvalidated)||maxInvalidated<1||maxInvalidated>128||
    !Number.isSafeInteger(maxReplay)||maxReplay<0||maxReplay>128)fail('budget');
 const audit=auditTemporalEvents(h.events.map(({id,actor,tick,deps})=>({id,actor,tick,deps})));
 const invalid=new Set([target]);
 for(const e of audit.events)if(e.effectiveDeps.some(d=>invalid.has(d)))invalid.add(e.id);
 const removed=h.events.filter(e=>invalid.has(e.id)), survivors=h.events.filter(e=>!invalid.has(e.id));
 // Conservative: an external marker anywhere after the target may have
 // observed shared state even without a declared edge. Refuse all such cases.
 const targetIndex=h.events.findIndex(e=>e.id===target);
 if(h.events.slice(targetIndex).some(e=>e.op==='EXTERNAL'))fail('external effect needs explicit reconciliation');
 if(removed.length>maxInvalidated||survivors.length>maxReplay)fail('budget exceeded');
 let state=h.initial;
 for(const e of survivors)state=step(state,e);
 const body={epoch:EPOCH,evidence:'SIMULATED',authority:'NONE',kind:'COUNTERFACTUAL_COMPENSATION',
  previous:h.head,target,invalidated:removed.map(e=>e.id),retained:survivors.map(e=>e.id),
  originalStateDigest:sha(h.finalState),proposedStateDigest:sha(state),proposedState:state,
  maxInvalidated,maxReplay};
 return {...body,digest:sha(body)};
}
export function verifyCompensation(history,plan){
 try{
  return !!plan&&JSON.stringify(planCompensation(history,{target:plan.target,
   maxInvalidated:plan.maxInvalidated,maxReplay:plan.maxReplay}))===JSON.stringify(plan);
 }catch{return false;}
}
