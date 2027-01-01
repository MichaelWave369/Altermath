import {test} from 'node:test';
import assert from 'node:assert/strict';
import {action,winding,potential} from './model.mjs';
test('vacuum minima and barrier',()=>{assert.equal(potential(1),0);assert.equal(potential(-1),0);assert.equal(potential(0),.5)});
test('action agrees with analytic finite interval integral',()=>{const r=action();const u=Math.tanh(r.extent);assert.ok(Math.abs(r.action-2*(u-u**3/3))<1e-9)});
test('reverse has equal action and opposite charge',()=>{const a=action(),b=action({reverse:true});assert.equal(a.action,b.action);assert.equal(a.endpointCharge,-b.endpointCharge)});
test('finite interval converges',()=>{assert.ok(Math.abs(action({extent:8}).action-4/3)<Math.abs(action({extent:2}).action-4/3))});
test('winding orientation and global rotation',()=>{const a=Array.from({length:32},(_,i)=>2*Math.PI*i/32);assert.equal(winding(a),1);assert.equal(winding(a.map(x=>-x)), -1);assert.equal(winding(a.map(x=>x+.7)),1);assert.equal(winding(a.map(()=>0)),0)});
test('invalid and ambiguous inputs refused',()=>{assert.throws(()=>action({steps:Infinity}));assert.throws(()=>winding([0,Math.PI,0]));assert.throws(()=>winding([0,NaN,0]))});
