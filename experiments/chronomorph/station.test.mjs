import test from 'node:test';
import assert from 'node:assert/strict';
import {stationData} from './station-export.mjs';
import {graphHash} from './projection.mjs';
import {unpack} from './pockets.mjs';
test('station coverage and identity',()=>{const d=stationData();assert.equal(d.rows.length,10);for(const r of d.rows){assert.equal(r.views.length,4);const h=graphHash(r.graph);assert.equal(graphHash(unpack(r.packet)),h);for(const v of r.views){assert.equal(v.projection.graphHash,h);assert.equal(v.assessment.graphHash,h);}}});
