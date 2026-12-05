import React, { useState, useEffect } from 'react';
import { 
  View, Text, StyleSheet, ScrollView, TouchableOpacity, ActivityIndicator, 
  Alert, TextInput, Image, Platform, Dimensions
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { MaterialIcons, Feather } from '@expo/vector-icons';
import Animated, { FadeInDown, FadeIn } from 'react-native-reanimated';
import { supabase } from '../../lib/supabase';
import { generateClassAnalytics } from '../../lib/groq';
import { LinearGradient } from 'expo-linear-gradient';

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

export default function TeacherTestAnalytics({ navigation, route }) {
  const { testId } = route.params;
  const insets = useSafeAreaInsets();
  const [testData, setTestData] = useState(null);
  const [questions, setQuestions] = useState([]);
  const [attempts, setAttempts] = useState([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [isLoading, setIsLoading] = useState(true);
  const [totalStudents, setTotalStudents] = useState(0);
  const [aiInsights, setAiInsights] = useState("Analyzing metrics...");

  const fetchTestDetails = async () => {
    try {
      const { data: testInfo, error: testError } = await supabase
        .from('tests')
        .select('*, topics(topic_name)')
        .eq('id', testId)
        .single();
        
      if (testError) throw testError;
      setTestData(testInfo);

      const { data: qData, error: qError } = await supabase
        .from('questions')
        .select('*')
        .eq('test_id', testId)
        .order('created_at');
        
      if (qError) throw qError;
      setQuestions(qData);

      if (testInfo.status === 'Published') {
        const { data: attData } = await supabase
          .from('student_test_attempts')
          .select('*, students(full_name, roll_number)')
          .eq('test_id', testId);
        const attemptsData = attData || [];
        setAttempts(attemptsData);
        
        const { count } = await supabase.from('users').select('*', { count: 'exact', head: true }).eq('role', 'student');
        setTotalStudents(count || 0);

        // Generate Exply Class Analytics
        if (attemptsData.length > 0) {
           const marks = attemptsData.map(a => a.total_marks || 0);
           const metrics = {
             totalAttempts: attemptsData.length,
             average: marks.reduce((a,b)=>a+b,0)/marks.length,
             highest: Math.max(...marks)
           };
           const insightText = await generateClassAnalytics(testInfo.test_name, metrics);
           setAiInsights(insightText);
        } else {
           setAiInsights("Insufficient data to generate AI insights. Waiting for more student submissions.");
        }
      }

      setIsLoading(false);
    } catch (e) {
      Alert.alert("Error", e.message);
      setIsLoading(false);
    }
  };

  useEffect(() => {
    fetchTestDetails();
  }, []);

  const handlePublish = async () => {
    try {
      await supabase.from('tests').update({ status: 'Published' }).eq('id', testId);
      Alert.alert("Published", "Test is now available for students.");
      fetchTestDetails();
    } catch (e) {
      Alert.alert("Error", e.message);
    }
  };

  if (isLoading) {
    return (
      <View style={styles.loadingContainer}>
        <ActivityIndicator size="large" color={theme.primary} />
      </View>
    );
  }

  const isPublished = testData.status === 'Published';
  const submitted = attempts.filter(a => a.status === 'Submitted' || a.status === 'Approved').length;
  
  const marksArr = attempts.map(a => a.total_marks || 0);
  const avgMarks = marksArr.length > 0 ? (marksArr.reduce((a,b)=>a+b,0)/marksArr.length).toFixed(1) : 0;
  const highest = marksArr.length > 0 ? Math.max(...marksArr) : 0;
  const lowest = marksArr.length > 0 ? Math.min(...marksArr) : 0;
  const passing = testData.passing_marks;
  const passCount = marksArr.filter(m => m >= passing).length;
  const passPercent = marksArr.length > 0 ? Math.round((passCount/marksArr.length)*100) : 0;
  
  const avgMarksPercent = marksArr.length > 0 ? Math.round((avgMarks / testData.max_marks) * 100) : 0;
  const highestPercent = marksArr.length > 0 ? Math.round((highest / testData.max_marks) * 100) : 0;
  const lowestPercent = marksArr.length > 0 ? Math.round((lowest / testData.max_marks) * 100) : 0;

  const filteredAttempts = attempts.filter(a => {
    const name = (a.students?.full_name || '').toLowerCase();
    return name.includes(searchQuery.toLowerCase());
  });

  return (
    <View style={styles.container}>
      <LinearGradient colors={['rgba(79, 70, 229, 0.1)', 'transparent']} style={StyleSheet.absoluteFill} />

      {/* Header */}
      <View style={[styles.header, { paddingTop: Math.max(insets.top, 16) }]}>
         <TouchableOpacity onPress={() => navigation.goBack()} style={styles.iconBtn}>
           <MaterialIcons name="arrow-back" size={24} color={theme.onSurface} />
         </TouchableOpacity>
         <Text style={styles.headerTitle}>Analytics Dashboard</Text>
         <TouchableOpacity style={styles.iconBtn}>
            <MaterialIcons name="filter-list" size={24} color={theme.onSurfaceVariant} />
         </TouchableOpacity>
      </View>

      <ScrollView contentContainerStyle={styles.scrollContent} showsVerticalScrollIndicator={false}>
        
        {/* Title Area */}
        <Animated.View entering={FadeInDown.duration(400)} style={styles.titleArea}>
          <View>
            <Text style={styles.pageTitle}>Test Analytics</Text>
            <Text style={styles.pageSubtitle}>{testData.test_name}</Text>
          </View>
          <View style={styles.actionRow}>
             <TouchableOpacity style={styles.btnOutline}><Text style={styles.btnOutlineText}>Export CSV</Text></TouchableOpacity>
             <TouchableOpacity style={styles.btnPrimary}>
                <MaterialIcons name="share" size={16} color={theme.onPrimaryContainer} style={{marginRight: 6}} />
                <Text style={styles.btnPrimaryText}>Share Report</Text>
             </TouchableOpacity>
          </View>
        </Animated.View>

        {!isPublished ? (
          <Animated.View entering={FadeInDown.duration(500).delay(100)}>
            <View style={styles.draftCard}>
               <MaterialIcons name="info-outline" size={32} color={theme.tertiary} style={{marginBottom: 16}} />
               <Text style={styles.draftTitle}>Test is currently a Draft</Text>
               <Text style={styles.draftSubtitle}>Publish this test to allow students to take it and generate analytics.</Text>
               <TouchableOpacity style={styles.publishBtnFull} onPress={handlePublish}>
                  <Text style={styles.publishBtnFullText}>Publish Test Now</Text>
               </TouchableOpacity>
            </View>
          </Animated.View>
        ) : (
          <Animated.View entering={FadeInDown.duration(500).delay(100)}>
            
            {/* Bento Grid Stats */}
            <View style={styles.bentoGrid}>
               <View style={[styles.glassCard, styles.bentoCard2]}>
                  <View style={styles.bentoHeader}>
                     <MaterialIcons name="groups" size={20} color={theme.tertiary} />
                     <View style={[styles.badge, { backgroundColor: 'rgba(255, 185, 95, 0.1)' }]}><Text style={[styles.badgeText, { color: theme.tertiary }]}>{submitted}/{totalStudents}</Text></View>
                  </View>
                  <View>
                     <Text style={styles.bentoLabel}>Students Appeared</Text>
                     <Text style={styles.bentoValue}>{submitted}</Text>
                  </View>
               </View>

               <View style={[styles.glassCard, styles.bentoCard2]}>
                  <View style={styles.bentoHeader}>
                     <MaterialIcons name="functions" size={20} color={theme.secondary} />
                  </View>
                  <View>
                     <Text style={styles.bentoLabel}>Average Marks</Text>
                     <Text style={styles.bentoValue}>{avgMarksPercent}%</Text>
                  </View>
               </View>

               <View style={[styles.glassCard, styles.bentoCardFull, styles.cardGlowTop]}>
                  <View style={styles.bentoHeader}>
                     <MaterialIcons name="workspace-premium" size={24} color={theme.primary} />
                  </View>
                  <View>
                     <Text style={styles.bentoLabel}>Highest Score</Text>
                     <Text style={[styles.bentoValue, { color: theme.primary, textShadowColor: 'rgba(195,192,255,0.4)', textShadowOffset:{width:0, height:0}, textShadowRadius: 10 }]}>{highestPercent}%</Text>
                  </View>
               </View>

               <View style={[styles.glassCard, styles.bentoCard2]}>
                  <View style={styles.bentoHeader}>
                     <MaterialIcons name="trending-down" size={20} color={theme.error} />
                  </View>
                  <View>
                     <Text style={styles.bentoLabel}>Lowest Score</Text>
                     <Text style={styles.bentoValue}>{lowestPercent}%</Text>
                  </View>
               </View>

               <View style={[styles.glassCard, styles.bentoCard2, styles.cardGlowTopSecondary]}>
                  <View style={styles.bentoHeader}>
                     <MaterialIcons name="check-circle" size={20} color={theme.secondary} />
                  </View>
                  <View>
                     <Text style={styles.bentoLabel}>Pass Rate</Text>
                     <Text style={[styles.bentoValue, { color: theme.secondary }]}>{passPercent}%</Text>
                  </View>
               </View>
            </View>

            {/* AI Insights & Question Analysis */}
            <View style={{ marginTop: 32 }}>
               <Text style={styles.sectionTitle}>Exply AI Insights</Text>
               <View style={styles.glassCard}>
                  <View style={{flexDirection: 'row', alignItems: 'center', marginBottom: 16}}>
                     <MaterialIcons name="psychology" size={20} color={theme.primary} style={{marginRight: 8}} />
                     <Text style={{color: theme.primary, fontSize: 14, fontWeight: '700', textTransform: 'uppercase'}}>Diagnostic Report</Text>
                  </View>
                  
                  <Text style={styles.insightText}>{aiInsights}</Text>
               </View>
            </View>

            {/* Student Directory */}
            <View style={{ marginTop: 32 }}>
               <Text style={styles.sectionTitle}>Submissions Directory</Text>
               <View style={styles.searchContainer}>
                 <Feather name="search" size={20} color={theme.onSurfaceVariant} style={{ marginRight: 12 }} />
                 <TextInput style={styles.searchInput} placeholder="Search students by name..." placeholderTextColor={theme.onSurfaceVariant} value={searchQuery} onChangeText={setSearchQuery} />
               </View>

               <View style={styles.studentList}>
                 {filteredAttempts.length === 0 && (
                   <View style={styles.emptyState}>
                      <Text style={{ color: theme.onSurfaceVariant }}>No submissions match your search.</Text>
                   </View>
                 )}
                 {filteredAttempts.map((attempt, idx) => (
                   <Animated.View key={attempt.id} entering={FadeIn.duration(300).delay(idx * 50)}>
                     <TouchableOpacity 
                       style={styles.studentCard}
                       onPress={() => navigation.navigate('StudentAttemptReview', { attemptId: attempt.id, testId: testId })}
                     >
                        <View style={styles.studentAvatar}>
                          {false ? (
                             <Image source={{ uri: null }} style={{width: '100%', height: '100%', borderRadius: 20}} />
                          ) : (
                             <Text style={{color: '#fff', fontWeight: 'bold'}}>{attempt.students?.full_name?.charAt(0) || '?'}</Text>
                          )}
                        </View>
                        <View style={{ flex: 1 }}>
                          <Text style={styles.studentName}>{attempt.students?.full_name}</Text>
                          <Text style={styles.studentMeta}>Roll: {attempt.students?.roll_number} • Time: {Math.round((attempt.time_taken_seconds || 0)/60)}m</Text>
                        </View>
                        <View style={{ alignItems: 'flex-end' }}>
                          <Text style={[styles.studentMarks, { color: attempt.total_marks >= passing ? theme.success : theme.error }]}>
                            {attempt.total_marks}/{testData.max_marks}
                          </Text>
                          <Text style={styles.studentStatus}>{attempt.status}</Text>
                        </View>
                        <MaterialIcons name="chevron-right" size={20} color={theme.onSurfaceVariant} style={{marginLeft: 8}} />
                     </TouchableOpacity>
                   </Animated.View>
                 ))}
               </View>
            </View>

          </Animated.View>
        )}
        <View style={{height: 100}} />
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: theme.background },
  loadingContainer: { flex: 1, backgroundColor: theme.background, justifyContent: 'center', alignItems: 'center' },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 24, paddingBottom: 16, borderBottomWidth: 1, borderBottomColor: theme.border, backgroundColor: theme.surface },
  iconBtn: { padding: 8, borderRadius: 20 },
  headerTitle: { color: theme.primary, fontSize: 18, fontWeight: '700', fontFamily: 'Inter' },
  
  scrollContent: { padding: 16 },
  titleArea: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-end', marginBottom: 24, flexWrap: 'wrap', gap: 16 },
  pageTitle: { color: theme.primary, fontSize: 32, fontWeight: '700', textShadowColor: 'rgba(195,192,255,0.3)', textShadowOffset:{width:0, height:0}, textShadowRadius: 10 },
  pageSubtitle: { color: theme.onSurfaceVariant, fontSize: 16, marginTop: 4 },
  
  actionRow: { flexDirection: 'row', gap: 12 },
  btnOutline: { paddingHorizontal: 16, paddingVertical: 10, borderRadius: 30, borderWidth: 1, borderColor: theme.border },
  btnOutlineText: { color: theme.onSurface, fontSize: 12, fontWeight: '600' },
  btnPrimary: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 16, paddingVertical: 10, borderRadius: 30, backgroundColor: theme.primaryContainer, shadowColor: theme.primaryContainer, shadowOffset: {width: 0, height: 4}, shadowOpacity: 0.3, shadowRadius: 8 },
  btnPrimaryText: { color: theme.onPrimaryContainer, fontSize: 12, fontWeight: '600' },
  
  glassCard: { backgroundColor: 'rgba(23,23,23,0.4)', borderRadius: 16, padding: 20, borderWidth: 1, borderColor: theme.border },
  bentoGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 12 },
  bentoCard2: { width: '48%' },
  bentoCardFull: { width: '100%' },
  cardGlowTop: { borderTopColor: 'rgba(195, 192, 255, 0.4)' },
  cardGlowTopSecondary: { borderTopColor: 'rgba(78, 222, 163, 0.4)' },
  bentoHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 16 },
  badge: { paddingHorizontal: 8, paddingVertical: 2, borderRadius: 12 },
  badgeText: { fontSize: 10, fontWeight: '700', textTransform: 'uppercase' },
  bentoLabel: { color: theme.onSurfaceVariant, fontSize: 10, textTransform: 'uppercase', letterSpacing: 1, marginBottom: 4 },
  bentoValue: { color: theme.onSurface, fontSize: 32, fontWeight: '700' },

  sectionTitle: { color: theme.onSurface, fontSize: 20, fontWeight: '700', marginBottom: 16 },
  
  insightLabel: { color: theme.onSurfaceVariant, fontSize: 12, textTransform: 'uppercase', letterSpacing: 0.5, marginBottom: 4 },
  insightText: { color: theme.onSurface, fontSize: 15, fontWeight: '500' },
  heatmapRow: { flexDirection: 'row', alignItems: 'center', marginTop: 12 },
  heatmapLabel: { color: theme.onSurface, fontSize: 13, width: 120 },
  heatmapBarBg: { flex: 1, height: 6, backgroundColor: 'rgba(255,255,255,0.1)', borderRadius: 3, overflow: 'hidden' },
  heatmapBarFill: { height: '100%', borderRadius: 3 },

  searchContainer: { flexDirection: 'row', alignItems: 'center', backgroundColor: 'rgba(23,23,23,0.6)', borderWidth: 1, borderColor: theme.border, borderRadius: 12, paddingHorizontal: 16, height: 50, marginBottom: 16 },
  searchInput: { flex: 1, color: '#fff', fontSize: 15 },
  
  studentList: { gap: 12 },
  emptyState: { alignItems: 'center', paddingVertical: 40, backgroundColor: 'rgba(23,23,23,0.4)', borderRadius: 16, borderWidth: 1, borderColor: theme.border },
  studentCard: { flexDirection: 'row', alignItems: 'center', backgroundColor: 'rgba(23,23,23,0.4)', padding: 16, borderRadius: 16, borderWidth: 1, borderColor: theme.border },
  studentAvatar: { width: 40, height: 40, borderRadius: 20, backgroundColor: theme.surfaceContainerHigh, justifyContent: 'center', alignItems: 'center', marginRight: 16, borderWidth: 1, borderColor: theme.border },
  studentName: { color: theme.onSurface, fontSize: 16, fontWeight: '600' },
  studentMeta: { color: theme.onSurfaceVariant, fontSize: 12, marginTop: 4 },
  studentMarks: { fontSize: 16, fontWeight: '700' },
  studentStatus: { color: theme.onSurfaceVariant, fontSize: 10, textTransform: 'uppercase', marginTop: 4, fontWeight: '700' },
  
  draftCard: { backgroundColor: 'rgba(23,23,23,0.4)', borderRadius: 24, padding: 32, borderWidth: 1, borderColor: theme.border, alignItems: 'center' },
  draftTitle: { color: theme.onSurface, fontSize: 20, fontWeight: '700', marginBottom: 8 },
  draftSubtitle: { color: theme.onSurfaceVariant, fontSize: 14, textAlign: 'center', marginBottom: 24 },
  publishBtnFull: { backgroundColor: theme.primaryContainer, paddingHorizontal: 32, paddingVertical: 14, borderRadius: 30, shadowColor: theme.primaryContainer, shadowOffset: {width: 0, height: 4}, shadowOpacity: 0.3, shadowRadius: 8 },
  publishBtnFullText: { color: theme.onPrimaryContainer, fontSize: 14, fontWeight: '700', textTransform: 'uppercase' },
});
