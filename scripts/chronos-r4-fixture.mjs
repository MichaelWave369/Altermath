import {fixture,run,action,enter,reinterpret,correct} from './chronos-r32-fixtures.mjs';
import {projectLattice,verifyProjection} from '../src/chronos-lattice.mjs';
export function latticeFixture(){
 const f=fixture(9),l=run(f,[action('early','ENTER','early',null,'tA'),enter(),reinterpret(),correct()]);
 const p=projectLattice(f.clock,f.work,f.carriage,l);
 if(!verifyProjection(f.clock,f.work,f.carriage,l,p))throw Error('projection integrity');
 return p;
}
