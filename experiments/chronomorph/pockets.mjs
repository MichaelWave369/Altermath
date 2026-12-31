import {validate,fixture} from './model.mjs';
import {graphHash} from './projection.mjs';
// Binary partition of canonical (tick,id) order, not a spatial or causal clustering.
export function pack(g){
 validate(g);
 const nodes=g.nodes.map(({id,tick})=>({id,tick})).sort((a,b)=>a.tick-b.tick||(a.id<b.id?-1:a.id>b.id?1:0));
 const edges=g.edges.map(({from,to,type})=>({from,to,type})).sort((a,b)=>{const x=JSON.stringify(a),y=JSON.stringify(b);return x<y?-1:x>y?1:0;});
 function split(ns,es,id){
  if(ns.length<=1)return {id,nodes:ns,edges:es};
  const mid=Math.floor(ns.length/2),left=ns.slice(0,mid),right=ns.slice(mid),ids=new Set(left.map(n=>n.id));
  const a=[],b=[],cross=[];
  for(const e of es){const f=ids.has(e.from),t=ids.has(e.to);(f&&t?a:!f&&!t?b:cross).push(e);}
  return {id,edges:cross,children:[split(left,a,id+'0'),split(right,b,id+'1')]};
 }
 return {schema:'chronomorph.pockets.v1',graphHash:graphHash(g),root:split(nodes,edges,'p')};
}
export function unpack(packet){
 if(!packet||packet.schema!=='chronomorph.pockets.v1')throw new Error('packet');
 const g={schema:'chronomorph.v1',nodes:[],edges:[]};
 let count=0;
 function visit(p,id,depth){
  if(++count>8191||depth>13||!p||p.id!==id||!Array.isArray(p.edges))throw new Error('pocket');
  g.edges.push(...p.edges);
  if(g.edges.length>16384)throw new Error('edges');
  if(Object.hasOwn(p,'children')){
   if(Object.hasOwn(p,'nodes')||!Array.isArray(p.children)||p.children.length!==2)throw new Error('children');
   visit(p.children[0],id+'0',depth+1);visit(p.children[1],id+'1',depth+1);
  }else{
   if(!Array.isArray(p.nodes)||p.nodes.length>1)throw new Error('leaf');
   g.nodes.push(...p.nodes);
  }
 }
 visit(packet.root,'p',0);validate(g);
 if(graphHash(g)!==packet.graphHash)throw new Error('identity');
 // Reject noncanonical placement and extra fields in the pocket structure.
 function canonical(v){if(Array.isArray(v))return v.map(canonical);if(v&&typeof v==='object')return Object.fromEntries(Object.keys(v).sort().map(k=>[k,canonical(v[k])]));return v;}
 if(JSON.stringify(canonical(pack(g)))!==JSON.stringify(canonical(packet)))throw new Error('noncanonical packet');
 return g;
}
export function demo(){return pack(fixture(3,true));}
