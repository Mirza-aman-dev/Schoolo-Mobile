import React, { useState, useEffect, useRef } from 'react';
import { View, Text, StyleSheet, ScrollView, TouchableOpacity, Modal, TextInput, ActivityIndicator, Alert, Image } from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { MaterialIcons, Feather } from '@expo/vector-icons';
import { supabase } from '../../lib/supabase';
import AsyncStorage from '@react-native-async-storage/async-storage';
import Animated, { FadeInUp, FadeIn, FadeOut } from 'react-native-reanimated';
import { BlurView } from 'expo-blur';

const theme = {
  background: '#131313',
  surface: '#1e1e1e',
  surfaceContainer: '#262626',
  primary: '#10b981',
  primaryContainer: '#022c22',
  secondary: '#8b5cf6',
  error: '#f43f5e',
  onSurface: '#e5e2e1',
  onSurfaceVariant: '#c7c4d8',
};

const GROQ_API_KEY = process.env.EXPO_PUBLIC_GROQ_API_KEY;
const GROQ_URL = process.env.EXPO_PUBLIC_GROQ_URL;

const generateSecurePassword = () => {
  const chars = "abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789!@#$";
  return Array.from({ length: 8 }, () => chars[Math.floor(Math.random() * chars.length)]).join('');
};

