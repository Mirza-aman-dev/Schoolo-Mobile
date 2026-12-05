import React, { useState, useEffect } from 'react';
import { 
  View, Text, StyleSheet, ScrollView, TouchableOpacity, 
  ActivityIndicator, Modal, TextInput, Alert 
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Feather, MaterialIcons, Ionicons } from '@expo/vector-icons';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { supabase } from '../../lib/supabase';
import Animated, { FadeInUp, FadeIn } from 'react-native-reanimated';

// Exply AI config
const GROQ_API_KEY = (process.env.EXPO_PUBLIC_GROQ_API_KEY || '');
const GROQ_URL = "https://api.groq.com/openai/v1/chat/completions";

const theme = {
  background: '#131313',
  primary: '#8b5cf6', // Purple
  surface: '#1c1b1b',
  onSurface: '#e5e2e1',
  onSurfaceVariant: '#a1a1aa',
  amber: '#f59e0b',
  indigo: '#818cf8',
  blue: '#38bdf8',
  error: '#fb7185'
};

export default function Clubs() {
  const insets = useSafeAreaInsets();
  
  const [currentUser, setCurrentUser] = useState(null);
  const [clubs, setClubs] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  
  // Detail View
  const [selectedClub, setSelectedClub] = useState(null);
  const [clubMembers, setClubMembers] = useState([]);
  const [clubActivities, setClubActivities] = useState([]);
  const [activeTab, setActiveTab] = useState('Directory'); // 'Directory' or 'Logs'
  const [aiSummary, setAiSummary] = useState("Loading AI insights...");
  const [memberSearchTerm, setMemberSearchTerm] = useState('');

  // Modals
  const [isAddMemberModalOpen, setIsAddMemberModalOpen] = useState(false);
  const [isLogActivityModalOpen, setIsLogActivityModalOpen] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);

  // Add Member
  const [allStudents, setAllStudents] = useState([]);
  const [studentSearchTerm, setStudentSearchTerm] = useState('');
  const [selectedStudentIds, setSelectedStudentIds] = useState([]);

  // Log Activity
  const [activityForm, setActivityForm] = useState({
    title: '', description: '', highlights: '', highlighted_students: ''
  });

  useEffect(() => {
    const init = async () => {
      const stored = await AsyncStorage.getItem('currentUser');
      if (stored) setCurrentUser(JSON.parse(stored));
    };
    init();
  }, []);

  useEffect(() => {
    if (currentUser?.id) {
      fetchClubs();
    }
  }, [currentUser]);

  const fetchClubs = async () => {
    setIsLoading(true);
    const { data } = await supabase
      .from('clubs')
      .select('*')
      .eq('incharge_teacher_id', currentUser.id)
      .order('created_at', { ascending: false });
    
    if (data) setClubs(data);
    setIsLoading(false);
  };

  const handleViewClub = async (club) => {
    setSelectedClub(club);
    setActiveTab('Directory');
    setAiSummary("Loading AI insights...");
    setMemberSearchTerm('');
    fetchClubData(club.id, club.name);
  };

  const fetchClubData = async (clubId, clubName) => {
    const { data: members } = await supabase
      .from('club_members')
      .select('*, students(full_name, admission_number, class_id, classes(class_name))')
      .eq('club_id', clubId)
      .order('joined_at', { ascending: true });
    
    const { data: activities } = await supabase
      .from('club_activities')
      .select('*')
      .eq('club_id', clubId)
      .order('created_at', { ascending: false });

    setClubMembers(members || []);
    setClubActivities(activities || []);

    if (activities && activities.length > 0) {
      const payload = {
        clubName: clubName,
        incharge: currentUser.username,
        totalMembers: members?.length || 0,
        totalActivities: activities.length,
        recentActivities: activities.slice(0, 3).map(a => `${a.title}: ${a.highlights}`)
      };
      
      const prompt = `You are 'Exply AI Assistant'. Summarize the impact of the following school club based on its recent activities. Keep it strictly under 40 words. Professional and encouraging tone. Do NOT use markdown asterisks. Data: ${JSON.stringify(payload)}`;

      try {
        const res = await fetch(GROQ_URL, {
          method: "POST",
          headers: { "Content-Type": "application/json", "Authorization": `Bearer ${GROQ_API_KEY}` },
          body: JSON.stringify({
            model: "llama-3.1-8b-instant",
            messages: [{ role: "user", content: prompt }],
            temperature: 0.4,
            max_tokens: 150
          })
        });
        const aiData = await res.json();
        setAiSummary(aiData?.choices?.[0]?.message?.content || "Club is highly active and contributing positively to the school ecosystem.");
      } catch (err) {
        setAiSummary("AI synthesis offline. The club maintains strong operational parameters.");
      }
    } else {
      setAiSummary("This club was recently formed and is currently in the planning phase. No activities logged yet.");
    }
  };

  const handleOpenAddMemberModal = async () => {
    setIsAddMemberModalOpen(true);
    setStudentSearchTerm('');
    setSelectedStudentIds([]);
    const { data } = await supabase
      .from('students')
      .select('id, full_name, admission_number, classes(class_name)')
      .eq('school_id', currentUser.school_id)
      .order('full_name', { ascending: true });
    
    if (data) setAllStudents(data);
  };

  const handleToggleStudentSelect = (studentId) => {
    if (selectedStudentIds.includes(studentId)) {
      setSelectedStudentIds(prev => prev.filter(id => id !== studentId));
    } else {
      setSelectedStudentIds(prev => [...prev, studentId]);
    }
  };

  const handleAddMembersSubmit = async () => {
    if (selectedStudentIds.length === 0) return;
    setIsSubmitting(true);
    const inserts = selectedStudentIds.map(id => ({
      club_id: selectedClub.id,
      student_id: id
    }));

    const { error } = await supabase.from('club_members').insert(inserts);
    if (!error) {
      setIsAddMemberModalOpen(false);
      fetchClubData(selectedClub.id, selectedClub.name);
    } else {
      Alert.alert("Error", error.message);
    }
    setIsSubmitting(false);
  };

  const handleLogActivitySubmit = async () => {
    if (!activityForm.title) {
      Alert.alert("Missing Fields", "Event Title is required.");
      return;
    }
    setIsSubmitting(true);
    const { error } = await supabase.from('club_activities').insert([{
      club_id: selectedClub.id,
      ...activityForm
    }]);

    if (!error) {
      setIsLogActivityModalOpen(false);
      setActivityForm({ title: '', description: '', highlights: '', highlighted_students: '' });
      fetchClubData(selectedClub.id, selectedClub.name);
    } else {
      Alert.alert("Error", error.message);
    }
    setIsSubmitting(false);
  };

  const filteredStudents = allStudents.filter(s => {
    if (clubMembers.some(cm => cm.student_id === s.id)) return false;
    if (!studentSearchTerm) return true;
    const search = studentSearchTerm.toLowerCase();
    return s.full_name?.toLowerCase().includes(search) || s.admission_number?.toLowerCase().includes(search);
  });

  const filteredClubMembers = clubMembers.filter(member => {
    if (!memberSearchTerm) return true;
    const search = memberSearchTerm.toLowerCase();
    return member.students?.full_name?.toLowerCase().includes(search) || 
           member.students?.admission_number?.toLowerCase().includes(search);
  });

  if (isLoading) {
    return (
      <View style={[styles.container, { justifyContent: 'center', alignItems: 'center' }]}>
        <ActivityIndicator size="large" color={theme.amber} />
      </View>
    );
  }

  if (selectedClub) {
    return (
      <View style={styles.container}>
        <ScrollView 
          showsVerticalScrollIndicator={false}
          scrollEnabled={activeTab === 'Logs'}
          contentContainerStyle={[
            styles.scrollContent, 
            { paddingTop: Math.max(insets.top, 16) + 50 },
            activeTab === 'Directory' ? { flexGrow: 1 } : { paddingBottom: 100 }
          ]}
        >
          
          <TouchableOpacity onPress={() => setSelectedClub(null)} style={styles.backBtn}>
            <Feather name="arrow-left" size={18} color={theme.onSurfaceVariant} />
            <Text style={styles.backBtnText}>Back to My Clubs</Text>
          </TouchableOpacity>

          <Animated.View entering={FadeInUp.delay(100)} style={styles.clubHeaderCard}>
            <Text style={styles.clubTitle}>{selectedClub.name}</Text>
            <View style={styles.clubStatsRow}>
              <View style={styles.statPill}>
                <Feather name="users" size={12} color={theme.blue} />
                <Text style={styles.statPillText}>Members: <Text style={{color: '#fff'}}>{clubMembers.length}</Text></Text>
              </View>
              <View style={styles.statPill}>
                <Feather name="activity" size={12} color={theme.amber} />
                <Text style={styles.statPillText}>Activities: <Text style={{color: '#fff'}}>{clubActivities.length}</Text></Text>
              </View>
            </View>
          </Animated.View>

          <Animated.View entering={FadeInUp.delay(200)} style={styles.aiSummaryCard}>
            <View style={styles.aiGlow} />
            <View style={styles.aiContentRow}>
              <View style={styles.aiIconBox}>
                <Feather name="star" size={20} color={theme.indigo} />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.aiSummaryTitle}>EXPLY AI IMPACT SUMMARY</Text>
                <Text style={styles.aiSummaryText}>{aiSummary}</Text>
              </View>
            </View>
          </Animated.View>

          {/* Actions Row */}
          <View style={styles.actionsRow}>
            <TouchableOpacity onPress={handleOpenAddMemberModal} style={styles.actionBtnOutline}>
              <Feather name="plus" size={16} color={theme.onSurface} />
              <Text style={styles.actionBtnOutlineText}>Add Members</Text>
            </TouchableOpacity>
            <TouchableOpacity onPress={() => setIsLogActivityModalOpen(true)} style={styles.actionBtnSolid}>
              <Feather name="activity" size={16} color="#000" />
              <Text style={styles.actionBtnSolidText}>Log Activity</Text>
            </TouchableOpacity>
          </View>

          {/* Segmented Control */}
          <View style={styles.segmentedControl}>
            <TouchableOpacity 
              onPress={() => setActiveTab('Directory')}
              style={[styles.segmentBtn, activeTab === 'Directory' && styles.segmentBtnActive]}
            >
              <Text style={[styles.segmentBtnText, activeTab === 'Directory' && styles.segmentBtnTextActive]}>Directory</Text>
            </TouchableOpacity>
            <TouchableOpacity 
              onPress={() => setActiveTab('Logs')}
              style={[styles.segmentBtn, activeTab === 'Logs' && styles.segmentBtnActive]}
            >
              <Text style={[styles.segmentBtnText, activeTab === 'Logs' && styles.segmentBtnTextActive]}>Activity Logs</Text>
            </TouchableOpacity>
          </View>

          {/* Content Based on Tab */}
          <View style={[styles.tabContentContainer, { flex: 1 }]}>
            {activeTab === 'Directory' ? (
              <View style={{ flex: 1 }}>
                <View style={[styles.searchWrap, { marginBottom: 16 }]}>
                  <Feather name="search" size={16} color={theme.onSurfaceVariant} style={styles.searchIcon} />
                  <TextInput 
                    style={[styles.searchInput, { paddingVertical: 10 }]}
                    placeholder="Search enrolled students..."
                    placeholderTextColor="#555"
                    value={memberSearchTerm}
                    onChangeText={setMemberSearchTerm}
                  />
                </View>
                
                <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ paddingBottom: 100 }}>
                  {filteredClubMembers.length === 0 ? (
                    <View style={styles.emptyContainer}>
                      <Text style={styles.emptyText}>{clubMembers.length === 0 ? "No members added yet." : "No matching members found."}</Text>
                    </View>
                  ) : (
                    filteredClubMembers.map(member => (
                      <Animated.View entering={FadeInUp} key={member.id} style={styles.memberCard}>
                        <View>
                          <Text style={styles.memberName}>{member.students?.full_name}</Text>
                          <Text style={styles.memberSub}>
                            ID: {member.students?.admission_number} • {member.students?.classes?.class_name || 'N/A'}
                          </Text>
                        </View>
                      </Animated.View>
                    ))
                  )}
                </ScrollView>
              </View>
            ) : (
              <View>
                {clubActivities.length === 0 ? (
                  <View style={styles.emptyContainer}>
                    <Text style={styles.emptyText}>No activities logged yet.</Text>
                  </View>
                ) : (
                  clubActivities.map((activity, idx) => (
                    <Animated.View entering={FadeInUp.delay(idx * 50)} key={activity.id} style={styles.activityCard}>
                      <View style={styles.activityHeaderRow}>
                        <Text style={styles.activityDate}>{new Date(activity.created_at).toLocaleDateString()}</Text>
                      </View>
                      <Text style={styles.activityTitle}>{activity.title}</Text>
                      {activity.description ? <Text style={styles.activityDesc}>{activity.description}</Text> : null}
                      
                      {activity.highlights ? (
                        <View style={styles.activityHighlightBox}>
                          <Text style={styles.activityHighlightLabel}>HIGHLIGHTS</Text>
                          <Text style={styles.activityHighlightText}>{activity.highlights}</Text>
                        </View>
                      ) : null}
                      
                      {activity.highlighted_students ? (
                        <View style={styles.activityStudentBox}>
                          <Feather name="award" size={12} color={theme.blue} />
                          <Text style={styles.activityStudentText}>{activity.highlighted_students}</Text>
                        </View>
                      ) : null}
                    </Animated.View>
                  ))
                )}
              </View>
            )}
          </View>
        </ScrollView>

        {/* Add Member Modal (Full Screen with Search) */}
        <Modal visible={isAddMemberModalOpen} animationType="slide">
          <View style={styles.modalFullScreen}>
            <View style={[styles.modalHeader, { paddingTop: Math.max(insets.top, 16) + 16, paddingHorizontal: 20 }]}>
              <Text style={styles.modalTitle}>Enroll Students</Text>
              <TouchableOpacity onPress={() => setIsAddMemberModalOpen(false)} style={styles.closeBtn}>
                <Feather name="x" size={20} color={theme.onSurfaceVariant} />
              </TouchableOpacity>
            </View>
            
            <View style={{ paddingHorizontal: 20, paddingBottom: 16, borderBottomWidth: 1, borderBottomColor: 'rgba(255,255,255,0.05)' }}>
              <View style={styles.searchWrap}>
                <Feather name="search" size={16} color={theme.onSurfaceVariant} style={styles.searchIcon} />
                <TextInput 
                  style={styles.searchInput}
                  placeholder="Search by name or ID..."
                  placeholderTextColor="#555"
                  value={studentSearchTerm}
                  onChangeText={setStudentSearchTerm}
                />
              </View>
              <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginTop: 12 }}>
                <Text style={styles.searchMetaText}>{filteredStudents.length} Students found</Text>
                <Text style={[styles.searchMetaText, { color: theme.amber }]}>{selectedStudentIds.length} Selected</Text>
              </View>
            </View>

            <ScrollView contentContainerStyle={{ padding: 20, gap: 10 }}>
              {filteredStudents.map(student => {
                const isSelected = selectedStudentIds.includes(student.id);
                return (
                  <TouchableOpacity 
                    key={student.id} 
                    onPress={() => handleToggleStudentSelect(student.id)}
                    style={[styles.studentSelectCard, isSelected && styles.studentSelectCardActive]}
                  >
                    <View style={{ flex: 1 }}>
                      <Text style={styles.studentSelectName}>{student.full_name}</Text>
                      <Text style={styles.studentSelectSub}>ID: {student.admission_number} • {student.classes?.class_name || 'N/A'}</Text>
                    </View>
                    <View style={[styles.checkbox, isSelected && styles.checkboxActive]}>
                      {isSelected && <Feather name="check" size={14} color="#000" />}
                    </View>
                  </TouchableOpacity>
                );
              })}
              <View style={{ height: 100 }} />
            </ScrollView>

            <View style={[styles.modalFooter, { paddingBottom: Math.max(insets.bottom, 20) }]}>
              <TouchableOpacity 
                disabled={isSubmitting || selectedStudentIds.length === 0} 
                onPress={handleAddMembersSubmit} 
                style={[styles.modalSubmitBtn, (isSubmitting || selectedStudentIds.length === 0) && { opacity: 0.5 }]}
              >
                {isSubmitting ? <ActivityIndicator size="small" color="#000" /> : <Text style={styles.modalSubmitBtnText}>Enroll {selectedStudentIds.length} Students</Text>}
              </TouchableOpacity>
            </View>
          </View>
        </Modal>

        {/* Log Activity Modal */}
        <Modal visible={isLogActivityModalOpen} transparent animationType="slide">
          <View style={styles.modalOverlay}>
            <View style={styles.modalContent}>
              <View style={styles.modalHeader}>
                <Text style={styles.modalTitle}>Log Club Activity</Text>
                <TouchableOpacity onPress={() => setIsLogActivityModalOpen(false)} style={styles.closeBtn}>
                  <Feather name="x" size={20} color={theme.onSurfaceVariant} />
                </TouchableOpacity>
              </View>
              
              <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ gap: 16 }}>
                <View>
                  <Text style={styles.formLabel}>EVENT TITLE / ACTIVITY NAME *</Text>
                  <TextInput style={styles.formInput} placeholder="e.g. Debate Practice" placeholderTextColor="#555" value={activityForm.title} onChangeText={val => setActivityForm({...activityForm, title: val})} />
                </View>
                <View>
                  <Text style={styles.formLabel}>DESCRIPTION</Text>
                  <TextInput style={[styles.formInput, { height: 80, textAlignVertical: 'top' }]} placeholder="Detail the activities..." placeholderTextColor="#555" multiline value={activityForm.description} onChangeText={val => setActivityForm({...activityForm, description: val})} />
                </View>
                <View>
                  <Text style={styles.formLabel}>KEY HIGHLIGHTS</Text>
                  <TextInput style={[styles.formInput, { height: 60, textAlignVertical: 'top' }]} placeholder="e.g. Finalized prototype..." placeholderTextColor="#555" multiline value={activityForm.highlights} onChangeText={val => setActivityForm({...activityForm, highlights: val})} />
                </View>
                <View>
                  <Text style={styles.formLabel}>NOTABLE STUDENTS</Text>
                  <TextInput style={styles.formInput} placeholder="e.g. John Doe for leadership..." placeholderTextColor="#555" value={activityForm.highlighted_students} onChangeText={val => setActivityForm({...activityForm, highlighted_students: val})} />
                </View>
                
                <TouchableOpacity disabled={isSubmitting} onPress={handleLogActivitySubmit} style={[styles.modalSubmitBtn, { marginTop: 12, opacity: isSubmitting ? 0.5 : 1 }]}>
                  {isSubmitting ? <ActivityIndicator size="small" color="#000" /> : <Text style={styles.modalSubmitBtnText}>Submit Log</Text>}
                </TouchableOpacity>
                <View style={{ height: 40 }} />
              </ScrollView>
            </View>
          </View>
        </Modal>

      </View>
    );
  }

  // --- LIST VIEW ---
  return (
    <View style={styles.container}>
      <ScrollView contentContainerStyle={[styles.scrollContent, { paddingTop: Math.max(insets.top, 16) + 70 }]} showsVerticalScrollIndicator={false}>
        <Animated.View entering={FadeIn.delay(100)} style={{ marginBottom: 24 }}>
          <Text style={styles.pageTitle}>My Managed Clubs</Text>
          <Text style={styles.pageSubtitle}>Manage your assigned clubs, oversee members, and log events.</Text>
        </Animated.View>

        {clubs.length === 0 ? (
          <View style={styles.emptyContainer}>
            <Feather name="activity" size={40} color={theme.onSurfaceVariant} style={{ marginBottom: 16 }} />
            <Text style={styles.emptyTitle}>No Assigned Clubs</Text>
            <Text style={styles.emptyText}>You have not been assigned as the in-charge teacher for any club yet.</Text>
          </View>
        ) : (
          <View style={{ gap: 16 }}>
            {clubs.map((club, idx) => (
              <Animated.View key={club.id} entering={FadeInUp.delay(idx * 100)}>
                <TouchableOpacity style={styles.listCard} onPress={() => handleViewClub(club)}>
                  <View style={styles.listIconBox}>
                    <Feather name="activity" size={20} color={theme.amber} />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.listTitle}>{club.name}</Text>
                    <Text style={styles.listSub}>Since {new Date(club.created_at).toLocaleDateString()}</Text>
                  </View>
                  <Feather name="chevron-right" size={20} color={theme.amber} />
                </TouchableOpacity>
              </Animated.View>
            ))}
          </View>
        )}
        <View style={{ height: 120 }} />
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: theme.background },
  scrollContent: { paddingHorizontal: 20 },
  
  pageTitle: { fontSize: 24, fontWeight: '300', color: '#fff', marginBottom: 4 },
  pageSubtitle: { fontSize: 13, color: theme.onSurfaceVariant, lineHeight: 18 },

  emptyContainer: { alignItems: 'center', backgroundColor: 'rgba(255,255,255,0.02)', borderWidth: 1, borderColor: 'rgba(255,255,255,0.05)', borderRadius: 20, padding: 32, marginTop: 20 },
  emptyTitle: { fontSize: 18, fontWeight: '600', color: '#fff', marginBottom: 8 },
  emptyText: { fontSize: 14, color: theme.onSurfaceVariant, textAlign: 'center', lineHeight: 22 },

  listCard: { flexDirection: 'row', alignItems: 'center', backgroundColor: '#131313', borderWidth: 1, borderColor: 'rgba(255,255,255,0.05)', borderRadius: 16, padding: 16 },
  listIconBox: { width: 48, height: 48, borderRadius: 12, backgroundColor: 'rgba(245, 158, 11, 0.1)', justifyContent: 'center', alignItems: 'center', marginRight: 16 },
  listTitle: { fontSize: 18, fontWeight: '600', color: '#fff', marginBottom: 4 },
  listSub: { fontSize: 12, color: theme.onSurfaceVariant },

  backBtn: { flexDirection: 'row', alignItems: 'center', gap: 6, marginBottom: 20 },
  backBtnText: { color: theme.onSurfaceVariant, fontSize: 14, fontWeight: '500' },

  clubHeaderCard: { backgroundColor: '#1c1b1b', borderWidth: 1, borderColor: 'rgba(255,255,255,0.05)', borderRadius: 20, padding: 20, marginBottom: 16 },
  clubTitle: { fontSize: 24, fontWeight: 'bold', color: '#fff', marginBottom: 12 },
  clubStatsRow: { flexDirection: 'row', gap: 12 },
  statPill: { flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: 'rgba(255,255,255,0.03)', paddingHorizontal: 10, paddingVertical: 6, borderRadius: 8 },
  statPillText: { fontSize: 12, color: theme.onSurfaceVariant, fontWeight: '500' },

  aiSummaryCard: { backgroundColor: '#131313', borderWidth: 1, borderColor: 'rgba(129, 140, 248, 0.2)', borderRadius: 20, padding: 20, marginBottom: 20, overflow: 'hidden' },
  aiGlow: { position: 'absolute', top: -30, right: -30, width: 100, height: 100, borderRadius: 50, backgroundColor: 'rgba(129, 140, 248, 0.1)' },
  aiContentRow: { flexDirection: 'row', gap: 16 },
  aiIconBox: { width: 44, height: 44, borderRadius: 12, backgroundColor: 'rgba(129, 140, 248, 0.1)', borderWidth: 1, borderColor: 'rgba(129, 140, 248, 0.2)', justifyContent: 'center', alignItems: 'center' },
  aiSummaryTitle: { fontSize: 10, fontWeight: '800', color: theme.indigo, letterSpacing: 1, marginBottom: 6 },
  aiSummaryText: { fontSize: 14, color: '#e0e7ff', lineHeight: 22 },

  actionsRow: { flexDirection: 'row', gap: 12, marginBottom: 24 },
  actionBtnOutline: { flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, paddingVertical: 12, borderRadius: 12, backgroundColor: 'rgba(255,255,255,0.03)', borderWidth: 1, borderColor: 'rgba(255,255,255,0.1)' },
  actionBtnOutlineText: { color: theme.onSurface, fontSize: 14, fontWeight: '600' },
  actionBtnSolid: { flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, paddingVertical: 12, borderRadius: 12, backgroundColor: theme.amber, shadowColor: theme.amber, shadowOpacity: 0.3, shadowRadius: 10, shadowOffset: {width: 0, height: 4} },
  actionBtnSolidText: { color: '#000', fontSize: 14, fontWeight: 'bold' },

  segmentedControl: { flexDirection: 'row', backgroundColor: 'rgba(255,255,255,0.03)', borderRadius: 12, padding: 4, marginBottom: 20, borderWidth: 1, borderColor: 'rgba(255,255,255,0.05)' },
  segmentBtn: { flex: 1, paddingVertical: 10, alignItems: 'center', borderRadius: 8 },
  segmentBtnActive: { backgroundColor: 'rgba(255,255,255,0.1)' },
  segmentBtnText: { color: theme.onSurfaceVariant, fontSize: 13, fontWeight: '600' },
  segmentBtnTextActive: { color: '#fff' },

  tabContentContainer: { minHeight: 300 },

  memberCard: { backgroundColor: 'rgba(255,255,255,0.02)', borderWidth: 1, borderColor: 'rgba(255,255,255,0.05)', borderRadius: 12, padding: 16, marginBottom: 10 },
  memberName: { fontSize: 15, fontWeight: '600', color: '#fff', marginBottom: 4 },
  memberSub: { fontSize: 12, color: theme.onSurfaceVariant },

  activityCard: { backgroundColor: 'rgba(255,255,255,0.02)', borderWidth: 1, borderColor: 'rgba(255,255,255,0.05)', borderRadius: 16, padding: 16, marginBottom: 12 },
  activityHeaderRow: { marginBottom: 8 },
  activityDate: { fontSize: 11, fontWeight: '600', color: theme.onSurfaceVariant, letterSpacing: 0.5 },
  activityTitle: { fontSize: 16, fontWeight: '600', color: '#fff', marginBottom: 8 },
  activityDesc: { fontSize: 13, color: '#d4d4d8', lineHeight: 20, marginBottom: 12 },
  activityHighlightBox: { backgroundColor: 'rgba(245, 158, 11, 0.05)', borderLeftWidth: 3, borderLeftColor: theme.amber, padding: 10, borderRadius: 6, marginBottom: 12 },
  activityHighlightLabel: { fontSize: 9, fontWeight: '800', color: theme.amber, letterSpacing: 1, marginBottom: 4 },
  activityHighlightText: { fontSize: 12, color: '#e5e5e5' },
  activityStudentBox: { flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: 'rgba(56, 189, 248, 0.05)', paddingHorizontal: 10, paddingVertical: 6, borderRadius: 6, alignSelf: 'flex-start' },
  activityStudentText: { fontSize: 11, color: theme.blue, fontWeight: '500' },

  // Full Screen Modal (Add Members)
  modalFullScreen: { flex: 1, backgroundColor: '#131313' },
  searchWrap: { position: 'relative', justifyContent: 'center' },
  searchIcon: { position: 'absolute', left: 16, zIndex: 2 },
  searchInput: { backgroundColor: 'rgba(255,255,255,0.05)', borderRadius: 12, paddingVertical: 12, paddingLeft: 42, paddingRight: 16, color: '#fff', fontSize: 15 },
  searchMetaText: { fontSize: 11, fontWeight: '700', color: theme.onSurfaceVariant, textTransform: 'uppercase', letterSpacing: 0.5 },
  
  studentSelectCard: { flexDirection: 'row', alignItems: 'center', backgroundColor: 'rgba(255,255,255,0.03)', borderWidth: 1, borderColor: 'rgba(255,255,255,0.05)', borderRadius: 12, padding: 16 },
  studentSelectCardActive: { backgroundColor: 'rgba(245, 158, 11, 0.1)', borderColor: 'rgba(245, 158, 11, 0.3)' },
  studentSelectName: { fontSize: 15, fontWeight: '600', color: '#fff', marginBottom: 4 },
  studentSelectSub: { fontSize: 12, color: theme.onSurfaceVariant },
  checkbox: { width: 22, height: 22, borderRadius: 6, borderWidth: 1, borderColor: theme.onSurfaceVariant, justifyContent: 'center', alignItems: 'center' },
  checkboxActive: { backgroundColor: theme.amber, borderColor: theme.amber },

  modalFooter: { position: 'absolute', bottom: 0, left: 0, right: 0, backgroundColor: 'rgba(19,19,19,0.9)', padding: 20, borderTopWidth: 1, borderTopColor: 'rgba(255,255,255,0.05)' },
  modalSubmitBtn: { backgroundColor: theme.amber, paddingVertical: 14, borderRadius: 12, alignItems: 'center' },
  modalSubmitBtnText: { color: '#000', fontSize: 15, fontWeight: 'bold' },

  // Bottom Sheet Modal
  modalOverlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.85)', justifyContent: 'flex-end' },
  modalContent: { backgroundColor: '#131313', borderTopLeftRadius: 24, borderTopRightRadius: 24, padding: 24, paddingBottom: 0, borderWidth: 1, borderColor: 'rgba(255,255,255,0.05)', maxHeight: '90%' },
  modalHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 24, paddingBottom: 16, borderBottomWidth: 1, borderBottomColor: 'rgba(255,255,255,0.05)' },
  modalTitle: { fontSize: 18, fontWeight: 'bold', color: '#fff' },
  closeBtn: { width: 32, height: 32, borderRadius: 16, backgroundColor: 'rgba(255,255,255,0.05)', justifyContent: 'center', alignItems: 'center' },

  formLabel: { fontSize: 10, fontWeight: '700', color: theme.onSurfaceVariant, letterSpacing: 1, marginBottom: 8 },
  formInput: { backgroundColor: 'rgba(255,255,255,0.03)', borderWidth: 1, borderColor: 'rgba(255,255,255,0.1)', borderRadius: 12, padding: 14, color: '#fff', fontSize: 14 },
});
