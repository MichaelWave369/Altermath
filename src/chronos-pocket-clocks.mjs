import {createHash} from 'node:crypto';
import {compileDomains} from './phiorbit-nested.mjs';
import {auditTemporalEvents} from './chronos-r0.mjs';

export const SCHEMA='chronos/r2-pocket-clocks';
const fail=msg=>{throw Error('CLOCK_REFUSE: '+msg);};
const int=(v,a,b)=>Number.isSafeInteger(v)&&v>=a&&v<=b;
const sha=x=>createHash('sha256').update(JSON.stringify(x)).digest('hex');
const exact=(x,keys)=>x&&typeof x==='object'&&!Array.isArray(x)&&Object.keys(x).sort().join(',')===keys;

// Periodic mode preserves O3's zero-based parent opportunity convention.
// Signal mode requires an explicit request on a root tick with a parent pulse.
// A lease is only a modeled finite clock budget, never a work warrant.
export function simulatePocketClocks(domains,{horizon=60,signals=[]}={}){
 if(!Array.isArray(domains)||!int(domains.length,1,32)||!int(horizon,1,512))fail('clock bounds');
 const compiled=compileDomains(domains);
 const ds=compiled.map((d,i)=>{
  const input=domains[i];
  if(!exact(input,'cap,id,lease,mode,parent,period,phase')||
   !['periodic','signal'].includes(input.mode)||!int(input.lease,0,512)||
   (i===0&&input.mode!=='periodic')||
   (input.mode==='signal'&&(d.period!==1||d.phase!==0)))fail('clock configuration');
  return {id:d.id,parent:d.parent,period:d.period,phase:d.phase,cap:d.cap,mode:input.mode,lease:input.lease};
 });
 if(!Array.isArray(signals)||signals.length>4096)fail('signal bounds');
 const requested=new Set(),canonical=[];
 for(const s of signals){
  if(!exact(s,'domain,tick')||!int(s.domain,1,ds.length-1)||!int(s.tick,0,horizon-1)||
   ds[s.domain].mode!=='signal')fail('signal configuration');
  const k=s.tick+':'+s.domain;
  if(requested.has(k))fail('duplicate signal');
  requested.add(k);canonical.push({tick:s.tick,domain:s.domain});
 }
 canonical.sort((a,b)=>a.tick-b.tick||a.domain-b.domain);
 const opportunities=ds.map(()=>0),emitted=ds.map(()=>0),ticks=[],signalReceipts=[];
 for(let tick=0;tick<horizon;tick++){
  const rows=[];
  for(const d of ds){
   const opportunity=d.parent===null||rows[d.parent].pulse!==null;
   const index=opportunity?opportunities[d.id]++:null;
   const requestedNow=requested.has(tick+':'+d.id);
   const left=d.lease-emitted[d.id];
   let reason,pulse=null;
   if(!opportunity)reason='NO_PARENT_PULSE';
   else if(left===0)reason='LEASE_EXHAUSTED';
   else if(d.mode==='signal'&&!requestedNow)reason='NO_SIGNAL';
   else if(d.mode==='periodic'&&index%d.period!==d.phase)reason='PHASE_WAIT';
   else{reason='PULSE';pulse=++emitted[d.id];}
   rows.push({domain:d.id,opportunity:index,pulse,reason,remaining:d.lease-emitted[d.id]});
   if(requestedNow)signalReceipts.push({tick,domain:d.id,accepted:pulse!==null,reason});
  }
  ticks.push({tick,domains:rows});
 }
 const totals=ds.map(d=>({domain:d.id,opportunities:opportunities[d.id],pulses:emitted[d.id],remaining:d.lease-emitted[d.id]}));
 const body={schema:SCHEMA,evidence:'SIMULATED',authority:'NONE',horizon,domains:ds,signals:canonical,ticks,signalReceipts,totals};
 return {...body,digest:sha(body)};
}
export function verifyPocketClocks(trace){
 try{return JSON.stringify(simulatePocketClocks(trace.domains,{horizon:trace.horizon,signals:trace.signals}))===JSON.stringify(trace);}
 catch{return false;}
}

// A pulse dependency describes clock provenance, NOT job causality. Explicit
// parent-to-child pulse edges plus local emitted-pulse order; no sibling edges
// induced by coincident root ticks. The existing R0 bounded DAG is the oracle.
export function auditPulseCausality(trace){
 if(!verifyPocketClocks(trace))fail('trace integrity');
 const events=[];
 for(const t of trace.ticks)for(const r of t.domains)if(r.pulse!==null){
  const parent=trace.domains[r.domain].parent;
  const deps=parent===null?[]:['p'+parent+'_'+t.domains[parent].pulse];
  events.push({id:'p'+r.domain+'_'+r.pulse,actor:'d'+r.domain,tick:r.pulse,deps});
 }
 if(events.length<1||events.length>128)fail('R0 pulse audit bounds');
 return auditTemporalEvents(events);
}

// Closed-form independent oracle for unlimited periodic chains.
// A domain's first tick = parent's first + phase * parent's interval;
// its interval = parent interval * period. BigInt avoids depth overflow.
export function periodicProjection(domains,horizon){
 if(!int(horizon,1,512))fail('projection bounds');
 const ds=compileDomains(domains),first=[],interval=[];
 for(const d of ds){
  first.push(d.parent===null?0n:first[d.parent]+BigInt(d.phase)*interval[d.parent]);
  interval.push(d.parent===null?1n:interval[d.parent]*BigInt(d.period));
 }
 return ds.map(d=>Array.from({length:horizon},(_,t)=>t).filter(t=>
  BigInt(t)>=first[d.id]&&(BigInt(t)-first[d.id])%interval[d.id]===0n));
}
