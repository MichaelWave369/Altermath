import test from 'node:test';
import assert from 'node:assert/strict';
import {windows,runPhase,studyPhase,POLICIES} from '../src/chronos-phase.mjs';
import {fixtureDomains,fixtureJobs} from '../src/phiorbit-nested.mjs';
test('fixed policies have exact distinct quantized windows',()=>{
 for(const p of POLICIES.slice(0,4))for(let i=0;i<4;i++)for(let f=0;f<2;f++){
  const w=windows(p,i,4,369,f);
  assert.equal(w.length,15);assert.equal(new Set(w).size,15);
  assert.ok(w.every(x=>Number.isInteger(x)&&x>=0&&x<60));
  assert.deepEqual(w,windows(p,i,4,369,f));
 }
 assert.deepEqual(windows('synchronized',0,4,369,0),windows('synchronized',3,4,369,0));
 assert.equal(windows('staggered',0,4,369,0).filter(x=>windows('staggered',1,4,369,0).includes(x)).length,0);
});
test('all policies conserve frame quotas, fuel, causal prerequisites and job accounting',()=>{
 const ds=fixtureDomains(),jobs=fixtureJobs(369,'burst');
 for(const policy of POLICIES){
  const r=runPhase(ds,jobs,{policy});
  const done=new Set();
  for(const t of r.ticks){
   assert.ok(t.used.every((n,i)=>n<=ds[i].cap));
   assert.equal(t.used[0],t.charged+t.executed.length);
   for(const id of t.executed){
    const j=r.program.find(x=>x.id===id);
    assert.ok(j.depends.every(d=>done.has(d)));
    assert.ok(t.active.includes(j.domain)&&j.release<=t.tick&&j.deadline>=t.tick);
    done.add(id);
   }
  }
  for(let f=0;f<2;f++)for(const id of [3,4,5,6])
   assert.equal(r.ticks.slice(f*60,(f+1)*60).filter(t=>t.active.includes(id)).length,15);
  assert.equal(r.metrics.windows,120);assert.equal(r.metrics.activationFuel,120);
  assert.equal(r.metrics.uncoveredActivation,0);
  assert.equal(r.metrics.offered,r.metrics.completed+r.metrics.expired+r.metrics.blocked+r.metrics.outstanding);
 }
});
test('exact synchronized versus staggered overlap control',()=>{
 const ds=fixtureDomains(),a=runPhase(ds,[],{policy:'synchronized'}),b=runPhase(ds,[],{policy:'staggered'});
 assert.equal(a.metrics.simultaneousPairs,180);assert.equal(b.metrics.simultaneousPairs,0);
 assert.equal(a.metrics.idleWindows,120);assert.equal(b.metrics.idleWindows,120);
 assert.equal(a.metrics.activationFuel,b.metrics.activationFuel);
});
test('adaptive selection does not use future arrivals',()=>{
 const ds=fixtureDomains(),jobs=fixtureJobs(369,'mixed');
 const a=runPhase(ds,[],{policy:'adaptive-fibonacci'});
 const b=runPhase(ds,jobs.filter(j=>j.release>=0),{policy:'adaptive-fibonacci'});
 // Add a standalone future job: no earlier activation can change.
 const future=[{...jobs[0],id:0,release:50,deadline:55,depends:[]}];
 const c=runPhase(ds,future,{policy:'adaptive-fibonacci'});
 assert.deepEqual(a.ticks.slice(0,50),c.ticks.slice(0,50));
 assert.equal(b.metrics.windows,a.metrics.windows);
});
test('reproducible complete study and separately labeled EDF reference',()=>{
 const s=studyPhase();
 assert.equal(s.rows.length,54);
 assert.equal(s.rows.filter(r=>r.matched===false).length,9);
 assert.ok(s.rows.filter(r=>r.matched!==false).every(r=>r.windows===120&&r.activationFuel===120));
 const ds=fixtureDomains(),jobs=fixtureJobs(963,'tight');
 assert.equal(runPhase(ds,jobs).digest,runPhase(ds,jobs).digest);
});
test('invalid configuration and dependency graph refuse',()=>{
 const ds=fixtureDomains(),jobs=fixtureJobs(369,'mixed');
 assert.throws(()=>runPhase(ds,jobs,{horizon:61}),/options/);
 assert.throws(()=>runPhase(ds,[{...jobs[0],domain:0}]),/leaf jobs/);
 assert.throws(()=>runPhase(ds,[{...jobs[0],depends:[4095]}]),/unknown dependency/);
 assert.throws(()=>windows('golden',4,4,369,0),/window options/);
});
