import React, { useState, useEffect } from 'react';
import { 
  View, Text, StyleSheet, ScrollView, TouchableOpacity, ActivityIndicator,
  Image, Dimensions
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { MaterialIcons, Feather } from '@expo/vector-icons';
import Animated, { FadeInDown, FadeInRight, useSharedValue, useAnimatedStyle, withTiming, Easing, withRepeat, withSequence } from 'react-native-reanimated';
import { supabase } from '../../lib/supabase';
import { LinearGradient } from 'expo-linear-gradient';
import Svg, { Circle, Path, Defs, LinearGradient as SvgLinearGradient, Stop } from 'react-native-svg';
import AsyncStorage from '@react-native-async-storage/async-storage';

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

const CircularMetric = ({ percent, color, label }) => {
  const radius = 30;
  const strokeWidth = 5;
  const circumference = 2 * Math.PI * radius;
  const strokeDashoffset = useSharedValue(circumference);

  useEffect(() => {
    strokeDashoffset.value = withTiming(
      circumference - (percent / 100) * circumference, 
      { duration: 1500, easing: Easing.out(Easing.exp) }
    );
  }, [percent]);

  const animatedProps = useAnimatedStyle(() => {
    return {
      strokeDashoffset: strokeDashoffset.value
    };
  });

  return (
    <View style={styles.metricCard}>
       <View style={{ width: 80, height: 80, position: 'relative', marginBottom: 12 }}>
          <Svg width="100%" height="100%" viewBox="0 0 80 80" style={{ transform: [{ rotate: '-90deg' }] }}>
             <Circle cx="40" cy="40" r={radius} stroke={theme.surfaceContainerHighest} strokeWidth={strokeWidth} fill="none" />
             <AnimatedCircle 
                cx="40" cy="40" r={radius} 
                stroke={color} 
                strokeWidth={strokeWidth} 
                strokeDasharray={circumference}
                animatedProps={animatedProps}
                fill="none" 
                strokeLinecap="round"
             />
          </Svg>
          <View style={[StyleSheet.absoluteFillObject, { justifyContent: 'center', alignItems: 'center' }]}>
             <Text style={styles.metricPercentText}>{percent}%</Text>
          </View>
       </View>
       <Text style={styles.metricLabel}>{label}</Text>
    </View>
  );
};

export default function ParentAcademicInsights({ navigation, route }) {
  // If no specific child passed, will try to load default student for parent
  const { childId, childName } = route.params || {};
  const [currentUser, setCurrentUser] = useState(null);
  const [student, setStudent] = useState(null);
  const [isLoading, setIsLoading] = useState(true);

  // Mock data for AI insights as the schema might not hold unstructured AI feedback yet
  const aiInsight = "Shows exceptional aptitude in quantitative analysis but would benefit from more frequent participation in humanities discussions. Logical reasoning skills are in the top 5% of the cohort.";
  const teacherRemark = "A dedicated student. The recent project on thermodynamics was outstanding, demonstrating a clear grasp of complex principles.";

  useEffect(() => {
    const init = async () => {
      try {
        const userStr = await AsyncStorage.getItem('currentUser');
        if (userStr) {
           const user = JSON.parse(userStr);
           setCurrentUser(user);
           
           // Fetch child logic
           let sid = childId;
           if (!sid) {
              const { data: rels } = await supabase.from('parent_student_relations').select('student_id, students(*)').eq('parent_id', user.id).limit(1);
              if (rels && rels.length > 0) {
                 sid = rels[0].student_id;
                 setStudent(rels[0].students);
              }
           } else {
              const { data: stData } = await supabase.from('students').select('*').eq('id', sid).single();
              setStudent(stData);
           }
        }
      } catch (e) {
        console.warn(e);
      }
      setIsLoading(false);
    };
    init();
  }, [childId]);

  if (isLoading) {
    return (
      <View style={styles.loadingContainer}>
        <ActivityIndicator size="large" color={theme.primary} />
      </View>
    );
  }

  const sName = student?.name || childName || "Student";
  const initials = sName.substring(0, 2).toUpperCase();

  return (
    <SafeAreaView style={styles.container} edges={['top']}>
      {/* Top Header */}
      <View style={styles.header}>
         <View style={{flexDirection: 'row', alignItems: 'center', gap: 12}}>
            <TouchableOpacity onPress={() => navigation.goBack()} style={styles.avatarMini}>
               <Text style={{color: theme.primary, fontWeight: '700', fontSize: 14}}>{initials}</Text>
            </TouchableOpacity>
            <Text style={styles.headerTitle}>Student Insights</Text>
         </View>
         <TouchableOpacity style={styles.iconBtn}>
            <MaterialIcons name="notifications-none" size={24} color={theme.onSurfaceVariant} />
         </TouchableOpacity>
      </View>

      <ScrollView contentContainerStyle={styles.scrollContent} showsVerticalScrollIndicator={false}>
         
         <Animated.View entering={FadeInDown.duration(400)}>
            <Text style={styles.pageTitle}>Academic Report</Text>
            <Text style={styles.pageSubtitle}>Comprehensive term analysis for {sName}</Text>
         </Animated.View>

         {/* Summary Card */}
         <Animated.View entering={FadeInDown.duration(400).delay(100)} style={styles.summaryCard}>
            {/* Glowing Orb Bg */}
            <View style={styles.glowingOrb} />
            
            <View style={styles.summaryInfo}>
               <View style={styles.summaryAvatarLg}>
                  <Text style={{fontSize: 28, fontWeight: '700', color: theme.primary}}>{initials}</Text>
               </View>
               <Text style={styles.studentNameText}>{sName}</Text>
               <View style={{flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 4}}>
                  <MaterialIcons name="trending-up" size={16} color={theme.secondary} />
                  <Text style={styles.trendText}>Performance Trend: ↑ 4.2% from last term</Text>
               </View>
            </View>

            <View style={styles.avgBox}>
               <Text style={styles.avgLabel}>Overall Average</Text>
               <Text style={styles.avgValue}>88%</Text>
               
               {/* Sparkline mock */}
               <Svg height="40" width="100%" viewBox="0 0 200 40" preserveAspectRatio="none" style={{marginTop: 8}}>
                 <Defs>
                   <SvgLinearGradient id="grad" x1="0" y1="0" x2="0" y2="1">
                     <Stop offset="0%" stopColor={theme.primaryContainer} stopOpacity="0.5" />
                     <Stop offset="100%" stopColor={theme.primaryContainer} stopOpacity="0" />
                   </SvgLinearGradient>
                 </Defs>
                 <Path d="M0,35 Q20,30 40,32 T80,25 T120,15 T160,20 T200,5" fill="none" stroke={theme.primaryContainer} strokeWidth="3" />
                 <Path d="M0,40 L0,35 Q20,30 40,32 T80,25 T120,15 T160,20 T200,5 L200,40 Z" fill="url(#grad)" />
                 <Circle cx="200" cy="5" r="4" fill={theme.primary} />
               </Svg>
            </View>
         </Animated.View>

         {/* Core Strengths */}
         <Animated.View entering={FadeInRight.duration(400).delay(200)} style={styles.glassPanel}>
            <View style={{flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 16}}>
               <MaterialIcons name="star" size={24} color={theme.secondary} />
               <Text style={styles.sectionTitle}>Core Strengths</Text>
            </View>
            <View style={styles.metricsRow}>
               <CircularMetric percent={94} color={theme.primary} label="Mathematics" />
               <CircularMetric percent={91} color={theme.secondary} label="Physics" />
               <CircularMetric percent={89} color={theme.tertiary} label={"Logical\nReasoning"} />
            </View>
         </Animated.View>

         {/* Focus Areas */}
         <Animated.View entering={FadeInRight.duration(400).delay(300)} style={[styles.glassPanel, { borderLeftWidth: 4, borderLeftColor: theme.tertiary }]}>
            <View style={{flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 16}}>
               <MaterialIcons name="psychology" size={24} color={theme.tertiary} />
               <Text style={styles.sectionTitle}>Focus Areas</Text>
            </View>
            
            <View style={styles.focusList}>
               <View style={styles.focusItem}>
                  <View style={{flex: 1}}>
                     <Text style={styles.focusTitle}>Verbal Communication</Text>
                     <Text style={styles.focusDesc}>Participation in group discussions</Text>
                  </View>
                  <View style={styles.growthBadge}>
                     <MaterialIcons name="arrow-upward" size={14} color={theme.tertiary} />
                     <Text style={styles.growthBadgeText}>GROWTH OPPORTUNITY</Text>
                  </View>
               </View>

               <View style={styles.focusItem}>
                  <View style={{flex: 1}}>
                     <Text style={styles.focusTitle}>Literature</Text>
                     <Text style={styles.focusDesc}>Analytical essay structuring</Text>
                  </View>
                  <View style={styles.growthBadge}>
                     <MaterialIcons name="arrow-upward" size={14} color={theme.tertiary} />
                     <Text style={styles.growthBadgeText}>GROWTH OPPORTUNITY</Text>
                  </View>
               </View>
            </View>
         </Animated.View>

         {/* Exply AI Insight */}
         <Animated.View entering={FadeInDown.duration(400).delay(400)} style={[styles.glassPanel, { borderColor: 'rgba(79, 70, 229, 0.3)', overflow: 'hidden' }]}>
            <LinearGradient colors={['rgba(79, 70, 229, 0.1)', 'transparent']} style={StyleSheet.absoluteFill} start={{x:0, y:0}} end={{x:1, y:1}} />
            <View style={{flexDirection: 'row', alignItems: 'center', gap: 12, marginBottom: 16}}>
               <View style={styles.aiIconBox}>
                  <MaterialIcons name="auto-awesome" size={20} color={theme.onPrimaryContainer} />
               </View>
               <Text style={styles.sectionTitle}>Exply AI Insight</Text>
            </View>
            <Text style={styles.insightText}>"{aiInsight}"</Text>
         </Animated.View>

         {/* Teacher Remarks */}
         <Animated.View entering={FadeInDown.duration(400).delay(500)} style={styles.glassPanel}>
            <View style={{flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 16}}>
               <MaterialIcons name="forum" size={24} color={theme.onSurfaceVariant} />
               <Text style={styles.sectionTitle}>Teacher Remarks</Text>
            </View>
            <View style={styles.quoteBlock}>
               <Text style={styles.quoteText}>"{teacherRemark}"</Text>
            </View>
            <View style={{flexDirection: 'row', alignItems: 'center', gap: 12, marginTop: 16}}>
               <View style={styles.teacherAvatar}>
                  <Text style={{color: theme.onSurface, fontWeight: '700', fontSize: 12}}>SJ</Text>
               </View>
               <Text style={styles.teacherName}>- Mrs. Sarah Jenkins, Science Dept.</Text>
            </View>
         </Animated.View>

         {/* Recommended Actions */}
         <Animated.View entering={FadeInDown.duration(400).delay(600)} style={{marginBottom: 40}}>
            <Text style={styles.recSectionTitle}>Recommended Actions</Text>
            
            <View style={{gap: 16}}>
               <TouchableOpacity style={styles.actionCard} activeOpacity={0.7}>
                  <View style={[styles.actionIconBox, { backgroundColor: theme.surfaceContainerHighest }]}>
                     <MaterialIcons name="record-voice-over" size={20} color={theme.onSurfaceVariant} />
                  </View>
                  <Text style={styles.actionTitle}>Join Debate Club</Text>
                  <Text style={styles.actionDesc}>Improves verbal communication and argumentative structuring.</Text>
                  <View style={styles.actionFooter}>
                     <Text style={styles.actionFooterText}>ENROLL</Text>
                     <MaterialIcons name="chevron-right" size={16} color={theme.primary} />
                  </View>
               </TouchableOpacity>

               <TouchableOpacity style={styles.actionCard} activeOpacity={0.7}>
                  <View style={[styles.actionIconBox, { backgroundColor: theme.surfaceContainerHighest }]}>
                     <MaterialIcons name="functions" size={20} color={theme.onSurfaceVariant} />
                  </View>
                  <Text style={styles.actionTitle}>Adv. Calculus Workshop</Text>
                  <Text style={styles.actionDesc}>Capitalize on core strengths in mathematics with advanced placement prep.</Text>
                  <View style={styles.actionFooter}>
                     <Text style={styles.actionFooterText}>VIEW DETAILS</Text>
                     <MaterialIcons name="chevron-right" size={16} color={theme.primary} />
                  </View>
               </TouchableOpacity>
            </View>
         </Animated.View>

         <View style={{height: 60}} />
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: theme.background },
  loadingContainer: { flex: 1, backgroundColor: theme.background, justifyContent: 'center', alignItems: 'center' },
  
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 24, paddingVertical: 16, backgroundColor: 'rgba(28, 27, 27, 0.8)', borderBottomWidth: 1, borderBottomColor: theme.border },
  avatarMini: { width: 36, height: 36, borderRadius: 18, backgroundColor: theme.surfaceContainerHigh, borderWidth: 1, borderColor: theme.border, justifyContent: 'center', alignItems: 'center' },
  headerTitle: { color: theme.primary, fontSize: 20, fontWeight: '600' },
  iconBtn: { width: 40, height: 40, borderRadius: 20, backgroundColor: theme.surfaceContainerHigh, justifyContent: 'center', alignItems: 'center', borderWidth: 1, borderColor: theme.border },
  
  scrollContent: { padding: 16 },
  
  pageTitle: { color: theme.onSurface, fontSize: 28, fontWeight: '700', marginBottom: 4 },
  pageSubtitle: { color: theme.onSurfaceVariant, fontSize: 16, marginBottom: 24 },

  summaryCard: { backgroundColor: 'rgba(23, 23, 23, 0.7)', borderRadius: 24, padding: 24, borderWidth: 1, borderColor: theme.border, marginBottom: 24, overflow: 'hidden' },
  glowingOrb: { position: 'absolute', top: -40, right: -40, width: 200, height: 200, borderRadius: 100, backgroundColor: 'rgba(79, 70, 229, 0.2)', opacity: 0.5 },
  summaryInfo: { alignItems: 'center', marginBottom: 24 },
  summaryAvatarLg: { width: 80, height: 80, borderRadius: 40, backgroundColor: theme.surfaceContainerHighest, borderWidth: 2, borderColor: 'rgba(79, 70, 229, 0.5)', justifyContent: 'center', alignItems: 'center', marginBottom: 12, shadowColor: theme.primaryContainer, shadowOffset: {width:0, height:4}, shadowOpacity: 0.3, shadowRadius: 10 },
  studentNameText: { color: theme.onSurface, fontSize: 24, fontWeight: '700' },
  trendText: { color: theme.secondary, fontSize: 14, fontWeight: '600' },
  
  avgBox: { backgroundColor: 'rgba(255,255,255,0.05)', borderRadius: 16, padding: 20, borderWidth: 1, borderColor: theme.border, alignItems: 'center' },
  avgLabel: { color: theme.onSurfaceVariant, fontSize: 12, fontWeight: '600', textTransform: 'uppercase', letterSpacing: 1, marginBottom: 4 },
  avgValue: { color: theme.primary, fontSize: 48, fontWeight: '700', letterSpacing: -2 },

  glassPanel: { backgroundColor: 'rgba(23, 23, 23, 0.7)', borderRadius: 20, padding: 24, borderWidth: 1, borderColor: theme.border, marginBottom: 24 },
  sectionTitle: { color: theme.onSurface, fontSize: 20, fontWeight: '600' },

  metricsRow: { flexDirection: 'row', justifyContent: 'space-between', flexWrap: 'wrap' },
  metricCard: { width: '31%', backgroundColor: 'rgba(255,255,255,0.05)', borderRadius: 16, padding: 12, borderWidth: 1, borderColor: theme.border, alignItems: 'center' },
  metricPercentText: { color: theme.onSurface, fontSize: 18, fontWeight: '700' },
  metricLabel: { color: theme.onSurfaceVariant, fontSize: 12, textAlign: 'center', lineHeight: 16 },

  focusList: { gap: 12 },
  focusItem: { backgroundColor: 'rgba(255,255,255,0.03)', borderRadius: 12, padding: 16, borderWidth: 1, borderColor: theme.border, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  focusTitle: { color: theme.onSurface, fontSize: 16, fontWeight: '600', marginBottom: 2 },
  focusDesc: { color: theme.onSurfaceVariant, fontSize: 13 },
  growthBadge: { flexDirection: 'row', alignItems: 'center', backgroundColor: 'rgba(255,255,255,0.1)', paddingHorizontal: 10, paddingVertical: 4, borderRadius: 16, gap: 4 },
  growthBadgeText: { color: theme.tertiary, fontSize: 10, fontWeight: '700', textTransform: 'uppercase' },

  aiIconBox: { width: 32, height: 32, borderRadius: 8, backgroundColor: theme.primaryContainer, justifyContent: 'center', alignItems: 'center', shadowColor: theme.primaryContainer, shadowOffset: {width:0, height:4}, shadowOpacity: 0.3, shadowRadius: 8 },
  insightText: { color: theme.onSurfaceVariant, fontSize: 16, lineHeight: 26, fontStyle: 'italic' },

  quoteBlock: { borderLeftWidth: 2, borderLeftColor: theme.border, paddingLeft: 16 },
  quoteText: { color: theme.onSurfaceVariant, fontSize: 16, lineHeight: 26, fontStyle: 'italic' },
  teacherAvatar: { width: 32, height: 32, borderRadius: 16, backgroundColor: theme.surfaceContainerHighest, justifyContent: 'center', alignItems: 'center' },
  teacherName: { color: theme.onSurface, fontSize: 14 },

  recSectionTitle: { color: theme.onSurface, fontSize: 24, fontWeight: '700', marginBottom: 20 },
  actionCard: { backgroundColor: 'rgba(23, 23, 23, 0.7)', borderRadius: 20, padding: 20, borderWidth: 1, borderColor: theme.border },
  actionIconBox: { width: 40, height: 40, borderRadius: 20, justifyContent: 'center', alignItems: 'center', marginBottom: 16 },
  actionTitle: { color: theme.onSurface, fontSize: 18, fontWeight: '600', marginBottom: 8 },
  actionDesc: { color: theme.onSurfaceVariant, fontSize: 14, lineHeight: 20, marginBottom: 16 },
  actionFooter: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  actionFooterText: { color: theme.primary, fontSize: 12, fontWeight: '700', textTransform: 'uppercase', letterSpacing: 1 }
});
