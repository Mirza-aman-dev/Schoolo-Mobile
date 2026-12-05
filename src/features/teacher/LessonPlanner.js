import React, { useState, useEffect } from 'react';
import { 
  View, Text, StyleSheet, ScrollView, TouchableOpacity, 
  ActivityIndicator, TextInput, Alert, KeyboardAvoidingView, Platform
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Feather, MaterialIcons, Ionicons } from '@expo/vector-icons';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { supabase } from '../../lib/supabase';
import Animated, { FadeInDown, FadeIn } from 'react-native-reanimated';

const GROQ_API_KEY = (process.env.EXPO_PUBLIC_GROQ_API_KEY || '');
const GROQ_URL = "https://api.groq.com/openai/v1/chat/completions";

const theme = {
  background: '#131313',
  primary: '#8b5cf6', 
  primaryContainer: 'rgba(139, 92, 246, 0.1)',
  surface: '#1c1b1b',
  onSurface: '#e5e2e1',
  onSurfaceVariant: '#a1a1aa',
  error: '#fb7185', 
  blue: '#38bdf8',
  emerald: '#10b981',
  cyan: '#06b6d4',
  border: 'rgba(255,255,255,0.05)'
};

const STATUS_ORDER = [
  'Draft', 'AI Generated', 'Teacher Edited', 'Submitted', 
  'Approved', 'Scheduled', 'In Progress', 'Completed', 
  'Reflection Added', 'Archived'
];

