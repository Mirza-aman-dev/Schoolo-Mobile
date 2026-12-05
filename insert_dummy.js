const { createClient } = require('@supabase/supabase-js');
const supabase = createClient(process.env.EXPO_PUBLIC_SUPABASE_URL, process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY);

async function insert() {
  const student_id = 'a24b7d27-50b3-4a9e-bc0c-7f141b7504c1';
  const school_id = 'SL75324';

  // 1. Insert a teacher for Chemistry (if doesn't exist, we will just use a fake teacher or create one)
  const { data: newTeacher } = await supabase.from('teachers').insert({
    school_id,
    full_name: 'Walter White',
    employee_id: 'EMP-CHEM1',
    subject: 'Chemistry',
    email: 'walter@chemistry.com',
    status: 'Active',
    access_password: 'pwd'
  }).select();
  const teacher_id = newTeacher[0].id;

  // 2. Insert academic record
  await supabase.from('academic_records').insert({
    school_id,
    student_id,
    teacher_id,
    assessment_type: 'Class Test',
    title: 'Organic Chemistry Basics',
    score_obtained: 42,
    total_score: 50,
    remarks: 'Good understanding of carbon bonds.'
  });

  // 3. Insert a test in the tests table
  const { data: test } = await supabase.from('tests').insert({
    school_id,
    test_name: 'Acids and Bases Quiz',
    subject: 'Chemistry',
    max_marks: 20
  }).select();
  const test_id = test[0].id;

  // 4. Insert a student_test_attempt
  await supabase.from('student_test_attempts').insert({
    school_id,
    student_id,
    test_id,
    total_marks: 18,
    ai_remedial_data: JSON.stringify([
      {
        question_content: 'What is the pH of pure water?',
        student_response: '6.5',
        feedback: 'Pure water has a neutral pH of exactly 7.0 at 25°C.'
      }
    ])
  });

  console.log("Dummy data inserted successfully for Chemistry!");
}

insert();
