import React, { useState, useEffect } from 'react';
import { 
  View, Text, StyleSheet, TextInput, FlatList, TouchableOpacity, 
  ActivityIndicator, ScrollView, Modal 
, Alert } from 'react-native';
import { Feather, MaterialIcons } from '@expo/vector-icons';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { supabase } from '../../lib/supabase';
import Animated, { FadeInUp, SlideInDown, SlideOutDown } from 'react-native-reanimated';
import { SafeAreaView } from 'react-native-safe-area-context';

const theme = {
  background: '#131313',
  surface: '#1c1b1b',
  primary: '#c3c0ff',
  onBackground: '#e5e2e1',
  outline: '#918fa1',
  secondaryFixed: '#4edea3',
  glass: 'rgba(31, 31, 31, 0.8)',
};

export default function ParentsTab({ navigation }) {
  const [parents, setParents] = useState([]);
  const [students, setStudents] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  
  const [selectedParent, setSelectedParent] = useState(null);
  const [isInspectorVisible, setIsInspectorVisible] = useState(false);

  useEffect(() => {
    loadData();
  }, []);

  const loadData = async () => {
    setIsLoading(true);
    try {
      const userStr = await AsyncStorage.getItem('currentUser');
      if (userStr) {
        const user = JSON.parse(userStr);
        
        const [parentsData, studentsData] = await Promise.all([
          supabase.from('parents').select('*').eq('school_id', user.school_id),
          supabase.from('students').select('*, classes(class_name)').eq('school_id', user.school_id)
        ]);

        if (parentsData.data) setParents(parentsData.data);
        if (studentsData.data) setStudents(studentsData.data);
      }
    } catch (error) {
      console.error(error);
    } finally {
      setIsLoading(false);
    }
  };

  const getKidsForParent = (parent) => {
    return students.filter(s => 
      (parent.student_id && String(parent.student_id) === String(s.id)) || 
      (s.parent_id && String(s.parent_id) === String(parent.id))
    );
  };

  const filteredParents = parents.filter(p => {
    const q = searchQuery.toLowerCase();
    const nameStr = (p.parent_names || p.username || "").toLowerCase();
    const phoneStr = (p.contact_number || "").toLowerCase();
    const kids = getKidsForParent(p);
    
    return !q || nameStr.includes(q) || phoneStr.includes(q) || kids.some(k => (k.full_name || "").toLowerCase().includes(q));
  });

  const inspectParent = (parent) => {
    setSelectedParent(parent);
    setIsInspectorVisible(true);
  };

  const renderParentCard = ({ item, index }) => {
    const kids = getKidsForParent(item);
    const parentName = item.parent_names || item.username || 'Guardian';

    return (
      <Animated.View entering={FadeInUp.delay(index * 50).springify()}>
        <TouchableOpacity style={styles.card} onPress={() => inspectParent(item)}>
          <View style={styles.cardLeft}>
            <View style={styles.avatarPlaceholder}>
              <Text style={styles.avatarText}>{parentName.charAt(0).toUpperCase()}</Text>
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.parentName} numberOfLines={1}>{parentName}</Text>
              <Text style={styles.parentMeta} numberOfLines={1}>
                {item.contact_number || 'No contact'} • {kids.length} ward{kids.length !== 1 ? 's' : ''}
              </Text>
            </View>
          </View>
          <Feather name="chevron-right" size={20} color={theme.outline} style={styles.actionIcon} />
        </TouchableOpacity>
      </Animated.View>
    );
  };

  return (
    <SafeAreaView style={styles.container}>
      <ScrollView contentContainerStyle={styles.scrollContent} showsVerticalScrollIndicator={false}>
        <View style={styles.header}>
          <Text style={styles.pageTitle}>Parents Directory</Text>

          <View style={styles.searchContainer}>
            <Feather name="search" size={20} color={theme.outline} style={styles.searchIcon} />
            <TextInput
              style={styles.searchInput}
              placeholder="Search parents or wards..."
              placeholderTextColor={theme.outline}
              value={searchQuery}
              onChangeText={setSearchQuery}
            />
          </View>
        </View>

        {isLoading ? (
          <ActivityIndicator size="large" color={theme.primary} style={{ marginTop: 50 }} />
        ) : (
          <FlatList
            data={filteredParents}
            keyExtractor={item => item.id}
            renderItem={renderParentCard}
            scrollEnabled={false}
            contentContainerStyle={styles.listContainer}
            ListEmptyComponent={<Text style={styles.emptyText}>No parents found.</Text>}
          />
        )}
      </ScrollView>

      {/* Parent Inspector Drawer */}
      <Modal visible={isInspectorVisible} transparent animationType="none" onRequestClose={() => setIsInspectorVisible(false)}>
        <View style={styles.modalOverlay}>
          <TouchableOpacity style={{ flex: 1 }} onPress={() => setIsInspectorVisible(false)} />
          <Animated.View entering={SlideInDown} exiting={SlideOutDown} style={styles.bottomSheet}>
            {selectedParent && (() => {
              const kids = getKidsForParent(selectedParent);
              const parentName = selectedParent.parent_names || selectedParent.username || 'Guardian';
              return (
                <View style={styles.sheetContent}>
                  <View style={styles.sheetHeader}>
                    <View style={styles.sheetHeaderLeft}>
                      <View style={styles.avatarPlaceholderLarge}>
                        <Text style={styles.avatarTextLarge}>{parentName.charAt(0).toUpperCase()}</Text>
                      </View>
                      <View>
                        <Text style={styles.sheetTitle}>{parentName}</Text>
                        <Text style={styles.sheetSubtitle}>{selectedParent.contact_number || 'No contact info'}</Text>
                      </View>
                    </View>
                    <TouchableOpacity onPress={() => setIsInspectorVisible(false)}>
                      <Feather name="x" size={24} color={theme.outline} />
                    </TouchableOpacity>
                  </View>

                  <ScrollView style={styles.sheetScroll} showsVerticalScrollIndicator={false}>
                    <Text style={styles.sectionTitle}>Registered Wards</Text>
                    {kids.length === 0 ? (
                      <Text style={styles.emptyText}>No wards assigned to this guardian.</Text>
                    ) : (
                      kids.map(kid => (
                        <View key={kid.id} style={styles.wardCard}>
                          <View style={styles.wardAvatar}>
                            <Text style={styles.wardAvatarText}>{kid.full_name.charAt(0)}</Text>
                          </View>
                          <View style={styles.wardInfo}>
                            <Text style={styles.wardName}>{kid.full_name}</Text>
                            <Text style={styles.wardMeta}>Grade {kid.classes?.class_name || '?'} • ID: {kid.enrollment_number}</Text>
                          </View>
                        </View>
                      ))
                    )}
                  </ScrollView>
                </View>
              );
            })()}
          </Animated.View>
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
    paddingHorizontal: 24,
    paddingTop: 110,
    paddingBottom: 120, // space for tab bar
  },
  header: {
    marginBottom: 24,
    gap: 16,
  },
  pageTitle: {
    fontSize: 32,
    fontWeight: '700',
    color: theme.onBackground,
  },
  searchContainer: {
    position: 'relative',
    justifyContent: 'center',
  },
  searchIcon: {
    position: 'absolute',
    left: 16,
    zIndex: 1,
  },
  searchInput: {
    backgroundColor: '#0A0A0A',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.05)',
    borderRadius: 30,
    height: 48,
    paddingLeft: 48,
    paddingRight: 16,
    color: theme.onBackground,
    fontSize: 16,
  },
  listContainer: {
    gap: 16,
  },
  card: {
    backgroundColor: theme.glass,
    borderRadius: 16,
    padding: 16,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.05)',
  },
  cardLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 16,
    flex: 1,
  },
  avatarPlaceholder: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: theme.surface,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.1)',
  },
  avatarText: {
    color: theme.primary,
    fontSize: 18,
    fontWeight: '600',
  },
  parentName: {
    fontSize: 16,
    fontWeight: '600',
    color: theme.onBackground,
  },
  parentMeta: {
    fontSize: 13,
    color: theme.outline,
    marginTop: 2,
  },
  actionIcon: {
    paddingLeft: 12,
  },
  emptyText: {
    color: theme.outline,
    textAlign: 'center',
    marginTop: 24,
    fontStyle: 'italic',
  },
  // Modal Styles
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.6)',
    justifyContent: 'flex-end',
  },
  bottomSheet: {
    backgroundColor: '#0a0a0a',
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    height: '60%',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.05)',
    borderBottomWidth: 0,
  },
  sheetContent: {
    flex: 1,
    padding: 24,
  },
  sheetHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    marginBottom: 24,
  },
  sheetHeaderLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 16,
  },
  avatarPlaceholderLarge: {
    width: 56,
    height: 56,
    borderRadius: 28,
    backgroundColor: theme.surface,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.1)',
  },
  avatarTextLarge: {
    color: theme.primary,
    fontSize: 24,
    fontWeight: '600',
  },
  sheetTitle: {
    fontSize: 20,
    fontWeight: '600',
    color: theme.onBackground,
  },
  sheetSubtitle: {
    fontSize: 13,
    color: theme.outline,
    marginTop: 4,
  },
  sheetScroll: {
    flex: 1,
  },
  sectionTitle: {
    fontSize: 14,
    fontWeight: '600',
    color: theme.onBackground,
    marginBottom: 16,
  },
  wardCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    backgroundColor: '#111',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.05)',
    borderRadius: 12,
    padding: 12,
    marginBottom: 12,
  },
  wardAvatar: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: 'rgba(255,255,255,0.05)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  wardAvatarText: {
    color: theme.onBackground,
    fontSize: 16,
    fontWeight: '600',
  },
  wardInfo: {
    flex: 1,
  },
  wardName: {
    color: theme.onBackground,
    fontSize: 15,
    fontWeight: '500',
  },
  wardMeta: {
    color: theme.outline,
    fontSize: 12,
    marginTop: 2,
  }
});
