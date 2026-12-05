// Independently implemented fixed-fixture verifier, not a production trust service.
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {pathToFileURL} from 'node:url';
const hash=(tag,body)=>createHash('sha256').update('HL2A/'+tag+'\0','ascii').update(body).digest('hex');
const anchor='7586d0f81314175627b4c3a84929e73b3eb8751d3de39176318f012538533b51';
const approved='a77eaaa7acc825c7d7a938dca4afe491eb34171548d7a90518b829ac9b1befc2';
const auth=hash('authority','actor=relay;path=428;action=set;epoch=1');
const startHistory=hash('history-empty','');
const cp=(seq,records,history)=>hash('checkpoint',['lab',seq,1,hash('state',records),auth,history].join('|'));
export function verify(bytes) {
  if (!Buffer.isBuffer(bytes)||bytes.length>4096||bytes.some(b=>b>127)) return false;
  const lines=bytes.toString('ascii').split('\n');
  if(lines.length!==4||lines[3]!==''||lines[0]!==anchor) return false;
  const [before,event,after]=lines;
  if(cp(0,'427:0:6\n428:0:9',startHistory)!==before) return false;
  const fields=event.split('|');
  if(fields.length!==8) return false;
  const [schema,seq,epoch,actor,path,version,value,prior]=fields;
  if(schema!=='HL2A'||seq!=='1'||epoch!=='1'||actor!=='relay'||path!=='428'||version!=='0'||prior!==before) return false;
  if(!/^(0|[1-9][0-9]{0,3})$/.test(value)||String(Number(value))!==value) return false;
  if(hash('approval',event)!==approved) return false;
  const history=hash('history',Buffer.from(startHistory+hash('event',event),'hex'));
  return cp(1,'427:0:6\n428:1:'+value,history)===after;
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
  if(!process.argv[2]||!verify(readFileSync(process.argv[2]))) {
    console.error('E2A REFUSED'); process.exitCode=1;
  } else console.log('E2A VERIFIED: fixed synthetic trust anchor, approval and transition');
}
