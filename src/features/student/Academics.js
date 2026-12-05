import React, { useState, useEffect } from 'react';
import { 
  View, 
  Text, 
  StyleSheet, 
  ScrollView, 
  TouchableOpacity, 
  ActivityIndicator 
} from 'react-native';
import { Feather } from '@expo/vector-icons';
import { supabase } from '../../lib/supabase';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useBottomTabBarHeight } from '@react-navigation/bottom-tabs';
import Animated, { 
  FadeInUp, 
  useAnimatedProps, 
  useAnimatedStyle,
  useSharedValue, 
  withTiming, 
  Easing 
} from 'react-native-reanimated';
import Svg, { Circle } from 'react-native-svg';

const AnimatedCircle = Animated.createAnimatedComponent(Circle);

const theme = {
  background: '#131313',
  primary: '#6366f1',
  onSurface: '#e5e2e1',
  onSurfaceVariant: '#a1a1aa',
  surface: '#1c1b1b',
  border: 'rgba(255,255,255,0.05)',
  emerald: '#10b981',
  yellow: '#f59e0b',
  rose: '#f43f5e',
};

const AnimatedProgressBar = ({ percent, barColor }) => {
  const widthVal = useSharedValue(0);
  
  useEffect(() => {
    widthVal.value = withTiming(percent, {
      duration: 1000,
      easing: Easing.out(Easing.exp)
    });
  }, [percent]);

  // Reanimated style for width percentage
  const reanimatedStyle = useAnimatedStyle(() => {
    return {
      width: `${widthVal.value}%`
    };
  });

  return (
    <View style={styles.progressBarBg}>
      <Animated.View style={[styles.progressBarFill, { backgroundColor: barColor }, reanimatedStyle]} />
    </View>
  );
};

