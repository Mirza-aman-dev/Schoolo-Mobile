import React, { useState, useEffect, useRef } from 'react';
import { 
  View, Text, StyleSheet, TextInput, FlatList, TouchableOpacity, 
  ActivityIndicator, Modal, ScrollView, Dimensions, Platform
, Alert } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Feather, MaterialIcons, FontAwesome5 } from '@expo/vector-icons';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { supabase } from '../../lib/supabase';
import Animated, { FadeInUp, SlideInDown, SlideOutDown, FadeIn, FadeOut } from 'react-native-reanimated';
import { LinearGradient } from 'expo-linear-gradient';

const { width, height } = Dimensions.get('window');

const theme = {
  background: '#050505',
  surface: '#131313',
  surfaceLight: '#1c1b1b',
  primary: '#c3c0ff',
  primaryContainer: '#4f46e5',
  onBackground: '#e5e2e1',
  onSurfaceVariant: '#c7c4d8',
  outline: '#918fa1',
  secondaryFixed: '#4edea3',
  error: '#ffb4ab',
  amber: '#ffb95f',
  glass: 'rgba(23, 23, 23, 0.4)',
};

// --- EXPLY AI CONFIGURATION ---
const GROQ_API_KEY = (process.env.EXPO_PUBLIC_GROQ_API_KEY || '');
const GROQ_URL = "https://api.groq.com/openai/v1/chat/completions";

