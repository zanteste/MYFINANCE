import {readFile} from 'node:fs/promises';
import {describe,it} from 'node:test';
import assert from 'node:assert/strict';
import type {SupabaseClient} from '@supabase/supabase-js';
import {FinanceSyncConflict,loadRemoteFinanceState,saveRemoteFinanceState} from '../finance-sync.ts';
import {initialData,parseFinanceData} from '../store.ts';

const migrationUrl=new URL('../../../supabase/migrations/202612070001_finance_state.sql',import.meta.url);
describe('archivio cloud e schema RLS',()=>{
 it('rifiuta backup incompleti e applica default alle versioni locali precedenti',()=>{
  assert.throws(()=>parseFinanceData({transactions:[]}),/mancano conti o movimenti/);
  const parsed=parseFinanceData({accounts:initialData.accounts,transactions:initialData.transactions});
  assert.deepEqual(parsed.recurringPayments,[]);assert.deepEqual(parsed.recurringOccurrences,[]);
  assert.equal(parsed.plans.length,initialData.plans.length);
 });
 it('usa il read-only per leggere e la sola RPC per salvare',async()=>{
  const calls:string[]=[];
  const mock={from:(table:string)=>{calls.push(`from:${table}`);return{select:()=>({maybeSingle:async()=>({data:{payload:initialData,revision:'4',updated_at:'2026-12-07T10:00:00Z'},error:null})})}},rpc:async(name:string,args:Record<string,unknown>)=>{calls.push(`rpc:${name}`);assert.equal(name,'save_finance_state');assert.equal(args.p_expected_revision,4);return{data:[{revision:'5',updated_at:'2026-12-07T10:01:00Z'}],error:null}}} as unknown as SupabaseClient;
  const snapshot=await loadRemoteFinanceState(mock);assert.equal(snapshot?.revision,4);assert.deepEqual(snapshot?.payload.accounts,initialData.accounts);
  assert.equal(await saveRemoteFinanceState(mock,4,initialData),5);
  assert.deepEqual(calls,['from:finance_state','rpc:save_finance_state']);
 });
 it('rifiuta revisioni pericolose e conflitti tra due dispositivi senza last-write-wins',async()=>{
  let revision=1,payload={...initialData,budget:100};
  const clientFor=(device:string)=>({rpc:async(_name:string,args:Record<string,unknown>)=>{
   const expected=args.p_expected_revision as number;
   if(expected!==revision)return{data:null,error:{code:'40001',message:'finance_state_conflict'}};
   payload={...args.p_payload as typeof initialData,budget:device==='A'?200:300};revision++;
   return{data:[{revision:String(revision),updated_at:'2026-12-07T10:01:00Z'}],error:null};
  }}) as unknown as SupabaseClient;
  assert.equal(await saveRemoteFinanceState(clientFor('A'),1,initialData),2);
  await assert.rejects(saveRemoteFinanceState(clientFor('B'),1,initialData),FinanceSyncConflict);
  assert.equal(payload.budget,200);assert.equal(revision,2);
  await assert.rejects(saveRemoteFinanceState(clientFor('A'),Number.MAX_SAFE_INTEGER+1,initialData),/Revisione/);
 });
 it('rifiuta JSON malformato, importi fuori intervallo e owner fornito dal client',()=>{
  const testAccount={id:"test-account",name:"Conto test",type:"Conto personale",openingBalance:0,balance:0,updatedAt:"2026-12-01"};
  const good=parseFinanceData({...initialData,accounts:[testAccount]});
  const tx={id:'tx-test',description:'Test',amount:12,date:'2026-12-01',type:'expense' as const,category:'Casa',account:good.accounts[0].id,note:'',shared:false,personalShare:12};
  assert.throws(()=>parseFinanceData({...good,owner_id:'other-user'}),/proprietario non ammesso/);
  assert.throws(()=>parseFinanceData({...good,accounts:[{...good.accounts[0],balance:NaN}]}),/balance/);
  assert.throws(()=>parseFinanceData({...good,transactions:[{...tx,amount:-1}]}),/amount/);
  assert.throws(()=>parseFinanceData({...good,transactions:[{...tx,date:'2026-02-30'}]}),/date/);
  assert.throws(()=>parseFinanceData({...good,recurringPayments:[{id:'p',description:'Test',expectedAmount:-10,frequency:'monthly',nextDue:'2026-12-10',accountId:good.accounts[0].id,category:'Casa',reminderDaysBefore:3,active:true}]}),/expectedAmount/);
  assert.throws(()=>parseFinanceData({...good,categoryBudgets:{Casa:-1}}),/categoryBudgets/);
 });
 it('esporta e ripristina lo stesso archivio senza perdere i default storici',()=>{
  const data=parseFinanceData({...initialData,accounts:[{id:'backup-account',name:'Conto backup',type:'Conto personale',openingBalance:0,balance:0,updatedAt:'2026-12-01'}],transactions:[{id:'backup-tx',description:'Test backup',amount:3.5,date:'2026-12-01',type:'expense',category:'Casa',account:'backup-account',note:'',shared:false,personalShare:3.5}]});
  const restored=parseFinanceData(JSON.parse(JSON.stringify(data)));
  assert.deepEqual(restored,data);assert.equal(restored.transactions[0].amount,3.5);
 });
 it('migrazione crea solo finance_state e nega scritture dirette',async()=>{
  const sql=await readFile(migrationUrl,'utf8');
  assert.match(sql,/create table public\.finance_state/);
  assert.doesNotMatch(sql,/create table(?: if not exists)? public\.(?!finance_state\b)/);
  assert.match(sql,/alter table public\.finance_state enable row level security/);
  assert.match(sql,/for select to authenticated[\s\S]*?auth\.uid\(\)[\s\S]*?user_id/);
  assert.match(sql,/revoke all on table public\.finance_state from public, anon, authenticated/);
  assert.match(sql,/grant select on table public\.finance_state to authenticated/);
  assert.doesNotMatch(sql,/grant[^;]+\b(insert|update|delete)\b[^;]+finance_state/i);
  assert.match(sql,/security definer[\s\S]*?set search_path = ''[\s\S]*?current_user_id uuid := auth\.uid\(\)/);
  assert.match(sql,/state\.user_id = current_user_id[\s\S]*?state\.revision = p_expected_revision/);
  assert.match(sql,/finance_state_conflict/);
  assert.match(sql,/grant execute on function public\.save_finance_state\(bigint, jsonb\) to authenticated/);
  assert.match(sql,/p_payload \?\| array\['user_id','owner_id','userId','ownerId'\]/);
  assert.match(sql,/negative transaction amounts|item->>'amount'\)::numeric < 0/);
  assert.match(sql,/delete_my_account\(p_confirmation text\)/);
  assert.match(sql,/auth_time < floor\(extract\(epoch from pg_catalog\.now\(\)\)\)::bigint - 300/);
  assert.doesNotMatch(sql,/on delete restrict/i);
 });
});
