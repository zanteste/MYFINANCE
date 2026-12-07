import {NextResponse,type NextRequest} from 'next/server';
import {createClient} from '@/lib/supabase/server';
import {isSupabaseConfigured} from '@/lib/supabase/config';
export async function GET(request:NextRequest){if(!isSupabaseConfigured())return NextResponse.redirect(new URL('/login?error=callback',request.url));const url=new URL(request.url),code=url.searchParams.get('code'),rawNext=url.searchParams.get('next')||'/',next=rawNext.startsWith('/')&&!rawNext.startsWith('//')?rawNext:'/';if(code){const supabase=await createClient(),{error}=await supabase.auth.exchangeCodeForSession(code);if(!error)return NextResponse.redirect(new URL(next,request.url))}return NextResponse.redirect(new URL('/login?error=callback',request.url))}
