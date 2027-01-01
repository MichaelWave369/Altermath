// Dimensionless Euclidean double-well toy model, not QCD.
export function instanton(t) { return Math.tanh(t); }
export function potential(x) { return (1-x*x)**2/2; }
export function action({extent=8, steps=4096, reverse=false}={}) {
  if (!Number.isFinite(extent)||extent<=0||extent>30||!Number.isInteger(steps)||steps<2||steps>1000000) throw new RangeError("invalid grid");
  const h=2*extent/steps;
  let sum=0;
  for(let i=0;i<steps;i++){
    const t=-extent+(i+0.5)*h;
    const x=(reverse?-1:1)*instanton(t);
    const v=1-x*x;
    sum+=h*(v*v/2+potential(x));
  }
  return {action:sum, exactInfiniteAction:4/3, extent, steps, endpointCharge:(reverse?-1:1)*Math.tanh(extent), model:"dimensionless-double-well", evidence:"synthetic"};
}
export function winding(angles) {
  if(!Array.isArray(angles)||angles.length<3||angles.length>100000||!angles.every(Number.isFinite)) throw new RangeError("invalid loop");
  let total=0;
  for(let i=0;i<angles.length;i++){
    const d=angles[(i+1)%angles.length]-angles[i];
    const wrapped=Math.atan2(Math.sin(d),Math.cos(d));
    if(Math.abs(Math.abs(wrapped)-Math.PI)<1e-10) throw new RangeError("ambiguous antipodal edge");
    total+=wrapped;
  }
  return Math.round(total/(2*Math.PI));
}
