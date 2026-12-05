import React, { useState, useEffect, useMemo } from 'react';
import { 
  View, Text, StyleSheet, ScrollView, TouchableOpacity, 
  ActivityIndicator, Dimensions 
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useBottomTabBarHeight } from '@react-navigation/bottom-tabs';
import { Feather, MaterialIcons, FontAwesome5 } from '@expo/vector-icons';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { supabase } from '../../lib/supabase';
import Animated, { FadeInUp, FadeIn, FadeOut } from 'react-native-reanimated';
import { LinearGradient } from 'expo-linear-gradient';

const { width } = Dimensions.get('window');

const theme = {
  background: '#131313',
  primary: '#6366f1', // Indigo
  surface: '#1c1b1b',
  onSurface: '#e5e2e1',
  onSurfaceVariant: '#a1a1aa',
  emerald: '#10b981',
  amber: '#f59e0b',
  rose: '#f43f5e',
  blue: '#3b82f6',
  border: 'rgba(255,255,255,0.05)'
};

const DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const ALL_DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

export default function StudentClassProfile() {
  const insets = useSafeAreaInsets();
  const tabBarHeight = useBottomTabBarHeight();
  
  const [currentUser, setCurrentUser] = useState(null);
  const [isLoading, setIsLoading] = useState(true);
  
  // Profile States
  const [classInfo, setClassInfo] = useState(null);
  const [classTeacher, setClassTeacher] = useState(null);
  const [weeklySchedule, setWeeklySchedule] = useState({});
  const [calendarEvents, setCalendarEvents] = useState([]);

  // Interactive Attendance States
  const [allAttendance, setAllAttendance] = useState([]);
  const [availableMonths, setAvailableMonths] = useState([]);
  
  const [viewYear, setViewYear] = useState(new Date().getFullYear());
  const [viewMonth, setViewMonth] = useState(new Date().getMonth() + 1); 
  const [selectedDate, setSelectedDate] = useState(new Date().toISOString().split('T')[0]);

  useEffect(() => {
    const init = async () => {
      const stored = await AsyncStorage.getItem('currentUser');
      if (stored) setCurrentUser(JSON.parse(stored));
    };
    init();
  }, []);

  useEffect(() => {
    if (currentUser?.id) fetchProfileData();
  }, [currentUser]);

  const fetchProfileData = async () => {
    setIsLoading(true);

    try {
      // 1. Fetch Class and Teacher
      const { data: student } = await supabase.from('students').select('class_id').eq('id', currentUser.id).single();
      if (student?.class_id) {
          const { data: cls } = await supabase.from('classes').select('*, teachers(full_name)').eq('id', student.class_id).single();
          setClassInfo(cls);
          setClassTeacher(cls.teachers?.full_name);

          // 2. Fetch Full Weekly Timetable
          const { data: ttData } = await supabase
              .from('timetable_entries')
              .select('*, class_subjects(subject_name, teachers(full_name))')
              .eq('class_id', student.class_id);

          const schedule = {};
          DAYS.forEach(d => schedule[d] = Array(cls.total_periods || 8).fill(null));

          if (ttData) {
              ttData.forEach(entry => {
                  if (schedule[entry.day_of_week]) {
                      schedule[entry.day_of_week][entry.period_number - 1] = {
                          subject: entry.class_subjects?.subject_name,
                          teacher: entry.class_subjects?.teachers?.full_name
                      };
                  }
              });
          }
          setWeeklySchedule(schedule);
      }

      // 3. Fetch Monthly Events
      const d = new Date();
      const startOfMonth = new Date(d.getFullYear(), d.getMonth(), 1).toISOString().split('T')[0];
      const endOfMonth = new Date(d.getFullYear(), d.getMonth() + 1, 0).toISOString().split('T')[0];
      
      const { data: events } = await supabase
          .from('academic_calendar')
          .select('*')
          .eq('school_id', currentUser.school_id)
          .gte('event_date', startOfMonth)
          .lte('event_date', endOfMonth)
          .order('event_date', { ascending: true });
      
      if (events) setCalendarEvents(events);

      // 4. Fetch ALL Attendance to determine active months
      const { data: attendanceData } = await supabase
          .from('daily_attendance')
          .select('*')
          .eq('student_id', currentUser.id);

      const records = attendanceData || [];
      setAllAttendance(records);

      const monthsSet = new Set(records.map(r => r.date.substring(0, 7)));
      const todayMonthStr = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
      monthsSet.add(todayMonthStr);
      
      const sortedMonths = Array.from(monthsSet).sort(); 
      setAvailableMonths(sortedMonths);
      
      setViewYear(d.getFullYear());
      setViewMonth(d.getMonth() + 1);

    } catch (error) {
      console.error(error);
    }

    setIsLoading(false);
  };

  const currentViewStr = `${viewYear}-${String(viewMonth).padStart(2, '0')}`;
  const currentIndex = availableMonths.indexOf(currentViewStr);
  const hasPrev = currentIndex > 0;
  const hasNext = currentIndex !== -1 && currentIndex < availableMonths.length - 1;

  const changeMonth = (direction) => {
      if (direction === -1 && hasPrev) {
          const [y, m] = availableMonths[currentIndex - 1].split('-');
          setViewYear(parseInt(y));
          setViewMonth(parseInt(m));
      } else if (direction === 1 && hasNext) {
          const [y, m] = availableMonths[currentIndex + 1].split('-');
          setViewYear(parseInt(y));
          setViewMonth(parseInt(m));
      }
  };

  const getStatusInfo = (dateStr) => {
    const record = allAttendance.find(r => r.date === dateStr);
    const dateObj = new Date(dateStr);
    const today = new Date();
    
    today.setHours(0,0,0,0);
    dateObj.setHours(0,0,0,0);
    
    const isFuture = dateObj > today;
    const isWeekend = dateObj.getDay() === 0;

    if (record) {
        if (record.status === 'Absent') return { label: 'Absent', dot: theme.rose, cardBg: 'rgba(244, 63, 94, 0.1)', border: 'rgba(244, 63, 94, 0.3)', text: theme.rose, icon: 'x-circle', hasData: true };
        if (record.status === 'Leave') return { label: 'On Leave', dot: theme.amber, cardBg: 'rgba(245, 158, 11, 0.1)', border: 'rgba(245, 158, 11, 0.3)', text: theme.amber, icon: 'minus-circle', hasData: true };
        return { label: 'Present', dot: theme.emerald, cardBg: 'rgba(16, 185, 129, 0.1)', border: 'rgba(16, 185, 129, 0.3)', text: theme.emerald, icon: 'check-circle', hasData: true };
    }
    
    if (isWeekend) return { label: 'Weekend Off', dot: 'rgba(99, 102, 241, 0.5)', cardBg: 'rgba(99, 102, 241, 0.1)', border: 'rgba(99, 102, 241, 0.3)', text: theme.primary, icon: 'minus-circle', hasData: false };
    if (isFuture) return { label: 'Upcoming', dot: '#3f3f46', cardBg: '#050505', border: '#27272a', text: '#52525b', icon: 'clock', hasData: false };
    
    return { label: 'No Record', dot: '#3f3f46', cardBg: '#050505', border: 'rgba(63, 63, 70, 0.5)', text: '#52525b', icon: 'slash', hasData: false };
  };

  const daysInMonth = new Date(viewYear, viewMonth, 0).getDate();
  const firstDay = new Date(viewYear, viewMonth - 1, 1).getDay(); 

  const blanks = Array(firstDay).fill(null);
  const calendarDays = Array.from({length: daysInMonth}, (_, i) => {
      return `${viewYear}-${String(viewMonth).padStart(2, '0')}-${String(i + 1).padStart(2, '0')}`;
  });

  const selectedStatus = getStatusInfo(selectedDate);
  const selectedDateObj = new Date(selectedDate);

  if (isLoading || !currentUser) {
    return (
      <View style={[styles.container, { justifyContent: 'center', alignItems: 'center' }]}>
        <ActivityIndicator size="large" color={theme.primary} />
        <Text style={{color: theme.onSurfaceVariant, marginTop: 12}}>Mapping class parameters...</Text>
      </View>
    );
  }

  return (
    <View style={styles.container}>
      <Animated.ScrollView 
        entering={FadeIn} exiting={FadeOut}
        contentContainerStyle={[styles.scrollContent, { paddingTop: Math.max(insets.top, 16) + 70, paddingBottom: tabBarHeight + 20 }]}
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.pageHeader}>
          <Text style={styles.pageTitle}>Timetable & Class Profile</Text>
          <Text style={styles.pageSubtitle}>View your weekly schedule, upcoming events, and attendance history.</Text>
        </View>

        {/* 1. PROFILE HEADER */}
        <Animated.View entering={FadeInUp.delay(100)} style={styles.profileHeaderBox}>
          <LinearGradient colors={['rgba(99, 102, 241, 0.1)', 'rgba(10,10,10,1)']} style={styles.profileGradient}>
             <View style={styles.profileRow}>
                <View style={styles.profileAvatar}>
                   <Text style={styles.profileAvatarText}>{currentUser.full_name?.charAt(0) || currentUser.username?.charAt(0)}</Text>
                </View>
                <View style={styles.profileDetails}>
                   <Text style={styles.profileName}>{currentUser.full_name || currentUser.username}</Text>
                   <View style={styles.badgesRow}>
                      <View style={styles.badge}><Text style={styles.badgeText}>Class {classInfo?.class_name}</Text></View>
                      <View style={styles.badge}><Text style={styles.badgeText}>ID: {currentUser.school_id}</Text></View>
                   </View>
                </View>
             </View>
             <View style={styles.tutorBox}>
                <Feather name="star" size={14} color={theme.emerald} style={{marginBottom: 4}} />
                <Text style={styles.tutorLabel}>FORM TUTOR</Text>
                <Text style={styles.tutorName}>{classTeacher || 'Unassigned'}</Text>
             </View>
          </LinearGradient>
        </Animated.View>

        {/* 2. WEEKLY MASTER TIMETABLE */}
        <Animated.View entering={FadeInUp.delay(200)} style={styles.section}>
          <View style={styles.sectionHeader}>
             <Feather name="map" size={16} color={theme.blue} />
             <Text style={styles.sectionTitle}>Weekly Master Timetable</Text>
          </View>

          <View style={styles.timetableContainer}>
             <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ padding: 16 }}>
                <View>
                   {/* Header Row */}
                   <View style={styles.ttRow}>
                      <View style={[styles.ttCell, styles.ttHeaderCell, { width: 60 }]}><Text style={styles.ttHeaderText}>DAY</Text></View>
                      {[...Array(classInfo?.total_periods || 8)].map((_, i) => (
                         <View key={i} style={[styles.ttCell, styles.ttHeaderCell, { width: 100 }]}><Text style={styles.ttHeaderText}>P{i + 1}</Text></View>
                      ))}
                   </View>

                   {/* Data Rows */}
                   {DAYS.map(day => {
                      const isToday = new Date().toLocaleDateString('en-US', { weekday: 'short' }) === day;
                      return (
                         <View key={day} style={[styles.ttRow, isToday && { backgroundColor: 'rgba(99, 102, 241, 0.1)' }]}>
                            <View style={[styles.ttCell, { width: 60, borderRightWidth: 1, borderColor: theme.border }]}>
                               <Text style={[styles.ttDayText, isToday && { color: theme.primary }]}>{day}</Text>
                               {isToday && <Text style={styles.ttTodayText}>TODAY</Text>}
                            </View>
                            
                            {weeklySchedule[day]?.map((slot, i) => (
                               <View key={i} style={[styles.ttCell, { width: 100, borderRightWidth: 1, borderColor: theme.border }]}>
                                  {slot ? (
                                     <View style={{alignItems: 'center'}}>
                                        <Text style={styles.ttSubject} numberOfLines={1}>{slot.subject || '-'}</Text>
                                        <Text style={styles.ttTeacher} numberOfLines={1}>{slot.teacher || '-'}</Text>
                                     </View>
                                  ) : (
                                     <Text style={styles.ttEmpty}>-</Text>
                                  )}
                               </View>
                            ))}
                         </View>
                      );
                   })}
                </View>
             </ScrollView>
          </View>
        </Animated.View>

        {/* 3. CURRENT MONTH EVENTS */}
        <Animated.View entering={FadeInUp.delay(300)} style={styles.section}>
          <View style={styles.sectionHeader}>
             <Feather name="calendar" size={16} color={theme.emerald} />
             <Text style={styles.sectionTitle}>Current Month Events</Text>
          </View>
          
          <View style={styles.eventsContainer}>
             {calendarEvents.length === 0 ? (
                <View style={styles.eventsEmpty}>
                   <Feather name="calendar" size={32} color={theme.onSurfaceVariant} style={{opacity: 0.5, marginBottom: 8}} />
                   <Text style={styles.eventsEmptyTitle}>No Special Events</Text>
                   <Text style={styles.eventsEmptySub}>No holidays or events mapped for this month.</Text>
                </View>
             ) : (
                calendarEvents.map(event => {
                   const eventDate = new Date(event.event_date);
                   const isHoliday = event.event_type === 'Holiday';
                   const accentColor = isHoliday ? theme.rose : theme.blue;

                   return (
                      <View key={event.id} style={styles.eventCard}>
                         <View style={[styles.eventDateBox, { backgroundColor: `rgba(${isHoliday ? '244,63,94' : '59,130,246'}, 0.1)`, borderColor: `rgba(${isHoliday ? '244,63,94' : '59,130,246'}, 0.3)` }]}>
                            <Text style={[styles.eventMonth, { color: accentColor }]}>{eventDate.toLocaleDateString('en-US', { month: 'short' })}</Text>
                            <Text style={[styles.eventDay, { color: accentColor }]}>{eventDate.getDate()}</Text>
                         </View>
                         <View style={styles.eventDetails}>
                            <View style={[styles.eventTypeBadge, { backgroundColor: `rgba(${isHoliday ? '244,63,94' : '59,130,246'}, 0.1)`, borderColor: `rgba(${isHoliday ? '244,63,94' : '59,130,246'}, 0.3)` }]}>
                               <Text style={[styles.eventTypeText, { color: accentColor }]}>{event.event_type}</Text>
                            </View>
                            <Text style={styles.eventTitle}>{event.title}</Text>
                         </View>
                      </View>
                   );
                })
             )}
          </View>
        </Animated.View>

        {/* 4. HISTORICAL ATTENDANCE MATRIX */}
        <Animated.View entering={FadeInUp.delay(400)} style={[styles.section, { borderTopWidth: 1, borderColor: theme.border, paddingTop: 24, marginTop: 10 }]}>
          <View style={styles.sectionHeader}>
             <Feather name="check-circle" size={16} color={theme.primary} />
             <Text style={styles.sectionTitle}>Historical Attendance Matrix</Text>
          </View>

          <View style={styles.calendarContainer}>
             {/* Month Toggle */}
             <View style={styles.monthToggleRow}>
                <TouchableOpacity onPress={() => changeMonth(-1)} disabled={!hasPrev} style={[styles.toggleBtn, !hasPrev && styles.toggleBtnDisabled]}>
                   <Feather name="chevron-left" size={20} color={hasPrev ? theme.onSurface : theme.onSurfaceVariant} />
                </TouchableOpacity>
                <Text style={styles.currentMonthText}>
                   {new Date(viewYear, viewMonth - 1).toLocaleDateString('en-US', { month: 'long', year: 'numeric' })}
                </Text>
                <TouchableOpacity onPress={() => changeMonth(1)} disabled={!hasNext} style={[styles.toggleBtn, !hasNext && styles.toggleBtnDisabled]}>
                   <Feather name="chevron-right" size={20} color={hasNext ? theme.onSurface : theme.onSurfaceVariant} />
                </TouchableOpacity>
             </View>

             {/* Days Header */}
             <View style={styles.calDaysHeader}>
                {ALL_DAYS.map(d => (
                   <View key={d} style={styles.calDayHeaderCell}><Text style={styles.calDayHeaderText}>{d}</Text></View>
                ))}
             </View>

             {/* Grid */}
             <View style={styles.calGrid}>
                {blanks.map((_, i) => <View key={`blank-${i}`} style={styles.calCellWrapper} />)}
                
                {calendarDays.map(dateStr => {
                   const info = getStatusInfo(dateStr);
                   const isSelected = selectedDate === dateStr;
                   const dayNum = parseInt(dateStr.split('-')[2]);

                   return (
                      <View key={dateStr} style={styles.calCellWrapper}>
                         <TouchableOpacity 
                            onPress={() => setSelectedDate(dateStr)}
                            activeOpacity={0.7}
                            style={[
                               styles.calCell, 
                               isSelected ? styles.calCellSelected : styles.calCellNormal,
                               !info.hasData && !isSelected && { opacity: 0.4 }
                            ]}
                         >
                            <Text style={[styles.calCellText, isSelected && { color: '#fff' }]}>{dayNum}</Text>
                            <View style={[styles.calDot, { backgroundColor: info.dot }]} />
                         </TouchableOpacity>
                      </View>
                   );
                })}
             </View>
          </View>

          {/* Selected Date Details */}
          <View style={[styles.selectedDetailsCard, { backgroundColor: selectedStatus.cardBg, borderColor: selectedStatus.border }]}>
             <Text style={styles.selectedDetailsLabel}>SELECTED RECORD</Text>
             
             <View style={styles.selectedDateBlock}>
                <Text style={styles.selectedDateBig}>{selectedDateObj.getDate()}</Text>
                <Text style={styles.selectedDateSub}>{selectedDateObj.toLocaleDateString('en-US', { month: 'long', year: 'numeric', weekday: 'long' })}</Text>
             </View>

             <View style={[styles.selectedIconWrap, { borderColor: selectedStatus.border }]}>
                <Feather name={selectedStatus.icon} size={28} color={selectedStatus.text} />
             </View>

             <Text style={[styles.selectedStatusLabel, { color: selectedStatus.text }]}>{selectedStatus.label}</Text>
             
             {!selectedStatus.hasData && selectedStatus.label === 'No Record' && (
                <Text style={styles.selectedNoRecordText}>Attendance was not logged on this date.</Text>
             )}

             <View style={styles.selectedDisclaimer}>
                <Feather name="info" size={12} color={theme.onSurfaceVariant} />
                <Text style={styles.selectedDisclaimerText}>Discrepancies? Contact your Form Tutor.</Text>
             </View>
          </View>
        </Animated.View>

      </Animated.ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: theme.background },
  scrollContent: { paddingHorizontal: 20 },
  
  pageHeader: { marginBottom: 24 },
  pageTitle: { fontSize: 28, fontWeight: '300', color: '#fff', marginBottom: 6 },
  pageSubtitle: { fontSize: 13, color: theme.onSurfaceVariant, lineHeight: 20 },

  profileHeaderBox: { 
    borderRadius: 24, borderWidth: 1, borderColor: theme.border, 
    overflow: 'hidden', marginBottom: 30, backgroundColor: '#0a0a0a' 
  },
  profileGradient: { padding: 24 },
  profileRow: { flexDirection: 'row', alignItems: 'center', gap: 16, marginBottom: 20 },
  profileAvatar: {
    width: 64, height: 64, borderRadius: 32,
    backgroundColor: 'rgba(99, 102, 241, 0.15)',
    borderWidth: 1, borderColor: 'rgba(99, 102, 241, 0.3)',
    justifyContent: 'center', alignItems: 'center'
  },
  profileAvatarText: { fontSize: 28, fontWeight: '300', color: theme.primary },
  profileDetails: { flex: 1 },
  profileName: { fontSize: 20, fontWeight: '400', color: '#fff', marginBottom: 8 },
  badgesRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  badge: { backgroundColor: '#1a1a1a', paddingHorizontal: 8, paddingVertical: 4, borderRadius: 4, borderWidth: 1, borderColor: theme.border },
  badgeText: { color: theme.onSurfaceVariant, fontSize: 10, fontFamily: 'Courier' },

  tutorBox: {
    backgroundColor: 'rgba(255,255,255,0.03)', borderWidth: 1, borderColor: theme.border,
    padding: 16, borderRadius: 16, alignItems: 'center'
  },
  tutorLabel: { fontSize: 9, color: theme.onSurfaceVariant, letterSpacing: 1, fontWeight: 'bold', marginBottom: 4 },
  tutorName: { fontSize: 14, color: '#fff', fontWeight: '500' },

  section: { marginBottom: 30 },
  sectionHeader: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 16 },
  sectionTitle: { fontSize: 11, fontWeight: 'bold', color: theme.onSurfaceVariant, letterSpacing: 1, textTransform: 'uppercase' },

  timetableContainer: {
    backgroundColor: '#0a0a0a', borderWidth: 1, borderColor: theme.border, borderRadius: 20,
  },
  ttRow: { flexDirection: 'row', borderBottomWidth: 1, borderColor: theme.border },
  ttCell: { padding: 12, justifyContent: 'center', alignItems: 'center' },
  ttHeaderCell: { backgroundColor: 'rgba(255,255,255,0.02)' },
  ttHeaderText: { fontSize: 10, fontWeight: 'bold', color: theme.onSurfaceVariant, letterSpacing: 1 },
  ttDayText: { fontSize: 12, fontWeight: 'bold', color: theme.onSurfaceVariant },
  ttTodayText: { fontSize: 8, color: theme.primary, marginTop: 4, fontWeight: 'bold' },
  ttSubject: { fontSize: 11, fontWeight: '500', color: '#fff', marginBottom: 2 },
  ttTeacher: { fontSize: 9, color: theme.onSurfaceVariant },
  ttEmpty: { fontSize: 12, color: theme.onSurfaceVariant, fontStyle: 'italic' },

  eventsContainer: {
    backgroundColor: '#0a0a0a', borderWidth: 1, borderColor: theme.border, borderRadius: 20, padding: 16,
    minHeight: 120, justifyContent: 'center'
  },
  eventsEmpty: { alignItems: 'center', paddingVertical: 20 },
  eventsEmptyTitle: { color: '#fff', fontSize: 14, fontWeight: '500', marginBottom: 4 },
  eventsEmptySub: { color: theme.onSurfaceVariant, fontSize: 12, textAlign: 'center' },
  eventCard: { flexDirection: 'row', alignItems: 'center', gap: 16, backgroundColor: 'rgba(255,255,255,0.02)', padding: 12, borderRadius: 16, marginBottom: 8, borderWidth: 1, borderColor: theme.border },
  eventDateBox: { width: 50, height: 50, borderRadius: 12, justifyContent: 'center', alignItems: 'center', borderWidth: 1 },
  eventMonth: { fontSize: 9, fontWeight: 'bold', textTransform: 'uppercase' },
  eventDay: { fontSize: 18, fontWeight: '300' },
  eventDetails: { flex: 1 },
  eventTypeBadge: { alignSelf: 'flex-start', paddingHorizontal: 6, paddingVertical: 2, borderRadius: 4, borderWidth: 1, marginBottom: 6 },
  eventTypeText: { fontSize: 8, fontWeight: 'bold', letterSpacing: 1, textTransform: 'uppercase' },
  eventTitle: { fontSize: 14, fontWeight: '500', color: '#fff' },

  calendarContainer: {
    backgroundColor: '#0a0a0a', borderWidth: 1, borderColor: theme.border, borderRadius: 24, padding: 20, marginBottom: 20
  },
  monthToggleRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', backgroundColor: 'rgba(255,255,255,0.03)', padding: 8, borderRadius: 12, marginBottom: 20 },
  toggleBtn: { padding: 8, borderRadius: 8, backgroundColor: 'rgba(255,255,255,0.05)' },
  toggleBtnDisabled: { opacity: 0.3 },
  currentMonthText: { fontSize: 14, fontWeight: '500', color: '#fff' },
  calDaysHeader: { flexDirection: 'row', marginBottom: 10 },
  calDayHeaderCell: { flex: 1, alignItems: 'center' },
  calDayHeaderText: { fontSize: 9, fontWeight: 'bold', color: theme.onSurfaceVariant, letterSpacing: 1 },
  calGrid: { flexDirection: 'row', flexWrap: 'wrap' },
  calCellWrapper: { width: `${100/7}%`, aspectRatio: 1, padding: 2 },
  calCell: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  calCellNormal: { backgroundColor: '#050505', borderWidth: 1, borderColor: theme.border, borderRadius: 12 },
  calCellSelected: { backgroundColor: 'rgba(255,255,255,0.1)', borderWidth: 1, borderColor: 'rgba(255,255,255,0.3)', borderRadius: 12, transform: [{ scale: 1.05 }] },
  calCellText: { fontSize: 12, fontWeight: '500', color: theme.onSurfaceVariant },
  calDot: { width: 4, height: 4, borderRadius: 2, marginTop: 4 },

  selectedDetailsCard: {
    borderWidth: 1, borderRadius: 24, padding: 24, alignItems: 'center'
  },
  selectedDetailsLabel: { fontSize: 10, fontWeight: 'bold', color: theme.onSurfaceVariant, letterSpacing: 1, marginBottom: 24 },
  selectedDateBlock: { alignItems: 'center', marginBottom: 24 },
  selectedDateBig: { fontSize: 48, fontWeight: '200', color: '#fff', marginBottom: 4 },
  selectedDateSub: { fontSize: 12, color: theme.onSurfaceVariant, textTransform: 'uppercase', letterSpacing: 1 },
  selectedIconWrap: { width: 64, height: 64, borderRadius: 32, backgroundColor: '#050505', borderWidth: 1, justifyContent: 'center', alignItems: 'center', marginBottom: 16 },
  selectedStatusLabel: { fontSize: 24, fontWeight: '400', marginBottom: 8 },
  selectedNoRecordText: { fontSize: 12, color: theme.onSurfaceVariant, marginTop: 4 },
  selectedDisclaimer: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 24, paddingTop: 16, borderTopWidth: 1, borderColor: 'rgba(255,255,255,0.1)' },
  selectedDisclaimerText: { fontSize: 10, color: theme.onSurfaceVariant, fontStyle: 'italic' }
});
