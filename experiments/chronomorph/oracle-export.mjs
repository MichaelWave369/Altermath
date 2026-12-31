import {fixture,metrics} from './model.mjs';
import {pack} from './pockets.mjs';
import {descriptors,rewire} from './morphology.mjs';
import {layouts,project,assess} from './projection.mjs';
const rows=[];
for(const depth of [1,2,3,5,6,8])for(const converge of [false,true]){
 const g=fixture(depth,converge);
 rows.push({depth,converge,graph:g,metrics:metrics(g),descriptors:descriptors(g),packet:pack(g),projections:layouts.map(l=>{const p=project(g,l);return {projection:p,assessment:assess(g,p)};}),controls:[369,636,963].map(seed=>{const r=rewire(g,seed);return {seed,...r,descriptors:descriptors(r.graph)};})});
}
console.log(JSON.stringify({schema:'chronomorph.oracle.v1',rows}));
