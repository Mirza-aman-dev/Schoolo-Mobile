import React, { useState, useEffect } from 'react';
import { 
  View, 
  Text, 
  StyleSheet, 
  ScrollView, 
  TouchableOpacity, 
  ActivityIndicator, 
  Dimensions 
} from 'react-native';
import { Feather, MaterialIcons } from '@expo/vector-icons';
import { supabase } from '../../lib/supabase';
import { generateStudentIntel } from '../../lib/groq';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useBottomTabBarHeight } from '@react-navigation/bottom-tabs';
import Animated, { 
  FadeInUp, 
  useAnimatedStyle, 
  useSharedValue, 
  withRepeat, 
  withTiming, 
  Easing 
} from 'react-native-reanimated';

const { width } = Dimensions.get('window');

const theme = {
  background: '#131313',
  primary: '#6366f1', // Indigo
  primaryContainer: 'rgba(99, 102, 241, 0.1)',
  onPrimary: '#312e81',
  onSurface: '#e5e2e1',
  onSurfaceVariant: '#a1a1aa',
  surface: '#1c1b1b',
  border: 'rgba(255,255,255,0.05)',
  cyan: '#22d3ee',
  emerald: '#10b981',
  rose: '#f43f5e',
};

const calculateTime = (startTime, addMinutes) => {
  if (!startTime) return "00:00";
  const [hours, minutes] = startTime.split(':').map(Number);
  const date = new Date();
  date.setHours(hours, minutes + addMinutes, 0);
  return date.toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit', hour12: false });
};

const isCurrentPeriod = (startStr, endStr) => {
  const now = new Date();
  const currentMinutes = now.getHours() * 60 + now.getMinutes();
  const [startH, startM] = startStr.split(':').map(Number);
  const [endH, endM] = endStr.split(':').map(Number);
  return currentMinutes >= (startH * 60 + startM) && currentMinutes < (endH * 60 + endM);
};

// Liquid Graph Component
const LiquidGraph = ({ percent, color, label, subLabel }) => {
  const rotation1 = useSharedValue(0);
  const rotation2 = useSharedValue(0);

  useEffect(() => {
    rotation1.value = withRepeat(
      withTiming(360, { duration: 4000, easing: Easing.linear }),
      -1
    );
    rotation2.value = withRepeat(
      withTiming(-360, { duration: 5000, easing: Easing.linear }),
      -1
    );
  }, []);

  const animatedStyle1 = useAnimatedStyle(() => ({ transform: [{ rotate: `${rotation1.value}deg` }] }));
  const animatedStyle2 = useAnimatedStyle(() => ({ transform: [{ rotate: `${rotation2.value}deg` }] }));

  return (
    <Animated.View entering={FadeInUp} style={styles.liquidCard}>
      <View style={{ flex: 1 }}>
        <Text style={styles.liquidLabel}>{label}</Text>
        <Text style={styles.liquidSub}>{subLabel}</Text>
      </View>
      <View style={[styles.liquidCircleWrap, { shadowColor: color, borderColor: `${color}40` }]}>
        <View style={styles.liquidInner}>
          <Animated.View style={[styles.wave, { backgroundColor: `${color}30`, top: `${100 - percent}%` }, animatedStyle1]} />
          <Animated.View style={[styles.wave, { backgroundColor: `${color}40`, top: `${105 - percent}%` }, animatedStyle2]} />
          <Text style={[styles.liquidPercent, { color }]}>{percent}%</Text>
        </View>
      </View>
    </Animated.View>
  );
};

