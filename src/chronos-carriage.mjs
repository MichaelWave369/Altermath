import {createHash} from 'node:crypto';
import {verifyWork} from './chronos-work.mjs';

export const SCHEMA='chronos/r2.2-carriage';
const fail=m=>{throw Error('CARRIAGE_REFUSE: '+m);};
const int=(x,a,b)=>Number.isSafeInteger(x)&&x>=a&&x<=b;
const id=x=>typeof x==='string'&&/^[A-Za-z][A-Za-z0-9_-]{0,47}$/.test(x);
const exact=(x,keys)=>x&&typeof x==='object'&&!Array.isArray(x)&&Object.keys(x).sort().join(',')===keys;
const sha=x=>createHash('sha256').update(JSON.stringify(x)).digest('hex');
const lex=(a,b)=>a<b?-1:a>b?1:0;
const types=['integer','digest'];
const typed=(type,value)=>type==='integer'?int(value,-1000000000,1000000000):
 type==='digest'&&typeof value==='string'&&/^[a-f0-9]{64}$/.test(value);

// Declared payloads are fixtures linked to admitted work, not observed
// operation outputs. This model has no transport or external effects.
export function simulateCarriage(clock,work,{packets=[],grants=[],transfers=[]}={}){
 if(!verifyWork(clock,work))fail('work or clock integrity');
 const last=clock.horizon-1,n=clock.domains.length;
 if(!Array.isArray(packets)||packets.length>128||!Array.isArray(grants)||grants.length>128||
  !Array.isArray(transfers)||transfers.length>256)fail('bounds');
 const workRows=new Map(work.receipts.map(r=>[r.request.id,r]));
 const packetMap=new Map(),pRows=[],origins=new Set();
 for(const p of packets){
  if(!exact(p,'id,origin,type,value')||!id(p.id)||packetMap.has(p.id)||!id(p.origin)||
   !typed(p.type,p.value)||origins.has(p.origin))fail('packet schema or duplicate origin');
  const origin=workRows.get(p.origin);
  if(!origin?.admitted||origin.request.operation!=='produce-evidence')fail('origin not admitted evidence work');
  const body={id:p.id,origin:p.origin,type:p.type,value:p.value};
  pRows.push(body);origins.add(p.origin);
  const evidence={...body,source:origin.request.domain,rootTick:origin.request.tick,
   localPulse:origin.pulse,originReceipt:origin.digest};
  packetMap.set(p.id,{...evidence,digest:sha(evidence)});
 }
 pRows.sort((a,b)=>lex(a.id,b.id));
 const gMap=new Map(),gRows=[];
 for(const g of grants){
  if(!exact(g,'destination,end,id,maxTransfers,revokedAt,role,source,start,type')||!id(g.id)||gMap.has(g.id)||
   !['send','receive'].includes(g.role)||!types.includes(g.type)||!int(g.source,0,n-1)||
   !int(g.destination,0,n-1)||g.source===g.destination||!int(g.start,0,last)||
   !int(g.end,g.start+1,clock.horizon)||!int(g.maxTransfers,0,256)||
   !(g.revokedAt===null||int(g.revokedAt,0,last)))fail('grant schema');
  const row={id:g.id,role:g.role,source:g.source,destination:g.destination,type:g.type,
   start:g.start,end:g.end,maxTransfers:g.maxTransfers,revokedAt:g.revokedAt};
  gRows.push(row);gMap.set(row.id,row);
 }
 gRows.sort((a,b)=>lex(a.id,b.id));
 const tRows=[],seen=new Set();
 for(const t of transfers){
  if(!exact(t,'destination,id,packet,receiveGrant,receiveTick,sendGrant,sendTick')||!id(t.id)||seen.has(t.id)||
   !id(t.packet)||!id(t.sendGrant)||!id(t.receiveGrant)||!int(t.destination,0,n-1)||
   !int(t.sendTick,0,last)||!int(t.receiveTick,t.sendTick+1,last))fail('transfer schema');
  const p=packetMap.get(t.packet);
  if(!p||p.source===t.destination)fail('unknown packet or same domain');
  seen.add(t.id);
  tRows.push({id:t.id,packet:t.packet,destination:t.destination,sendTick:t.sendTick,
   receiveTick:t.receiveTick,sendGrant:t.sendGrant,receiveGrant:t.receiveGrant});
 }
 tRows.sort((a,b)=>lex(a.id,b.id));
 const events=tRows.flatMap(t=>[{tick:t.sendTick,role:'send',t},{tick:t.receiveTick,role:'receive',t}])
  .sort((a,b)=>a.tick-b.tick||lex(a.t.id,b.t.id));
 const remaining=new Map(gRows.map(g=>[g.id,g.maxTransfers])),sent=new Map(),delivered=new Set(),claimed=new Set();
 const configuration={packets:pRows,grants:gRows,transfers:tRows};
 const receipts=[];
 let previous=sha({schema:SCHEMA,clockDigest:clock.digest,workDigest:work.digest,configuration});
 const state=()=>({remaining:gRows.map(g=>[g.id,remaining.get(g.id)]),
  sent:[...sent.entries()].sort((a,b)=>lex(a[0],b[0])),claimed:[...claimed].sort(lex),delivered:[...delivered].sort(lex)});
 function checkGrant(g,role,p,t,tick){
  if(!g)return 'NO_GRANT';
  if(g.role!==role||g.source!==p.source||g.destination!==t.destination||g.type!==p.type)return 'SCOPE_MISMATCH';
  if(g.revokedAt!==null&&tick>=g.revokedAt)return 'REVOKED';
  if(tick<g.start||tick>=g.end)return 'GRANT_WINDOW';
  if(remaining.get(g.id)<1)return 'GRANT_EXHAUSTED';
  return null;
 }
 for(const {tick,role,t} of events){
  const p=packetMap.get(t.packet),domain=role==='send'?p.source:t.destination;
  const pulse=clock.ticks[tick].domains[domain].pulse;
  const g=gMap.get(role==='send'?t.sendGrant:t.receiveGrant);
  const k=p.id+':'+t.destination,before=sha(state());
  const sendReceipt=sent.get(t.id)??null;
  let reason=null;
  if(role==='send'&&tick<=p.rootTick)reason='ORIGIN_NOT_PRIOR';
  else if(role==='receive'&&!sendReceipt)reason='NO_ADMITTED_SEND';
  else if(pulse===null)reason='CLOCK_INACTIVE';
  else if(role==='send'&&claimed.has(k))reason='DUPLICATE_CARRIAGE';
  else if(role==='receive'&&gMap.get(t.sendGrant).revokedAt!==null&&tick>=gMap.get(t.sendGrant).revokedAt)reason='SOURCE_REVOKED_IN_TRANSIT';
  else reason=checkGrant(g,role,p,t,tick);
  if(!reason){
   remaining.set(g.id,remaining.get(g.id)-1);
   if(role==='send'){claimed.add(k);sent.set(t.id,receipts.length+1);}
   else delivered.add(k);
  }
  const body={schema:SCHEMA,index:receipts.length+1,transfer:t.id,stage:role,tick,domain,pulse,
   packetDigest:p.digest,originReceipt:p.originReceipt,sendReceiptIndex:role==='receive'?sendReceipt:null,
   grant:role==='send'?t.sendGrant:t.receiveGrant,admitted:!reason,reason:reason??'ADMITTED',
   before,after:sha(state()),previous};
  const digest=sha(body);receipts.push({...body,digest});previous=digest;
 }
 const body={schema:SCHEMA,evidence:'SIMULATED',authority:'NONE',clockDigest:clock.digest,workDigest:work.digest,
  configuration,packets:pRows.map(p=>packetMap.get(p.id)),receipts,
  remainingGrants:gRows.map(g=>({id:g.id,remaining:remaining.get(g.id)})),delivered:[...delivered].sort(lex),head:previous};
 return {...body,digest:sha(body)};
}
export function verifyCarriage(clock,work,report){
 try{return JSON.stringify(simulateCarriage(clock,work,report.configuration))===JSON.stringify(report);}
 catch{return false;}
}
