import React, { useState, useEffect } from 'react';
import { 
  View, Text, StyleSheet, ScrollView, TouchableOpacity, 
  ActivityIndicator, Modal, TextInput, Alert, FlatList 
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Feather, MaterialIcons, FontAwesome5 } from '@expo/vector-icons';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { supabase } from '../../lib/supabase';
import CustomDatePicker from '../../components/CustomDatePicker';
import Animated, { FadeInUp, FadeIn } from 'react-native-reanimated';
import * as DocumentPicker from 'expo-document-picker';
import * as FileSystem from 'expo-file-system/legacy';
import * as Sharing from 'expo-sharing';
import * as XLSX from 'xlsx/dist/xlsx.mini.min.js';
import * as Print from 'expo-print';

const theme = {
  background: '#131313',
  primary: '#8b5cf6', // Premium Purple for Teacher
  primaryContainer: 'rgba(139, 92, 246, 0.1)',
  surface: '#1c1b1b',
  onSurface: '#e5e2e1',
  onSurfaceVariant: '#a1a1aa',
  error: '#fb7185', // Rose
  blue: '#38bdf8',
  amber: '#f59e0b',
  emerald: '#10b981',
  indigo: '#6366f1'
};

const getMaxDobDateStr = () => {
  const d = new Date();
  d.setFullYear(d.getFullYear() - 3); // Minimum age 3 years
  return d.toISOString().split('T')[0];
};

const cleanPasswordFromPhone = (phoneStr) => {
  if (!phoneStr) return "Smart@123";
  const numbersOnly = String(phoneStr).replace(/[^0-9]/g, '');
  if (numbersOnly.length > 10) return numbersOnly.slice(-10);
  return numbersOnly || "Smart@123";
};

// Generates PDF and shares it using expo-print
const generateAndShareCredentialsPDF = async (credentialsList, className) => {
  try {
    const tableRowsHtml = credentialsList.map((c, index) => `
      <tr>
        <td style="padding: 10px; border-bottom: 1px solid #e2e8f0;">${index + 1}</td>
        <td style="padding: 10px; border-bottom: 1px solid #e2e8f0; font-weight: bold;">${c.studentName}</td>
        <td style="padding: 10px; border-bottom: 1px solid #e2e8f0; font-style: italic;">
          ${c.studentUser}<br/><span style="color: #64748b;">Pass: ${c.studentPass}</span>
        </td>
        <td style="padding: 10px; border-bottom: 1px solid #e2e8f0;">${c.parentNames}</td>
        <td style="padding: 10px; border-bottom: 1px solid #e2e8f0; font-style: italic;">
          ${c.parentUser}<br/><span style="color: #64748b;">Pass: ${c.parentPass}</span>
        </td>
      </tr>
    `).join('');

    const html = `
      <html>
        <head>
          <meta name="viewport" content="width=device-width, initial-scale=1.0, maximum-scale=1.0, minimum-scale=1.0, user-scalable=no" />
          <style>
            body { font-family: 'Helvetica Neue', Helvetica, Arial, sans-serif; padding: 40px; color: #0f172a; }
            h1 { font-size: 28px; margin-bottom: 4px; color: #0f172a; }
            h3 { font-size: 14px; margin-top: 0; margin-bottom: 4px; color: #64748b; font-weight: normal; }
            hr { border: 0; border-top: 1px solid #e2e8f0; margin-bottom: 30px; margin-top: 10px; }
            table { width: 100%; border-collapse: collapse; font-size: 12px; }
            th { background-color: #059669; color: white; padding: 12px 10px; text-align: left; font-size: 13px; font-weight: bold; }
            tr:nth-child(even) { background-color: #f8fafc; }
          </style>
        </head>
        <body>
          <h1>SCHOOLO ECOSYSTEM</h1>
          <h3>Official Credentials Provisioning Log &mdash; Class ${className}</h3>
          <h3>Generated: ${new Date().toLocaleDateString()}</h3>
          <hr />
          <table>
            <thead>
              <tr>
                <th>#</th>
                <th>Student Profile</th>
                <th>Student Access</th>
                <th>Guardian Profile</th>
                <th>Family Hub</th>
              </tr>
            </thead>
            <tbody>
              ${tableRowsHtml}
            </tbody>
          </table>
        </body>
      </html>
    `;

    const { base64 } = await Print.printToFileAsync({ html, base64: true });
    let fileName = `Class_${className}_Credentials.pdf`;
    
    if (credentialsList.length === 1) {
      const cleanStudentName = credentialsList[0].studentName.replace(/[^a-zA-Z0-9]/g, '_');
      fileName = `${cleanStudentName}_Credentials.pdf`;
    }

    const newUri = `${FileSystem.documentDirectory}${fileName}`;
    await FileSystem.writeAsStringAsync(newUri, base64, { encoding: FileSystem.EncodingType.Base64 });

    if (await Sharing.isAvailableAsync()) {
      await Sharing.shareAsync(newUri);
    } else {
      Alert.alert('Error', 'Sharing is not available on this device');
    }
  } catch (error) {
    Alert.alert('Error generating PDF', error.message);
  }
};

