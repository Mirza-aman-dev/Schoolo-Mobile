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
  primary: '#ffb95f', // Amber/Gold
  surface: '#1c1b1b',
  onSurface: '#e5e2e1',
  onSurfaceVariant: '#a1a1aa',
  emerald: '#10b981',
  amber: '#f59e0b',
  rose: '#f43f5e',
  blue: '#3b82f6',
  border: 'rgba(255,255,255,0.05)'
};

export default function ParentBehavior() {
  const insets = useSafeAreaInsets();
  const tabBarHeight = useBottomTabBarHeight();
  
  const { selectedChild } = useContext(ParentContext);
  
  const [isLoading, setIsLoading] = useState(true);
  const [remarks, setRemarks] = useState([]);
  const [filterSentiment, setFilterSentiment] = useState('All');

  useEffect(() => {
    if (selectedChild) {
        fetchRemarks();
    }
  }, [selectedChild]);

  const fetchRemarks = async () => {
    setIsLoading(true);
    setFilterSentiment('All');
    
    try {
        const { data, error } = await supabase
            .from('student_remarks')
            .select('*, teachers(full_name, subject)')
            .eq('student_id', selectedChild.id)
            .order('created_at', { ascending: false });

        if (!error && data) {
            setRemarks(data);
        }
    } catch (err) {
        console.error("Error fetching remarks:", err);
    }
    
    setIsLoading(false);
  };

  const filteredRemarks = filterSentiment === 'All' 
    ? remarks 
    : remarks.filter(r => r.sentiment === filterSentiment);
    
  const positiveCount = remarks.filter(r => r.sentiment === 'Positive').length;
  const negativeCount = remarks.filter(r => r.sentiment === 'Negative').length;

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
        <Text style={{color: theme.onSurfaceVariant, marginTop: 12}}>Synchronizing behavioral logs...</Text>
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
              <Feather name="activity" size={140} color={theme.primary} style={styles.heroBgIcon} />
           </View>
           
           <View style={styles.heroContent}>
              <View style={{ flex: 1 }}>
                 <View style={styles.heroBadge}>
                    <Text style={styles.heroBadgeText}>{selectedChild.full_name?.split(' ')[0]}'s Profile</Text>
                 </View>
                 <View style={styles.heroTitleRow}>
                    <Feather name="activity" size={24} color={theme.primary} />
                    <Text style={styles.heroTitle}>Behavioral Timeline</Text>
                 </View>
                 <Text style={styles.heroSubtitle}>
                    A transparent log of observations recorded by faculty. Review these to guide your child's growth.
                 </Text>
              </View>
              
              <View style={styles.statsCol}>
                 <View style={styles.statBox}>
                    <Text style={[styles.statNum, { color: theme.emerald }]}>{positiveCount}</Text>
                    <Text style={styles.statLabel}>POSITIVE</Text>
                 </View>
                 <View style={styles.statBox}>
                    <Text style={[styles.statNum, { color: theme.rose }]}>{negativeCount}</Text>
                    <Text style={styles.statLabel}>FLAGS</Text>
                 </View>
              </View>
           </View>
        </Animated.View>

        {/* 2. FILTER CONTROLS */}
        <Animated.View entering={FadeInUp.delay(200)} style={styles.filterContainer}>
           <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ paddingHorizontal: 4 }}>
              {['All', 'Positive', 'Neutral', 'Negative'].map((type, index) => {
                 const isActive = filterSentiment === type;
                 return (
                    <TouchableOpacity 
                       key={index} 
                       onPress={() => setFilterSentiment(type)}
                       style={[styles.filterBtn, isActive && styles.filterBtnActive]}
                    >
                       <Text style={[styles.filterBtnText, isActive && styles.filterBtnTextActive]}>{type}</Text>
                    </TouchableOpacity>
                 );
              })}
           </ScrollView>
        </Animated.View>

        {/* 3. TIMELINE FEED */}
        <Animated.View entering={FadeInUp.delay(300)} style={styles.feedContainer}>
           {filteredRemarks.length === 0 ? (
              <View style={styles.emptyState}>
                 <Feather name="info" size={40} color={theme.onSurfaceVariant} style={{opacity: 0.5, marginBottom: 16}} />
                 <Text style={styles.emptyTitle}>Timeline Clear</Text>
                 <Text style={styles.emptySub}>No behavioral observations match this view.</Text>
              </View>
           ) : (
              <View style={styles.timelineWrapper}>
                 {filteredRemarks.map((remark, index) => {
                    let iconColor = theme.blue;
                    let iconBg = 'rgba(59, 130, 246, 0.2)';
                    let iconBorder = 'rgba(59, 130, 246, 0.5)';
                    let Icon = 'info';
                    
                    if (remark.sentiment === 'Positive') { 
                        iconColor = theme.emerald; iconBg = 'rgba(16, 185, 129, 0.2)'; iconBorder = 'rgba(16, 185, 129, 0.5)'; Icon = 'award'; 
                    } else if (remark.sentiment === 'Negative') { 
                        iconColor = theme.rose; iconBg = 'rgba(244, 63, 94, 0.2)'; iconBorder = 'rgba(244, 63, 94, 0.5)'; Icon = 'alert-circle'; 
                    }

                    const isLast = index === filteredRemarks.length - 1;

                    return (
                       <Animated.View 
                          key={remark.id} 
                          entering={FadeInUp.delay(400 + (index * 100))}
                          style={styles.timelineRow}
                       >
                          {/* Timeline Line & Dot */}
                          <View style={styles.timelineVisual}>
                             <View style={[styles.timelineDotWrap, { backgroundColor: iconBg, borderColor: iconBorder }]}>
                                <View style={[styles.timelineDotInner, { backgroundColor: iconColor }]} />
                             </View>
                             {!isLast && <View style={styles.timelineLine} />}
                          </View>
                          
                          {/* Card Content */}
                          <View style={styles.timelineCard}>
                             <View style={styles.cardHeader}>
                                <View style={styles.categoryBadge}>
                                   <Text style={styles.categoryBadgeText}>{remark.category}</Text>
                                </View>
                                <Text style={styles.dateText}>
                                   {new Date(remark.created_at).toLocaleDateString('en-US', { weekday: 'short', year: 'numeric', month: 'short', day: 'numeric' })}
                                </Text>
                             </View>
                             
                             <Text style={styles.remarkText}>"{remark.remark_text}"</Text>
                             
                             <View style={styles.facultyBlock}>
                                <View style={styles.facultyAvatar}>
                                   <Text style={styles.facultyAvatarText}>{remark.teachers?.full_name?.charAt(0) || 'F'}</Text>
                                </View>
                                <View style={{ flex: 1 }}>
                                   <Text style={styles.facultyName}>{remark.teachers?.full_name || 'Faculty Member'}</Text>
                                   <Text style={styles.facultySubject}>{remark.teachers?.subject || 'Educator'}</Text>
                                </View>
                             </View>
                          </View>
                       </Animated.View>
                    );
                 })}
              </View>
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
    borderRadius: 16, backgroundColor: 'rgba(255, 185, 95, 0.1)', 
    borderWidth: 1, borderColor: 'rgba(255, 185, 95, 0.3)', marginBottom: 12 
  },
  heroBadgeText: { color: theme.primary, fontSize: 10, fontWeight: 'bold', letterSpacing: 1, textTransform: 'uppercase' },
  heroTitleRow: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 8 },
  heroTitle: { fontSize: 22, fontWeight: '300', color: '#fff' },
  heroSubtitle: { fontSize: 12, color: theme.onSurfaceVariant, lineHeight: 18 },

  statsCol: { gap: 12 },
  statBox: { backgroundColor: '#050505', borderWidth: 1, borderColor: theme.border, borderRadius: 16, paddingVertical: 12, paddingHorizontal: 16, alignItems: 'center', minWidth: 80 },
  statNum: { fontSize: 24, fontWeight: '300', marginBottom: 2 },
  statLabel: { fontSize: 9, color: theme.onSurfaceVariant, fontWeight: 'bold', letterSpacing: 1 },

  filterContainer: { borderBottomWidth: 1, borderColor: 'rgba(255,255,255,0.05)', paddingBottom: 16, marginBottom: 20 },
  filterBtn: { paddingHorizontal: 16, paddingVertical: 8, borderRadius: 20, marginRight: 8, backgroundColor: 'transparent', borderWidth: 1, borderColor: theme.border },
  filterBtnActive: { backgroundColor: theme.surfaceContainer, borderColor: 'rgba(255,255,255,0.2)' },
  filterBtnText: { color: theme.onSurfaceVariant, fontSize: 13, fontWeight: '500' },
  filterBtnTextActive: { color: '#fff', fontWeight: '600' },

  feedContainer: { paddingBottom: 20 },
  emptyState: { backgroundColor: '#0a0a0a', borderWidth: 1, borderColor: theme.border, borderRadius: 24, padding: 32, alignItems: 'center' },
  emptyTitle: { color: '#fff', fontSize: 16, fontWeight: '500', marginBottom: 8 },
  emptySub: { color: theme.onSurfaceVariant, fontSize: 13, textAlign: 'center', lineHeight: 20 },

  timelineWrapper: { paddingLeft: 12 },
  timelineRow: { flexDirection: 'row', marginBottom: 20 },
  timelineVisual: { width: 32, alignItems: 'center', marginRight: 16 },
  timelineDotWrap: { width: 32, height: 32, borderRadius: 16, borderWidth: 4, backgroundColor: '#0a0a0a', justifyContent: 'center', alignItems: 'center', zIndex: 10 },
  timelineDotInner: { width: 10, height: 10, borderRadius: 5 },
  timelineLine: { width: 2, backgroundColor: 'rgba(255,255,255,0.1)', flex: 1, position: 'absolute', top: 32, bottom: -20, zIndex: 1 },

  timelineCard: { flex: 1, backgroundColor: '#0a0a0a', borderWidth: 1, borderColor: theme.border, borderRadius: 24, padding: 20 },
  cardHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: 8, marginBottom: 16 },
  categoryBadge: { backgroundColor: 'rgba(255,255,255,0.05)', borderWidth: 1, borderColor: 'rgba(255,255,255,0.1)', paddingHorizontal: 8, paddingVertical: 4, borderRadius: 8 },
  categoryBadgeText: { color: theme.onSurfaceVariant, fontSize: 9, fontWeight: 'bold', letterSpacing: 1, textTransform: 'uppercase' },
  dateText: { color: theme.onSurfaceVariant, fontSize: 10, fontFamily: 'Courier' },
  
  remarkText: { fontSize: 14, color: '#e5e5e5', lineHeight: 22, marginBottom: 20 },
  
  facultyBlock: { backgroundColor: '#050505', borderWidth: 1, borderColor: 'rgba(255,255,255,0.03)', borderRadius: 16, padding: 12, flexDirection: 'row', alignItems: 'center', gap: 12 },
  facultyAvatar: { width: 36, height: 36, borderRadius: 18, backgroundColor: '#1a1a1a', borderWidth: 1, borderColor: theme.border, justifyContent: 'center', alignItems: 'center' },
  facultyAvatarText: { color: theme.onSurfaceVariant, fontSize: 14, fontWeight: '500' },
  facultyName: { fontSize: 13, color: '#fff', fontWeight: '500', marginBottom: 2 },
  facultySubject: { fontSize: 9, color: theme.onSurfaceVariant, textTransform: 'uppercase', letterSpacing: 1 }
});
