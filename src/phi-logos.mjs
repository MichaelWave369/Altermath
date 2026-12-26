// PhiLOGOS369 E0: pure, finite Boolean operations; no external authority.
export const VERSION = 'PhiLOGOS369.E0';
const names = ['FALSE','AND','A AND NOT B','A','NOT A AND B','B','XOR','OR','NOR','XNOR','NOT B','B IMPLIES A','NOT A','A IMPLIES B','NAND','TRUE'];
const mask = n => { if (!Number.isInteger(n) || n < 0 || n > 15) throw new TypeError('expected integer truth mask 0..15'); return n; };
const bit = n => { if (n !== 0 && n !== 1) throw new TypeError('expected bit 0 or 1'); return n; };
export const signature = n => mask(n).toString(2).padStart(4,'0');
export function fromSignature(s) {
  if (typeof s !== 'string' || s.length !== 4 || !/^[01]{4}$/.test(s)) throw new TypeError('expected four binary digits');
  return Number.parseInt(s,2);
}
export const evaluate = (n,a,b) => (mask(n) >> (3 - (2*bit(a)+bit(b)))) & 1;
export const alphabet = Object.freeze(names.map((name,id) => Object.freeze({id,name,signature:signature(id)})));
export const complement = n => mask(n)^15;
export function distance(f,g) { return signature(mask(f)^mask(g)).split('1').length-1; }
export function transform(f, options = {}) {
  mask(f);
  if (options === null || typeof options !== 'object' || Array.isArray(options)) throw new TypeError('expected transform options');
  const keys = ['swap','negateA','negateB','negateOutput'];
  if (Object.keys(options).some(k=>!keys.includes(k) || typeof options[k]!=='boolean')) throw new TypeError('invalid transform option');
  const {swap=false,negateA=false,negateB=false,negateOutput=false} = options;
  let out=0;
  for (let a=0;a<2;a++) for (let b=0;b<2;b++) {
    const x=(swap?b:a)^Number(negateA), y=(swap?a:b)^Number(negateB);
    out=(out<<1)|(evaluate(f,x,y)^Number(negateOutput));
  }
  return out;
}
export function orbit(f) {
  mask(f);
  const result=new Set();
  for(let k=0;k<16;k++) result.add(transform(f,{swap:!!(k&1),negateA:!!(k&2),negateB:!!(k&4),negateOutput:!!(k&8)}));
  return [...result].sort((a,b)=>a-b);
}
export const canonical = f => orbit(f)[0];
// Row-major 3x3; center is context, not a logical function.
export const pocketLayout=Object.freeze([0,1,2,7,null,3,6,5,4]);
export function encodePocket(f) {
  mask(f);
  const inverted=f>7;
  const pair=inverted?complement(f):f;
  return Object.freeze({index:pocketLayout.indexOf(pair),inverted});
}
export function decodePocket(index,inverted) {
  if (!Number.isInteger(index)||index<0||index>8||index===4||typeof inverted!=='boolean') throw new TypeError('invalid outer pocket');
  const base=pocketLayout[index];
  return inverted?complement(base):base;
}
export function compose(f,g,h) {
  mask(f);mask(g);mask(h);
  let out=0;
  for(let a=0;a<2;a++) for(let b=0;b<2;b++) out=(out<<1)|evaluate(f,evaluate(g,a,b),evaluate(h,a,b));
  return out;
}
export function observe(f,kind,rows=[]) {
  mask(f);
  if (!Array.isArray(rows)||rows.length>4||new Set(rows).size!==rows.length||Array.from(rows).some(r=>!Number.isInteger(r)||r<0||r>3)) throw new TypeError('invalid row selection');
  if(kind==='mean' && rows.length===0) return signature(f).split('1').length-1; // exact count; denominator 4
  if(kind==='family' && rows.length===0) return canonical(f);
  if(kind==='full' && rows.length===0) return signature(f);
  if(kind==='rows' && rows.length>0) return rows.map(r=>evaluate(f,r>>1,r&1)).join('');
  throw new TypeError('unsupported keyhole or row selection');
}
export function keyholeCensus(kind,rows=[]) {
  const groups=new Map();
  for(let f=0;f<16;f++) {
    const k=observe(f,kind,rows); const group=groups.get(k)??[];
    group.push(f);groups.set(k,group);
  }
  const cells=[...groups.entries()].map(([observation,functions])=>({observation,functions}));
  return {kind,rows:[...rows],cells,collisionPairs:cells.reduce((s,c)=>s+c.functions.length*(c.functions.length-1)/2,0),
    conditionalIdentityEntropyBits:cells.reduce((s,c)=>s+c.functions.length/16*Math.log2(c.functions.length),0)};
}
// Toffoli: preserve controls and XOR the target. Self-inverse.
export function toffoli(a,b,c) { return [bit(a),bit(b),bit(c)^(a&b)]; }
