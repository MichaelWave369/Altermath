// PhiLOGOS R06: pure, bounded ABL adapter. Existing ABL R0 and PhiLOGOS E0 are unchanged.
import { createHash } from 'node:crypto';
import { parseABL, runABL, ABL_VERSION } from './abl-belt.mjs';
import * as logic from './phi-logos.mjs';

export const VERSION = 'PhiLOGOS369.ABL.R06';
const deny = reason => { throw new Error('LOGOS_ABL_REFUSE: ' + reason); };
const digest = value => createHash('sha256').update(JSON.stringify(value)).digest('hex');
const exactBits = (value,n) => {
  if(typeof value !== 'string' || value.length !== n || /[^01]/.test(value)) deny('expected exactly '+n+' bits');
  return value;
};
const mask = s => logic.fromSignature(s);
const num = s => Number.parseInt(s,2);
// Every operator is fixed here; no injected callback or dynamic dispatch supplied by caller.
const gears = new Map([
  ['logos-evaluate', {width:6, out:'bits', run:s=>String(logic.evaluate(mask(s.slice(0,4)),num(s[4]),num(s[5])))}],
  ['logos-complement', {width:4,out:'bits',run:s=>logic.signature(logic.complement(mask(s)))}],
  ['logos-compose', {width:12,out:'bits',run:s=>logic.signature(logic.compose(mask(s.slice(0,4)),mask(s.slice(4,8)),mask(s.slice(8))))}],
  ['logos-npn', {width:8,out:'bits',run:s=>logic.signature(logic.transform(mask(s.slice(0,4)),{
    swap:s[4]==='1',negateA:s[5]==='1',negateB:s[6]==='1',negateOutput:s[7]==='1'}))}],
  ['logos-mean', {width:4,out:'number',run:s=>logic.observe(mask(s),'mean')}],
  ['logos-toffoli', {width:3,out:'bits',run:s=>logic.toffoli(...Array.from(s,Number)).join('')}],
  ['logos-pocket-encode', {width:4,out:'bits',run:s=>{
    const p=logic.encodePocket(mask(s));return p.index.toString(2).padStart(4,'0')+Number(p.inverted);
  }}],
  ['logos-pocket-decode', {width:5,out:'bits',run:s=>{
    const index=num(s.slice(0,4));if(index>8||index===4)deny('invalid outer pocket');
    return logic.signature(logic.decodePocket(index,s[4]==='1'));
  }}]
]);

// Bound and snapshot flat data records. Inherited properties/accessors are not grants.
// Caller process is trusted; this is not a sandbox for arbitrary JavaScript proxies.
function entries(value,limit,label) {
  if(value===null||typeof value!=='object'||![null,Object.prototype].includes(Object.getPrototypeOf(value))) deny('invalid '+label);
  const keys=Reflect.ownKeys(value);
  if(keys.length>limit) deny(label+' budget exceeded');
  return keys.map(k=>{
    const d=Object.getOwnPropertyDescriptor(value,k);
    if(typeof k!=='string'||!d.enumerable||!('value' in d))deny('invalid '+label+' property');
    return [k,d.value];
  });
}
const keyName=k=>/^[a-zA-Z0-9_-]+$/.test(k)&&k.length<=128;
const address=k=>k.length<=256&&/^root(?:\/[a-zA-Z0-9_-]+)*$/.test(k);
function stringList(x,label) {
  if(!Array.isArray(x)||Object.getPrototypeOf(x)!==Array.prototype||x.length>64)deny('invalid '+label);
  const out=[];
  for(let i=0;i<x.length;i++){
    const d=Object.getOwnPropertyDescriptor(x,String(i));
    if(!d||!('value' in d)||typeof d.value!=='string'||d.value.length>256)deny('invalid '+label+' item');
    out.push(d.value);
  }
  return out;
}
function snapshotGrants(grants) {
  const result=Object.create(null);
  for(const [addr,actions] of entries(grants,64,'grants')){
    if(!address(addr))deny('invalid grant address');
    const copy=Object.create(null);
    for(const [key,list] of entries(actions,16,'grant actions')){
      if(!keyName(key))deny('invalid grant action');
      copy[key]=stringList(list,'grant list');
    }
    result[addr]=copy;
  }
  return result;
}
function snapshotPockets(pockets) {
  const result=Object.create(null);
  for(const [addr,record] of entries(pockets,64,'pockets')){
    if(!address(addr))deny('invalid pocket address');
    const p=Object.fromEntries(entries(record,2,'pocket'));
    if(!Object.hasOwn(p,'fields')||!Object.hasOwn(p,'links'))deny('missing pocket fields or links');
    const fields=Object.create(null);
    for(const [key,v] of entries(p.fields,64,'fields')){
      if(!keyName(key)||!((typeof v==='string'&&v.length>0&&v.length<=4096&&!/[^01]/.test(v))||(typeof v==='number'&&Number.isFinite(v))))deny('invalid pocket field');
      fields[key]=v;
    }
    result[addr]={fields,links:stringList(p.links,'links')};
  }
  return result;
}
const authorize=(grants,addr,action,target)=>{
  if(!grants[addr]?.[action]?.includes(target))deny('permission denied for '+action+' at '+addr);
};
const render=i=>i.op+(i.arg===undefined?'':' '+i.arg);

