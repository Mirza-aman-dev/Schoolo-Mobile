import React, { useState, useEffect } from 'react';
import { 
  View, Text, StyleSheet, ScrollView, TouchableOpacity, ActivityIndicator, 
  Alert, Image, TextInput
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { MaterialIcons, Feather } from '@expo/vector-icons';
import Animated, { FadeInDown, Layout, FadeIn } from 'react-native-reanimated';
import { LinearGradient } from 'expo-linear-gradient';
import { supabase } from '../../lib/supabase';
import { generateAnswerEvaluation } from '../../lib/groq';

const theme = {
  background: '#131313',
  surface: '#1c1b1b',
  surfaceContainer: '#201f1f',
  surfaceContainerHigh: '#2a2a2a',
  primary: '#c3c0ff',
  primaryContainer: '#4f46e5',
  secondary: '#4edea3',
  tertiary: '#ffb95f',
  error: '#ffb4ab',
  success: '#4edea3',
  onSurface: '#e5e2e1',
  onSurfaceVariant: '#c7c4d8',
  border: 'rgba(255,255,255,0.08)',
};

const ExpandableQuestionCard = ({ ans, idx, onUpdateMarks, isRemedial = false }) => {
  const [expanded, setExpanded] = useState(idx === 0);
  const [evalText, setEvalText] = useState(ans.ai_evaluation_reason || null);
  const [isEvalLoading, setIsEvalLoading] = useState(false);

  useEffect(() => {
    if (expanded && !evalText && !isEvalLoading) {
      const fetchEval = async () => {
        setIsEvalLoading(true);
        try {
          const qText = ans.questions?.content;
          const expected = ans.questions?.correct_answers?.[0];
          const given = ans.student_response?.replace(/"/g, '');
          const isCorrect = ans.is_correct;
          const result = await generateAnswerEvaluation(qText, expected, given, isCorrect);
          setEvalText(result);
          await supabase.from('student_answers').update({ ai_evaluation_reason: result }).eq('id', ans.id);
        } catch (e) {
          console.error(e);
        } finally {
          setIsEvalLoading(false);
        }
      };
      fetchEval();
    }
  }, [expanded, evalText]);

  return (
    <Animated.View layout={Layout.springify()} style={[styles.qCardWrapper, expanded && { borderColor: 'rgba(195,192,255,0.2)' }]}>
      <TouchableOpacity style={styles.qCardHeader} onPress={() => setExpanded(!expanded)} activeOpacity={0.7}>
         <View style={[styles.qIndexBox, expanded && { borderColor: 'rgba(195,192,255,0.5)' }]}>
            <Text style={styles.qIndexText}>Q{idx + 1}</Text>
         </View>
         <View style={{ flex: 1, paddingRight: 16 }}>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
               <View style={{ flexDirection: 'row', gap: 8 }}>
                  <View style={styles.marksBadge}>
                     <TextInput 
                        style={[styles.marksBadgeText, { minWidth: 20, textAlign: 'center', backgroundColor: 'rgba(255,255,255,0.1)', borderRadius: 4, paddingHorizontal: 4 }]} 
                        keyboardType="numeric"
                        defaultValue={String(ans.awarded_marks || 0)}
                        onEndEditing={(e) => {
                           const val = parseFloat(e.nativeEvent.text);
                           if (!isNaN(val) && val >= 0 && onUpdateMarks) {
                              onUpdateMarks(ans.id, val, isRemedial, idx);
                           }
                        }}
                     />
                     <Text style={styles.marksBadgeText}>/{ans.questions?.marks} Marks</Text>
                  </View>
                  <View style={[styles.statusBadge, { borderColor: ans.is_correct ? 'rgba(78,222,163,0.2)' : 'rgba(255,180,171,0.2)' }]}>
                     <MaterialIcons name={ans.is_correct ? "check-circle" : "warning"} size={14} color={ans.is_correct ? theme.success : theme.error} />
                     <Text style={[styles.statusBadgeText, { color: ans.is_correct ? theme.success : theme.error }]}>
                       {ans.is_correct ? 'Verified' : 'Partial/Incorrect'}
                     </Text>
                  </View>
               </View>
               <MaterialIcons name={expanded ? "expand-less" : "expand-more"} size={24} color={theme.onSurfaceVariant} />
            </View>
            <Text style={styles.qContentText} numberOfLines={expanded ? undefined : 2}>{ans.questions?.content}</Text>
         </View>
      </TouchableOpacity>

      {expanded && (
         <Animated.View entering={FadeIn.duration(300)} style={styles.qCardBody}>
            <View style={styles.answersGrid}>
               <View style={styles.answerBox}>
                  <View style={{flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 12}}>
                     <MaterialIcons name="person" size={16} color={theme.onSurfaceVariant} />
                     <Text style={styles.boxLabel}>Student Answer</Text>
                  </View>
                  <View style={styles.boxInner}>
                     <Text style={styles.studentAnsText}>{ans.student_response?.replace(/"/g, '') || "No response"}</Text>
                  </View>
               </View>

               {!ans.is_correct && (
                 <View style={styles.answerBox}>
                    <View style={{flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 12}}>
                       <MaterialIcons name="check-circle" size={16} color={theme.onSurfaceVariant} />
                       <Text style={styles.boxLabel}>Expected Answer</Text>
                    </View>
                    <View style={styles.boxInner}>
                       <Text style={styles.expectedAnsText}>{ans.questions?.correct_answers?.[0]}</Text>
                    </View>
                 </View>
               )}
            </View>

            <View style={styles.aiEvalSection}>
               <View style={styles.aiEvalHighlight} />
               <View style={{flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 8}}>
                  <MaterialIcons name="auto-awesome" size={16} color={theme.primary} />
                  <Text style={styles.aiEvalLabel}>AI Evaluation</Text>
               </View>
               {isEvalLoading ? (
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                     <ActivityIndicator size="small" color={theme.primary} />
                     <Text style={[styles.aiEvalText, { color: theme.onSurfaceVariant }]}>Analyzing response...</Text>
                  </View>
               ) : (
                  <Text style={styles.aiEvalText}>
                     {evalText}
                  </Text>
               )}
            </View>
         </Animated.View>
      )}
    </Animated.View>
  );
};

export default function StudentAttemptReview({ navigation, route }) {
  const { attemptId } = route.params;
  const insets = useSafeAreaInsets();
  const [attemptData, setAttemptData] = useState(null);
  const [answers, setAnswers] = useState([]);
  const [remedialAnswers, setRemedialAnswers] = useState([]);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    const fetchDetails = async () => {
      try {
        const { data: attData, error: attErr } = await supabase
          .from('student_test_attempts')
          .select('*, students(full_name, roll_number), tests(max_marks)')
          .eq('id', attemptId)
          .single();
        if (attErr) throw attErr;
        setAttemptData(attData);

        // Parse AI remedial data if available
        if (attData.ai_remedial_data) {
          try {
            const remData = typeof attData.ai_remedial_data === 'string' 
              ? JSON.parse(attData.ai_remedial_data) 
              : attData.ai_remedial_data;
            setRemedialAnswers(remData || []);
          } catch (e) {
            console.error('Failed to parse remedial data:', e);
          }
        }

        const { data: ansData, error: ansErr } = await supabase
          .from('student_answers')
          .select('*, questions(content, marks, difficulty, concept_tag, explanation, correct_answers)')
          .eq('attempt_id', attemptId)
          .order('created_at');
        if (ansErr) throw ansErr;
        setAnswers(ansData || []);
      } catch (e) {
        Alert.alert("Error", e.message);
      }
      setIsLoading(false);
    };
    fetchDetails();
  }, [attemptId]);

  if (isLoading || !attemptData) {
    return (
      <View style={styles.loadingContainer}>
        <ActivityIndicator size="large" color={theme.primary} />
      </View>
    );
  }

  const handleApprove = async () => {
    try {
      setIsLoading(true);
      const { error } = await supabase.from('student_test_attempts').update({ status: 'Approved' }).eq('id', attemptId);
      if (error) throw error;
      setAttemptData({ ...attemptData, status: 'Approved' });
      Alert.alert("Success", "Evaluation approved and finalized.");
    } catch (e) {
      Alert.alert("Error", e.message);
    } finally {
      setIsLoading(false);
    }
  };
  const handleUpdateMarks = async (answerId, newMarks, isRemedial, index) => {
    try {
      if (isRemedial) {
         const targetIdx = index - answers.length;
         const updated = [...remedialAnswers];
         if (updated[targetIdx]) {
           updated[targetIdx].awarded_marks = newMarks;
           setRemedialAnswers(updated);
           await supabase.from('student_test_attempts').update({ ai_remedial_data: JSON.stringify(updated) }).eq('id', attemptId);
         }
      } else {
         const updated = answers.map(a => a.id === answerId ? { ...a, awarded_marks: newMarks } : a);
         setAnswers(updated);
         await supabase.from('student_answers').update({ awarded_marks: newMarks }).eq('id', answerId);
      }
      // Also update total attempt marks in background
      const totalObtained = (isRemedial ? answers : answers.map(a => a.id === answerId ? { ...a, awarded_marks: newMarks } : a)).reduce((s, a) => s + (a.awarded_marks || 0), 0) + 
                            (isRemedial ? (() => { const u=[...remedialAnswers]; u[index-answers.length].awarded_marks=newMarks; return u; })() : remedialAnswers).reduce((s, a) => s + (a.awarded_marks || 0), 0);
      const totalPossible = answers.reduce((s, a) => s + (a.questions?.marks || 2), 0) + remedialAnswers.reduce((s, a) => s + (a.marks || 2), 0);
      const percent = totalPossible > 0 ? Math.round((totalObtained / totalPossible) * 100) : 0;
      await supabase.from('student_test_attempts').update({ mastery_percentage: percent, total_marks: totalObtained }).eq('id', attemptId);
    } catch (e) {
      console.error(e);
      Alert.alert("Error", "Failed to update marks");
    }
  };
  // Calculate marks dynamically from actual answers
  const totalObtained = answers.reduce((s, a) => s + (a.awarded_marks || 0), 0) + remedialAnswers.reduce((s, a) => s + (a.awarded_marks || 0), 0);
  const totalPossible = answers.reduce((s, a) => s + (a.questions?.marks || 2), 0) + remedialAnswers.reduce((s, a) => s + (a.marks || 2), 0);
  const percent = totalPossible > 0 ? Math.round((totalObtained / totalPossible) * 100) : 0;

  return (
    <View style={styles.container}>
      <LinearGradient colors={['rgba(79, 70, 229, 0.05)', 'transparent']} style={StyleSheet.absoluteFill} />
      
      <View style={[styles.header, { paddingTop: Math.max(insets.top, 16) }]}>
        <TouchableOpacity onPress={() => navigation.goBack()} style={styles.iconBtn}>
          <MaterialIcons name="arrow-back" size={24} color={theme.onSurfaceVariant} />
        </TouchableOpacity>
        <Text style={styles.headerTitle}>Test Review</Text>
        <TouchableOpacity 
          style={[styles.iconBtn, attemptData.status === 'Approved' && { backgroundColor: 'rgba(78, 222, 163, 0.1)' }]} 
          onPress={handleApprove}
          disabled={attemptData.status === 'Approved'}
        >
          <MaterialIcons name="check-circle" size={24} color={attemptData.status === 'Approved' ? theme.success : theme.onSurfaceVariant} />
        </TouchableOpacity>
      </View>

      <ScrollView contentContainerStyle={styles.scrollContent} showsVerticalScrollIndicator={false}>
        
        <Animated.View entering={FadeInDown.duration(400)} style={styles.summaryCard}>
           <View style={styles.studentProfileRow}>
              <View style={styles.avatarFallback}><Text style={styles.avatarInitials}>{attemptData.students?.full_name?.charAt(0)}</Text></View>
              <View style={{ flex: 1, marginLeft: 20 }}>
                 <Text style={styles.studentName}>{attemptData.students?.full_name}</Text>
                 <View style={{flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 4}}>
                    <View style={styles.rollBadge}><Text style={styles.rollBadgeText}>#{attemptData.students?.roll_number}</Text></View>
                 </View>
              </View>
           </View>

           <View style={styles.metricsGrid}>
               <View style={styles.metricBox}>
                  <Text style={styles.metricLbl}>Marks</Text>
                  <Text style={[styles.metricVal, {color: theme.primary}]}>{totalObtained}/{totalPossible}</Text>
               </View>
              <View style={styles.metricBox}>
                 <Text style={styles.metricLbl}>Percentage</Text>
                 <Text style={[styles.metricVal, {color: theme.success}]}>{percent}%</Text>
              </View>
              <View style={styles.metricBox}>
                 <Text style={styles.metricLbl}>Completion Time</Text>
                 <Text style={styles.metricVal}>{Math.round((attemptData.time_taken_seconds||0)/60)}m {((attemptData.time_taken_seconds||0)%60)}s</Text>
              </View>
              <View style={[styles.metricBox, styles.metricBoxGlow]}>
                 <Text style={styles.metricLbl}>AI Confidence</Text>
                 <View style={{flexDirection: 'row', alignItems: 'center', gap: 4}}>
                    <MaterialIcons name="psychology" size={18} color={theme.primary} />
                    <Text style={[styles.metricVal, {color: theme.primary}]}>94%</Text>
                 </View>
              </View>
           </View>
        </Animated.View>

        <View style={{ marginTop: 24, marginBottom: 24, flexDirection: 'row', alignItems: 'center', gap: 8 }}>
           <MaterialIcons name="psychology" size={24} color={theme.primary} />
           <Text style={styles.sectionTitle}>Detailed Analysis</Text>
        </View>

        <View style={styles.questionsList}>
           {answers.map((ans, idx) => (
              <ExpandableQuestionCard key={ans.id} ans={ans} idx={idx} onUpdateMarks={handleUpdateMarks} isRemedial={false} />
           ))}
           {remedialAnswers.length > 0 && (
              <>
                <View style={{ marginTop: 24, marginBottom: 16, flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                   <MaterialIcons name="psychology" size={20} color={theme.tertiary} />
                   <Text style={[styles.sectionTitle, { color: theme.tertiary, fontSize: 16 }]}>AI Remedial Questions</Text>
                </View>
                {remedialAnswers.map((rem, idx) => {
                  // Build a fake answer object compatible with ExpandableQuestionCard
                  const fakeAns = {
                    id: `rem-${idx}`,
                    student_response: JSON.stringify(rem.student_response),
                    is_correct: rem.is_correct,
                    awarded_marks: rem.awarded_marks || 0,
                    ai_evaluation_reason: rem.feedback || null,
                    questions: {
                      content: rem.question_content,
                      marks: rem.marks || 2,
                      difficulty: rem.difficulty || 'Basic',
                      correct_answers: rem.correct_answers,
                      concept_tag: 'AI Remedial'
                    }
                  };
                  return <ExpandableQuestionCard key={`rem-${idx}`} ans={fakeAns} idx={answers.length + idx} onUpdateMarks={handleUpdateMarks} isRemedial={true} />;
                })}
              </>
           )}
        </View>

        <View style={{ height: 100 }} />
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: theme.background },
  loadingContainer: { flex: 1, backgroundColor: theme.background, justifyContent: 'center', alignItems: 'center' },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 24, paddingBottom: 16, borderBottomWidth: 1, borderBottomColor: theme.border, backgroundColor: theme.surface },
  iconBtn: { padding: 8, borderRadius: 20 },
  headerTitle: { color: theme.onSurface, fontSize: 18, fontWeight: '700' },
  scrollContent: { padding: 16 },
  
  summaryCard: { backgroundColor: theme.surfaceContainer, borderRadius: 24, padding: 24, borderWidth: 1, borderColor: theme.border },
  studentProfileRow: { flexDirection: 'row', alignItems: 'center', marginBottom: 24 },
  avatar: { width: 80, height: 80, borderRadius: 40, borderWidth: 2, borderColor: 'rgba(195,192,255,0.2)' },
  avatarFallback: { width: 80, height: 80, borderRadius: 40, backgroundColor: theme.surfaceContainerHigh, justifyContent: 'center', alignItems: 'center', borderWidth: 2, borderColor: 'rgba(195,192,255,0.2)' },
  avatarInitials: { color: theme.onSurface, fontSize: 32, fontWeight: '700' },
  studentName: { color: theme.onSurface, fontSize: 24, fontWeight: '700' },
  rollBadge: { backgroundColor: theme.surfaceContainerHigh, paddingHorizontal: 8, paddingVertical: 4, borderRadius: 6 },
  rollBadgeText: { color: theme.onSurfaceVariant, fontSize: 12, fontWeight: '600' },
  
  metricsGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 12 },
  metricBox: { flex: 1, minWidth: '45%', backgroundColor: theme.surface, padding: 16, borderRadius: 12, borderWidth: 1, borderColor: theme.border },
  metricBoxGlow: { backgroundColor: 'rgba(79, 70, 229, 0.1)', borderColor: 'rgba(195,192,255,0.1)' },
  metricLbl: { color: theme.onSurfaceVariant, fontSize: 12, marginBottom: 8 },
  metricVal: { color: theme.onSurface, fontSize: 20, fontWeight: '700' },

  sectionTitle: { color: theme.onSurface, fontSize: 20, fontWeight: '700' },
  
  questionsList: { gap: 16 },
  qCardWrapper: { backgroundColor: theme.surfaceContainer, borderRadius: 16, borderWidth: 1, borderColor: theme.border, overflow: 'hidden' },
  qCardHeader: { flexDirection: 'row', padding: 20, alignItems: 'flex-start' },
  qIndexBox: { width: 40, height: 40, borderRadius: 20, backgroundColor: theme.surfaceContainerHigh, justifyContent: 'center', alignItems: 'center', marginRight: 16, borderWidth: 1, borderColor: theme.border },
  qIndexText: { color: theme.onSurface, fontSize: 12, fontWeight: '700' },
  marksBadge: { backgroundColor: 'rgba(78, 222, 163, 0.1)', paddingHorizontal: 8, paddingVertical: 4, borderRadius: 6, borderWidth: 1, borderColor: 'rgba(78, 222, 163, 0.2)' },
  marksBadgeText: { color: theme.success, fontSize: 10, fontWeight: '700', textTransform: 'uppercase' },
  statusBadge: { flexDirection: 'row', alignItems: 'center', gap: 4, backgroundColor: theme.surfaceContainerHigh, paddingHorizontal: 8, paddingVertical: 4, borderRadius: 6, borderWidth: 1 },
  statusBadgeText: { fontSize: 10, fontWeight: '700', textTransform: 'uppercase' },
  qContentText: { color: theme.onSurface, fontSize: 16, lineHeight: 24 },
  
  qCardBody: { borderTopWidth: 1, borderTopColor: theme.border, backgroundColor: 'rgba(0,0,0,0.2)' },
  answersGrid: { padding: 20, paddingBottom: 0 },
  answerBox: { marginBottom: 20 },
  boxLabel: { color: theme.onSurfaceVariant, fontSize: 12, fontWeight: '700', textTransform: 'uppercase' },
  boxInner: { backgroundColor: theme.surface, padding: 16, borderRadius: 12, borderWidth: 1, borderColor: theme.border },
  studentAnsText: { color: theme.onSurface, fontSize: 14, lineHeight: 22 },
  expectedAnsText: { color: theme.onSurface, fontSize: 14, lineHeight: 22 },
  
  aiEvalSection: { margin: 20, marginTop: 0, padding: 20, backgroundColor: theme.surfaceContainerHigh, borderRadius: 12, borderWidth: 1, borderColor: 'rgba(195,192,255,0.1)', overflow: 'hidden' },
  aiEvalHighlight: { position: 'absolute', left: 0, top: 0, bottom: 0, width: 4, backgroundColor: theme.primaryContainer },
  aiEvalLabel: { color: theme.primary, fontSize: 12, fontWeight: '700', textTransform: 'uppercase' },
  aiEvalText: { color: theme.onSurfaceVariant, fontSize: 14, lineHeight: 22 },
});
