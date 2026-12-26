import test from 'node:test';
import assert from 'node:assert/strict';
import { runLogosABL, VERSION } from '../src/phi-logos-abl.mjs';
import { verifyABLReceipts } from '../src/abl-belt.mjs';
const bits=n=>n.toString(2).padStart(4,'0');
const fixture=(packet,gear,program='DESCEND 3\nOBSERVE packet\nGEAR '+gear+'\nEXECUTE\nASCEND\nRETURN')=>({
  program,pockets:{root:{fields:{},links:[]},'root/3':{fields:{packet},links:[]}},
  grants:{root:{descend:['3']},'root/3':{observe:['packet'],gear:[gear],execute:[gear],ascend:['..']}}
});
const run=(packet,gear)=>runLogosABL(fixture(packet,gear)).result;
test('all 64 input evaluations through actual ABL observation and E0 execution',()=>{
  for(let f=0;f<16;f++)for(let r=0;r<4;r++)assert.equal(run(bits(f)+r.toString(2).padStart(2,'0'),'logos-evaluate'),bits(f)[r]);
});
test('all 16 complement and geometric pocket round trips',()=>{
  for(let f=0;f<16;f++){
    assert.equal(run(bits(f),'logos-complement'),Array.from(bits(f),b=>b==='1'?'0':'1').join(''));
    const p=fixture(bits(f),'logos-pocket-encode','DESCEND 3\nOBSERVE packet\nGEAR logos-pocket-encode\nEXECUTE\nGEAR logos-pocket-decode\nEXECUTE\nASCEND\nRETURN');
    p.grants['root/3'].gear.push('logos-pocket-decode');p.grants['root/3'].execute.push('logos-pocket-decode');
    assert.equal(runLogosABL(p).result,bits(f));
  }
});
test('all 4096 composed gears through ABL, compared with independent string oracle',()=>{
  for(let f=0;f<16;f++)for(let g=0;g<16;g++)for(let h=0;h<16;h++){
    const expected=Array.from(bits(g),(x,r)=>bits(f)[2*Number(x)+Number(bits(h)[r])]).join('');
    assert.equal(run(bits(f)+bits(g)+bits(h),'logos-compose'),expected);
  }
});
test('all 256 NPN transforms use declared flag order',()=>{
  for(let f=0;f<16;f++)for(let flag=0;flag<16;flag++){
    const [swap,na,nb,no]=Array.from(bits(flag),Number);
    let expected='';for(let a=0;a<2;a++)for(let b=0;b<2;b++){
      let x=a,y=b;if(swap)[x,y]=[y,x];if(na)x=1-x;if(nb)y=1-y;
      const v=Number(bits(f)[x*2+y]);expected+=no?1-v:v;
    }
    assert.equal(run(bits(f)+bits(flag),'logos-npn'),expected);
  }
});
test('all eight reversible states and sixteen exact count observations',()=>{
  for(let n=0;n<8;n++){
    const s=n.toString(2).padStart(3,'0');const [a,b,c]=Array.from(s,Number);
    const out=run(s,'logos-toffoli');assert.equal(out,''+a+b+(a&&b?1-c:c));assert.equal(run(out,'logos-toffoli'),s);
  }
  for(let f=0;f<16;f++)assert.equal(run(bits(f),'logos-mean'),Array.from(bits(f),Number).reduce((a,b)=>a+b,0));
});
test('navigation receipts and gear receipts are deterministic, count every instruction, avoid payloads',()=>{
  const p=fixture('011001','logos-evaluate');const before=JSON.stringify(p);
  const a=runLogosABL(p), b=runLogosABL(p);
  assert.deepEqual(a,b);assert.equal(JSON.stringify(p),before);assert.equal(a.version,VERSION);
  assert.equal(a.steps,6);assert.equal(a.result,'1');assert.equal(a.observedAt,'root/3');assert.equal(a.pocket,'root');
  assert.equal(verifyABLReceipts(a.navigationReceipts),true);assert.equal(a.gearReceipts[0].previous,a.navigationReceipts.at(-1).hash);
  assert.equal(a.receiptHead,a.gearReceipts.at(-1).hash);
  assert.ok(!JSON.stringify([a.navigationReceipts,a.gearReceipts]).includes(p.pockets['root/3'].fields.packet));
});
test('independent observation, gear selection, execution, descent and ascent grants required',()=>{
  for(const [where,act] of [['root','descend'],['root/3','observe'],['root/3','gear'],['root/3','execute'],['root/3','ascend']]){
    const p=fixture('0001','logos-complement');delete p.grants[where][act];const before=JSON.stringify(p);
    assert.throws(()=>runLogosABL(p),/permission denied/);assert.equal(JSON.stringify(p),before);
  }
  const p=fixture('0001','logos-complement');p.grants['root/3']=Object.create(p.grants['root/3']);
  assert.throws(()=>runLogosABL(p),/invalid grant actions/);
});
test('lateral navigation requires reciprocal receiving permission and actual observation pocket grants',()=>{
  const p=fixture('0001','logos-complement','DESCEND 3\nLATERAL root/6\nOBSERVE packet\nGEAR logos-complement\nEXECUTE\nASCEND\nRETURN');
  p.pockets['root/3'].links=['root/6'];p.pockets['root/6']={fields:{packet:'0011'},links:[]};
  p.grants['root/3'].lateral=['root/6'];p.grants['root/6']={receive:['root/3'],observe:['packet'],gear:['logos-complement'],execute:['logos-complement'],ascend:['..']};
  assert.equal(runLogosABL(p).result,'1100');delete p.grants['root/6'].receive;
  assert.throws(()=>runLogosABL(p),/junction refused/);
  p.grants['root/6'].receive=['root/3'];delete p.grants['root/6'].execute;
  assert.throws(()=>runLogosABL(p),/permission denied/);
});
test('refuse malformed packets and unsupported cross-pocket or type-changing sequences',()=>{
  for(const bad of ['001','00000','0001\n',1])assert.throws(()=>run(bad,'logos-complement'));
  assert.throws(()=>run('01000','logos-pocket-decode'),/invalid outer pocket/);
  const gear='logos-complement';const paths=[
    'DESCEND 3\nOBSERVE packet\nASCEND\nGEAR logos-complement\nEXECUTE\nRETURN',
    'DESCEND 3\nOBSERVE packet\nGEAR logos-complement\nEXECUTE\nOBSERVE packet\nASCEND\nRETURN',
    'DESCEND 3\nOBSERVE packet\nGEAR reverse-bits\nEXECUTE\nASCEND\nRETURN',
    'DESCEND 3\nOBSERVE packet\nGEAR logos-complement\nRETURN',
    'DESCEND 3\nOBSERVE packet\nGEAR logos-complement\nEXECUTE\nRETURN'
  ];for(const program of paths)assert.throws(()=>runLogosABL(fixture('0001',gear,program)));
  const p=fixture('0001','logos-mean','DESCEND 3\nOBSERVE packet\nGEAR logos-mean\nEXECUTE\nGEAR logos-complement\nEXECUTE\nASCEND\nRETURN');
  p.grants['root/3'].gear.push(gear);p.grants['root/3'].execute.push(gear);assert.throws(()=>runLogosABL(p),/type mismatch/);
});
test('step budget includes projected-out gears; depth and snapshot caps refuse',()=>{
  const p=fixture('0001','logos-complement');
  assert.throws(()=>runLogosABL({...p,maxSteps:5}),/step budget/);
  assert.throws(()=>runLogosABL({...p,maxDepth:0}),/depth budget/);
  for(let i=0;i<63;i++)p.pockets['root/extra'+i]={fields:{},links:[]};
  assert.throws(()=>runLogosABL(p),/pockets budget/);
});
