import React, { useState, useEffect } from 'react';
import { 
  View, Text, StyleSheet, ScrollView, TouchableOpacity, ActivityIndicator, 
  Alert, Dimensions, TextInput
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { MaterialIcons, Feather } from '@expo/vector-icons';
import Animated, { FadeInRight, FadeOutLeft, FadeInDown, FadeIn, FadeOut, Easing, withRepeat, withTiming, useSharedValue, useAnimatedStyle, withSequence } from 'react-native-reanimated';
import { supabase } from '../../lib/supabase';
import { evaluateShortAnswer, generateRemedialQuestion } from '../../lib/groq';
import { LinearGradient } from 'expo-linear-gradient';
import AsyncStorage from '@react-native-async-storage/async-storage';

const theme = {
  background: '#131313',
  surface: '#1c1b1b',
  surfaceContainer: '#201f1f',
  surfaceContainerLowest: '#131313',
  surfaceContainerHigh: '#2a2a2a',
  primary: '#c3c0ff',
  primaryContainer: '#4f46e5',
  onPrimaryContainer: '#e0e0ff',
  secondary: '#4edea3',
  tertiary: '#ffb95f',
  error: '#ffb4ab',
  success: '#4edea3',
  onSurface: '#e5e2e1',
  onSurfaceVariant: '#c7c4d8',
  border: 'rgba(255,255,255,0.08)',
};

const { width } = Dimensions.get('window');

const PulseBadge = ({ children }) => {
  const pulseVal = useSharedValue(1);
  const opacityVal = useSharedValue(1);

  useEffect(() => {
    pulseVal.value = withRepeat(withSequence(
      withTiming(1.05, { duration: 1000, easing: Easing.inOut(Easing.ease) }),
      withTiming(1, { duration: 1000, easing: Easing.inOut(Easing.ease) })
    ), -1, true);
    opacityVal.value = withRepeat(withSequence(
      withTiming(0.7, { duration: 1000, easing: Easing.inOut(Easing.ease) }),
      withTiming(1, { duration: 1000, easing: Easing.inOut(Easing.ease) })
    ), -1, true);
  }, []);

  const animatedStyle = useAnimatedStyle(() => ({
    transform: [{ scale: pulseVal.value }],
    opacity: opacityVal.value,
    shadowColor: theme.primary,
    shadowOffset: { width: 0, height: 0 },
    shadowOpacity: 0.5,
    shadowRadius: 10 * pulseVal.value
  }));

  return (
    <Animated.View style={[styles.aiBadgeOuter, animatedStyle]}>
      {children}
    </Animated.View>
  );
};

export default function ActiveTestEngine({ navigation, route }) {
  const insets = useSafeAreaInsets();
  const { testId, creationMethod } = route.params;
  const [currentUser, setCurrentUser] = useState(null);
  const [testData, setTestData] = useState(null);
  const [questions, setQuestions] = useState([]);
  
  const [currentQIndex, setCurrentQIndex] = useState(0);
  const [selectedOption, setSelectedOption] = useState(null);
  const [studentAnswers, setStudentAnswers] = useState([]);
  
  const [timeLeft, setTimeLeft] = useState(0);
  const [isLoading, setIsLoading] = useState(true);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const [allQuestions, setAllQuestions] = useState([]);
  const [flaggedQuestions, setFlaggedQuestions] = useState([]);
  
  const [isReviewMode, setIsReviewMode] = useState(false);
  const [addedTimeNotice, setAddedTimeNotice] = useState(false);
  const [showAiIntervention, setShowAiIntervention] = useState(false);

  useEffect(() => {
    const init = async () => {
      const userStr = await AsyncStorage.getItem('currentUser');
      if (userStr) {
        const user = JSON.parse(userStr);
        setCurrentUser(user);
        
        const { data: testInfo } = await supabase.from('tests').select('*').eq('id', testId).single();
        setTestData(testInfo);
        setTimeLeft(testInfo.duration_minutes * 60);

        let query = supabase.from('questions').select('*').eq('test_id', testId).order('created_at');
        const { data: qData } = await query;
        if (qData) {
           setAllQuestions(qData);
           if (creationMethod === 'Exply AI') {
             // Show all approved questions exactly as they were approved, without changing.
             setQuestions(qData);
           } else {
             // Shuffle for manual tests
             const shuffled = [...qData].sort(() => Math.random() - 0.5);
             setQuestions(shuffled);
           }
        }
      }
      setIsLoading(false);
    };
    init();
  }, [testId]);

  useEffect(() => {
    if (timeLeft <= 0 && !isLoading && !isSubmitting) {
      handleSubmit();
      return;
    }
    const timer = setInterval(() => {
      setTimeLeft(prev => prev - 1);
    }, 1000);
    return () => clearInterval(timer);
  }, [timeLeft, isLoading, isSubmitting]);

  const formatTime = (seconds) => {
    const m = Math.floor(seconds / 60);
    const s = seconds % 60;
    return `${m.toString().padStart(2, '0')}:${s.toString().padStart(2, '0')}`;
  };

  const processNextQuestion = () => {
    if (currentQIndex < questions.length - 1) {
      setCurrentQIndex(prev => prev + 1);
      setSelectedOption(null);
    } else {
      setIsReviewMode(true);
    }
  };

  const handleNext = async () => {
    const currentQ = questions[currentQIndex];
    
    // Save answer locally
    let isCorrect = false;
    let evalFeedback = null;
    
    const isMCQ = ['MCQ', 'Multiple Choice', 'True/False'].includes(currentQ.type) || ['MCQ', 'Multiple Choice', 'True/False'].includes(currentQ.question_type);

    if (!isMCQ) {
       setShowAiIntervention(true);
       const evalResult = await evaluateShortAnswer(currentQ.content, selectedOption, currentQ.correct_answers?.[0] || '');
       isCorrect = evalResult.isCorrect;
       evalFeedback = evalResult.feedback;
       setShowAiIntervention(false);
    } else {
       isCorrect = currentQ.correct_answers?.includes(selectedOption);
    }
    
    const answerData = {
       question_id: currentQ.id,
       student_response: selectedOption,
       is_correct: isCorrect,
       awarded_marks: isCorrect ? (currentQ.marks || 2) : 0,
       difficulty: currentQ.difficulty,
       feedback: evalFeedback,
       // Store remedial question data so we can show it in review
       _questionContent: currentQ.content,
       _questionOptions: currentQ.options,
       _correctAnswers: currentQ.correct_answers,
       _isRemedial: currentQ.id.toString().startsWith('ai-rem-'),
       _marks: currentQ.marks || 2
    };
    
    setStudentAnswers(prev => {
       const existingIdx = prev.findIndex(a => a.question_id === currentQ.id);
       if (existingIdx > -1) {
          const newArr = [...prev];
          newArr[existingIdx] = answerData;
          return newArr;
       }
       return [...prev, answerData];
    });

    // Generate remedial question only for Exply AI tests, wrong answers, and non-remedial questions
    if (creationMethod === 'Exply AI' && !isCorrect && !currentQ.id.toString().startsWith('ai-rem-')) {
       // Prevent duplicate remedial questions — check if we already have a remedial for this question's content
       const contentNorm = (currentQ.content || '').toLowerCase().trim();
       const alreadyHasRemedial = questions.some(q => 
          q.id.toString().startsWith('ai-rem-') && 
          q._parentContent && q._parentContent.toLowerCase().trim() === contentNorm
       );
       
       if (!alreadyHasRemedial) {
          setShowAiIntervention(true);
          try {
              const remQ = await generateRemedialQuestion(currentQ.content, testData?.topic || testData?.subject || "general topic");
              if (remQ && remQ.options && remQ.content) {
                  remQ.id = 'ai-rem-' + Date.now();
                  remQ.type = 'Multiple Choice';
                  remQ.marks = remQ.marks || 2;
                  remQ._parentContent = currentQ.content; // Track what question spawned this
                  
                  const newQs = [...questions];
                  newQs.splice(currentQIndex + 1, 0, remQ);
                  setQuestions(newQs);
              }
          } catch (e) {
              console.error("AI Remedial failed:", e);
          }
          setShowAiIntervention(false);
       }
    }

    processNextQuestion();
  };

  const toggleFlag = () => {
    if (!currentQ) return;
    if (flaggedQuestions.includes(currentQ.id)) {
      setFlaggedQuestions(flaggedQuestions.filter(id => id !== currentQ.id));
    } else {
      setFlaggedQuestions([...flaggedQuestions, currentQ.id]);
    }
  };

  const handlePrev = () => {
    if (currentQIndex > 0) {
      setCurrentQIndex(prev => prev - 1);
      const prevAns = studentAnswers.find(a => a.question_id === questions[currentQIndex - 1].id);
      setSelectedOption(prevAns ? prevAns.student_response : null);
    }
  };

  const handleSubmit = async () => {
    if (studentAnswers.length < questions.length) {
      Alert.alert("Incomplete Test", `You must attend all ${questions.length} questions before submitting.`);
      return;
    }
    setIsSubmitting(true);
    
    try {
      // Calculate marks dynamically from all answered questions
      const obtainedMarks = studentAnswers.reduce((sum, ans) => sum + (ans.awarded_marks || 0), 0);
      const maxPossibleMarks = studentAnswers.reduce((sum, ans) => sum + (ans._marks || ans.marks || 2), 0);
      const mastery = maxPossibleMarks > 0 ? Math.round((obtainedMarks / maxPossibleMarks) * 100) : 0;
      
      const attemptPayload = {
         test_id: testId,
         student_id: currentUser.id,
         start_time: new Date(Date.now() - (testData.duration_minutes * 60 - timeLeft) * 1000).toISOString(),
         end_time: new Date().toISOString(),
         status: 'Approved',
         total_marks: obtainedMarks,
         mastery_percentage: mastery > 100 ? 100 : mastery,
         time_taken_seconds: testData.duration_minutes * 60 - timeLeft
      };

      const { data: attemptData, error: attemptErr } = await supabase
        .from('student_test_attempts')
        .insert(attemptPayload)
        .select()
        .single();
        
      if (attemptErr) throw attemptErr;

      // Save regular (non-remedial) answers to student_answers table
      const dbAnswers = studentAnswers.filter(a => !a.question_id.toString().startsWith('ai-rem')).map(a => ({
         attempt_id: attemptData.id,
         question_id: a.question_id,
         student_response: JSON.stringify(a.student_response),
         is_correct: a.is_correct,
         awarded_marks: a.awarded_marks,
         ai_evaluation_reason: a.feedback || null
      }));

      if (dbAnswers.length > 0) {
        await supabase.from('student_answers').insert(dbAnswers);
      }

      // Save AI remedial answers as metadata in the attempt record
      const remedialAnswers = studentAnswers.filter(a => a.question_id.toString().startsWith('ai-rem')).map(a => ({
        question_content: a._questionContent,
        options: a._questionOptions,
        correct_answers: a._correctAnswers,
        student_response: a.student_response,
        is_correct: a.is_correct,
        awarded_marks: a.awarded_marks,
        marks: a._marks || 2,
        difficulty: a.difficulty || 'Basic',
        feedback: a.feedback
      }));

      if (remedialAnswers.length > 0) {
        await supabase.from('student_test_attempts').update({
          ai_remedial_data: JSON.stringify(remedialAnswers)
        }).eq('id', attemptData.id);
      }

      // Update max_marks on the test to reflect actual total for this attempt
      await supabase.from('student_test_attempts').update({
        total_marks: obtainedMarks
      }).eq('id', attemptData.id);

      Alert.alert("Submitted", `Test evaluated successfully by Exply AI.\nScore: ${obtainedMarks}/${maxPossibleMarks}`);
      navigation.goBack();

    } catch (e) {
      Alert.alert("Error", e.message);
      setIsSubmitting(false);
    }
  };

  if (isLoading || !testData) {
    return (
      <View style={styles.loadingContainer}>
        <ActivityIndicator size="large" color={theme.primary} />
      </View>
    );
  }

  const currentQ = questions[currentQIndex];

  return (
    <View style={styles.container}>
      <LinearGradient colors={['rgba(79, 70, 229, 0.05)', 'transparent']} style={StyleSheet.absoluteFill} />
      
      {/* Top Header */}
      <View style={[styles.header, { paddingTop: Math.max(insets.top, 16) }]}>
         <View style={{flexDirection: 'row', alignItems: 'center'}}>
            <Text style={styles.brandTitle}>Schoolo</Text>
         </View>
         
         <View style={styles.headerCenter}>
            {creationMethod === 'Exply AI' && (
               <PulseBadge>
                  <MaterialIcons name="psychology" size={14} color={theme.primary} />
                  <Text style={styles.aiBadgeText}>Adaptive AI</Text>
               </PulseBadge>
            )}
         </View>

         <View style={{alignItems: 'flex-end', position: 'relative'}}>
            <View style={{flexDirection: 'row', alignItems: 'center', gap: 6}}>
               <Text style={[styles.timerText, timeLeft <= 60 && {color: theme.error}]}>{formatTime(timeLeft)}</Text>
               <MaterialIcons name="timer" size={20} color={timeLeft <= 60 ? theme.error : theme.onSurfaceVariant} />
            </View>
            {timeLeft <= 60 && timeLeft > 57 && (
               <Animated.Text entering={FadeInDown} exiting={FadeOut} style={styles.timeAlertNotice}>
                 Less than 1 min!
               </Animated.Text>
            )}
            {addedTimeNotice && (
               <Animated.Text entering={FadeInDown} exiting={FadeOut} style={styles.timeAddedNotice}>
                 +120 Seconds Added
               </Animated.Text>
            )}
         </View>
      </View>

      {/* Main Content */}
      <View style={{ flex: 1, paddingHorizontal: 16 }}>
         {isReviewMode ? (
            <ScrollView contentContainerStyle={styles.scrollContent} showsVerticalScrollIndicator={false}>
               <Animated.View entering={FadeInDown.duration(400)} style={styles.reviewContainer}>
                  <View style={styles.reviewIconBox}>
                     <MaterialIcons name="fact-check" size={48} color={theme.primary} />
                  </View>
                  <Text style={styles.reviewTitle}>Ready to Submit?</Text>
                  <Text style={styles.reviewDesc}>You have reached the end of the assessment. Review your summary below before final submission.</Text>

                  <View style={styles.glassCardFull}>
                     <View style={styles.statRow}>
                        <Text style={styles.statLabel}>Questions Attempted</Text>
                        <Text style={styles.statVal}>{studentAnswers.length} / {questions.length}</Text>
                     </View>
                     <View style={styles.divider} />
                     <View style={styles.statRow}>
                        <Text style={styles.statLabel}>Score</Text>
                        <Text style={styles.statVal}>
                          {studentAnswers.reduce((s, a) => s + (a.awarded_marks || 0), 0)}
                          {' / '}
                          {studentAnswers.reduce((s, a) => s + (a._marks || a.marks || 2), 0)}
                        </Text>
                     </View>
                     <View style={styles.divider} />
                     <View style={styles.statRow}>
                        <Text style={styles.statLabel}>AI Remedial Questions</Text>
                        <Text style={styles.statVal}>{studentAnswers.filter(a => a._isRemedial).length}</Text>
                     </View>
                     <View style={styles.divider} />
                     <View style={styles.statRow}>
                        <Text style={styles.statLabel}>Time Remaining</Text>
                        <Text style={styles.statVal}>{formatTime(timeLeft)}</Text>
                     </View>
                     <View style={styles.divider} />
                     <View style={styles.statRow}>
                        <Text style={styles.statLabel}>Evaluation Engine</Text>
                        <View style={{flexDirection: 'row', alignItems: 'center', gap: 4}}>
                           <MaterialIcons name="auto-awesome" size={14} color={theme.primary} />
                           <Text style={[styles.statVal, { color: theme.primary }]}>Exply AI</Text>
                        </View>
                     </View>
                  </View>

                  <TouchableOpacity style={styles.submitBtnLarge} onPress={handleSubmit} disabled={isSubmitting}>
                     {isSubmitting ? <ActivityIndicator color="#fff" /> : (
                        <>
                           <MaterialIcons name="send" size={20} color={theme.onPrimaryContainer} />
                           <Text style={styles.submitBtnTextLarge}>Confirm Final Submission</Text>
                        </>
                     )}
                  </TouchableOpacity>
                  
                  <TouchableOpacity style={{marginTop: 16}} onPress={() => setIsReviewMode(false)} disabled={isSubmitting}>
                     <Text style={{color: theme.onSurfaceVariant, fontSize: 14, fontWeight: '600'}}>Return to Test</Text>
                  </TouchableOpacity>
               </Animated.View>
            </ScrollView>
         ) : (
            <>
               <View style={styles.difficultyIndicators}>
                  <View style={[styles.diffPill, currentQ?.difficulty === 'Basic' ? styles.diffPillActive : null]}>
                     <Text style={[styles.diffPillText, currentQ?.difficulty === 'Basic' ? styles.diffPillTextActive : null]}>Basic</Text>
                  </View>
                  <View style={[styles.diffPill, currentQ?.difficulty === 'Intermediate' ? styles.diffPillActive : null]}>
                     <Text style={[styles.diffPillText, currentQ?.difficulty === 'Intermediate' ? styles.diffPillTextActive : null]}>Intermediate</Text>
                  </View>
                  <View style={[styles.diffPill, currentQ?.difficulty === 'Advanced' ? styles.diffPillActive : null]}>
                     <MaterialIcons name="bolt" size={12} color={currentQ?.difficulty === 'Advanced' ? theme.onPrimaryContainer : theme.onSurfaceVariant} style={{marginRight: 4}} />
                     <Text style={[styles.diffPillText, currentQ?.difficulty === 'Advanced' ? styles.diffPillTextActive : null]}>Advanced</Text>
                  </View>
               </View>

               <ScrollView contentContainerStyle={styles.scrollContent} showsVerticalScrollIndicator={false}>
                  {currentQ && (
                     <Animated.View key={currentQ.id} entering={FadeInRight} exiting={FadeOutLeft}>
                        <View style={styles.glassCardQuestion}>
                           <View style={{flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 24}}>
                              <Text style={styles.qProgressText}>QUESTION {currentQIndex + 1} OF {questions.length}</Text>
                              <TouchableOpacity><MaterialIcons name="volume-up" size={20} color={theme.onSurfaceVariant} /></TouchableOpacity>
                           </View>
                           <Text style={styles.qContentText}>{currentQ.content}</Text>
                        </View>

                        <View style={styles.optionsGrid}>
                           {(currentQ.options || []).map((opt, idx) => {
                              const labels = ['A', 'B', 'C', 'D'];
                              const isSelected = selectedOption === opt;
                              return (
                                 <TouchableOpacity 
                                    key={idx} 
                                    style={[styles.optionCard, isSelected && styles.optionCardSelected]} 
                                    onPress={() => setSelectedOption(opt)}
                                    activeOpacity={0.7}
                                 >
                                    <View style={[styles.optionLabelBox, isSelected && styles.optionLabelBoxSelected]}>
                                       {isSelected ? (
                                          <MaterialIcons name="check" size={16} color={theme.onPrimaryContainer} />
                                       ) : (
                                          <Text style={styles.optionLabelText}>{labels[idx] || (idx+1)}</Text>
                                       )}
                                    </View>
                                    <Text style={[styles.optionContentText, isSelected && {color: theme.onSurface}]}>{opt}</Text>
                                 </TouchableOpacity>
                              );
                           })}
                        </View>
                        <View style={{ height: 120 }} />
                     </Animated.View>
                  )}
               </ScrollView>
            </>
         )}
      </View>

      {/* Floating Bottom Navigation */}
      {!isReviewMode && (
        <Animated.View entering={FadeInDown.delay(300)} style={[styles.floatingNav, { bottom: Math.max(insets.bottom, 24) }]}>
            <TouchableOpacity style={styles.navBtn} onPress={toggleFlag}>
               <MaterialIcons name="flag" size={20} color={flaggedQuestions.includes(currentQ?.id) ? theme.warning : theme.onSurfaceVariant} style={{marginBottom: 4}} />
               <Text style={[styles.navBtnText, flaggedQuestions.includes(currentQ?.id) && {color: theme.warning}]}>FLAG</Text>
            </TouchableOpacity>
            <View style={styles.navDivider} />
            <TouchableOpacity style={[styles.navBtn, currentQIndex === 0 && {opacity: 0.5}]} onPress={handlePrev} disabled={currentQIndex === 0}>
               <MaterialIcons name="arrow-back" size={20} color={theme.onSurfaceVariant} style={{marginBottom: 4}} />
               <Text style={styles.navBtnText}>PREV</Text>
            </TouchableOpacity>
            <TouchableOpacity style={[styles.navBtn, !selectedOption && {opacity: 0.5}]} onPress={handleNext} disabled={!selectedOption}>
               <MaterialIcons name="arrow-forward" size={20} color={!selectedOption ? theme.onSurfaceVariant : theme.primary} style={{marginBottom: 4}} />
               <Text style={[styles.navBtnText, selectedOption && {color: theme.primary}]}>NEXT</Text>
            </TouchableOpacity>
        </Animated.View>
      )}

      {/* AI Intervention Overlay */}
      {showAiIntervention && (
         <View style={styles.overlayContainer}>
            <Animated.View entering={FadeInDown.duration(400)} exiting={FadeOut.duration(300)} style={styles.overlayCard}>
               <View style={styles.overlayAnimPlaceholder}>
                  <View style={[StyleSheet.absoluteFill, { backgroundColor: 'rgba(79, 70, 229, 0.2)' }]} />
                  <LinearGradient colors={['#1c1b1b', 'transparent']} style={StyleSheet.absoluteFill} start={{x:0,y:1}} end={{x:0,y:0}} />
               </View>
               <View style={styles.overlayContent}>
                  <PulseBadge>
                     <MaterialIcons name="psychology" size={24} color={theme.primary} />
                  </PulseBadge>
                  <Text style={styles.overlayTitle}>Analyzing Response...</Text>
                  <Text style={styles.overlayDesc}>Generating personalized follow-up question to solidify foundational understanding.</Text>
                  <View style={styles.progressBarBg}>
                     <Animated.View style={styles.progressBarFill} />
                  </View>
               </View>
            </Animated.View>
         </View>
      )}

    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: theme.surfaceContainerLowest },
  loadingContainer: { flex: 1, backgroundColor: theme.surfaceContainerLowest, justifyContent: 'center', alignItems: 'center' },
  
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 24, paddingBottom: 16, zIndex: 40 },
  brandTitle: { color: theme.primary, fontSize: 20, fontWeight: '700', letterSpacing: -0.5 },
  headerCenter: { position: 'absolute', left: 0, right: 0, alignItems: 'center', justifyContent: 'center', zIndex: -1 },
  aiBadgeOuter: { flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: 'rgba(79, 70, 229, 0.2)', paddingHorizontal: 12, paddingVertical: 6, borderRadius: 20, borderWidth: 1, borderColor: 'rgba(79, 70, 229, 0.5)' },
  aiBadgeText: { color: theme.primary, fontSize: 10, fontWeight: '700', textTransform: 'uppercase', letterSpacing: 0.5 },
  timerText: { color: theme.onSurface, fontSize: 20, fontWeight: '700', fontVariant: ['tabular-nums'] },
  timeAddedNotice: { position: 'absolute', top: 30, right: 0, color: theme.tertiary, fontSize: 10, fontWeight: '700', textTransform: 'uppercase', textShadowColor: 'rgba(255, 185, 95, 0.6)', textShadowOffset: {width:0, height:0}, textShadowRadius: 8 },
  timeAlertNotice: { position: 'absolute', top: 30, right: 0, color: theme.error, fontSize: 10, fontWeight: '700', textTransform: 'uppercase', textShadowColor: 'rgba(255, 180, 171, 0.6)', textShadowOffset: {width:0, height:0}, textShadowRadius: 8 },

  difficultyIndicators: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(23, 23, 23, 0.6)', borderRadius: 24, padding: 6, alignSelf: 'center', marginBottom: 32, borderWidth: 1, borderColor: theme.border },
  diffPill: { paddingHorizontal: 16, paddingVertical: 6, borderRadius: 20, flexDirection: 'row', alignItems: 'center' },
  diffPillActive: { backgroundColor: theme.primaryContainer, shadowColor: theme.primaryContainer, shadowOffset: {width: 0, height: 4}, shadowOpacity: 0.3, shadowRadius: 8 },
  diffPillText: { color: theme.onSurfaceVariant, fontSize: 10, fontWeight: '700', textTransform: 'uppercase' },
  diffPillTextActive: { color: theme.onPrimaryContainer },

  scrollContent: { paddingBottom: 120 },
  
  glassCardQuestion: { backgroundColor: 'rgba(23, 23, 23, 0.6)', borderRadius: 24, padding: 32, borderWidth: 1, borderColor: theme.border, marginBottom: 24 },
  qProgressText: { color: theme.onSurfaceVariant, fontSize: 10, fontWeight: '700', textTransform: 'uppercase', letterSpacing: 1 },
  qContentText: { color: theme.onSurface, fontSize: 24, fontWeight: '600', lineHeight: 36 },

  optionsGrid: { gap: 16 },
  optionCard: { flexDirection: 'row', alignItems: 'flex-start', padding: 24, backgroundColor: 'rgba(23, 23, 23, 0.6)', borderRadius: 16, borderWidth: 1, borderColor: theme.border },
  optionCardSelected: { borderColor: theme.primary, backgroundColor: 'rgba(79, 70, 229, 0.1)' },
  optionLabelBox: { width: 32, height: 32, borderRadius: 16, borderWidth: 1, borderColor: theme.onSurfaceVariant, justifyContent: 'center', alignItems: 'center', marginRight: 16, marginTop: 2 },
  optionLabelBoxSelected: { backgroundColor: theme.primaryContainer, borderColor: theme.primaryContainer },
  optionLabelText: { color: theme.onSurfaceVariant, fontSize: 12, fontWeight: '700' },
  optionContentText: { color: theme.onSurfaceVariant, fontSize: 16, flex: 1, lineHeight: 24 },

  textInputContainer: { backgroundColor: 'rgba(23, 23, 23, 0.6)', borderRadius: 16, borderWidth: 1, borderColor: theme.border, padding: 16 },
  shortAnswerInput: { color: theme.onSurface, fontSize: 16, minHeight: 120, textAlignVertical: 'top' },

  floatingNav: { position: 'absolute', bottom: 24, alignSelf: 'center', flexDirection: 'row', alignItems: 'center', backgroundColor: 'rgba(23, 23, 23, 0.8)', borderRadius: 30, paddingHorizontal: 16, paddingVertical: 12, borderWidth: 1, borderColor: theme.border, shadowColor: '#000', shadowOffset: {width: 0, height: 10}, shadowOpacity: 0.5, shadowRadius: 20 },
  navBtn: { alignItems: 'center', justifyContent: 'center', width: 64 },
  navDivider: { width: 1, height: 32, backgroundColor: theme.border },
  navBtnText: { color: theme.onSurfaceVariant, fontSize: 10, fontWeight: '700', letterSpacing: 1 },

  // Overlay
  overlayContainer: { ...StyleSheet.absoluteFillObject, backgroundColor: 'rgba(0,0,0,0.6)', justifyContent: 'center', alignItems: 'center', zIndex: 100 },
  overlayCard: { width: '90%', maxWidth: 400, backgroundColor: theme.surface, borderRadius: 24, overflow: 'hidden', borderWidth: 1, borderColor: 'rgba(79, 70, 229, 0.3)', shadowColor: theme.primaryContainer, shadowOffset: {width: 0, height: 0}, shadowOpacity: 0.2, shadowRadius: 40 },
  overlayAnimPlaceholder: { height: 160, width: '100%', position: 'relative' },
  overlayContent: { padding: 24, alignItems: 'center', marginTop: -32, zIndex: 10 },
  overlayTitle: { color: theme.onSurface, fontSize: 20, fontWeight: '700', marginBottom: 8, marginTop: 16 },
  overlayDesc: { color: theme.onSurfaceVariant, fontSize: 14, textAlign: 'center', marginBottom: 24, lineHeight: 22 },
  progressBarBg: { width: '100%', height: 6, backgroundColor: theme.surfaceContainerHigh, borderRadius: 3, overflow: 'hidden' },
  progressBarFill: { height: '100%', width: '50%', backgroundColor: theme.primary, borderRadius: 3 }, // In real app, animate width

  // Review Mode
  reviewContainer: { alignItems: 'center', paddingTop: 40 },
  reviewIconBox: { width: 80, height: 80, borderRadius: 40, backgroundColor: 'rgba(79, 70, 229, 0.1)', justifyContent: 'center', alignItems: 'center', marginBottom: 24 },
  reviewTitle: { color: theme.onSurface, fontSize: 28, fontWeight: '700', marginBottom: 8 },
  reviewDesc: { color: theme.onSurfaceVariant, fontSize: 16, textAlign: 'center', paddingHorizontal: 32, lineHeight: 24, marginBottom: 32 },
  glassCardFull: { width: '100%', backgroundColor: 'rgba(23, 23, 23, 0.6)', borderRadius: 24, padding: 24, borderWidth: 1, borderColor: theme.border, marginBottom: 32 },
  statRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingVertical: 12 },
  statLabel: { color: theme.onSurfaceVariant, fontSize: 16 },
  statVal: { color: theme.onSurface, fontSize: 18, fontWeight: '700' },
  divider: { height: 1, backgroundColor: theme.border },
  submitBtnLarge: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, backgroundColor: theme.primaryContainer, width: '100%', paddingVertical: 18, borderRadius: 16, shadowColor: theme.primaryContainer, shadowOffset: {width: 0, height: 4}, shadowOpacity: 0.3, shadowRadius: 10 },
  submitBtnTextLarge: { color: theme.onPrimaryContainer, fontSize: 16, fontWeight: '700' }
});
