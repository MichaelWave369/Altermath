import test from 'node:test';
import assert from 'node:assert/strict';
import {simulateLifecycle,verifyLifecycle} from '../src/chronos-lifecycle.mjs';
import {fixture,run,action,enter,reinterpret,correct,retire,witness} from '../scripts/chronos-r32-fixtures.mjs';
const status=r=>r.records.map(n=>[n.id,n.status,n.preferred]);
test('dependent reinterpretation changes preference without retiring evidence',()=>{
 const r=run(fixture(),[enter(),reinterpret()]);
 assert.deepEqual(status(r),[['mA','ACTIVE',false],['mB','ACTIVE',true]]);
 assert.equal(r.records[1].parent,'mA');assert.equal(r.records[1].replaces,null);
 assert.deepEqual(r.snapshots[6].active,['mA','mB']);assert.deepEqual(r.snapshots[6].preferred,['mB']);
});
test('structurally independent correction blocks affected closure, not replacement',()=>{
 const r=run(fixture(9),[enter(),reinterpret(),correct()]);
 assert.deepEqual(r.snapshots[8].active,['mC']);
 assert.deepEqual(status(r),[['mA','WITHDRAWN',false],['mB','WITHDRAWN',false],['mC','ACTIVE',true]]);
 assert.equal(r.records[2].parent,null);assert.equal(r.records[2].replaces,'mA');
 assert.deepEqual(r.receipts.find(x=>x.action?.op==='CORRECT').affected,['mA','mB']);
});
test('retirement and withdrawal propagate independently; no automatic preference restoration',()=>{
 const r=run(fixture(),[enter(),reinterpret(),retire()]);
 assert.deepEqual(status(r),[['mA','RETIRED',false],['mB','HELD',false]]);
 assert.deepEqual(r.snapshots[8].preferred,[]);
 const w=run(fixture(9),[enter(),reinterpret()]);
 assert.deepEqual(status(w),[['mA','WITHDRAWN',false],['mB','WITHDRAWN',false]]);
 assert.deepEqual(w.snapshots[6].preferred,['mB']);assert.deepEqual(w.snapshots[9].preferred,[]);
});
test('exact work, prior reception, one packet per destination and preferred-target rules',()=>{
 const f=fixture(),r=run(f,[action('early','ENTER','early',null,'tA'),enter(),reinterpret(),
  action('duplicate','ENTER','duplicate',null,'tB'),action('retry','REINTERPRET','retry','mA','tC')]);
 assert.deepEqual(r.receipts.map(x=>x.reason),['RECEPTION_NOT_PRIOR','ADMITTED','ADMITTED','DUPLICATE_PACKET','TARGET_NOT_PREFERRED']);
 for(const x of r.receipts.filter(x=>!x.admitted))assert.equal(x.before,x.after);
 assert.equal(run(f,[action('wrong','ENTER','correct',null,'tC')]).receipts[0].reason,'WORK_SCOPE');
});
test('revoked ancestry refuses renewal; historical preference does not restore access',()=>{
 const r=run(fixture(9),[enter(),reinterpret(),action('retry','REINTERPRET','retry','mB','tC')]);
 assert.equal(r.receipts.at(-1).reason,'TARGET_INACTIVE');
 assert.deepEqual(r.snapshots[6].preferred,['mB']);assert.deepEqual(r.snapshots[10].preferred,[]);
});
test('canonical replay and tamper refusal',()=>{
 const f=fixture(),r=run(f,[enter(),reinterpret(),correct()]);
 assert.deepEqual(r,run(f,[correct(),reinterpret(),enter()]));
 const bad=structuredClone(r);bad.records[0].preferred=true;
 assert.equal(verifyLifecycle(f.clock,f.work,f.carriage,bad),false);
 assert.throws(()=>simulateLifecycle(f.clock,f.work,{...f.carriage,digest:'bad'}),/upstream integrity/);
 assert.throws(()=>run(f,[enter(),action('other','ENTER','enter',null,'tB')]),/action schema/);
 assert.equal(Object.keys(witness().scenarios).length,5);
});
