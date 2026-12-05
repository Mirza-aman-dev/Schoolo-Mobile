import { createClient } from '@supabase/supabase-js';
import dotenv from 'dotenv';
dotenv.config();
const supabase = createClient(process.env.EXPO_PUBLIC_SUPABASE_URL, process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY);

async function check() {
  const tables = ['syllabi', 'chapters', 'topics', 'lesson_plans', 'tests', 'test_questions', 'student_attempts'];
  for (const table of tables) {
    const { data, error } = await supabase.from(table).select('id').limit(1);
    console.log(`Table: ${table} - Exists: ${error ? false : true} ${error ? '(' + error.message + ')' : ''}`);
  }
}
check();
