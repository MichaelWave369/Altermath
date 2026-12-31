import {fixture,validate} from './model.mjs';
export function descriptors(g){
 validate(g);
 const parents=new Map(g.nodes.map(n=>[n.id,new Set()]));
 const children=new Map(g.nodes.map(n=>[n.id,new Set()]));
 for(const e of g.edges){parents.get(e.to).add(e.from);children.get(e.from).add(e.to);}
 const ancestors=new Map(),paths=new Map();
 for(const n of [...g.nodes].sort((a,b)=>a.tick-b.tick)){
  const a=new Set();let p=0;
  for(const id of parents.get(n.id)){a.add(id);for(const v of ancestors.get(id))a.add(v);p+=paths.get(id);}
  ancestors.set(n.id,a);paths.set(n.id,parents.get(n.id).size?p:1);
 }
 const terminals=g.nodes.filter(n=>!children.get(n.id).size);
 let shared=0;
 for(let i=0;i<g.nodes.length;i++)for(let j=i+1;j<g.nodes.length;j++){
  const a=g.nodes[i],b=g.nodes[j];
  if(a.tick===b.tick&&[...parents.get(a.id)].some(v=>parents.get(b.id).has(v)))shared++;
 }
 const mean=f=>terminals.length?terminals.reduce((s,n)=>s+f(n),0)/terminals.length:null;
 return {meanTerminalAncestors:mean(n=>ancestors.get(n.id).size),meanTerminalPaths:mean(n=>paths.get(n.id)),sharedParentPairs:shared};
}
export function rewire(g,seed){
 validate(g);
 if(!Number.isInteger(seed)||seed<1||seed>0xffffffff||g.edges.some(e=>e.type!=='lineage'))throw new Error('null input');
 const graph={schema:g.schema,nodes:g.nodes.map(n=>({...n})),edges:g.edges.map(e=>({...e}))};
 const ticks=new Map(g.nodes.map(n=>[n.id,n.tick]));
 const key=e=>JSON.stringify([e.from,e.to,e.type]);
 const original=new Set(g.edges.map(key)),keys=new Set(original);
 const groups=new Map();
 graph.edges.forEach((e,i)=>{const k=JSON.stringify([ticks.get(e.from),ticks.get(e.to)]);if(!groups.has(k))groups.set(k,[]);groups.get(k).push(i);});
 const eligible=[...groups.values()].filter(a=>a.length>1);
 let s=seed>>>0,accepted=0,attempts=20*g.edges.length;
 const rand=n=>{s^=s<<13;s^=s>>>17;s^=s<<5;return(s>>>0)%n;};
 for(let k=0;k<attempts&&eligible.length;k++){
  const group=eligible[rand(eligible.length)],i=group[rand(group.length)],j=group[rand(group.length)];
  const a=graph.edges[i],b=graph.edges[j];
  if(i===j||a.from===b.from||a.to===b.to)continue;
  const x={...a,to:b.to},y={...b,to:a.to};
  if(keys.has(key(x))||keys.has(key(y)))continue;
  keys.delete(key(a));keys.delete(key(b));keys.add(key(x));keys.add(key(y));graph.edges[i]=x;graph.edges[j]=y;accepted++;
 }
 validate(graph);
 return {graph,attempts:eligible.length?attempts:0,accepted,edgeOverlap:original.size?[...keys].filter(k=>original.has(k)).length/original.size:null};
}
export function campaign(){
 const rows=[];
 for(const depth of [3,5,6]){
  const g=fixture(depth,true),baseline=descriptors(g);
  for(const seed of [369,636,963,123,456,789]){
   const {graph,attempts,accepted,edgeOverlap}=rewire(g,seed);
   rows.push({depth,seed,baseline,control:descriptors(graph),attempts,accepted,edgeOverlap});
  }
 }
 return {status:'SIMULATED',authority:'NONE',rows};
}