export default function ClassRegistryScreen() {
  const insets = useSafeAreaInsets();
  
  const [currentUser, setCurrentUser] = useState(null);
  const [assignedClass, setAssignedClass] = useState(null);
  const [students, setStudents] = useState([]);
  const [isLoading, setIsLoading] = useState(true);

  // Bulk Selection State
  const [selectedIds, setSelectedIds] = useState([]);

  // Enrollment State
  const [isEnrollModalOpen, setIsEnrollModalOpen] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [newCredentials, setNewCredentials] = useState(null);
  const [form, setForm] = useState({
    full_name: '', admission_number: '', roll_number: '', dob: '', gender: 'Male', address: '',
    father_name: '', mother_name: '', primary_contact: '', alternate_contact: ''
  });

  // Edit State
  const [isEditModalOpen, setIsEditModalOpen] = useState(false);
  const [editingStudentId, setEditingStudentId] = useState(null);

  // Bulk Enrollment State
  const [isBulkModalOpen, setIsBulkModalOpen] = useState(false);
  const [bulkData, setBulkData] = useState([]);
  const [isBulkSubmitting, setIsBulkSubmitting] = useState(false);

  // Tracker State
  const [selectedTrackerStudent, setSelectedTrackerStudent] = useState(null);
  const [trackerRemarks, setTrackerRemarks] = useState([]);
  const [isRemarkLoading, setIsRemarkLoading] = useState(false);
  const [isRemarkSubmitting, setIsRemarkSubmitting] = useState(false);
  const [remarkForm, setRemarkForm] = useState({ category: 'Behavior', sentiment: 'Neutral', remark_text: '' });

  useEffect(() => {
    const init = async () => {
      const stored = await AsyncStorage.getItem('currentUser');
      if (stored) setCurrentUser(JSON.parse(stored));
    };
    init();
  }, []);

  useEffect(() => { 
    if (currentUser?.id) fetchClassData(); 
  }, [currentUser]);

  const fetchClassData = async () => {
    setIsLoading(true);
    const { data: classData } = await supabase.from('classes').select('*').eq('class_teacher_id', currentUser.id).maybeSingle();
    if (classData) {
      setAssignedClass(classData);
      const { data: studentData } = await supabase.from('students').select('*, parents(*)').eq('class_id', classData.id).order('roll_number', { ascending: true });
      if (studentData) setStudents(studentData);
    }
    setIsLoading(false);
  };

  const toggleSelection = (id) => setSelectedIds(prev => prev.includes(id) ? prev.filter(x => x !== id) : [...prev, id]);
  const toggleAll = () => setSelectedIds(selectedIds.length === students.length ? [] : students.map(s => s.id));

  const handleDelete = async (idsToDelete) => {
    const confirmStr = idsToDelete.length > 1 ? `these ${idsToDelete.length} students` : `this student`;
    Alert.alert(
      "Confirm Deletion",
      `WARNING: Are you sure you want to permanently delete ${confirmStr} and their associated family data?`,
      [
        { text: "Cancel", style: "cancel" },
        { text: "Delete", style: "destructive", onPress: async () => {
            await supabase.from('parents').delete().in('student_id', idsToDelete);
            const { error } = await supabase.from('students').delete().in('id', idsToDelete);
            if (error) {
              Alert.alert("Deletion failed", error.message);
            } else {
              setStudents(prev => prev.filter(s => !idsToDelete.includes(s.id)));
              setSelectedIds([]);
            }
        }}
      ]
    );
  };

  const openEditModal = (student) => {
    setEditingStudentId(student.id);
    const parent = student.parents?.[0] || {};
    setForm({
      full_name: student.full_name,
      admission_number: student.admission_number,
      roll_number: String(student.roll_number || ''),
      dob: student.dob || '',
      gender: student.gender || 'Male',
      address: student.address || '',
      father_name: parent.father_name || '',
      mother_name: parent.mother_name || '',
      primary_contact: parent.contact_number || '',
    });
    setIsEditModalOpen(true);
  };

  const handleEditSubmit = async () => {
    setIsSubmitting(true);
    const { error: studentError } = await supabase.from('students').update({
      full_name: form.full_name, admission_number: form.admission_number,
      roll_number: parseInt(form.roll_number), dob: form.dob, gender: form.gender, address: form.address
    }).eq('id', editingStudentId);

    if (studentError) { Alert.alert("Error", studentError.message); setIsSubmitting(false); return; }

    const combinedParentNames = (form.father_name && form.mother_name) ? `${form.father_name} & ${form.mother_name}` : (form.father_name || form.mother_name);

    await supabase.from('parents').update({
      father_name: form.father_name, mother_name: form.mother_name,
      parent_names: combinedParentNames, contact_number: form.primary_contact
    }).eq('student_id', editingStudentId);

    fetchClassData();
    setIsEditModalOpen(false);
    setIsSubmitting(false);
  };

  const handleEnrollment = async () => {
    setIsSubmitting(true);

    let finalFatherName = form.father_name;
    let finalMotherName = form.mother_name;
    let finalParentPassword = cleanPasswordFromPhone(form.primary_contact);

    const parentBase = finalFatherName.split(' ')[0].toLowerCase().replace(/[^a-z0-9]/g, '');
    let finalParentUsername = `p.${parentBase}${form.admission_number.slice(-3)}@schoolo.com`;
    const studentUsername = `${form.admission_number.toLowerCase().replace(/[^a-z0-9]/g, '')}@schoolo.com`;
    const studentPassword = finalParentPassword;

    const { data: existingParents } = await supabase.from('parents').select('*, students(full_name)').eq('contact_number', form.primary_contact).limit(1);

    if (existingParents && existingParents.length > 0) {
      const existing = existingParents[0];
      Alert.alert(
        "SIBLING DETECTED!",
        `The phone number ${form.primary_contact} is registered to ${existing.students?.full_name || 'another student'}. Linking this new student to the existing family account.`,
        [
          { text: "Cancel", style: "cancel", onPress: () => setIsSubmitting(false) },
          { text: "Link & Continue", onPress: async () => {
              finalFatherName = existing.father_name; finalMotherName = existing.mother_name;
              finalParentUsername = existing.username; finalParentPassword = existing.access_password;
              await performEnrollmentInsert(finalFatherName, finalMotherName, finalParentUsername, finalParentPassword, studentUsername, studentPassword);
          }}
        ]
      );
    } else {
      await performEnrollmentInsert(finalFatherName, finalMotherName, finalParentUsername, finalParentPassword, studentUsername, studentPassword);
    }
  };

  const performEnrollmentInsert = async (finalFatherName, finalMotherName, finalParentUsername, finalParentPassword, studentUsername, studentPassword) => {
    const { data: studentData, error: studentError } = await supabase.from('students').insert([{
      school_id: currentUser.school_id, class_id: assignedClass.id, full_name: form.full_name,
      admission_number: form.admission_number, roll_number: parseInt(form.roll_number), dob: form.dob,
      gender: form.gender, address: form.address, username: studentUsername, access_password: studentPassword
    }]).select();

    if (studentError) { Alert.alert(`Failed`, studentError.message); setIsSubmitting(false); return; }

    const newStudentId = studentData[0].id;
    const combinedParentNames = `${finalFatherName} & ${finalMotherName}`;

    const { data: parentData, error: parentError } = await supabase.from('parents').insert([{
      school_id: currentUser.school_id, student_id: newStudentId, father_name: finalFatherName,
      mother_name: finalMotherName, parent_names: combinedParentNames, contact_number: form.primary_contact,
      username: finalParentUsername, access_password: finalParentPassword
    }]).select();

    if (parentError) {
      await supabase.from('students').delete().eq('id', newStudentId);
      Alert.alert(`Parent Link Failed`, parentError.message); setIsSubmitting(false); return;
    }

    const updatedStudents = [...students, { ...studentData[0], parents: [parentData[0]] }].sort((a, b) => a.roll_number - b.roll_number);
    setStudents(updatedStudents);
    setNewCredentials({
      studentName: form.full_name, studentUser: studentUsername, studentPass: studentPassword,
      parentNames: combinedParentNames, parentUser: finalParentUsername, parentPass: finalParentPassword
    });
    setIsEnrollModalOpen(false);
    setForm({ full_name: '', admission_number: '', roll_number: '', dob: '', gender: 'Male', address: '', father_name: '', mother_name: '', primary_contact: '', alternate_contact: '' });
    setIsSubmitting(false);
  };

  const pickAndParseExcel = async () => {
    try {
      const res = await DocumentPicker.getDocumentAsync({
        type: ['application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', 'application/vnd.ms-excel', 'text/csv', '*/*'],
        copyToCacheDirectory: true
      });

      if (!res.canceled && res.assets && res.assets.length > 0) {
        const fileUri = res.assets[0].uri;
        const bstr = await FileSystem.readAsStringAsync(fileUri, { encoding: FileSystem.EncodingType.Base64 });
        const wb = XLSX.read(bstr, { type: 'base64' });
        const data = XLSX.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]], { raw: false, defval: "" });
        setBulkData(data);
        setIsBulkModalOpen(true);
      }
    } catch (err) {
      Alert.alert('File Error', 'Could not read the excel file.');
    }
  };

  const handleBulkSubmit = async () => {
    setIsBulkSubmitting(true);
    let newStudentsList = [];
    let generatedCredentials = [];
    let errorMessages = [];

    for (let i = 0; i < bulkData.length; i++) {
      const row = bulkData[i];
      try {
        const normalizedRow = {};
        Object.keys(row).forEach(k => { normalizedRow[k.toLowerCase().replace(/[^a-z0-9]/g, '')] = row[k]; });

        const getVal = (keys) => {
          const normalizedKeys = keys.map(k => k.toLowerCase().replace(/[^a-z0-9]/g, ''));
          const foundKey = Object.keys(normalizedRow).find(k => normalizedKeys.includes(k));
          return foundKey ? normalizedRow[foundKey] : '';
        };

        const fullName = String(getVal(['full name', 'student name', 'name'])).trim();
        const admissionNo = String(getVal(['admission no', 'admission number', 'adm no'])).trim();
        const rollNo = parseInt(getVal(['roll no', 'roll number', 'roll']));
        const dob = String(getVal(['dob', 'date of birth'])).trim();
        const gender = String(getVal(['gender', 'sex'])).trim() || 'Male';
        const address = String(getVal(['address', 'residential address'])).trim();
        const primaryContact = String(getVal(['primary contact', 'contact', 'phone'])).trim();

        if (!fullName || !admissionNo) {
          errorMessages.push(`Row ${i + 1}: Missing required Profile Name or Admission Number.`);
          continue;
        }

        let finalFatherName = String(getVal(['father name', "father's name", 'father'])).trim();
        let finalMotherName = String(getVal(['mother name', "mother's name", 'mother'])).trim();
        let finalParentPassword = cleanPasswordFromPhone(primaryContact);
        const parentBase = finalFatherName ? finalFatherName.split(' ')[0].toLowerCase().replace(/[^a-z0-9]/g, '') : 'parent';
        let finalParentUsername = `p.${parentBase}${admissionNo.slice(-3)}@schoolo.com`;

        const studentUsername = `${admissionNo.toLowerCase().replace(/[^a-z0-9]/g, '')}@schoolo.com`;
        const studentPassword = finalParentPassword;

        const { data: existingParents } = await supabase.from('parents').select('*').eq('contact_number', primaryContact).limit(1);
        if (existingParents && existingParents.length > 0) {
          const existing = existingParents[0];
          finalFatherName = existing.father_name; finalMotherName = existing.mother_name;
          finalParentUsername = existing.username; finalParentPassword = existing.access_password;
        }

        let formattedDob = null;
        if (dob) {
          const parts = dob.split(/[/-]/);
          if (parts.length === 3) {
            if (parts[2].length === 4) formattedDob = `${parts[2]}-${parts[1].padStart(2, '0')}-${parts[0].padStart(2, '0')}`;
            else if (parts[0].length === 4) formattedDob = `${parts[0]}-${parts[1].padStart(2, '0')}-${parts[2].padStart(2, '0')}`;
            else formattedDob = dob;
          } else formattedDob = dob;
        }

        const { data: studentData, error: studentError } = await supabase.from('students').insert([{
          school_id: currentUser.school_id, class_id: assignedClass.id, full_name: fullName,
          admission_number: admissionNo, roll_number: isNaN(rollNo) ? null : rollNo, dob: formattedDob || null,
          gender: gender, address: address, username: studentUsername, access_password: studentPassword
        }]).select();

        if (studentError) {
          let friendlyError = studentError.message;
          if (friendlyError.includes('duplicate key value') && friendlyError.includes('admission_number')) {
            friendlyError = `Admission Number '${admissionNo}' already exists in the system.`;
          }
          errorMessages.push(`Row ${i + 1} (${fullName}): ${friendlyError}`);
          continue;
        }

        const newStudentId = studentData[0].id;
        const combinedParentNames = (finalFatherName && finalMotherName) ? `${finalFatherName} & ${finalMotherName}` : (finalFatherName || finalMotherName || 'Guardian');

        const { data: parentData, error: pError } = await supabase.from('parents').insert([{
          school_id: currentUser.school_id, student_id: newStudentId, father_name: finalFatherName,
          mother_name: finalMotherName, parent_names: combinedParentNames, contact_number: primaryContact,
          username: finalParentUsername, access_password: finalParentPassword
        }]).select();

        if (pError) {
          await supabase.from('students').delete().eq('id', newStudentId);
          errorMessages.push(`Row ${i + 1}: Database Parent Link Rejected.`);
          continue;
        }

        newStudentsList.push({ ...studentData[0], parents: parentData ? [parentData[0]] : [] });
        generatedCredentials.push({
          studentName: fullName, studentUser: studentUsername, studentPass: studentPassword,
          parentNames: combinedParentNames, parentUser: finalParentUsername, parentPass: finalParentPassword
        });

      } catch (err) { errorMessages.push(`Row ${i + 1}: Unhandled Parsing Exception.`); }
    }

    if (errorMessages.length > 0) {
      Alert.alert(`Upload Complete`, `${errorMessages.length} errors occurred:\n\n${errorMessages.slice(0, 8).join('\n')}${errorMessages.length > 8 ? '\n...and more.' : ''}`);
    } else {
      Alert.alert("Upload Complete", "100% of rows successfully ingested.");
    }

    if (newStudentsList.length > 0) {
      setStudents(prev => [...prev, ...newStudentsList].sort((a, b) => a.roll_number - b.roll_number));
      generateAndShareCredentialsPDF(generatedCredentials, assignedClass.class_name);
    }

    setIsBulkModalOpen(false);
    setBulkData([]);
    setIsBulkSubmitting(false);
  };

  const openTracker = async (student) => {
    setSelectedTrackerStudent(student);
    setIsRemarkLoading(true);
    const { data } = await supabase.from('student_remarks').select('*, teachers(full_name)').eq('student_id', student.id).order('created_at', { ascending: false });
    if (data) setTrackerRemarks(data);
    setIsRemarkLoading(false);
  };

  const handleAddRemark = async () => {
    if (!remarkForm.remark_text.trim()) return;
    setIsRemarkSubmitting(true);
    const { data, error } = await supabase.from('student_remarks').insert([{
      school_id: currentUser.school_id, student_id: selectedTrackerStudent.id, teacher_id: currentUser.id,
      category: remarkForm.category, sentiment: remarkForm.sentiment, remark_text: remarkForm.remark_text
    }]).select('*, teachers(full_name)');

    if (!error) {
      setTrackerRemarks([data[0], ...trackerRemarks]);
      setRemarkForm({ category: 'Behavior', sentiment: 'Neutral', remark_text: '' });
    }
    setIsRemarkSubmitting(false);
  };

  if (isLoading) {
    return (
      <View style={[styles.container, { justifyContent: 'center', alignItems: 'center' }]}>
        <ActivityIndicator size="large" color={theme.primary} />
        <Text style={{color: theme.onSurfaceVariant, marginTop: 12}}>Syncing class registry...</Text>
      </View>
    );
  }

  if (!assignedClass) {
    return (
      <View style={[styles.container, { justifyContent: 'center', alignItems: 'center' }]}>
        <Text style={{color: theme.onSurfaceVariant}}>You are not currently assigned as a Class Teacher.</Text>
      </View>
    );
  }

  const renderStudentItem = ({ item, index }) => {
    const isSelected = selectedIds.includes(item.id);
    return (
      <Animated.View entering={FadeInUp.delay(index * 30)} style={[styles.studentCard, isSelected && { borderColor: theme.indigo, backgroundColor: 'rgba(99, 102, 241, 0.05)' }]}>
        <View style={styles.studentCardInner}>
          <TouchableOpacity onPress={() => toggleSelection(item.id)} style={styles.checkboxArea}>
            <View style={[styles.checkbox, isSelected && styles.checkboxSelected]}>
              {isSelected && <Feather name="check" size={14} color="#fff" />}
            </View>
          </TouchableOpacity>
          <TouchableOpacity style={{ flex: 1, flexDirection: 'row', alignItems: 'center' }} onPress={() => openTracker(item)}>
            <View style={styles.studentAvatar}>
              <Text style={styles.studentAvatarText}>{item.full_name.charAt(0)}</Text>
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.studentName}>{item.full_name}</Text>
              <Text style={styles.studentMeta}>Roll: {item.roll_number} | ADM: {item.admission_number}</Text>
              <Text style={styles.studentParentMeta}>{item.parents[0]?.father_name || 'Guardian'} • {item.parents[0]?.contact_number}</Text>
            </View>
          </TouchableOpacity>
          <TouchableOpacity onPress={() => openEditModal(item)} style={styles.actionBtn}>
            <Feather name="edit-2" size={16} color={theme.blue} />
          </TouchableOpacity>
        </View>
      </Animated.View>
    );
  };

  return (
    <View style={styles.container}>
      <ScrollView 
        contentContainerStyle={[styles.scrollContent, { paddingTop: Math.max(insets.top, 16) + 70 }]}
        showsVerticalScrollIndicator={false}
      >
        <Animated.View entering={FadeIn.delay(100)} style={styles.headerBlock}>
          <Text style={styles.pageTitle}>Class {assignedClass.class_name} Registry</Text>
          <Text style={styles.pageSubtitle}>Manage student enrollments and linked family portals.</Text>
          
          <View style={styles.actionRow}>
            {selectedIds.length > 0 && (
              <TouchableOpacity style={styles.deleteBtn} onPress={() => handleDelete(selectedIds)}>
                <Feather name="trash-2" size={16} color={theme.error} />
                <Text style={styles.deleteBtnText}>Delete ({selectedIds.length})</Text>
              </TouchableOpacity>
            )}
            
            <View style={{ flexDirection: 'row', gap: 8, flex: 1, justifyContent: 'flex-end' }}>
              <TouchableOpacity style={styles.secondaryBtn} onPress={pickAndParseExcel}>
                <Feather name="upload" size={16} color="#fff" />
                <Text style={styles.secondaryBtnText}>Import</Text>
              </TouchableOpacity>
              <TouchableOpacity style={styles.primaryBtn} onPress={() => {
                setIsEditModalOpen(false);
                setForm({ full_name: '', admission_number: '', roll_number: '', dob: '', gender: 'Male', address: '', father_name: '', mother_name: '', primary_contact: '', alternate_contact: '' });
                setIsEnrollModalOpen(true);
              }}>
                <Feather name="plus" size={16} color="#000" />
                <Text style={styles.primaryBtnText}>Enroll</Text>
              </TouchableOpacity>
            </View>
          </View>
          
          {students.length > 0 && (
            <TouchableOpacity onPress={toggleAll} style={styles.selectAllBtn}>
              <View style={[styles.checkbox, selectedIds.length === students.length && styles.checkboxSelected]}>
                {selectedIds.length === students.length && <Feather name="check" size={14} color="#fff" />}
              </View>
              <Text style={{ color: theme.onSurfaceVariant, fontSize: 13 }}>Select All Students</Text>
            </TouchableOpacity>
          )}
        </Animated.View>

        <FlatList
          data={students}
          keyExtractor={item => item.id}
          renderItem={renderStudentItem}
          scrollEnabled={false}
          ListEmptyComponent={<Text style={styles.emptyText}>No students enrolled in this class yet.</Text>}
        />
        
        <View style={{ height: 120 }} />
      </ScrollView>

      {/* Enrollment & Edit Modal */}
      <Modal visible={isEnrollModalOpen || isEditModalOpen} animationType="slide" presentationStyle="formSheet">
        <View style={styles.modalContainer}>
          <View style={styles.modalHeader}>
            <Text style={styles.modalTitle}>{isEditModalOpen ? 'Modify Profile' : 'Unified Enrollment'}</Text>
            <TouchableOpacity onPress={() => { setIsEnrollModalOpen(false); setIsEditModalOpen(false); }} style={styles.closeBtn}>
              <Feather name="x" size={20} color={theme.onSurfaceVariant} />
            </TouchableOpacity>
          </View>
          <ScrollView contentContainerStyle={styles.modalScroll}>
            <Text style={styles.sectionHeader}>STUDENT IDENTITY</Text>
            <TextInput style={styles.input} placeholder="Student Full Name" placeholderTextColor="#666" value={form.full_name} onChangeText={t => setForm({...form, full_name: t})} />
            
            <View style={{ flexDirection: 'row', gap: 12 }}>
              <TextInput style={[styles.input, {flex: 1}]} placeholder="Admission No." placeholderTextColor="#666" editable={!isEditModalOpen} value={form.admission_number} onChangeText={t => setForm({...form, admission_number: t})} />
              <TextInput style={[styles.input, {flex: 1}]} placeholder="Roll No." placeholderTextColor="#666" keyboardType="numeric" value={form.roll_number} onChangeText={t => setForm({...form, roll_number: t})} />
            </View>
            
            <CustomDatePicker 
               style={{ marginBottom: 12 }}
               value={form.dob} 
               onChange={t => setForm({...form, dob: t})} 
               placeholder="Date of Birth" 
            />
            
            <Text style={styles.sectionHeader}>FAMILY DETAILS</Text>
            <TextInput style={styles.input} placeholder="Father's Name" placeholderTextColor="#666" value={form.father_name} onChangeText={t => setForm({...form, father_name: t})} />
            <TextInput style={styles.input} placeholder="Mother's Name" placeholderTextColor="#666" value={form.mother_name} onChangeText={t => setForm({...form, mother_name: t})} />
            <TextInput style={styles.input} placeholder="Primary Contact" placeholderTextColor="#666" keyboardType="phone-pad" value={form.primary_contact} onChangeText={t => setForm({...form, primary_contact: t})} />
            <TextInput style={styles.input} placeholder="Residential Address" placeholderTextColor="#666" value={form.address} onChangeText={t => setForm({...form, address: t})} />
            
            <TouchableOpacity 
              style={[styles.submitActionBtn, isSubmitting && { opacity: 0.5 }]} 
              disabled={isSubmitting} 
              onPress={isEditModalOpen ? handleEditSubmit : handleEnrollment}
            >
              <Text style={styles.submitActionBtnText}>{isSubmitting ? 'Syncing...' : isEditModalOpen ? 'Save Modifications' : 'Provision Accounts'}</Text>
            </TouchableOpacity>
            <View style={{ height: 100 }} />
          </ScrollView>
        </View>
      </Modal>

      {/* Bulk Excel Preview Modal */}
      <Modal visible={isBulkModalOpen} animationType="slide" presentationStyle="formSheet">
        <View style={styles.modalContainer}>
          <View style={styles.modalHeader}>
            <Text style={styles.modalTitle}>Bulk Import Preview</Text>
            <TouchableOpacity onPress={() => setIsBulkModalOpen(false)} style={styles.closeBtn}>
              <Feather name="x" size={20} color={theme.onSurfaceVariant} />
            </TouchableOpacity>
          </View>
          <View style={{ padding: 16 }}>
            <Text style={{ color: theme.onSurfaceVariant, fontSize: 13 }}>Found {bulkData.length} valid rows.</Text>
            <TouchableOpacity 
              style={[styles.submitActionBtn, { marginTop: 16 }, isBulkSubmitting && { opacity: 0.5 }]} 
              disabled={isBulkSubmitting} 
              onPress={handleBulkSubmit}
            >
              <Text style={styles.submitActionBtnText}>{isBulkSubmitting ? 'Provisioning...' : 'Provision & Download PDF'}</Text>
            </TouchableOpacity>
          </View>
          <FlatList 
            data={bulkData.slice(0, 50)} 
            keyExtractor={(_, i) => String(i)}
            contentContainerStyle={{ padding: 16 }}
            renderItem={({ item, index }) => (
              <View style={styles.previewRow}>
                <Text style={{ color: '#fff', fontSize: 13, fontWeight: 'bold' }}>{item['Full Name'] || item['Student Name'] || item['name'] || `Row ${index+1}`}</Text>
                <Text style={{ color: theme.onSurfaceVariant, fontSize: 11 }}>{item['Admission No'] || item['admission_number'] || 'Missing Adm No'}</Text>
              </View>
            )}
          />
        </View>
      </Modal>

      {/* Credentials Share Modal */}
      <Modal visible={!!newCredentials} transparent animationType="fade">
        <View style={styles.overlay}>
          <View style={styles.alertCard}>
            <Text style={styles.alertTitle}>Ecosystem Provisioned</Text>
            <Text style={styles.alertText}>The student and family accounts are ready.</Text>
            <TouchableOpacity 
              style={[styles.primaryBtn, { width: '100%', justifyContent: 'center', marginVertical: 16 }]} 
              onPress={() => generateAndShareCredentialsPDF([newCredentials], assignedClass.class_name)}
            >
              <Feather name="share" size={16} color="#000" />
              <Text style={styles.primaryBtnText}>Share Access Slip</Text>
            </TouchableOpacity>
            <TouchableOpacity onPress={() => setNewCredentials(null)} style={{ alignItems: 'center', padding: 12 }}>
              <Text style={{ color: theme.onSurfaceVariant }}>Dismiss</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>

      {/* 360 Tracker Slide-out Modal */}
      <Modal visible={!!selectedTrackerStudent} animationType="slide" presentationStyle="formSheet">
        {selectedTrackerStudent && (
          <View style={styles.modalContainer}>
            <View style={styles.trackerHeader}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 16 }}>
                <View style={[styles.studentAvatar, { width: 50, height: 50, borderRadius: 25 }]}>
                  <Text style={[styles.studentAvatarText, { fontSize: 20 }]}>{selectedTrackerStudent.full_name.charAt(0)}</Text>
                </View>
                <View>
                  <Text style={{ fontSize: 18, color: '#fff', fontWeight: '500' }}>{selectedTrackerStudent.full_name}</Text>
                  <Text style={{ fontSize: 12, color: theme.onSurfaceVariant, fontFamily: 'Courier', marginTop: 2 }}>
                    Roll: {selectedTrackerStudent.roll_number} | ADM: {selectedTrackerStudent.admission_number}
                  </Text>
                </View>
              </View>
              <TouchableOpacity style={styles.closeBtn} onPress={() => setSelectedTrackerStudent(null)}>
                <Feather name="x" size={16} color={theme.onSurfaceVariant} />
              </TouchableOpacity>
            </View>

            <ScrollView style={{ flex: 1 }} contentContainerStyle={{ padding: 20 }}>
              <View style={styles.trackerForm}>
                <Text style={styles.sectionHeader}>LOG NEW OBSERVATION</Text>
                <TextInput style={styles.input} placeholder="Describe observation..." placeholderTextColor="#666" multiline value={remarkForm.remark_text} onChangeText={t => setRemarkForm({...remarkForm, remark_text: t})} />
                <TouchableOpacity 
                  style={[styles.submitActionBtn, { backgroundColor: theme.emerald }, isRemarkSubmitting && { opacity: 0.5 }]} 
                  disabled={isRemarkSubmitting} 
                  onPress={handleAddRemark}
                >
                  <Text style={[styles.submitActionBtnText, { color: '#000' }]}>Submit Observation</Text>
                </TouchableOpacity>
              </View>

              <Text style={[styles.sectionHeader, { marginTop: 24, marginBottom: 16 }]}>TIMELINE</Text>
              {isRemarkLoading ? <ActivityIndicator size="small" color={theme.emerald} /> : trackerRemarks.length === 0 ? <Text style={{ color: theme.onSurfaceVariant, textAlign: 'center' }}>No observations logged yet.</Text> : (
                <View style={styles.timeline}>
                  {trackerRemarks.map(remark => (
                    <View key={remark.id} style={styles.timelineItem}>
                      <View style={[styles.timelineDot, { backgroundColor: remark.sentiment === 'Positive' ? theme.emerald : remark.sentiment === 'Negative' ? theme.error : theme.blue }]} />
                      <View style={styles.timelineContent}>
                        <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginBottom: 4 }}>
                          <Text style={{ color: theme.onSurfaceVariant, fontSize: 10, fontWeight: 'bold', textTransform: 'uppercase' }}>{remark.category}</Text>
                          <Text style={{ color: theme.onSurfaceVariant, fontSize: 10, fontFamily: 'Courier' }}>{new Date(remark.created_at).toLocaleDateString()}</Text>
                        </View>
                        <Text style={{ color: '#fff', fontSize: 13, lineHeight: 20 }}>"{remark.remark_text}"</Text>
                        <Text style={{ color: theme.onSurfaceVariant, fontSize: 10, marginTop: 8 }}>By: {remark.teachers?.full_name}</Text>
                      </View>
                    </View>
                  ))}
                </View>
              )}
            </ScrollView>
          </View>
        )}
      </Modal>

    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: theme.background },
  scrollContent: { paddingHorizontal: 20 },
  headerBlock: { marginBottom: 24 },
  pageTitle: { fontSize: 24, fontWeight: '300', color: '#fff', marginBottom: 4 },
  pageSubtitle: { fontSize: 13, color: theme.onSurfaceVariant, marginBottom: 20 },
  actionRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 16 },
  primaryBtn: { backgroundColor: theme.emerald, flexDirection: 'row', alignItems: 'center', paddingHorizontal: 16, paddingVertical: 10, borderRadius: 10, gap: 8 },
  primaryBtnText: { color: '#000', fontSize: 13, fontWeight: 'bold' },
  secondaryBtn: { backgroundColor: 'rgba(255,255,255,0.05)', flexDirection: 'row', alignItems: 'center', paddingHorizontal: 16, paddingVertical: 10, borderRadius: 10, gap: 8, borderWidth: 1, borderColor: 'rgba(255,255,255,0.1)' },
  secondaryBtnText: { color: '#fff', fontSize: 13, fontWeight: '500' },
  deleteBtn: { backgroundColor: 'rgba(251, 113, 133, 0.1)', flexDirection: 'row', alignItems: 'center', paddingHorizontal: 12, paddingVertical: 10, borderRadius: 10, gap: 6, borderWidth: 1, borderColor: 'rgba(251, 113, 133, 0.3)' },
  deleteBtnText: { color: theme.error, fontSize: 12, fontWeight: 'bold' },
  selectAllBtn: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 12, borderBottomWidth: 1, borderBottomColor: 'rgba(255,255,255,0.05)' },
  
  checkbox: { width: 20, height: 20, borderRadius: 6, borderWidth: 1.5, borderColor: theme.onSurfaceVariant, justifyContent: 'center', alignItems: 'center' },
  checkboxSelected: { backgroundColor: theme.emerald, borderColor: theme.emerald },
  checkboxArea: { padding: 12, paddingLeft: 0 },
  
  studentCard: { backgroundColor: 'rgba(255,255,255,0.02)', borderWidth: 1, borderColor: 'rgba(255,255,255,0.05)', borderRadius: 16, marginBottom: 12, overflow: 'hidden' },
  studentCardInner: { flexDirection: 'row', alignItems: 'center', padding: 12 },
  studentAvatar: { width: 40, height: 40, borderRadius: 20, backgroundColor: 'rgba(255,255,255,0.1)', justifyContent: 'center', alignItems: 'center', marginRight: 12 },
  studentAvatarText: { color: theme.onSurface, fontSize: 16, fontWeight: 'bold' },
  studentName: { fontSize: 15, fontWeight: '600', color: '#fff', marginBottom: 2 },
  studentMeta: { fontSize: 11, color: theme.onSurfaceVariant, fontFamily: 'Courier', marginBottom: 2 },
  studentParentMeta: { fontSize: 11, color: theme.blue },
  actionBtn: { padding: 12 },
  emptyText: { textAlign: 'center', color: theme.onSurfaceVariant, marginTop: 40, fontSize: 14 },

  modalContainer: { flex: 1, backgroundColor: '#0a0a0a' },
  modalHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', padding: 20, borderBottomWidth: 1, borderBottomColor: 'rgba(255,255,255,0.05)', backgroundColor: '#111' },
  modalTitle: { fontSize: 18, fontWeight: 'bold', color: theme.onSurface },
  closeBtn: { width: 32, height: 32, borderRadius: 16, backgroundColor: 'rgba(255,255,255,0.05)', justifyContent: 'center', alignItems: 'center' },
  modalScroll: { padding: 20 },
  sectionHeader: { fontSize: 11, fontWeight: 'bold', color: theme.primary, letterSpacing: 1, marginBottom: 12, marginTop: 12 },
  input: { backgroundColor: 'rgba(255,255,255,0.03)', borderWidth: 1, borderColor: 'rgba(255,255,255,0.05)', borderRadius: 10, padding: 14, color: '#fff', fontSize: 14, marginBottom: 12 },
  submitActionBtn: { backgroundColor: '#fff', padding: 16, borderRadius: 12, alignItems: 'center', marginTop: 12 },
  submitActionBtnText: { color: '#000', fontSize: 15, fontWeight: 'bold' },

  previewRow: { paddingVertical: 12, borderBottomWidth: 1, borderBottomColor: 'rgba(255,255,255,0.05)' },

  overlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.8)', justifyContent: 'center', padding: 24 },
  alertCard: { backgroundColor: '#131313', padding: 24, borderRadius: 20, borderWidth: 1, borderColor: 'rgba(255,255,255,0.1)', alignItems: 'center' },
  alertTitle: { fontSize: 18, fontWeight: 'bold', color: '#fff', marginBottom: 8 },
  alertText: { fontSize: 13, color: theme.onSurfaceVariant, textAlign: 'center', marginBottom: 20 },

  trackerHeader: { padding: 20, borderBottomWidth: 1, borderBottomColor: 'rgba(255,255,255,0.05)', backgroundColor: '#111', flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start' },
  trackerForm: { backgroundColor: 'rgba(255,255,255,0.02)', padding: 16, borderRadius: 16, borderWidth: 1, borderColor: 'rgba(255,255,255,0.05)' },
  timeline: { paddingLeft: 12, borderLeftWidth: 1, borderLeftColor: 'rgba(255,255,255,0.1)', paddingBottom: 40 },
  timelineItem: { marginBottom: 20, position: 'relative' },
  timelineDot: { width: 10, height: 10, borderRadius: 5, position: 'absolute', left: -17, top: 4, borderWidth: 2, borderColor: '#0a0a0a' },
  timelineContent: { backgroundColor: 'rgba(255,255,255,0.02)', padding: 16, borderRadius: 12, borderWidth: 1, borderColor: 'rgba(255,255,255,0.05)' }
});
