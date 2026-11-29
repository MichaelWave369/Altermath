import test from 'node:test';
import assert from 'node:assert/strict';
import {simulatePocketClocks} from '../src/chronos-pocket-clocks.mjs';
import {simulateWork} from '../src/chronos-work.mjs';
import {simulateCarriage} from '../src/chronos-carriage.mjs';
import {simulateMemory,verifyMemory,memoryAsOf} from '../src/chronos-memory.mjs';
const action=(id,op,work,parent=null,transfer=null)=>({id,op,work,parent,transfer});
function fixture(revokedAt=null){
 const clock=simulatePocketClocks([
  {id:0,parent:null,period:1,phase:0,cap:6,mode:'periodic',lease:12},
  {id:1,parent:0,period:2,phase:0,cap:3,mode:'periodic',lease:6},
  {id:2,parent:0,period:1,phase:0,cap:3,mode:'periodic',lease:12}
 ],{horizon:12});
 const grants=['produce-evidence','memory-enter','memory-renew','memory-death'].map((operation,i)=>({
  id:'g'+i,domain:i===0?1:2,operation,start:0,end:12,maxCalls:10,maxUnits:10}));
 const request=(id,i,tick,slot=0,domain=i===0?1:2)=>({id,domain,grant:'g'+i,operation:grants[i].operation,tick,slots:[slot],deps:[]});
 const work=simulateWork(clock,{rootFuel:30,grants,requests:[
  request('originA',0,0),request('originB',0,2),request('originC',0,4),
  request('enter',1,4,1),request('renew',2,6,1),request('death',3,8,1),
  request('early',1,3,1),request('duplicate',1,7,1),request('wrong',1,9,1,1),
  request('late',1,10,1),request('extra',2,10,2)]});
 const packets=['A','B','C'].map((k,i)=>({id:'p'+k,origin:'origin'+k,type:'integer',value:369+i}));
 const cg=(id,role,revokedAt=null)=>({id,role,source:1,destination:2,type:'integer',start:0,end:12,maxTransfers:1,revokedAt});
 const cgrants=['A','B','C'].flatMap(k=>[cg('s'+k,'send',k==='A'?revokedAt:null),cg('r'+k,'receive')]);
 const transfers=['A','B','C'].map((k,i)=>({id:'t'+k,packet:'p'+k,destination:2,sendTick:2+i*2,receiveTick:3+i*2,sendGrant:'s'+k,receiveGrant:'r'+k}));
 const carriage=simulateCarriage(clock,work,{packets,grants:cgrants,transfers});
 return {clock,work,carriage};
}
const run=(f,actions)=>simulateMemory(f.clock,f.work,f.carriage,{actions});
const enter=()=>action('mA','ENTER','enter',null,'tA');
const renew=()=>action('mB','RENEW','renew','mA','tB');
const death=()=>action('retire','DEATH','death','mB');
test('renewal creates a new identity and historical metadata survives retirement',()=>{
 const f=fixture(),r=run(f,[enter(),renew(),death()]);
 assert.deepEqual(r.records.map(n=>[n.id,n.status,n.parent]),[['mA','SUPERSEDED',null],['mB','RETIRED','mA']]);
 for(const [tick,active] of [[3,[]],[4,['mA']],[6,['mB']],[8,[]]])
  assert.deepEqual(memoryAsOf(f.clock,f.work,f.carriage,r,tick).active,active);
 assert.equal(r.records[0].supersededAt,6);assert.equal(r.records[1].retiredAt,8);
 assert.equal(r.records[0].originReceipt,f.carriage.packets[0].originReceipt);
 assert.equal(r.authority,'NONE');
});
test('revocation propagates through superseded ancestors and retired descendants',()=>{
 const f=fixture(9),r=run(f,[enter(),renew(),death()]);
 assert.deepEqual(r.records.map(n=>[n.status,n.withdrawnAt]),[['WITHDRAWN',9],['WITHDRAWN',9]]);
 const withdrawn=r.receipts.filter(x=>x.kind==='WITHDRAW');
 assert.deepEqual(withdrawn.map(x=>x.reason),['CARRIAGE_REVOKED','ANCESTOR_WITHDRAWN']);
 assert.equal(withdrawn[1].ancestor,'mA');
 assert.deepEqual(r.snapshots[6].active,['mB']);assert.deepEqual(r.snapshots[9].active,[]);
 assert.equal(r.records[1].retiredAt,8);
});
test('withdrawal blocks current active descendant and refuses later renewal',()=>{
 const f=fixture(9),r=run(f,[enter(),renew(),action('mC','RENEW','extra','mB','tC')]);
 assert.deepEqual(r.snapshots[8].active,['mB']);assert.deepEqual(r.snapshots[9].active,[]);
 assert.equal(r.receipts.at(-1).reason,'PARENT_INACTIVE');
 assert.equal(r.receipts.at(-1).before,r.receipts.at(-1).after);
});
test('strict receipt timing, operation and domain scope, no packet replay',()=>{
 const f=fixture(),r=run(f,[action('early','ENTER','early',null,'tA'),enter(),
  action('duplicate','ENTER','duplicate',null,'tA'),action('wrong','ENTER','wrong',null,'tB'),
  action('wrongop','DEATH','late','mA')]);
 assert.deepEqual(r.receipts.map(x=>x.reason),['RECEPTION_NOT_PRIOR','ADMITTED','DUPLICATE_PACKET','WORK_REFUSED','WORK_SCOPE']);
 for(const x of r.receipts.filter(x=>x.admitted===false))assert.equal(x.before,x.after);
});
test('revoked after receipt but before ingestion refuses; no historical active memory created',()=>{
 const f=fixture(4),r=run(f,[enter()]);
 assert.equal(r.receipts[0].reason,'CARRIAGE_REVOKED');assert.deepEqual(r.records,[]);
});
test('canonical replay, upstream and downstream tamper refusal, one work receipt per action',()=>{
 const f=fixture(),r=run(f,[enter(),renew()]);
 assert.deepEqual(r,run(f,[renew(),enter()]));
 assert.equal(verifyMemory(f.clock,f.work,f.carriage,r),true);
 const changed=structuredClone(r);changed.snapshots[4].active=[];
 assert.equal(verifyMemory(f.clock,f.work,f.carriage,changed),false);
 assert.throws(()=>memoryAsOf(f.clock,f.work,f.carriage,changed,4),/integrity/);
 assert.throws(()=>simulateMemory(f.clock,f.work,{...f.carriage,digest:'bad'}),/upstream integrity/);
 assert.throws(()=>run(f,[enter(),action('another','ENTER','enter',null,'tB')]),/action schema/);
});
