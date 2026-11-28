import {runPhase} from './chronos-phase.mjs';
import {fixtureDomains,fixtureJobs} from './phiorbit-nested.mjs';
export const SEEDS=[123,789];
export const QUOTAS=[10,15,20];
export const CAPS=[4,6];
export const OFFSETS=[0,7];
export const WORKLOADS=['hot-leaf','minority-burst'];
export const VARIANTS=['synchronized','staggered','random','golden','golden-block','adaptive-fibonacci'];

// Freeze workload changes independently of policy. All dependencies keep
// their original IDs. The original compiler adds actual write conflicts.
export function stressJobs(seed,workload){
 if(!SEEDS.includes(seed)||!WORKLOADS.includes(workload))throw Error('stress fixture');
 const jobs=fixtureJobs(seed,workload==='hot-leaf'?'mixed':'burst');
 return jobs.map(j=>{
  const domain=workload==='hot-leaf'?(j.id%5===0?4+(Math.floor(j.id/5)%3):3):
   (j.id%8===0?6:3+j.id%3);
  return {...j,domain};
 });
}
export function runCondition({seed,workload,quota,cap,offset,variant}){
 if(!SEEDS.includes(seed)||!WORKLOADS.includes(workload)||!QUOTAS.includes(quota)||
 !CAPS.includes(cap)||!OFFSETS.includes(offset)||!VARIANTS.includes(variant))throw Error('condition');
 const domains=fixtureDomains().map(d=>d.id===0?{...d,cap}:d);
 const jobs=stressJobs(seed,workload);
 const policy=variant==='golden-block'?'golden':variant;
 // Adaptive policy has no static phase origin. Repeated offset rows
 // are matched references, not independent replications.
 const effectiveOffset=policy==='adaptive-fibonacci'?0:offset;
 const r=runPhase(domains,jobs,{seed,policy,quota,phaseOffset:effectiveOffset,
  goldenSpacing:variant==='golden-block'?'block':'adjacent'});
 return {seed,workload,quota,cap,offset,variant,effectiveOffset,
  ...r.metrics,finalState:r.finalState,traceDigest:r.digest};
}
export function summarizeRobust(rows){
 const key=r=>[r.seed,r.workload,r.quota,r.cap,r.offset].join('/');
 const baselines=new Map(rows.filter(r=>r.variant==='staggered').map(r=>[key(r),r]));
 return VARIANTS.map(variant=>{
  const group=rows.filter(r=>r.variant===variant);
  const paired=group.map(r=>{
   const b=baselines.get(key(r));if(!b)throw Error('missing matched baseline');
   return {completion:r.completed-b.completed,overlap:r.simultaneousPairs-b.simultaneousPairs,
    fairness:r.minCompletion===null||b.minCompletion===null?null:r.minCompletion-b.minCompletion};
  });
  return {variant,conditions:group.length,offered:group.reduce((s,r)=>s+r.offered,0),
   completed:group.reduce((s,r)=>s+r.completed,0),
   zeroServiceDomains:group.reduce((s,r)=>s+r.perDomain.filter(d=>d.offered>0&&d.completed===0).length,0),
   wins:paired.filter(p=>p.completion>0).length,ties:paired.filter(p=>p.completion===0).length,
   losses:paired.filter(p=>p.completion<0).length,
   completionDelta:paired.reduce((s,p)=>s+p.completion,0),
   overlapDelta:paired.reduce((s,p)=>s+p.overlap,0),
   worstFairnessDelta:paired.length?Math.min(...paired.map(p=>p.fairness).filter(v=>v!==null)):null};
 });
}
export function studyRobust(){
 const rows=[];
 for(const seed of SEEDS)for(const workload of WORKLOADS)for(const quota of QUOTAS)
 for(const cap of CAPS)for(const offset of OFFSETS)for(const variant of VARIANTS)
  rows.push(runCondition({seed,workload,quota,cap,offset,variant}));
 return {schema:'chronos/r1.1',evidence:'SIMULATED',authority:'NONE',rows,summary:summarizeRobust(rows)};
}