export default function StudentDashboard({ navigation }) {
  const insets = useSafeAreaInsets();
  const tabBarHeight = useBottomTabBarHeight();
  
  const [currentUser, setCurrentUser] = useState(null);
  const [studentData, setStudentData] = useState(null);
  const [classData, setClassData] = useState(null);
  const [isLoading, setIsLoading] = useState(true);
  
  const [timetable, setTimetable] = useState([]);
  const [currentDayStr, setCurrentDayStr] = useState("");
  const [isOffDay, setIsOffDay] = useState(false);
  const [holidayReason, setHolidayReason] = useState(null);
  
  const [attendancePercent, setAttendancePercent] = useState(100);
  const [academicPercent, setAcademicPercent] = useState(0);

  const [intelText, setIntelText] = useState("Exply AI is securely synthesizing your daily telemetry...");

  const triggerTypewriter = (text) => {
    let i = 0;
    setIntelText("");
    const interval = setInterval(() => {
      if (i < text.length) {
        setIntelText(text.substring(0, i + 1));
        i++;
      } else {
        clearInterval(interval);
      }
    }, 25);
  };

  useEffect(() => {
    const init = async () => {
      const userStr = await AsyncStorage.getItem('currentUser');
      if (userStr) {
        setCurrentUser(JSON.parse(userStr));
      } else {
        navigation.replace('Authentication');
      }
    };
    init();
  }, []);

  useEffect(() => {
    if (currentUser?.school_id) fetchDashboardData();
  }, [currentUser]);

  const fetchDashboardData = async () => {
    setIsLoading(true);

    let dayIndex = new Date().getDay();
    const daysShort = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
    const daysLong = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
    
    let activeDayShort = daysShort[dayIndex];
    let activeDayLong = daysLong[dayIndex];
    setCurrentDayStr(activeDayShort);

    const schoolId = currentUser.school_id;

    // 1. Fetch Student & Class securely
    const { data: student } = await supabase
        .from('students')
        .select('*, classes(*)')
        .eq('school_id', schoolId)
        .eq('id', currentUser.id)
        .single();

    if (student) {
        setStudentData(student);
        setClassData(student.classes);

        // 2. Fetch Timetable
        const { data: entries } = await supabase
            .from('timetable_entries')
            .select('*, class_subjects(subject_name, teachers(full_name))')
            .eq('class_id', student.classes.id)
            .in('day_of_week', [activeDayShort, activeDayLong]);

        // Holiday Check
        const todayDateStr = new Date().toISOString().split('T')[0];
        const { data: holidayData } = await supabase
            .from('academic_calendar')
            .select('*')
            .eq('school_id', schoolId)
            .eq('event_date', todayDateStr)
            .eq('event_type', 'Holiday')
            .maybeSingle();

        let localIsOffDay = false;
        let localHolidayReason = null;

        if (holidayData) {
            localIsOffDay = true;
            localHolidayReason = holidayData.title;
            setIsOffDay(true);
            setHolidayReason(holidayData.title);
        } else {
            setIsOffDay(false);
            setHolidayReason(null);
        }

        let scheduleMap = [];
        const baseStartTime = student.classes.start_time || "09:00";
        const baseDuration = student.classes.period_duration || 45;
        const totalPeriods = student.classes.total_periods || 8;

        for (let p = 1; p <= totalPeriods; p++) {
            const entry = entries?.find(e => String(e.period_number) === String(p));
            const startMins = (p - 1) * baseDuration;
            const sTime = calculateTime(baseStartTime, startMins);
            const eTime = calculateTime(baseStartTime, startMins + baseDuration);
            const isActive = isCurrentPeriod(sTime, eTime);

            if (entry) {
                scheduleMap.push({ 
                    period: p, 
                    startTime: sTime, 
                    endTime: eTime, 
                    subject: entry.class_subjects?.subject_name || 'Subject', 
                    teacher: entry.class_subjects?.teachers?.full_name || 'Faculty', 
                    isActive, 
                    type: 'Class' 
                });
            } else {
                scheduleMap.push({ period: p, startTime: sTime, endTime: eTime, type: 'Free', isActive });
            }
        }
        setTimetable(scheduleMap);

        // 3. Academic Stats
        let computedAcademicPercent = 0;
        const { data: academics } = await supabase
            .from('academic_records')
            .select('*')
            .eq('school_id', schoolId)
            .eq('student_id', student.id);
            
        if (academics && academics.length > 0) {
            let earned = 0; let possible = 0;
            academics.forEach(r => { 
                earned += parseFloat(r.score_obtained ?? r.marks_obtained ?? r.score ?? r.marks ?? 0); 
                possible += parseFloat(r.total_score ?? r.max_marks ?? r.total_marks ?? 100); 
            });
            computedAcademicPercent = possible > 0 ? Math.round((earned / possible) * 100) : 0;
            setAcademicPercent(computedAcademicPercent);
        } else {
            setAcademicPercent(0); 
        }

        // 4. Attendance Stats
        const { count: totalLogs } = await supabase
            .from('daily_attendance')
            .select('*', { count: 'exact', head: true })
            .eq('school_id', schoolId)
            .eq('student_id', student.id);

        const { count: absentCount } = await supabase
            .from('daily_attendance')
            .select('*', { count: 'exact', head: true })
            .eq('school_id', schoolId)
            .eq('student_id', student.id)
            .eq('status', 'Absent');
            
        const total = totalLogs || 0;
        const absents = absentCount || 0;
        
        let computedAttendancePercent = 100;
        if (total === 0) setAttendancePercent(100); 
        else {
            computedAttendancePercent = Math.max(0, Math.round(((total - absents) / total) * 100));
            setAttendancePercent(computedAttendancePercent);
        }
        
        // Exply AI
        const localActivePeriod = scheduleMap.find(t => t.isActive);
        const aiMetricsPayload = {
            day: new Date().toLocaleDateString('en-US', { weekday: 'long' }),
            attendanceRate: computedAttendancePercent + "%",
            academicScore: computedAcademicPercent + "%",
            upcomingClass: localActivePeriod ? localActivePeriod.subject : "None",
            offDay: localIsOffDay ? localHolidayReason : (activeDayShort === 'Sun' ? "Sunday" : false)
        };
        const intel = await generateStudentIntel(aiMetricsPayload);
        triggerTypewriter(intel);
    }
    setIsLoading(false);
  };

  const currentActivePeriod = timetable.find(t => t.isActive);
  const firstName = studentData?.full_name?.split(' ')[0] || '';

  if (isLoading) {
    return (
      <View style={[styles.container, { justifyContent: 'center', alignItems: 'center' }]}>
        <ActivityIndicator size="large" color={theme.primary} />
        <Text style={{ color: theme.onSurfaceVariant, marginTop: 16 }}>Initializing Space...</Text>
      </View>
    );
  }

  return (
    <View style={styles.container}>
      <ScrollView 
        contentContainerStyle={[styles.scrollContent, { paddingTop: Math.max(insets.top, 16) + 70, paddingBottom: tabBarHeight + 40 }]}
        showsVerticalScrollIndicator={false}
      >
        {/* 1. HERO SECTION */}
        <Animated.View entering={FadeInUp} style={styles.heroCard}>
          <View style={styles.heroBadgeRow}>
             <View style={styles.classBadge}>
               <Text style={styles.classBadgeText}>CLASS {classData?.class_name}</Text>
             </View>
             <Text style={styles.rollBadgeText}>Roll No: {studentData?.roll_number}</Text>
          </View>
          <Text style={styles.heroTitle}>Welcome back, {firstName}!</Text>
          <Text style={styles.heroSub}>
            {currentDayStr === 'Sun' ? 'Today is Sunday. Enjoy your day off!' : 
             currentActivePeriod ? `You are currently in Period ${currentActivePeriod.period} learning ${currentActivePeriod.subject}.` : 
             `Classes for today have either not started or already ended.`}
          </Text>
          {/* Decorative Circle */}
          <View style={styles.heroDeco} />
        </Animated.View>

        {/* EXPLY AI SUMMARY SECTION */}
        <Animated.View entering={FadeInUp.delay(50)} style={styles.aiBox}>
          <View style={styles.aiBoxGlow} />
          <View style={{flexDirection: 'row', alignItems: 'center', gap: 12}}>
            <View style={styles.aiIconWrap}>
              <Feather name="cpu" size={20} color={theme.primary} />
            </View>
            <View style={{flex: 1}}>
              <Text style={styles.aiBoxTitle}>EXPLY AI ASSISTANT</Text>
              <Text style={[styles.aiBoxText, intelText.includes("Exply AI is") && { color: theme.primaryContainer }]}>
                {intelText}
                {intelText.length > 0 && !intelText.includes("Exply AI is") && <Text style={{color: theme.primary}}>_</Text>}
              </Text>
            </View>
          </View>
        </Animated.View>

        {/* 2. KPIs & QUICK ACTIONS */}
        <View style={styles.kpiGrid}>
           <LiquidGraph percent={attendancePercent} color={theme.cyan} label="Attendance" subLabel="Current Term" />
           <LiquidGraph percent={academicPercent} color={theme.emerald} label="Academics" subLabel="Aggregate" />
        </View>

        <View style={styles.actionsRow}>
           <TouchableOpacity style={styles.actionBtn} onPress={() => navigation.navigate('Academics')}>
             <View style={[styles.actionIconWrap, { backgroundColor: 'rgba(16,185,129,0.1)', borderColor: 'rgba(16,185,129,0.3)' }]}>
               <Feather name="trending-up" size={18} color={theme.emerald} />
             </View>
             <Text style={styles.actionText}>Academics</Text>
           </TouchableOpacity>
           
           <TouchableOpacity style={styles.actionBtn} onPress={() => navigation.navigate('Timetable')}>
             <View style={[styles.actionIconWrap, { backgroundColor: 'rgba(34,211,238,0.1)', borderColor: 'rgba(34,211,238,0.3)' }]}>
               <Feather name="calendar" size={18} color={theme.cyan} />
             </View>
             <Text style={styles.actionText}>Calendar</Text>
           </TouchableOpacity>
        </View>

        {/* 3. TIMETABLE */}
        <Animated.View entering={FadeInUp.delay(100)} style={styles.timetableSection}>
          <Text style={styles.sectionLabel}>My Timetable • {currentDayStr}</Text>
          
          {isOffDay ? (
             <View style={styles.offDayCard}>
               <Feather name="calendar" size={32} color={theme.primary} style={{ marginBottom: 12 }} />
               <Text style={styles.offDayTitle}>{holidayReason ? `Holiday: ${holidayReason}` : "Off Day Detected"}</Text>
               <Text style={styles.offDaySub}>No scheduled classes for today.</Text>
             </View>
          ) : currentDayStr === 'Sun' ? (
             <View style={styles.offDayCard}>
               <Feather name="check-circle" size={32} color={theme.onSurfaceVariant} style={{ marginBottom: 12 }} />
               <Text style={styles.offDayTitle}>No Classes Today</Text>
             </View>
          ) : (
             <View style={styles.timetableCard}>
               {timetable.map((slot, index) => (
                 <View key={slot.period} style={[styles.timetableRow, slot.isActive && styles.timetableRowActive, index === timetable.length - 1 && { borderBottomWidth: 0 }]}>
                    <View style={[styles.timeCol, slot.isActive && styles.timeColActive]}>
                      <Text style={[styles.periodNum, slot.isActive && { color: theme.primary }]}>P{slot.period}</Text>
                      <Text style={styles.timeStr}>{slot.startTime}</Text>
                    </View>
                    <View style={styles.subjectCol}>
                       {slot.type === 'Class' ? (
                         <>
                           <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 4 }}>
                             <Text style={[styles.subjectName, slot.isActive && { color: theme.primary }]}>{slot.subject}</Text>
                             {slot.isActive && (
                               <View style={styles.liveBadge}>
                                 <Text style={styles.liveBadgeText}>LIVE</Text>
                               </View>
                             )}
                           </View>
                           <Text style={styles.teacherName}>{slot.teacher}</Text>
                         </>
                       ) : (
                         <Text style={styles.freePeriodText}>Free Period</Text>
                       )}
                    </View>
                 </View>
               ))}
             </View>
          )}
        </Animated.View>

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
  heroCard: {
    backgroundColor: theme.surface,
    borderRadius: 24,
    padding: 24,
    borderWidth: 1,
    borderColor: 'rgba(99, 102, 241, 0.3)',
    marginBottom: 20,
    overflow: 'hidden',
    shadowColor: theme.primary,
    shadowOffset: { width: 0, height: 10 },
    shadowOpacity: 0.1,
    shadowRadius: 20,
  },
  heroDeco: {
    position: 'absolute',
    right: -40,
    bottom: -40,
    width: 150,
    height: 150,
    borderRadius: 75,
    backgroundColor: theme.primary,
    opacity: 0.1,
  },
  heroBadgeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    marginBottom: 16,
    zIndex: 2,
  },
  classBadge: {
    backgroundColor: theme.primaryContainer,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: 'rgba(99, 102, 241, 0.3)',
  },
  classBadgeText: {
    color: theme.primary,
    fontSize: 10,
    fontWeight: 'bold',
    letterSpacing: 1,
  },
  rollBadgeText: {
    color: theme.onSurfaceVariant,
    fontSize: 12,
    fontFamily: 'Courier',
  },
  heroTitle: {
    fontSize: 28,
    fontWeight: '300',
    color: theme.onSurface,
    marginBottom: 8,
    zIndex: 2,
  },
  heroSub: {
    fontSize: 14,
    color: 'rgba(165, 180, 252, 0.8)',
    lineHeight: 20,
    zIndex: 2,
  },
  aiBox: {
    backgroundColor: '#0a0a0a',
    borderRadius: 20,
    padding: 16,
    borderWidth: 1,
    borderColor: 'rgba(99, 102, 241, 0.2)',
    marginBottom: 20,
    position: 'relative',
    overflow: 'hidden',
  },
  aiBoxGlow: {
    position: 'absolute',
    top: -20,
    left: -20,
    width: 100,
    height: 100,
    borderRadius: 50,
    backgroundColor: theme.primary,
    opacity: 0.05,
  },
  aiIconWrap: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: 'rgba(99, 102, 241, 0.1)',
    justifyContent: 'center',
    alignItems: 'center',
    borderWidth: 1,
    borderColor: 'rgba(99, 102, 241, 0.2)'
  },
  aiBoxTitle: {
    fontSize: 10,
    fontWeight: 'bold',
    color: theme.primary,
    letterSpacing: 1.5,
    marginBottom: 4,
  },
  aiBoxText: {
    color: theme.onSurface,
    fontSize: 13,
    lineHeight: 20,
    fontFamily: 'Courier',
  },
  kpiGrid: {
    flexDirection: 'row',
    gap: 16,
    marginBottom: 16,
  },
  liquidCard: {
    flex: 1,
    backgroundColor: theme.surface,
    borderRadius: 20,
    padding: 16,
    borderWidth: 1,
    borderColor: theme.border,
    flexDirection: 'row',
    alignItems: 'center',
  },
  liquidLabel: {
    fontSize: 10,
    fontWeight: 'bold',
    textTransform: 'uppercase',
    letterSpacing: 1,
    color: theme.onSurfaceVariant,
    marginBottom: 4,
  },
  liquidSub: {
    fontSize: 12,
    color: theme.onSurfaceVariant,
  },
  liquidCircleWrap: {
    width: 48,
    height: 48,
    borderRadius: 24,
    borderWidth: 1,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: '#0a0a0a',
    shadowOffset: { width: 0, height: 0 },
    shadowOpacity: 1,
    shadowRadius: 10,
  },
  liquidInner: {
    width: '100%',
    height: '100%',
    borderRadius: 24,
    overflow: 'hidden',
    position: 'relative',
    justifyContent: 'center',
    alignItems: 'center',
  },
  wave: {
    position: 'absolute',
    width: 72, // 150% of 48
    height: 72,
    borderRadius: 30, // ~40% rounding for waves
    left: -12,
  },
  liquidPercent: {
    fontSize: 12,
    fontWeight: 'bold',
    fontFamily: 'Courier',
    zIndex: 10,
  },
  actionsRow: {
    flexDirection: 'row',
    gap: 16,
    marginBottom: 24,
  },
  actionBtn: {
    flex: 1,
    backgroundColor: theme.surface,
    borderWidth: 1,
    borderColor: theme.border,
    borderRadius: 20,
    padding: 16,
    alignItems: 'center',
    justifyContent: 'center',
  },
  actionIconWrap: {
    width: 40,
    height: 40,
    borderRadius: 20,
    borderWidth: 1,
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 12,
  },
  actionText: {
    color: theme.onSurface,
    fontSize: 12,
    fontWeight: '500',
  },
  timetableSection: {
    marginBottom: 20,
  },
  sectionLabel: {
    fontSize: 12,
    fontWeight: 'bold',
    color: theme.onSurfaceVariant,
    textTransform: 'uppercase',
    letterSpacing: 1,
    marginBottom: 12,
  },
  offDayCard: {
    backgroundColor: theme.surface,
    borderWidth: 1,
    borderColor: theme.border,
    borderRadius: 20,
    padding: 30,
    alignItems: 'center',
    justifyContent: 'center',
  },
  offDayTitle: {
    color: theme.onSurface,
    fontSize: 16,
    fontWeight: '600',
    marginBottom: 4,
  },
  offDaySub: {
    color: theme.onSurfaceVariant,
    fontSize: 13,
  },
  timetableCard: {
    backgroundColor: theme.surface,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: theme.border,
    overflow: 'hidden',
  },
  timetableRow: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 16,
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(255,255,255,0.02)',
    borderLeftWidth: 3,
    borderLeftColor: 'transparent',
  },
  timetableRowActive: {
    backgroundColor: 'rgba(99, 102, 241, 0.1)',
    borderLeftColor: theme.primary,
  },
  timeCol: {
    width: 60,
    borderRightWidth: 1,
    borderRightColor: 'rgba(255,255,255,0.05)',
    marginRight: 16,
    alignItems: 'center',
  },
  timeColActive: {
    borderRightColor: 'rgba(99, 102, 241, 0.3)',
  },
  periodNum: {
    fontSize: 10,
    fontWeight: 'bold',
    color: theme.onSurfaceVariant,
    marginBottom: 4,
  },
  timeStr: {
    fontSize: 12,
    fontFamily: 'Courier',
    color: theme.onSurface,
  },
  subjectCol: {
    flex: 1,
  },
  subjectName: {
    fontSize: 15,
    fontWeight: '500',
    color: theme.onSurface,
  },
  teacherName: {
    fontSize: 11,
    color: theme.onSurfaceVariant,
  },
  freePeriodText: {
    fontSize: 14,
    fontStyle: 'italic',
    color: theme.onSurfaceVariant,
  },
  liveBadge: {
    backgroundColor: theme.primary,
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 4,
  },
  liveBadgeText: {
    color: '#fff',
    fontSize: 9,
    fontWeight: 'bold',
    letterSpacing: 1,
  },
});
