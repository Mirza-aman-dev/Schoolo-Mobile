import React, { useState, useEffect } from 'react';
import { 
  View, Text, StyleSheet, ScrollView, TouchableOpacity, 
  ActivityIndicator, Modal, RefreshControl 
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Feather, MaterialIcons } from '@expo/vector-icons';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { supabase } from '../../lib/supabase';
import Animated, { FadeInUp, FadeIn } from 'react-native-reanimated';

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
};

export default function MyAttendance() {
  const insets = useSafeAreaInsets();
  
  const [currentUser, setCurrentUser] = useState(null);
  const [currentDate, setCurrentDate] = useState(new Date());
  const [leaves, setLeaves] = useState({});
  const [isLoading, setIsLoading] = useState(true);
  
  const [selectedLeave, setSelectedLeave] = useState(null);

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
    if (currentUser?.id) {
      fetchTeacherLeaves();
    }
  }, [currentUser, currentDate]);

  const fetchTeacherLeaves = async () => {
    setIsLoading(true);
    
    const year = currentDate.getFullYear();
    const month = currentDate.getMonth() + 1; // 1-12
    const daysInMonth = new Date(year, month, 0).getDate();

    // STRICT LOCAL DATE STRINGS: Prevents UTC timezone shifts
    const startDate = `${year}-${String(month).padStart(2, '0')}-01`;
    const endDate = `${year}-${String(month).padStart(2, '0')}-${String(daysInMonth).padStart(2, '0')}`;

    const { data, error } = await supabase
      .from('teacher_leaves')
      .select('*')
      .eq('teacher_id', currentUser.id)
      .gte('leave_date', startDate)
      .lte('leave_date', endDate);

    if (error) {
        console.error("Error fetching leaves:", error);
    }

    const leaveMap = {};
    if (data) {
      data.forEach(leave => {
        // Maps exactly to "YYYY-MM-DD"
        leaveMap[leave.leave_date] = leave; 
      });
    }
    setLeaves(leaveMap);
    setIsLoading(false);
  };

  const handlePrevMonth = () => {
    setCurrentDate(new Date(currentDate.getFullYear(), currentDate.getMonth() - 1, 1));
  };

  const handleNextMonth = () => {
    setCurrentDate(new Date(currentDate.getFullYear(), currentDate.getMonth() + 1, 1));
  };

  const renderCalendar = () => {
    const year = currentDate.getFullYear();
    const month = currentDate.getMonth(); // 0-11 for Date object math
    
    const firstDay = new Date(year, month, 1).getDay(); // 0 = Sun, 1 = Mon...
    const daysInMonth = new Date(year, month + 1, 0).getDate();
    
    const blanks = Array.from({ length: firstDay }, (_, i) => i);
    const days = Array.from({ length: daysInMonth }, (_, i) => i + 1);
    const dayNames = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

    // Generate strict local string for "Today"
    const todayObj = new Date();
    const todayStr = `${todayObj.getFullYear()}-${String(todayObj.getMonth() + 1).padStart(2, '0')}-${String(todayObj.getDate()).padStart(2, '0')}`;

    return (
      <Animated.View entering={FadeInUp.delay(200)} style={styles.calendarCard}>
        {/* Days Header */}
        <View style={styles.daysHeader}>
          {dayNames.map(day => (
            <Text key={day} style={styles.dayNameText}>{day}</Text>
          ))}
        </View>
        
        {/* Grid */}
        <View style={styles.calendarGrid}>
          {blanks.map(blank => (
            <View key={`blank-${blank}`} style={styles.blankDay} />
          ))}
          
          {days.map(day => {
            const dateStr = `${year}-${String(month + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
            const leaveData = leaves[dateStr];
            
            const isToday = todayStr === dateStr;
            let bgColor = 'rgba(255,255,255,0.03)';
            let borderColor = 'rgba(255,255,255,0.05)';
            let textColor = theme.onSurface;
            
            if (leaveData) {
              if (leaveData.leave_type === 'Half Day') {
                bgColor = 'rgba(245, 158, 11, 0.1)';
                borderColor = 'rgba(245, 158, 11, 0.3)';
                textColor = theme.amber;
              } else {
                bgColor = 'rgba(251, 113, 133, 0.1)';
                borderColor = 'rgba(251, 113, 133, 0.3)';
                textColor = theme.error;
              }
            }

            return (
              <TouchableOpacity 
                key={day} 
                activeOpacity={leaveData ? 0.7 : 1}
                onPress={() => {
                  if (leaveData) setSelectedLeave(leaveData);
                }}
                style={[
                  styles.dayCell, 
                  { backgroundColor: bgColor, borderColor: borderColor },
                  isToday && styles.todayRing
                ]}
              >
                <Text style={[styles.dayNumberText, { color: textColor }]}>{day}</Text>
                
                {leaveData && (
                  <View style={styles.leaveIndicators}>
                    {/* Tiny Status Dot */}
                    <View style={[
                      styles.statusDot, 
                      { 
                        backgroundColor: leaveData.status === 'Approved' ? theme.emerald : 
                                         leaveData.status === 'Rejected' ? theme.error : theme.amber 
                      }
                    ]} />
                  </View>
                )}
              </TouchableOpacity>
            );
          })}
        </View>
      </Animated.View>
    );
  };

  return (
    <View style={styles.container}>
      <ScrollView 
        contentContainerStyle={[styles.scrollContent, { paddingTop: Math.max(insets.top, 16) + 70 }]}
        refreshControl={<RefreshControl refreshing={isLoading} onRefresh={fetchTeacherLeaves} tintColor={theme.primary} />}
        showsVerticalScrollIndicator={false}
      >
        <Animated.View entering={FadeIn.delay(100)} style={styles.headerBlock}>
          <View>
            <Text style={styles.pageTitle}>Attendance & Leaves</Text>
            <Text style={styles.pageSubtitle}>Track your applied leaves and history.</Text>
          </View>
          
          <View style={styles.monthNavigator}>
            <TouchableOpacity onPress={handlePrevMonth} style={styles.navBtn}>
              <Feather name="chevron-left" size={20} color={theme.onSurfaceVariant} />
            </TouchableOpacity>
            <Text style={styles.monthText}>
              {currentDate.toLocaleDateString('en-US', { month: 'long', year: 'numeric' })}
            </Text>
            <TouchableOpacity onPress={handleNextMonth} style={styles.navBtn}>
              <Feather name="chevron-right" size={20} color={theme.onSurfaceVariant} />
            </TouchableOpacity>
          </View>
        </Animated.View>

        {isLoading && Object.keys(leaves).length === 0 ? (
          <View style={{ height: 300, justifyContent: 'center', alignItems: 'center' }}>
            <ActivityIndicator size="large" color={theme.primary} />
            <Text style={{ color: theme.onSurfaceVariant, marginTop: 12 }}>Syncing calendar...</Text>
          </View>
        ) : (
          renderCalendar()
        )}
        
        <View style={{ height: 120 }} />
      </ScrollView>

      {/* Leave Detail Modal */}
      <Modal visible={!!selectedLeave} transparent animationType="fade">
        <View style={styles.modalOverlay}>
          <View style={styles.modalContent}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>Leave Details</Text>
              <TouchableOpacity onPress={() => setSelectedLeave(null)} style={styles.closeBtn}>
                <Feather name="x" size={20} color={theme.onSurfaceVariant} />
              </TouchableOpacity>
            </View>
            
            {selectedLeave && (
              <View style={styles.modalBody}>
                <View style={styles.detailRow}>
                  <Text style={styles.detailLabel}>DATE</Text>
                  <Text style={styles.detailValue}>{selectedLeave.leave_date}</Text>
                </View>
                <View style={styles.detailRow}>
                  <Text style={styles.detailLabel}>TYPE</Text>
                  <Text style={[styles.detailValue, { color: selectedLeave.leave_type === 'Half Day' ? theme.amber : theme.error }]}>
                    {selectedLeave.leave_type}
                  </Text>
                </View>
                <View style={styles.detailRow}>
                  <Text style={styles.detailLabel}>STATUS</Text>
                  <View style={[
                    styles.statusBadge, 
                    { 
                      backgroundColor: selectedLeave.status === 'Approved' ? 'rgba(16, 185, 129, 0.1)' : 
                                       selectedLeave.status === 'Rejected' ? 'rgba(251, 113, 133, 0.1)' : 'rgba(245, 158, 11, 0.1)',
                      borderColor: selectedLeave.status === 'Approved' ? 'rgba(16, 185, 129, 0.3)' : 
                                       selectedLeave.status === 'Rejected' ? 'rgba(251, 113, 133, 0.3)' : 'rgba(245, 158, 11, 0.3)'
                    }
                  ]}>
                    <Text style={[
                      styles.statusBadgeText,
                      {
                        color: selectedLeave.status === 'Approved' ? theme.emerald : 
                               selectedLeave.status === 'Rejected' ? theme.error : theme.amber
                      }
                    ]}>{selectedLeave.status}</Text>
                  </View>
                </View>
                <View style={[styles.detailRow, { borderBottomWidth: 0, flexDirection: 'column', alignItems: 'flex-start' }]}>
                  <Text style={styles.detailLabel}>REASON</Text>
                  <View style={styles.reasonBox}>
                    <Text style={styles.reasonText}>{selectedLeave.reason}</Text>
                  </View>
                </View>
              </View>
            )}
          </View>
        </View>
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
  
  monthNavigator: { 
    flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', 
    backgroundColor: 'rgba(255,255,255,0.03)', borderWidth: 1, borderColor: 'rgba(255,255,255,0.05)', 
    borderRadius: 12, padding: 4
  },
  navBtn: { padding: 12, borderRadius: 8, backgroundColor: 'rgba(255,255,255,0.02)' },
  monthText: { fontSize: 15, fontWeight: '600', color: theme.onSurface, flex: 1, textAlign: 'center' },

  calendarCard: {
    backgroundColor: '#0a0a0a', borderRadius: 20, padding: 16,
    borderWidth: 1, borderColor: 'rgba(255,255,255,0.05)'
  },
  daysHeader: { flexDirection: 'row', marginBottom: 12 },
  dayNameText: { 
    flex: 1, textAlign: 'center', fontSize: 10, fontWeight: '700', 
    color: theme.onSurfaceVariant, textTransform: 'uppercase', letterSpacing: 1 
  },
  calendarGrid: { flexDirection: 'row', flexWrap: 'wrap' },
  blankDay: { width: '14.28%', height: 64, padding: 4 },
  dayCell: { 
    width: '14.28%', height: 64, borderWidth: 1, borderRadius: 10, 
    padding: 6, marginVertical: 4, justifyContent: 'space-between'
  },
  todayRing: { borderColor: theme.blue, borderWidth: 1.5, backgroundColor: 'rgba(56, 189, 248, 0.05)' },
  dayNumberText: { fontSize: 13, fontWeight: '600', textAlign: 'center' },
  
  leaveIndicators: { alignItems: 'center', marginTop: 'auto' },
  statusDot: { width: 6, height: 6, borderRadius: 3, marginTop: 4 },

  modalOverlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.85)', justifyContent: 'center', padding: 24 },
  modalContent: { backgroundColor: '#131313', borderRadius: 24, padding: 24, borderWidth: 1, borderColor: 'rgba(255,255,255,0.05)' },
  modalHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 20 },
  modalTitle: { fontSize: 18, fontWeight: 'bold', color: theme.onSurface },
  closeBtn: { width: 32, height: 32, borderRadius: 16, backgroundColor: 'rgba(255,255,255,0.05)', justifyContent: 'center', alignItems: 'center' },
  
  modalBody: { gap: 16 },
  detailRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', borderBottomWidth: 1, borderBottomColor: 'rgba(255,255,255,0.05)', paddingBottom: 16 },
  detailLabel: { fontSize: 10, fontWeight: '700', color: theme.onSurfaceVariant, letterSpacing: 1 },
  detailValue: { fontSize: 14, fontWeight: '600', color: '#fff' },
  
  statusBadge: { paddingHorizontal: 10, paddingVertical: 4, borderRadius: 6, borderWidth: 1 },
  statusBadgeText: { fontSize: 12, fontWeight: 'bold', textTransform: 'uppercase', letterSpacing: 0.5 },
  
  reasonBox: { backgroundColor: 'rgba(255,255,255,0.03)', padding: 16, borderRadius: 12, borderWidth: 1, borderColor: 'rgba(255,255,255,0.05)', marginTop: 12, width: '100%' },
  reasonText: { fontSize: 14, color: theme.onSurfaceVariant, lineHeight: 22 }
});
