import { createHash } from 'node:crypto';
import { compileCausalScore } from './causal-belt.mjs';

export const SCHEMA = 'altermath/chronos-r0';
const fail = message => { throw new Error('CHRONOS_REFUSE: ' + message); };
const idOK = x => typeof x === 'string' && /^[A-Za-z][A-Za-z0-9_/-]{0,79}$/.test(x);
const sha = x => createHash('sha256').update(JSON.stringify(x)).digest('hex');
const sorted = xs => [...xs].sort();

// Complete finite batch only. Local order is an explicit observation,
// not inferred from arrival order, wall time, or the chosen global replay.
export function auditTemporalEvents(input) {
  if (!Array.isArray(input) || input.length < 1 || input.length > 512) fail('batch size');
  const events = new Map(), actors = new Map();
  for (const e of input) {
    if (!e || typeof e !== 'object' || Array.isArray(e) ||
        Object.keys(e).sort().join(',') !== 'actor,deps,id,tick' ||
        !idOK(e.id) || !idOK(e.actor) || !Number.isSafeInteger(e.tick) || e.tick < 1 || e.tick > 128 ||
        !Array.isArray(e.deps) || e.deps.length > 32 ||
        !Array.from(e.deps).every(idOK) || new Set(e.deps).size !== e.deps.length) fail('event schema');
    const normalized = { id:e.id, actor:e.actor, tick:e.tick, deps:sorted(e.deps) };
    if (events.has(e.id)) {
      if (JSON.stringify(events.get(e.id)) !== JSON.stringify(normalized)) fail('conflicting duplicate');
      continue;
    }
    events.set(e.id, normalized);
    if (!actors.has(e.actor)) actors.set(e.actor, new Map());
    const ticks = actors.get(e.actor);
    if (ticks.has(e.tick)) fail('local tick conflict');
    ticks.set(e.tick, e.id);
  }
  if (actors.size > 32 || events.size > 128) fail('unique event/actor budget');
  const actorOrder = sorted(actors.keys()), edges = new Map(), localEdges = [];
  for (const actor of actorOrder) {
    const ticks = actors.get(actor);
    for (let i=1; i<=ticks.size; i++) if (!ticks.has(i)) fail('local tick gap');
  }
  for (const e of events.values()) {
    const deps = new Set(e.deps);
    if (e.tick > 1) {
      const prev = actors.get(e.actor).get(e.tick-1);
      if (!deps.has(prev)) localEdges.push([prev,e.id]);
      deps.add(prev);
    }
    for (const dep of deps) if (!events.has(dep) || dep === e.id) fail('missing or self dependency');
    edges.set(e.id, sorted(deps));
  }
  const order = [], records = new Map(), remaining = new Set(events.keys());
  while (remaining.size) {
    const next = sorted(remaining).find(id => edges.get(id).every(d => records.has(d)));
    if (next === undefined) fail('causal cycle');
    const e = events.get(next), vector = actorOrder.map(() => 0);
    for (const dep of edges.get(next)) records.get(dep).vector.forEach((v,i) => { vector[i]=Math.max(vector[i],v); });
    const i = actorOrder.indexOf(e.actor);
    vector[i]++;
    if (vector[i] !== e.tick) fail('local tick mismatch');
    records.set(next,{...e, effectiveDeps:edges.get(next), vector});
    order.push(next); remaining.delete(next);
  }
  const rows = order.map(id=>records.get(id));
  const body = { schema:SCHEMA, evidence:'SIMULATED', authority:'NONE', actors:actorOrder,
    addedLocalEdges:localEdges.sort((a,b)=>a[1]<b[1]?-1:a[1]>b[1]?1:0), events:rows };
  return {...body, digest:sha(body)};
}

export function relation(a,b) {
  if (!Array.isArray(a) || !Array.isArray(b) || a.length !== b.length || !a.length ||
      !Array.from(a).every(v=>Number.isSafeInteger(v)&&v>=0) ||
      !Array.from(b).every(v=>Number.isSafeInteger(v)&&v>=0)) fail('invalid vector');
  const le=a.every((v,i)=>v<=b[i]), ge=a.every((v,i)=>v>=b[i]);
  return le&&ge?'equal':le?'before':ge?'after':'concurrent';
}

// Adapter for the existing sequential causal belt compiler. The selected
// serialization defines observed pocket-local order; added edges are visible.
// No execution, permissions, fuel, or existing receipt hashes are changed.
export function auditCausalBelt({score,pockets}) {
  const {order} = compileCausalScore({score,pockets});
  const ticks = new Map();
  const events = order.map(e=>{
    const tick=(ticks.get(e.pocket)??0)+1;
    ticks.set(e.pocket,tick);
    return {id:e.id,actor:e.pocket,tick,deps:e.deps};
  });
  return auditTemporalEvents(events);
}
