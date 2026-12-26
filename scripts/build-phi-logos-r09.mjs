// Deterministic offline build. Inputs are fixed repository paths; no remote data.
import {readFile,writeFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {fileURLToPath} from 'node:url';
const root=new URL('../',import.meta.url);
const target=new URL('site/public/phi-logos-lab.html',root);
export const PIN='a7508df2299413dd63d6267cedb5cb7551224892a980778f9c885863e684399c';
export async function build(){
  const raw=await readFile(new URL('experiments/phi-logos/r08/receipt.json',root));
  if(createHash('sha256').update(raw).digest('hex')!==PIN)throw Error('Pinned R08 receipt mismatch');
  const template=await readFile(new URL('experiments/phi-logos/r09/lab.template.html',root),'utf8');
  const tokens=['__R08_BASE64_JSON__','__R08_SHA256__'];
  for(const token of tokens)if(template.split(token).length!==2)throw Error('Expected exactly one '+token);
  return template.replace(tokens[0],JSON.stringify(raw.toString('base64'))).replace(tokens[1],PIN);
}
if(process.argv[1]&&fileURLToPath(import.meta.url)===process.argv[1]){
  const result=await build();
  if(process.argv[2]==='--check'){
    if(await readFile(target,'utf8')!==result)throw Error('Generated HTML is stale');
  }else if(process.argv.length===2)await writeFile(target,result);
  else throw Error('usage: node scripts/build-phi-logos-r09.mjs [--check]');
}
