import {createHash} from 'node:crypto';
import {verifyLifecycle} from './chronos-lifecycle.mjs';

const sha=x=>createHash('sha256').update(JSON.stringify(x)).digest('hex');
const must=(ok,msg)=>{if(!ok)throw Error('LATTICE_REFUSE: '+msg);};
const lex=(a,b)=>a<b?-1:a>b?1:0;
const pulseId=(d,p)=>'pulse-'+d+'-'+p;

// Projection of selected explicit relations, not a full causal graph.
// ChronoLattice's native forward-sequence edges remain separate.
export function projectLattice(clock,work,carriage,lifecycle){
 must(verifyLifecycle(clock,work,carriage,lifecycle),'upstream integrity');
 const events=[],edges=[],seen=new Set(),latest=new Map(),memoryRows=new Map(lifecycle.records.map(n=>[n.id,n]));
 const transfers=new Map(carriage.configuration.transfers.map(t=>[t.id,t]));
 const packets=new Map(carriage.packets.map(p=>[p.id,p]));
 const workMap=new Map(work.receipts.map(r=>[r.request.id,r]));
 const workAt=new Map(),carriageAt=new Map(),lifeAt=new Map();
 for(const [rows,map,tick] of [[work.receipts,workAt,r=>r.request.tick],[carriage.receipts,carriageAt,r=>r.tick],[lifecycle.receipts,lifeAt,r=>r.tick]]){
  for(const r of rows){const t=tick(r);if(!map.has(t))map.set(t,[]);map.get(t).push(r);}
 }
 function add(id,tick,domain,pulse,kind,digest,reason,deps,refs=[]){
  must(!seen.has(id)&&events.length<128,'event bound or duplicate');
  for(const [source,relation] of deps){
   must(seen.has(source),'dependency not prior: '+source);
   if(!edges.some(e=>e.source===source&&e.target===id&&e.relation===relation))edges.push({source,target:id,relation});
  }
  seen.add(id);
  events.push({event_id:id,timestamp:new Date(Date.UTC(2000,0,1,0,0,tick)).toISOString(),
   sequence_index:events.length+1,actor:'pocket-'+domain,event_type:kind,spatial_ref:null,
   energy_delta:0,information_value:0,coherence:0,memory_refs:[...new Set(refs)].sort(lex),
   payload_hash:digest,provenance:{origin:'chronos-synthetic',root_tick:String(tick),
    local_pulse:pulse===null?'none':String(pulse),decision:reason,telemetry:'UNMEASURED_PLACEHOLDERS',
    timestamp_basis:'SYNTHETIC_ROOT_TICK'}});
 }
 const pulseDep=(domain,pulse)=>pulse===null?[]:[[pulseId(domain,pulse),'clock_eligibility']];
 for(const t of clock.ticks){
  for(const r of t.domains)if(r.pulse!==null){
   const parent=clock.domains[r.domain].parent,deps=[];
   if(parent!==null)deps.push([pulseId(parent,t.domains[parent].pulse),'parent_pulse']);
   if(r.pulse>1)deps.push([pulseId(r.domain,r.pulse-1),'previous_local_pulse']);
   add(pulseId(r.domain,r.pulse),t.tick,r.domain,r.pulse,'clock-pulse',
    sha({clockDigest:clock.digest,tick:t.tick,row:r}),'PULSE',deps);
  }
  for(const r of workAt.get(t.tick)??[]){
   const q=r.request;
   add('work-'+q.id,t.tick,q.domain,r.pulse,'work-'+q.operation,r.digest,r.reason,
    [...pulseDep(q.domain,r.pulse),...q.deps.map(d=>['work-'+d,'declared_work_dependency'])]);
  }
  for(const r of carriageAt.get(t.tick)??[]){
   const tr=transfers.get(r.transfer),p=packets.get(tr.packet),deps=pulseDep(r.domain,r.pulse);
   // A refused early send does not get a fabricated forward provenance edge.
   if(r.stage==='send'&&seen.has('work-'+p.origin)&&p.rootTick<t.tick)deps.push(['work-'+p.origin,'packet_origin']);
   if(r.stage==='receive'&&r.sendReceiptIndex!==null)deps.push(['carriage-'+r.sendReceiptIndex,'admitted_send']);
   add('carriage-'+r.index,t.tick,r.domain,r.pulse,'carriage-'+r.stage,r.digest,r.reason,deps,['packet-'+p.id]);
  }
  for(const r of lifeAt.get(t.tick)??[]){
   const eid='memory-'+r.index,deps=[],refs=[];
   if(r.kind==='ACTION'){
    const a=r.action;deps.push(['work-'+a.work,'work_decision']);
    if(a.target!==null&&latest.has(a.target)){deps.push([latest.get(a.target),'target_history']);refs.push(a.target);}
    if(r.receptionReceipt!==null){
     const receipt=carriage.receipts.find(c=>c.digest===r.receptionReceipt);
     if(receipt&&seen.has('carriage-'+receipt.index)&&receipt.tick<t.tick)deps.push(['carriage-'+receipt.index,'prior_reception']);
    }
    if(r.admitted&&a.op!=='RETIRE'){latest.set(a.id,eid);refs.push(a.id);}
    if(r.admitted&&a.target!==null)latest.set(a.target,eid);
    if(r.admitted)for(const id of r.affected)latest.set(id,eid);
    add(eid,t.tick,r.domain,r.localPulse,'memory-'+a.op.toLowerCase(),r.digest,r.reason,deps,refs);
   }else{
    const n=memoryRows.get(r.memory);
    must(n&&latest.has(n.id),'withdrawal origin');
    deps.push([latest.get(n.id),'target_history']);
    if(r.reason==='ANCESTOR_WITHDRAWN'&&n.parent!==null&&latest.has(n.parent))deps.push([latest.get(n.parent),'ancestor_withdrawal']);
    add(eid,t.tick,n.domain,null,'memory-withdraw',r.digest,r.reason,deps,[n.id]);
    latest.set(n.id,eid);
   }
  }
 }
 const body={schema:'chronos/r4-lattice-projection',evidence:'SIMULATED',authority:'NONE',production:'HELD',
  upstream:{clock:clock.digest,work:work.digest,carriage:carriage.digest,lifecycle:lifecycle.digest},
  events,explicitRelations:edges,limitations:['not_complete_causal_graph','synthetic_timestamp','unmeasured_numeric_placeholders','no_native_authority']};
 return {...body,digest:sha(body)};
}
export function verifyProjection(clock,work,carriage,lifecycle,projection){
 try{return JSON.stringify(projectLattice(clock,work,carriage,lifecycle))===JSON.stringify(projection);}
 catch{return false;}
}
