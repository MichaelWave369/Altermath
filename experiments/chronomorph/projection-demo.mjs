import {fixture} from './model.mjs';
import {layouts,project,assess} from './projection.mjs';
const rows=[];
for(const depth of [3,5,6,8])for(const converge of [false,true]){
 const g=fixture(depth,converge);
 for(const layout of layouts){const p=project(g,layout);rows.push({depth,converge,...assess(g,p)});}
}
console.log(JSON.stringify({status:'SIMULATED',authority:'NONE',rows},null,2));
