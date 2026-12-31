import {fixture,metrics} from './model.mjs';
import {layouts,project,assess} from './projection.mjs';
import {descriptors} from './morphology.mjs';
import {collision} from './keyhole.mjs';
import {pack} from './pockets.mjs';
export function stationData(){
 const rows=[];
 for(const depth of [2,3,4,5,6])for(const converge of [false,true]){
  const graph=fixture(depth,converge);
  rows.push({depth,converge,graph,metrics:metrics(graph),descriptors:descriptors(graph),packet:pack(graph),views:layouts.map(layout=>{const projection=project(graph,layout);return {projection,assessment:assess(graph,projection),keyhole:collision(depth,layout)};})});
 }
 return {schema:'chronomorph.station.v1',status:'SIMULATED',authority:'NONE',rows};
}
if(process.argv[1] && import.meta.url===new URL('file:'+process.argv[1]).href)console.log(JSON.stringify(stationData()));
