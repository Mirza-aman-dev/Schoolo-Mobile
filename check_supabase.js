const { createClient } = require('@supabase/supabase-js');
const supabase = createClient(process.env.EXPO_PUBLIC_SUPABASE_URL, process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY);

async function check() {
  const { data: testAttempts } = await supabase.from('student_test_attempts').select('*, tests(*)').limit(5);
  console.log("TEST ATTEMPTS:", JSON.stringify(testAttempts, null, 2));

  const { data: academics } = await supabase.from('academic_records').select('*, teachers(*)').limit(5);
  console.log("ACADEMICS:", JSON.stringify(academics, null, 2));
}

check();
