'use server';
import {redirect} from 'next/navigation';
import {createClient} from '@/lib/supabase/server';
import {getPublicSiteUrl} from '@/lib/supabase/config';

const emailFrom=(form:FormData)=>String(form.get('email')||'').trim().toLowerCase();
export async function signIn(form:FormData){const supabase=await createClient(),email=emailFrom(form),password=String(form.get('password')||'');const {error}=await supabase.auth.signInWithPassword({email,password});if(error)redirect('/login?error=credentials');redirect('/')}
export async function signUp(form:FormData){const supabase=await createClient(),email=emailFrom(form),password=String(form.get('password')||'');if(password.length<8)redirect('/login?error=password');const {error}=await supabase.auth.signUp({email,password,options:{emailRedirectTo:`${getPublicSiteUrl()}/auth/callback?next=/`}});if(error)redirect('/login?error=signup');redirect('/login?notice=check-email')}
export async function requestPasswordReset(form:FormData){const supabase=await createClient(),email=emailFrom(form);const {error}=await supabase.auth.resetPasswordForEmail(email,{redirectTo:`${getPublicSiteUrl()}/auth/callback?next=/reset-password`});if(error)redirect('/login?error=recovery');redirect('/login?notice=recovery-sent')}
export async function updatePassword(form:FormData){const supabase=await createClient(),password=String(form.get('password')||'');if(password.length<8)redirect('/reset-password?error=password');const {error}=await supabase.auth.updateUser({password});if(error)redirect('/reset-password?error=update');redirect('/')}
export async function signOut(){const supabase=await createClient();await supabase.auth.signOut();redirect('/login')}
export async function deleteAccount(){const supabase=await createClient();const {error}=await supabase.rpc('delete_my_account');if(error)return{ok:false};await supabase.auth.signOut();redirect('/login?notice=account-deleted')}
