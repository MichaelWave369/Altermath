import test from 'node:test';
import assert from 'node:assert/strict';
import {simulatePocketClocks} from '../src/chronos-pocket-clocks.mjs';
import {simulateWork} from '../src/chronos-work.mjs';
import {simulateCarriage,verifyCarriage} from '../src/chronos-carriage.mjs';
function fixture(){
 const clock=simulatePocketClocks([
  {id:0,parent:null,period:1,phase:0,cap:6,mode:'periodic',lease:12},
  {id:1,parent:0,period:2,phase:0,cap:3,mode:'periodic',lease:6},
  {id:2,parent:0,period:3,phase:0,cap:3,mode:'periodic',lease:4},
  {id:3,parent:0,period:1,phase:0,cap:3,mode:'periodic',lease:12}
 ],{horizon:12});
 const work=simulateWork(clock,{rootFuel:6,grants:[{id:'produce',domain:1,operation:'produce-evidence',start:0,end:12,maxCalls:3,maxUnits:3}],
  requests:[{id:'origin',domain:1,grant:'produce',operation:'produce-evidence',tick:0,slots:[0],deps:[]},
   {id:'origin2',domain:1,grant:'produce',operation:'produce-evidence',tick:2,slots:[0],deps:[]},
   {id:'refused',domain:1,grant:'missing',operation:'produce-evidence',tick:4,slots:[0],deps:[]}]});
 return {clock,work};
}
const p=(id='p',origin='origin')=>({id,origin,type:'integer',value:369});
const g=(id,role,extra={})=>({id,role,source:1,destination:2,type:'integer',start:0,end:12,maxTransfers:2,revokedAt:null,...extra});
const t=(id='t',extra={})=>({id,packet:'p',destination:2,sendTick:2,receiveTick:3,sendGrant:'s',receiveGrant:'r',...extra});
const run=(f,opts={})=>simulateCarriage(f.clock,f.work,{packets:[p()],grants:[g('s','send'),g('r','receive')],transfers:[t()],...opts});
const reasons=r=>r.receipts.map(x=>x.reason);
test('admitted production, send and receive bind distinct local pulses and receipts',()=>{
 const f=fixture(),r=run(f);
 assert.deepEqual(reasons(r),['ADMITTED','ADMITTED']);
 assert.equal(r.packets[0].localPulse,1);
 assert.equal(r.receipts[0].pulse,2);assert.equal(r.receipts[1].pulse,2);
 assert.equal(r.receipts[1].sendReceiptIndex,1);
 assert.equal(r.receipts[0].packetDigest,r.receipts[1].packetDigest);
 assert.equal(r.packets[0].originReceipt,f.work.receipts[0].digest);
 assert.deepEqual(r.delivered,['p:2']);assert.equal(r.authority,'NONE');
 assert.equal(verifyCarriage(f.clock,f.work,r),true);
 const different=run(f,{transfers:[t('later',{sendTick:4,receiveTick:9})]});
 assert.deepEqual(different.receipts.map(x=>x.pulse),[3,4]);
});
test('production is not permission to send; send is not permission to receive',()=>{
 const f=fixture();
 assert.deepEqual(reasons(run(f,{grants:[]})),['NO_GRANT','NO_ADMITTED_SEND']);
 assert.deepEqual(reasons(run(f,{grants:[g('s','send')]})),['ADMITTED','NO_GRANT']);
 assert.deepEqual(reasons(run(f,{grants:[g('s','send'),g('r','receive',{type:'digest'})]})),['ADMITTED','SCOPE_MISMATCH']);
 assert.throws(()=>run(f,{packets:[p('p','refused')]}),/origin not admitted/);
 assert.throws(()=>run(f,{packets:[p(),p('q')]}),/duplicate origin/);
});
test('clock and causality gates refuse future origin and inactive sender or receiver',()=>{
 const f=fixture();
 assert.deepEqual(reasons(run(f,{transfers:[t('t',{sendTick:0})]})),['ORIGIN_NOT_PRIOR','NO_ADMITTED_SEND']);
 assert.deepEqual(reasons(run(f,{transfers:[t('t',{sendTick:1})]})),['CLOCK_INACTIVE','NO_ADMITTED_SEND']);
 assert.deepEqual(reasons(run(f,{transfers:[t('t',{receiveTick:4})]})),['ADMITTED','CLOCK_INACTIVE']);
});
test('revocation in transit blocks reception without refunding send grant',()=>{
 const f=fixture(),r=run(f,{grants:[g('s','send',{revokedAt:3}),g('r','receive')]});
 assert.deepEqual(reasons(r),['ADMITTED','SOURCE_REVOKED_IN_TRANSIT']);
 assert.deepEqual(r.remainingGrants,[{id:'r',remaining:2},{id:'s',remaining:1}]);
 assert.equal(r.receipts[1].before,r.receipts[1].after);assert.deepEqual(r.delivered,[]);
 assert.deepEqual(reasons(run(f,{grants:[g('s','send'),g('r','receive',{revokedAt:3})]})),['ADMITTED','REVOKED']);
 assert.deepEqual(reasons(run(f,{grants:[g('s','send',{end:2}),g('r','receive')]})),['GRANT_WINDOW','NO_ADMITTED_SEND']);
});
test('replay refused and finite grant count applies across distinct packets',()=>{
 const f=fixture(),r=run(f,{packets:[p(),p('q','origin2')],grants:[g('s','send',{maxTransfers:1}),g('r','receive')],
  transfers:[t('a'),t('b',{sendTick:4,receiveTick:6}),t('c',{packet:'q',sendTick:6,receiveTick:9})]});
 assert.deepEqual(reasons(r),['ADMITTED','ADMITTED','DUPLICATE_CARRIAGE','NO_ADMITTED_SEND','GRANT_EXHAUSTED','NO_ADMITTED_SEND']);
 assert.deepEqual(r.delivered,['p:2']);
 for(const x of r.receipts.filter(x=>!x.admitted))assert.equal(x.before,x.after);
});
test('canonical order, malformed input and receipt tampering',()=>{
 const f=fixture(),r=run(f);
 assert.deepEqual(r,run(f,{grants:[g('r','receive'),g('s','send')]}));
 const changed=structuredClone(r);changed.receipts[1].pulse=99;
 assert.equal(verifyCarriage(f.clock,f.work,changed),false);
 assert.throws(()=>run(f,{transfers:[t(),t()]}),/transfer schema/);
 assert.throws(()=>run(f,{transfers:[t('t',{receiveTick:2})]}),/transfer schema/);
 assert.throws(()=>run(f,{packets:[{...p(),value:NaN}]}),/packet schema/);
 assert.throws(()=>simulateCarriage(f.clock,{...f.work,digest:'bad'}),/integrity/);
});
