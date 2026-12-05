import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {verify} from './verify.mjs';
const fixture=readFileSync(new URL('./fixture.txt',import.meta.url));
test('valid fixed fixture',()=>assert.equal(verify(fixture),true));
const mutations={
  actor:s=>s.replace('|relay|','|ori|'),
  sibling:s=>s.replace('|428|','|427|'),
  digit:s=>s.replace('|428|','|429|'),
  sequence:s=>s.replace('|1|1|','|2|1|'),
  epoch:s=>s.replace('|1|1|','|1|2|'),
  version:s=>s.replace('|0|27|','|1|27|'),
  value:s=>s.replace('|27|','|28|'),
  padded:s=>s.replace('|27|','|027|'),
  anchor:s=>'0'.repeat(64)+s.slice(64),
  prior:s=>s.replace(/(\|)[a-f0-9]{64}\n/,'$1'+'0'.repeat(64)+'\n'),
  result:s=>s.slice(0,-65)+'0'.repeat(64)+'\n',
  trailing:s=>s+'\n',
  replay:s=>s+s,
  truncated:s=>s.slice(0,-1),
  nonascii:s=>s.replace('relay','ré lay'),
  oversized:s=>s+'a'.repeat(4097),
};
for(const [name,change] of Object.entries(mutations)){
  test('refuse '+name,()=>assert.equal(verify(Buffer.from(change(fixture.toString('ascii')))),false));
}
