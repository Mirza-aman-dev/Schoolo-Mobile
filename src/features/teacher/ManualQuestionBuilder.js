import React, { useState, useEffect } from 'react';
import { View, Text, StyleSheet, ScrollView, TouchableOpacity, TextInput, ActivityIndicator, Alert, KeyboardAvoidingView, Platform } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { MaterialIcons } from '@expo/vector-icons';
import Animated, { FadeInDown, FadeIn, Layout } from 'react-native-reanimated';
import { supabase } from '../../lib/supabase';
import { LinearGradient } from 'expo-linear-gradient';

const theme = {
  background: '#050505',
  surface: '#131313',
  surfaceContainer: '#201f1f',
  primary: '#c3c0ff',
  primaryContainer: '#4f46e5',
  onPrimaryContainer: '#dad7ff',
  secondary: '#4edea3',
  error: '#ffb4ab',
  onSurface: '#e5e2e1',
  onSurfaceVariant: '#c7c4d8',
  border: 'rgba(255,255,255,0.08)',
};

export default function ManualQuestionBuilder({ route, navigation }) {
  const { testId } = route.params;
  const insets = useSafeAreaInsets();
  const [testData, setTestData] = useState(null);
  const [questions, setQuestions] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isPublishing, setIsPublishing] = useState(false);

  // Form State
  const [isAdding, setIsAdding] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const [editForm, setEditForm] = useState(null);
  const [currentQuestion, setCurrentQuestion] = useState({
    content: '',
    type: 'MCQ',
    marks: '5',
    difficulty: 'Basic',
    options: ['', '', '', ''],
    correctOptionIdx: 0
  });

  useEffect(() => {
    loadTest();
  }, []);

  const loadTest = async () => {
    try {
      const { data: test, error: tErr } = await supabase.from('tests').select('*').eq('id', testId).single();
      if (tErr) throw tErr;
      setTestData(test);

      const { data: qData } = await supabase.from('questions').select('*').eq('test_id', testId).order('created_at', { ascending: true });
      if (qData) setQuestions(qData);
    } catch (e) {
      Alert.alert('Error', e.message);
    } finally {
      setIsLoading(false);
    }
  };

  const handleSaveQuestion = async () => {
    if (!currentQuestion.content.trim()) return Alert.alert('Required', 'Please enter question content.');
    
    const newMarks = parseFloat(currentQuestion.marks) || 1;
    const currentTotalMarks = questions.reduce((s, q) => s + (q.marks || 0), 0);
    const targetMarks = testData?.max_marks || 0;
    if (targetMarks > 0 && (currentTotalMarks + newMarks > targetMarks)) {
      return Alert.alert('Limit Exceeded', `Adding this question increases total marks to ${currentTotalMarks + newMarks}, exceeding Target Marks (${targetMarks}). Please update Target Marks first.`);
    }
    
    let options = null;
    let correct_answers = null;

    if (currentQuestion.type === 'MCQ') {
      const validOptions = currentQuestion.options.filter(o => o.trim());
      if (validOptions.length < 2) return Alert.alert('Required', 'Please provide at least 2 options for MCQ.');
      options = currentQuestion.options;
      correct_answers = [currentQuestion.options[currentQuestion.correctOptionIdx]];
    } else if (currentQuestion.type === 'True/False') {
      if (!['True', 'False'].includes(currentQuestion.options[0])) return Alert.alert('Required', 'Please select True or False.');
      options = ['True', 'False'];
      correct_answers = [currentQuestion.options[0]];
    } else {
      // Short Answer & Fill in the Blanks
      if (!currentQuestion.options[0]?.trim()) return Alert.alert('Required', 'Please provide an answer key.');
      options = null;
      correct_answers = [currentQuestion.options[0]];
    }

    const payload = {
      test_id: testId,
      content: currentQuestion.content,
      type: currentQuestion.type,
      marks: parseFloat(currentQuestion.marks) || 1,
      difficulty: currentQuestion.difficulty,
      options,
      correct_answers,
      bloom_level: 'Applying',
    };

    setIsLoading(true);
    const { data, error } = await supabase.from('questions').insert(payload).select().single();
    setIsLoading(false);

    if (error) {
      Alert.alert('Error', error.message);
    } else {
      setQuestions([...questions, data]);
      setIsAdding(false);
      setCurrentQuestion({
        content: '', type: 'MCQ', marks: '5', difficulty: 'Basic', options: ['', '', '', ''], correctOptionIdx: 0
      });
    }
  };

  const handleDeleteQuestion = async (id) => {
    const { error } = await supabase.from('questions').delete().eq('id', id);
    if (!error) {
      setQuestions(questions.filter(q => q.id !== id));
    }
  };

  const startEdit = (q) => {
    setEditingId(q.id);
    setEditForm({ ...q });
  };

  const handleSaveEdit = async () => {
    const updatedMarks = parseFloat(editForm.marks) || 1;
    const originalMarks = questions.find(q => q.id === editingId)?.marks || 0;
    const currentTotalMarks = questions.reduce((s, q) => s + (q.marks || 0), 0);
    const targetMarks = testData?.max_marks || 0;
    if (targetMarks > 0 && (currentTotalMarks - originalMarks + updatedMarks > targetMarks)) {
      return Alert.alert('Limit Exceeded', `Updating this question increases total marks to ${currentTotalMarks - originalMarks + updatedMarks}, exceeding Target Marks (${targetMarks}). Please update Target Marks first.`);
    }
    
    try {
      const payload = {
        content: editForm.content,
        marks: parseFloat(editForm.marks) || 1,
        correct_answers: editForm.correct_answers
      };
      const { data, error } = await supabase.from('questions').update(payload).eq('id', editingId).select().single();
      if (error) throw error;
      setQuestions(questions.map(q => q.id === editingId ? data : q));
      setEditingId(null);
    } catch(e) {
      Alert.alert("Error", "Could not save changes");
    }
  };

  const handleFinish = async () => {
    setIsPublishing(true);
    await supabase.from('tests').update({ status: 'Published' }).eq('id', testId);
    setIsPublishing(false);
    navigation.replace('TeacherLayout');
  };

  const handleAddClick = () => {
    const currentTotalMarks = questions.reduce((s, q) => s + (q.marks || 0), 0);
    const targetMarks = testData?.max_marks || 0;
    if (currentTotalMarks >= targetMarks && targetMarks > 0) {
      Alert.alert('Target Reached', 'Total marks is already equal to or greater than Target Marks. If you need to add more questions, please update the Target Marks first.');
      return;
    }
    setIsAdding(true);
  };

  const renderAddForm = () => (
    <Animated.View entering={FadeInDown.duration(300)} style={styles.formContainer}>
      <Text style={styles.formTitle}>New Question</Text>
      
      <View style={styles.inputGroup}>
        <Text style={styles.label}>Question Type</Text>
        <View style={{flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 8}}>
          {['MCQ'].map(t => (
            <TouchableOpacity 
              key={t}
              style={[styles.chip, currentQuestion.type === t && styles.chipActive]}
              onPress={() => setCurrentQuestion({...currentQuestion, type: t})}
            >
              <Text style={[styles.chipText, currentQuestion.type === t && styles.chipTextActive]}>{t}</Text>
            </TouchableOpacity>
          ))}
        </View>
      </View>

      <View style={styles.inputGroup}>
        <Text style={styles.label}>Difficulty</Text>
        <View style={styles.row}>
          {['Basic', 'Intermediate', 'Advanced'].map(d => (
            <TouchableOpacity 
              key={d}
              style={[styles.chip, currentQuestion.difficulty === d && styles.chipActive]}
              onPress={() => setCurrentQuestion({...currentQuestion, difficulty: d})}
            >
              <Text style={[styles.chipText, currentQuestion.difficulty === d && styles.chipTextActive]}>{d}</Text>
            </TouchableOpacity>
          ))}
        </View>
      </View>

      <View style={styles.inputGroup}>
        <Text style={styles.label}>Content</Text>
        <TextInput 
          style={[styles.input, { height: 100, textAlignVertical: 'top' }]}
          multiline
          placeholder="Type your question here..."
          placeholderTextColor={theme.onSurfaceVariant}
          value={currentQuestion.content}
          onChangeText={t => setCurrentQuestion({...currentQuestion, content: t})}
        />
      </View>

      <View style={styles.inputGroup}>
        <Text style={styles.label}>Options & Correct Answer</Text>
        {currentQuestion.options.map((opt, idx) => (
          <View key={idx} style={styles.optionRow}>
            <TouchableOpacity 
              style={[styles.radioBtn, currentQuestion.correctOptionIdx === idx && styles.radioBtnActive]}
              onPress={() => setCurrentQuestion({...currentQuestion, correctOptionIdx: idx})}
            >
              {currentQuestion.correctOptionIdx === idx && <View style={styles.radioInner} />}
            </TouchableOpacity>
            <TextInput 
              style={[styles.input, { flex: 1, height: 44 }]}
              placeholder={`Option ${idx + 1}`}
              placeholderTextColor={theme.onSurfaceVariant}
              value={opt}
              onChangeText={t => {
                const newOpts = [...currentQuestion.options];
                newOpts[idx] = t;
                setCurrentQuestion({...currentQuestion, options: newOpts});
              }}
            />
          </View>
        ))}
      </View>

      <View style={styles.inputGroup}>
        <Text style={styles.label}>Marks</Text>
        <TextInput 
          style={[styles.input, { height: 44, width: 100 }]}
          keyboardType="decimal-pad"
          value={currentQuestion.marks}
          onChangeText={t => setCurrentQuestion({...currentQuestion, marks: t})}
        />
      </View>

      <View style={styles.formActions}>
        <TouchableOpacity style={styles.cancelBtn} onPress={() => setIsAdding(false)}>
          <Text style={styles.cancelBtnText}>Cancel</Text>
        </TouchableOpacity>
        <TouchableOpacity style={styles.saveBtn} onPress={handleSaveQuestion}>
          <Text style={styles.saveBtnText}>Save Question</Text>
        </TouchableOpacity>
      </View>
    </Animated.View>
  );

  if (isLoading && !testData) {
    return <View style={styles.loadingContainer}><ActivityIndicator color={theme.primary} size="large" /></View>;
  }

  return (
    <View style={styles.container}>
      <LinearGradient colors={['rgba(79, 70, 229, 0.1)', 'transparent']} style={StyleSheet.absoluteFill} />
      
      <View style={[styles.header, { paddingTop: Math.max(insets.top, 16) }]}>
        <TouchableOpacity onPress={() => navigation.goBack()} style={styles.iconBtn}>
          <MaterialIcons name="arrow-back" size={24} color={theme.onSurface} />
        </TouchableOpacity>
        <View style={{ flex: 1, marginLeft: 16 }}>
          <Text style={styles.headerTitle} numberOfLines={1}>{testData?.test_name}</Text>
          <Text style={styles.headerSubtitle}>Manual Question Builder</Text>
        </View>
      </View>

      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ flex: 1 }}>
        <ScrollView contentContainerStyle={styles.scrollContent} showsVerticalScrollIndicator={false}>
          
          <View style={styles.summaryCard}>
            <View style={styles.statBox}>
              <Text style={styles.statVal}>{questions.length}</Text>
              <Text style={styles.statLbl}>Questions</Text>
            </View>
            <View style={styles.statBox}>
              <Text style={styles.statVal}>{questions.reduce((s, q) => s + (q.marks || 0), 0)}</Text>
              <Text style={styles.statLbl}>Total Marks</Text>
            </View>
            <View style={styles.statBox}>
              <View style={{flexDirection: 'row', alignItems: 'center'}}>
                <TextInput 
                  style={[styles.statVal, { minWidth: 40, textAlign: 'center', borderBottomWidth: 1, borderBottomColor: theme.border, padding: 0 }]}
                  keyboardType="decimal-pad"
                  value={String(testData?.max_marks || 0)}
                  onChangeText={async (t) => {
                    const val = parseFloat(t) || 0;
                    setTestData({...testData, max_marks: val});
                    await supabase.from('tests').update({ max_marks: val }).eq('id', testId);
                  }}
                />
                <MaterialIcons name="edit" size={12} color={theme.onSurfaceVariant} style={{marginLeft: 4, opacity: 0.5}} />
              </View>
              <Text style={styles.statLbl}>Target Marks</Text>
            </View>
          </View>

          <View style={styles.listContainer}>
            {questions.map((q, idx) => (
              <Animated.View key={q.id} entering={FadeInDown} layout={Layout} style={styles.qCard}>
                <View style={styles.qHeader}>
                  <View style={styles.qBadge}><Text style={styles.qBadgeText}>Q{idx + 1}</Text></View>
                  <View style={{ flexDirection: 'row', gap: 8, alignItems: 'center' }}>
                    <Text style={styles.qMeta}>{q.type || q.question_type}</Text>
                    <Text style={styles.qMeta}>{q.marks} Marks</Text>
                  </View>
                  <View style={{flexDirection: 'row', gap: 12, marginLeft: 'auto'}}>
                    <TouchableOpacity onPress={() => startEdit(q)}>
                      <MaterialIcons name="edit" size={20} color={theme.onSurfaceVariant} />
                    </TouchableOpacity>
                    <TouchableOpacity onPress={() => handleDeleteQuestion(q.id)}>
                      <MaterialIcons name="delete-outline" size={20} color={theme.error} />
                    </TouchableOpacity>
                  </View>
                </View>
                
                {editingId === q.id ? (
                  <View style={{ marginTop: 12 }}>
                    <TextInput 
                       style={[styles.input, { minHeight: 80, textAlignVertical: 'top' }]}
                       multiline
                       value={editForm.content}
                       onChangeText={t => setEditForm({...editForm, content: t})}
                    />
                    <View style={{ flexDirection: 'row', alignItems: 'center', marginTop: 12, gap: 12 }}>
                       <Text style={{color: theme.onSurfaceVariant}}>Marks:</Text>
                       <TextInput 
                          style={[styles.input, { width: 60, height: 40, padding: 8, textAlign: 'center' }]}
                          keyboardType="decimal-pad"
                          value={String(editForm.marks)}
                          onChangeText={t => setEditForm({...editForm, marks: t})}
                       />
                       { (editForm.type === 'MCQ' || editForm.question_type === 'MCQ') && (
                         <TextInput 
                            style={[styles.input, { flex: 1, height: 40, padding: 8 }]}
                            placeholder="Correct Answer Key..."
                            placeholderTextColor={theme.onSurfaceVariant}
                            value={editForm.correct_answers?.[0] || ''}
                            onChangeText={t => setEditForm({...editForm, correct_answers: [t]})}
                         />
                       )}
                    </View>
                    <View style={{ flexDirection: 'row', justifyContent: 'flex-end', marginTop: 12, gap: 8 }}>
                       <TouchableOpacity style={styles.cancelBtn} onPress={() => setEditingId(null)}>
                         <Text style={styles.cancelBtnText}>Cancel</Text>
                       </TouchableOpacity>
                       <TouchableOpacity style={styles.saveBtn} onPress={handleSaveEdit}>
                         <Text style={styles.saveBtnText}>Save</Text>
                       </TouchableOpacity>
                    </View>
                  </View>
                ) : (
                  <Text style={styles.qContent}>{q.content}</Text>
                )}
              </Animated.View>
            ))}
          </View>

          {isAdding ? renderAddForm() : (
            <TouchableOpacity style={styles.addBtn} onPress={handleAddClick}>
              <MaterialIcons name="add" size={24} color={theme.primary} />
              <Text style={styles.addBtnText}>Add Question</Text>
            </TouchableOpacity>
          )}

          <View style={{ height: 100 }} />
        </ScrollView>
      </KeyboardAvoidingView>

      {(!isAdding && !editingId) && (
        <View style={[styles.footer, { paddingBottom: Math.max(insets.bottom, 16) }]}>
          <TouchableOpacity style={styles.publishBtn} onPress={handleFinish} disabled={isPublishing || questions.length === 0}>
            {isPublishing ? <ActivityIndicator color="#fff" /> : (
              <>
                <Text style={styles.publishBtnText}>Finish & Publish Test</Text>
                <MaterialIcons name="publish" size={20} color="#fff" style={{marginLeft: 8}} />
              </>
            )}
          </TouchableOpacity>
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: theme.background },
  loadingContainer: { flex: 1, justifyContent: 'center', alignItems: 'center', backgroundColor: theme.background },
  
  header: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 16, paddingBottom: 16, borderBottomWidth: 1, borderBottomColor: theme.border, backgroundColor: theme.surface },
  iconBtn: { width: 40, height: 40, borderRadius: 20, backgroundColor: theme.surfaceContainer, justifyContent: 'center', alignItems: 'center' },
  headerTitle: { color: theme.onSurface, fontSize: 18, fontWeight: '700' },
  headerSubtitle: { color: theme.onSurfaceVariant, fontSize: 13 },
  
  scrollContent: { padding: 16 },
  
  summaryCard: { flexDirection: 'row', justifyContent: 'space-around', backgroundColor: theme.surface, borderRadius: 16, padding: 16, marginBottom: 24, borderWidth: 1, borderColor: theme.border },
  statBox: { alignItems: 'center' },
  statVal: { color: theme.primary, fontSize: 24, fontWeight: '700' },
  statLbl: { color: theme.onSurfaceVariant, fontSize: 12, marginTop: 4, textTransform: 'uppercase' },

  listContainer: { gap: 16, marginBottom: 16 },
  qCard: { backgroundColor: theme.surfaceContainer, borderRadius: 12, padding: 16, borderWidth: 1, borderColor: theme.border },
  qHeader: { flexDirection: 'row', alignItems: 'center', gap: 12, marginBottom: 12 },
  qBadge: { backgroundColor: theme.primaryContainer, paddingHorizontal: 8, paddingVertical: 4, borderRadius: 6 },
  qBadgeText: { color: theme.onPrimaryContainer, fontSize: 12, fontWeight: '700' },
  qMeta: { color: theme.onSurfaceVariant, fontSize: 12 },
  qContent: { color: theme.onSurface, fontSize: 15, lineHeight: 22 },

  addBtn: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(79, 70, 229, 0.1)', paddingVertical: 16, borderRadius: 12, borderWidth: 1, borderColor: 'rgba(79, 70, 229, 0.3)', borderStyle: 'dashed' },
  addBtnText: { color: theme.primary, fontSize: 16, fontWeight: '600', marginLeft: 8 },

  formContainer: { backgroundColor: theme.surface, borderRadius: 16, padding: 16, borderWidth: 1, borderColor: theme.primary },
  formTitle: { color: theme.primary, fontSize: 18, fontWeight: '700', marginBottom: 16 },
  inputGroup: { marginBottom: 16 },
  label: { color: theme.onSurfaceVariant, fontSize: 13, marginBottom: 8 },
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: { paddingHorizontal: 16, paddingVertical: 8, borderRadius: 20, backgroundColor: theme.surfaceContainer, borderWidth: 1, borderColor: theme.border },
  chipActive: { backgroundColor: 'rgba(79, 70, 229, 0.2)', borderColor: theme.primary },
  chipText: { color: theme.onSurfaceVariant, fontSize: 13 },
  chipTextActive: { color: theme.primary, fontWeight: '600' },
  input: { backgroundColor: '#0a0a0a', borderWidth: 1, borderColor: theme.border, borderRadius: 8, paddingHorizontal: 12, color: theme.onSurface, fontSize: 15 },
  
  optionRow: { flexDirection: 'row', alignItems: 'center', gap: 12, marginBottom: 8 },
  radioBtn: { width: 24, height: 24, borderRadius: 12, borderWidth: 2, borderColor: theme.onSurfaceVariant, justifyContent: 'center', alignItems: 'center' },
  radioBtnActive: { borderColor: theme.primary },
  radioInner: { width: 12, height: 12, borderRadius: 6, backgroundColor: theme.primary },

  formActions: { flexDirection: 'row', justifyContent: 'flex-end', gap: 12, marginTop: 16 },
  cancelBtn: { paddingHorizontal: 20, paddingVertical: 10 },
  cancelBtnText: { color: theme.onSurfaceVariant, fontSize: 14, fontWeight: '600' },
  saveBtn: { backgroundColor: theme.primaryContainer, paddingHorizontal: 20, paddingVertical: 10, borderRadius: 8 },
  saveBtnText: { color: theme.onPrimaryContainer, fontSize: 14, fontWeight: '600' },

  footer: { padding: 16, backgroundColor: theme.surface, borderTopWidth: 1, borderTopColor: theme.border },
  publishBtn: { flexDirection: 'row', backgroundColor: theme.primaryContainer, paddingVertical: 16, borderRadius: 12, alignItems: 'center', justifyContent: 'center', opacity: 0.9 },
  publishBtnText: { color: theme.onPrimaryContainer, fontSize: 16, fontWeight: '700' },
});
