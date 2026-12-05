const { createClient } = require('@supabase/supabase-js');
const supabase = createClient(process.env.EXPO_PUBLIC_SUPABASE_URL, process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY);

async function check() {
  const { data: t } = await supabase.from('teachers').select('*').eq('id', '2ad8da54-1fdb-4481-b183-d47e8c167088');
  console.log("TEACHER:", t);
}

check();
