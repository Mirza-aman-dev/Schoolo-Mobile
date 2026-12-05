import React, { useState, useEffect, useRef } from 'react';
import { 
  View, Text, StyleSheet, TextInput, FlatList, TouchableOpacity, 
  ActivityIndicator, Modal, ScrollView, Alert 
} from 'react-native';
import { Feather, MaterialIcons, Ionicons } from '@expo/vector-icons';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { supabase } from '../../lib/supabase';
import CustomDatePicker from '../../components/CustomDatePicker';
import Animated, { FadeInUp, SlideInDown, SlideOutDown } from 'react-native-reanimated';
import { SafeAreaView } from 'react-native-safe-area-context';

const GROQ_API_KEY = process.env.EXPO_PUBLIC_GROQ_API_KEY;
const GROQ_URL = process.env.EXPO_PUBLIC_GROQ_URL;

const generateTeacherDiagnostic = async (teacherName, metrics) => {
  const systemInstructionText = `
You are 'Exply AI', an advanced executive diagnostic engine.
Your task is to analyze the provided operational data for a teacher (${teacherName}) and generate a concise 3-4 sentence performance diagnostic.
Highlight their capabilities, strengths, and any potential weak points based strictly on their module logs, lesson plans, and leave data.
Tone: Highly professional, analytical, objective, and executive.
Rules:
1. Do not use markdown formatting.
2. Output plain conversational text only.
3. Keep it strictly under 60 words.
  `;

  const userPrompt = `Here is the raw operational data for ${teacherName}:\n${JSON.stringify(metrics, null, 2)}`;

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
        max_tokens: 150
      })
    });
    if (!res.ok) throw new Error(`Engine Failure: ${res.status}`);
    const data = await res.json();
    return data?.choices?.[0]?.message?.content || "Diagnostic data nominal. Awaiting further operational input.";
  } catch (error) {
    console.error("Exply Synthesis Pipeline Rejection:", error);
    return `Ecosystem diagnostic engine offline. Standard telemetry indicates ${metrics.modulesPreparedTotal} modules prepared.`;
  }
};

const generateSecurePassword = () => {
  const chars = "abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789!@#$";
  return Array.from({ length: 10 }, () => chars[Math.floor(Math.random() * chars.length)]).join('');
};

const theme = {
  background: '#131313',
  surface: '#201f1f',
  primary: '#c3c0ff',
  onBackground: '#e5e2e1',
  outline: '#918fa1',
  secondaryFixed: '#4edea3',
  tertiary: '#ffb95f',
  glass: 'rgba(31, 31, 31, 0.8)',
};

// Typewriter Effect Component
const TypewriterText = ({ text, delay = 20, style }) => {
  const [displayedText, setDisplayedText] = useState('');
  
  useEffect(() => {
    setDisplayedText('');
    let currentIndex = 0;
    
    // Only start typing if text isn't a loading string
    if (text.includes("Exply AI is analyzing")) {
      setDisplayedText(text);
      return;
    }

    const timer = setInterval(() => {
      if (currentIndex <= text.length) {
        setDisplayedText(text.substring(0, currentIndex));
        currentIndex++;
      } else {
        clearInterval(timer);
      }
    }, delay);
    
    return () => clearInterval(timer);
  }, [text, delay]);

  return <Text style={style}>{displayedText}</Text>;
};


