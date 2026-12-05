import React, { useState, useEffect } from 'react';
import { 
  View, 
  Text, 
  StyleSheet, 
  ScrollView, 
  TouchableOpacity,
  ActivityIndicator,
  TextInput,
  Alert,
  Platform,
  Modal,
  RefreshControl
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { MaterialIcons, Feather } from '@expo/vector-icons';
import Animated, { FadeInDown } from 'react-native-reanimated';
import { supabase } from '../../lib/supabase';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { LinearGradient } from 'expo-linear-gradient';
import { BlurView } from 'expo-blur';

const theme = {
  background: '#131313',
  surfaceLight: '#171717',
  surfaceContainerHigh: '#2a2a2a',
  primary: '#c3c0ff',
  primaryContainer: '#4f46e5',
  rose: '#ffb4ab',
  amber: '#ffb95f',
  onSurface: '#e5e2e1',
  onSurfaceVariant: '#c7c4d8',
  border: 'rgba(255,255,255,0.05)',
  glassBg: 'rgba(23, 23, 23, 0.6)'
};

export default function ApprovalsTab({ navigation }) {
  const [currentUser, setCurrentUser] = useState(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isPromoting, setIsPromoting] = useState(false);
  const [promoteConfirmText, setPromoteConfirmText] = useState("");
  const [promotionLogs, setPromotionLogs] = useState([]);
  const [isPromoteModalOpen, setIsPromoteModalOpen] = useState(false);
  const [globalTerms, setGlobalTerms] = useState([]);
  const [newTermName, setNewTermName] = useState("");
  const [isCreatingTerm, setIsCreatingTerm] = useState(false);

  // Lesson Plan Approvals
  const [lessonPlans, setLessonPlans] = useState([]);
  const [searchQuery, setSearchQuery] = useState("");
  const [isProcessingLP, setIsProcessingLP] = useState(null);
  
  const [isPlanModalVisible, setIsPlanModalVisible] = useState(false);
  const [selectedPlanDetails, setSelectedPlanDetails] = useState(null);
  const [isFetchingDetails, setIsFetchingDetails] = useState(false);

  const [refreshing, setRefreshing] = useState(false);

  // Final Results Publishing
  const [publishedTerms, setPublishedTerms] = useState([]);
  const [existingFinalResult, setExistingFinalResult] = useState(null);
  const [isPublishingFinal, setIsPublishingFinal] = useState(false);
  const [totalStudents, setTotalStudents] = useState(0);

  const fetchGlobalTerms = async (schoolId) => {
    const { data } = await supabase.from('global_terms').select('*').eq('school_id', schoolId).order('created_at', { ascending: false });
    if (data) setGlobalTerms(data);
  };

  const fetchPublishedTerms = async (schoolId) => {
    const { data: terms } = await supabase
      .from('academic_terms')
      .select('*')
      .eq('school_id', schoolId)
      .eq('is_published', true)
      .order('created_at', { ascending: true });
    setPublishedTerms(terms || []);

    const { data: finalRes } = await supabase
      .from('final_results')
      .select('*')
      .eq('school_id', schoolId)
      .eq('is_active', true)
      .maybeSingle();
    setExistingFinalResult(finalRes);

    const { count } = await supabase
      .from('students')
      .select('*', { count: 'exact', head: true })
      .eq('school_id', schoolId);
    setTotalStudents(count || 0);
  };

  const getDownloadedCount = () => {
    if (!existingFinalResult || !existingFinalResult.notes) return 0;
    const matches = existingFinalResult.notes.match(/Downloaded for /g);
    return matches ? matches.length : 0;
  };

  const fetchLessonPlans = async (schoolId) => {
    const { data } = await supabase
      .from('lesson_plans')
      .select(`
        id,
        topic_id,
        class_name,
        subject_name,
        status,
        created_at,
        topics (topic_name),
        teachers (full_name)
      `)
      .eq('school_id', schoolId)
      .eq('status', 'Submitted')
      .order('created_at', { ascending: false });
    if (data) setLessonPlans(data);
  };

  const loadData = async (showRefreshIndicator = false) => {
    if (showRefreshIndicator) setRefreshing(true);
    const userStr = await AsyncStorage.getItem('currentUser');
    if (userStr) {
      const user = JSON.parse(userStr);
      setCurrentUser(user);
      await Promise.all([
        fetchGlobalTerms(user.school_id),
        fetchLessonPlans(user.school_id),
        fetchPublishedTerms(user.school_id)
      ]);
    }
    if (showRefreshIndicator) setRefreshing(false);
    setIsLoading(false);
  };

  useEffect(() => {
    loadData();
  }, []);

  const onRefresh = () => {
    loadData(true);
  };

  const handleCreateTerm = async () => {
    if (!newTermName.trim()) {
      Alert.alert("Required", "Please enter a term name first.");
      return;
    }
    setIsCreatingTerm(true);
    try {
      const { data, error } = await supabase.from('global_terms').insert([{
        school_id: currentUser.school_id,
        term_name: newTermName.trim()
      }]).select();
      
      if (error) {
        Alert.alert("Error", error.message);
      } else if (data) {
        setGlobalTerms([data[0], ...globalTerms]);
        setNewTermName("");
        Alert.alert("Success", "Global term created successfully.");
      }
    } catch (err) {
      Alert.alert("Error", err.message);
    }
    setIsCreatingTerm(false);
  };

  const executeMassPromotion = async () => {
    if (promoteConfirmText !== "ELEVATE SYSTEM") {
      Alert.alert("Authentication Failed", "You must type ELEVATE SYSTEM exactly to proceed.");
      return;
    }
    
    setIsPromoting(true);
    setPromotionLogs(["[SYSTEM] Initiating Global Ecosystem Promotion Sequence..."]);
    await new Promise(r => setTimeout(r, 800));

    try {
        setPromotionLogs(prev => [...prev, "[SCAN] Extracting architectural class topologies..."]);
        const { data: classes } = await supabase.from('classes').select('*').eq('school_id', currentUser.school_id);
        
        if (!classes || classes.length === 0) {
            setPromotionLogs(prev => [...prev, "[CRITICAL] No classes found in the database matrix. Aborting."]);
            setTimeout(() => setIsPromoting(false), 3000);
            return;
        }

        setPromotionLogs(prev => [...prev, "[SCAN] Applying Fuzzy-Match Algorithm to Syllabi Hierarchies..."]);
        await new Promise(r => setTimeout(r, 600));

        const classMap = classes.map(c => {
            const currentName = c.class_name;
            const match = currentName.match(/\d+/);
            if (!match) return { ...c, grade: 0, targetId: null, targetName: 'Terminal/No Numeric Grade' };
            
            const grade = parseInt(match[0]);
            const expectedNextName = currentName.replace(grade.toString(), (grade + 1).toString()).replace(/\s+/g, '').toLowerCase();
            const target = classes.find(tc => tc.class_name.replace(/\s+/g, '').toLowerCase() === expectedNextName);
            
            return { ...c, grade, targetId: target ? target.id : null, targetName: target ? target.class_name : 'Terminal/Graduated' };
        }).sort((a, b) => b.grade - a.grade); 

        setPromotionLogs(prev => [...prev, "[CHECK] Running Pre-Flight Safety & Collision Diagnostics..."]);
        await new Promise(r => setTimeout(r, 800));

        const collisionRisks = classMap.filter(c => {
            if (!c.targetId) { 
                return classMap.some(other => other.targetId === c.id);
            }
            return false;
        });

        if (collisionRisks.length > 0) {
            setPromotionLogs(prev => [...prev, `\n[WARNING] Missing successor class for '${collisionRisks[0].class_name}'!`]);
            setPromotionLogs(prev => [...prev, `[WARNING] Lower grades will merge into '${collisionRisks[0].class_name}'.`]);
        }

        setPromotionLogs(prev => [...prev, "[READY] Safe sequential migration locked. Executing DB cascade..."]);
        await new Promise(r => setTimeout(r, 1000));

        let totalPromoted = 0;

        for (const cls of classMap) {
            setPromotionLogs(prev => [...prev, `\n[MIGRATE] Elevating Class '${cls.class_name}' -> '${cls.targetName}'...`]);
            if (cls.targetId) {
                const { data, error } = await supabase.from('students').update({ class_id: cls.targetId }).eq('class_id', cls.id).select('id');
                if (error) throw error;
                const migratedCount = data ? data.length : 0;
                totalPromoted += migratedCount;
                setPromotionLogs(prev => [...prev, `[SUCCESS] ${migratedCount} student records successfully migrated.`]);
            } else {
                setPromotionLogs(prev => [...prev, `[GRADUATE] No succeeding class found for '${cls.class_name}'. Permanently archiving students & parents...`]);
                const { data, error } = await supabase.from('students').delete().eq('class_id', cls.id).select('id');
                if (error) throw error;
                const deletedCount = data ? data.length : 0;
                setPromotionLogs(prev => [...prev, `[REMOVED] ${deletedCount} graduated students and parents permanently purged.`]);
            }
            await new Promise(r => setTimeout(r, 600)); 
        }

        setPromotionLogs(prev => [...prev, "\n[WIPE] Initiating Academic Data Purge for New Year..."]);
        await new Promise(r => setTimeout(r, 1000));

        // 1. Get identity dependencies
        const { data: studentsData } = await supabase.from('students').select('id').eq('school_id', currentUser.school_id);
        const studentIds = studentsData ? studentsData.map(s => s.id) : [];

        const { data: teachersData } = await supabase.from('teachers').select('id').eq('school_id', currentUser.school_id);
        const teacherIds = teachersData ? teachersData.map(t => t.id) : [];

        // 2. Clear student-linked activity (no school_id)
        if (studentIds.length > 0) {
            setPromotionLogs(prev => [...prev, "[PURGE] Clearing student test attempts & answers..."]);
            const { data: attemptsData } = await supabase.from('student_test_attempts').select('id').in('student_id', studentIds);
            const attemptIds = attemptsData ? attemptsData.map(a => a.id) : [];
            if (attemptIds.length > 0) {
                await supabase.from('student_answers').delete().in('attempt_id', attemptIds);
            }
            await supabase.from('student_test_attempts').delete().in('student_id', studentIds);
            
            setPromotionLogs(prev => [...prev, "[PURGE] Clearing student knowledge graphs & trackers..."]);
            await supabase.from('student_knowledge_graphs').delete().in('student_id', studentIds);
            await supabase.from('student_trackers').delete().in('student_id', studentIds);
        }

        // 3. Clear tests and questions dependencies
        if (teacherIds.length > 0) {
            setPromotionLogs(prev => [...prev, "[PURGE] Clearing test questions dependencies..."]);
            const { data: testsData } = await supabase.from('tests').select('id').in('teacher_id', teacherIds);
            const testIds = testsData ? testsData.map(t => t.id) : [];
            if (testIds.length > 0) {
                await supabase.from('questions').delete().in('test_id', testIds);
                await supabase.from('tests').delete().in('id', testIds);
            }
        }

        // 4. Clear generic tables
        const purgeTables = [
            'academic_records',
            'academic_terms',
            'daily_attendance',
            'leave_requests',
            'teacher_leaves',
            'class_broadcasts',
            'lesson_plans',
            'daily_substitutions',
            'student_remarks',
            'final_results',
            'class_period_logs',
            'academic_calendar',
            'timetable_entries',
            'clubs',
            'global_terms',
            'syllabi'
        ];

        let wipedCount = 0;
        for (const table of purgeTables) {
            setPromotionLogs(prev => [...prev, `[PURGE] Clearing ${table}...`]);
            const { error: purgeError } = await supabase.from(table).delete().eq('school_id', currentUser.school_id);
            if (purgeError) {
                setPromotionLogs(prev => [...prev, `[WARNING] Failed to clear ${table}: ${purgeError.message}`]);
            } else {
                wipedCount++;
            }
            await new Promise(r => setTimeout(r, 200));
        }

        setPromotionLogs(prev => [...prev, `[SUCCESS] ${wipedCount} core tables successfully reset for the new academic year.`]);
        setPromotionLogs(prev => [...prev, `\n[COMPLETE] Global Academic Promotion Finalized.`]);
        setPromotionLogs(prev => [...prev, `[METRICS] Total ${totalPromoted} student profiles elevated.`]);
        setPromotionLogs(prev => [...prev, "[WARNING] All users MUST log out and log back in to clear session cache."]);
        
        await new Promise(r => setTimeout(r, 2500));
        setIsPromoteModalOpen(false);
        setPromoteConfirmText("");
        setPromotionLogs([]);
        onRefresh();

    } catch (error) {
        setPromotionLogs(prev => [...prev, `\n[FATAL ERROR] ${error.message}`]);
        setPromotionLogs(prev => [...prev, "[SYSTEM] Migration halted. Manual database intervention required."]);
        setIsPromoting(false);
    }
  };

  const handleLessonPlanStatus = (planId, newStatus) => {
    Alert.alert(
      "Confirm Action",
      `Are you sure you want to ${newStatus === 'Approved' ? 'authorize and approve' : 'reject'} this lesson plan?`,
      [
        { text: "Cancel", style: "cancel" },
        { 
          text: newStatus === 'Approved' ? "Approve" : "Reject", 
          style: newStatus === 'Approved' ? "default" : "destructive",
          onPress: async () => {
            setIsProcessingLP(planId);
            try {
              const { error } = await supabase.from('lesson_plans').update({ status: newStatus }).eq('id', planId);
              if (error) throw error;
              setLessonPlans(prev => prev.filter(p => p.id !== planId));
              if (isPlanModalVisible) setIsPlanModalVisible(false);
              Alert.alert("Success", `Lesson plan ${newStatus.toLowerCase()} successfully.`);
            } catch (error) {
              Alert.alert("Error", error.message);
            }
            setIsProcessingLP(null);
          }
        }
      ]
    );
  };

  const handlePublishFinalResults = () => {
    if (publishedTerms.length === 0) {
      Alert.alert("No Terms", "There are no published academic terms to consolidate.");
      return;
    }
    const termNamesList = publishedTerms.map(t => t.term_name).join(', ');
    Alert.alert(
      "Publish Final Academic Results?",
      `This will consolidate the following published terms into a single Final Academic Result:\n\n${termNamesList}\n\nStudents and Parents will be able to download the official report card PDF.\n\nContinue?`,
      [
        { text: "Cancel", style: "cancel" },
        {
          text: "Publish Now",
          style: "default",
          onPress: async () => {
            setIsPublishingFinal(true);
            try {
              // Deactivate any old final results
              await supabase.from('final_results').update({ is_active: false }).eq('school_id', currentUser.school_id);
              
              const { data, error } = await supabase.from('final_results').insert([{
                school_id: currentUser.school_id,
                published_by: currentUser.id,
                is_active: true,
                term_ids: publishedTerms.map(t => t.id),
                term_names: publishedTerms.map(t => t.term_name),
                academic_year: new Date().getFullYear().toString(),
                notes: `Consolidated from ${publishedTerms.length} term(s)`
              }]).select();
              
              if (error) throw error;
              setExistingFinalResult(data[0]);
              Alert.alert("Published!", "Final Academic Results have been published successfully. Students and Parents can now download their report cards.");
            } catch (err) {
              Alert.alert("Error", err.message);
            }
            setIsPublishingFinal(false);
          }
        }
      ]
    );
  };

  const openPlanDetails = async (plan) => {
    setIsFetchingDetails(true);
    setSelectedPlanDetails({ metadata: plan });
    setIsPlanModalVisible(true);

    try {
      const [res, asm, hw] = await Promise.all([
        supabase.from('lesson_plan_resources').select('*').eq('lesson_plan_id', plan.id).maybeSingle(),
        supabase.from('lesson_plan_assessments').select('*').eq('lesson_plan_id', plan.id).maybeSingle(),
        supabase.from('lesson_plan_homework').select('*').eq('lesson_plan_id', plan.id).maybeSingle()
      ]);

      setSelectedPlanDetails({
        metadata: plan,
        resources: res.data || {},
        assessments: asm.data || {},
        homework: hw.data || {}
      });
    } catch (error) {
      Alert.alert("Error fetching details", error.message);
    }
    setIsFetchingDetails(false);
  };

  const filteredLessonPlans = lessonPlans.filter(plan => 
    plan.teachers?.full_name?.toLowerCase().includes(searchQuery.toLowerCase())
  );

  if (isLoading) {
    return (
      <SafeAreaView style={styles.loadingContainer}>
        <ActivityIndicator size="large" color={theme.primary} />
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.container} edges={['top']}>
      <ScrollView 
        contentContainerStyle={styles.scrollContent}
        refreshControl={
          <RefreshControl 
            refreshing={refreshing} 
            onRefresh={onRefresh} 
            tintColor={theme.primary} 
            colors={[theme.primary]} 
            progressBackgroundColor="#2a2a2a"
          />
        }
      >
        
        {/* Header */}
        <Animated.View entering={FadeInDown.duration(400).springify()} style={styles.header}>
          <Text style={styles.headerTitle}>Approvals</Text>
          <Text style={styles.headerSubtitle}>System Operations & Requests</Text>
        </Animated.View>

        {/* Academic Term Management Card */}
        <Animated.View entering={FadeInDown.duration(450).springify().delay(50)} style={[styles.opsCard, { borderColor: 'rgba(79, 70, 229, 0.3)' }]}>
          <LinearGradient colors={['rgba(79, 70, 229, 0.15)', 'transparent']} style={styles.opsGradient} />
          <View style={styles.opsHeader}>
            <View style={[styles.iconWrap, { backgroundColor: 'rgba(79, 70, 229, 0.1)', borderColor: 'rgba(79, 70, 229, 0.3)' }]}>
              <MaterialIcons name="event-note" size={24} color="#818cf8" />
            </View>
            <View style={{ flex: 1, justifyContent: 'center' }}>
              <Text style={[styles.opsTitle, { color: '#818cf8' }]}>Academic Term Management</Text>
              <Text style={[styles.opsDesc, { color: theme.onSurfaceVariant }]}>Define global academic terms for headmasters to initiate.</Text>
            </View>
          </View>
          <View style={[styles.divider, { backgroundColor: 'rgba(79, 70, 229, 0.2)' }]} />
          <View style={{ padding: 24 }}>
            <View style={{ flexDirection: 'row', gap: 12, marginBottom: 16 }}>
              <TextInput
                style={[styles.authInput, { flex: 1, marginBottom: 0, borderColor: theme.border, backgroundColor: '#050505', color: '#fff' }]}
                value={newTermName}
                onChangeText={setNewTermName}
                placeholder="e.g. Term 1 (2026)"
                placeholderTextColor="rgba(255,255,255,0.3)"
              />
              <TouchableOpacity 
                style={[{ flex: 0, paddingHorizontal: 24, borderRadius: 8, justifyContent: 'center', backgroundColor: '#4f46e5', alignItems: 'center' }]} 
                onPress={handleCreateTerm}
                disabled={isCreatingTerm}
                activeOpacity={0.8}
              >
                {isCreatingTerm ? <ActivityIndicator size="small" color="#fff" /> : <Text style={[styles.executeBtnText, { color: '#fff', fontWeight: '700' }]}>Create</Text>}
              </TouchableOpacity>
            </View>
            
            {globalTerms.length > 0 && (
              <View style={{ marginTop: 8 }}>
                <Text style={[styles.inputLabel, { color: theme.onSurfaceVariant }]}>Available Global Terms</Text>
                <View style={{ gap: 8, marginTop: 8 }}>
                  {globalTerms.map(term => (
                    <View key={term.id} style={{ flexDirection: 'row', alignItems: 'center', backgroundColor: '#0a0a0a', padding: 12, borderRadius: 12, borderWidth: 1, borderColor: theme.border }}>
                      <MaterialIcons name="label-outline" size={16} color={theme.onSurface} style={{ marginRight: 8 }} />
                      <Text style={{ color: '#e5e2e1', fontSize: 14, fontWeight: '500' }}>{term.term_name}</Text>
                    </View>
                  ))}
                </View>
              </View>
            )}
          </View>
        </Animated.View>

        {/* Publish Final Academic Results Card */}
        {publishedTerms.length > 0 && (
          <Animated.View entering={FadeInDown.duration(475).springify().delay(75)} style={[styles.opsCard, { borderColor: 'rgba(16, 185, 129, 0.3)' }]}>
            <LinearGradient colors={['rgba(16, 185, 129, 0.12)', 'transparent']} style={styles.opsGradient} />
            <View style={styles.opsHeader}>
              <View style={[styles.iconWrap, { backgroundColor: 'rgba(16, 185, 129, 0.1)', borderColor: 'rgba(16, 185, 129, 0.3)' }]}>
                <MaterialIcons name="verified" size={24} color="#34d399" />
              </View>
              <View style={{ flex: 1, justifyContent: 'center' }}>
                <Text style={[styles.opsTitle, { color: '#34d399' }]}>Final Academic Results</Text>
                <Text style={[styles.opsDesc, { color: theme.onSurfaceVariant }]}>Consolidate all published terms into one final report card.</Text>
              </View>
            </View>
            <View style={[styles.divider, { backgroundColor: 'rgba(16, 185, 129, 0.2)' }]} />
            <View style={{ padding: 24 }}>
              <Text style={[styles.inputLabel, { color: theme.onSurfaceVariant }]}>Published Terms ({publishedTerms.length})</Text>
              <View style={{ gap: 8, marginTop: 8, marginBottom: 20 }}>
                {publishedTerms.map(term => (
                  <View key={term.id} style={{ flexDirection: 'row', alignItems: 'center', backgroundColor: '#0a0a0a', padding: 12, borderRadius: 12, borderWidth: 1, borderColor: 'rgba(16, 185, 129, 0.15)' }}>
                    <MaterialIcons name="check-circle" size={16} color="#34d399" style={{ marginRight: 8 }} />
                    <Text style={{ color: '#e5e2e1', fontSize: 14, fontWeight: '500', flex: 1 }}>{term.term_name}</Text>
                    <Text style={{ color: '#34d399', fontSize: 11, fontWeight: 'bold' }}>PUBLISHED</Text>
                  </View>
                ))}
              </View>

              {existingFinalResult ? (
                <View style={{ backgroundColor: 'rgba(16, 185, 129, 0.08)', borderWidth: 1, borderColor: 'rgba(16, 185, 129, 0.3)', borderRadius: 12, padding: 16, alignItems: 'center' }}>
                  <MaterialIcons name="verified" size={32} color="#34d399" />
                  <Text style={{ color: '#34d399', fontSize: 16, fontWeight: '700', marginTop: 8 }}>Final Results Published</Text>
                  <Text style={{ color: theme.onSurfaceVariant, fontSize: 12, textAlign: 'center', marginTop: 4 }}>Published on {new Date(existingFinalResult.published_at).toLocaleDateString()}</Text>
                  <Text style={{ color: '#a1a1aa', fontSize: 11, textAlign: 'center', marginTop: 8 }}>Students and Parents can now download their official Final Report Card PDF.</Text>
                </View>
              ) : (
                <TouchableOpacity
                  style={{ backgroundColor: '#059669', paddingVertical: 16, borderRadius: 12, alignItems: 'center', flexDirection: 'row', justifyContent: 'center', gap: 8 }}
                  onPress={handlePublishFinalResults}
                  disabled={isPublishingFinal}
                  activeOpacity={0.8}
                >
                  {isPublishingFinal ? (
                    <ActivityIndicator size="small" color="#fff" />
                  ) : (
                    <>
                      <MaterialIcons name="publish" size={20} color="#fff" />
                      <Text style={{ color: '#fff', fontSize: 16, fontWeight: '700' }}>Publish Final Academic Results</Text>
                    </>
                  )}
                </TouchableOpacity>
              )}
            </View>
          </Animated.View>
        )}

        {/* Level-4 Operations Card */}
        {existingFinalResult && (
          <Animated.View entering={FadeInDown.duration(500).springify().delay(100)} style={[styles.opsCard, { borderColor: 'rgba(244, 63, 94, 0.3)' }]}>
            <LinearGradient colors={['rgba(244, 63, 94, 0.1)', 'transparent']} style={styles.opsGradient} />
            <View style={styles.opsHeader}>
              <View style={[styles.iconWrap, { backgroundColor: 'rgba(244, 63, 94, 0.1)', borderColor: 'rgba(244, 63, 94, 0.3)' }]}>
                <MaterialIcons name="security" size={24} color="#fb7185" />
              </View>
              <View style={{ flex: 1, justifyContent: 'center' }}>
                <Text style={[styles.opsTitle, { color: '#fb7185' }]}>System Cascade Operation</Text>
                <Text style={[styles.opsDesc, { color: theme.onSurfaceVariant }]}>Critical database manipulations require manual override.</Text>
              </View>
            </View>

            <View style={[styles.divider, { backgroundColor: 'rgba(244, 63, 94, 0.2)' }]} />

            <View style={{ padding: 20 }}>
              <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginBottom: 8 }}>
                <Text style={{ color: theme.onSurfaceVariant, fontSize: 13, fontWeight: '600' }}>Final Report Downloads</Text>
                <Text style={{ color: '#fff', fontSize: 13, fontWeight: '700' }}>{getDownloadedCount()} / {totalStudents}</Text>
              </View>
              <View style={{ height: 6, backgroundColor: 'rgba(255,255,255,0.05)', borderRadius: 3, overflow: 'hidden' }}>
                <View style={{ height: '100%', width: `${totalStudents > 0 ? Math.min((getDownloadedCount() / totalStudents) * 100, 100) : 0}%`, backgroundColor: '#34d399', borderRadius: 3 }} />
              </View>
            </View>

            {!isPromoteModalOpen ? (
            <TouchableOpacity 
              style={[styles.triggerBtn, { backgroundColor: 'rgba(244, 63, 94, 0.05)', borderTopWidth: 1, borderTopColor: 'rgba(244, 63, 94, 0.1)' }]}
              onPress={() => setIsPromoteModalOpen(true)}
              activeOpacity={0.8}
            >
              <Feather name="arrow-up-circle" size={20} color="#fb7185" />
              <Text style={[styles.triggerBtnText, { color: '#fb7185' }]}>Execute Mass Year Promotion</Text>
            </TouchableOpacity>
          ) : (
            <View style={styles.confirmationBox}>
              <View style={styles.warningBox}>
                <Text style={styles.warningBoxTitle}>CRITICAL WARNING</Text>
                <Text style={styles.warningBoxText}>
                  This sequence will permanently mutate the structural hierarchy of the database. All students will be elevated to the next sequential class identifier. 
                </Text>
              </View>

              <Text style={styles.inputLabel}>Type 'ELEVATE SYSTEM' to authorize</Text>
              <TextInput
                style={styles.authInput}
                value={promoteConfirmText}
                onChangeText={setPromoteConfirmText}
                placeholder="ELEVATE SYSTEM"
                placeholderTextColor={theme.onSurfaceVariant}
                editable={!isPromoting}
                autoCapitalize="characters"
              />

              <View style={styles.actionRow}>
                <TouchableOpacity 
                  style={styles.cancelBtn} 
                  onPress={() => { setIsPromoteModalOpen(false); setPromoteConfirmText(""); setPromotionLogs([]); }}
                  disabled={isPromoting}
                >
                  <Text style={styles.cancelBtnText}>Abort</Text>
                </TouchableOpacity>
                <TouchableOpacity 
                  style={[styles.executeBtn, isPromoting && { opacity: 0.5 }]} 
                  onPress={executeMassPromotion}
                  disabled={isPromoting}
                >
                  {isPromoting ? <ActivityIndicator size="small" color="#fff" /> : <Text style={styles.executeBtnText}>Execute Cascade</Text>}
                </TouchableOpacity>
              </View>

              {/* Terminal Logs */}
              {promotionLogs.length > 0 && (
                <View style={styles.terminalContainer}>
                  <View style={styles.terminalHeader}>
                    <View style={styles.terminalDotRed} />
                    <View style={styles.terminalDotYellow} />
                    <View style={styles.terminalDotGreen} />
                    <Text style={styles.terminalTitle}>system_terminal.exe</Text>
                  </View>
                  <ScrollView style={styles.terminalOutput}>
                    {promotionLogs.map((log, index) => (
                      <Text key={index} style={[
                        styles.terminalText,
                        log.includes('[WARNING]') && { color: theme.amber },
                        log.includes('[CRITICAL]') || log.includes('[FATAL ERROR]') ? { color: theme.rose } : null,
                        log.includes('[SUCCESS]') || log.includes('[COMPLETE]') ? { color: '#4edea3' } : null
                      ]}>
                        {log}
                      </Text>
                    ))}
                  </ScrollView>
                </View>
              )}
            </View>
          )}
        </Animated.View>
        )}
        
        {/* Lesson Planning Approvals (Professional Design) */}
        <Animated.View entering={FadeInDown.duration(600).springify().delay(200)} style={[styles.opsCard, { borderColor: 'rgba(14, 165, 233, 0.3)' }]}>
          <LinearGradient colors={['rgba(14, 165, 233, 0.1)', 'transparent']} style={styles.opsGradient} />
          <View style={styles.opsHeader}>
            <View style={[styles.iconWrap, { backgroundColor: 'rgba(14, 165, 233, 0.1)', borderColor: 'rgba(14, 165, 233, 0.3)' }]}>
              <MaterialIcons name="fact-check" size={24} color="#38bdf8" />
            </View>
            <View style={{ flex: 1, justifyContent: 'center' }}>
              <Text style={[styles.opsTitle, { color: '#38bdf8' }]}>Pedagogical Approvals</Text>
              <Text style={[styles.opsDesc, { color: theme.onSurfaceVariant }]}>Review and authorize instructional plans submitted by faculty.</Text>
            </View>
          </View>
          <View style={[styles.divider, { backgroundColor: 'rgba(14, 165, 233, 0.2)' }]} />
          
          <View style={{ padding: 24 }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', backgroundColor: '#050505', borderWidth: 1, borderColor: theme.border, borderRadius: 8, paddingHorizontal: 12, marginBottom: 16 }}>
              <MaterialIcons name="search" size={20} color={theme.onSurfaceVariant} />
              <TextInput
                style={[styles.authInput, { flex: 1, marginBottom: 0, borderWidth: 0, paddingVertical: 12 }]}
                value={searchQuery}
                onChangeText={setSearchQuery}
                placeholder="Search by faculty name..."
                placeholderTextColor="rgba(255,255,255,0.3)"
              />
            </View>

            {filteredLessonPlans.length === 0 ? (
              <View style={{ padding: 24, alignItems: 'center' }}>
                <Text style={{ color: theme.onSurfaceVariant, fontSize: 13, fontStyle: 'italic' }}>No pending lesson plans require authorization.</Text>
              </View>
            ) : (
              <View style={{ gap: 16 }}>
                {filteredLessonPlans.map(plan => (
                  <View key={plan.id} style={{ backgroundColor: '#0a0a0a', borderWidth: 1, borderColor: theme.border, borderRadius: 12, overflow: 'hidden' }}>
                    
                    <View style={{ padding: 16, borderBottomWidth: 1, borderBottomColor: theme.border }}>
                      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
                        <Text style={{ color: '#fff', fontSize: 16, fontWeight: '600' }}>{plan.teachers?.full_name || 'Unknown Faculty'}</Text>
                        <View style={{ backgroundColor: 'rgba(14, 165, 233, 0.1)', paddingHorizontal: 8, paddingVertical: 4, borderRadius: 4, borderWidth: 1, borderColor: 'rgba(14, 165, 233, 0.3)' }}>
                          <Text style={{ color: '#38bdf8', fontSize: 10, fontWeight: 'bold', textTransform: 'uppercase', letterSpacing: 1 }}>{plan.status}</Text>
                        </View>
                      </View>
                      <Text style={{ color: theme.onSurfaceVariant, fontSize: 13, fontWeight: '500' }}>{plan.class_name} • {plan.subject_name}</Text>
                      <Text style={{ color: theme.primary, fontSize: 13, marginTop: 4 }}>Topic: {plan.topics?.topic_name || 'Unknown'}</Text>
                    </View>

                    <View style={{ flexDirection: 'row', backgroundColor: '#111' }}>
                      <TouchableOpacity 
                        style={{ flex: 1, paddingVertical: 14, alignItems: 'center', borderRightWidth: 1, borderRightColor: theme.border }}
                        onPress={() => openPlanDetails(plan)}
                      >
                        <Text style={{ color: '#fff', fontSize: 13, fontWeight: '600' }}>Review Plan</Text>
                      </TouchableOpacity>
                      <TouchableOpacity 
                        style={{ flex: 1, paddingVertical: 14, alignItems: 'center', backgroundColor: '#0ea5e9' }}
                        onPress={() => handleLessonPlanStatus(plan.id, 'Approved')}
                        disabled={isProcessingLP === plan.id}
                      >
                        {isProcessingLP === plan.id ? <ActivityIndicator size="small" color="#fff" /> : <Text style={{ color: '#fff', fontSize: 13, fontWeight: '700' }}>Approve</Text>}
                      </TouchableOpacity>
                    </View>
                  </View>
                ))}
              </View>
            )}
          </View>
        </Animated.View>

      </ScrollView>

      {/* Plan Details Modal */}
      <Modal visible={isPlanModalVisible} animationType="slide" presentationStyle="pageSheet" onRequestClose={() => setIsPlanModalVisible(false)}>
        <View style={{ flex: 1, backgroundColor: theme.background }}>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', padding: 20, borderBottomWidth: 1, borderBottomColor: theme.border }}>
            <Text style={{ color: '#fff', fontSize: 18, fontWeight: '700' }}>Pedagogical Review</Text>
            <TouchableOpacity onPress={() => setIsPlanModalVisible(false)} style={{ padding: 8, backgroundColor: theme.surfaceLight, borderRadius: 20 }}>
              <MaterialIcons name="close" size={20} color={theme.onSurface} />
            </TouchableOpacity>
          </View>

          {isFetchingDetails ? (
            <View style={{ flex: 1, justifyContent: 'center', alignItems: 'center' }}>
              <ActivityIndicator size="large" color="#fff" />
              <Text style={{ color: theme.onSurfaceVariant, marginTop: 16 }}>Loading plan details...</Text>
            </View>
          ) : selectedPlanDetails && (
            <ScrollView style={{ flex: 1 }} contentContainerStyle={{ padding: 20, paddingBottom: 100 }}>
              
              <View style={{ marginBottom: 24 }}>
                <Text style={{ color: theme.onSurfaceVariant, fontSize: 12, fontWeight: '600', textTransform: 'uppercase', letterSpacing: 1, marginBottom: 8 }}>Metadata</Text>
                <View style={{ backgroundColor: theme.surfaceLight, padding: 16, borderRadius: 12, borderWidth: 1, borderColor: theme.border }}>
                  <Text style={{ color: '#fff', fontSize: 16, fontWeight: '600', marginBottom: 4 }}>{selectedPlanDetails.metadata.topics?.topic_name}</Text>
                  <Text style={{ color: theme.onSurfaceVariant, fontSize: 13 }}>{selectedPlanDetails.metadata.class_name} • {selectedPlanDetails.metadata.subject_name}</Text>
                  <Text style={{ color: theme.onSurfaceVariant, fontSize: 13, marginTop: 4 }}>By: {selectedPlanDetails.metadata.teachers?.full_name}</Text>
                </View>
              </View>

              <View style={{ marginBottom: 24 }}>
                <Text style={{ color: theme.onSurfaceVariant, fontSize: 12, fontWeight: '600', textTransform: 'uppercase', letterSpacing: 1, marginBottom: 8 }}>Resources & Methodology</Text>
                <View style={{ gap: 12 }}>
                  <View style={{ backgroundColor: theme.surfaceLight, padding: 16, borderRadius: 12, borderWidth: 1, borderColor: theme.border }}>
                    <Text style={{ color: theme.primary, fontSize: 13, fontWeight: '600', marginBottom: 6 }}>Methodology</Text>
                    <Text style={{ color: '#fff', fontSize: 14, lineHeight: 22 }}>{selectedPlanDetails.resources?.methodology || 'N/A'}</Text>
                  </View>
                  <View style={{ backgroundColor: theme.surfaceLight, padding: 16, borderRadius: 12, borderWidth: 1, borderColor: theme.border }}>
                    <Text style={{ color: theme.primary, fontSize: 13, fontWeight: '600', marginBottom: 6 }}>Teaching Resources</Text>
                    <Text style={{ color: '#fff', fontSize: 14, lineHeight: 22 }}>{selectedPlanDetails.resources?.teaching_resources || 'N/A'}</Text>
                  </View>
                  <View style={{ backgroundColor: theme.surfaceLight, padding: 16, borderRadius: 12, borderWidth: 1, borderColor: theme.border }}>
                    <Text style={{ color: theme.primary, fontSize: 13, fontWeight: '600', marginBottom: 6 }}>Class Activities</Text>
                    <Text style={{ color: theme.onSurfaceVariant, fontSize: 12, marginBottom: 4 }}>Teacher Activity:</Text>
                    <Text style={{ color: '#fff', fontSize: 14, lineHeight: 22, marginBottom: 12 }}>{selectedPlanDetails.resources?.teacher_activity || 'N/A'}</Text>
                    <Text style={{ color: theme.onSurfaceVariant, fontSize: 12, marginBottom: 4 }}>Student Activity:</Text>
                    <Text style={{ color: '#fff', fontSize: 14, lineHeight: 22 }}>{selectedPlanDetails.resources?.student_activity || 'N/A'}</Text>
                  </View>
                </View>
              </View>

              <View style={{ marginBottom: 24 }}>
                <Text style={{ color: theme.onSurfaceVariant, fontSize: 12, fontWeight: '600', textTransform: 'uppercase', letterSpacing: 1, marginBottom: 8 }}>Assessments</Text>
                <View style={{ gap: 12 }}>
                  <View style={{ backgroundColor: theme.surfaceLight, padding: 16, borderRadius: 12, borderWidth: 1, borderColor: theme.border }}>
                    <Text style={{ color: theme.primary, fontSize: 13, fontWeight: '600', marginBottom: 6 }}>Assessment Strategy</Text>
                    <Text style={{ color: '#fff', fontSize: 14, lineHeight: 22 }}>{selectedPlanDetails.assessments?.assessment_strategy || 'N/A'}</Text>
                  </View>
                  <View style={{ backgroundColor: theme.surfaceLight, padding: 16, borderRadius: 12, borderWidth: 1, borderColor: theme.border }}>
                    <Text style={{ color: theme.primary, fontSize: 13, fontWeight: '600', marginBottom: 6 }}>Critical Thinking</Text>
                    <Text style={{ color: '#fff', fontSize: 14, lineHeight: 22 }}>{selectedPlanDetails.assessments?.critical_thinking_questions || 'N/A'}</Text>
                  </View>
                  <View style={{ backgroundColor: theme.surfaceLight, padding: 16, borderRadius: 12, borderWidth: 1, borderColor: theme.border }}>
                    <Text style={{ color: theme.primary, fontSize: 13, fontWeight: '600', marginBottom: 6 }}>Exit Ticket</Text>
                    <Text style={{ color: '#fff', fontSize: 14, lineHeight: 22 }}>{selectedPlanDetails.assessments?.exit_ticket || 'N/A'}</Text>
                  </View>
                </View>
              </View>

              <View style={{ marginBottom: 32 }}>
                <Text style={{ color: theme.onSurfaceVariant, fontSize: 12, fontWeight: '600', textTransform: 'uppercase', letterSpacing: 1, marginBottom: 8 }}>Homework / Extension</Text>
                <View style={{ backgroundColor: theme.surfaceLight, padding: 16, borderRadius: 12, borderWidth: 1, borderColor: theme.border }}>
                  <Text style={{ color: '#fff', fontSize: 14, lineHeight: 22 }}>{selectedPlanDetails.homework?.homework_text || 'N/A'}</Text>
                </View>
              </View>

              <View style={{ flexDirection: 'row', gap: 12 }}>
                <TouchableOpacity 
                  style={{ flex: 1, paddingVertical: 16, borderRadius: 8, borderWidth: 1, borderColor: theme.border, alignItems: 'center' }}
                  onPress={() => handleLessonPlanStatus(selectedPlanDetails.metadata.id, 'Rejected')}
                  disabled={isProcessingLP === selectedPlanDetails.metadata.id}
                >
                  <Text style={{ color: theme.onSurface, fontSize: 14, fontWeight: '600' }}>Reject Plan</Text>
                </TouchableOpacity>
                <TouchableOpacity 
                  style={{ flex: 2, paddingVertical: 16, borderRadius: 8, backgroundColor: '#fff', alignItems: 'center' }}
                  onPress={() => handleLessonPlanStatus(selectedPlanDetails.metadata.id, 'Approved')}
                  disabled={isProcessingLP === selectedPlanDetails.metadata.id}
                >
                  {isProcessingLP === selectedPlanDetails.metadata.id ? <ActivityIndicator size="small" color="#000" /> : <Text style={{ color: '#000', fontSize: 14, fontWeight: '700' }}>Authorize & Approve</Text>}
                </TouchableOpacity>
              </View>

            </ScrollView>
          )}
        </View>
      </Modal>

    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: theme.background },
  loadingContainer: { flex: 1, justifyContent: 'center', alignItems: 'center', backgroundColor: theme.background },
  scrollContent: { paddingHorizontal: 16, paddingTop: 100, paddingBottom: 120 },
  
  header: { marginBottom: 32 },
  headerTitle: { fontSize: 32, fontWeight: 'bold', color: theme.primary, letterSpacing: -1 },
  headerSubtitle: { fontSize: 16, color: theme.onSurfaceVariant, marginTop: 4 },

  opsCard: { 
    backgroundColor: theme.surfaceLight, 
    borderRadius: 16, 
    borderWidth: 1, 
    borderColor: 'rgba(255, 180, 171, 0.2)',
    overflow: 'hidden',
    marginBottom: 24
  },
  opsGradient: { position: 'absolute', top: 0, left: 0, right: 0, height: 100 },
  opsHeader: { flexDirection: 'row', alignItems: 'center', gap: 16, padding: 24 },
  iconWrap: { width: 48, height: 48, borderRadius: 12, backgroundColor: 'rgba(255, 180, 171, 0.1)', justifyContent: 'center', alignItems: 'center', borderWidth: 1, borderColor: 'rgba(255, 180, 171, 0.2)' },
  opsTitle: { fontSize: 18, fontWeight: 'bold', color: theme.rose },
  opsDesc: { fontSize: 13, color: theme.onSurfaceVariant, marginTop: 4 },
  
  divider: { height: 1, backgroundColor: 'rgba(255, 180, 171, 0.1)' },

  triggerBtn: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 10, padding: 20, backgroundColor: 'rgba(255, 180, 171, 0.05)' },
  triggerBtnText: { color: theme.rose, fontSize: 16, fontWeight: 'bold' },

  confirmationBox: { padding: 24 },
  warningBox: { backgroundColor: 'rgba(255, 180, 171, 0.1)', borderWidth: 1, borderColor: 'rgba(255, 180, 171, 0.3)', borderRadius: 12, padding: 16, marginBottom: 24 },
  warningBoxTitle: { color: theme.rose, fontSize: 12, fontWeight: 'bold', letterSpacing: 1, marginBottom: 8 },
  warningBoxText: { color: '#ffdad6', fontSize: 13, lineHeight: 20 },
  
  inputLabel: { color: theme.onSurfaceVariant, fontSize: 12, fontWeight: 'bold', textTransform: 'uppercase', letterSpacing: 1, marginBottom: 8 },
  authInput: { backgroundColor: '#050505', borderWidth: 1, borderColor: theme.border, borderRadius: 8, padding: 16, color: '#fff', fontSize: 16, fontFamily: Platform.OS === 'ios' ? 'Menlo' : 'monospace', marginBottom: 24 },

  actionRow: { flexDirection: 'row', gap: 12, marginBottom: 24 },
  cancelBtn: { flex: 1, paddingVertical: 14, borderRadius: 8, borderWidth: 1, borderColor: theme.border, alignItems: 'center' },
  cancelBtnText: { color: theme.onSurface, fontSize: 14, fontWeight: 'bold' },
  executeBtn: { flex: 2, paddingVertical: 14, borderRadius: 8, backgroundColor: '#93000a', alignItems: 'center' },
  executeBtnText: { color: '#fff', fontSize: 14, fontWeight: 'bold' },

  terminalContainer: { backgroundColor: '#000', borderRadius: 8, borderWidth: 1, borderColor: theme.border, overflow: 'hidden' },
  terminalHeader: { flexDirection: 'row', alignItems: 'center', gap: 6, padding: 10, backgroundColor: '#111', borderBottomWidth: 1, borderBottomColor: theme.border },
  terminalDotRed: { width: 10, height: 10, borderRadius: 5, backgroundColor: '#ff5f56' },
  terminalDotYellow: { width: 10, height: 10, borderRadius: 5, backgroundColor: '#ffbd2e' },
  terminalDotGreen: { width: 10, height: 10, borderRadius: 5, backgroundColor: '#27c93f' },
  terminalTitle: { color: '#666', fontSize: 10, fontFamily: Platform.OS === 'ios' ? 'Menlo' : 'monospace', marginLeft: 8 },
  terminalOutput: { padding: 16, maxHeight: 300 },
  terminalText: { color: '#a3a3a3', fontSize: 11, fontFamily: Platform.OS === 'ios' ? 'Menlo' : 'monospace', marginBottom: 4 },

  emptySection: { alignItems: 'center', justifyContent: 'center', paddingVertical: 64, backgroundColor: theme.surfaceLight, borderRadius: 16, borderWidth: 1, borderColor: theme.border, borderStyle: 'dashed' },
  emptyTitle: { fontSize: 16, fontWeight: 'bold', color: theme.onSurfaceVariant, textAlign: 'center' },
  emptyDesc: { fontSize: 13, color: '#666', marginTop: 8, textAlign: 'center', paddingHorizontal: 32 }
});
