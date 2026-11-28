import test from 'node:test';
import assert from 'node:assert/strict';
import {recordHistory,checkpoint,recoverCheckpoint,planCompensation,verifyCompensation} from '../src/chronos-recovery.mjs';
const e=(id,actor,tick,op,arg,deps=[])=>({id,actor,tick,op,arg,deps,source:'fixture/'+id});
const fixture=()=>[
 e('a','root/a',1,'ADD',2),e('b','root/b',1,'MUL',3),
 e('c','root/a',2,'ADD',4),e('d','root',1,'ADD',5,['c'])
];
const history=()=>recordHistory({initial:1,events:fixture()});
test('every checkpoint reconstructs the recorded final state including genesis and head',()=>{
 const h=history();assert.equal(h.finalState,18);
 for(let i=0;i<=h.events.length;i++){
  const c=checkpoint(h,i),r=recoverCheckpoint(h,c);
  assert.equal(r.state,18);assert.equal(r.replayed,h.events.length-i);
 }
 assert.equal(checkpoint(h,2).state,9);
});
test('causal compensation closes local and cross-pocket descendants and retains concurrent work',()=>{
 const h=history(),copy=structuredClone(h);
 const p=planCompensation(h,{target:'a',maxInvalidated:3,maxReplay:1});
 assert.deepEqual(p.invalidated,['a','c','d']);assert.deepEqual(p.retained,['b']);
 assert.equal(p.proposedState,3);assert.equal(p.previous,h.head);
 assert.equal(verifyCompensation(h,p),true);assert.deepEqual(h,copy);
 assert.equal(verifyCompensation(h,{...p,proposedState:99}),false);
});
test('independent direct reference for every target on the frozen fixture',()=>{
 const h=history();
 // Hand-derived survivor folds; no vector-clock or recovery implementation reused.
 for(const [target,state,invalidated] of [
  ['a',3,['a','c','d']],['b',12,['b']],['c',9,['c','d']],['d',13,['d']]
 ]){
  const p=planCompensation(h,{target,maxInvalidated:4,maxReplay:4});
  assert.equal(p.proposedState,state);assert.deepEqual(p.invalidated,invalidated);
 }
});
test('commutative and noncommutative concurrent replays retain distinct observed histories',()=>{
 const a=e('a','a',1,'ADD',1),b=e('b','b',1,'MUL',2);
 const x=recordHistory({initial:1,events:[a,b]}),y=recordHistory({initial:1,events:[b,a]});
 assert.equal(x.causalDigest,y.causalDigest);assert.equal(x.finalState,4);assert.equal(y.finalState,3);
 assert.notEqual(x.head,y.head);
 const c={...b,op:'ADD'};
 const u=recordHistory({initial:1,events:[a,c]}),v=recordHistory({initial:1,events:[c,a]});
 assert.equal(u.finalState,v.finalState);assert.notEqual(u.head,v.head);
});
test('refuse invalid order, duplicate, source or overflowing arithmetic',()=>{
 const a=fixture();
 assert.throws(()=>recordHistory({initial:1,events:[a[2],a[0],a[1],a[3]]}),/violates causality/);
 assert.throws(()=>recordHistory({initial:1,events:[a[0],a[0]]}),/duplicate/);
 assert.throws(()=>recordHistory({initial:1,events:[{...a[0],source:''}]}),/schema/);
 assert.throws(()=>recordHistory({initial:1000000000,events:[a[0]]}),/state bound/);
});
test('fail closed on modified history, snapshot, epoch and insufficient budget',()=>{
 const h=history(),c=checkpoint(h,1);
 assert.throws(()=>recoverCheckpoint(h,{...c,state:99}),/integrity/);
 assert.throws(()=>checkpoint({...h,finalState:0},1),/integrity/);
 assert.throws(()=>checkpoint({...h,epoch:'other'},1),/epoch/);
 assert.throws(()=>planCompensation(h,{target:'a',maxInvalidated:2,maxReplay:4}),/budget exceeded/);
 assert.throws(()=>planCompensation(h,{target:'a',maxInvalidated:3,maxReplay:0}),/budget exceeded/);
});
test('external marker downstream or concurrent-after target refuses; prior marker is untouched',()=>{
 const a=e('a','a',1,'ADD',1),x=e('x','x',1,'EXTERNAL',0);
 for(const marker of [x,{...x,deps:['a']}]){
  const h=recordHistory({initial:1,events:[a,marker]});
  assert.throws(()=>planCompensation(h,{target:'a',maxInvalidated:2,maxReplay:2}),/external effect/);
 }
 const h=recordHistory({initial:1,events:[x,a]});
 assert.equal(planCompensation(h,{target:'a',maxInvalidated:1,maxReplay:1}).proposedState,1);
 assert.throws(()=>planCompensation(h,{target:'x',maxInvalidated:2,maxReplay:2}),/external effect/);
});
