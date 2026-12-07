import {redirect} from 'next/navigation';
import FinanceApp from './finance-app';
import {isSupabaseConfigured} from '@/lib/supabase/config';
import {createClient} from '@/lib/supabase/server';

export default async function Page(){
 if(!isSupabaseConfigured())return <FinanceApp/>;
 const supabase=await createClient(),{data,error}=await supabase.auth.getUser();
 if(error||!data.user)redirect('/login');
 return <FinanceApp userEmail={data.user.email||''} userId={data.user.id}/>;
}
