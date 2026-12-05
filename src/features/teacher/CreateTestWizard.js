import React, { useState, useEffect } from 'react';
import { 
  View, Text, StyleSheet, ScrollView, TouchableOpacity, TextInput, ActivityIndicator,
  KeyboardAvoidingView, Platform, Alert, Switch, Image
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { MaterialIcons, Feather } from '@expo/vector-icons';
import Animated, { FadeInRight, FadeInDown, Layout } from 'react-native-reanimated';
import { LinearGradient } from 'expo-linear-gradient';
import { supabase } from '../../lib/supabase';
import AsyncStorage from '@react-native-async-storage/async-storage';
import ShaderBackground from '../../components/ShaderBackground';

const theme = {
  background: '#050505',
  surface: '#131313',
  surfaceContainer: '#201f1f',
  surfaceContainerHigh: '#2a2a2a',
  primary: '#c3c0ff', 
  primaryContainer: '#4f46e5',
  onPrimaryContainer: '#dad7ff',
  onSurface: '#e5e2e1',
  onSurfaceVariant: '#c7c4d8',
  border: 'rgba(255,255,255,0.08)',
  success: '#10b981',
};

export default function CreateTestWizard({ navigation }) {
  const insets = useSafeAreaInsets();
  const [currentUser, setCurrentUser] = useState(null);
  const [step, setStep] = useState(1);
  const [isSubmitting, setIsSubmitting] = useState(false);

  // Data state
  const [lessonPlans, setLessonPlans] = useState([]);
  const [selectedPlan, setSelectedPlan] = useState(null);
  const [teacherClasses, setTeacherClasses] = useState([]);
  const [selectedClasses, setSelectedClasses] = useState([]);
  const [creationMethod, setCreationMethod] = useState('Exply AI');
  
  const [formData, setFormData] = useState({
    test_name: '',
    duration_minutes: '45',
    max_marks: '50',
    passing_marks: '20',
    instructions: '',
    start_date: new Date().toISOString().split('T')[0],
    end_date: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString().split('T')[0],
    calculator_allowed: false,
    shuffle_questions: true,
    shuffle_options: true,
    allow_review: true,
    show_result_immediately: true,
    ai_evaluation_enabled: true
  });

  const [aiConfig, setAiConfig] = useState({
    difficulty: 'Mixed',
    number_of_questions: '10',
    question_types: 'MCQ'
  });

  useEffect(() => {
    const fetchPlans = async () => {
      const userStr = await AsyncStorage.getItem('currentUser');
      if (userStr) {
        const user = JSON.parse(userStr);
        setCurrentUser(user);
        
        const { data, error } = await supabase
          .from('lesson_plans')
          .select('id, class_name, subject_name, status, topics(id, topic_name)')
          .eq('teacher_id', user.id)
          .in('status', ['Submitted', 'Approved', 'Scheduled', 'In Progress', 'Completed'])
          .order('created_at', { ascending: false });
        
        if (data) setLessonPlans(data);
      }
    };
    fetchPlans();
  }, []);

  const handleSelectPlan = async (plan) => {
    setSelectedPlan(plan);
    setSelectedClasses([plan.class_name]);
    
    if (currentUser) {
      const { data } = await supabase
        .from('class_subjects')
        .select('classes(class_name)')
        .eq('subject_teacher_id', currentUser.id)
        .eq('subject_name', plan.subject_name);
        
      if (data) {
        const classesForSub = data.map(d => d.classes?.class_name).filter(Boolean);
        setTeacherClasses([...new Set(classesForSub)].sort());
      }
    }
  };

  const handleNext = () => {
    if (step === 1 && !selectedPlan) return Alert.alert("Required", "You must select an approved lesson plan.");
    if (step === 2) {
      if (!formData.test_name || !formData.duration_minutes || !formData.max_marks || selectedClasses.length === 0) {
        return Alert.alert("Required", "Please fill all essential test details and select at least one class.");
      }
    }
    if (step === 3) {
      handleCreate();
      return;
    }
    setStep(s => s + 1);
  };

  const handleCreate = async () => {
    setIsSubmitting(true);
    
    try {
      const payload = {
        teacher_id: currentUser.id,
        lesson_plan_id: selectedPlan.id,
        topic_id: selectedPlan.topics?.id,
        test_name: formData.test_name,
        grade: selectedClasses.join(', '), 
        subject: selectedPlan.subject_name,
        classes: selectedClasses,
        duration_minutes: parseInt(formData.duration_minutes) || 45,
        start_date: formData.start_date,
        end_date: formData.end_date,
        max_marks: parseInt(formData.max_marks) || 50,
        passing_marks: parseInt(formData.passing_marks) || 20,
        instructions: formData.instructions,
        calculator_allowed: formData.calculator_allowed,
        shuffle_questions: formData.shuffle_questions,
        shuffle_options: formData.shuffle_options,
        allow_review: formData.allow_review,
        show_result_immediately: formData.show_result_immediately,
        is_ai_evaluated: formData.ai_evaluation_enabled,
        creation_method: creationMethod,
        status: 'Draft',
      };

      const { data, error } = await supabase.from('tests').insert(payload).select().single();
      if (error) throw error;
      
      setIsSubmitting(false);
      if (creationMethod === 'Exply AI') {
        navigation.replace('AIGenerationExperience', { testId: data.id });
      } else {
        navigation.replace('ManualQuestionBuilder', { testId: data.id });
      }
    } catch (e) {
      Alert.alert("Error", e.message);
      setIsSubmitting(false);
    }
  };

  return (
    <View style={[styles.container, { paddingTop: insets.top }]}>
       <View style={StyleSheet.absoluteFill}>
         <ShaderBackground type="sparks" />
         <LinearGradient colors={['rgba(5,5,5,0.85)', 'rgba(5,5,5,0.7)', 'rgba(5,5,5,0.95)']} style={StyleSheet.absoluteFill} pointerEvents="none" />
       </View>

      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : 'height'} style={{ flex: 1, justifyContent: 'center', padding: 16 }}>
        <View style={styles.modalContainer}>
          
          <View style={styles.header}>
            <View>
              <Text style={styles.headerTitle}>Create New Test</Text>
              <Text style={styles.headerSubtitle}>Step {step} of 3</Text>
            </View>
            <TouchableOpacity onPress={() => step > 1 ? setStep(s => s - 1) : navigation.goBack()} style={styles.iconBtn}>
              <MaterialIcons name="close" size={24} color={theme.onSurfaceVariant} />
            </TouchableOpacity>
          </View>
          
          <View style={styles.progressBarBg}>
            <View style={[styles.progressBarFill, { width: `${(step/3)*100}%` }]} />
          </View>

          <ScrollView contentContainerStyle={styles.scrollContent} showsVerticalScrollIndicator={false}>
            
            {step === 1 && (
              <Animated.View entering={FadeInRight.duration(400)} layout={Layout}>
                <Text style={styles.sectionTitle}>Select Source Material</Text>
                <Text style={styles.sectionDesc}>Every assessment must originate from an authorized lesson plan.</Text>
                
                <View style={styles.listContainer}>
                  {lessonPlans.map(plan => (
                    <TouchableOpacity 
                      key={plan.id}
                      style={[styles.planCard, selectedPlan?.id === plan.id && styles.planCardSelected]}
                      onPress={() => handleSelectPlan(plan)}
                      activeOpacity={0.8}
                    >
                      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                        <View style={{ flex: 1 }}>
                          <Text style={styles.planTopic} numberOfLines={1}>{plan.topics?.topic_name || 'No Topic'}</Text>
                          <Text style={styles.planMeta}>{plan.class_name} • {plan.subject_name}</Text>
                        </View>
                        <View style={[styles.statusBadge, { borderColor: plan.status === 'Approved' ? theme.success : theme.border }]}>
                          <Text style={[styles.statusText, { color: plan.status === 'Approved' ? theme.success : theme.onSurfaceVariant }]}>{plan.status}</Text>
                        </View>
                      </View>
                    </TouchableOpacity>
                  ))}
                  {lessonPlans.length === 0 && (
                    <Text style={{ color: theme.onSurfaceVariant, textAlign: 'center', marginTop: 40 }}>No eligible lesson plans found.</Text>
                  )}
                </View>
              </Animated.View>
            )}

            {step === 2 && (
              <Animated.View entering={FadeInRight.duration(400)} layout={Layout}>
                <Text style={styles.sectionTitle}>Test Details</Text>
                <Text style={styles.sectionDesc}>Set up the global parameters for this assessment.</Text>
                
                <View style={styles.formGroup}>
                  <Text style={styles.label}>Test Name</Text>
                  <TextInput 
                    style={styles.input} 
                    placeholder="e.g. Chapter 4 Motion Weekly Test" 
                    placeholderTextColor="rgba(255,255,255,0.3)"
                    value={formData.test_name}
                    onChangeText={(t) => setFormData({...formData, test_name: t})}
                  />
                </View>

                <View style={styles.formGroup}>
                  <Text style={styles.label}>Subject</Text>
                  <TextInput style={[styles.input, { opacity: 0.7 }]} value={selectedPlan?.subject_name} editable={false} />
                </View>

                <View style={styles.formGroup}>
                  <Text style={styles.label}>Select Classes / Grades</Text>
                  <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>
                     {teacherClasses.map(cls => (
                       <TouchableOpacity 
                         key={cls}
                         style={[styles.classChip, selectedClasses.includes(cls) && styles.classChipSelected]}
                         onPress={() => {
                           if (selectedClasses.includes(cls)) {
                             if (selectedClasses.length > 1) {
                               setSelectedClasses(selectedClasses.filter(c => c !== cls));
                             } else {
                               Alert.alert("Required", "At least one class must be selected.");
                             }
                           } else {
                             setSelectedClasses([...selectedClasses, cls]);
                           }
                         }}
                       >
                         <Text style={[styles.classChipText, selectedClasses.includes(cls) && styles.classChipTextSelected]}>{cls}</Text>
                       </TouchableOpacity>
                     ))}
                     {teacherClasses.length === 0 && (
                        <Text style={{color: theme.onSurfaceVariant, fontSize: 13, marginTop: 4}}>Loading classes...</Text>
                     )}
                  </View>
                </View>

                <Text style={[styles.sectionTitle, { borderTopWidth: 1, borderTopColor: theme.border, paddingTop: 24, marginTop: 16 }]}>Scoring & Logistics</Text>
                
                <View style={{ flexDirection: 'row', gap: 16 }}>
                  <View style={[styles.formGroup, { flex: 1 }]}>
                    <Text style={styles.label}>Duration (mins)</Text>
                    <TextInput style={styles.input} keyboardType="numeric" value={formData.duration_minutes} onChangeText={(t) => setFormData({...formData, duration_minutes: t})} />
                  </View>
                  <View style={[styles.formGroup, { flex: 1 }]}>
                    <Text style={styles.label}>Max Marks</Text>
                    <TextInput style={styles.input} keyboardType="numeric" value={formData.max_marks} onChangeText={(t) => setFormData({...formData, max_marks: t})} />
                  </View>
                  <View style={[styles.formGroup, { flex: 1 }]}>
                    <Text style={styles.label}>Passing Marks</Text>
                    <TextInput style={styles.input} keyboardType="numeric" value={formData.passing_marks} onChangeText={(t) => setFormData({...formData, passing_marks: t})} />
                  </View>
                </View>

                <View style={styles.formGroup}>
                  <Text style={styles.label}>Instructions for Students</Text>
                  <TextInput 
                    style={[styles.input, { height: 100, textAlignVertical: 'top' }]} 
                    multiline placeholder="e.g. Do not use calculators." placeholderTextColor="rgba(255,255,255,0.3)"
                    value={formData.instructions} onChangeText={(t) => setFormData({...formData, instructions: t})}
                  />
                </View>

                <Text style={[styles.sectionTitle, { borderTopWidth: 1, borderTopColor: theme.border, paddingTop: 24, marginTop: 16 }]}>Settings Flags</Text>
                <View style={styles.switchesContainer}>
                  {[
                    { label: 'Calculator Allowed', key: 'calculator_allowed' },
                    { label: 'Shuffle Questions', key: 'shuffle_questions' },
                    { label: 'Shuffle Options', key: 'shuffle_options' },
                    { label: 'Allow Review Before Submit', key: 'allow_review' },
                    { label: 'Show Result Immediately', key: 'show_result_immediately' },
                    { label: 'Exply AI Evaluation Enabled', key: 'ai_evaluation_enabled' },
                  ].map((item, idx) => (
                    <View key={idx} style={styles.switchRow}>
                       <Text style={styles.switchLabel}>{item.label}</Text>
                       <Switch 
                         value={formData[item.key]} 
                         onValueChange={(v) => setFormData({...formData, [item.key]: v})} 
                         trackColor={{ false: theme.surfaceContainer, true: theme.primary }}
                       />
                    </View>
                  ))}
                </View>
              </Animated.View>
            )}

            {step === 3 && (
              <Animated.View entering={FadeInRight.duration(400)} layout={Layout}>
                <Text style={styles.sectionTitle}>Question Generation Method</Text>
                <Text style={styles.sectionDesc}>Choose how you want to build this assessment. Both methods strictly adhere to the lesson plan.</Text>
                
                <TouchableOpacity 
                   style={[styles.methodCard, creationMethod === 'Manual' && styles.methodCardSelected]} 
                   onPress={() => setCreationMethod('Manual')}
                >
                  <View style={styles.methodHeader}>
                     <View style={[styles.methodIconWrap, creationMethod === 'Manual' && { backgroundColor: 'rgba(195, 192, 255, 0.2)' }]}>
                        <MaterialIcons name="edit-note" size={24} color={creationMethod === 'Manual' ? theme.primary : theme.onSurfaceVariant} />
                     </View>
                     <View style={{ flex: 1, marginLeft: 16 }}>
                        <Text style={[styles.methodTitle, creationMethod === 'Manual' && { color: theme.primary }]}>Manual Questions</Text>
                        <Text style={styles.methodDesc}>Handpick and draft questions individually for full control over the assessment content.</Text>
                     </View>
                     {creationMethod === 'Manual' && <View style={styles.checkBadge}><MaterialIcons name="check" size={16} color="#fff" /></View>}
                  </View>
                  <View style={styles.methodImageWrap}>
                     <Image source={{uri: 'https://lh3.googleusercontent.com/aida-public/AB6AXuAL9JkGybaL4NFQzf9VeqGMWL7Tc3iX9yJpFNg1ahI1jZJUMDkoGdeMwjrHTXg3V4ult3m8fKMv0OL2X-YFL1b6MEOZF-Gtb6Au2sm6w9QMAKPXSID_b8s0_MkjyX7IdAdDZoaMBRC9fpymLC22jAUvrDGxJ-WVx-FefFSS1xDcq3nqand780fBxjSlRhoMUiz1zfz7cCtloIsdyGcUHyd_7uerWGJRCqQtNYBaso4uD3HIMhBBVK1H8GeEA7sFbz4Bv5VrlOja5isu'}} style={styles.methodImage} />
                  </View>
                </TouchableOpacity>

                <TouchableOpacity 
                   style={[styles.methodCard, creationMethod === 'Exply AI' && styles.methodCardSelected]} 
                   onPress={() => setCreationMethod('Exply AI')}
                >
                  <View style={styles.methodHeader}>
                     <View style={[styles.methodIconWrap, creationMethod === 'Exply AI' && { backgroundColor: 'rgba(195, 192, 255, 0.2)' }]}>
                        <MaterialIcons name="auto-awesome" size={24} color={creationMethod === 'Exply AI' ? theme.primary : theme.onSurfaceVariant} />
                     </View>
                     <View style={{ flex: 1, marginLeft: 16 }}>
                        <Text style={[styles.methodTitle, creationMethod === 'Exply AI' && { color: theme.primary }]}>AI Generate with Topic</Text>
                        <Text style={styles.methodDesc}>Instantly generate high-quality questions based on your curriculum topic using advanced AI.</Text>
                     </View>
                     {creationMethod === 'Exply AI' && <View style={styles.checkBadge}><MaterialIcons name="check" size={16} color="#fff" /></View>}
                  </View>
                  <View style={[styles.methodImageWrap, { borderColor: creationMethod === 'Exply AI' ? 'rgba(195, 192, 255, 0.2)' : 'transparent', borderWidth: 1 }]}>
                     <Image source={{uri: 'https://lh3.googleusercontent.com/aida-public/AB6AXuDS_nxzXV7z0qTAL5sNI7ME0H4aGA49qmPZ6iDIKrAfsssp-smtIWV-x4I0XEDwETfrH6dSdtgSRkaaa2to6My3E9MJOEq2V0sIW43Jd0Hy0OgRxSTBpFLHY4L-RdKaVWzYeuA0_bZ3Hs0Sd-PH9O8kvPXFQHSdv2Iohm-s5TuD0YgHrEI-XwsbU3NgJrt87u5XrfdY4_IldFRb1HoxFVooBIBwAmyxwj_5j6bJcabu2A-27Qpb5MJ86pU7jLPOTCjvxt7PQnXfzI_M'}} style={styles.methodImage} />
                     <LinearGradient colors={['rgba(0,0,0,0)', '#000']} style={StyleSheet.absoluteFill} />
                  </View>

                  {creationMethod === 'Exply AI' && (
                     <View style={styles.aiParamsContainer}>
                        <View style={styles.aiParamRow}>
                           <Text style={styles.aiParamLabel}>Difficulty Profile:</Text>
                           <TextInput style={styles.aiParamInput} value={aiConfig.difficulty} onChangeText={(t) => setAiConfig({...aiConfig, difficulty: t})} />
                        </View>
                        <View style={styles.aiParamRow}>
                           <Text style={styles.aiParamLabel}>Question Types:</Text>
                           <TextInput style={styles.aiParamInput} value={aiConfig.question_types} onChangeText={(t) => setAiConfig({...aiConfig, question_types: t})} />
                        </View>
                        <View style={styles.aiParamRow}>
                           <Text style={styles.aiParamLabel}>Question Count:</Text>
                           <TextInput style={styles.aiParamInput} keyboardType="numeric" value={aiConfig.number_of_questions} onChangeText={(t) => setAiConfig({...aiConfig, number_of_questions: t})} />
                        </View>
                     </View>
                  )}
                </TouchableOpacity>

              </Animated.View>
            )}

          </ScrollView>
          
          <View style={styles.footer}>
            <TouchableOpacity style={styles.cancelBtn} onPress={() => navigation.goBack()}>
               <Text style={styles.cancelBtnText}>Cancel</Text>
            </TouchableOpacity>
            <TouchableOpacity style={styles.primaryBtn} onPress={handleNext} disabled={isSubmitting}>
              {isSubmitting ? <ActivityIndicator color="#fff" /> : (
                <>
                  <Text style={styles.primaryBtnText}>{step === 3 ? 'Generate Assessment' : 'Continue'}</Text>
                  <MaterialIcons name={step === 3 ? "auto-awesome" : "arrow-forward"} size={20} color="#fff" style={{marginLeft: 8}} />
                </>
              )}
            </TouchableOpacity>
          </View>

        </View>
      </KeyboardAvoidingView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: theme.background },
  backgroundDecor1: { position: 'absolute', top: '-10%', left: '-10%', width: '40%', height: '40%', borderRadius: 999, backgroundColor: 'rgba(195, 192, 255, 0.05)' },
  backgroundDecor2: { position: 'absolute', bottom: '-10%', right: '-10%', width: '40%', height: '40%', borderRadius: 999, backgroundColor: 'rgba(78, 222, 163, 0.05)' },
  modalContainer: { flex: 1, backgroundColor: 'rgba(23, 23, 23, 0.6)', borderRadius: 24, borderWidth: 1, borderColor: theme.border, overflow: 'hidden' },
  
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', padding: 24, borderBottomWidth: 1, borderBottomColor: theme.border },
  iconBtn: { padding: 8, borderRadius: 20, backgroundColor: 'rgba(255,255,255,0.05)' },
  headerTitle: { color: theme.onSurface, fontSize: 20, fontWeight: '700' },
  headerSubtitle: { color: theme.onSurfaceVariant, fontSize: 14, marginTop: 4 },
  
  progressBarBg: { height: 4, backgroundColor: theme.surfaceContainer, width: '100%' },
  progressBarFill: { height: '100%', backgroundColor: theme.primary, shadowColor: theme.primary, shadowOffset: { width: 0, height: 0 }, shadowOpacity: 0.5, shadowRadius: 10 },
  
  scrollContent: { padding: 24, paddingBottom: 100 },
  sectionTitle: { color: theme.primary, fontSize: 20, fontWeight: '700', marginBottom: 8 },
  sectionDesc: { color: theme.onSurfaceVariant, fontSize: 14, marginBottom: 24 },
  
  listContainer: { gap: 12 },
  planCard: { backgroundColor: theme.surface, borderWidth: 1, borderColor: theme.border, borderRadius: 16, padding: 20 },
  planCardSelected: { borderColor: theme.primary, backgroundColor: 'rgba(79, 70, 229, 0.1)' },
  planTopic: { color: theme.onSurface, fontSize: 16, fontWeight: '600', marginBottom: 4 },
  planMeta: { color: theme.onSurfaceVariant, fontSize: 13 },
  statusBadge: { paddingHorizontal: 10, paddingVertical: 4, borderRadius: 6, borderWidth: 1 },
  statusText: { fontSize: 10, fontWeight: 'bold', textTransform: 'uppercase' },
  
  formGroup: { marginBottom: 16 },
  label: { color: theme.onSurfaceVariant, fontSize: 14, marginBottom: 8 },
  input: { backgroundColor: '#0a0a0a', borderWidth: 1, borderColor: 'rgba(255,255,255,0.1)', borderRadius: 12, paddingHorizontal: 16, paddingVertical: 12, color: theme.onSurface, fontSize: 16 },
  
  classChip: { paddingHorizontal: 16, paddingVertical: 12, borderRadius: 12, backgroundColor: '#0a0a0a', borderWidth: 1, borderColor: 'rgba(255,255,255,0.1)' },
  classChipSelected: { backgroundColor: 'rgba(79, 70, 229, 0.2)', borderColor: theme.primary },
  classChipText: { color: theme.onSurfaceVariant, fontSize: 15, fontWeight: '500' },
  classChipTextSelected: { color: theme.primary, fontWeight: '700' },
  
  switchesContainer: { gap: 4 },
  switchRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingVertical: 12, borderBottomWidth: 1, borderBottomColor: theme.border },
  switchLabel: { color: theme.onSurfaceVariant, fontSize: 14 },
  
  methodCard: { backgroundColor: 'rgba(255,255,255,0.02)', borderWidth: 1, borderColor: theme.border, borderRadius: 16, padding: 20, marginBottom: 16, overflow: 'hidden' },
  methodCardSelected: { borderColor: theme.primary, backgroundColor: 'rgba(79, 70, 229, 0.1)' },
  methodHeader: { flexDirection: 'row', alignItems: 'flex-start', zIndex: 10 },
  methodIconWrap: { width: 48, height: 48, borderRadius: 24, backgroundColor: theme.surfaceContainerHigh, justifyContent: 'center', alignItems: 'center' },
  methodTitle: { color: theme.onSurface, fontSize: 18, fontWeight: '600', marginBottom: 4 },
  methodDesc: { color: theme.onSurfaceVariant, fontSize: 14, lineHeight: 22 },
  checkBadge: { width: 24, height: 24, borderRadius: 12, backgroundColor: theme.primary, justifyContent: 'center', alignItems: 'center', position: 'absolute', top: 0, right: 0 },
  methodImageWrap: { height: 128, borderRadius: 12, backgroundColor: 'rgba(0,0,0,0.4)', marginTop: 24, overflow: 'hidden' },
  methodImage: { width: '100%', height: '100%', opacity: 0.6 },
  
  aiParamsContainer: { marginTop: 16, gap: 12, padding: 16, backgroundColor: 'rgba(0,0,0,0.2)', borderRadius: 12 },
  aiParamRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  aiParamLabel: { color: theme.onSurfaceVariant, fontSize: 14 },
  aiParamInput: { backgroundColor: '#0a0a0a', borderWidth: 1, borderColor: theme.border, borderRadius: 8, paddingHorizontal: 12, paddingVertical: 8, color: '#fff', fontSize: 14, minWidth: 120, textAlign: 'right' },
  
  footer: { flexDirection: 'row', alignItems: 'center', justifyContent: 'flex-end', gap: 16, padding: 24, borderTopWidth: 1, borderTopColor: theme.border, backgroundColor: 'rgba(19,19,19,0.9)' },
  cancelBtn: { paddingHorizontal: 24, paddingVertical: 12, borderRadius: 30, borderWidth: 1, borderColor: 'rgba(255,255,255,0.2)' },
  cancelBtnText: { color: theme.onSurface, fontSize: 14, fontWeight: '600', textTransform: 'uppercase' },
  primaryBtn: { flexDirection: 'row', backgroundColor: theme.primaryContainer, paddingHorizontal: 32, paddingVertical: 12, borderRadius: 30, alignItems: 'center', shadowColor: theme.primaryContainer, shadowOffset: { width: 0, height: 8 }, shadowOpacity: 0.3, shadowRadius: 12 },
  primaryBtnText: { color: theme.onPrimaryContainer, fontSize: 14, fontWeight: '600', textTransform: 'uppercase' },
});
