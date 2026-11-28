import test from 'node:test';
import assert from 'node:assert/strict';
import {windows,runPhase,POLICIES} from '../src/chronos-phase.mjs';
import {fixtureDomains,fixtureJobs} from '../src/phiorbit-nested.mjs';
import {runCondition,studyRobust,stressJobs,VARIANTS,QUOTAS} from '../src/chronos-robust.mjs';
test('quota and phase sweep preserves distinct bins; phase rotates exact sets',()=>{
 for(const quota of QUOTAS)for(const policy of POLICIES.slice(0,4))
 for(const goldenSpacing of ['adjacent','block']){
  const a=windows(policy,2,4,123,0,{quota,goldenSpacing});
  const b=windows(policy,2,4,123,0,{quota,goldenSpacing,phaseOffset:7});
  assert.equal(a.length,quota);assert.equal(new Set(a).size,quota);
  assert.deepEqual(b,a.map(x=>(x+7)%60).sort((x,y)=>x-y));
 }
 assert.notDeepEqual(windows('golden',1,4,123,0),windows('golden',1,4,123,0,{goldenSpacing:'block'}));
});
test('default R1 configuration produces identical trace to explicit defaults',()=>{
 const ds=fixtureDomains(),jobs=fixtureJobs(369,'burst');
 for(const policy of POLICIES)assert.deepEqual(runPhase(ds,jobs,{policy}),
  runPhase(ds,jobs,{policy,quota:15,phaseOffset:0,goldenSpacing:'adjacent'}));
});
test('tight root budget, exact activation cost and job accounting across variants',()=>{
 for(const variant of VARIANTS){
  const r=runCondition({seed:123,workload:'minority-burst',quota:20,cap:4,offset:7,variant});
  assert.equal(r.windows,160);assert.equal(r.activationFuel,160);
  assert.equal(r.uncoveredActivation,0);assert.ok(r.rootFuel<=480);
  assert.equal(r.completed+r.blocked+r.expired+r.outstanding,r.offered);
  assert.ok(r.perDomain.every(d=>d.windows===40));
 }
 const r=runCondition({seed:123,workload:'hot-leaf',quota:10,cap:4,offset:0,variant:'synchronized'});
 assert.equal(r.completed,0); // all four simultaneous leaf activations exhaust root fuel
});
test('stress fixtures are uneven and preserve offered jobs and source dependencies',()=>{
 const a=stressJobs(123,'hot-leaf'),b=fixtureJobs(123,'mixed');
 assert.ok(a.filter(j=>j.domain===3).length>a.length*0.7);
 assert.deepEqual(a.map(j=>j.depends),b.map(j=>j.depends));
 const m=stressJobs(123,'minority-burst');
 assert.ok(m.filter(j=>j.domain===6).length<m.filter(j=>j.domain===3).length);
});
test('adaptive reference independent of static offset; invalid configurations refuse',()=>{
 const c={seed:123,workload:'hot-leaf',quota:15,cap:6,variant:'adaptive-fibonacci'};
 assert.equal(runCondition({...c,offset:0}).traceDigest,runCondition({...c,offset:7}).traceDigest);
 assert.throws(()=>runPhase(fixtureDomains(),[],{quota:12}),/options/);
 assert.throws(()=>runPhase(fixtureDomains(),[],{policy:'adaptive-fibonacci',phaseOffset:7}),/options/);
});
test('complete robustness matrix, matched costs and paired deltas',()=>{
 const s=studyRobust();
 assert.equal(s.rows.length,288);
 for(const r of s.rows){
  assert.equal(r.activationFuel,r.quota*8);assert.equal(r.uncoveredActivation,0);
  assert.equal(r.offered,r.completed+r.expired+r.blocked+r.outstanding);
  assert.ok(r.minCompletion===null||(r.minCompletion>=0&&r.minCompletion<=1));
 }
 for(const row of s.summary)assert.equal(row.wins+row.ties+row.losses,48);
 const b=s.summary.find(r=>r.variant==='staggered');
 assert.equal(b.ties,48);assert.equal(b.completionDelta,0);
 console.log('CHRONOS_R11_SUMMARY '+JSON.stringify(s.summary));
});
