import React, { useState, useEffect, useContext } from 'react';
import { 
  View, Text, StyleSheet, ScrollView, TouchableOpacity, ActivityIndicator, Dimensions 
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useBottomTabBarHeight } from '@react-navigation/bottom-tabs';
import { Feather } from '@expo/vector-icons';
import { supabase } from '../../lib/supabase';
import { ParentContext } from '../../context/ParentContext';
import Animated, { FadeInUp, FadeIn, FadeOut, useAnimatedProps, withTiming, Easing, useSharedValue } from 'react-native-reanimated';
import { LinearGradient } from 'expo-linear-gradient';
import Svg, { Circle } from 'react-native-svg';

const { width } = Dimensions.get('window');

const AnimatedCircle = Animated.createAnimatedComponent(Circle);

const theme = {
  background: '#131313',
  primary: '#ffb95f', // Parent specific accent (Orange/Gold)
  surface: '#1c1b1b',
  onSurface: '#e5e2e1',
  onSurfaceVariant: '#a1a1aa',
  emerald: '#10b981',
  amber: '#f59e0b',
  rose: '#f43f5e',
  blue: '#3b82f6',
  border: 'rgba(255,255,255,0.05)'
};

export default function ParentAcademics() {
  const insets = useSafeAreaInsets();
  const tabBarHeight = useBottomTabBarHeight();
  
  const { selectedChild } = useContext(ParentContext);
  
  const [isLoading, setIsLoading] = useState(true);
  const [academicRecords, setAcademicRecords] = useState([]);
  const [aggregateScore, setAggregateScore] = useState(0);
  const [totalAssessments, setTotalAssessments] = useState(0);
  const [filterType, setFilterType] = useState('All');

  // Animation values
  const animatedProgress = useSharedValue(0);

  useEffect(() => {
    if (selectedChild) {
        fetchAcademicData();
    }
  }, [selectedChild]);

  const fetchAcademicData = async () => {
    setIsLoading(true);
    setFilterType('All');
    animatedProgress.value = 0; // Reset animation
    
    try {
        const { data, error } = await supabase
            .from('academic_records')
            .select('*, teachers(full_name, subject)')
            .eq('student_id', selectedChild.id)
            .order('created_at', { ascending: false });

        if (!error && data) {
            const standardRecords = data.filter(r => r.remarks !== 'Term Evaluation via System');
            setAcademicRecords(standardRecords);
            setTotalAssessments(standardRecords.length);
            
            if (standardRecords.length > 0) {
                let earned = 0;
                let possible = 0;
                standardRecords.forEach(record => {
                    earned += parseFloat(record.score_obtained || 0);
                    possible += parseFloat(record.total_score || 0);
                });
                const percent = possible > 0 ? ((earned / possible) * 100) : 0;
                setAggregateScore(parseFloat(percent.toFixed(1)));
                
                // Trigger animation
                animatedProgress.value = withTiming(percent, {
                    duration: 1500,
                    easing: Easing.out(Easing.cubic)
                });
            } else {
                setAggregateScore(0);
                animatedProgress.value = 0;
            }
        }
    } catch (err) {
        console.error("Error fetching academic data:", err);
    }
    
    setIsLoading(false);
  };

  const availableTypes = ['All', ...new Set(academicRecords.map(r => r.assessment_type))];
  const filteredRecords = filterType === 'All' 
    ? academicRecords 
    : academicRecords.filter(r => r.assessment_type === filterType);

  // SVG Chart Props
  const radius = 50;
  const circumference = 2 * Math.PI * radius;
  
  const animatedCircleProps = useAnimatedProps(() => {
    const dashoffset = circumference - (circumference * animatedProgress.value) / 100;
    return {
      strokeDashoffset: isNaN(dashoffset) ? circumference : dashoffset,
    };
  });

  const getScoreColor = (percent) => {
    if (percent >= 80) return theme.emerald;
    if (percent >= 50) return theme.amber;
    return theme.rose;
  };

  const aggregateColor = getScoreColor(aggregateScore);

  if (!selectedChild) {
     return (
        <View style={[styles.container, { justifyContent: 'center', alignItems: 'center' }]}>
            <Text style={{color: theme.onSurfaceVariant}}>No child selected.</Text>
        </View>
     );
  }

  if (isLoading) {
    return (
      <View style={[styles.container, { justifyContent: 'center', alignItems: 'center' }]}>
        <ActivityIndicator size="large" color={theme.primary} />
        <Text style={{color: theme.onSurfaceVariant, marginTop: 12}}>Compiling academic portfolio for {selectedChild?.full_name?.split(' ')[0]}...</Text>
      </View>
    );
  }

  return (
    <View style={styles.container}>
      <Animated.ScrollView 
        entering={FadeIn} exiting={FadeOut}
        contentContainerStyle={[styles.scrollContent, { paddingTop: Math.max(insets.top, 16) + 110, paddingBottom: tabBarHeight + 20 }]}
        showsVerticalScrollIndicator={false}
      >
        
        {/* 1. ACADEMIC SYNOPSIS HERO */}
        <Animated.View entering={FadeInUp.delay(100)}>
           <LinearGradient colors={['rgba(255, 185, 95, 0.1)', 'rgba(10,10,10,1)']} style={styles.heroCard}>
               <Feather name="trending-up" size={140} color={theme.primary} style={styles.heroBgIcon} />
               
               <View style={styles.heroBadge}>
                  <Text style={styles.heroBadgeText}>{selectedChild.full_name?.split(' ')[0]}'s Profile</Text>
               </View>
               <Text style={styles.heroTitle}>Academic Portfolio</Text>
               <Text style={styles.heroSubtitle}>
                  Track graded assessments, module tests, and assignments. Review faculty feedback to guide and support your child's study parameters at home.
               </Text>
           </LinearGradient>
        </Animated.View>

        {/* 2. AGGREGATE PERFORMANCE CIRCLE */}
        <Animated.View entering={FadeInUp.delay(200)} style={styles.aggregateCard}>
           <Text style={styles.aggregateLabel}>AGGREGATE PERFORMANCE</Text>
           
           <View style={styles.chartContainer}>
              <Svg width={120} height={120} viewBox="0 0 120 120" style={{ transform: [{ rotate: '-90deg' }] }}>
                  <Circle 
                      cx="60" cy="60" r={radius} 
                      stroke="#171717" strokeWidth="8" fill="transparent" 
                  />
                  <AnimatedCircle 
                      cx="60" cy="60" r={radius}
                      stroke={aggregateColor} strokeWidth="8" fill="transparent"
                      strokeDasharray={circumference}
                      animatedProps={animatedCircleProps}
                      strokeLinecap="round"
                  />
              </Svg>
              <View style={styles.chartTextContainer}>
                  <Text style={styles.chartPercentageText}>{aggregateScore}%</Text>
              </View>
           </View>
           
           <Text style={styles.aggregateSubtext}>{totalAssessments} Graded Units</Text>
        </Animated.View>

        {/* 3. FILTER CONTROLS */}
        <Animated.View entering={FadeInUp.delay(300)} style={styles.filterContainer}>
           <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ paddingHorizontal: 4 }}>
              {availableTypes.map((type, index) => {
                 const isActive = filterType === type;
                 return (
                    <TouchableOpacity 
                       key={index} 
                       onPress={() => setFilterType(type)}
                       style={[styles.filterBtn, isActive && styles.filterBtnActive]}
                    >
                       <Text style={[styles.filterBtnText, isActive && styles.filterBtnTextActive]}>{type}</Text>
                    </TouchableOpacity>
                 );
              })}
           </ScrollView>
        </Animated.View>

        {/* 4. ASSESSMENTS FEED */}
        <Animated.View entering={FadeInUp.delay(400)} style={styles.feedContainer}>
           {filteredRecords.length === 0 ? (
              <View style={styles.emptyState}>
                 <Feather name="target" size={40} color={theme.onSurfaceVariant} style={{opacity: 0.5, marginBottom: 16}} />
                 <Text style={styles.emptyTitle}>No Records Found</Text>
                 <Text style={styles.emptySub}>No {filterType !== 'All' ? filterType : 'academic'} assessments have been logged for {selectedChild.full_name?.split(' ')[0]} yet.</Text>
              </View>
           ) : (
              filteredRecords.map((record, index) => {
                 const percent = (parseFloat(record.score_obtained) / parseFloat(record.total_score)) * 100;
                 let scoreColor = theme.emerald;
                 let scoreBg = 'rgba(16, 185, 129, 0.1)';
                 let scoreBorder = 'rgba(16, 185, 129, 0.3)';
                 let Icon = 'target';
                 
                 if (percent < 50) { 
                     scoreColor = theme.rose; 
                     scoreBg = 'rgba(244, 63, 94, 0.1)'; 
                     scoreBorder = 'rgba(244, 63, 94, 0.3)';
                     Icon = 'alert-circle';
                 } else if (percent < 75) { 
                     scoreColor = theme.amber; 
                     scoreBg = 'rgba(245, 158, 11, 0.1)';
                     scoreBorder = 'rgba(245, 158, 11, 0.3)';
                 }

                 return (
                    <View key={record.id} style={styles.recordCard}>
                       
                       <View style={styles.recordHeaderRow}>
                          <View style={{ flex: 1, paddingRight: 12 }}>
                             <Text style={styles.recordTypeBadge}>{record.assessment_type}</Text>
                             <Text style={styles.recordTitle}>{record.title}</Text>
                             <View style={styles.recordMetaRow}>
                                <Feather name="book-open" size={10} color={theme.onSurfaceVariant} />
                                <Text style={styles.recordMetaText}>{record.teachers?.subject || 'General Curriculum'}</Text>
                                <Text style={styles.recordMetaText}> • {new Date(record.created_at).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })}</Text>
                             </View>
                          </View>
                          
                          <View style={[styles.scorePill, { backgroundColor: scoreBg, borderColor: scoreBorder }]}>
                             <Text style={[styles.scoreMain, { color: scoreColor }]}>{record.score_obtained}</Text>
                             <Text style={[styles.scoreDivider, { color: scoreColor }]}>/</Text>
                             <Text style={[styles.scoreTotal, { color: scoreColor }]}>{record.total_score}</Text>
                          </View>
                       </View>

                       <View style={styles.progressBarTrack}>
                          <Animated.View 
                             entering={FadeIn.delay(500 + (index * 100))}
                             style={[styles.progressBarFill, { width: `${percent}%`, backgroundColor: scoreColor }]} 
                          />
                       </View>

                       <View style={styles.remarksBlock}>
                          <View style={styles.remarksAvatar}>
                             <Text style={styles.remarksAvatarText}>{record.teachers?.full_name?.charAt(0) || 'F'}</Text>
                          </View>
                          <View style={{ flex: 1 }}>
                             <Text style={styles.remarksLabel}>FACULTY REMARKS</Text>
                             <Text style={styles.remarksText}>
                                {record.remarks ? `"${record.remarks}"` : "No specific remarks provided for this assessment."}
                             </Text>
                          </View>
                       </View>

                    </View>
                 );
              })
           )}
        </Animated.View>

      </Animated.ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: theme.background },
  scrollContent: { paddingHorizontal: 20 },
  
  heroCard: { 
    borderRadius: 24, borderWidth: 1, borderColor: theme.border, 
    padding: 24, marginBottom: 20, overflow: 'hidden',
    backgroundColor: '#0a0a0a'
  },
  heroBgIcon: { position: 'absolute', right: -20, bottom: -20, opacity: 0.05, transform: [{ rotate: '-10deg' }] },
  heroBadge: { 
    alignSelf: 'flex-start', paddingHorizontal: 12, paddingVertical: 4, 
    borderRadius: 16, backgroundColor: 'rgba(255, 185, 95, 0.1)', 
    borderWidth: 1, borderColor: 'rgba(255, 185, 95, 0.3)', marginBottom: 16 
  },
  heroBadgeText: { color: theme.primary, fontSize: 10, fontWeight: 'bold', letterSpacing: 1, textTransform: 'uppercase' },
  heroTitle: { fontSize: 26, fontWeight: '300', color: '#fff', marginBottom: 8 },
  heroSubtitle: { fontSize: 13, color: theme.onSurfaceVariant, lineHeight: 20 },

  aggregateCard: {
    backgroundColor: '#0a0a0a', borderWidth: 1, borderColor: theme.border, 
    borderRadius: 24, padding: 24, alignItems: 'center', marginBottom: 30
  },
  aggregateLabel: { fontSize: 10, fontWeight: 'bold', color: theme.onSurfaceVariant, letterSpacing: 1, marginBottom: 16 },
  chartContainer: { width: 120, height: 120, justifyContent: 'center', alignItems: 'center' },
  chartTextContainer: { position: 'absolute', justifyContent: 'center', alignItems: 'center' },
  chartPercentageText: { fontSize: 28, fontWeight: '300', color: '#fff' },
  aggregateSubtext: { fontSize: 10, color: theme.onSurfaceVariant, fontFamily: 'Courier', marginTop: 16 },

  filterContainer: { borderBottomWidth: 1, borderColor: 'rgba(255,255,255,0.05)', paddingBottom: 16, marginBottom: 20 },
  filterBtn: { paddingHorizontal: 16, paddingVertical: 8, borderRadius: 20, marginRight: 8, backgroundColor: 'transparent' },
  filterBtnActive: { backgroundColor: 'rgba(255, 185, 95, 0.1)', borderWidth: 1, borderColor: 'rgba(255, 185, 95, 0.3)' },
  filterBtnText: { color: theme.onSurfaceVariant, fontSize: 13, fontWeight: '500' },
  filterBtnTextActive: { color: theme.primary, fontWeight: '600' },

  feedContainer: { paddingBottom: 20 },
  emptyState: { backgroundColor: '#0a0a0a', borderWidth: 1, borderColor: theme.border, borderRadius: 24, padding: 32, alignItems: 'center' },
  emptyTitle: { color: '#fff', fontSize: 16, fontWeight: '500', marginBottom: 8 },
  emptySub: { color: theme.onSurfaceVariant, fontSize: 13, textAlign: 'center', lineHeight: 20 },

  recordCard: { backgroundColor: '#0a0a0a', borderWidth: 1, borderColor: theme.border, borderRadius: 24, padding: 20, marginBottom: 16 },
  recordHeaderRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 16 },
  recordTypeBadge: { color: theme.primary, fontSize: 9, fontWeight: 'bold', letterSpacing: 1, textTransform: 'uppercase', marginBottom: 6 },
  recordTitle: { fontSize: 16, fontWeight: '500', color: '#fff', marginBottom: 8 },
  recordMetaRow: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  recordMetaText: { fontSize: 11, color: theme.onSurfaceVariant },

  scorePill: { flexDirection: 'row', alignItems: 'baseline', paddingHorizontal: 12, paddingVertical: 6, borderRadius: 12, borderWidth: 1 },
  scoreMain: { fontSize: 16, fontWeight: '600' },
  scoreDivider: { fontSize: 12, opacity: 0.6, marginHorizontal: 2 },
  scoreTotal: { fontSize: 10, opacity: 0.8 },

  progressBarTrack: { height: 6, backgroundColor: '#1a1a1a', borderRadius: 3, overflow: 'hidden', marginBottom: 20 },
  progressBarFill: { height: '100%', borderRadius: 3 },

  remarksBlock: { backgroundColor: '#050505', borderWidth: 1, borderColor: 'rgba(255,255,255,0.03)', borderRadius: 16, padding: 16, flexDirection: 'row', gap: 12 },
  remarksAvatar: { width: 32, height: 32, borderRadius: 16, backgroundColor: '#1a1a1a', borderWidth: 1, borderColor: theme.border, justifyContent: 'center', alignItems: 'center' },
  remarksAvatarText: { color: theme.onSurfaceVariant, fontSize: 12, fontWeight: '500' },
  remarksLabel: { fontSize: 9, color: theme.onSurfaceVariant, letterSpacing: 1, fontWeight: 'bold', marginBottom: 4 },
  remarksText: { fontSize: 12, color: '#d4d4d4', fontStyle: 'italic', lineHeight: 18 }
});