// Only a single local observation, one or more explicit GEAR/EXECUTE pairs, and
// a balanced return are admitted. Original navigation and observation are
// delegated to the exact pinned ABL R0 interpreter; no simulated navigation.
export function runLogosABL({program,pockets,grants,maxSteps=64,maxDepth=12}={}){
  const instructions=parseABL(program);
  if(!Number.isInteger(maxSteps)||maxSteps<1||maxSteps>128||instructions.length>maxSteps)deny('step budget exceeded or invalid');
  if(!Number.isInteger(maxDepth)||maxDepth<1||maxDepth>12)deny('invalid depth budget');
  let i=0;
  while(['DESCEND','ASCEND','LATERAL'].includes(instructions[i]?.op))i++;
  if(instructions[i]?.op!=='OBSERVE')deny('expected one local OBSERVE');
  const observeIndex=i++;
  const pairs=[];
  while(instructions[i]?.op==='GEAR'){
    const select=instructions[i++];const exec=instructions[i++];
    if(exec?.op!=='EXECUTE'||!gears.has(select.arg))deny('unknown gear or missing paired EXECUTE');
    pairs.push({select,exec});
  }
  if(!pairs.length)deny('at least one GEAR/EXECUTE pair required');
  const returnIndex=i;
  while(instructions[i]?.op==='ASCEND')i++;
  if(i!==instructions.length-1||instructions[i]?.op!=='RETURN')deny('only balanced ASCEND and RETURN after gears');
  const localGrants=snapshotGrants(grants);
  const localPockets=snapshotPockets(pockets);
  const projected=[...instructions.slice(0,observeIndex+1),...instructions.slice(returnIndex)].map(render).join('\n');
  // R0 checks all navigation, reciprocal lateral permissions, field access and return.
  const observed=runABL({program:projected,pockets:localPockets,grants:localGrants,maxSteps,maxDepth});
  const observation=observed.receipts.find(r=>r.op==='OBSERVE');
  const at=observation.at;
  // Independently authorize every requested operator at the observation pocket
  // before any logic runs; grants are never generated by the adapter.
  for(const {select} of pairs){
    authorize(localGrants,at,'gear',select.arg);
    authorize(localGrants,at,'execute',select.arg);
  }
  let value=observed.result;
  let type=observed.resultType;
  const gearReceipts=[];
  let previous=observed.receiptHead;
  for(const {select,exec} of pairs){
    const g=gears.get(select.arg);
    if(type!=='bits')deny('gear input type mismatch');
    value=g.run(exactBits(value,g.width));
    type=g.out;
    // No payload or payload hash in metadata. Low-entropy results are explicitly returned.
    const event={version:VERSION,index:gearReceipts.length+1,at,gear:select.arg,
      selectLine:select.line,executeLine:exec.line,inputWidth:g.width,resultType:type,previous};
    const hash=digest(event);gearReceipts.push({...event,hash});previous=hash;
  }
  return {version:VERSION,authority:'SIMULATED_LOCAL / NONE',ok:true,pocket:observed.pocket,
    observedAt:at,result:value,resultType:type,steps:instructions.length,
    navigationVersion:ABL_VERSION,logicVersion:logic.VERSION,
    navigationReceipts:observed.receipts,gearReceipts,receiptHead:previous};
}
