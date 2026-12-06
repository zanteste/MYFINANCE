import {describe,it} from 'node:test';
import assert from 'node:assert/strict';
import {buildConfirmation,buildSkip,nextOccurrence,pendingRecurringNotifications,recurringState,type RecurringOccurrence,type RecurringPayment} from '../recurring.ts';

const payment=(changes:Partial<RecurringPayment>={}):RecurringPayment=>({id:'bill-1',description:'Utenze',expectedAmount:100,frequency:'monthly',nextDue:'2026-12-10',accountId:'main',category:'Bollette',reminderDaysBefore:5,active:true,...changes});
describe('pagamenti ricorrenti',()=>{
 it('calcola stati programmato, promemoria, da confermare, in ritardo e sospeso',()=>{
  assert.equal(recurringState(payment(), '2026-12-04'),'scheduled');
  assert.equal(recurringState(payment(), '2026-12-06'),'reminder');
  assert.equal(recurringState(payment(), '2026-12-10'),'due');
  assert.equal(recurringState(payment(), '2026-12-11'),'overdue');
  assert.equal(recurringState(payment({active:false}), '2026-12-11'),'suspended');
 });
 it('mantiene avvisi persistenti fino a conferma o salto',()=>{
  const p=payment();
  assert.equal(pendingRecurringNotifications([p],'2026-12-11')[0].state,'overdue');
  assert.equal(pendingRecurringNotifications([p],'2026-12-12')[0].dueDate,p.nextDue);
  assert.deepEqual(pendingRecurringNotifications([payment({active:false})],'2026-12-11'),[]);
 });
 it('genera cadenze settimanali, mensili, trimestrali e annuali senza sforare i mesi',()=>{
  assert.equal(nextOccurrence('2026-12-10','weekly'),'2026-12-17');
  assert.equal(nextOccurrence('2027-01-31','monthly'),'2027-02-28');
  assert.equal(nextOccurrence('2026-11-30','quarterly'),'2027-02-28');
  assert.equal(nextOccurrence('2024-02-29','annual'),'2025-02-28');
 });
 it('conferma l’importo effettivo, conserva il previsto e impedisce duplicati',()=>{
  const p=payment(),result=buildConfirmation(p,[],106.25,'2026-12-10','tx-1');
  assert.ok(result);
  assert.equal(result.transaction.amount,106.25);
  assert.equal(result.transaction.expectedAmount,100);
  assert.equal(result.occurrence.actualAmount,106.25);
  assert.equal(result.updatedPayment.nextDue,'2027-01-10');
  const occurrences:RecurringOccurrence[]=[result.occurrence];
  assert.equal(buildConfirmation(p,occurrences,100,'2026-12-10','tx-2'),undefined);
 });
 it('salta una ricorrenza senza generare un movimento e crea la prossima data',()=>{
  const result=buildSkip(payment(),[],'2026-12-10');
  assert.ok(result);
  assert.equal(result.occurrence.status,'skipped');
  assert.equal('transactionId' in result.occurrence,false);
  assert.equal(result.updatedPayment.nextDue,'2027-01-10');
  assert.equal(buildSkip(payment(),[result.occurrence],'2026-12-10'),undefined);
 });
});
