import React, { useState, useEffect } from 'react';
import { 
  View, Text, StyleSheet, ScrollView, TouchableOpacity, 
  ActivityIndicator, Alert, Dimensions, Platform, Modal
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useBottomTabBarHeight } from '@react-navigation/bottom-tabs';
import { Feather, MaterialIcons } from '@expo/vector-icons';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { supabase } from '../../lib/supabase';
import Animated, { FadeIn, FadeInUp } from 'react-native-reanimated';
import DateTimePicker from '@react-native-community/datetimepicker';

const { width } = Dimensions.get('window');

const theme = {
  background: '#131313',
  primary: '#8b5cf6', // Premium Purple for Teacher
  primaryContainer: 'rgba(139, 92, 246, 0.1)',
  surface: '#1c1b1b',
  onSurface: '#e5e2e1',
  onSurfaceVariant: '#a1a1aa',
  error: '#fb7185', // Rose
  blue: '#38bdf8',
  amber: '#f59e0b',
  emerald: '#10b981',
  border: 'rgba(255,255,255,0.05)',
  yellow: '#eab308'
};

const getDayStr = (dateString) => {
  const date = new Date(dateString);
  const days = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  return days[date.getDay()];
};

const getLocalDateStr = (d = new Date()) => {
  const tzOffset = d.getTimezoneOffset() * 60000;
  return new Date(d.getTime() - tzOffset).toISOString().split('T')[0];
};



