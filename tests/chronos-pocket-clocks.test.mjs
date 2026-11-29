import test from 'node:test';
import assert from 'node:assert/strict';
import {clockTrace,fixtureDomains} from '../src/phiorbit-nested.mjs';
import {relation} from '../src/chronos-r0.mjs';
import {simulatePocketClocks,verifyPocketClocks,auditPulseCausality,periodicProjection} from '../src/chronos-pocket-clocks.mjs';
const periodic=ds=>ds.map(d=>({...d,mode:'periodic',lease:512}));
const small=()=>periodic([
 {id:0,parent:null,period:1,phase:0,cap:6},
 {id:1,parent:0,period:2,phase:0,cap:3},
 {id:2,parent:1,period:3,phase:1,cap:2},
 {id:3,parent:0,period:2,phase:0,cap:2}
]);
test('unlimited periodic trace matches existing O3 and independent closed form',()=>{
 for(const ds of [fixtureDomains(),small()]){
  const input=periodic(ds.map(({id,parent,period,phase,cap})=>({id,parent,period,phase,cap})));
  const r=simulatePocketClocks(input,{horizon:120}),o=clockTrace(ds,120),p=periodicProjection(ds,120);
  for(const t of r.ticks){
   assert.deepEqual(t.domains.map(d=>d.opportunity),o[t.tick].opportunities);
   assert.deepEqual(t.domains.map(d=>d.pulse!==null),o[t.tick].active);
  }
  for(const d of input)assert.deepEqual(r.ticks.filter(t=>t.domains[d.id].pulse!==null).map(t=>t.tick),p[d.id]);
 }
 assert.deepEqual(periodicProjection(small(),20)[2],[2,8,14]);
});
test('finite leases stop a subtree without resetting siblings or counters',()=>{
 const ds=small();ds[1].lease=2;
 const r=simulatePocketClocks(ds,{horizon:10});
 assert.deepEqual(r.totals.map(x=>x.pulses),[10,2,1,5]);
 assert.equal(r.totals[1].opportunities,10);assert.equal(r.totals[2].opportunities,2);
 assert.equal(r.ticks[4].domains[1].reason,'LEASE_EXHAUSTED');
 assert.equal(r.ticks[4].domains[2].reason,'NO_PARENT_PULSE');
 assert.equal(r.ticks[4].domains[3].pulse,3);
});
test('explicit signals cannot bypass parent alignment or finite lease',()=>{
 const ds=small();Object.assign(ds[2],{mode:'signal',period:1,phase:0,lease:1});
 const signals=[{tick:4,domain:2},{tick:1,domain:2},{tick:2,domain:2}];
 const r=simulatePocketClocks(ds,{horizon:6,signals});
 assert.deepEqual(r.signalReceipts.map(s=>[s.tick,s.accepted,s.reason]),[
  [1,false,'NO_PARENT_PULSE'],[2,true,'PULSE'],[4,false,'LEASE_EXHAUSTED']]);
 assert.equal(r.totals[2].pulses,1);
 assert.deepEqual(r,simulatePocketClocks(ds,{horizon:6,signals:[...signals].reverse()}));
});
test('root lease exhaustion halts descendants but retains trace and authority NONE',()=>{
 const ds=small();ds[0].lease=0;
 const r=simulatePocketClocks(ds,{horizon:5});
 assert.ok(r.totals.every(x=>x.pulses===0));
 assert.equal(r.authority,'NONE');assert.equal(verifyPocketClocks(r),true);
 assert.throws(()=>auditPulseCausality(r),/audit bounds/);
});
test('pulse DAG proves parent provenance and sibling incomparability',()=>{
 const r=simulatePocketClocks(small(),{horizon:9});
 const a=auditPulseCausality(r),byId=new Map(a.events.map(e=>[e.id,e]));
 const compare=(x,y)=>relation(byId.get(x).vector,byId.get(y).vector);
 assert.equal(compare('p0_1','p1_1'),'before');
 assert.equal(compare('p1_1','p3_1'),'concurrent');
 assert.equal(compare('p1_2','p2_1'),'before');
 assert.equal(compare('p2_1','p3_2'),'concurrent');
 assert.equal(compare('p2_1','p2_2'),'before');
});
test('trace validation refuses tampering, invalid requests, clocks and oversized audits',()=>{
 const ds=small(),r=simulatePocketClocks(ds,{horizon:10});
 const modified=structuredClone(r);modified.ticks[0].domains[1].pulse=99;
 assert.equal(verifyPocketClocks(modified),false);
 assert.throws(()=>auditPulseCausality(modified),/integrity/);
 assert.throws(()=>simulatePocketClocks(ds,{signals:[{tick:1,domain:1}]}),/signal configuration/);
 const sig=small();Object.assign(sig[2],{mode:'signal',period:1,phase:0});
 assert.throws(()=>simulatePocketClocks(sig,{signals:[{tick:2,domain:2},{tick:2,domain:2}]}),/duplicate signal/);
 assert.throws(()=>simulatePocketClocks(ds.map(d=>({...d,lease:-1}))),/clock configuration/);
 assert.throws(()=>auditPulseCausality(simulatePocketClocks(ds,{horizon:200})),/audit bounds/);
});
