import {createClient} from '@supabase/supabase-js';
const url=process.env.NEXT_PUBLIC_SUPABASE_URL;
const key=process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
// null means the app uses local browser storage; only the publishable anon key belongs here.
export const supabase=url&&key?createClient(url,key):null;
