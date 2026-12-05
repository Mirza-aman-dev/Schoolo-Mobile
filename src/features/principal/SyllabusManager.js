import React, { useState, useEffect } from 'react';
import { 
  View, Text, StyleSheet, TextInput, TouchableOpacity, ScrollView, 
  ActivityIndicator, Alert, KeyboardAvoidingView, Platform 
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useBottomTabBarHeight } from '@react-navigation/bottom-tabs';
import { MaterialIcons, Feather } from '@expo/vector-icons';
import Animated, { 
  FadeInUp, FadeInDown, Layout, useSharedValue, 
  useAnimatedStyle, withRepeat, withSequence, withTiming, Easing 
} from 'react-native-reanimated';
import { supabase } from '../../lib/supabase';
import { rephraseTopicContent } from '../../lib/groq';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { LinearGradient } from 'expo-linear-gradient';

const theme = {
  background: '#131313',
  primary: '#c3c0ff',
  primaryContainer: '#4f46e5',
  onPrimary: '#1d00a5',
  onSurface: '#e5e2e1',
  onSurfaceVariant: '#c7c4d8',
  surfaceContainer: '#201f1f',
  surfaceContainerHigh: '#2a2a2a',
  secondary: '#4edea3',
  tertiary: '#ffb95f',
  error: '#ffb4ab',
  border: 'rgba(255,255,255,0.08)',
};

const AnimatedLoader = ({ text }) => {
  const pulseVal = useSharedValue(1);
  const opacityVal = useSharedValue(1);
  const [progress, setProgress] = useState(0);

  useEffect(() => {
    pulseVal.value = withRepeat(
      withSequence(
        withTiming(1.05, { duration: 1000, easing: Easing.inOut(Easing.ease) }),
        withTiming(1, { duration: 1000, easing: Easing.inOut(Easing.ease) })
      ), -1, true
    );
    opacityVal.value = withRepeat(
      withSequence(
        withTiming(0.7, { duration: 1000, easing: Easing.inOut(Easing.ease) }),
        withTiming(1, { duration: 1000, easing: Easing.inOut(Easing.ease) })
      ), -1, true
    );
  }, []);

  useEffect(() => {
    // Simulate a progress bar while waiting for AI/parsing
    const interval = setInterval(() => {
      setProgress(old => {
        if (old < 80) return old + Math.floor(Math.random() * 5) + 1; // Faster initially
        if (old < 98) return old + 1; // Slower at the end
        return old;
      });
    }, 1000);
    return () => clearInterval(interval);
  }, []);

  const animatedStyle = useAnimatedStyle(() => ({
    transform: [{ scale: pulseVal.value }],
    opacity: opacityVal.value,
  }));

  return (
    <View style={styles.loaderContainer}>
      <Animated.View style={[styles.loaderBadge, animatedStyle]}>
        <MaterialIcons name="auto-awesome" size={32} color={theme.primary} />
      </Animated.View>
      <Text style={styles.loaderText}>{text}</Text>
      
      {/* Progress Bar Container */}
      <View style={{width: '100%', height: 6, backgroundColor: 'rgba(255,255,255,0.1)', borderRadius: 4, marginTop: 24, overflow: 'hidden'}}>
        {/* Fill */}
        <View style={{height: '100%', width: `${progress}%`, backgroundColor: theme.secondary}} />
      </View>
      {/* Percentage Text */}
      <Text style={{color: theme.onSurfaceVariant, fontSize: 13, marginTop: 8, alignSelf: 'flex-end'}}>{progress}%</Text>
    </View>
  );
};

