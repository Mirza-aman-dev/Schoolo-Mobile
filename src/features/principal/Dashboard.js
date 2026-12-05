import React, { useState, useEffect, useRef } from 'react';
import { 
  View, 
  Text, 
  StyleSheet, 
  ScrollView, 
  TouchableOpacity,
  ActivityIndicator,
  Modal,
  TextInput,
  LayoutAnimation,
  Alert
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { MaterialIcons, Feather } from '@expo/vector-icons';
import Animated, { FadeInDown, FadeIn } from 'react-native-reanimated';
import { supabase } from '../../lib/supabase';
import { generatePrincipalIntel } from '../../lib/groq';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { LinearGradient } from 'expo-linear-gradient';

const theme = {
  background: '#050505',
  surface: '#131313',
  surfaceLight: '#171717',
  surfaceContainerHigh: '#2a2a2a',
  surfaceVariant: '#353534',
  primary: '#c3c0ff',
  primaryContainer: '#4f46e5',
  onPrimary: '#1d00a5',
  emerald: '#4edea3',
  rose: '#ffb4ab',
  amber: '#ffb95f',
  onSurface: '#e5e2e1',
  onSurfaceVariant: '#c7c4d8',
  border: 'rgba(255,255,255,0.05)'
};

export default function PrincipalDashboard({ navigation }) {
  const [currentUser, setCurrentUser] = useState(null);
  const [isLoading, setIsLoading] = useState(true);
  
  const [stats, setStats] = useState({
    totalStudents: 0,
    liveAttendance: 0,
    absentStudentsCount: 0,
    hasAttendanceData: false,
    activeStaff: 0,
    totalStaff: 0,
    activeAlertsCount: 0
  });
  const [anomalies, setAnomalies] = useState([]);
  const [liveFaculty, setLiveFaculty] = useState([]);
  const [aiIntel, setAiIntel] = useState("Exply AI is securely synthesizing global ecosystem telemetry...");
  const [isLogsExpanded, setIsLogsExpanded] = useState(false);
  const [isFacultyExpanded, setIsFacultyExpanded] = useState(false);
  const [timelineEvents, setTimelineEvents] = useState([]);
  
  const [criticalAlerts, setCriticalAlerts] = useState(["System nominal"]);
  const [currentAlertIndex, setCurrentAlertIndex] = useState(0);

  const [isPromoteModalOpen, setIsPromoteModalOpen] = useState(false);
  const [promoteConfirmText, setPromoteConfirmText] = useState("");
  const [isPromoting, setIsPromoting] = useState(false);
  const [promotionLogs, setPromotionLogs] = useState([]);
  const scrollViewRef = useRef(null);

  useEffect(() => {
    const init = async () => {
      try {
        const userStr = await AsyncStorage.getItem('currentUser');
        if (userStr) {
          const user = JSON.parse(userStr);
          setCurrentUser(user);
          fetchExecutiveMetrics(user.school_id);
        } else {
          navigation.replace('Authentication');
        }
      } catch (error) {
        console.error(error);
      }
    };
    init();
  }, []);

  useEffect(() => {
    if (criticalAlerts.length <= 1) return;
    const interval = setInterval(() => {
      setCurrentAlertIndex((prev) => (prev + 1) % criticalAlerts.length);
    }, 4000);
    return () => clearInterval(interval);
  }, [criticalAlerts]);

  const fetchExecutiveMetrics = async (schoolId) => {
    setIsLoading(true);
    try {
      const todayStr = new Date().toISOString().split('T')[0];

      const { count: studentCount } = await supabase.from('students')
        .select('*', { count: 'exact', head: true })
        .eq('school_id', schoolId);
      
      const { data: staffData } = await supabase.from('teachers')
        .select('*')
        .eq('school_id', schoolId);
      const teacherCount = staffData?.length || 0;

      const { data: hmData } = await supabase.from('head_masters')
        .select('*')
        .eq('school_id', schoolId)
        .maybeSingle();

      const { data: leaves } = await supabase.from('teacher_leaves')
        .select('*')
        .eq('school_id', schoolId)
        .eq('leave_date', todayStr);
      const absentTeacherIds = leaves?.map(l => l.teacher_id) || [];
      const absentTeachersCount = absentTeacherIds.length;

      const { data: attendanceToday } = await supabase.from('daily_attendance')
        .select('*, students(class_id)')
        .eq('school_id', schoolId)
        .eq('date', todayStr);
      
      let computedAttendance = 0;
      let totalAbsentees = 0;
      let hasAttendanceData = false;
      let classAbsenceMap = {};

      if (attendanceToday && attendanceToday.length > 0) {
        hasAttendanceData = true;
        const absentees = attendanceToday.filter(a => a.status === 'Absent');
        totalAbsentees = absentees.length;
        computedAttendance = Math.round(((attendanceToday.length - totalAbsentees) / attendanceToday.length) * 100);
        absentees.forEach(a => {
            if (a.students?.class_id) {
                classAbsenceMap[a.students.class_id] = (classAbsenceMap[a.students.class_id] || 0) + 1;
            }
        });
      }

      const generatedAlerts = [];
      if (absentTeachersCount > 0) generatedAlerts.push(`${absentTeachersCount} faculty members are off today.`);
      if (totalAbsentees > 10) generatedAlerts.push(`High student absenteeism detected: ${totalAbsentees} absent.`);
      if (generatedAlerts.length === 0) generatedAlerts.push("All operational systems nominal.");
      setCriticalAlerts(generatedAlerts);

      setStats({
        totalStudents: studentCount || 0,
        liveAttendance: computedAttendance,
        absentStudentsCount: totalAbsentees,
        hasAttendanceData,
        activeStaff: Math.max(0, teacherCount - absentTeachersCount),
        totalStaff: teacherCount,
        activeAlertsCount: generatedAlerts.length === 1 && generatedAlerts[0] === "All operational systems nominal." ? 0 : generatedAlerts.length
      });

      const derivedAnomalies = [];
      if (Object.keys(classAbsenceMap).length > 0) {
          const worstClassId = Object.keys(classAbsenceMap).reduce((a, b) => classAbsenceMap[a] > classAbsenceMap[b] ? a : b);
          derivedAnomalies.push({
              id: 'att-anomaly', type: 'warning', title: 'Attendance Alert',
              desc: `A class has the highest absentee rate today with ${classAbsenceMap[worstClassId]} students missing.`, time: 'Live'
          });
      }
      const { data: rawRemarks } = await supabase.from('student_remarks')
          .select('*, students(full_name)')
          .eq('school_id', schoolId)
          .gte('created_at', todayStr)
          .order('created_at', { ascending: false })
          .limit(7);
      if (rawRemarks) {
        rawRemarks.forEach((rem, idx) => {
          const isNeg = rem.sentiment === 'Negative';
          derivedAnomalies.push({
            id: `remark-${idx}`, type: isNeg ? 'danger' : 'success', 
            title: isNeg ? 'Behavioral Flag' : 'Positive Commendation',
            desc: `${rem.students?.full_name || 'Student'}: "${rem.remark_text}"`,
            time: new Date(rem.created_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
          });
        });
      }
      if (derivedAnomalies.length < 5) {
        derivedAnomalies.push({
          id: 'clean-baseline', type: 'info', title: 'Ecosystem Normal',
          desc: 'All tracking matrices report standard operations.', time: 'System'
        });
      }
      setAnomalies(derivedAnomalies.slice(0, 7));

      let activeUsers = [];
      if (hmData) {
          activeUsers.push({
              id: hmData.id, name: hmData.full_name, subject: 'Head Master',
              status: hmData.is_online ? 'Online' : 'Offline', isOnline: hmData.is_online,
              initials: hmData.full_name.split(' ').map(n=>n[0]).join('').toUpperCase(), isHM: true
          });
      }
      if (staffData) {
        staffData.forEach(t => {
            if (!absentTeacherIds.includes(t.id)) { 
                activeUsers.push({
                    id: t.id, name: t.full_name, subject: t.subject || 'Faculty',
                    status: t.is_online ? 'Active Now' : 'Offline', isOnline: t.is_online,
                    initials: t.full_name.split(' ').map(n=>n[0]).join('').toUpperCase(), isHM: false
                });
            }
        });
      }
      activeUsers.sort((a, b) => {
          if (a.isOnline && !b.isOnline) return -1;
          if (!a.isOnline && b.isOnline) return 1;
          return 0;
      });
      setLiveFaculty(activeUsers);

      let events = [];
      if (absentTeachersCount > 0) {
         events.push({ id: 'tl-1', time: '08:00 AM', title: 'Faculty Shortage', desc: `${absentTeachersCount} faculty members are off today.`, color: theme.amber });
      }
      if (totalAbsentees > 10) {
         events.push({ id: 'tl-2', time: '08:30 AM', title: 'High Absenteeism', desc: `${totalAbsentees} students marked absent today.`, color: theme.rose });
      }
      if (rawRemarks) {
         rawRemarks.forEach((rem, i) => {
             events.push({
                 id: `tl-rem-${i}`, 
                 time: new Date(rem.created_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
                 title: rem.sentiment === 'Negative' ? 'Behavioral Flag' : 'Student Commendation',
                 desc: `Remark logged for ${rem.students?.full_name || 'student'}.`,
                 color: rem.sentiment === 'Negative' ? theme.rose : theme.emerald
             });
         });
      }
      
      if (events.length === 0) {
         events.push({ id: 'tl-0', time: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }), title: 'System Nominal', desc: 'No critical events detected today.', color: theme.primary });
      }
      setTimelineEvents(events.slice(0, 5));

      setIsLoading(false);
      const aiMetricsPayload = {
          day: new Date().toLocaleDateString('en-US', { weekday: 'long' }),
          totalStudents: studentCount || 0,
          attendanceRate: computedAttendance + "%",
          absentStudents: totalAbsentees,
          totalStaff: teacherCount,
          absentStaff: absentTeachersCount,
          criticalAlerts: generatedAlerts,
          anomalies: derivedAnomalies.map(a => `${a.title}: ${a.desc}`)
      };
      
      const intel = await generatePrincipalIntel(aiMetricsPayload);
      triggerTypewriter(intel);

    } catch (err) {
      console.error(err);
      setIsLoading(false);
    }
  };

  const triggerTypewriter = (text) => {
    let i = 0;
    setAiIntel("");
    
    const interval = setInterval(() => {
      if (i < text.length) {
        setAiIntel(text.substring(0, i + 1));
        i++;
      } else {
        clearInterval(interval);
      }
    }, 15);
  };

  const logout = async () => {
    await AsyncStorage.removeItem('currentUser');
    navigation.replace('Authentication');
  };

  if (isLoading) {
    return (
      <SafeAreaView style={styles.loadingContainer}>
        <ActivityIndicator size="large" color={theme.primary} />
        <Text style={{color: theme.onSurfaceVariant, marginTop: 12}}>Initializing Dashboard...</Text>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.container} edges={['top']}>


      <ScrollView ref={scrollViewRef} contentContainerStyle={styles.scrollContent} showsVerticalScrollIndicator={false}>
        
        <Animated.View entering={FadeInDown.delay(100)} style={styles.aiHeroContainer}>
          <LinearGradient colors={['rgba(79, 70, 229, 0.1)', 'rgba(79, 70, 229, 0)']} style={styles.aiGradientLayer} />
          <View style={styles.aiContent}>
            <View style={styles.aiHeaderRow}>
              <MaterialIcons name="auto-awesome" size={20} color={theme.primary} />
              <Text style={styles.aiHeaderText}>Exply AI Summariser</Text>
            </View>
            <Text style={styles.aiGreeting}>Good evening, Principal.</Text>
            <Text style={styles.aiText}>
              {aiIntel}
              <Text style={{color: theme.primary}}> █</Text>
            </Text>
          </View>
        </Animated.View>

        {/* 2. QUICK STATS GRID */}
        <Animated.View entering={FadeInDown.delay(200)} style={styles.grid2x2}>
          {/* Total Attendance */}
          <View style={styles.gridCard}>
            <View style={styles.gridCardHeader}>
              <View style={[styles.gridIconCircle, { backgroundColor: 'rgba(195,192,255,0.2)' }]}>
                <MaterialIcons name="groups" size={20} color={theme.primary} />
              </View>
              <MaterialIcons name="more-horiz" size={20} color={theme.onSurfaceVariant} />
            </View>
            <View>
              <Text style={styles.gridCardTitle}>Total Attendance</Text>
              <Text style={styles.gridCardValue}>{stats.hasAttendanceData ? stats.liveAttendance + '%' : '--'}</Text>
              <Text style={[styles.gridCardLabel, {color: theme.emerald}]}>
                <MaterialIcons name="trending-up" size={14} /> {stats.hasAttendanceData && stats.liveAttendance > 80 ? 'Optimal Range' : 'Below Target'}
              </Text>
            </View>
          </View>
          
          {/* Active Alerts */}
          <View style={styles.gridCard}>
            <View style={styles.gridCardHeader}>
              <View style={[styles.gridIconCircle, { backgroundColor: 'rgba(244,63,94,0.2)' }]}>
                <MaterialIcons name="campaign" size={20} color={theme.rose} />
              </View>
              <MaterialIcons name="more-horiz" size={20} color={theme.onSurfaceVariant} />
            </View>
            <View>
              <Text style={styles.gridCardTitle}>Active Alerts</Text>
              <Text style={styles.gridCardValue}>{stats.activeAlertsCount}</Text>
              <Text numberOfLines={1} style={[styles.gridCardLabel, {color: stats.activeAlertsCount > 0 ? theme.rose : theme.emerald}]}>
                {stats.activeAlertsCount > 0 ? criticalAlerts[currentAlertIndex] : 'System nominal'}
              </Text>
            </View>
          </View>

          {/* Staff Status */}
          <View style={styles.gridCard}>
            <View style={styles.gridCardHeader}>
              <View style={[styles.gridIconCircle, { backgroundColor: 'rgba(78,222,163,0.2)' }]}>
                <MaterialIcons name="badge" size={20} color={theme.emerald} />
              </View>
              <MaterialIcons name="more-horiz" size={20} color={theme.onSurfaceVariant} />
            </View>
            <View>
              <Text style={styles.gridCardTitle}>Staff Status</Text>
              <Text style={styles.gridCardValue}>{stats.activeStaff} / {stats.totalStaff}</Text>
              <Text style={styles.gridCardLabel}>
                {stats.totalStaff - stats.activeStaff} Absent Logs
              </Text>
            </View>
          </View>

          {/* Total Strength */}
          <View style={styles.gridCard}>
            <View style={styles.gridCardHeader}>
              <View style={[styles.gridIconCircle, { backgroundColor: 'rgba(255,185,95,0.2)' }]}>
                <MaterialIcons name="group" size={20} color={theme.amber} />
              </View>
              <MaterialIcons name="more-horiz" size={20} color={theme.onSurfaceVariant} />
            </View>
            <View>
              <Text style={styles.gridCardTitle}>Total Strength</Text>
              <Text style={styles.gridCardValue}>{stats.totalStudents}</Text>
              <Text style={[styles.gridCardLabel, {color: theme.amber}]}>Live Roster</Text>
            </View>
          </View>
        </Animated.View>

        {/* 3. CRITICAL ALERTS BANNER */}
        {stats.activeAlertsCount > 0 && (
          <Animated.View entering={FadeInDown.delay(300)} style={styles.alertBanner}>
            <View style={styles.alertBannerLeft}>
              <View style={[styles.gridIconCircle, { backgroundColor: 'rgba(244,63,94,0.2)', width: 48, height: 48, borderRadius: 24 }]}>
                <MaterialIcons name="campaign" size={24} color={theme.rose} />
              </View>
              <View style={{flex: 1, marginLeft: 16}}>
                <Text style={styles.alertBannerTitle}>{stats.activeAlertsCount} Critical Alert{stats.activeAlertsCount > 1 ? 's' : ''}</Text>
                <Text style={styles.alertBannerSubtitle} numberOfLines={2}>{criticalAlerts[currentAlertIndex]}</Text>
              </View>
            </View>
            <TouchableOpacity 
              style={styles.reviewBtn}
              onPress={() => Alert.alert("Active Critical Alerts", criticalAlerts.join('\n\n'))}
            >
              <Text style={styles.reviewBtnText}>Review</Text>
            </TouchableOpacity>
          </Animated.View>
        )}

        {/* 4. SYSTEM LOGS */}
        <Animated.View entering={FadeInDown.delay(400)} style={styles.sectionContainer}>
          <Text style={styles.sectionTitle}>System Logs</Text>
          <View style={styles.logsCard}>
            {/* Vertical Line */}
            <View style={[styles.logsTimelineLine, { bottom: anomalies.length > 2 ? 64 : 20 }]} />
            
            {(isLogsExpanded ? anomalies : anomalies.slice(0, 2)).map((anom, idx) => (
              <View key={anom.id} style={styles.logItem}>
                <View style={[styles.logIcon, { 
                  backgroundColor: anom.type === 'danger' ? 'rgba(244,63,94,0.2)' : 
                                   anom.type === 'success' ? 'rgba(78,222,163,0.2)' :
                                   anom.type === 'warning' ? 'rgba(255,185,95,0.2)' :
                                   'rgba(255,255,255,0.1)',
                  borderColor: anom.type === 'danger' ? 'rgba(244,63,94,0.3)' : 
                               anom.type === 'success' ? 'rgba(78,222,163,0.3)' :
                               anom.type === 'warning' ? 'rgba(255,185,95,0.3)' :
                               'rgba(255,255,255,0.1)'
                }]}>
                  <MaterialIcons 
                    name={anom.type === 'danger' ? 'warning' : anom.type === 'success' ? 'thumb-up' : anom.type === 'warning' ? 'warning' : 'settings-system-daydream'} 
                    size={18} 
                    color={anom.type === 'danger' ? theme.rose : anom.type === 'success' ? theme.emerald : anom.type === 'warning' ? theme.amber : theme.onSurface} 
                  />
                </View>
                <View style={styles.logContent}>
                  <View style={styles.logHeader}>
                    <Text style={[styles.logTag, { 
                      color: anom.type === 'danger' ? theme.rose : anom.type === 'success' ? theme.emerald : anom.type === 'warning' ? theme.amber : theme.primary
                    }]}>{anom.title}</Text>
                    <Text style={styles.logTime}>• {anom.time}</Text>
                  </View>
                  <Text style={styles.logDesc}>{anom.desc}</Text>
                </View>
              </View>
            ))}

            {anomalies.length > 2 && (
              <TouchableOpacity 
                style={styles.showMoreLogsBtn} 
                onPress={() => {
                  LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut);
                  setIsLogsExpanded(!isLogsExpanded);
                }}
              >
                <Text style={styles.showMoreLogsText}>{isLogsExpanded ? 'Show Less' : 'Show More'}</Text>
                <MaterialIcons name={isLogsExpanded ? "expand-less" : "expand-more"} size={16} color={theme.primary} />
              </TouchableOpacity>
            )}
          </View>
        </Animated.View>

        {/* 5. LIVE FACULTY NETWORK */}
        <Animated.View entering={FadeInDown.delay(500)} style={styles.sectionContainer}>
          <Text style={styles.sectionTitle}>Live Faculty Network</Text>
          <View style={styles.glassPanel}>
            {(isFacultyExpanded ? liveFaculty : liveFaculty.slice(0, 4)).map((fac, idx) => (
              <View key={fac.id + idx} style={styles.facultyRow}>
                <View style={{position: 'relative'}}>
                  <View style={[styles.facultyAvatar, {
                    backgroundColor: fac.isHM ? 'rgba(79,70,229,0.2)' : fac.isOnline ? 'rgba(78,222,163,0.2)' : 'rgba(255,255,255,0.1)',
                    borderColor: fac.isHM ? 'rgba(79,70,229,0.3)' : fac.isOnline ? 'rgba(78,222,163,0.3)' : 'rgba(255,255,255,0.1)'
                  }]}>
                    <Text style={[styles.facultyInitials, {
                      color: fac.isHM ? theme.primary : fac.isOnline ? theme.emerald : theme.onSurface
                    }]}>{fac.initials}</Text>
                  </View>
                  <View style={[styles.onlineDot, { backgroundColor: fac.isOnline ? theme.emerald : theme.rose }]} />
                </View>
                <View style={{flex: 1}}>
                  <Text style={styles.facultyName}>{fac.name}</Text>
                  <Text style={styles.facultyStatusText}>
                    {fac.subject} <Text style={{fontSize: 8, color: theme.onSurfaceVariant}}> • </Text> 
                    <Text style={{color: fac.isOnline ? theme.emerald : theme.rose}}>{fac.status}</Text>
                  </Text>
                </View>
              </View>
            ))}
            <TouchableOpacity 
              style={styles.viewAllBtn} 
              onPress={() => {
                LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut);
                setIsFacultyExpanded(!isFacultyExpanded);
              }}
            >
              <Text style={styles.viewAllText}>{isFacultyExpanded ? 'Show Less' : 'All Faculties'}</Text>
              <MaterialIcons name={isFacultyExpanded ? "expand-less" : "expand-more"} size={16} color={theme.onSurface} style={{marginLeft: 4}} />
            </TouchableOpacity>
          </View>
        </Animated.View>

        {/* 6. COMMAND CENTER */}
        <Animated.View entering={FadeInDown.delay(600)} style={styles.sectionContainer}>
          <Text style={styles.sectionTitle}>Command Center</Text>
          <View style={styles.commandGrid}>
            <TouchableOpacity style={styles.commandCard} onPress={() => navigation.navigate('Notifications')}>
              <View style={[styles.commandIconWrap, { backgroundColor: theme.primaryContainer, shadowColor: theme.primary, shadowOffset: { width: 0, height: 4 }, shadowOpacity: 0.3, shadowRadius: 10 }]}>
                <MaterialIcons name="notifications-active" size={24} color={theme.onPrimary} />
              </View>
              <Text style={styles.commandText}>Manage Notifications</Text>
              <MaterialIcons name="chevron-right" size={24} color={theme.onSurfaceVariant} style={{marginLeft: 'auto'}} />
            </TouchableOpacity>
          </View>
        </Animated.View>

        {/* 7. CRITICAL EVENTS TIMELINE (Horizontal Scroll) */}
        <Animated.View entering={FadeInDown.delay(700)} style={styles.sectionContainer}>
          <View style={{flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-end', marginBottom: 16}}>
            <Text style={styles.sectionTitle}>Critical Events Timeline</Text>
            <TouchableOpacity><Text style={{color: theme.primary, fontSize: 14}}>View All</Text></TouchableOpacity>
          </View>
          
          <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{overflow: 'visible'}}>
            <View style={styles.timelineTrack} />
            <View style={{flexDirection: 'row', paddingRight: 32}}>
              
              {timelineEvents.map((evt) => (
                <TouchableOpacity key={evt.id} style={styles.eventCard}>
                  <View style={[styles.eventDot, { backgroundColor: evt.color, shadowColor: evt.color }]} />
                  <Text style={[styles.eventTime, {color: evt.color}]}>{evt.time} - Today</Text>
                  <Text style={styles.eventTitle}>{evt.title}</Text>
                  <Text style={styles.eventDesc} numberOfLines={2}>{evt.desc}</Text>
                </TouchableOpacity>
              ))}
              
            </View>
          </ScrollView>
        </Animated.View>

      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: theme.background },
  loadingContainer: { flex: 1, justifyContent: 'center', alignItems: 'center', backgroundColor: theme.background },
  scrollContent: { paddingHorizontal: 16, paddingBottom: 180, paddingTop: 110 },
  
  // Header
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 16,
    height: 64,
    borderBottomWidth: 1,
    borderBottomColor: theme.border,
    backgroundColor: 'rgba(23,23,23,0.8)'
  },
  headerLeft: { flexDirection: 'row', alignItems: 'center', gap: 16 },
  avatarBtn: { width: 40, height: 40, borderRadius: 20, backgroundColor: theme.surfaceContainerHigh, borderWidth: 1, borderColor: theme.border, justifyContent: 'center', alignItems: 'center' },
  headerTitle: { fontSize: 24, fontWeight: '700', color: theme.primary, letterSpacing: -1 },
  notificationBtn: { width: 40, height: 40, borderRadius: 20, backgroundColor: theme.surfaceContainerHigh, borderWidth: 1, borderColor: theme.border, justifyContent: 'center', alignItems: 'center' },

  // AI Hero Box
  aiHeroContainer: { backgroundColor: theme.surfaceLight, borderRadius: 12, overflow: 'hidden', borderWidth: 1, borderColor: theme.border, minHeight: 220, marginBottom: 24 },
  aiGradientLayer: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0 },
  aiContent: { padding: 24, zIndex: 10 },
  aiHeaderRow: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 24 },
  aiHeaderText: { fontSize: 20, fontWeight: '600', color: theme.onSurface },
  aiGreeting: { fontSize: 28, fontWeight: '600', color: theme.onSurface, marginBottom: 12 },
  aiText: { fontSize: 16, color: theme.onSurfaceVariant, lineHeight: 24 },

  // Quick Stats Grid
  grid2x2: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', marginBottom: 24, rowGap: 16 },
  gridCard: { width: '48%', backgroundColor: theme.surfaceLight, borderRadius: 12, padding: 16, borderWidth: 1, borderColor: theme.border, justifyContent: 'space-between', height: 170 },
  gridCardHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 12 },
  gridIconCircle: { width: 40, height: 40, borderRadius: 20, justifyContent: 'center', alignItems: 'center' },
  gridCardTitle: { fontSize: 13, color: theme.onSurfaceVariant, marginBottom: 8 },
  gridCardValue: { fontSize: 32, fontWeight: '700', color: theme.onSurface },
  gridCardLabel: { fontSize: 11, fontWeight: '700', color: theme.onSurfaceVariant, marginTop: 8, textTransform: 'uppercase', letterSpacing: 1 },

  // Alerts Banner
  alertBanner: { backgroundColor: theme.surfaceLight, borderRadius: 12, padding: 20, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 24, borderWidth: 1, borderColor: theme.border },
  alertBannerLeft: { flexDirection: 'row', alignItems: 'center', flex: 1 },
  alertBannerTitle: { fontSize: 20, fontWeight: '600', color: theme.onSurface },
  alertBannerSubtitle: { fontSize: 14, color: theme.onSurfaceVariant, marginTop: 4 },
  reviewBtn: { paddingHorizontal: 20, paddingVertical: 10, borderRadius: 20, backgroundColor: theme.surfaceContainerHigh, borderWidth: 1, borderColor: theme.border },
  reviewBtnText: { color: theme.onSurface, fontSize: 14, fontWeight: '500' },

  // Section Headers
  sectionContainer: { marginBottom: 24 },
  sectionTitle: { fontSize: 20, fontWeight: '600', color: theme.onSurface, marginBottom: 16 },
  glassPanel: { backgroundColor: 'rgba(23, 23, 23, 0.6)', borderRadius: 12, padding: 16, borderWidth: 1, borderColor: theme.border },

  // System Logs
  logsCard: { backgroundColor: 'rgba(23, 23, 23, 0.9)', borderRadius: 12, padding: 20, borderWidth: 1, borderColor: theme.border, position: 'relative' },
  logsTimelineLine: { position: 'absolute', top: 20, bottom: 20, left: 39, width: 2, backgroundColor: 'rgba(255,255,255,0.1)' },
  logItem: { flexDirection: 'row', gap: 16, marginBottom: 24, zIndex: 10 },
  logIcon: { width: 40, height: 40, borderRadius: 20, borderWidth: 1, justifyContent: 'center', alignItems: 'center' },
  logContent: { flex: 1 },
  logHeader: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 4 },
  logTag: { fontSize: 12, fontWeight: '600', textTransform: 'uppercase', letterSpacing: 1 },
  logTime: { fontSize: 12, color: theme.onSurfaceVariant },
  logDesc: { fontSize: 14, color: theme.onSurface },
  showMoreLogsBtn: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 4, marginTop: 4, paddingVertical: 8, borderTopWidth: 1, borderTopColor: 'rgba(255,255,255,0.05)' },
  showMoreLogsText: { color: theme.primary, fontSize: 13, fontWeight: '600' },

  // Faculty Network
  facultyRow: { flexDirection: 'row', alignItems: 'center', gap: 16, paddingVertical: 12, borderBottomWidth: 1, borderBottomColor: 'rgba(255,255,255,0.02)' },
  facultyAvatar: { width: 40, height: 40, borderRadius: 20, borderWidth: 1, justifyContent: 'center', alignItems: 'center' },
  onlineDot: { position: 'absolute', bottom: -2, right: -2, width: 12, height: 12, borderRadius: 6, borderWidth: 2, borderColor: 'rgba(23, 23, 23, 0.6)' },
  facultyInitials: { fontSize: 14, fontWeight: 'bold' },
  facultyName: { fontSize: 14, fontWeight: '600', color: theme.onSurface },
  facultyStatusText: { fontSize: 12, color: theme.onSurfaceVariant, fontWeight: '600', textTransform: 'uppercase', letterSpacing: 1, marginTop: 2 },
  viewAllBtn: { flexDirection: 'row', width: '100%', paddingVertical: 14, borderRadius: 8, backgroundColor: theme.surfaceContainerHigh, borderWidth: 1, borderColor: theme.border, marginTop: 16, alignItems: 'center', justifyContent: 'center' },
  viewAllText: { color: theme.onSurface, fontSize: 14, fontWeight: '500' },

  // Command Center
  commandGrid: { flexDirection: 'column', gap: 16 },
  commandCard: { width: '100%', flexDirection: 'row', backgroundColor: 'rgba(23, 23, 23, 0.9)', borderRadius: 12, padding: 16, alignItems: 'center', justifyContent: 'flex-start', gap: 16, borderWidth: 1, borderColor: theme.border },
  commandIconWrap: { width: 48, height: 48, borderRadius: 24, justifyContent: 'center', alignItems: 'center' },
  commandText: { fontSize: 16, color: theme.onSurface, fontWeight: '600' },

  // Timeline
  timelineTrack: { position: 'absolute', top: '40%', left: 0, width: 1000, height: 2, backgroundColor: 'rgba(255,255,255,0.1)', zIndex: 0 },
  eventCard: { width: 260, backgroundColor: theme.surfaceLight, borderRadius: 12, padding: 16, zIndex: 10, borderWidth: 1, borderColor: theme.border, marginRight: 16 },
  eventDot: { width: 14, height: 14, borderRadius: 7, marginBottom: 16, shadowOffset: { width: 0, height: 0 }, shadowOpacity: 0.8, shadowRadius: 8 },
  eventTime: { fontSize: 12, fontWeight: '600', textTransform: 'uppercase', letterSpacing: 1, marginBottom: 4 },
  eventTitle: { fontSize: 16, fontWeight: '600', color: theme.onSurface, marginBottom: 4 },
  eventDesc: { fontSize: 14, color: theme.onSurfaceVariant }
});
