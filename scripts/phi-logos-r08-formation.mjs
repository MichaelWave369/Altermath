// Fixed public synthetic fixture. Real R06 + pinned PhiInfinitum exact codec.
import {createHash} from 'node:crypto';
import {mkdtemp,readFile,writeFile,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {pathToFileURL} from 'node:url';
import {runLogosABL} from '../src/phi-logos-abl.mjs';
export const PIN='96824403dc68f0d978a45dddf57abd29669db81e';
const SOURCE='92208ee93b706dbb1a9172b7dc1fcccdcc605c64';
const MODULES={
  'contracts.js':'8598624311b8097c9bec60c911b35e67db36695c8a43144dc1edec7371d0f7ed',
  'pockets.js':'ad5df894cf667c4066a43cee50a8a95a285ee35992d21f0c7dcb0a6a18455c19'
};
const sha=bytes=>createHash('sha256').update(bytes).digest('hex');
const signature=n=>n.toString(2).padStart(4,'0');
const ensure=(ok,msg)=>{if(!ok)throw Error(msg);};
async function withPeer(root, run){
  const bytes={};
  for(const [name,expected] of Object.entries(MODULES)){
    const raw=await readFile(join(root,'src','first-machine',name));
    ensure(raw.length<=262144&&sha(raw)===expected,'PhiInfinitum source pin mismatch: '+name);
    bytes[name]=raw;
  }
  const dir=await mkdtemp(join(tmpdir(),'logos-pocket-'));
  try{
    await writeFile(join(dir,'package.json'),'{"type":"module"}');
    for(const [name,raw] of Object.entries(bytes))await writeFile(join(dir,name),raw);
    const {Rational}=await import(pathToFileURL(join(dir,'contracts.js')).href);
    const native=await import(pathToFileURL(join(dir,'pockets.js')).href);
    return await run(Rational,native);
  }finally{await rm(dir,{recursive:true,force:true});}
}
const addressIndex=(path,depth)=>{
  let row=0,col=0;
  for(const d of path){row=row*3+Math.floor(d/3);col=col*3+d%3;}
  return row*3**depth+col;
};
function logicAt(path,packet,g){
  let at='root';const pockets={root:{fields:{},links:[]}},grants={root:{}},steps=[];
  for(const digit of path){
    const key=String(digit);grants[at].descend=[key];at+='/'+key;
    pockets[at]={fields:{},links:[]};grants[at]={ascend:['..']};steps.push('DESCEND '+key);
  }
  pockets[at].fields.packet=packet;Object.assign(grants[at],{observe:['packet'],gear:[g],execute:[g]});
  const program=[...steps,'OBSERVE packet','GEAR '+g,'EXECUTE',...path.map(()=> 'ASCEND'),'RETURN'].join('\n');
  const result=runLogosABL({program,pockets,grants});
  return {schema:'phi-logos.r07.claim.v1',scope:'PUBLIC_SYNTHETIC_ONLY',authority:'none',producer:'PhiLOGOS369.ABL.R06',
    source_commit:SOURCE,packet,gears:[g],reported:{type:result.resultType,value:result.result},receipt_head:result.receiptHead};
}
export async function formation(root){
  return withPeer(root,(Q,native)=>{
    const depth=2, cells=Array.from({length:81},(_,i)=>(i*5+3)%16);
    const states=[],transitions=[];
    function snapshot(){
      const {packet,output,receipt}=native.evaluatePocketSquare(cells.map(f=>new Q(f)),depth);
      ensure(output.every((x,i)=>String(x)===String(cells[i])),'native full raster mismatch');
      states.push({raster:[...cells],packet:{schema:packet.schema,depth,common:String(packet.common),
        pockets:packet.pockets.map(row=>row.map(String))},receipt});
      return packet;
    }
    let packet=snapshot();
    for(const [path,gear,suffix] of [[[8,5],'logos-complement',''],[[0,0],'logos-compose','01100001'],[[8,5],'logos-complement','']]){
      const prior=native.inspectPocketSquare(packet,path);
      const index=addressIndex(path,depth),before=cells[index];
      ensure(String(prior.common)===String(before),'native leaf address mismatch');
      const claim=logicAt(path,signature(before)+suffix,gear);
      const after=Number.parseInt(claim.reported.value,2);
      ensure(Number.isInteger(after)&&after>=0&&after<=15,'invalid mask');
      cells[index]=after;packet=snapshot();
      const current=native.inspectPocketSquare(packet,path);
      ensure(String(current.common)===String(after),'native leaf update mismatch');
      transitions.push({path,index,before,after,claim});
    }
    return {schema:'phi-logos.r08.formation.v1',authority:'none',scope:'PUBLIC_SYNTHETIC_ONLY',
      infinitum_commit:PIN,depth,states,transitions};
  });
}
if(process.argv.length!==4||process.argv[2]!=='--infinitum-root')throw Error('usage: node scripts/phi-logos-r08-formation.mjs --infinitum-root PATH');
console.log(JSON.stringify(await formation(process.argv[3])));
