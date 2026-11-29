import test from 'node:test';
import assert from 'node:assert/strict';
import {orientations,pack,verifyPacking,exactCount,studyTessellation,VARIANTS} from '../src/chronos-tessellation.mjs';
test('L and reflected L produce eight unique normalized orientations',()=>{
 assert.equal(orientations('L',{rotate:false}).length,1);
 assert.equal(orientations('L').length,4);
 const all=orientations('L',{mirror:true});
 assert.equal(all.length,8);assert.equal(new Set(all.map(JSON.stringify)).size,8);
 assert.equal(orientations('square',{mirror:true}).length,1);
 assert.equal(orientations('bar',{mirror:true}).length,2);
 for(const s of all){assert.equal(s.length,4);assert.equal(Math.min(...s.map(p=>p[0])),0);assert.equal(Math.min(...s.map(p=>p[1])),0);}
});
test('all placements conserve exclusive cells and avoid blocked resources',()=>{
 const b={width:6,height:6,blocked:[1,8,17],demand:9};
 for(const v of VARIANTS){
  const r=pack(b,v.id),cells=r.placed.flatMap(p=>p.cells);
  assert.equal(cells.length,r.admitted*4);assert.equal(new Set(cells).size,cells.length);
  assert.ok(cells.every(i=>i>=0&&i<36&&!b.blocked.includes(i)));
  assert.equal(r.admitted+r.rejected,9);assert.equal(verifyPacking(b,v.id,r),true);
 }
});
test('known exact square, bar and L controls; demand limits',()=>{
 const b={width:4,height:4,blocked:[],demand:4};
 for(const v of ['square','bar','l-mirror'])assert.equal(exactCount(b,v).admitted,4);
 assert.equal(exactCount({...b,demand:1},'l-mirror').admitted,1);
 assert.equal(exactCount({width:3,height:3,blocked:[0,2,4,6,8],demand:2},'l-mirror').admitted,0);
});
test('exact oracle matches independent pair enumeration on small boards',()=>{
 // At most two jobs on 3x3. Enumerate explicit orientation translations
 // independently of the exact solver's first-free-cell recurrence.
 for(const blocked of [[],[0],[4],[0,8]]){
  const b={width:3,height:3,blocked,demand:2};
  for(const v of VARIANTS){
   const cells=[];
   for(const s of orientations(v.shape,v))for(let x=0;x<3;x++)for(let y=0;y<3;y++){
    const p=s.map(([a,c])=>[x+a,y+c]);
    if(p.every(([a,c])=>a<3&&c<3&&!blocked.includes(c*3+a)))cells.push(p.map(([a,c])=>c*3+a));
   }
   const expected=cells.some(a=>cells.some(b=>a.every(i=>!b.includes(i))))?2:cells.length?1:0;
   assert.equal(exactCount(b,v.id).admitted,expected);
  }
 }
});
test('fragmentation metrics distinguish isolated free cells and deterministic refusal',()=>{
 const b={width:3,height:3,blocked:[0,2,4,6,8],demand:2};
 const r=pack(b,'l-contact');
 assert.equal(r.admitted,0);assert.equal(r.freeComponents,4);assert.equal(r.largestFree,1);assert.equal(r.smallComponentCells,4);
 assert.deepEqual(pack({...b,blocked:[...b.blocked].reverse()},'l-contact'),r);
 assert.equal(verifyPacking(b,'l-contact',{...r,admitted:1}),false);
});
test('bounded matrix, nonnegative oracle regret and explicit invalid-input refusal',()=>{
 const s=studyTessellation();
 assert.equal(s.rows.length,126);assert.equal(s.rows.filter(r=>r.exact!==null).length,63);
 assert.ok(s.rows.every(r=>r.regret===null||r.regret>=0));
 assert.throws(()=>exactCount({width:6,height:6,demand:9},'square'),/bound/);
 assert.throws(()=>pack({width:4,height:4,blocked:[1,1],demand:4},'square'),/schema/);
 assert.throws(()=>pack({width:4,height:4,demand:4},'unknown'),/variant/);
 console.log('CHRONOS_R23_SUMMARY '+JSON.stringify(s.summary));
});
