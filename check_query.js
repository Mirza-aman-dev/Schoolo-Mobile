const { createClient } = require('@supabase/supabase-js');
const supabase = createClient(process.env.EXPO_PUBLIC_SUPABASE_URL, process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY);

async function check() {
  const student_id = 'a24b7d27-50b3-4a9e-bc0c-7f141b7504c1';
  const acaRes = await supabase.from('academic_records').select('*, teachers(full_name, subject)').eq('student_id', student_id).order('created_at', { ascending: false });
  console.log("ACA RES:", JSON.stringify(acaRes, null, 2));
}

check();
