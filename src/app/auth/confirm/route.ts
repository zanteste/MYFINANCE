import {NextResponse,type NextRequest} from 'next/server';
import type {EmailOtpType} from '@supabase/supabase-js';
import {createClient} from '@/lib/supabase/server';
import {isSupabaseConfigured} from '@/lib/supabase/config';
const allowedTypes:EmailOtpType[]=['signup','invite','magiclink','recovery','email_change'];
export async function GET(request:NextRequest){if(!isSupabaseConfigured())return NextResponse.redirect(new URL('/login?error=callback',request.url));const url=new URL(request.url),tokenHash=url.searchParams.get('token_hash'),type=url.searchParams.get('type') as EmailOtpType,rawNext=url.searchParams.get('next')||'/',next=rawNext.startsWith('/')&&!rawNext.startsWith('//')?rawNext:'/';if(tokenHash&&allowedTypes.includes(type)){const supabase=await createClient(),{error}=await supabase.auth.verifyOtp({token_hash:tokenHash,type});if(!error)return NextResponse.redirect(new URL(next,request.url))}return NextResponse.redirect(new URL('/login?error=callback',request.url))}
