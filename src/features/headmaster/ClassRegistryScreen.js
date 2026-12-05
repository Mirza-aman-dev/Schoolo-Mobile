import React, { useState, useEffect, useRef } from 'react';
import { View, Text, StyleSheet, ScrollView, TouchableOpacity, Modal, TextInput, ActivityIndicator, Alert, Platform } from 'react-native';
import { MaterialIcons, Feather } from '@expo/vector-icons';
import { supabase } from '../../lib/supabase';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Animated, { FadeInUp } from 'react-native-reanimated';

const theme = {
  background: '#131313',
  surface: '#1c1b1b',
  onSurface: '#e5e2e1',
  onSurfaceVariant: '#c7c4d8',
  primary: '#4f46e5',
  secondary: '#4edea3',
  error: '#ffb4ab',
  blue: '#3b82f6',
  cyan: '#06b6d4',
  amber: '#f59e0b'
};

const GROQ_API_KEY = (process.env.EXPO_PUBLIC_GROQ_API_KEY || '');
const GROQ_URL = "https://api.groq.com/openai/v1/chat/completions";

const normalizeGender = (g) => {
    if (!g) return null;
    const lower = g.toLowerCase().trim();
    if (lower === 'boy' || lower === 'male' || lower === 'm') return 'Male';
    if (lower === 'girl' || lower === 'female' || lower === 'f') return 'Female';
    return g.charAt(0).toUpperCase() + g.slice(1);
};

