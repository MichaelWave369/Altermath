import test from 'node:test';
import assert from 'node:assert/strict';
import {runPhase} from '../src/chronos-phase.mjs';
import {fixtureDomains} from '../src/phiorbit-nested.mjs';
import {stressJobs,VARIANTS} from '../src/chronos-robust.mjs';
import {balancedOrder,benchmark} from '../src/chronos-host-bench.mjs';

test('instrumentation preserves complete deterministic body and digest',()=>{
 const domains=fixtureDomains(),jobs=stressJobs(123,'hot-leaf');
 for(const policy of ['staggered','golden','adaptive-fibonacci']){
  const plain=runPhase(domains,jobs,{policy});
  const {hostTiming:t,...profiled}=runPhase(domains,jobs,{policy,profile:true});
  assert.deepEqual(profiled,plain);
  assert.equal(t.phaseCalls,120);
  assert.equal(t.executionCalls,plain.metrics.completed);
  assert.equal(t.selectionCalls,120+t.executionCalls);
  for(const n of ['phaseNs','selectionNs','executionNs'])assert.ok(Number.isSafeInteger(t[n])&&t[n]>=0);
 }
});
test('six-round cyclic order balances each ordinal position',()=>{
 for(let slot=0;slot<6;slot++){
  assert.deepEqual(Array.from({length:6},(_,r)=>balancedOrder(r)[slot]).sort(),[...VARIANTS].sort());
  assert.deepEqual(Array.from({length:6},(_,r)=>balancedOrder(r+6)[slot]).sort(),[...VARIANTS].sort());
 }
});
test('benchmark pairs both timing modes, records context and verifies deterministic digests',()=>{
 const b=benchmark({repeats:1,warmups:0});
 assert.equal(b.rows.length,24);assert.equal(b.summary.length,12);assert.equal(b.checks.length,12);
 for(const c of b.checks){
  const pair=b.rows.filter(r=>r.seed===c.seed&&r.variant===c.variant);
  assert.equal(pair.length,2);
  assert.ok(pair.every(r=>r.digest===c.digest&&r.completed===c.completed&&r.elapsedNs>=0));
  assert.equal(pair.filter(r=>r.profile).length,1);
 }
 assert.equal(b.authority,'NONE');
 assert.throws(()=>benchmark({repeats:0}),/bounds/);
 assert.throws(()=>runPhase(fixtureDomains(),[],{profile:'yes'}),/profile option/);
});
