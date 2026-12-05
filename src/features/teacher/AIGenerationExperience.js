import React, { useState, useEffect, useRef } from 'react';
import { View, Text, StyleSheet, ScrollView, TouchableOpacity, ActivityIndicator, Alert, TextInput, Platform, Image, Dimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { MaterialIcons } from '@expo/vector-icons';
import Animated, { FadeIn, FadeOut, Easing, withRepeat, withTiming, useSharedValue, useAnimatedStyle, withSequence, FadeInUp, FadeInDown } from 'react-native-reanimated';
import { LinearGradient } from 'expo-linear-gradient';
import { supabase } from '../../lib/supabase';
import { generateQuestionsForTest } from '../../lib/groq';
import ShaderBackground from '../../components/ShaderBackground';

const theme = {
  background: '#131313',
  surface: '#1c1b1b',
  surfaceContainer: '#2a2a2a',
  primary: '#c3c0ff',
  primaryContainer: '#4f46e5',
  secondary: '#4edea3',
  tertiary: '#ffb95f',
  error: '#ffb4ab',
  onSurface: '#e5e2e1',
  onSurfaceVariant: '#c7c4d8',
  border: 'rgba(255,255,255,0.08)',
};

const MESSAGES = [
  'Reading lesson plan...',
  'Understanding syllabus...',
  'Finding learning outcomes...',
  'Generating balanced questions...',
  'Reviewing Bloom taxonomy...',
  'Creating personalized assessment...'
];

export default function AIGenerationExperience({ route, navigation }) {
  const { testId, questionCount = 10 } = route.params;
  const insets = useSafeAreaInsets();
  const [phase, setPhase] = useState('loading'); // 'loading' | 'review'
  const [msgIndex, setMsgIndex] = useState(0);
  const [questions, setQuestions] = useState([]);
  const [testData, setTestData] = useState(null);
  const [isPublishing, setIsPublishing] = useState(false);

  // Inline Edit State
  const [editingId, setEditingId] = useState(null);
  const [editForm, setEditForm] = useState(null);

  // Animation values
  const pulseVal = useSharedValue(1);
  const spinVal = useSharedValue(0);

  useEffect(() => {
    // Start animations
    pulseVal.value = withRepeat(withSequence(
      withTiming(1.2, { duration: 1000, easing: Easing.inOut(Easing.ease) }),
      withTiming(1, { duration: 1000, easing: Easing.inOut(Easing.ease) })
    ), -1, true);

    spinVal.value = withRepeat(withTiming(360, { duration: 4000, easing: Easing.linear }), -1, false);

    const msgTimer = setInterval(() => {
      setMsgIndex(i => (i + 1) % MESSAGES.length);
    }, 1500);

    const init = async () => {
      try {
        const { data: test, error: tErr } = await supabase.from('tests').select('*').eq('id', testId).single();
        if (tErr) throw tErr;
        setTestData(test);

        const { data: existingQs } = await supabase.from('questions').select('*').eq('test_id', testId).order('created_at', { ascending: true });
        
        if (existingQs && existingQs.length > 0) {
          setQuestions(existingQs);
          setPhase('review');
        } else {
          await generateQuestions(test);
        }
      } catch (e) {
        Alert.alert("Error", "Could not load test details.");
        navigation.goBack();
      }
    };
    
    init();

    return () => clearInterval(msgTimer);
  }, []);

  const generateQuestions = async (test) => {
    try {
      const { data: lessonPlan } = await supabase.from('lesson_plans').select('topics(topic_name)').eq('id', test?.lesson_plan_id).single();
      const topicName = lessonPlan?.topics?.topic_name || test?.subject || "General Subject";

      // 1. Call Exply AI (Groq)
      const aiGenerated = await generateQuestionsForTest(topicName, questionCount);

      if (!Array.isArray(aiGenerated) || aiGenerated.length === 0) {
        throw new Error("AI returned empty question set.");
      }

      // 2. Format for Supabase & Insert
      const payload = aiGenerated.map(q => ({
        test_id: testId,
        content: q.content,
        type: q.question_type || q.type,
        marks: q.marks || 2,
        difficulty: q.difficulty || 'Intermediate',
        bloom_level: q.bloom_taxonomy || q.bloom_level || 'Applying',
        options: q.options || null,
        correct_answers: q.correct_answers || []
      }));

      const { data: insertedQuestions, error: insertErr } = await supabase.from('questions').insert(payload).select();
      if (insertErr) throw insertErr;

      setQuestions(insertedQuestions);
      setPhase('review');
    } catch (e) {
      Alert.alert("Generation Failed", e.message || "Exply AI Engine encountered an error.");
      navigation.goBack();
    }
  };

  const handleDeleteQuestion = async (id) => {
    try {
      await supabase.from('questions').delete().eq('id', id);
      setQuestions(prev => prev.filter(q => q.id !== id));
    } catch (e) {
      Alert.alert("Error", "Could not delete question.");
    }
  };

  const handleRegenerateQuestion = async (question) => {
    try {
      Alert.alert("Regenerating", "Asking Exply AI to rewrite this question...");
      
      let topicName = testData?.subject || "General Subject";
      if (testData?.lesson_plan_id) {
        const { data: lessonPlan } = await supabase.from('lesson_plans').select('topics(topic_name)').eq('id', testData.lesson_plan_id).single();
        topicName = lessonPlan?.topics?.topic_name || topicName;
      }
      
      const aiGenerated = await generateQuestionsForTest(topicName, 1);
      if (!Array.isArray(aiGenerated) || aiGenerated.length === 0) throw new Error("No question generated");
      
      const q = aiGenerated[0];
      const payload = {
        content: q.content,
        type: q.question_type || q.type,
        marks: q.marks || 2,
        difficulty: q.difficulty || 'Intermediate',
        bloom_level: q.bloom_taxonomy || q.bloom_level || 'Applying',
        options: q.options || null,
        correct_answers: q.correct_answers || []
      };

      const { data: updated, error } = await supabase.from('questions').update(payload).eq('id', question.id).select().single();
      if (error) throw error;
      
      setQuestions(prev => prev.map(item => item.id === question.id ? updated : item));
    } catch (e) {
      Alert.alert("Error", `Could not regenerate question: ${e.message}`);
    }
  };

  const startEdit = (q) => {
    setEditingId(q.id);
    setEditForm({ ...q });
  };

  const saveEdit = async () => {
    try {
      const payload = {
        content: editForm.content,
        marks: parseFloat(editForm.marks) || 1,
        correct_answers: editForm.correct_answers
      };
      
      const { data, error } = await supabase.from('questions').update(payload).eq('id', editingId).select().single();
      if (error) throw error;
      
      setQuestions(prev => prev.map(item => item.id === editingId ? data : item));
      setEditingId(null);
    } catch (e) {
      Alert.alert("Error", "Could not save changes.");
    }
  };

  const dynamicTotalMarks = questions.reduce((sum, q) => sum + (parseFloat(q.marks) || 0), 0);

  const handlePublish = async () => {
    setIsPublishing(true);
    await supabase.from('tests').update({ status: 'Published', max_marks: dynamicTotalMarks }).eq('id', testId);
    setIsPublishing(false);
    navigation.replace('TeacherLayout');
  };

  const spinStyle = useAnimatedStyle(() => ({ transform: [{ rotate: `${spinVal.value}deg` }] }));
  const reverseSpinStyle = useAnimatedStyle(() => ({ transform: [{ rotate: `-${spinVal.value * 2}deg` }] }));
  const pulseStyle = useAnimatedStyle(() => ({ transform: [{ scale: pulseVal.value }] }));

  if (phase === 'loading') {
    return (
      <View style={styles.container}>
        <View style={StyleSheet.absoluteFill}>
          <ShaderBackground type="waves" />
          <LinearGradient colors={['rgba(19,19,19,1)', 'rgba(19,19,19,0.3)', 'rgba(19,19,19,1)']} style={StyleSheet.absoluteFill} pointerEvents="none" />
        </View>

        <Animated.View entering={FadeIn.duration(1000)} exiting={FadeOut} style={styles.loadingWrapper}>
          <View style={styles.aiCoreContainer}>
            <Animated.View style={[styles.ring, styles.ringOuter, spinStyle]} />
            <Animated.View style={[styles.ring, styles.ringInner, reverseSpinStyle]} />
            <Animated.View style={[styles.iconWrap, pulseStyle]}>
              <MaterialIcons name="psychology" size={64} color={theme.primary} />
            </Animated.View>
          </View>

          <View style={styles.msgCard}>
            <Text style={styles.msgHeader}>AI Synthesizing</Text>
            <Animated.Text key={msgIndex} entering={FadeIn.duration(300)} exiting={FadeOut.duration(300)} style={styles.msgText}>
              {MESSAGES[msgIndex]}
            </Animated.Text>
            <View style={styles.progressBarBg}>
               <View style={styles.progressBarFill} />
            </View>
          </View>
        </Animated.View>
      </View>
    );
  }

  return (
    <View style={[styles.container, { paddingTop: insets.top }]}>
      <View style={StyleSheet.absoluteFill}>
        <ShaderBackground type="waves" />
        <LinearGradient colors={['rgba(19,19,19,1)', 'rgba(19,19,19,0.5)', 'rgba(19,19,19,1)']} style={StyleSheet.absoluteFill} pointerEvents="none" />
      </View>
      
      <Animated.View entering={FadeInDown} style={{flex: 1}}>
        <View style={styles.header}>
          <TouchableOpacity onPress={() => navigation.goBack()} style={{marginRight: 16}}>
            <MaterialIcons name="arrow-back" size={28} color={theme.onSurface} />
          </TouchableOpacity>
          <View style={{flex: 1}}>
            <Text style={styles.headerTitle}>Review Questions</Text>
            <Text style={styles.pageSubtitle}>{questions.length} Questions Generated for "{testData?.test_name}"</Text>
          </View>
        </View>

        <ScrollView contentContainerStyle={styles.scrollContent}>
          <View style={styles.questionsList}>
            {questions.map((q, idx) => (
              <Animated.View key={q.id} entering={FadeInUp.duration(400).delay(idx * 100)}>
                <View style={styles.questionCard}>
                  <View style={styles.qHeader}>
                    <View style={styles.qTags}>
                      <View style={styles.qIndex}><Text style={styles.qIndexText}>{idx + 1}</Text></View>
                      <View style={styles.tag}><Text style={styles.tagText}>{q.bloom_level || 'Applying'}</Text></View>
                      <View style={styles.tag}><Text style={styles.tagText}>{q.type || q.question_type}</Text></View>
                      <View style={styles.tag}><Text style={styles.tagText}>{q.marks} Marks</Text></View>
                    </View>
                    <View style={styles.qActions}>
                      <TouchableOpacity style={styles.iconBtn} onPress={() => startEdit(q)}><MaterialIcons name="edit" size={18} color={theme.onSurfaceVariant} /></TouchableOpacity>
                      <TouchableOpacity style={styles.iconBtn} onPress={() => handleRegenerateQuestion(q)}><MaterialIcons name="autorenew" size={18} color={theme.primary} /></TouchableOpacity>
                      <TouchableOpacity style={styles.iconBtn} onPress={() => handleDeleteQuestion(q.id)}><MaterialIcons name="delete" size={18} color={theme.error} /></TouchableOpacity>
                    </View>
                  </View>

                  <View style={styles.qTextContainer}>
                    {editingId === q.id ? (
                      <Animated.View entering={FadeInDown.duration(200)}>
                        <TextInput 
                           style={[styles.editInput, { minHeight: 80, textAlignVertical: 'top' }]}
                           multiline
                           value={editForm.content}
                           onChangeText={t => setEditForm({...editForm, content: t})}
                        />
                        <View style={{ flexDirection: 'row', alignItems: 'center', marginTop: 12, gap: 12 }}>
                           <Text style={{color: theme.onSurfaceVariant}}>Marks:</Text>
                           <TextInput 
                              style={[styles.editInput, { width: 60, height: 40, padding: 8, textAlign: 'center' }]}
                              keyboardType="decimal-pad"
                              value={String(editForm.marks)}
                              onChangeText={t => setEditForm({...editForm, marks: t})}
                           />
                           { (editForm.type === 'MCQ' || editForm.question_type === 'MCQ') && (
                             <TextInput 
                                style={[styles.editInput, { flex: 1, height: 40, padding: 8 }]}
                                placeholder="Correct Answer Key..."
                                placeholderTextColor={theme.onSurfaceVariant}
                                value={editForm.correct_answers?.[0] || ''}
                                onChangeText={t => setEditForm({...editForm, correct_answers: [t]})}
                             />
                           )}
                        </View>
                        <View style={{ flexDirection: 'row', justifyContent: 'flex-end', marginTop: 12, gap: 8 }}>
                           <TouchableOpacity style={styles.cancelEditBtn} onPress={() => setEditingId(null)}>
                             <Text style={styles.cancelEditBtnText}>Cancel</Text>
                           </TouchableOpacity>
                           <TouchableOpacity style={styles.saveEditBtn} onPress={saveEdit}>
                             <Text style={styles.saveEditBtnText}>Save Changes</Text>
                           </TouchableOpacity>
                        </View>
                      </Animated.View>
                    ) : (
                      <Text style={styles.qText}>{q.content}</Text>
                    )}
                  </View>

                  {(q.type === 'MCQ' || q.question_type === 'MCQ' || q.options) && Array.isArray(q.options) && (
                    <View style={styles.optionsGrid}>
                      {q.options.map((opt, idx) => {
                        const labels = ['A', 'B', 'C', 'D'];
                        const isCorrect = q.correct_answers?.includes(opt);
                        return (
                        <View key={idx} style={[styles.optionItem, isCorrect && styles.optionCorrect]}>
                          <Text style={[styles.optionKey, isCorrect && {color: theme.primary}]}>{labels[idx]}</Text>
                          <Text style={styles.optionVal}>{opt}</Text>
                        </View>
                      )})}
                    </View>
                  )}

                  {/* Hidden non-MCQ block removed */}
                </View>
              </Animated.View>
            ))}
          </View>
          <View style={{height: 120}} />
        </ScrollView>
      </Animated.View>

      <View style={[styles.bottomAction, { bottom: Math.max(insets.bottom, 24) }]}>
        <View style={styles.statsRow}>
          <Text style={styles.statsVal}>{questions.length}</Text>
          <Text style={styles.statsLbl}>Approved</Text>
          <View style={styles.divider} />
          <Text style={styles.statsVal}>{dynamicTotalMarks}</Text>
          <Text style={styles.statsLbl}>Total Marks</Text>
        </View>
        <TouchableOpacity style={styles.publishBtn} onPress={handlePublish} disabled={isPublishing}>
          {isPublishing ? <ActivityIndicator color="#fff" /> : (
            <MaterialIcons name="send" size={24} color="#fff" />
          )}
        </TouchableOpacity>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: theme.background },
  loadingWrapper: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24 },
  
  aiCoreContainer: { width: 160, height: 160, alignItems: 'center', justifyContent: 'center', marginBottom: 48 },
  ring: { position: 'absolute', width: '100%', height: '100%', borderRadius: 80, borderWidth: 4 },
  ringOuter: { borderColor: 'rgba(195,192,255,0.2)' },
  ringInner: { borderColor: theme.primary, borderTopColor: 'transparent', width: '85%', height: '85%' },
  iconWrap: { position: 'absolute' },
  
  msgCard: { width: '100%', maxWidth: 400, backgroundColor: 'rgba(23, 23, 23, 0.8)', padding: 24, borderRadius: 24, borderWidth: 1, borderColor: theme.border, alignItems: 'center' },
  msgHeader: { color: theme.onSurface, fontSize: 18, fontWeight: '600', marginBottom: 8 },
  msgText: { color: theme.primary, fontSize: 16, height: 24, textAlign: 'center' },
  progressBarBg: { width: '100%', height: 4, backgroundColor: theme.surfaceContainer, borderRadius: 2, marginTop: 24, overflow: 'hidden' },
  progressBarFill: { width: '33%', height: '100%', backgroundColor: theme.primary, borderRadius: 2 },
  
  scrollContent: { padding: 16 },
  header: { flexDirection: 'row', justifyContent: 'flex-start', alignItems: 'center', paddingHorizontal: 24, paddingBottom: 16, borderBottomWidth: 1, borderBottomColor: theme.border, backgroundColor: theme.surface },
  headerTitle: { color: theme.onSurface, fontSize: 24, fontWeight: '700' },
  pageSubtitle: { color: theme.onSurfaceVariant, fontSize: 14, marginTop: 4 },
  
  questionsList: { gap: 20 },
  questionCard: { backgroundColor: 'rgba(23,23,23,0.7)', borderRadius: 20, padding: 20, borderWidth: 1, borderColor: 'rgba(255,255,255,0.05)', shadowColor: '#000', shadowOffset: {width: 0, height: 4}, shadowOpacity: 0.3, shadowRadius: 10 },
  qHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16 },
  qTags: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, flex: 1, alignItems: 'center' },
  qIndex: { width: 30, height: 30, borderRadius: 15, backgroundColor: 'rgba(255,255,255,0.05)', justifyContent: 'center', alignItems: 'center', borderWidth: 1, borderColor: 'rgba(255,255,255,0.1)' },
  qIndexText: { color: theme.onSurface, fontSize: 13, fontWeight: '700' },
  tag: { paddingHorizontal: 10, paddingVertical: 6, backgroundColor: 'rgba(255,255,255,0.03)', borderRadius: 8, borderWidth: 1, borderColor: 'rgba(255,255,255,0.08)' },
  tagText: { color: theme.onSurfaceVariant, fontSize: 10, fontWeight: '700', textTransform: 'uppercase', letterSpacing: 0.5 },
  qActions: { flexDirection: 'row', gap: 6, alignItems: 'center' },
  iconBtn: { padding: 8, borderRadius: 10, backgroundColor: 'rgba(255,255,255,0.02)' },
  
  qTextContainer: { marginLeft: 38, marginBottom: 20 },
  qText: { color: theme.onSurface, fontSize: 16, fontWeight: '600', lineHeight: 24, letterSpacing: 0.2 },
  
  optionsGrid: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', marginLeft: 38 },
  optionItem: { width: '48%', padding: 14, borderRadius: 14, borderWidth: 1, borderColor: 'rgba(255,255,255,0.08)', backgroundColor: 'rgba(255,255,255,0.02)', flexDirection: 'row', alignItems: 'center', marginBottom: 12 },
  optionCorrect: { borderColor: theme.primary, backgroundColor: 'rgba(195, 192, 255, 0.08)' },
  optionKey: { color: theme.onSurfaceVariant, fontSize: 15, fontWeight: '800', width: 28 },
  optionVal: { color: theme.onSurface, fontSize: 14, flex: 1, fontWeight: '500' },
  
  answerKeyBox: { marginLeft: 38, backgroundColor: 'rgba(0,0,0,0.4)', padding: 16, borderRadius: 14, borderWidth: 1, borderColor: 'rgba(255,255,255,0.08)' },
  answerKeyTitle: { color: theme.onSurfaceVariant, fontSize: 10, fontWeight: '700', textTransform: 'uppercase' },
  answerKeyText: { color: theme.onSurfaceVariant, fontSize: 13 },
  
  bottomAction: { position: 'absolute', bottom: 24, alignSelf: 'center', width: '90%', maxWidth: 600, backgroundColor: 'rgba(32, 31, 31, 0.9)', borderRadius: 30, borderWidth: 1, borderColor: theme.border, paddingHorizontal: 16, paddingVertical: 12, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', shadowColor: '#000', shadowOffset: {width: 0, height: 10}, shadowOpacity: 0.5, shadowRadius: 20 },
  statsRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  statsVal: { color: theme.onSurface, fontSize: 18, fontWeight: '700' },
  statsLbl: { color: theme.onSurfaceVariant, fontSize: 12 },
  divider: { width: 1, height: 16, backgroundColor: 'rgba(255,255,255,0.2)', marginHorizontal: 4 },
  publishBtn: { width: 48, height: 48, backgroundColor: theme.primaryContainer, borderRadius: 24, alignItems: 'center', justifyContent: 'center' },
  
  editInput: { backgroundColor: 'rgba(0,0,0,0.5)', borderWidth: 1, borderColor: theme.border, borderRadius: 8, padding: 12, color: theme.onSurface, fontSize: 15 },
  cancelEditBtn: { paddingHorizontal: 16, paddingVertical: 8 },
  cancelEditBtnText: { color: theme.error, fontWeight: '600' },
  saveEditBtn: { backgroundColor: theme.primaryContainer, paddingHorizontal: 16, paddingVertical: 8, borderRadius: 8 },
  saveEditBtnText: { color: theme.onPrimaryContainer, fontWeight: '700' },
});
