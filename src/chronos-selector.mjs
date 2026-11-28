import {createHash} from 'node:crypto';
import {runPhase} from './chronos-phase.mjs';
import {fixtureDomains,fixtureJobs} from './phiorbit-nested.mjs';
import {VARIANTS} from './chronos-robust.mjs';

export const TRAIN=Object.freeze([123,789,246,864]);
export const HOLDOUT=Object.freeze([147,258,951]);
export const KNOWN=Object.freeze(['hot-leaf','minority-burst']);
export const SHIFT='rotating-hot';
const QUOTAS=[15,20], CAPS=[4,6];
const sha=x=>createHash('sha256').update(JSON.stringify(x)).digest('hex');
const must=(ok,msg)=>{if(!ok)throw Error('SELECT_REFUSE: '+msg);};
const key=c=>[c.workload,c.quota,c.cap].join('/');
const baseline='staggered';
function contexts(seeds,workloads){
 return seeds.flatMap(seed=>workloads.flatMap(workload=>QUOTAS.flatMap(quota=>CAPS.map(cap=>({seed,workload,quota,cap})))));
}
function jobsFor(seed,workload){
 const jobs=fixtureJobs(seed,workload==='minority-burst'?'burst':'mixed');
 return jobs.map(j=>({...j,domain:workload==='hot-leaf'?
  (j.id%5===0?4+(Math.floor(j.id/5)%3):3):
  workload==='minority-burst'?(j.id%8===0?6:3+j.id%3):
  (j.id%5===0?3+j.id%4:3+Math.floor(j.release/24)%4)}));
}
function evaluate(c,variant){
 const domains=fixtureDomains().map(d=>d.id===0?{...d,cap:c.cap}:d);
 const jobs=jobsFor(c.seed,c.workload);
 const r=runPhase(domains,jobs,{seed:c.seed,quota:c.quota,
  policy:variant==='golden-block'?'golden':variant,
  goldenSpacing:variant==='golden-block'?'block':'adjacent'});
 return {...c,variant,offered:r.metrics.offered,completed:r.metrics.completed,
  zeroService:r.metrics.perDomain.filter(d=>d.offered>0&&!d.completed).length,
  minCompletion:r.metrics.minCompletion,activationFuel:r.metrics.activationFuel,
  rootFuel:r.metrics.rootFuel,traceDigest:r.digest};
}
export function trainingRows(){
 return contexts(TRAIN,KNOWN).flatMap(c=>VARIANTS.map(v=>evaluate(c,v)));
}
function aggregate(rows,variant){
 const a=rows.filter(r=>r.variant===variant);
 return {variant,completed:a.reduce((s,r)=>s+r.completed,0),
  zeroService:a.reduce((s,r)=>s+r.zeroService,0)};
}
function choose(rows){
 const b=aggregate(rows,baseline);
 const candidates=VARIANTS.map(v=>aggregate(rows,v))
  .filter(x=>x.zeroService<=b.zeroService&&x.completed>b.completed)
  .sort((a,b)=>b.completed-a.completed||a.zeroService-b.zeroService||
   VARIANTS.indexOf(a.variant)-VARIANTS.indexOf(b.variant));
 return candidates[0]?.variant??baseline;
}
export function fitSelector(rows){
 must(Array.isArray(rows)&&rows.length===TRAIN.length*KNOWN.length*QUOTAS.length*CAPS.length*VARIANTS.length,'training matrix size');
 const expected=new Set(contexts(TRAIN,KNOWN).flatMap(c=>VARIANTS.map(v=>c.seed+'/'+key(c)+'/'+v)));
 const seen=new Set();
 for(const r of rows){
  const id=r.seed+'/'+key(r)+'/'+r.variant;
  must(expected.has(id)&&!seen.has(id),'training split or duplicate');
  must(Number.isSafeInteger(r.completed)&&Number.isSafeInteger(r.offered)&&r.completed>=0&&r.completed<=r.offered&&
   Number.isSafeInteger(r.zeroService)&&r.zeroService>=0&&r.zeroService<=4&&
   typeof r.traceDigest==='string'&&/^[a-f0-9]{64}$/.test(r.traceDigest),'training metrics');
  seen.add(id);
 }
 const ordered=[...rows].sort((a,b)=>a.seed-b.seed||key(a).localeCompare(key(b))||VARIANTS.indexOf(a.variant)-VARIANTS.indexOf(b.variant));
 const rules=[];
 for(const workload of KNOWN)for(const quota of QUOTAS)for(const cap of CAPS){
  const c={workload,quota,cap};
  rules.push({...c,variant:choose(ordered.filter(r=>key(r)===key(c)))});
 }
 const body={schema:'chronos/r1.3-selector',evidence:'SIMULATED',authority:'NONE',
  trainingSeeds:[...TRAIN],trainingDigest:sha(ordered),fallback:baseline,
  fixed:choose(ordered),rules};
 return {...body,digest:sha(body)};
}
export function select(model,{workload,quota,cap}={}){
 const {digest,...body}=model??{};
 must(body.schema==='chronos/r1.3-selector'&&body.authority==='NONE'&&body.fallback===baseline&&
  Array.isArray(body.rules)&&digest===sha(body),'model integrity');
 const rule=body.rules.find(r=>r.workload===workload&&r.quota===quota&&r.cap===cap);
 const variant=rule?.variant??baseline;
 must(VARIANTS.includes(variant),'unknown variant');
 return {variant,reason:rule?'frozen training rule':'unseen context fallback'};
}
export function studySelector(){
 const train=trainingRows(),model=fitSelector(train),rows=[],decisions=[];
 // The model is frozen before any holdout simulations. Only declared
 // scenario metadata is exposed to select; no jobs, seed or outcomes.
 for(const c of contexts(HOLDOUT,[...KNOWN,SHIFT])){
  const selected=select(model,{workload:c.workload,quota:c.quota,cap:c.cap});
  const outcomes=VARIANTS.map(v=>evaluate(c,v));
  rows.push(...outcomes);
  const get=v=>outcomes.find(r=>r.variant===v);
  const b=get(baseline),s=get(selected.variant),f=get(model.fixed);
  const oracle=Math.max(...outcomes.map(r=>r.completed));
  decisions.push({...c,selected:selected.variant,reason:selected.reason,offered:b.offered,
   baseline:b.completed,fixed:f.completed,selectedCompleted:s.completed,oracle,
   baselineZero:b.zeroService,selectedZero:s.zeroService,
   completionDelta:s.completed-b.completed,regret:oracle-s.completed});
 }
 const summary=['known','shift','all'].map(group=>{
  const a=decisions.filter(r=>group==='all'||(group==='shift')===(r.workload===SHIFT));
  const sum=k=>a.reduce((s,r)=>s+r[k],0);
  return {group,conditions:a.length,offered:sum('offered'),baseline:sum('baseline'),fixed:sum('fixed'),
   selected:sum('selectedCompleted'),oracle:sum('oracle'),regret:sum('regret'),
   wins:a.filter(r=>r.completionDelta>0).length,ties:a.filter(r=>r.completionDelta===0).length,
   losses:a.filter(r=>r.completionDelta<0).length,baselineZero:sum('baselineZero'),selectedZero:sum('selectedZero')};
 });
 return {schema:'chronos/r1.3-study',evidence:'SIMULATED',authority:'NONE',model,train,rows,decisions,summary};
}
