import React, { useState, useEffect } from 'react';
import { 
  View, Text, StyleSheet, FlatList, TouchableOpacity, 
  ActivityIndicator, ScrollView, Modal, TextInput, Alert, Platform 
} from 'react-native';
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

export default function NotificationsTab({ navigation }) {
  const [notifications, setNotifications] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [currentUser, setCurrentUser] = useState(null);

  // Modal State
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const [form, setForm] = useState({
    target_audience: 'All',
    message_type: 'Info',
    message: ''
  });

  useEffect(() => {
    loadUserAndNotifications();
  }, []);

  const loadUserAndNotifications = async () => {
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
        const { data } = await supabase
          .from('system_notifications')
          .select('*')
          .eq('school_id', user.school_id)
          .eq('sender_id', user.id)
          .order('created_at', { ascending: false });
        
        if (data) setNotifications(data);
      }
    } catch (error) {
      console.error(error);
    } finally {
      setIsLoading(false);
    }
  };

  const handleOpenModal = () => {
    setEditingId(null);
    setForm({
      target_audience: 'All',
      message_type: 'Info',
      message: ''
    });
    setIsModalOpen(true);
  };

  const handleEdit = (item) => {
    setEditingId(item.id);
    setForm({
      target_audience: item.target_roles?.[0] || 'All',
      message_type: item.message_type,
      message: item.message
    });
    setIsModalOpen(true);
  };

  const handleSubmit = async () => {
    if (!form.message.trim()) return;
    setIsSubmitting(true);
    try {
      if (editingId) {
        const { error } = await supabase.from('system_notifications')
          .update({
            target_roles: [form.target_audience],
            message_type: form.message_type,
            message: form.message
          })
          .eq('id', editingId);
        if (error) throw error;
      } else {
        const { error } = await supabase.from('system_notifications').insert([{
          school_id: currentUser.school_id,
          sender_id: currentUser.id,
          sender_role: currentUser.role,
          sender_name: currentUser.username,
          target_roles: [form.target_audience],
          message_type: form.message_type,
          message: form.message
        }]);
        if (error) throw error;
      }
      await loadUserAndNotifications();
      setIsModalOpen(false);
    } catch (e) {
      Alert.alert('Error', e.message);
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleDelete = (id) => {
    Alert.alert("Delete Broadcast", "Are you sure you want to delete this broadcast?", [
      { text: "Cancel", style: "cancel" },
      { text: "Delete", style: "destructive", onPress: async () => {
        await supabase.from('system_notifications').delete().eq('id', id);
        setNotifications(notifications.filter(n => n.id !== id));
      }}
    ]);
  };

  const renderNotification = ({ item, index }) => {
    const isAlert = item.message_type === 'Alert';
    const isWarning = item.message_type === 'Warning';
    const isSuccess = item.message_type === 'Success' || item.message_type === 'Appreciation';
    
    let iconName = 'info';
    let iconColor = theme.primary;
    let bgStyle = {};

    if (isAlert) { 
      iconName = 'alert-triangle'; 
      iconColor = theme.error; 
      bgStyle = { backgroundColor: 'rgba(255, 180, 171, 0.05)', borderColor: 'rgba(255, 180, 171, 0.2)' };
    } else if (isWarning) {
      iconName = 'alert-triangle'; 
      iconColor = theme.tertiary; 
      bgStyle = { backgroundColor: 'rgba(255, 185, 95, 0.05)', borderColor: 'rgba(255, 185, 95, 0.2)' };
    } else if (isSuccess) { 
      iconName = 'check-circle'; 
      iconColor = theme.secondaryFixed; 
      bgStyle = { backgroundColor: 'rgba(78, 222, 163, 0.05)', borderColor: 'rgba(78, 222, 163, 0.2)' };
    } else {
      bgStyle = { backgroundColor: 'rgba(195, 192, 255, 0.05)', borderColor: 'rgba(195, 192, 255, 0.2)' };
    }

    const target = item.target_roles?.[0] || 'All';

    return (
      <Animated.View entering={FadeInUp.delay(index * 50).springify()}>
        <View style={[styles.card, bgStyle]}>
          <View style={styles.cardHeader}>
            <View style={styles.headerLeft}>
              <View style={[styles.iconBox, { backgroundColor: `${iconColor}20`, borderColor: `${iconColor}40`, borderWidth: 1 }]}>
                <Feather name={iconName} size={18} color={iconColor} />
              </View>
              <View>
                <View style={{flexDirection: 'row', alignItems: 'center', gap: 6}}>
                  <Text style={styles.typeText}>{item.message_type}</Text>
                  <View style={styles.targetBadge}>
                    <Text style={styles.targetBadgeText}>TARGET: {target.toUpperCase()}</Text>
                  </View>
                </View>
                <View style={{flexDirection: 'row', alignItems: 'center', gap: 4, marginTop: 4}}>
                  <Feather name="clock" size={10} color={theme.outline} />
                  <Text style={styles.timeText}>
                    {new Date(item.created_at).toLocaleString('en-US', { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' })}
                  </Text>
                </View>
              </View>
            </View>
            <View style={styles.actionButtons}>
              <TouchableOpacity style={styles.actionBtn} onPress={() => handleEdit(item)}>
                <Feather name="edit-2" size={16} color={theme.outline} />
              </TouchableOpacity>
              <TouchableOpacity style={styles.actionBtn} onPress={() => handleDelete(item.id)}>
                <Feather name="trash-2" size={16} color={theme.outline} />
              </TouchableOpacity>
            </View>
          </View>
          <Text style={styles.messageText}>{item.message}</Text>
        </View>
      </Animated.View>
    );
  };

  return (
    <SafeAreaView style={styles.container}>
      <View style={styles.appBar}>
        <View style={styles.appBarLeft}>
          <Text style={styles.appBarTitle}>Schoolo</Text>
        </View>
        <TouchableOpacity onPress={() => {
          Alert.alert("Sign Out", "Are you sure you want to log out?", [
            { text: "Cancel", style: "cancel" },
            { text: "Log Out", style: "destructive", onPress: async () => {
              await AsyncStorage.removeItem('currentUser');
              navigation.replace('Authentication');
            }}
          ]);
        }}>
          <MaterialIcons name="logout" size={24} color={theme.error || '#ffb4ab'} />
        </TouchableOpacity>
      </View>

      <ScrollView contentContainerStyle={styles.scrollContent} showsVerticalScrollIndicator={false}>
        <View style={styles.header}>
          <Text style={styles.pageTitle}>
            <Feather name="message-square" size={28} color={theme.primary} /> Global Broadcast Station
          </Text>
          <Text style={styles.pageSubtitle}>
            Transmit system-wide alerts, operational warnings, and commendations directly to specific ecosystem categories.
          </Text>
        </View>

        {isLoading ? (
          <ActivityIndicator size="large" color={theme.primary} style={{ marginTop: 50 }} />
        ) : (
          <FlatList 
            data={notifications}
            keyExtractor={item => item.id}
            renderItem={renderNotification}
            scrollEnabled={false}
            contentContainerStyle={styles.listContainer}
            ListEmptyComponent={
              <View style={styles.emptyContainer}>
                <Feather name="message-square" size={40} color={theme.outline} style={{marginBottom: 16}} />
                <Text style={styles.emptyText}>No historical broadcasts found in the telemetry logs.</Text>
              </View>
            }
          />
        )}
      </ScrollView>

      {/* FAB to Compose */}
      <TouchableOpacity style={styles.fab} onPress={handleOpenModal}>
        <Feather name="send" size={24} color="#000" />
      </TouchableOpacity>

      {/* Compose/Edit Modal */}
      <Modal visible={isModalOpen} transparent animationType="slide">
        <View style={styles.modalOverlay}>
          <View style={styles.modalContent}>
            <View style={styles.modalHeader}>
              <View style={{flexDirection: 'row', alignItems: 'center', gap: 10}}>
                <View style={[styles.pulseDot, editingId ? {backgroundColor: theme.tertiary} : {backgroundColor: theme.primary}]} />
                <Text style={styles.modalTitle}>{editingId ? 'Edit Transmission' : 'New Transmission'}</Text>
              </View>
              <TouchableOpacity onPress={() => setIsModalOpen(false)}>
                <Feather name="x" size={24} color={theme.outline} />
              </TouchableOpacity>
            </View>

            <View style={styles.formGroup}>
              <Text style={styles.label}>Target Audience</Text>
              <View style={styles.chipRow}>
                {['All', 'Teachers', 'Students', 'Parents'].map(aud => (
                  <TouchableOpacity 
                    key={aud} 
                    style={[styles.chip, form.target_audience === aud && styles.chipActive]}
                    onPress={() => setForm({...form, target_audience: aud})}
                  >
                    <Text style={[styles.chipText, form.target_audience === aud && styles.chipTextActive]}>{aud}</Text>
                  </TouchableOpacity>
                ))}
              </View>
            </View>

            <View style={styles.formGroup}>
              <Text style={styles.label}>Protocol / Type</Text>
              <View style={styles.chipRow}>
                {['Info', 'Appreciation', 'Warning', 'Alert'].map(type => (
                  <TouchableOpacity 
                    key={type} 
                    style={[styles.chip, form.message_type === type && styles.chipActive]}
                    onPress={() => setForm({...form, message_type: type})}
                  >
                    <Text style={[styles.chipText, form.message_type === type && styles.chipTextActive]}>{type}</Text>
                  </TouchableOpacity>
                ))}
              </View>
            </View>

            <View style={styles.formGroup}>
              <Text style={styles.label}>Transmission Payload</Text>
              <TextInput 
                style={[styles.input, styles.textArea]}
                placeholder="Enter broadcast message..."
                placeholderTextColor={theme.outline}
                value={form.message}
                onChangeText={t => setForm({...form, message: t})}
                multiline
                numberOfLines={4}
              />
            </View>

            <TouchableOpacity 
              style={[
                styles.submitBtn, 
                isSubmitting && { opacity: 0.7 }, 
                editingId && { backgroundColor: theme.tertiary },
                (!form.message.trim()) && { opacity: 0.5 }
              ]} 
              onPress={handleSubmit}
              disabled={isSubmitting || !form.message.trim()}
            >
              <Feather name={editingId ? "edit-2" : "send"} size={18} color="#000" style={{marginRight: 8}} />
              <Text style={styles.submitBtnText}>
                {isSubmitting ? (editingId ? 'Updating...' : 'Transmitting...') : (editingId ? 'Update Broadcast' : 'Initiate Broadcast')}
              </Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: theme.background,
  },
  appBar: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 24,
    height: 64,
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(255,255,255,0.05)',
  },
  appBarLeft: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  appBarTitle: {
    fontSize: 24,
    fontWeight: '700',
    color: theme.primary,
    letterSpacing: -0.5,
  },
  scrollContent: {
    paddingTop: 24,
    paddingBottom: 120,
  },
  header: {
    paddingHorizontal: 24,
    marginBottom: 24,
  },
  pageTitle: {
    fontSize: 28,
    fontWeight: '300',
    color: '#fff',
    letterSpacing: -0.5,
    flexDirection: 'row',
    alignItems: 'center',
  },
  pageSubtitle: {
    fontSize: 14,
    color: theme.outline,
    marginTop: 8,
    lineHeight: 20,
  },
  listContainer: {
    paddingHorizontal: 24,
    gap: 16,
  },
  card: {
    borderRadius: 20,
    padding: 20,
    borderWidth: 1,
  },
  cardHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    marginBottom: 16,
  },
  headerLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  iconBox: {
    width: 38,
    height: 38,
    borderRadius: 19,
    alignItems: 'center',
    justifyContent: 'center',
  },
  typeText: {
    fontSize: 13,
    fontWeight: '700',
    color: '#fff',
    textTransform: 'uppercase',
    letterSpacing: 0.5,
  },
  targetBadge: {
    backgroundColor: 'rgba(0,0,0,0.4)',
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 4,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.05)',
  },
  targetBadgeText: {
    fontSize: 10,
    color: theme.outline,
    fontFamily: Platform.OS === 'ios' ? 'Menlo' : 'monospace',
  },
  timeText: {
    fontSize: 11,
    color: theme.outline,
    fontFamily: Platform.OS === 'ios' ? 'Menlo' : 'monospace',
  },
  messageText: {
    fontSize: 14,
    color: '#e5e5e5',
    lineHeight: 22,
    fontWeight: '300',
  },
  actionButtons: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  actionBtn: {
    padding: 8,
    backgroundColor: 'rgba(0,0,0,0.2)',
    borderRadius: 8,
  },
  emptyContainer: {
    backgroundColor: '#0a0a0a',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.05)',
    borderStyle: 'dashed',
    borderRadius: 24,
    padding: 40,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 20,
  },
  emptyText: {
    color: theme.outline,
    textAlign: 'center',
    fontSize: 14,
  },
  fab: {
    position: 'absolute',
    bottom: 100,
    right: 24,
    width: 64,
    height: 64,
    borderRadius: 32,
    backgroundColor: theme.primary,
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: theme.primary,
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.4,
    shadowRadius: 16,
    elevation: 8,
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.7)',
    justifyContent: 'center',
    padding: 20,
  },
  modalContent: {
    backgroundColor: '#0f0f0f',
    borderRadius: 28,
    padding: 24,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.1)',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 20 },
    shadowOpacity: 0.5,
    shadowRadius: 30,
    elevation: 20,
  },
  modalHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 24,
  },
  modalTitle: {
    fontSize: 18,
    fontWeight: '600',
    color: '#fff',
  },
  pulseDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
  },
  formGroup: {
    marginBottom: 20,
  },
  label: {
    fontSize: 10,
    color: theme.outline,
    marginBottom: 10,
    textTransform: 'uppercase',
    fontWeight: '700',
    letterSpacing: 1,
  },
  chipRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  chip: {
    backgroundColor: '#1c1b1b',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.05)',
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderRadius: 20,
  },
  chipActive: {
    backgroundColor: 'rgba(195, 192, 255, 0.1)',
    borderColor: theme.primary,
  },
  chipText: {
    color: theme.outline,
    fontSize: 13,
    fontWeight: '500',
  },
  chipTextActive: {
    color: theme.primary,
    fontWeight: '600',
  },
  input: {
    backgroundColor: '#050505',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.1)',
    borderRadius: 16,
    padding: 16,
    color: theme.onBackground,
    fontSize: 15,
  },
  textArea: {
    height: 120,
    textAlignVertical: 'top',
    lineHeight: 22,
  },
  submitBtn: {
    backgroundColor: theme.primary,
    padding: 16,
    borderRadius: 16,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 8,
    shadowColor: theme.primary,
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.2,
    shadowRadius: 8,
  },
  submitBtnText: {
    color: '#000',
    fontWeight: '600',
    fontSize: 15,
  }
});
