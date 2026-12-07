import type {SupabaseClient} from '@supabase/supabase-js';
import {parseFinanceData,type FinanceData} from './store.ts';

export type RemoteFinanceState={payload:FinanceData;revision:number;updatedAt:string};
export class FinanceSyncConflict extends Error{constructor(){super('La copia cloud è stata aggiornata da un altro dispositivo. Ricarica i dati prima di continuare.');this.name='FinanceSyncConflict'}}
export async function loadRemoteFinanceState(client:SupabaseClient){const {data,error}=await client.from('finance_state').select('payload,revision,updated_at').maybeSingle();if(error)throw error;if(!data)return null;return{payload:parseFinanceData(data.payload),revision:Number(data.revision),updatedAt:String(data.updated_at)} satisfies RemoteFinanceState}
export async function saveRemoteFinanceState(client:SupabaseClient,revision:number,payload:FinanceData){const {data,error}=await client.rpc('save_finance_state',{p_expected_revision:revision,p_payload:payload});if(error){if(error.code==='40001'||error.message.includes('finance_state_conflict'))throw new FinanceSyncConflict();throw error}const result=Array.isArray(data)?data[0]:data;if(!result||typeof result.revision!=='number')throw new Error('Risposta cloud non valida');return Number(result.revision)}
