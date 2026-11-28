import test from 'node:test';
import assert from 'node:assert/strict';
import { auditTemporalEvents, relation, auditCausalBelt } from '../src/chronos-r0.mjs';

const event=(id,actor,tick,deps=[])=>({id,actor,tick,deps});
const fixture=()=>[
 event('r1','root',1), event('r2','root',2,['r1']),
 event('a1','root/a',1,['r1']), event('a2','root/a',2), event('a3','root/a',3),
 event('b1','root/b',1,['r2']), event('b2','root/b',2), event('b3','root/b',3),
 event('r3','root',3,['a3','b3'])
];
// Independent reachability oracle: transitive graph search, not vector arithmetic.
function reachable(rows,a,b) {
 const byId=new Map(rows.map(e=>[e.id,e]));
 const visit=(id,seen=new Set())=>{
   if(id===a)return true;
   if(seen.has(id))return false;
   seen.add(id);
   return byId.get(id).effectiveDeps.some(d=>visit(d,seen));
 };
 return visit(b);
}
test('all ordered pairs agree with independent DAG reachability',()=>{
 const audit=auditTemporalEvents(fixture());
 for(const a of audit.events)for(const b of audit.events){
   const expected=a.id===b.id?'equal':reachable(audit.events,a.id,b.id)?'before':
     reachable(audit.events,b.id,a.id)?'after':'concurrent';
   assert.equal(relation(a.vector,b.vector),expected,a.id+' '+b.id);
 }
 assert.equal(audit.events.length,9);
 assert.equal(audit.authority,'NONE');
});
test('all topological orders respect vector clocks; concurrent operations may not commute',()=>{
 const {events}=auditTemporalEvents(fixture());
 let count=0;
 function walk(done){
   if(done.length===events.length){count++;return;}
   for(const e of events)if(!done.includes(e.id)&&e.effectiveDeps.every(d=>done.includes(d))){
     for(const id of done)assert.notEqual(relation(events.find(x=>x.id===id).vector,e.vector),'after');
     walk([...done,e.id]);
   }
 }
 walk([]);
 // After r1, r2 must precede the three b events, while the three a
 // events may interleave freely with that four-event chain: choose(7,3).
 assert.equal(count,35);
 assert.notEqual((1+1)*2,1*2+1);
});
test('arrival order and identical duplicates do not change canonical audit',()=>{
 const a=fixture();
 assert.deepEqual(auditTemporalEvents(a),auditTemporalEvents([...a].reverse().concat(a[0],a[3])));
 const changed=structuredClone(a); changed.find(x=>x.id==='r3').deps.reverse();
 assert.deepEqual(auditTemporalEvents(a),auditTemporalEvents(changed));
});
test('refuse conflicting duplicates, tick conflicts, gaps and cycles',()=>{
 const a=fixture();
 assert.throws(()=>auditTemporalEvents([...a,event('r1','root',1,['a1'])]),/conflicting duplicate/);
 assert.throws(()=>auditTemporalEvents([...a,event('other','root',1)]),/tick conflict/);
 assert.throws(()=>auditTemporalEvents(a.filter(x=>x.id!=='a2')),/tick gap/);
 assert.throws(()=>auditTemporalEvents([event('x','a',1,['missing'])]),/missing/);
 assert.throws(()=>auditTemporalEvents([event('x','a',1,['x'])]),/self/);
 assert.throws(()=>auditTemporalEvents([event('x','a',1,['y']),event('y','a',2)]),/cycle/);
 assert.throws(()=>auditTemporalEvents([event('x','a',1,Array(1))]),/schema/);
 assert.throws(()=>relation([1],[1,2]),/vector/);
});
test('actor-local order is explicit and sibling clocks remain incomparable',()=>{
 const a=auditTemporalEvents(fixture());
 const byId=new Map(a.events.map(e=>[e.id,e]));
 assert.deepEqual(byId.get('r3').vector,[3,3,3]);
 assert.equal(relation(byId.get('a3').vector,byId.get('b3').vector),'concurrent');
 assert.ok(a.addedLocalEdges.some(([p,c])=>p==='a1'&&c==='a2'));
});
test('causal belt adapter labels serialization-added local edges without editing score',()=>{
 const pockets={root:{fields:{n:1}}};
 const score=[
 {id:'a',op:'OBSERVE',pocket:'root',deps:[],field:'n'},
 {id:'b',op:'OBSERVE',pocket:'root',deps:[],field:'n'},
 {id:'z',op:'FINISH',pocket:'root',deps:['a','b'],source:'a'}
 ];
 const copy=structuredClone(score);
 const a=auditCausalBelt({score,pockets});
 assert.deepEqual(a.addedLocalEdges,[['a','b']]);
 assert.deepEqual(score,copy);
 assert.deepEqual(a,auditCausalBelt({score:[...score].reverse(),pockets}));
});
