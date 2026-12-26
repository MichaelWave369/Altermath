import test from 'node:test';
import assert from 'node:assert/strict';
import * as L from '../src/phi-logos.mjs';
// Array oracle: no production bit-mask evaluator or transform helper.
const truth=[
  [0,0,0,0],[0,0,0,1],[0,0,1,0],[0,0,1,1],
  [0,1,0,0],[0,1,0,1],[0,1,1,0],[0,1,1,1],
  [1,0,0,0],[1,0,0,1],[1,0,1,0],[1,0,1,1],
  [1,1,0,0],[1,1,0,1],[1,1,1,0],[1,1,1,1]
];
test('R00: all 64 evaluations and exact signatures',()=>{
  assert.equal(L.alphabet.length,16);
  for(let f=0;f<16;f++){
    assert.equal(L.signature(f),truth[f].join(''));
    assert.equal(L.fromSignature(truth[f].join('')),f);
    for(let r=0;r<4;r++) assert.equal(L.evaluate(f,Math.floor(r/2),r%2),truth[f][r]);
  }
});
test('R01: complement, 120 distances, 256 NPN transformations',()=>{
  const histogram=[0,0,0,0,0];
  for(let f=0;f<16;f++){
    assert.equal(L.complement(L.complement(f)),f);
    assert.deepEqual(truth[L.complement(f)],truth[f].map(x=>1-x));
    for(let g=f+1;g<16;g++){
      const d=truth[f].filter((x,i)=>x!==truth[g][i]).length;
      assert.equal(L.distance(f,g),d);histogram[d]++;
    }
    for(const swap of [false,true]) for(const negateA of [false,true]) for(const negateB of [false,true]) for(const negateOutput of [false,true]){
      const idx=[0,1,2,3].map(r=>{
        let a=Math.floor(r/2),b=r%2;
        if(swap) [a,b]=[b,a];
        if(negateA) a=1-a;if(negateB)b=1-b;
        const value=truth[f][a*2+b];return negateOutput?1-value:value;
      });
      assert.deepEqual(truth[L.transform(f,{swap,negateA,negateB,negateOutput})],idx);
    }
  }
  assert.deepEqual(histogram,[0,32,48,32,8]);
  assert.deepEqual([...new Set(truth.map((_,f)=>L.canonical(f)))].sort((a,b)=>a-b),[0,1,3,6]);
  assert.deepEqual([0,1,3,6].map(f=>L.orbit(f).length),[2,8,4,2]);
});
test('R02: sixteen lossless pocket encodings; center refuses execution',()=>{
  const seen=new Set();
  for(let f=0;f<16;f++){
    const p=L.encodePocket(f);seen.add(JSON.stringify(p));
    assert.equal(L.decodePocket(p.index,p.inverted),f);
    assert.equal(L.decodePocket(p.index,!p.inverted),L.complement(f));
  }
  assert.equal(seen.size,16);assert.throws(()=>L.decodePocket(4,false));
});
test('R03: 4096 compositions; independent array lookup on every input',()=>{
  for(let f=0;f<16;f++)for(let g=0;g<16;g++)for(let h=0;h<16;h++){
    const expected=truth[g].map((x,r)=>truth[f][2*x+truth[h][r]]);
    assert.deepEqual(truth[L.compose(f,g,h)],expected);
  }
});
test('R04: exact partitions, collision counts and entropy',()=>{
  const expectedCounts=[120,56,24,8,0]; // zero observed rows as conceptual null only
  for(let mask=1;mask<16;mask++){
    const rows=[0,1,2,3].filter(r=>mask&(1<<r));
    const c=L.keyholeCensus('rows',rows);
    assert.equal(c.collisionPairs,expectedCounts[rows.length]);
    assert.equal(c.conditionalIdentityEntropyBits,4-rows.length);
    for(const cell of c.cells) for(const f of cell.functions) assert.equal(rows.map(r=>truth[f][r]).join(''),cell.observation);
  }
  const mean=L.keyholeCensus('mean');
  assert.deepEqual(mean.cells.map(c=>c.functions.length),[1,4,6,4,1]);
  assert.equal(mean.collisionPairs,27);
  assert.ok(Math.abs(mean.conditionalIdentityEntropyBits-1.9693609377704335)<1e-12);
  assert.equal(L.keyholeCensus('full').collisionPairs,0);
  assert.equal(L.keyholeCensus('family').collisionPairs,36);
});
test('R05: eight reversible Toffoli states, inverse and bijection',()=>{
  const seen=new Set();
  for(let a=0;a<2;a++)for(let b=0;b<2;b++)for(let c=0;c<2;c++){
    const expected=[a,b,a===1&&b===1?1-c:c];
    assert.deepEqual(L.toffoli(a,b,c),expected);
    assert.deepEqual(L.toffoli(...expected),[a,b,c]);seen.add(expected.join(''));
  }
  assert.equal(seen.size,8);
});
test('negative controls: malformed masks, operands, transforms, pockets and observations',()=>{
  for(const v of [-1,16,2.5,NaN,'1',null,undefined]){
    assert.throws(()=>L.signature(v));assert.throws(()=>L.compose(v,1,2));
  }
  for(const s of ['101','01010','a001','0001\n',1,null]) assert.throws(()=>L.fromSignature(s));
  assert.throws(()=>L.evaluate(1,2,0));assert.throws(()=>L.toffoli(1,1,true));
  assert.throws(()=>L.transform(1,{swap:1}));assert.throws(()=>L.transform(1,{extra:true}));
  assert.throws(()=>L.decodePocket(0,'false'));
  assert.throws(()=>L.observe(1,'rows',[1,1]));assert.throws(()=>L.observe(1,'rows',[4]));assert.throws(()=>L.observe(1,'rows',Array(1)));
  assert.throws(()=>L.observe(1,'unknown'));assert.throws(()=>L.observe(1,'mean',[0]));
});
