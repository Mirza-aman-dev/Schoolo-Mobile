const { createClient } = require('@supabase/supabase-js');
const supabase = createClient(process.env.EXPO_PUBLIC_SUPABASE_URL, process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY);

async function check() {
  const { data: aca } = await supabase.from('academic_records').select('*').limit(5);
  console.log("ACA:", aca);
  const { data: tests } = await supabase.from('student_test_attempts').select('*').limit(5);
  console.log("TESTS:", tests);
}

check();
