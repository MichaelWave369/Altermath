import { runLogosABL } from '../src/phi-logos-abl.mjs';
const names=['logos-compose','logos-complement'];
const config={
  program:'DESCEND 3\nOBSERVE formation\nGEAR logos-compose\nEXECUTE\nGEAR logos-complement\nEXECUTE\nASCEND\nRETURN',
  pockets:{root:{fields:{},links:[]},'root/3':{fields:{formation:'011101100001'},links:[]}},
  grants:{root:{descend:['3']},'root/3':{observe:['formation'],gear:names,execute:names,ascend:['..']}}
};
console.log(JSON.stringify(runLogosABL(config),null,2));
