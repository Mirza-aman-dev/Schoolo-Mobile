import React, { useState, useEffect } from 'react';
import { 
  View, Text, StyleSheet, FlatList, TouchableOpacity, 
  ActivityIndicator, Alert
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Feather, MaterialIcons } from '@expo/vector-icons';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { supabase } from '../../lib/supabase';
import Animated, { FadeInUp, FadeIn } from 'react-native-reanimated';

const theme = {
  background: '#131313',
  primary: '#8b5cf6', // Premium Purple
  surface: '#1c1b1b',
  onSurface: '#e5e2e1',
  onSurfaceVariant: '#a1a1aa',
  error: '#fb7185',
  emerald: '#10b981',
  amber: '#f59e0b',
  blue: '#38bdf8',
  border: 'rgba(255,255,255,0.05)'
};

// Helper to get all dates between two dates, filtered by working days
const getDatesBetween = (startDate, endDate, workingDays = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri']) => {
  const dates = [];
  const daysMap = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  let currentDate = new Date(startDate);
  const end = new Date(endDate);
  while (currentDate <= end) {
    const dayName = daysMap[currentDate.getDay()];
    if (workingDays.includes(dayName)) {
      const tzOffset = currentDate.getTimezoneOffset() * 60000;
      dates.push(new Date(currentDate.getTime() - tzOffset).toISOString().split('T')[0]);
    }
    currentDate.setDate(currentDate.getDate() + 1);
  }
  return dates;
};

