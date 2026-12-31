import {validate,fixture} from './model.mjs';
import {project,assess,layouts,graphHash} from './projection.mjs';
export function observe(g,layout){
 const p=project(g,layout);
 // Deliberately blind to edges and identifiers; retains tick and coordinates.
 const ticks=new Map(g.nodes.map(n=>[n.id,n.tick]));
 return JSON.stringify(p.points.map(v=>[ticks.get(v.id),v.x,v.y]).sort((a,b)=>a[0]-b[0]||a[1]-b[1]||a[2]-b[2]));
}
export function collision(depth,layout){
 const a=fixture(depth,false),b=fixture(depth,true);
 return {depth,layout,observationEqual:observe(a,layout)===observe(b,layout),identityEqual:graphHash(a)===graphHash(b),edgeDelta:b.edges.length-a.edges.length};
}
export function relabel(g,seed){
 validate(g);
 if(!Number.isSafeInteger(seed)||seed<1||seed>0xffffffff)throw new Error('seed');
 let s=seed>>>0;
 const ids=g.nodes.map((_,i)=>'n'+String(i).padStart(5,'0'));
 for(let i=ids.length-1;i>0;i--){s^=s<<13;s^=s>>>17;s^=s<<5;const j=(s>>>0)%(i+1);[ids[i],ids[j]]=[ids[j],ids[i]];}
 const map=new Map(g.nodes.map((n,i)=>[n.id,ids[i]]));
 const graph={schema:g.schema,nodes:g.nodes.map(n=>({id:map.get(n.id),tick:n.tick})),edges:g.edges.map(e=>({from:map.get(e.from),to:map.get(e.to),type:e.type}))};
 validate(graph);
 return {graph,mapping:[...map]};
}
export function campaign(){
 const collisions=[],relabeling=[];
 for(const depth of [2,3,5,6])for(const layout of layouts){
  collisions.push(collision(depth,layout));
  for(const converge of [false,true]){
   const g=fixture(depth,converge),base=assess(g,project(g,layout));
   for(const seed of [369,636,963]){
    const {graph}=relabel(g,seed),m=assess(graph,project(graph,layout));
    relabeling.push({depth,layout,converge,seed,baseStress:base.normalizedStress,stress:m.normalizedStress,delta:m.normalizedStress-base.normalizedStress});
   }
  }
 }
 return {status:'SIMULATED',authority:'NONE',collisions,relabeling};
}
