import React, { useState, useEffect, useCallback } from 'react';
import { useFocusEffect } from '@react-navigation/native';
import { 
  View, Text, StyleSheet, ScrollView, TouchableOpacity, ActivityIndicator, 
  RefreshControl, TextInput, Image, Platform, Alert
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { MaterialIcons, Feather } from '@expo/vector-icons';
import Animated, { FadeInDown } from 'react-native-reanimated';
import { LinearGradient } from 'expo-linear-gradient';
import { supabase } from '../../lib/supabase';
import AsyncStorage from '@react-native-async-storage/async-storage';
import ShaderBackground from '../../components/ShaderBackground';

const theme = {
  background: '#050505',
  surface: '#131313',
  surfaceVariant: '#353534',
  primary: '#c3c0ff',
  primaryContainer: '#4f46e5',
  onPrimaryContainer: '#dad7ff',
  secondary: '#4edea3',
  tertiary: '#ffb95f',
  onSurface: '#e5e2e1',
  onSurfaceVariant: '#c7c4d8',
  border: 'rgba(255,255,255,0.08)',
};

export default function TestEngineDashboard({ navigation }) {
  const insets = useSafeAreaInsets();
  const [currentUser, setCurrentUser] = useState(null);
  const [tests, setTests] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [activeFilter, setActiveFilter] = useState('All'); // All, Published, Draft, Completed

  const loadData = async (isRefresh = false) => {
    if (isRefresh) setRefreshing(true);
    const userStr = await AsyncStorage.getItem('currentUser');
    if (userStr) {
      const user = JSON.parse(userStr);
      setCurrentUser(user);
      
      const { data, error } = await supabase
        .from('tests')
        .select(`
          id, test_name, subject, classes, duration_minutes, max_marks, 
          status, created_at, creation_method,
          topics (topic_name),
          questions (id),
          student_test_attempts (id, mastery_percentage)
        `)
        .eq('teacher_id', user.id)
        .order('created_at', { ascending: false });

      if (data) {
        // Map data to include question counts and submission counts
        const enhancedData = data.map(test => ({
          ...test,
          question_count: test.questions ? test.questions.length : 0,
          submission_count: test.student_test_attempts ? test.student_test_attempts.length : 0
        }));
        setTests(enhancedData);
      }
    }
    if (isRefresh) setRefreshing(false);
    setIsLoading(false);
  };

  const handleDeleteTest = (testId) => {
    Alert.alert(
      "Options",
      "What would you like to do with this test?",
      [
        { text: "Cancel", style: "cancel" },
        { 
          text: "Delete Test", 
          style: "destructive",
          onPress: async () => {
            try {
              // Clean up relations to prevent foreign key errors
              await supabase.from('questions').delete().eq('test_id', testId);
              await supabase.from('student_test_attempts').delete().eq('test_id', testId);
              
              const { error } = await supabase.from('tests').delete().eq('id', testId);
              if (error) throw error;
              
              setTests(prev => prev.filter(t => t.id !== testId));
            } catch (error) {
              Alert.alert("Error", error.message || "Could not delete test.");
            }
          }
        }
      ]
    );
  };

  useFocusEffect(
    useCallback(() => {
      loadData();
    }, [])
  );

  const filteredTests = tests.filter(t => {
    const matchesSearch = t.test_name?.toLowerCase().includes(searchQuery.toLowerCase()) || 
                          t.subject?.toLowerCase().includes(searchQuery.toLowerCase());
    const matchesFilter = activeFilter === 'All' ? true : t.status === activeFilter;
    return matchesSearch && matchesFilter;
  });

  const totalTests = tests.length;
  const activeTests = tests.filter(t => t.status === 'Published').length;
  const draftTests = tests.filter(t => t.status === 'Draft').length;
  
  let totalMastery = 0;
  let totalAttemptsCount = 0;
  
  tests.forEach(test => {
    if (test.student_test_attempts && test.student_test_attempts.length > 0) {
      test.student_test_attempts.forEach(attempt => {
        totalMastery += (attempt.mastery_percentage || 0);
        totalAttemptsCount++;
      });
    }
  });

  const avgScore = totalAttemptsCount > 0 ? `${Math.round(totalMastery / totalAttemptsCount)}%` : '0%'; 

  if (isLoading) {
    return (
      <View style={styles.loadingContainer}>
        <ActivityIndicator size="large" color={theme.primary} />
      </View>
    );
  }

  return (
    <View style={styles.container}>
      <View style={StyleSheet.absoluteFill}>
        <ShaderBackground type="paths" />
        <LinearGradient colors={['rgba(19,19,19,0.95)', 'rgba(19,19,19,0.8)', 'rgba(19,19,19,0.95)']} style={StyleSheet.absoluteFill} pointerEvents="none" />
      </View>
      <View style={{ height: Math.max(insets.top, 40) }} />
      <ScrollView 
        contentContainerStyle={styles.scrollContent}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => loadData(true)} tintColor={theme.primary} />}
      >
        <Animated.View entering={FadeInDown.duration(400).springify()}>
          <Text style={styles.pageTitle}>Test Engine</Text>
          <Text style={styles.pageSubtitle}>Create, manage and analyze online assessments with advanced controls.</Text>
        </Animated.View>

        <Animated.View entering={FadeInDown.duration(450).springify()} style={styles.statsGrid}>
          <View style={styles.statCard}>
            <View style={[styles.statIconWrap, { backgroundColor: 'rgba(255,255,255,0.1)' }]}>
               <MaterialIcons name="quiz" size={16} color={theme.onSurfaceVariant} />
            </View>
            <Text style={styles.statVal}>{totalTests}</Text>
            <Text style={styles.statLbl}>Total Tests</Text>
          </View>
          <View style={styles.statCard}>
            <View style={[styles.statIconWrap, { backgroundColor: 'rgba(78, 222, 163, 0.1)' }]}>
               <MaterialIcons name="bolt" size={16} color={theme.secondary} />
            </View>
            <Text style={[styles.statVal, { color: theme.secondary }]}>{activeTests}</Text>
            <Text style={styles.statLbl}>Active Tests</Text>
          </View>
          <View style={styles.statCard}>
            <View style={[styles.statIconWrap, { backgroundColor: 'rgba(255, 185, 95, 0.1)' }]}>
               <MaterialIcons name="edit-document" size={16} color={theme.tertiary} />
            </View>
            <Text style={[styles.statVal, { color: theme.tertiary }]}>{draftTests}</Text>
            <Text style={styles.statLbl}>Draft Tests</Text>
          </View>
          <View style={styles.statCard}>
            <View style={[styles.statIconWrap, { backgroundColor: 'rgba(195, 192, 255, 0.1)' }]}>
               <MaterialIcons name="analytics" size={16} color={theme.primary} />
            </View>
            <Text style={[styles.statVal, { color: theme.primary }]}>{avgScore}</Text>
            <Text style={styles.statLbl}>Avg Score</Text>
          </View>
        </Animated.View>

        <Animated.View entering={FadeInDown.duration(500).springify()} style={{ zIndex: 10 }}>
          <TouchableOpacity 
            style={styles.primaryActionBtn}
            onPress={() => navigation.navigate('CreateTestWizard')}
            activeOpacity={0.8}
          >
            <MaterialIcons name="add" size={20} color={theme.onPrimaryContainer} />
            <Text style={styles.primaryActionText}>Create New Test</Text>
          </TouchableOpacity>
        </Animated.View>

        <Animated.View entering={FadeInDown.duration(550).springify()} style={styles.toolbar}>
          <View style={styles.searchBar}>
            <MaterialIcons name="search" size={20} color={theme.onSurfaceVariant} />
            <TextInput 
              style={styles.searchInput}
              placeholder="Search tests by name, subject..."
              placeholderTextColor="rgba(199, 196, 216, 0.5)"
              value={searchQuery}
              onChangeText={setSearchQuery}
            />
          </View>
          
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.filterScroll} style={styles.filterContainer}>
             {['All', 'Published', 'Draft', 'Completed'].map(f => (
               <TouchableOpacity 
                 key={f}
                 style={[styles.filterBtn, activeFilter === f && styles.filterBtnActive]}
                 onPress={() => setActiveFilter(f)}
               >
                 <Text style={[styles.filterText, activeFilter === f && styles.filterTextActive]}>{f}</Text>
               </TouchableOpacity>
             ))}
          </ScrollView>
        </Animated.View>

        <View style={styles.testList}>
          {filteredTests.length === 0 ? (
            <View style={styles.emptyState}>
               <MaterialIcons name="find-in-page" size={48} color={theme.onSurfaceVariant} style={{ opacity: 0.5, marginBottom: 16 }} />
               <Text style={styles.emptyText}>No assessments match your criteria.</Text>
            </View>
          ) : (
            filteredTests.map((test, index) => (
              <Animated.View key={test.id} entering={FadeInDown.duration(400).springify().delay(200 + index * 50)}>
                <View style={styles.testCard}>
                   <View style={styles.cardHeader}>
                      <View style={{ flex: 1 }}>
                         <Text style={styles.cardTitle}>{test.test_name}</Text>
                         <Text style={styles.cardSubtitle}>Applicable: {test.classes?.join(', ')}</Text>
                      </View>
                      <View style={[styles.badge, 
                        test.status === 'Published' ? styles.badgeSecondary : styles.badgeTertiary
                      ]}>
                         {test.status === 'Draft' && <MaterialIcons name="edit" size={12} color={theme.tertiary} style={{marginRight: 4}}/>}
                         {test.status === 'Published' && <View style={styles.badgeDot} />}
                         <Text style={[styles.badgeText, { color: test.status === 'Published' ? theme.secondary : theme.tertiary }]}>{test.status}</Text>
                      </View>
                   </View>

                   <View style={styles.cardMetricsGrid}>
                      <View style={styles.cardMetric}>
                         <MaterialIcons name="book" size={14} color={theme.onSurfaceVariant} />
                         <View style={{ marginLeft: 8 }}>
                            <Text style={styles.metricLbl}>Subject</Text>
                            <Text style={styles.metricVal}>{test.subject}</Text>
                         </View>
                      </View>
                      <View style={styles.cardMetric}>
                         <MaterialIcons name="timer" size={14} color={theme.onSurfaceVariant} />
                         <View style={{ marginLeft: 8 }}>
                            <Text style={styles.metricLbl}>Duration</Text>
                            <Text style={styles.metricVal}>{test.duration_minutes}m</Text>
                         </View>
                      </View>
                      <View style={styles.cardMetric}>
                         <MaterialIcons name="format-list-numbered" size={14} color={theme.onSurfaceVariant} />
                         <View style={{ marginLeft: 8 }}>
                            <Text style={styles.metricLbl}>Questions</Text>
                            <Text style={styles.metricVal}>{test.question_count}</Text>
                         </View>
                      </View>
                      <View style={styles.cardMetric}>
                         <MaterialIcons name="group" size={14} color={theme.onSurfaceVariant} />
                         <View style={{ marginLeft: 8 }}>
                            <Text style={styles.metricLbl}>Submissions</Text>
                            <Text style={styles.metricVal}>{test.submission_count}</Text>
                         </View>
                      </View>
                   </View>

                   <View style={styles.cardFooter}>
                      <TouchableOpacity 
                        style={styles.actionLink}
                        onPress={() => {
                          if (test.status === 'Published') {
                            navigation.navigate('TeacherTestAnalytics', { testId: test.id });
                          } else {
                            if (test.creation_method === 'Exply AI') {
                              navigation.navigate('AIGenerationExperience', { testId: test.id });
                            } else {
                              navigation.navigate('ManualQuestionBuilder', { testId: test.id });
                            }
                          }
                        }}
                      >
                         <Text style={[styles.actionLinkText, { color: test.status === 'Published' ? theme.primary : theme.onSurfaceVariant }]}>
                           {test.status === 'Published' ? 'View Analytics' : 'Continue Editing'}
                         </Text>
                         {test.status === 'Published' && <MaterialIcons name="arrow-forward" size={14} color={theme.primary} style={{marginLeft: 4}}/>}
                      </TouchableOpacity>
                      <TouchableOpacity style={styles.iconBtnSmall} onPress={() => handleDeleteTest(test.id)}>
                         <MaterialIcons name="more-vert" size={18} color={theme.onSurfaceVariant} />
                      </TouchableOpacity>
                   </View>
                </View>
              </Animated.View>
            ))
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
  mobileHeader: {
    flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center',
    paddingHorizontal: 16, paddingVertical: 16, backgroundColor: 'rgba(19, 19, 19, 0.8)',
    borderBottomWidth: 1, borderBottomColor: 'rgba(255,255,255,0.1)'
  },
  avatar: { width: 32, height: 32, borderRadius: 16, borderWidth: 1, borderColor: 'rgba(255,255,255,0.1)' },
  headerTitle: { color: theme.primary, fontSize: 20, fontWeight: '700', fontFamily: 'Inter' },
  iconBtn: { padding: 8, borderRadius: 20 },
  
  scrollContent: { padding: 16 },
  pageTitle: { color: theme.onSurface, fontSize: 32, fontWeight: '600', letterSpacing: -0.5, marginBottom: 8 },
  pageSubtitle: { color: theme.onSurfaceVariant, fontSize: 14, marginBottom: 32, maxWidth: '90%' },
  
  statsGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 16, marginBottom: 32 },
  statCard: { 
    width: '47%', backgroundColor: 'rgba(23, 23, 23, 0.4)', borderRadius: 16, padding: 20,
    borderWidth: 1, borderColor: theme.border
  },
  statIconWrap: { width: 32, height: 32, borderRadius: 16, justifyContent: 'center', alignItems: 'center', marginBottom: 12 },
  statVal: { color: theme.onSurface, fontSize: 28, fontWeight: '600', marginBottom: 4 },
  statLbl: { color: theme.onSurfaceVariant, fontSize: 12, fontWeight: '600', textTransform: 'uppercase', letterSpacing: 0.5 },

  primaryActionBtn: {
    backgroundColor: theme.primaryContainer, paddingVertical: 16, paddingHorizontal: 32,
    borderRadius: 16, flexDirection: 'row', alignItems: 'center', justifyContent: 'center',
    shadowColor: theme.primaryContainer, shadowOffset: { width: 0, height: 8 }, shadowOpacity: 0.3, shadowRadius: 12,
    alignSelf: 'flex-start', marginBottom: 32
  },
  primaryActionText: { color: theme.onPrimaryContainer, fontSize: 16, fontWeight: '500', marginLeft: 8 },

  toolbar: { flexDirection: 'row', alignItems: 'center', gap: 16, marginBottom: 24, zIndex: 1, flexWrap: 'wrap' },
  searchBar: {
    flex: 1, minWidth: 200, flexDirection: 'row', alignItems: 'center', backgroundColor: 'rgba(23, 23, 23, 0.4)',
    borderWidth: 1, borderColor: theme.border, borderRadius: 30, paddingHorizontal: 16, height: 44
  },
  searchInput: { flex: 1, color: theme.onSurface, fontSize: 14, marginLeft: 8 },
  filterContainer: {
    backgroundColor: '#2a2a2a', borderRadius: 30, padding: 4, borderWidth: 1, borderColor: 'rgba(255,255,255,0.05)',
  },
  filterScroll: { flexDirection: 'row', alignItems: 'center' },
  filterBtn: { paddingHorizontal: 16, paddingVertical: 6, borderRadius: 30 },
  filterBtnActive: { backgroundColor: theme.surfaceVariant },
  filterText: { color: theme.onSurfaceVariant, fontSize: 12, fontWeight: '600', textTransform: 'uppercase', letterSpacing: 0.5 },
  filterTextActive: { color: theme.onSurface },

  testList: { gap: 16 },
  testCard: { backgroundColor: 'rgba(23, 23, 23, 0.4)', borderRadius: 16, padding: 24, borderWidth: 1, borderColor: theme.border },
  cardHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 20 },
  cardTitle: { color: theme.onSurface, fontSize: 20, fontWeight: '600', marginBottom: 4 },
  cardSubtitle: { color: theme.onSurfaceVariant, fontSize: 13 },
  badge: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 12, paddingVertical: 4, borderRadius: 30, borderWidth: 1 },
  badgeSecondary: { backgroundColor: 'rgba(78, 222, 163, 0.1)', borderColor: 'rgba(78, 222, 163, 0.2)' },
  badgeTertiary: { backgroundColor: 'rgba(255, 185, 95, 0.1)', borderColor: 'rgba(255, 185, 95, 0.2)' },
  badgeText: { fontSize: 10, fontWeight: '600', textTransform: 'uppercase', letterSpacing: 1 },
  badgeDot: { width: 6, height: 6, borderRadius: 3, backgroundColor: theme.secondary, marginRight: 6 },
  
  cardMetricsGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, paddingVertical: 16, borderTopWidth: 1, borderBottomWidth: 1, borderColor: 'rgba(255,255,255,0.05)', marginBottom: 12 },
  cardMetric: { width: '45%', flexDirection: 'row', alignItems: 'center', marginBottom: 8 },
  metricLbl: { color: theme.onSurfaceVariant, fontSize: 10, fontWeight: '600', textTransform: 'uppercase', marginBottom: 2 },
  metricVal: { color: theme.onSurface, fontSize: 14 },
  
  cardFooter: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingTop: 8 },
  actionLink: { flexDirection: 'row', alignItems: 'center' },
  actionLinkText: { fontSize: 12, fontWeight: '600', textTransform: 'uppercase', letterSpacing: 0.5 },
  iconBtnSmall: { padding: 4, borderRadius: 12 },
  
  emptyState: { alignItems: 'center', paddingVertical: 40, backgroundColor: 'rgba(23, 23, 23, 0.4)', borderRadius: 16, borderWidth: 1, borderColor: theme.border },
  emptyText: { color: theme.onSurfaceVariant, fontSize: 14 }
});
