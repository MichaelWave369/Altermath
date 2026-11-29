import {createHash} from 'node:crypto';
import {verifyCarriage} from './chronos-carriage.mjs';

export const SCHEMA='chronos/r3-memory';
const fail=m=>{throw Error('MEMORY_REFUSE: '+m);};
const int=(x,a,b)=>Number.isSafeInteger(x)&&x>=a&&x<=b;
const id=x=>typeof x==='string'&&/^[A-Za-z][A-Za-z0-9_-]{0,47}$/.test(x);
const exact=(x,keys)=>x&&typeof x==='object'&&!Array.isArray(x)&&Object.keys(x).sort().join(',')===keys;
const sha=x=>createHash('sha256').update(JSON.stringify(x)).digest('hex');
const lex=(a,b)=>a<b?-1:a>b?1:0;
const ops={ENTER:'memory-enter',RENEW:'memory-renew',DEATH:'memory-death'};

// Read-only finite reference fold. Work and carriage reports contain
// declarative synthetic inputs, never authenticated user consent.
export function simulateMemory(clock,work,carriage,{actions=[]}={}){
 if(!verifyCarriage(clock,work,carriage))fail('upstream integrity');
 if(!Array.isArray(actions)||actions.length>128)fail('action bounds');
 const workById=new Map(work.receipts.map(r=>[r.request.id,r]));
 const packetById=new Map(carriage.packets.map(p=>[p.id,p]));
 const transfers=new Map(carriage.configuration.transfers.map(t=>[t.id,t]));
 const grants=new Map(carriage.configuration.grants.map(g=>[g.id,g]));
 const receives=new Map(carriage.receipts.filter(r=>r.stage==='receive'&&r.admitted).map(r=>[r.transfer,r]));
 const normalized=[],ids=new Set(),usedWork=new Set();
 for(const a of actions){
  if(!exact(a,'id,op,parent,transfer,work')||!id(a.id)||ids.has(a.id)||!id(a.work)||usedWork.has(a.work)||
   !Object.hasOwn(ops,a.op)||!(a.parent===null||id(a.parent))||!(a.transfer===null||id(a.transfer))||
   (a.op==='ENTER'?(a.parent!==null||a.transfer===null):a.op==='RENEW'?(a.parent===null||a.transfer===null):(a.parent===null||a.transfer!==null)))fail('action schema');
  const w=workById.get(a.work);
  if(!w)fail('unknown work reference');
  ids.add(a.id);usedWork.add(a.work);
  normalized.push({id:a.id,op:a.op,parent:a.parent,transfer:a.transfer,work:a.work});
 }
 normalized.sort((a,b)=>workById.get(a.work).request.tick-workById.get(b.work).request.tick||lex(a.id,b.id));
 const configuration={actions:normalized};
 const nodes=new Map(),usedPackets=new Set(),receipts=[],snapshots=[];
 let previous=sha({schema:SCHEMA,clockDigest:clock.digest,workDigest:work.digest,carriageDigest:carriage.digest,configuration});
 const state=()=>[...nodes.values()].map(n=>({...n})).sort((a,b)=>lex(a.id,b.id));
 function record(fields,before){
  const body={schema:SCHEMA,index:receipts.length+1,...fields,before,after:sha(state()),previous};
  const digest=sha(body);receipts.push({...body,digest});previous=digest;
 }
 function revocation(t,tick){
  return [t.sendGrant,t.receiveGrant].filter(g=>{
   const x=grants.get(g);return x&&x.revokedAt!==null&&x.revokedAt<=tick;
  }).sort(lex);
 }
 // Withdrawal blocks use of both the affected interpretation and any
 // descendant, including an interpretation whose own packet is not revoked.
 function applyRevocations(tick){
  for(const n of nodes.values()){
   if(n.status==='WITHDRAWN')continue;
   const revoked=revocation(transfers.get(n.transfer),tick);
   const ancestor=n.parent===null?null:nodes.get(n.parent);
   if(revoked.length||ancestor?.status==='WITHDRAWN'){
    const before=sha(state());
    n.status='WITHDRAWN';n.withdrawnAt=tick;
    record({kind:'WITHDRAW',tick,memory:n.id,reason:revoked.length?'CARRIAGE_REVOKED':'ANCESTOR_WITHDRAWN',
     grants:revoked,ancestor:ancestor?.status==='WITHDRAWN'?ancestor.id:null},before);
   }
  }
 }
 let cursor=0;
 for(let tick=0;tick<clock.horizon;tick++){
  applyRevocations(tick);
  while(cursor<normalized.length&&workById.get(normalized[cursor].work).request.tick===tick){
   const a=normalized[cursor++],w=workById.get(a.work),domain=w.request.domain;
   const parent=a.parent===null?null:nodes.get(a.parent);
   const t=a.transfer===null?null:transfers.get(a.transfer);
   const reception=t?receives.get(t.id):null,p=t?packetById.get(t.packet):null;
   let reason='ADMITTED';
   const before=sha(state());
   if(!w.admitted)reason='WORK_REFUSED';
   else if(w.request.operation!==ops[a.op])reason='WORK_SCOPE';
   else if(a.parent!==null&&(!parent||parent.createdAt>=tick))reason='PARENT_NOT_PRIOR';
   else if(parent&&parent.domain!==domain)reason='PARENT_SCOPE';
   else if(parent&&parent.status!=='ACTIVE')reason='PARENT_INACTIVE';
   else if(a.op!=='DEATH'&&(!reception||reception.tick>=tick))reason='RECEPTION_NOT_PRIOR';
   else if(reception&&reception.domain!==domain)reason='RECEPTION_SCOPE';
   else if(t&&revocation(t,tick).length)reason='CARRIAGE_REVOKED';
   else if(p&&usedPackets.has(p.id+':'+domain))reason='DUPLICATE_PACKET';
   else if(parent&&p&&parent.type!==p.type)reason='TYPE_MISMATCH';
   if(reason==='ADMITTED'){
    if(a.op==='DEATH'){parent.status='RETIRED';parent.retiredAt=tick;}
    else{
     if(parent){parent.status='SUPERSEDED';parent.supersededAt=tick;}
     nodes.set(a.id,{id:a.id,domain,type:p.type,packetDigest:p.digest,transfer:t.id,
      receptionReceipt:reception.digest,originReceipt:p.originReceipt,workReceipt:w.digest,
      parent:a.parent,createdAt:tick,localPulse:w.pulse,status:'ACTIVE',
      retiredAt:null,supersededAt:null,withdrawnAt:null});
     usedPackets.add(p.id+':'+domain);
    }
   }
   record({kind:'ACTION',tick,action:a,domain,localPulse:w.pulse,workReceipt:w.digest,
    receptionReceipt:reception?.digest??null,admitted:reason==='ADMITTED',reason},before);
  }
  snapshots.push({tick,head:previous,active:state().filter(n=>n.status==='ACTIVE').map(n=>n.id),stateDigest:sha(state())});
 }
 const body={schema:SCHEMA,evidence:'SIMULATED',authority:'NONE',clockDigest:clock.digest,workDigest:work.digest,
  carriageDigest:carriage.digest,configuration,receipts,snapshots,records:state(),head:previous};
 return {...body,digest:sha(body)};
}
export function verifyMemory(clock,work,carriage,report){
 try{return JSON.stringify(simulateMemory(clock,work,carriage,report.configuration))===JSON.stringify(report);}
 catch{return false;}
}
// Historical view is metadata only. A historical active ID does not
// authorize present recall, and the upstream synthetic payload remains.
export function memoryAsOf(clock,work,carriage,report,tick){
 if(!verifyMemory(clock,work,carriage,report)||!int(tick,0,clock.horizon-1))fail('view integrity or tick');
 return {...report.snapshots[tick],authority:'NONE',historical:true};
}
