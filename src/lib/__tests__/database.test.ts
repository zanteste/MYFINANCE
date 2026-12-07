import {readFile} from 'node:fs/promises';
import {describe,it} from 'node:test';
import assert from 'node:assert/strict';
import type {SupabaseClient} from '@supabase/supabase-js';
import {FinanceSyncConflict,loadRemoteFinanceState,saveRemoteFinanceState} from '../finance-sync.ts';
import {initialData,parseFinanceData} from '../store.ts';

const migrationUrl=new URL('../../../supabase/migrations/202612070001_cloud_sync_and_recurring.sql',import.meta.url);
describe('repository cloud e schema RLS',()=>{
 it('rifiuta payload JSON incompleti e applica i default alle versioni locali precedenti',()=>{
  assert.throws(()=>parseFinanceData({transactions:[]}),/mancano conti o movimenti/);
  const parsed=parseFinanceData({accounts:initialData.accounts,transactions:initialData.transactions});
  assert.deepEqual(parsed.recurringPayments,[]);assert.deepEqual(parsed.recurringOccurrences,[]);
 });
 it('espone solo il payload della sessione e usa revisioni ottimistiche',async()=>{
  const mock={from:()=>({select:()=>({maybeSingle:async()=>({data:{payload:initialData,revision:4,updated_at:'2026-12-07T10:00:00Z'},error:null})})}),rpc:async(name:string,args:Record<string,unknown>)=>{assert.equal(name,'save_finance_state');assert.equal(args.p_expected_revision,4);return{data:[{revision:5,updated_at:'2026-12-07T10:01:00Z'}],error:null}}} as unknown as SupabaseClient;
  const snapshot=await loadRemoteFinanceState(mock);assert.equal(snapshot?.revision,4);assert.deepEqual(snapshot?.payload.accounts,initialData.accounts);assert.equal(await saveRemoteFinanceState(mock,4,initialData),5);
 });
 it('converte i conflitti di revisione in un esito esplicito, non sovrascrive',async()=>{
  const mock={rpc:async()=>({data:null,error:{code:'40001',message:'finance_state_conflict'}})} as unknown as SupabaseClient;
  await assert.rejects(saveRemoteFinanceState(mock,2,initialData),FinanceSyncConflict);
 });
 it('dichiara RLS e vincoli owner per ogni tabella personale e la RPC di sync',async()=>{
  const sql=await readFile(migrationUrl,'utf8');
  for(const table of ['finance_state','recurring_payments','recurring_occurrences'])assert.match(sql,new RegExp(`alter table public\\.${table} enable row level security`));
  assert.match(sql,/using \(\(select auth\.uid\(\)\) = user_id\)/);
  assert.match(sql,/with check \(\(select auth\.uid\(\)\) = user_id\)/);
  assert.match(sql,/references auth\.users\(id\) on delete cascade/);
  assert.match(sql,/grant execute on function public\.save_finance_state\(bigint,jsonb\) to authenticated/);
  assert.match(sql,/finance_state_conflict/);
  assert.match(sql,/cross_user_account_reference/);
  assert.match(sql,/create or replace function public\.delete_my_account\(\)[\s\S]*?security definer[\s\S]*?delete from auth\.users where id = current_user_id/);
  assert.match(sql,/grant execute on function public\.delete_my_account\(\) to authenticated/);
 });
});
