import test from 'node:test';
import assert from 'node:assert/strict';
import {calmIndex,forecast} from '../plan.ts';
import {initialData} from '../store.ts';

test('la previsione include una spesa annuale una sola volta',()=>{
 const data={...initialData,recurringPayments:[{id:'a',description:'Bollo',expectedAmount:300,frequency:'annual' as const,nextDue:'2027-03-10',accountId:'x',category:'Auto',reminderDaysBefore:3,active:true}]};
 const rows=forecast(data,new Date(2026,11,29,12),1000,0,0);
 assert.equal(rows.length,13);
 assert.equal(rows.reduce((s,r)=>s+r.bills,0),300);
 assert.equal(rows[12].balance,11700);
});
test('indice di tranquillità: estremi e dati mancanti',()=>{
 assert.equal(calmIndex(0,0,0,0),null);
 assert.equal(calmIndex(2000,1000,6000,0)?.score,100);
});
