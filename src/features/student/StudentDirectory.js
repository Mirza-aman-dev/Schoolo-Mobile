import React, { useState, useEffect } from 'react';
import { 
  View, Text, StyleSheet, TouchableOpacity, 
  ActivityIndicator, Linking, ScrollView 
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useBottomTabBarHeight } from '@react-navigation/bottom-tabs';
import { Feather, MaterialIcons, FontAwesome5 } from '@expo/vector-icons';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { supabase } from '../../lib/supabase';
import Animated, { FadeInUp, FadeIn, FadeOut } from 'react-native-reanimated';
import { LinearGradient } from 'expo-linear-gradient';

const theme = {
  background: '#131313',
  primary: '#6366f1', // Indigo
  surface: '#1c1b1b',
  onSurface: '#e5e2e1',
  onSurfaceVariant: '#a1a1aa',
  emerald: '#10b981',
  blue: '#3b82f6',
  border: 'rgba(255,255,255,0.05)'
};

export default function StudentDirectory({ navigation }) {
  const insets = useSafeAreaInsets();
  const tabBarHeight = useBottomTabBarHeight();
  
  const [currentUser, setCurrentUser] = useState(null);
  const [isLoading, setIsLoading] = useState(true);
  const [classInfo, setClassInfo] = useState(null);
  const [classTeacher, setClassTeacher] = useState(null);
  const [subjectTeachers, setSubjectTeachers] = useState([]);

  useEffect(() => {
    const init = async () => {
      const stored = await AsyncStorage.getItem('currentUser');
      if (stored) {
        setCurrentUser(JSON.parse(stored));
      }
    };
    init();
  }, []);

  useEffect(() => {
    if (currentUser?.id) fetchFacultyData();
  }, [currentUser]);

  const fetchFacultyData = async () => {
    setIsLoading(true);
    try {
      // 1. Fetch Student's Class ID
      const { data: studentData } = await supabase
        .from('students')
        .select('class_id')
        .eq('id', currentUser.id)
        .single();

      if (!studentData?.class_id) throw new Error("No class assigned");

      // 2. Fetch Class Details & Class Teacher
      const { data: clsData } = await supabase
        .from('classes')
        .select('class_name, teachers(*)')
        .eq('id', studentData.class_id)
        .single();

      if (clsData) {
        setClassInfo(clsData.class_name);
        setClassTeacher(clsData.teachers); 
      }

      // 3. Fetch all Subjects and their assigned Subject Teachers for this Class
      const { data: subjectsData } = await supabase
        .from('class_subjects')
        .select('subject_name, teachers(*)')
        .eq('class_id', studentData.class_id)
        .order('subject_name', { ascending: true });

      if (subjectsData) {
        setSubjectTeachers(subjectsData);
      }

    } catch (error) {
      console.error("Error fetching directory:", error);
    }
    
    setIsLoading(false);
  };

  const handleEmail = (email) => {
    if (email) {
      Linking.openURL(`mailto:${email}`);
    }
  };

  if (isLoading) {
    return (
      <View style={[styles.container, { justifyContent: 'center', alignItems: 'center' }]}>
        <ActivityIndicator size="large" color={theme.primary} />
        <Text style={{color: theme.onSurfaceVariant, marginTop: 12}}>Loading Faculty Directory...</Text>
      </View>
    );
  }

  return (
    <View style={styles.container}>
      <Animated.ScrollView 
        entering={FadeIn} exiting={FadeOut}
        contentContainerStyle={[styles.scrollContent, { paddingTop: Math.max(insets.top, 16) + 70, paddingBottom: tabBarHeight + 20 }]}
        showsVerticalScrollIndicator={false}
      >
        <TouchableOpacity onPress={() => navigation.openDrawer()} style={styles.backBtn}>
          <Feather name="menu" size={18} color={theme.onSurfaceVariant} />
          <Text style={styles.backText}>Menu</Text>
        </TouchableOpacity>

        {/* 1. DIRECTORY HERO */}
        <Animated.View entering={FadeInUp.delay(100)} style={styles.heroContainer}>
          <LinearGradient colors={['rgba(99, 102, 241, 0.15)', 'rgba(10, 10, 10, 1)']} style={styles.heroGradient}>
            <View style={styles.heroHeader}>
               <View style={styles.classBadge}>
                 <Text style={styles.classBadgeText}>CLASS {classInfo || 'N/A'}</Text>
               </View>
            </View>
            <View style={styles.heroContentRow}>
               <View style={styles.heroTextCol}>
                 <Text style={styles.heroTitle}>Faculty Directory</Text>
                 <Text style={styles.heroSubtitle}>
                   Your dedicated academic team. Connect with your class teacher for general inquiries or reach out directly to subject specialists.
                 </Text>
               </View>
               <View style={styles.facultyCountBox}>
                 <Feather name="users" size={24} color={theme.primary} style={{ opacity: 0.8, marginBottom: 4 }} />
                 <Text style={styles.facultyCountNum}>{subjectTeachers.length + (classTeacher ? 1 : 0)}</Text>
                 <Text style={styles.facultyCountLabel}>TOTAL FACULTY</Text>
               </View>
            </View>
          </LinearGradient>
        </Animated.View>

        {/* 2. PRIMARY CLASS TEACHER */}
        <Animated.View entering={FadeInUp.delay(200)} style={styles.sectionContainer}>
          <View style={styles.sectionHeader}>
             <Feather name="star" size={14} color={theme.emerald} />
             <Text style={styles.sectionTitle}>Primary Class Teacher</Text>
          </View>

          {!classTeacher ? (
            <View style={styles.emptyState}>
               <Text style={styles.emptyStateText}>No class teacher assigned yet.</Text>
            </View>
          ) : (
            <View style={styles.primaryTeacherCard}>
               <View style={styles.primaryTeacherRow}>
                  <View style={styles.primaryTeacherAvatar}>
                     <Text style={styles.primaryTeacherAvatarText}>{classTeacher.full_name.charAt(0)}</Text>
                  </View>
                  <View style={styles.primaryTeacherDetails}>
                     <Text style={styles.primaryTeacherName}>{classTeacher.full_name}</Text>
                     <Text style={styles.primaryTeacherRole}>Class {classInfo} Form Tutor</Text>
                     <View style={styles.primaryContactBadge}>
                        <Text style={styles.primaryContactText}>PRIMARY CONTACT</Text>
                     </View>
                  </View>
               </View>
               <TouchableOpacity 
                 style={styles.messageBtn} 
                 onPress={() => handleEmail(classTeacher.email)}
                 activeOpacity={0.7}
               >
                 <Feather name="mail" size={16} color={theme.onSurfaceVariant} />
                 <Text style={styles.messageBtnText}>Message Tutor</Text>
               </TouchableOpacity>
            </View>
          )}
        </Animated.View>

        {/* 3. SUBJECT TEACHERS GRID */}
        <Animated.View entering={FadeInUp.delay(300)} style={styles.sectionContainer}>
          <View style={styles.sectionHeader}>
             <Feather name="book-open" size={14} color={theme.blue} />
             <Text style={styles.sectionTitle}>Subject Specialists</Text>
          </View>

          {subjectTeachers.length === 0 ? (
             <View style={styles.emptyState}>
               <Text style={styles.emptyStateText}>Subject mapping incomplete. Please check back later.</Text>
             </View>
          ) : (
             <View style={styles.gridContainer}>
                {subjectTeachers.map((mapping, idx) => {
                   const teacher = mapping.teachers;
                   return (
                     <View key={idx} style={styles.gridCard}>
                        <View style={styles.gridCardHeader}>
                           <View style={styles.subjectBadge}>
                              <Text style={styles.subjectBadgeText}>{mapping.subject_name}</Text>
                           </View>
                           <Feather name="award" size={16} color={theme.onSurfaceVariant} style={{ opacity: 0.6 }} />
                        </View>
                        
                        <View style={styles.gridCardBody}>
                           <View style={styles.subjectTeacherAvatar}>
                              <Text style={styles.subjectTeacherAvatarText}>{teacher ? teacher.full_name.charAt(0) : '?'}</Text>
                           </View>
                           <View style={styles.subjectTeacherDetails}>
                              <Text style={styles.subjectTeacherName}>{teacher ? teacher.full_name : 'Faculty Pending'}</Text>
                              <Text style={styles.subjectTeacherRole}>Course Specialist</Text>
                           </View>
                        </View>

                        {teacher?.email ? (
                           <TouchableOpacity style={styles.emailBtn} onPress={() => handleEmail(teacher.email)}>
                              <Text style={styles.emailBtnText}>Email Faculty</Text>
                           </TouchableOpacity>
                        ) : (
                           <View style={styles.emailBtnDisabled}>
                              <Text style={styles.emailBtnTextDisabled}>Contact Unavailable</Text>
                           </View>
                        )}
                     </View>
                   );
                })}
             </View>
          )}
        </Animated.View>

      </Animated.ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: theme.background },
  scrollContent: { paddingHorizontal: 20 },
  
  backBtn: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 20, paddingVertical: 10 },
  backText: { color: theme.onSurfaceVariant, fontSize: 14, fontWeight: '500' },

  heroContainer: { 
    borderRadius: 24, 
    borderWidth: 1, 
    borderColor: 'rgba(99, 102, 241, 0.2)', 
    overflow: 'hidden',
    marginBottom: 30,
    backgroundColor: '#0a0a0a'
  },
  heroGradient: { padding: 24 },
  heroHeader: { marginBottom: 16 },
  classBadge: {
    backgroundColor: 'rgba(99, 102, 241, 0.15)',
    borderWidth: 1,
    borderColor: 'rgba(99, 102, 241, 0.3)',
    alignSelf: 'flex-start',
    paddingHorizontal: 12,
    paddingVertical: 4,
    borderRadius: 20,
  },
  classBadgeText: { color: theme.primary, fontSize: 10, fontWeight: 'bold', letterSpacing: 1 },
  heroContentRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 16 },
  heroTextCol: { flex: 1 },
  heroTitle: { fontSize: 26, fontWeight: '300', color: '#fff', marginBottom: 8 },
  heroSubtitle: { fontSize: 13, color: theme.onSurfaceVariant, lineHeight: 20 },
  facultyCountBox: {
    backgroundColor: 'rgba(255,255,255,0.03)',
    borderWidth: 1,
    borderColor: theme.border,
    borderRadius: 16,
    padding: 16,
    alignItems: 'center',
    minWidth: 90
  },
  facultyCountNum: { fontSize: 24, fontWeight: '300', color: '#fff' },
  facultyCountLabel: { fontSize: 9, color: theme.onSurfaceVariant, letterSpacing: 1, marginTop: 4, fontWeight: 'bold' },

  sectionContainer: { marginBottom: 30 },
  sectionHeader: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 16 },
  sectionTitle: { fontSize: 11, fontWeight: 'bold', color: theme.onSurfaceVariant, letterSpacing: 1, textTransform: 'uppercase' },

  emptyState: { backgroundColor: '#0a0a0a', borderWidth: 1, borderColor: theme.border, borderRadius: 20, padding: 24, alignItems: 'center', borderStyle: 'dashed' },
  emptyStateText: { color: theme.onSurfaceVariant, fontSize: 13 },

  primaryTeacherCard: {
    backgroundColor: 'rgba(16, 185, 129, 0.03)',
    borderWidth: 1,
    borderColor: 'rgba(16, 185, 129, 0.2)',
    borderRadius: 24,
    padding: 20,
  },
  primaryTeacherRow: { flexDirection: 'row', alignItems: 'center', gap: 16, marginBottom: 20 },
  primaryTeacherAvatar: {
    width: 60, height: 60, borderRadius: 30,
    backgroundColor: 'rgba(16, 185, 129, 0.15)',
    borderWidth: 1, borderColor: 'rgba(16, 185, 129, 0.3)',
    justifyContent: 'center', alignItems: 'center'
  },
  primaryTeacherAvatarText: { fontSize: 24, fontWeight: '300', color: theme.emerald },
  primaryTeacherDetails: { flex: 1 },
  primaryTeacherName: { fontSize: 18, fontWeight: '500', color: '#fff', marginBottom: 4 },
  primaryTeacherRole: { fontSize: 12, color: theme.onSurfaceVariant, fontFamily: 'Courier', marginBottom: 8 },
  primaryContactBadge: {
    backgroundColor: 'rgba(16, 185, 129, 0.1)',
    borderWidth: 1, borderColor: 'rgba(16, 185, 129, 0.2)',
    alignSelf: 'flex-start', paddingHorizontal: 8, paddingVertical: 2, borderRadius: 6,
  },
  primaryContactText: { color: theme.emerald, fontSize: 9, fontWeight: 'bold', letterSpacing: 1 },
  
  messageBtn: {
    backgroundColor: '#050505',
    borderWidth: 1, borderColor: theme.border,
    flexDirection: 'row', justifyContent: 'center', alignItems: 'center', gap: 8,
    paddingVertical: 14, borderRadius: 12,
  },
  messageBtnText: { color: '#fff', fontSize: 13, fontWeight: '500' },

  gridContainer: { flexDirection: 'row', flexWrap: 'wrap', gap: 12, justifyContent: 'space-between' },
  gridCard: {
    width: '48%',
    backgroundColor: '#0a0a0a',
    borderWidth: 1, borderColor: theme.border,
    borderRadius: 20,
    padding: 16,
    flexDirection: 'column',
  },
  gridCardHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 16 },
  subjectBadge: {
    backgroundColor: 'rgba(59, 130, 246, 0.1)',
    borderWidth: 1, borderColor: 'rgba(59, 130, 246, 0.2)',
    paddingHorizontal: 8, paddingVertical: 4, borderRadius: 6,
  },
  subjectBadgeText: { color: theme.blue, fontSize: 9, fontWeight: 'bold', letterSpacing: 1, textTransform: 'uppercase' },
  
  gridCardBody: { flexDirection: 'row', alignItems: 'center', gap: 12, marginBottom: 16 },
  subjectTeacherAvatar: {
    width: 40, height: 40, borderRadius: 20,
    backgroundColor: 'rgba(255,255,255,0.05)',
    borderWidth: 1, borderColor: 'rgba(255,255,255,0.1)',
    justifyContent: 'center', alignItems: 'center'
  },
  subjectTeacherAvatarText: { fontSize: 16, fontWeight: '300', color: theme.onSurface },
  subjectTeacherDetails: { flex: 1 },
  subjectTeacherName: { fontSize: 13, fontWeight: '500', color: '#fff', marginBottom: 2 },
  subjectTeacherRole: { fontSize: 9, color: theme.onSurfaceVariant, fontFamily: 'Courier' },

  emailBtn: {
    backgroundColor: 'rgba(255,255,255,0.05)',
    borderWidth: 1, borderColor: theme.border,
    paddingVertical: 10, borderRadius: 10,
    alignItems: 'center'
  },
  emailBtnText: { color: theme.onSurface, fontSize: 11, fontWeight: '500' },
  emailBtnDisabled: {
    backgroundColor: '#050505',
    borderWidth: 1, borderColor: theme.border,
    paddingVertical: 10, borderRadius: 10,
    alignItems: 'center', opacity: 0.5
  },
  emailBtnTextDisabled: { color: theme.onSurfaceVariant, fontSize: 11, fontWeight: '500' },
});
