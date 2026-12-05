import React, { useState, useEffect, useContext } from 'react';
import { View, Text, StyleSheet, ScrollView, TouchableOpacity, ActivityIndicator, Modal, TextInput, Alert, KeyboardAvoidingView, Platform } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useBottomTabBarHeight } from '@react-navigation/bottom-tabs';
import { Feather, MaterialCommunityIcons } from '@expo/vector-icons';
import Animated, { FadeInUp, FadeIn } from 'react-native-reanimated';
import { BlurView } from 'expo-blur';
import { supabase } from '../../lib/supabase';
import { ParentContext } from '../../context/ParentContext';
import CustomDatePicker from '../../components/CustomDatePicker';

const theme = {
  background: '#131313',
  primary: '#ffb95f',
  onSurface: '#e5e2e1',
  onSurfaceVariant: '#a1a1aa',
  emerald: '#10b981',
  rose: '#fb7185',
  amber: '#fbbf24',
  blue: '#3b82f6',
  indigo: '#6366f1',
  border: 'rgba(255,255,255,0.05)'
};

const ALL_DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

export default function ParentCalendar() {
  const insets = useSafeAreaInsets();
  const tabBarHeight = useBottomTabBarHeight();
  
  const { currentUser, selectedChild } = useContext(ParentContext);
  
  const [isLoading, setIsLoading] = useState(true);
  
  // States
  const [calendarEvents, setCalendarEvents] = useState([]);
  const [allAttendance, setAllAttendance] = useState([]);
  const [leaveRequests, setLeaveRequests] = useState([]);
  const [availableMonths, setAvailableMonths] = useState([]);

  // Time States
  const [viewYear, setViewYear] = useState(new Date().getFullYear());
  const [viewMonth, setViewMonth] = useState(new Date().getMonth() + 1); 
  const [selectedDate, setSelectedDate] = useState(new Date().toISOString().split('T')[0]);

  // Leave Form State
  const [isLeaveModalOpen, setIsLeaveModalOpen] = useState(false);
  const [isSubmittingLeave, setIsSubmittingLeave] = useState(false);
  const [leaveForm, setLeaveForm] = useState({ start_date: '', end_date: '', reason: '' });

  useEffect(() => {
    if (selectedChild) {
        fetchCalendarData();
    }
  }, [selectedChild]);

  useEffect(() => {
    if (selectedChild) fetchMonthEvents();
  }, [viewYear, viewMonth, selectedChild]);

  const fetchMonthEvents = async () => {
      const startOfMonth = new Date(viewYear, viewMonth - 1, 1).toISOString().split('T')[0];
      const endOfMonth = new Date(viewYear, viewMonth, 0).toISOString().split('T')[0];
      
      const { data: events } = await supabase
          .from('academic_calendar')
          .select('*')
          .eq('school_id', currentUser.school_id)
          .gte('event_date', startOfMonth)
          .lte('event_date', endOfMonth)
          .order('event_date', { ascending: true });
      
      if (events) setCalendarEvents(events);
  }

  const fetchCalendarData = async () => {
    setIsLoading(true);

    const { data: attendanceData } = await supabase.from('daily_attendance').select('*').eq('student_id', selectedChild.id);
    const records = attendanceData || [];
    setAllAttendance(records);

    const monthsSet = new Set(records.map(r => r.date.substring(0, 7)));
    const d = new Date();
    monthsSet.add(`${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`);
    const sortedMonths = Array.from(monthsSet).sort();
    setAvailableMonths(sortedMonths);
    setViewYear(d.getFullYear());
    setViewMonth(d.getMonth() + 1);

    const { data: leaves } = await supabase.from('leave_requests').select('*').eq('student_id', selectedChild.id).order('created_at', { ascending: false });
    if (leaves) setLeaveRequests(leaves);

    setIsLoading(false);
  };

  const submitLeaveRequest = async () => {
      if (!selectedChild || !leaveForm.start_date || !leaveForm.end_date || !leaveForm.reason) {
          Alert.alert("Missing Fields", "Please complete all fields.");
          return;
      }
      
      if (new Date(leaveForm.end_date) < new Date(leaveForm.start_date)) {
          Alert.alert("Invalid Dates", "End date cannot be before start date.");
          return;
      }

      setIsSubmittingLeave(true);

      const targetSchoolId = selectedChild.school_id || currentUser.school_id;
      const targetClassId = selectedChild.class_id;

      if (!targetClassId) {
          Alert.alert("Error", "Could not resolve the child's class parameters.");
          setIsSubmittingLeave(false);
          return;
      }

      const { data, error } = await supabase.from('leave_requests').insert([{
          school_id: targetSchoolId,
          class_id: targetClassId,
          student_id: selectedChild.id,
          parent_id: currentUser.id,
          start_date: leaveForm.start_date,
          end_date: leaveForm.end_date,
          reason: leaveForm.reason,
          status: 'Pending'
      }]).select();

      if (error) {
          Alert.alert("Failed to submit", error.message);
      } else {
          setLeaveRequests([data[0], ...leaveRequests]);
          setIsLeaveModalOpen(false);
          setLeaveForm({ start_date: '', end_date: '', reason: '' });
          Alert.alert("Success", "Leave application submitted to the Form Tutor.");
      }
      setIsSubmittingLeave(false);
  };

  const changeMonth = (direction) => {
      const currentViewStr = `${viewYear}-${String(viewMonth).padStart(2, '0')}`;
      const currentIndex = availableMonths.indexOf(currentViewStr);
      if (direction === -1 && currentIndex > 0) {
          const [y, m] = availableMonths[currentIndex - 1].split('-');
          setViewYear(parseInt(y)); setViewMonth(parseInt(m));
      } else if (direction === 1 && currentIndex < availableMonths.length - 1) {
          const [y, m] = availableMonths[currentIndex + 1].split('-');
          setViewYear(parseInt(y)); setViewMonth(parseInt(m));
      }
  };

  const getStatusInfo = (dateStr) => {
    const record = allAttendance.find(r => r.date === dateStr);
    const dateObj = new Date(dateStr);
    const today = new Date();
    today.setHours(0,0,0,0); dateObj.setHours(0,0,0,0);
    
    if (record) {
        if (record.status === 'Absent') return { label: 'Absent', dot: theme.rose, cardBg: 'rgba(251, 113, 133, 0.1)', border: 'rgba(251, 113, 133, 0.3)', text: theme.rose, icon: 'x-circle', hasData: true };
        if (record.status === 'Leave') return { label: 'On Leave', dot: theme.amber, cardBg: 'rgba(251, 191, 36, 0.1)', border: 'rgba(251, 191, 36, 0.3)', text: theme.amber, icon: 'minus-circle', hasData: true };
        return { label: 'Present', dot: theme.emerald, cardBg: 'rgba(16, 185, 129, 0.1)', border: 'rgba(16, 185, 129, 0.3)', text: theme.emerald, icon: 'check-circle', hasData: true };
    }
    if (dateObj.getDay() === 0) return { label: 'Weekend Off', dot: 'rgba(99, 102, 241, 0.5)', cardBg: 'rgba(99, 102, 241, 0.1)', border: 'rgba(99, 102, 241, 0.2)', text: theme.indigo, icon: 'coffee', hasData: false };
    if (dateObj > today) return { label: 'Upcoming', dot: '#3f3f46', cardBg: '#050505', border: '#27272a', text: '#52525b', icon: 'clock', hasData: false };
    return { label: 'No Record', dot: '#3f3f46', cardBg: '#050505', border: 'rgba(255,255,255,0.05)', text: '#52525b', icon: 'slash', hasData: false };
  };

  const daysInMonth = new Date(viewYear, viewMonth, 0).getDate();
  const firstDay = new Date(viewYear, viewMonth - 1, 1).getDay();
  const blanks = Array(firstDay).fill(null);
  const calendarDays = Array.from({length: daysInMonth}, (_, i) => `${viewYear}-${String(viewMonth).padStart(2, '0')}-${String(i + 1).padStart(2, '0')}`);
  const selectedStatus = getStatusInfo(selectedDate);
  const selectedDateObj = new Date(selectedDate);
  
  const currentViewStr = `${viewYear}-${String(viewMonth).padStart(2, '0')}`;
  const currentIndex = availableMonths.indexOf(currentViewStr);
  const hasPrev = currentIndex > 0;
  const hasNext = currentIndex !== -1 && currentIndex < availableMonths.length - 1;

  const monthName = new Date(viewYear, viewMonth - 1).toLocaleDateString('en-US', { month: 'long', year: 'numeric' });

  if (!selectedChild) {
    return (
      <View style={styles.container}>
         <View style={{flex: 1, justifyContent: 'center', alignItems: 'center'}}>
            <Feather name="users" size={48} color={theme.onSurfaceVariant} style={{marginBottom: 16, opacity: 0.5}} />
            <Text style={{color: theme.onSurfaceVariant}}>No child selected.</Text>
         </View>
      </View>
    );
  }

  return (
    <View style={styles.container}>
      <Animated.ScrollView 
        entering={FadeIn} 
        contentContainerStyle={[styles.scrollContent, { paddingTop: Math.max(insets.top, 16) + 70, paddingBottom: tabBarHeight + 20 }]}
        showsVerticalScrollIndicator={false}
      >
        
        {/* HEADER AREA */}
        <Animated.View entering={FadeInUp} style={styles.heroCard}>
          <View style={{ flex: 1 }}>
             <View style={styles.heroBadges}>
               <View style={styles.badge}><Text style={styles.badgeText}>{selectedChild.full_name}'S PROFILE</Text></View>
             </View>
             <Text style={styles.heroTitle}>Calendar & Leave Hub</Text>
             <Text style={styles.heroSubtitle}>Track attendance, events, and manage leave.</Text>
          </View>
          <TouchableOpacity onPress={() => setIsLeaveModalOpen(true)} style={styles.applyBtn} activeOpacity={0.8}>
             <Feather name="send" size={16} color="#fff" />
             <Text style={styles.applyBtnText}>Apply Leave</Text>
          </TouchableOpacity>
        </Animated.View>

        {/* CALENDAR MATRIX */}
        <Animated.View entering={FadeInUp.delay(100)} style={styles.sectionContainer}>
            <View style={styles.sectionHeaderRow}>
                <Feather name="check-circle" size={14} color={theme.indigo} />
                <Text style={styles.sectionHeaderTitle}>HISTORICAL ATTENDANCE MATRIX</Text>
            </View>
            
            <View style={styles.calendarCard}>
                <View style={styles.calendarHeader}>
                    <TouchableOpacity onPress={() => changeMonth(-1)} disabled={!hasPrev} style={[styles.navBtn, !hasPrev && styles.navBtnDisabled]}>
                        <Feather name="chevron-left" size={20} color={hasPrev ? theme.onSurface : theme.onSurfaceVariant} />
                    </TouchableOpacity>
                    <Text style={styles.monthTitle}>{monthName}</Text>
                    <TouchableOpacity onPress={() => changeMonth(1)} disabled={!hasNext} style={[styles.navBtn, !hasNext && styles.navBtnDisabled]}>
                        <Feather name="chevron-right" size={20} color={hasNext ? theme.onSurface : theme.onSurfaceVariant} />
                    </TouchableOpacity>
                </View>

                <View style={styles.daysRow}>
                    {ALL_DAYS.map(d => (
                        <Text key={d} style={styles.dayLabel}>{d}</Text>
                    ))}
                </View>

                <View style={styles.datesGrid}>
                    {blanks.map((_, i) => <View key={`blank-${i}`} style={styles.dateCell} />)}
                    {calendarDays.map(dateStr => {
                        const info = getStatusInfo(dateStr);
                        const isSelected = selectedDate === dateStr;
                        const dayNum = parseInt(dateStr.split('-')[2]);

                        return (
                            <TouchableOpacity 
                                key={dateStr} 
                                onPress={() => setSelectedDate(dateStr)} 
                                style={[
                                    styles.dateCell, 
                                    isSelected && styles.dateCellSelected,
                                    !info.hasData && !isSelected && { opacity: 0.4 }
                                ]}
                            >
                                <Text style={[styles.dateText, isSelected && styles.dateTextSelected]}>{dayNum}</Text>
                                <View style={[styles.statusDot, { backgroundColor: info.dot }]} />
                            </TouchableOpacity>
                        );
                    })}
                </View>
            </View>
            
            {/* Selected Date Details */}
            <View style={[styles.selectedCard, { backgroundColor: selectedStatus.cardBg, borderColor: selectedStatus.border }]}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 16 }}>
                    <View style={styles.selectedDateCol}>
                        <Text style={styles.selectedDateNum}>{selectedDateObj.getDate()}</Text>
                        <Text style={styles.selectedDateMon}>{selectedDateObj.toLocaleDateString('en-US', { month: 'short', weekday: 'short' })}</Text>
                    </View>
                    <View style={{ flex: 1 }}>
                        <Text style={[styles.selectedStatusLabel, { color: selectedStatus.text }]}>{selectedStatus.label}</Text>
                        {!selectedStatus.hasData && selectedStatus.label === 'No Record' && <Text style={styles.selectedStatusHint}>Attendance was not logged on this date.</Text>}
                    </View>
                </View>
                <View style={[styles.selectedIconBox, { borderColor: selectedStatus.border }]}>
                    <Feather name={selectedStatus.icon} size={20} color={selectedStatus.text} />
                </View>
            </View>
        </Animated.View>

        {/* ACADEMIC EVENTS */}
        <Animated.View entering={FadeInUp.delay(200)} style={styles.sectionContainer}>
            <View style={styles.sectionHeaderRow}>
                <Feather name="calendar" size={14} color={theme.emerald} />
                <Text style={styles.sectionHeaderTitle}>CURRENT MONTH EVENTS</Text>
            </View>
            
            <View style={styles.eventsCard}>
                {calendarEvents.length === 0 ? (
                    <View style={styles.emptyState}>
                        <Feather name="calendar" size={24} color={theme.onSurfaceVariant} style={{marginBottom: 8}} />
                        <Text style={styles.emptyStateText}>No Special Events</Text>
                    </View>
                ) : (
                    calendarEvents.map((event, index) => {
                        const eventDate = new Date(event.event_date);
                        const isHoliday = event.event_type === 'Holiday';
                        return (
                            <View key={event.id} style={[styles.eventRow, index !== calendarEvents.length -1 && { borderBottomWidth: 1, borderColor: theme.border }]}>
                                <View style={[styles.eventDateBox, isHoliday ? { backgroundColor: 'rgba(251, 113, 133, 0.1)', borderColor: 'rgba(251, 113, 133, 0.3)' } : { backgroundColor: 'rgba(59, 130, 246, 0.1)', borderColor: 'rgba(59, 130, 246, 0.3)' }]}>
                                    <Text style={[styles.eventDateMon, isHoliday ? { color: theme.rose } : { color: theme.blue }]}>{eventDate.toLocaleDateString('en-US', { month: 'short' })}</Text>
                                    <Text style={[styles.eventDateNum, isHoliday ? { color: theme.rose } : { color: theme.blue }]}>{eventDate.getDate()}</Text>
                                </View>
                                <View style={{ flex: 1 }}>
                                    <Text style={styles.eventTitle}>{event.title}</Text>
                                    <Text style={styles.eventType}>{event.event_type}</Text>
                                </View>
                            </View>
                        );
                    })
                )}
            </View>
        </Animated.View>

        {/* LEAVE HISTORY */}
        <Animated.View entering={FadeInUp.delay(300)} style={[styles.sectionContainer, { marginBottom: 20 }]}>
            <View style={styles.sectionHeaderRow}>
                <Feather name="clock" size={14} color={theme.amber} />
                <Text style={styles.sectionHeaderTitle}>LEAVE APPLICATION HISTORY</Text>
            </View>
            
            <View style={styles.eventsCard}>
                {leaveRequests.length === 0 ? (
                    <View style={styles.emptyState}>
                        <Text style={styles.emptyStateText}>No leave requests filed.</Text>
                    </View>
                ) : (
                    leaveRequests.map((leave, index) => {
                        let statusColor = theme.amber;
                        let statusBg = 'rgba(251, 191, 36, 0.1)';
                        if (leave.status === 'Approved') { statusColor = theme.emerald; statusBg = 'rgba(16, 185, 129, 0.1)'; }
                        if (leave.status === 'Rejected') { statusColor = theme.rose; statusBg = 'rgba(251, 113, 133, 0.1)'; }

                        return (
                            <View key={leave.id} style={[styles.leaveRow, index !== leaveRequests.length -1 && { borderBottomWidth: 1, borderColor: theme.border }]}>
                                <View style={styles.leaveHeaderRow}>
                                    <Text style={styles.leaveDates}>
                                        {new Date(leave.start_date).toLocaleDateString()} - {new Date(leave.end_date).toLocaleDateString()}
                                    </Text>
                                    <View style={[styles.leaveStatusPill, { backgroundColor: statusBg, borderColor: statusColor }]}>
                                        <Text style={[styles.leaveStatusText, { color: statusColor }]}>{leave.status}</Text>
                                    </View>
                                </View>
                                <Text style={styles.leaveReason} numberOfLines={2}>"{leave.reason}"</Text>
                            </View>
                        );
                    })
                )}
            </View>
        </Animated.View>

      </Animated.ScrollView>

      {/* LEAVE MODAL */}
      <Modal visible={isLeaveModalOpen} transparent animationType="fade">
          <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : 'height'} style={{ flex: 1 }}>
              <BlurView intensity={Platform.OS === 'android' ? 100 : 70} tint="dark" style={styles.modalBackdrop}>
                  <Animated.View entering={FadeInUp} style={styles.modalContent}>
                      <View style={styles.modalHeader}>
                          <Text style={styles.modalTitle}>Official Leave Application</Text>
                          <TouchableOpacity onPress={() => setIsLeaveModalOpen(false)}>
                              <Feather name="x" size={24} color={theme.onSurfaceVariant} />
                          </TouchableOpacity>
                      </View>
                      
                      <View style={styles.modalBody}>
                          <View style={styles.inputRow}>
                              <View style={styles.inputGroup}>
                                  <Text style={styles.inputLabel}>START DATE</Text>
                                  <CustomDatePicker 
                                      value={leaveForm.start_date}
                                      onChange={(t) => setLeaveForm({...leaveForm, start_date: t})}
                                      placeholder="e.g. 2026-07-10"
                                  />
                              </View>
                              <View style={styles.inputGroup}>
                                  <Text style={styles.inputLabel}>END DATE</Text>
                                  <CustomDatePicker 
                                      value={leaveForm.end_date}
                                      onChange={(t) => setLeaveForm({...leaveForm, end_date: t})}
                                      placeholder="e.g. 2026-07-12"
                                  />
                              </View>
                          </View>
                          
                          <View style={styles.inputGroup}>
                              <Text style={styles.inputLabel}>REASON FOR ABSENCE</Text>
                              <TextInput 
                                  style={[styles.input, { height: 100, textAlignVertical: 'top' }]} 
                                  placeholder="Please provide valid justification..."
                                  placeholderTextColor={theme.onSurfaceVariant}
                                  multiline
                                  value={leaveForm.reason}
                                  onChangeText={(t) => setLeaveForm({...leaveForm, reason: t})}
                              />
                          </View>

                          <TouchableOpacity 
                              style={[styles.submitBtn, isSubmittingLeave && { opacity: 0.5 }]} 
                              onPress={submitLeaveRequest}
                              disabled={isSubmittingLeave}
                          >
                              <Text style={styles.submitBtnText}>{isSubmittingLeave ? 'Transmitting...' : 'Submit to Form Tutor'}</Text>
                          </TouchableOpacity>
                      </View>
                  </Animated.View>
              </BlurView>
          </KeyboardAvoidingView>
      </Modal>

    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: theme.background },
  scrollContent: { paddingHorizontal: 20 },
  
  heroCard: { flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between', borderBottomWidth: 1, borderColor: theme.border, paddingBottom: 24, marginBottom: 24 },
  heroBadges: { flexDirection: 'row', marginBottom: 12 },
  badge: { backgroundColor: 'rgba(99, 102, 241, 0.1)', borderWidth: 1, borderColor: 'rgba(99, 102, 241, 0.2)', paddingHorizontal: 10, paddingVertical: 4, borderRadius: 20 },
  badgeText: { fontSize: 10, color: theme.indigo, fontWeight: 'bold', letterSpacing: 1 },
  heroTitle: { fontSize: 28, fontWeight: '300', color: '#fff', marginBottom: 4 },
  heroSubtitle: { fontSize: 13, color: theme.onSurfaceVariant },
  
  applyBtn: { flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: theme.indigo, paddingHorizontal: 16, paddingVertical: 12, borderRadius: 12, shadowColor: theme.indigo, shadowOffset: { width: 0, height: 4 }, shadowOpacity: 0.4, shadowRadius: 8 },
  applyBtnText: { color: '#fff', fontSize: 13, fontWeight: '600' },

  sectionContainer: { marginBottom: 32 },
  sectionHeaderRow: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 16 },
  sectionHeaderTitle: { fontSize: 11, fontWeight: 'bold', color: theme.onSurfaceVariant, letterSpacing: 1 },

  calendarCard: { backgroundColor: '#0a0a0a', borderWidth: 1, borderColor: theme.border, borderRadius: 24, padding: 20, marginBottom: 16 },
  calendarHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', backgroundColor: 'rgba(255,255,255,0.03)', borderWidth: 1, borderColor: theme.border, borderRadius: 12, padding: 8, marginBottom: 20 },
  navBtn: { padding: 8, borderRadius: 8, backgroundColor: 'rgba(255,255,255,0.05)' },
  navBtnDisabled: { opacity: 0.3 },
  monthTitle: { fontSize: 15, fontWeight: '500', color: '#fff', letterSpacing: 0.5 },
  
  daysRow: { flexDirection: 'row', marginBottom: 12 },
  dayLabel: { width: '14.28%', textAlign: 'center', fontSize: 10, fontWeight: 'bold', color: theme.onSurfaceVariant, textTransform: 'uppercase', letterSpacing: 1 },
  
  datesGrid: { flexDirection: 'row', flexWrap: 'wrap' },
  dateCell: { width: '14.28%', aspectRatio: 1, justifyContent: 'center', alignItems: 'center', padding: 4 },
  dateText: { fontSize: 14, color: theme.onSurfaceVariant, fontWeight: '500', marginBottom: 4 },
  dateCellSelected: { backgroundColor: 'rgba(255,255,255,0.08)', borderRadius: 12, borderWidth: 1, borderColor: 'rgba(255,255,255,0.2)' },
  dateTextSelected: { color: '#fff', fontWeight: 'bold' },
  statusDot: { width: 6, height: 6, borderRadius: 3 },

  selectedCard: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', padding: 20, borderRadius: 20, borderWidth: 1 },
  selectedDateCol: { borderRightWidth: 1, borderColor: 'rgba(255,255,255,0.1)', paddingRight: 20, alignItems: 'center' },
  selectedDateNum: { fontSize: 32, fontWeight: '300', color: '#fff' },
  selectedDateMon: { fontSize: 10, color: theme.onSurfaceVariant, textTransform: 'uppercase', letterSpacing: 1 },
  selectedStatusLabel: { fontSize: 18, fontWeight: '600', marginBottom: 2 },
  selectedStatusHint: { fontSize: 12, color: theme.onSurfaceVariant },
  selectedIconBox: { width: 48, height: 48, borderRadius: 24, backgroundColor: '#050505', borderWidth: 1, justifyContent: 'center', alignItems: 'center' },

  eventsCard: { backgroundColor: '#0a0a0a', borderWidth: 1, borderColor: theme.border, borderRadius: 24, padding: 20 },
  emptyState: { paddingVertical: 32, alignItems: 'center', justifyContent: 'center' },
  emptyStateText: { color: theme.onSurfaceVariant, fontSize: 13, opacity: 0.8 },
  
  eventRow: { flexDirection: 'row', alignItems: 'center', gap: 16, paddingVertical: 12 },
  eventDateBox: { width: 48, height: 48, borderRadius: 12, borderWidth: 1, justifyContent: 'center', alignItems: 'center' },
  eventDateMon: { fontSize: 9, fontWeight: 'bold', textTransform: 'uppercase' },
  eventDateNum: { fontSize: 18, fontWeight: '300' },
  eventTitle: { fontSize: 14, fontWeight: '500', color: '#fff', marginBottom: 2 },
  eventType: { fontSize: 10, color: theme.onSurfaceVariant, textTransform: 'uppercase', letterSpacing: 1 },

  leaveRow: { paddingVertical: 16 },
  leaveHeaderRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 },
  leaveDates: { fontSize: 11, color: theme.onSurfaceVariant, fontFamily: 'Courier' },
  leaveStatusPill: { paddingHorizontal: 8, paddingVertical: 3, borderRadius: 6, borderWidth: 1 },
  leaveStatusText: { fontSize: 9, fontWeight: 'bold', textTransform: 'uppercase', letterSpacing: 1 },
  leaveReason: { fontSize: 13, color: '#fff', lineHeight: 20 },

  modalBackdrop: { flex: 1, justifyContent: 'center', alignItems: 'center', padding: 20, backgroundColor: Platform.OS === 'android' ? 'rgba(20,20,20,0.85)' : 'transparent' },
  modalContent: { width: '100%', maxWidth: 400, backgroundColor: '#131313', borderRadius: 24, borderWidth: 1, borderColor: theme.border, overflow: 'hidden' },
  modalHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', padding: 20, backgroundColor: 'rgba(255,255,255,0.02)', borderBottomWidth: 1, borderColor: theme.border },
  modalTitle: { fontSize: 16, fontWeight: '600', color: '#fff' },
  modalBody: { padding: 20, gap: 16 },
  inputRow: { flexDirection: 'row', gap: 12 },
  inputGroup: { flex: 1, gap: 6 },
  inputLabel: { fontSize: 10, fontWeight: 'bold', color: theme.onSurfaceVariant, letterSpacing: 1 },
  input: { backgroundColor: '#0a0a0a', borderWidth: 1, borderColor: theme.border, borderRadius: 12, paddingHorizontal: 16, paddingVertical: 12, color: '#fff', fontSize: 14 },
  submitBtn: { backgroundColor: theme.indigo, paddingVertical: 14, borderRadius: 12, alignItems: 'center', marginTop: 8 },
  submitBtnText: { color: '#fff', fontSize: 14, fontWeight: 'bold' }
});
