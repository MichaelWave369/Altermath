import {simulatePocketClocks} from '../src/chronos-pocket-clocks.mjs';
import {simulateWork} from '../src/chronos-work.mjs';
import {simulateCarriage} from '../src/chronos-carriage.mjs';
import {simulateMemory,verifyMemory} from '../src/chronos-memory.mjs';

function fixture(revokedAt){
 const clock=simulatePocketClocks([
  {id:0,parent:null,period:1,phase:0,cap:6,mode:'periodic',lease:12},
  {id:1,parent:0,period:2,phase:0,cap:3,mode:'periodic',lease:6},
  {id:2,parent:0,period:1,phase:0,cap:3,mode:'periodic',lease:12}
 ],{horizon:12});
 const operations=['produce-evidence','memory-enter','memory-renew','memory-death'];
 const grants=operations.map((operation,i)=>({id:'g'+i,domain:i?2:1,operation,start:0,end:12,maxCalls:4,maxUnits:4}));
 const req=(id,i,tick)=>({id,domain:i?2:1,grant:'g'+i,operation:operations[i],tick,slots:[i?1:0],deps:[]});
 const work=simulateWork(clock,{rootFuel:20,grants,requests:[
  req('originA',0,0),req('originB',0,2),req('enter',1,4),req('renew',2,6),req('retire',3,8)]});
 const packets=['A','B'].map((k,i)=>({id:'p'+k,origin:'origin'+k,type:'integer',value:369+i}));
 const cg=(id,role,revokedAt)=>({id,role,source:1,destination:2,type:'integer',start:0,end:12,maxTransfers:1,revokedAt});
 const carriage=simulateCarriage(clock,work,{packets,
  grants:['A','B'].flatMap(k=>[cg('s'+k,'send',k==='A'?revokedAt:null),cg('r'+k,'receive',null)]),
  transfers:['A','B'].map((k,i)=>({id:'t'+k,packet:'p'+k,destination:2,sendTick:2+i*2,receiveTick:3+i*2,sendGrant:'s'+k,receiveGrant:'r'+k}))});
 const actions=[
  {id:'mA',op:'ENTER',work:'enter',parent:null,transfer:'tA'},
  {id:'mB',op:'RENEW',work:'renew',parent:'mA',transfer:'tB'},
  {id:'retire',op:'DEATH',work:'retire',parent:'mB',transfer:null}];
 const report=simulateMemory(clock,work,carriage,{actions});
 if(!verifyMemory(clock,work,carriage,report))throw Error('R3 verification failed');
 return {clockDigest:clock.digest,workDigest:work.digest,carriageDigest:carriage.digest,
  reportDigest:report.digest,records:report.records,snapshots:report.snapshots,
  transitions:report.receipts.map(r=>({tick:r.tick,kind:r.kind,memory:r.memory??r.action?.id,
   reason:r.reason,digest:r.digest}))};
}
console.log(JSON.stringify({schema:'chronos/r3.1-fixture',evidence:'SIMULATED',authority:'NONE',
 normal:fixture(null),withdrawn:fixture(9)},null,2));
