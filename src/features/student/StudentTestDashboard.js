import React, { useState, useEffect, useCallback } from 'react';
import { 
  View, Text, StyleSheet, ScrollView, TouchableOpacity, ActivityIndicator, 
  RefreshControl, TextInput
} from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { MaterialIcons, Feather, Ionicons } from '@expo/vector-icons';
import Animated, { FadeInDown, FadeIn, withTiming, useSharedValue, useAnimatedStyle, Easing } from 'react-native-reanimated';
import { LinearGradient } from 'expo-linear-gradient';
import { supabase } from '../../lib/supabase';
import AsyncStorage from '@react-native-async-storage/async-storage';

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

export default function StudentTestDashboard({ navigation }) {
  const insets = useSafeAreaInsets();
  const [currentUser, setCurrentUser] = useState(null);
  const [studentClass, setStudentClass] = useState(null);
  
  const [activeTab, setActiveTab] = useState('Available'); // 'Available' | 'Completed'
  
  const [availableTests, setAvailableTests] = useState([]);
  const [completedTests, setCompletedTests] = useState([]);
  
  const [isLoading, setIsLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');

  // Animated Tab Slider
  const sliderOffset = useSharedValue(0);

  const loadData = async (isRefresh = false) => {
    if (isRefresh) setRefreshing(true);
    
    try {
      const userStr = await AsyncStorage.getItem('currentUser');
      if (userStr) {
        const user = JSON.parse(userStr);
        setCurrentUser(user);
        
        // 1. Get student class
        const { data: classData } = await supabase
          .from('students')
          .select('classes(class_name)')
          .eq('id', user.id)
          .single();
          
        const className = classData?.classes?.class_name;
        setStudentClass(className);

        // 2. Get all tests for this class that are published
        const { data: testsData } = await supabase
          .from('tests')
          .select('*, topics(topic_name)')
          .eq('status', 'Published')
          .order('created_at', { ascending: false });

        const applicableTests = testsData?.filter(t => t.classes?.includes(className)) || [];

        // 3. Get student attempts
        const { data: attemptsData } = await supabase
          .from('student_test_attempts')
          .select('*')
          .eq('student_id', user.id);
          
        const attemptedTestIds = attemptsData?.filter(a => a.status === 'Submitted' || a.status === 'Approved').map(a => a.test_id) || [];
        
        const available = applicableTests.filter(t => !attemptedTestIds.includes(t.id));
        const completed = applicableTests.filter(t => attemptedTestIds.includes(t.id)).map(t => {
           const attempt = attemptsData.find(a => a.test_id === t.id);
           return { ...t, attempt };
        });

        setAvailableTests(available);
        setCompletedTests(completed);
      }
    } catch (e) {
      console.warn(e);
    }

    if (isRefresh) setRefreshing(false);
    setIsLoading(false);
  };

  useFocusEffect(
    useCallback(() => {
      loadData();
    }, [])
  );

  const handleTabChange = (tab) => {
    setActiveTab(tab);
    sliderOffset.value = withTiming(tab === 'Available' ? 0 : 1, { duration: 250, easing: Easing.out(Easing.ease) });
  };

  const sliderStyle = useAnimatedStyle(() => {
    return {
      transform: [{ translateX: `${sliderOffset.value * 100}%` }]
    };
  });

  const handleStartTest = (test) => {
    navigation.navigate('ActiveTestEngine', { testId: test.id, testName: test.test_name, creationMethod: test.creation_method });
  };

  const handleViewResult = (test) => {
    navigation.navigate('ExplyAcademicSummary', { testId: test.id, attemptId: test.attempt.id });
  };

  if (isLoading) {
    return (
      <View style={styles.loadingContainer}>
        <ActivityIndicator size="large" color={theme.primary} />
      </View>
    );
  }

  const filteredAvailable = availableTests.filter(t => t.test_name.toLowerCase().includes(searchQuery.toLowerCase()));
  const filteredCompleted = completedTests.filter(t => t.test_name.toLowerCase().includes(searchQuery.toLowerCase()));

  return (
    <View style={styles.container}>
      <ScrollView 
        contentContainerStyle={[styles.scrollContent, { paddingTop: Math.max(insets.top, 16) + 70 }]}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => loadData(true)} tintColor={theme.primary} />}
        showsVerticalScrollIndicator={false}
      >
        <Animated.View entering={FadeInDown.duration(400)}>
          <Text style={styles.pageTitle}>Online Tests</Text>
          
          <View style={styles.searchBox}>
             <MaterialIcons name="search" size={24} color={theme.onSurfaceVariant} />
             <TextInput 
               style={styles.searchInput}
               placeholder="Search assessments..."
               placeholderTextColor={theme.onSurfaceVariant}
               value={searchQuery}
               onChangeText={setSearchQuery}
             />
          </View>
        </Animated.View>

        <Animated.View entering={FadeInDown.duration(400).delay(100)} style={styles.tabsContainer}>
          <Animated.View style={[styles.tabSlider, sliderStyle]} />
          <TouchableOpacity style={styles.tabBtn} onPress={() => handleTabChange('Available')}>
             <Text style={[styles.tabText, activeTab === 'Available' && styles.tabTextActive]}>Available</Text>
          </TouchableOpacity>
          <TouchableOpacity style={styles.tabBtn} onPress={() => handleTabChange('Completed')}>
             <Text style={[styles.tabText, activeTab === 'Completed' && styles.tabTextActive]}>Completed</Text>
          </TouchableOpacity>
        </Animated.View>

        <View style={styles.listContainer}>
          {activeTab === 'Available' && (
            filteredAvailable.length === 0 ? (
              <View style={styles.emptyState}>
                <MaterialIcons name="fact-check" size={48} color={theme.border} />
                <Text style={styles.emptyTitle}>All Caught Up!</Text>
                <Text style={styles.emptyDesc}>There are no pending assessments for you right now.</Text>
              </View>
            ) : (
              filteredAvailable.map((test, index) => (
                <Animated.View key={test.id} entering={FadeIn.duration(400).delay(100 + index * 50)}>
                  <View style={styles.glassCard}>
                    {/* Fake glowing background blob */}
                    <View style={[styles.glowBlob, { backgroundColor: 'rgba(79, 70, 229, 0.1)' }]} />
                    
                    <View style={styles.cardHeader}>
                      <View style={styles.badgePrimary}><Text style={styles.badgePrimaryText}>{test.subject}</Text></View>
                      <View style={styles.difficultyBadge}>
                         <MaterialIcons name="bolt" size={14} color={theme.tertiary} />
                         <Text style={styles.difficultyBadgeText}>Medium</Text>
                      </View>
                    </View>

                    <Text style={styles.cardTitle}>{test.test_name}</Text>
                    <Text style={styles.topicText}>{test.topics?.topic_name || 'General Topic'}</Text>
                    
                    <View style={styles.metricsGrid}>
                      <View style={styles.metricItem}>
                        <MaterialIcons name="format-list-bulleted" size={18} color={theme.onSurfaceVariant} />
                        <Text style={styles.metricText}>15 Questions</Text>
                      </View>
                      <View style={styles.metricItem}>
                        <MaterialIcons name="schedule" size={18} color={theme.onSurfaceVariant} />
                        <Text style={styles.metricText}>{test.duration_minutes} Mins</Text>
                      </View>
                      <View style={styles.metricItemFull}>
                        <MaterialIcons name="event" size={18} color={theme.onSurfaceVariant} />
                        <Text style={styles.metricText}><Text style={{color: theme.onSurface}}>Due:</Text> Upcoming</Text>
                      </View>
                    </View>

                    <TouchableOpacity style={styles.actionBtn} onPress={() => handleStartTest(test)}>
                      <Text style={styles.actionBtnText}>Start Test</Text>
                      <MaterialIcons name="arrow-forward" size={18} color={theme.onPrimaryContainer} />
                    </TouchableOpacity>
                  </View>
                </Animated.View>
              ))
            )
          )}

          {activeTab === 'Completed' && (
            filteredCompleted.length === 0 ? (
              <View style={styles.emptyState}>
                <MaterialIcons name="analytics" size={48} color={theme.border} />
                <Text style={styles.emptyTitle}>No Results Yet</Text>
                <Text style={styles.emptyDesc}>Complete an assessment to unlock your personalized AI knowledge graph.</Text>
              </View>
            ) : (
              filteredCompleted.map((test, index) => {
                 const scorePercent = test.attempt?.total_marks && test.max_marks ? Math.round((test.attempt.total_marks / test.max_marks) * 100) : 0;
                 return (
                 <Animated.View key={test.id} entering={FadeIn.duration(400).delay(100 + index * 50)}>
                   <View style={[styles.glassCard, { borderLeftWidth: 4, borderLeftColor: scorePercent >= 80 ? theme.success : (scorePercent >= 60 ? theme.tertiary : theme.error) }]}>
                     <View style={styles.completedHeader}>
                        <View style={{flex: 1}}>
                           <Text style={styles.cardTitle}>{test.test_name}</Text>
                           <Text style={styles.topicTextSmall}>{test.subject} • Completed</Text>
                        </View>
                        <View style={{alignItems: 'flex-end'}}>
                           {test.attempt?.status === 'Approved' ? (
                              <>
                                 <Text style={[styles.scorePercentText, { color: scorePercent >= 80 ? theme.success : (scorePercent >= 60 ? theme.tertiary : theme.error) }]}>{scorePercent}%</Text>
                                 <Text style={styles.scoreMarksText}>{test.attempt?.total_marks}/{test.max_marks} MARKS</Text>
                              </>
                           ) : (
                              <View style={styles.pendingBadge}>
                                 <MaterialIcons name="hourglass-empty" size={14} color={theme.tertiary} />
                                 <Text style={styles.pendingBadgeText}>Evaluating</Text>
                              </View>
                           )}
                        </View>
                     </View>

                     <View style={styles.divider} />

                     <View style={styles.completedFooter}>
                        <View style={{flexDirection: 'row', alignItems: 'center', gap: 6}}>
                           <MaterialIcons name="timer" size={16} color={theme.onSurfaceVariant} />
                           <Text style={styles.metricText}>{Math.round((test.attempt?.time_taken_seconds || 0)/60)} mins taken</Text>
                        </View>
                        <TouchableOpacity style={styles.detailsLink} onPress={() => handleViewResult(test)}>
                           <Text style={styles.detailsLinkText}>View Details</Text>
                           <MaterialIcons name="chevron-right" size={16} color={theme.primary} />
                        </TouchableOpacity>
                     </View>
                   </View>
                 </Animated.View>
               )})
            )
          )}
        </View>

        <View style={{ height: 120 }} />
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: theme.background },
  loadingContainer: { flex: 1, backgroundColor: theme.background, justifyContent: 'center', alignItems: 'center' },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 16, paddingVertical: 16, backgroundColor: 'rgba(19, 19, 19, 0.8)', borderBottomWidth: 1, borderBottomColor: theme.border },
  avatarMini: { width: 40, height: 40, borderRadius: 20, backgroundColor: theme.surfaceContainer, justifyContent: 'center', alignItems: 'center', borderWidth: 1, borderColor: theme.border },
  headerBrand: { color: theme.primary, fontSize: 20, fontWeight: '700', letterSpacing: -0.5 },
  iconBtn: { width: 40, height: 40, justifyContent: 'center', alignItems: 'center', borderRadius: 20 },
  notificationDot: { position: 'absolute', top: 8, right: 8, width: 8, height: 8, borderRadius: 4, backgroundColor: theme.error },
  
  scrollContent: { padding: 16 },
  pageTitle: { color: theme.onSurface, fontSize: 28, fontWeight: '700', marginBottom: 16 },
  
  searchBox: { flexDirection: 'row', alignItems: 'center', backgroundColor: 'rgba(42, 42, 42, 0.5)', borderWidth: 1, borderColor: theme.border, borderRadius: 12, paddingHorizontal: 16, height: 48, marginBottom: 24 },
  searchInput: { flex: 1, color: '#fff', fontSize: 16, marginLeft: 12 },

  tabsContainer: { flexDirection: 'row', backgroundColor: theme.surfaceContainer, borderRadius: 12, padding: 4, marginBottom: 24, borderWidth: 1, borderColor: theme.border, position: 'relative' },
  tabSlider: { position: 'absolute', left: 4, top: 4, bottom: 4, width: '50%', backgroundColor: theme.surfaceContainerHigh, borderRadius: 8, borderWidth: 1, borderColor: theme.border },
  tabBtn: { flex: 1, paddingVertical: 10, alignItems: 'center', zIndex: 1 },
  tabText: { color: theme.onSurfaceVariant, fontSize: 14, fontWeight: '600' },
  tabTextActive: { color: theme.primary },

  listContainer: { gap: 16 },
  emptyState: { alignItems: 'center', paddingVertical: 40, backgroundColor: 'rgba(23,23,23,0.4)', borderRadius: 16, borderWidth: 1, borderColor: theme.border },
  emptyTitle: { color: theme.onSurface, fontSize: 18, fontWeight: '600', marginTop: 16 },
  emptyDesc: { color: theme.onSurfaceVariant, fontSize: 14, textAlign: 'center', marginTop: 8, paddingHorizontal: 32 },

  glassCard: { backgroundColor: 'rgba(23,23,23,0.6)', borderRadius: 16, padding: 20, borderWidth: 1, borderColor: theme.border, overflow: 'hidden' },
  glowBlob: { position: 'absolute', right: -40, top: -40, width: 128, height: 128, borderRadius: 64, opacity: 0.5 },
  
  cardHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 16 },
  badgePrimary: { backgroundColor: 'rgba(79, 70, 229, 0.2)', paddingHorizontal: 12, paddingVertical: 4, borderRadius: 12, borderWidth: 1, borderColor: 'rgba(79, 70, 229, 0.3)' },
  badgePrimaryText: { color: theme.primary, fontSize: 10, fontWeight: '700', textTransform: 'uppercase', letterSpacing: 0.5 },
  difficultyBadge: { flexDirection: 'row', alignItems: 'center', gap: 4, backgroundColor: 'rgba(255, 185, 95, 0.1)', paddingHorizontal: 8, paddingVertical: 4, borderRadius: 6, borderWidth: 1, borderColor: 'rgba(255, 185, 95, 0.2)' },
  difficultyBadgeText: { color: theme.tertiary, fontSize: 10, fontWeight: '600' },

  cardTitle: { color: theme.onSurface, fontSize: 20, fontWeight: '700', marginBottom: 4 },
  topicText: { color: theme.onSurfaceVariant, fontSize: 14, marginBottom: 20 },
  topicTextSmall: { color: theme.onSurfaceVariant, fontSize: 12 },

  metricsGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 12, marginBottom: 24 },
  metricItem: { width: '48%', flexDirection: 'row', alignItems: 'center', gap: 8 },
  metricItemFull: { width: '100%', flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: 'rgba(255,255,255,0.05)', padding: 8, borderRadius: 8, borderWidth: 1, borderColor: theme.border },
  metricText: { color: theme.onSurfaceVariant, fontSize: 12 },

  actionBtn: { flexDirection: 'row', backgroundColor: theme.primaryContainer, paddingVertical: 14, borderRadius: 12, alignItems: 'center', justifyContent: 'center', gap: 8, shadowColor: theme.primaryContainer, shadowOffset: {width: 0, height: 4}, shadowOpacity: 0.3, shadowRadius: 8 },
  actionBtnText: { color: theme.onPrimaryContainer, fontSize: 14, fontWeight: '700' },

  completedHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 16 },
  scorePercentText: { fontSize: 28, fontWeight: '800' },
  scoreMarksText: { color: theme.onSurfaceVariant, fontSize: 10, fontWeight: '700', textTransform: 'uppercase', letterSpacing: 0.5 },
  pendingBadge: { flexDirection: 'row', alignItems: 'center', gap: 4, backgroundColor: 'rgba(255, 185, 95, 0.1)', paddingHorizontal: 12, paddingVertical: 6, borderRadius: 12, borderWidth: 1, borderColor: 'rgba(255, 185, 95, 0.2)' },
  pendingBadgeText: { color: theme.tertiary, fontSize: 12, fontWeight: '700', textTransform: 'uppercase' },
  divider: { height: 1, backgroundColor: theme.border, marginVertical: 16 },
  completedFooter: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  detailsLink: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  detailsLinkText: { color: theme.primary, fontSize: 12, fontWeight: '600' },
});
