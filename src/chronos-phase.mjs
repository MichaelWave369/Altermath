// Chronos R1: matched phase-window experiment on PhiOrbit O3 QC2.
import {createHash} from 'node:crypto';
import {compileDomains,compileJobs,fixtureDomains,fixtureJobs,runNested} from './phiorbit-nested.mjs';
import {initialCube,executeCube} from './phiorbit-cube.mjs';
const FRAME=60, QUOTA=15, PHI_STEP=22918, PHI_MOD=60000;
export const POLICIES=['synchronized','staggered','random','golden','adaptive-fibonacci'];
const must=(ok,msg)=>{if(!ok)throw Error('PHASE_REFUSE: '+msg);};
const sha=x=>createHash('sha256').update(JSON.stringify(x)).digest('hex');
const integer=(n,a,b)=>Number.isSafeInteger(n)&&n>=a&&n<=b;
function rng(seed){
 let x=seed>>>0;if(!x)x=1;
 return ()=>{x^=x<<13;x^=x>>>17;x^=x<<5;return x>>>0;};
}
export function windows(policy,rank,count,seed,frame,{quota=QUOTA,phaseOffset=0,goldenSpacing='adjacent'}={}){
 must(POLICIES.slice(0,4).includes(policy)&&integer(rank,0,count-1)&&integer(count,1,64)&&
 integer(seed,1,0xffffffff)&&integer(frame,0,7)&&[10,15,20].includes(quota)&&
 integer(phaseOffset,0,59)&&['adjacent','block'].includes(goldenSpacing),'window options');
 const result=new Set();
 if(policy==='synchronized'||policy==='staggered'){
  const stride=FRAME/quota;
  const offset=policy==='synchronized'?0:Math.floor(rank*stride/count);
  for(let i=0;i<quota;i++)result.add(i*stride+offset);
 }else if(policy==='random'){
  const next=rng((seed^Math.imul(rank+1,0x9e3779b9)^Math.imul(frame+1,0x85ebca6b))>>>0);
  const a=Array.from({length:FRAME},(_,i)=>i);
  for(let i=a.length-1;i>0;i--){const j=next()%(i+1);[a[i],a[j]]=[a[j],a[i]];}
  for(const v of a.slice(0,quota))result.add(v);
 }else{
  // Integer approximation to the golden angle (0.381966 turns).
  // Quantization duplicates are skipped, not counted as opportunities.
  const start=(rank+frame*count)*(goldenSpacing==='block'?quota:1);
  let p=(start*PHI_STEP)%PHI_MOD;
  for(let i=0;result.size<quota&&i<PHI_MOD;i++){
   result.add(Math.floor(p/1000));p=(p+PHI_STEP)%PHI_MOD;
  }
 }
 must(result.size===quota,'quota mismatch');
 return [...result].map(slot=>(slot+phaseOffset)%FRAME).sort((a,b)=>a-b);
}
export function runPhase(domains,jobs,{policy='golden',seed=369,horizon=120,quota=QUOTA,phaseOffset=0,goldenSpacing='adjacent',profile=false,secondFrame=null}={}){
 must(typeof profile==='boolean','profile option');
 must(POLICIES.includes(policy)&&integer(seed,1,0xffffffff)&&integer(horizon,60,480)&&horizon%FRAME===0&&[10,15,20].includes(quota)&&integer(phaseOffset,0,59)&&
 ['adjacent','block'].includes(goldenSpacing)&&
 (policy!=='adaptive-fibonacci'||phaseOffset===0)&&
 (policy==='golden'||goldenSpacing==='adjacent'),'options');
 must(secondFrame===null||(horizon===120&&policy==='staggered'&&phaseOffset===0&&
 ['synchronized','staggered','random','golden','golden-block','adaptive-fibonacci'].includes(secondFrame)),'second frame options');
 const timing=profile?{phaseNs:0n,selectionNs:0n,executionNs:0n,phaseCalls:0,selectionCalls:0,executionCalls:0}:null;
 const begin=()=>profile?process.hrtime.bigint():0n;
 const finish=(stage,start)=>{if(timing){timing[stage+'Ns']+=process.hrtime.bigint()-start;timing[stage+'Calls']++;}};
 const ds=compileDomains(domains),program=compileJobs(jobs,domains);
 const leaves=ds.filter(d=>!ds.some(x=>x.parent===d.id)).map(d=>d.id);
 must(ds.length>1&&program.every(j=>leaves.includes(j.domain)),'leaf jobs only');
 const status=new Map(program.map(j=>[j.id,'pending']));
 const sorted=[...program].sort((a,b)=>a.deadline-b.deadline||a.release-b.release||a.id-b.id);
 const cubes=ds.map(()=>initialCube()), completed=[],rejected=[],ticks=[];
 const usedQuota=new Map(),last=new Map(),plans=new Map();
 const reject=(j,reason,tick)=>{status.set(j.id,reason);rejected.push({id:j.id,reason,tick});};
 function settle(tick){
  let changed;
  do{
   changed=false;
   for(const j of program)if(status.get(j.id)==='pending'&&j.depends.some(d=>['expired','blocked'].includes(status.get(d)))){
    reject(j,'blocked',tick);changed=true;
   }
   if(!changed)for(const j of program)if(status.get(j.id)==='pending'&&j.deadline<tick){
    reject(j,'expired',tick);changed=true;
   }
  }while(changed);
 }
 const ready=(j,t)=>status.get(j.id)==='pending'&&j.release<=t&&j.depends.every(d=>status.get(d)==='completed');
 for(let tick=0;tick<horizon;tick++){
  settle(tick);
  const phaseStart=begin();
  const slot=tick%FRAME,frame=Math.floor(tick/FRAME);
  const selected=frame===1&&secondFrame!==null?secondFrame:policy;
  const framePolicy=selected==='golden-block'?'golden':selected;
  const frameSpacing=selected==='golden-block'?'block':goldenSpacing;
  if(slot===0)for(const [rank,id] of leaves.entries()){
   usedQuota.set(id,0);last.set(id,tick-3);
   if(framePolicy!=='adaptive-fibonacci')plans.set(id,new Set(windows(framePolicy,rank,leaves.length,seed,frame,{quota,phaseOffset,goldenSpacing:frameSpacing})));
  }
  const active=[];
  for(const id of leaves){
   const left=quota-usedQuota.get(id);
   let on=false;
   if(framePolicy==='adaptive-fibonacci'){
    // Causal demand only. 1/3/5/8 spacing; force remaining windows
    // near frame end to preserve exact activation quota.
    const waiting=sorted.filter(j=>j.domain===id&&ready(j,tick));
    const urgent=waiting.some(j=>j.deadline-tick<=2);
    const interval=urgent?1:waiting.length>=3?3:waiting.length?5:8;
    on=left>0&&(FRAME-slot===left||tick-last.get(id)>=interval);
   }else on=plans.get(id).has(slot);
   if(on){active.push(id);usedQuota.set(id,usedQuota.get(id)+1);last.set(id,tick);}
  }
  finish('phase',phaseStart);
  const remaining=ds.map(d=>d.cap);
  // All five policies pay one root fuel per activated leaf, including
  // idle windows. If demand exceeds root cap, charge the available cap
  // and report uncovered activation cost; no dispatch is then possible.
  const charged=Math.min(remaining[0],active.length);
  remaining[0]-=charged;
  const executed=[];
  for(;;){
   const selectionStart=begin();
   const j=sorted.find(j=>active.includes(j.domain)&&ready(j,tick)&&ds[j.domain].ancestors.every(a=>remaining[a]>=1));
   finish('selection',selectionStart);
   if(!j)break;
   const executionStart=begin();
   const result=executeCube(cubes[j.domain],[j.operation],1);
   finish('execution',executionStart);
   cubes[j.domain]=result.output;
   for(const a of ds[j.domain].ancestors)remaining[a]--;
   status.set(j.id,'completed');completed.push({...j,tick,receipt:result.receipt});executed.push(j.id);
  }
  ticks.push({tick,active,activationCost:active.length,charged,uncovered:active.length-charged,
   used:ds.map(d=>d.cap-remaining[d.id]),executed});
  if(slot===FRAME-1)must(leaves.every(id=>usedQuota.get(id)===quota),'frame quota');
 }
 settle(horizon);
 const outstanding=program.filter(j=>status.get(j.id)==='pending').map(j=>j.id);
 const selected=new Set(completed.map(j=>j.id)),oracle=ds.map(()=>initialCube());
 for(const j of program)if(selected.has(j.id))oracle[j.domain]=executeCube(oracle[j.domain],[j.operation],1).output;
 must(cubes.every((c,i)=>c.equals(oracle[i])),'state oracle mismatch');
 const final=cubes.map(c=>c.toString('hex'));
 const perDomain=leaves.map(id=>{
  const offered=program.filter(j=>j.domain===id).length,done=completed.filter(j=>j.domain===id);
  return {id,offered,completed:done.length,windows:ticks.filter(t=>t.active.includes(id)).length,
   maxWait:done.length?Math.max(...done.map(j=>j.tick-j.release)):null};
 });
 const served=perDomain.filter(d=>d.offered);
 const metrics={offered:program.length,completed:completed.length,expired:rejected.filter(j=>j.reason==='expired').length,
  blocked:rejected.filter(j=>j.reason==='blocked').length,outstanding:outstanding.length,
  windows:ticks.reduce((s,t)=>s+t.active.length,0),activationFuel:ticks.reduce((s,t)=>s+t.charged,0),
  uncoveredActivation:ticks.reduce((s,t)=>s+t.uncovered,0),rootFuel:ticks.reduce((s,t)=>s+t.used[0],0),
  simultaneousPairs:ticks.reduce((s,t)=>s+t.active.length*(t.active.length-1)/2,0),
  idleWindows:ticks.reduce((s,t)=>s+t.active.filter(id=>!t.executed.some(jid=>program.find(j=>j.id===jid).domain===id)).length,0),
  meanWait:completed.length?completed.reduce((s,j)=>s+j.tick-j.release,0)/completed.length:null,
  minCompletion:served.length?Math.min(...served.map(d=>d.completed/d.offered)):null,perDomain};
 const body={schema:'chronos/r1',evidence:'SIMULATED',authority:'NONE',policy,seed,horizon,program,completed,rejected,outstanding,ticks,metrics,finalState:sha(final)};
 if(quota!==QUOTA||phaseOffset!==0||goldenSpacing!=='adjacent')body.configuration={quota,phaseOffset,goldenSpacing};
 if(secondFrame!==null)body.secondFrame=secondFrame;
 const result={...body,digest:sha(body)};
 if(timing)result.hostTiming={phaseNs:Number(timing.phaseNs),selectionNs:Number(timing.selectionNs),executionNs:Number(timing.executionNs),phaseCalls:timing.phaseCalls,selectionCalls:timing.selectionCalls,executionCalls:timing.executionCalls};
 return result;
}
export function studyPhase(){
 const domains=fixtureDomains(),rows=[];
 for(const seed of [369,636,963])for(const pattern of ['mixed','burst','tight']){
  const jobs=fixtureJobs(seed,pattern);
  for(const policy of POLICIES){
   const r=runPhase(domains,jobs,{policy,seed});
   rows.push({seed,pattern,policy,...r.metrics,finalState:r.finalState});
  }
  const ref=runNested(domains,jobs,{policy:'flat-edf'});
  rows.push({seed,pattern,policy:'flat-edf-reference',matched:false,...ref.metrics,finalState:ref.final_state_sha256});
 }
 return {schema:'chronos/r1-study',evidence:'SIMULATED',authority:'NONE',rows};
}
