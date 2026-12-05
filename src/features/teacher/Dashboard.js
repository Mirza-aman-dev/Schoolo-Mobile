import React, { useState, useEffect } from 'react';
import { 
  View, Text, StyleSheet, ScrollView, TouchableOpacity, 
  ActivityIndicator, RefreshControl, Image, Modal, TextInput, Alert 
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { MaterialIcons, Feather, Ionicons } from '@expo/vector-icons';
import { BlurView } from 'expo-blur';
import { supabase } from '../../lib/supabase';
import CustomDatePicker from '../../components/CustomDatePicker';
import AsyncStorage from '@react-native-async-storage/async-storage';
import Animated, { FadeInUp, FadeIn } from 'react-native-reanimated';

// --- GROQ AI CONFIGURATION ---
const GROQ_API_KEY = (process.env.EXPO_PUBLIC_GROQ_API_KEY || '');
const GROQ_URL = "https://api.groq.com/openai/v1/chat/completions";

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

const generateTeacherIntel = async (metrics) => {
  const systemInstructionText = `
You are 'Exply AI Assistant', an advanced AI assistant for a Teacher.
Your job is to analyze the daily teacher schedule and metrics provided and generate a concise, highly professional briefing appropriate for the current time of day (2-3 sentences maximum).
Tone: Supportive, precise, encouraging, slightly futuristic but grounded.
Rules:
1. Always greet the Teacher by their first name.
2. Highlight their schedule (teaching periods, substitutions) and their Efficacy Score.
3. If they are on leave or it's an off day, tell them to enjoy their time off.
4. DO NOT use markdown formatting like asterisks or hashes. Output plain conversational text only.
5. Keep it strictly under 50 words.
`;

  const userPrompt = `Current Local Time: ${new Date().toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit', hour12: true })}
Here is the raw data for today's briefing:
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
    return data?.choices?.[0]?.message?.content || "Schedule synchronized. Have a great day.";
  } catch (error) {
    console.error("Groq Synthesis Pipeline Rejection:", error);
    return "AI Synthesis offline. Please refer to your raw schedule.";
  }
};

const theme = {
  background: '#131313',
  primary: '#8b5cf6', // Premium Purple for Teacher
  primaryContainer: 'rgba(139, 92, 246, 0.1)',
  surface: '#1c1b1b',
  onSurface: '#e5e2e1',
  onSurfaceVariant: '#a1a1aa',
  error: '#fb7185', // Rose
  blue: '#38bdf8',
};

const getLocalDateStr = (d = new Date()) => {
  const tzOffset = d.getTimezoneOffset() * 60000;
  return new Date(d.getTime() - tzOffset).toISOString().split('T')[0];
};

export default function TeacherDashboard({ navigation }) {
  const insets = useSafeAreaInsets();
  
  const [currentUser, setCurrentUser] = useState(null);
  const [assignedClass, setAssignedClass] = useState(null);
  const [dailySchedule, setDailySchedule] = useState([]);
  const [currentDayStr, setCurrentDayStr] = useState("");
  const [isLoading, setIsLoading] = useState(true);
  const [isOffDay, setIsOffDay] = useState(false);
  const [holidayReason, setHolidayReason] = useState(null);
  const [efficacyScore, setEfficacyScore] = useState(0);
  
  const [isOnLeaveToday, setIsOnLeaveToday] = useState(false);
  const [intelText, setIntelText] = useState("");

  // Leave Form
  const [isLeaveModalOpen, setIsLeaveModalOpen] = useState(false);
  const [leaveForm, setLeaveForm] = useState({ leave_date: getLocalDateStr(), leave_type: 'Full Day', reason: '' });
  const [isLeaveSubmitting, setIsLeaveSubmitting] = useState(false);

  // Module Modal
  const [activeModuleSlot, setActiveModuleSlot] = useState(null);
  const [moduleText, setModuleText] = useState("");
  const [isModuleSubmitting, setIsModuleSubmitting] = useState(false);

  useEffect(() => {
    const init = async () => {
      const stored = await AsyncStorage.getItem('currentUser');
      if (stored) setCurrentUser(JSON.parse(stored));
    };
    init();
  }, []);

  useEffect(() => {
    if (currentUser) fetchDashboardData();
  }, [currentUser]);

  const fetchDashboardData = async () => {
    setIsLoading(true);

    let dayIndex = new Date().getDay();
    const daysShort = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
    const daysLong = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
    let activeDayShort = daysShort[dayIndex];
    let activeDayLong = daysLong[dayIndex];
    setCurrentDayStr(activeDayShort);

    const todayDateStr = getLocalDateStr();

    // 1. Check Leave
    const { data: todayLeaveData } = await supabase
      .from('teacher_leaves')
      .select('*')
      .eq('teacher_id', currentUser.id)
      .eq('leave_date', todayDateStr)
      .eq('leave_type', 'Full Day')
      .maybeSingle();

    setIsOnLeaveToday(!!todayLeaveData);

    // 2. Fetch Subs
    const { data: mySubs } = await supabase
      .from('daily_substitutions')
      .select('*, classes(class_name)')
      .eq('substitute_teacher_id', currentUser.id)
      .eq('date', todayDateStr);

    // 3. Class Teacher
    const { data: classData } = await supabase
      .from('classes')
      .select('class_name, total_periods, start_time, period_duration, working_days, id')
      .eq('class_teacher_id', currentUser.id)
      .maybeSingle();
    setAssignedClass(classData);

    // 4. Subjects
    const { data: taughtSubjects } = await supabase
      .from('class_subjects')
      .select('id, subject_name, class_id, classes(class_name, start_time, period_duration, total_periods, working_days)')
      .eq('subject_teacher_id', currentUser.id);

    let scheduleMap = [];
    let standardPeriods = 8;
    let checkIsOffDay = false;

    const baseClass = classData || (taughtSubjects && taughtSubjects.length > 0 ? taughtSubjects[0].classes : null);

    if (baseClass) {
      standardPeriods = baseClass.total_periods || 8;
      const baseStartTime = baseClass.start_time || "09:00";
      const baseDuration = baseClass.period_duration || 45;

      if (baseClass.working_days) {
        checkIsOffDay = !baseClass.working_days.includes(activeDayShort);
      } else {
        checkIsOffDay = activeDayShort === 'Sat' || activeDayShort === 'Sun';
      }

      const { data: holidayData } = await supabase
        .from('academic_calendar')
        .select('*')
        .eq('school_id', currentUser.school_id)
        .eq('event_date', todayDateStr)
        .eq('event_type', 'Holiday')
        .maybeSingle();

      if (holidayData) {
        checkIsOffDay = true;
        setHolidayReason(holidayData.title);
      } else {
        setHolidayReason(null);
      }

      setIsOffDay(checkIsOffDay);

      if (!checkIsOffDay) {
        const subjectIds = taughtSubjects?.map(sub => sub.id) || [];
        let todayEntries = [];
        if (subjectIds.length > 0) {
          const { data: entries } = await supabase
            .from('timetable_entries')
            .select('*')
            .in('class_subject_id', subjectIds)
            .in('day_of_week', [activeDayShort, activeDayLong]);
          if (entries) todayEntries = entries;
        }

        const { data: todayLogs } = await supabase
          .from('class_period_logs')
          .select('*')
          .eq('teacher_id', currentUser.id)
          .eq('log_date', todayDateStr);

        for (let p = 1; p <= standardPeriods; p++) {
          const entry = todayEntries.find(e => String(e.period_number) === String(p));
          const subEntry = mySubs?.find(s => String(s.period_number) === String(p));

          const periodStartMinutes = (p - 1) * baseDuration;
          const startTimeStr = calculateTime(baseStartTime, periodStartMinutes);
          const endTimeStr = calculateTime(baseStartTime, periodStartMinutes + baseDuration);
          const isActiveNow = isCurrentPeriod(startTimeStr, endTimeStr);

          if (entry) {
            const subjectDetail = taughtSubjects.find(s => String(s.id) === String(entry.class_subject_id));
            const existingLog = todayLogs?.find(l => String(l.period_number) === String(p) && String(l.class_id) === String(subjectDetail?.class_id));

            scheduleMap.push({
              period: p, startTime: startTimeStr, endTime: endTimeStr, type: 'Class',
              classId: subjectDetail?.class_id, className: subjectDetail?.classes?.class_name || 'Unknown',
              subjectId: subjectDetail?.id, subject: subjectDetail?.subject_name || 'Unknown',
              isActive: isActiveNow, preparedTopic: existingLog ? existingLog.topic_taught : null
            });
          } else if (subEntry) {
            scheduleMap.push({
              period: p, startTime: startTimeStr, endTime: endTimeStr, type: 'Substitution',
              classId: subEntry.class_id, className: subEntry.classes?.class_name || 'Unknown',
              isActive: isActiveNow,
              instructions: subEntry.instructions || "Supervise class."
            });
          } else {
            scheduleMap.push({ period: p, startTime: startTimeStr, endTime: endTimeStr, type: 'Free', isActive: isActiveNow });
          }
        }
      }
    }

    setDailySchedule(scheduleMap);

    // Efficacy
    const { count: leaveCount } = await supabase.from('teacher_leaves').select('*', { count: 'exact', head: true }).eq('teacher_id', currentUser.id);
    const { count: logCount } = await supabase.from('class_period_logs').select('*', { count: 'exact', head: true }).eq('teacher_id', currentUser.id);
    const { count: planCount } = await supabase.from('lesson_plans').select('*', { count: 'exact', head: true }).eq('teacher_id', currentUser.id);
    const { count: remarkCount } = await supabase.from('student_remarks').select('*', { count: 'exact', head: true }).eq('teacher_id', currentUser.id);

    let calculatedScore = 50;
    calculatedScore += Math.min(20, (planCount || 0) * 2);
    calculatedScore += Math.min(15, (logCount || 0) * 1);
    calculatedScore += Math.min(15, (remarkCount || 0) * 1.5);
    calculatedScore -= ((leaveCount || 0) * 2);

    calculatedScore = Math.max(0, Math.min(100, Math.round(calculatedScore)));
    setEfficacyScore(calculatedScore);

    setIntelText("Exply AI is securely synthesizing your daily schedule...");
    setIsLoading(false); // Unblock UI early

    const activeClassesCount = scheduleMap.filter(s => s.type === 'Class').length;
    const subCount = scheduleMap.filter(s => s.type === 'Substitution').length;
    const firstName = currentUser.username.split(' ')[0];

    const aiMetricsPayload = {
      teacherName: firstName,
      isOnLeave: !!todayLeaveData,
      isOffDay: checkIsOffDay,
      isClassTeacher: !!classData,
      assignedClass: classData?.class_name,
      totalClassesToday: activeClassesCount,
      substitutionsAssigned: subCount,
      efficacyScore: calculatedScore
    };

    const aiBriefing = await generateTeacherIntel(aiMetricsPayload);
    setIntelText(aiBriefing);
  };

  const handleApplyLeave = async () => {
    if (!leaveForm.reason.trim()) {
      Alert.alert('Required', 'Please provide a reason for your leave.');
      return;
    }
    setIsLeaveSubmitting(true);
    const { error } = await supabase.from('teacher_leaves').insert([{
      teacher_id: currentUser.id,
      school_id: currentUser.school_id,
      leave_date: leaveForm.leave_date,
      leave_type: leaveForm.leave_type,
      reason: leaveForm.reason,
      status: 'Pending'
    }]);

    setIsLeaveSubmitting(false);
    if (error) {
      Alert.alert('Error', error.message);
    } else {
      Alert.alert('Success', 'Leave application submitted successfully.');
      setIsLeaveModalOpen(false);
      setLeaveForm({ leave_date: getLocalDateStr(), leave_type: 'Full Day', reason: '' });
      fetchDashboardData();
    }
  };

  const handleOpenModuleModal = (slot) => {
    if (isOnLeaveToday || isOffDay) return;
    setActiveModuleSlot(slot);
    setModuleText(slot.preparedTopic || "");
  };

  const handleSaveModule = async () => {
    if (!moduleText.trim()) return;
    setIsModuleSubmitting(true);
    
    const todayDateStr = getLocalDateStr();

    const { data: existingLog } = await supabase.from('class_period_logs').select('id')
      .eq('teacher_id', currentUser.id)
      .eq('class_id', activeModuleSlot.classId)
      .eq('period_number', activeModuleSlot.period)
      .eq('log_date', todayDateStr)
      .maybeSingle();

    if (existingLog) {
      await supabase.from('class_period_logs').update({ topic_taught: moduleText }).eq('id', existingLog.id);
    } else {
      await supabase.from('class_period_logs').insert([{
        school_id: currentUser.school_id,
        class_id: activeModuleSlot.classId,
        teacher_id: currentUser.id,
        subject_name: activeModuleSlot.subject,
        log_date: todayDateStr,
        period_number: activeModuleSlot.period,
        topic_taught: moduleText
      }]);
    }

    setDailySchedule(prev => prev.map(slot => slot.period === activeModuleSlot.period ? { ...slot, preparedTopic: moduleText } : slot));
    setActiveModuleSlot(null);
    setIsModuleSubmitting(false);
  };

  if (isLoading && dailySchedule.length === 0) {
    return (
      <View style={[styles.container, { justifyContent: 'center', alignItems: 'center' }]}>
        <ActivityIndicator size="large" color={theme.primary} />
      </View>
    );
  }

  return (
    <View style={styles.container}>


      <ScrollView 
        contentContainerStyle={[styles.scrollContent, { paddingTop: Math.max(insets.top, 16) + 70 }]}
        refreshControl={<RefreshControl refreshing={isLoading} onRefresh={fetchDashboardData} tintColor={theme.primary} />}
        showsVerticalScrollIndicator={false}
      >
        
        {/* Stitch Grid Metrics */}
        <View style={styles.metricsGrid}>
          {/* Tasks (Mapped to Plans) */}
          <View style={styles.metricCard}>
            <View style={styles.metricHeader}>
              <MaterialIcons name="assignment" size={18} color={theme.onSurfaceVariant} />
              <Text style={styles.metricTitle} numberOfLines={1} adjustsFontSizeToFit>Efficacy</Text>
            </View>
            <Text style={styles.metricValue} numberOfLines={1} adjustsFontSizeToFit>{efficacyScore}%</Text>
          </View>
          
          {/* Absences */}
          <View style={[styles.metricCard, { borderColor: 'rgba(251,113,133,0.1)' }]}>
            <View style={styles.metricHeader}>
              <Feather name="alert-triangle" size={18} color={theme.error} />
              <Text style={styles.metricTitle} numberOfLines={1} adjustsFontSizeToFit>Absences</Text>
            </View>
            <Text style={[styles.metricValue, { color: theme.error }]} numberOfLines={1} adjustsFontSizeToFit>{isOnLeaveToday ? '1' : '0'}</Text>
          </View>
          
          {/* Messages */}
          <View style={styles.metricCard}>
            <View style={styles.metricHeader}>
              <Feather name="message-square" size={18} color={theme.onSurfaceVariant} />
              <Text style={styles.metricTitle} numberOfLines={1} adjustsFontSizeToFit>Classes</Text>
            </View>
            <Text style={styles.metricValue} numberOfLines={1} adjustsFontSizeToFit>{dailySchedule.filter(s => s.type === 'Class').length}</Text>
          </View>
          
          {/* Avg Grade (Mapped to Role) */}
          <View style={styles.metricCard}>
            <View style={styles.metricHeader}>
              <Feather name="star" size={18} color={theme.primary} />
              <Text style={styles.metricTitle} numberOfLines={1} adjustsFontSizeToFit>Role</Text>
            </View>
            <Text style={[styles.metricValue, { color: theme.primary, fontSize: 14 }]} numberOfLines={1} adjustsFontSizeToFit>
              {assignedClass ? 'Class Tr' : 'Subject Tr'}
            </Text>
          </View>
        </View>

        {/* AI Briefing replacing Rapid Attendance for contextual intel */}
        <Animated.View entering={FadeInUp.delay(200)} style={styles.aiBriefingCard}>
          <View style={styles.aiBriefingHeader}>
            <MaterialIcons name="auto-awesome" size={20} color={theme.primary} />
            <Text style={styles.aiBriefingTitle}>Exply AI Briefing</Text>
          </View>
          <Text style={styles.aiBriefingText}>{intelText}</Text>
        </Animated.View>

        {/* Quick Actions / KPIs */}
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.quickActionsScroll}>
          {/* Classes Directory */}
          <TouchableOpacity style={styles.quickActionCard} onPress={() => navigation.navigate('Classes Directory')}>
            <View style={[styles.qaIconWrap, { backgroundColor: theme.primaryContainer }]}>
              <MaterialIcons name="group" size={20} color={theme.primary} />
            </View>
            <Text style={styles.qaTitle} numberOfLines={1} adjustsFontSizeToFit>Classes Directory</Text>
            <Text style={styles.qaSubtitle} numberOfLines={2}>Global 360° Tracker access</Text>
          </TouchableOpacity>

          {/* Apply Leave */}
          <TouchableOpacity style={styles.quickActionCard} onPress={() => setIsLeaveModalOpen(true)}>
            <View style={[styles.qaIconWrap, { backgroundColor: 'rgba(251,113,133,0.1)' }]}>
              <Feather name="calendar" size={20} color={theme.error} />
            </View>
            <Text style={styles.qaTitle} numberOfLines={1} adjustsFontSizeToFit>Apply Leave</Text>
            <Text style={styles.qaSubtitle} numberOfLines={2}>Request full/half day leave</Text>
          </TouchableOpacity>

          {/* Module Readiness */}
          <View style={styles.quickActionCard}>
            <View style={[styles.qaIconWrap, { backgroundColor: 'rgba(56,189,248,0.1)' }]}>
              <MaterialIcons name="fact-check" size={20} color={theme.blue} />
            </View>
            <Text style={styles.qaTitle} numberOfLines={1} adjustsFontSizeToFit>Module Readiness</Text>
            <Text style={styles.qaSubtitle} numberOfLines={2}>Prepared vs Assigned Today</Text>
            <Text style={styles.qaMetric}>
              {dailySchedule.filter(s => s.type === 'Class' && s.preparedTopic).length} / {dailySchedule.filter(s => s.type === 'Class').length} Ready
            </Text>
          </View>
        </ScrollView>

        {/* Today's Schedule Timeline (Stitch Design) */}
        <View style={styles.scheduleSection}>
          <Text style={styles.sectionTitle}>Today's Schedule</Text>
          
          {isOffDay ? (
            <View style={styles.offDayContainer}>
              <MaterialIcons name="weekend" size={32} color={theme.onSurfaceVariant} />
              <Text style={styles.offDayText}>Scheduled Off Day</Text>
              {holidayReason && <Text style={styles.holidayText}>{holidayReason}</Text>}
            </View>
          ) : isOnLeaveToday ? (
            <View style={styles.offDayContainer}>
              <Feather name="alert-triangle" size={32} color={theme.error} />
              <Text style={styles.offDayText}>You are on Leave</Text>
              <Text style={styles.holidayText}>Your periods are marked for substitution.</Text>
            </View>
          ) : dailySchedule.length === 0 ? (
            <View style={styles.offDayContainer}>
              <Text style={styles.offDayText}>No schedule loaded.</Text>
            </View>
          ) : (
            <View style={styles.timeline}>
              {dailySchedule.map((slot, index) => {
                const isActive = slot.isActive;
                return (
                  <Animated.View key={index} entering={FadeInUp.delay(index * 100)} style={styles.timelineItem}>
                    
                    {/* Time Column */}
                    <View style={styles.timeColumn}>
                      <View style={[styles.timeNode, isActive && styles.timeNodeActive]} />
                      {index !== dailySchedule.length - 1 && <View style={styles.timeLineConnector} />}
                      <Text style={[styles.timeText, isActive && styles.timeTextActive]}>{slot.startTime}</Text>
                    </View>

                    {/* Card Content */}
                    <View style={[styles.timelineCard, isActive && styles.timelineCardActive]}>
                      {isActive && (
                        <View style={styles.liveBadge}>
                          <Text style={styles.liveBadgeText}>LIVE NOW</Text>
                        </View>
                      )}
                      
                      {slot.type === 'Free' ? (
                        <>
                          <Text style={[styles.subjectName, { color: theme.onSurfaceVariant }]}>Prep Period</Text>
                          <View style={styles.locationRow}>
                            <MaterialIcons name="coffee" size={14} color={theme.onSurfaceVariant} />
                            <Text style={styles.locationText}>Staff Room / Free</Text>
                          </View>
                        </>
                      ) : slot.type === 'Substitution' ? (
                        <>
                          <Text style={[styles.subjectName, { color: theme.error }]}>Sub: {slot.className}</Text>
                          <View style={styles.locationRow}>
                            <MaterialIcons name="warning" size={14} color={theme.error} />
                            <Text style={styles.locationText}>Covering absent teacher</Text>
                          </View>
                        </>
                      ) : (
                        <>
                          <Text style={styles.subjectName}>{slot.subject}</Text>
                          <View style={styles.locationRow}>
                            <Feather name="map-pin" size={12} color={theme.onSurfaceVariant} />
                            <Text style={styles.locationText}>{slot.className}</Text>
                          </View>
                          
                          {slot.preparedTopic && (
                            <View style={{ flexDirection: 'row', alignItems: 'center', marginTop: 8, gap: 4 }}>
                              <Feather name="check" size={12} color="#10b981" />
                              <Text style={{ fontSize: 11, color: '#10b981' }} numberOfLines={1}>Prepared: {slot.preparedTopic}</Text>
                            </View>
                          )}

                          <View style={{ flexDirection: 'row', gap: 8, marginTop: 12 }}>
                            <TouchableOpacity 
                              style={[styles.actionBtn, { flex: 1, marginTop: 0, backgroundColor: slot.preparedTopic ? 'rgba(255,255,255,0.05)' : 'rgba(139, 92, 246, 0.15)' }]} 
                              onPress={() => handleOpenModuleModal(slot)}
                            >
                              <Feather name="book-open" size={14} color={slot.preparedTopic ? theme.onSurfaceVariant : theme.primary} />
                              <Text style={[styles.actionBtnText, { color: slot.preparedTopic ? theme.onSurfaceVariant : theme.primary }]}>
                                {slot.preparedTopic ? 'Edit Module' : 'Prepare Module'}
                              </Text>
                            </TouchableOpacity>
                          </View>
                        </>
                      )}
                    </View>
                  </Animated.View>
                );
              })}
            </View>
          )}
        </View>

        <View style={{ height: 120 }} />
      </ScrollView>

      {/* Leave Application Modal */}
      <Modal visible={isLeaveModalOpen} transparent animationType="slide">
        <View style={styles.modalOverlay}>
          <View style={styles.modalContent}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>Apply for Leave</Text>
              <TouchableOpacity onPress={() => setIsLeaveModalOpen(false)} style={styles.closeBtn}>
                <Feather name="x" size={20} color={theme.onSurfaceVariant} />
              </TouchableOpacity>
            </View>
            <View style={styles.modalBody}>
              <Text style={styles.formLabel}>LEAVE DATE</Text>
              <CustomDatePicker 
                style={{ marginBottom: 16 }}
                value={leaveForm.leave_date}
                onChange={(val) => setLeaveForm({ ...leaveForm, leave_date: val })}
                placeholder="Select Date"
              />

              <Text style={styles.formLabel}>LEAVE TYPE</Text>
              <View style={styles.typeSelectorRow}>
                {['Full Day', 'Half Day'].map(type => (
                  <TouchableOpacity 
                    key={type}
                    style={[styles.typeOption, leaveForm.leave_type === type && styles.typeOptionActive]}
                    onPress={() => setLeaveForm({ ...leaveForm, leave_type: type })}
                  >
                    <Text style={[styles.typeOptionText, leaveForm.leave_type === type && styles.typeOptionTextActive]}>{type}</Text>
                  </TouchableOpacity>
                ))}
              </View>

              <Text style={styles.formLabel}>REASON</Text>
              <TextInput 
                style={styles.formInput}
                placeholder="Brief reason for your emergency leave..."
                placeholderTextColor="#555"
                multiline
                numberOfLines={3}
                value={leaveForm.reason}
                onChangeText={(val) => setLeaveForm({ ...leaveForm, reason: val })}
              />

              <TouchableOpacity 
                style={[styles.submitBtn, isLeaveSubmitting && { opacity: 0.5 }]} 
                onPress={handleApplyLeave}
                disabled={isLeaveSubmitting}
              >
                {isLeaveSubmitting ? <ActivityIndicator size="small" color="#fff" /> : <Text style={styles.submitBtnText}>Submit Leave Request</Text>}
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      {/* Module Modal */}
      <Modal visible={!!activeModuleSlot} transparent animationType="slide">
        <View style={styles.modalOverlay}>
          <View style={styles.modalContent}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>Prepare Module</Text>
              <TouchableOpacity onPress={() => setActiveModuleSlot(null)} style={styles.closeBtn}>
                <Feather name="x" size={20} color={theme.onSurfaceVariant} />
              </TouchableOpacity>
            </View>
            <View style={styles.modalBody}>
              <Text style={styles.formLabel}>TOPIC TO BE TAUGHT</Text>
              <TextInput 
                style={styles.formInput}
                placeholder="e.g. Introduction to Thermodynamics..."
                placeholderTextColor="#555"
                multiline
                numberOfLines={3}
                value={moduleText}
                onChangeText={setModuleText}
              />

              <TouchableOpacity 
                style={[styles.submitBtn, isModuleSubmitting && { opacity: 0.5 }]} 
                onPress={handleSaveModule}
                disabled={isModuleSubmitting}
              >
                {isModuleSubmitting ? <ActivityIndicator size="small" color="#fff" /> : <Text style={styles.submitBtnText}>Save Module</Text>}
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: theme.background },
  
  // Header
  header: { 
    flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', 
    paddingHorizontal: 20, paddingBottom: 16, borderBottomWidth: 1, borderBottomColor: 'rgba(255,255,255,0.05)'
  },
  headerLeft: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  avatar: { width: 36, height: 36, borderRadius: 18 },
  headerTitle: { fontSize: 20, fontWeight: '800', color: theme.primary, letterSpacing: -0.5 },
  notificationBtn: { width: 40, height: 40, justifyContent: 'center', alignItems: 'flex-end' },

  scrollContent: { padding: 20 },

  // Metrics Grid
  metricsGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 12, marginBottom: 24 },
  metricCard: {
    width: '48%', backgroundColor: 'rgba(255,255,255,0.03)', borderRadius: 16, padding: 16,
    borderWidth: 1, borderColor: 'rgba(255,255,255,0.05)'
  },
  metricHeader: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 12 },
  metricTitle: { fontSize: 13, fontWeight: '500', color: theme.onSurface },
  metricValue: { fontSize: 22, fontWeight: 'bold', color: theme.onSurface },

  // AI Briefing Card (Replaces Rapid Attendance)
  aiBriefingCard: {
    backgroundColor: '#161616', borderRadius: 20, padding: 20, marginBottom: 32,
    borderWidth: 1, borderColor: theme.primaryContainer
  },
  aiBriefingHeader: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 12 },
  aiBriefingTitle: { fontSize: 16, fontWeight: 'bold', color: theme.onSurface },
  aiBriefingText: { fontSize: 14, color: theme.onSurfaceVariant, lineHeight: 22 },

  // Quick Actions
  quickActionsScroll: { gap: 12, marginBottom: 32 },
  quickActionCard: {
    backgroundColor: 'rgba(255,255,255,0.02)', borderWidth: 1, borderColor: 'rgba(255,255,255,0.05)',
    borderRadius: 16, padding: 16, width: 150, justifyContent: 'space-between', marginRight: 12
  },
  qaIconWrap: { width: 36, height: 36, borderRadius: 18, justifyContent: 'center', alignItems: 'center', marginBottom: 12 },
  qaTitle: { color: theme.onSurface, fontSize: 14, fontWeight: 'bold', marginBottom: 4 },
  qaSubtitle: { color: theme.onSurfaceVariant, fontSize: 11, lineHeight: 16 },
  qaMetric: { color: theme.blue, fontSize: 14, fontWeight: 'bold', marginTop: 12 },

  // Timeline Schedule
  sectionTitle: { fontSize: 16, fontWeight: 'bold', color: theme.onSurface, marginBottom: 20 },
  timeline: { paddingLeft: 10 },
  timelineItem: { flexDirection: 'row', marginBottom: 20 },
  
  timeColumn: { width: 60, alignItems: 'center', position: 'relative' },
  timeNode: { width: 12, height: 12, borderRadius: 6, backgroundColor: 'rgba(255,255,255,0.2)', zIndex: 2, marginTop: 4 },
  timeNodeActive: { backgroundColor: theme.primary, transform: [{ scale: 1.3 }], shadowColor: theme.primary, shadowOpacity: 0.8, shadowRadius: 10 },
  timeLineConnector: { position: 'absolute', top: 16, bottom: -24, width: 2, backgroundColor: 'rgba(255,255,255,0.05)', zIndex: 1 },
  timeText: { fontSize: 11, color: theme.onSurfaceVariant, marginTop: 8 },
  timeTextActive: { color: theme.primary, fontWeight: 'bold' },

  timelineCard: {
    flex: 1, backgroundColor: 'rgba(255,255,255,0.02)', borderRadius: 16, padding: 16,
    marginLeft: 12, borderWidth: 1, borderColor: 'rgba(255,255,255,0.03)'
  },
  timelineCardActive: {
    backgroundColor: 'rgba(139, 92, 246, 0.05)', borderColor: 'rgba(139, 92, 246, 0.3)'
  },
  liveBadge: {
    alignSelf: 'flex-start', backgroundColor: theme.primary, paddingHorizontal: 8, paddingVertical: 3, borderRadius: 10, marginBottom: 8
  },
  liveBadgeText: { fontSize: 9, fontWeight: '900', color: '#000', letterSpacing: 1 },
  subjectName: { fontSize: 16, fontWeight: '600', color: theme.onSurface, marginBottom: 6 },
  locationRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  locationText: { fontSize: 13, color: theme.onSurfaceVariant },
  
  actionBtn: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8,
    backgroundColor: theme.primaryContainer, paddingVertical: 12, borderRadius: 10, marginTop: 16
  },
  actionBtnText: { color: theme.primary, fontSize: 13, fontWeight: 'bold' },

  offDayContainer: { alignItems: 'center', paddingVertical: 40, backgroundColor: 'rgba(255,255,255,0.02)', borderRadius: 16, borderWidth: 1, borderColor: 'rgba(255,255,255,0.05)' },
  offDayText: { color: theme.onSurface, fontSize: 16, fontWeight: '600', marginTop: 12 },
  holidayText: { color: theme.onSurfaceVariant, fontSize: 14, marginTop: 4 },

  // Modal
  modalOverlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.85)', justifyContent: 'flex-end' },
  modalContent: { backgroundColor: '#131313', borderTopLeftRadius: 24, borderTopRightRadius: 24, padding: 24, borderWidth: 1, borderColor: 'rgba(255,255,255,0.05)' },
  modalHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 20 },
  modalTitle: { fontSize: 18, fontWeight: 'bold', color: theme.onSurface },
  closeBtn: { width: 32, height: 32, borderRadius: 16, backgroundColor: 'rgba(255,255,255,0.05)', justifyContent: 'center', alignItems: 'center' },
  
  formLabel: { fontSize: 11, fontWeight: '700', color: theme.onSurfaceVariant, letterSpacing: 1, marginBottom: 8, marginTop: 16 },
  typeSelectorRow: { flexDirection: 'row', gap: 12 },
  typeOption: { flex: 1, paddingVertical: 12, alignItems: 'center', borderRadius: 10, borderWidth: 1, borderColor: 'rgba(255,255,255,0.1)' },
  typeOptionActive: { backgroundColor: theme.primary, borderColor: theme.primary },
  typeOptionText: { fontSize: 14, color: theme.onSurface },
  typeOptionTextActive: { color: '#000', fontWeight: 'bold' },
  
  formInput: { backgroundColor: 'rgba(255,255,255,0.03)', borderWidth: 1, borderColor: 'rgba(255,255,255,0.1)', borderRadius: 12, padding: 16, color: '#fff', fontSize: 14, textAlignVertical: 'top' },
  submitBtn: { backgroundColor: theme.primary, paddingVertical: 14, borderRadius: 12, alignItems: 'center', marginTop: 24 },
  submitBtnText: { color: '#000', fontSize: 15, fontWeight: 'bold' }
});