export default function TeachersTab({ navigation }) {
  const [hmData, setHmData] = useState(null);
  const [teachers, setTeachers] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [currentUser, setCurrentUser] = useState(null);

  // HM Mutation States
  const [isAppointHMOpen, setIsAppointHMOpen] = useState(false);
  const [isEditHMOpen, setIsEditHMOpen] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [hmForm, setHmForm] = useState({ full_name: '', phone_number: '', dob: '' });
  const [newCredentials, setNewCredentials] = useState(null);

  // Inspector States
  const [selectedTeacher, setSelectedTeacher] = useState(null);
  const [isInspectorVisible, setIsInspectorVisible] = useState(false);
  const [drawerTab, setDrawerTab] = useState('overview');
  const [moduleSearch, setModuleSearch] = useState('');
  const [isAnalyticsLoading, setIsAnalyticsLoading] = useState(false);
  const [analytics, setAnalytics] = useState({
    leaves: [],
    modules: [],
    lessons: [],
    narrative: ''
  });

  useEffect(() => {
    loadUserAndData();
  }, []);

  const loadUserAndData = async () => {
    setIsLoading(true);
    try {
      const userStr = await AsyncStorage.getItem('currentUser');
      if (userStr) {
        const user = JSON.parse(userStr);
        setCurrentUser(user);
        
        // Load HM
        const { data: hm } = await supabase
          .from('head_masters')
          .select('*')
          .eq('school_id', user.school_id)
          .maybeSingle();
        setHmData(hm);

        // Load Teachers
        const { data: staff } = await supabase
          .from('teachers')
          .select('*')
          .eq('school_id', user.school_id)
          .order('full_name', { ascending: true });
        
        if (staff) setTeachers(staff);
      }
    } catch (error) {
      console.error(error);
    } finally {
      setIsLoading(false);
    }
  };

  const handleAppointHM = async () => {
    setIsSubmitting(true);
    const generatedUsername = `hm.${currentUser.school_id.toLowerCase()}@schoolo.com`;
    const generatedPassword = generateSecurePassword();

    const { data, error } = await supabase.from('head_masters').insert([{
        school_id: currentUser.school_id, 
        full_name: hmForm.full_name, 
        phone_number: hmForm.phone_number,
        dob: hmForm.dob, 
        username: generatedUsername, 
        access_password: generatedPassword
    }]).select();

    if (error) {
      alert(`Failed to appoint HM: ${error.message}`);
    } else {
      setHmData(data[0]);
      setNewCredentials({ name: hmForm.full_name, username: generatedUsername, password: generatedPassword });
      setIsAppointHMOpen(false);
      setHmForm({ full_name: '', phone_number: '', dob: '' });
    }
    setIsSubmitting(false);
  };

  const handleUpdateHM = async () => {
    setIsSubmitting(true);
    const { data, error } = await supabase.from('head_masters').update({
        full_name: hmForm.full_name, 
        phone_number: hmForm.phone_number, 
        dob: hmForm.dob
    }).eq('id', hmData.id).select();

    if (error) {
      alert(`Failed to update leadership metrics: ${error.message}`);
    } else {
      setHmData(data[0]);
      setIsEditHMOpen(false);
      setHmForm({ full_name: '', phone_number: '', dob: '' });
    }
    setIsSubmitting(false);
  };

  const openHMEdit = () => {
    setHmForm({ full_name: hmData.full_name, phone_number: hmData.phone_number, dob: hmData.dob || '' });
    setIsEditHMOpen(true);
  };

  const inspectTeacher = async (teacher) => {
    setSelectedTeacher(teacher);
    setIsInspectorVisible(true);
    setDrawerTab('overview');
    setIsAnalyticsLoading(true);
    setAnalytics({ leaves: [], modules: [], lessons: [], narrative: "Exply AI is analyzing academic footprints..." });

    try {
      const now = new Date();
      const currentMonth = now.getMonth();
      const currentYear = now.getFullYear();

      // Leaves
      const { data: allLeaves } = await supabase
        .from('teacher_leaves')
        .select('*')
        .eq('teacher_id', teacher.id)
        .order('created_at', { ascending: false });
      
      const currentMonthLeaves = (allLeaves || []).filter(l => {
        if (!l.leave_date) return false;
        const d = new Date(l.leave_date);
        return d.getMonth() === currentMonth && d.getFullYear() === currentYear;
      });

      // Modules
      const { data: moduleLogs } = await supabase
        .from('class_period_logs')
        .select('*, classes(class_name)')
        .eq('teacher_id', teacher.id)
        .order('log_date', { ascending: false });

      // Lessons
      const { data: lessonPlans } = await supabase
        .from('lesson_plans')
        .select('*')
        .eq('teacher_id', teacher.id)
        .order('created_at', { ascending: false });
      const approvedLessons = (lessonPlans || []).filter(lp => lp.status === 'Approved' || lp.is_approved === true);

      setAnalytics(prev => ({
        ...prev,
        leaves: currentMonthLeaves,
        modules: moduleLogs || [],
        lessons: approvedLessons
      }));
      setIsAnalyticsLoading(false);

      const aiMetrics = {
        modulesPreparedTotal: moduleLogs ? moduleLogs.length : 0,
        approvedLessonPlansCount: approvedLessons.length,
        leavesTakenThisMonth: currentMonthLeaves.length
      };

      const aiText = await generateTeacherDiagnostic(teacher.full_name, aiMetrics);
      setAnalytics(prev => ({ ...prev, narrative: aiText }));

    } catch (e) {
      console.error(e);
      setIsAnalyticsLoading(false);
    }
  };

  const filteredTeachers = teachers.filter(t => {
    const query = searchQuery.toLowerCase();
    return (
      t.full_name?.toLowerCase().includes(query) || 
      t.subject?.toLowerCase().includes(query) || 
      t.employee_id?.toLowerCase().includes(query) || 
      t.email?.toLowerCase().includes(query)
    );
  });

  const renderHMModal = (visible, setVisible, isEdit) => (
    <Modal visible={visible} transparent animationType="fade">
      <View style={styles.modalOverlay}>
        <View style={styles.modalContent}>
          <View style={styles.modalHeader}>
            <Text style={styles.modalTitle}>{isEdit ? 'Edit Leadership' : 'Appoint Head Master'}</Text>
            <TouchableOpacity onPress={() => setVisible(false)}>
              <Feather name="x" size={24} color={theme.outline} />
            </TouchableOpacity>
          </View>
          
          <View style={styles.formGroup}>
            <Text style={styles.label}>Full Name</Text>
            <TextInput 
              style={styles.input}
              value={hmForm.full_name}
              onChangeText={(t) => setHmForm({...hmForm, full_name: t})}
              placeholder="e.g. John Doe"
              placeholderTextColor={theme.outline}
            />
          </View>
          
          <View style={styles.formGroup}>
            <Text style={styles.label}>Phone Number</Text>
            <TextInput 
              style={styles.input}
              value={hmForm.phone_number}
              onChangeText={(t) => setHmForm({...hmForm, phone_number: t})}
              placeholder="e.g. +1234567890"
              placeholderTextColor={theme.outline}
              keyboardType="phone-pad"
            />
          </View>
          
          <View style={styles.formGroup}>
            <Text style={styles.label}>Date of Birth</Text>
            <CustomDatePicker 
              value={hmForm.dob}
              onChange={(t) => setHmForm({...hmForm, dob: t})}
              placeholder="Select Date"
            />
          </View>

          <TouchableOpacity style={styles.submitBtn} onPress={isEdit ? handleUpdateHM : handleAppointHM}>
            {isSubmitting ? (
              <ActivityIndicator size="small" color="#000" />
            ) : (
              <Text style={styles.submitBtnText}>{isEdit ? 'Update HM' : 'Appoint HM'}</Text>
            )}
          </TouchableOpacity>
        </View>
      </View>
    </Modal>
  );

  const renderTeacherCard = ({ item, index }) => (
    <Animated.View entering={FadeInUp.delay(index * 100).springify()}>
      <TouchableOpacity style={styles.card} onPress={() => inspectTeacher(item)}>
        <View style={styles.cardLeft}>
          <View style={styles.avatarPlaceholder}>
            <Text style={styles.avatarText}>{item.full_name ? item.full_name.charAt(0).toUpperCase() : '?'}</Text>
          </View>
          <View>
            <Text style={styles.teacherName}>{item.full_name}</Text>
            <Text style={styles.teacherSubject}>{item.subject || 'Unassigned'} • {item.employee_id}</Text>
          </View>
        </View>
        <Feather name="chevron-right" size={20} color={theme.outline} />
      </TouchableOpacity>
    </Animated.View>
  );

  return (
    <SafeAreaView style={styles.container}>


      <ScrollView contentContainerStyle={styles.scrollContent} showsVerticalScrollIndicator={false}>
        <View style={styles.header}>
          <Text style={styles.pageTitle}>Teachers</Text>
        </View>

        {isLoading ? (
          <ActivityIndicator size="large" color={theme.primary} style={{ marginTop: 50 }} />
        ) : !hmData ? (
          /* Operations Halted View */
          <Animated.View entering={FadeInUp} style={styles.haltedBox}>
            <Feather name="user" size={48} color={theme.outline} style={{ marginBottom: 16 }} />
            <Text style={styles.haltedTitle}>Operations Halted</Text>
            <Text style={styles.haltedDesc}>Before e-learning faculty can be managed, you must appoint a Head Master.</Text>
            <TouchableOpacity style={styles.appointBtn} onPress={() => setIsAppointHMOpen(true)}>
              <Text style={styles.appointBtnText}>Appoint Head Master</Text>
            </TouchableOpacity>
          </Animated.View>
        ) : (
          /* Main View with HM Spotlight */
          <View>
            <Animated.View entering={FadeInUp} style={styles.hmSpotlightCard}>
              <View style={styles.hmCardLeft}>
                <View style={styles.hmAvatar}>
                  <Text style={styles.hmAvatarText}>{hmData.full_name.charAt(0)}</Text>
                </View>
                <View style={{ flex: 1, paddingRight: 8 }}>
                  <View style={styles.hmNameRow}>
                    <Text style={styles.hmName} numberOfLines={1}>{hmData.full_name}</Text>
                    <View style={styles.hmBadge}>
                      <Text style={styles.hmBadgeText}>HEAD MASTER</Text>
                    </View>
                  </View>
                  <Text style={styles.hmMeta} numberOfLines={1}><Feather name="phone" size={12}/> {hmData.phone_number}</Text>
                  <Text style={styles.hmMeta} numberOfLines={1}><Feather name="mail" size={12}/> {hmData.username}</Text>
                </View>
              </View>
              <TouchableOpacity style={styles.editHmBtn} onPress={openHMEdit}>
                <Text style={styles.editHmBtnText}>Edit Leadership</Text>
              </TouchableOpacity>
            </Animated.View>

            <View style={styles.searchContainer}>
              <Feather name="search" size={20} color={theme.outline} style={styles.searchIcon} />
              <TextInput 
                style={styles.searchInput}
                placeholder="Search by name, ID, or domain..."
                placeholderTextColor={theme.outline}
                value={searchQuery}
                onChangeText={setSearchQuery}
              />
            </View>

            <FlatList 
              data={filteredTeachers}
              keyExtractor={item => item.id}
              renderItem={renderTeacherCard}
              scrollEnabled={false}
              contentContainerStyle={styles.listContainer}
              ListEmptyComponent={<Text style={styles.emptyText}>No faculty parameters match your search criteria.</Text>}
            />
          </View>
        )}
      </ScrollView>

      {/* HM Modals */}
      {renderHMModal(isAppointHMOpen, setIsAppointHMOpen, false)}
      {renderHMModal(isEditHMOpen, setIsEditHMOpen, true)}

      {/* New Credentials Modal */}
      <Modal visible={!!newCredentials} transparent animationType="fade">
        <View style={styles.modalOverlay}>
          <View style={[styles.modalContent, { borderColor: 'rgba(16,185,129,0.5)' }]}>
            <View style={styles.successIconBox}>
              <Feather name="check-square" size={24} color="#34d399" />
            </View>
            <Text style={[styles.modalTitle, { textAlign: 'center', marginBottom: 8 }]}>HM Appointed Successfully</Text>
            <Text style={{ color: theme.outline, textAlign: 'center', marginBottom: 24, fontSize: 13 }}>
              Forward these secure credentials to {newCredentials?.name}.
            </Text>
            
            <View style={styles.credentialBox}>
              <Text style={styles.credLabel}>USERNAME</Text>
              <Text style={styles.credValue}>{newCredentials?.username}</Text>
            </View>
            <View style={styles.credentialBox}>
              <Text style={styles.credLabel}>TEMPORARY PASSWORD</Text>
              <Text style={[styles.credValue, { color: '#34d399' }]}>{newCredentials?.password}</Text>
            </View>

            <TouchableOpacity style={styles.doneBtn} onPress={() => setNewCredentials(null)}>
              <Text style={styles.doneBtnText}>Done</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>

      {/* Deep Inspection Bottom Sheet Modal */}
      <Modal visible={isInspectorVisible} transparent animationType="none" onRequestClose={() => setIsInspectorVisible(false)}>
        <View style={styles.modalOverlay}>
          <TouchableOpacity style={{ flex: 1 }} onPress={() => setIsInspectorVisible(false)} />
          <Animated.View entering={SlideInDown} exiting={SlideOutDown} style={styles.bottomSheet}>
            {selectedTeacher && (
              <View style={styles.sheetContent}>
                <View style={styles.sheetHeader}>
                  <View style={styles.sheetHeaderLeft}>
                    <View style={styles.avatarPlaceholderLarge}>
                      <Text style={styles.avatarTextLarge}>{selectedTeacher.full_name.charAt(0)}</Text>
                    </View>
                    <View>
                      <Text style={styles.sheetTitle}>{selectedTeacher.full_name}</Text>
                      <Text style={styles.sheetSubtitle}>{selectedTeacher.subject || 'Unassigned'} • {selectedTeacher.employee_id}</Text>
                    </View>
                  </View>
                  <TouchableOpacity onPress={() => setIsInspectorVisible(false)}>
                    <Feather name="x" size={24} color={theme.outline} />
                  </TouchableOpacity>
                </View>

                {isAnalyticsLoading && analytics.narrative === "Exply AI is analyzing academic footprints..." ? (
                  <View style={styles.aiLoadingContainer}>
                    <ActivityIndicator size="small" color={theme.primary} />
                    <Text style={styles.aiLoadingText}>Assembling analytical matrices...</Text>
                  </View>
                ) : (
                  <ScrollView style={styles.sheetScroll} showsVerticalScrollIndicator={false}>
                    
                    {drawerTab === 'overview' && (
                      <Animated.View entering={FadeInUp}>
                        {/* Tab Buttons */}
                        <View style={styles.tabButtonsRow}>
                          <TouchableOpacity style={styles.tabNavBtn} onPress={() => setDrawerTab('attendance')}>
                            <Feather name="calendar" size={24} color="#34d399" />
                          </TouchableOpacity>
                          <TouchableOpacity style={styles.tabNavBtn} onPress={() => setDrawerTab('modules')}>
                            <Feather name="layers" size={24} color="#818cf8" />
                          </TouchableOpacity>
                          <TouchableOpacity style={styles.tabNavBtn} onPress={() => setDrawerTab('lessons')}>
                            <Feather name="book-open" size={24} color="#fbbf24" />
                          </TouchableOpacity>
                        </View>

                        {/* Exply AI Box with Typewriter */}
                        <View style={styles.aiBox}>
                          <View style={styles.aiBoxHeader}>
                            <Feather name="cpu" size={14} color="#a5b4fc" />
                            <Text style={styles.aiBoxTitle}>EXPLY AI DIAGNOSTIC</Text>
                            {analytics.narrative.includes("Exply AI is analyzing") && (
                              <View style={styles.aiPulse} />
                            )}
                          </View>
                          <TypewriterText 
                            text={analytics.narrative} 
                            style={[styles.aiBoxText, analytics.narrative.includes("Exply AI is analyzing") && { color: '#a5b4fc' }]} 
                          />
                        </View>

                        {/* Quick Stats Row */}
                        <View style={styles.statsRow}>
                          <View style={styles.statCard}>
                            <Text style={styles.statValue}>{analytics.modules.length}</Text>
                            <Text style={styles.statLabel}>Modules</Text>
                          </View>
                          <View style={styles.statCard}>
                            <Text style={styles.statValue}>{analytics.lessons.length}</Text>
                            <Text style={styles.statLabel}>Lessons</Text>
                          </View>
                          <View style={styles.statCard}>
                            <Text style={styles.statValue}>{analytics.leaves.length}</Text>
                            <Text style={styles.statLabel}>Leaves (Mo)</Text>
                          </View>
                        </View>
                      </Animated.View>
                    )}

                    {drawerTab === 'attendance' && (
                      <Animated.View entering={FadeInUp}>
                        <TouchableOpacity style={styles.backBtn} onPress={() => setDrawerTab('overview')}>
                          <Feather name="arrow-left" size={16} color={theme.outline} />
                          <Text style={styles.backBtnText}>Back to Overview</Text>
                        </TouchableOpacity>
                        <Text style={styles.sectionTitle}>{new Date().toLocaleString('default', { month: 'long', year: 'numeric' })} Attendance Registry</Text>
                        
                        <View style={styles.calendarContainer}>
                          <View style={styles.calendarHeaderRow}>
                            {['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map(d => (
                              <Text key={d} style={styles.calendarHeaderText}>{d}</Text>
                            ))}
                          </View>
                          <View style={styles.calendarGrid}>
                            {(() => {
                              const now = new Date();
                              const year = now.getFullYear();
                              const month = now.getMonth();
                              const todayDate = now.getDate();
                              const daysInMonth = new Date(year, month + 1, 0).getDate();
                              const firstDay = new Date(year, month, 1).getDay();
                              
                              const days = [];
                              for (let i = 0; i < firstDay; i++) days.push(null);
                              for (let i = 1; i <= daysInMonth; i++) days.push(i);
                              
                              return days.map((day, idx) => {
                                if (!day) return <View key={idx} style={styles.calendarDayEmpty} />;
                                const dateStr = `${year}-${String(month + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
                                
                                let dayStyle = styles.calendarDayNormal;
                                let textStyle = styles.calendarDayTextNormal;
                                
                                if (day <= todayDate) {
                                  const isSunday = new Date(year, month, day).getDay() === 0;
                                  if (isSunday) {
                                    dayStyle = styles.calendarDaySunday;
                                    textStyle = styles.calendarDayTextSunday;
                                  } else {
                                    const leave = analytics.leaves.find(l => l.leave_date === dateStr);
                                    if (leave && (leave.status === 'Approved' || leave.status === 'Pending')) {
                                      if (leave.leave_type === 'Half Day') {
                                        dayStyle = styles.calendarDayHalf;
                                        textStyle = styles.calendarDayTextHalf;
                                      } else {
                                        dayStyle = styles.calendarDayAbsent;
                                        textStyle = styles.calendarDayTextAbsent;
                                      }
                                    } else {
                                      dayStyle = styles.calendarDayPresent;
                                      textStyle = styles.calendarDayTextPresent;
                                    }
                                  }
                                }
                                
                                return (
                                  <View key={idx} style={[styles.calendarDayBox, dayStyle]}>
                                    <Text style={textStyle}>{day}</Text>
                                  </View>
                                );
                              });
                            })()}
                          </View>
                          
                          <View style={styles.calendarLegend}>
                            <View style={styles.legendItem}><View style={[styles.legendDot, { backgroundColor: '#34d399' }]} /><Text style={styles.legendText}>Present</Text></View>
                            <View style={styles.legendItem}><View style={[styles.legendDot, { backgroundColor: '#f43f5e' }]} /><Text style={styles.legendText}>Absent</Text></View>
                            <View style={styles.legendItem}><View style={[styles.legendDot, { backgroundColor: '#eab308' }]} /><Text style={styles.legendText}>Half Day / Late</Text></View>
                          </View>
                        </View>

                        {analytics.leaves.length > 0 && (
                          <View style={{ marginTop: 24 }}>
                            <Text style={[styles.sectionTitle, { fontSize: 14, marginBottom: 12 }]}>Recorded Leaves</Text>
                            {analytics.leaves.map((leave, idx) => (
                              <View key={idx} style={styles.logCard}>
                                <Text style={styles.logTopic}>"{leave.reason}"</Text>
                                <Text style={styles.logMeta}>{leave.leave_date} • {leave.leave_type} • {leave.status}</Text>
                              </View>
                            ))}
                          </View>
                        )}
                      </Animated.View>
                    )}

                    {drawerTab === 'modules' && (
                      <Animated.View entering={FadeInUp}>
                        <TouchableOpacity style={styles.backBtn} onPress={() => setDrawerTab('overview')}>
                          <Feather name="arrow-left" size={16} color={theme.outline} />
                          <Text style={styles.backBtnText}>Back to Overview</Text>
                        </TouchableOpacity>
                        <Text style={styles.sectionTitle}>Chronological Module Sheet</Text>
                        
                        <View style={styles.moduleSearchBox}>
                          <Feather name="search" size={16} color={theme.outline} style={styles.moduleSearchIcon} />
                          <TextInput 
                            style={styles.moduleSearchInput}
                            placeholder="Search by topic, date, or class..."
                            placeholderTextColor={theme.outline}
                            value={moduleSearch}
                            onChangeText={setModuleSearch}
                          />
                        </View>

                        {(() => {
                          let filteredMods = analytics.modules;
                          if (moduleSearch) {
                            const q = moduleSearch.toLowerCase();
                            filteredMods = filteredMods.filter(mod => {
                              const cn = mod.classes?.class_name || '';
                              return (
                                cn.toLowerCase().includes(q) ||
                                (mod.topic_taught && mod.topic_taught.toLowerCase().includes(q)) ||
                                (mod.log_date && mod.log_date.includes(q)) ||
                                (mod.period_number && mod.period_number.toString().includes(q))
                              );
                            });
                          }
                          
                          if (filteredMods.length === 0) {
                            return <Text style={styles.emptyText}>No module preparations on file matching query.</Text>;
                          }
                          
                          return filteredMods.map((mod, idx) => (
                            <View key={idx} style={styles.logCard}>
                              <Text style={styles.logTopic}>"{mod.topic_taught}"</Text>
                              <Text style={styles.logMeta}>Class {mod.classes?.class_name || '?'} • Period {mod.period_number} • {new Date(mod.log_date).toLocaleDateString()}</Text>
                            </View>
                          ));
                        })()}
                      </Animated.View>
                    )}

                    {drawerTab === 'lessons' && (
                      <Animated.View entering={FadeInUp}>
                        <TouchableOpacity style={styles.backBtn} onPress={() => setDrawerTab('overview')}>
                          <Feather name="arrow-left" size={16} color={theme.outline} />
                          <Text style={styles.backBtnText}>Back to Overview</Text>
                        </TouchableOpacity>
                        <Text style={styles.sectionTitle}>Approved Lesson Plans</Text>
                        {analytics.lessons.length === 0 ? (
                          <Text style={styles.emptyText}>No approved lesson plans on file.</Text>
                        ) : (
                          analytics.lessons.map((plan, idx) => (
                            <View key={idx} style={styles.logCard}>
                              <Text style={styles.logTopic}>{plan.title || 'Untitled Plan'}</Text>
                              <Text style={[styles.logMeta, { marginBottom: 4 }]} numberOfLines={3}>{plan.description || plan.content}</Text>
                              <Text style={styles.logMeta}>{plan.subject || 'Core'} • {new Date(plan.created_at).toLocaleDateString()}</Text>
                            </View>
                          ))
                        )}
                      </Animated.View>
                    )}

                  </ScrollView>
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
  container: {
    flex: 1,
    backgroundColor: theme.background,
  },
  appBar: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 24,
    height: 64,
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(255,255,255,0.05)',
  },
  appBarLeft: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  appBarTitle: {
    fontSize: 24,
    fontWeight: '700',
    color: theme.primary,
    letterSpacing: -0.5,
  },
  scrollContent: {
    paddingHorizontal: 24,
    paddingTop: 110,
    paddingBottom: 120, // space for tab bar
  },
  header: {
    marginBottom: 24,
  },
  pageTitle: {
    fontSize: 32,
    fontWeight: '700',
    color: theme.onBackground,
  },
  haltedBox: {
    backgroundColor: 'rgba(28,27,27,0.5)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.1)',
    borderStyle: 'dashed',
    borderRadius: 24,
    padding: 32,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 20,
  },
  haltedTitle: {
    fontSize: 24,
    fontWeight: '300',
    color: theme.onBackground,
    marginBottom: 8,
  },
  haltedDesc: {
    fontSize: 14,
    color: theme.outline,
    textAlign: 'center',
    marginBottom: 24,
  },
  appointBtn: {
    backgroundColor: '#10b981',
    paddingHorizontal: 24,
    paddingVertical: 12,
    borderRadius: 8,
    shadowColor: '#10b981',
    shadowOpacity: 0.3,
    shadowRadius: 10,
    elevation: 4,
  },
  appointBtnText: {
    color: '#000',
    fontWeight: '600',
    fontSize: 14,
  },
  hmSpotlightCard: {
    backgroundColor: 'rgba(28,27,27,0.8)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.1)',
    borderRadius: 24,
    padding: 20,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 24,
  },
  hmCardLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 16,
    flex: 1,
  },
  hmAvatar: {
    width: 56,
    height: 56,
    borderRadius: 28,
    backgroundColor: '#050505',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.1)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  hmAvatarText: {
    color: '#34d399',
    fontSize: 20,
    fontWeight: '300',
  },
  hmNameRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginBottom: 4,
  },
  hmName: {
    fontSize: 18,
    fontWeight: '500',
    color: theme.onBackground,
    flexShrink: 1,
  },
  hmBadge: {
    backgroundColor: 'rgba(52,211,153,0.1)',
    borderWidth: 1,
    borderColor: 'rgba(52,211,153,0.3)',
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 4,
  },
  hmBadgeText: {
    fontSize: 9,
    color: '#34d399',
    fontWeight: '700',
    letterSpacing: 1,
  },
  hmMeta: {
    fontSize: 12,
    color: theme.outline,
    fontFamily: 'monospace',
    marginTop: 2,
  },
  editHmBtn: {
    backgroundColor: '#0a0a0a',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.1)',
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 8,
  },
  editHmBtnText: {
    color: theme.onBackground,
    fontSize: 12,
    fontWeight: '500',
  },
  searchContainer: {
    position: 'relative',
    justifyContent: 'center',
    marginBottom: 16,
  },
  searchIcon: {
    position: 'absolute',
    left: 16,
    zIndex: 1,
  },
  searchInput: {
    backgroundColor: '#0A0A0A',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.05)',
    borderRadius: 16,
    height: 48,
    paddingLeft: 48,
    paddingRight: 16,
    color: theme.onBackground,
    fontSize: 14,
  },
  listContainer: {
    gap: 12,
  },
  card: {
    backgroundColor: theme.glass,
    borderRadius: 16,
    padding: 16,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.05)',
  },
  cardLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 16,
  },
  avatarPlaceholder: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: theme.surface,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.1)',
  },
  avatarText: {
    color: theme.primary,
    fontSize: 18,
    fontWeight: '600',
  },
  teacherName: {
    fontSize: 15,
    fontWeight: '500',
    color: theme.onBackground,
  },
  teacherSubject: {
    fontSize: 12,
    color: theme.outline,
    marginTop: 2,
  },
  statusBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  statusDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
  },
  statusText: {
    fontSize: 10,
    fontWeight: '700',
    letterSpacing: 0.5,
  },
  emptyText: {
    color: theme.outline,
    textAlign: 'center',
    marginTop: 24,
    fontStyle: 'italic',
    fontSize: 13,
  },
  // Modal Styles
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.8)',
    justifyContent: 'center',
    padding: 24,
  },
  modalContent: {
    backgroundColor: '#0a0a0a',
    borderRadius: 24,
    padding: 24,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.1)',
  },
  modalHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 24,
  },
  modalTitle: {
    fontSize: 18,
    fontWeight: '500',
    color: theme.onBackground,
  },
  formGroup: {
    marginBottom: 16,
  },
  label: {
    fontSize: 10,
    color: theme.outline,
    marginBottom: 8,
    textTransform: 'uppercase',
    fontWeight: '600',
    letterSpacing: 1,
  },
  input: {
    backgroundColor: 'rgba(255,255,255,0.05)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.1)',
    borderRadius: 8,
    padding: 12,
    color: theme.onBackground,
    fontSize: 14,
  },
  submitBtn: {
    backgroundColor: '#fff',
    padding: 14,
    borderRadius: 8,
    alignItems: 'center',
    marginTop: 16,
  },
  submitBtnText: {
    color: '#000',
    fontWeight: '500',
    fontSize: 14,
  },
  successIconBox: {
    width: 64,
    height: 64,
    borderRadius: 32,
    backgroundColor: 'rgba(52,211,153,0.1)',
    borderWidth: 1,
    borderColor: 'rgba(52,211,153,0.3)',
    alignItems: 'center',
    justifyContent: 'center',
    alignSelf: 'center',
    marginBottom: 16,
  },
  credentialBox: {
    backgroundColor: 'rgba(255,255,255,0.05)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.1)',
    borderRadius: 12,
    padding: 12,
    marginBottom: 12,
  },
  credLabel: {
    fontSize: 10,
    color: theme.outline,
    marginBottom: 4,
  },
  credValue: {
    fontSize: 14,
    color: theme.onBackground,
    fontFamily: 'monospace',
  },
  doneBtn: {
    backgroundColor: '#fff',
    padding: 14,
    borderRadius: 8,
    alignItems: 'center',
    marginTop: 16,
  },
  doneBtnText: {
    color: '#000',
    fontWeight: '500',
  },
  // Bottom Sheet Inspector Styles
  bottomSheet: {
    backgroundColor: '#0a0a0a',
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    height: '80%',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.05)',
    borderBottomWidth: 0,
    marginTop: 'auto', // Push to bottom
  },
  sheetContent: {
    flex: 1,
    padding: 24,
  },
  sheetHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    marginBottom: 24,
    paddingBottom: 24,
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(255,255,255,0.05)',
  },
  sheetHeaderLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 16,
  },
  avatarPlaceholderLarge: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: theme.surface,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.1)',
  },
  avatarTextLarge: {
    color: theme.primary,
    fontSize: 18,
    fontWeight: '500',
  },
  sheetTitle: {
    fontSize: 18,
    fontWeight: '500',
    color: theme.onBackground,
  },
  sheetSubtitle: {
    fontSize: 12,
    color: theme.outline,
    marginTop: 4,
    fontFamily: 'monospace',
  },
  aiLoadingContainer: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 12,
  },
  aiLoadingText: {
    color: theme.outline,
    fontSize: 12,
    fontFamily: 'monospace',
  },
  sheetScroll: {
    flex: 1,
  },
  tabButtonsRow: {
    flexDirection: 'row',
    gap: 12,
    marginBottom: 24,
  },
  tabNavBtn: {
    flex: 1,
    backgroundColor: 'rgba(255,255,255,0.03)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.05)',
    borderRadius: 16,
    padding: 16,
    alignItems: 'center',
    justifyContent: 'center',
  },
  tabNavText: {
    fontSize: 12,
    fontWeight: '500',
    color: theme.onBackground,
  },
  aiBox: {
    backgroundColor: 'rgba(79, 70, 229, 0.1)',
    borderWidth: 1,
    borderColor: 'rgba(79, 70, 229, 0.2)',
    borderRadius: 16,
    padding: 16,
    marginBottom: 24,
  },
  aiBoxHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginBottom: 8,
  },
  aiBoxTitle: {
    color: '#a5b4fc',
    fontSize: 10,
    fontWeight: '700',
    letterSpacing: 1,
  },
  aiPulse: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: '#818cf8',
    marginLeft: 4,
  },
  aiBoxText: {
    color: '#e0e7ff',
    fontSize: 13,
    lineHeight: 20,
    fontWeight: '300',
  },
  statsRow: {
    flexDirection: 'row',
    gap: 12,
    marginBottom: 24,
  },
  statCard: {
    flex: 1,
    backgroundColor: '#050505',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.05)',
    borderRadius: 12,
    padding: 12,
    alignItems: 'center',
  },
  statValue: {
    fontSize: 20,
    fontWeight: '700',
    color: theme.onBackground,
  },
  statLabel: {
    fontSize: 10,
    color: theme.outline,
    marginTop: 4,
    textTransform: 'uppercase',
  },
  sectionTitle: {
    fontSize: 14,
    fontWeight: '500',
    color: theme.onBackground,
    marginBottom: 16,
  },
  backBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginBottom: 20,
    backgroundColor: 'rgba(255,255,255,0.05)',
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 8,
    alignSelf: 'flex-start',
  },
  backBtnText: {
    fontSize: 12,
    color: theme.onBackground,
  },
  logCard: {
    backgroundColor: '#050505',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.05)',
    borderRadius: 12,
    padding: 12,
    marginBottom: 12,
  },
  logTopic: {
    color: theme.onBackground,
    fontSize: 13,
    fontWeight: '500',
    marginBottom: 4,
  },
  logMeta: {
    color: theme.outline,
    fontSize: 11,
    fontFamily: 'monospace',
  },
  moduleSearchBox: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(255,255,255,0.05)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.1)',
    borderRadius: 8,
    paddingHorizontal: 12,
    marginBottom: 16,
    height: 40,
  },
  moduleSearchIcon: {
    marginRight: 8,
  },
  moduleSearchInput: {
    flex: 1,
    color: theme.onBackground,
    fontSize: 13,
  },
  calendarContainer: {
    backgroundColor: '#0a0a0a',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.1)',
    borderRadius: 16,
    padding: 16,
    marginTop: 8,
  },
  calendarHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: 8,
  },
  calendarHeaderText: {
    flex: 1,
    textAlign: 'center',
    fontSize: 10,
    fontWeight: '700',
    color: theme.outline,
    textTransform: 'uppercase',
  },
  calendarGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
  },
  calendarDayEmpty: {
    width: '14.28%',
    height: 40,
  },
  calendarDayBox: {
    width: '14.28%',
    height: 40,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderRadius: 8,
    marginVertical: 4,
  },
  calendarDayNormal: {
    backgroundColor: 'rgba(255,255,255,0.05)',
    borderColor: 'rgba(255,255,255,0.05)',
  },
  calendarDayTextNormal: {
    color: theme.outline,
    fontSize: 12,
    fontFamily: 'monospace',
  },
  calendarDaySunday: {
    backgroundColor: 'rgba(0,0,0,0.5)',
    borderColor: 'rgba(255,255,255,0.02)',
  },
  calendarDayTextSunday: {
    color: 'rgba(255,255,255,0.3)',
    fontSize: 12,
    fontFamily: 'monospace',
  },
  calendarDayPresent: {
    backgroundColor: 'rgba(16,185,129,0.15)',
    borderColor: 'rgba(16,185,129,0.3)',
  },
  calendarDayTextPresent: {
    color: '#34d399',
    fontSize: 12,
    fontFamily: 'monospace',
    fontWeight: 'bold',
  },
  calendarDayAbsent: {
    backgroundColor: 'rgba(244,63,94,0.15)',
    borderColor: 'rgba(244,63,94,0.3)',
  },
  calendarDayTextAbsent: {
    color: '#f43f5e',
    fontSize: 12,
    fontFamily: 'monospace',
    fontWeight: 'bold',
  },
  calendarDayHalf: {
    backgroundColor: 'rgba(234,179,8,0.15)',
    borderColor: 'rgba(234,179,8,0.3)',
  },
  calendarDayTextHalf: {
    color: '#eab308',
    fontSize: 12,
    fontFamily: 'monospace',
    fontWeight: 'bold',
  },
  calendarLegend: {
    flexDirection: 'row',
    justifyContent: 'center',
    gap: 16,
    marginTop: 16,
  },
  legendItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  legendDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
  },
  legendText: {
    color: theme.outline,
    fontSize: 10,
    fontWeight: '500',
  }
});