export default function TeachersTab() {
  const insets = useSafeAreaInsets();
  const [currentUser, setCurrentUser] = useState(null);
  
  const [teachers, setTeachers] = useState([]);
  const [classMap, setClassMap] = useState({});
  const [isLoading, setIsLoading] = useState(true);
  
  // Registration Modal State
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [formData, setFormData] = useState({ full_name: '', email: '', subject: '' });
  const [newCredentials, setNewCredentials] = useState(null);

  // 360 Faculty Dossier State
  const [selectedTeacher, setSelectedTeacher] = useState(null);
  const [teacherLeaves, setTeacherLeaves] = useState([]);
  const [teacherLessonPlans, setTeacherLessonPlans] = useState([]); 
  
  const [isDossierLoading, setIsDossierLoading] = useState(false);
  
  // Exply AI State
  const [aiDossierText, setAiDossierText] = useState("");
  const typewriterIntervalRef = useRef(null);
  const [isActionProcessing, setIsActionProcessing] = useState(false);
  
  const [searchQuery, setSearchQuery] = useState('');
  const [expandedPlanId, setExpandedPlanId] = useState(null);

  useEffect(() => {
    const init = async () => {
      const userStr = await AsyncStorage.getItem('currentUser');
      if (userStr) {
        const u = JSON.parse(userStr);
        setCurrentUser(u);
        fetchTeachersAndClasses(u.school_id);
      }
    };
    init();
    return () => {
        if (typewriterIntervalRef.current) clearInterval(typewriterIntervalRef.current);
    };
  }, []);

  const fetchTeachersAndClasses = async (schoolId) => {
    setIsLoading(true);
    const { data: teacherData, error: teacherError } = await supabase
      .from('teachers')
      .select('*')
      .eq('school_id', schoolId)
      .order('created_at', { ascending: false });

    const { data: classData } = await supabase
      .from('classes')
      .select('id, class_name, class_teacher_id')
      .eq('school_id', schoolId)
      .not('class_teacher_id', 'is', null);

    if (!teacherError && teacherData) {
      setTeachers(teacherData);
      const mapping = {};
      classData?.forEach(c => { mapping[c.class_teacher_id] = { id: c.id, name: c.class_name }; });
      setClassMap(mapping);
    }
    setIsLoading(false);
  };

  const triggerTypewriter = (text) => {
      if (typewriterIntervalRef.current) clearInterval(typewriterIntervalRef.current);
      let currentIndex = 0;
      setAiDossierText(""); 
      
      typewriterIntervalRef.current = setInterval(() => {
          if (currentIndex <= text.length) {
              setAiDossierText(text.substring(0, currentIndex));
              currentIndex++;
          } else {
              clearInterval(typewriterIntervalRef.current);
          }
      }, 15);
  };

  const closeDossier = () => {
      setSelectedTeacher(null);
      if (typewriterIntervalRef.current) clearInterval(typewriterIntervalRef.current);
  };

  const generateFacultyDiagnostic = async (teacherName, dataMatrix) => {
    const systemInstructionText = `
You are 'Exply AI', an elite educational intelligence analytics engine.
Your purpose is to synthesize a faculty member's operational data into a holistic, highly impressive 3-4 sentence executive overview for the Head Master.
Focus areas: Role responsibilities, lesson plan submission consistency/approval rates, attendance/leave tracking, and overall operational reliability. 
Tone: Definitive, highly professional, analytical, objective, and deeply insightful. Highlight strengths and percentages.
Rules:
1. Address the faculty member specifically by name (${teacherName}).
2. Do NOT use markdown syntax (no bold text, no bullet points, no asterisks, no hashes). Output plain text only.
3. Keep the briefing highly impactful and strictly under 70 words.
    `;
    const userPrompt = `Current Local Time: ${new Date().toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit', hour12: true })}
Synthesize the live metric envelope for faculty ${teacherName}:
    ${JSON.stringify(dataMatrix, null, 2)}`;
    try {
      const res = await fetch(GROQ_URL, {
        method: "POST",
        headers: { "Content-Type": "application/json", "Authorization": `Bearer ${GROQ_API_KEY}` },
        body: JSON.stringify({ model: "llama-3.1-8b-instant", messages: [{ role: "system", content: systemInstructionText }, { role: "user", content: userPrompt }], temperature: 0.5, max_tokens: 200 })
      });
      if (!res.ok) throw new Error(`Exply AI Failure: ${res.status}`);
      const responseData = await res.json();
      return responseData?.choices?.[0]?.message?.content || "Ecosystem parameter tracing nominal. Faculty benchmarks tracking as anticipated.";
    } catch (error) {
      return `Holistic synthesis matrix offline. Telemetry confirms a baseline record of ${dataMatrix.totalLessonPlansSubmitted} lesson plans and ${dataMatrix.totalLeaveRequests} leave requests.`;
    }
  };

  const openTeacherDossier = async (teacher) => {
    setSelectedTeacher(teacher);
    setIsDossierLoading(true);
    setAiDossierText("Exply AI is securely synthesizing faculty telemetry...");
    
    const [leavesRes, plansRes] = await Promise.all([
        supabase.from('teacher_leaves').select('*').eq('teacher_id', teacher.id).order('created_at', { ascending: false }),
        supabase.from('lesson_plans').select('*, class_subjects(subject_name, classes(class_name))').eq('teacher_id', teacher.id).neq('status', 'Draft').order('week_start_date', { ascending: false })
    ]);

    const leaves = leavesRes.data || [];
    const plans = plansRes.data || [];

    setTeacherLeaves(leaves);
    setTeacherLessonPlans(plans);

    const totalPlans = plans.length;
    const approvedPlans = plans.filter(p => p.status === 'Approved').length;
    const planApprovalRate = totalPlans > 0 ? Math.round((approvedPlans / totalPlans) * 100) : 100;
    const totalLeaves = leaves.length;
    const pendingLeaves = leaves.filter(l => l.status === 'Pending').length;
    const assignedClass = classMap[teacher.id]?.name;

    const diagnosticInput = {
        role: assignedClass ? `Class Teacher for Class ${assignedClass}` : "Subject Expert",
        primarySubject: teacher.subject,
        accountStatus: teacher.status,
        lessonPlanApprovalRate: `${planApprovalRate}%`,
        totalLessonPlansSubmitted: totalPlans,
        pendingLessonPlansToReview: plans.filter(p => p.status === 'Submitted').length,
        totalLeaveRequests: totalLeaves,
        pendingLeaveRequests: pendingLeaves
    };

    setIsDossierLoading(false);
    generateFacultyDiagnostic(teacher.full_name, diagnosticInput).then(aiBriefing => {
        triggerTypewriter(aiBriefing);
    });
  };

  const handleRegisterTeacher = async () => {
    if (!formData.full_name || !formData.email || !formData.subject) {
        Alert.alert("Required", "Please fill all fields.");
        return;
    }
    setIsSubmitting(true);
    const generatedEmployeeId = `EMP-${Math.floor(1000 + Math.random() * 9000)}`;
    const generatedPassword = generateSecurePassword();
    const generatedUsername = formData.email.toLowerCase().trim();

    const { data, error } = await supabase.from('teachers').insert([{
        school_id: currentUser.school_id,
        full_name: formData.full_name,
        email: generatedUsername,
        subject: formData.subject,
        employee_id: generatedEmployeeId,
        access_password: generatedPassword,
        status: 'Active'
    }]).select();

    if (error) {
      Alert.alert("Error", error.message);
    } else {
      setTeachers([data[0], ...teachers]);
      setNewCredentials({
        name: formData.full_name, username: generatedUsername, password: generatedPassword, employeeId: generatedEmployeeId
      });
      setFormData({ full_name: '', email: '', subject: '' });
    }
    setIsSubmitting(false);
  };

  const handleLeaveAction = async (leaveId, newStatus) => {
    setIsActionProcessing(true);
    const { error } = await supabase.from('teacher_leaves').update({ status: newStatus }).eq('id', leaveId);
    if (!error) {
      setTeacherLeaves(prev => prev.map(l => l.id === leaveId ? { ...l, status: newStatus } : l));
    } else {
      Alert.alert("Error", "Failed to update leave status: " + error.message);
    }
    setIsActionProcessing(false);
  };

  const handlePlanAction = async (planId, newStatus) => {
    setIsActionProcessing(true);
    const { error } = await supabase.from('lesson_plans').update({ status: newStatus }).eq('id', planId);
    if (!error) {
      setTeacherLessonPlans(prev => prev.map(p => p.id === planId ? { ...p, status: newStatus } : p));
    } else {
      Alert.alert("Error", error.message);
    }
    setIsActionProcessing(false);
  };

  const executeDeleteTeacher = async (teacherId) => {
    setIsActionProcessing(true);
    try {
      // Cascade clear records
      await supabase.from('teacher_leaves').delete().eq('teacher_id', teacherId);
      await supabase.from('lesson_plans').delete().eq('teacher_id', teacherId);
      await supabase.from('academic_records').delete().eq('teacher_id', teacherId);
      await supabase.from('student_remarks').delete().eq('teacher_id', teacherId);
      await supabase.from('class_subjects').update({ teacher_id: null }).eq('teacher_id', teacherId);
      
      // Delete the teacher profile (which revokes login)
      const { error } = await supabase.from('teachers').delete().eq('id', teacherId);
      if (error) throw error;
      
      setTeachers(prev => prev.filter(t => t.id !== teacherId));
      closeDossier();
    } catch (e) {
      Alert.alert("Deletion Error", e.message || "Failed to completely erase the teacher.");
    } finally {
      setIsActionProcessing(false);
    }
  };

  const confirmDeleteTeacher = () => {
    Alert.alert(
      "Erase Teacher Profile?",
      "This action is highly destructive. It will permanently delete this teacher's account, login credentials, lesson plans, academic entries, and student tracking remarks.\n\nAre you absolutely sure?",
      [
        { text: "Cancel", style: "cancel" },
        { text: "Delete Permanently", style: "destructive", onPress: () => executeDeleteTeacher(selectedTeacher.id) }
      ]
    );
  };

  if (isLoading) {
    return (
      <View style={[styles.container, { justifyContent: 'center', alignItems: 'center' }]}>
        <ActivityIndicator size="large" color={theme.primary} />
      </View>
    );
  }

  return (
    <View style={styles.container}>
      <ScrollView contentContainerStyle={[styles.scrollContent, { paddingTop: Math.max(insets.top, 16) + 72 }]} showsVerticalScrollIndicator={false}>
        
        {/* Header Area */}
        <View style={styles.headerSection}>
          <View style={{flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start'}}>
            <View style={{flex: 1}}>
              <Text style={styles.pageTitle}>Faculty Provisioning</Text>
              <Text style={styles.pageSubtitle}>Create accounts, manage roles, and review faculty dossiers.</Text>
            </View>
            <TouchableOpacity style={styles.provisionBtn} onPress={() => setIsModalOpen(true)}>
              <MaterialIcons name="person-add" size={20} color={theme.primaryContainer} />
            </TouchableOpacity>
          </View>
          <View style={styles.searchBox}>
             <Feather name="search" size={20} color={theme.onSurfaceVariant} />
             <TextInput 
               style={styles.searchInput} 
               placeholder="Search faculty by name or subject..." 
               placeholderTextColor="#666"
               value={searchQuery}
               onChangeText={setSearchQuery}
             />
          </View>
        </View>

        {/* Directory List */}
        <View style={styles.listContainer}>
          {teachers.filter(t => t.full_name.toLowerCase().includes(searchQuery.toLowerCase()) || (t.subject && t.subject.toLowerCase().includes(searchQuery.toLowerCase()))).map((teacher, index) => {
            const isSuspended = teacher.status === 'Suspended';
            const assignedClass = classMap[teacher.id];
            
            return (
              <Animated.View key={teacher.id} entering={FadeInUp.delay(index * 100).duration(400)}>
                <TouchableOpacity 
                    style={[styles.teacherCard, isSuspended && styles.suspendedCard]} 
                    onPress={() => openTeacherDossier(teacher)}
                    activeOpacity={0.7}
                >
                  <View style={styles.cardMainInfo}>
                    <View style={[styles.avatarBox, isSuspended && {borderColor: theme.error}]}>
                        <Feather name="user" size={24} color={isSuspended ? theme.error : theme.onSurfaceVariant} />
                    </View>
                    <View style={styles.nameGroup}>
                        <Text style={styles.teacherName}>{teacher.full_name}</Text>
                        <Text style={styles.teacherEmail}>{teacher.email}</Text>
                    </View>
                  </View>

                  <View style={styles.metaRow}>
                    <View style={styles.empTag}>
                        <Text style={styles.empTagText}>{teacher.employee_id || 'EMP-0000'}</Text>
                    </View>
                    <Text style={styles.subjectText}>{teacher.subject || 'General'}</Text>
                    {assignedClass && (
                        <View style={styles.classTag}>
                            <MaterialIcons name="star" size={14} color={theme.secondary} />
                            <Text style={styles.classTagText}>Class {assignedClass.name}</Text>
                        </View>
                    )}
                  </View>

                  <View style={styles.cardFooter}>
                    <View style={[styles.statusTag, isSuspended ? styles.statusSuspended : styles.statusActive]}>
                        <Text style={[styles.statusTagText, isSuspended ? {color: theme.error} : {color: theme.primary}]}>
                            {teacher.status?.toUpperCase() || 'ACTIVE'}
                        </Text>
                    </View>
                    <View style={styles.dossierBtn}>
                        <Text style={styles.dossierBtnText}>Open Dossier</Text>
                        <MaterialIcons name="arrow-forward" size={16} color={theme.onSurfaceVariant} />
                    </View>
                  </View>
                </TouchableOpacity>
              </Animated.View>
            );
          })}
        </View>

        <View style={{height: 100}} />
      </ScrollView>

      {/* REGISTRATION MODAL */}
      <Modal visible={isModalOpen} transparent animationType="slide">
        <View style={styles.modalOverlay}>
            <View style={styles.modalContent}>
                <View style={styles.modalHeaderRow}>
                    <Text style={styles.modalTitle}>Provision New Faculty</Text>
                    <TouchableOpacity onPress={() => setIsModalOpen(false)}>
                        <Feather name="x" size={24} color={theme.onSurfaceVariant} />
                    </TouchableOpacity>
                </View>

                {!newCredentials ? (
                    <ScrollView contentContainerStyle={{paddingBottom: 40}}>
                        <View style={styles.inputGroup}>
                            <Text style={styles.inputLabel}>Full Legal Name</Text>
                            <TextInput style={styles.input} placeholder="e.g. Jane Doe" placeholderTextColor="#666" value={formData.full_name} onChangeText={(val) => setFormData({...formData, full_name: val})} />
                        </View>
                        <View style={styles.inputGroup}>
                            <Text style={styles.inputLabel}>Professional Email</Text>
                            <TextInput style={styles.input} placeholder="jane.doe@schoolo.edu" placeholderTextColor="#666" keyboardType="email-address" autoCapitalize="none" value={formData.email} onChangeText={(val) => setFormData({...formData, email: val})} />
                        </View>
                        <View style={styles.inputGroup}>
                            <Text style={styles.inputLabel}>Primary Subject Domain</Text>
                            <TextInput style={styles.input} placeholder="e.g. Advanced Physics" placeholderTextColor="#666" value={formData.subject} onChangeText={(val) => setFormData({...formData, subject: val})} />
                        </View>
                        
                        <TouchableOpacity style={styles.submitBtn} onPress={handleRegisterTeacher} disabled={isSubmitting}>
                            {isSubmitting ? <ActivityIndicator size="small" color="#fff" /> : <Text style={styles.submitBtnText}>Initialize Faculty Profile</Text>}
                        </TouchableOpacity>
                    </ScrollView>
                ) : (
                    <View style={styles.successBox}>
                        <Feather name="check-circle" size={48} color={theme.primary} style={{marginBottom: 16}} />
                        <Text style={styles.successTitle}>Profile Initialized</Text>
                        <Text style={styles.successSub}>Securely transmit these credentials to the faculty member.</Text>
                        
                        <View style={styles.credCard}>
                            <Text style={styles.credLabel}>EMPLOYEE ID</Text>
                            <Text style={styles.credValue}>{newCredentials.employeeId}</Text>
                            <Text style={[styles.credLabel, {marginTop: 12}]}>USERNAME</Text>
                            <Text style={styles.credValue}>{newCredentials.username}</Text>
                            <Text style={[styles.credLabel, {marginTop: 12}]}>TEMPORARY PASSWORD</Text>
                            <Text style={styles.credValue}>{newCredentials.password}</Text>
                        </View>

                        <TouchableOpacity style={styles.submitBtn} onPress={() => { setIsModalOpen(false); setNewCredentials(null); }}>
                            <Text style={styles.submitBtnText}>Acknowledge & Close</Text>
                        </TouchableOpacity>
                    </View>
                )}
            </View>
        </View>
      </Modal>

      {/* DOSSIER MODAL */}
      <Modal visible={!!selectedTeacher} transparent animationType="slide">
        <View style={styles.modalOverlay}>
            <View style={[styles.modalContent, { height: '90%', paddingTop: 0 }]}>
                
                <View style={styles.dossierStickyHeader}>
                    <View style={styles.dossierHeaderLeft}>
                        <View style={styles.dossierAvatar}>
                            <Text style={styles.dossierAvatarText}>{selectedTeacher?.full_name?.charAt(0)}</Text>
                        </View>
                        <View>
                            <Text style={styles.dossierName}>{selectedTeacher?.full_name}</Text>
                            <Text style={styles.dossierSubName}>{selectedTeacher?.employee_id} • {selectedTeacher?.subject}</Text>
                        </View>
                    </View>
                    <View style={{flexDirection: 'row', gap: 12}}>
                        <TouchableOpacity style={[styles.closeBtn, {backgroundColor: 'rgba(244,63,94,0.1)'}]} onPress={confirmDeleteTeacher}>
                            <Feather name="trash-2" size={20} color={theme.error} />
                        </TouchableOpacity>
                        <TouchableOpacity style={styles.closeBtn} onPress={closeDossier}>
                            <Feather name="x" size={24} color={theme.onSurfaceVariant} />
                        </TouchableOpacity>
                    </View>
                </View>

                {isDossierLoading ? (
                    <View style={styles.loadingBox}>
                        <ActivityIndicator size="large" color={theme.primary} />
                    </View>
                ) : (
                    <ScrollView contentContainerStyle={{padding: 20, paddingBottom: 60}} showsVerticalScrollIndicator={false}>
                        
                        <View style={styles.aiBox}>
                            <View style={styles.aiBoxHeader}>
                                <View style={styles.aiIconBg}>
                                    <Feather name="cpu" size={16} color={theme.primary} />
                                </View>
                                <Text style={styles.aiBoxTitle}>Exply AI Diagnostic</Text>
                                <View style={styles.pulseDot} />
                            </View>
                            <Text style={styles.aiText}>{aiDossierText}</Text>
                        </View>

                        {/* Leave Requests */}
                        <Text style={styles.sectionTitle}>LEAVE REQUESTS</Text>
                        {teacherLeaves.length === 0 ? (
                            <Text style={styles.emptyText}>No leaves requested.</Text>
                        ) : (
                            teacherLeaves.map(leave => (
                                <View key={leave.id} style={styles.recordCard}>
                                    <View style={styles.recordHeaderRow}>
                                        <Text style={styles.recordMainText}>{leave.leave_date} ({leave.leave_type})</Text>
                                        <View style={[styles.statusBadge, 
                                            leave.status === 'Approved' ? {backgroundColor: 'rgba(16,185,129,0.1)'} : 
                                            leave.status === 'Pending' ? {backgroundColor: 'rgba(245,158,11,0.1)'} : 
                                            {backgroundColor: 'rgba(244,63,94,0.1)'}
                                        ]}>
                                            <Text style={[styles.statusBadgeText,
                                                leave.status === 'Approved' ? {color: theme.primary} : 
                                                leave.status === 'Pending' ? {color: '#f59e0b'} : 
                                                {color: theme.error}
                                            ]}>{leave.status.toUpperCase()}</Text>
                                        </View>
                                    </View>
                                    <Text style={styles.recordSubText}>Reason: {leave.reason}</Text>
                                    {leave.status === 'Pending' && (
                                        <View style={styles.actionRow}>
                                            <TouchableOpacity style={[styles.actionBtn, {backgroundColor: theme.primaryContainer}]} onPress={() => handleLeaveAction(leave.id, 'Approved')} disabled={isActionProcessing}>
                                                <Text style={[styles.actionBtnText, {color: theme.primary}]}>Approve</Text>
                                            </TouchableOpacity>
                                            <TouchableOpacity style={[styles.actionBtn, {backgroundColor: 'rgba(244,63,94,0.1)'}]} onPress={() => handleLeaveAction(leave.id, 'Rejected')} disabled={isActionProcessing}>
                                                <Text style={[styles.actionBtnText, {color: theme.error}]}>Reject</Text>
                                            </TouchableOpacity>
                                        </View>
                                    )}
                                </View>
                            ))
                        )}

                        {/* Lesson Plans */}
                        <Text style={[styles.sectionTitle, {marginTop: 24}]}>LESSON PLANS</Text>
                        {teacherLessonPlans.length === 0 ? (
                            <Text style={styles.emptyText}>No lesson plans submitted.</Text>
                        ) : (
                            teacherLessonPlans.map(plan => (
                                <View key={plan.id} style={styles.recordCard}>
                                    <View style={styles.recordHeaderRow}>
                                        <Text style={styles.recordMainText}>{plan.class_subjects?.subject_name} • Class {plan.class_subjects?.classes?.class_name}</Text>
                                        <View style={[styles.statusBadge, 
                                            plan.status === 'Approved' ? {backgroundColor: 'rgba(16,185,129,0.1)'} : 
                                            plan.status === 'Submitted' ? {backgroundColor: 'rgba(245,158,11,0.1)'} : 
                                            {backgroundColor: 'rgba(244,63,94,0.1)'}
                                        ]}>
                                            <Text style={[styles.statusBadgeText,
                                                plan.status === 'Approved' ? {color: theme.primary} : 
                                                plan.status === 'Submitted' ? {color: '#f59e0b'} : 
                                                {color: theme.error}
                                            ]}>{plan.status.toUpperCase()}</Text>
                                        </View>
                                    </View>
                                    <Text style={styles.recordSubText}>Week: {plan.week_start_date}</Text>
                                    <Text style={[styles.recordSubText, {marginTop: 8, color: theme.onSurface}]}>{plan.topic || plan.objectives}</Text>
                                    
                                    <TouchableOpacity 
                                       style={{flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 12, alignSelf: 'flex-start'}}
                                       onPress={() => setExpandedPlanId(expandedPlanId === plan.id ? null : plan.id)}
                                    >
                                       <Text style={{color: '#38bdf8', fontSize: 13, fontWeight: 'bold'}}>View Data</Text>
                                       <MaterialIcons name={expandedPlanId === plan.id ? "expand-less" : "expand-more"} size={16} color="#38bdf8" />
                                    </TouchableOpacity>
                                    
                                    {expandedPlanId === plan.id && (
                                        <View style={{marginTop: 16, padding: 16, backgroundColor: 'rgba(255,255,255,0.03)', borderRadius: 12, borderWidth: 1, borderColor: 'rgba(255,255,255,0.08)'}}>
                                            <View style={{flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 8}}>
                                               <MaterialIcons name="menu-book" size={16} color={theme.primary} />
                                               <Text style={{fontSize: 11, fontWeight: 'bold', color: theme.primary, letterSpacing: 1.5}}>LEARNING OUTCOMES</Text>
                                            </View>
                                            <Text style={{fontSize: 14, color: theme.onSurface, marginBottom: 20, lineHeight: 22}}>{plan.learning_outcomes || 'No specific outcomes provided.'}</Text>
                                            
                                            <View style={{flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 8}}>
                                               <MaterialIcons name="link" size={16} color="#38bdf8" />
                                               <Text style={{fontSize: 11, fontWeight: 'bold', color: "#38bdf8", letterSpacing: 1.5}}>E-LEARNING ASSET LINKS</Text>
                                            </View>
                                            <Text style={{fontSize: 14, color: '#38bdf8', textDecorationLine: plan.e_learning_assets ? 'underline' : 'none'}}>{plan.e_learning_assets || 'No asset links attached.'}</Text>
                                        </View>
                                    )}

                                    {plan.status === 'Submitted' && (
                                        <View style={[styles.actionRow, {marginTop: 16}]}>
                                            <TouchableOpacity style={[styles.actionBtn, {backgroundColor: theme.primaryContainer}]} onPress={() => handlePlanAction(plan.id, 'Approved')} disabled={isActionProcessing}>
                                                <Text style={[styles.actionBtnText, {color: theme.primary}]}>Approve Plan</Text>
                                            </TouchableOpacity>
                                            <TouchableOpacity style={[styles.actionBtn, {backgroundColor: 'rgba(244,63,94,0.1)'}]} onPress={() => handlePlanAction(plan.id, 'Needs Revision')} disabled={isActionProcessing}>
                                                <Text style={[styles.actionBtnText, {color: theme.error}]}>Request Revision</Text>
                                            </TouchableOpacity>
                                        </View>
                                    )}
                                </View>
                            ))
                        )}

                    </ScrollView>
                )}
            </View>
        </View>
      </Modal>

    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: theme.background },
  scrollContent: { padding: 20 },
  headerSection: { gap: 16, marginBottom: 32 },
  pageTitle: { fontSize: 32, fontWeight: 'bold', color: theme.onSurface, marginBottom: 8 },
  pageSubtitle: { fontSize: 14, color: theme.onSurfaceVariant, lineHeight: 20, maxWidth: '80%' },
  provisionBtn: {
    width: 48, height: 48, borderRadius: 24,
    backgroundColor: theme.primary, justifyContent: 'center', alignItems: 'center',
    shadowColor: theme.primary, shadowOffset: {width:0,height:0}, shadowOpacity: 0.3, shadowRadius: 20
  },
  searchBox: { flexDirection: 'row', alignItems: 'center', backgroundColor: 'rgba(255,255,255,0.03)', borderWidth: 1, borderColor: 'rgba(255,255,255,0.1)', borderRadius: 12, paddingHorizontal: 16, paddingVertical: 12, gap: 12, marginTop: 8 },
  searchInput: { flex: 1, color: '#fff', fontSize: 16 },
  
  listContainer: { gap: 16 },
  teacherCard: {
    backgroundColor: 'rgba(255,255,255,0.03)',
    borderRadius: 16, padding: 20,
    borderWidth: 1, borderColor: 'rgba(255,255,255,0.05)',
  },
  suspendedCard: { opacity: 0.6, borderColor: 'rgba(244,63,94,0.1)' },
  cardMainInfo: { flexDirection: 'row', alignItems: 'center', gap: 16, marginBottom: 16 },
  avatarBox: {
    width: 56, height: 56, borderRadius: 28,
    borderWidth: 1, borderColor: 'rgba(255,255,255,0.1)',
    alignItems: 'center', justifyContent: 'center',
    backgroundColor: theme.surfaceContainer
  },
  nameGroup: { flex: 1 },
  teacherName: { fontSize: 18, fontWeight: 'bold', color: theme.onSurface, marginBottom: 4 },
  teacherEmail: { fontSize: 12, color: '#888' },
  
  metaRow: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 12, marginBottom: 16 },
  empTag: { backgroundColor: theme.surfaceContainer, borderWidth: 1, borderColor: 'rgba(255,255,255,0.05)', paddingHorizontal: 8, paddingVertical: 4, borderRadius: 6 },
  empTagText: { fontFamily: 'Courier', fontSize: 12, color: theme.onSurfaceVariant },
  subjectText: { fontSize: 14, color: theme.onSurface },
  classTag: { flexDirection: 'row', alignItems: 'center', gap: 4, backgroundColor: 'rgba(78,222,163,0.1)', paddingHorizontal: 8, paddingVertical: 4, borderRadius: 6 },
  classTagText: { fontSize: 12, fontWeight: 'bold', color: theme.secondary },
  
  cardFooter: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 8 },
  statusTag: { paddingHorizontal: 12, paddingVertical: 4, borderRadius: 20, borderWidth: 1 },
  statusActive: { backgroundColor: 'rgba(16,185,129,0.05)', borderColor: theme.primary },
  statusSuspended: { backgroundColor: 'rgba(244,63,94,0.05)', borderColor: theme.error },
  statusTagText: { fontSize: 10, fontWeight: 'bold', letterSpacing: 1 },
  dossierBtn: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  dossierBtnText: { fontSize: 14, color: theme.onSurfaceVariant },

  modalOverlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.8)', justifyContent: 'flex-end' },
  modalContent: { backgroundColor: theme.surface, borderTopLeftRadius: 24, borderTopRightRadius: 24, padding: 24, maxHeight: '90%' },
  modalHeaderRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 24 },
  modalTitle: { fontSize: 20, fontWeight: 'bold', color: theme.onSurface },
  
  inputGroup: { marginBottom: 20 },
  inputLabel: { fontSize: 12, fontWeight: 'bold', color: theme.onSurfaceVariant, marginBottom: 8, letterSpacing: 1 },
  input: { backgroundColor: 'rgba(255,255,255,0.02)', borderWidth: 1, borderColor: 'rgba(255,255,255,0.1)', borderRadius: 8, padding: 16, color: '#fff', fontSize: 16 },
  submitBtn: { backgroundColor: theme.primary, padding: 16, borderRadius: 12, alignItems: 'center', marginTop: 8 },
  submitBtnText: { color: theme.primaryContainer, fontSize: 16, fontWeight: 'bold' },

  successBox: { alignItems: 'center', paddingVertical: 20 },
  successTitle: { fontSize: 24, fontWeight: 'bold', color: theme.onSurface, marginBottom: 8 },
  successSub: { fontSize: 14, color: theme.onSurfaceVariant, textAlign: 'center', marginBottom: 24 },
  credCard: { width: '100%', backgroundColor: theme.surfaceContainer, padding: 20, borderRadius: 12, marginBottom: 24, borderWidth: 1, borderColor: 'rgba(255,255,255,0.05)' },
  credLabel: { fontSize: 10, fontWeight: 'bold', color: '#888', letterSpacing: 1, marginBottom: 4 },
  credValue: { fontSize: 18, fontFamily: 'Courier', color: theme.onSurface },

  dossierStickyHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', padding: 20, borderBottomWidth: 1, borderBottomColor: 'rgba(255,255,255,0.05)', backgroundColor: theme.surface, borderTopLeftRadius: 24, borderTopRightRadius: 24 },
  dossierHeaderLeft: { flexDirection: 'row', alignItems: 'center', gap: 16 },
  dossierAvatar: { width: 48, height: 48, borderRadius: 24, backgroundColor: theme.primaryContainer, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: 'rgba(16,185,129,0.3)' },
  dossierAvatarText: { color: theme.primary, fontSize: 20, fontWeight: 'bold' },
  dossierName: { fontSize: 18, fontWeight: 'bold', color: theme.onSurface, marginBottom: 4 },
  dossierSubName: { fontSize: 12, color: theme.onSurfaceVariant },
  closeBtn: { width: 40, height: 40, borderRadius: 20, backgroundColor: 'rgba(255,255,255,0.05)', alignItems: 'center', justifyContent: 'center' },
  loadingBox: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  
  aiBox: { backgroundColor: 'rgba(16,185,129,0.08)', borderRadius: 16, padding: 24, borderWidth: 1, borderColor: 'rgba(16,185,129,0.2)', marginBottom: 32 },
  aiBoxHeader: { flexDirection: 'row', alignItems: 'center', gap: 12, marginBottom: 16 },
  aiIconBg: { width: 36, height: 36, borderRadius: 18, backgroundColor: 'rgba(16,185,129,0.15)', alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: 'rgba(16,185,129,0.3)' },
  aiBoxTitle: { fontSize: 16, fontWeight: 'bold', color: theme.primary, letterSpacing: 0.5 },
  pulseDot: { width: 8, height: 8, borderRadius: 4, backgroundColor: theme.primary, marginLeft: 'auto', shadowColor: theme.primary, shadowOffset: {width: 0, height: 0}, shadowOpacity: 0.8, shadowRadius: 8 },
  aiText: { fontSize: 15, color: theme.onSurface, lineHeight: 24 },

  sectionTitle: { fontSize: 13, fontWeight: 'bold', color: theme.onSurfaceVariant, letterSpacing: 1.5, marginBottom: 16 },
  emptyText: { fontSize: 14, color: '#666', fontStyle: 'italic', marginBottom: 24 },
  recordCard: { backgroundColor: 'rgba(255,255,255,0.04)', borderRadius: 12, padding: 16, marginBottom: 16, borderWidth: 1, borderColor: 'rgba(255,255,255,0.08)' },
  recordHeaderRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 8 },
  recordMainText: { fontSize: 16, fontWeight: 'bold', color: theme.onSurface, flex: 1, marginRight: 16 },
  statusBadge: { paddingHorizontal: 8, paddingVertical: 4, borderRadius: 6 },
  statusBadgeText: { fontSize: 10, fontWeight: 'bold', letterSpacing: 0.5 },
  recordSubText: { fontSize: 13, color: '#888', lineHeight: 20 },
  actionRow: { flexDirection: 'row', gap: 12, marginTop: 12 },
  actionBtn: { paddingVertical: 8, paddingHorizontal: 16, borderRadius: 8, alignItems: 'center' },
  actionBtnText: { fontSize: 12, fontWeight: 'bold' }
});
