// Fixed public synthetic fixtures only. R07 never exports arbitrary R06 user inputs.
import {runLogosABL} from '../src/phi-logos-abl.mjs';
const CASES=[
  ['011101100001',['logos-compose','logos-complement']],
  ['011001',['logos-evaluate']],
  ['0001',['logos-complement']],
  ['011101100001',['logos-compose']],
  ['00011001',['logos-npn']],
  ['0110',['logos-mean']],
  ['110',['logos-toffoli','logos-toffoli']],
  ['1110',['logos-pocket-encode']],
  ['00011',['logos-pocket-decode']],
  ['1010',['logos-pocket-encode','logos-pocket-decode']]
];
const fixture=([packet,gears])=>{
  const program=['DESCEND 3','OBSERVE packet',...gears.flatMap(g=>['GEAR '+g,'EXECUTE']),'ASCEND','RETURN'].join('\n');
  const result=runLogosABL({program,pockets:{root:{fields:{},links:[]},'root/3':{fields:{packet},links:[]}},
    grants:{root:{descend:['3']},'root/3':{observe:['packet'],gear:[...new Set(gears)],execute:[...new Set(gears)],ascend:['..']}}});
  return {schema:'phi-logos.r07.claim.v1',scope:'PUBLIC_SYNTHETIC_ONLY',authority:'none',
    producer:'PhiLOGOS369.ABL.R06',source_commit:'92208ee93b706dbb1a9172b7dc1fcccdcc605c64',
    packet,gears,reported:{type:result.resultType,value:result.result},receipt_head:result.receiptHead};
};
if(process.argv.length>3||(process.argv.length===3&&process.argv[2]!=='--all'))throw new Error('usage: node scripts/phi-logos-pec-fixture.mjs [--all]');
console.log(JSON.stringify(process.argv[2]==='--all'?CASES.map(fixture):fixture(CASES[0]),null,2));
