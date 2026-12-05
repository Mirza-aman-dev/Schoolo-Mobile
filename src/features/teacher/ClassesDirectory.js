import React, { useState, useEffect } from 'react';
import { View, Text, TextInput, TouchableOpacity, ScrollView, Modal, ActivityIndicator, Alert, Linking, FlatList, StyleSheet } from 'react-native';
import { Feather, MaterialIcons, FontAwesome5 } from '@expo/vector-icons';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { supabase } from '../../lib/supabase';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Animated, { FadeInUp, SlideInRight, SlideOutRight } from 'react-native-reanimated';


// Smart parser: Turns "7B" into { grade: "7", div: "B" }
const parseClassName = (name) => {
  const match = name.match(/^(\d+)\s*([A-Za-z]+)$/);
  if (match) return { grade: match[1], div: match[2].toUpperCase() };
  
  const matchAlpha = name.match(/^([A-Za-z]+)\s+([A-Za-z]+)$/);
  if (matchAlpha) return { grade: matchAlpha[1].toUpperCase(), div: matchAlpha[2].toUpperCase() };
  
  return { grade: 'Other', div: name };
};

const CustomDropdown = ({ label, options, selectedValue, onValueChange, placeholder }) => {
  const [isOpen, setIsOpen] = React.useState(false);
  const selectedLabel = options.find(o => String(o.value) === String(selectedValue))?.label || placeholder;

  return (
    <>
      <TouchableOpacity 
        style={styles.customDropdown} 
        onPress={() => setIsOpen(true)}
      >
        <Text style={[styles.customDropdownText, !selectedValue && { color: theme.onSurfaceVariant }]}>
          {selectedLabel}
        </Text>
        <Feather name="chevron-down" size={16} color={theme.indigo} />
      </TouchableOpacity>

      <Modal visible={isOpen} transparent animationType="fade">
        <TouchableOpacity style={styles.modalOverlay} activeOpacity={1} onPress={() => setIsOpen(false)}>
          <View style={styles.dropdownModal}>
            <Text style={styles.modalTitle}>{label}</Text>
            <ScrollView style={{ maxHeight: 300 }}>
              {options.map((opt, idx) => (
                <TouchableOpacity 
                  key={idx}
                  style={styles.dropdownItem}
                  onPress={() => {
                    onValueChange(opt.value);
                    setIsOpen(false);
                  }}
                >
                  <Text style={[styles.dropdownItemText, String(opt.value) === String(selectedValue) && { color: theme.indigo, fontWeight: 'bold' }]}>
                    {opt.label}
                  </Text>
                  {String(opt.value) === String(selectedValue) && <Feather name="check" size={16} color={theme.indigo} />}
                </TouchableOpacity>
              ))}
            </ScrollView>
          </View>
        </TouchableOpacity>
      </Modal>
    </>
  );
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
  emerald: '#10b981',
  amber: '#f59e0b',
  indigo: '#6366f1'
};

