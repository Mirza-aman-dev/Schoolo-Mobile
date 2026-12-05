import React, { useState, useEffect } from 'react';
import {
  View, Text, StyleSheet, ScrollView, TouchableOpacity,
  Modal, TextInput, ActivityIndicator, Alert
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { MaterialIcons, Feather } from '@expo/vector-icons';
import { supabase } from '../../lib/supabase';
import AsyncStorage from '@react-native-async-storage/async-storage';
import Animated, { FadeInUp, FadeIn } from 'react-native-reanimated';

const theme = {
  background: '#131313',
  surface: '#1e1e1e',
  surfaceContainer: '#262626',
  primary: '#10b981',
  primaryContainer: '#022c22',
  secondary: '#8b5cf6',
  indigo: '#6366f1',
  error: '#f43f5e',
  onSurface: '#e5e2e1',
  onSurfaceVariant: '#a1a1aa',
  blue: '#38bdf8',
};

export default function TermTab() {
  const insets = useSafeAreaInsets();
  const [currentUser, setCurrentUser] = useState(null);

  const [terms, setTerms] = useState([]);
  const [classes, setClasses] = useState([]);
  const [academicRecords, setAcademicRecords] = useState([]);
  const [classSubjects, setClassSubjects] = useState([]);
  const [students, setStudents] = useState([]);
  const [globalTerms, setGlobalTerms] = useState([]);
  const [isLoading, setIsLoading] = useState(true);

  // Modal & Submission
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [editingTermId, setEditingTermId] = useState(null);
  const [exemptSubjects, setExemptSubjects] = useState([]);

  // Form
  const [termName, setTermName] = useState('');
  const [selectedClasses, setSelectedClasses] = useState([]);
  const [classSearchQuery, setClassSearchQuery] = useState('');
  const [dynamicFields, setDynamicFields] = useState([{ id: Date.now(), name: '' }]);

  // Inline dropdowns
  const [isClassPickerOpen, setIsClassPickerOpen] = useState(false);
  const [isTermPickerOpen, setIsTermPickerOpen] = useState(false);

  useEffect(() => {
    const init = async () => {
      const stored = await AsyncStorage.getItem('currentUser');
      if (stored) setCurrentUser(JSON.parse(stored));
    };
    init();
  }, []);

  useEffect(() => {
    if (currentUser?.school_id) fetchTermsAndClasses();
  }, [currentUser]);

  const fetchTermsAndClasses = async () => {
    setIsLoading(true);
    const schoolId = currentUser.school_id;
    try {
      const [termsRes, classesRes, studentsRes, globalTermsRes] = await Promise.all([
        supabase.from('academic_terms').select('*').eq('school_id', schoolId).order('created_at', { ascending: false }),
        supabase.from('classes').select('id, class_name').eq('school_id', schoolId).order('class_name', { ascending: true }),
        supabase.from('students').select('id, class_id').eq('school_id', schoolId),
        supabase.from('global_terms').select('*').eq('school_id', schoolId).order('created_at', { ascending: false })
      ]);

      const classesData = classesRes.data || [];
      const classIds = classesData.map(c => c.id);

      let classSubjectsData = [];
      if (classIds.length > 0) {
        const { data } = await supabase.from('class_subjects').select('class_id, subject_teacher_id, subject_name').in('class_id', classIds);
        if (data) classSubjectsData = data;
      }

      // Paginated academic_records fetch
      let allRecords = [];
      let hasMore = true;
      let start = 0;
      const step = 1000;
      while (hasMore) {
        const { data, error } = await supabase
          .from('academic_records')
          .select('assessment_type, teacher_id, title')
          .eq('school_id', schoolId)
          .range(start, start + step - 1);
        if (error || !data || data.length === 0) {
          hasMore = false;
        } else {
          allRecords = [...allRecords, ...data];
          if (data.length < step) hasMore = false;
          else start += step;
        }
      }

      setTerms(termsRes.data || []);
      setClasses(classesData);
      setAcademicRecords(allRecords);
      setClassSubjects(classSubjectsData);
      setStudents(studentsRes.data || []);
      setGlobalTerms(globalTermsRes.data || []);
    } catch (error) {
      console.error('Error fetching term data:', error);
    } finally {
      setIsLoading(false);
    }
  };

  // --- DATA AGGREGATION HELPERS ---
  const getFieldRecordCount = (tName, fieldName) => {
    const cleanFieldName = fieldName.trim().toLowerCase();
    return academicRecords.filter(r => {
      if (r.assessment_type !== tName) return false;
      const parts = r.title.split('-');
      if (parts.length < 2) return false;
      return parts[1].trim().replace(/\s+/g, ' ').toLowerCase() === cleanFieldName.replace(/\s+/g, ' ');
    }).length;
  };

  const getExpectedRecordCount = (term) => {
    if (!term.applicable_classes) return 0;
    let total = 0;
    const exempt = term.exempt_subjects || [];
    term.applicable_classes.forEach(classId => {
      const studentCount = students.filter(s => s.class_id === classId).length;
      const subjectCount = classSubjects.filter(cs => cs.class_id === classId && !exempt.includes(cs.subject_name)).length;
      total += (studentCount * subjectCount);
    });
    return total;
  };

  const getClassNameMap = (classIdsArray) => {
    if (!classIdsArray || classIdsArray.length === 0) return 'No classes assigned';
    if (classIdsArray.length === classes.length && classes.length > 0) return 'All Classes';
    const names = classIdsArray.map(id => {
      const cls = classes.find(c => c.id === id);
      return cls ? cls.class_name : 'Unknown';
    });
    return names.length > 4 ? `${names.slice(0, 4).join(', ')} + ${names.length - 4} more` : names.join(', ');
  };

  // --- ACTION HANDLERS ---
  const handlePublishTerm = (termId, tName) => {
    Alert.alert(
      'Publish Results',
      `Are you sure you want to publish the results for "${tName}"? Students and parents will be able to view their report cards.`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Publish', onPress: async () => {
            setIsSubmitting(true);
            const { data, error } = await supabase.from('academic_terms').update({ is_published: true }).eq('id', termId).select();
            if (!error && data) {
              setTerms(prev => prev.map(t => t.id === termId ? data[0] : t));
              Alert.alert('Success', `Term "${tName}" has been successfully published!`);
            } else {
              Alert.alert('Error', error.message);
            }
            setIsSubmitting(false);
          }
        }
      ]
    );
  };

  const handleDeleteTerm = (termId) => {
    Alert.alert(
      'Delete Term',
      'Are you sure you want to completely delete this Term Configuration? This action is irreversible.',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete', style: 'destructive', onPress: async () => {
            const { error } = await supabase.from('academic_terms').delete().eq('id', termId);
            if (!error) {
              setTerms(prev => prev.filter(t => t.id !== termId));
            } else {
              Alert.alert('Error', error.message);
            }
          }
        }
      ]
    );
  };

  // --- FORM HANDLERS ---
  const openCreateModal = () => {
    setEditingTermId(null);
    setTermName('');
    setSelectedClasses([]);
    setDynamicFields([{ id: Date.now(), name: '' }]);
    setExemptSubjects([]);
    setIsClassPickerOpen(false);
    setIsTermPickerOpen(false);
    setClassSearchQuery('');
    setIsModalOpen(true);
  };

  const openEditModal = (term) => {
    setEditingTermId(term.id);
    setTermName(term.term_name);
    setSelectedClasses(term.applicable_classes || []);
    setDynamicFields(term.evaluation_fields.map((f, i) => ({ id: Date.now() + i, name: f.name })));
    setExemptSubjects(term.exempt_subjects || []);
    setIsClassPickerOpen(false);
    setIsTermPickerOpen(false);
    setClassSearchQuery('');
    setIsModalOpen(true);
  };

  const toggleClassSelection = (classId) => {
    setSelectedClasses(prev => prev.includes(classId) ? prev.filter(id => id !== classId) : [...prev, classId]);
  };

  const selectAllClasses = () => setSelectedClasses(classes.map(c => c.id));
  const deselectAllClasses = () => setSelectedClasses([]);
  const handleAddField = () => setDynamicFields(prev => [...prev, { id: Date.now(), name: '' }]);
  const handleRemoveField = (id) => {
    if (dynamicFields.length > 1) setDynamicFields(prev => prev.filter(f => f.id !== id));
  };
  const handleFieldChange = (id, value) => {
    setDynamicFields(prev => prev.map(f => f.id === id ? { ...f, name: value } : f));
  };

  const handleSubmit = async () => {
    if (!termName.trim()) { Alert.alert('Required', 'Term Name is required.'); return; }
    if (selectedClasses.length === 0) { Alert.alert('Required', 'Please select at least one applicable class.'); return; }
    const isValidFields = dynamicFields.every(f => f.name.trim() !== '');
    if (!isValidFields) { Alert.alert('Required', 'All evaluation fields must have a valid name.'); return; }

    setIsSubmitting(true);
    const payload = {
      school_id: currentUser.school_id,
      term_name: termName,
      applicable_classes: selectedClasses,
      evaluation_fields: dynamicFields.map(f => ({ name: f.name })),
      exempt_subjects: exemptSubjects
    };

    if (editingTermId) {
      const { data, error } = await supabase.from('academic_terms').update(payload).eq('id', editingTermId).select();
      if (error) { Alert.alert('Error', error.message); }
      else { setTerms(prev => prev.map(t => t.id === editingTermId ? data[0] : t)); setIsModalOpen(false); }
    } else {
      const { data, error } = await supabase.from('academic_terms').insert([payload]).select();
      if (error) { Alert.alert('Error', error.message); }
      else { setTerms(prev => [data[0], ...prev]); setIsModalOpen(false); }
    }
    setIsSubmitting(false);
  };

  const filteredClasses = classes.filter(c => c.class_name.toLowerCase().includes(classSearchQuery.toLowerCase()));

  if (isLoading) {
    return (
      <View style={[styles.container, { justifyContent: 'center', alignItems: 'center' }]}>
        <ActivityIndicator size="large" color={theme.primary} />
        <Text style={{ color: theme.onSurfaceVariant, marginTop: 16, fontSize: 13 }}>Synchronizing Academic Parameters...</Text>
      </View>
    );
  }

  return (
    <View style={styles.container}>
      <ScrollView
        contentContainerStyle={[styles.scrollContent, { paddingTop: Math.max(insets.top, 16) + 72 }]}
        showsVerticalScrollIndicator={false}
      >

        {/* Page Header */}
        <View style={styles.headerSection}>
          <Text style={styles.pageTitle}>Academic Term{'\n'}Configurations</Text>
          <Text style={styles.pageSubtitle}>Design global evaluation structures to be routed to Subject & Class Teachers.</Text>
          <TouchableOpacity style={styles.createBtn} onPress={openCreateModal}>
            <MaterialIcons name="add" size={20} color="#000" />
            <Text style={styles.createBtnText}>Create New Term</Text>
          </TouchableOpacity>
        </View>

        {/* Term Cards */}
        {terms.length === 0 ? (
          <View style={styles.emptyState}>
            <MaterialIcons name="layers" size={48} color={theme.surfaceContainer} />
            <Text style={styles.emptyTitle}>No Academic Terms Established</Text>
            <Text style={styles.emptyText}>Initialize an academic term to allow your teaching faculty to input assessments, test scores, and terminal examinations.</Text>
          </View>
        ) : (
          <View style={styles.termsList}>
            {terms.map((term, index) => {
              const expectedPerField = getExpectedRecordCount(term);
              const allFieldsComplete = term.evaluation_fields.every(f =>
                getFieldRecordCount(term.term_name, f.name) >= expectedPerField
              );
              const canPublish = expectedPerField > 0 && term.evaluation_fields.length > 0 && allFieldsComplete;

              return (
                <Animated.View key={term.id} entering={FadeInUp.delay(index * 100).duration(400)}>
                  <View style={styles.termCard}>

                    {/* Term Header */}
                    <View style={styles.termHeader}>
                      <Text style={styles.termName}>{term.term_name}</Text>
                      <View style={styles.termActions}>
                        <View style={styles.activeBadge}>
                          <Text style={styles.activeBadgeText}>ACTIVE</Text>
                        </View>
                        <TouchableOpacity 
                          style={[styles.editIconBtn, term.is_published && { opacity: 0.3 }]} 
                          onPress={() => openEditModal(term)}
                          disabled={term.is_published}
                        >
                          <Feather name="edit-2" size={14} color={term.is_published ? '#555' : theme.primary} />
                        </TouchableOpacity>
                        <TouchableOpacity 
                          style={[styles.editIconBtn, { borderColor: 'rgba(244,63,94,0.2)' }, term.is_published && { opacity: 0.3 }]} 
                          onPress={() => handleDeleteTerm(term.id)}
                          disabled={term.is_published}
                        >
                          <Feather name="trash-2" size={14} color={term.is_published ? '#555' : theme.error} />
                        </TouchableOpacity>
                      </View>
                    </View>

                    {/* Applicable Classes */}
                    <View style={styles.termMeta}>
                      <Text style={styles.termMetaLabel}>APPLICABLE TO</Text>
                      <Text style={styles.termMetaValue}>{getClassNameMap(term.applicable_classes)}</Text>
                    </View>

                    {/* Evaluation Fields */}
                    <View style={styles.fieldsSection}>
                      <Text style={styles.fieldsSectionTitle}>CONFIGURED EVALUATION FIELDS</Text>
                      {term.evaluation_fields.map((field, idx) => {
                        const fieldRecords = getFieldRecordCount(term.term_name, field.name);
                        const isComplete = expectedPerField > 0 && fieldRecords >= expectedPerField;
                        return (
                          <View key={idx} style={styles.fieldRow}>
                            <Text style={styles.fieldName}>{field.name}</Text>
                            <Text style={[styles.fieldCount, { color: isComplete ? theme.primary : theme.indigo }]}>
                              {fieldRecords} / {expectedPerField} Entries
                            </Text>
                          </View>
                        );
                      })}
                    </View>

                    {/* Publish / Published */}
                    <View style={styles.publishSection}>
                      {term.is_published ? (
                        <View style={styles.publishedBadge}>
                          <MaterialIcons name="check-circle" size={18} color={theme.primary} />
                          <Text style={styles.publishedText}>RESULTS PUBLISHED</Text>
                        </View>
                      ) : (
                        <TouchableOpacity
                          style={[styles.publishBtn, !canPublish && styles.publishBtnDisabled]}
                          onPress={() => handlePublishTerm(term.id, term.term_name)}
                          disabled={!canPublish || isSubmitting}
                        >
                          <Text style={[styles.publishBtnText, !canPublish && { color: theme.onSurfaceVariant }]}>
                            Publish Results
                          </Text>
                          {!canPublish && (
                            <View style={styles.awaitingBadge}>
                              <Text style={styles.awaitingText}>Awaiting Entries</Text>
                            </View>
                          )}
                        </TouchableOpacity>
                      )}
                    </View>

                  </View>
                </Animated.View>
              );
            })}
          </View>
        )}

        <View style={{ height: 120 }} />
      </ScrollView>

      {/* CREATE / EDIT TERM MODAL */}
      <Modal visible={isModalOpen} transparent animationType="slide">
        <View style={styles.modalOverlay}>
          <View style={styles.modalContent}>

            {/* Modal Header */}
            <View style={styles.modalHeader}>
              <View>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                  <MaterialIcons name="emoji-events" size={20} color={theme.primary} />
                  <Text style={styles.modalTitle}>
                    {editingTermId ? 'Update Term Configuration' : 'Global Term Builder'}
                  </Text>
                </View>
                <Text style={{ fontSize: 11, color: theme.onSurfaceVariant, marginTop: 4 }}>
                  Define terminal structure for faculty routing.
                </Text>
              </View>
              <TouchableOpacity style={styles.closeBtn} onPress={() => setIsModalOpen(false)}>
                <Feather name="x" size={20} color={theme.onSurfaceVariant} />
              </TouchableOpacity>
            </View>

            <ScrollView contentContainerStyle={{ padding: 24, paddingBottom: 40 }} showsVerticalScrollIndicator={false}>

              {/* Step 1: Term Name */}
              <View style={styles.stepSection}>
                <View style={styles.stepHeader}>
                  <View style={styles.stepNum}><Text style={styles.stepNumText}>1</Text></View>
                  <Text style={styles.stepTitle}>Term Identifier</Text>
                </View>
                <View style={{ paddingLeft: 36 }}>
                  <Text style={styles.formLabel}>TERM NAME</Text>
                  
                  {/* Dropdown Trigger */}
                  <TouchableOpacity
                    style={styles.classDropdownTrigger}
                    onPress={() => setIsTermPickerOpen(!isTermPickerOpen)}
                  >
                    <Text style={termName ? styles.classDropdownActiveText : styles.classDropdownPlaceholder}>
                      {termName || 'Select an available term...'}
                    </Text>
                    <MaterialIcons name={isTermPickerOpen ? 'expand-less' : 'expand-more'} size={20} color={theme.onSurfaceVariant} />
                  </TouchableOpacity>

                  {/* Inline Term Picker */}
                  {isTermPickerOpen && (
                    <View style={styles.classPickerBox}>
                      <ScrollView style={{ maxHeight: 200 }} nestedScrollEnabled>
                        {(() => {
                          const availableGlobalTerms = globalTerms.filter(gt => !terms.some(t => t.term_name === gt.term_name));
                          
                          if (availableGlobalTerms.length === 0 && !editingTermId) {
                            return <Text style={{ textAlign: 'center', padding: 20, color: theme.error, fontSize: 13 }}>No new terms available from Principal.</Text>;
                          }
                          
                          return (
                            <>
                              {editingTermId && (
                                <TouchableOpacity style={styles.classOption} onPress={() => { setTermName(termName); setIsTermPickerOpen(false); }}>
                                  <View style={[styles.checkbox, styles.checkboxSelected]}>
                                    <MaterialIcons name="check" size={14} color="#000" />
                                  </View>
                                  <Text style={styles.classOptionText}>{termName}</Text>
                                </TouchableOpacity>
                              )}
                              {availableGlobalTerms.map(gt => {
                                const isSelected = termName === gt.term_name;
                                return (
                                  <TouchableOpacity key={gt.id} style={styles.classOption} onPress={() => { setTermName(gt.term_name); setIsTermPickerOpen(false); }}>
                                    <View style={[styles.checkbox, isSelected && styles.checkboxSelected]}>
                                      {isSelected && <MaterialIcons name="check" size={14} color="#000" />}
                                    </View>
                                    <Text style={styles.classOptionText}>{gt.term_name}</Text>
                                  </TouchableOpacity>
                                );
                              })}
                            </>
                          );
                        })()}
                      </ScrollView>
                    </View>
                  )}
                </View>
              </View>

              {/* Step 2: Class Selection */}
              <View style={styles.stepSection}>
                <View style={styles.stepHeader}>
                  <View style={styles.stepNum}><Text style={styles.stepNumText}>2</Text></View>
                  <Text style={styles.stepTitle}>Class Routing Allocation</Text>
                </View>
                <View style={{ paddingLeft: 36 }}>
                  <Text style={styles.formLabel}>APPLICABLE CLASSES</Text>

                  {/* Dropdown Trigger */}
                  <TouchableOpacity
                    style={styles.classDropdownTrigger}
                    onPress={() => setIsClassPickerOpen(!isClassPickerOpen)}
                  >
                    <Text style={selectedClasses.length > 0 ? styles.classDropdownActiveText : styles.classDropdownPlaceholder}>
                      {selectedClasses.length === 0 ? 'Select target classes...' : `${selectedClasses.length} Classes Selected`}
                    </Text>
                    <MaterialIcons name={isClassPickerOpen ? 'expand-less' : 'expand-more'} size={20} color={theme.onSurfaceVariant} />
                  </TouchableOpacity>

                  {/* Inline Class Picker */}
                  {isClassPickerOpen && (
                    <View style={styles.classPickerBox}>
                      <TextInput
                        style={styles.classSearchInput}
                        placeholder="Search class by name..."
                        placeholderTextColor="#555"
                        value={classSearchQuery}
                        onChangeText={setClassSearchQuery}
                      />
                      <View style={styles.classPickerActions}>
                        <TouchableOpacity onPress={selectAllClasses}>
                          <Text style={{ fontSize: 11, fontWeight: 'bold', color: theme.primary, letterSpacing: 1 }}>SELECT ALL</Text>
                        </TouchableOpacity>
                        <TouchableOpacity onPress={deselectAllClasses}>
                          <Text style={{ fontSize: 11, fontWeight: 'bold', color: theme.onSurfaceVariant, letterSpacing: 1 }}>CLEAR</Text>
                        </TouchableOpacity>
                      </View>
                      <ScrollView style={{ maxHeight: 200 }} nestedScrollEnabled>
                        {filteredClasses.length === 0 ? (
                          <Text style={{ textAlign: 'center', padding: 20, color: '#555', fontSize: 13 }}>No classes match search.</Text>
                        ) : (
                          filteredClasses.map(cls => {
                            const isSelected = selectedClasses.includes(cls.id);
                            return (
                              <TouchableOpacity key={cls.id} style={styles.classOption} onPress={() => toggleClassSelection(cls.id)}>
                                <View style={[styles.checkbox, isSelected && styles.checkboxSelected]}>
                                  {isSelected && <MaterialIcons name="check" size={14} color="#000" />}
                                </View>
                                <Text style={styles.classOptionText}>{cls.class_name}</Text>
                              </TouchableOpacity>
                            );
                          })
                        )}
                      </ScrollView>
                    </View>
                  )}

                  {/* Selected Pills */}
                  {selectedClasses.length > 0 && !isClassPickerOpen && (
                    <View style={styles.pillsWrap}>
                      {selectedClasses.map(id => {
                        const c = classes.find(x => x.id === id);
                        if (!c) return null;
                        return (
                          <View key={id} style={styles.classPill}>
                            <Text style={styles.classPillText}>{c.class_name}</Text>
                            <TouchableOpacity onPress={() => toggleClassSelection(id)}>
                              <Feather name="x" size={12} color={theme.primary} />
                            </TouchableOpacity>
                          </View>
                        );
                      })}
                    </View>
                  )}
                </View>
              </View>

              {/* Step 3: Subject Exemption */}
              {selectedClasses.length > 0 && (
                <View style={styles.stepSection}>
                  <View style={styles.stepHeader}>
                    <View style={styles.stepNum}><Text style={styles.stepNumText}>3</Text></View>
                    <Text style={styles.stepTitle}>Subject Entry Requirements</Text>
                  </View>
                  <View style={{ paddingLeft: 36 }}>
                    <Text style={{ fontSize: 10, color: theme.onSurfaceVariant, letterSpacing: 1, marginBottom: 16, lineHeight: 16 }}>
                      Toggle off subjects that do not require academic entries (e.g., PET, Arts).
                    </Text>
                    <View style={styles.pillsWrap}>
                      {Array.from(new Set(classSubjects.filter(cs => selectedClasses.includes(cs.class_id) && cs.subject_name).map(cs => cs.subject_name.trim()))).map(subjectName => {
                        const isExempt = exemptSubjects.includes(subjectName);
                        return (
                          <TouchableOpacity 
                            key={subjectName} 
                            style={[styles.subjectTogglePill, isExempt && styles.subjectTogglePillOff]}
                            onPress={() => setExemptSubjects(prev => isExempt ? prev.filter(s => s !== subjectName) : [...prev, subjectName])}
                          >
                            <MaterialIcons name={isExempt ? 'do-not-disturb-alt' : 'check-circle'} size={14} color={isExempt ? theme.error : theme.primary} />
                            <Text style={[styles.subjectToggleText, isExempt && { color: theme.onSurfaceVariant }]}>{subjectName}</Text>
                          </TouchableOpacity>
                        );
                      })}
                    </View>
                  </View>
                </View>
              )}

              {/* Step 4: Dynamic Fields */}
              <View style={styles.stepSection}>
                <View style={styles.stepHeader}>
                  <View style={styles.stepNum}><Text style={styles.stepNumText}>4</Text></View>
                  <Text style={styles.stepTitle}>Evaluation Metrics</Text>
                </View>
                <View style={{ paddingLeft: 36 }}>
                  <Text style={{ fontSize: 10, color: theme.onSurfaceVariant, letterSpacing: 1, marginBottom: 16, lineHeight: 16 }}>
                    Define the distinct columns faculty will use to upload assessments (e.g. Unit Test, Project, Final Exam).
                  </Text>

                  {dynamicFields.map((field, index) => (
                    <View key={field.id} style={styles.fieldBuilder}>
                      <View style={{ flex: 1 }}>
                        <Text style={styles.formLabel}>FIELD IDENTIFIER NAME</Text>
                        <TextInput
                          style={styles.formInput}
                          placeholder="e.g. Class Test 1"
                          placeholderTextColor="#444"
                          value={field.name}
                          onChangeText={(val) => handleFieldChange(field.id, val)}
                        />
                      </View>
                      <TouchableOpacity
                        style={[styles.removeFieldBtn, dynamicFields.length === 1 && { opacity: 0.3 }]}
                        onPress={() => handleRemoveField(field.id)}
                        disabled={dynamicFields.length === 1}
                      >
                        <Feather name="trash-2" size={16} color={theme.error} />
                      </TouchableOpacity>
                    </View>
                  ))}

                  <TouchableOpacity style={styles.addFieldBtn} onPress={handleAddField}>
                    <MaterialIcons name="add" size={18} color={theme.primary} />
                    <Text style={styles.addFieldBtnText}>Append Evaluation Field</Text>
                  </TouchableOpacity>
                </View>
              </View>

              {/* Footer Actions */}
              <View style={styles.modalFooter}>
                <TouchableOpacity style={styles.cancelBtn} onPress={() => setIsModalOpen(false)}>
                  <Text style={styles.cancelBtnText}>Abort</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={[styles.submitBtn, isSubmitting && { opacity: 0.5 }]}
                  onPress={handleSubmit}
                  disabled={isSubmitting}
                >
                  {isSubmitting ? (
                    <ActivityIndicator size="small" color="#000" />
                  ) : (
                    <Text style={styles.submitBtnText}>
                      {editingTermId ? 'Update Deployment' : 'Execute Deployment'}
                    </Text>
                  )}
                </TouchableOpacity>
              </View>

            </ScrollView>
          </View>
        </View>
      </Modal>

    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: theme.background },
  scrollContent: { padding: 20 },

  // Header
  headerSection: { marginBottom: 28 },
  pageTitle: { fontSize: 32, fontWeight: 'bold', color: theme.onSurface, lineHeight: 40, marginBottom: 8 },
  pageSubtitle: { fontSize: 14, color: theme.onSurfaceVariant, lineHeight: 20 },
  createBtn: {
    flexDirection: 'row', alignItems: 'center', gap: 8,
    backgroundColor: theme.primary, paddingVertical: 14, paddingHorizontal: 24,
    borderRadius: 30, alignSelf: 'flex-start', marginTop: 20,
    shadowColor: theme.primary, shadowOffset: { width: 0, height: 0 }, shadowOpacity: 0.3, shadowRadius: 16
  },
  createBtnText: { color: '#000', fontSize: 15, fontWeight: 'bold' },

  // Empty State
  emptyState: {
    alignItems: 'center', justifyContent: 'center', paddingVertical: 80,
    backgroundColor: 'rgba(255,255,255,0.02)', borderRadius: 20,
    borderWidth: 1, borderColor: 'rgba(255,255,255,0.05)', borderStyle: 'dashed'
  },
  emptyTitle: { fontSize: 18, fontWeight: '600', color: theme.onSurface, marginTop: 16, marginBottom: 8 },
  emptyText: { fontSize: 14, color: theme.onSurfaceVariant, textAlign: 'center', paddingHorizontal: 32, lineHeight: 22 },

  // Term Cards
  termsList: { gap: 20 },
  termCard: {
    backgroundColor: 'rgba(255,255,255,0.03)', borderRadius: 20, padding: 20,
    borderWidth: 1, borderColor: 'rgba(255,255,255,0.06)'
  },
  termHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 16 },
  termName: { fontSize: 18, fontWeight: 'bold', color: theme.onSurface, flex: 1, marginRight: 8 },
  termActions: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  activeBadge: {
    backgroundColor: 'rgba(16,185,129,0.08)', borderWidth: 1, borderColor: 'rgba(16,185,129,0.2)',
    paddingHorizontal: 8, paddingVertical: 3, borderRadius: 6
  },
  activeBadgeText: { fontSize: 9, fontWeight: '800', color: theme.primary, letterSpacing: 1.5 },
  editIconBtn: {
    width: 30, height: 30, borderRadius: 8,
    backgroundColor: 'rgba(255,255,255,0.04)', borderWidth: 1, borderColor: 'rgba(255,255,255,0.08)',
    justifyContent: 'center', alignItems: 'center'
  },

  // Term Meta
  termMeta: { marginBottom: 16 },
  termMetaLabel: { fontSize: 9, fontWeight: '700', color: theme.onSurfaceVariant, letterSpacing: 1.5, marginBottom: 4 },
  termMetaValue: { fontSize: 13, color: theme.onSurface, fontFamily: 'Courier' },

  // Fields Section
  fieldsSection: { borderTopWidth: 1, borderTopColor: 'rgba(255,255,255,0.06)', paddingTop: 16 },
  fieldsSectionTitle: { fontSize: 10, fontWeight: '700', color: theme.onSurfaceVariant, letterSpacing: 1.5, marginBottom: 12 },
  fieldRow: {
    flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center',
    backgroundColor: 'rgba(255,255,255,0.03)', borderWidth: 1, borderColor: 'rgba(255,255,255,0.05)',
    borderRadius: 10, padding: 12, marginBottom: 8
  },
  fieldName: { fontSize: 14, color: theme.onSurface, fontWeight: '500' },
  fieldCount: { fontSize: 11, fontFamily: 'Courier', fontWeight: '600' },

  // Publish Section
  publishSection: { borderTopWidth: 1, borderTopColor: 'rgba(255,255,255,0.06)', paddingTop: 16, marginTop: 8 },
  publishedBadge: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8,
    backgroundColor: 'rgba(16,185,129,0.05)', borderWidth: 1, borderColor: 'rgba(16,185,129,0.15)',
    paddingVertical: 12, borderRadius: 12
  },
  publishedText: { fontSize: 11, fontWeight: '800', color: theme.primary, letterSpacing: 1.5 },
  publishBtn: {
    backgroundColor: theme.indigo, paddingVertical: 12, borderRadius: 12,
    flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8,
    shadowColor: theme.indigo, shadowOffset: { width: 0, height: 0 }, shadowOpacity: 0.3, shadowRadius: 12
  },
  publishBtnDisabled: {
    backgroundColor: 'rgba(255,255,255,0.03)', borderWidth: 1, borderColor: 'rgba(255,255,255,0.06)',
    shadowOpacity: 0
  },
  publishBtnText: { fontSize: 12, fontWeight: '800', color: '#fff', letterSpacing: 1.5 },
  awaitingBadge: {
    backgroundColor: 'rgba(255,255,255,0.04)', borderWidth: 1, borderColor: 'rgba(255,255,255,0.08)',
    paddingHorizontal: 8, paddingVertical: 2, borderRadius: 6
  },
  awaitingText: { fontSize: 10, color: theme.onSurfaceVariant, fontFamily: 'Courier' },

  // Modal
  modalOverlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.85)', justifyContent: 'flex-end' },
  modalContent: {
    backgroundColor: '#0a0a0a', borderTopLeftRadius: 24, borderTopRightRadius: 24,
    maxHeight: '92%', borderWidth: 1, borderColor: 'rgba(255,255,255,0.06)', borderBottomWidth: 0
  },
  modalHeader: {
    flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start',
    paddingHorizontal: 24, paddingVertical: 20,
    borderBottomWidth: 1, borderBottomColor: 'rgba(255,255,255,0.06)',
    backgroundColor: 'rgba(16,185,129,0.03)', borderTopLeftRadius: 24, borderTopRightRadius: 24
  },
  modalTitle: { fontSize: 18, fontWeight: 'bold', color: theme.primary },
  closeBtn: {
    width: 36, height: 36, borderRadius: 18,
    backgroundColor: 'rgba(255,255,255,0.05)', justifyContent: 'center', alignItems: 'center'
  },

  // Steps
  stepSection: { marginBottom: 28 },
  stepHeader: { flexDirection: 'row', alignItems: 'center', gap: 12, borderBottomWidth: 1, borderBottomColor: 'rgba(255,255,255,0.06)', paddingBottom: 10, marginBottom: 16 },
  stepNum: {
    width: 24, height: 24, borderRadius: 12,
    backgroundColor: 'rgba(255,255,255,0.04)', borderWidth: 1, borderColor: 'rgba(255,255,255,0.1)',
    justifyContent: 'center', alignItems: 'center'
  },
  stepNumText: { fontSize: 12, fontWeight: 'bold', color: '#fff' },
  stepTitle: { fontSize: 13, fontWeight: '700', color: '#fff', letterSpacing: 1, textTransform: 'uppercase' },

  // Form
  formLabel: { fontSize: 10, fontWeight: '700', color: theme.onSurfaceVariant, letterSpacing: 1.5, marginBottom: 8 },
  formInput: {
    backgroundColor: 'rgba(255,255,255,0.04)', borderWidth: 1, borderColor: 'rgba(255,255,255,0.1)',
    borderRadius: 12, paddingHorizontal: 16, paddingVertical: 14, color: '#fff', fontSize: 15
  },

  // Class Dropdown
  classDropdownTrigger: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
    backgroundColor: 'rgba(255,255,255,0.04)', borderWidth: 1, borderColor: 'rgba(255,255,255,0.1)',
    borderRadius: 12, paddingHorizontal: 16, paddingVertical: 14
  },
  classDropdownPlaceholder: { color: '#555', fontSize: 15 },
  classDropdownActiveText: { color: theme.primary, fontSize: 15, fontWeight: '600' },
  classPickerBox: {
    marginTop: 8, backgroundColor: 'rgba(255,255,255,0.02)', borderWidth: 1, borderColor: 'rgba(255,255,255,0.08)',
    borderRadius: 12, overflow: 'hidden'
  },
  classSearchInput: {
    borderBottomWidth: 1, borderBottomColor: 'rgba(255,255,255,0.06)',
    paddingHorizontal: 14, paddingVertical: 12, color: '#fff', fontSize: 14
  },
  classPickerActions: {
    flexDirection: 'row', justifyContent: 'space-between', paddingHorizontal: 14, paddingVertical: 10,
    borderBottomWidth: 1, borderBottomColor: 'rgba(255,255,255,0.06)'
  },
  classOption: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 10, paddingHorizontal: 14 },
  checkbox: {
    width: 20, height: 20, borderRadius: 4, borderWidth: 1, borderColor: 'rgba(255,255,255,0.15)',
    backgroundColor: 'rgba(255,255,255,0.03)', justifyContent: 'center', alignItems: 'center'
  },
  checkboxSelected: { backgroundColor: theme.primary, borderColor: theme.primary },
  classOptionText: { fontSize: 15, color: theme.onSurface },

  // Pills
  pillsWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 12, padding: 12, backgroundColor: 'rgba(255,255,255,0.02)', borderRadius: 12, borderWidth: 1, borderColor: 'rgba(255,255,255,0.05)', borderStyle: 'dashed' },
  classPill: {
    flexDirection: 'row', alignItems: 'center', gap: 6,
    backgroundColor: 'rgba(16,185,129,0.08)', borderWidth: 1, borderColor: 'rgba(16,185,129,0.2)',
    paddingHorizontal: 10, paddingVertical: 5, borderRadius: 8
  },
  classPillText: { fontSize: 12, color: theme.primary, fontFamily: 'Courier', fontWeight: '600' },

  // Subject Toggles
  subjectTogglePill: {
    flexDirection: 'row', alignItems: 'center', gap: 6,
    backgroundColor: 'rgba(16,185,129,0.1)', borderWidth: 1, borderColor: 'rgba(16,185,129,0.3)',
    paddingHorizontal: 12, paddingVertical: 6, borderRadius: 16
  },
  subjectTogglePillOff: {
    backgroundColor: 'rgba(255,255,255,0.03)', borderColor: 'rgba(255,255,255,0.1)',
  },
  subjectToggleText: { fontSize: 12, fontWeight: '600', color: theme.primary },

  // Field Builder
  fieldBuilder: { flexDirection: 'row', alignItems: 'flex-end', gap: 12, marginBottom: 12, backgroundColor: 'rgba(255,255,255,0.02)', padding: 12, borderRadius: 12, borderWidth: 1, borderColor: 'rgba(255,255,255,0.05)' },
  removeFieldBtn: { paddingVertical: 14, paddingHorizontal: 12, borderRadius: 8 },
  addFieldBtn: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8,
    borderWidth: 1, borderColor: 'rgba(255,255,255,0.1)', borderStyle: 'dashed',
    backgroundColor: 'rgba(255,255,255,0.02)', paddingVertical: 14, borderRadius: 12, marginTop: 4
  },
  addFieldBtnText: { fontSize: 12, fontWeight: '800', color: theme.primary, letterSpacing: 1 },

  // Modal Footer
  modalFooter: { flexDirection: 'row', gap: 12, marginTop: 16, paddingTop: 20, borderTopWidth: 1, borderTopColor: 'rgba(255,255,255,0.06)' },
  cancelBtn: { flex: 1, paddingVertical: 14, alignItems: 'center', borderRadius: 12 },
  cancelBtnText: { color: theme.onSurfaceVariant, fontSize: 15, fontWeight: '600' },
  submitBtn: {
    flex: 2, backgroundColor: theme.primary, paddingVertical: 14, alignItems: 'center', borderRadius: 12,
    shadowColor: theme.primary, shadowOffset: { width: 0, height: 0 }, shadowOpacity: 0.3, shadowRadius: 12
  },
  submitBtnText: { color: '#000', fontSize: 14, fontWeight: 'bold' },
});