export default function ClassAttendanceScreen() {
  const insets = useSafeAreaInsets();
  
  const [currentUser, setCurrentUser] = useState(null);
  const [assignedClass, setAssignedClass] = useState(null);
  const [students, setStudents] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  
  // Date & Validation State
  const [selectedDate, setSelectedDate] = useState(getLocalDateStr());
  const [isWorkingDay, setIsWorkingDay] = useState(true);
  const [showDatePicker, setShowDatePicker] = useState(false);
  
  const tabBarHeight = useBottomTabBarHeight();
  
  // Attendance Mapping State: { student_id: 'Present' | 'Absent' | 'Late' }
  const [attendanceRecords, setAttendanceRecords] = useState({});
  const [hasExistingRecords, setHasExistingRecords] = useState(false);

  useEffect(() => {
    const init = async () => {
      const stored = await AsyncStorage.getItem('currentUser');
      if (stored) setCurrentUser(JSON.parse(stored));
    };
    init();
  }, []);

  useEffect(() => {
    if (currentUser?.id) fetchBaseData();
  }, [currentUser]);

  useEffect(() => {
    if (assignedClass && students.length > 0) {
      validateAndLoadDate();
    }
  }, [selectedDate, assignedClass, students]);

  const fetchBaseData = async () => {
    setIsLoading(true);
    const { data: classData } = await supabase
      .from('classes')
      .select('*')
      .eq('class_teacher_id', currentUser.id)
      .maybeSingle();

    if (classData) {
      setAssignedClass(classData);
      
      const { data: studentData } = await supabase
        .from('students')
        .select('*')
        .eq('class_id', classData.id)
        .order('roll_number', { ascending: true });

      if (studentData) setStudents(studentData);
    }
    setIsLoading(false);
  };

  const validateAndLoadDate = async () => {
    const dayOfWeek = getDayStr(selectedDate);
    const validDay = assignedClass.working_days.includes(dayOfWeek);
    setIsWorkingDay(validDay);

    if (!validDay) {
      setAttendanceRecords({});
      setHasExistingRecords(false);
      return;
    }

    const { data: existingAttendance } = await supabase
      .from('daily_attendance')
      .select('*')
      .eq('class_id', assignedClass.id)
      .eq('date', selectedDate);

    if (existingAttendance && existingAttendance.length > 0) {
      const recordsMap = {};
      existingAttendance.forEach(record => {
        recordsMap[record.student_id] = record.status;
      });
      
      students.forEach(s => {
        if (!recordsMap[s.id]) recordsMap[s.id] = 'Present'; // Default new ones
      });

      setAttendanceRecords(recordsMap);
      setHasExistingRecords(true);
    } else {
      const initialMap = {};
      students.forEach(s => { initialMap[s.id] = 'Present'; });
      setAttendanceRecords(initialMap);
      setHasExistingRecords(false);
    }
  };

  const handleStatusToggle = (studentId, status) => {
    setAttendanceRecords(prev => ({ ...prev, [studentId]: status }));
  };

  const markAll = (status) => {
    const updatedMap = {};
    students.forEach(s => { updatedMap[s.id] = status; });
    setAttendanceRecords(updatedMap);
  };

  const saveAttendance = async () => {
    setIsSaving(true);
    
    const payload = students.map(student => ({
      school_id: currentUser.school_id,
      class_id: assignedClass.id,
      student_id: student.id,
      date: selectedDate,
      status: attendanceRecords[student.id],
      marked_by: currentUser.id
    }));

    const { error } = await supabase
      .from('daily_attendance')
      .upsert(payload, { onConflict: 'student_id, date' });

    if (error) {
      Alert.alert("Failed to save attendance", error.message);
    } else {
      setHasExistingRecords(true);
      Alert.alert("Success", `Attendance for ${selectedDate} has been synced.`);
    }
    
    setIsSaving(false);
  };

  const stats = {
    present: Object.values(attendanceRecords).filter(s => s === 'Present').length,
    absent: Object.values(attendanceRecords).filter(s => s === 'Absent').length,
    late: Object.values(attendanceRecords).filter(s => s === 'Late').length,
  };

  if (isLoading) {
    return (
      <View style={[styles.container, { justifyContent: 'center', alignItems: 'center' }]}>
        <ActivityIndicator size="large" color={theme.primary} />
        <Text style={{ color: theme.onSurfaceVariant, marginTop: 16 }}>Initializing Attendance Engine...</Text>
      </View>
    );
  }

  if (!assignedClass) {
    return (
      <View style={[styles.container, { justifyContent: 'center', alignItems: 'center', padding: 24 }]}>
        <Feather name="info" size={48} color={theme.onSurfaceVariant} style={{ marginBottom: 16 }} />
        <Text style={{ color: theme.onSurface, fontSize: 18, textAlign: 'center' }}>
          You are not currently assigned as a Class Teacher.
        </Text>
      </View>
    );
  }

  return (
    <View style={[styles.container, { paddingTop: Math.max(insets.top, 16) + 70 }]}>
      <View style={styles.header}>
        <View>
          <Text style={styles.headerTitle}>Class {assignedClass.class_name}</Text>
          <Text style={styles.headerSubtitle}>Daily Attendance Registry</Text>
        </View>
        <View style={styles.headerIconContainer}>
          <Feather name="users" size={24} color={theme.primary} />
        </View>
      </View>

      <View style={styles.dateSelectorContainer}>
        <TouchableOpacity style={styles.datePickerBtn} onPress={() => setShowDatePicker(true)}>
          <Feather name="calendar" size={20} color={theme.primary} />
          <Text style={styles.datePickerText}>
            {selectedDate === getLocalDateStr() ? 'Today, ' : ''}
            {new Date(selectedDate).toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric' })}
          </Text>
          <Feather name="chevron-down" size={20} color={theme.onSurfaceVariant} style={{ marginLeft: 'auto' }} />
        </TouchableOpacity>
        
        {showDatePicker && (
          Platform.OS === 'ios' ? (
            <Modal transparent={true} animationType="fade" visible={showDatePicker}>
              <View style={styles.modalOverlay}>
                <View style={styles.datePickerContainer}>
                  <View style={styles.datePickerHeader}>
                    <TouchableOpacity onPress={() => setShowDatePicker(false)}>
                      <Text style={styles.datePickerDoneText}>Done</Text>
                    </TouchableOpacity>
                  </View>
                  <DateTimePicker
                    value={new Date(selectedDate)}
                    mode="date"
                    display="spinner"
                    themeVariant="dark"
                    maximumDate={new Date()}
                    onChange={(event, selected) => {
                      if (selected) {
                        setSelectedDate(getLocalDateStr(selected));
                      }
                    }}
                  />
                </View>
              </View>
            </Modal>
          ) : (
            <DateTimePicker
              value={new Date(selectedDate)}
              mode="date"
              display="default"
              maximumDate={new Date()}
              onChange={(event, selected) => {
                setShowDatePicker(false);
                if (event.type === 'set' && selected) {
                  setSelectedDate(getLocalDateStr(selected));
                }
              }}
            />
          )
        )}
      </View>

      <ScrollView contentContainerStyle={[styles.scrollContent, { paddingBottom: tabBarHeight + 100 }]} showsVerticalScrollIndicator={false}>
        <Animated.View entering={FadeInUp.duration(400)} style={styles.statsCard}>
          <View style={styles.statsRow}>
            <View style={styles.statItem}>
              <Text style={styles.statLabel}>Total</Text>
              <Text style={[styles.statValue, { color: theme.onSurface }]}>{students.length}</Text>
            </View>
            {isWorkingDay && (
              <>
                <View style={styles.statDivider} />
                <View style={styles.statItem}>
                  <Text style={styles.statLabel}>Present</Text>
                  <Text style={[styles.statValue, { color: theme.emerald }]}>{stats.present}</Text>
                </View>
                <View style={styles.statDivider} />
                <View style={styles.statItem}>
                  <Text style={styles.statLabel}>Late</Text>
                  <Text style={[styles.statValue, { color: theme.amber }]}>{stats.late}</Text>
                </View>
                <View style={styles.statDivider} />
                <View style={styles.statItem}>
                  <Text style={styles.statLabel}>Absent</Text>
                  <Text style={[styles.statValue, { color: theme.error }]}>{stats.absent}</Text>
                </View>
              </>
            )}
          </View>
        </Animated.View>

        {!isWorkingDay ? (
          <View style={styles.nonWorkingDayContainer}>
            <Feather name="calendar" size={48} color={theme.onSurfaceVariant} style={{ marginBottom: 16 }} />
            <Text style={styles.nonWorkingDayTitle}>Non-Working Day</Text>
            <Text style={styles.nonWorkingDayText}>
              The Head Master has not mapped {getDayStr(selectedDate)} as a working day for Class {assignedClass.class_name}.
            </Text>
          </View>
        ) : students.length === 0 ? (
          <View style={styles.nonWorkingDayContainer}>
            <Feather name="users" size={48} color={theme.onSurfaceVariant} style={{ marginBottom: 16 }} />
            <Text style={styles.nonWorkingDayText}>No students enrolled in this class yet.</Text>
          </View>
        ) : (
          <Animated.View entering={FadeInUp.duration(500).delay(100)} style={styles.rosterContainer}>
            <View style={styles.rosterHeader}>
              <Text style={styles.rosterTitle}>Student Directory</Text>
              <View style={styles.quickActions}>
                <TouchableOpacity onPress={() => markAll('Present')} style={[styles.quickBtn, { borderColor: 'rgba(16,185,129,0.3)', backgroundColor: 'rgba(16,185,129,0.1)' }]}>
                  <Text style={[styles.quickBtnText, { color: theme.emerald }]}>ALL P</Text>
                </TouchableOpacity>
                <TouchableOpacity onPress={() => markAll('Absent')} style={[styles.quickBtn, { borderColor: 'rgba(251,113,133,0.3)', backgroundColor: 'rgba(251,113,133,0.1)' }]}>
                  <Text style={[styles.quickBtnText, { color: theme.error }]}>ALL A</Text>
                </TouchableOpacity>
              </View>
            </View>

            {students.map((student, index) => {
              const status = attendanceRecords[student.id];
              return (
                <View key={student.id} style={styles.studentRow}>
                  <View style={styles.studentInfo}>
                    <View style={styles.rollBadge}>
                      <Text style={styles.rollBadgeText}>{student.roll_number}</Text>
                    </View>
                    <View style={styles.nameContainer}>
                      <Text style={styles.studentName} numberOfLines={1}>{student.full_name}</Text>
                      <Text style={styles.studentAdmission}>{student.admission_number}</Text>
                    </View>
                  </View>
                  
                  <View style={styles.segmentedControl}>
                    <TouchableOpacity 
                      onPress={() => handleStatusToggle(student.id, 'Present')}
                      style={[
                        styles.segmentBtn, 
                        status === 'Present' && styles.segmentBtnPresent
                      ]}
                    >
                      <Text style={[styles.segmentText, status === 'Present' && styles.segmentTextPresent]}>P</Text>
                    </TouchableOpacity>
                    
                    <TouchableOpacity 
                      onPress={() => handleStatusToggle(student.id, 'Late')}
                      style={[
                        styles.segmentBtn, 
                        status === 'Late' && styles.segmentBtnLate
                      ]}
                    >
                      <Text style={[styles.segmentText, status === 'Late' && styles.segmentTextLate]}>L</Text>
                    </TouchableOpacity>
                    
                    <TouchableOpacity 
                      onPress={() => handleStatusToggle(student.id, 'Absent')}
                      style={[
                        styles.segmentBtn, 
                        status === 'Absent' && styles.segmentBtnAbsent
                      ]}
                    >
                      <Text style={[styles.segmentText, status === 'Absent' && styles.segmentTextAbsent]}>A</Text>
                    </TouchableOpacity>
                  </View>
                </View>
              );
            })}
          </Animated.View>
        )}
      </ScrollView>

      {isWorkingDay && students.length > 0 && (
        <View style={[styles.bottomBar, { paddingBottom: tabBarHeight + 16 }]}>
          <TouchableOpacity 
            style={[styles.saveBtn, isSaving && { opacity: 0.7 }]} 
            onPress={saveAttendance} 
            disabled={isSaving}
          >
            {isSaving ? (
              <ActivityIndicator color="#000" size="small" />
            ) : (
              <>
                <Feather name={hasExistingRecords ? 'refresh-cw' : 'check'} size={20} color="#000" />
                <Text style={styles.saveBtnText}>
                  {hasExistingRecords ? 'Update Database' : 'Commit Daily Attendance'}
                </Text>
              </>
            )}
          </TouchableOpacity>
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: theme.background,
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 20,
    paddingTop: 10,
    paddingBottom: 20,
  },
  headerTitle: {
    fontSize: 28,
    fontWeight: '300',
    color: theme.onSurface,
  },
  headerSubtitle: {
    fontSize: 14,
    color: theme.onSurfaceVariant,
    marginTop: 4,
  },
  headerIconContainer: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: theme.primaryContainer,
    justifyContent: 'center',
    alignItems: 'center',
  },
  dateSelectorContainer: {
    marginBottom: 20,
  },
  datePickerBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: theme.surface,
    borderWidth: 1,
    borderColor: theme.border,
    borderRadius: 12,
    paddingHorizontal: 16,
    paddingVertical: 14,
    marginHorizontal: 20,
    gap: 12,
  },
  datePickerText: {
    color: theme.onSurface,
    fontSize: 16,
    fontWeight: '500',
  },
  scrollContent: {
    paddingHorizontal: 20,
    paddingBottom: 100,
  },
  statsCard: {
    backgroundColor: theme.surface,
    borderRadius: 20,
    padding: 20,
    borderWidth: 1,
    borderColor: theme.border,
    marginBottom: 20,
  },
  statsRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  statItem: {
    alignItems: 'center',
  },
  statLabel: {
    fontSize: 12,
    color: theme.onSurfaceVariant,
    textTransform: 'uppercase',
    letterSpacing: 1,
    marginBottom: 4,
  },
  statValue: {
    fontSize: 24,
    fontWeight: '600',
  },
  statDivider: {
    width: 1,
    height: 30,
    backgroundColor: theme.border,
  },
  nonWorkingDayContainer: {
    backgroundColor: 'rgba(255,255,255,0.02)',
    borderRadius: 20,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.05)',
    borderStyle: 'dashed',
    padding: 40,
    alignItems: 'center',
    marginTop: 20,
  },
  nonWorkingDayTitle: {
    fontSize: 18,
    fontWeight: '500',
    color: theme.onSurface,
    marginBottom: 8,
  },
  nonWorkingDayText: {
    fontSize: 14,
    color: theme.onSurfaceVariant,
    textAlign: 'center',
    lineHeight: 22,
  },
  rosterContainer: {
    backgroundColor: theme.surface,
    borderRadius: 24,
    borderWidth: 1,
    borderColor: theme.border,
    overflow: 'hidden',
  },
  rosterHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    padding: 20,
    borderBottomWidth: 1,
    borderBottomColor: theme.border,
    backgroundColor: 'rgba(255,255,255,0.02)',
  },
  rosterTitle: {
    fontSize: 14,
    fontWeight: '600',
    color: theme.onSurfaceVariant,
    textTransform: 'uppercase',
    letterSpacing: 1,
  },
  quickActions: {
    flexDirection: 'row',
    gap: 8,
  },
  quickBtn: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 8,
    borderWidth: 1,
  },
  quickBtnText: {
    fontSize: 10,
    fontWeight: 'bold',
  },
  studentRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    padding: 16,
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(255,255,255,0.02)',
  },
  studentInfo: {
    flexDirection: 'row',
    alignItems: 'center',
    flex: 1,
  },
  rollBadge: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: 'rgba(255,255,255,0.05)',
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 12,
  },
  rollBadgeText: {
    color: theme.onSurfaceVariant,
    fontSize: 12,
    fontWeight: 'bold',
  },
  nameContainer: {
    flex: 1,
    paddingRight: 10,
  },
  studentName: {
    fontSize: 15,
    fontWeight: '500',
    color: theme.onSurface,
    marginBottom: 2,
  },
  studentAdmission: {
    fontSize: 11,
    color: theme.onSurfaceVariant,
    fontFamily: 'Courier',
  },
  segmentedControl: {
    flexDirection: 'row',
    backgroundColor: 'rgba(0,0,0,0.2)',
    borderRadius: 12,
    padding: 4,
    borderWidth: 1,
    borderColor: theme.border,
  },
  segmentBtn: {
    width: 36,
    height: 32,
    justifyContent: 'center',
    alignItems: 'center',
    borderRadius: 8,
  },
  segmentText: {
    fontSize: 13,
    fontWeight: '600',
    color: theme.onSurfaceVariant,
  },
  segmentBtnPresent: {
    backgroundColor: 'rgba(16,185,129,0.2)',
    borderWidth: 1,
    borderColor: 'rgba(16,185,129,0.3)',
  },
  segmentTextPresent: {
    color: theme.emerald,
  },
  segmentBtnLate: {
    backgroundColor: 'rgba(234,179,8,0.2)',
    borderWidth: 1,
    borderColor: 'rgba(234,179,8,0.3)',
  },
  segmentTextLate: {
    color: theme.yellow,
  },
  segmentBtnAbsent: {
    backgroundColor: 'rgba(244,63,94,0.2)',
    borderWidth: 1,
    borderColor: 'rgba(244,63,94,0.3)',
  },
  segmentTextAbsent: {
    color: theme.error,
  },
  segmentTextSelected: {
    color: '#fff',
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.5)',
    justifyContent: 'flex-end',
  },
  datePickerContainer: {
    backgroundColor: theme.surface,
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    paddingBottom: 20,
  },
  datePickerHeader: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    padding: 16,
    borderBottomWidth: 1,
    borderBottomColor: theme.border,
  },
  datePickerDoneText: {
    color: theme.primary,
    fontSize: 16,
    fontWeight: 'bold',
  },
  bottomBar: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    paddingHorizontal: 20,
    paddingTop: 16,
    paddingBottom: 32,
    backgroundColor: 'rgba(19,19,19,0.9)',
    borderTopWidth: 1,
    borderTopColor: theme.border,
  },
  saveBtn: {
    backgroundColor: theme.primary,
    flexDirection: 'row',
    height: 56,
    borderRadius: 28,
    justifyContent: 'center',
    alignItems: 'center',
    gap: 8,
    shadowColor: theme.primary,
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.3,
    shadowRadius: 12,
  },
  saveBtnText: {
    color: '#000',
    fontSize: 16,
    fontWeight: '600',
  }
});
