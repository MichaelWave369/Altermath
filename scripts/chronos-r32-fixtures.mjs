import {simulatePocketClocks} from '../src/chronos-pocket-clocks.mjs';
import {simulateWork} from '../src/chronos-work.mjs';
import {simulateCarriage} from '../src/chronos-carriage.mjs';
import {simulateLifecycle,verifyLifecycle} from '../src/chronos-lifecycle.mjs';

export const action=(id,op,work,target=null,transfer=null)=>({id,op,work,target,transfer});
export const enter=()=>action('mA','ENTER','enter',null,'tA');
export const reinterpret=()=>action('mB','REINTERPRET','reinterpret','mA','tB');
export const correct=()=>action('mC','CORRECT','correct','mA','tC');
export const retire=()=>action('retire','RETIRE','retire','mA');

export function fixture(revokedAt=null){
 const clock=simulatePocketClocks([
  {id:0,parent:null,period:1,phase:0,cap:6,mode:'periodic',lease:14},
  {id:1,parent:0,period:2,phase:0,cap:3,mode:'periodic',lease:7},
  {id:2,parent:0,period:1,phase:0,cap:3,mode:'periodic',lease:14}
 ],{horizon:14});
 const ops=['produce-evidence','memory-enter','memory-reinterpret','memory-correct','memory-retire'];
 const grants=ops.map((operation,i)=>({id:'g'+i,domain:i?2:1,operation,start:0,end:14,maxCalls:8,maxUnits:8}));
 const req=(id,i,tick,slot=i?1:0)=>({id,domain:i?2:1,grant:'g'+i,operation:ops[i],tick,slots:[slot],deps:[]});
 const work=simulateWork(clock,{rootFuel:30,grants,requests:[
  req('originA',0,0),req('originB',0,2),req('originC',0,4),
  req('enter',1,4),req('reinterpret',2,6),req('correct',3,8),req('retire',4,8,2),
  req('early',1,3),req('retry',2,10),req('duplicate',1,9)]});
 const packets=['A','B','C'].map((k,i)=>({id:'p'+k,origin:'origin'+k,type:'integer',value:369+i}));
 const cg=(id,role,revokedAt)=>({id,role,source:1,destination:2,type:'integer',start:0,end:14,maxTransfers:1,revokedAt});
 const carriage=simulateCarriage(clock,work,{packets,grants:['A','B','C'].flatMap(k=>[
  cg('s'+k,'send',k==='A'?revokedAt:null),cg('r'+k,'receive',null)]),
  transfers:['A','B','C'].map((k,i)=>({id:'t'+k,packet:'p'+k,destination:2,sendTick:2+i*2,receiveTick:3+i*2,sendGrant:'s'+k,receiveGrant:'r'+k}))});
 return {clock,work,carriage};
}
export function run(f,actions){
 const report=simulateLifecycle(f.clock,f.work,f.carriage,{actions});
 if(!verifyLifecycle(f.clock,f.work,f.carriage,report))throw Error('lifecycle verification');
 return report;
}
export function witness(){
 const normal=fixture(),revoked=fixture(9);
 const scenarios={reinterpret:run(normal,[enter(),reinterpret()]),correct:run(normal,[enter(),reinterpret(),correct()]),
  retire:run(normal,[enter(),reinterpret(),retire()]),withdraw:run(revoked,[enter(),reinterpret()]),
  correctThenWithdraw:run(revoked,[enter(),reinterpret(),correct()])};
 return {schema:'chronos/r3.2-witness',authority:'NONE',production:'HELD',scenarios};
}