export default function SyllabusManager({ navigation }) {
  const insets = useSafeAreaInsets();
  
  let tabBarHeight = 0;
  try { tabBarHeight = useBottomTabBarHeight(); } catch(e) {}
  
  const [currentUser, setCurrentUser] = useState(null);
  const [schoolId, setSchoolId] = useState(null);

  const [grades, setGrades] = useState([]);
  const [selectedGrade, setSelectedGrade] = useState(null); // String like 'Grade 1'
  const [divisionClassIds, setDivisionClassIds] = useState([]); // Array of IDs belonging to this grade
  
  const [subjects, setSubjects] = useState([]); // Unique subject names
  const [selectedSubject, setSelectedSubject] = useState(null); // String like 'Mathematics'
  const [isSubjectDropdownOpen, setIsSubjectDropdownOpen] = useState(false);

  const [rawText, setRawText] = useState('');
  
  const [appState, setAppState] = useState('BUILDER');
  
  const [parsedData, setParsedData] = useState([]); // Array of chapters
  
  const [extractStatus, setExtractStatus] = useState('Extracting...');
  const [isExistingSyllabus, setIsExistingSyllabus] = useState(false);

  useEffect(() => {
    const fetchExistingSyllabus = async () => {
      if (!selectedGrade || !selectedSubject || !schoolId) return;
      
      const { data: existingSyllabus } = await supabase
        .from('syllabi')
        .select('id')
        .eq('school_id', schoolId)
        .eq('class_name', selectedGrade)
        .eq('subject_name', selectedSubject)
        .maybeSingle();

      if (existingSyllabus) {
        const { data: chapters } = await supabase
          .from('chapters')
          .select('*, topics(*)')
          .eq('syllabus_id', existingSyllabus.id)
          .order('chapter_number', { ascending: true });

        if (chapters && chapters.length > 0) {
          const formattedData = chapters.map(chap => ({
            chapter_name: chap.chapter_name,
            chapter_number: chap.chapter_number,
            estimated_periods: chap.estimated_periods,
            topics: chap.topics.sort((a,b) => {
                const numA = parseFloat(a.topic_number) || 0;
                const numB = parseFloat(b.topic_number) || 0;
                return numA - numB;
            }).map(t => ({
              topic_name: t.topic_name,
              topic_number: t.topic_number,
              official_learning_outcomes: t.official_learning_outcomes || []
            }))
          }));
          setParsedData(formattedData);
          setIsExistingSyllabus(true);
          setAppState('PREVIEW');
        } else {
          setIsExistingSyllabus(false);
          setAppState('BUILDER');
          setParsedData([]);
        }
      } else {
        setIsExistingSyllabus(false);
        setAppState('BUILDER');
        setParsedData([]);
      }
    };
    fetchExistingSyllabus();
  }, [selectedGrade, selectedSubject, schoolId]);

  useEffect(() => {
    const init = async () => {
      const userStr = await AsyncStorage.getItem('currentUser');
      if (userStr) {
        const u = JSON.parse(userStr);
        setCurrentUser(u);
        setSchoolId(u.school_id);
        fetchClassesAndGroup(u.school_id);
      }
    };
    init();
  }, []);

  const fetchClassesAndGroup = async (sId) => {
    const { data } = await supabase.from('classes').select('*').eq('school_id', sId).order('class_name');
    if (data) {
      // Group classes by Grade prefix (e.g. "1A" -> "1")
      const gradeMap = {};
      data.forEach(c => {
        const match = c.class_name.match(/^\d+/);
        if (match) {
          const gName = `Grade ${match[0]}`;
          if (!gradeMap[gName]) gradeMap[gName] = [];
          gradeMap[gName].push(c.id);
        } else {
          // If no number prefix, just use the whole name as grade (e.g. "KG")
          const gName = c.class_name;
          if (!gradeMap[gName]) gradeMap[gName] = [];
          gradeMap[gName].push(c.id);
        }
      });
      
      const uniqueGrades = Object.keys(gradeMap).sort((a,b) => {
         const numA = parseInt(a.replace(/\D/g, '')) || 0;
         const numB = parseInt(b.replace(/\D/g, '')) || 0;
         return numA - numB;
      });
      
      setGrades(uniqueGrades.map(g => ({ name: g, ids: gradeMap[g] })));
      if (uniqueGrades.length > 0) {
        handleSelectGrade({ name: uniqueGrades[0], ids: gradeMap[uniqueGrades[0]] });
      }
    }
  };

  const handleSelectGrade = async (gradeObj) => {
    setSelectedGrade(gradeObj.name);
    setDivisionClassIds(gradeObj.ids);
    setSelectedSubject(null);
    setSubjects([]);
    
    // Fetch subjects for ALL classes in this grade
    const { data } = await supabase
      .from('class_subjects')
      .select('subject_name, teachers(full_name)')
      .in('class_id', gradeObj.ids);
      
    if (data) {
      // Aggregate unique subjects and count how many divisions have them mapped
      const subjMap = {};
      data.forEach(row => {
         if (!subjMap[row.subject_name]) {
             subjMap[row.subject_name] = { count: 0, teachers: new Set() };
         }
         subjMap[row.subject_name].count += 1;
         if (row.teachers?.full_name) {
             subjMap[row.subject_name].teachers.add(row.teachers.full_name);
         }
      });
      
      const aggregatedSubjects = Object.keys(subjMap).map(sName => ({
         name: sName,
         count: subjMap[sName].count,
         teachers: Array.from(subjMap[sName].teachers).join(', ')
      })).sort((a,b) => a.name.localeCompare(b.name));

      setSubjects(aggregatedSubjects);
      if (aggregatedSubjects.length > 0) setSelectedSubject(aggregatedSubjects[0].name);
    }
  };

  const handleStartBuilder = () => {
    if (!selectedGrade || !selectedSubject) {
      Alert.alert('Selection Required', 'Please select a class and a subject first.');
      return;
    }
    if (parsedData.length === 0) {
      // Add first empty chapter
      setParsedData([{
        chapter_number: 1,
        chapter_name: '',
        estimated_periods: 5,
        topics: []
      }]);
    }
    setAppState('BUILDER');
  };

  // State Updater Functions for the Structured Editor
  const updateChapterName = (cIdx, name) => {
    const newData = [...parsedData];
    newData[cIdx].chapter_name = name;
    setParsedData(newData);
  };

  const updateTopicName = (cIdx, tIdx, name) => {
    const newData = [...parsedData];
    newData[cIdx].topics[tIdx].topic_name = name;
    setParsedData(newData);
  };

  const updateTopicContent = (cIdx, tIdx, contentStr) => {
    const newData = [...parsedData];
    newData[cIdx].topics[tIdx].content = contentStr;
    setParsedData(newData);
  };

  const handleAddTopic = (cIdx) => {
    const newData = [...parsedData];
    const newTopicNum = `${newData[cIdx].chapter_number}.${(newData[cIdx].topics?.length || 0) + 1}`;
    if (!newData[cIdx].topics) newData[cIdx].topics = [];
    newData[cIdx].topics.push({
      topic_number: newTopicNum,
      topic_name: '',
      content: '',
      official_learning_outcomes: []
    });
    setParsedData(newData);
  };

  const handleRemoveTopic = (cIdx, tIdx) => {
    const newData = [...parsedData];
    newData[cIdx].topics.splice(tIdx, 1);
    
    // re-number topics
    newData[cIdx].topics.forEach((t, i) => {
       t.topic_number = `${newData[cIdx].chapter_number}.${i + 1}`;
    });
    setParsedData(newData);
  };

  const handleAddChapter = () => {
    const newData = [...parsedData];
    newData.push({
      chapter_number: newData.length + 1,
      chapter_name: '',
      estimated_periods: 5,
      topics: []
    });
    setParsedData(newData);
  };

  const handleRemoveChapter = (cIdx) => {
    let newData = [...parsedData];
    newData.splice(cIdx, 1);
    // re-number chapters
    newData.forEach((c, i) => {
      c.chapter_number = i + 1;
      // re-number its topics
      if(c.topics) {
        c.topics.forEach((t, j) => {
          t.topic_number = `${c.chapter_number}.${j + 1}`;
        });
      }
    });
    setParsedData(newData);
  };

  const handleAIRephrase = async (cIdx, tIdx) => {
    const currentContent = parsedData[cIdx].topics[tIdx].content;
    if (!currentContent || currentContent.trim() === '') {
      Alert.alert('Empty Content', 'Please type some rough content first before asking the AI to rephrase.');
      return;
    }
    
    // We can use a basic loading flag (optional) but for now just show an alert when it's done
    try {
      // Temporary UI indication
      const originalName = parsedData[cIdx].topics[tIdx].topic_name;
      updateTopicName(cIdx, tIdx, originalName ? originalName + ' (✨ Rephrasing...)' : '✨ Rephrasing...');
      
      const refinedText = await rephraseTopicContent(currentContent);
      
      updateTopicContent(cIdx, tIdx, refinedText);
      updateTopicName(cIdx, tIdx, originalName); // Restore name
    } catch (e) {
      console.error(e);
      Alert.alert('Rephrase Failed', 'Failed to connect to Exply AI.');
    }
  };

  const handleReviewAndFinalize = () => {
    if (!parsedData || parsedData.length === 0) {
      Alert.alert('Validation Error', 'Please add at least one chapter.');
      return;
    }
    
    for (const chap of parsedData) {
      if (!chap.chapter_name || chap.chapter_name.trim() === '') {
        Alert.alert('Validation Error', `Chapter ${chap.chapter_number} is missing a name.`);
        return;
      }
      if (!chap.topics || chap.topics.length === 0) {
        Alert.alert('Validation Error', `Chapter ${chap.chapter_number} must have at least one topic.`);
        return;
      }
      for (const top of chap.topics) {
        if (!top.topic_name || top.topic_name.trim() === '') {
          Alert.alert('Validation Error', `Topic ${top.topic_number} in Chapter ${chap.chapter_number} is missing a name.`);
          return;
        }
        if (!top.content || top.content.trim() === '') {
          Alert.alert('Validation Error', `Topic ${top.topic_number} is missing learning outcomes/content.`);
          return;
        }
      }
    }
    
    setAppState('PREVIEW');
  };

  const handleProcessSyllabus = async (textOverride = null) => {
    const textToProcess = textOverride || rawText;
    if (!textToProcess.trim()) {
      Alert.alert('Empty Input', 'No text provided.');
      setAppState('BUILDER');
      return;
    }
    
    setAppState('STRUCTURING');
    setParsedData(null);
    
    try {
      const structured = await buildSyllabusStructure(
        selectedGrade, 
        selectedSubject, 
        textToProcess,
        (progressMsg) => setExtractStatus(progressMsg)
      );
      setParsedData(structured);
      setAppState('PREVIEW');
    } catch (e) {
      console.error(e);
      Alert.alert('AI Parsing Failed', 'Could not structure the syllabus.');
      setAppState('BUILDER');
    }
  };

  const handleDeleteSyllabus = () => {
    Alert.alert(
      `Are you sure you want to permanently delete the syllabus for ${selectedGrade} - ${selectedSubject}? This will also remove all associated lesson plans, tests, and student data.`,
      [
        { text: "Cancel", style: "cancel" },
        { text: "Delete", style: "destructive", onPress: async () => {
          try {
            setAppState('SAVING');
            
            const { data: existingSyllabus } = await supabase
              .from('syllabi').select('id')
              .eq('school_id', schoolId)
              .eq('class_name', selectedGrade)
              .eq('subject_name', selectedSubject)
              .maybeSingle();

            if (existingSyllabus) {
              // Get all chapter IDs
              const { data: chaps } = await supabase.from('chapters').select('id').eq('syllabus_id', existingSyllabus.id);
              if (chaps && chaps.length > 0) {
                const chapIds = chaps.map(c => c.id);
                // Get all topic IDs
                const { data: tops } = await supabase.from('topics').select('id').in('chapter_id', chapIds);
                if (tops && tops.length > 0) {
                  const topIds = tops.map(t => t.id);
                  // Get all lesson plan IDs
                  const { data: lps } = await supabase.from('lesson_plans').select('id').in('topic_id', topIds);
                  if (lps && lps.length > 0) {
                    const lpIds = lps.map(l => l.id);
                    // Get all test IDs
                    const { data: tests } = await supabase.from('tests').select('id').in('lesson_plan_id', lpIds);
                    if (tests && tests.length > 0) {
                      const testIds = tests.map(t => t.id);
                      // Get all attempt IDs
                      const { data: attempts } = await supabase.from('student_test_attempts').select('id').in('test_id', testIds);
                      if (attempts && attempts.length > 0) {
                        await supabase.from('student_answers').delete().in('attempt_id', attempts.map(a => a.id));
                      }
                      await supabase.from('student_test_attempts').delete().in('test_id', testIds);
                      await supabase.from('questions').delete().in('test_id', testIds);
                    }
                    await supabase.from('tests').delete().in('lesson_plan_id', lpIds);
                    await supabase.from('lesson_plan_resources').delete().in('lesson_plan_id', lpIds);
                    await supabase.from('lesson_plan_assessments').delete().in('lesson_plan_id', lpIds);
                    await supabase.from('lesson_plan_homework').delete().in('lesson_plan_id', lpIds);
                    await supabase.from('lesson_plan_reflections').delete().in('lesson_plan_id', lpIds);
                    await supabase.from('lesson_plan_files').delete().in('lesson_plan_id', lpIds);
                  }
                  await supabase.from('lesson_plans').delete().in('topic_id', topIds);
                }
              }
              await supabase.from('syllabi').delete().eq('id', existingSyllabus.id);
            }

            setParsedData(null);
            setIsExistingSyllabus(false);
            setAppState('UPLOAD');
            Alert.alert('Deleted', `Syllabus for ${selectedGrade} - ${selectedSubject} has been removed.`);
          } catch (err) {
            console.error("Delete error:", err);
            Alert.alert('Error', 'Failed to delete syllabus.');
            setAppState('PREVIEW');
          }
        }}
      ]
    );
  };

  const handleSaveConfirmation = () => {
    Alert.alert(
      "Confirm Syllabus Update",
      `Are you sure you want to officially set this syllabus for ${selectedGrade} - ${selectedSubject}? This will automatically cascade to all divisions.`,
      [
        { text: "Cancel", style: "cancel" },
        { text: "Confirm", style: "default", onPress: () => handleSaveToDatabase() }
      ]
    );
  };

  const handleSaveToDatabase = async () => {
    if (!parsedData || parsedData.length === 0) return;
    setAppState('SAVING');
    
    try {
      const { data: existingSyllabus } = await supabase
        .from('syllabi')
        .select('id')
        .eq('school_id', schoolId)
        .eq('class_name', selectedGrade)
        .eq('subject_name', selectedSubject)
        .maybeSingle();

      if (existingSyllabus) {
        const { data: oldChaps } = await supabase.from('chapters').select('id').eq('syllabus_id', existingSyllabus.id);
        if (oldChaps && oldChaps.length > 0) {
           const { data: oldTopics } = await supabase.from('topics').select('id').in('chapter_id', oldChaps.map(c=>c.id));
           if (oldTopics && oldTopics.length > 0) {
              await supabase.from('lesson_plans').delete().in('topic_id', oldTopics.map(t=>t.id));
           }
        }
        await supabase.from('syllabi').delete().eq('id', existingSyllabus.id);
      }

      const { data: newSyllabus, error: sylErr } = await supabase.from('syllabi').insert([{
        school_id: schoolId,
        academic_year: '2026-27',
        board: 'CBSE',
        class_name: selectedGrade,
        subject_name: selectedSubject
      }]).select().single();

      if (sylErr) throw sylErr;

      for (const chap of parsedData) {
        const { data: insertedChap, error: chapErr } = await supabase.from('chapters').insert([{
          syllabus_id: newSyllabus.id,
          chapter_number: chap.chapter_number,
          chapter_name: chap.chapter_name,
          estimated_periods: chap.estimated_periods || 5
        }]).select().single();

        if (chapErr) throw chapErr;

        if (chap.topics && Array.isArray(chap.topics)) {
          const topicsPayload = chap.topics.map(t => {
            const outcomes = [];
            if (t.content) outcomes.push(t.content);
            if (Array.isArray(t.official_learning_outcomes)) {
              outcomes.push(...t.official_learning_outcomes);
            }
            return {
              chapter_id: insertedChap.id,
              topic_number: String(t.topic_number),
              topic_name: t.topic_name,
              is_completed: false,
              official_learning_outcomes: outcomes.length > 0 ? outcomes : ['Review this topic']
            };
          });
          const { error: topErr } = await supabase.from('topics').insert(topicsPayload);
          if (topErr) throw topErr;
        }
      }

      Alert.alert('Success', `Syllabus saved successfully!`);
      setAppState('BUILDER');
      setIsExistingSyllabus(true);
      // Reload the syllabus to get into PREVIEW mode nicely
      handleSelectGrade({ name: selectedGrade, ids: divisionClassIds }); // this resets subject, better to manually fetch or just set to preview.
      setAppState('PREVIEW');
    } catch (e) {
      console.error(e);
      Alert.alert('Database Error', 'Failed to save the syllabus structure.');
      setAppState('PREVIEW');
    }
  };

  return (
    <KeyboardAvoidingView 
      style={styles.container} 
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      <ScrollView 
        contentContainerStyle={[styles.scrollContent, { paddingTop: Math.max(insets.top, 16) + 80, paddingBottom: tabBarHeight + 40 }]}
        showsVerticalScrollIndicator={false}
      >
        <Animated.View entering={FadeInUp} style={styles.header}>
          <Text style={styles.title}>Syllabus Management</Text>
          <Text style={styles.subtitle}>Build out the curriculum and let Exply AI enhance your learning outcomes.</Text>
        </Animated.View>

        {/* Configuration Card - Always visible unless saving/extracting full screen */}
        {(appState === 'BUILDER' || appState === 'PREVIEW') && (
          <Animated.View entering={FadeInUp.delay(100)} style={styles.configCard}>
             <Text style={styles.label}>Select Grade</Text>
             <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{gap: 8, paddingBottom: 16}}>
                {grades.map(g => (
                   <TouchableOpacity 
                      key={g.name} 
                      style={[styles.chip, selectedGrade === g.name && styles.chipActive]} 
                      onPress={() => handleSelectGrade(g)}
                   >
                      <Text style={[styles.chipText, selectedGrade === g.name && styles.chipTextActive]}>{g.name}</Text>
                   </TouchableOpacity>
                ))}
                {grades.length === 0 && <Text style={{color: theme.onSurfaceVariant}}>No grades found.</Text>}
             </ScrollView>

             <Text style={styles.label}>Select Subject</Text>
             <TouchableOpacity 
                style={styles.dropdownTrigger}
                onPress={() => setIsSubjectDropdownOpen(!isSubjectDropdownOpen)}
             >
                <Text style={[styles.dropdownText, !selectedSubject && {color: theme.onSurfaceVariant}]}>
                   {selectedSubject ? `${selectedSubject}` : 'Select a subject...'}
                </Text>
                <Feather name={isSubjectDropdownOpen ? "chevron-up" : "chevron-down"} size={20} color={theme.onSurfaceVariant} />
             </TouchableOpacity>

             {isSubjectDropdownOpen && (
                <View style={styles.dropdownMenu}>
                   {subjects.map(s => (
                      <TouchableOpacity 
                         key={s.name} 
                         style={styles.dropdownItem}
                         onPress={() => { setSelectedSubject(s.name); setIsSubjectDropdownOpen(false); }}
                      >
                         <Text style={styles.dropdownItemTitle}>{s.name}</Text>
                         <Text style={styles.dropdownItemSubtitle}>
                           Mapped to {s.count} division{s.count > 1 ? 's' : ''} {s.teachers ? `• Teachers: ${s.teachers}` : ''}
                         </Text>
                      </TouchableOpacity>
                   ))}
                   {subjects.length === 0 && (
                      <Text style={{color: theme.error, padding: 16}}>No subjects mapped to this grade yet.</Text>
                   )}
                </View>
             )}
          </Animated.View>
        )}

        {appState === 'BUILDER' && (
          <Animated.View entering={FadeInUp.delay(200)} layout={Layout.springify()}>
            {parsedData.length === 0 ? (
              <TouchableOpacity style={styles.uploadDropzone} onPress={handleStartBuilder}>
                <View style={styles.uploadIconCircle}>
                  <Feather name="plus" size={32} color={theme.primary} />
                </View>
                <Text style={styles.uploadTitle}>Create Syllabus</Text>
                <Text style={styles.uploadDesc}>Start building the curriculum manually by adding chapters and topics.</Text>
              </TouchableOpacity>
            ) : (
              <View style={styles.glassPanel}>
                 <View style={{flexDirection: 'row', alignItems: 'center', marginBottom: 16, gap: 12}}>
                    <Feather name="layers" size={24} color={theme.primary} />
                    <Text style={styles.panelTitle}>Syllabus Builder</Text>
                 </View>
                 <Text style={styles.panelDesc}>Manually build out your chapters and topics. Use Exply AI to help refine your learning outcomes.</Text>
                 
                 <View style={{maxHeight: 500}}>
                   <ScrollView nestedScrollEnabled showsVerticalScrollIndicator={false}>
                     {parsedData.map((chap, cIdx) => (
                       <View key={cIdx} style={styles.editorChapterBox}>
                         <View style={{flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8}}>
                           <Text style={styles.editorLabel}>Chapter {chap.chapter_number}</Text>
                           <TouchableOpacity onPress={() => handleRemoveChapter(cIdx)} style={{padding: 4}}>
                             <Feather name="trash-2" size={16} color="#ef4444" />
                           </TouchableOpacity>
                         </View>
                         
                         <TextInput
                           style={[styles.editorInput, {marginBottom: 12}]}
                           placeholder="Enter Chapter Name (e.g. 1. Chemical Reactions)"
                           placeholderTextColor="rgba(255,255,255,0.3)"
                           value={chap.chapter_name}
                           onChangeText={(val) => updateChapterName(cIdx, val)}
                         />
                         
                         {chap.topics?.map((top, tIdx) => (
                           <View key={tIdx} style={{marginTop: 12, marginLeft: 16, borderLeftWidth: 2, borderLeftColor: theme.primary, paddingLeft: 12}}>
                             <View style={{flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center'}}>
                               <Text style={[styles.editorLabel, {fontSize: 11, color: theme.onSurfaceVariant}]}>Topic {top.topic_number}</Text>
                               <TouchableOpacity onPress={() => handleRemoveTopic(cIdx, tIdx)} style={{padding: 4}}>
                                 <Feather name="x" size={14} color="#ef4444" />
                               </TouchableOpacity>
                             </View>
                             
                             <TextInput
                               style={[styles.editorInput, {paddingVertical: 8, fontSize: 13, borderColor: 'rgba(255,255,255,0.05)', marginBottom: 8}]}
                               placeholder="Topic Name (e.g. 1.1 Introduction)"
                               placeholderTextColor="rgba(255,255,255,0.3)"
                               value={top.topic_name}
                               onChangeText={(val) => updateTopicName(cIdx, tIdx, val)}
                             />
                             
                             <View style={{position: 'relative'}}>
                               <TextInput
                                 style={[styles.editorInput, {paddingVertical: 10, fontSize: 13, borderColor: 'rgba(255,255,255,0.05)', height: 80, textAlignVertical: 'top'}]}
                                 placeholder="Rough learning outcomes or content..."
                                 placeholderTextColor="rgba(255,255,255,0.3)"
                                 multiline
                                 value={top.content}
                                 onChangeText={(val) => updateTopicContent(cIdx, tIdx, val)}
                               />
                               <TouchableOpacity 
                                 style={{position: 'absolute', bottom: 8, right: 8, backgroundColor: 'rgba(79, 70, 229, 0.2)', paddingHorizontal: 10, paddingVertical: 4, borderRadius: 12, flexDirection: 'row', alignItems: 'center', gap: 4}}
                                 onPress={() => handleAIRephrase(cIdx, tIdx)}
                               >
                                 <Feather name="cpu" size={12} color={theme.primary} />
                                 <Text style={{color: theme.primary, fontSize: 11, fontWeight: '700'}}>AI Rephrase</Text>
                               </TouchableOpacity>
                             </View>
                           </View>
                         ))}
                         
                         <TouchableOpacity 
                           style={{marginTop: 16, marginLeft: 16, flexDirection: 'row', alignItems: 'center', gap: 6, paddingVertical: 6}}
                           onPress={() => handleAddTopic(cIdx)}
                         >
                           <Feather name="plus-circle" size={14} color={theme.secondary} />
                           <Text style={{color: theme.secondary, fontSize: 12, fontWeight: '600'}}>Add Topic</Text>
                         </TouchableOpacity>
                       </View>
                     ))}
                     
                     <TouchableOpacity 
                       style={{flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, paddingVertical: 16, marginTop: 8, borderRadius: 12, borderWidth: 1, borderColor: 'rgba(255,255,255,0.1)', borderStyle: 'dashed'}}
                       onPress={handleAddChapter}
                     >
                       <Feather name="plus" size={16} color={theme.onSurface} />
                       <Text style={{color: theme.onSurface, fontWeight: '600'}}>Add New Chapter</Text>
                     </TouchableOpacity>
                     
                   </ScrollView>
                 </View>
                 
                 <View style={[styles.actionRow, {marginTop: 20}]}>
                   <TouchableOpacity 
                      style={[styles.primaryBtn, {flex: 1}]}
                      onPress={handleReviewAndFinalize}
                   >
                      <Feather name="check" size={18} color="#fff" />
                      <Text style={styles.primaryBtnText}>Review & Finalize</Text>
                   </TouchableOpacity>
                 </View>
              </View>
            )}
          </Animated.View>
        )}

        {appState === 'STRUCTURING' && (
          <Animated.View entering={FadeInUp} layout={Layout.springify()} style={styles.fullStateContainer}>
            <AnimatedLoader text="Structuring Chapters & Topics..." />
            <Text style={{color: theme.onSurfaceVariant, marginTop: 16, textAlign: 'center', paddingHorizontal: 40, lineHeight: 22}}>
              Exply AI is intelligently analyzing the content to define learning outcomes.
            </Text>
          </Animated.View>
        )}

        {appState === 'PREVIEW' && parsedData && (
          <Animated.View entering={FadeInDown} layout={Layout.springify()} style={styles.previewCard}>
             <LinearGradient colors={['rgba(79, 70, 229, 0.1)', 'transparent']} style={StyleSheet.absoluteFillObject} />
             <View style={styles.previewHeader}>
                <Feather name="check-circle" size={24} color={theme.secondary} />
                <Text style={styles.previewTitle}>Syllabus Structured</Text>
             </View>
             
             {parsedData.map((chap, idx) => (
                <View key={idx} style={styles.chapterBox}>
                   <Text style={styles.chapterTitle}>Chapter {chap.chapter_number}: {chap.chapter_name}</Text>
                   <Text style={styles.chapterMeta}>{chap.estimated_periods} Periods Expected</Text>
                   
                   {chap.topics?.map((top, tidx) => (
                      <View key={tidx} style={styles.topicRow}>
                         <View style={styles.topicDot} />
                         <View style={{flex:1}}>
                           <Text style={styles.topicTitle}>{top.topic_number} {top.topic_name}</Text>
                           {top.content ? (
                             <Text style={styles.loText}>{top.content}</Text>
                           ) : null}
                           {top.official_learning_outcomes?.map((lo, lidx) => (
                              <Text key={lidx} style={styles.loText}>- {lo}</Text>
                           ))}
                         </View>
                      </View>
                   ))}
                </View>
             ))}

              <View style={{flexDirection: 'column', gap: 12, marginTop: 24}}>
                 <TouchableOpacity style={[styles.primaryBtn, {backgroundColor: theme.secondary}]} onPress={handleSaveConfirmation}>
                    <Feather name="check-circle" size={20} color={theme.background} />
                    <Text style={[styles.primaryBtnText, {color: theme.background}]}>Confirm & Submit</Text>
                 </TouchableOpacity>
                 <TouchableOpacity style={styles.secondaryBtn} onPress={() => setAppState('BUILDER')}>
                    <Feather name="edit-3" size={18} color={theme.onSurface} style={{marginRight: 8}} />
                    <Text style={styles.secondaryBtnText}>Edit Syllabus</Text>
                 </TouchableOpacity>
                 {isExistingSyllabus && (
                   <TouchableOpacity 
                     style={[styles.secondaryBtn, {borderColor: theme.error, backgroundColor: 'rgba(239, 68, 68, 0.05)'}]} 
                     onPress={handleDeleteSyllabus}
                   >
                      <Feather name="trash-2" size={18} color={theme.error} style={{marginRight: 8}} />
                      <Text style={[styles.secondaryBtnText, {color: theme.error}]}>Delete Syllabus</Text>
                   </TouchableOpacity>
                 )}
              </View>
          </Animated.View>
        )}

        {appState === 'SAVING' && (
          <Animated.View entering={FadeInUp} layout={Layout.springify()} style={styles.fullStateContainer}>
            <AnimatedLoader text="Deploying Database Records..." />
            <Text style={{color: theme.onSurfaceVariant, marginTop: 16, textAlign: 'center'}}>
              Dynamically creating syllabus mapping for {selectedGrade}...
            </Text>
          </Animated.View>
        )}

      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: theme.background },
  scrollContent: { paddingHorizontal: 20 },
  header: { marginBottom: 24, marginTop: 12 },
  title: { color: theme.onSurface, fontSize: 28, fontWeight: '800', letterSpacing: -0.5, marginBottom: 8 },
  subtitle: { color: theme.onSurfaceVariant, fontSize: 15, lineHeight: 22 },
  
  configCard: { backgroundColor: theme.surfaceContainer, borderRadius: 24, padding: 20, marginBottom: 24, borderWidth: 1, borderColor: theme.border },
  label: { color: theme.onSurface, fontSize: 13, fontWeight: '700', textTransform: 'uppercase', letterSpacing: 1, marginBottom: 12 },
  chip: { paddingHorizontal: 16, paddingVertical: 10, borderRadius: 100, backgroundColor: 'rgba(255,255,255,0.05)', borderWidth: 1, borderColor: theme.border },
  chipActive: { backgroundColor: theme.primary, borderColor: theme.primary },
  chipText: { color: theme.onSurfaceVariant, fontSize: 14, fontWeight: '600' },
  chipTextActive: { color: theme.onPrimary, fontSize: 14, fontWeight: '700' },
  
  dropdownTrigger: { backgroundColor: 'rgba(255,255,255,0.03)', borderWidth: 1, borderColor: theme.border, borderRadius: 16, padding: 16, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  dropdownText: { color: theme.onSurface, fontSize: 15, fontWeight: '500' },
  dropdownMenu: { backgroundColor: theme.surfaceContainerHigh, borderWidth: 1, borderColor: theme.border, borderRadius: 16, marginTop: 8, overflow: 'hidden' },
  dropdownItem: { padding: 16, borderBottomWidth: 1, borderBottomColor: theme.border },
  dropdownItemTitle: { color: theme.onSurface, fontSize: 16, fontWeight: '600', marginBottom: 4 },
  dropdownItemSubtitle: { color: theme.onSurfaceVariant, fontSize: 13 },
  
  uploadDropzone: { backgroundColor: 'rgba(79, 70, 229, 0.05)', borderWidth: 2, borderColor: 'rgba(79, 70, 229, 0.3)', borderStyle: 'dashed', borderRadius: 24, padding: 40, alignItems: 'center', justifyContent: 'center' },
  uploadIconCircle: { width: 80, height: 80, borderRadius: 40, backgroundColor: 'rgba(79, 70, 229, 0.1)', alignItems: 'center', justifyContent: 'center', marginBottom: 16 },
  uploadTitle: { color: theme.primary, fontSize: 18, fontWeight: '700', marginBottom: 8 },
  uploadDesc: { color: theme.onSurfaceVariant, fontSize: 14, textAlign: 'center', lineHeight: 22 },

  fullStateContainer: { paddingVertical: 60, alignItems: 'center', justifyContent: 'center', backgroundColor: theme.surfaceContainerHigh, borderRadius: 24, borderWidth: 1, borderColor: theme.border },
  loaderContainer: { alignItems: 'center', justifyContent: 'center' },
  loaderBadge: { width: 80, height: 80, borderRadius: 40, backgroundColor: 'rgba(195,192,255,0.1)', borderWidth: 1, borderColor: 'rgba(195,192,255,0.3)', alignItems: 'center', justifyContent: 'center', marginBottom: 20 },
  loaderText: { color: theme.primary, fontSize: 16, fontWeight: '600' },
  
  glassPanel: { backgroundColor: theme.surfaceContainerHigh, borderRadius: 24, padding: 24, borderWidth: 1, borderColor: theme.border },
  panelTitle: { color: theme.onSurface, fontSize: 18, fontWeight: '700' },
  panelDesc: { color: theme.onSurfaceVariant, fontSize: 14, marginBottom: 20, lineHeight: 22 },
  
  primaryBtn: { backgroundColor: theme.primaryContainer, borderRadius: 16, paddingVertical: 16, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 10, shadowColor: '#000', shadowOffset: {width: 0, height: 2}, shadowOpacity: 0.1, shadowRadius: 4, elevation: 2 },
  primaryBtnText: { color: '#fff', fontSize: 16, fontWeight: '700', textAlign: 'center' },
  secondaryBtn: { backgroundColor: 'transparent', borderWidth: 1, borderColor: theme.border, borderRadius: 16, paddingVertical: 16, paddingHorizontal: 24, flexDirection: 'row', alignItems: 'center', justifyContent: 'center' },
  secondaryBtnText: { color: theme.onSurface, fontSize: 16, fontWeight: '600', textAlign: 'center' },
  editorChapterBox: { marginBottom: 16, padding: 12, backgroundColor: 'rgba(0,0,0,0.3)', borderRadius: 12, borderWidth: 1, borderColor: theme.border },
  editorLabel: { color: theme.primary, fontSize: 12, fontWeight: '700', marginBottom: 4, textTransform: 'uppercase', letterSpacing: 0.5 },
  editorInput: { backgroundColor: 'rgba(255,255,255,0.05)', color: theme.onSurface, paddingHorizontal: 12, paddingVertical: 10, borderRadius: 8, fontSize: 15, borderWidth: 1, borderColor: 'rgba(255,255,255,0.1)' },
  
  previewCard: { backgroundColor: theme.surfaceContainerHigh, borderRadius: 24, padding: 24, borderWidth: 1, borderColor: theme.primaryContainer, overflow: 'hidden' },
  previewHeader: { flexDirection: 'row', alignItems: 'center', gap: 12, marginBottom: 24 },
  previewTitle: { color: theme.secondary, fontSize: 20, fontWeight: '700' },
  
  chapterBox: { marginBottom: 24, backgroundColor: 'rgba(255,255,255,0.03)', padding: 16, borderRadius: 16 },
  chapterTitle: { color: theme.onSurface, fontSize: 16, fontWeight: '700', marginBottom: 4 },
  chapterMeta: { color: theme.primary, fontSize: 12, fontWeight: '600', marginBottom: 16 },
  topicRow: { flexDirection: 'row', alignItems: 'flex-start', marginBottom: 12, gap: 12 },
  topicDot: { width: 6, height: 6, borderRadius: 3, backgroundColor: theme.onSurfaceVariant, marginTop: 7 },
  topicTitle: { color: theme.onSurface, fontSize: 14, fontWeight: '600', marginBottom: 4 },
  loText: { color: theme.onSurfaceVariant, fontSize: 13, lineHeight: 20, marginBottom: 2 },
  
  actionRow: { flexDirection: 'row', gap: 12, marginTop: 12 }
});
