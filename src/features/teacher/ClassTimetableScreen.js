import React, { useState, useEffect } from 'react';
import { 
  View, Text, StyleSheet, ScrollView, TouchableOpacity, 
  ActivityIndicator, Modal, Alert 
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Feather, MaterialIcons } from '@expo/vector-icons';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { supabase } from '../../lib/supabase';
import Animated, { FadeIn, FadeInUp } from 'react-native-reanimated';

const theme = {
  background: '#131313',
  primary: '#8b5cf6', // Premium Purple for Teacher
  primaryContainer: 'rgba(139, 92, 246, 0.1)',
  surface: '#1c1b1b',
  onSurface: '#e5e2e1',
  onSurfaceVariant: '#a1a1aa',
  error: '#fb7185',
  emerald: '#10b981',
  amber: '#f59e0b',
  border: 'rgba(255,255,255,0.05)'
};

const dayOrder = { 'Mon': 1, 'Tue': 2, 'Wed': 3, 'Thu': 4, 'Fri': 5, 'Sat': 6, 'Sun': 7 };

export default function ClassTimetableScreen() {
  const insets = useSafeAreaInsets();
  
  const [currentUser, setCurrentUser] = useState(null);
  const [assignedClass, setAssignedClass] = useState(null);
  const [availableSubjects, setAvailableSubjects] = useState([]);
  const [timetable, setTimetable] = useState({}); // { "Mon-1": subject_id }
  const [originalTimetable, setOriginalTimetable] = useState({});
  const [busyTeachersMap, setBusyTeachersMap] = useState({}); // { "Mon-1": Set([teacher_id]) }
  
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);

  // Modal State
  const [activeCell, setActiveCell] = useState(null); // { day, period }

  useEffect(() => {
    const init = async () => {
      const stored = await AsyncStorage.getItem('currentUser');
      if (stored) setCurrentUser(JSON.parse(stored));
    };
    init();
  }, []);

  useEffect(() => {
    if (currentUser?.id) fetchTimetableData();
  }, [currentUser]);

  const fetchTimetableData = async () => {
    setIsLoading(true);
    
    const { data: classData } = await supabase
      .from('classes')
      .select('*')
      .eq('class_teacher_id', currentUser.id)
      .maybeSingle();

    if (classData) {
      classData.working_days.sort((a, b) => dayOrder[a] - dayOrder[b]);
      setAssignedClass(classData);
      
      const { data: subjectsData } = await supabase
        .from('class_subjects')
        .select('*, teachers(full_name)')
        .eq('class_id', classData.id);
        
      if (subjectsData) setAvailableSubjects(subjectsData);

      const { data: allEntriesData } = await supabase
        .from('timetable_entries')
        .select('*, class_subjects(subject_teacher_id)')
        .eq('school_id', currentUser.school_id);

      if (allEntriesData) {
        const matrix = {};
        const busyMap = {};
        
        allEntriesData.forEach(entry => {
          const key = `${entry.day_of_week}-${entry.period_number}`;
          if (entry.class_id === classData.id) {
              matrix[key] = entry.class_subject_id;
          } else {
              if (entry.class_subjects?.subject_teacher_id) {
                  if (!busyMap[key]) busyMap[key] = new Set();
                  busyMap[key].add(entry.class_subjects.subject_teacher_id);
              }
          }
        });
        
        setTimetable(matrix);
        setOriginalTimetable(matrix);
        setBusyTeachersMap(busyMap);
      }
    }
    setIsLoading(false);
  };

  const hasChanges = JSON.stringify(timetable) !== JSON.stringify(originalTimetable);

  const handleSubjectSelect = (subjectId) => {
    if (!activeCell) return;
    const key = `${activeCell.day}-${activeCell.period}`;
    setTimetable(prev => ({ ...prev, [key]: subjectId }));
    setActiveCell(null);
  };

  const handleSaveTimetable = async () => {
    setIsSaving(true);
    const entriesToUpsert = [];
    
    assignedClass.working_days.forEach(day => {
      for (let p = 1; p <= assignedClass.total_periods; p++) {
        const subjectId = timetable[`${day}-${p}`];
        if (subjectId) {
          entriesToUpsert.push({
            school_id: currentUser.school_id,
            class_id: assignedClass.id,
            day_of_week: day,
            period_number: p,
            class_subject_id: subjectId
          });
        }
      }
    });

    await supabase.from('timetable_entries').delete().eq('class_id', assignedClass.id);
    
    if (entriesToUpsert.length > 0) {
      const { error } = await supabase.from('timetable_entries').insert(entriesToUpsert);
      if (error) {
        Alert.alert("Failed to save timetable", error.message);
        setIsSaving(false);
        return;
      }
    }
    
    setOriginalTimetable(timetable);
    setIsSaving(false);
    Alert.alert("Success", "Master Schedule successfully committed.");
  };

  if (isLoading) {
    return (
      <View style={[styles.container, { justifyContent: 'center', alignItems: 'center' }]}>
        <ActivityIndicator size="large" color={theme.primary} />
        <Text style={{color: theme.onSurfaceVariant, marginTop: 12}}>Constructing Matrix Engine...</Text>
      </View>
    );
  }

  if (!assignedClass) {
    return (
      <View style={[styles.container, { justifyContent: 'center', alignItems: 'center' }]}>
        <Text style={{color: theme.onSurfaceVariant}}>You are not currently assigned as a Class Teacher.</Text>
      </View>
    );
  }

  return (
    <View style={styles.container}>
      <ScrollView 
        contentContainerStyle={[styles.scrollContent, { paddingTop: Math.max(insets.top, 16) + 70 }]}
        showsVerticalScrollIndicator={false}
      >
        <Animated.View entering={FadeIn.delay(100)} style={styles.headerBlock}>
          <Text style={styles.pageTitle}>Class {assignedClass.class_name} Master Schedule</Text>
          <Text style={styles.pageSubtitle}>Map approved subjects to periods based on HM boundaries.</Text>
          
          <View style={styles.actionRow}>
            {hasChanges && (
              <View style={styles.unsavedBadge}>
                <Text style={styles.unsavedText}>Unsaved Changes</Text>
              </View>
            )}
            <View style={{ flex: 1 }} />
            <TouchableOpacity 
              style={[styles.primaryBtn, (!hasChanges || isSaving) && styles.primaryBtnDisabled]} 
              onPress={handleSaveTimetable}
              disabled={!hasChanges || isSaving}
            >
              {isSaving ? <ActivityIndicator size="small" color="#000" /> : <Feather name="save" size={16} color="#000" />}
              <Text style={styles.primaryBtnText}>{isSaving ? 'Committing...' : 'Commit to Schedule'}</Text>
            </TouchableOpacity>
          </View>
        </Animated.View>

        {/* Info Cards */}
        <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginBottom: 20 }} contentContainerStyle={{ gap: 12 }}>
          <View style={styles.infoCard}>
            <Text style={styles.infoLabel}>Working Days</Text>
            <Text style={styles.infoValue}>{assignedClass.working_days.join(', ')}</Text>
          </View>
          <View style={styles.infoCard}>
            <Text style={styles.infoLabel}>Total Periods</Text>
            <Text style={styles.infoValue}>{assignedClass.total_periods} per day</Text>
          </View>
          <View style={styles.infoCard}>
            <Text style={styles.infoLabel}>Start Time</Text>
            <Text style={[styles.infoValue, { color: theme.emerald, fontFamily: 'Courier' }]}>{assignedClass.start_time.slice(0,5)}</Text>
          </View>
          <View style={styles.infoCard}>
            <Text style={styles.infoLabel}>Duration</Text>
            <Text style={[styles.infoValue, { color: theme.emerald, fontFamily: 'Courier' }]}>{assignedClass.period_duration} Mins</Text>
          </View>
        </ScrollView>

        {/* Matrix Grid */}
        <Animated.View entering={FadeInUp.delay(200)} style={styles.matrixContainer}>
          <ScrollView horizontal showsHorizontalScrollIndicator={false}>
            <View>
              {/* Header Row */}
              <View style={styles.matrixHeaderRow}>
                <View style={[styles.matrixHeaderCell, { width: 80, borderRightWidth: 1, borderColor: theme.border }]}>
                  <Text style={styles.matrixHeaderText}>DAY</Text>
                </View>
                {Array.from({ length: assignedClass.total_periods }, (_, i) => (
                  <View key={i} style={styles.matrixHeaderCell}>
                    <Text style={styles.matrixHeaderText}>PERIOD {i + 1}</Text>
                  </View>
                ))}
              </View>

              {/* Data Rows */}
              {assignedClass.working_days.map((day, rowIndex) => (
                <View key={day} style={[styles.matrixRow, rowIndex === assignedClass.working_days.length - 1 && { borderBottomWidth: 0 }]}>
                  <View style={[styles.matrixDayCell, { width: 80 }]}>
                    <Text style={styles.matrixDayText}>{day}</Text>
                  </View>
                  
                  {Array.from({ length: assignedClass.total_periods }, (_, i) => {
                    const period = i + 1;
                    const cellKey = `${day}-${period}`;
                    const subjectId = timetable[cellKey];
                    const selectedSubject = availableSubjects.find(s => s.id === subjectId);
                    
                    return (
                      <TouchableOpacity 
                        key={period} 
                        style={[
                          styles.matrixCell, 
                          subjectId ? styles.matrixCellActive : styles.matrixCellEmpty,
                          i === assignedClass.total_periods - 1 && { borderRightWidth: 0 }
                        ]}
                        onPress={() => setActiveCell({ day, period, cellKey })}
                      >
                        {subjectId ? (
                          <>
                            <Text style={styles.cellSubject} numberOfLines={1}>{selectedSubject?.subject_name}</Text>
                            <Text style={styles.cellTeacher} numberOfLines={1}>{selectedSubject?.teachers?.full_name}</Text>
                          </>
                        ) : (
                          <Text style={styles.cellEmptyText}>+ Assign</Text>
                        )}
                      </TouchableOpacity>
                    );
                  })}
                </View>
              ))}
            </View>
          </ScrollView>
        </Animated.View>
        
        <View style={{ height: 120 }} />
      </ScrollView>

      {/* Subject Selection Modal */}
      <Modal visible={!!activeCell} animationType="slide" presentationStyle="formSheet">
        <View style={styles.modalContainer}>
          <View style={styles.modalHeader}>
            <Text style={styles.modalTitle}>Assign Subject</Text>
            <TouchableOpacity onPress={() => setActiveCell(null)} style={styles.closeBtn}>
              <Feather name="x" size={20} color={theme.onSurfaceVariant} />
            </TouchableOpacity>
          </View>
          <ScrollView contentContainerStyle={styles.modalScroll}>
            <Text style={styles.modalSubtitle}>
              {activeCell?.day}, Period {activeCell?.period}
            </Text>

            <TouchableOpacity 
              style={[styles.subjectOption, !timetable[activeCell?.cellKey] && styles.subjectOptionSelected]} 
              onPress={() => handleSubjectSelect('')}
            >
              <Text style={[styles.subjectName, !timetable[activeCell?.cellKey] && { color: theme.emerald }]}>Clear Assignment (Empty)</Text>
            </TouchableOpacity>

            <Text style={styles.sectionHeader}>AVAILABLE SUBJECTS</Text>
            {availableSubjects.map(sub => {
              const isBusy = busyTeachersMap[activeCell?.cellKey]?.has(sub.subject_teacher_id);
              const isSelected = timetable[activeCell?.cellKey] === sub.id;
              const disabled = isBusy && !isSelected;

              return (
                <TouchableOpacity 
                  key={sub.id} 
                  disabled={disabled}
                  style={[
                    styles.subjectOption, 
                    isSelected && styles.subjectOptionSelected,
                    disabled && styles.subjectOptionDisabled
                  ]}
                  onPress={() => handleSubjectSelect(sub.id)}
                >
                  <View style={{ flex: 1 }}>
                    <Text style={[styles.subjectName, disabled && { color: '#666' }]}>{sub.subject_name}</Text>
                    <Text style={styles.subjectTeacher}>{sub.teachers?.full_name || 'No Teacher'}</Text>
                  </View>
                  {isSelected && <Feather name="check-circle" size={20} color={theme.emerald} />}
                  {disabled && <Text style={styles.busyBadge}>Busy</Text>}
                </TouchableOpacity>
              );
            })}
          </ScrollView>
        </View>
      </Modal>

    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: theme.background },
  scrollContent: { paddingHorizontal: 20 },
  headerBlock: { marginBottom: 24 },
  pageTitle: { fontSize: 24, fontWeight: '300', color: '#fff', marginBottom: 4 },
  pageSubtitle: { fontSize: 13, color: theme.onSurfaceVariant, marginBottom: 20 },
  
  actionRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  primaryBtn: { backgroundColor: theme.emerald, flexDirection: 'row', alignItems: 'center', paddingHorizontal: 16, paddingVertical: 10, borderRadius: 10, gap: 8, shadowColor: theme.emerald, shadowOpacity: 0.2, shadowRadius: 8, shadowOffset: { width: 0, height: 4 } },
  primaryBtnDisabled: { backgroundColor: 'rgba(255,255,255,0.05)', shadowOpacity: 0 },
  primaryBtnText: { color: '#000', fontSize: 13, fontWeight: 'bold' },
  
  unsavedBadge: { backgroundColor: 'rgba(245, 158, 11, 0.1)', borderWidth: 1, borderColor: 'rgba(245, 158, 11, 0.3)', paddingHorizontal: 10, paddingVertical: 6, borderRadius: 6 },
  unsavedText: { color: theme.amber, fontSize: 11, fontWeight: 'bold' },

  infoCard: { backgroundColor: 'rgba(255,255,255,0.02)', borderWidth: 1, borderColor: theme.border, borderRadius: 12, padding: 14, minWidth: 100 },
  infoLabel: { fontSize: 10, color: theme.onSurfaceVariant, textTransform: 'uppercase', marginBottom: 4 },
  infoValue: { fontSize: 14, fontWeight: '600', color: '#fff' },

  matrixContainer: { backgroundColor: '#0a0a0a', borderWidth: 1, borderColor: theme.border, borderRadius: 16, overflow: 'hidden' },
  matrixHeaderRow: { flexDirection: 'row', backgroundColor: 'rgba(255,255,255,0.02)', borderBottomWidth: 1, borderColor: theme.border },
  matrixHeaderCell: { width: 120, padding: 12, justifyContent: 'center', alignItems: 'center', borderRightWidth: 1, borderColor: theme.border },
  matrixHeaderText: { fontSize: 10, fontWeight: 'bold', color: theme.onSurfaceVariant, letterSpacing: 1 },
  
  matrixRow: { flexDirection: 'row', borderBottomWidth: 1, borderColor: theme.border },
  matrixDayCell: { padding: 12, justifyContent: 'center', alignItems: 'center', backgroundColor: '#050505', borderRightWidth: 1, borderColor: theme.border },
  matrixDayText: { fontSize: 12, fontWeight: '600', color: theme.onSurface, textTransform: 'uppercase', letterSpacing: 1 },
  
  matrixCell: { width: 120, height: 70, padding: 8, justifyContent: 'center', borderRightWidth: 1, borderColor: theme.border },
  matrixCellEmpty: { backgroundColor: 'transparent' },
  matrixCellActive: { backgroundColor: 'rgba(255,255,255,0.03)' },
  
  cellEmptyText: { color: theme.onSurfaceVariant, fontSize: 11, fontStyle: 'italic', textAlign: 'center' },
  cellSubject: { color: theme.emerald, fontSize: 12, fontWeight: 'bold', textAlign: 'center', marginBottom: 4 },
  cellTeacher: { color: theme.onSurfaceVariant, fontSize: 9, textAlign: 'center' },

  modalContainer: { flex: 1, backgroundColor: '#0a0a0a' },
  modalHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', padding: 20, borderBottomWidth: 1, borderBottomColor: theme.border, backgroundColor: '#111' },
  modalTitle: { fontSize: 18, fontWeight: 'bold', color: theme.onSurface },
  closeBtn: { width: 32, height: 32, borderRadius: 16, backgroundColor: 'rgba(255,255,255,0.05)', justifyContent: 'center', alignItems: 'center' },
  modalScroll: { padding: 20 },
  modalSubtitle: { color: theme.primary, fontSize: 14, fontWeight: 'bold', marginBottom: 20, textAlign: 'center' },
  sectionHeader: { fontSize: 11, fontWeight: 'bold', color: theme.onSurfaceVariant, letterSpacing: 1, marginBottom: 12, marginTop: 12 },
  
  subjectOption: { flexDirection: 'row', alignItems: 'center', padding: 16, backgroundColor: 'rgba(255,255,255,0.02)', borderWidth: 1, borderColor: theme.border, borderRadius: 12, marginBottom: 8 },
  subjectOptionSelected: { borderColor: theme.emerald, backgroundColor: 'rgba(16, 185, 129, 0.05)' },
  subjectOptionDisabled: { opacity: 0.5 },
  subjectName: { fontSize: 15, fontWeight: '600', color: '#fff', marginBottom: 4 },
  subjectTeacher: { fontSize: 11, color: theme.onSurfaceVariant },
  busyBadge: { fontSize: 10, color: theme.error, backgroundColor: 'rgba(251, 113, 133, 0.1)', paddingHorizontal: 6, paddingVertical: 2, borderRadius: 4, overflow: 'hidden' }
});
