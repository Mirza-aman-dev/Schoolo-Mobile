import React, { useState, useEffect, useRef } from 'react';
import { View, Text, StyleSheet, ScrollView, TouchableOpacity, Modal, TextInput, Alert, ActivityIndicator } from 'react-native';
import { MaterialIcons, Feather } from '@expo/vector-icons';
import { supabase } from '../../lib/supabase';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Animated, { FadeInUp, FadeIn } from 'react-native-reanimated';

const CustomDropdown = ({ selectedValue, onValueChange, items, placeholder }) => {
  const [modalVisible, setModalVisible] = React.useState(false);
  
  const selectedItem = items.find(i => i.value === selectedValue);
  const displayLabel = selectedItem ? selectedItem.label : placeholder;

  return (
    <>
      <TouchableOpacity 
        style={styles.dropdownBtn}
        onPress={() => setModalVisible(true)}
      >
        <Text style={{color: selectedItem ? '#fff' : '#888', fontSize: 14}}>{displayLabel}</Text>
        <MaterialIcons name="arrow-drop-down" size={24} color="#888" />
      </TouchableOpacity>

      <Modal visible={modalVisible} transparent animationType="fade">
        <View style={styles.dropdownModalOverlay}>
          <View style={styles.dropdownModalContent}>
            <View style={styles.dropdownHeader}>
               <Text style={styles.dropdownTitle}>{placeholder}</Text>
               <TouchableOpacity onPress={() => setModalVisible(false)}>
                 <Feather name="x" size={24} color="#fff" />
               </TouchableOpacity>
            </View>
            <ScrollView style={{maxHeight: 400}}>
               <TouchableOpacity 
                  style={styles.dropdownOption}
                  onPress={() => { onValueChange(""); setModalVisible(false); }}
               >
                  <Text style={{color: '#ffb4ab', fontSize: 16}}>Unassigned / None</Text>
               </TouchableOpacity>
               {items.map(item => (
                 <TouchableOpacity 
                    key={item.value} 
                    style={styles.dropdownOption}
                    onPress={() => { onValueChange(item.value); setModalVisible(false); }}
                 >
                    <Text style={{color: '#fff', fontSize: 16}}>{item.label}</Text>
                 </TouchableOpacity>
               ))}
            </ScrollView>
          </View>
        </View>
      </Modal>
    </>
  );
};

const theme = {
  background: '#131313',
  surface: '#1c1b1b',
  onSurface: '#e5e2e1',
  onSurfaceVariant: '#c7c4d8',
  primary: '#4f46e5',
  primaryContainer: '#4f46e5',
  secondary: '#4edea3',
  error: '#ffb4ab',
  blue: '#3b82f6',
  blueText: '#93c5fd'
};

const GROQ_API_KEY = (process.env.EXPO_PUBLIC_GROQ_API_KEY || '');
const GROQ_URL = "https://api.groq.com/openai/v1/chat/completions";

const DAYS_OF_WEEK = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

const parseGradeGroup = (className) => {
  if (!className) return 'Other Classes';
  const numMatch = className.match(/^(\d+)/);
  if (numMatch) return `Grade ${numMatch[1]}`;
  const alphaMatch = className.match(/^([A-Za-z]+)/);
  if (alphaMatch) return `${alphaMatch[1]} Level`;
  return 'Other Classes';
};

