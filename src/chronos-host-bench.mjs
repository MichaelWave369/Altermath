import {createHash} from 'node:crypto';
import {cpus,platform,arch} from 'node:os';
import {runPhase} from './chronos-phase.mjs';
import {fixtureDomains} from './phiorbit-nested.mjs';
import {stressJobs,VARIANTS} from './chronos-robust.mjs';

const sha=x=>createHash('sha256').update(JSON.stringify(x)).digest('hex');
const FIXTURES=[
 {seed:123,workload:'hot-leaf',quota:15,cap:6},
 {seed:789,workload:'minority-burst',quota:20,cap:4}
];
const valid=(n,a,b)=>Number.isSafeInteger(n)&&n>=a&&n<=b;
export function balancedOrder(round,variants=VARIANTS){
 if(!valid(round,0,99)||variants.length!==6)throw Error('round');
 // Six cyclic starts, alternating orientation over successive six-round blocks.
 const offset=round%variants.length;
 const rotated=[...variants.slice(offset),...variants.slice(0,offset)];
 return Math.floor(round/variants.length)%2?rotated.reverse():rotated;
}
function inputs(fixture,variant){
 const domains=fixtureDomains().map(d=>d.id===0?{...d,cap:fixture.cap}:d);
 const jobs=stressJobs(fixture.seed,fixture.workload);
 const options={seed:fixture.seed,quota:fixture.quota,
  policy:variant==='golden-block'?'golden':variant,
  goldenSpacing:variant==='golden-block'?'block':'adjacent'};
 return {domains,jobs,options};
}
function measure(item,profile){
 const start=process.hrtime.bigint();
 const r=runPhase(item.domains,item.jobs,{...item.options,profile});
 const elapsedNs=Number(process.hrtime.bigint()-start);
 return {elapsedNs,completed:r.metrics.completed,digest:r.digest,
  ...(profile?{timing:r.hostTiming}:{})};
}
const median=xs=>{
 const sorted=[...xs].sort((a,b)=>a-b),m=Math.floor(sorted.length/2);
 return sorted.length%2?sorted[m]:(sorted[m-1]+sorted[m])/2;
};
function summary(rows){
 return FIXTURES.flatMap(f=>VARIANTS.map(variant=>{
  const a=rows.filter(r=>r.seed===f.seed&&r.variant===variant);
  const plain=a.filter(r=>!r.profile), profiled=a.filter(r=>r.profile);
  const p=median(plain.map(r=>r.elapsedNs)),q=median(profiled.map(r=>r.elapsedNs));
  return {seed:f.seed,workload:f.workload,variant,completed:plain[0].completed,
   plainMedianNs:p,plainMinNs:Math.min(...plain.map(r=>r.elapsedNs)),
   plainMaxNs:Math.max(...plain.map(r=>r.elapsedNs)),profiledMedianNs:q,
   instrumentationDeltaNs:q-p,
   phaseMedianNs:median(profiled.map(r=>r.timing.phaseNs)),
   selectionMedianNs:median(profiled.map(r=>r.timing.selectionNs)),
   executionMedianNs:median(profiled.map(r=>r.timing.executionNs))};
 }));
}
export function benchmark({repeats=6,warmups=1}={}){
 if(!valid(repeats,1,12)||!valid(warmups,0,3))throw Error('benchmark bounds');
 const rows=[],checks=[];
 for(const fixture of FIXTURES){
  const items=new Map(VARIANTS.map(v=>[v,inputs(fixture,v)]));
  const expected=new Map();
  for(const [variant,item] of items){
   const r=runPhase(item.domains,item.jobs,item.options);
   expected.set(variant,r.digest);
   checks.push({...fixture,variant,completed:r.metrics.completed,digest:r.digest});
  }
  for(let w=0;w<warmups;w++)for(const v of balancedOrder(w))
   for(const profile of [false,true])measure(items.get(v),profile);
  for(let round=0;round<repeats;round++)for(const variant of balancedOrder(round)){
   const modes=round%2?[true,false]:[false,true];
   for(const profile of modes){
    const result=measure(items.get(variant),profile);
    if(result.digest!==expected.get(variant))throw Error('profile changed deterministic result');
    rows.push({...fixture,variant,round,profile,...result});
   }
  }
 }
 return {schema:'chronos/r1.2-host',evidence:'HOST_MEASUREMENT_OF_SYNTHETIC_SIMULATION',
  authority:'NONE',environment:{node:process.version,platform:platform(),arch:arch(),
   cpuModel:cpus()[0]?.model??'unknown',logicalCpus:cpus().length},
  repeats,warmups,deterministicDigest:sha(checks),checks,rows,summary:summary(rows)};
}
