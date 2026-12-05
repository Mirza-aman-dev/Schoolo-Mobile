import React, { useState, useEffect } from 'react';
import { 
  View, Text, StyleSheet, FlatList, TouchableOpacity, 
  ActivityIndicator, ScrollView, Modal, TextInput, Alert, Dimensions 
} from 'react-native';
import { Feather } from '@expo/vector-icons';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { supabase } from '../../lib/supabase';
import Animated, { FadeInUp, SlideInDown, SlideOutDown } from 'react-native-reanimated';
import { SafeAreaView } from 'react-native-safe-area-context';
import { LayoutAnimation } from 'react-native';

const { height } = Dimensions.get('window');

const theme = {
  background: '#131313',
  surface: '#1c1b1b',
  primary: '#c3c0ff',
  onPrimary: '#1d00a5',
  onBackground: '#e5e2e1',
  outline: '#918fa1',
  secondaryFixed: '#4edea3',
  tertiary: '#ffb95f',
  error: '#ffb4ab',
  glass: 'rgba(31, 31, 31, 0.8)',
};

const GROQ_API_KEY = process.env.EXPO_PUBLIC_GROQ_API_KEY || (process.env.EXPO_PUBLIC_GROQ_API_KEY || '');
const GROQ_URL = process.env.EXPO_PUBLIC_GROQ_URL || "https://api.groq.com/openai/v1/chat/completions";

