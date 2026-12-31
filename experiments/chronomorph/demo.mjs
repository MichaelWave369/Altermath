import {fixture,metrics} from './model.mjs';
const graph=fixture(6,true);
console.log(JSON.stringify({status:'SIMULATED',authority:'NONE',metrics:metrics(graph),graph},null,2));
