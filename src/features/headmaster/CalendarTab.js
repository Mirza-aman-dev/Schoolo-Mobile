import React, { useState, useEffect } from 'react';
import {
  View, Text, StyleSheet, ScrollView, TouchableOpacity,
  Modal, TextInput, ActivityIndicator, Alert, Dimensions, Platform
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { MaterialIcons, Feather } from '@expo/vector-icons';
import { supabase } from '../../lib/supabase';
import AsyncStorage from '@react-native-async-storage/async-storage';
import Animated, { FadeInUp, FadeIn } from 'react-native-reanimated';

const { width: SCREEN_WIDTH } = Dimensions.get('window');

const theme = {
  background: '#131313',
  surface: '#1e1e1e',
  surfaceContainer: '#262626',
  primary: '#10b981',
  primaryContainer: '#022c22',
  secondary: '#8b5cf6',
  error: '#f43f5e',
  onSurface: '#e5e2e1',
  onSurfaceVariant: '#a1a1aa',
  blue: '#38bdf8',
  amber: '#f59e0b',
  rose: '#fb7185',
};

const EVENT_TYPES = ['Event', 'Holiday', 'Special Day', 'Exam'];

const getTypeStyle = (type) => {
  switch (type) {
    case 'Holiday':
      return { bg: 'rgba(251,113,133,0.1)', border: 'rgba(251,113,133,0.3)', text: theme.rose, icon: 'beach-access' };
    case 'Exam':
      return { bg: 'rgba(245,158,11,0.1)', border: 'rgba(245,158,11,0.3)', text: theme.amber, icon: 'assignment' };
    case 'Special Day':
      return { bg: 'rgba(16,185,129,0.1)', border: 'rgba(16,185,129,0.3)', text: theme.primary, icon: 'auto-awesome' };
    default:
      return { bg: 'rgba(56,189,248,0.1)', border: 'rgba(56,189,248,0.3)', text: theme.blue, icon: 'event' };
  }
};

export default function CalendarTab() {
  const insets = useSafeAreaInsets();
  const [currentUser, setCurrentUser] = useState(null);

  const [events, setEvents] = useState([]);
  const [isLoading, setIsLoading] = useState(true);

  // Month navigation
  const [currentMonthDate, setCurrentMonthDate] = useState(new Date());

  // Modal state
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [editingEventId, setEditingEventId] = useState(null);
  const [form, setForm] = useState({ event_date: '', title: '', event_type: 'Event' });

  // Type picker inline expand
  const [isTypeExpanded, setIsTypeExpanded] = useState(false);

  // Date picker state (simple day/month/year entry)
  const [dateInput, setDateInput] = useState({ day: '', month: '', year: '' });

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
    if (currentUser) fetchEvents();
  }, [currentUser, currentMonthDate]);

  const fetchEvents = async () => {
    setIsLoading(true);
    const year = currentMonthDate.getFullYear();
    const month = currentMonthDate.getMonth();
    const startOfMonth = new Date(year, month, 1).toISOString().split('T')[0];
    const endOfMonth = new Date(year, month + 1, 0).toISOString().split('T')[0];

    const { data, error } = await supabase
      .from('academic_calendar')
      .select('*')
      .eq('school_id', currentUser.school_id)
      .gte('event_date', startOfMonth)
      .lte('event_date', endOfMonth)
      .order('event_date', { ascending: true });

    if (!error && data) {
      setEvents(data);
    }
    setIsLoading(false);
  };

  const changeMonth = (offset) => {
    const newDate = new Date(currentMonthDate);
    newDate.setMonth(newDate.getMonth() + offset);
    setCurrentMonthDate(newDate);
  };

  const monthYearString = currentMonthDate.toLocaleDateString('en-US', { month: 'long', year: 'numeric' });

  const handleOpenModal = (event = null) => {
    setIsTypeExpanded(false);
    if (event) {
      setEditingEventId(event.id);
      setForm({ event_date: event.event_date, title: event.title, event_type: event.event_type });
      // Parse existing date into dateInput
      const parts = event.event_date.split('-');
      setDateInput({ year: parts[0], month: parts[1], day: parts[2] });
    } else {
      setEditingEventId(null);
      const today = new Date();
      const todayStr = today.toISOString().split('T')[0];
      setForm({ event_date: todayStr, title: '', event_type: 'Event' });
      setDateInput({
        year: String(today.getFullYear()),
        month: String(today.getMonth() + 1).padStart(2, '0'),
        day: String(today.getDate()).padStart(2, '0')
      });
    }
    setIsModalOpen(true);
  };

  const handleCloseModal = () => {
    setIsModalOpen(false);
    setForm({ event_date: '', title: '', event_type: 'Event' });
    setEditingEventId(null);
  };

  const buildDateFromInput = () => {
    const { year, month, day } = dateInput;
    if (!year || !month || !day) return null;
    const y = parseInt(year), m = parseInt(month), d = parseInt(day);
    if (isNaN(y) || isNaN(m) || isNaN(d)) return null;
    if (m < 1 || m > 12 || d < 1 || d > 31) return null;
    return `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
  };

  const handleSubmit = async () => {
    const dateStr = buildDateFromInput();
    if (!form.title.trim()) {
      Alert.alert('Required', 'Please enter an event title.');
      return;
    }
    if (!dateStr) {
      Alert.alert('Invalid Date', 'Please enter a valid date (DD, MM, YYYY).');
      return;
    }

    setIsSubmitting(true);
    const payload = {
      school_id: currentUser.school_id,
      event_date: dateStr,
      title: form.title.trim(),
      event_type: form.event_type
    };

    let error;
    if (editingEventId) {
      const { error: updateError } = await supabase
        .from('academic_calendar')
        .update(payload)
        .eq('id', editingEventId);
      error = updateError;
    } else {
      const { error: insertError } = await supabase
        .from('academic_calendar')
        .insert([payload]);
      error = insertError;
    }

    if (error) {
      Alert.alert('Error', 'Failed to save event: ' + error.message);
    } else {
      await fetchEvents();
      handleCloseModal();
    }
    setIsSubmitting(false);
  };

  const handleDelete = (event) => {
    Alert.alert(
      'Delete Event',
      `Are you sure you want to remove "${event.title}" from the academic calendar?`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete', style: 'destructive',
          onPress: async () => {
            const { error } = await supabase.from('academic_calendar').delete().eq('id', event.id);
            if (!error) {
              setEvents(prev => prev.filter(e => e.id !== event.id));
            } else {
              Alert.alert('Error', error.message);
            }
          }
        }
      ]
    );
  };

  // Summary stats
  const holidayCount = events.filter(e => e.event_type === 'Holiday').length;
  const examCount = events.filter(e => e.event_type === 'Exam').length;
  const specialCount = events.filter(e => e.event_type === 'Special Day').length;
  const eventCount = events.filter(e => e.event_type === 'Event').length;

  return (
    <View style={styles.container}>
      <ScrollView
        contentContainerStyle={[styles.scrollContent, { paddingTop: Math.max(insets.top, 16) + 72 }]}
        showsVerticalScrollIndicator={false}
      >

        {/* Page Header */}
        <View style={styles.headerSection}>
          <View style={{ flex: 1 }}>
            <Text style={styles.pageTitle}>Academic{'\n'}Calendar Engine</Text>
            <Text style={styles.pageSubtitle}>Manage school-wide events, holidays, and special reading days.</Text>
          </View>
          <TouchableOpacity style={styles.initBtn} onPress={() => handleOpenModal()}>
            <MaterialIcons name="add" size={22} color="#000" />
            <Text style={styles.initBtnText}>Initialize Event</Text>
          </TouchableOpacity>
        </View>

        {/* Month Navigation */}
        <Animated.View entering={FadeIn.duration(400)} style={styles.monthNav}>
          <TouchableOpacity style={styles.monthArrowBtn} onPress={() => changeMonth(-1)}>
            <MaterialIcons name="chevron-left" size={24} color={theme.onSurfaceVariant} />
          </TouchableOpacity>
          <View style={styles.monthCenter}>
            <MaterialIcons name="calendar-today" size={18} color={theme.primary} />
            <Text style={styles.monthText}>{monthYearString}</Text>
          </View>
          <TouchableOpacity style={styles.monthArrowBtn} onPress={() => changeMonth(1)}>
            <MaterialIcons name="chevron-right" size={24} color={theme.onSurfaceVariant} />
          </TouchableOpacity>
        </Animated.View>

        {/* Quick Stats Bar */}
        {!isLoading && events.length > 0 && (
          <Animated.View entering={FadeInUp.delay(100).duration(400)} style={styles.statsRow}>
            <View style={[styles.statPill, { backgroundColor: 'rgba(56,189,248,0.08)' }]}>
              <Text style={[styles.statNum, { color: theme.blue }]}>{eventCount}</Text>
              <Text style={styles.statLabel}>Events</Text>
            </View>
            <View style={[styles.statPill, { backgroundColor: 'rgba(251,113,133,0.08)' }]}>
              <Text style={[styles.statNum, { color: theme.rose }]}>{holidayCount}</Text>
              <Text style={styles.statLabel}>Holidays</Text>
            </View>
            <View style={[styles.statPill, { backgroundColor: 'rgba(245,158,11,0.08)' }]}>
              <Text style={[styles.statNum, { color: theme.amber }]}>{examCount}</Text>
              <Text style={styles.statLabel}>Exams</Text>
            </View>
            <View style={[styles.statPill, { backgroundColor: 'rgba(16,185,129,0.08)' }]}>
              <Text style={[styles.statNum, { color: theme.primary }]}>{specialCount}</Text>
              <Text style={styles.statLabel}>Special</Text>
            </View>
          </Animated.View>
        )}

        {/* Events Feed */}
        {isLoading ? (
          <View style={styles.emptyState}>
            <ActivityIndicator size="large" color={theme.primary} />
            <Text style={styles.emptyText}>Syncing chronological parameters...</Text>
          </View>
        ) : events.length === 0 ? (
          <View style={styles.emptyState}>
            <MaterialIcons name="event-busy" size={56} color={theme.surfaceContainer} />
            <Text style={styles.emptyTitle}>No Events Scheduled</Text>
            <Text style={styles.emptyText}>The calendar is empty for {monthYearString}. Tap "Initialize Event" to add one.</Text>
          </View>
        ) : (
          <View style={styles.eventsList}>
            {events.map((event, index) => {
              const eventDate = new Date(event.event_date + 'T00:00:00');
              const typeStyle = getTypeStyle(event.event_type);
              const today = new Date();
              today.setHours(0, 0, 0, 0);
              const isPast = eventDate < today;

              return (
                <Animated.View key={event.id} entering={FadeInUp.delay(index * 80).duration(400)}>
                  <View style={[styles.eventCard, isPast && { opacity: 0.5 }]}>
                    {/* Date Block */}
                    <View style={[styles.dateBlock, { borderColor: typeStyle.border }]}>
                      <Text style={[styles.dateMonthAbbr, { color: typeStyle.text }]}>
                        {eventDate.toLocaleDateString('en-US', { month: 'short' }).toUpperCase()}
                      </Text>
                      <Text style={styles.dateDay}>{eventDate.getDate()}</Text>
                    </View>

                    {/* Event Info */}
                    <View style={styles.eventInfo}>
                      <View style={[styles.typeBadge, { backgroundColor: typeStyle.bg, borderColor: typeStyle.border }]}>
                        <Text style={[styles.typeBadgeText, { color: typeStyle.text }]}>{event.event_type.toUpperCase()}</Text>
                      </View>
                      <Text style={styles.eventTitle}>{event.title}</Text>
                      <View style={styles.eventMeta}>
                        <MaterialIcons name="schedule" size={12} color={theme.onSurfaceVariant} />
                        <Text style={styles.eventMetaText}>{isPast ? 'Elapsed' : 'Active All Day'}</Text>
                      </View>
                    </View>

                    {/* Actions */}
                    <View style={styles.eventActions}>
                      <TouchableOpacity style={[styles.actionIconBtn, isPast && { opacity: 0.3 }]} onPress={() => handleOpenModal(event)} disabled={isPast}>
                        <Feather name="edit-2" size={14} color={isPast ? '#555' : theme.blue} />
                      </TouchableOpacity>
                      <TouchableOpacity style={[styles.actionIconBtn, { borderColor: 'rgba(251,113,133,0.2)' }, isPast && { opacity: 0.3 }]} onPress={() => handleDelete(event)} disabled={isPast}>
                        <Feather name="trash-2" size={14} color={isPast ? '#555' : theme.rose} />
                      </TouchableOpacity>
                    </View>
                  </View>
                </Animated.View>
              );
            })}
          </View>
        )}

        <View style={{ height: 120 }} />
      </ScrollView>

      {/* ADD / EDIT EVENT MODAL */}
      <Modal visible={isModalOpen} transparent animationType="slide">
        <View style={styles.modalOverlay}>
          <View style={styles.modalContent}>

            {/* Modal Header */}
            <View style={styles.modalHeader}>
              <View style={styles.modalHeaderLeft}>
                <MaterialIcons name="flag" size={20} color={theme.primary} />
                <Text style={styles.modalTitle}>
                  {editingEventId ? 'Modify Calendar Event' : 'Deploy New Event'}
                </Text>
              </View>
              <TouchableOpacity style={styles.closeBtn} onPress={handleCloseModal}>
                <Feather name="x" size={20} color={theme.onSurfaceVariant} />
              </TouchableOpacity>
            </View>

            <ScrollView contentContainerStyle={{ padding: 24, paddingBottom: 40 }} showsVerticalScrollIndicator={false}>

              {/* Event Title */}
              <View style={styles.formGroup}>
                <Text style={styles.formLabel}>EVENT TITLE</Text>
                <TextInput
                  style={styles.formInput}
                  placeholder="e.g., Reading Day, National Holiday..."
                  placeholderTextColor="#555"
                  value={form.title}
                  onChangeText={(val) => setForm({ ...form, title: val })}
                />
              </View>

              {/* Date Input - 3 fields */}
              <View style={styles.formGroup}>
                <Text style={styles.formLabel}>EVENT DATE</Text>
                <View style={styles.dateRow}>
                  <View style={styles.dateFieldWrap}>
                    <Text style={styles.dateFieldLabel}>DD</Text>
                    <TextInput
                      style={styles.dateField}
                      placeholder="01"
                      placeholderTextColor="#444"
                      keyboardType="number-pad"
                      maxLength={2}
                      value={dateInput.day}
                      onChangeText={(val) => setDateInput({ ...dateInput, day: val })}
                    />
                  </View>
                  <Text style={styles.dateSep}>/</Text>
                  <View style={styles.dateFieldWrap}>
                    <Text style={styles.dateFieldLabel}>MM</Text>
                    <TextInput
                      style={styles.dateField}
                      placeholder="06"
                      placeholderTextColor="#444"
                      keyboardType="number-pad"
                      maxLength={2}
                      value={dateInput.month}
                      onChangeText={(val) => setDateInput({ ...dateInput, month: val })}
                    />
                  </View>
                  <Text style={styles.dateSep}>/</Text>
                  <View style={[styles.dateFieldWrap, { flex: 1.5 }]}>
                    <Text style={styles.dateFieldLabel}>YYYY</Text>
                    <TextInput
                      style={styles.dateField}
                      placeholder="2026"
                      placeholderTextColor="#444"
                      keyboardType="number-pad"
                      maxLength={4}
                      value={dateInput.year}
                      onChangeText={(val) => setDateInput({ ...dateInput, year: val })}
                    />
                  </View>
                </View>
              </View>

              {/* Event Type Picker - Inline */}
              <View style={styles.formGroup}>
                <Text style={styles.formLabel}>EVENT TYPE</Text>
                <TouchableOpacity
                  style={styles.typePickerBtn}
                  onPress={() => setIsTypeExpanded(!isTypeExpanded)}
                >
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                    <MaterialIcons name={getTypeStyle(form.event_type).icon} size={18} color={getTypeStyle(form.event_type).text} />
                    <Text style={{ color: theme.onSurface, fontSize: 16 }}>{form.event_type}</Text>
                  </View>
                  <MaterialIcons name={isTypeExpanded ? 'expand-less' : 'expand-more'} size={20} color={theme.onSurfaceVariant} />
                </TouchableOpacity>
                {isTypeExpanded && (
                  <View style={styles.inlineTypePicker}>
                    {EVENT_TYPES.map(type => {
                      const ts = getTypeStyle(type);
                      const isSelected = form.event_type === type;
                      return (
                        <TouchableOpacity
                          key={type}
                          style={[styles.typeOption, isSelected && { backgroundColor: 'rgba(255,255,255,0.06)' }]}
                          onPress={() => {
                            setForm({ ...form, event_type: type });
                            setIsTypeExpanded(false);
                          }}
                        >
                          <View style={[styles.typeOptionIcon, { backgroundColor: ts.bg }]}>
                            <MaterialIcons name={ts.icon} size={18} color={ts.text} />
                          </View>
                          <Text style={[styles.typeOptionText, isSelected && { color: theme.primary }]}>{type}</Text>
                          {isSelected && <MaterialIcons name="check-circle" size={18} color={theme.primary} />}
                        </TouchableOpacity>
                      );
                    })}
                  </View>
                )}
              </View>

              {/* Action Buttons */}
              <View style={styles.modalFooter}>
                <TouchableOpacity style={styles.cancelBtn} onPress={handleCloseModal}>
                  <Text style={styles.cancelBtnText}>Cancel</Text>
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
                      {editingEventId ? 'Update Event' : 'Commit to Calendar'}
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
  scrollContent: { padding: 20, paddingBottom: 20 },

  // Header
  headerSection: { marginBottom: 28 },
  pageTitle: { fontSize: 34, fontWeight: 'bold', color: theme.onSurface, lineHeight: 42, marginBottom: 8 },
  pageSubtitle: { fontSize: 14, color: theme.onSurfaceVariant, lineHeight: 20 },
  initBtn: {
    flexDirection: 'row', alignItems: 'center', gap: 8,
    backgroundColor: theme.primary, paddingVertical: 14, paddingHorizontal: 20,
    borderRadius: 30, alignSelf: 'flex-start', marginTop: 20,
    shadowColor: theme.primary, shadowOffset: { width: 0, height: 0 }, shadowOpacity: 0.3, shadowRadius: 16
  },
  initBtnText: { color: '#000', fontSize: 15, fontWeight: 'bold' },

  // Month Nav
  monthNav: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
    backgroundColor: 'rgba(255,255,255,0.03)', borderWidth: 1, borderColor: 'rgba(255,255,255,0.08)',
    borderRadius: 16, padding: 6, marginBottom: 20
  },
  monthArrowBtn: {
    width: 44, height: 44, borderRadius: 12,
    backgroundColor: 'rgba(255,255,255,0.04)', borderWidth: 1, borderColor: 'rgba(255,255,255,0.06)',
    justifyContent: 'center', alignItems: 'center'
  },
  monthCenter: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  monthText: { fontSize: 18, fontWeight: '600', color: theme.onSurface, letterSpacing: 0.5 },

  // Stats Row
  statsRow: { flexDirection: 'row', gap: 8, marginBottom: 24 },
  statPill: {
    flex: 1, paddingVertical: 12, borderRadius: 12,
    alignItems: 'center', borderWidth: 1, borderColor: 'rgba(255,255,255,0.05)'
  },
  statNum: { fontSize: 20, fontWeight: 'bold', marginBottom: 2 },
  statLabel: { fontSize: 10, fontWeight: '600', color: theme.onSurfaceVariant, letterSpacing: 0.5, textTransform: 'uppercase' },

  // Empty State
  emptyState: {
    alignItems: 'center', justifyContent: 'center', paddingVertical: 80,
    backgroundColor: 'rgba(255,255,255,0.02)', borderRadius: 20,
    borderWidth: 1, borderColor: 'rgba(255,255,255,0.05)', borderStyle: 'dashed'
  },
  emptyTitle: { fontSize: 20, fontWeight: '600', color: theme.onSurface, marginTop: 16, marginBottom: 8 },
  emptyText: { fontSize: 14, color: theme.onSurfaceVariant, textAlign: 'center', paddingHorizontal: 32 },

  // Event List
  eventsList: { gap: 12 },
  eventCard: {
    flexDirection: 'row', alignItems: 'center', gap: 16,
    backgroundColor: 'rgba(255,255,255,0.03)', borderRadius: 16, padding: 16,
    borderWidth: 1, borderColor: 'rgba(255,255,255,0.06)'
  },
  dateBlock: {
    width: 56, height: 62, borderRadius: 14,
    backgroundColor: '#0a0a0a', borderWidth: 1,
    alignItems: 'center', justifyContent: 'center'
  },
  dateMonthAbbr: { fontSize: 10, fontWeight: '800', letterSpacing: 1 },
  dateDay: { fontSize: 24, fontWeight: '300', color: '#fff', marginTop: 1 },
  eventInfo: { flex: 1, gap: 6 },
  typeBadge: {
    alignSelf: 'flex-start', paddingHorizontal: 8, paddingVertical: 3,
    borderRadius: 6, borderWidth: 1
  },
  typeBadgeText: { fontSize: 9, fontWeight: '700', letterSpacing: 1.5 },
  eventTitle: { fontSize: 16, fontWeight: '600', color: theme.onSurface },
  eventMeta: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  eventMetaText: { fontSize: 11, color: theme.onSurfaceVariant, fontFamily: Platform.OS === 'ios' ? 'Menlo' : 'monospace' },
  eventActions: { gap: 8 },
  actionIconBtn: {
    width: 32, height: 32, borderRadius: 8,
    backgroundColor: 'rgba(255,255,255,0.04)', borderWidth: 1, borderColor: 'rgba(255,255,255,0.08)',
    justifyContent: 'center', alignItems: 'center'
  },

  // Modal
  modalOverlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.8)', justifyContent: 'flex-end' },
  modalContent: {
    backgroundColor: '#0f0f0f', borderTopLeftRadius: 24, borderTopRightRadius: 24,
    maxHeight: '85%', borderWidth: 1, borderColor: 'rgba(255,255,255,0.06)', borderBottomWidth: 0
  },
  modalHeader: {
    flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center',
    paddingHorizontal: 24, paddingVertical: 20,
    borderBottomWidth: 1, borderBottomColor: 'rgba(255,255,255,0.06)',
    backgroundColor: 'rgba(255,255,255,0.02)', borderTopLeftRadius: 24, borderTopRightRadius: 24
  },
  modalHeaderLeft: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  modalTitle: { fontSize: 18, fontWeight: 'bold', color: theme.onSurface },
  closeBtn: {
    width: 36, height: 36, borderRadius: 18,
    backgroundColor: 'rgba(255,255,255,0.05)', justifyContent: 'center', alignItems: 'center'
  },

  // Form
  formGroup: { marginBottom: 24 },
  formLabel: { fontSize: 10, fontWeight: '700', color: theme.onSurfaceVariant, letterSpacing: 1.5, marginBottom: 10 },
  formInput: {
    backgroundColor: 'rgba(255,255,255,0.04)', borderWidth: 1, borderColor: 'rgba(255,255,255,0.1)',
    borderRadius: 12, paddingHorizontal: 16, paddingVertical: 14, color: '#fff', fontSize: 16
  },

  // Date Row
  dateRow: { flexDirection: 'row', alignItems: 'flex-end', gap: 8 },
  dateFieldWrap: { flex: 1 },
  dateFieldLabel: { fontSize: 9, fontWeight: '700', color: '#555', letterSpacing: 1, marginBottom: 6, textAlign: 'center' },
  dateField: {
    backgroundColor: 'rgba(255,255,255,0.04)', borderWidth: 1, borderColor: 'rgba(255,255,255,0.1)',
    borderRadius: 10, paddingVertical: 14, textAlign: 'center', color: '#fff', fontSize: 18, fontWeight: '500'
  },
  dateSep: { fontSize: 20, color: '#555', paddingBottom: 14 },

  // Type Picker Button
  typePickerBtn: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
    backgroundColor: 'rgba(255,255,255,0.04)', borderWidth: 1, borderColor: 'rgba(255,255,255,0.1)',
    borderRadius: 12, paddingHorizontal: 16, paddingVertical: 14
  },

  // Modal Footer
  modalFooter: {
    flexDirection: 'row', gap: 12, marginTop: 8,
    paddingTop: 20, borderTopWidth: 1, borderTopColor: 'rgba(255,255,255,0.06)'
  },
  cancelBtn: { flex: 1, paddingVertical: 14, alignItems: 'center', borderRadius: 12 },
  cancelBtnText: { color: theme.onSurfaceVariant, fontSize: 15, fontWeight: '600' },
  submitBtn: {
    flex: 2, backgroundColor: theme.primary, paddingVertical: 14, alignItems: 'center', borderRadius: 12,
    shadowColor: theme.primary, shadowOffset: { width: 0, height: 0 }, shadowOpacity: 0.3, shadowRadius: 12
  },
  submitBtnText: { color: '#000', fontSize: 15, fontWeight: 'bold' },

  // Inline Type Picker
  inlineTypePicker: {
    marginTop: 8, backgroundColor: 'rgba(255,255,255,0.03)',
    borderRadius: 12, borderWidth: 1, borderColor: 'rgba(255,255,255,0.08)',
    overflow: 'hidden'
  },
  typeOption: {
    flexDirection: 'row', alignItems: 'center', gap: 14, paddingVertical: 14, paddingHorizontal: 16,
    borderBottomWidth: 1, borderBottomColor: 'rgba(255,255,255,0.04)'
  },
  typeOptionIcon: { width: 36, height: 36, borderRadius: 10, justifyContent: 'center', alignItems: 'center' },
  typeOptionText: { fontSize: 16, color: theme.onSurface, flex: 1 },
});
