const { createClient } = require('@supabase/supabase-js');
const supabase = createClient(process.env.EXPO_PUBLIC_SUPABASE_URL, process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY);

async function check() {
  const { data: students } = await supabase.from('students').select('*').ilike('full_name', '%Rinu%');
  console.log("RINU:", students);
}

check();