export default function ClassRegistryScreen({ route, navigation }) {
  const { classId, className } = route.params;
  const insets = useSafeAreaInsets();
  const [currentUser, setCurrentUser] = useState(null);
  const [isLoading, setIsLoading] = useState(true);
  const [classInfo, setClassInfo] = useState(null);
  const [students, setStudents] = useState([]);
  const [absenteesToday, setAbsenteesToday] = useState([]);
  
  const [searchQuery, setSearchQuery] = useState("");
  
  // Dossier State
  const [selectedStudent, setSelectedStudent] = useState(null);
  const [studentLogs, setStudentLogs] = useState([]);
  const [studentLeaves, setStudentLeaves] = useState([]);
  const [academicRecords, setAcademicRecords] = useState([]);
  const [dossierTab, setDossierTab] = useState("analytics");
  const [isAnalyticsLoading, setIsAnalyticsLoading] = useState(false);
  
  // AI
  const [aiDossierText, setAiDossierText] = useState("");
  const typingTimerRef = useRef(null);

  useEffect(() => {
    loadUser();
    return () => {
        if (typingTimerRef.current) clearInterval(typingTimerRef.current);
    };
  }, [classId]);

  const loadUser = async () => {
    const userStr = await AsyncStorage.getItem('currentUser');
    if (userStr) {
      setCurrentUser(JSON.parse(userStr));
      fetchClassData();
    }
  };

  const fetchClassData = async () => {
    setIsLoading(true);
    const todayStr = new Date().toISOString().split('T')[0];

    const { data: cls } = await supabase.from('classes').select('*, teachers(full_name)').eq('id', classId).single();
    if (cls) setClassInfo(cls);

    const { data: stds } = await supabase.from('students').select('*, parents(*)').eq('class_id', classId).order('full_name', { ascending: true });
    
    if (stds) {
        const mappedStudents = stds.map(student => {
            const parentRecord = student.parents && student.parents.length > 0 ? student.parents[0] : null;
            return { ...student, parentObj: parentRecord, gender: normalizeGender(student.gender) };
        });
        setStudents(mappedStudents);
    }

    const { data: attendance } = await supabase.from('daily_attendance').select('student_id').eq('class_id', classId).eq('date', todayStr).eq('status', 'Absent');
    if (attendance) setAbsenteesToday(attendance.map(a => a.student_id));
    setIsLoading(false);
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

  const closeDossier = () => {
      setSelectedStudent(null);
      if (typingTimerRef.current) clearInterval(typingTimerRef.current);
  };

  const generateStudentDiagnostic = async (studentName, dataMatrix) => {
    const systemInstructionText = `
You are 'Exply AI', an elite educational intelligence analytics engine.
Your purpose is to synthesize a student's diverse educational data vectors into a holistic, highly impressive 3-4 sentence executive overview for the Head Master.
Focus areas: Core academic capability, knowledge strengths, attendance trends, behavior commendations/flags, and concrete areas for future performance elevation.
Tone: Definitive, highly professional, analytical, objective, and deeply insightful. Highlight specific percentages and metric volumes.
Rules:
1. Address the student specifically by name (${studentName}).
2. Do NOT use markdown syntax (no bold text, no bullet points, no asterisks, no hashes). Output plain text only.
3. Keep the briefing highly impactful and strictly under 70 words.
    `;
    const userPrompt = `Current Local Time: ${new Date().toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit', hour12: true })}
Synthesize the live metric envelope for student ${studentName}:
    ${JSON.stringify(dataMatrix, null, 2)}`;
    try {
      const res = await fetch(GROQ_URL, {
        method: "POST",
        headers: { "Content-Type": "application/json", "Authorization": `Bearer ${GROQ_API_KEY}` },
        body: JSON.stringify({ model: "llama-3.1-8b-instant", messages: [{ role: "system", content: systemInstructionText }, { role: "user", content: userPrompt }], temperature: 0.5, max_tokens: 200 })
      });
      if (!res.ok) throw new Error(`Exply AI Failure: ${res.status}`);
      const responseData = await res.json();
      return responseData?.choices?.[0]?.message?.content || "Ecosystem parameter tracing nominal. Core development benchmarks tracking as anticipated.";
    } catch (error) {
      return `Holistic synthesis matrix offline. Telemetry confirms a baseline record of ${dataMatrix.totalAssessments} formal assessment matrices and ${dataMatrix.behavioralFlagsCount} behavioral observation points.`;
    }
  };

  const openStudentDossier = async (student) => {
    setSelectedStudent(student);
    setStudentLogs([]);
    setStudentLeaves([]);
    setAcademicRecords([]);
    setDossierTab("analytics");
    setIsAnalyticsLoading(true);
    setAiDossierText("Exply AI is evaluating holistic student parameters and assembling telemetry...");
    
    try {
        const now = new Date();
        const firstDayOfMonth = new Date(now.getFullYear(), now.getMonth(), 1).toISOString().split('T')[0];
        const lastDayOfMonth = new Date(now.getFullYear(), now.getMonth() + 1, 0).toISOString().split('T')[0];

        const [logsRes, leavesRes, acadRes, attRes] = await Promise.all([
            supabase.from('student_remarks').select('*, teachers(full_name)').eq('student_id', student.id).order('created_at', { ascending: false }),
            supabase.from('student_leaves').select('*').eq('student_id', student.id).order('created_at', { ascending: false }),
            supabase.from('academic_records').select('*, teachers(full_name, subject)').eq('student_id', student.id).order('created_at', { ascending: false }),
            supabase.from('daily_attendance').select('*').eq('student_id', student.id).gte('date', firstDayOfMonth).lte('date', lastDayOfMonth)
        ]);

        const logs = logsRes.data || [];
        const leaves = leavesRes.data || [];
        const academics = acadRes.data || [];
        const att = attRes.data || [];

        setStudentLogs(logs);
        setStudentLeaves(leaves);
        setAcademicRecords(academics);

        let totalEarned = 0; let totalPossible = 0;
        academics.forEach(rec => {
            const obtained = rec.score_obtained ?? rec.marks_obtained ?? rec.score ?? 0;
            const maximum = rec.total_score ?? rec.max_marks ?? 100;
            totalEarned += Number(obtained);
            totalPossible += Number(maximum);
        });
        const aggregateAccuracy = totalPossible > 0 ? Math.round((totalEarned / totalPossible) * 100) : 0;

        const totalMonthDays = att.length;
        const totalAbsences = att.filter(a => a.status === 'Absent').length;
        const monthlyAttendancePercent = totalMonthDays > 0 ? Math.round(((totalMonthDays - totalAbsences) / totalMonthDays) * 100) : 100;
        const totalAssessments = academics.length;
        
        setIsAnalyticsLoading(false);

        const diagnosticInput = {
            academicAccuracyStrength: totalAssessments > 0 ? `${aggregateAccuracy}%` : 'No Data',
            totalAssessments: totalAssessments,
            recentAssessments: academics.slice(0, 3).map(a => `${a.title}: ${a.score_obtained}/${a.total_score}`),
            monthlyAttendancePercent: totalMonthDays > 0 ? `${monthlyAttendancePercent}%` : 'No Data',
            totalAbsencesThisMonth: totalAbsences,
            isAbsentToday: absenteesToday.includes(student.id),
            behavioralFlagsCount: logs.length,
            recentRemarks: logs.slice(0, 3).map(r => `[${r.sentiment}] ${r.category}: ${r.remark_text}`)
        };

        generateStudentDiagnostic(student.full_name, diagnosticInput).then(aiBriefing => {
            triggerTypewriter(aiBriefing);
        });

    } catch (err) {
        setIsAnalyticsLoading(false);
        triggerTypewriter("Error processing student telemetry. Core databases temporarily unreachable.");
    }
  };

  const getGroupedAcademics = () => {
    const groups = {};
    academicRecords.forEach(record => {
      const subject = record.subject || record.teachers?.subject || 'General / STEM';
      if (!groups[subject]) groups[subject] = [];
      groups[subject].push(record);
    });
    return groups;
  };

  const filteredStudents = students.filter(s => s.full_name.toLowerCase().includes(searchQuery.toLowerCase()));
  const groupedData = getGroupedAcademics();

  if (isLoading) {
      return (
          <View style={[styles.container, {justifyContent: 'center', alignItems: 'center'}]}>
              <ActivityIndicator size="large" color={theme.primary} />
              <Text style={{color: '#888', marginTop: 16}}>Syncing Class Registry Engine...</Text>
          </View>
      );
  }

  return (
    <View style={styles.container}>
      <ScrollView contentContainerStyle={[styles.scrollContent, { paddingTop: Math.max(insets.top, 16) + 72 }]} showsVerticalScrollIndicator={false}>
        
        <TouchableOpacity style={styles.backBtn} onPress={() => navigation.goBack()}>
            <Feather name="arrow-left" size={16} color={theme.secondary} />
            <Text style={styles.backBtnText}>Back to Class Engine</Text>
        </TouchableOpacity>

        <View style={styles.header}>
            <View style={{flex: 1}}>
                <Text style={styles.title}>Class {className} Registry</Text>
                <Text style={styles.subtitle}>Class Instructor: <Text style={{color: '#fff'}}>{classInfo?.teachers?.full_name || 'Unassigned'}</Text></Text>
            </View>
        </View>

        <View style={styles.kpiRow}>
            <View style={styles.kpiBox}>
                <Text style={styles.kpiLabel}>Total Enrolled</Text>
                <Text style={styles.kpiValue}>{students.length}</Text>
            </View>
            <View style={[styles.kpiBox, {backgroundColor: 'rgba(255, 180, 171, 0.1)', borderColor: 'rgba(255, 180, 171, 0.2)'}]}>
                <Text style={[styles.kpiLabel, {color: theme.error}]}>Absent Today</Text>
                <Text style={[styles.kpiValue, {color: theme.error}]}>{absenteesToday.length}</Text>
            </View>
        </View>

        <View style={styles.searchBox}>
            <Feather name="search" size={20} color="#888" style={{marginLeft: 12}} />
            <TextInput 
                style={styles.searchInput}
                placeholder="Search student by name..."
                placeholderTextColor="#666"
                value={searchQuery}
                onChangeText={setSearchQuery}
            />
        </View>

        <View style={styles.grid}>
            {filteredStudents.map(student => {
                const isAbsent = absenteesToday.includes(student.id);
                return (
                    <Animated.View key={student.id} entering={FadeInUp.duration(300)}>
                        <TouchableOpacity style={[styles.studentCard, isAbsent && styles.studentCardAbsent]} onPress={() => openStudentDossier(student)}>
                            {isAbsent && <View style={styles.absentStripe} />}
                            <View style={styles.studentCardHeader}>
                                <View style={[styles.avatar, isAbsent && styles.avatarAbsent]}>
                                    <Text style={[styles.avatarText, isAbsent && styles.avatarTextAbsent]}>{student.full_name.charAt(0)}</Text>
                                </View>
                                <View style={{flex: 1}}>
                                    <Text style={styles.studentName} numberOfLines={1}>{student.full_name}</Text>
                                    <Text style={styles.studentRoll}>Roll: {student.roll_number || 'N/A'}</Text>
                                </View>
                            </View>
                            <View style={styles.studentCardFooter}>
                                <View style={[styles.statusBadge, isAbsent ? styles.statusBadgeAbsent : styles.statusBadgePresent]}>
                                    <Text style={[styles.statusText, isAbsent ? styles.statusTextAbsent : styles.statusTextPresent]}>{isAbsent ? 'Absent Today' : 'Present'}</Text>
                                </View>
                                <Text style={styles.inspectText}>Inspect &rarr;</Text>
                            </View>
                        </TouchableOpacity>
                    </Animated.View>
                )
            })}
        </View>
        {filteredStudents.length === 0 && <Text style={styles.emptyText}>No students match your search.</Text>}

      </ScrollView>

      {/* 360 ADVANCED FACULTY INSPECTION MODAL */}
      <Modal visible={!!selectedStudent} animationType="slide" transparent>
        <View style={styles.modalOverlay}>
            <View style={styles.modalContent}>
                
                {/* Profile Header */}
                <View style={styles.dossierHeader}>
                    <View style={{flexDirection: 'row', alignItems: 'center', gap: 16, flex: 1}}>
                        <View style={styles.dossierAvatar}>
                            <Text style={styles.dossierAvatarText}>{selectedStudent?.full_name.charAt(0)}</Text>
                        </View>
                        <View>
                            <Text style={styles.dossierName}>{selectedStudent?.full_name}</Text>
                            <Text style={styles.dossierId}>ID: {selectedStudent?.admission_number || 'N/A'} • Class {className}</Text>
                        </View>
                    </View>
                    <TouchableOpacity onPress={closeDossier} style={styles.closeDossierBtn}>
                        <Feather name="x" size={24} color={theme.onSurfaceVariant} />
                    </TouchableOpacity>
                </View>

                {/* Sub-Nav */}
                <View style={styles.dossierNav}>
                    <ScrollView horizontal showsHorizontalScrollIndicator={false}>
                        <TouchableOpacity style={[styles.navTab, dossierTab === 'analytics' && styles.navTabActive]} onPress={() => setDossierTab('analytics')}>
                            <Feather name="cpu" size={14} color={dossierTab === 'analytics' ? theme.cyan : '#888'} />
                            <Text style={[styles.navTabText, dossierTab === 'analytics' && {color: theme.cyan}]}>Intelligence</Text>
                        </TouchableOpacity>
                        <TouchableOpacity style={[styles.navTab, dossierTab === 'academic' && styles.navTabActive]} onPress={() => setDossierTab('academic')}>
                            <Feather name="book-open" size={14} color={dossierTab === 'academic' ? theme.blue : '#888'} />
                            <Text style={[styles.navTabText, dossierTab === 'academic' && {color: theme.blue}]}>Academic</Text>
                        </TouchableOpacity>
                        <TouchableOpacity style={[styles.navTab, dossierTab === 'behavior' && styles.navTabActive]} onPress={() => setDossierTab('behavior')}>
                            <Feather name="activity" size={14} color={dossierTab === 'behavior' ? theme.amber : '#888'} />
                            <Text style={[styles.navTabText, dossierTab === 'behavior' && {color: theme.amber}]}>Behavior</Text>
                        </TouchableOpacity>
                        <TouchableOpacity style={[styles.navTab, dossierTab === 'info' && styles.navTabActive]} onPress={() => setDossierTab('info')}>
                            <Feather name="user" size={14} color={dossierTab === 'info' ? theme.secondary : '#888'} />
                            <Text style={[styles.navTabText, dossierTab === 'info' && {color: theme.secondary}]}>Vital Info</Text>
                        </TouchableOpacity>
                    </ScrollView>
                </View>

                <ScrollView contentContainerStyle={styles.dossierBody}>
                    {/* TAB 1: Intelligence */}
                    {dossierTab === 'analytics' && (
                        <View>
                            <View style={[styles.aiWidget, {borderColor: 'rgba(6, 182, 212, 0.3)', backgroundColor: 'rgba(6, 182, 212, 0.05)'}]}>
                                <View style={styles.aiHeader}>
                                    <Feather name="cpu" size={16} color={theme.cyan} />
                                    <Text style={[styles.aiTitle, {color: theme.cyan}]}>Exply AI Diagnostic</Text>
                                </View>
                                <Text style={styles.aiText}>{aiDossierText}</Text>
                            </View>

                            <View style={styles.statsRow}>
                                <View style={styles.statBox}>
                                    <Text style={styles.statLabel}>Exam Compliance</Text>
                                    <Text style={styles.statValue}>{academicRecords.length} <Text style={styles.statSubValue}>logged</Text></Text>
                                </View>
                                <View style={styles.statBox}>
                                    <Text style={styles.statLabel}>Leave Index</Text>
                                    <Text style={styles.statValue}>{studentLeaves.length} <Text style={styles.statSubValue}>apps</Text></Text>
                                </View>
                            </View>
                        </View>
                    )}

                    {/* TAB 2: Academic */}
                    {dossierTab === 'academic' && (
                        <View>
                            <Text style={styles.tabSectionTitle}><Feather name="check-square" color={theme.blue} /> Subject Metrics Matrix</Text>
                            {Object.keys(groupedData).length === 0 ? (
                                <Text style={styles.emptyText}>No evaluations entered.</Text>
                            ) : (
                                Object.entries(groupedData).map(([subject, records]) => (
                                    <View key={subject} style={{ marginBottom: 24 }}>
                                        <View style={styles.subjectHeaderRow}>
                                            <View style={styles.subjectHeaderDot} />
                                            <Text style={styles.subjectTitleBold}>{subject}</Text>
                                        </View>
                                        {records.map(rec => {
                                            const marksObtained = Number(rec.score_obtained ?? rec.marks_obtained ?? rec.score ?? 0);
                                            const maxMarks = Number(rec.total_score ?? rec.max_marks ?? 100);
                                            const percentage = maxMarks > 0 ? (marksObtained / maxMarks) * 100 : 0;

                                            const type = rec.assessment_type || 'Assessment';
                                            const title = rec.title || 'Untitled Assessment';
                                            const recSubject = rec.teachers?.subject || subject;
                                            const dateStr = new Date(rec.date || rec.created_at).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });

                                            let pColor = '#10b981'; // emerald
                                            let pBg = 'rgba(16,185,129,0.2)';
                                            if (percentage < 40) { pColor = '#f43f5e'; pBg = 'rgba(244,63,94,0.2)'; }
                                            else if (percentage < 75) { pColor = '#f59e0b'; pBg = 'rgba(245,158,11,0.2)'; }

                                            return (
                                                <View key={rec.id} style={styles.academicCard}>
                                                    <View style={styles.academicHeader}>
                                                        <Text style={[styles.academicType, { color: pColor }]}>{type}</Text>
                                                        <View style={[styles.academicScoreBadge, { backgroundColor: pBg, borderColor: pColor }]}>
                                                            <Text style={[styles.academicScoreText, { color: pColor }]}>{marksObtained} <Text style={{color:'#888', fontWeight: 'normal'}}>/ {maxMarks}</Text></Text>
                                                        </View>
                                                    </View>
                                                    <Text style={styles.academicTitle}>{title}</Text>
                                                    <View style={styles.academicMetaRow}>
                                                        <Feather name="book-open" size={12} color="#666" />
                                                        <Text style={styles.academicMetaText}>{recSubject} • {dateStr}</Text>
                                                    </View>
                                                    <View style={styles.progressBarBg}>
                                                        <View style={[styles.progressBarFill, { width: `${percentage}%`, backgroundColor: pColor }]} />
                                                    </View>
                                                </View>
                                            )
                                        })}
                                    </View>
                                ))
                            )}
                        </View>
                    )}

                    {/* TAB 3: Behavior */}
                    {dossierTab === 'behavior' && (
                        <View>
                            <Text style={styles.tabSectionTitle}><Feather name="award" color={theme.amber} /> Disciplinary & General Remarks</Text>
                            {studentLogs.length === 0 ? (
                                <Text style={styles.emptyText}>No behavioral remarks.</Text>
                            ) : (
                                studentLogs.map(log => (
                                    <View key={log.id} style={styles.logItem}>
                                        <View style={styles.logHeader}>
                                            <View style={styles.badge}><Text style={styles.badgeText}>{log.category}</Text></View>
                                            <Text style={styles.logDate}>{new Date(log.created_at).toLocaleDateString()}</Text>
                                        </View>
                                        <Text style={styles.logText}>"{log.remark_text}"</Text>
                                        <Text style={styles.logAuthor}>Logged by: {log.teachers?.full_name}</Text>
                                    </View>
                                ))
                            )}
                        </View>
                    )}

                    {/* TAB 4: Vital Info */}
                    {dossierTab === 'info' && (
                        <View>
                            <View style={styles.infoBlock}>
                                <Text style={styles.tabSectionTitle}><Feather name="user" color={theme.secondary} /> Guardian Particulars</Text>
                                <Text style={styles.infoLabel}>Registered Name</Text>
                                <Text style={styles.infoValue}>{selectedStudent?.parentObj?.parent_names || selectedStudent?.parent_name || 'N/A'}</Text>
                                <Text style={[styles.infoLabel, {marginTop: 12}]}>Direct Secure Line</Text>
                                <Text style={[styles.infoValue, {color: theme.secondary, fontFamily: 'Courier'}]}>{selectedStudent?.parentObj?.contact_number || selectedStudent?.parent_contact || 'N/A'}</Text>
                            </View>
                            
                            <View style={styles.infoBlock}>
                                <Text style={styles.tabSectionTitle}><Feather name="calendar" color={theme.error} /> Term Absences</Text>
                                {studentLeaves.length === 0 ? (
                                    <Text style={styles.emptyText}>Zero formal leave letters submitted.</Text>
                                ) : (
                                    studentLeaves.map(leave => (
                                        <View key={leave.id} style={styles.leaveItem}>
                                            <View style={styles.leaveHeader}>
                                                <Text style={styles.leaveDate}>{leave.leave_date}</Text>
                                                <Text style={styles.leaveStatus}>{leave.status || 'Pending'}</Text>
                                            </View>
                                            <Text style={styles.leaveReason}>"{leave.reason}"</Text>
                                        </View>
                                    ))
                                )}
                            </View>
                        </View>
                    )}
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
    paddingTop: 30,
    paddingBottom: 100,
  },
  backBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginBottom: 20,
  },
  backBtnText: {
    color: theme.secondary,
    fontSize: 12,
    fontWeight: '600',
    textTransform: 'uppercase',
    letterSpacing: 1,
  },
  header: {
    marginBottom: 24,
  },
  title: {
    fontSize: 28,
    fontWeight: '300',
    color: '#fff',
  },
  subtitle: {
    fontSize: 14,
    color: theme.onSurfaceVariant,
    marginTop: 4,
  },
  kpiRow: {
    flexDirection: 'row',
    gap: 16,
    marginBottom: 24,
  },
  kpiBox: {
    flex: 1,
    backgroundColor: 'rgba(255,255,255,0.05)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.1)',
    borderRadius: 12,
    padding: 16,
  },
  kpiLabel: {
    fontSize: 10,
    textTransform: 'uppercase',
    color: '#888',
    letterSpacing: 1,
  },
  kpiValue: {
    fontSize: 24,
    color: '#fff',
    fontWeight: '500',
    marginTop: 4,
  },
  searchBox: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(255,255,255,0.05)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.1)',
    borderRadius: 12,
    marginBottom: 24,
  },
  searchInput: {
    flex: 1,
    padding: 12,
    color: '#fff',
    fontSize: 14,
  },
  grid: {
    gap: 16,
  },
  studentCard: {
    backgroundColor: 'rgba(23, 23, 23, 0.4)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.08)',
    borderRadius: 16,
    padding: 16,
    overflow: 'hidden',
  },
  studentCardAbsent: {
    borderColor: 'rgba(255, 180, 171, 0.3)',
  },
  absentStripe: {
    position: 'absolute',
    right: 0,
    top: 0,
    bottom: 0,
    width: 4,
    backgroundColor: 'rgba(255, 180, 171, 0.8)',
  },
  studentCardHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    marginBottom: 16,
  },
  avatar: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: 'rgba(255,255,255,0.1)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarAbsent: {
    backgroundColor: 'rgba(255, 180, 171, 0.1)',
  },
  avatarText: {
    color: '#fff',
    fontSize: 16,
    fontWeight: 'bold',
  },
  avatarTextAbsent: {
    color: theme.error,
  },
  studentName: {
    color: '#fff',
    fontSize: 16,
    fontWeight: '500',
  },
  studentRoll: {
    color: '#888',
    fontSize: 10,
    fontFamily: 'Courier',
    marginTop: 2,
  },
  studentCardFooter: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    borderTopWidth: 1,
    borderTopColor: 'rgba(255,255,255,0.05)',
    paddingTop: 12,
  },
  statusBadge: {
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 4,
    borderWidth: 1,
  },
  statusBadgePresent: {
    backgroundColor: 'rgba(78, 222, 163, 0.1)',
    borderColor: 'rgba(78, 222, 163, 0.2)',
  },
  statusBadgeAbsent: {
    backgroundColor: 'rgba(255, 180, 171, 0.1)',
    borderColor: 'rgba(255, 180, 171, 0.2)',
  },
  statusText: {
    fontSize: 10,
    textTransform: 'uppercase',
    fontWeight: '600',
  },
  statusTextPresent: { color: theme.secondary },
  statusTextAbsent: { color: theme.error },
  inspectText: {
    color: '#888',
    fontSize: 12,
  },
  emptyText: {
    color: '#666',
    textAlign: 'center',
    padding: 20,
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
    height: '90%',
  },
  dossierHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    padding: 20,
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(255,255,255,0.1)',
  },
  dossierAvatar: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: 'rgba(78, 222, 163, 0.1)',
    borderWidth: 1,
    borderColor: 'rgba(78, 222, 163, 0.4)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  dossierAvatarText: {
    color: theme.secondary,
    fontSize: 20,
    fontWeight: 'bold',
  },
  dossierName: {
    color: '#fff',
    fontSize: 18,
    fontWeight: '500',
  },
  dossierId: {
    color: '#888',
    fontSize: 12,
    marginTop: 4,
  },
  closeDossierBtn: {
    padding: 8,
    backgroundColor: 'rgba(255,255,255,0.05)',
    borderRadius: 20,
  },
  dossierNav: {
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(255,255,255,0.1)',
    backgroundColor: '#050505',
  },
  navTab: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingVertical: 14,
    paddingHorizontal: 20,
    borderBottomWidth: 2,
    borderBottomColor: 'transparent',
  },
  navTabActive: {
    borderBottomColor: '#fff',
  },
  navTabText: {
    fontSize: 12,
    fontWeight: '500',
    color: '#888',
  },
  dossierBody: {
    padding: 20,
    paddingBottom: 100,
  },
  aiWidget: {
    backgroundColor: 'rgba(23, 23, 23, 0.4)',
    borderWidth: 1,
    borderRadius: 16,
    padding: 20,
    marginBottom: 20,
  },
  aiHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginBottom: 12,
  },
  aiTitle: {
    fontSize: 12,
    fontWeight: '600',
    textTransform: 'uppercase',
    letterSpacing: 1,
  },
  aiText: {
    color: '#ddd',
    fontSize: 14,
    lineHeight: 22,
  },
  statsRow: {
    flexDirection: 'row',
    gap: 16,
  },
  statBox: {
    flex: 1,
    backgroundColor: 'rgba(255,255,255,0.05)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.1)',
    borderRadius: 12,
    padding: 16,
  },
  statLabel: {
    fontSize: 10,
    color: '#888',
    textTransform: 'uppercase',
    letterSpacing: 1,
  },
  statValue: {
    fontSize: 20,
    color: '#fff',
    fontWeight: '500',
    marginTop: 8,
  },
  statSubValue: {
    fontSize: 12,
    color: '#666',
  },
  tabSectionTitle: {
    fontSize: 12,
    fontWeight: '600',
    color: '#888',
    textTransform: 'uppercase',
    letterSpacing: 1,
    marginBottom: 16,
  },
  subjectHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginBottom: 16,
  },
  subjectHeaderDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: theme.blue,
  },
  subjectTitleBold: {
    color: '#fff',
    fontSize: 16,
    fontWeight: '600',
    letterSpacing: 0.5,
  },
  academicCard: { 
    backgroundColor: '#0a0a0a', 
    borderWidth: 1, 
    borderColor: '#222', 
    borderRadius: 16, 
    padding: 16, 
    marginBottom: 16 
  },
  academicHeader: { 
    flexDirection: 'row', 
    justifyContent: 'space-between', 
    alignItems: 'center', 
    marginBottom: 12 
  },
  academicType: { 
    fontSize: 10, 
    fontWeight: 'bold', 
    letterSpacing: 1, 
    textTransform: 'uppercase' 
  },
  academicScoreBadge: { 
    paddingHorizontal: 10, 
    paddingVertical: 4, 
    borderRadius: 6, 
    borderWidth: 1, 
    flexDirection: 'row', 
    alignItems: 'center' 
  },
  academicScoreText: { 
    fontSize: 11, 
    fontWeight: 'bold', 
    fontFamily: Platform.OS === 'ios' ? 'Courier' : 'monospace' 
  },
  academicTitle: { 
    color: '#fff', 
    fontSize: 14, 
    fontWeight: '600', 
    marginBottom: 6 
  },
  academicMetaRow: { 
    flexDirection: 'row', 
    alignItems: 'center', 
    gap: 6, 
    marginBottom: 16 
  },
  academicMetaText: { 
    color: '#666', 
    fontSize: 10, 
    fontFamily: Platform.OS === 'ios' ? 'Courier' : 'monospace' 
  },
  progressBarBg: {
    height: 6,
    backgroundColor: '#222',
    borderRadius: 3,
    overflow: 'hidden',
  },
  progressBarFill: {
    height: '100%',
    borderRadius: 3,
  },
  badge: {
    backgroundColor: 'rgba(59, 130, 246, 0.2)',
    borderWidth: 1,
    borderColor: 'rgba(59, 130, 246, 0.4)',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 4,
  },
  badgeText: {
    color: theme.blue,
    fontSize: 10,
    fontFamily: 'Courier',
  },
  recordItem: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    backgroundColor: 'rgba(0,0,0,0.5)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.05)',
    borderRadius: 8,
    padding: 12,
    marginBottom: 8,
  },
  recordTitle: {
    color: '#fff',
    fontSize: 14,
    fontWeight: '500',
  },
  recordMeta: {
    color: '#888',
    fontSize: 10,
    marginTop: 4,
  },
  scoreBox: {
    backgroundColor: 'rgba(78, 222, 163, 0.1)',
    borderWidth: 1,
    borderColor: 'rgba(78, 222, 163, 0.3)',
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 6,
  },
  scoreText: {
    color: theme.secondary,
    fontSize: 16,
    fontFamily: 'Courier',
    fontWeight: 'bold',
  },
  logItem: {
    backgroundColor: 'rgba(255,255,255,0.05)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.1)',
    borderRadius: 8,
    padding: 16,
    marginBottom: 12,
  },
  logHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 8,
  },
  logDate: {
    color: '#888',
    fontSize: 10,
    fontFamily: 'Courier',
  },
  logText: {
    color: '#ddd',
    fontSize: 14,
    fontStyle: 'italic',
  },
  logAuthor: {
    color: '#666',
    fontSize: 10,
    marginTop: 12,
    borderTopWidth: 1,
    borderTopColor: 'rgba(255,255,255,0.1)',
    paddingTop: 8,
  },
  infoBlock: {
    backgroundColor: 'rgba(255,255,255,0.05)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.1)',
    borderRadius: 12,
    padding: 16,
    marginBottom: 16,
  },
  infoLabel: {
    color: '#888',
    fontSize: 10,
    textTransform: 'uppercase',
    letterSpacing: 1,
  },
  infoValue: {
    color: '#fff',
    fontSize: 16,
    fontWeight: '500',
    marginTop: 4,
  },
  leaveItem: {
    backgroundColor: 'rgba(0,0,0,0.5)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.05)',
    borderRadius: 8,
    padding: 12,
    marginBottom: 8,
  },
  leaveHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 8,
  },
  leaveDate: {
    color: '#fff',
    fontSize: 12,
  },
  leaveStatus: {
    fontSize: 10,
    color: theme.amber,
    borderWidth: 1,
    borderColor: theme.amber,
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 4,
  },
  leaveReason: {
    color: '#888',
    fontSize: 12,
    fontStyle: 'italic',
  }
});
