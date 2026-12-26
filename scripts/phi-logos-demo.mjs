import { VERSION, alphabet, encodePocket, canonical, orbit, distance, keyholeCensus, compose, signature } from '../src/phi-logos.mjs';
const distances=[0,0,0,0,0];
for(let f=0;f<16;f++)for(let g=f+1;g<16;g++)distances[distance(f,g)]++;
const report={version:VERSION,authority:'NONE',scope:'EXACT_FINITE_SYNTHETIC',alphabet:alphabet.map(f=>({...f,pocket:encodePocket(f.id),family:canonical(f.id)})),
  families:[0,1,3,6].map(f=>orbit(f)),distances,
  keyholes:[keyholeCensus('mean'),keyholeCensus('rows',[0]),keyholeCensus('rows',[0,1]),keyholeCensus('family'),keyholeCensus('full')],
  composedExample:{description:'OR(XOR(A,B),AND(A,B))',signature:signature(compose(7,6,1))}};
console.log(JSON.stringify(report,null,2));