export default function ClubsTab() {
  const [clubs, setClubs] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [currentUser, setCurrentUser] = useState(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [memberSearchQuery, setMemberSearchQuery] = useState('');
  const [expandedActivity, setExpandedActivity] = useState(null);

  // Create Modal
  const [isCreateModalOpen, setIsCreateModalOpen] = useState(false);
  const [clubName, setClubName] = useState('');
  const [selectedTeacherId, setSelectedTeacherId] = useState('');
  const [availableTeachers, setAvailableTeachers] = useState([]);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isTeacherDropdownOpen, setIsTeacherDropdownOpen] = useState(false);

  // Inspector Modal
  const [selectedClub, setSelectedClub] = useState(null);
  const [isInspectorVisible, setIsInspectorVisible] = useState(false);
  const [clubMembers, setClubMembers] = useState([]);
  const [clubActivities, setClubActivities] = useState([]);
  const [aiSummary, setAiSummary] = useState("Analyzing club impact...");
  const [aiDisplayedText, setAiDisplayedText] = useState("");
  const [activeInspectorTab, setActiveInspectorTab] = useState('Overview'); // Overview, Members, Activities

  useEffect(() => {
    loadUserAndClubs();
  }, []);

  useEffect(() => {
    if (aiSummary) {
      let index = 0;
      setAiDisplayedText("");
      const timer = setInterval(() => {
        if (index < aiSummary.length) {
          index++;
          setAiDisplayedText(aiSummary.slice(0, index));
        } else {
          clearInterval(timer);
        }
      }, 20);
      return () => clearInterval(timer);
    }
  }, [aiSummary]);

  const loadUserAndClubs = async () => {
    setIsLoading(true);
    try {
      let user = currentUser;
      if (!user) {
        const userStr = await AsyncStorage.getItem('currentUser');
        if (userStr) {
          user = JSON.parse(userStr);
          setCurrentUser(user);
        }
      }

      if (user) {
        const { data } = await supabase
          .from('clubs')
          .select('*, teachers(full_name)')
          .eq('school_id', user.school_id)
          .order('created_at', { ascending: false });
        
        if (data) setClubs(data);
      }
    } catch (error) {
      console.error(error);
    } finally {
      setIsLoading(false);
    }
  };

  const handleOpenCreateModal = async () => {
    setClubName('');
    setSelectedTeacherId('');
    setIsCreateModalOpen(true);
    if (currentUser) {
      const { data } = await supabase
        .from('teachers')
        .select('id, full_name')
        .eq('school_id', currentUser.school_id)
        .order('full_name', { ascending: true });
      if (data) setAvailableTeachers(data);
    }
  };

  const handleCreateClub = async () => {
    if (!clubName.trim() || !selectedTeacherId) return;
    setIsSubmitting(true);
    try {
      const { data, error } = await supabase.from('clubs').insert([{
        school_id: currentUser.school_id,
        name: clubName,
        incharge_teacher_id: selectedTeacherId
      }]).select('*, teachers(full_name)').single();
      
      if (error) throw error;
      setClubs([data, ...clubs]);
      setIsCreateModalOpen(false);
    } catch (e) {
      Alert.alert('Error', e.message);
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleDelete = (id) => {
    Alert.alert("Delete Club", "Are you sure you want to delete this club?", [
      { text: "Cancel", style: "cancel" },
      { text: "Delete", style: "destructive", onPress: async () => {
        await supabase.from('clubs').delete().eq('id', id);
        setClubs(clubs.filter(c => c.id !== id));
      }}
    ]);
  };

  const handleInspectClub = async (club) => {
    setSelectedClub(club);
    setIsInspectorVisible(true);
    setActiveInspectorTab('Overview');
    setAiSummary("Exply AI is analyzing club activities...");
    setAiDisplayedText("");

    const [memRes, actRes] = await Promise.all([
      supabase.from('club_members')
        .select('*, students(full_name, admission_number)')
        .eq('club_id', club.id)
        .order('joined_at', { ascending: true }),
      supabase.from('club_activities')
        .select('*')
        .eq('club_id', club.id)
        .order('created_at', { ascending: false })
    ]);

    const members = memRes.data || [];
    const activities = actRes.data || [];
    setClubMembers(members);
    setClubActivities(activities);

    if (activities.length > 0) {
      const payload = {
        clubName: club.name,
        incharge: club.teachers?.full_name || 'Not Assigned',
        totalMembers: members.length,
        totalActivities: activities.length,
        recentActivities: activities.slice(0, 3).map(a => `${a.title}: ${a.highlights}`)
      };
      
      const prompt = `You are 'Exply AI Assistant'. Summarize the impact of the following school club based on its recent activities.
Keep it strictly under 40 words. Professional and encouraging tone. Do NOT use markdown asterisks. Use EXACTLY the incharge name provided in the data. Do NOT invent or guess any names.
Data: ${JSON.stringify(payload)}`;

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
        setAiSummary(aiData?.choices?.[0]?.message?.content || "Club is highly active and contributing positively.");
      } catch (err) {
        setAiSummary("AI synthesis offline. The club maintains strong operational parameters.");
      }
    } else {
      setAiSummary("This club was recently formed and is currently in the planning phase. No activities logged yet.");
    }
  };

  const filteredClubs = clubs.filter(c => c.name?.toLowerCase().includes(searchQuery.toLowerCase()));

  const renderClub = ({ item, index }) => (
    <Animated.View entering={FadeInUp.delay(index * 50).springify()}>
      <TouchableOpacity style={styles.card} onPress={() => handleInspectClub(item)} activeOpacity={0.7}>
        <View style={styles.cardHeader}>
          <View style={styles.iconBox}>
            <Feather name="users" size={20} color={theme.primary} />
          </View>
          <TouchableOpacity onPress={() => handleDelete(item.id)} style={styles.deleteBtn}>
            <Feather name="trash-2" size={18} color={theme.outline} />
          </TouchableOpacity>
        </View>
        <Text style={styles.clubTitle}>{item.name}</Text>
        <Text style={styles.clubCategory}>Extracurricular</Text>
        
        <View style={styles.divider} />
        
        <View style={styles.metaRow}>
          <Feather name="user" size={14} color={theme.outline} />
          <Text style={styles.metaText}>{item.teachers?.full_name || 'Unassigned'}</Text>
        </View>
      </TouchableOpacity>
    </Animated.View>
  );

  return (
    <SafeAreaView style={styles.container}>
      <View style={styles.header}>
        <View>
          <Text style={styles.headerTitle}>Clubs & Orgs</Text>
          <Text style={styles.headerSubtitle}>Manage school clubs & faculty</Text>
        </View>
        <TouchableOpacity style={styles.addBtn} onPress={handleOpenCreateModal}>
          <Feather name="plus" size={20} color={theme.onPrimary} />
          <Text style={styles.addBtnText}>Create</Text>
        </TouchableOpacity>
      </View>

      <View style={styles.searchContainer}>
        <Feather name="search" size={20} color={theme.outline} />
        <TextInput 
          style={styles.searchInput}
          placeholder="Search clubs..."
          placeholderTextColor={theme.outline}
          value={searchQuery}
          onChangeText={setSearchQuery}
        />
      </View>

      {isLoading ? (
        <ActivityIndicator size="large" color={theme.primary} style={{ marginTop: 40 }} />
      ) : filteredClubs.length === 0 ? (
        <View style={styles.emptyState}>
          <Feather name="users" size={48} color={theme.outline} />
          <Text style={styles.emptyTitle}>No clubs found</Text>
          <Text style={styles.emptyDesc}>Start by creating a new club</Text>
        </View>
      ) : (
        <FlatList
          data={filteredClubs}
          keyExtractor={item => item.id}
          renderItem={renderClub}
          contentContainerStyle={styles.listContent}
          showsVerticalScrollIndicator={false}
        />
      )}

      {/* Create Modal */}
      <Modal visible={isCreateModalOpen} animationType="slide" transparent>
        <View style={styles.modalOverlay}>
          <View style={styles.modalContent}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>Create New Club</Text>
              <TouchableOpacity onPress={() => setIsCreateModalOpen(false)}>
                <Feather name="x" size={24} color={theme.onBackground} />
              </TouchableOpacity>
            </View>
            <ScrollView showsVerticalScrollIndicator={false}>
              <View style={styles.formGroup}>
                <Text style={styles.label}>Club Name</Text>
                <TextInput
                  style={styles.input}
                  placeholder="e.g. Science Club"
                  placeholderTextColor={theme.outline}
                  value={clubName}
                  onChangeText={setClubName}
                />
              </View>
              
              <View style={[styles.formGroup, { zIndex: 10 }]}>
                <Text style={styles.label}>In-charge Teacher</Text>
                <TouchableOpacity 
                  style={styles.input} 
                  onPress={() => setIsTeacherDropdownOpen(!isTeacherDropdownOpen)}
                >
                  <Text style={{ color: selectedTeacherId ? theme.onBackground : theme.outline }}>
                    {selectedTeacherId 
                      ? availableTeachers.find(t => t.id === selectedTeacherId)?.full_name 
                      : 'Select a teacher'}
                  </Text>
                  <Feather name={isTeacherDropdownOpen ? "chevron-up" : "chevron-down"} size={20} color={theme.outline} />
                </TouchableOpacity>
                {isTeacherDropdownOpen && (
                  <ScrollView nestedScrollEnabled style={styles.dropdown}>
                    {availableTeachers.map(teacher => (
                      <TouchableOpacity 
                        key={teacher.id} 
                        style={styles.dropdownItem}
                        onPress={() => {
                          setSelectedTeacherId(teacher.id);
                          setIsTeacherDropdownOpen(false);
                        }}
                      >
                        <Text style={styles.dropdownText}>{teacher.full_name}</Text>
                      </TouchableOpacity>
                    ))}
                  </ScrollView>
                )}
              </View>

              <View style={{ zIndex: -1 }}>
                <TouchableOpacity 
                  style={[styles.submitBtn, (!clubName || !selectedTeacherId) && { opacity: 0.5 }]} 
                  onPress={handleCreateClub}
                  disabled={!clubName || !selectedTeacherId || isSubmitting}
                >
                {isSubmitting ? (
                  <ActivityIndicator color={theme.onPrimary} />
                ) : (
                  <Text style={styles.submitBtnText}>Create Club</Text>
                )}
              </TouchableOpacity>
              </View>
            </ScrollView>
          </View>
        </View>
      </Modal>

      {/* Inspector Modal */}
      <Modal visible={isInspectorVisible} transparent animationType="fade" onRequestClose={() => setIsInspectorVisible(false)}>
        <View style={styles.inspectorOverlay}>
          <TouchableOpacity style={{ flex: 1 }} onPress={() => setIsInspectorVisible(false)} />
          {selectedClub && (
            <Animated.View entering={SlideInDown.duration(300)} exiting={SlideOutDown.duration(300)} style={styles.bottomSheet}>
              <View style={styles.sheetHeader}>
                <View>
                  <Text style={styles.sheetTitle}>{selectedClub.name}</Text>
                  <Text style={styles.sheetSubtitle}>In-charge: {selectedClub.teachers?.full_name || 'N/A'}</Text>
                </View>
                <TouchableOpacity onPress={() => setIsInspectorVisible(false)} style={styles.closeBtn}>
                  <Feather name="x" size={24} color={theme.onBackground} />
                </TouchableOpacity>
              </View>
              
              <View style={styles.tabRow}>
                {['Overview', 'Members', 'Activities'].map(tab => (
                  <TouchableOpacity key={tab} onPress={() => setActiveInspectorTab(tab)} style={[styles.tabBtn, activeInspectorTab === tab && styles.tabBtnActive]}>
                    <Text style={[styles.tabBtnText, activeInspectorTab === tab && styles.tabBtnTextActive]}>{tab}</Text>
                  </TouchableOpacity>
                ))}
              </View>

              <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.sheetScroll}>
                {activeInspectorTab === 'Overview' && (
                  <View style={styles.overviewSection}>
                    <View style={styles.statRow}>
                      <View style={styles.statBox}>
                        <Feather name="users" size={24} color="#60a5fa" />
                        <Text style={styles.statNumber}>{clubMembers.length}</Text>
                        <Text style={styles.statLabel}>Members</Text>
                      </View>
                      <View style={styles.statBox}>
                        <Feather name="activity" size={24} color="#c084fc" />
                        <Text style={styles.statNumber}>{clubActivities.length}</Text>
                        <Text style={styles.statLabel}>Activities</Text>
                      </View>
                    </View>

                    <View style={styles.aiBox}>
                      <View style={styles.aiHeader}>
                        <Feather name="star" size={16} color={theme.primary} />
                        <Text style={styles.aiTitle}>Exply AI Impact Summary</Text>
                      </View>
                      <Text style={styles.aiText}>{aiDisplayedText}</Text>
                    </View>
                  </View>
                )}

                {activeInspectorTab === 'Members' && (
                  <View style={styles.listSection}>
                    <View style={styles.searchContainerSmall}>
                      <Feather name="search" size={16} color={theme.outline} />
                      <TextInput 
                        style={styles.searchInputSmall}
                        placeholder="Search members..."
                        placeholderTextColor={theme.outline}
                        value={memberSearchQuery}
                        onChangeText={setMemberSearchQuery}
                      />
                    </View>
                    {clubMembers.filter(m => 
                      m.students?.full_name?.toLowerCase().includes(memberSearchQuery.toLowerCase()) || 
                      m.students?.admission_number?.toLowerCase().includes(memberSearchQuery.toLowerCase())
                    ).length === 0 ? (
                      <Text style={styles.emptyItalic}>No members found.</Text>
                    ) : (
                      clubMembers.filter(m => 
                        m.students?.full_name?.toLowerCase().includes(memberSearchQuery.toLowerCase()) || 
                        m.students?.admission_number?.toLowerCase().includes(memberSearchQuery.toLowerCase())
                      ).map(member => (
                        <View key={member.id} style={styles.listItemCard}>
                          <Text style={styles.listItemTitle}>{member.students?.full_name}</Text>
                          <Text style={styles.listItemSub}>ID: {member.students?.admission_number}</Text>
                        </View>
                      ))
                    )}
                  </View>
                )}

                {activeInspectorTab === 'Activities' && (
                  <View style={styles.listSection}>
                    {clubActivities.length === 0 ? (
                      <Text style={styles.emptyItalic}>No activities logged yet.</Text>
                    ) : (
                      clubActivities.map(activity => {
                        const isExpanded = expandedActivity === activity.id;
                        const text = activity.highlights || '';
                        const shouldTruncate = text.length > 100;
                        return (
                          <TouchableOpacity 
                            key={activity.id} 
                            style={styles.activityCard}
                            activeOpacity={0.8}
                            onPress={() => {
                              LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut);
                              setExpandedActivity(isExpanded ? null : activity.id);
                            }}
                          >
                            <Text style={styles.activityTitle}>{activity.title}</Text>
                            <Text style={styles.activityHighlights} numberOfLines={isExpanded ? undefined : 2}>
                              {text}
                            </Text>
                            {shouldTruncate && (
                              <Text style={styles.showMoreText}>
                                {isExpanded ? 'Show less' : 'Show more'}
                              </Text>
                            )}
                            <Text style={styles.activityDate}>
                              {new Date(activity.created_at).toLocaleDateString()}
                            </Text>
                          </TouchableOpacity>
                        );
                      })
                    )}
                  </View>
                )}
              </ScrollView>
            </Animated.View>
          )}
        </View>
      </Modal>

    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: theme.background },
  header: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', padding: 24, paddingTop: 110, paddingBottom: 16 },
  headerTitle: { fontSize: 28, fontWeight: 'bold', color: theme.onBackground },
  headerSubtitle: { fontSize: 14, color: theme.outline, marginTop: 4 },
  addBtn: { flexDirection: 'row', alignItems: 'center', backgroundColor: theme.primary, paddingHorizontal: 16, paddingVertical: 10, borderRadius: 12, gap: 8 },
  addBtnText: { color: theme.onPrimary, fontWeight: 'bold', fontSize: 14 },
  
  searchContainer: { flexDirection: 'row', alignItems: 'center', backgroundColor: theme.surface, marginHorizontal: 24, paddingHorizontal: 16, height: 50, borderRadius: 12, marginBottom: 16, borderWidth: 1, borderColor: '#333' },
  searchContainerSmall: { flexDirection: 'row', alignItems: 'center', backgroundColor: '#131313', paddingHorizontal: 16, height: 44, borderRadius: 12, marginBottom: 16, borderWidth: 1, borderColor: '#333' },
  searchInputSmall: { flex: 1, marginLeft: 12, color: theme.onBackground, fontSize: 14 },
  showMoreText: { color: theme.primary, fontSize: 13, marginTop: 4, fontWeight: 'bold' },
  searchInput: { flex: 1, marginLeft: 12, color: theme.onBackground, fontSize: 16 },
  
  listContent: { paddingHorizontal: 24, paddingBottom: 100, gap: 16 },
  card: { backgroundColor: theme.surface, borderRadius: 20, padding: 20, borderWidth: 1, borderColor: '#2a2a2a' },
  cardHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 16 },
  iconBox: { width: 48, height: 48, borderRadius: 16, backgroundColor: 'rgba(195,192,255,0.1)', alignItems: 'center', justifyContent: 'center' },
  deleteBtn: { padding: 8 },
  clubTitle: { fontSize: 20, fontWeight: 'bold', color: theme.onBackground, marginBottom: 4 },
  clubCategory: { fontSize: 13, color: theme.primary, fontWeight: '600', textTransform: 'uppercase' },
  divider: { height: 1, backgroundColor: '#333', marginVertical: 16 },
  metaRow: { flexDirection: 'row', alignItems: 'center', marginBottom: 8, gap: 8 },
  metaText: { color: theme.outline, fontSize: 14 },

  emptyState: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  emptyTitle: { fontSize: 20, fontWeight: 'bold', color: theme.onBackground, marginTop: 16 },
  emptyDesc: { fontSize: 14, color: theme.outline, marginTop: 8 },

  // Modals
  modalOverlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.7)', justifyContent: 'flex-end' },
  modalContent: { backgroundColor: theme.surface, borderTopLeftRadius: 32, borderTopRightRadius: 32, padding: 24, maxHeight: height * 0.85 },
  modalHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 24 },
  modalTitle: { fontSize: 20, fontWeight: 'bold', color: theme.onBackground },
  formGroup: { marginBottom: 20 },
  label: { color: theme.outline, fontSize: 14, marginBottom: 8 },
  input: { backgroundColor: '#131313', borderWidth: 1, borderColor: '#333', borderRadius: 12, padding: 16, color: theme.onBackground, fontSize: 16, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  dropdown: { backgroundColor: '#131313', borderWidth: 1, borderColor: '#333', borderRadius: 12, marginTop: 8, maxHeight: 150 },
  dropdownItem: { padding: 16, borderBottomWidth: 1, borderBottomColor: '#222' },
  dropdownText: { color: theme.onBackground, fontSize: 16 },
  submitBtn: { backgroundColor: theme.primary, borderRadius: 12, padding: 16, alignItems: 'center', marginTop: 12, marginBottom: 40 },
  submitBtnText: { color: theme.onPrimary, fontWeight: 'bold', fontSize: 16 },

  // Inspector Modal
  inspectorOverlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.7)', justifyContent: 'flex-end' },
  bottomSheet: { backgroundColor: '#131313', borderTopLeftRadius: 32, borderTopRightRadius: 32, height: height * 0.85, borderWidth: 1, borderColor: '#333' },
  sheetHeader: { flexDirection: 'row', justifyContent: 'space-between', padding: 24, borderBottomWidth: 1, borderBottomColor: '#222' },
  sheetTitle: { fontSize: 24, fontWeight: 'bold', color: '#fff' },
  sheetSubtitle: { fontSize: 14, color: theme.outline, marginTop: 4 },
  closeBtn: { padding: 8, backgroundColor: '#222', borderRadius: 20, alignSelf: 'flex-start' },
  
  tabRow: { flexDirection: 'row', borderBottomWidth: 1, borderBottomColor: '#222' },
  tabBtn: { flex: 1, paddingVertical: 16, alignItems: 'center' },
  tabBtnActive: { borderBottomWidth: 2, borderBottomColor: theme.primary },
  tabBtnText: { color: theme.outline, fontWeight: '600' },
  tabBtnTextActive: { color: theme.primary },
  
  sheetScroll: { padding: 24, paddingBottom: 60 },
  overviewSection: { gap: 24 },
  statRow: { flexDirection: 'row', gap: 16 },
  statBox: { flex: 1, backgroundColor: theme.surface, borderRadius: 20, padding: 20, alignItems: 'center', borderWidth: 1, borderColor: '#2a2a2a' },
  statNumber: { fontSize: 32, fontWeight: 'bold', color: '#fff', marginTop: 12 },
  statLabel: { fontSize: 14, color: theme.outline, marginTop: 4 },
  
  aiBox: { backgroundColor: 'rgba(195,192,255,0.05)', borderRadius: 20, padding: 20, borderWidth: 1, borderColor: 'rgba(195,192,255,0.2)' },
  aiHeader: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 12 },
  aiTitle: { color: theme.primary, fontWeight: 'bold', fontSize: 14, textTransform: 'uppercase', letterSpacing: 1 },
  aiText: { color: '#c7c4d8', fontSize: 15, lineHeight: 24 },
  
  listSection: { gap: 12 },
  emptyItalic: { color: theme.outline, fontStyle: 'italic', textAlign: 'center', marginTop: 20 },
  listItemCard: { backgroundColor: theme.surface, padding: 16, borderRadius: 12, borderWidth: 1, borderColor: '#2a2a2a' },
  listItemTitle: { color: '#fff', fontSize: 16, fontWeight: '600' },
  listItemSub: { color: theme.outline, fontSize: 13, marginTop: 4 },
  
  activityCard: { backgroundColor: theme.surface, padding: 16, borderRadius: 12, borderWidth: 1, borderColor: '#2a2a2a', borderLeftWidth: 4, borderLeftColor: '#c084fc' },
  activityTitle: { color: '#fff', fontSize: 16, fontWeight: '600' },
  activityHighlights: { color: theme.onBackground, fontSize: 14, marginTop: 8, lineHeight: 20 },
  activityDate: { color: theme.outline, fontSize: 12, marginTop: 12 },
});
