'use server';
import {redirect} from 'next/navigation';
import {createClient} from '@/lib/supabase/server';
import {getPublicSiteUrl} from '@/lib/supabase/config';

const emailFrom=(form:FormData)=>String(form.get('email')||'').trim().toLowerCase();
export async function signIn(form:FormData){const supabase=await createClient(),email=emailFrom(form),password=String(form.get('password')||'');const {error}=await supabase.auth.signInWithPassword({email,password});if(error)redirect('/login?error=credentials');redirect('/')}
export async function signUp(form:FormData){const supabase=await createClient(),email=emailFrom(form),password=String(form.get('password')||'');if(password.length<8)redirect('/login?error=password');const {error}=await supabase.auth.signUp({email,password,options:{emailRedirectTo:`${getPublicSiteUrl()}/auth/callback?next=/`}});if(error)redirect('/login?error=signup');redirect('/login?notice=check-email')}
export async function requestPasswordReset(form:FormData){const supabase=await createClient(),email=emailFrom(form);const {error}=await supabase.auth.resetPasswordForEmail(email,{redirectTo:`${getPublicSiteUrl()}/auth/callback?next=/reset-password`});if(error)redirect('/login?error=recovery');redirect('/login?notice=recovery-sent')}
export async function updatePassword(form:FormData){const supabase=await createClient(),password=String(form.get('password')||'');if(password.length<8)redirect('/reset-password?error=password');const {error}=await supabase.auth.updateUser({password});if(error)redirect('/reset-password?error=update');redirect('/')}
export async function signOut(){const supabase=await createClient();await supabase.auth.signOut({scope:'local'});redirect('/login')}
export async function deleteAccount(form:FormData){
 const confirmation=String(form.get('confirmation')||''),password=String(form.get('password')||'');
 if(confirmation!=='ELIMINA MYFINANCE'||!password)return{ok:false,reason:'confirmation'};
 const supabase=await createClient(),{data:before,error:identityError}=await supabase.auth.getUser();
 if(identityError||!before.user?.email)return{ok:false,reason:'session'};
 const {data:reauth,error:reauthError}=await supabase.auth.signInWithPassword({email:before.user.email,password});
 if(reauthError||reauth.user?.id!==before.user.id)return{ok:false,reason:'reauth'};
 const {error}=await supabase.rpc('delete_my_account',{p_confirmation:confirmation});
 if(error)return{ok:false,reason:'delete'};
 await supabase.auth.signOut({scope:'local'});
 redirect('/login?notice=account-deleted');
}
