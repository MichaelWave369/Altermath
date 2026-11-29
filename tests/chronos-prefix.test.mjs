import test from 'node:test';
import assert from 'node:assert/strict';
import {runPhase} from '../src/chronos-phase.mjs';
import {fixtureDomains,fixtureJobs} from '../src/phiorbit-nested.mjs';
import {observation,describePrefix,fitPrefix,decidePrefix,studyPrefix,TRAIN,HOLDOUT} from '../src/chronos-prefix.mjs';
let cached;const study=()=>cached??=studyPrefix();
test('first-frame observation excludes future attributes and rejects future rows',()=>{
 const jobs=fixtureJobs(811,'mixed');
 const a=observation(jobs),b=observation(jobs.map(j=>j.release>=60?{...j,domain:6,deadline:511}:j));
 assert.deepEqual(a,b);
 assert.throws(()=>describePrefix([...a,{id:4095,release:60,domain:3}]),/prefix only/);
 assert.equal(describePrefix([]).kind,'unknown');
});
test('hand-built features distinguish steady concentration, bursts and rotating dominance',()=>{
 const hot=Array.from({length:60},(_,i)=>({id:i,release:i,domain:3}));
 const rotating=hot.map(r=>({...r,domain:r.release<30?3:4}));
 const burst=Array.from({length:40},(_,i)=>({id:i,release:Math.floor(i/8)*12,domain:3+i%4}));
 assert.equal(describePrefix(hot).kind,'concentrated');
 assert.equal(describePrefix(rotating).kind,'unknown');
 assert.equal(describePrefix(burst).kind,'bursty');
});
test('second-frame switch preserves first-frame receipts, causal admission and quota',()=>{
 const ds=fixtureDomains(),jobs=fixtureJobs(811,'mixed');
 const baseline=runPhase(ds,jobs,{policy:'staggered'});
 for(const variant of ['staggered','golden-block','adaptive-fibonacci','random']){
  const r=runPhase(ds,jobs,{policy:'staggered',secondFrame:variant});
  assert.deepEqual(r.ticks.slice(0,60),baseline.ticks.slice(0,60));
  assert.deepEqual(r.completed.filter(j=>j.tick<60),baseline.completed.filter(j=>j.tick<60));
  assert.equal(r.metrics.activationFuel,120);
  const seen=new Set();
  for(const j of r.completed){assert.ok(j.depends.every(d=>seen.has(d)));seen.add(j.id);}
  if(variant==='staggered'){assert.deepEqual(r.ticks,baseline.ticks);assert.equal(r.finalState,baseline.finalState);}
 }
 assert.throws(()=>runPhase(ds,jobs,{policy:'golden',secondFrame:'random'}),/second frame/);
});
test('new disjoint seed matrix; immutable fit and leakage rejection',()=>{
 const s=study();
 assert.ok(TRAIN.every(x=>!HOLDOUT.includes(x)));
 assert.equal(s.train.length,192);assert.equal(s.rows.length,216);assert.equal(s.decisions.length,36);
 assert.deepEqual(fitPrefix([...s.train].reverse()),s.model);
 assert.throws(()=>fitPrefix([...s.train.slice(1),{...s.train[0],seed:HOLDOUT[0]}]),/training split/);
 assert.equal(decidePrefix(s.model,[],{quota:15,cap:6}).variant,'staggered');
 assert.throws(()=>decidePrefix({...s.model,digest:'bad'},[],{}),/integrity/);
});
test('matched holdout budgets, prefix equality, signed suffix outcome',()=>{
 const s=study();
 for(const d of s.decisions){
  const rows=s.rows.filter(r=>r.seed===d.seed&&r.family===d.family&&r.quota===d.quota&&r.cap===d.cap);
  assert.equal(rows.length,6);assert.equal(new Set(rows.map(r=>r.prefixDigest)).size,1);
  assert.ok(rows.every(r=>r.activationFuel===d.quota*8&&r.offered===d.offered));
  assert.equal(d.selected-d.baseline,d.suffixDelta);
  assert.ok(d.oracle>=d.selected);
  if(d.decision.features.kind==='unknown')assert.equal(d.decision.variant,'staggered');
 }
 console.log('CHRONOS_R14_SUMMARY '+JSON.stringify({model:s.model,summary:s.summary}));
});
