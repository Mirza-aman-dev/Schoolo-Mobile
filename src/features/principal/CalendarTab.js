import React, { useState, useEffect } from 'react';
import { 
  View, Text, StyleSheet, FlatList, TouchableOpacity, 
  ActivityIndicator, ScrollView, Modal, TextInput, Alert, Platform 
} from 'react-native';
import DateTimePicker from '@react-native-community/datetimepicker';
import { Feather, MaterialIcons } from '@expo/vector-icons';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { supabase } from '../../lib/supabase';
import Animated, { FadeInUp } from 'react-native-reanimated';
import { SafeAreaView } from 'react-native-safe-area-context';

const theme = {
  background: '#131313',
  surface: '#1c1b1b',
  primary: '#c3c0ff',
  onBackground: '#e5e2e1',
  outline: '#918fa1',
  secondaryFixed: '#4edea3',
  tertiary: '#ffb95f',
  error: '#ffb4ab',
  glass: 'rgba(31, 31, 31, 0.8)',
};

export default function CalendarTab({ navigation }) {
  const [events, setEvents] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [currentUser, setCurrentUser] = useState(null);
  const [currentDate, setCurrentDate] = useState(new Date());

  // Modal State
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [editingEventId, setEditingEventId] = useState(null);
  const [showDatePicker, setShowDatePicker] = useState(false);
  const [form, setForm] = useState({
    title: '',
    event_date: new Date().toISOString().split('T')[0],
    event_type: 'Event'
  });

  useEffect(() => {
    loadUserAndEvents();
  }, [currentDate]);

  const loadUserAndEvents = async () => {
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
        const year = currentDate.getFullYear();
        const month = currentDate.getMonth();
        const startOfMonth = new Date(year, month, 1).toISOString().split('T')[0];
        const endOfMonth = new Date(year, month + 1, 0).toISOString().split('T')[0];
        const { data } = await supabase
          .from('academic_calendar')
          .select('*')
          .eq('school_id', user.school_id)
          .gte('event_date', startOfMonth)
          .lte('event_date', endOfMonth)
          .order('event_date', { ascending: true });
        if (data) setEvents(data);
      }
    } catch (error) {
      console.error(error);
    } finally {
      setIsLoading(false);
    }
  };

  const changeMonth = (offset) => {
    const newDate = new Date(currentDate);
    newDate.setMonth(newDate.getMonth() + offset);
    setCurrentDate(newDate);
  };

  const handleOpenModal = (eventOrType) => {
    if (typeof eventOrType === 'object' && eventOrType !== null) {
      setEditingEventId(eventOrType.id);
      setForm({
        title: eventOrType.title,
        event_date: eventOrType.event_date,
        event_type: eventOrType.event_type
      });
    } else {
      setEditingEventId(null);
      setForm({
        title: '',
        event_date: new Date().toISOString().split('T')[0],
        event_type: eventOrType || 'Event'
      });
    }
    setShowDatePicker(false);
    setIsModalOpen(true);
  };

  const handleCloseModal = () => {
    setIsModalOpen(false);
    setShowDatePicker(false);
    setForm({ title: '', event_date: '', event_type: 'Event' });
    setEditingEventId(null);
  };

  const handleSubmit = async () => {
    if (!form.title.trim() || !form.event_date) return;
    setIsSubmitting(true);
    try {
      const payload = {
        school_id: currentUser.school_id,
        event_date: form.event_date,
        title: form.title,
        event_type: form.event_type
      };
      if (editingEventId) {
        const { error } = await supabase.from('academic_calendar').update(payload).eq('id', editingEventId);
        if (error) throw error;
      } else {
        const { error } = await supabase.from('academic_calendar').insert([payload]);
        if (error) throw error;
      }
      await loadUserAndEvents();
      handleCloseModal();
    } catch (e) {
      Alert.alert('Error', e.message);
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleDelete = (id) => {
    Alert.alert("Delete Event", "Are you sure you want to delete this event?", [
      { text: "Cancel", style: "cancel" },
      { text: "Delete", style: "destructive", onPress: async () => {
        await supabase.from('academic_calendar').delete().eq('id', id);
        setEvents(events.filter(e => e.id !== id));
      }}
    ]);
  };

  const renderEvent = ({ item, index }) => {
    const isHoliday = item.event_type === 'Holiday';
    const isExam = item.event_type === 'Exam';
    const isSpecial = item.event_type === 'Special Day';
    let typeStyle = styles.typeTagEvent;
    let typeTextStyle = styles.typeTextEvent;
    let dateBoxStyle = styles.dateBoxEvent;
    let dateTextStyle = styles.dateTextEvent;
    if (isHoliday) {
      typeStyle = styles.typeTagHoliday; typeTextStyle = styles.typeTextHoliday;
      dateBoxStyle = styles.dateBoxHoliday; dateTextStyle = styles.dateTextHoliday;
    } else if (isExam) {
      typeStyle = styles.typeTagExam; typeTextStyle = styles.typeTextExam;
      dateBoxStyle = styles.dateBoxExam; dateTextStyle = styles.dateTextExam;
    } else if (isSpecial) {
      typeStyle = styles.typeTagSpecial; typeTextStyle = styles.typeTextSpecial;
      dateBoxStyle = styles.dateBoxSpecial; dateTextStyle = styles.dateTextSpecial;
    }
    const dateObj = new Date(item.event_date);
    const day = dateObj.getDate();
    const monthStr = dateObj.toLocaleDateString('en-US', { month: 'short' });

    return (
      <Animated.View entering={FadeInUp.delay(index * 50).springify()}>
        <View style={styles.card}>
          <View style={styles.cardHeader}>
            <View style={[styles.typeTag, typeStyle]}>
              <Text style={[styles.typeTagText, typeTextStyle]}>{item.event_type}</Text>
            </View>
            <View style={styles.actionIconsRow}>
              <TouchableOpacity onPress={() => handleOpenModal(item)} style={styles.actionBtn}>
                <Feather name="edit-2" size={14} color="#60a5fa" />
              </TouchableOpacity>
              <TouchableOpacity onPress={() => handleDelete(item.id)} style={styles.actionBtn}>
                <Feather name="trash-2" size={14} color="#f87171" />
              </TouchableOpacity>
            </View>
          </View>
          <View style={styles.cardBody}>
            <View style={[styles.dateBox, dateBoxStyle]}>
              <Text style={[styles.dateMonth, dateTextStyle]}>{monthStr}</Text>
              <Text style={styles.dateDay}>{day}</Text>
            </View>
            <View style={styles.contentBox}>
              <Text style={styles.eventTitle}>{item.title}</Text>
              <View style={styles.clockRow}>
                <Feather name="clock" size={12} color={theme.outline} />
                <Text style={styles.clockText}>Active All Day</Text>
              </View>
            </View>
          </View>
        </View>
      </Animated.View>
    );
  };

  return (
    <SafeAreaView style={styles.container}>

      <View style={styles.header}>
        <Text style={styles.pageTitle}>Academic Calendar</Text>
        <View style={styles.monthSelector}>
          <TouchableOpacity onPress={() => changeMonth(-1)} style={styles.monthBtn}>
            <Feather name="chevron-left" size={24} color={theme.onBackground} />
          </TouchableOpacity>
          <Text style={styles.monthText}>
            {currentDate.toLocaleDateString('en-US', { month: 'long', year: 'numeric' })}
          </Text>
          <TouchableOpacity onPress={() => changeMonth(1)} style={styles.monthBtn}>
            <Feather name="chevron-right" size={24} color={theme.onBackground} />
          </TouchableOpacity>
        </View>
        <View style={styles.actionRow}>
          <TouchableOpacity style={styles.primaryBtn} onPress={() => handleOpenModal('Event')}>
            <Feather name="plus" size={16} color="#000" />
            <Text style={styles.primaryBtnText}>Add Event</Text>
          </TouchableOpacity>
          <TouchableOpacity style={styles.secondaryBtn} onPress={() => handleOpenModal('Holiday')}>
            <Feather name="flag" size={16} color={theme.tertiary} />
            <Text style={styles.secondaryBtnText}>Declare Holiday</Text>
          </TouchableOpacity>
        </View>
      </View>

      {isLoading ? (
        <ActivityIndicator size="large" color={theme.primary} style={{ marginTop: 50 }} />
      ) : (
        <FlatList
          data={events}
          keyExtractor={item => item.id}
          renderItem={renderEvent}
          contentContainerStyle={styles.listContainer}
          ListEmptyComponent={<Text style={styles.emptyText}>No events scheduled for this month.</Text>}
        />
      )}

      <Modal visible={isModalOpen} transparent animationType="slide" onRequestClose={handleCloseModal}>
        <View style={styles.modalOverlay}>
          <View style={styles.modalContent}>
            <View style={styles.modalHeader}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                <Feather name="flag" size={20} color="#10b981" />
                <Text style={styles.modalTitle}>{editingEventId ? 'Modify Event' : 'Deploy New Event'}</Text>
              </View>
              <TouchableOpacity onPress={handleCloseModal} style={styles.modalCloseBtn}>
                <Feather name="x" size={20} color={theme.outline} />
              </TouchableOpacity>
            </View>

            <View style={styles.formGroup}>
              <Text style={styles.label}>Event Title</Text>
              <TextInput
                style={styles.input}
                placeholder="e.g. Reading Day, National Holiday..."
                placeholderTextColor={theme.outline}
                value={form.title}
                onChangeText={t => setForm({...form, title: t})}
              />
            </View>

            <View style={styles.formGroup}>
              <Text style={styles.label}>Date</Text>
              {Platform.OS === 'ios' ? (
                <View style={{ alignItems: 'flex-start', paddingTop: 4 }}>
                  <DateTimePicker
                    value={new Date(form.event_date || Date.now())}
                    mode="date"
                    display="default"
                    themeVariant="dark"
                    onChange={(event, date) => {
                      if (date) {
                        setForm({...form, event_date: date.toISOString().split('T')[0]});
                      }
                    }}
                  />
                </View>
              ) : (
                <>
                  <TouchableOpacity style={styles.input} onPress={() => setShowDatePicker(true)}>
                    <Text style={{ color: form.event_date ? theme.onBackground : theme.outline }}>
                      {form.event_date || "Select Date"}
                    </Text>
                  </TouchableOpacity>
                  {showDatePicker && (
                    <DateTimePicker
                      value={new Date(form.event_date || Date.now())}
                      mode="date"
                      display="default"
                      onChange={(event, date) => {
                        setShowDatePicker(false);
                        if (date && event.type !== 'dismissed') {
                          setForm({...form, event_date: date.toISOString().split('T')[0]});
                        }
                      }}
                    />
                  )}
                </>
              )}
            </View>

            <View style={styles.formGroup}>
              <Text style={styles.label}>Event Type</Text>
              <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chipsContainer}>
                {['Event', 'Holiday', 'Special Day', 'Exam'].map(type => (
                  <TouchableOpacity
                    key={type}
                    style={[styles.typeChip, form.event_type === type && styles.typeChipActive]}
                    onPress={() => setForm({...form, event_type: type})}
                  >
                    <Text style={[styles.typeChipText, form.event_type === type && styles.typeChipTextActive]}>
                      {type}
                    </Text>
                  </TouchableOpacity>
                ))}
              </ScrollView>
            </View>

            <View style={styles.modalFooter}>
              <TouchableOpacity onPress={handleCloseModal}>
                <Text style={styles.cancelBtnText}>Cancel</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.submitBtn, isSubmitting && { opacity: 0.7 }]}
                onPress={handleSubmit}
                disabled={isSubmitting}
              >
                <Text style={styles.submitBtnText}>{isSubmitting ? 'Syncing...' : 'Commit to Calendar'}</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: theme.background },
  appBar: {
    flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center',
    paddingHorizontal: 24, height: 64, borderBottomWidth: 1, borderBottomColor: 'rgba(255,255,255,0.05)',
  },
  appBarLeft: { flexDirection: 'row', alignItems: 'center' },
  appBarTitle: { fontSize: 24, fontWeight: '700', color: theme.primary, letterSpacing: -0.5 },
  header: { paddingHorizontal: 24, paddingTop: 110, paddingBottom: 16, gap: 16 },
  pageTitle: { fontSize: 32, fontWeight: '700', color: theme.onBackground },
  monthSelector: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
    backgroundColor: theme.surface, borderRadius: 16, padding: 8,
    borderWidth: 1, borderColor: 'rgba(255,255,255,0.05)',
  },
  monthBtn: { padding: 8 },
  monthText: { fontSize: 16, fontWeight: '600', color: theme.onBackground },
  actionRow: { flexDirection: 'row', gap: 12 },
  primaryBtn: {
    flex: 1, backgroundColor: theme.primary, flexDirection: 'row', alignItems: 'center',
    justifyContent: 'center', padding: 12, borderRadius: 12, gap: 8,
  },
  primaryBtnText: { color: '#000', fontWeight: '600', fontSize: 14 },
  secondaryBtn: {
    flex: 1, backgroundColor: 'rgba(255, 185, 95, 0.1)', borderWidth: 1,
    borderColor: 'rgba(255, 185, 95, 0.3)', flexDirection: 'row', alignItems: 'center',
    justifyContent: 'center', padding: 12, borderRadius: 12, gap: 8,
  },
  secondaryBtnText: { color: theme.tertiary, fontWeight: '600', fontSize: 14 },
  listContainer: { paddingHorizontal: 24, paddingBottom: 120, gap: 12 },
  card: {
    backgroundColor: '#0a0a0a', borderRadius: 16, overflow: 'hidden',
    borderWidth: 1, borderColor: 'rgba(255,255,255,0.08)', flexDirection: 'column',
  },
  cardHeader: {
    flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center',
    paddingHorizontal: 16, paddingTop: 16, paddingBottom: 12,
  },
  actionIconsRow: { flexDirection: 'row', gap: 8 },
  actionBtn: {
    padding: 6, backgroundColor: 'rgba(255,255,255,0.05)',
    borderRadius: 6, borderWidth: 1, borderColor: 'rgba(255,255,255,0.05)',
  },
  typeTag: { paddingHorizontal: 10, paddingVertical: 4, borderRadius: 4, borderWidth: 1 },
  typeTagText: { fontSize: 9, fontWeight: '700', textTransform: 'uppercase', letterSpacing: 1 },
  typeTagEvent: { backgroundColor: 'rgba(59,130,246,0.1)', borderColor: 'rgba(59,130,246,0.2)' },
  typeTextEvent: { color: '#60a5fa' },
  typeTagHoliday: { backgroundColor: 'rgba(244,63,94,0.1)', borderColor: 'rgba(244,63,94,0.2)' },
  typeTextHoliday: { color: '#fb7185' },
  typeTagExam: { backgroundColor: 'rgba(245,158,11,0.1)', borderColor: 'rgba(245,158,11,0.2)' },
  typeTextExam: { color: '#fbbf24' },
  typeTagSpecial: { backgroundColor: 'rgba(16,185,129,0.1)', borderColor: 'rgba(16,185,129,0.2)' },
  typeTextSpecial: { color: '#34d399' },
  cardBody: { flexDirection: 'row', paddingHorizontal: 16, paddingBottom: 16, alignItems: 'center', gap: 16 },
  dateBox: {
    width: 56, height: 56, borderRadius: 12, alignItems: 'center', justifyContent: 'center',
    borderWidth: 1, backgroundColor: '#050505', shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 }, shadowOpacity: 0.8, shadowRadius: 2, elevation: 3,
  },
  dateBoxEvent: { borderColor: 'rgba(255,255,255,0.1)' },
  dateTextEvent: { color: '#60a5fa' },
  dateBoxHoliday: { borderColor: 'rgba(255,255,255,0.1)' },
  dateTextHoliday: { color: '#fb7185' },
  dateBoxExam: { borderColor: 'rgba(255,255,255,0.1)' },
  dateTextExam: { color: '#fbbf24' },
  dateBoxSpecial: { borderColor: 'rgba(255,255,255,0.1)' },
  dateTextSpecial: { color: '#34d399' },
  dateMonth: { fontSize: 10, fontWeight: '700', textTransform: 'uppercase' },
  dateDay: { fontSize: 20, fontWeight: '300', color: '#fff', marginTop: 2 },
  contentBox: { flex: 1 },
  eventTitle: { fontSize: 16, fontWeight: '500', color: '#fff', marginBottom: 4 },
  clockRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  clockText: { fontSize: 10, color: theme.outline, fontFamily: 'monospace' },
  emptyText: { color: theme.outline, textAlign: 'center', marginTop: 24, fontStyle: 'italic' },
  modalOverlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.8)', justifyContent: 'center', padding: 16 },
  modalContent: {
    backgroundColor: '#0a0a0a', borderRadius: 24, padding: 24, borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.1)', shadowColor: '#000',
    shadowOffset: { width: 0, height: 10 }, shadowOpacity: 0.5, shadowRadius: 10, elevation: 10,
  },
  modalHeader: {
    flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center',
    marginBottom: 24, paddingBottom: 16, borderBottomWidth: 1, borderBottomColor: 'rgba(255,255,255,0.05)',
  },
  modalTitle: { fontSize: 18, fontWeight: '600', color: '#fff' },
  modalCloseBtn: { padding: 8, backgroundColor: 'rgba(255,255,255,0.05)', borderRadius: 20 },
  formGroup: { marginBottom: 16 },
  label: {
    fontSize: 10, color: theme.outline, marginBottom: 8,
    textTransform: 'uppercase', fontWeight: '600', letterSpacing: 1,
  },
  input: {
    backgroundColor: 'rgba(255,255,255,0.03)', borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.08)', borderRadius: 8, padding: 12,
    color: theme.onBackground, fontSize: 14,
  },
  chipsContainer: { gap: 8 },
  typeChip: {
    paddingHorizontal: 16, paddingVertical: 10, borderRadius: 8,
    backgroundColor: 'rgba(255,255,255,0.05)', borderWidth: 1, borderColor: 'rgba(255,255,255,0.05)',
  },
  typeChipActive: { backgroundColor: 'rgba(16,185,129,0.15)', borderColor: 'rgba(16,185,129,0.3)' },
  typeChipText: { color: theme.outline, fontSize: 14, fontWeight: '500' },
  typeChipTextActive: { color: '#34d399', fontWeight: '600' },
  modalFooter: {
    flexDirection: 'row', justifyContent: 'flex-end', alignItems: 'center',
    gap: 16, marginTop: 24, paddingTop: 16,
    borderTopWidth: 1, borderTopColor: 'rgba(255,255,255,0.05)',
  },
  cancelBtnText: { color: theme.outline, fontSize: 14, fontWeight: '500' },
  submitBtn: { backgroundColor: '#059669', paddingHorizontal: 20, paddingVertical: 12, borderRadius: 8 },
  submitBtnText: { color: '#000', fontWeight: '600', fontSize: 14 },
});
