import {validate,metrics} from './model.mjs';
import {createHash} from 'node:crypto';
export const layouts=['cartesian','radial','jellyfish','mycelium'];
export function graphHash(g){
 validate(g);
 const nodes=g.nodes.map(({id,tick})=>[id,tick]).sort((a,b)=>a[0]<b[0]?-1:a[0]>b[0]?1:0);
 const edges=g.edges.map(({from,to,type})=>JSON.stringify([from,to,type])).sort();
 return createHash('sha256').update(JSON.stringify([g.schema,nodes,edges])).digest('hex');
}
export function project(g,layout){
 validate(g);
 if(!layouts.includes(layout)) throw new Error('layout');
 if(!g.nodes.length) throw new Error('empty graph');
 const levels=new Map();
 for(const n of g.nodes){if(!levels.has(n.tick))levels.set(n.tick,[]);levels.get(n.tick).push(n.id);}
 const max=Math.max(1,...levels.keys());
 const points=[];
 for(const [tick,ids] of [...levels].sort((a,b)=>a[0]-b[0])){
  ids.sort();
  ids.forEach((id,i)=>{
   const f=(i+.5)/ids.length,r=tick/max,a=2*Math.PI*f;
   let x=f-.5,y=r;
   if(layout==='radial'){x=r*Math.cos(a);y=r*Math.sin(a);}
   if(layout==='jellyfish'){x=(f-.5)*Math.sin(r*Math.PI*.57);y=r-.12*Math.sin(Math.PI*f)*Math.sin(Math.PI*r);}
   if(layout==='mycelium'){y=r+.04*r*Math.sin(i*2.3+tick);}
   points.push({id,x,y});
  });
 }
 return {layout,graphHash:graphHash(g),points};
}
// Scale-independent edge-length dispersion and normalized all-pair graph-distance stress.
// Undirected hop distance is a comparison baseline, not a causal or spacetime metric.
export function assess(g,p){
 validate(g);
 if(g.nodes.length>512)throw new Error('assessment bounds');
 if(p.graphHash!==graphHash(g))throw new Error('graph mismatch');
 const xy=new Map(p.points.map(v=>[v.id,v]));
 if(xy.size!==g.nodes.length||p.points.length!==g.nodes.length||g.nodes.some(n=>!xy.has(n.id))||p.points.some(v=>!Number.isFinite(v.x)||!Number.isFinite(v.y)))throw new Error('points');
 const distance=(a,b)=>Math.hypot(xy.get(a).x-xy.get(b).x,xy.get(a).y-xy.get(b).y);
 const adj=new Map(g.nodes.map(n=>[n.id,new Set()]));
 for(const e of g.edges){adj.get(e.from).add(e.to);adj.get(e.to).add(e.from);}
 const lengths=g.edges.map(e=>distance(e.from,e.to));
 const mean=lengths.length?lengths.reduce((a,b)=>a+b,0)/lengths.length:0;
 const cv=mean?Math.sqrt(lengths.reduce((s,v)=>s+(v-mean)**2,0)/lengths.length)/mean:null;
 let gg=0,ee=0,ge=0,pairs=0,unreachable=0,collisions=0;
 for(let i=0;i<g.nodes.length;i++){
  const root=g.nodes[i].id,d=new Map([[root,0]]),q=[root];
  for(let k=0;k<q.length;k++)for(const v of adj.get(q[k]))if(!d.has(v)){d.set(v,d.get(q[k])+1);q.push(v);}
  for(let j=i+1;j<g.nodes.length;j++){
   const id=g.nodes[j].id,h=d.get(id),e=distance(root,id);
   if(e<=1e-12)collisions++;
   if(h===undefined){unreachable++;continue;}
   gg+=h*h;ee+=e*e;ge+=h*e;pairs++;
  }
 }
 const stress=gg&&ee?Math.sqrt(Math.max(0,1-ge*ge/(gg*ee))):gg?1:null;
 return {layout:p.layout,graphHash:p.graphHash,...metrics(g),edgeLengthCV:cv,normalizedStress:stress,reachablePairs:pairs,unreachablePairs:unreachable,coordinateCollisions:collisions};
}