export default function ClassListScreen({ navigation }) {
  const [currentUser, setCurrentUser] = useState(null);
  const [classes, setClasses] = useState([]);
  const [teachers, setTeachers] = useState([]);
  const [classSubjects, setClassSubjects] = useState({});
  const [isLoading, setIsLoading] = useState(true);
  
  // Exply AI
  const [aiDossierText, setAiDossierText] = useState("");
  const typingTimerRef = useRef(null);

  // Modals
  const [isClassModalOpen, setIsClassModalOpen] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [classForm, setClassForm] = useState({
    class_name: '', class_teacher_id: '', start_time: '09:00', period_duration: '45', total_periods: '8', working_days: ['Mon', 'Tue', 'Wed', 'Thu', 'Fri']
  });

  const [selectedClass, setSelectedClass] = useState(null);
  const [subjectForm, setSubjectForm] = useState({ subject_name: '', subject_teacher_id: '' });
  const [isSubjectSubmitting, setIsSubjectSubmitting] = useState(false);
  const [isUpdatingTeacher, setIsUpdatingTeacher] = useState(false);

  useEffect(() => {
    loadUser();
    return () => {
        if (typingTimerRef.current) clearInterval(typingTimerRef.current);
    };
  }, []);

  const loadUser = async () => {
    try {
      const userStr = await AsyncStorage.getItem('currentUser');
      if (userStr) {
        const user = JSON.parse(userStr);
        setCurrentUser(user);
        fetchCoreData(user.school_id);
      }
    } catch (e) {
      console.log('Error loading user', e);
    }
  };

  const generateClassDiagnostic = async (dataMatrix) => {
    const systemInstructionText = `
You are 'Exply AI', an elite educational intelligence analytics engine.
Your purpose is to synthesize the school's structural class architecture into a holistic, highly impressive 3-4 sentence executive overview for the Head Master.
Focus areas: Total classes initialized, gaps in Class Teacher assignments, classes missing subject mapping, and overall architectural readiness.
Tone: Definitive, highly professional, analytical, objective, and deeply insightful. Highlight critical gaps if any.
Rules:
1. Address the Head Master.
2. Do NOT use markdown syntax (no bold text, no bullet points, no asterisks, no hashes). Output plain text only.
3. Keep the briefing highly impactful and strictly under 70 words.
    `;
    const userPrompt = `Current Local Time: ${new Date().toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit', hour12: true })}
Synthesize the live architectural metric envelope:
    ${JSON.stringify(dataMatrix, null, 2)}`;
    try {
      const res = await fetch(GROQ_URL, {
        method: "POST",
        headers: { "Content-Type": "application/json", "Authorization": `Bearer ${GROQ_API_KEY}` },
        body: JSON.stringify({ model: "llama-3.1-8b-instant", messages: [{ role: "system", content: systemInstructionText }, { role: "user", content: userPrompt }], temperature: 0.5, max_tokens: 200 })
      });
      if (!res.ok) throw new Error(`Exply AI Failure: ${res.status}`);
      const responseData = await res.json();
      return responseData?.choices?.[0]?.message?.content || "Ecosystem parameter tracing nominal. Architectural benchmarks tracking as anticipated.";
    } catch (error) {
      console.error("Exply AI Pipeline Error:", error);
      return `Holistic synthesis matrix offline. Telemetry confirms a baseline record of ${dataMatrix.totalClasses} initialized classes within the system.`;
    }
  };

  const triggerTypewriter = (text) => {
    if (typingTimerRef.current) clearInterval(typingTimerRef.current);
    let currentIndex = 0;
    setAiDossierText(""); 
    
    typingTimerRef.current = setInterval(() => {
        if (currentIndex <= text.length) {
            setAiDossierText(text.substring(0, currentIndex));
            currentIndex++;
        } else {
            clearInterval(typingTimerRef.current);
        }
    }, 15);
  };

  const fetchCoreData = async (school_id) => {
    setIsLoading(true);
    setAiDossierText("Exply AI is securely synthesizing architectural telemetry...");

    const { data: staff } = await supabase.from('teachers').select('*').eq('school_id', school_id);
    if (staff) setTeachers(staff);

    const { data: classData } = await supabase
      .from('classes')
      .select('*, teachers(full_name)')
      .eq('school_id', school_id)
      .order('class_name', { ascending: true });
    
    if (classData) {
      setClasses(classData);
      
      const { data: subjectData } = await supabase
        .from('class_subjects')
        .select('*, teachers(full_name)')
        .in('class_id', classData.map(c => c.id));
      
      let subjectsMap = {};
      if (subjectData) {
        subjectData.forEach(sub => {
          if (!subjectsMap[sub.class_id]) subjectsMap[sub.class_id] = [];
          subjectsMap[sub.class_id].push(sub);
        });
        setClassSubjects(subjectsMap);
      }

      const totalClasses = classData.length;
      const unassignedClassTeachers = classData.filter(c => !c.class_teacher_id).length;
      const classesWithoutSubjects = classData.filter(c => !subjectsMap[c.id] || subjectsMap[c.id].length === 0).length;

      const diagnosticInput = {
          totalClasses,
          classesLackingClassTeacher: unassignedClassTeachers,
          classesLackingSubjectMapping: classesWithoutSubjects,
          systemStatus: totalClasses === 0 ? "Initialization required" : (unassignedClassTeachers > 0 || classesWithoutSubjects > 0) ? "Incomplete architecture" : "Fully synchronized"
      };

      generateClassDiagnostic(diagnosticInput).then(aiBriefing => {
          triggerTypewriter(aiBriefing);
      });
    }
    setIsLoading(false);
  };

  const toggleDay = (day) => {
    setClassForm(prev => {
      const days = prev.working_days.includes(day) 
        ? prev.working_days.filter(d => d !== day) 
        : [...prev.working_days, day];
      return { ...prev, working_days: days };
    });
  };

  const handleCreateClass = async () => {
    if (!classForm.class_name || !classForm.start_time || !classForm.period_duration || !classForm.total_periods) {
        Alert.alert("Required", "Please fill all required fields.");
        return;
    }
    setIsSubmitting(true);
    const { data, error } = await supabase
      .from('classes')
      .insert([{
        school_id: currentUser.school_id,
        ...classForm,
        total_periods: parseInt(classForm.total_periods),
        period_duration: parseInt(classForm.period_duration)
      }])
      .select('*, teachers(full_name)');

    if (error) {
      Alert.alert("Error", error.message);
    } else {
      setClasses([...classes, data[0]]);
      setIsClassModalOpen(false);
      setClassForm({ class_name: '', class_teacher_id: '', start_time: '09:00', period_duration: '45', total_periods: '8', working_days: ['Mon', 'Tue', 'Wed', 'Thu', 'Fri'] });
      fetchCoreData(currentUser.school_id);
    }
    setIsSubmitting(false);
  };

  const handleUpdateClassTeacher = async (newTeacherId) => {
    setIsUpdatingTeacher(true);
    const { data, error } = await supabase
      .from('classes')
      .update({ class_teacher_id: newTeacherId || null })
      .eq('id', selectedClass.id)
      .select('*, teachers(full_name)')
      .single();

    if (error) {
      Alert.alert("Error", error.message);
    } else {
      setSelectedClass(data);
      setClasses(prev => prev.map(c => c.id === data.id ? data : c));
      fetchCoreData(currentUser.school_id);
    }
    setIsUpdatingTeacher(false);
  };

  const handleAddSubject = async () => {
    if(!subjectForm.subject_name || !subjectForm.subject_teacher_id){
        Alert.alert("Required", "Please select a subject name and teacher.");
        return;
    }
    setIsSubjectSubmitting(true);
    const { data, error } = await supabase
      .from('class_subjects')
      .insert([{
        class_id: selectedClass.id,
        subject_name: subjectForm.subject_name,
        subject_teacher_id: subjectForm.subject_teacher_id
      }])
      .select('*, teachers(full_name)');

    if (error) {
      Alert.alert("Error", error.message);
    } else {
      setClassSubjects(prev => ({
        ...prev,
        [selectedClass.id]: [...(prev[selectedClass.id] || []), data[0]]
      }));
      setSubjectForm({ subject_name: '', subject_teacher_id: '' });
      fetchCoreData(currentUser.school_id);
    }
    setIsSubjectSubmitting(false);
  };

  const handleDeleteSubject = async (subjectId) => {
    Alert.alert("Remove Subject", "Are you sure you want to remove this subject map?", [
        {text: "Cancel", style: "cancel"},
        {text: "Remove", style: "destructive", onPress: async () => {
            const { error } = await supabase.from('class_subjects').delete().eq('id', subjectId);
            if (!error) {
                setClassSubjects(prev => ({
                    ...prev,
                    [selectedClass.id]: prev[selectedClass.id].filter(s => s.id !== subjectId)
                }));
                fetchCoreData(currentUser.school_id);
            }
        }}
    ]);
  };

  const groupedClasses = classes.reduce((acc, cls) => {
    const grade = parseGradeGroup(cls.class_name);
    if (!acc[grade]) acc[grade] = [];
    acc[grade].push(cls);
    return acc;
  }, {});

  const sortedGrades = Object.keys(groupedClasses).sort((a, b) => {
    const numA = parseInt(a.replace('Grade ', ''));
    const numB = parseInt(b.replace('Grade ', ''));
    if (!isNaN(numA) && !isNaN(numB)) return numA - numB;
    return a.localeCompare(b);
  });

  const insets = useSafeAreaInsets();

  const unassignedTeachers = teachers.filter(t => !classes.some(c => c.class_teacher_id === t.id));
  const availableTeachersForEdit = teachers.filter(t => 
    !classes.some(c => c.class_teacher_id === t.id) || t.id === selectedClass?.class_teacher_id
  );

  return (
    <View style={styles.container}>
      <ScrollView contentContainerStyle={[styles.scrollContent, { paddingTop: Math.max(insets.top, 16) + 72 }]} showsVerticalScrollIndicator={false}>
        
        {/* Header */}
        <View style={styles.header}>
            <View>
                <Text style={styles.title}>Class & Subject Engine</Text>
                <Text style={styles.subtitle}>Architect the school's structural layout and timetable boundaries.</Text>
            </View>
            <TouchableOpacity style={styles.createBtn} onPress={() => setIsClassModalOpen(true)}>
                <MaterialIcons name="add" size={20} color="#fff" />
                <Text style={styles.createBtnText}>Create New Class</Text>
            </TouchableOpacity>
        </View>

        {/* AI Widget */}
        <View style={styles.aiWidget}>
            <View style={styles.aiHeader}>
                <MaterialIcons name="memory" size={16} color={theme.blue} />
                <Text style={styles.aiTitle}>Exply AI Architectural Review</Text>
            </View>
            <Text style={styles.aiText}>{aiDossierText}</Text>
        </View>

        {/* Classes List */}
        {isLoading ? (
            <ActivityIndicator size="large" color={theme.primary} style={{marginTop: 40}} />
        ) : sortedGrades.length === 0 ? (
            <View style={styles.emptyState}>
                <MaterialIcons name="architecture" size={48} color="#404040" />
                <Text style={styles.emptyStateTitle}>Structural Void</Text>
                <Text style={styles.emptyStateDesc}>No classes have been initialized in the system yet.</Text>
            </View>
        ) : (
            <View style={styles.classesList}>
                {sortedGrades.map(grade => (
                    <View key={grade} style={styles.gradeGroup}>
                        <View style={styles.gradeHeader}>
                            <Text style={styles.gradeTitle}>{grade.toUpperCase()}</Text>
                            <View style={styles.gradeLine} />
                        </View>
                        {groupedClasses[grade].map(cls => {
                            const isLackingTeacher = !cls.class_teacher_id;
                            const mappedSubjects = classSubjects[cls.id]?.length || 0;
                            return (
                                <Animated.View key={cls.id} entering={FadeInUp.duration(400)} style={[styles.classCard, isLackingTeacher && {borderLeftColor: theme.error, borderLeftWidth: 2}]}>
                                    <TouchableOpacity style={styles.classCardBody} onPress={() => navigation.navigate('ClassRegistry', { classId: cls.id, className: cls.class_name })}>
                                        <View style={styles.cardTopRow}>
                                            <Text style={styles.classNameText}>Class {cls.class_name}</Text>
                                            <View style={styles.teacherRow}>
                                                <MaterialIcons name={isLackingTeacher ? "warning" : "star"} size={14} color={isLackingTeacher ? theme.error : theme.secondary} />
                                                <Text style={[styles.teacherText, isLackingTeacher ? {color: theme.error, fontStyle: 'italic'} : {color: theme.onSurface}]}>
                                                    {isLackingTeacher ? 'Unassigned Action Required' : `Class Teacher: ${cls.teachers?.full_name}`}
                                                </Text>
                                            </View>
                                        </View>
                                        <View style={styles.cardStatsRow}>
                                            <View style={styles.statBox}>
                                                <Text style={styles.statLabel}>Timetable Base</Text>
                                                <Text style={styles.statValue}>{cls.start_time?.slice(0,5)} • {cls.total_periods} Periods</Text>
                                            </View>
                                            <View style={styles.statBox}>
                                                <Text style={styles.statLabel}>Mapped Subjects</Text>
                                                <Text style={[styles.statValue, {color: mappedSubjects === 0 ? theme.error : theme.secondary}]}>{mappedSubjects} Associated</Text>
                                            </View>
                                        </View>
                                    </TouchableOpacity>
                                    <TouchableOpacity style={styles.manageBtn} onPress={() => setSelectedClass(cls)}>
                                        <Text style={styles.manageBtnText}>Manage Settings</Text>
                                    </TouchableOpacity>
                                </Animated.View>
                            )
                        })}
                    </View>
                ))}
            </View>
        )}

      </ScrollView>

      {/* CREATE CLASS MODAL */}
      <Modal visible={isClassModalOpen} transparent animationType="slide">
        <View style={styles.modalOverlay}>
            <View style={styles.modalContent}>
                <View style={styles.modalHeader}>
                    <Text style={styles.modalTitle}>Initialize New Class</Text>
                    <TouchableOpacity onPress={() => setIsClassModalOpen(false)}>
                        <Feather name="x" size={24} color={theme.onSurfaceVariant} />
                    </TouchableOpacity>
                </View>
                <ScrollView contentContainerStyle={styles.modalBody}>
                    <View style={styles.inputGroup}>
                        <Text style={styles.inputLabel}>Class Designation</Text>
                        <TextInput 
                            style={styles.input} 
                            placeholder="e.g. 7B, 10A" 
                            placeholderTextColor="#666"
                            value={classForm.class_name}
                            onChangeText={(val) => setClassForm({...classForm, class_name: val})}
                        />
                    </View>
                    <View style={styles.inputGroup}>
                        <Text style={styles.inputLabel}>Class Teacher</Text>
                        <View style={styles.pickerContainer}>
                            <CustomDropdown 
                                selectedValue={classForm.class_teacher_id || ""}
                                onValueChange={(val) => setClassForm({...classForm, class_teacher_id: val})}
                                placeholder="Select provisioned faculty..."
                                items={unassignedTeachers.map(t => ({ label: t.full_name, value: t.id }))}
                            />
                        </View>
                    </View>
                    
                    <View style={styles.divider} />
                    <Text style={styles.sectionTitle}>Timetable Boundaries</Text>
                    
                    <View style={styles.row}>
                        <View style={[styles.inputGroup, {flex: 1}]}>
                            <Text style={styles.inputLabel}>Day Start Time</Text>
                            <TextInput style={styles.input} placeholder="09:00" placeholderTextColor="#666" value={classForm.start_time} onChangeText={(val) => setClassForm({...classForm, start_time: val})} />
                        </View>
                        <View style={[styles.inputGroup, {flex: 1}]}>
                            <Text style={styles.inputLabel}>Period Duration (Mins)</Text>
                            <TextInput style={styles.input} placeholder="45" placeholderTextColor="#666" keyboardType="numeric" value={classForm.period_duration} onChangeText={(val) => setClassForm({...classForm, period_duration: val})} />
                        </View>
                    </View>
                    <View style={styles.inputGroup}>
                        <Text style={styles.inputLabel}>Total Periods / Day</Text>
                        <TextInput style={styles.input} placeholder="8" placeholderTextColor="#666" keyboardType="numeric" value={classForm.total_periods} onChangeText={(val) => setClassForm({...classForm, total_periods: val})} />
                    </View>

                    <Text style={styles.inputLabel}>Active Working Days</Text>
                    <View style={styles.daysRow}>
                        {DAYS_OF_WEEK.map(day => (
                            <TouchableOpacity 
                                key={day} 
                                onPress={() => toggleDay(day)}
                                style={[styles.dayBtn, classForm.working_days.includes(day) ? styles.dayBtnActive : null]}
                            >
                                <Text style={[styles.dayBtnText, classForm.working_days.includes(day) ? styles.dayBtnTextActive : null]}>{day}</Text>
                            </TouchableOpacity>
                        ))}
                    </View>
                </ScrollView>
                <View style={styles.modalFooter}>
                    <TouchableOpacity onPress={() => setIsClassModalOpen(false)} style={{padding: 12}}><Text style={{color: '#999'}}>Cancel</Text></TouchableOpacity>
                    <TouchableOpacity onPress={handleCreateClass} disabled={isSubmitting} style={styles.submitBtn}>
                        <Text style={styles.submitBtnText}>{isSubmitting ? 'Processing...' : 'Compile Class Architecture'}</Text>
                    </TouchableOpacity>
                </View>
            </View>
        </View>
      </Modal>

      {/* MANAGE SETTINGS MODAL */}
      <Modal visible={!!selectedClass} transparent animationType="slide">
        <View style={styles.modalOverlay}>
            <View style={styles.modalContent}>
                <View style={styles.modalHeader}>
                    <View>
                        <Text style={styles.modalTitle}>Class {selectedClass?.class_name} Settings</Text>
                        <Text style={styles.modalSubtitle}>Manage class teacher and map specialized subjects.</Text>
                    </View>
                    <TouchableOpacity onPress={() => setSelectedClass(null)}>
                        <Feather name="x" size={24} color={theme.onSurfaceVariant} />
                    </TouchableOpacity>
                </View>
                <ScrollView contentContainerStyle={styles.modalBody}>
                    <View style={styles.settingsSection}>
                        <View style={{flexDirection: 'row', alignItems: 'center', gap: 6, marginBottom: 12}}>
                            <MaterialIcons name="star" size={14} color={theme.secondary} />
                            <Text style={styles.sectionTitleModal}>Primary Class Teacher</Text>
                        </View>
                        <View style={[styles.pickerContainer, {marginBottom: 16}]}>
                            <CustomDropdown 
                                selectedValue={selectedClass?.class_teacher_id || ""}
                                onValueChange={(val) => handleUpdateClassTeacher(val)}
                                placeholder="Unassigned (Requires Action)"
                                items={availableTeachersForEdit.map(t => ({ label: t.full_name, value: t.id }))}
                            />
                        </View>
                    </View>

                    <View style={styles.settingsSection}>
                        <Text style={styles.sectionTitleModal}>Map Subject to Class</Text>
                        <TextInput 
                            style={[styles.input, {marginBottom: 12}]} 
                            placeholder="Subject Name (e.g. Adv. Physics)" 
                            placeholderTextColor="#666"
                            value={subjectForm.subject_name}
                            onChangeText={(val) => setSubjectForm({...subjectForm, subject_name: val})}
                        />
                        <View style={[styles.pickerContainer, {marginBottom: 12}]}>
                            <CustomDropdown 
                                selectedValue={subjectForm.subject_teacher_id || ""}
                                onValueChange={(val) => setSubjectForm({...subjectForm, subject_teacher_id: val})}
                                placeholder="Select Subject Teacher..."
                                items={teachers.map(t => ({ label: `${t.full_name} (${t.subject || 'Gen'})`, value: t.id }))}
                            />
                        </View>
                        <TouchableOpacity style={styles.addSubjectBtn} onPress={handleAddSubject} disabled={isSubjectSubmitting}>
                            <Text style={styles.addSubjectBtnText}>{isSubjectSubmitting ? 'Mapping...' : '+ Add Subject'}</Text>
                        </TouchableOpacity>
                    </View>

                    <View style={[styles.settingsSection, {borderBottomWidth: 0}]}>
                        <Text style={styles.sectionTitleModal}>Current Subject Map</Text>
                        {(!classSubjects[selectedClass?.id] || classSubjects[selectedClass?.id].length === 0) ? (
                            <Text style={{color: '#666', fontStyle: 'italic', textAlign: 'center', marginTop: 16}}>No subjects mapped yet.</Text>
                        ) : (
                            classSubjects[selectedClass?.id].map(sub => (
                                <View key={sub.id} style={styles.subjectMapItem}>
                                    <View>
                                        <Text style={{color: '#fff', fontSize: 14, fontWeight: '500'}}>{sub.subject_name}</Text>
                                        <Text style={{color: theme.secondary, fontSize: 10, marginTop: 4, fontFamily: 'Courier'}}>{sub.teachers?.full_name}</Text>
                                    </View>
                                    <TouchableOpacity onPress={() => handleDeleteSubject(sub.id)} style={{padding: 8}}>
                                        <Feather name="trash-2" size={16} color={theme.error} />
                                    </TouchableOpacity>
                                </View>
                            ))
                        )}
                    </View>
                </ScrollView>
            </View>
        </View>
      </Modal>

    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: theme.background,
  },
  scrollContent: {
    padding: 16,
    paddingBottom: 100,
  },
  header: {
    marginTop: 16,
    marginBottom: 24,
    gap: 16
  },
  title: {
    fontSize: 28,
    fontWeight: '600',
    color: '#fff',
    marginBottom: 4,
  },
  subtitle: {
    fontSize: 14,
    color: theme.onSurfaceVariant,
  },
  createBtn: {
    backgroundColor: theme.primaryContainer,
    paddingVertical: 12,
    paddingHorizontal: 20,
    borderRadius: 30,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    shadowColor: theme.primaryContainer,
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.3,
    shadowRadius: 10,
    elevation: 5,
  },
  createBtnText: {
    color: '#fff',
    fontSize: 16,
    fontWeight: '600'
  },
  aiWidget: {
    backgroundColor: 'rgba(23, 23, 23, 0.4)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.08)',
    borderRadius: 16,
    padding: 20,
    marginBottom: 32,
  },
  aiHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginBottom: 12,
  },
  aiTitle: {
    color: theme.blue,
    fontSize: 16,
    fontWeight: '600',
  },
  aiText: {
    color: theme.onSurfaceVariant,
    fontSize: 14,
    lineHeight: 22,
  },
  gradeGroup: {
    marginBottom: 24,
  },
  gradeHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    marginBottom: 16,
  },
  gradeTitle: {
    color: '#918fa1',
    fontSize: 12,
    fontWeight: '600',
    letterSpacing: 1.5,
  },
  gradeLine: {
    flex: 1,
    height: 1,
    backgroundColor: 'rgba(255,255,255,0.1)',
  },
  classCard: {
    backgroundColor: 'rgba(23, 23, 23, 0.4)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.08)',
    borderRadius: 16,
    marginBottom: 16,
    overflow: 'hidden'
  },
  classCardBody: {
    padding: 20,
  },
  cardTopRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    marginBottom: 16,
  },
  classNameText: {
    color: '#fff',
    fontSize: 20,
    fontWeight: '600',
  },
  teacherRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  teacherText: {
    fontSize: 12,
    fontWeight: '500',
  },
  cardStatsRow: {
    flexDirection: 'row',
    gap: 16,
    backgroundColor: 'rgba(255,255,255,0.03)',
    borderRadius: 8,
    padding: 12,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.05)'
  },
  statBox: {
    flex: 1,
  },
  statLabel: {
    fontSize: 10,
    color: theme.onSurfaceVariant,
    textTransform: 'uppercase',
    letterSpacing: 0.5,
    marginBottom: 4,
  },
  statValue: {
    color: '#fff',
    fontSize: 12,
  },
  manageBtn: {
    paddingVertical: 12,
    borderTopWidth: 1,
    borderTopColor: 'rgba(255,255,255,0.1)',
    alignItems: 'center',
    backgroundColor: 'rgba(255,255,255,0.02)'
  },
  manageBtnText: {
    color: theme.onSurface,
    fontSize: 14,
  },
  emptyState: {
    alignItems: 'center',
    paddingVertical: 40,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.1)',
    borderStyle: 'dashed',
    borderRadius: 16,
  },
  emptyStateTitle: {
    color: '#fff',
    fontSize: 18,
    fontWeight: '600',
    marginTop: 16,
    marginBottom: 4,
  },
  emptyStateDesc: {
    color: theme.onSurfaceVariant,
    fontSize: 14,
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.8)',
    justifyContent: 'flex-end',
  },
  modalContent: {
    backgroundColor: '#0a0a0a',
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    maxHeight: '90%',
    borderTopWidth: 1,
    borderTopColor: 'rgba(255,255,255,0.1)'
  },
  modalHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    padding: 20,
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(255,255,255,0.1)'
  },
  modalTitle: {
    color: '#fff',
    fontSize: 18,
    fontWeight: '500',
  },
  modalSubtitle: {
    color: '#888',
    fontSize: 12,
    marginTop: 4,
  },
  modalBody: {
    padding: 20,
  },
  inputGroup: {
    marginBottom: 16,
  },
  inputLabel: {
    color: '#888',
    fontSize: 10,
    textTransform: 'uppercase',
    letterSpacing: 1,
    marginBottom: 8,
  },
  input: {
    backgroundColor: 'rgba(255,255,255,0.05)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.1)',
    borderRadius: 8,
    padding: 12,
    color: '#fff',
    fontSize: 14,
  },
  pickerContainer: {
    marginBottom: 20,
  },
  dropdownBtn: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    height: 50,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.1)',
    borderRadius: 8,
    paddingHorizontal: 16,
    backgroundColor: 'rgba(255,255,255,0.02)'
  },
  dropdownModalOverlay: {
    flex: 1,
    justifyContent: 'flex-end',
    backgroundColor: 'rgba(0,0,0,0.7)',
  },
  dropdownModalContent: {
    backgroundColor: '#1c1b1b',
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    padding: 20,
    paddingBottom: 40,
    maxHeight: '70%'
  },
  dropdownHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 20,
  },
  dropdownTitle: {
    color: '#fff',
    fontSize: 18,
    fontWeight: 'bold',
  },
  dropdownOption: {
    paddingVertical: 16,
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(255,255,255,0.05)',
  },
  divider: {
    height: 1,
    backgroundColor: 'rgba(255,255,255,0.1)',
    marginVertical: 16,
  },
  sectionTitle: {
    color: '#fff',
    fontSize: 14,
    fontWeight: '500',
    marginBottom: 16,
  },
  row: {
    flexDirection: 'row',
    gap: 12,
  },
  daysRow: {
    flexDirection: 'row',
    gap: 8,
    flexWrap: 'wrap',
  },
  dayBtn: {
    paddingVertical: 8,
    paddingHorizontal: 12,
    borderRadius: 6,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.1)',
    backgroundColor: 'rgba(255,255,255,0.05)',
  },
  dayBtnActive: {
    borderColor: 'rgba(16, 185, 129, 0.5)',
    backgroundColor: 'rgba(16, 185, 129, 0.2)',
  },
  dayBtnText: {
    color: '#888',
    fontSize: 12,
  },
  dayBtnTextActive: {
    color: theme.secondary,
  },
  modalFooter: {
    padding: 20,
    borderTopWidth: 1,
    borderTopColor: 'rgba(255,255,255,0.1)',
    flexDirection: 'row',
    justifyContent: 'flex-end',
    gap: 12,
  },
  submitBtn: {
    backgroundColor: '#fff',
    paddingVertical: 12,
    paddingHorizontal: 20,
    borderRadius: 8,
  },
  submitBtnText: {
    color: '#000',
    fontSize: 14,
    fontWeight: '500',
  },
  settingsSection: {
    marginBottom: 16,
    paddingBottom: 16,
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(255,255,255,0.1)'
  },
  sectionTitleModal: {
    color: '#888',
    fontSize: 10,
    textTransform: 'uppercase',
    letterSpacing: 1,
    marginBottom: 12,
  },
  addSubjectBtn: {
    backgroundColor: 'rgba(78, 222, 163, 0.1)',
    borderWidth: 1,
    borderColor: 'rgba(78, 222, 163, 0.3)',
    paddingVertical: 12,
    borderRadius: 8,
    alignItems: 'center',
  },
  addSubjectBtnText: {
    color: theme.secondary,
    fontSize: 14,
    fontWeight: '500',
  },
  subjectMapItem: {
    backgroundColor: 'rgba(255,255,255,0.05)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.1)',
    borderRadius: 12,
    padding: 12,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 8,
  }
});
