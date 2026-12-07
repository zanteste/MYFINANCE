import {redirect} from 'next/navigation';
import FinanceApp from './finance-app';
import {isSupabaseConfigured} from '@/lib/supabase/config';
import {createClient} from '@/lib/supabase/server';

export default async function Page(){
 if(!isSupabaseConfigured())return <FinanceApp/>;
 const supabase=await createClient(),{data,error}=await supabase.auth.getClaims();
 if(error||!data?.claims)redirect('/login');
 return <FinanceApp userEmail={String(data.claims.email||'')}/>;
}