export default function ClassesDirectory({ navigation }) {
  const insets = useSafeAreaInsets();
  
  const [currentUser, setCurrentUser] = useState(null);
  const [isLoading, setIsLoading] = useState(true);
  const [allClasses, setAllClasses] = useState([]);
  const [academicTerms, setAcademicTerms] = useState([]); 
  
  // Filtering State
  const [selectedGrade, setSelectedGrade] = useState(null);
  const [selectedDivision, setSelectedDivision] = useState(null);
  const [searchQuery, setSearchQuery] = useState("");
  
  const [students, setStudents] = useState([]);
  const [isStudentsLoading, setIsStudentsLoading] = useState(false);

  // 360 Tracker State
  const [selectedTrackerStudent, setSelectedTrackerStudent] = useState(null);
  const [activeTab, setActiveTab] = useState('academic'); 
  const [teacherDomainSubject, setTeacherDomainSubject] = useState(''); 
  const [teacherDomainSubjects, setTeacherDomainSubjects] = useState([]); 
  const [isAuthorized, setIsAuthorized] = useState(false); 
  
  // Data States
  const [trackerRemarks, setTrackerRemarks] = useState([]);
  const [academicRecords, setAcademicRecords] = useState([]);
  
  // Loading & Submitting States
  const [isDataLoading, setIsDataLoading] = useState(false);
  const [isRemarkSubmitting, setIsRemarkSubmitting] = useState(false);
  
  // --- NOTIFICATION STATE ---
  const [isNotificationModalOpen, setIsNotificationModalOpen] = useState(false);
  const [notificationTarget, setNotificationTarget] = useState(null); // { class_id, student_id }

  const [isAcademicSubmitting, setIsAcademicSubmitting] = useState(false);
  const [isTermSubmitting, setIsTermSubmitting] = useState(false);
  
  // Form States
  const [remarkForm, setRemarkForm] = useState({ category: 'Behavior', sentiment: 'Neutral', remark_text: '' });
  const [isAddingAcademic, setIsAddingAcademic] = useState(false);
  const [academicForm, setAcademicForm] = useState({ assessment_type: 'Class Test', isCustomType: false, title: '', score_obtained: '', total_score: '100', remarks: '' });

  // Term Evaluation Form States
  const [selectedTermId, setSelectedTermId] = useState('');
  const [termEvalForm, setTermEvalForm] = useState({ subject: '', fields: {} });

  useEffect(() => {
    const init = async () => {
      const stored = await AsyncStorage.getItem('currentUser');
      if (stored) {
        const user = JSON.parse(stored);
        setCurrentUser(user);
      }
    };
    init();
  }, []);

  useEffect(() => {
    if (currentUser?.school_id) {
        fetchAllClassesAndTerms();
    }
  }, [currentUser]);

  const fetchAllClassesAndTerms = async () => {
    setIsLoading(true);
    const schoolId = currentUser.school_id;

    const [classesRes, termsRes] = await Promise.all([
        supabase.from('classes').select('*').eq('school_id', schoolId).order('class_name', { ascending: true }),
        supabase.from('academic_terms').select('*').eq('school_id', schoolId)
    ]);

    if (classesRes.data && classesRes.data.length > 0) {
      const processed = classesRes.data.map(c => ({ ...c, ...parseClassName(c.class_name) }));
      setAllClasses(processed);
      
      const initialGrade = processed[0].grade;
      setSelectedGrade(initialGrade);
      const divisionsForGrade = processed.filter(c => c.grade === initialGrade);
      if (divisionsForGrade.length > 0) setSelectedDivision(divisionsForGrade[0].div);
    }
    
    if (termsRes.data) setAcademicTerms(termsRes.data);

    setIsLoading(false);
  };

  useEffect(() => {
    if (selectedGrade && selectedDivision) {
      fetchStudentsForSelection();
    }
  }, [selectedGrade, selectedDivision, allClasses]);

  const fetchStudentsForSelection = async () => {
    setIsStudentsLoading(true);
    const targetClass = allClasses.find(c => c.grade === selectedGrade && c.div === selectedDivision);
    
    if (targetClass) {
      const { data } = await supabase
        .from('students')
        .select('*, parents(*)')
        .eq('class_id', targetClass.id)
        .order('roll_number', { ascending: true });
      
      setStudents(data || []);
    }
    setIsStudentsLoading(false);
  };

  const openTracker = async (student) => {
    setSelectedTrackerStudent(student);
    setActiveTab('academic');
    setIsAddingAcademic(false);
    setIsDataLoading(true);
    
    // Reset Term Form
    setSelectedTermId('');
    setTermEvalForm({ subject: '', fields: {} });

    // Step 1: Check Teacher Alignment to Class
    let isClassTeacher = false;
    const currentClassObj = allClasses.find(c => String(c.id) === String(student.class_id));
    if (currentClassObj && String(currentClassObj.class_teacher_id) === String(currentUser.id)) {
        isClassTeacher = true;
    }

    let determinedSubject = 'Unassigned';
    let determinedSubjects = [];
    let authorized = false;
    
    // Step 2: Check Subject Mapping
    const { data: subjData } = await supabase
        .from('class_subjects')
        .select('subject_name')
        .eq('subject_teacher_id', currentUser.id)
        .eq('class_id', student.class_id);

    if (subjData && subjData.length > 0) {
        determinedSubjects = subjData.map(s => s.subject_name);
        determinedSubject = determinedSubjects[0];
        authorized = true;
    } else if (isClassTeacher) {
        const { data: profileData } = await supabase
            .from('teachers')
            .select('subject')
            .eq('id', currentUser.id)
            .maybeSingle();
            
        determinedSubject = profileData?.subject || 'Class Teacher / General';
        determinedSubjects = [determinedSubject];
        authorized = true;
    }

    setIsAuthorized(authorized);
    setTeacherDomainSubject(determinedSubject);
    setTeacherDomainSubjects(determinedSubjects);
    setTermEvalForm(prev => ({ ...prev, subject: determinedSubject }));

    // Parallel Fetching for historical data
    const [remarksRes, academicRes] = await Promise.all([
      supabase.from('student_remarks').select('*, teachers(full_name)').eq('student_id', student.id).order('created_at', { ascending: false }),
      supabase.from('academic_records').select('*, teachers(full_name)').eq('student_id', student.id).order('created_at', { ascending: false })
    ]);
    
    setTrackerRemarks(remarksRes.data || []);
    setAcademicRecords(academicRes.data || []);
    setIsDataLoading(false);
  };

  // Pre-fill Term Fields Logic
  useEffect(() => {
    if (selectedTermId && termEvalForm.subject && activeTab === 'term' && isAuthorized) {
        const selectedTerm = academicTerms.find(t => String(t.id) === String(selectedTermId));
        if (!selectedTerm) return;

        const prefilledFields = {};
        
        selectedTerm.evaluation_fields.forEach((field, idx) => {
            const cleanExpectedTitle = `${termEvalForm.subject?.trim()} - ${field.name?.trim()}`.replace(/\s+/g, ' ').toLowerCase();
            
            const existingRecord = academicRecords.find(rec => 
                rec.assessment_type?.trim().toLowerCase() === selectedTerm.term_name?.trim().toLowerCase() && 
                rec.title?.trim().replace(/\s+/g, ' ').toLowerCase() === cleanExpectedTitle
            );

            if (existingRecord) {
                prefilledFields[idx] = {
                    obtained: String(existingRecord.score_obtained ?? existingRecord.obtained_marks ?? existingRecord.score ?? ''),
                    max: String(existingRecord.total_score ?? existingRecord.max_marks ?? existingRecord.total ?? ''),
                    recordId: existingRecord.id
                };
            } else {
                prefilledFields[idx] = { obtained: '', max: '', recordId: null };
            }
        });

        setTermEvalForm(prev => ({ ...prev, fields: prefilledFields }));
    }
  }, [selectedTermId, termEvalForm.subject, academicRecords, activeTab, academicTerms, isAuthorized]);

  // Submission Handlers
  const handleAddRemark = async () => {
    if (!remarkForm.remark_text.trim()) return;
    setIsRemarkSubmitting(true);
    
    const { data, error } = await supabase.from('student_remarks').insert([{
        school_id: currentUser.school_id, 
        student_id: selectedTrackerStudent.id, 
        teacher_id: currentUser.id,
        category: remarkForm.category, 
        sentiment: remarkForm.sentiment, 
        remark_text: remarkForm.remark_text
    }]).select('*, teachers(full_name)');

    if (!error && data) {
      setTrackerRemarks([data[0], ...trackerRemarks]);
      setRemarkForm({ category: 'Behavior', sentiment: 'Neutral', remark_text: '' });
    } else {
      Alert.alert("Error adding remark", error?.message);
    }
    setIsRemarkSubmitting(false);
  };

  const handleAddAcademicRecord = async () => {
    if (!isAuthorized) {
        Alert.alert("Unauthorized", "You are not aligned to evaluate this class.");
        return;
    }
    if (!academicForm.title.trim() || !academicForm.score_obtained) return;
    setIsAcademicSubmitting(true);
    
    const { data, error } = await supabase.from('academic_records').insert([{
        school_id: currentUser.school_id, 
        student_id: selectedTrackerStudent.id, 
        teacher_id: currentUser.id,
        assessment_type: academicForm.assessment_type, 
        title: academicForm.title, 
        score_obtained: academicForm.score_obtained,
        total_score: academicForm.total_score,
        remarks: academicForm.remarks
    }]).select('*, teachers(full_name)');

    if (!error && data) {
      setAcademicRecords([data[0], ...academicRecords]);
      setAcademicForm({ assessment_type: 'Class Test', isCustomType: false, title: '', score_obtained: '', total_score: '100', remarks: '' });
      setIsAddingAcademic(false);
    } else {
      Alert.alert("Error saving record", error?.message);
    }
    setIsAcademicSubmitting(false);
  };

  const handleDeleteAcademicRecord = (recordId) => {
      Alert.alert("Delete Record", "Are you sure you want to delete this academic record?", [
          { text: "Cancel", style: "cancel" },
          { text: "Delete", style: "destructive", onPress: async () => {
            try {
                const { error } = await supabase.from('academic_records').delete().eq('id', recordId);
                if (error) throw error;
                setAcademicRecords(prev => prev.filter(r => r.id !== recordId));
            } catch (error) {
                Alert.alert("Failed to delete record", error.message);
            }
          }}
      ]);
  };

  const handleTermSubmit = async () => {
      if (!isAuthorized) {
          Alert.alert("Unauthorized", "You are not aligned to evaluate this class.");
          return;
      }
      if (!termEvalForm.subject.trim() || termEvalForm.subject === 'Unassigned') {
          Alert.alert("Error", "Subject must be resolved to proceed.");
          return;
      }
      
      const selectedTerm = academicTerms.find(t => String(t.id) === String(selectedTermId));
      if (!selectedTerm) return;

      setIsTermSubmitting(true);

      const inserts = [];
      const updatePromises = [];
      let hasError = false;

      selectedTerm.evaluation_fields.forEach((field, idx) => {
          const vals = termEvalForm.fields[idx];
          
          if (vals && vals.obtained !== '' && vals.max !== '') {
              if (Number(vals.obtained) > Number(vals.max)) {
                  hasError = true;
              } else {
                  const payload = {
                      score_obtained: vals.obtained,
                      total_score: vals.max
                  };

                  if (vals.recordId) {
                      updatePromises.push(
                          supabase.from('academic_records')
                          .update(payload)
                          .eq('id', vals.recordId)
                      );
                  } else {
                      inserts.push({
                          school_id: currentUser.school_id,
                          student_id: selectedTrackerStudent.id,
                          teacher_id: currentUser.id,
                          assessment_type: selectedTerm.term_name,
                          title: `${termEvalForm.subject.trim()} - ${field.name.trim()}`,
                          score_obtained: vals.obtained,
                          total_score: vals.max,
                          remarks: `Term Evaluation via System`
                      });
                  }
              }
          }
      });

      if (hasError) {
          setIsTermSubmitting(false);
          Alert.alert("Validation Error", "Obtained score cannot exceed Max score in any field.");
          return;
      }

      if (inserts.length === 0 && updatePromises.length === 0) {
          setIsTermSubmitting(false);
          Alert.alert("Empty Form", "Please fill out at least one evaluation field completely.");
          return;
      }

      try {
          if (inserts.length > 0) {
              const { error } = await supabase.from('academic_records').insert(inserts);
              if (error) throw error;
          }
          
          if (updatePromises.length > 0) {
              await Promise.all(updatePromises);
          }
          
          Alert.alert("Success", "Term Evaluation successfully logged into the student's academic timeline.");
          openTracker(selectedTrackerStudent);
      } catch (error) {
          Alert.alert("Error submitting term data", error.message);
      }
      
      setIsTermSubmitting(false);
  };

  const availableGrades = [...new Set(allClasses.map(c => c.grade))].sort((a, b) => {
    if (!isNaN(a) && !isNaN(b)) return parseInt(a) - parseInt(b);
    return String(a).localeCompare(String(b));
  });

  const availableDivisions = allClasses.filter(c => c.grade === selectedGrade).map(c => c.div).sort();

  const filteredStudents = students.filter(s => 
    s.full_name.toLowerCase().includes(searchQuery.toLowerCase()) || 
    (s.admission_number && s.admission_number.toLowerCase().includes(searchQuery.toLowerCase()))
  );

  const applicableTerms = selectedTrackerStudent 
        ? academicTerms.filter(t => t.applicable_classes.includes(selectedTrackerStudent.class_id))
        : [];

  // --- RENDER HELPERS ---
  
  // Group Academic Records by Subject
  const getGroupedAcademics = () => {
    const groups = {};
    academicRecords.forEach(record => {
      let subject = record.subject_name;
      if (!subject) {
        if (record.title && record.title.includes('-')) {
          subject = record.title.split('-')[0].trim();
        } else {
          subject = 'General / STEM';
        }
      }
      if (!groups[subject]) groups[subject] = [];
      groups[subject].push(record);
    });
    return groups;
  };

  if (isLoading) {
      return (
          <View style={[styles.container, { justifyContent: 'center', alignItems: 'center' }]}>
              <ActivityIndicator size="large" color={theme.primary} />
              <Text style={{color: theme.onSurfaceVariant, marginTop: 12}}>Loading School Directory...</Text>
          </View>
      );
  }

  const renderStudentItem = ({ item, index }) => (
    <Animated.View entering={FadeInUp.delay(index * 50)} style={styles.studentCard}>
      <TouchableOpacity 
        style={styles.studentCardInner}
        onPress={() => openTracker(item)}
      >
        <View style={styles.studentAvatar}>
          <Text style={styles.studentAvatarText}>{item.full_name.charAt(0)}</Text>
        </View>
        <View style={{ flex: 1 }}>
          <Text style={styles.studentName}>{item.full_name}</Text>
          <Text style={styles.studentMeta}>Class {selectedGrade}{selectedDivision} • Roll {item.roll_number}</Text>
        </View>
        <Feather name="chevron-right" size={20} color={theme.onSurfaceVariant} />
      </TouchableOpacity>
    </Animated.View>
  );

  return (
    <View style={[styles.container, { paddingTop: Math.max(insets.top, 16) + 70 }]}>
      {/* HEADER ACTION BAR */}
      <View style={styles.header}>
        <View>
          <Text style={styles.headerTitle}>Classes Directory</Text>
          <Text style={styles.headerSubtitle}>Locate students to evaluate academics and logs.</Text>
        </View>
        
        <View style={styles.searchRow}>
          <View style={styles.searchInputWrap}>
            <Feather name="search" size={16} color={theme.onSurfaceVariant} style={{ marginLeft: 12 }} />
            <TextInput 
              style={styles.searchInput}
              placeholder="Search student or ADM No..."
              placeholderTextColor={theme.onSurfaceVariant}
              value={searchQuery}
              onChangeText={setSearchQuery}
            />
          </View>
          
          {selectedGrade && selectedDivision && (
            <TouchableOpacity 
              style={styles.announceBtn}
              onPress={() => {
                const targetClass = allClasses.find(c => c.grade === selectedGrade && c.div === selectedDivision);
                if (targetClass) {
                  setNotificationTarget({ class_id: targetClass.id, context_name: `Class ${selectedGrade}${selectedDivision}` });
                  setIsNotificationModalOpen(true);
                }
              }}
            >
              <Feather name="bell" size={16} color="#fff" />
            </TouchableOpacity>
          )}
        </View>
      </View>

      {/* FILTER CONTROLS */}
      <View style={styles.filterContainer}>
        <Text style={styles.filterLabel}>SELECT GRADE</Text>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.filterScroll}>
          {availableGrades.map(grade => (
            <TouchableOpacity 
              key={grade}
              style={[styles.filterPill, selectedGrade === grade && styles.filterPillActive]}
              onPress={() => {
                setSelectedGrade(grade);
                const divsForNewGrade = allClasses.filter(c => c.grade === grade).map(c => c.div);
                if (divsForNewGrade.length > 0) setSelectedDivision(divsForNewGrade[0]);
              }}
            >
              <Text style={[styles.filterPillText, selectedGrade === grade && styles.filterPillTextActive]}>Grade {grade}</Text>
            </TouchableOpacity>
          ))}
        </ScrollView>

        {availableDivisions.length > 0 && (
          <>
            <Text style={[styles.filterLabel, { marginTop: 16 }]}>SELECT DIVISION</Text>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.filterScroll}>
              {availableDivisions.map(div => (
                <TouchableOpacity 
                  key={div}
                  style={[styles.filterPill, selectedDivision === div && styles.filterPillActiveBlue]}
                  onPress={() => setSelectedDivision(div)}
                >
                  <Text style={[styles.filterPillText, selectedDivision === div && styles.filterPillTextActive]}>Div {div}</Text>
                </TouchableOpacity>
              ))}
            </ScrollView>
          </>
        )}
      </View>

      {/* STUDENT LIST */}
      <FlatList 
        data={filteredStudents}
        keyExtractor={item => item.id}
        renderItem={renderStudentItem}
        contentContainerStyle={styles.listContent}
        ListEmptyComponent={
          isStudentsLoading ? (
            <ActivityIndicator size="large" color={theme.primary} style={{ marginTop: 40 }} />
          ) : (
            <Text style={{ textAlign: 'center', color: theme.onSurfaceVariant, marginTop: 40 }}>No students found.</Text>
          )
        }
      />

      {/* 360 TRACKER MODAL */}
      <Modal visible={!!selectedTrackerStudent} animationType="slide" presentationStyle="formSheet">
        {selectedTrackerStudent && (
          <View style={styles.modalContainer}>
            
            {/* Profile Header */}
            <View style={styles.trackerHeader}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 16 }}>
                <View style={[styles.studentAvatar, { width: 50, height: 50, borderRadius: 25 }]}>
                  <Text style={[styles.studentAvatarText, { fontSize: 20 }]}>{selectedTrackerStudent.full_name.charAt(0)}</Text>
                </View>
                <View>
                  <Text style={{ fontSize: 18, color: '#fff', fontWeight: '500' }}>{selectedTrackerStudent.full_name}</Text>
                  <Text style={{ fontSize: 12, color: theme.onSurfaceVariant, fontFamily: 'Courier', marginTop: 2 }}>
                    Class {selectedGrade}{selectedDivision} | Roll: {selectedTrackerStudent.roll_number}
                  </Text>
                </View>
              </View>
              <View style={{ flexDirection: 'row', gap: 12 }}>
                <TouchableOpacity 
                  style={styles.trackerIconBtn}
                  onPress={() => {
                    setNotificationTarget({ class_id: selectedTrackerStudent.class_id, student_id: selectedTrackerStudent.id, context_name: `${selectedTrackerStudent.full_name} (${selectedGrade}${selectedDivision})` });
                    setIsNotificationModalOpen(true);
                  }}
                >
                  <Feather name="bell" size={16} color={theme.onSurfaceVariant} />
                </TouchableOpacity>
                <TouchableOpacity style={styles.trackerIconBtn} onPress={() => setSelectedTrackerStudent(null)}>
                  <Feather name="x" size={16} color={theme.onSurfaceVariant} />
                </TouchableOpacity>
              </View>
            </View>

            {/* Tab Navigation */}
            <View style={styles.tabBar}>
              <ScrollView horizontal showsHorizontalScrollIndicator={false}>
                <TouchableOpacity style={[styles.tabBtn, activeTab === 'academic' && styles.tabBtnActive]} onPress={() => setActiveTab('academic')}>
                  <Feather name="bar-chart-2" size={14} color={activeTab === 'academic' ? theme.blue : theme.onSurfaceVariant} />
                  <Text style={[styles.tabBtnText, activeTab === 'academic' && { color: theme.blue }]}>Academics</Text>
                </TouchableOpacity>
                <TouchableOpacity style={[styles.tabBtn, activeTab === 'term' && styles.tabBtnActive]} onPress={() => setActiveTab('term')}>
                  <Feather name="award" size={14} color={activeTab === 'term' ? theme.indigo : theme.onSurfaceVariant} />
                  <Text style={[styles.tabBtnText, activeTab === 'term' && { color: theme.indigo }]}>Term Eval</Text>
                </TouchableOpacity>
                <TouchableOpacity style={[styles.tabBtn, activeTab === 'behavior' && styles.tabBtnActive]} onPress={() => setActiveTab('behavior')}>
                  <Feather name="alert-circle" size={14} color={activeTab === 'behavior' ? theme.amber : theme.onSurfaceVariant} />
                  <Text style={[styles.tabBtnText, activeTab === 'behavior' && { color: theme.amber }]}>Behavior</Text>
                </TouchableOpacity>
                <TouchableOpacity style={[styles.tabBtn, activeTab === 'guardian' && styles.tabBtnActive]} onPress={() => setActiveTab('guardian')}>
                  <Feather name="users" size={14} color={activeTab === 'guardian' ? theme.emerald : theme.onSurfaceVariant} />
                  <Text style={[styles.tabBtnText, activeTab === 'guardian' && { color: theme.emerald }]}>Guardian</Text>
                </TouchableOpacity>
              </ScrollView>
            </View>

            {/* Tab Content */}
            <ScrollView style={{ flex: 1 }} contentContainerStyle={{ padding: 20 }}>
              {isDataLoading ? (
                <ActivityIndicator size="large" color={theme.primary} style={{ marginTop: 40 }} />
              ) : (
                <>
                  {/* TAB 1: ACADEMICS */}
                  {activeTab === 'academic' && (
                    <View style={styles.tabContentBlock}>
                      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16 }}>
                        <Text style={styles.sectionTitle}>ASSESSMENT RECORDS</Text>
                        {isAuthorized && (
                          <TouchableOpacity style={styles.quickEntryBtn} onPress={() => setIsAddingAcademic(!isAddingAcademic)}>
                            <Feather name={isAddingAcademic ? "x" : "plus"} size={14} color={theme.blue} />
                            <Text style={{ color: theme.blue, fontSize: 12, fontWeight: '600' }}>{isAddingAcademic ? 'Cancel' : 'Quick Entry'}</Text>
                          </TouchableOpacity>
                        )}
                      </View>

                      {!isAuthorized && (
                        <View style={styles.unauthorizedAlert}>
                          <Feather name="alert-circle" size={16} color={theme.error} />
                          <Text style={{ color: theme.error, fontSize: 12, flex: 1, lineHeight: 18 }}>
                            Access Restricted. You are not mapped as a subject or class teacher for this division. Academic entry is disabled.
                          </Text>
                        </View>
                      )}

                      {/* Add Form */}
                      {isAddingAcademic && isAuthorized && (
                        <View style={styles.formCard}>
                          <Text style={styles.formLabel}>ASSESSMENT TYPE</Text>
                          <CustomDropdown
                            label="Select Assessment Type"
                            options={['Class Test', 'Assignment', 'Lab Activity', 'Project', 'Custom Entry'].map(opt => ({ label: opt, value: opt }))}
                            selectedValue={academicForm.isCustomType ? 'Custom Entry' : academicForm.assessment_type}
                            onValueChange={(val) => {
                               if (val === 'Custom Entry') {
                                   setAcademicForm({...academicForm, isCustomType: true, assessment_type: ''});
                               } else {
                                   setAcademicForm({...academicForm, isCustomType: false, assessment_type: val});
                               }
                            }}
                            placeholder="Choose Assessment Type..."
                          />
                          {academicForm.isCustomType && (
                            <TextInput 
                              style={[styles.inputField, { marginTop: 12 }]} 
                              placeholder="Type custom assessment name..." 
                              placeholderTextColor="#555"
                              value={academicForm.assessment_type} 
                              onChangeText={(val) => setAcademicForm({...academicForm, assessment_type: val})} 
                            />
                          )}
                          
                          <Text style={styles.formLabel}>TITLE / TOPIC NAME</Text>
                          <TextInput 
                            style={styles.inputField} 
                            placeholder="e.g. Thermodynamics Quiz" 
                            placeholderTextColor="#555"
                            value={academicForm.title} 
                            onChangeText={(val) => setAcademicForm({...academicForm, title: val})} 
                          />
                          
                          <View style={{ flexDirection: 'row', gap: 12 }}>
                            <View style={{ flex: 1 }}>
                              <Text style={styles.formLabel}>OBTAINED</Text>
                              <TextInput style={styles.inputField} keyboardType="numeric" value={academicForm.score_obtained} onChangeText={(val) => setAcademicForm({...academicForm, score_obtained: val})} />
                            </View>
                            <View style={{ flex: 1 }}>
                              <Text style={styles.formLabel}>TOTAL</Text>
                              <TextInput style={styles.inputField} keyboardType="numeric" value={academicForm.total_score} onChangeText={(val) => setAcademicForm({...academicForm, total_score: val})} />
                            </View>
                          </View>
                          
                          <Text style={styles.formLabel}>REMARKS (OPTIONAL)</Text>
                          <TextInput 
                            style={styles.inputField} 
                            value={academicForm.remarks} 
                            onChangeText={(val) => setAcademicForm({...academicForm, remarks: val})} 
                          />

                          <TouchableOpacity 
                            style={[styles.submitBtn, { backgroundColor: theme.blue, marginTop: 8 }]} 
                            disabled={isAcademicSubmitting} 
                            onPress={handleAddAcademicRecord}
                          >
                            <Text style={styles.submitBtnText}>Save Record</Text>
                          </TouchableOpacity>
                        </View>
                      )}

                      {/* Records List */}
                      {academicRecords.length === 0 ? (
                        <Text style={{ color: theme.onSurfaceVariant, fontSize: 13, textAlign: 'center', marginTop: 20 }}>No academic entries logged yet.</Text>
                      ) : (
                        Object.entries(getGroupedAcademics()).map(([subject, records]) => (
                          <View key={subject} style={{ marginBottom: 24 }}>
                            <Text style={[styles.sectionTitle, { marginBottom: 12, color: theme.indigo, fontSize: 13, textTransform: 'uppercase' }]}>{subject}</Text>
                            {records.map(record => {
                              const percentage = (parseFloat(record.score_obtained) / parseFloat(record.total_score)) * 100;
                              let color = theme.emerald;
                              if (percentage < 40) color = theme.error;
                              else if (percentage < 75) color = theme.amber;

                              return (
                                <View key={record.id} style={styles.recordCard}>
                                  <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
                                    <View style={{ flex: 1 }}>
                                      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                                        <View style={styles.badge}><Text style={styles.badgeText}>{record.assessment_type}</Text></View>
                                        {String(record.teacher_id) === String(currentUser.id) && (
                                          <TouchableOpacity onPress={() => handleDeleteAcademicRecord(record.id)}>
                                            <Feather name="trash-2" size={12} color={theme.error} />
                                          </TouchableOpacity>
                                        )}
                                      </View>
                                      <Text style={styles.recordTitle}>{record.title}</Text>
                                    </View>
                                    <View style={{ alignItems: 'flex-end' }}>
                                      <Text style={[styles.recordScore, { color }]}><Text style={{fontSize: 20, fontWeight: '700'}}>{record.score_obtained}</Text>/{record.total_score}</Text>
                                      <Text style={{ fontSize: 9, color: theme.onSurfaceVariant, fontFamily: 'Courier' }}>{new Date(record.created_at).toLocaleDateString()}</Text>
                                    </View>
                                  </View>
                                  {record.remarks ? (
                                    <View style={styles.recordRemarks}><Text style={{ color: theme.onSurfaceVariant, fontSize: 11, fontStyle: 'italic' }}>"{record.remarks}"</Text></View>
                                  ) : null}
                                  <Text style={{ fontSize: 9, color: theme.onSurfaceVariant, marginTop: 8 }}>Evaluated by: {record.teachers?.full_name}</Text>
                                </View>
                              );
                            })}
                          </View>
                        ))
                      )}
                    </View>
                  )}

                  {/* TAB 2: TERM EVALUATION */}
                  {activeTab === 'term' && (
                    <View style={styles.tabContentBlock}>
                      <View style={[styles.termMatrixCard, { borderColor: 'rgba(99, 102, 241, 0.3)' }]}>
                        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 16 }}>
                          <Feather name="layers" size={16} color={theme.indigo} />
                          <Text style={{ color: theme.onSurfaceVariant, fontSize: 11, fontWeight: 'bold', letterSpacing: 1, textTransform: 'uppercase' }}>HM Term Evaluation Matrix</Text>
                        </View>

                        {!isAuthorized ? (
                          <View style={{ alignItems: 'center', paddingVertical: 32 }}>
                            <Feather name="alert-circle" size={32} color={theme.error} style={{ marginBottom: 12 }} />
                            <Text style={{ color: theme.error, fontSize: 12, textAlign: 'center', maxWidth: 250, lineHeight: 18 }}>
                              Access Denied. You must be aligned to this class by the Head Master to submit term evaluations.
                            </Text>
                          </View>
                        ) : applicableTerms.length === 0 ? (
                          <View style={{ alignItems: 'center', paddingVertical: 32 }}>
                            <Feather name="award" size={32} color={theme.onSurfaceVariant} style={{ marginBottom: 12 }} />
                            <Text style={{ color: theme.onSurfaceVariant, fontSize: 12, textAlign: 'center', fontStyle: 'italic', maxWidth: 250 }}>
                              No academic terms are currently routed to this class by the Head Master.
                            </Text>
                          </View>
                        ) : (
                          <View style={{ gap: 16 }}>
                            <View style={{ backgroundColor: 'rgba(255,255,255,0.02)', padding: 16, borderRadius: 12, borderWidth: 1, borderColor: '#222', gap: 16 }}>
                              <View>
                                <Text style={styles.formLabel}>SELECT ACTIVE TERM</Text>
                                <CustomDropdown
                                  label="SELECT ACTIVE TERM"
                                  options={applicableTerms.map(t => ({ label: t.term_name, value: t.id }))}
                                  selectedValue={selectedTermId}
                                  onValueChange={(val) => {
                                    if (val) {
                                      setSelectedTermId(val);
                                      setTermEvalForm(prev => ({ ...prev, fields: {} }));
                                    }
                                  }}
                                  placeholder="Choose Term..."
                                />
                              </View>

                              <View>
                                <Text style={styles.formLabel}>YOUR DOMAIN SUBJECT</Text>
                                {teacherDomainSubjects.length > 1 ? (
                                  <CustomDropdown
                                    label="YOUR DOMAIN SUBJECT"
                                    options={teacherDomainSubjects.map(sub => ({ label: sub, value: sub }))}
                                    selectedValue={termEvalForm.subject}
                                    onValueChange={(val) => {
                                      setTeacherDomainSubject(val);
                                      setTermEvalForm(prev => ({ ...prev, subject: val }));
                                    }}
                                    placeholder="Choose Subject..."
                                  />
                                ) : (
                                  <View style={{ backgroundColor: '#050505', borderWidth: 1, borderColor: 'rgba(99, 102, 241, 0.5)', borderRadius: 8, padding: 12 }}>
                                    <Text style={{ color: theme.onSurface, fontSize: 13, fontFamily: 'Courier' }}>{termEvalForm.subject || 'Fetching context...'}</Text>
                                  </View>
                                )}
                              </View>
                            </View>

                            {selectedTermId && (() => {
                              const selectedTerm = academicTerms.find(t => String(t.id) === String(selectedTermId));
                              const currentSubject = termEvalForm.subject ? termEvalForm.subject.trim() : '';
                              const isSubjectExempt = selectedTerm?.exempt_subjects?.includes(currentSubject);

                              if (isSubjectExempt) {
                                return (
                                  <View style={{ backgroundColor: 'rgba(244,63,94,0.05)', padding: 24, borderRadius: 16, borderWidth: 1, borderColor: 'rgba(244,63,94,0.2)', alignItems: 'center', marginTop: 16 }}>
                                    <MaterialIcons name="do-not-disturb-alt" size={40} color={theme.error} style={{ marginBottom: 12 }} />
                                    <Text style={{ color: theme.error, fontSize: 16, fontWeight: 'bold', marginBottom: 6 }}>Subject Exempted</Text>
                                    <Text style={{ color: theme.onSurfaceVariant, fontSize: 13, textAlign: 'center', lineHeight: 20 }}>
                                      The HeadMaster has configured this academic term to not require entry records for <Text style={{ color: '#fff', fontWeight: 'bold' }}>{termEvalForm.subject}</Text>.
                                    </Text>
                                  </View>
                                );
                              }

                              return (
                                <View>
                                  <Text style={[styles.formLabel, { color: theme.indigo, marginBottom: 12 }]}>REQUIRED EVALUATION FIELDS</Text>
                                  {selectedTerm?.evaluation_fields.map((field, idx) => {
                                    const isEditing = !!termEvalForm.fields[idx]?.recordId;
                                    return (
                                      <View key={idx} style={styles.termFieldRow}>
                                        {isEditing && <View style={styles.termFieldActiveLine} />}
                                        <View style={{ flex: 1, marginRight: 12 }}>
                                        <Text style={{ color: theme.onSurface, fontSize: 13, fontWeight: '500' }}>{field.name}</Text>
                                        {isEditing && <View style={styles.savedBadge}><Text style={styles.savedBadgeText}>SAVED RECORD</Text></View>}
                                      </View>
                                      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                                        <TextInput 
                                          style={styles.termInput}
                                          keyboardType="numeric"
                                          placeholder="Obtained"
                                          placeholderTextColor="#555"
                                          value={termEvalForm.fields[idx]?.obtained || ''}
                                          onChangeText={(val) => setTermEvalForm(prev => ({...prev, fields: {...prev.fields, [idx]: {...prev.fields[idx], obtained: val}}}))}
                                        />
                                        <Text style={{ color: '#555' }}>/</Text>
                                        <TextInput 
                                          style={[styles.termInput, { color: theme.onSurfaceVariant }]}
                                          keyboardType="numeric"
                                          placeholder="Max"
                                          placeholderTextColor="#555"
                                          value={termEvalForm.fields[idx]?.max || ''}
                                          onChangeText={(val) => setTermEvalForm(prev => ({...prev, fields: {...prev.fields, [idx]: {...prev.fields[idx], max: val}}}))}
                                        />
                                      </View>
                                    </View>
                                    );
                                  })}

                                <TouchableOpacity 
                                  style={[styles.submitBtn, { backgroundColor: theme.indigo, marginTop: 24 }]} 
                                  disabled={isTermSubmitting}
                                  onPress={handleTermSubmit}
                                >
                                  {isTermSubmitting ? <ActivityIndicator size="small" color="#fff" /> : <Text style={styles.submitBtnText}>Submit Term Evaluation</Text>}
                                </TouchableOpacity>
                              </View>
                            );
                          })()}
                          </View>
                        )}
                      </View>
                    </View>
                  )}

                  {/* TAB 3: BEHAVIOR */}
                  {activeTab === 'behavior' && (
                    <View style={styles.tabContentBlock}>
                      <View style={[styles.formCard, { borderColor: 'rgba(245, 158, 11, 0.2)' }]}>
                        <Text style={styles.formLabel}>LOG BEHAVIOR OR INCIDENT</Text>
                        
                        <View style={{ flexDirection: 'row', gap: 12 }}>
                          <View style={{ flex: 1 }}>
                            <Text style={[styles.formLabel, { marginTop: 12 }]}>CATEGORY</Text>
                            <TextInput 
                              style={styles.inputField} 
                              value={remarkForm.category} 
                              onChangeText={(val) => setRemarkForm({...remarkForm, category: val})} 
                            />
                          </View>
                          <View style={{ flex: 1 }}>
                            <Text style={[styles.formLabel, { marginTop: 12 }]}>SENTIMENT (Positive/Neutral/Negative)</Text>
                            <TextInput 
                              style={styles.inputField} 
                              value={remarkForm.sentiment} 
                              onChangeText={(val) => setRemarkForm({...remarkForm, sentiment: val})} 
                            />
                          </View>
                        </View>

                        <Text style={[styles.formLabel, { marginTop: 12 }]}>OBSERVATION DETAILS</Text>
                        <TextInput 
                          style={[styles.inputField, { height: 80, textAlignVertical: 'top' }]} 
                          multiline
                          placeholder="Describe observation..."
                          placeholderTextColor="#555"
                          value={remarkForm.remark_text} 
                          onChangeText={(val) => setRemarkForm({...remarkForm, remark_text: val})} 
                        />
                        
                        <TouchableOpacity 
                          style={[styles.submitBtn, { backgroundColor: theme.amber, marginTop: 16 }]} 
                          disabled={isRemarkSubmitting}
                          onPress={handleAddRemark}
                        >
                          <Text style={[styles.submitBtnText, { color: '#000' }]}>Log Observation</Text>
                        </TouchableOpacity>
                      </View>

                      <Text style={[styles.sectionTitle, { marginTop: 24 }]}>HISTORICAL TIMELINE</Text>
                      {trackerRemarks.length === 0 ? (
                        <Text style={{ textAlign: 'center', color: theme.onSurfaceVariant, fontSize: 13, marginTop: 20 }}>No behavioral observations logged.</Text>
                      ) : (
                        <View style={{ paddingLeft: 10, marginTop: 16, borderLeftWidth: 1, borderLeftColor: '#333' }}>
                          {trackerRemarks.map(remark => {
                            let dotColor = theme.onSurfaceVariant;
                            if (remark.sentiment === 'Positive') dotColor = theme.emerald;
                            else if (remark.sentiment === 'Negative') dotColor = theme.error;

                            return (
                              <View key={remark.id} style={{ position: 'relative', marginBottom: 20 }}>
                                <View style={{ position: 'absolute', left: -14, top: 4, width: 8, height: 8, borderRadius: 4, backgroundColor: dotColor }} />
                                <View style={{ backgroundColor: '#1a1a1a', padding: 12, borderRadius: 12, borderWidth: 1, borderColor: '#222' }}>
                                  <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginBottom: 4 }}>
                                    <Text style={{ fontSize: 10, color: theme.onSurfaceVariant, fontWeight: '700', textTransform: 'uppercase' }}>{remark.category}</Text>
                                    <Text style={{ fontSize: 10, color: theme.onSurfaceVariant, fontFamily: 'Courier' }}>{new Date(remark.created_at).toLocaleDateString()}</Text>
                                  </View>
                                  <Text style={{ color: '#fff', fontSize: 14, lineHeight: 20 }}>{remark.remark_text}</Text>
                                  <Text style={{ fontSize: 9, color: theme.onSurfaceVariant, marginTop: 8 }}>Logged by: {remark.teachers?.full_name}</Text>
                                </View>
                              </View>
                            );
                          })}
                        </View>
                      )}
                    </View>
                  )}

                  {/* TAB 4: GUARDIAN */}
                  {activeTab === 'guardian' && (
                    <View style={styles.tabContentBlock}>
                      {(!selectedTrackerStudent.parents || selectedTrackerStudent.parents.length === 0) && !selectedTrackerStudent.parent_name ? (
                        <Text style={{ textAlign: 'center', color: theme.onSurfaceVariant, marginTop: 20 }}>No guardian records found for this student.</Text>
                      ) : (
                        <View style={[styles.formCard, { borderColor: 'rgba(16, 185, 129, 0.2)' }]}>
                          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, marginBottom: 16 }}>
                            <View style={{ width: 44, height: 44, borderRadius: 22, backgroundColor: 'rgba(16, 185, 129, 0.1)', justifyContent: 'center', alignItems: 'center' }}>
                              <Feather name="user" size={20} color={theme.emerald} />
                            </View>
                            <View>
                              <Text style={{ fontSize: 16, color: '#fff', fontWeight: '500' }}>
                                {selectedTrackerStudent.parents && selectedTrackerStudent.parents.length > 0 
                                  ? selectedTrackerStudent.parents[0].parent_names 
                                  : selectedTrackerStudent.parent_name || 'Not Registered'}
                              </Text>
                              <Text style={{ fontSize: 12, color: theme.onSurfaceVariant }}>Primary Guardian</Text>
                            </View>
                          </View>
                          
                          <TouchableOpacity 
                            style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', backgroundColor: '#131313', padding: 12, borderRadius: 8, borderWidth: 1, borderColor: '#222' }}
                            onPress={() => {
                               const phone = selectedTrackerStudent.parents && selectedTrackerStudent.parents.length > 0 
                                 ? selectedTrackerStudent.parents[0].contact_number 
                                 : selectedTrackerStudent.parent_contact;
                               if(phone) Linking.openURL(`tel:${phone}`);
                            }}
                          >
                            <View>
                              <Text style={{ fontSize: 10, color: theme.onSurfaceVariant, fontWeight: '700', letterSpacing: 1 }}>PHONE NUMBER</Text>
                              <Text style={{ fontSize: 14, color: theme.emerald, marginTop: 2 }}>
                                {selectedTrackerStudent.parents && selectedTrackerStudent.parents.length > 0 
                                  ? selectedTrackerStudent.parents[0].contact_number 
                                  : selectedTrackerStudent.parent_contact || 'Unavailable'}
                              </Text>
                            </View>
                            <Feather name="phone-call" size={16} color={theme.emerald} />
                          </TouchableOpacity>

                          <View style={{ marginTop: 12, backgroundColor: '#131313', padding: 12, borderRadius: 8, borderWidth: 1, borderColor: '#222' }}>
                            <Text style={{ fontSize: 10, color: theme.onSurfaceVariant, fontWeight: '700', letterSpacing: 1 }}>EMAIL ADDRESS</Text>
                            <Text style={{ fontSize: 14, color: '#fff', marginTop: 2 }}>
                               {selectedTrackerStudent.parents && selectedTrackerStudent.parents.length > 0 
                                 ? selectedTrackerStudent.parents[0].email 
                                 : selectedTrackerStudent.parent_email || 'Not Provided'}
                            </Text>
                          </View>
                          
                          <Text style={{ color: theme.onSurfaceVariant, fontSize: 10, marginTop: 16, textAlign: 'center', fontStyle: 'italic' }}>
                            Emergency contact data is restricted to authorized faculty only. Log all communications in the behavior tracker if a parent call is made.
                          </Text>
                        </View>
                      )}
                    </View>
                  )}

                </>
              )}
            </ScrollView>
          </View>
        )}
      </Modal>

      {/* NOTIFICATION MODAL PLACEHOLDER */}
      <Modal visible={isNotificationModalOpen} transparent animationType="fade">
        <View style={styles.modalOverlay}>
           <View style={styles.modalContentSmall}>
              <Text style={styles.modalTitle}>Announce to {notificationTarget?.context_name}</Text>
              <Text style={styles.modalSubtitle}>Notification logic to be implemented here.</Text>
              <TouchableOpacity style={styles.submitBtn} onPress={() => setIsNotificationModalOpen(false)}>
                <Text style={styles.submitBtnText}>Close</Text>
              </TouchableOpacity>
           </View>
        </View>
      </Modal>

    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: theme.background
  },
  header: { padding: 20, paddingBottom: 10 },
  headerTitle: { fontSize: 24, fontWeight: '300', color: '#fff', marginBottom: 4 },
  headerSubtitle: { fontSize: 13, color: theme.onSurfaceVariant, marginBottom: 16 },
  
  searchRow: { flexDirection: 'row', gap: 10 },
  searchInputWrap: { flex: 1, flexDirection: 'row', alignItems: 'center', backgroundColor: '#1a1a1a', borderWidth: 1, borderColor: '#333', borderRadius: 12 },
  searchInput: { flex: 1, padding: 12, color: '#fff', fontSize: 14 },
  announceBtn: { width: 44, height: 44, backgroundColor: theme.indigo, borderRadius: 12, justifyContent: 'center', alignItems: 'center' },

  filterContainer: { backgroundColor: '#0a0a0a', padding: 16, marginHorizontal: 16, borderRadius: 16, borderWidth: 1, borderColor: '#222', marginBottom: 16 },
  filterLabel: { fontSize: 10, color: theme.onSurfaceVariant, fontWeight: '700', letterSpacing: 1, marginBottom: 8 },
  filterScroll: { flexDirection: 'row' },
  filterPill: { paddingHorizontal: 16, paddingVertical: 8, borderRadius: 8, backgroundColor: '#1a1a1a', borderWidth: 1, borderColor: '#222', marginRight: 8 },
  filterPillActive: { backgroundColor: '#fff', borderColor: '#fff' },
  filterPillActiveBlue: { backgroundColor: theme.blue, borderColor: theme.blue },
  filterPillText: { fontSize: 13, color: theme.onSurfaceVariant, fontWeight: '500' },
  filterPillTextActive: { color: '#000', fontWeight: 'bold' },

  listContent: { paddingHorizontal: 16, paddingBottom: 120 },
  studentCard: { marginBottom: 10 },
  studentCardInner: { flexDirection: 'row', alignItems: 'center', backgroundColor: '#1a1a1a', padding: 16, borderRadius: 16, borderWidth: 1, borderColor: '#222' },
  studentAvatar: { width: 40, height: 40, borderRadius: 20, backgroundColor: 'rgba(56, 189, 248, 0.1)', borderWidth: 1, borderColor: 'rgba(56, 189, 248, 0.3)', justifyContent: 'center', alignItems: 'center', marginRight: 12 },
  studentAvatarText: { color: theme.blue, fontWeight: 'bold', fontSize: 16 },
  studentName: { fontSize: 16, color: '#fff', fontWeight: '500', marginBottom: 2 },
  studentMeta: { fontSize: 12, color: theme.onSurfaceVariant, fontFamily: 'Courier' },

  modalContainer: { flex: 1, backgroundColor: '#0a0a0a' },
  trackerHeader: { padding: 24, paddingTop: 40, borderBottomWidth: 1, borderBottomColor: '#222', backgroundColor: '#111', flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start' },
  trackerIconBtn: { width: 36, height: 36, borderRadius: 18, backgroundColor: 'rgba(255,255,255,0.05)', justifyContent: 'center', alignItems: 'center' },
  
  tabBar: { flexDirection: 'row', borderBottomWidth: 1, borderBottomColor: '#222', backgroundColor: '#050505' },
  tabBtn: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingVertical: 16, paddingHorizontal: 20, borderBottomWidth: 2, borderBottomColor: 'transparent' },
  tabBtnActive: { borderBottomColor: theme.blue },
  tabBtnText: { fontSize: 13, fontWeight: '500', color: theme.onSurfaceVariant },
  
  tabContentBlock: { flex: 1, paddingBottom: 60 },
  sectionTitle: { fontSize: 11, fontWeight: '700', color: theme.onSurfaceVariant, letterSpacing: 1 },
  quickEntryBtn: { flexDirection: 'row', alignItems: 'center', gap: 4, backgroundColor: 'rgba(56, 189, 248, 0.1)', paddingHorizontal: 10, paddingVertical: 6, borderRadius: 6, borderWidth: 1, borderColor: 'rgba(56, 189, 248, 0.2)' },
  unauthorizedAlert: { flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: 'rgba(251, 113, 133, 0.1)', padding: 12, borderRadius: 12, borderWidth: 1, borderColor: 'rgba(251, 113, 133, 0.2)', marginBottom: 16 },
  
  formCard: { backgroundColor: '#050505', padding: 16, borderRadius: 12, borderWidth: 1, borderColor: 'rgba(56, 189, 248, 0.3)', marginBottom: 20 },
  formLabel: { fontSize: 10, color: theme.onSurfaceVariant, fontWeight: '700', letterSpacing: 1, marginBottom: 6, textTransform: 'uppercase' },
  inputField: { backgroundColor: '#131313', borderWidth: 1, borderColor: '#333', borderRadius: 8, padding: 12, color: '#fff', fontSize: 13, marginBottom: 12 },
  
  recordCard: { backgroundColor: 'rgba(255,255,255,0.02)', padding: 16, borderRadius: 12, borderWidth: 1, borderColor: '#222', marginBottom: 12 },
  badge: { backgroundColor: '#1a1a1a', paddingHorizontal: 6, paddingVertical: 2, borderRadius: 4, borderWidth: 1, borderColor: '#333' },
  badgeText: { fontSize: 9, fontWeight: '600', color: theme.onSurfaceVariant, textTransform: 'uppercase', letterSpacing: 1 },
  recordTitle: { fontSize: 14, fontWeight: '500', color: '#fff', marginTop: 8 },
  recordScore: { fontSize: 12, fontWeight: '500', fontFamily: 'Courier' },
  recordRemarks: { marginTop: 12, backgroundColor: '#050505', padding: 10, borderRadius: 6, borderWidth: 1, borderColor: '#222' },

  termMatrixCard: { backgroundColor: '#050505', padding: 16, borderRadius: 16, borderWidth: 1, shadowColor: theme.indigo, shadowOffset: { width: 0, height: 4 }, shadowOpacity: 0.1, shadowRadius: 10 },
  termFieldRow: { flexDirection: 'row', alignItems: 'center', backgroundColor: 'rgba(255,255,255,0.03)', padding: 12, borderRadius: 12, borderWidth: 1, borderColor: '#222', marginBottom: 8, position: 'relative' },
  termFieldActiveLine: { position: 'absolute', left: -1, top: -1, bottom: -1, width: 4, backgroundColor: theme.indigo, borderTopLeftRadius: 12, borderBottomLeftRadius: 12 },
  savedBadge: { alignSelf: 'flex-start', backgroundColor: 'rgba(99, 102, 241, 0.1)', borderWidth: 1, borderColor: 'rgba(99, 102, 241, 0.3)', paddingHorizontal: 6, paddingVertical: 2, borderRadius: 4, marginTop: 4 },
  savedBadgeText: { color: theme.indigo, fontSize: 8, fontWeight: '700', letterSpacing: 1 },
  termInput: { backgroundColor: '#000', borderWidth: 1, borderColor: '#333', borderRadius: 6, width: 60, textAlign: 'center', color: theme.indigo, fontSize: 12, paddingVertical: 6, fontFamily: 'Courier' },
  
  pickerWrapper: { backgroundColor: '#131313', borderWidth: 1, borderColor: '#333', borderRadius: 8, overflow: 'hidden' },
  picker: { color: '#fff', height: 50, width: '100%' },
  
  customDropdown: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', backgroundColor: '#131313', borderWidth: 1, borderColor: '#333', borderRadius: 8, paddingHorizontal: 12, height: 50 },
  customDropdownText: { color: '#fff', fontSize: 13 },
  dropdownModal: { width: '100%', backgroundColor: '#131313', padding: 24, borderRadius: 20, borderWidth: 1, borderColor: '#333', maxHeight: '80%' },
  dropdownItem: { paddingVertical: 16, borderBottomWidth: 1, borderBottomColor: '#222', flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  dropdownItemText: { color: '#fff', fontSize: 15 },
  
  modalOverlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.8)', justifyContent: 'center', alignItems: 'center', padding: 20 },
  modalContentSmall: { width: '100%', backgroundColor: '#131313', padding: 24, borderRadius: 20, borderWidth: 1, borderColor: '#333' },
  modalTitle: { fontSize: 18, fontWeight: 'bold', color: '#fff', marginBottom: 8 },
  modalSubtitle: { fontSize: 14, color: theme.onSurfaceVariant, marginBottom: 24 },
  submitBtn: { backgroundColor: theme.primary, paddingVertical: 14, borderRadius: 10, alignItems: 'center' },
  submitBtnText: { color: '#fff', fontSize: 14, fontWeight: 'bold', letterSpacing: 1 }
});
