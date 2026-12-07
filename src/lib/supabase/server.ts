import 'server-only';
import {createServerClient} from '@supabase/ssr';
import {cookies} from 'next/headers';
import {getSupabaseConfig} from './config';
export async function createClient(){const config=getSupabaseConfig();if(!config)throw new Error('Configurazione Supabase assente');const jar=await cookies();return createServerClient(config.url,config.key,{cookies:{getAll(){return jar.getAll()},setAll(values){try{values.forEach(({name,value,options})=>jar.set(name,value,options))}catch{/* Server Components are read-only; middleware refreshes session cookies. */}}}})}
