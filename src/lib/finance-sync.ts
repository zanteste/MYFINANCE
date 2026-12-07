import type {SupabaseClient} from '@supabase/supabase-js';
import {parseFinanceData,type FinanceData} from './store.ts';

export type RemoteFinanceState={payload:FinanceData;revision:number;updatedAt:string};
export class FinanceSyncConflict extends Error{
 constructor(){super('La copia cloud è stata aggiornata da un altro dispositivo. Ricarica i dati prima di continuare.');this.name='FinanceSyncConflict'}
}
function parseRevision(value:unknown){
 const revision=typeof value==='string'&&/^\d+$/.test(value)?Number(value):value;
 if(typeof revision!=='number'||!Number.isSafeInteger(revision)||revision<0)throw new Error('Revisione cloud non valida');
 return revision;
}
export async function loadRemoteFinanceState(client:SupabaseClient){
 const {data,error}=await client.from('finance_state').select('payload,revision,updated_at').maybeSingle();
 if(error)throw error;
 if(!data)return null;
 const revision=parseRevision(data.revision);
 if(revision<1)throw new Error('Revisione cloud non valida');
 return{payload:parseFinanceData(data.payload),revision,updatedAt:String(data.updated_at)} satisfies RemoteFinanceState;
}
export async function saveRemoteFinanceState(client:SupabaseClient,revision:number,payload:FinanceData){
 if(!Number.isSafeInteger(revision)||revision<0)throw new Error('Revisione di salvataggio non valida');
 const {data,error}=await client.rpc('save_finance_state',{p_expected_revision:revision,p_payload:payload});
 if(error){if(error.code==='40001'||error.message.includes('finance_state_conflict'))throw new FinanceSyncConflict();throw error}
 const result=Array.isArray(data)?data[0]:data;
 if(!result||typeof result!=='object'||!('revision' in result))throw new Error('Risposta cloud non valida');
 const next=parseRevision(result.revision);
 if(next!==revision+1)throw new Error('La revisione cloud restituita non è quella attesa');
 return next;
}