export default function LessonPlanner() {
  const insets = useSafeAreaInsets();
  
  const [currentUser, setCurrentUser] = useState(null);
  const [isLoading, setIsLoading] = useState(true);
  
  // Syllabus Hierarchy State
  const [classes, setClasses] = useState([]);
  const [selectedClass, setSelectedClass] = useState(null);
  const [subjects, setSubjects] = useState([]);
  const [selectedSubject, setSelectedSubject] = useState(null);
  const [chapters, setChapters] = useState([]);
  const [selectedChapter, setSelectedChapter] = useState(null);
  const [topics, setTopics] = useState([]);
  const [selectedTopic, setSelectedTopic] = useState(null);

  // Normalized Lesson Plan State
  const [activePlan, setActivePlan] = useState(null);
  const [activeResources, setActiveResources] = useState({});
  const [activeAssessments, setActiveAssessments] = useState({});
  const [activeHomework, setActiveHomework] = useState({});
  const [activeReflections, setActiveReflections] = useState({});

  const [students, setStudents] = useState([]);
  const [isGeneratingAI, setIsGeneratingAI] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [isReflectionMode, setIsReflectionMode] = useState(false);

  useEffect(() => {
    const init = async () => {
      const stored = await AsyncStorage.getItem('currentUser');
      if (stored) {
        const user = JSON.parse(stored);
        setCurrentUser(user);
        fetchBaseData(user);
      }
    };
    init();
  }, []);

  const fetchBaseData = async (user) => {
    setIsLoading(true);
    const { data: assignments } = await supabase
      .from('class_subjects')
      .select('id, subject_name, classes(id, class_name)')
      .eq('subject_teacher_id', user.id);

    if (assignments && assignments.length > 0) {
      const uniqueClasses = [];
      const classMap = new Map();
      assignments.forEach(a => {
        if (a.classes && !classMap.has(a.classes.id)) {
          classMap.set(a.classes.id, true);
          uniqueClasses.push({ id: a.classes.id, class_name: a.classes.class_name, assignments: [] });
        }
        const cls = uniqueClasses.find(c => c.id === a.classes.id);
        if (cls) cls.assignments.push(a);
      });
      
      uniqueClasses.sort((a, b) => a.class_name.localeCompare(b.class_name));
      setClasses(uniqueClasses);
      if (uniqueClasses.length > 0) handleSelectClass(uniqueClasses[0]);
    }
    setIsLoading(false);
  };

  const handleSelectClass = async (cls) => {
    setSelectedClass(cls);
    const subs = cls.assignments.map(a => a.subject_name);
    const uniqueSubs = [...new Set(subs)];
    setSubjects(uniqueSubs);
    setSelectedSubject(null);
    setChapters([]);
    setSelectedChapter(null);
    setTopics([]);
    setSelectedTopic(null);
    setActivePlan(null);
    
    // Fetch students for this class
    const { data: stds } = await supabase.from('students').select('id, full_name, roll_number').eq('class_id', cls.id).order('roll_number');
    setStudents(stds || []);
  };

  const handleSelectSubject = async (sub) => {
    setSelectedSubject(sub);
    setSelectedChapter(null);
    setTopics([]);
    setSelectedTopic(null);
    setActivePlan(null);
    
    const gradeMatch = selectedClass.class_name.match(/^\d+/);
    const genericGrade = gradeMatch ? `Grade ${gradeMatch[0]}` : selectedClass.class_name;
    
    const { data: syllabi } = await supabase.from('syllabi')
      .select('id')
      .eq('school_id', currentUser.school_id)
      .in('class_name', [selectedClass.class_name, genericGrade])
      .eq('subject_name', sub)
      .limit(1);
      
    if (syllabi && syllabi.length > 0) {
      const { data: chaps } = await supabase.from('chapters')
        .select('*')
        .eq('syllabus_id', syllabi[0].id)
        .order('chapter_number', { ascending: true });
      setChapters(chaps || []);
    } else {
      setChapters([]);
    }
  };

  const handleSelectChapter = async (chap) => {
    setSelectedChapter(chap);
    setSelectedTopic(null);
    setActivePlan(null);
    
    const { data: tops } = await supabase.from('topics')
      .select('*')
      .eq('chapter_id', chap.id)
      .order('topic_number', { ascending: true });
    setTopics(tops || []);
  };

  const handleSelectTopic = async (topic) => {
    setSelectedTopic(topic);
    setIsReflectionMode(false);
    
    // Initialize editable outcomes from the topic data
    let outcomesText = '';
    try {
      let outcomes = topic.official_learning_outcomes;
      if (typeof outcomes === 'string') {
        try { outcomes = JSON.parse(outcomes); } catch(e) {
          if (outcomes.startsWith('{') && outcomes.endsWith('}')) {
            outcomes = outcomes.slice(1, -1).split(',').map(s => s.replace(/^"|"$/g, '').trim()).filter(Boolean);
          }
        }
      }
      if (Array.isArray(outcomes)) outcomesText = outcomes.join('\n');
      else if (typeof outcomes === 'string') outcomesText = outcomes;
    } catch(e) {}
    setEditableOutcomes(outcomesText);
    
    // Fetch normalized lesson plan data
    const { data: plan } = await supabase.from('lesson_plans')
      .select('*')
      .eq('topic_id', topic.id)
      .eq('teacher_id', currentUser.id)
      .maybeSingle();
      
    if (plan) {
      setActivePlan(plan);
      
      const { data: res } = await supabase.from('lesson_plan_resources').select('*').eq('lesson_plan_id', plan.id).maybeSingle();
      const { data: asm } = await supabase.from('lesson_plan_assessments').select('*').eq('lesson_plan_id', plan.id).maybeSingle();
      const { data: hw } = await supabase.from('lesson_plan_homework').select('*').eq('lesson_plan_id', plan.id).maybeSingle();
      const { data: ref } = await supabase.from('lesson_plan_reflections').select('*').eq('lesson_plan_id', plan.id).maybeSingle();
      
      setActiveResources(res || {});
      setActiveAssessments(asm || {});
      setActiveHomework(hw || {});
      setActiveReflections(ref || {});
    } else {
      setActivePlan({
        topic_id: topic.id,
        school_id: currentUser.school_id,
        teacher_id: currentUser.id,
        class_name: selectedClass.class_name,
        subject_name: selectedSubject,
        status: 'Draft',
        custom_learning_outcomes: ''
      });
      setActiveResources({});
      setActiveAssessments({});
      setActiveHomework({});
      setActiveReflections({});
    }
  };

  const [editableOutcomes, setEditableOutcomes] = useState('');

  const getOfficialOutcomes = () => {
    try {
      let outcomes = selectedTopic?.official_learning_outcomes;
      if (!outcomes) return "No official outcomes set by curriculum.";
      
      // Handle string (could be JSON array string or Postgres text array)
      if (typeof outcomes === 'string') {
        // Try parsing as JSON array
        try {
          outcomes = JSON.parse(outcomes);
        } catch (e) {
          // Postgres text array format: {"item1","item2"}
          if (outcomes.startsWith('{') && outcomes.endsWith('}')) {
            outcomes = outcomes.slice(1, -1).split(',').map(s => s.replace(/^"|"$/g, '').trim()).filter(Boolean);
          } else {
            return outcomes || "No official outcomes set by curriculum.";
          }
        }
      }
      
      if (Array.isArray(outcomes) && outcomes.length > 0) {
        return outcomes.join('\n• ');
      }
    } catch (e) {
      console.error("Error parsing outcomes:", e);
    }
    return "No official outcomes set by curriculum.";
  };

  const generateAIPlan = async () => {
    setIsGeneratingAI(true);
    try {
      const official = editableOutcomes || getOfficialOutcomes();
      const prompt = `You are an expert ${selectedSubject} teacher for ${selectedClass.class_name}. 
      Create a professional lesson plan for the topic "${selectedTopic.topic_name}".
      The curriculum mandates these official outcomes:
      • ${official}
      
      Return the response STRICTLY as a JSON object with NO markdown, containing these keys:
      {
        "teaching_resources": "Required tech/materials",
        "teacher_preparation": "What to do before class",
        "methodology": "Pedagogical strategy",
        "introduction_activity": "5 min hook",
        "teacher_activity": "Direct instruction details",
        "student_activity": "Hands-on work",
        "critical_thinking_questions": "2-3 deep questions",
        "assessment_strategy": "How to check understanding",
        "exit_ticket": "End of class check",
        "differentiated_instruction": "Support for slow/advanced learners",
        "homework_text": "Assignment",
        "extension_activity": "Extra activity"
      }`;

      const res = await fetch(GROQ_URL, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "Authorization": `Bearer ${GROQ_API_KEY}`
        },
        body: JSON.stringify({
          model: "llama-3.3-70b-versatile",
          messages: [{ role: "user", content: prompt }],
          temperature: 0.3,
          response_format: { type: "json_object" }
        })
      });

      const jsonRes = await res.json();
      const content = JSON.parse(jsonRes.choices[0].message.content);
      
      setActiveResources({
        teaching_resources: content.teaching_resources,
        teacher_preparation: content.teacher_preparation,
        methodology: content.methodology,
        introduction_activity: content.introduction_activity,
        teacher_activity: content.teacher_activity,
        student_activity: content.student_activity
      });
      setActiveAssessments({
        critical_thinking_questions: content.critical_thinking_questions,
        assessment_strategy: content.assessment_strategy,
        exit_ticket: content.exit_ticket,
        differentiated_instruction: content.differentiated_instruction
      });
      setActiveHomework({
        homework_text: content.homework_text,
        extension_activity: content.extension_activity
      });
      
      setActivePlan(prev => ({ ...prev, status: 'AI Generated' }));
      
    } catch (error) {
      Alert.alert("AI Error", "Failed to generate lesson plan.");
    }
    setIsGeneratingAI(false);
  };

  const handleTextChange = () => {
    if (['AI Generated', 'Draft', 'Rejected'].includes(activePlan?.status)) {
      setActivePlan(prev => ({ ...prev, status: 'Teacher Edited' }));
    }
  };

  const saveNormalizedData = async (planId) => {
    // Upsert logic helper
    const upsertTable = async (table, dataObj) => {
      const { data: existing } = await supabase.from(table).select('id').eq('lesson_plan_id', planId).maybeSingle();
      if (existing) {
        await supabase.from(table).update(dataObj).eq('id', existing.id);
      } else {
        await supabase.from(table).insert([{ ...dataObj, lesson_plan_id: planId }]);
      }
    };
    
    await upsertTable('lesson_plan_resources', activeResources);
    await upsertTable('lesson_plan_assessments', activeAssessments);
    await upsertTable('lesson_plan_homework', activeHomework);
  };

  const handleSave = async (newStatus = null) => {
    setIsSaving(true);
    
    let currentStatus = newStatus || activePlan.status;
    const planPayload = { 
      topic_id: activePlan.topic_id,
      school_id: activePlan.school_id,
      teacher_id: activePlan.teacher_id,
      class_name: activePlan.class_name,
      subject_name: activePlan.subject_name,
      custom_learning_outcomes: activePlan.custom_learning_outcomes,
      status: currentStatus
    };
    
    let planId = activePlan.id;
    if (planId) {
      const { data } = await supabase.from('lesson_plans').update(planPayload).eq('id', planId).select();
      if (data) setActivePlan(data[0]);
    } else {
      const { data } = await supabase.from('lesson_plans').insert([planPayload]).select();
      if (data) {
        planId = data[0].id;
        setActivePlan(data[0]);
      }
    }
    
    if (planId) {
      await saveNormalizedData(planId);
      if (newStatus === 'Submitted') {
        Alert.alert("Submitted", "Lesson plan submitted for HOD approval.");
      }
    }
    setIsSaving(false);
  };

  const handleSaveReflection = async () => {
    setIsSaving(true);
    
    // Upsert reflection
    const refPayload = { ...activeReflections, lesson_plan_id: activePlan.id };
    const { data: existing } = await supabase.from('lesson_plan_reflections').select('id').eq('lesson_plan_id', activePlan.id).maybeSingle();
    if (existing) {
      await supabase.from('lesson_plan_reflections').update(refPayload).eq('id', existing.id);
    } else {
      await supabase.from('lesson_plan_reflections').insert([refPayload]);
    }

    // Update parent status
    const { data } = await supabase.from('lesson_plans').update({ status: 'Reflection Added' }).eq('id', activePlan.id).select();
    if (data) setActivePlan(data[0]);
    
    await supabase.from('topics').update({ is_completed: true }).eq('id', selectedTopic.id);
    handleSelectChapter(selectedChapter); // Refresh dot
    
    setIsReflectionMode(false);
    setIsSaving(false);
    Alert.alert("Completed", "Reflection saved successfully.");
  };

  const toggleStudent = (studentName) => {
    let current = activeReflections.students_struggled ? activeReflections.students_struggled.split(', ').filter(Boolean) : [];
    if (current.includes(studentName)) {
      current = current.filter(n => n !== studentName);
    } else {
      current.push(studentName);
    }
    setActiveReflections({...activeReflections, students_struggled: current.join(', ')});
    handleTextChange();
  };

  const renderField = (label, value, onChange, multiline = true, forceEditable = false) => {
    const isReadOnly = !forceEditable && activePlan && !['Draft', 'AI Generated', 'Teacher Edited', 'Rejected'].includes(activePlan.status);
    return (
      <View style={[styles.fieldContainer, isReadOnly && { opacity: 0.7 }]}>
        <Text style={styles.fieldLabel}>{label}</Text>
        <TextInput
          style={[styles.input, multiline && styles.textArea, isReadOnly && { backgroundColor: 'transparent' }]}
          multiline={multiline}
          value={value ? String(value) : ''}
          onChangeText={(txt) => { onChange(txt); handleTextChange(); }}
          placeholder={`Enter ${label.toLowerCase()}...`}
          placeholderTextColor="#555"
          editable={!isReadOnly}
        />
      </View>
    );
  };

  if (isLoading) return <ActivityIndicator size="large" color={theme.primary} style={{flex:1, backgroundColor: theme.background}} />;

  return (
    <View style={[styles.container, { paddingTop: Math.max(insets.top, 16) + 70 }]}>
      <View style={styles.header}>
        <Text style={styles.headerTitle}>Enterprise Lesson Planner</Text>
        <Text style={styles.headerSubtitle}>Syllabus-driven Pedagogical Engine</Text>
      </View>

      <View style={styles.browserContainer}>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chipScroll}>
          {classes.map(c => (
            <TouchableOpacity key={c.id} style={[styles.chip, selectedClass?.id === c.id && styles.chipActive]} onPress={() => handleSelectClass(c)}>
              <Text style={[styles.chipText, selectedClass?.id === c.id && styles.chipTextActive]}>{c.class_name}</Text>
            </TouchableOpacity>
          ))}
        </ScrollView>
        {selectedClass && (
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chipScroll}>
            {subjects.map(s => (
              <TouchableOpacity key={s} style={[styles.chip, selectedSubject === s && styles.chipActive, { borderColor: theme.blue }]} onPress={() => handleSelectSubject(s)}>
                <Text style={[styles.chipText, selectedSubject === s && styles.chipTextActive]}>{s}</Text>
              </TouchableOpacity>
            ))}
          </ScrollView>
        )}
        {selectedSubject && (
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chipScroll}>
            {chapters.map(ch => (
              <TouchableOpacity key={ch.id} style={[styles.chip, selectedChapter?.id === ch.id && styles.chipActive, { borderColor: theme.emerald }]} onPress={() => handleSelectChapter(ch)}>
                <Text style={[styles.chipText, selectedChapter?.id === ch.id && styles.chipTextActive]}>Ch {ch.chapter_number}: {ch.chapter_name}</Text>
              </TouchableOpacity>
            ))}
          </ScrollView>
        )}
      </View>

      <ScrollView style={styles.contentArea} contentContainerStyle={{ padding: 16, paddingBottom: 100 }}>
        {selectedChapter && !selectedTopic && (
          <Animated.View entering={FadeInDown}>
            <Text style={styles.sectionTitle}>Select Topic to Teach</Text>
            {topics.map(t => (
              <TouchableOpacity key={t.id} style={styles.topicCard} onPress={() => handleSelectTopic(t)}>
                <View style={[styles.statusDot, t.is_completed ? {backgroundColor: theme.emerald} : {}]} />
                <View style={{ flex: 1 }}>
                  <Text style={styles.topicNumber}>Topic {t.topic_number}</Text>
                  <Text style={styles.topicName}>{t.topic_name}</Text>
                </View>
                <MaterialIcons name="chevron-right" size={24} color={theme.onSurfaceVariant} />
              </TouchableOpacity>
            ))}
          </Animated.View>
        )}

        {selectedTopic && activePlan && (
          <Animated.View entering={FadeIn}>
            <View style={styles.workspaceHeader}>
              <View style={{flex: 1}}>
                <Text style={styles.workspaceTitle}>{selectedTopic.topic_name}</Text>
                <Text style={styles.workspaceSubtitle}>Ch {selectedChapter.chapter_number} • {selectedSubject}</Text>
              </View>
              <View style={[
                styles.statusBadge, 
                ['Approved','Completed','Reflection Added'].includes(activePlan.status) ? {backgroundColor: 'rgba(16, 185, 129, 0.1)', borderColor: 'rgba(16, 185, 129, 0.3)'} : 
                activePlan.status === 'Submitted' ? {backgroundColor: 'rgba(14, 165, 233, 0.1)', borderColor: 'rgba(14, 165, 233, 0.3)'} :
                activePlan.status === 'Rejected' ? {backgroundColor: 'rgba(244, 63, 94, 0.1)', borderColor: 'rgba(244, 63, 94, 0.3)'} : {}
              ]}>
                <Text style={[
                  styles.statusText,
                  ['Approved','Completed','Reflection Added'].includes(activePlan.status) ? {color: '#34d399'} : 
                  activePlan.status === 'Submitted' ? {color: '#38bdf8'} :
                  activePlan.status === 'Rejected' ? {color: '#fb7185'} : {}
                ]}>{activePlan.status}</Text>
              </View>
            </View>

            {isReflectionMode ? (
              <View style={styles.formContainer}>
                <Text style={styles.sectionTitle}>Post-Class Reflection</Text>
                {renderField("Time Taken (mins)", activeReflections.time_taken_mins, (v) => setActiveReflections({...activeReflections, time_taken_mins: v}), false, true)}
                {renderField("Were Objectives Achieved? (Yes/No)", activeReflections.objectives_achieved, (v) => setActiveReflections({...activeReflections, objectives_achieved: v}), false, true)}
                
                <View style={styles.fieldContainer}>
                  <Text style={styles.fieldLabel}>Students Who Struggled</Text>
                  <View style={{flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 8}}>
                    {students.length === 0 ? (
                      <Text style={{color: theme.onSurfaceVariant, fontSize: 13}}>No students mapped to this class.</Text>
                    ) : (
                      students.map(std => {
                        const isSelected = activeReflections.students_struggled?.includes(std.full_name);
                        return (
                          <TouchableOpacity 
                            key={std.id}
                            onPress={() => toggleStudent(std.full_name)}
                            style={[
                              styles.studentChip, 
                              isSelected ? styles.studentChipActive : null
                            ]}
                          >
                            <View style={[styles.studentAvatar, isSelected ? {backgroundColor: '#fff'} : null]}>
                              <Text style={[styles.studentAvatarText, isSelected ? {color: theme.primary} : null]}>{std.full_name.charAt(0)}</Text>
                            </View>
                            <Text style={[styles.studentName, isSelected ? {color: '#fff'} : null]}>{std.full_name}</Text>
                          </TouchableOpacity>
                        );
                      })
                    )}
                  </View>
                </View>

                {renderField("Detailed Reflection Notes", activeReflections.reflection_notes, (v) => setActiveReflections({...activeReflections, reflection_notes: v}), true, true)}
                <TouchableOpacity style={styles.submitBtn} onPress={handleSaveReflection} disabled={isSaving}>
                  {isSaving ? <ActivityIndicator color="#fff" /> : <Text style={styles.submitBtnText}>Save Reflection & Complete</Text>}
                </TouchableOpacity>
              </View>
            ) : (
              <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
                
                {/* Official Syllabus Outcomes - EDITABLE */}
                <View style={[styles.fieldContainer, {backgroundColor: 'rgba(6, 182, 212, 0.05)', borderColor: 'rgba(6, 182, 212, 0.2)'}]}>
                  <Text style={[styles.fieldLabel, {color: theme.cyan}]}>Official Syllabus Learning Outcomes</Text>
                  <TextInput
                    style={{color: theme.onSurface, fontSize: 14, lineHeight: 22, marginTop: 4, minHeight: 60, textAlignVertical: 'top'}}
                    multiline
                    value={editableOutcomes}
                    onChangeText={setEditableOutcomes}
                    placeholder="Enter syllabus learning outcomes..."
                    placeholderTextColor={theme.onSurfaceVariant}
                  />
                </View>

                {/* Custom Outcomes - EDITABLE */}
                <View style={{marginTop: 16}}>
                  {renderField("Custom Teacher Outcomes (Optional)", activePlan.custom_learning_outcomes, (v) => setActivePlan({...activePlan, custom_learning_outcomes: v}))}
                </View>

                {!activePlan.id && !activeResources.methodology ? (
                  <View style={[styles.aiPromptContainer, {marginTop: 24}]}>
                    <View style={styles.aiIconWrap}>
                      <Feather name="cpu" size={32} color={theme.primary} />
                    </View>
                    <Text style={styles.aiTitle}>Generate Pedagogical Plan</Text>
                    <Text style={styles.aiDesc}>Let Groq AI instantly map methodologies, activities, and assessments strictly aligned to the official syllabus outcomes.</Text>
                    <TouchableOpacity style={styles.aiButton} onPress={generateAIPlan} disabled={isGeneratingAI}>
                      {isGeneratingAI ? <ActivityIndicator color="#fff" /> : <Text style={styles.aiButtonText}>Synthesize with AI</Text>}
                    </TouchableOpacity>
                  </View>
                ) : (
                  <View style={[styles.formContainer, {marginTop: 24}]}>
                    <Text style={styles.sectionCategory}>1. Methodology & Resources</Text>
                    {renderField("Methodology", activeResources.methodology, (v) => setActiveResources({...activeResources, methodology: v}))}
                    {renderField("Teaching Resources", activeResources.teaching_resources, (v) => setActiveResources({...activeResources, teaching_resources: v}))}
                    {renderField("Teacher Preparation", activeResources.teacher_preparation, (v) => setActiveResources({...activeResources, teacher_preparation: v}))}

                    <Text style={styles.sectionCategory}>2. Class Execution</Text>
                    {renderField("Intro Activity (Hook)", activeResources.introduction_activity, (v) => setActiveResources({...activeResources, introduction_activity: v}))}
                    {renderField("Teacher Activity", activeResources.teacher_activity, (v) => setActiveResources({...activeResources, teacher_activity: v}))}
                    {renderField("Student Activity", activeResources.student_activity, (v) => setActiveResources({...activeResources, student_activity: v}))}
                    
                    <Text style={styles.sectionCategory}>3. Assessment & Differentiation</Text>
                    {renderField("Critical Thinking", activeAssessments.critical_thinking_questions, (v) => setActiveAssessments({...activeAssessments, critical_thinking_questions: v}))}
                    {renderField("Assessment Strategy", activeAssessments.assessment_strategy, (v) => setActiveAssessments({...activeAssessments, assessment_strategy: v}))}
                    {renderField("Exit Ticket", activeAssessments.exit_ticket, (v) => setActiveAssessments({...activeAssessments, exit_ticket: v}))}
                    {renderField("Differentiated Instruction", activeAssessments.differentiated_instruction, (v) => setActiveAssessments({...activeAssessments, differentiated_instruction: v}))}
                    {renderField("Homework / Extension", activeHomework.homework_text, (v) => setActiveHomework({...activeHomework, homework_text: v}))}
                  </View>
                )}
                
                <View style={styles.actionRow}>
                  {!['Completed', 'Reflection Added'].includes(activePlan.status) && (
                    <>
                      <TouchableOpacity style={styles.saveBtn} onPress={() => handleSave()} disabled={isSaving}>
                        <Text style={styles.saveBtnText}>Save</Text>
                      </TouchableOpacity>
                      {activePlan.status !== 'Submitted' && activePlan.status !== 'Approved' && (
                        <TouchableOpacity 
                          style={[styles.submitBtn, activePlan.status === 'Rejected' ? { backgroundColor: '#fb7185' } : null]} 
                          onPress={() => handleSave('Submitted')} 
                          disabled={isSaving}
                        >
                          <Text style={styles.submitBtnText}>{activePlan.status === 'Rejected' ? 'Re-Submit' : 'Submit'}</Text>
                        </TouchableOpacity>
                      )}
                    </>
                  )}
                  {['Approved', 'Completed', 'Reflection Added', 'Submitted', 'Scheduled', 'In Progress'].includes(activePlan.status) && activePlan.id && (
                    <TouchableOpacity style={styles.reflectBtn} onPress={() => setIsReflectionMode(true)}>
                      <MaterialIcons name="edit-note" size={20} color="#fff" style={{marginRight: 8}} />
                      <Text style={styles.submitBtnText}>Reflection</Text>
                    </TouchableOpacity>
                  )}
                </View>
              </KeyboardAvoidingView>
            )}
          </Animated.View>
        )}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: theme.background },
  header: { padding: 16, paddingBottom: 8 },
  headerTitle: { fontSize: 24, fontWeight: '700', color: theme.primary },
  headerSubtitle: { fontSize: 13, color: theme.onSurfaceVariant, marginTop: 4 },
  browserContainer: { borderBottomWidth: 1, borderBottomColor: theme.border, paddingBottom: 12 },
  chipScroll: { paddingHorizontal: 16, gap: 10, marginTop: 12 },
  chip: { paddingHorizontal: 16, paddingVertical: 8, borderRadius: 20, borderWidth: 1, borderColor: theme.border, backgroundColor: 'rgba(255,255,255,0.02)' },
  chipActive: { backgroundColor: theme.primaryContainer, borderColor: theme.primary },
  chipText: { color: theme.onSurfaceVariant, fontSize: 13, fontWeight: '500' },
  chipTextActive: { color: theme.primary, fontWeight: '700' },
  contentArea: { flex: 1 },
  sectionTitle: { fontSize: 18, fontWeight: '600', color: theme.onSurface, marginBottom: 16, marginTop: 8 },
  topicCard: { flexDirection: 'row', alignItems: 'center', backgroundColor: theme.surface, padding: 16, borderRadius: 12, marginBottom: 10, borderWidth: 1, borderColor: theme.border },
  statusDot: { width: 10, height: 10, borderRadius: 5, backgroundColor: theme.error, marginRight: 12 },
  topicNumber: { fontSize: 12, color: theme.onSurfaceVariant, fontWeight: '600', marginBottom: 2 },
  topicName: { fontSize: 15, color: theme.onSurface, fontWeight: '500' },
  workspaceHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 24, borderBottomWidth: 1, borderBottomColor: theme.border, paddingBottom: 16 },
  workspaceTitle: { fontSize: 20, fontWeight: '700', color: theme.onSurface, marginBottom: 4 },
  workspaceSubtitle: { fontSize: 13, color: theme.blue },
  statusBadge: { paddingHorizontal: 10, paddingVertical: 4, borderRadius: 8, borderWidth: 1, borderColor: theme.border, backgroundColor: 'rgba(255,255,255,0.05)' },
  statusText: { fontSize: 11, color: theme.onSurface, textTransform: 'uppercase', fontWeight: '700' },
  formContainer: { gap: 16 },
  sectionCategory: { fontSize: 14, fontWeight: '700', color: theme.blue, marginTop: 16, textTransform: 'uppercase', letterSpacing: 1 },
  fieldContainer: { backgroundColor: theme.surface, borderRadius: 12, padding: 12, borderWidth: 1, borderColor: theme.border },
  fieldLabel: { fontSize: 12, color: theme.onSurfaceVariant, marginBottom: 8, fontWeight: '600' },
  input: { color: theme.onSurface, fontSize: 14, padding: 0 },
  textArea: { minHeight: 60, textAlignVertical: 'top' },
  actionRow: { flexDirection: 'row', gap: 12, marginTop: 32 },
  saveBtn: { flex: 1, padding: 14, borderRadius: 12, borderWidth: 1, borderColor: theme.border, alignItems: 'center' },
  saveBtnText: { color: theme.onSurface, fontSize: 15, fontWeight: '600' },
  submitBtn: { flex: 1, padding: 14, borderRadius: 12, backgroundColor: theme.primary, alignItems: 'center', justifyContent: 'center' },
  submitBtnText: { color: '#fff', fontSize: 15, fontWeight: '700' },
  reflectBtn: { flex: 1, padding: 14, borderRadius: 12, backgroundColor: theme.emerald, alignItems: 'center', justifyContent: 'center', flexDirection: 'row' },
  aiPromptContainer: { alignItems: 'center', padding: 32, backgroundColor: theme.surface, borderRadius: 16, borderWidth: 1, borderColor: theme.border, borderStyle: 'dashed' },
  aiIconWrap: { width: 64, height: 64, borderRadius: 32, backgroundColor: theme.primaryContainer, justifyContent: 'center', alignItems: 'center', marginBottom: 16 },
  aiTitle: { fontSize: 18, fontWeight: '700', color: theme.onSurface, marginBottom: 8, textAlign: 'center' },
  aiDesc: { fontSize: 13, color: theme.onSurfaceVariant, textAlign: 'center', marginBottom: 24, lineHeight: 20 },
  aiButton: { backgroundColor: theme.primary, paddingHorizontal: 24, paddingVertical: 14, borderRadius: 12, width: '100%', alignItems: 'center' },
  aiButtonText: { color: '#fff', fontSize: 15, fontWeight: '700' },
  studentChip: { flexDirection: 'row', alignItems: 'center', backgroundColor: 'rgba(255,255,255,0.03)', borderWidth: 1, borderColor: theme.border, borderRadius: 20, paddingRight: 12, paddingVertical: 4 },
  studentChipActive: { backgroundColor: theme.primary, borderColor: theme.primary },
  studentAvatar: { width: 24, height: 24, borderRadius: 12, backgroundColor: theme.primaryContainer, justifyContent: 'center', alignItems: 'center', marginLeft: 4, marginRight: 8 },
  studentAvatarText: { color: theme.primary, fontSize: 12, fontWeight: '700' },
  studentName: { color: theme.onSurfaceVariant, fontSize: 13, fontWeight: '500' },
});
