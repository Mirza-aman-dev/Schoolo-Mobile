import React, { useState, useEffect, useRef } from 'react';
import { 
  View, Text, StyleSheet, ScrollView, TouchableOpacity,
  ActivityIndicator, Alert, Dimensions, Modal
} from 'react-native';
import { MaterialIcons } from '@expo/vector-icons';
import { supabase } from '../../lib/supabase';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { SafeAreaView } from 'react-native-safe-area-context';
import Animated, { useAnimatedStyle, withRepeat, withTiming, withSequence, Easing } from 'react-native-reanimated';
import { BlurView } from 'expo-blur';

const { width: SCREEN_WIDTH } = Dimensions.get('window');

const GROQ_API_KEY = process.env.EXPO_PUBLIC_GROQ_API_KEY;
const GROQ_URL = process.env.EXPO_PUBLIC_GROQ_URL;

const theme = {
  background: '#131313',
  surface: '#131313',
  surfaceContainerHigh: '#2a2a2a',
  onSurface: '#e5e2e1',
  onSurfaceVariant: '#c7c4d8',
  primary: '#c3c0ff',
  primaryContainer: '#4f46e5',
  onPrimaryContainer: '#dad7ff',
  secondary: '#4edea3',
  tertiary: '#ffb95f',
  error: '#ffb4ab',
  onError: '#690005',
};

const getOrdinal = (n) => {
  const s = ["th", "st", "nd", "rd"];
  const v = n % 100;
  return n + (s[(v - 20) % 10] || s[v] || s[0]);
};

const dayFullNames = { Sun: 'Sunday', Mon: 'Monday', Tue: 'Tuesday', Wed: 'Wednesday', Thu: 'Thursday', Fri: 'Friday', Sat: 'Saturday' };
const daysArr = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

// Pulse Ring Animation Component
const PulseRing = () => {
  const animatedStyles = useAnimatedStyle(() => {
    return {
      transform: [{ scale: withRepeat(withSequence(
        withTiming(0.95, { duration: 0 }),
        withTiming(1.05, { duration: 3000, easing: Easing.bezier(0.215, 0.61, 0.355, 1) })
      ), -1, false) }],
      opacity: withRepeat(withSequence(
        withTiming(1, { duration: 0 }),
        withTiming(0, { duration: 3000, easing: Easing.bezier(0.215, 0.61, 0.355, 1) })
      ), -1, false)
    };
  });

  return <Animated.View style={[styles.pulseRing, animatedStyles]} pointerEvents="none" />;
};

const generateHMIntel = async (metrics) => {
  const systemInstructionText = `
You are 'Exply AI', an advanced executive-level AI operations assistant to a School Head Master.
Tone: Definitive, highly professional, analytical, and objective. Use specific numbers and percentages.
Rules:
1. Do NOT use markdown syntax (no bold text, no bullet points). Output plain text only.
2. Keep the briefing under 60 words.
3. Be brutally honest about system health. If facultyAbsences > 0, you MUST explicitly state the exact number of faculties absent and NEVER claim "All faculties present".
  `;

  const userPrompt = `Current Local Time: ${new Date().toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit', hour12: true })}
Here is the raw operational data for the briefing:
  ${JSON.stringify(metrics, null, 2)}`;

  try {
    const res = await fetch(GROQ_URL, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "Authorization": `Bearer ${GROQ_API_KEY}`
      },
      body: JSON.stringify({
        model: "llama-3.1-8b-instant",
        messages: [
          { role: "system", content: systemInstructionText },
          { role: "user", content: userPrompt }
        ],
        temperature: 0.4,
        max_tokens: 150
      })
    });

    if (!res.ok) throw new Error(`Groq Engine Failure: ${res.status}`);
    const data = await res.json();
    return data?.choices?.[0]?.message?.content || "System vectors initialized. Operations are running within normal parameters.";
  } catch (error) {
    console.error("Exply AI Synthesis Pipeline Rejection:", error);
    return "Ecosystem synthesis offline. Displaying raw telemetry. All standard routing configurations are reporting baseline synchronization.";
  }
};

