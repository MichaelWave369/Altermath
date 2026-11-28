import test from 'node:test';
import assert from 'node:assert/strict';
import {TRAIN,HOLDOUT,SHIFT,trainingRows,fitSelector,select,studySelector} from '../src/chronos-selector.mjs';
let cached;
const study=()=>cached??=studySelector();
test('frozen training and holdout disjoint; complete matrix',()=>{
 const s=study();
 assert.ok(TRAIN.every(x=>!HOLDOUT.includes(x)));
 assert.equal(s.train.length,192);assert.equal(s.rows.length,216);assert.equal(s.decisions.length,36);
 assert.ok(s.train.every(r=>TRAIN.includes(r.seed)));
 assert.ok(s.rows.every(r=>HOLDOUT.includes(r.seed)));
 assert.equal(s.model.rules.length,8);
});
test('fit invariant to arrival order and refuses holdout leakage',()=>{
 const {train,model}=study();
 assert.deepEqual(fitSelector([...train].reverse()),model);
 assert.throws(()=>fitSelector([...train.slice(1),{...train[0],seed:HOLDOUT[0]}]),/training split/);
 assert.throws(()=>fitSelector([...train.slice(1),train[1]]),/duplicate/);
});
test('known selection only uses declared metadata; unseen falls back',()=>{
 const {model}=study();
 const c={workload:'hot-leaf',quota:15,cap:6};
 assert.deepEqual(select(model,c),select(model,{...c,seed:951,completed:999}));
 assert.equal(select(model,{...c,workload:SHIFT}).variant,'staggered');
 assert.equal(select(model,{...c,quota:10}).variant,'staggered');
 assert.throws(()=>select({...model,digest:'bad'},c),/integrity/);
});
test('training choices improve completion only with no worse aggregate zero-service count',()=>{
 const {train,model}=study();
 for(const rule of model.rules){
  const group=train.filter(r=>r.workload===rule.workload&&r.quota===rule.quota&&r.cap===rule.cap);
  const sum=(v,k)=>group.filter(r=>r.variant===v).reduce((s,r)=>s+r[k],0);
  assert.ok(sum(rule.variant,'zeroService')<=sum('staggered','zeroService'));
  if(rule.variant!=='staggered')assert.ok(sum(rule.variant,'completed')>sum('staggered','completed'));
 }
});
test('held-out decision oracle and resource parity; shifted baseline exact',()=>{
 const s=study();
 for(const d of s.decisions){
  const a=s.rows.filter(r=>r.seed===d.seed&&r.workload===d.workload&&r.quota===d.quota&&r.cap===d.cap);
  assert.equal(a.length,6);assert.ok(a.every(r=>r.offered===d.offered&&r.activationFuel===d.quota*8));
  assert.equal(d.oracle,Math.max(...a.map(r=>r.completed)));
  assert.equal(d.selectedCompleted,a.find(r=>r.variant===d.selected).completed);
  assert.ok(d.regret>=0);
  if(d.workload===SHIFT){assert.equal(d.selected,'staggered');assert.equal(d.completionDelta,0);}
 }
 for(const r of s.summary)assert.equal(r.wins+r.ties+r.losses,r.conditions);
 console.log('CHRONOS_R13_SUMMARY '+JSON.stringify({model:s.model,summary:s.summary}));
});