const generateStudentDiagnostic = async (studentName, dataMatrix) => {
  const systemInstructionText = `
You are 'Exply AI', an elite educational intelligence analytics engine.
Your purpose is to synthesize a student's diverse educational data vectors into a holistic, highly impressive 3-4 sentence executive overview for the School Principal.
Focus areas: Core academic capability, knowledge strengths, attendance trends, behavior commendations/flags, and concrete areas for future performance elevation.
Tone: Definitive, highly professional, analytical, objective, and deeply insightful.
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
        temperature: 0.5,
        max_tokens: 200
      })
    });

    if (!res.ok) throw new Error(`Exply AI Failure: ${res.status}`);
    const responseData = await res.json();
    return responseData?.choices?.[0]?.message?.content || "Ecosystem parameter tracing nominal. Core development benchmarks tracking as anticipated.";
  } catch (error) {
    console.error("Exply AI Pipeline Error:", error);
    return `Holistic synthesis matrix offline. Telemetry confirms a baseline record of ${dataMatrix.totalAssessments} formal assessment matrices and ${dataMatrix.behavioralFlagsCount} behavioral observation points.`;
  }
};

const generateSubjectDeepAnalysis = async (studentName, subject, tests, evaluations) => {
  const systemInstructionText = `
You are 'Exply AI', an elite educational intelligence analytics engine.
The Principal has requested a deep analysis of ${studentName}'s performance in ${subject}.
Synthesize all provided test attempts and teacher evaluations.
Identify the specific topics, concepts, or parts of the lesson that this student is struggling with.
Keep it extremely short, efficient, and professional. Max 3-4 bullet points.
Format your output as a simple list separated by newlines.
Do NOT use asterisks, markdown, or dash symbols. Just write the plain sentence for each point.
  `;

  const userPrompt = `
Data for ${studentName} in ${subject}:
Tests: ${JSON.stringify(tests, null, 2)}
Evaluations: ${JSON.stringify(evaluations, null, 2)}
  `;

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
        temperature: 0.5,
        max_tokens: 300
      })
    });

    if (!res.ok) throw new Error(`Exply AI Failure: ${res.status}`);
    const responseData = await res.json();
    return responseData?.choices?.[0]?.message?.content || "- Insufficient data to form a deep synthesis.";
  } catch (error) {
    console.error("Exply AI Pipeline Error:", error);
    return "- AI Synthesis Engine Offline.\n- Please review tests manually.";
  }
};

const normalizeGender = (g) => {
    if (!g) return null;
    const lower = g.toLowerCase().trim();
    if (lower === 'boy' || lower === 'male' || lower === 'm') return 'Male';
    if (lower === 'girl' || lower === 'female' || lower === 'f') return 'Female';
    return g.charAt(0).toUpperCase() + g.slice(1);
};

export default function StudentsTab({ navigation }) {
  const [currentUser, setCurrentUser] = useState(null);
  const [students, setStudents] = useState([]);
  const [todaysAttendance, setTodaysAttendance] = useState({});
  const [isLoading, setIsLoading] = useState(true);
  
  // Search & Filter
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedGrade, setSelectedGrade] = useState('All');
  const [selectedDivision, setSelectedDivision] = useState('All');
  const [selectedGender, setSelectedGender] = useState('All');
  const [isFilterModalVisible, setIsFilterModalVisible] = useState(false);
  const [calendarDate, setCalendarDate] = useState(new Date());

  // Inspector States
  const [selectedStudent, setSelectedStudent] = useState(null);
  const [isInspectorVisible, setIsInspectorVisible] = useState(false);
  const [drawerTab, setDrawerTab] = useState('overview');
  const [isAnalyticsLoading, setIsAnalyticsLoading] = useState(false);
  const [analytics, setAnalytics] = useState({ attendance: [], remarks: [], leaves: [], academics: [], subjects: [], testAttempts: [] });
  const [showAllRemarks, setShowAllRemarks] = useState(false);
  const [selectedSubjectForDetails, setSelectedSubjectForDetails] = useState(null);
  const [expandedTestId, setExpandedTestId] = useState(null);
  
  // AI Subject Synthesis State
  const [subjectAnalysisState, setSubjectAnalysisState] = useState('idle'); // idle | loading | success
  const [subjectAnalysisData, setSubjectAnalysisData] = useState('');

  // Typewriter State
  const [displayedNarrative, setDisplayedNarrative] = useState("");
  const typewriterIntervalRef = useRef(null);

  useEffect(() => {
    loadData();
    return () => {
        if (typewriterIntervalRef.current) clearInterval(typewriterIntervalRef.current);
    };
  }, []);

  const loadData = async () => {
    setIsLoading(true);
    try {
      const userStr = await AsyncStorage.getItem('currentUser');
      if (userStr) {
        const user = JSON.parse(userStr);
        setCurrentUser(user);
        
        const { data: studentsData } = await supabase
          .from('students')
          .select('*, classes(class_name)')
          .eq('school_id', user.school_id)
          .order('full_name', { ascending: true });

        const { data: parentsData } = await supabase
          .from('parents')
          .select('*')
          .eq('school_id', user.school_id);
          
        const todayStr = new Date().toISOString().split('T')[0];
        const { data: attendanceData } = await supabase
          .from('daily_attendance')
          .select('student_id, status')
          .eq('date', todayStr);

        const attMap = {};
        if (attendanceData) {
            attendanceData.forEach(r => { attMap[r.student_id] = r.status; });
        }
        setTodaysAttendance(attMap);
        
        if (studentsData && parentsData) {
            const mappedStudents = studentsData.map(student => {
                const parentRecord = parentsData.find(p => String(p.student_id) === String(student.id) || String(p.id) === String(student.parent_id));
                return { 
                    ...student, 
                    parentObj: parentRecord || null,
                    gender: normalizeGender(student.gender) 
                };
            });
            setStudents(mappedStudents);
        }
      }
    } catch (error) {
      console.error(error);
    } finally {
      setIsLoading(false);
    }
  };

  const triggerTypewriter = (text) => {
      if (typewriterIntervalRef.current) clearInterval(typewriterIntervalRef.current);
      let currentIndex = 0;
      setDisplayedNarrative(""); 
      
      typewriterIntervalRef.current = setInterval(() => {
          if (currentIndex <= text.length) {
              setDisplayedNarrative(text.substring(0, currentIndex));
              currentIndex++;
          } else {
              clearInterval(typewriterIntervalRef.current);
          }
      }, 15);
  };

  const closeInspector = () => {
    setIsInspectorVisible(false);
    setTimeout(() => {
      setSelectedStudent(null);
      if (typewriterIntervalRef.current) clearInterval(typewriterIntervalRef.current);
    }, 300);
  };

  const inspectStudent = async (student) => {
    setSelectedStudent(student);
    setIsInspectorVisible(true);
    setDrawerTab('overview');
    setShowAllRemarks(false);
    setIsAnalyticsLoading(true);
    setDisplayedNarrative("Exply AI is evaluating holistic student parameters and assembling telemetry...");
    setAnalytics({ attendance: [], remarks: [], leaves: [], academics: [], subjects: [], testAttempts: [] });
    setSelectedSubjectForDetails(null);
    setExpandedTestId(null);

    try {
      const now = new Date();
      const currentMonth = now.getMonth();
      const currentYear = now.getFullYear();
      const firstDayOfMonth = new Date(currentYear, currentMonth, 1).toISOString().split('T')[0];
      const lastDayOfMonth = new Date(currentYear, currentMonth + 1, 0).toISOString().split('T')[0];

      const [attRes, remRes, lvsRes, acaRes, subRes, testRes] = await Promise.all([
        supabase.from('daily_attendance')
          .select('*').eq('student_id', student.id).order('date', { ascending: false }),
        supabase.from('student_remarks')
          .select('*, teachers(full_name)').eq('student_id', student.id).order('created_at', { ascending: false }),
        supabase.from('leave_requests')
          .select('*').eq('student_id', student.id).order('created_at', { ascending: false }),
        supabase.from('academic_records')
          .select('*, teachers(full_name, subject)').eq('student_id', student.id).order('created_at', { ascending: false }),
        supabase.from('class_subjects')
          .select('subject_name').eq('class_id', student.class_id),
        supabase.from('student_test_attempts')
          .select('*, tests(test_name, subject, max_marks)').eq('student_id', student.id).order('created_at', { ascending: false })
      ]);

      const att = attRes.data || [];
      const rem = remRes.data || [];
      const leaves = lvsRes.data || [];
      const academics = acaRes.data || [];
      const subjects = subRes.data || [];
      const testAttempts = testRes.data || [];
      console.log("ACADEMIC RECORDS SAMPLE:", academics[0]);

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

      setAnalytics({ attendance: att, remarks: rem, leaves: leaves, academics: academics, subjects: subjects, testAttempts: testAttempts });
      setIsAnalyticsLoading(false);

      const diagnosticInput = {
          academicAccuracyStrength: aggregateAccuracy + "%",
          totalAssessments: academics.length,
          recentAssessments: academics.slice(0, 3).map(a => `${a.title}: ${a.score_obtained}/${a.total_score}`),
          monthlyAttendancePercent: monthlyAttendancePercent + "%",
          totalAbsencesThisMonth: totalAbsences,
          behavioralFlagsCount: rem.length,
          recentRemarks: rem.slice(0, 3).map(r => `[${r.sentiment}] ${r.category}: ${r.remark_text}`)
      };

      const aiBriefing = await generateStudentDiagnostic(student.full_name, diagnosticInput);
      triggerTypewriter(aiBriefing);
    } catch (e) {
      console.error(e);
      setIsAnalyticsLoading(false);
      triggerTypewriter("Error processing student telemetry. Core databases temporarily unreachable.");
    }
  };

  // --- FILTER EXTRACTION ---
  const availableGrades = new Set();
  const availableDivisions = new Set();
  const availableGenders = new Set();
  
  students.forEach(s => {
      const rawName = (s.classes?.class_name || "").replace(/class/i, '').trim(); 
      const gMatch = rawName.match(/(\d+)/);
      const dMatch = rawName.replace(/\d+/g, '').trim();

      if (gMatch) availableGrades.add(gMatch[0]);
      if (dMatch) availableDivisions.add(dMatch);
      if (s.gender) availableGenders.add(s.gender);
  });

  const handleGenerateSynthesis = async () => {
    if (!selectedSubjectForDetails || !selectedStudent) return;
    setSubjectAnalysisState('loading');
    
    const subjectTests = analytics.testAttempts.filter(a => 
      a.tests?.subject?.toLowerCase() === selectedSubjectForDetails.toLowerCase()
    );
    const subjectAcademics = analytics.academics.filter(a => 
      a.teachers?.subject?.toLowerCase() === selectedSubjectForDetails.toLowerCase() || 
      a.subject?.toLowerCase() === selectedSubjectForDetails.toLowerCase()
    );
    
    const result = await generateSubjectDeepAnalysis(selectedStudent.full_name, selectedSubjectForDetails, subjectTests, subjectAcademics);
    setSubjectAnalysisData(result);
    setSubjectAnalysisState('success');
  };

  const filteredStudents = students.filter(s => {
      const rawName = (s.classes?.class_name || "").replace(/class/i, '').trim();
      const gMatch = rawName.match(/(\d+)/);
      const grade = gMatch ? gMatch[0] : "";
      const div = rawName.replace(/\d+/g, '').trim();

      const gradeMatch = selectedGrade === 'All' || grade === selectedGrade;
      const divMatch = selectedDivision === 'All' || div === selectedDivision;
      const genderMatch = selectedGender === 'All' || s.gender === selectedGender;
      
      const q = searchQuery.toLowerCase();
      const parentNameStr = (s.parentObj?.parent_names || "").toLowerCase();
      const parentPhoneStr = (s.parentObj?.contact_number || "").toLowerCase();
      
      const textMatch = !q || (
          (s.full_name || "").toLowerCase().includes(q) ||
          (s.admission_number || "").toLowerCase().includes(q) ||
          (s.classes?.class_name || "").toLowerCase().includes(q) ||
          parentNameStr.includes(q) || parentPhoneStr.includes(q)
      );

      return gradeMatch && divMatch && genderMatch && textMatch;
  });

  const FilterChip = ({ label, selected, onPress }) => (
    <TouchableOpacity style={[styles.chip, selected && styles.chipSelected]} onPress={onPress}>
      <Text style={[styles.chipText, selected && styles.chipTextSelected]}>{label}</Text>
    </TouchableOpacity>
  );

  const renderAttendanceCalendar = () => {
    const year = calendarDate.getFullYear();
    const month = calendarDate.getMonth();
    const firstDay = new Date(year, month, 1).getDay();
    const daysInMonth = new Date(year, month + 1, 0).getDate();
    const monthName = calendarDate.toLocaleDateString('en-US', { month: 'long', year: 'numeric' });

    const attMap = {};
    analytics.attendance.forEach(a => {
      const d = a.date?.split('T')[0];
      if (d) attMap[d] = a.status;
    });

    const cells = [];
    for (let i = 0; i < firstDay; i++) cells.push(null);
    for (let d = 1; d <= daysInMonth; d++) cells.push(d);

    const changeCalMonth = (offset) => {
      const nd = new Date(calendarDate);
      nd.setMonth(nd.getMonth() + offset);
      setCalendarDate(nd);
    };

    return (
      <View style={styles.calendarContainer}>
        <View style={styles.calendarHeaderRowMain}>
          <TouchableOpacity onPress={() => changeCalMonth(-1)}>
            <Feather name="chevron-left" size={20} color="#888" />
          </TouchableOpacity>
          <Text style={styles.calendarTitle}>{monthName}</Text>
          <TouchableOpacity onPress={() => changeCalMonth(1)}>
            <Feather name="chevron-right" size={20} color="#888" />
          </TouchableOpacity>
        </View>
        <View style={styles.calendarHeaderRow}>
          {['SUN','MON','TUE','WED','THU','FRI','SAT'].map(d => (
            <Text key={d} style={styles.calendarHeaderText}>{d}</Text>
          ))}
        </View>
        <View style={styles.calendarGrid}>
          {cells.map((day, idx) => {
            if (!day) return <View key={`e-${idx}`} style={styles.calendarDayEmpty} />;
            const dateKey = `${year}-${String(month+1).padStart(2,'0')}-${String(day).padStart(2,'0')}`;
            const status = attMap[dateKey];
            let bg = 'transparent'; let tc = '#555';
            if (status === 'Present') { bg = 'rgba(16,185,129,0.2)'; tc = '#34d399'; }
            else if (status === 'Absent') { bg = 'rgba(244,63,94,0.2)'; tc = '#fb7185'; }
            return (
              <View key={dateKey} style={[styles.calendarDay, { backgroundColor: bg, borderRadius: 8 }]}>
                <Text style={[styles.calendarDayText, { color: tc }]}>{day}</Text>
              </View>
            );
          })}
        </View>
        <View style={styles.calendarLegend}>
          <View style={styles.legendItem}><View style={[styles.legendDot, { backgroundColor: '#34d399' }]} /><Text style={styles.legendText}>Present</Text></View>
          <View style={styles.legendItem}><View style={[styles.legendDot, { backgroundColor: '#fb7185' }]} /><Text style={styles.legendText}>Absent</Text></View>
        </View>
      </View>
    );
  };

  const renderStudentCard = ({ item, index }) => {
    const attendanceStatus = todaysAttendance[item.id];
    let dotColor = '#555';
    if (attendanceStatus === 'Present') dotColor = '#34d399';
    else if (attendanceStatus === 'Absent') dotColor = '#f87171';

    const initial = (item.full_name || '?').charAt(0).toUpperCase();
    const className = item.classes?.class_name || 'N/A';
    const admissionNo = item.admission_number || 'N/A';

    return (
      <Animated.View entering={FadeInUp.delay(index * 40).duration(300)}>
        <TouchableOpacity
          style={styles.card}
          onPress={() => inspectStudent(item)}
          activeOpacity={0.8}
        >
          <View style={styles.cardLeft}>
            <View style={styles.avatarPlaceholder}>
              <Text style={styles.avatarText}>{initial}</Text>
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.studentName} numberOfLines={1}>{item.full_name}</Text>
              {item.gender ? (
                <View style={[styles.genderBadge, { alignSelf: 'flex-start', marginBottom: 4 }]}>
                  <Text style={styles.genderBadgeText}>{item.gender}</Text>
                </View>
              ) : null}
              <Text style={styles.studentMeta}>Class {className} • ID: {admissionNo}</Text>
            </View>
          </View>
          <View style={[styles.statusDot, { backgroundColor: dotColor }]} />
        </TouchableOpacity>
      </Animated.View>
    );
  };

  return (
    <SafeAreaView style={styles.container}>
      <View style={styles.appBar}>
        <Text style={styles.appBarTitle}>Schoolo</Text>
        <TouchableOpacity onPress={() => {
          Alert.alert("Sign Out", "Are you sure you want to log out?", [
            { text: "Cancel", style: "cancel" },
            { text: "Log Out", style: "destructive", onPress: async () => {
              await AsyncStorage.removeItem('currentUser');
              navigation.replace('Authentication');
            }}
          ]);
        }}>
          <MaterialIcons name="logout" size={24} color={theme.error || '#ffb4ab'} />
        </TouchableOpacity>
      </View>

      <View style={styles.header}>
        <Text style={styles.pageTitle}>Student Registry</Text>
        <View style={styles.searchRow}>
          <View style={styles.searchContainer}>
            <Feather name="search" size={20} color={theme.outline} style={styles.searchIcon} />
            <TextInput
              style={styles.searchInput}
              placeholder="Search by name, ID, parent..."
              placeholderTextColor={theme.outline}
              value={searchQuery}
              onChangeText={setSearchQuery}
            />
            <TouchableOpacity onPress={() => setIsFilterModalVisible(true)} style={{ padding: 8 }}>
              <Feather name="sliders" size={20} color={theme.outline} />
            </TouchableOpacity>
          </View>
        </View>
      </View>

      {/* Filter Modal */}
      <Modal visible={isFilterModalVisible} transparent animationType="fade" onRequestClose={() => setIsFilterModalVisible(false)}>
        <View style={styles.modalOverlayCenter}>
          <View style={styles.filterModalContent}>
            <View style={styles.filterModalHeader}>
              <Text style={styles.filterModalTitle}>Filters</Text>
              <TouchableOpacity onPress={() => setIsFilterModalVisible(false)}>
                <Feather name="x" size={24} color={theme.onBackground} />
              </TouchableOpacity>
            </View>
            <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ paddingBottom: 20 }}>
              <Text style={styles.filterSectionTitle}>Grade</Text>
              <View style={styles.filterWrap}>
                <FilterChip label="All Grades" selected={selectedGrade === 'All'} onPress={() => setSelectedGrade('All')} />
                {[...availableGrades].sort((a,b) => Number(a)-Number(b)).map(g => (
                  <FilterChip key={`g-${g}`} label={`Grade ${g}`} selected={selectedGrade === g} onPress={() => setSelectedGrade(g)} />
                ))}
              </View>
              <Text style={styles.filterSectionTitle}>Division</Text>
              <View style={styles.filterWrap}>
                <FilterChip label="All Divs" selected={selectedDivision === 'All'} onPress={() => setSelectedDivision('All')} />
                {[...availableDivisions].sort().map(d => (
                  <FilterChip key={`d-${d}`} label={`Div ${d}`} selected={selectedDivision === d} onPress={() => setSelectedDivision(d)} />
                ))}
              </View>
              <Text style={styles.filterSectionTitle}>Gender</Text>
              <View style={styles.filterWrap}>
                <FilterChip label="All Genders" selected={selectedGender === 'All'} onPress={() => setSelectedGender('All')} />
                {[...availableGenders].sort().map(g => (
                  <FilterChip key={`gen-${g}`} label={g} selected={selectedGender === g} onPress={() => setSelectedGender(g)} />
                ))}
              </View>
            </ScrollView>
          </View>
        </View>
      </Modal>

      {isLoading ? (
        <ActivityIndicator size="large" color={theme.primary} style={{ marginTop: 50 }} />
      ) : (
        <FlatList
          data={filteredStudents}
          keyExtractor={item => item.id}
          renderItem={renderStudentCard}
          contentContainerStyle={styles.listContainer}
          showsVerticalScrollIndicator={false}
          ListEmptyComponent={<Text style={styles.emptyText}>No students match your query.</Text>}
        />
      )}

      {/* Deep Inspection Bottom Sheet Modal */}
      <Modal visible={isInspectorVisible} transparent animationType="none" onRequestClose={closeInspector}>
        <View style={styles.modalOverlay}>
          <TouchableOpacity style={{ flex: 1 }} onPress={closeInspector} />
          <Animated.View entering={SlideInDown.duration(300)} exiting={SlideOutDown.duration(300)} style={styles.bottomSheet}>
            {selectedStudent && (
              <View style={styles.sheetContent}>
                <View style={styles.sheetHeader}>
                  <View style={styles.sheetHeaderLeft}>
                    <View style={styles.sheetAvatar}>
                      <Text style={styles.sheetAvatarText}>{selectedStudent.full_name.charAt(0).toUpperCase()}</Text>
                    </View>
                    <View>
                      <Text style={styles.sheetName}>{selectedStudent.full_name}</Text>
                      <Text style={styles.sheetMeta}>Class {selectedStudent.classes?.class_name || 'N/A'} • {selectedStudent.admission_number}</Text>
                    </View>
                  </View>
                  <TouchableOpacity onPress={closeInspector} style={styles.closeButton}>
                    <Feather name="x" size={24} color={theme.onBackground} />
                  </TouchableOpacity>
                </View>

                {isAnalyticsLoading ? (
                  <View style={styles.loadingContainer}>
                    <ActivityIndicator size="small" color={theme.primaryContainer} />
                    <Text style={styles.loadingText}>Assembling student matrix...</Text>
                  </View>
                ) : (
                  <View style={{ flex: 1 }}>
                    <View style={{ marginTop: 16, marginBottom: 8, height: 40 }}>
                      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ paddingHorizontal: 24, gap: 8 }}>
                        <TouchableOpacity onPress={() => setDrawerTab('overview')} style={[styles.tabButton, {flex: 0, paddingHorizontal: 16}, drawerTab === 'overview' && styles.tabButtonActive]}>
                          <Text style={[styles.tabButtonText, drawerTab === 'overview' && styles.tabButtonTextActive]}>OVERVIEW</Text>
                        </TouchableOpacity>
                        <TouchableOpacity onPress={() => setDrawerTab('attendance')} style={[styles.tabButton, {flex: 0, paddingHorizontal: 16}, drawerTab === 'attendance' && styles.tabButtonActive]}>
                          <Text style={[styles.tabButtonText, drawerTab === 'attendance' && styles.tabButtonTextActive]}>ATTENDANCE</Text>
                        </TouchableOpacity>
                        <TouchableOpacity onPress={() => setDrawerTab('academics')} style={[styles.tabButton, {flex: 0, paddingHorizontal: 16}, drawerTab === 'academics' && styles.tabButtonActive]}>
                          <Text style={[styles.tabButtonText, drawerTab === 'academics' && styles.tabButtonTextActive]}>ACADEMICS</Text>
                        </TouchableOpacity>
                        <TouchableOpacity onPress={() => setDrawerTab('subjects')} style={[styles.tabButton, {flex: 0, paddingHorizontal: 16}, drawerTab === 'subjects' && styles.tabButtonActive]}>
                          <Text style={[styles.tabButtonText, drawerTab === 'subjects' && styles.tabButtonTextActive]}>SUBJECTS</Text>
                        </TouchableOpacity>
                      </ScrollView>
                    </View>

                    <ScrollView contentContainerStyle={styles.tabContent} showsVerticalScrollIndicator={false}>
                      
                      {drawerTab === 'overview' && (
                        <Animated.View entering={FadeIn} exiting={FadeOut}>
                          {/* Exply AI Diagnostic Box */}
                          <View style={styles.aiBox}>
                            <LinearGradient colors={['rgba(79, 70, 229, 0.15)', 'transparent']} style={StyleSheet.absoluteFill} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} />
                            <FontAwesome5 name="microchip" size={32} color="rgba(79, 70, 229, 0.2)" style={styles.aiBoxIcon} />
                            <View style={styles.aiHeader}>
                              <FontAwesome5 name="microchip" size={12} color="#818cf8" />
                              <Text style={styles.aiTitle}>EXPLY AI DIAGNOSTIC</Text>
                            </View>
                            <Text style={styles.aiText}>
                              {displayedNarrative}
                              {displayedNarrative.includes("evaluating holistic") && <Text style={{ color: '#818cf8' }}>...</Text>}
                            </Text>
                          </View>

                          {/* Parent Contact */}
                          <View style={styles.sectionBox}>
                            <View style={styles.sectionHeader}>
                              <Feather name="user" size={14} color="#818cf8" />
                              <Text style={styles.sectionTitle}>LINKED GUARDIAN</Text>
                            </View>
                            <View style={styles.innerBox}>
                              <View style={styles.innerRow}>
                                <Text style={styles.innerLabel}>NAME</Text>
                                <Text style={styles.innerValue}>{selectedStudent.parentObj?.parent_names || 'N/A'}</Text>
                              </View>
                              <View style={styles.innerRow}>
                                <Text style={styles.innerLabel}>CONTACT</Text>
                                <Text style={[styles.innerValue, { color: '#818cf8', fontFamily: Platform.OS === 'ios' ? 'Courier' : 'monospace' }]}>{selectedStudent.parentObj?.contact_number || 'N/A'}</Text>
                              </View>
                            </View>
                          </View>

                          {/* Behavioral Remarks */}
                          <View style={styles.sectionBox}>
                            <View style={styles.sectionHeader}>
                              <Feather name="alert-triangle" size={14} color="#fb7185" />
                              <Text style={styles.sectionTitle}>BEHAVIORAL FLAGS</Text>
                            </View>
                            {analytics.remarks.length === 0 ? (
                              <Text style={styles.emptyItalic}>No behavioral remarks found.</Text>
                            ) : (
                              <View>
                                {(showAllRemarks ? analytics.remarks : analytics.remarks.slice(0, 3)).map(rem => (
                                  <View key={rem.id} style={[styles.remarkCard, rem.sentiment === 'Negative' ? styles.remarkCardNegative : styles.remarkCardPositive]}>
                                    <View style={styles.remarkHeader}>
                                      <Text style={[styles.remarkCategory, rem.sentiment === 'Negative' ? {color:'#fb7185'} : {color:'#60a5fa'}]}>{rem.category}</Text>
                                      <Text style={styles.remarkDate}>{new Date(rem.created_at).toLocaleDateString('en-US', {month: 'short', day: 'numeric'})}</Text>
                                    </View>
                                    <Text style={styles.remarkText}>"{rem.remark_text}"</Text>
                                    <Text style={styles.remarkAuthor}>- Reported by {rem.teachers?.full_name || 'Faculty'}</Text>
                                  </View>
                                ))}
                                {analytics.remarks.length > 3 && (
                                  <TouchableOpacity onPress={() => setShowAllRemarks(!showAllRemarks)} style={styles.showMoreBtn}>
                                    <Text style={styles.showMoreText}>{showAllRemarks ? 'Show Less' : `Show ${analytics.remarks.length - 3} More`}</Text>
                                  </TouchableOpacity>
                                )}
                              </View>
                            )}
                          </View>
                        </Animated.View>
                      )}

                      {drawerTab === 'attendance' && (
                        <Animated.View entering={FadeIn} exiting={FadeOut}>
                          {renderAttendanceCalendar()}
                          
                          {analytics.leaves.length > 0 && (
                            <View style={styles.sectionBox}>
                              <View style={styles.sectionHeader}>
                                <Feather name="file-text" size={14} color="#818cf8" />
                                <Text style={styles.sectionTitle}>CURRENT MONTH LEAVES</Text>
                              </View>
                              {analytics.leaves.map(l => (
                                <View key={l.id} style={styles.leaveCard}>
                                  <View style={{ flex: 1, paddingRight: 12 }}>
                                    <Text style={styles.leaveReason}>"{l.reason}"</Text>
                                    <Text style={styles.leaveDate}>{l.start_date} to {l.end_date}</Text>
                                  </View>
                                  <View style={[styles.leaveBadge, l.status === 'Approved' ? styles.leaveBadgeApproved : styles.leaveBadgePending]}>
                                    <Text style={[styles.leaveBadgeText, l.status === 'Approved' ? {color:'#34d399'} : {color:'#fbbf24'}]}>{l.status}</Text>
                                  </View>
                                </View>
                              ))}
                            </View>
                          )}
                        </Animated.View>
                      )}

                      {drawerTab === 'academics' && (
                        <Animated.View entering={FadeIn} exiting={FadeOut}>
                          <View style={styles.sectionHeader}>
                            <Feather name="trending-up" size={14} color="#60a5fa" />
                            <Text style={styles.sectionTitle}>ACADEMIC TRACKING</Text>
                          </View>

                          {analytics.academics.length === 0 ? (
                            <View style={styles.emptyBox}>
                              <Text style={styles.emptyItalic}>No formal academic records available for the current term.</Text>
                            </View>
                          ) : (
                            <View>
                              {Object.entries(
                                analytics.academics.reduce((acc, rec) => {
                                  const sub = rec.teachers?.subject || 'General';
                                  if (!acc[sub]) acc[sub] = [];
                                  acc[sub].push(rec);
                                  return acc;
                                }, {})
                              ).map(([subject, records]) => (
                                <View key={subject} style={{ marginBottom: 24 }}>
                                  <View style={styles.subjectHeaderRow}>
                                    <View style={styles.subjectHeaderDot} />
                                    <Text style={styles.subjectHeader}>{subject}</Text>
                                  </View>
                                  {records.map(rec => {
                                const rawObtained = rec.score_obtained ?? rec.marks_obtained ?? rec.score ?? 0;
                                const rawMax = rec.total_score ?? rec.max_marks ?? 100;
                                const marksObtained = Number(rawObtained) || 0;
                                const maxMarks = Number(rawMax) || 100;
                                const percentage = maxMarks > 0 ? (marksObtained / maxMarks) * 100 : 0;
                                
                                const type = rec.assessment_type || 'Assessment';
                                const title = rec.title || 'Untitled Assessment';
                                const subject = rec.teachers?.subject || 'General';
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
                                        <Text style={[styles.academicScoreText, { color: pColor }]}>{marksObtained} <Text style={{color: '#c7c4d8', fontWeight: 'normal'}}>/ {maxMarks}</Text></Text>
                                      </View>
                                    </View>
                                    <Text style={styles.academicTitle}>{title}</Text>
                                    <View style={styles.academicMetaRow}>
                                      <Feather name="book-open" size={12} color="#666" />
                                      <Text style={styles.academicMetaText}>{subject} • {dateStr}</Text>
                                    </View>
                                    <View style={styles.progressBarBg}>
                                      <View style={[styles.progressBarFill, { width: `${percentage}%`, backgroundColor: pColor }]} />
                                    </View>
                                  </View>
                                );
                              })}
                                </View>
                              ))}
                            </View>
                          )}
                        </Animated.View>
                      )}

                      {drawerTab === 'subjects' && (
                        <Animated.View entering={FadeIn} exiting={FadeOut}>
                           {!selectedSubjectForDetails ? (
                              <View>
                                {analytics.subjects.length === 0 ? (
                                  <View style={styles.emptyBox}>
                                    <Text style={styles.emptyItalic}>No subjects found for this student's class.</Text>
                                  </View>
                                ) : (
                                  <View style={{ gap: 16 }}>
                                    {analytics.subjects.map(s => (
                                      <TouchableOpacity key={s.subject_name} style={styles.subjectCard} onPress={() => setSelectedSubjectForDetails(s.subject_name)}>
                                        <View style={styles.subjectCardContent}>
                                          <FontAwesome5 name="book" size={20} color={theme.primary} />
                                          <Text style={styles.subjectCardTitle}>{s.subject_name}</Text>
                                        </View>
                                        <Feather name="chevron-right" size={20} color={theme.onSurfaceVariant} />
                                      </TouchableOpacity>
                                    ))}
                                  </View>
                                )}
                              </View>
                           ) : (
                              <View>
                                <TouchableOpacity style={{flexDirection: 'row', alignItems: 'center', marginBottom: 20}} onPress={() => setSelectedSubjectForDetails(null)}>
                                  <Feather name="arrow-left" size={16} color="#eee" />
                                  <Text style={{color: '#eee', marginLeft: 8, fontWeight: '600'}}>Back to Subjects</Text>
                                </TouchableOpacity>

                                <Text style={{fontSize: 24, fontWeight: 'bold', color: theme.onBackground, marginBottom: 24}}>{selectedSubjectForDetails} Analysis</Text>
                                
                                {/* AI Subject Synthesis */}
                                <View style={styles.sectionBox}>
                                  <View style={styles.sectionHeader}>
                                    <MaterialIcons name="psychology" size={14} color="#818cf8" />
                                    <Text style={styles.sectionTitle}>EXPLY AI SUBJECT SYNTHESIS</Text>
                                  </View>
                                  
                                  {subjectAnalysisState === 'idle' && (
                                    <View style={{alignItems: 'center', marginVertical: 12}}>
                                      <Text style={{color: theme.onSurfaceVariant, fontSize: 13, textAlign: 'center', marginBottom: 12}}>
                                        Generate a holistic AI diagnosis of specific knowledge gaps based on all tests and teacher evaluations.
                                      </Text>
                                      <TouchableOpacity style={{backgroundColor: theme.primaryContainer, paddingHorizontal: 16, paddingVertical: 10, borderRadius: 8}} onPress={handleGenerateSynthesis}>
                                        <Text style={{color: '#fff', fontWeight: 'bold'}}>Synthesize Gaps</Text>
                                      </TouchableOpacity>
                                    </View>
                                  )}
                                  
                                  {subjectAnalysisState === 'loading' && (
                                    <View style={{alignItems: 'center', marginVertical: 20}}>
                                      <ActivityIndicator size="small" color={theme.primary} />
                                      <Text style={{color: theme.primary, marginTop: 12, fontSize: 13}}>Synthesizing Deep Analysis...</Text>
                                    </View>
                                  )}
                                  
                                  {subjectAnalysisState === 'success' && (
                                    <View style={{backgroundColor: 'rgba(99, 102, 241, 0.05)', padding: 16, borderRadius: 12, marginTop: 8, borderWidth: 1, borderColor: 'rgba(99, 102, 241, 0.2)'}}>
                                      <Text style={{color: theme.primary, fontSize: 12, fontWeight: 'bold', marginBottom: 16, textTransform: 'uppercase', letterSpacing: 1}}>Identified Knowledge Gaps</Text>
                                      
                                      {subjectAnalysisData.split('\n').filter(line => line.trim().length > 0).map((line, idx) => {
                                        const cleanLine = line.replace(/^[-*•]\s*/, '').trim();
                                        if (!cleanLine) return null;
                                        
                                        return (
                                          <View key={idx} style={{flexDirection: 'row', alignItems: 'flex-start', marginBottom: 12}}>
                                            <MaterialIcons name="error-outline" size={16} color={theme.error} style={{marginTop: 2, marginRight: 10}} />
                                            <Text style={{color: '#ffffff', fontSize: 14, lineHeight: 22, flex: 1}}>{cleanLine}</Text>
                                          </View>
                                        );
                                      })}

                                      <TouchableOpacity style={{alignSelf: 'flex-end', marginTop: 16, backgroundColor: 'rgba(99, 102, 241, 0.15)', paddingHorizontal: 16, paddingVertical: 8, borderRadius: 8, borderWidth: 1, borderColor: 'rgba(99, 102, 241, 0.4)'}} onPress={() => setSubjectAnalysisState('idle')}>
                                        <Text style={{color: theme.primary, fontSize: 13, fontWeight: 'bold'}}>Reset Synthesis</Text>
                                      </TouchableOpacity>
                                    </View>
                                  )}
                                </View>

                                {/* 1. Class Tests Section */}
                                <View style={styles.sectionBox}>
                                  <View style={styles.sectionHeader}>
                                    <FontAwesome5 name="laptop-code" size={14} color="#818cf8" />
                                    <Text style={styles.sectionTitle}>EXPLY AI ONLINE TESTS</Text>
                                  </View>
                                  {(() => {
                                      const subjectTests = analytics.testAttempts.filter(a => 
                                          a.tests?.subject?.toLowerCase() === selectedSubjectForDetails.toLowerCase()
                                      );
                                      if(subjectTests.length === 0) return <Text style={styles.emptyItalic}>No online test attempts for this subject.</Text>;
                                      
                                      return subjectTests.map(attempt => {
                                          const rawScore = attempt.total_marks || 0;
                                          const maxScore = attempt.tests?.max_marks || 100;
                                          
                                          return (
                                            <View key={attempt.id} style={[styles.testAttemptCard, { marginBottom: 12 }]}>
                                               <View style={{flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center'}}>
                                                  <View style={{flex: 1}}>
                                                    <Text style={styles.testName}>{attempt.tests?.test_name || 'Class Test'}</Text>
                                                    <Text style={styles.testDate}>{new Date(attempt.created_at).toLocaleDateString()}</Text>
                                                  </View>
                                                  <View style={{alignItems: 'flex-end'}}>
                                                    <Text style={[styles.testScore, {color: (rawScore/maxScore) >= 0.4 ? '#10b981' : '#f43f5e'}]}>{rawScore} / {maxScore}</Text>
                                                  </View>
                                               </View>
                                            </View>
                                          );
                                      });
                                  })()}
                                </View>

                                {/* 2. Academic Entries */}
                                <View style={styles.sectionBox}>
                                  <View style={styles.sectionHeader}>
                                    <Feather name="edit-3" size={14} color="#f59e0b" />
                                    <Text style={styles.sectionTitle}>TEACHER EVALUATIONS</Text>
                                  </View>
                                  {(() => {
                                      const subjectAcademics = analytics.academics.filter(a => 
                                          a.teachers?.subject?.toLowerCase() === selectedSubjectForDetails.toLowerCase() || 
                                          a.subject?.toLowerCase() === selectedSubjectForDetails.toLowerCase()
                                      );
                                      if(subjectAcademics.length === 0) return <Text style={styles.emptyItalic}>No manual entries for this subject.</Text>;
                                      
                                      return subjectAcademics.map(rec => {
                                          const obtained = rec.score_obtained ?? rec.marks_obtained ?? rec.score ?? 0;
                                          const max = rec.total_score ?? rec.max_marks ?? 100;
                                          return (
                                            <View key={rec.id} style={styles.testAttemptCard}>
                                              <View style={{flexDirection: 'row', justifyContent: 'space-between'}}>
                                                <Text style={styles.testName}>{rec.title || rec.assessment_type || 'Evaluation'}</Text>
                                                <Text style={[styles.testScore, {color: '#fff'}]}>{obtained} / {max}</Text>
                                              </View>
                                              {rec.remarks && <Text style={[styles.remedialQ, {marginTop: 8}]}>Teacher Note: {rec.remarks}</Text>}
                                            </View>
                                          );
                                      });
                                  })()}
                                </View>

                              </View>
                           )}
                        </Animated.View>
                      )}

                    </ScrollView>
                  </View>
                )}
              </View>
            )}
          </Animated.View>
        </View>
      </Modal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: theme.background },
  appBar: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingHorizontal: 24, paddingVertical: 16 },
  appBarTitle: { fontSize: 20, fontWeight: '700', color: theme.onBackground, letterSpacing: 0.5 },
  header: { paddingHorizontal: 24, paddingBottom: 16 },
  pageTitle: { fontSize: 32, fontWeight: 'bold', color: '#fff', marginBottom: 20 },
  searchRow: { flexDirection: 'row', gap: 12 },
  searchContainer: { flex: 1, flexDirection: 'row', alignItems: 'center', backgroundColor: theme.surfaceLight, borderRadius: 16, paddingHorizontal: 16, height: 56, borderWidth: 1, borderColor: 'rgba(255,255,255,0.05)' },
  searchIcon: { marginRight: 12 },
  searchInput: { flex: 1, color: '#fff', fontSize: 16, height: '100%' },
  
  filterScroll: { paddingHorizontal: 24, paddingBottom: 24, gap: 8 },
  chip: { paddingHorizontal: 16, paddingVertical: 8, borderRadius: 20, backgroundColor: theme.surfaceLight, borderWidth: 1, borderColor: 'rgba(255,255,255,0.05)', justifyContent: 'center' },
  chipSelected: { backgroundColor: 'rgba(79, 70, 229, 0.2)', borderColor: 'rgba(79, 70, 229, 0.5)' },
  chipText: { color: theme.outline, fontSize: 13, fontWeight: '500' },
  chipTextSelected: { color: '#818cf8', fontWeight: 'bold' },
  chipDivider: { width: 1, height: 20, backgroundColor: '#333', alignSelf: 'center', marginHorizontal: 4 },

  listContainer: { paddingHorizontal: 24, paddingBottom: 100, gap: 12 },
  card: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', backgroundColor: theme.surfaceLight, padding: 16, borderRadius: 20, borderWidth: 1, borderColor: 'rgba(255,255,255,0.03)' },
  cardLeft: { flexDirection: 'row', alignItems: 'center', flex: 1 },
  avatarPlaceholder: { width: 48, height: 48, borderRadius: 24, backgroundColor: theme.surface, justifyContent: 'center', alignItems: 'center', marginRight: 16, borderWidth: 1, borderColor: 'rgba(255,255,255,0.05)' },
  avatarText: { color: '#c7c4d8', fontSize: 18, fontWeight: '600' },
  studentName: { color: '#fff', fontSize: 16, fontWeight: '600', marginBottom: 4 },
  genderBadge: { borderWidth: 1, borderColor: '#333', borderRadius: 4, paddingHorizontal: 4, paddingVertical: 1 },
  genderBadgeText: { color: '#c7c4d8', fontSize: 10, fontWeight: 'bold' },
  studentMeta: { color: theme.outline, fontSize: 12, fontFamily: Platform.OS === 'ios' ? 'Courier' : 'monospace' },
  statusDot: { width: 10, height: 10, borderRadius: 5 },
  emptyText: { textAlign: 'center', color: theme.outline, marginTop: 40, fontStyle: 'italic' },

  // Inspector Modal
  modalOverlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.6)', justifyContent: 'flex-end' },
  bottomSheet: { backgroundColor: '#0a0a0a', borderTopLeftRadius: 32, borderTopRightRadius: 32, height: height * 0.85, borderWidth: 1, borderColor: '#222' },
  sheetContent: { flex: 1 },
  sheetHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', pading: 24, paddingHorizontal: 24, paddingTop: 24, paddingBottom: 16, backgroundColor: 'rgba(16,185,129,0.05)', borderBottomWidth: 1, borderBottomColor: '#222', borderTopLeftRadius: 32, borderTopRightRadius: 32 },
  sheetHeaderLeft: { flexDirection: 'row', alignItems: 'center', flex: 1 },
  sheetAvatar: { width: 56, height: 56, borderRadius: 28, backgroundColor: 'rgba(16,185,129,0.1)', justifyContent: 'center', alignItems: 'center', marginRight: 16, borderWidth: 1, borderColor: 'rgba(16,185,129,0.3)' },
  sheetAvatarText: { color: '#34d399', fontSize: 24, fontWeight: '600' },
  sheetName: { color: '#fff', fontSize: 20, fontWeight: 'bold', marginBottom: 4 },
  sheetMeta: { color: theme.outline, fontSize: 12, fontFamily: Platform.OS === 'ios' ? 'Courier' : 'monospace' },
  closeButton: { padding: 8, backgroundColor: theme.surface, borderRadius: 20 },
  loadingContainer: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  loadingText: { color: theme.outline, marginTop: 16, fontFamily: Platform.OS === 'ios' ? 'Courier' : 'monospace', fontSize: 12 },

  // Tabs
  tabBar: { flexDirection: 'row', paddingHorizontal: 24, marginTop: 16, marginBottom: 8, gap: 8 },
  tabButton: { flex: 1, paddingVertical: 10, alignItems: 'center', borderRadius: 8, borderWidth: 1, borderColor: '#222', backgroundColor: '#111' },
  tabButtonActive: { backgroundColor: 'rgba(16,185,129,0.1)', borderColor: 'rgba(16,185,129,0.3)' },
  tabButtonText: { color: '#a1a1aa', fontSize: 10, fontWeight: 'bold', letterSpacing: 1 },
  tabButtonTextActive: { color: '#34d399' },
  tabContent: { padding: 24, paddingBottom: 100 },

  // Shared Inspector Styles
  sectionBox: { backgroundColor: '#0a0a0a', borderWidth: 1, borderColor: '#222', borderRadius: 20, padding: 20, marginBottom: 20 },
  sectionHeader: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 16 },
  sectionTitle: { color: '#c7c4d8', fontSize: 12, fontWeight: 'bold', letterSpacing: 1 },
  emptyItalic: { color: '#a1a1aa', fontSize: 12, fontStyle: 'italic' },
  emptyBox: { backgroundColor: '#0a0a0a', borderWidth: 1, borderColor: '#222', borderStyle: 'dashed', borderRadius: 16, padding: 24, alignItems: 'center' },

  // Overview
  aiBox: { backgroundColor: '#000', borderWidth: 1, borderColor: 'rgba(79, 70, 229, 0.3)', borderRadius: 20, padding: 20, marginBottom: 20, overflow: 'hidden' },
  aiBoxIcon: { position: 'absolute', right: 20, top: 20 },
  aiHeader: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 12 },
  aiTitle: { color: '#818cf8', fontSize: 10, fontWeight: 'bold', letterSpacing: 2 },
  aiText: { color: '#ccc', fontSize: 13, lineHeight: 20, fontWeight: '300' },
  innerBox: { backgroundColor: '#111', borderWidth: 1, borderColor: '#222', borderRadius: 12, padding: 12 },
  innerRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingVertical: 4 },
  innerLabel: { color: '#a1a1aa', fontSize: 10, fontWeight: 'bold', letterSpacing: 1 },
  innerValue: { color: '#eee', fontSize: 12 },
  remarkCard: { padding: 16, borderRadius: 16, borderWidth: 1, marginBottom: 12 },
  remarkCardNegative: { backgroundColor: 'rgba(244, 63, 94, 0.05)', borderColor: 'rgba(244, 63, 94, 0.2)' },
  remarkCardPositive: { backgroundColor: 'rgba(59, 130, 246, 0.05)', borderColor: 'rgba(59, 130, 246, 0.2)' },
  remarkHeader: { flexDirection: 'row', justifyContent: 'space-between', marginBottom: 8 },
  remarkCategory: { fontSize: 10, fontWeight: 'bold', letterSpacing: 1 },
  remarkDate: { color: '#a1a1aa', fontSize: 10, fontFamily: Platform.OS === 'ios' ? 'Courier' : 'monospace' },
  remarkText: { color: '#ccc', fontSize: 13, fontStyle: 'italic', lineHeight: 18 },
  remarkAuthor: { color: '#a1a1aa', fontSize: 10, textAlign: 'right', marginTop: 12 },
  showMoreBtn: { paddingVertical: 12, alignItems: 'center', backgroundColor: '#111', borderRadius: 12, borderWidth: 1, borderColor: '#222' },
  showMoreText: { color: '#c7c4d8', fontSize: 12, fontWeight: '600' },

  // Attendance Calendar
  calendarContainer: { backgroundColor: '#0a0a0a', borderWidth: 1, borderColor: '#222', borderRadius: 20, padding: 20, marginBottom: 20 },
  calendarTitle: { color: '#fff', fontSize: 14, fontWeight: '600', textAlign: 'center', marginBottom: 16 },
  calendarHeaderRow: { flexDirection: 'row', justifyContent: 'space-between', marginBottom: 8 },
  calendarHeaderText: { flex: 1, textAlign: 'center', color: '#a1a1aa', fontSize: 10, fontWeight: 'bold', textTransform: 'uppercase' },
  calendarGrid: { flexDirection: 'row', flexWrap: 'wrap' },
  calendarDayEmpty: { width: '14.28%', height: 40 },
  calendarDay: { width: '14.28%', height: 40, justifyContent: 'center', alignItems: 'center', padding: 2 },
  calendarDayText: { fontSize: 12, fontFamily: Platform.OS === 'ios' ? 'Courier' : 'monospace' },
  calendarLegend: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: 16, marginTop: 24 },
  legendItem: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  legendDot: { width: 8, height: 8, borderRadius: 4 },
  legendText: { color: '#a1a1aa', fontSize: 10, fontWeight: '600' },
  leaveCard: { backgroundColor: '#111', borderWidth: 1, borderColor: '#222', padding: 12, borderRadius: 12, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 },
  leaveReason: { color: '#eee', fontSize: 12, marginBottom: 4 },
  leaveDate: { color: '#a1a1aa', fontSize: 10, fontFamily: Platform.OS === 'ios' ? 'Courier' : 'monospace' },
  leaveBadge: { paddingHorizontal: 8, paddingVertical: 4, borderRadius: 6, borderWidth: 1 },
  leaveBadgeApproved: { backgroundColor: 'rgba(16,185,129,0.1)', borderColor: 'rgba(16,185,129,0.3)' },
  leaveBadgePending: { backgroundColor: 'rgba(245,158,11,0.1)', borderColor: 'rgba(245,158,11,0.3)' },
  leaveBadgeText: { fontSize: 9, fontWeight: 'bold', letterSpacing: 1, textTransform: 'uppercase' },

  // Academics
  academicCard: { backgroundColor: '#0a0a0a', borderWidth: 1, borderColor: '#222', borderRadius: 16, padding: 16, marginBottom: 16 },
  academicHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 },
  academicType: { fontSize: 10, fontWeight: 'bold', letterSpacing: 1, textTransform: 'uppercase' },
  academicScoreBadge: { paddingHorizontal: 10, paddingVertical: 4, borderRadius: 6, borderWidth: 1, flexDirection: 'row', alignItems: 'center' },
  academicScoreText: { fontSize: 11, fontWeight: 'bold', fontFamily: Platform.OS === 'ios' ? 'Courier' : 'monospace' },
  academicTitle: { color: '#fff', fontSize: 14, fontWeight: '600', marginBottom: 6 },
  academicMetaRow: { flexDirection: 'row', alignItems: 'center', gap: 6, marginBottom: 12 },
  academicMetaText: { color: theme.onSurfaceVariant, fontSize: 13 },
  progressBarBg: { height: 6, backgroundColor: 'rgba(255,255,255,0.05)', borderRadius: 3, overflow: 'hidden' },
  progressBarFill: { height: '100%', borderRadius: 3 },
  
  // Subject Tab Styles
  subjectCard: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', backgroundColor: theme.surfaceLight, padding: 20, borderRadius: 16, borderWidth: 1, borderColor: 'rgba(255,255,255,0.05)' },
  subjectCardContent: { flexDirection: 'row', alignItems: 'center', gap: 16 },
  subjectCardTitle: { color: theme.onBackground, fontSize: 18, fontWeight: '600' },
  testAttemptCard: { backgroundColor: 'rgba(255,255,255,0.03)', padding: 16, borderRadius: 12, marginBottom: 12, borderWidth: 1, borderColor: 'rgba(255,255,255,0.05)' },
  testName: { color: theme.onBackground, fontSize: 16, fontWeight: '600', marginBottom: 4 },
  testDate: { color: theme.onSurfaceVariant, fontSize: 12 },
  testScore: { fontSize: 16, fontWeight: '700' },
  expandedTestBox: { marginTop: 16, borderTopWidth: 1, borderTopColor: 'rgba(255,255,255,0.05)', paddingTop: 16 },
  remedialBox: { backgroundColor: 'rgba(0,0,0,0.2)', padding: 12, borderRadius: 8, marginBottom: 12 },
  remedialQ: { color: theme.onBackground, fontSize: 14, fontWeight: '500', marginBottom: 8, lineHeight: 20 },
  remedialRow: { flexDirection: 'row', marginTop: 4, gap: 8 },
  remedialLabel: { color: theme.onSurfaceVariant, fontSize: 13, width: 120 },
  remedialValue: { color: theme.onBackground, fontSize: 13, flex: 1, lineHeight: 18 },

  // New Styles
  modalOverlayCenter: { flex: 1, backgroundColor: 'rgba(0,0,0,0.7)', justifyContent: 'center', padding: 24 },
  filterModalContent: { backgroundColor: '#131313', borderRadius: 24, padding: 24, maxHeight: height * 0.7, borderWidth: 1, borderColor: '#333' },
  filterModalHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 20 },
  filterModalTitle: { color: '#fff', fontSize: 20, fontWeight: 'bold' },
  filterSectionTitle: { color: '#c7c4d8', fontSize: 12, fontWeight: 'bold', textTransform: 'uppercase', marginBottom: 12, marginTop: 16 },
  filterWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  subjectHeaderRow: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 12 },
  subjectHeaderDot: { width: 6, height: 6, borderRadius: 3, backgroundColor: '#60a5fa' },
  subjectHeader: { color: '#fff', fontSize: 16, fontWeight: 'bold' },
  calendarHeaderRowMain: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16 },
});