export default function StudentAcademics() {
  const insets = useSafeAreaInsets();
  const tabBarHeight = useBottomTabBarHeight();
  
  const [currentUser, setCurrentUser] = useState(null);
  const [isLoading, setIsLoading] = useState(true);
  
  const [academicRecords, setAcademicRecords] = useState([]);
  const [aggregateScore, setAggregateScore] = useState(0);
  const [totalAssessments, setTotalAssessments] = useState(0);
  
  const [filterType, setFilterType] = useState('All');

  // SVG Circle Animation Values
  const strokeDashoffset = useSharedValue(351.8);

  useEffect(() => {
    const init = async () => {
      const userStr = await AsyncStorage.getItem('currentUser');
      if (userStr) {
        setCurrentUser(JSON.parse(userStr));
      }
    };
    init();
  }, []);

  useEffect(() => {
    if (currentUser?.id) fetchAcademicData();
  }, [currentUser]);

  useEffect(() => {
    // Animate circle once data is loaded
    if (!isLoading) {
      const targetOffset = 351.8 - (351.8 * aggregateScore) / 100;
      strokeDashoffset.value = withTiming(targetOffset, {
        duration: 1500,
        easing: Easing.out(Easing.cubic)
      });
    }
  }, [isLoading, aggregateScore]);

  const fetchAcademicData = async () => {
    setIsLoading(true);

    const { data, error } = await supabase
        .from('academic_records')
        .select('*, teachers(full_name, subject)')
        .eq('student_id', currentUser.id)
        .order('created_at', { ascending: false });

    if (!error && data) {
        // Filter out system evaluations as per web version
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
            const percent = possible > 0 ? (earned / possible) * 100 : 0;
            setAggregateScore(Math.round(percent * 10) / 10);
        }
    }
    
    setIsLoading(false);
  };

  const animatedCircleProps = useAnimatedProps(() => {
    return {
      strokeDashoffset: strokeDashoffset.value
    };
  });

  const availableTypes = ['All', ...new Set(academicRecords.map(r => r.assessment_type))];
  
  const filteredRecords = filterType === 'All' 
    ? academicRecords 
    : academicRecords.filter(r => r.assessment_type === filterType);

  const getStrokeColor = (score) => {
    if (score >= 80) return theme.emerald;
    if (score >= 50) return theme.yellow;
    return theme.rose;
  };

  if (isLoading) {
    return (
      <View style={[styles.container, { justifyContent: 'center', alignItems: 'center' }]}>
        <ActivityIndicator size="large" color={theme.primary} />
        <Text style={{ color: theme.onSurfaceVariant, marginTop: 16 }}>Compiling academic portfolio...</Text>
      </View>
    );
  }

  return (
    <View style={styles.container}>
      <ScrollView 
        contentContainerStyle={[styles.scrollContent, { paddingTop: Math.max(insets.top, 16) + 70, paddingBottom: tabBarHeight + 40 }]}
        showsVerticalScrollIndicator={false}
      >
        
        {/* HERO SECTION */}
        <Animated.View entering={FadeInUp} style={styles.heroContainer}>
          <View style={styles.heroTextContent}>
             <Feather name="trending-up" size={48} color={theme.primary} style={{ opacity: 0.2, position: 'absolute', right: -10, top: 10 }} />
             <Text style={styles.heroTitle}>Academic Portfolio</Text>
             <Text style={styles.heroSub}>
               Review your graded assessments, active assignments, and faculty feedback.
             </Text>
          </View>
          
          <View style={styles.heroCircleContent}>
            <Text style={styles.aggregateLabel}>AGGREGATE</Text>
            <View style={styles.svgWrapper}>
              <Svg width="128" height="128" viewBox="0 0 128 128" style={{ transform: [{ rotate: '-90deg' }] }}>
                <Circle cx="64" cy="64" r="56" fill="transparent" stroke="#171717" strokeWidth="8" />
                <AnimatedCircle 
                  cx="64" cy="64" r="56" fill="transparent" 
                  stroke={getStrokeColor(aggregateScore)} 
                  strokeWidth="8" 
                  strokeDasharray="351.8" 
                  strokeLinecap="round"
                  animatedProps={animatedCircleProps}
                />
              </Svg>
              <View style={styles.scoreTextWrapper}>
                 <Text style={styles.scoreText}>{aggregateScore}%</Text>
              </View>
            </View>
            <Text style={styles.totalGradedText}>{totalAssessments} Graded Units</Text>
          </View>
        </Animated.View>

        {/* FILTER CONTROLS */}
        <Animated.View entering={FadeInUp.delay(50)}>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.filterScroll}>
            {availableTypes.map((type, index) => {
              const isActive = filterType === type;
              return (
                <TouchableOpacity 
                  key={index} 
                  style={[styles.filterPill, isActive && styles.filterPillActive]}
                  onPress={() => setFilterType(type)}
                >
                  <Text style={[styles.filterPillText, isActive && styles.filterPillTextActive]}>{type}</Text>
                </TouchableOpacity>
              );
            })}
          </ScrollView>
        </Animated.View>

        {/* ASSESSMENTS FEED */}
        <View style={styles.feedContainer}>
          {filteredRecords.length === 0 ? (
            <Animated.View entering={FadeInUp.delay(100)} style={styles.emptyState}>
               <Feather name="target" size={48} color={theme.onSurfaceVariant} style={{ marginBottom: 16, opacity: 0.5 }} />
               <Text style={styles.emptyTitle}>No Records Found</Text>
               <Text style={styles.emptySub}>No {filterType !== 'All' ? filterType : 'academic'} assessments have been logged yet.</Text>
            </Animated.View>
          ) : (
            filteredRecords.map((record, index) => {
              const percent = (parseFloat(record.score_obtained) / parseFloat(record.total_score)) * 100;
              let scoreColor = theme.emerald;
              let scoreBg = 'rgba(16,185,129,0.1)';
              let scoreBorder = 'rgba(16,185,129,0.3)';
              
              if (percent < 50) { 
                scoreColor = theme.rose; scoreBg = 'rgba(244,63,94,0.1)'; scoreBorder = 'rgba(244,63,94,0.3)'; 
              } else if (percent < 75) { 
                scoreColor = theme.yellow; scoreBg = 'rgba(245,158,11,0.1)'; scoreBorder = 'rgba(245,158,11,0.3)'; 
              }

              return (
                <Animated.View key={record.id} entering={FadeInUp.delay(100 + (index * 50))} style={styles.recordCard}>
                  {/* Score Overlay */}
                  <View style={[styles.scoreBadge, { backgroundColor: scoreBg, borderColor: scoreBorder }]}>
                    <Text style={[styles.scoreBadgeText, { color: scoreColor }]}>{record.score_obtained}</Text>
                    <Text style={[styles.scoreBadgeTotal, { color: scoreColor }]}> / {record.total_score}</Text>
                  </View>

                  <View style={styles.recordHeader}>
                     <Text style={styles.recordType}>{record.assessment_type}</Text>
                     <Text style={styles.recordTitle} numberOfLines={2}>{record.title}</Text>
                     <View style={styles.recordMetaRow}>
                        <Feather name="book-open" size={12} color={theme.onSurfaceVariant} />
                        <Text style={styles.recordMetaText}>{record.teachers?.subject || 'General'}</Text>
                        <Text style={styles.recordMetaText}>•</Text>
                        <Text style={styles.recordMetaText}>{new Date(record.created_at).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })}</Text>
                     </View>
                  </View>

                  <AnimatedProgressBar percent={percent} barColor={scoreColor} />

                  <View style={styles.remarksBox}>
                    <View style={styles.teacherAvatar}>
                      <Text style={styles.teacherAvatarText}>{record.teachers?.full_name?.charAt(0) || 'T'}</Text>
                    </View>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.remarksLabel}>FACULTY REMARKS</Text>
                      <Text style={styles.remarksText}>
                        {record.remarks ? `"${record.remarks}"` : "No specific remarks provided for this assessment."}
                      </Text>
                    </View>
                  </View>
                </Animated.View>
              );
            })
          )}
        </View>

      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: theme.background,
  },
  scrollContent: {
    paddingHorizontal: 20,
  },
  heroContainer: {
    flexDirection: 'column',
    gap: 16,
    marginBottom: 24,
  },
  heroTextContent: {
    backgroundColor: theme.surface,
    borderRadius: 24,
    padding: 24,
    borderWidth: 1,
    borderColor: 'rgba(99, 102, 241, 0.3)',
    overflow: 'hidden',
  },
  heroTitle: {
    fontSize: 24,
    fontWeight: '300',
    color: theme.onSurface,
    marginBottom: 8,
  },
  heroSub: {
    fontSize: 13,
    color: 'rgba(165, 180, 252, 0.8)',
    lineHeight: 18,
  },
  heroCircleContent: {
    backgroundColor: theme.surface,
    borderRadius: 24,
    padding: 24,
    borderWidth: 1,
    borderColor: theme.border,
    alignItems: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 10 },
    shadowOpacity: 0.2,
    shadowRadius: 15,
  },
  aggregateLabel: {
    fontSize: 10,
    fontWeight: 'bold',
    color: theme.onSurfaceVariant,
    letterSpacing: 1.5,
    marginBottom: 16,
  },
  svgWrapper: {
    width: 128,
    height: 128,
    justifyContent: 'center',
    alignItems: 'center',
    position: 'relative',
  },
  scoreTextWrapper: {
    position: 'absolute',
    justifyContent: 'center',
    alignItems: 'center',
    width: '100%',
    height: '100%',
  },
  scoreText: {
    fontSize: 32,
    fontWeight: '300',
    color: theme.onSurface,
  },
  totalGradedText: {
    fontSize: 10,
    fontFamily: 'Courier',
    color: theme.onSurfaceVariant,
    marginTop: 16,
  },
  filterScroll: {
    paddingBottom: 16,
    gap: 8,
  },
  filterPill: {
    paddingHorizontal: 20,
    paddingVertical: 10,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: 'transparent',
  },
  filterPillActive: {
    backgroundColor: 'rgba(99, 102, 241, 0.1)',
    borderColor: 'rgba(99, 102, 241, 0.3)',
  },
  filterPillText: {
    fontSize: 12,
    fontWeight: '500',
    color: theme.onSurfaceVariant,
  },
  filterPillTextActive: {
    color: '#a5b4fc',
  },
  feedContainer: {
    gap: 16,
  },
  emptyState: {
    backgroundColor: theme.surface,
    borderRadius: 24,
    padding: 40,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: theme.border,
  },
  emptyTitle: {
    color: theme.onSurface,
    fontSize: 16,
    fontWeight: '500',
    marginBottom: 4,
  },
  emptySub: {
    color: theme.onSurfaceVariant,
    fontSize: 13,
    textAlign: 'center',
  },
  recordCard: {
    backgroundColor: theme.surface,
    borderRadius: 20,
    padding: 20,
    borderWidth: 1,
    borderColor: theme.border,
    position: 'relative',
    overflow: 'hidden',
  },
  scoreBadge: {
    position: 'absolute',
    top: 20,
    right: 20,
    flexDirection: 'row',
    alignItems: 'flex-end',
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 8,
    borderWidth: 1,
  },
  scoreBadgeText: {
    fontSize: 14,
    fontWeight: 'bold',
    fontFamily: 'Courier',
  },
  scoreBadgeTotal: {
    fontSize: 10,
    opacity: 0.8,
    marginBottom: 2,
    fontFamily: 'Courier',
  },
  recordHeader: {
    paddingRight: 80,
    marginBottom: 16,
  },
  recordType: {
    fontSize: 10,
    fontWeight: 'bold',
    color: '#a5b4fc',
    letterSpacing: 1,
    marginBottom: 8,
  },
  recordTitle: {
    fontSize: 16,
    fontWeight: '500',
    color: theme.onSurface,
    marginBottom: 8,
    lineHeight: 22,
  },
  recordMetaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  recordMetaText: {
    fontSize: 11,
    color: theme.onSurfaceVariant,
  },
  progressBarBg: {
    width: '100%',
    height: 6,
    backgroundColor: '#0a0a0a',
    borderRadius: 3,
    overflow: 'hidden',
    marginBottom: 16,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.02)'
  },
  progressBarFill: {
    height: '100%',
    borderRadius: 3,
  },
  remarksBox: {
    backgroundColor: '#0a0a0a',
    borderRadius: 12,
    padding: 12,
    flexDirection: 'row',
    gap: 12,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.02)',
  },
  teacherAvatar: {
    width: 24,
    height: 24,
    borderRadius: 12,
    backgroundColor: theme.surface,
    borderWidth: 1,
    borderColor: theme.border,
    justifyContent: 'center',
    alignItems: 'center',
  },
  teacherAvatarText: {
    fontSize: 10,
    fontWeight: 'bold',
    color: theme.onSurfaceVariant,
  },
  remarksLabel: {
    fontSize: 9,
    fontWeight: 'bold',
    color: theme.onSurfaceVariant,
    letterSpacing: 1,
    marginBottom: 4,
  },
  remarksText: {
    fontSize: 12,
    color: theme.onSurface,
    fontStyle: 'italic',
    lineHeight: 18,
  },
});
