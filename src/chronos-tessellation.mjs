import {createHash} from 'node:crypto';

const sha=x=>createHash('sha256').update(JSON.stringify(x)).digest('hex');
const must=(ok,msg)=>{if(!ok)throw Error('TILE_REFUSE: '+msg);};
const int=(x,a,b)=>Number.isSafeInteger(x)&&x>=a&&x<=b;
const SHAPES={L:[[0,0],[0,1],[0,2],[1,2]],square:[[0,0],[1,0],[0,1],[1,1]],bar:[[0,0],[1,0],[2,0],[3,0]]};
export const VARIANTS=Object.freeze([
 {id:'l-fixed',shape:'L',rotate:false,mirror:false,placement:'first-fit'},
 {id:'l-rotate',shape:'L',rotate:true,mirror:false,placement:'first-fit'},
 {id:'l-mirror',shape:'L',rotate:true,mirror:true,placement:'first-fit'},
 {id:'l-contact',shape:'L',rotate:true,mirror:true,placement:'contact'},
 {id:'square',shape:'square',rotate:true,mirror:false,placement:'first-fit'},
 {id:'square-contact',shape:'square',rotate:true,mirror:false,placement:'contact'},
 {id:'bar',shape:'bar',rotate:true,mirror:false,placement:'first-fit'}
].map(Object.freeze));
export function orientations(shape,{rotate=true,mirror=false}={}){
 must(Object.hasOwn(SHAPES,shape)&&typeof rotate==='boolean'&&typeof mirror==='boolean','shape/options');
 const result=new Map();
 for(const reflected of mirror?[false,true]:[false])for(let r=0;r<(rotate?4:1);r++){
  const cells=SHAPES[shape].map(([x,y])=>{
   if(reflected)x=-x;
   for(let k=0;k<r;k++)[x,y]=[-y,x];
   return [x,y];
  });
  const minX=Math.min(...cells.map(p=>p[0])),minY=Math.min(...cells.map(p=>p[1]));
  const normalized=cells.map(([x,y])=>[x-minX,y-minY]).sort((a,b)=>a[1]-b[1]||a[0]-b[0]);
  result.set(JSON.stringify(normalized),normalized);
 }
 return [...result.values()];
}
function board({width,height,blocked=[],demand}={}){
 must(int(width,1,8)&&int(height,1,8)&&width*height<=64&&
  Array.isArray(blocked)&&Array.from(blocked).every(c=>int(c,0,width*height-1))&&
  new Set(blocked).size===blocked.length&&int(demand,0,16),'board schema');
 return {width,height,blocked:[...blocked].sort((a,b)=>a-b),demand};
}
const maskOf=cells=>cells.reduce((m,i)=>m|(1n<<BigInt(i)),0n);
function placements(b,v){
 const shapes=orientations(v.shape,v),out=[];
 for(let y=0;y<b.height;y++)for(let x=0;x<b.width;x++)for(const [orientation,s] of shapes.entries()){
  if(s.some(([a,c])=>x+a>=b.width||y+c>=b.height))continue;
  const cells=s.map(([a,c])=>(y+c)*b.width+x+a).sort((a,c)=>a-c);
  out.push({x,y,orientation,cells,mask:maskOf(cells)});
 }
 return out;
}
function neighbors(i,b){
 const x=i%b.width,y=Math.floor(i/b.width),out=[];
 if(x>0)out.push(i-1);if(x+1<b.width)out.push(i+1);
 if(y>0)out.push(i-b.width);if(y+1<b.height)out.push(i+b.width);
 return out;
}
function contact(p,b,used){
 return p.cells.reduce((s,i)=>{
  const adjacent=neighbors(i,b);
  return s+4-adjacent.length+adjacent.filter(j=>(used&(1n<<BigInt(j)))!==0n).length;
 },0);
}
function fragmentation(b,used){
 const free=new Set(Array.from({length:b.width*b.height},(_,i)=>i).filter(i=>(used&(1n<<BigInt(i)))===0n));
 const components=[];
 while(free.size){
  const first=free.values().next().value,q=[first];free.delete(first);
  for(let k=0;k<q.length;k++)for(const n of neighbors(q[k],b))if(free.delete(n))q.push(n);
  components.push(q.length);
 }
 return {freeComponents:components.length,largestFree:Math.max(0,...components),
  smallComponentCells:components.filter(x=>x<4).reduce((s,x)=>s+x,0)};
}
export function pack(input,variant){
 const b=board(input),v=VARIANTS.find(x=>x.id===variant);must(v,'variant');
 const candidates=placements(b,v),placed=[];
 let used=maskOf(b.blocked),checks=0;
 for(let job=0;job<b.demand;job++){
  let selected=null,best=-1;
  for(const p of candidates){
   checks++;
   if(p.mask&used)continue;
   if(v.placement==='first-fit'){selected=p;break;}
   const score=contact(p,b,used);
   if(score>best){best=score;selected=p;}
  }
  if(!selected)break;
  used|=selected.mask;
  const {mask,...placement}=selected;placed.push({job,...placement});
 }
 const body={schema:'chronos/r2.3-packing',evidence:'SIMULATED',authority:'NONE',board:b,variant,
  placed,admitted:placed.length,rejected:b.demand-placed.length,usedCells:4*placed.length,
  candidateChecks:checks,...fragmentation(b,used)};
 return {...body,digest:sha(body)};
}
export function verifyPacking(input,variant,report){
 try{return JSON.stringify(pack(input,variant))===JSON.stringify(report);}catch{return false;}
}
// Exact count oracle on <=20 cells. Branch on the first free cell:
// leave it unused, or cover it with a legal placement. Memoization is
// indexed only by unavailable cells; demand caps the returned count.
export function exactCount(input,variant){
 const b=board(input),v=VARIANTS.find(x=>x.id===variant);
 must(v&&b.width*b.height<=20,'exact board bound');
 const area=b.width*b.height,all=(1n<<BigInt(area))-1n;
 const byCell=Array.from({length:area},()=>[]);
 for(const p of placements(b,v))for(const i of p.cells)byCell[i].push(p.mask);
 const memo=new Map();let nodes=0;
 function solve(used){
  if(used===all)return 0;
  if(memo.has(used))return memo.get(used);
  nodes++;let first=-1,free=0;
  for(let i=0;i<area;i++)if(!(used&(1n<<BigInt(i)))){free++;if(first<0)first=i;}
  const upper=Math.floor(free/4);
  if(!upper)return 0;
  let best=0;
  for(const p of byCell[first])if(!(p&used)){
   best=Math.max(best,1+solve(used|p));
   if(best===upper)break;
  }
  if(best<upper)best=Math.max(best,solve(used|(1n<<BigInt(first))));
  memo.set(used,best);return best;
 }
 return {admitted:Math.min(b.demand,solve(maskOf(b.blocked))),nodes};
}
function blockedFixture(width,height,seed,count){
 let x=seed>>>0;const a=Array.from({length:width*height},(_,i)=>i);
 for(let i=a.length-1;i>0;i--){
  x^=x<<13;x^=x>>>17;x^=x<<5;
  const j=(x>>>0)%(i+1);[a[i],a[j]]=[a[j],a[i]];
 }
 return a.slice(0,count);
}
export function studyTessellation(){
 const rows=[];
 for(const [width,height] of [[4,5],[6,6]])for(const seed of [369,636,963])for(const count of [0,3,6]){
  const b={width,height,blocked:blockedFixture(width,height,seed,count),demand:Math.floor(width*height/4)};
  for(const v of VARIANTS){
   const r=pack(b,v.id),oracle=width*height<=20?exactCount(b,v.id):null;
   rows.push({width,height,seed,blockedCount:count,variant:v.id,admitted:r.admitted,rejected:r.rejected,
    usedCells:r.usedCells,candidateChecks:r.candidateChecks,freeComponents:r.freeComponents,
    largestFree:r.largestFree,smallComponentCells:r.smallComponentCells,
    exact:oracle?.admitted??null,regret:oracle?oracle.admitted-r.admitted:null,digest:r.digest});
  }
 }
 const summary=VARIANTS.map(v=>{
  const a=rows.filter(r=>r.variant===v.id),sum=k=>a.reduce((s,r)=>s+(r[k]??0),0);
  return {variant:v.id,conditions:a.length,admitted:sum('admitted'),rejected:sum('rejected'),
   candidateChecks:sum('candidateChecks'),smallComponentCells:sum('smallComponentCells'),
   exactConditions:a.filter(r=>r.exact!==null).length,exactRegret:sum('regret')};
 });
 return {schema:'chronos/r2.3-study',evidence:'SIMULATED',authority:'NONE',rows,summary};
}
