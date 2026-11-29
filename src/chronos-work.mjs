import {createHash} from 'node:crypto';
import {verifyPocketClocks} from './chronos-pocket-clocks.mjs';

export const SCHEMA='chronos/r2.1-work';
const fail=msg=>{throw Error('WORK_REFUSE: '+msg);};
const int=(x,a,b)=>Number.isSafeInteger(x)&&x>=a&&x<=b;
const id=x=>typeof x==='string'&&/^[A-Za-z][A-Za-z0-9_-]{0,47}$/.test(x);
const exact=(x,keys)=>x&&typeof x==='object'&&!Array.isArray(x)&&Object.keys(x).sort().join(',')===keys;
const sha=x=>createHash('sha256').update(JSON.stringify(x)).digest('hex');
const lex=(a,b)=>a<b?-1:a>b?1:0;

// Closed simulation. Grants are declarative fixtures, not signed warrants.
// Slots name exclusive units of a shared root resource within a root tick.
export function simulateWork(clock,{rootFuel,grants=[],requests=[]}={}){
 if(!verifyPocketClocks(clock))fail('clock integrity');
 const ds=clock.domains;
 if(!int(rootFuel,0,32768)||!Array.isArray(grants)||grants.length>128||
  !Array.isArray(requests)||requests.length>512)fail('work bounds');
 const paths=[];
 for(const d of ds)paths.push(d.parent===null?[d.id]:[...paths[d.parent],d.id]);
 const grantMap=new Map(),normalizedGrants=[];
 for(const g of grants){
  if(!exact(g,'domain,end,id,maxCalls,maxUnits,operation,start')||!id(g.id)||grantMap.has(g.id)||
   !id(g.operation)||!int(g.domain,0,ds.length-1)||!int(g.start,0,clock.horizon-1)||
   !int(g.end,g.start+1,clock.horizon)||!int(g.maxCalls,0,512)||!int(g.maxUnits,0,32768))fail('grant schema');
  const row={id:g.id,domain:g.domain,operation:g.operation,start:g.start,end:g.end,maxCalls:g.maxCalls,maxUnits:g.maxUnits};
  grantMap.set(row.id,row);normalizedGrants.push(row);
 }
 normalizedGrants.sort((a,b)=>lex(a.id,b.id));
 const reqMap=new Map(),normalized=[];
 for(const r of requests){
  if(!exact(r,'deps,domain,grant,id,operation,slots,tick')||!id(r.id)||reqMap.has(r.id)||
   !id(r.grant)||!id(r.operation)||!int(r.domain,0,ds.length-1)||!int(r.tick,0,clock.horizon-1)||
   !Array.isArray(r.slots)||r.slots.length<1||r.slots.length>ds[0].cap||
   !Array.from(r.slots).every(s=>int(s,0,ds[0].cap-1))||new Set(r.slots).size!==r.slots.length||
   !Array.isArray(r.deps)||r.deps.length>32||!Array.from(r.deps).every(id)||
   new Set(r.deps).size!==r.deps.length)fail('request schema');
  const row={id:r.id,domain:r.domain,grant:r.grant,operation:r.operation,tick:r.tick,
   slots:[...r.slots].sort((a,b)=>a-b),deps:[...r.deps].sort(lex)};
  reqMap.set(row.id,row);normalized.push(row);
 }
 normalized.sort((a,b)=>a.tick-b.tick||lex(a.id,b.id));
 const order=new Map(normalized.map((r,i)=>[r.id,i]));
 for(const [i,r] of normalized.entries())if(r.deps.some(d=>!order.has(d)||order.get(d)>=i))fail('dependency not earlier in canonical order');

 const balances=new Map(normalizedGrants.map(g=>[g.id,{calls:g.maxCalls,units:g.maxUnits}]));
 let fuel=rootFuel,used=ds.map(()=>0),occupied=new Set(),currentTick=-1;
 const admitted=new Set(),receipts=[],byTick=[];
 const state=()=>({fuel,used:[...used],occupied:[...occupied].sort((a,b)=>a-b),
  grants:normalizedGrants.map(g=>({id:g.id,...balances.get(g.id)}))});
 const configuration={rootFuel,grants:normalizedGrants,requests:normalized};
 let previous=sha({schema:SCHEMA,clockDigest:clock.digest,configuration});
 for(const r of normalized){
  if(r.tick!==currentTick){
   currentTick=r.tick;used=ds.map(()=>0);occupied=new Set();
  }
  const before=sha(state()),g=grantMap.get(r.grant),cost=r.slots.length;
  const pulse=clock.ticks[r.tick].domains[r.domain].pulse;
  const balance=balances.get(r.grant);
  let reason='ADMITTED';
  if(pulse===null)reason='CLOCK_INACTIVE';
  else if(!g)reason='NO_GRANT';
  else if(g.domain!==r.domain||g.operation!==r.operation)reason='SCOPE_MISMATCH';
  else if(r.tick<g.start||r.tick>=g.end)reason='GRANT_WINDOW';
  else if(r.deps.some(d=>!admitted.has(d)))reason='DEPENDENCY_REFUSED';
  else if(balance.calls<1||balance.units<cost)reason='GRANT_EXHAUSTED';
  else if(fuel<cost)reason='ROOT_FUEL';
  else if(paths[r.domain].some(d=>used[d]+cost>ds[d].cap))reason='ANCESTOR_CAP';
  else if(r.slots.some(s=>occupied.has(s)))reason='SLOT_OVERLAP';
  if(reason==='ADMITTED'){
   fuel-=cost;balance.calls--;balance.units-=cost;
   for(const d of paths[r.domain])used[d]+=cost;
   for(const s of r.slots)occupied.add(s);
   admitted.add(r.id);
  }
  const after=sha(state());
  const body={schema:SCHEMA,index:receipts.length+1,request:r,pulse,reason,
   admitted:reason==='ADMITTED',charged:reason==='ADMITTED'?cost:0,before,after,previous};
  const digest=sha(body);receipts.push({...body,digest});previous=digest;
  if(byTick.at(-1)?.tick===r.tick)byTick.pop();
  byTick.push({tick:r.tick,used:[...used],occupied:[...occupied].sort((a,b)=>a-b)});
 }
 const body={schema:SCHEMA,evidence:'SIMULATED',authority:'NONE',clockDigest:clock.digest,configuration,
  receipts,byTick,remainingFuel:fuel,consumed:rootFuel-fuel,
  remainingGrants:normalizedGrants.map(g=>({id:g.id,...balances.get(g.id)})),head:previous};
 return {...body,digest:sha(body)};
}
export function verifyWork(clock,report){
 try{return JSON.stringify(simulateWork(clock,report.configuration))===JSON.stringify(report);}
 catch{return false;}
}
