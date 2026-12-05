import { createClient } from '@supabase/supabase-js';
import dotenv from 'dotenv';
dotenv.config();
const supabase = createClient(process.env.EXPO_PUBLIC_SUPABASE_URL, process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY);

async function check() {
  const { data, error } = await supabase.from('academic_records').select('*');
  console.log('academic_records:', data);
  if (data && data.length > 0) {
    const ids = data.map(d => d.id);
    const { error: delErr } = await supabase.from('academic_records').delete().in('id', ids);
    console.log('deleted all records', delErr ? delErr : 'success');
  }
}
check();
