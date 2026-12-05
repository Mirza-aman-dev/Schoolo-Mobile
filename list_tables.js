const { createClient } = require('@supabase/supabase-js');
const supabase = createClient(process.env.EXPO_PUBLIC_SUPABASE_URL, process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY);

async function check() {
  const { data, error } = await supabase.rpc('get_tables'); // Or maybe query information_schema
  // Wait, RPC might not exist. Let's just query a known table or just use raw fetch
}

check();
