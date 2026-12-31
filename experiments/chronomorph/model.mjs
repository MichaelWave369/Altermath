const TYPES = new Set(['lineage','causal','material']);
export function validate(graph) {
  if (!graph || graph.schema !== 'chronomorph.v1' || !Array.isArray(graph.nodes) || !Array.isArray(graph.edges)) throw new Error('schema');
  if (graph.nodes.length > 4096 || graph.edges.length > 16384) throw new Error('bounds');
  const ids = new Map();
  for (const n of graph.nodes) {
    if (!n || typeof n.id !== 'string' || !n.id || ids.has(n.id) || !Number.isSafeInteger(n.tick) || n.tick < 0) throw new Error('node');
    ids.set(n.id,n.tick);
  }
  const seen = new Set();
  for (const e of graph.edges) {
    if (!e || !TYPES.has(e.type) || !ids.has(e.from) || !ids.has(e.to) || ids.get(e.from) >= ids.get(e.to)) throw new Error('edge');
    const key = JSON.stringify([e.from,e.to,e.type]);
    if (seen.has(key)) throw new Error('duplicate edge');
    seen.add(key);
  }
  return true;
}
export function fixture(depth=5, converge=true) {
  if (!Number.isInteger(depth) || depth<1 || depth>8 || typeof converge !== 'boolean') throw new Error('fixture bounds');
  const graph={schema:'chronomorph.v1',nodes:[],edges:[]};
  for(let t=0;t<=depth;t++) for(let i=0;i<2**t;i++){
    const id=`${t}:${i}`;
    graph.nodes.push({id,tick:t});
    if(t>0) graph.edges.push({from:`${t-1}:${Math.floor(i/2)}`,to:id,type:'lineage'});
    if(converge && t>=2 && i%4===2) graph.edges.push({from:`${t-1}:${Math.floor(i/2)-1}`,to:id,type:'lineage'});
  }
  validate(graph);
  return graph;
}
export function metrics(graph){
  validate(graph);
  const incoming=new Map(graph.nodes.map(n=>[n.id,new Set()]));
  const outgoing=new Map(graph.nodes.map(n=>[n.id,new Set()]));
  for(const e of graph.edges){incoming.get(e.to).add(e.from);outgoing.get(e.from).add(e.to);}
  return {nodes:graph.nodes.length,edges:graph.edges.length,roots:[...incoming.values()].filter(s=>s.size===0).length,terminals:[...outgoing.values()].filter(s=>s.size===0).length,convergences:[...incoming.values()].filter(s=>s.size>1).length};
}
