import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {build,PIN} from '../scripts/build-phi-logos-r09.mjs';
const html=await readFile(new URL('../site/public/phi-logos-lab.html',import.meta.url),'utf8');
const raw=await readFile(new URL('../experiments/phi-logos/r08/receipt.json',import.meta.url));
test('generated HTML is deterministic and current',async()=>assert.equal(html,await build()));
test('embedded fixture is byte-exact and pinned',()=>{
 const m=html.match(/<script type="application\/json" id="fixture">([^<]+)<\/script>/);
 assert.ok(m);assert.deepEqual(Buffer.from(JSON.parse(m[1]),'base64'),raw);
 assert.equal(createHash('sha256').update(raw).digest('hex'),PIN);
 assert.ok(html.includes("const pin='"+PIN+"'"));
});
test('offline boundary: no external resources or live APIs',()=>{
 assert.match(html,/connect-src 'none'/);
 assert.doesNotMatch(html,/<(?:script|link|img|iframe)\b[^>]*(?:src|href)\s*=/i);
 assert.doesNotMatch(html,/\b(?:fetch|XMLHttpRequest|WebSocket|localStorage|sessionStorage|indexedDB)\b/);
 assert.match(html,/Recorded PEC outcomes are displayed, not reverified/);
});
test('fixture preserves replay scope and cardinalities',()=>{
 const d=JSON.parse(raw);assert.equal(d.authority,'none');assert.equal(d.scope,'PUBLIC_SYNTHETIC_ONLY');
 assert.equal(d.formation.states.length,4);assert.ok(d.formation.states.every(s=>s.raster.length===81));
 assert.deepEqual(d.formation.states.map(s=>s.packet.common),['67/9','202/27','203/27','202/27']);
 assert.deepEqual(d.formation.transitions.map(t=>[t.index,t.before,t.after]),[[71,6,9],[0,3,6],[71,9,6]]);
 assert.equal(d.certificates.length,3);assert.deepEqual(d.memory.records.map(r=>r.status),['active','retired','retired','retired','active']);
});

// Execute the real inline script against a minimal DOM harness; not a browser/layout test.
import {runInNewContext} from 'node:vm';
import {webcrypto} from 'node:crypto';
class Element {
 constructor(){this.children=[];this.dataset={};this.style={setProperty(){}};this.classList={add(){},toggle(){}};this.textContent='';this.hidden=false;}
 append(...c){this.children.push(...c);}
 replaceChildren(...c){this.children=c;}
 setAttribute(k,v){this[k]=v;}
 addEventListener(k,v){this['on'+k]=v;}
 focus(){}
 querySelector(q){const [,key,val]=q.match(/\[data-(\w+)="(\d+)"\]/);return this.children.flatMap(c=>[c,...(c.children??[])]).find(c=>c.dataset?.[key]===val);}
}
async function replay(source){
 const ids=new Map();const get=id=>{if(!ids.has(id))ids.set(id,new Element());return ids.get(id);};
 get('lab').hidden=true;get('fixture').textContent=source.match(/id="fixture">([^<]+)<\/script>/)[1];
 const js=source.match(/<script>\s*([\s\S]*?)<\/script>/)[1];
 const document={getElementById:get,createElement:()=>new Element(),createTextNode:t=>t};
 await runInNewContext(js,{document,crypto:webcrypto,TextDecoder,atob});
 return get;
}
test('inline replay logic: all frames, sector drilldown and lineage',async()=>{
 const g=await replay(html);assert.equal(g('lab').hidden,false);assert.equal(g('map').children.length,9);
 assert.equal(g('map').children.flatMap(s=>s.children).length,81);
 g('next').onclick();assert.equal(g('metricMean').textContent,'202/27');assert.equal(g('selectedMask').textContent,'1001');
 g('zoom').onclick();assert.equal(g('map').children.length,9);g('root').onclick();
 g('frames').children[2].onclick();assert.equal(g('metricMean').textContent,'203/27');
 g('frames').children[3].onclick();assert.equal(g('metricMean').textContent,'202/27');
 g('records').children[1].onclick();assert.equal(g('metricFrame').textContent,'0/3');
 g('records').children[4].onclick();assert.equal(g('metricFrame').textContent,'3/3');
 g('map').querySelector('[data-index="0"]').onclick();assert.equal(g('selectedMask').textContent,'0110');
 assert.equal(g('truth').children.length,4);assert.match(g('verdict').textContent,/ESTABLISHED/);
});
test('inline replay fails closed at mismatched fixture pin',async()=>{
 const g=await replay(html.replace("const pin='"+PIN+"'", "const pin='"+'0'.repeat(64)+"'"));
 assert.equal(g('lab').hidden,true);assert.match(g('integrity').textContent,/HELD/);
});
