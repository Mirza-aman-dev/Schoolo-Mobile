import React, { useState, useEffect } from 'react';
import { 
  View, Text, StyleSheet, ScrollView, TouchableOpacity, ActivityIndicator,
  Dimensions 
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { MaterialIcons, Feather } from '@expo/vector-icons';
import Animated, { FadeInDown, FadeInRight, useSharedValue, useAnimatedStyle, useAnimatedProps, withTiming, withRepeat, Easing } from 'react-native-reanimated';
import { supabase } from '../../lib/supabase';
import { generateAcademicSummary } from '../../lib/groq';
import { LinearGradient } from 'expo-linear-gradient';
import Svg, { Circle } from 'react-native-svg';

const theme = {
  background: '#131313',
  surface: '#1c1b1b',
  surfaceContainer: '#201f1f',
  surfaceContainerHigh: '#2a2a2a',
  surfaceContainerHighest: '#353534',
  primary: '#c3c0ff',
  primaryContainer: '#4f46e5',
  secondary: '#4edea3',
  secondaryContainer: '#00a572',
  tertiary: '#ffb95f',
  tertiaryContainer: '#885500',
  error: '#ffb4ab',
  errorContainer: '#93000a',
  onSurface: '#e5e2e1',
  onSurfaceVariant: '#c7c4d8',
  border: 'rgba(255,255,255,0.08)',
};

const AnimatedCircle = Animated.createAnimatedComponent(Circle);

const CircularProgress = ({ percent }) => {
  const radius = 45;
  const strokeWidth = 8;
  const circumference = 2 * Math.PI * radius;
  const progress = useSharedValue(circumference);

  useEffect(() => {
    progress.value = withTiming(
      circumference - (percent / 100) * circumference, 
      { duration: 1500, easing: Easing.out(Easing.exp) }
    );
  }, [percent]);

  const animatedProps = useAnimatedProps(() => ({
    strokeDashoffset: progress.value
  }));

  return (
    <View style={styles.circularProgressContainer}>
      <Svg width="100%" height="100%" viewBox="0 0 100 100" style={{ transform: [{ rotate: '-90deg' }] }}>
        <Circle 
          cx="50" cy="50" r={radius} 
          stroke={theme.surfaceContainerHighest} 
          strokeWidth={strokeWidth} 
          fill="none" 
        />
        <AnimatedCircle 
          cx="50" cy="50" r={radius} 
          stroke={theme.primary} 
          strokeWidth={strokeWidth} 
          strokeDasharray={circumference}
          animatedProps={animatedProps}
          fill="none" 
          strokeLinecap="round"
        />
      </Svg>
      <View style={styles.circularProgressTextWrap}>
        <Text style={styles.circularProgressText}>{percent}<Text style={{fontSize: 20, color: theme.onSurfaceVariant}}>%</Text></Text>
      </View>
    </View>
  );
};

export default function ExplyAcademicSummary({ navigation, route }) {
  const { testId, attemptId } = route.params;
  const insets = useSafeAreaInsets();
  const [testData, setTestData] = useState(null);
  const [attemptData, setAttemptData] = useState(null);
  const [answers, setAnswers] = useState([]);
  const [aiSummary, setAiSummary] = useState(null);
  const [isLoading, setIsLoading] = useState(true);

  // Animated pulse for AI brain
  const pulseAnim = useSharedValue(1);

  useEffect(() => {
    pulseAnim.value = withRepeat(
      withTiming(1.1, { duration: 1500, easing: Easing.inOut(Easing.ease) }),
      -1, true
    );
    
    const fetchResults = async () => {
      try {
        const { data: testInfo } = await supabase.from('tests').select('*, topics(topic_name)').eq('id', testId).single();
        setTestData(testInfo);
        
        const { data: attemptInfo } = await supabase.from('student_test_attempts').select('*').eq('id', attemptId).single();
        setAttemptData(attemptInfo);
        
        const { data: answersData } = await supabase.from('student_answers').select('*, questions(content, marks, difficulty, concept_tag)').eq('attempt_id', attemptId);
        const ans = answersData || [];
        setAnswers(ans);
        
        const evaluationPayload = ans.map(a => ({
          question: a.questions?.content,
          concept: a.questions?.concept_tag || "General",
          student_answer: a.student_response,
          is_correct: a.is_correct
        }));
        
        // Pass the cleaned payload to AI (passing it as 'questions' parameter for backward compatibility with the groq.js signature)
        const aiRes = await generateAcademicSummary(testInfo.test_name, evaluationPayload, []);
        setAiSummary(aiRes);
        
      } catch (e) {
        console.warn(e);
      }
      setIsLoading(false);
    };
    fetchResults();
  }, [testId, attemptId]);

  const brainPulseStyle = useAnimatedStyle(() => ({
    transform: [{ scale: pulseAnim.value }],
    shadowRadius: 20 * pulseAnim.value,
    shadowOpacity: 0.5 * pulseAnim.value
  }));

  if (isLoading || !testData || !attemptData || !aiSummary) {
    return (
      <View style={styles.loadingContainer}>
        <ActivityIndicator size="large" color={theme.primary} />
        <Text style={{color: theme.primary, marginTop: 16}}>AI synthesizing academic profile...</Text>
      </View>
    );
  }

  // Dynamic marks calculation
  const obtainedMarks = answers.reduce((s, a) => s + (a.awarded_marks || 0), 0);
  const totalPossibleMarks = answers.reduce((s, a) => s + (a.questions?.marks || 2), 0);
  const masteryPercent = totalPossibleMarks > 0 ? Math.round((obtainedMarks / totalPossibleMarks) * 100) : (attemptData.mastery_percentage || 0);
  
  const correctCount = answers.filter(a => a.is_correct).length;
  const totalCount = answers.length;
  const timeTakenSecs = attemptData.time_taken_seconds || 0;
  
  // Group by concepts
  const conceptMastery = answers.reduce((acc, ans) => {
    const tag = ans.questions?.concept_tag || 'General Topic';
    if (!acc[tag]) acc[tag] = { correct: 0, total: 0 };
    acc[tag].total += 1;
    if (ans.is_correct) acc[tag].correct += 1;
    return acc;
  }, {});

  const concepts = Object.keys(conceptMastery).map(tag => ({
     tag,
     percent: Math.round((conceptMastery[tag].correct / conceptMastery[tag].total) * 100)
  }));

  const strengthsText = aiSummary.strengths?.length > 0 ? aiSummary.strengths.join(' • ') : "General competencies met.";
  const weaknessesText = aiSummary.weaknesses?.length > 0 ? aiSummary.weaknesses.join(' • ') : "No major gaps identified.";
  const confidenceScore = aiSummary.confidenceScore || masteryPercent;

  return (
    <View style={styles.container}>
      {/* Top Header */}
      <View style={[styles.header, { paddingTop: Math.max(insets.top, 16) }]}>
        <TouchableOpacity style={styles.backBtn} onPress={() => navigation.goBack()}>
          <MaterialIcons name="close" size={24} color={theme.onSurface} />
        </TouchableOpacity>
        <Text style={styles.headerTitle}>{testData.test_name}</Text>
        <View style={{width: 40}} />
      </View>

      <ScrollView contentContainerStyle={styles.scrollContent} showsVerticalScrollIndicator={false}>
        
        {/* AI Analysis Complete Header */}
        <Animated.View entering={FadeInDown.duration(400)} style={styles.aiBrainSection}>
           <View style={styles.brainWrapper}>
              <Animated.View style={[styles.brainInner, brainPulseStyle]}>
                 <LinearGradient colors={['rgba(79, 70, 229, 0.4)', 'transparent']} style={StyleSheet.absoluteFill} />
                 <MaterialIcons name="psychology" size={64} color={theme.primary} style={{opacity: 0.8}} />
              </Animated.View>
           </View>
           <Text style={styles.aiActiveTitle}>AI Analysis Complete</Text>
           <Text style={styles.aiActiveDesc}>Evaluated responses against core curriculum competencies.</Text>
        </Animated.View>

        {/* Real Score Overview */}
        <Animated.View entering={FadeInDown.duration(400).delay(100)} style={styles.glassPanel}>
           <Text style={styles.sectionTitle}>Performance Overview</Text>
           <View style={styles.overviewGrid}>
              <View style={styles.overviewItem}>
                 <View style={[styles.overviewIconBox, { backgroundColor: 'rgba(79, 70, 229, 0.15)' }]}>
                    <MaterialIcons name="assignment-turned-in" size={20} color={theme.primary} />
                 </View>
                 <Text style={styles.overviewValue}>{obtainedMarks}/{totalPossibleMarks}</Text>
                 <Text style={styles.overviewLabel}>Marks Obtained</Text>
              </View>
              <View style={styles.overviewItem}>
                 <View style={[styles.overviewIconBox, { backgroundColor: 'rgba(78, 222, 163, 0.15)' }]}>
                    <MaterialIcons name="check-circle" size={20} color={theme.secondary} />
                 </View>
                 <Text style={styles.overviewValue}>{correctCount}/{totalCount}</Text>
                 <Text style={styles.overviewLabel}>Correct Answers</Text>
              </View>
              <View style={styles.overviewItem}>
                 <View style={[styles.overviewIconBox, { backgroundColor: 'rgba(255, 185, 95, 0.15)' }]}>
                    <MaterialIcons name="timer" size={20} color={theme.tertiary} />
                 </View>
                 <Text style={styles.overviewValue}>{Math.floor(timeTakenSecs/60)}m {timeTakenSecs%60}s</Text>
                 <Text style={styles.overviewLabel}>Time Taken</Text>
              </View>
              <View style={styles.overviewItem}>
                 <View style={[styles.overviewIconBox, { backgroundColor: masteryPercent >= 70 ? 'rgba(78, 222, 163, 0.15)' : 'rgba(255, 180, 171, 0.15)' }]}>
                    <MaterialIcons name="speed" size={20} color={masteryPercent >= 70 ? theme.secondary : theme.error} />
                 </View>
                 <Text style={styles.overviewValue}>{masteryPercent}%</Text>
                 <Text style={styles.overviewLabel}>Mastery</Text>
              </View>
           </View>
        </Animated.View>

        {/* Metrics Grid */}
        <View style={styles.metricsGrid}>
           <Animated.View entering={FadeInRight.duration(500).delay(200)} style={styles.glassPanelHalf}>
              <View style={{ flexDirection: 'row', alignItems: 'center', marginBottom: 12, gap: 8 }}>
                <MaterialIcons name="analytics" size={18} color={theme.primary} />
                <Text style={styles.sectionTitle}>AI Confidence</Text>
              </View>
              <View style={{ alignItems: 'center', flex: 1, justifyContent: 'center' }}>
                 <CircularProgress percent={confidenceScore} />
              </View>
           </Animated.View>
           
           <Animated.View entering={FadeInRight.duration(500).delay(300)} style={styles.glassPanelHalf}>
              <Text style={styles.sectionTitle}>Concept Mastery</Text>
              <View style={{marginTop: 12, gap: 16}}>
                 {concepts.map((c, idx) => {
                    const color = c.percent >= 80 ? theme.secondary : (c.percent < 60 ? theme.error : theme.tertiary);
                    const label = c.percent >= 80 ? 'Excellent' : (c.percent < 60 ? 'Needs Review' : 'Good');
                    return (
                       <View key={idx}>
                          <View style={{flexDirection: 'row', justifyContent: 'space-between', marginBottom: 6}}>
                             <Text style={styles.conceptName} numberOfLines={1}>{c.tag}</Text>
                             <Text style={[styles.conceptLabel, {color}]}>{label}</Text>
                          </View>
                          <View style={styles.progressBarOuter}>
                             <View style={[styles.progressBarInner, {width: `${c.percent}%`, backgroundColor: color}]} />
                          </View>
                       </View>
                    );
                 })}
                 {concepts.length === 0 && (
                    <Text style={styles.conceptName}>No specific concepts tagged.</Text>
                 )}
              </View>
           </Animated.View>
        </View>

        {/* Analysis Cards */}
        <Animated.View entering={FadeInDown.duration(500).delay(400)} style={{gap: 16, marginBottom: 40}}>
           <Animated.View entering={FadeInDown.duration(600).delay(400)} style={styles.insightCard}>
              <LinearGradient colors={['rgba(78, 222, 163, 0.1)', 'transparent']} style={StyleSheet.absoluteFillObject} />
              <View style={styles.insightHeader}>
                 <View style={[styles.iconCircle, {backgroundColor: 'rgba(78, 222, 163, 0.2)'}]}>
                    <MaterialIcons name="thumb-up" size={20} color={theme.secondary} />
                 </View>
                 <Text style={styles.insightTitle}>Strengths Identified</Text>
              </View>
              {aiSummary.strengths?.map((item, idx) => (
                <View key={idx} style={styles.insightBulletRow}>
                  <View style={[styles.bulletPoint, { backgroundColor: theme.secondary }]} />
                  <Text style={styles.insightText}>{item}</Text>
                </View>
              ))}
           </Animated.View>

           <Animated.View entering={FadeInDown.duration(600).delay(500)} style={styles.insightCard}>
              <LinearGradient colors={['rgba(255, 185, 95, 0.1)', 'transparent']} style={StyleSheet.absoluteFillObject} />
              <View style={styles.insightHeader}>
                 <View style={[styles.iconCircle, {backgroundColor: 'rgba(255, 185, 95, 0.2)'}]}>
                    <MaterialIcons name="trending-up" size={20} color={theme.tertiary} />
                 </View>
                 <Text style={styles.insightTitle}>Areas for Improvement</Text>
              </View>
              {aiSummary.weaknesses?.map((item, idx) => (
                <View key={idx} style={styles.insightBulletRow}>
                  <View style={[styles.bulletPoint, { backgroundColor: theme.tertiary }]} />
                  <Text style={styles.insightText}>{item}</Text>
                </View>
              ))}
           </Animated.View>
        </Animated.View>
        
        <View style={{height: Math.max(insets.bottom, 40)}} />
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: theme.background },
  loadingContainer: { flex: 1, backgroundColor: theme.background, justifyContent: 'center', alignItems: 'center' },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 24, paddingBottom: 16, borderBottomWidth: 1, borderBottomColor: theme.border, backgroundColor: theme.surface },
  backBtn: { width: 40, height: 40, borderRadius: 20, backgroundColor: theme.surfaceContainer, justifyContent: 'center', alignItems: 'center' },
  headerTitle: { color: theme.primary, fontSize: 20, fontWeight: '700' },
  
  scrollContent: { padding: 16 },

  aiBrainSection: { backgroundColor: 'rgba(32, 31, 31, 0.6)', borderRadius: 24, padding: 32, alignItems: 'center', borderWidth: 1, borderColor: theme.border, marginBottom: 24 },
  brainWrapper: { position: 'relative', width: 140, height: 140, justifyContent: 'center', alignItems: 'center', marginBottom: 24 },
  brainInner: { width: 120, height: 120, borderRadius: 60, borderWidth: 1, borderColor: 'rgba(79, 70, 229, 0.5)', justifyContent: 'center', alignItems: 'center', overflow: 'hidden', shadowColor: theme.primary, shadowOffset: {width:0, height:0}, shadowOpacity: 0, shadowRadius: 0 },
  aiActiveTitle: { color: theme.primary, fontSize: 24, fontWeight: '700', marginBottom: 8, textAlign: 'center' },
  aiActiveDesc: { color: theme.onSurfaceVariant, fontSize: 14, textAlign: 'center' },

  glassPanel: { backgroundColor: 'rgba(32, 31, 31, 0.6)', borderRadius: 24, padding: 24, borderWidth: 1, borderColor: theme.border, marginBottom: 24 },
  sectionTitle: { color: theme.onSurface, fontSize: 18, fontWeight: '600', marginBottom: 8 },

  // Performance Overview
  overviewGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 12 },
  overviewItem: { width: '47%', backgroundColor: 'rgba(255,255,255,0.03)', borderRadius: 16, padding: 16, alignItems: 'center', borderWidth: 1, borderColor: 'rgba(255,255,255,0.04)' },
  overviewIconBox: { width: 40, height: 40, borderRadius: 20, justifyContent: 'center', alignItems: 'center', marginBottom: 12 },
  overviewValue: { color: theme.onSurface, fontSize: 22, fontWeight: '700', marginBottom: 4 },
  overviewLabel: { color: theme.onSurfaceVariant, fontSize: 12, fontWeight: '500', textAlign: 'center' },

  metricsGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 16, marginBottom: 24 },
  glassPanelHalf: { flex: 1, minWidth: '45%', backgroundColor: 'rgba(32, 31, 31, 0.6)', borderRadius: 24, padding: 20, borderWidth: 1, borderColor: theme.border },
  
  circularProgressContainer: { width: '100%', maxWidth: 130, aspectRatio: 1, position: 'relative', justifyContent: 'center', alignItems: 'center', alignSelf: 'center' },
  circularProgressTextWrap: { ...StyleSheet.absoluteFillObject, justifyContent: 'center', alignItems: 'center', zIndex: 10 },
  circularProgressText: { color: theme.primary, fontSize: 32, fontWeight: '800', letterSpacing: -1 },

  conceptName: { color: theme.onSurface, fontSize: 13, fontWeight: '500', flex: 1, marginRight: 8 },
  conceptLabel: { fontSize: 13, fontWeight: '500' },
  progressBarOuter: { height: 8, backgroundColor: theme.surfaceContainerHighest, borderRadius: 4, overflow: 'hidden' },
  progressBarInner: { height: '100%', borderRadius: 4 },

  insightCard: { backgroundColor: 'rgba(255,255,255,0.02)', borderRadius: 24, padding: 24, marginBottom: 16, borderWidth: 1, borderColor: theme.border, overflow: 'hidden' },
  insightHeader: { flexDirection: 'row', alignItems: 'center', marginBottom: 16, gap: 12 },
  iconCircle: { width: 44, height: 44, borderRadius: 22, justifyContent: 'center', alignItems: 'center' },
  insightTitle: { color: theme.onSurface, fontSize: 18, fontWeight: '700', flex: 1 },
  insightBulletRow: { flexDirection: 'row', alignItems: 'flex-start', marginBottom: 12, gap: 12 },
  bulletPoint: { width: 6, height: 6, borderRadius: 3, marginTop: 8 },
  insightText: { color: theme.onSurfaceVariant, fontSize: 15, lineHeight: 24, flex: 1 },
});
