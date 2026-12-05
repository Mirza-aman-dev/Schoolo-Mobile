import React, { useState, useEffect, useContext } from 'react';
import { 
  View, Text, StyleSheet, ScrollView, TouchableOpacity, ActivityIndicator 
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useBottomTabBarHeight } from '@react-navigation/bottom-tabs';
import { Feather } from '@expo/vector-icons';
import { supabase } from '../../lib/supabase';
import Animated, { FadeInUp, FadeIn, FadeOut } from 'react-native-reanimated';
import { LinearGradient } from 'expo-linear-gradient';

import { ParentContext } from '../../context/ParentContext';

const theme = {
  background: '#131313',
  primary: '#06b6d4', // Cyan/Blue for Broadcasts
  surface: '#1c1b1b',
  onSurface: '#e5e2e1',
  onSurfaceVariant: '#a1a1aa',
  emerald: '#10b981',
  rose: '#f43f5e',
  blue: '#3b82f6',
  border: 'rgba(255,255,255,0.05)'
};

export default function ParentBroadcasts() {
  const insets = useSafeAreaInsets();
  const tabBarHeight = useBottomTabBarHeight();
  
  const { currentUser, selectedChild } = useContext(ParentContext);
  
  const [isLoading, setIsLoading] = useState(true);
  const [broadcasts, setBroadcasts] = useState([]);
  const [filterType, setFilterType] = useState('All');

  useEffect(() => {
    if (selectedChild && currentUser?.school_id) {
        fetchBroadcasts();
    }
  }, [selectedChild, currentUser]);

  const fetchBroadcasts = async () => {
    setIsLoading(true);
    setFilterType('All');
    
    try {
        const { data: messages, error } = await supabase
            .from('system_notifications')
            .select('*')
            .eq('school_id', currentUser.school_id)
            .order('created_at', { ascending: false });

        if (!error && messages) {
            const relevant = messages.filter(n => {
                const roles = n.target_roles || [];
                const hasParentRole = roles.includes('All') || roles.includes('Parent') || roles.includes('Parents');

                if (!hasParentRole) return false;
                
                // 1. User Match (Targeted to this specific child)
                if (n.target_user_id) {
                    return n.target_user_id === selectedChild.id;
                }
                
                // 2. Class Match (Targeted to this child's class)
                if (n.target_class_id) {
                    return n.target_class_id === selectedChild.class_id;
                }
                
                // 3. Global Match
                return true;
            });
            setBroadcasts(relevant);
        }
    } catch (err) {
        console.error("Error fetching broadcasts:", err);
    }
    
    setIsLoading(false);
  };

  const filteredBroadcasts = filterType === 'All' 
    ? broadcasts 
    : broadcasts.filter(b => b.message_type === filterType);
    
  if (!selectedChild) {
     return (
        <View style={[styles.container, { justifyContent: 'center', alignItems: 'center' }]}>
            <Text style={{color: theme.onSurfaceVariant}}>No child selected.</Text>
        </View>
     );
  }

  if (isLoading) {
    return (
      <View style={[styles.container, { justifyContent: 'center', alignItems: 'center' }]}>
        <ActivityIndicator size="large" color={theme.primary} />
        <Text style={{color: theme.onSurfaceVariant, marginTop: 12}}>Syncing communications hub...</Text>
      </View>
    );
  }

  return (
    <View style={styles.container}>
      <Animated.ScrollView 
        entering={FadeIn} exiting={FadeOut}
        contentContainerStyle={[styles.scrollContent, { paddingTop: Math.max(insets.top, 16) + 110, paddingBottom: tabBarHeight + 20 }]}
        showsVerticalScrollIndicator={false}
      >
        
        {/* 1. HERO HEADER */}
        <Animated.View entering={FadeInUp.delay(100)} style={styles.heroCard}>
           <View style={styles.heroBgIconWrap}>
              <Feather name="bell" size={140} color={theme.primary} style={styles.heroBgIcon} />
           </View>
           
           <View style={styles.heroContent}>
              <View style={{ flex: 1 }}>
                 <View style={styles.heroBadge}>
                    <Text style={styles.heroBadgeText}>Class {selectedChild.classes?.class_name || 'N/A'} Feed</Text>
                 </View>
                 <View style={styles.heroTitleRow}>
                    <Feather name="bell" size={24} color={theme.primary} />
                    <Text style={styles.heroTitle}>Faculty Broadcasts</Text>
                 </View>
                 <Text style={styles.heroSubtitle}>
                    Official announcements, assignment details, and urgent alerts broadcasted directly to your child's class.
                 </Text>
              </View>
              
              <View style={styles.statsBox}>
                 <Text style={styles.statsNum}>{broadcasts.length}</Text>
                 <Text style={styles.statsLabel}>TOTAL</Text>
                 <Text style={styles.statsLabel}>BROADCASTS</Text>
              </View>
           </View>
        </Animated.View>

        {/* 2. FILTER CONTROLS */}
        <Animated.View entering={FadeInUp.delay(200)} style={styles.filterContainer}>
           <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ paddingHorizontal: 4 }}>
              {['All', 'General', 'Assignment', 'Alert'].map((type, index) => {
                 const isActive = filterType === type;
                 return (
                    <TouchableOpacity 
                       key={index} 
                       onPress={() => setFilterType(type)}
                       style={[styles.filterBtn, isActive && styles.filterBtnActive]}
                    >
                       <Text style={[styles.filterBtnText, isActive && styles.filterBtnTextActive]}>{type}</Text>
                    </TouchableOpacity>
                 );
              })}
           </ScrollView>
        </Animated.View>

        {/* 3. BROADCASTS FEED */}
        <Animated.View entering={FadeInUp.delay(300)} style={styles.feedContainer}>
           {filteredBroadcasts.length === 0 ? (
              <View style={styles.emptyState}>
                 <Feather name="bell" size={40} color={theme.onSurfaceVariant} style={{opacity: 0.5, marginBottom: 16}} />
                 <Text style={styles.emptyTitle}>Inbox Clear</Text>
                 <Text style={styles.emptySub}>No {filterType !== 'All' ? filterType.toLowerCase() : ''} broadcasts have been transmitted.</Text>
              </View>
           ) : (
              filteredBroadcasts.map((broadcast, index) => {
                 let typeColor = theme.blue;
                 let typeBg = 'rgba(59, 130, 246, 0.1)';
                 let typeBorder = 'rgba(59, 130, 246, 0.5)';
                 let Icon = 'info';
                 let cardBorder = theme.border;
                 
                 if (broadcast.message_type === 'Alert') {
                     typeColor = theme.rose;
                     typeBg = 'rgba(244, 63, 94, 0.1)';
                     typeBorder = 'rgba(244, 63, 94, 0.5)';
                     Icon = 'alert-circle';
                     cardBorder = 'rgba(244, 63, 94, 0.2)';
                 } else if (broadcast.message_type === 'Assignment') {
                     typeColor = theme.emerald;
                     typeBg = 'rgba(16, 185, 129, 0.1)';
                     typeBorder = 'rgba(16, 185, 129, 0.5)';
                     Icon = 'book-open';
                     cardBorder = 'rgba(16, 185, 129, 0.2)';
                 }

                 return (
                    <Animated.View 
                       key={broadcast.id} 
                       entering={FadeInUp.delay(400 + (index * 100))}
                       style={[styles.broadcastCard, { borderColor: cardBorder }]}
                    >
                       <View style={styles.cardHeaderRow}>
                          <View style={styles.cardHeaderLeft}>
                             <View style={[styles.iconWrap, { backgroundColor: typeBg, borderColor: typeBorder }]}>
                                <Feather name={Icon} size={16} color={typeColor} />
                             </View>
                             <View>
                                <View style={[styles.typeBadge, { borderColor: typeBorder }]}>
                                   <Text style={[styles.typeBadgeText, { color: typeColor }]}>{broadcast.message_type}</Text>
                                </View>
                                <Text style={styles.senderText}>
                                   From: <Text style={styles.senderName}>{broadcast.sender_name}</Text> <Text style={styles.senderRole}>({broadcast.sender_role})</Text>
                                </Text>
                             </View>
                          </View>
                          <Text style={styles.dateText}>
                             {new Date(broadcast.created_at).toLocaleString('en-US', { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' })}
                          </Text>
                       </View>

                       <View style={styles.messageBox}>
                          <Text style={styles.messageText}>{broadcast.message}</Text>
                       </View>
                    </Animated.View>
                 );
              })
           )}
        </Animated.View>

      </Animated.ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: theme.background },
  scrollContent: { paddingHorizontal: 20 },
  
  heroCard: { 
    borderRadius: 24, borderWidth: 1, borderColor: theme.border, 
    padding: 24, marginBottom: 20, overflow: 'hidden',
    backgroundColor: '#0a0a0a'
  },
  heroBgIconWrap: { position: 'absolute', right: -30, top: -20, opacity: 0.05 },
  heroBgIcon: { transform: [{ rotate: '15deg' }] },
  heroContent: { flexDirection: 'row', gap: 16, alignItems: 'center' },
  heroBadge: { 
    alignSelf: 'flex-start', paddingHorizontal: 12, paddingVertical: 4, 
    borderRadius: 16, backgroundColor: 'rgba(6, 182, 212, 0.1)', 
    borderWidth: 1, borderColor: 'rgba(6, 182, 212, 0.3)', marginBottom: 12 
  },
  heroBadgeText: { color: theme.primary, fontSize: 10, fontWeight: 'bold', letterSpacing: 1, textTransform: 'uppercase' },
  heroTitleRow: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 8 },
  heroTitle: { fontSize: 22, fontWeight: '300', color: '#fff' },
  heroSubtitle: { fontSize: 12, color: theme.onSurfaceVariant, lineHeight: 18 },

  statsBox: { backgroundColor: '#050505', borderWidth: 1, borderColor: theme.border, borderRadius: 16, paddingVertical: 16, paddingHorizontal: 12, alignItems: 'center', minWidth: 90 },
  statsNum: { fontSize: 28, fontWeight: '300', color: theme.primary, marginBottom: 4 },
  statsLabel: { fontSize: 8, color: theme.onSurfaceVariant, fontWeight: 'bold', letterSpacing: 1, textAlign: 'center' },

  filterContainer: { borderBottomWidth: 1, borderColor: 'rgba(255,255,255,0.05)', paddingBottom: 16, marginBottom: 20 },
  filterBtn: { paddingHorizontal: 16, paddingVertical: 8, borderRadius: 20, marginRight: 8, backgroundColor: 'transparent', borderWidth: 1, borderColor: theme.border },
  filterBtnActive: { backgroundColor: theme.surfaceContainer, borderColor: 'rgba(255,255,255,0.2)' },
  filterBtnText: { color: theme.onSurfaceVariant, fontSize: 13, fontWeight: '500' },
  filterBtnTextActive: { color: '#fff', fontWeight: '600' },

  feedContainer: { paddingBottom: 20 },
  emptyState: { backgroundColor: '#0a0a0a', borderWidth: 1, borderColor: theme.border, borderStyle: 'dashed', borderRadius: 24, padding: 32, alignItems: 'center' },
  emptyTitle: { color: '#fff', fontSize: 16, fontWeight: '500', marginBottom: 8 },
  emptySub: { color: theme.onSurfaceVariant, fontSize: 13, textAlign: 'center', lineHeight: 20 },

  broadcastCard: { backgroundColor: '#0a0a0a', borderWidth: 1, borderRadius: 24, padding: 20, marginBottom: 16 },
  cardHeaderRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 16, gap: 10 },
  cardHeaderLeft: { flexDirection: 'row', alignItems: 'center', gap: 12, flex: 1 },
  iconWrap: { width: 40, height: 40, borderRadius: 20, borderWidth: 1, justifyContent: 'center', alignItems: 'center' },
  
  typeBadge: { alignSelf: 'flex-start', paddingHorizontal: 6, paddingVertical: 2, borderRadius: 6, borderWidth: 1, marginBottom: 6 },
  typeBadgeText: { fontSize: 8, fontWeight: 'bold', letterSpacing: 1, textTransform: 'uppercase' },
  
  senderText: { fontSize: 11, color: theme.onSurfaceVariant },
  senderName: { color: '#fff', fontWeight: '500' },
  senderRole: { color: theme.onSurfaceVariant },
  
  dateText: { color: theme.onSurfaceVariant, fontSize: 10, fontFamily: 'Courier', marginTop: 4 },
  
  messageBox: { backgroundColor: '#050505', borderWidth: 1, borderColor: 'rgba(255,255,255,0.03)', borderRadius: 16, padding: 16, marginLeft: 0 },
  messageText: { fontSize: 14, color: '#e5e5e5', lineHeight: 22 }
});