export default function LeaveManagementScreen() {
  const insets = useSafeAreaInsets();
  const [currentUser, setCurrentUser] = useState(null);
  const [assignedClass, setAssignedClass] = useState(null);
  const [leaves, setLeaves] = useState([]);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    const init = async () => {
      const stored = await AsyncStorage.getItem('currentUser');
      if (stored) setCurrentUser(JSON.parse(stored));
    };
    init();
  }, []);

  useEffect(() => {
    if (currentUser?.id) fetchLeaves();
  }, [currentUser]);

  const fetchLeaves = async () => {
    setIsLoading(true);
    const { data: classData } = await supabase
      .from('classes')
      .select('id, class_name, working_days')
      .eq('class_teacher_id', currentUser.id)
      .maybeSingle();

    if (classData) {
      setAssignedClass(classData);
      const { data: leaveData } = await supabase
        .from('leave_requests')
        .select('*, students(full_name, roll_number, admission_number)')
        .eq('class_id', classData.id)
        .order('created_at', { ascending: false });

      if (leaveData) setLeaves(leaveData);
    }
    setIsLoading(false);
  };

  const handleAction = async (leave, newStatus) => {
    // Optimistically update UI immediately for snappy response
    setLeaves(prev => prev.map(l => l.id === leave.id ? { ...l, status: newStatus } : l));

    try {
      // 1. Update Leave Status
      await supabase.from('leave_requests').update({ status: newStatus }).eq('id', leave.id);

      // 2. Attendance Sync (If Approved)
      if (newStatus === 'Approved') {
        const dates = getDatesBetween(leave.start_date, leave.end_date, assignedClass.working_days || ['Mon', 'Tue', 'Wed', 'Thu', 'Fri']);
        const attendancePayload = dates.map(date => ({
          school_id: currentUser.school_id,
          class_id: assignedClass.id,
          student_id: leave.student_id,
          date: date,
          status: 'Absent', 
          marked_by: currentUser.id
        }));

        if (attendancePayload.length > 0) {
          const { error } = await supabase.from('daily_attendance').upsert(attendancePayload, { onConflict: 'student_id, date' });
          if (error) throw error;
        }
      }
    } catch (error) {
      Alert.alert("Sync Error", "Failed to sync leave request: " + error.message);
      // Revert UI on failure
      setLeaves(prev => prev.map(l => l.id === leave.id ? { ...l, status: 'Pending' } : l));
    }
  };

  const renderLeaveCard = ({ item, index }) => {
    const isPending = item.status === 'Pending';
    const isApproved = item.status === 'Approved';
    const isRejected = item.status === 'Rejected';

    return (
      <Animated.View entering={FadeInUp.delay(index * 100)} style={styles.card}>
        <View style={styles.cardHeaderRow}>
          <View style={styles.studentInfoGroup}>
            <View style={styles.avatar}>
              <Text style={styles.avatarText}>{item.students.full_name.charAt(0)}</Text>
            </View>
            <View>
              <Text style={styles.studentName}>{item.students.full_name}</Text>
              <View style={[
                styles.badge, 
                isPending && styles.badgePending,
                isApproved && styles.badgeApproved,
                isRejected && styles.badgeRejected
              ]}>
                <Text style={[
                  styles.badgeText,
                  isPending && styles.badgeTextPending,
                  isApproved && styles.badgeTextApproved,
                  isRejected && styles.badgeTextRejected
                ]}>{item.status.toUpperCase()}</Text>
              </View>
            </View>
          </View>
        </View>

        <View style={styles.detailsBlock}>
          <Text style={styles.durationLabel}>Duration: <Text style={styles.durationDates}>{item.start_date} to {item.end_date}</Text></Text>
          <View style={styles.reasonBlock}>
            <Feather name="message-square" size={12} color={theme.onSurfaceVariant} style={{ marginRight: 6 }} />
            <Text style={styles.reasonText}>"{item.reason}"</Text>
          </View>
        </View>

        {isPending && (
          <View style={styles.actionRow}>
            <TouchableOpacity 
              style={[styles.actionBtn, styles.rejectBtn]} 
              onPress={() => {
                Alert.alert("Reject Request", "Are you sure you want to reject this leave request?", [
                  { text: "Cancel", style: "cancel" },
                  { text: "Reject", style: "destructive", onPress: () => handleAction(item, 'Rejected') }
                ]);
              }}
            >
              <Text style={styles.rejectBtnText}>Reject</Text>
            </TouchableOpacity>

            <TouchableOpacity 
              style={[styles.actionBtn, styles.approveBtn]} 
              onPress={() => {
                Alert.alert("Approve & Sync", "This will automatically mark the student as Absent for the approved days.", [
                  { text: "Cancel", style: "cancel" },
                  { text: "Approve", onPress: () => handleAction(item, 'Approved') }
                ]);
              }}
            >
              <Feather name="check" size={16} color={theme.emerald} />
              <Text style={styles.approveBtnText}>Approve & Sync</Text>
            </TouchableOpacity>
          </View>
        )}
      </Animated.View>
    );
  };

  if (isLoading) {
    return (
      <View style={[styles.container, { justifyContent: 'center', alignItems: 'center' }]}>
        <ActivityIndicator size="large" color={theme.primary} />
        <Text style={{color: theme.onSurfaceVariant, marginTop: 12}}>Syncing Leave Portal...</Text>
      </View>
    );
  }

  if (!assignedClass) {
    return (
      <View style={[styles.container, { justifyContent: 'center', alignItems: 'center' }]}>
        <Text style={{color: theme.onSurfaceVariant}}>You are not assigned as a Class Teacher.</Text>
      </View>
    );
  }

  const pendingCount = leaves.filter(l => l.status === 'Pending').length;

  return (
    <View style={styles.container}>
      <Animated.View entering={FadeIn.delay(100)} style={[styles.header, { paddingTop: Math.max(insets.top, 16) + 70 }]}>
        <View style={styles.headerTop}>
          <View style={{ flex: 1 }}>
            <Text style={styles.pageTitle}>Leave Management</Text>
            <Text style={styles.pageSubtitle}>Approve requests to sync with the Attendance Engine.</Text>
          </View>
          <View style={styles.pendingBadge}>
            <Text style={styles.pendingBadgeLabel}>Pending: </Text>
            <Text style={styles.pendingBadgeValue}>{pendingCount}</Text>
          </View>
        </View>
      </Animated.View>

      <FlatList
        data={leaves}
        keyExtractor={item => item.id}
        renderItem={renderLeaveCard}
        contentContainerStyle={styles.listContent}
        showsVerticalScrollIndicator={false}
        ListEmptyComponent={
          <View style={styles.emptyState}>
            <Feather name="inbox" size={48} color={theme.onSurfaceVariant} style={{ marginBottom: 12, opacity: 0.5 }} />
            <Text style={styles.emptyText}>No leave requests have been submitted.</Text>
          </View>
        }
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: theme.background },
  header: { paddingHorizontal: 20, paddingBottom: 20 },
  headerTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', backgroundColor: '#0a0a0a', padding: 20, borderRadius: 16, borderWidth: 1, borderColor: theme.border },
  pageTitle: { fontSize: 24, fontWeight: '300', color: '#fff', marginBottom: 4 },
  pageSubtitle: { fontSize: 13, color: theme.onSurfaceVariant },
  pendingBadge: { backgroundColor: '#1a1a1a', borderWidth: 1, borderColor: theme.border, paddingHorizontal: 12, paddingVertical: 8, borderRadius: 8, flexDirection: 'row', alignItems: 'center' },
  pendingBadgeLabel: { color: theme.amber, opacity: 0.7, fontSize: 12 },
  pendingBadgeValue: { color: theme.amber, fontWeight: 'bold', fontSize: 14 },
  
  listContent: { paddingHorizontal: 20, paddingBottom: 120, gap: 16 },
  
  card: { backgroundColor: '#0a0a0a', borderWidth: 1, borderColor: theme.border, borderRadius: 16, padding: 16 },
  cardHeaderRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 16 },
  studentInfoGroup: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  avatar: { width: 44, height: 44, borderRadius: 22, backgroundColor: '#1a1a1a', borderWidth: 1, borderColor: theme.border, justifyContent: 'center', alignItems: 'center' },
  avatarText: { color: '#fff', fontSize: 18, fontWeight: '500' },
  studentName: { fontSize: 16, fontWeight: '600', color: '#fff', marginBottom: 4 },
  
  badge: { alignSelf: 'flex-start', paddingHorizontal: 6, paddingVertical: 2, borderRadius: 4, borderWidth: 1 },
  badgeText: { fontSize: 9, fontWeight: 'bold', letterSpacing: 0.5 },
  
  badgePending: { backgroundColor: 'rgba(245, 158, 11, 0.1)', borderColor: 'rgba(245, 158, 11, 0.2)' },
  badgeTextPending: { color: theme.amber },
  
  badgeApproved: { backgroundColor: 'rgba(16, 185, 129, 0.1)', borderColor: 'rgba(16, 185, 129, 0.2)' },
  badgeTextApproved: { color: theme.emerald },
  
  badgeRejected: { backgroundColor: 'rgba(251, 113, 133, 0.1)', borderColor: 'rgba(251, 113, 133, 0.2)' },
  badgeTextRejected: { color: theme.error },

  detailsBlock: { marginBottom: 16 },
  durationLabel: { fontSize: 12, color: theme.onSurfaceVariant, marginBottom: 8 },
  durationDates: { color: theme.blue, fontFamily: 'Courier', fontWeight: 'bold' },
  
  reasonBlock: { flexDirection: 'row', alignItems: 'flex-start', backgroundColor: 'rgba(255,255,255,0.03)', padding: 12, borderRadius: 8, borderWidth: 1, borderColor: theme.border },
  reasonText: { flex: 1, fontSize: 13, color: '#e2e8f0', fontStyle: 'italic', lineHeight: 18 },

  actionRow: { flexDirection: 'row', gap: 12, borderTopWidth: 1, borderTopColor: theme.border, paddingTop: 16 },
  actionBtn: { flex: 1, paddingVertical: 10, borderRadius: 10, borderWidth: 1, alignItems: 'center', justifyContent: 'center', flexDirection: 'row', gap: 6 },
  
  rejectBtn: { backgroundColor: 'rgba(251, 113, 133, 0.1)', borderColor: 'rgba(251, 113, 133, 0.3)' },
  rejectBtnText: { color: theme.error, fontSize: 13, fontWeight: '600' },
  
  approveBtn: { backgroundColor: 'rgba(16, 185, 129, 0.1)', borderColor: 'rgba(16, 185, 129, 0.3)' },
  approveBtnText: { color: theme.emerald, fontSize: 13, fontWeight: '600' },

  emptyState: { alignItems: 'center', justifyContent: 'center', paddingVertical: 40, borderWidth: 1, borderColor: theme.border, borderStyle: 'dashed', borderRadius: 16 },
  emptyText: { color: theme.onSurfaceVariant, fontSize: 14 }
});
