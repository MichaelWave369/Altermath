import test from 'node:test';
import assert from 'node:assert/strict';
import {latticeFixture} from '../scripts/chronos-r4-fixture.mjs';
import {fixture,run,enter,reinterpret} from '../scripts/chronos-r32-fixtures.mjs';
import {projectLattice,verifyProjection} from '../src/chronos-lattice.mjs';
test('projection preserves source decisions and explicit forward relations',()=>{
 const p=latticeFixture(),map=new Map(p.events.map(e=>[e.event_id,e]));
 assert.equal(map.size,p.events.length);
 for(const e of p.explicitRelations)assert.ok(map.get(e.source).sequence_index<map.get(e.target).sequence_index);
 assert.ok(p.events.some(e=>e.provenance.decision==='RECEPTION_NOT_PRIOR'));
 assert.ok(p.events.some(e=>e.provenance.decision==='ANCESTOR_WITHDRAWN'));
 assert.ok(p.explicitRelations.some(e=>e.relation==='admitted_send'));
 assert.ok(p.explicitRelations.some(e=>e.relation==='ancestor_withdrawal'));
 assert.ok(!p.explicitRelations.some(e=>e.source==='pulse-1-1'&&e.target==='pulse-2-1'));
 assert.ok(p.events.every(e=>e.provenance.telemetry==='UNMEASURED_PLACEHOLDERS'));
 assert.equal(p.authority,'NONE');
});
test('projection deterministic and tampered input refused',()=>{
 const f=fixture(),r=run(f,[enter(),reinterpret()]),p=projectLattice(f.clock,f.work,f.carriage,r);
 assert.deepEqual(p,projectLattice(f.clock,f.work,f.carriage,r));
 assert.equal(verifyProjection(f.clock,f.work,f.carriage,r,p),true);
 const bad=structuredClone(p);bad.explicitRelations.pop();
 assert.equal(verifyProjection(f.clock,f.work,f.carriage,r,bad),false);
 assert.throws(()=>projectLattice(f.clock,f.work,f.carriage,{...r,digest:'bad'}),/integrity/);
});
