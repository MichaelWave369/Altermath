import test from 'node:test';
import assert from 'node:assert/strict';
import {simulatePocketClocks} from '../src/chronos-pocket-clocks.mjs';
import {simulateWork,verifyWork} from '../src/chronos-work.mjs';
const clock=()=>simulatePocketClocks([
 {id:0,parent:null,period:1,phase:0,cap:6,mode:'periodic',lease:8},
 {id:1,parent:0,period:1,phase:0,cap:4,mode:'periodic',lease:8},
 {id:2,parent:1,period:1,phase:0,cap:3,mode:'periodic',lease:8},
 {id:3,parent:0,period:2,phase:0,cap:3,mode:'periodic',lease:8},
 {id:4,parent:1,period:1,phase:0,cap:3,mode:'periodic',lease:8}
],{horizon:8});
const g=(id,domain,maxUnits=20,maxCalls=10,start=0,end=8)=>({id,domain,operation:'compute',start,end,maxUnits,maxCalls});
const r=(id,domain,grant,tick,slots,deps=[],operation='compute')=>({id,domain,grant,tick,slots,deps,operation});
const reasons=x=>x.receipts.map(r=>r.reason);
test('clock activity cannot grant work or extend exact grant scope',()=>{
 const out=simulateWork(clock(),{rootFuel:20,grants:[g('ga',2)],requests:[
  r('a',2,'absent',0,[0]),r('b',4,'ga',0,[0]),r('c',2,'ga',0,[0],[],'other'),
  r('d',3,'absent',1,[0]),r('e',2,'ga',1,[0])]});
 assert.deepEqual(reasons(out),['NO_GRANT','SCOPE_MISMATCH','SCOPE_MISMATCH','CLOCK_INACTIVE','ADMITTED']);
 assert.equal(out.consumed,1);assert.equal(out.authority,'NONE');
});
test('exclusive slots and nested ancestor budgets refuse atomically',()=>{
 const out=simulateWork(clock(),{rootFuel:20,grants:[g('ga',2),g('gb',3),g('gc',4)],requests:[
  r('a',2,'ga',0,[0,1]),r('b',3,'gb',0,[1,2]),r('c',4,'gc',0,[2,3,4]),
  r('d',4,'gc',0,[2,3]),r('e',3,'gb',0,[4,5]),r('f',3,'gb',2,[0,1])]});
 assert.deepEqual(reasons(out),['ADMITTED','SLOT_OVERLAP','ANCESTOR_CAP','ADMITTED','ADMITTED','ADMITTED']);
 assert.deepEqual(out.byTick[0],{tick:0,used:[6,4,2,2,2],occupied:[0,1,2,3,4,5]});
 assert.equal(out.consumed,8);assert.equal(out.remainingFuel,12);
 for(const receipt of out.receipts.filter(x=>!x.admitted)){assert.equal(receipt.before,receipt.after);assert.equal(receipt.charged,0);}
 assert.deepEqual(out.remainingGrants.find(x=>x.id==='gb'),{id:'gb',calls:8,units:16});
});
test('root lifetime fuel, grant window, units and calls stay independent of clock lease',()=>{
 const out=simulateWork(clock(),{rootFuel:3,grants:[g('ga',2,2,2,1,4),g('gb',4,10,1)],requests:[
  r('a',2,'ga',0,[0]),r('b',2,'ga',1,[0,1]),r('c',2,'ga',2,[0]),
  r('d',4,'gb',2,[0]),r('e',4,'gb',3,[0]),r('f',2,'ga',4,[0]),
  r('h',4,'missing',4,[1])]});
 assert.deepEqual(reasons(out),['GRANT_WINDOW','ADMITTED','GRANT_EXHAUSTED','ADMITTED','GRANT_EXHAUSTED','GRANT_WINDOW','NO_GRANT']);
 assert.equal(out.remainingFuel,0);
 const fuel=simulateWork(clock(),{rootFuel:0,grants:[g('ga',2)],requests:[r('a',2,'ga',0,[0])]});
 assert.deepEqual(reasons(fuel),['ROOT_FUEL']);
});
test('dependency failure blocks descendants; unrelated request remains admissible',()=>{
 const out=simulateWork(clock(),{rootFuel:9,grants:[g('ga',2)],requests:[
  r('a',2,'missing',0,[0]),r('b',2,'ga',1,[0],['a']),r('c',2,'ga',1,[0])]});
 assert.deepEqual(reasons(out),['NO_GRANT','DEPENDENCY_REFUSED','ADMITTED']);
});
test('independent conservation fold matches every admitted request and per-tick resource cell',()=>{
 const c=clock(),requests=[];
 for(let t=0;t<8;t++)for(const d of [2,3,4])requests.push(r('r'+t+'_'+d,d,'g'+d,t,[t%6,(t+1)%6]));
 const report=simulateWork(c,{rootFuel:17,grants:[g('g2',2),g('g3',3),g('g4',4)],requests});
 let total=0;
 for(const t of report.byTick){
  const rows=report.receipts.filter(x=>x.admitted&&x.request.tick===t.tick);
  const slots=rows.flatMap(x=>x.request.slots);
  assert.equal(new Set(slots).size,slots.length);
  const expected=[slots.length,0,0,0,0];
  for(const x of rows){const d=x.request.domain;expected[d]+=x.charged;if(d===2||d===4)expected[1]+=x.charged;}
  assert.deepEqual(t.used,expected);assert.ok(expected.every((n,i)=>n<=c.domains[i].cap));total+=slots.length;
 }
 assert.equal(report.consumed,total);assert.equal(report.remainingFuel+total,17);
 assert.deepEqual(report,simulateWork(c,{...report.configuration,requests:[...requests].reverse(),grants:[...report.configuration.grants].reverse()}));
 assert.equal(verifyWork(c,report),true);
 const changed=structuredClone(report);changed.receipts[0].charged++;
 assert.equal(verifyWork(c,changed),false);
});
test('refuse malformed, duplicate or forward dependency input and tampered clocks',()=>{
 const c=clock(),a=r('a',2,'ga',0,[0]);
 assert.throws(()=>simulateWork(c,{rootFuel:5,requests:[a,a]}),/request schema/);
 assert.throws(()=>simulateWork(c,{rootFuel:5,requests:[{...a,slots:[0,0]}]}),/request schema/);
 assert.throws(()=>simulateWork(c,{rootFuel:5,requests:[{...a,deps:['b']},r('b',2,'ga',1,[0])]}),/dependency not earlier/);
 assert.throws(()=>simulateWork({...c,digest:'bad'},{rootFuel:5}),/clock integrity/);
});
