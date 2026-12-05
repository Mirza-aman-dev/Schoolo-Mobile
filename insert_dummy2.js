const { createClient } = require('@supabase/supabase-js');
const supabase = createClient(process.env.EXPO_PUBLIC_SUPABASE_URL, process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY);

async function insert() {
  const student_id = 'a24b7d27-50b3-4a9e-bc0c-7f141b7504c1';
  const school_id = 'SL75324';

  const { data: newTeacher, error: tErr } = await supabase.from('teachers').insert({
    school_id,
    full_name: 'Walter White',
    employee_id: 'EMP-CHEM1',
    subject: 'Chemistry',
    email: 'walter@chemistry.com',
    status: 'Active',
    access_password: 'pwd'
  }).select();

  let teacher_id;
  if(newTeacher && newTeacher.length > 0) {
      teacher_id = newTeacher[0].id;
  } else {
      console.log("Teacher err:", tErr);
      const { data: existing } = await supabase.from('teachers').select('*').limit(1);
      teacher_id = existing[0].id;
  }

  const {error} = await supabase.from('academic_records').insert({
    school_id,
    student_id,
    teacher_id,
    assessment_type: 'Class Test',
    title: 'Organic Chemistry Basics',
    score_obtained: 42,
    total_score: 50,
    remarks: 'Good understanding of carbon bonds.'
  });
  console.log("Record err:", error);

  console.log("Dummy data inserted successfully for Chemistry!");
}

insert();
