import {createHash} from 'node:crypto';
import {runPhase} from './chronos-phase.mjs';
import {fixtureDomains,fixtureJobs} from './phiorbit-nested.mjs';
import {VARIANTS} from './chronos-robust.mjs';

export const TRAIN=Object.freeze([314,271,161,577]);
export const HOLDOUT=Object.freeze([811,919,1013]);
const FAMILIES=['hot-leaf','minority-burst'];
const SHIFT='rotating-hot';
const QUOTAS=[15,20],CAPS=[4,6],BASE='staggered';
const sha=x=>createHash('sha256').update(JSON.stringify(x)).digest('hex');
const must=(ok,msg)=>{if(!ok)throw Error('PREFIX_REFUSE: '+msg);};
const key=(kind,quota,cap)=>[kind,quota,cap].join('/');
const int=(x,a,b)=>Number.isSafeInteger(x)&&x>=a&&x<=b;

// Only releases actually observed before tick 60; no future job attributes,
// supplied family label, seed, completion outcome or policy result.
export function observation(jobs){
 must(Array.isArray(jobs)&&jobs.length<=512,'observation bounds');
 const rows=jobs.filter(j=>j.release<60).map(j=>({id:j.id,release:j.release,domain:j.domain}));
 must(rows.every(j=>int(j.id,0,4095)&&int(j.release,0,59)&&int(j.domain,3,6))&&
  new Set(rows.map(j=>j.id)).size===rows.length,'invalid observed release');
 return rows.sort((a,b)=>a.release-b.release||a.id-b.id);
}
export function describePrefix(rows){
 must(Array.isArray(rows)&&rows.length<=512&&rows.every(r=>r&&Object.keys(r).sort().join(',')==='domain,id,release'&&
  int(r.id,0,4095)&&int(r.release,0,59)&&int(r.domain,3,6))&&
  new Set(rows.map(r=>r.id)).size===rows.length,'prefix only');
 const counts=Array(60).fill(0), halves=[Array(4).fill(0),Array(4).fill(0)];
 for(const r of rows){counts[r.release]++;halves[Math.floor(r.release/30)][r.domain-3]++;}
 const dominant=a=>{const n=a.reduce((s,v)=>s+v,0),m=Math.max(...a);
  return {leaf:a.indexOf(m)+3,share:n?m/n:0,count:n};};
 const [first,second]=halves.map(dominant);
 const burstJobs=counts.reduce((s,n)=>s+(n>=5?n:0),0);
 // Thresholds frozen before study; explicitly unknown if weak evidence or
 // changing dominant leaf. This is a hand-designed feature classifier.
 const kind=rows.length<12||first.count<6||second.count<6?'unknown':
  burstJobs/rows.length>=0.8?'bursty':
  first.share>=0.65&&second.share>=0.65&&first.leaf===second.leaf?'concentrated':'unknown';
 return {kind,count:rows.length,first,second,burstJobs};
}
function fixture(seed,family){
 const jobs=fixtureJobs(seed,family==='minority-burst'?'burst':'mixed');
 return jobs.map(j=>({...j,domain:family==='hot-leaf'?
  (j.id%5===0?4+Math.floor(j.id/5)%3:3):
  family==='minority-burst'?(j.id%8===0?6:3+j.id%3):
  (j.id%5===0?3+j.id%4:3+Math.floor(j.release/24)%4)}));
}
function contexts(seeds,families){
 return seeds.flatMap(seed=>families.flatMap(family=>QUOTAS.flatMap(quota=>CAPS.map(cap=>({seed,family,quota,cap})))));
}
function evaluate(c,variant,jobs){
 const domains=fixtureDomains().map(d=>d.id===0?{...d,cap:c.cap}:d);
 const r=runPhase(domains,jobs,{seed:c.seed,quota:c.quota,policy:BASE,secondFrame:variant});
 const suffix=r.completed.filter(j=>j.tick>=60);
 return {...c,variant,offered:r.metrics.offered,completed:r.metrics.completed,suffixCompleted:suffix.length,
  zeroService:r.metrics.perDomain.filter(d=>d.offered>0&&!d.completed).length,
  activationFuel:r.metrics.activationFuel,rootFuel:r.metrics.rootFuel,traceDigest:r.digest,
  prefixDigest:sha(r.ticks.slice(0,60))};
}
function score(rows,v){
 const group=rows.filter(r=>r.variant===v);
 return {v,n:group.length,done:group.reduce((s,r)=>s+r.completed,0),zero:group.reduce((s,r)=>s+r.zeroService,0)};
}
function choice(rows){
 const b=score(rows,BASE);
 if(b.n<2)return BASE;
 return VARIANTS.map(v=>score(rows,v)).filter(x=>x.n===b.n&&x.done>b.done&&x.zero<=b.zero)
 .sort((a,b)=>b.done-a.done||a.zero-b.zero||VARIANTS.indexOf(a.v)-VARIANTS.indexOf(b.v))[0]?.v??BASE;
}
export function fitPrefix(rows){
 const expected=new Set(contexts(TRAIN,FAMILIES).flatMap(c=>VARIANTS.map(v=>[c.seed,c.family,c.quota,c.cap,v].join('/'))));
 must(Array.isArray(rows)&&rows.length===expected.size,'training size');
 const seen=new Set();
 for(const r of rows){
  const id=[r.seed,r.family,r.quota,r.cap,r.variant].join('/');
  must(expected.has(id)&&!seen.has(id),'training split or duplicate');seen.add(id);
  must(['bursty','concentrated','unknown'].includes(r.kind)&&int(r.offered,0,512)&&
   int(r.completed,0,r.offered)&&int(r.zeroService,0,4),'training metrics');
 }
 const ordered=[...rows].sort((a,b)=>a.seed-b.seed||a.family.localeCompare(b.family)||a.quota-b.quota||a.cap-b.cap||VARIANTS.indexOf(a.variant)-VARIANTS.indexOf(b.variant));
 const rules=[];
 for(const kind of ['concentrated','bursty'])for(const quota of QUOTAS)for(const cap of CAPS)
  rules.push({kind,quota,cap,variant:choice(ordered.filter(r=>key(r.kind,r.quota,r.cap)===key(kind,quota,cap)))});
 const body={schema:'chronos/r1.4-prefix',authority:'NONE',trainingSeeds:[...TRAIN],
  trainingDigest:sha(ordered),fixed:choice(ordered),rules};
 return {...body,digest:sha(body)};
}
export function decidePrefix(model,rows,{quota,cap}={}){
 const {digest,...body}=model??{};
 must(body.schema==='chronos/r1.4-prefix'&&body.authority==='NONE'&&Array.isArray(body.rules)&&digest===sha(body),'model integrity');
 const features=describePrefix(rows);
 const rule=body.rules.find(r=>key(r.kind,r.quota,r.cap)===key(features.kind,quota,cap));
 const variant=rule?.variant??BASE;
 must(VARIANTS.includes(variant),'variant');
 return {variant,features,observationDigest:sha([...rows].sort((a,b)=>a.release-b.release||a.id-b.id)),
  reason:rule?'frozen observed-feature rule':'insufficient or unseen evidence'};
}
function runMatrix(seeds,families){
 return contexts(seeds,families).flatMap(c=>{
  const jobs=fixture(c.seed,c.family),prefix=observation(jobs),features=describePrefix(prefix);
  return VARIANTS.map(v=>({...evaluate(c,v,jobs),kind:features.kind}));
 });
}
export function studyPrefix(){
 const train=runMatrix(TRAIN,FAMILIES),model=fitPrefix(train),rows=[],decisions=[];
 for(const c of contexts(HOLDOUT,[...FAMILIES,SHIFT])){
  const jobs=fixture(c.seed,c.family),prefix=observation(jobs);
  const decision=decidePrefix(model,prefix,{quota:c.quota,cap:c.cap});
  const outcomes=VARIANTS.map(v=>evaluate(c,v,jobs));
  must(new Set(outcomes.map(r=>r.prefixDigest)).size===1,'prefix state mismatch');
  rows.push(...outcomes);
  const get=v=>outcomes.find(r=>r.variant===v);
  const b=get(BASE),s=get(decision.variant),f=get(model.fixed);
  decisions.push({...c,decision,offered:b.offered,baseline:b.completed,selected:s.completed,fixed:f.completed,
   oracle:Math.max(...outcomes.map(r=>r.completed)),baselineZero:b.zeroService,selectedZero:s.zeroService,
   suffixDelta:s.suffixCompleted-b.suffixCompleted});
 }
 const summary=['known','shift','all'].map(group=>{
  const a=decisions.filter(r=>group==='all'||(group==='shift')===(r.family===SHIFT));
  const sum=k=>a.reduce((s,r)=>s+r[k],0);
  return {group,conditions:a.length,offered:sum('offered'),baseline:sum('baseline'),selected:sum('selected'),
   fixed:sum('fixed'),oracle:sum('oracle'),baselineZero:sum('baselineZero'),selectedZero:sum('selectedZero'),
   wins:a.filter(r=>r.selected>r.baseline).length,ties:a.filter(r=>r.selected===r.baseline).length,
   losses:a.filter(r=>r.selected<r.baseline).length,unknown:a.filter(r=>r.decision.features.kind==='unknown').length};
 });
 return {schema:'chronos/r1.4-study',evidence:'SIMULATED',authority:'NONE',model,train,rows,decisions,summary};
}
