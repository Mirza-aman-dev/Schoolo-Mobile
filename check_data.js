const { createClient } = require('@supabase/supabase-js');
const supabase = createClient(process.env.EXPO_PUBLIC_SUPABASE_URL, process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY);

async function check() {
  const { data: testAttempts, error: testErr } = await supabase.from('student_test_attempts').select('*, tests(test_name, subject, max_marks)');
  console.log("TEST ERR:", testErr);
  console.log("TEST ATTEMPTS COUNT:", testAttempts?.length);
  if(testAttempts?.length > 0) console.log("SAMPLE TEST:", JSON.stringify(testAttempts[0], null, 2));

  const { data: academics, error: acaErr } = await supabase.from('academic_records').select('*, teachers(full_name, subject)');
  console.log("ACA ERR:", acaErr);
  console.log("ACADEMICS COUNT:", academics?.length);
  if(academics?.length > 0) console.log("SAMPLE ACA:", JSON.stringify(academics[0], null, 2));
}

check();
