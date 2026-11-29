import {createHash} from 'node:crypto';
import {verifyCarriage} from './chronos-carriage.mjs';

export const SCHEMA='chronos/r3.2-lifecycle';
const ops={ENTER:'memory-enter',REINTERPRET:'memory-reinterpret',CORRECT:'memory-correct',RETIRE:'memory-retire'};
const fail=m=>{throw Error('LIFECYCLE_REFUSE: '+m);};
const id=x=>typeof x==='string'&&/^[A-Za-z][A-Za-z0-9_-]{0,47}$/.test(x);
const exact=(x,keys)=>x&&typeof x==='object'&&!Array.isArray(x)&&Object.keys(x).sort().join(',')===keys;
const sha=x=>createHash('sha256').update(JSON.stringify(x)).digest('hex');
const lex=(a,b)=>a<b?-1:a>b?1:0;

// Preference is a local presentation choice, not a native lifecycle state or
// permission. All grants and packet contents are synthetic fixtures.
export function simulateLifecycle(clock,work,carriage,{actions=[]}={}){
 if(!verifyCarriage(clock,work,carriage))fail('upstream integrity');
 if(!Array.isArray(actions)||actions.length>128)fail('action bounds');
 const wmap=new Map(work.receipts.map(r=>[r.request.id,r]));
 const packets=new Map(carriage.packets.map(p=>[p.id,p]));
 const transfers=new Map(carriage.configuration.transfers.map(t=>[t.id,t]));
 const grants=new Map(carriage.configuration.grants.map(g=>[g.id,g]));
 const receptions=new Map(carriage.receipts.filter(r=>r.stage==='receive'&&r.admitted).map(r=>[r.transfer,r]));
 const ids=new Set(),works=new Set(),rows=[];
 for(const a of actions){
  if(!exact(a,'id,op,target,transfer,work')||!id(a.id)||ids.has(a.id)||!id(a.work)||works.has(a.work)||
   !Object.hasOwn(ops,a.op)||!(a.target===null||id(a.target))||!(a.transfer===null||id(a.transfer))||
   (a.op==='ENTER'?a.target!==null||a.transfer===null:
    a.op==='RETIRE'?a.target===null||a.transfer!==null:a.target===null||a.transfer===null))fail('action schema');
  if(!wmap.has(a.work))fail('unknown work reference');
  ids.add(a.id);works.add(a.work);rows.push({id:a.id,op:a.op,target:a.target,transfer:a.transfer,work:a.work});
 }
 rows.sort((a,b)=>wmap.get(a.work).request.tick-wmap.get(b.work).request.tick||lex(a.id,b.id));
 const configuration={actions:rows},nodes=new Map(),usedPackets=new Set(),receipts=[],snapshots=[];
 const state=()=>[...nodes.values()].map(n=>({...n})).sort((a,b)=>lex(a.id,b.id));
 let previous=sha({schema:SCHEMA,clockDigest:clock.digest,workDigest:work.digest,carriageDigest:carriage.digest,configuration});
 function record(fields,before){
  const body={schema:SCHEMA,index:receipts.length+1,...fields,before,after:sha(state()),previous};
  const digest=sha(body);receipts.push({...body,digest});previous=digest;
 }
 function revoked(t,tick){
  return [t.sendGrant,t.receiveGrant].filter(g=>grants.get(g).revokedAt!==null&&grants.get(g).revokedAt<=tick).sort(lex);
 }
 // Only dependency edges propagate restrictions; replacement references do not.
 function closure(target){
  const affected=new Set([target]);
  for(const n of nodes.values())if(n.parent!==null&&affected.has(n.parent))affected.add(n.id);
  return affected;
 }
 function block(n,status,tick,cause){
  // Withdrawal is terminal and may not be downgraded by a later repair.
  if(n.status==='WITHDRAWN')return;
  n.status=status;n.preferred=false;n.changedAt=tick;n.cause=cause;
 }
 function withdraw(tick){
  for(const n of nodes.values()){
   if(n.status==='WITHDRAWN')continue;
   const source=revoked(transfers.get(n.transfer),tick);
   const parent=n.parent===null?null:nodes.get(n.parent);
   if(source.length||parent?.status==='WITHDRAWN'){
    const before=sha(state());
    block(n,'WITHDRAWN',tick,source.length?'CARRIAGE_REVOKED':'ANCESTOR_WITHDRAWN');
    record({kind:'WITHDRAW',tick,memory:n.id,reason:n.cause,grants:source},before);
   }
  }
 }
 let cursor=0;
 for(let tick=0;tick<clock.horizon;tick++){
  withdraw(tick);
  while(cursor<rows.length&&wmap.get(rows[cursor].work).request.tick===tick){
   const a=rows[cursor++],w=wmap.get(a.work),domain=w.request.domain,target=nodes.get(a.target);
   const t=transfers.get(a.transfer),receive=t?receptions.get(t.id):null,p=t?packets.get(t.packet):null;
   const before=sha(state());
   let reason='ADMITTED';
   if(!w.admitted)reason='WORK_REFUSED';
   else if(w.request.operation!==ops[a.op])reason='WORK_SCOPE';
   else if(a.target!==null&&(!target||target.createdAt>=tick))reason='TARGET_NOT_PRIOR';
   else if(target&&target.domain!==domain)reason='TARGET_SCOPE';
   else if(target&&target.status!=='ACTIVE')reason='TARGET_INACTIVE';
   else if(a.op==='REINTERPRET'&&!target.preferred)reason='TARGET_NOT_PREFERRED';
   else if(a.op!=='RETIRE'&&(!receive||receive.tick>=tick))reason='RECEPTION_NOT_PRIOR';
   else if(receive&&receive.domain!==domain)reason='RECEPTION_SCOPE';
   else if(t&&revoked(t,tick).length)reason='CARRIAGE_REVOKED';
   else if(p&&usedPackets.has(p.id+':'+domain))reason='DUPLICATE_PACKET';
   else if(target&&p&&target.type!==p.type)reason='TYPE_MISMATCH';
   const affected=[];
   if(reason==='ADMITTED'){
    if(a.op==='REINTERPRET'){
     target.preferred=false;target.changedAt=tick;target.cause='PREFERENCE_REPLACED';
    }else if(a.op==='CORRECT'||a.op==='RETIRE'){
     for(const nid of closure(target.id)){
      const n=nodes.get(nid);
      if(n.status==='WITHDRAWN')continue;
      block(n,nid===target.id?(a.op==='CORRECT'?'SUPERSEDED':'RETIRED'):'HELD',tick,a.op);
      affected.push(nid);
     }
    }
    if(a.op!=='RETIRE'){
     nodes.set(a.id,{id:a.id,domain,type:p.type,packetDigest:p.digest,originReceipt:p.originReceipt,
      receptionReceipt:receive.digest,workReceipt:w.digest,transfer:t.id,
      parent:a.op==='REINTERPRET'?target.id:null,replaces:a.op==='CORRECT'?target.id:null,
      createdAt:tick,localPulse:w.pulse,status:'ACTIVE',preferred:true,changedAt:tick,cause:a.op});
     usedPackets.add(p.id+':'+domain);
    }
   }
   record({kind:'ACTION',tick,action:a,domain,localPulse:w.pulse,workReceipt:w.digest,
    receptionReceipt:receive?.digest??null,admitted:reason==='ADMITTED',reason,affected:affected.sort(lex)},before);
  }
  const s=state();
  snapshots.push({tick,head:previous,active:s.filter(n=>n.status==='ACTIVE').map(n=>n.id),
   preferred:s.filter(n=>n.status==='ACTIVE'&&n.preferred).map(n=>n.id),stateDigest:sha(s)});
 }
 const body={schema:SCHEMA,evidence:'SIMULATED',authority:'NONE',production:'HELD',
  clockDigest:clock.digest,workDigest:work.digest,carriageDigest:carriage.digest,configuration,
  records:state(),receipts,snapshots,head:previous};
 return {...body,digest:sha(body)};
}
export function verifyLifecycle(clock,work,carriage,report){
 try{return JSON.stringify(simulateLifecycle(clock,work,carriage,report.configuration))===JSON.stringify(report);}
 catch{return false;}
}
