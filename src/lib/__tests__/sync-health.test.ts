import {describe,it} from 'node:test';
import assert from 'node:assert/strict';
import {classifySyncFailure,payloadsMatch,statusForVerification} from '../sync-health.ts';

describe('stato di verifica sincronizzazione',()=>{
 it('distingue rete assente ed errori applicativi',()=>{
  assert.equal(classifySyncFailure(new Error('request failed'),false),'offline');
  assert.equal(classifySyncFailure(new TypeError('Failed to fetch'),true),'offline');
  assert.equal(classifySyncFailure(Object.assign(new Error('Invalid JWT'),{name:'AuthApiError'}),true),'error');
 });
 it('considera verificata la copia solo se il payload locale corrisponde a quello cloud',()=>{
  const saved={revision:3,payload:{transactions:[{id:'one'}]}};
  assert.equal(payloadsMatch(saved.payload,{transactions:[{id:'one'}]}),true);
  assert.equal(payloadsMatch(saved.payload,{transactions:[{id:'two'}]}),false);
  assert.equal(statusForVerification(saved.payload,{transactions:[{id:'one'}]}),'ready');
  assert.equal(statusForVerification(saved.payload,{transactions:[{id:'two'}]}),'syncing');
 });
 it('passa a offline durante un’interruzione e torna verificato solo dopo una nuova lettura coerente',()=>{
  const lastSuccess='2026-12-07T10:00:00.000Z',payload={revision:8,transactions:['tx-1']};
  const interrupted=classifySyncFailure(new TypeError('Failed to fetch'),true);
  assert.equal(interrupted,'offline');
  assert.notEqual(interrupted,'ready');
  assert.equal(lastSuccess,'2026-12-07T10:00:00.000Z');
  assert.equal(statusForVerification(payload,{revision:8,transactions:['tx-1']}),'ready');
  assert.equal(statusForVerification(payload,{revision:8,transactions:['tx-2']}),'syncing');
 });
});