export default function HeadMasterDashboard({ navigation }) {
  const [currentUser, setCurrentUser] = useState(null);
  const [isInitialLoad, setIsInitialLoad] = useState(true);
  const [isEngineLoading, setIsEngineLoading] = useState(false);
  
  const [stats, setStats] = useState({ 
      readiness: 0, total: 0, absent: 0, 
      activeClasses: 0, pendingSubs: 0, healthPercent: 0, isOffDay: false,
      totalStudents: 0, absentStudents: 0, studentAttendancePercent: 0,
      hasStudentData: false, hasTimetableData: false
  });
  
  const [viewScope, setViewScope] = useState('today'); 
  const [engineData, setEngineData] = useState({ groupedPending: [], resolved: [] });
  const [selectedSubs, setSelectedSubs] = useState({});
  const [isAssigning, setIsAssigning] = useState({});

  const [intelText, setIntelText] = useState("");
  const typingTimerRef = useRef(null);
  const intelCacheRef = useRef({});
  
  const [pickerVisible, setPickerVisible] = useState(false);
  const [activePickerPeriod, setActivePickerPeriod] = useState(null);

  const now = new Date();
  const calcTomorrow = new Date(now);
  calcTomorrow.setDate(calcTomorrow.getDate() + 1);
  let isNextWorkingDay = false;
  
  if (calcTomorrow.getDay() === 6) { 
    calcTomorrow.setDate(calcTomorrow.getDate() + 2); 
    isNextWorkingDay = true;
  } else if (calcTomorrow.getDay() === 0) { 
    calcTomorrow.setDate(calcTomorrow.getDate() + 1); 
    isNextWorkingDay = true;
  }

  const getLocalDateStr = (d) => {
    const formatDt = (d) => {
      const yyyy = d.getFullYear();
      const mm = String(d.getMonth() + 1).padStart(2, '0');
      const dd = String(d.getDate()).padStart(2, '0');
      return `${yyyy}-${mm}-${dd}`;
    };
    return formatDt(d);
  };

  const dates = {
    today: { str: getLocalDateStr(now), day: daysArr[now.getDay()], label: 'Today' },
    tomorrow: { str: getLocalDateStr(calcTomorrow), day: daysArr[calcTomorrow.getDay()], label: isNextWorkingDay ? 'Next Working Day' : 'Tomorrow' }
  };

  useEffect(() => {
    const init = async () => {
      try {
        const userStr = await AsyncStorage.getItem('currentUser');
        if (userStr) {
          setCurrentUser(JSON.parse(userStr));
        } else {
          navigation.replace('Authentication');
        }
      } catch (error) { console.error(error); }
    };
    init();
  }, []);

  useEffect(() => {
    if (currentUser?.school_id) {
        fetchDashboardData(false);
    }
  }, [viewScope, currentUser]);

  const fetchDashboardData = async (skipAI = false) => {
    if (!isInitialLoad && !skipAI) setIsEngineLoading(true);
    
    const schoolId = currentUser.school_id;
    const targetDateStr = dates[viewScope].str;
    const activeDay = dates[viewScope].day;

    try {
      const { data: teachers } = await supabase.from('teachers').select('id, full_name').eq('school_id', schoolId);
      const teacherMap = {};
      teachers?.forEach(t => teacherMap[t.id] = t.full_name);

      const { data: leaves } = await supabase
          .from('teacher_leaves')
          .select('*')
          .eq('school_id', schoolId)
          .eq('leave_date', targetDateStr)
          .in('status', ['Pending', 'Approved']); 
      
      const absentTeacherIds = leaves?.map(l => l.teacher_id) || [];
      const leaveStatusMap = {};
      leaves?.forEach(l => leaveStatusMap[l.teacher_id] = l.status);

      const { data: allSchoolClasses } = await supabase
          .from('classes')
          .select('id, class_name, working_days')
          .eq('school_id', schoolId);

      let actualActiveClasses = 0;
      if (allSchoolClasses) {
          actualActiveClasses = allSchoolClasses.filter(c => {
              if (c.working_days && c.working_days.length > 0) return c.working_days.includes(activeDay);
              return ['Mon', 'Tue', 'Wed', 'Thu', 'Fri'].includes(activeDay);
          }).length;
      }
      const isOffDay = actualActiveClasses === 0;

      const { data: timetable } = await supabase
          .from('timetable_entries')
          .select('*, class_subjects!inner(subject_name, class_id, subject_teacher_id, classes(class_name))')
          .eq('school_id', schoolId)
          .eq('day_of_week', activeDay);

      const hasTimetableData = timetable && timetable.length > 0;

      const { data: existingSubs } = await supabase
          .from('daily_substitutions')
          .select('*')
          .eq('school_id', schoolId)
          .eq('date', targetDateStr);

      const { count: totalStudentsCount } = await supabase
          .from('students')
          .select('*', { count: 'exact', head: true })
          .eq('school_id', schoolId);

      const { count: absentStudentsCount } = await supabase
          .from('daily_attendance')
          .select('*', { count: 'exact', head: true })
          .eq('school_id', schoolId)
          .eq('date', targetDateStr)
          .eq('status', 'Absent');

      const { count: totalAttendanceLogs } = await supabase
          .from('daily_attendance')
          .select('*', { count: 'exact', head: true })
          .eq('school_id', schoolId)
          .eq('date', targetDateStr);

      const totalStudents = totalStudentsCount || 0;
      const absentStudents = absentStudentsCount || 0;
      
      const hasStudentData = totalAttendanceLogs > 0;
      const studentAttendancePercent = hasStudentData ? ((totalAttendanceLogs - absentStudents) / totalAttendanceLogs * 100).toFixed(1) : 0;

      // CORE ALGORITHM
      const busyTeachersByPeriod = {};
      const groupedPendingMap = {}; 
      const resolvedSubsArray = [];
      let missingPeriodsCount = 0;
      const periodStats = { 1:{t:0,m:0}, 2:{t:0,m:0}, 3:{t:0,m:0}, 4:{t:0,m:0}, 5:{t:0,m:0}, 6:{t:0,m:0}, 7:{t:0,m:0}, 8:{t:0,m:0} };

      if (!isOffDay) {
        timetable?.forEach(entry => {
          const pNum = entry.period_number;
          const tId = entry.class_subjects?.subject_teacher_id;
          if (!busyTeachersByPeriod[pNum]) busyTeachersByPeriod[pNum] = [];
          if (tId) busyTeachersByPeriod[pNum].push(tId);
          if (periodStats[pNum]) periodStats[pNum].t++;
        });

        timetable?.forEach(entry => {
          const pNum = entry.period_number;
          const assignedTeacherId = entry.class_subjects?.subject_teacher_id;
          const classId = entry.class_subjects?.class_id;

          if (assignedTeacherId && absentTeacherIds.includes(assignedTeacherId)) {
            const existingSub = existingSubs?.find(s => s.period_number === pNum && s.class_id === classId);

            if (existingSub) {
              resolvedSubsArray.push({
                id: entry.id,
                period: pNum,
                className: entry.class_subjects?.classes?.class_name,
                absentTeacher: teacherMap[assignedTeacherId],
                substituteName: teacherMap[existingSub.substitute_teacher_id]
              });
            } else {
              missingPeriodsCount++;
              if (periodStats[pNum]) periodStats[pNum].m++;

              if (!groupedPendingMap[assignedTeacherId]) {
                groupedPendingMap[assignedTeacherId] = {
                  teacherId: assignedTeacherId,
                  teacherName: teacherMap[assignedTeacherId],
                  leaveStatus: leaveStatusMap[assignedTeacherId],
                  affectedPeriods: []
                };
              }

              const busyInThisPeriod = busyTeachersByPeriod[pNum] || [];
              const availableTeachers = teachers?.filter(t => 
                !absentTeacherIds.includes(t.id) && !busyInThisPeriod.includes(t.id)
              ) || [];

              const suggestedSub = availableTeachers.length > 0 
                  ? availableTeachers[Math.floor(Math.random() * availableTeachers.length)].full_name 
                  : 'No Free Faculty';

              groupedPendingMap[assignedTeacherId].affectedPeriods.push({
                id: entry.id,
                classId: classId,
                period: pNum,
                className: entry.class_subjects?.classes?.class_name || 'Unknown',
                subject: entry.class_subjects?.subject_name,
                availableTeachers,
                suggestedSub
              });
            }
          }
        });
      }

      const groupedPendingArray = Object.values(groupedPendingMap).map(group => {
        group.affectedPeriods.sort((a, b) => a.period - b.period);
        const fullDayName = dayFullNames[activeDay];
        const classListStr = group.affectedPeriods.map(p => `${p.className} ${getOrdinal(p.period)} period`).join(', ');
        
        const nameParts = group.teacherName.split(' ');
        const lastNameInitial = nameParts.length > 1 ? nameParts[nameParts.length - 1][0] + '.' : '';
        const displayName = `${nameParts[0]} ${lastNameInitial}`;

        const timelineScope = viewScope === 'today' ? 'today' : 'tomorrow';
        group.summary = `${displayName} is flagged for leave ${timelineScope} on ${fullDayName}. They have scheduled classes in ${classListStr}.`;
        return group;
      });

      setEngineData({ groupedPending: groupedPendingArray, resolved: resolvedSubsArray });

      const chartData = [];
      let totalP = 0; let missP = 0;
      for (let i = 1; i <= 8; i++) { 
        const p = periodStats[i];
        totalP += p.t; missP += p.m; 
        chartData.push({ period: `P${i}`, compliance: p.t > 0 ? Math.round(((p.t - p.m) / p.t) * 100) : 0 });
      }

      const readiness = (teachers?.length || 0) - absentTeacherIds.length;
      const healthPercent = totalP > 0 ? (((totalP - missP) / totalP) * 100).toFixed(1) : (isOffDay ? 100 : 0);
      
      setStats({
          readiness, total: teachers?.length || 0, absent: absentTeacherIds.length,
          activeClasses: actualActiveClasses, pendingSubs: missingPeriodsCount, healthPercent, isOffDay,
          totalStudents, absentStudents, studentAttendancePercent, hasStudentData, hasTimetableData, chartData
      });

      if (!skipAI) {
        setIsEngineLoading(false);
        if (isInitialLoad) setIsInitialLoad(false);

        if (intelCacheRef.current[viewScope]) {
            setIntelText(intelCacheRef.current[viewScope]);
        } else {
            setIntelText("Synthesizing telemetry...");

            const aiMetricsPayload = {
                timelineScope: viewScope === 'today' ? 'Today' : 'Tomorrow',
                dayOfWeek: dayFullNames[activeDay],
                isScheduledOffDay: isOffDay,
                studentAttendancePercent: hasStudentData ? `${studentAttendancePercent}%` : 'No Data',
                facultyReadiness: `${readiness} out of ${teachers?.length || 0} active`,
                facultyAbsences: absentTeacherIds.length,
                pendingSubstitutionsRequired: missingPeriodsCount,
                overallTimetableHealth: `${healthPercent}%`
            };

            generateHMIntel(aiMetricsPayload).then(aiGeneratedIntel => {
                intelCacheRef.current[viewScope] = aiGeneratedIntel;
                triggerSynthesisEngine(aiGeneratedIntel);
            });
        }
      } else {
         if (isInitialLoad) setIsInitialLoad(false);
         setIsEngineLoading(false);
      }

    } catch (err) {
      console.error(err);
      setIsEngineLoading(false);
      if (isInitialLoad) setIsInitialLoad(false);
    }
  };

  const triggerSynthesisEngine = (text) => {
    let currentIndex = 0;
    setIntelText(""); 
    if (typingTimerRef.current) clearInterval(typingTimerRef.current);
    
    typingTimerRef.current = setInterval(() => {
      if (currentIndex <= text.length) {
        setIntelText(text.substring(0, currentIndex));
        currentIndex++;
      } else {
        clearInterval(typingTimerRef.current);
      }
    }, 15);
  };

  useEffect(() => {
    return () => { if (typingTimerRef.current) clearInterval(typingTimerRef.current); };
  }, []);

  const handleAssignSubstitute = async (periodObj, absentId) => {
    const selectedSubId = selectedSubs[periodObj.id];
    if (!selectedSubId) {
      Alert.alert("Action Required", "Please select a substitute faculty member first.");
      return;
    }

    setIsAssigning(prev => ({ ...prev, [periodObj.id]: true }));
    const targetDateStr = dates[viewScope].str;

    const { error } = await supabase.from('daily_substitutions').insert([{
      school_id: currentUser.school_id,
      date: targetDateStr,
      period_number: periodObj.period,
      class_id: periodObj.classId,
      absent_teacher_id: absentId,
      substitute_teacher_id: selectedSubId
    }]);

    if (error) {
      Alert.alert("Error", error.message);
    } else {
      await fetchDashboardData(true); 
    }
    
    setIsAssigning(prev => ({ ...prev, [periodObj.id]: false }));
  };

  if (isInitialLoad) {
    return (
      <View style={[styles.safeArea, { justifyContent: 'center', alignItems: 'center' }]}>
        <ActivityIndicator size="large" color={theme.primaryContainer} />
        <Text style={{color: theme.onSurfaceVariant, marginTop: 16}}>Initializing Command Center...</Text>
      </View>
    );
  }

  return (
    <SafeAreaView style={styles.safeArea} edges={['top', 'left', 'right']}>
      <View style={styles.container}>
        
        <ScrollView contentContainerStyle={styles.scrollContent} showsVerticalScrollIndicator={false}>
          
          <Text style={styles.pageTitle}>Command Center</Text>

          {/* Exply AI Intel Panel */}
          <View style={[styles.glassPanel, styles.aiPanel, { overflow: 'hidden' }]}>
            <View style={styles.glowBlob} pointerEvents="none" />
            <PulseRing />
            
            <View style={{flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 12}}>
              <MaterialIcons name="auto-awesome" size={16} color={theme.primary} />
              <Text style={styles.aiTitle}>AI SYNTHESIS</Text>
            </View>
            
            <Text style={styles.aiHeadline}>
              Faculty readiness at <Text style={{color: theme.secondary}}>{stats.total > 0 ? ((stats.readiness/stats.total)*100).toFixed(1) : 0}%</Text>.{'\n'}
              <Text style={{color: stats.pendingSubs > 0 ? theme.error : theme.secondary}}>
                {stats.pendingSubs > 0 ? `${stats.pendingSubs} missing periods` : 'No missing periods'}
              </Text> {stats.pendingSubs > 0 ? 'require attention.' : 'detected.'}
            </Text>

            <Text style={styles.aiSubtext}>{intelText}</Text>
          </View>

          {/* Bento Grid */}
          <View style={styles.bentoGrid}>
            <View style={styles.bentoCard}>
                <View style={styles.bentoHeader}>
                    <Text style={styles.bentoLabel}>Faculty Readiness</Text>
                    <MaterialIcons name={stats.absent > 0 ? "warning" : "check-circle"} size={18} color={stats.absent > 0 ? theme.error : theme.onSurfaceVariant} /> 
                </View>
                <View style={styles.bentoValueContainer}>
                    <Text style={[styles.bentoValue, {color: theme.onSurface}]}>{stats.readiness}</Text>
                    <Text style={styles.bentoSub}>/{stats.total}</Text>
                </View>
                <View style={styles.progressBarBg}>
                    <View style={[styles.progressBarFill, {backgroundColor: theme.primary, width: stats.total > 0 ? `${(stats.readiness / stats.total) * 100}%` : '0%'}]} />
                </View>
            </View>

            <View style={styles.bentoCard}>
                <View style={styles.bentoHeader}>
                    <Text style={styles.bentoLabel}>Student Attendance</Text>
                    <MaterialIcons name="check-circle" size={18} color={theme.secondary} />
                </View>
                <View style={styles.bentoValueContainer}>
                    <Text style={[styles.bentoValue, {color: theme.secondary}]}>{stats.studentAttendancePercent}%</Text>
                </View>
                <View style={styles.progressBarBg}>
                    <View style={[styles.progressBarFill, {backgroundColor: theme.secondary, width: `${stats.studentAttendancePercent}%`}]} />
                </View>
            </View>

            <View style={[styles.bentoCard, stats.pendingSubs > 0 && {borderColor: 'rgba(255, 185, 95, 0.2)'}]}>
                <View style={styles.bentoHeader}>
                    <Text style={styles.bentoLabel}>Missing Periods</Text>
                    <MaterialIcons name="schedule" size={18} color={theme.tertiary} />
                </View>
                <View style={styles.bentoValueContainer}>
                    <Text style={[styles.bentoValue, {color: theme.tertiary}]}>{stats.pendingSubs}</Text>
                </View>
                <Text style={{fontSize: 10, color: theme.onSurfaceVariant, marginTop: 4}}>Requires immediate action</Text>
            </View>

            <View style={styles.bentoCard}>
                <View style={styles.bentoHeader}>
                    <Text style={styles.bentoLabel}>Timetable Health</Text>
                    <MaterialIcons name="analytics" size={18} color={theme.onSurfaceVariant} />
                </View>
                <View style={styles.bentoValueContainer}>
                    <Text style={[styles.bentoValue, {color: theme.onSurface}]}>{stats.healthPercent}%</Text>
                </View>
                <View style={styles.progressBarBg}>
                    <View style={[styles.progressBarFill, {backgroundColor: theme.onSurfaceVariant, width: `${stats.healthPercent}%`}]} />
                </View>
            </View>
          </View>

          {/* Instant Substitution Engine */}
          <View style={styles.engineSection}>
            <View style={[styles.engineHeader, {flexDirection: 'column', gap: 12}]}>
               <View>
                 <Text style={styles.engineTitle}>Instant Substitution Engine</Text>
                 <Text style={{color: theme.onSurfaceVariant, fontSize: 10, marginTop: 4}}>Map available faculty to missing periods.</Text>
               </View>
               <View style={{flexDirection: 'row', backgroundColor: '#050505', borderWidth: 1, borderColor: 'rgba(255,255,255,0.05)', borderRadius: 8, padding: 4, alignSelf: 'flex-start'}}>
                  <TouchableOpacity onPress={() => setViewScope('today')} style={[styles.toggleBtn, viewScope === 'today' && styles.toggleBtnActive]}>
                    <Text style={[styles.toggleBtnText, viewScope === 'today' && styles.toggleBtnTextActive]}>Today ({dates.today.str.slice(5)})</Text>
                  </TouchableOpacity>
                  <TouchableOpacity onPress={() => setViewScope('tomorrow')} style={[styles.toggleBtn, viewScope === 'tomorrow' && styles.toggleBtnActive]}>
                    <Text style={[styles.toggleBtnText, viewScope === 'tomorrow' && styles.toggleBtnTextActive]}>{dates.tomorrow.label}</Text>
                  </TouchableOpacity>
               </View>
            </View>
            
            <View style={{flexDirection: 'column', gap: 12}}>
              {isEngineLoading ? (
                <View style={{padding: 40, alignItems: 'center'}}>
                  <ActivityIndicator size="small" color={theme.primaryContainer} />
                  <Text style={{color: theme.onSurfaceVariant, marginTop: 12, fontSize: 12, textTransform: 'uppercase', letterSpacing: 1}}>Mapping Timetable...</Text>
                </View>
              ) : (
                engineData.groupedPending.length === 0 && engineData.resolved.length === 0 ? (
                  <View style={[styles.glassPanel, {padding: 32, alignItems: 'center', justifyContent: 'center'}]}>
                    <View style={{width: 48, height: 48, borderRadius: 24, backgroundColor: 'rgba(78, 222, 163, 0.1)', borderWidth: 1, borderColor: 'rgba(78, 222, 163, 0.3)', justifyContent: 'center', alignItems: 'center', marginBottom: 16}}>
                       <MaterialIcons name="check" size={24} color={theme.secondary} />
                    </View>
                    <Text style={{color: theme.onSurface, fontWeight: '600', fontSize: 16, marginBottom: 4}}>Timetable Synchronized</Text>
                    <Text style={{color: theme.onSurfaceVariant, textAlign: 'center', fontSize: 12}}>
                      {dates[viewScope].day === 'Sun' ? 'Scheduled off-day. No operations running.' : `No absences affecting the schedule for ${viewScope}.`}
                    </Text>
                  </View>
                ) : (
                  <>
                    {engineData.groupedPending.map(group => {
                       const initials = group.teacherName.split(' ').map(n=>n[0]).join('').substring(0,2).toUpperCase();
                       return (
                         <View key={group.teacherId} style={[styles.glassPanel, styles.teacherGroupCard]}>
                            {/* Card Header matching web layout */}
                            <View style={styles.teacherGroupHeader}>
                                <View style={styles.avatarContainer}>
                                   <Text style={styles.avatarText}>{initials}</Text>
                                </View>
                                <View style={{flex: 1}}>
                                   <View style={{flexDirection: 'row', alignItems: 'center', gap: 8}}>
                                     <Text style={{color: theme.onSurface, fontWeight: '600', fontSize: 16}}>{group.teacherName}</Text>
                                     <View style={[styles.statusBadge, group.leaveStatus === 'Pending' ? styles.statusBadgePending : styles.statusBadgeApproved]}>
                                        <Text style={[styles.statusBadgeText, group.leaveStatus === 'Pending' ? styles.statusTextPending : styles.statusTextApproved]}>
                                          {group.leaveStatus === 'Pending' ? 'Leave Pending Approval' : 'Approved Leave'}
                                        </Text>
                                     </View>
                                   </View>
                                   <Text style={{color: theme.onSurfaceVariant, fontSize: 12, marginTop: 8, fontStyle: 'italic', borderLeftWidth: 2, borderLeftColor: 'rgba(255, 180, 171, 0.3)', paddingLeft: 8, lineHeight: 18}}>
                                     "{group.summary}"
                                   </Text>
                                </View>
                            </View>

                            {/* Missing Periods for this Teacher */}
                            <View style={{padding: 8, gap: 8}}>
                              {group.affectedPeriods.map(period => (
                                <View key={period.id} style={styles.missingPeriodCard}>
                                   <View style={styles.missingPeriodInfo}>
                                      <Text style={{color: theme.onSurface, fontWeight: '500', fontSize: 14}}>
                                        Class {period.className} <Text style={{color: theme.onSurfaceVariant, fontWeight: 'normal'}}>| </Text><Text style={{color: '#38bdf8'}}>Period {period.period}</Text>
                                      </Text>
                                      <View style={{flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 4}}>
                                        <MaterialIcons name="auto-awesome" size={12} color={theme.secondary} />
                                        <Text style={{color: theme.onSurfaceVariant, fontSize: 10, textTransform: 'uppercase', letterSpacing: 0.5}}>
                                          AI Suggests: <Text style={{color: theme.secondary, fontWeight: '600'}}>{period.suggestedSub}</Text>
                                        </Text>
                                      </View>
                                   </View>
                                   <View style={styles.actionRow}>
                                      <TouchableOpacity 
                                         style={styles.dropdownBtn} 
                                         onPress={() => {
                                           setActivePickerPeriod({ periodObj: period, teacherId: group.teacherId });
                                           setPickerVisible(true);
                                         }}
                                      >
                                         <Text style={{color: theme.onSurface, fontSize: 12, flex: 1}} numberOfLines={1}>
                                           {selectedSubs[period.id] 
                                             ? period.availableTeachers.find(t=>t.id===selectedSubs[period.id])?.full_name 
                                             : 'Select Free Faculty...'}
                                         </Text>
                                         <MaterialIcons name="expand-more" size={16} color={theme.onSurfaceVariant} />
                                      </TouchableOpacity>
                                      <TouchableOpacity 
                                         style={[styles.assignBtn, isAssigning[period.id] && {opacity: 0.5}]} 
                                         onPress={() => handleAssignSubstitute(period, group.teacherId)}
                                         disabled={isAssigning[period.id]}
                                      >
                                         {isAssigning[period.id] ? <ActivityIndicator size="small" color={theme.onPrimaryContainer} /> : <Text style={styles.assignBtnText}>Assign</Text>}
                                      </TouchableOpacity>
                                   </View>
                                </View>
                              ))}
                            </View>
                         </View>
                       );
                    })}

                    {engineData.resolved.length > 0 && (
                      <View style={{marginTop: 16}}>
                        <Text style={{fontSize: 12, fontWeight: '600', color: theme.onSurfaceVariant, textTransform: 'uppercase', letterSpacing: 1, marginBottom: 12, borderBottomWidth: 1, borderBottomColor: 'rgba(255,255,255,0.05)', paddingBottom: 8}}>Resolved Assignments</Text>
                        <View style={{gap: 12}}>
                          {engineData.resolved.map((sub, idx) => (
                             <View key={idx} style={[styles.glassPanel, {flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', padding: 16, backgroundColor: 'rgba(78, 222, 163, 0.05)', borderColor: 'rgba(78, 222, 163, 0.2)'}]}>
                               <View>
                                  <Text style={{fontSize: 14, fontWeight: '600', color: theme.onSurface}}>
                                    Class {sub.className} <Text style={{color: theme.onSurfaceVariant, fontWeight: 'normal'}}>| Period {sub.period}</Text>
                                  </Text>
                                  <Text style={{fontSize: 12, color: theme.onSurfaceVariant, marginTop: 4}}>
                                    <Text style={{textDecorationLine: 'line-through', color: theme.error}}>{sub.absentTeacher}</Text> 
                                    {" Covered by: "} 
                                    <Text style={{color: theme.secondary, fontWeight: '500'}}>{sub.substituteName}</Text>
                                  </Text>
                               </View>
                               <View style={{backgroundColor: 'rgba(78, 222, 163, 0.1)', padding: 6, borderRadius: 20, borderWidth: 1, borderColor: 'rgba(78, 222, 163, 0.3)'}}>
                                 <MaterialIcons name="check" size={16} color={theme.secondary} />
                               </View>
                             </View>
                          ))}
                        </View>
                      </View>
                    )}
                  </>
                )
              )}
            </View>
          </View>
          
          {/* Period-by-Period Health Chart */}
          <View style={[styles.glassPanel, { padding: 24, marginTop: 16 }]}>
            <View style={styles.engineHeader}>
              <Text style={styles.engineTitle}>Period-by-Period Health</Text>
              <Text style={{color: theme.onSurfaceVariant, fontSize: 10, marginTop: 4}}>Compliance vs Schedule ({viewScope})</Text>
            </View>
            
            <View style={{flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-end', height: 200, marginTop: 16}}>
              {isEngineLoading && (
                <View style={[StyleSheet.absoluteFill, {backgroundColor: 'rgba(19, 19, 19, 0.5)', zIndex: 10, justifyContent: 'center', alignItems: 'center'}]}>
                  <ActivityIndicator size="small" color={theme.primaryContainer} />
                </View>
              )}
              {stats.chartData?.map((data, index) => (
                 <View key={index} style={{alignItems: 'center', flex: 1}}>
                    <View style={{height: 150, width: 24, backgroundColor: 'rgba(255,255,255,0.02)', borderRadius: 4, justifyContent: 'flex-end', overflow: 'hidden'}}>
                       <Animated.View style={{
                          height: `${data.compliance}%`, 
                          width: '100%', 
                          backgroundColor: data.compliance === 100 ? '#10b981' : '#f43f5e',
                          borderRadius: 4
                       }} />
                    </View>
                    <Text style={{color: '#525252', fontSize: 10, marginTop: 8}}>{data.period}</Text>
                 </View>
              ))}
            </View>
          </View>

        </ScrollView>
      </View>
      
      {/* Substitute Picker Modal */}
      <Modal visible={pickerVisible} transparent animationType="slide">
         <View style={styles.modalOverlay}>
           <View style={styles.modalContent}>
             <View style={styles.modalHeader}>
               <View>
                 <Text style={styles.modalTitle}>Available Faculty</Text>
                 <Text style={{fontSize: 12, color: theme.onSurfaceVariant, marginTop: 4}}>Showing only free teachers for Class {activePickerPeriod?.periodObj?.className} • Period {activePickerPeriod?.periodObj?.period}</Text>
               </View>
               <TouchableOpacity onPress={() => { setPickerVisible(false); setActivePickerPeriod(null); }} style={styles.closeBtn}>
                 <MaterialIcons name="close" size={20} color={theme.onSurfaceVariant} />
               </TouchableOpacity>
             </View>
             <ScrollView style={{maxHeight: 400}} showsVerticalScrollIndicator={false}>
               <View style={{padding: 8}}>
                 {activePickerPeriod?.periodObj?.availableTeachers?.map(t => (
                   <TouchableOpacity 
                      key={t.id} 
                      style={styles.modalOption}
                      onPress={() => {
                         setSelectedSubs({...selectedSubs, [activePickerPeriod.periodObj.id]: t.id});
                         setPickerVisible(false);
                      }}
                   >
                     <View style={styles.modalOptionAvatar}>
                       <MaterialIcons name="person" size={20} color={theme.primary} />
                     </View>
                     <Text style={styles.modalOptionText}>{t.full_name}</Text>
                     {selectedSubs[activePickerPeriod?.periodObj?.id] === t.id && (
                       <MaterialIcons name="check-circle" size={20} color={theme.primary} />
                     )}
                   </TouchableOpacity>
                 ))}
                 {activePickerPeriod?.periodObj?.availableTeachers?.length === 0 && (
                   <View style={{padding: 40, alignItems: 'center'}}>
                     <MaterialIcons name="event-busy" size={48} color={theme.onSurfaceVariant} style={{marginBottom: 16}} />
                     <Text style={{color: theme.onSurface, fontWeight: '600', fontSize: 16, marginBottom: 8}}>No Faculty Available</Text>
                     <Text style={{color: theme.onSurfaceVariant, textAlign: 'center', fontSize: 14}}>All teachers are currently occupied during this period.</Text>
                   </View>
                 )}
               </View>
             </ScrollView>
           </View>
         </View>
      </Modal>

    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: theme.background },
  container: { flex: 1, position: 'relative' },
  appBar: {
    position: 'absolute', top: 0, left: 0, right: 0, zIndex: 50,
    flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center',
    paddingHorizontal: 24, paddingVertical: 16, borderBottomWidth: 1,
    borderBottomColor: 'rgba(255,255,255,0.05)',
  },
  profileAvatarPlaceholder: { width: 32, height: 32, borderRadius: 16, backgroundColor: 'rgba(255,255,255,0.1)', justifyContent: 'center', alignItems: 'center', borderWidth: 1, borderColor: 'rgba(255,255,255,0.1)'},
  schoolName: { fontSize: 24, fontWeight: 'bold', color: theme.primary },
  iconBtn: { width: 40, height: 40, borderRadius: 20, backgroundColor: 'rgba(255,255,255,0.05)', justifyContent: 'center', alignItems: 'center' },
  notificationBadge: { position: 'absolute', top: 8, right: 8, width: 8, height: 8, borderRadius: 4, backgroundColor: theme.error, borderWidth: 1, borderColor: theme.background },
  
  scrollContent: { padding: 24, paddingTop: 96, paddingBottom: 120, gap: 24 },
  pageTitle: { fontSize: 32, fontWeight: 'bold', color: theme.onSurface },
  
  toggleBtn: { paddingHorizontal: 16, paddingVertical: 6, borderRadius: 6 },
  toggleBtnActive: { backgroundColor: '#262626' },
  toggleBtnText: { color: '#737373', fontSize: 12, fontWeight: '500' },
  toggleBtnTextActive: { color: theme.onSurface },
  
  glassPanel: { backgroundColor: 'rgba(23, 23, 23, 0.4)', borderRadius: 16, borderWidth: 1, borderColor: 'rgba(255, 255, 255, 0.08)' },
  
  aiPanel: { padding: 24, position: 'relative' },
  glowBlob: { position: 'absolute', top: -50, right: -50, width: 200, height: 200, backgroundColor: 'rgba(79, 70, 229, 0.2)', borderRadius: 100, transform: [{scale: 1.5}] },
  pulseRing: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, borderRadius: 16, borderWidth: 2, borderColor: 'rgba(79, 70, 229, 0.5)' },
  aiTitle: { fontSize: 12, fontWeight: '600', color: theme.primary, textTransform: 'uppercase', letterSpacing: 1 },
  aiHeadline: { fontSize: 22, fontWeight: '600', color: theme.onSurface, lineHeight: 32, marginTop: 4 },
  aiSubtext: { fontSize: 14, color: theme.onSurfaceVariant, marginTop: 12, lineHeight: 20 },
  
  bentoGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 16, justifyContent: 'space-between' },
  bentoCard: { width: (SCREEN_WIDTH - 48 - 16) / 2, backgroundColor: 'rgba(23, 23, 23, 0.4)', borderRadius: 12, padding: 16, borderWidth: 1, borderColor: 'rgba(255, 255, 255, 0.08)', minHeight: 120 },
  bentoHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start' },
  bentoLabel: { fontSize: 12, fontWeight: '500', color: theme.onSurfaceVariant, flex: 1 },
  bentoValueContainer: { flexDirection: 'row', alignItems: 'baseline', marginTop: 'auto', marginBottom: 8, gap: 4 },
  bentoValue: { fontSize: 32, fontWeight: 'bold' },
  bentoSub: { fontSize: 14, color: theme.onSurfaceVariant },
  progressBarBg: { width: '100%', height: 6, backgroundColor: theme.surfaceContainerHigh, borderRadius: 3, overflow: 'hidden' },
  progressBarFill: { height: '100%', borderRadius: 3 },
  
  engineSection: { marginTop: 8 },
  engineHeader: { borderBottomWidth: 1, borderBottomColor: 'rgba(255,255,255,0.05)', paddingBottom: 12, marginBottom: 16 },
  engineTitle: { fontSize: 20, fontWeight: '600', color: theme.onSurface },
  
  teacherGroupCard: { overflow: 'hidden', borderColor: 'rgba(255, 180, 171, 0.3)' },
  teacherGroupHeader: { padding: 16, backgroundColor: 'rgba(255, 180, 171, 0.05)', borderBottomWidth: 1, borderBottomColor: 'rgba(255, 180, 171, 0.1)', flexDirection: 'row', alignItems: 'flex-start', gap: 16 },
  avatarContainer: { position: 'relative', width: 40, height: 40 },
  avatarText: { width: 40, height: 40, borderRadius: 20, backgroundColor: 'rgba(255, 180, 171, 0.1)', borderWidth: 1, borderColor: 'rgba(255,180,171,0.3)', textAlign: 'center', lineHeight: 38, color: theme.error, fontWeight: 'bold', fontSize: 14 },
  statusBadge: { paddingHorizontal: 6, paddingVertical: 2, borderRadius: 4, borderWidth: 1 },
  statusBadgePending: { backgroundColor: 'rgba(234, 179, 8, 0.1)', borderColor: 'rgba(234, 179, 8, 0.3)' },
  statusBadgeApproved: { backgroundColor: 'rgba(244, 63, 94, 0.1)', borderColor: 'rgba(244, 63, 94, 0.3)' },
  statusBadgeText: { fontSize: 9, textTransform: 'uppercase', letterSpacing: 0.5, fontWeight: '600' },
  statusTextPending: { color: '#eab308' },
  statusTextApproved: { color: '#fb7185' },
  
  missingPeriodCard: { padding: 16, flexDirection: 'column', gap: 16, backgroundColor: 'rgba(255,255,255,0.02)', borderRadius: 12, borderWidth: 1, borderColor: 'transparent' },
  missingPeriodInfo: { flex: 1 },
  actionRow: { flexDirection: 'row', gap: 8, alignItems: 'center', justifyContent: 'space-between' },
  dropdownBtn: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', backgroundColor: '#262626', borderWidth: 1, borderColor: 'rgba(255,255,255,0.1)', borderRadius: 8, paddingHorizontal: 12, paddingVertical: 12, flex: 1 },
  assignBtn: { backgroundColor: '#10b981', paddingHorizontal: 20, paddingVertical: 12, borderRadius: 8, justifyContent: 'center', alignItems: 'center' },
  assignBtnText: { color: '#000', fontSize: 14, fontWeight: 'bold' },
  
  modalOverlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.7)', justifyContent: 'flex-end' },
  modalContent: { backgroundColor: '#171717', borderTopLeftRadius: 24, borderTopRightRadius: 24, paddingBottom: 40, maxHeight: '80%' },
  modalHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', padding: 24, borderBottomWidth: 1, borderBottomColor: 'rgba(255,255,255,0.05)' },
  modalTitle: { fontSize: 20, fontWeight: 'bold', color: theme.onSurface },
  closeBtn: { width: 36, height: 36, borderRadius: 18, backgroundColor: 'rgba(255,255,255,0.05)', justifyContent: 'center', alignItems: 'center' },
  modalOption: { paddingHorizontal: 16, paddingVertical: 16, borderBottomWidth: 1, borderBottomColor: 'rgba(255,255,255,0.05)', flexDirection: 'row', alignItems: 'center', gap: 12, borderRadius: 12 },
  modalOptionAvatar: { width: 32, height: 32, borderRadius: 16, backgroundColor: 'rgba(16,185,129,0.1)', justifyContent: 'center', alignItems: 'center' },
  modalOptionText: { fontSize: 16, color: theme.onSurface, flex: 1 }
});
