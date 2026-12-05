import React, { useState, useEffect } from 'react';
import { 
  View, Text, StyleSheet, ScrollView, TouchableOpacity, 
  ActivityIndicator 
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useBottomTabBarHeight } from '@react-navigation/bottom-tabs';
import { Feather } from '@expo/vector-icons';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { supabase } from '../../lib/supabase';
import Animated, { FadeInUp, FadeIn, FadeOut } from 'react-native-reanimated';

const theme = {
  background: '#131313',
  primary: '#6366f1', // Indigo
  surface: '#1c1b1b',
  onSurface: '#e5e2e1',
  onSurfaceVariant: '#a1a1aa',
  emerald: '#10b981',
  amber: '#f59e0b',
  rose: '#fb7185',
  blue: '#3b82f6',
  border: 'rgba(255,255,255,0.05)'
};

export default function StudentTrackersScreen() {
  const insets = useSafeAreaInsets();
  const tabBarHeight = useBottomTabBarHeight();
  
  const [currentUser, setCurrentUser] = useState(null);
  const [isLoading, setIsLoading] = useState(true);
  const [remarks, setRemarks] = useState([]);
  
  const [filterSentiment, setFilterSentiment] = useState('All');

  useEffect(() => {
    const init = async () => {
      const stored = await AsyncStorage.getItem('currentUser');
      if (stored) setCurrentUser(JSON.parse(stored));
    };
    init();
  }, []);

  useEffect(() => {
    if (currentUser?.id) fetchRemarks();
  }, [currentUser]);

  const fetchRemarks = async () => {
    setIsLoading(true);
    const { data, error } = await supabase
      .from('student_remarks')
      .select('*, teachers(full_name, subject)')
      .eq('student_id', currentUser.id)
      .order('created_at', { ascending: false });

    if (!error && data) {
      setRemarks(data);
    }
    setIsLoading(false);
  };

  const filteredRemarks = filterSentiment === 'All' 
    ? remarks 
    : remarks.filter(r => r.sentiment === filterSentiment);

  const positiveCount = remarks.filter(r => r.sentiment === 'Positive').length;
  const negativeCount = remarks.filter(r => r.sentiment === 'Negative').length;

  if (isLoading) {
    return (
      <View style={[styles.container, { justifyContent: 'center', alignItems: 'center' }]}>
        <ActivityIndicator size="large" color={theme.amber} />
        <Text style={{color: theme.onSurfaceVariant, marginTop: 12}}>Synchronizing behavioral logs...</Text>
      </View>
    );
  }

  return (
    <View style={styles.container}>
      <Animated.ScrollView 
        entering={FadeIn} exiting={FadeOut}
        contentContainerStyle={[styles.scrollContent, { paddingTop: Math.max(insets.top, 16) + 70, paddingBottom: tabBarHeight + 20 }]}
        showsVerticalScrollIndicator={false}
      >
        
        {/* HERO HEADER */}
        <Animated.View entering={FadeInUp} style={styles.heroContainer}>
          <View style={styles.heroTextContent}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, marginBottom: 8 }}>
              <Feather name="activity" size={24} color={theme.amber} />
              <Text style={styles.heroTitle}>Behavioral Timeline</Text>
            </View>
            <Text style={styles.heroSub}>
              A transparent log of observations recorded by your faculty. Use this feedback to guide your personal and academic growth.
            </Text>
          </View>
          
          <View style={styles.heroMetrics}>
            <View style={[styles.metricBox, { backgroundColor: 'rgba(16, 185, 129, 0.1)', borderColor: 'rgba(16, 185, 129, 0.2)' }]}>
              <Text style={[styles.metricValue, { color: theme.emerald }]}>{positiveCount}</Text>
              <Text style={[styles.metricLabel, { color: theme.emerald }]}>POSITIVE</Text>
            </View>
            <View style={[styles.metricBox, { backgroundColor: 'rgba(251, 113, 133, 0.1)', borderColor: 'rgba(251, 113, 133, 0.2)' }]}>
              <Text style={[styles.metricValue, { color: theme.rose }]}>{negativeCount}</Text>
              <Text style={[styles.metricLabel, { color: theme.rose }]}>FLAGS</Text>
            </View>
          </View>
        </Animated.View>

        {/* FILTER CONTROLS */}
        <Animated.View entering={FadeInUp.delay(50)}>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.filterScroll}>
            {['All', 'Positive', 'Neutral', 'Negative'].map((type, index) => {
              const isActive = filterSentiment === type;
              return (
                <TouchableOpacity 
                  key={index} 
                  style={[styles.filterPill, isActive && styles.filterPillActive]}
                  onPress={() => setFilterSentiment(type)}
                >
                  <Text style={[styles.filterPillText, isActive && styles.filterPillTextActive]}>{type}</Text>
                </TouchableOpacity>
              );
            })}
          </ScrollView>
        </Animated.View>

        {/* TIMELINE FEED */}
        <View style={styles.timelineContainer}>
          {filteredRemarks.length === 0 ? (
            <Animated.View entering={FadeInUp.delay(100)} style={styles.emptyState}>
              <Feather name="info" size={48} color={theme.onSurfaceVariant} style={{ marginBottom: 16, opacity: 0.5 }} />
              <Text style={styles.emptyTitle}>Timeline Clear</Text>
              <Text style={styles.emptySub}>No behavioral observations match your current view.</Text>
            </Animated.View>
          ) : (
            <View style={styles.timelineWrapper}>
              {/* The continuous vertical line */}
              <View style={styles.verticalLine} />

              {filteredRemarks.map((remark, index) => {
                let iconColor = theme.blue;
                let iconBg = 'rgba(59, 130, 246, 0.2)';
                let IconName = 'info';
                
                if (remark.sentiment === 'Positive') {
                  iconColor = theme.emerald;
                  iconBg = 'rgba(16, 185, 129, 0.2)';
                  IconName = 'award';
                } else if (remark.sentiment === 'Negative') {
                  iconColor = theme.rose;
                  iconBg = 'rgba(251, 113, 133, 0.2)';
                  IconName = 'alert-circle';
                }

                return (
                  <Animated.View key={remark.id} entering={FadeInUp.delay(100 + (index * 50))} style={styles.timelineNodeContainer}>
                    
                    {/* Node Icon */}
                    <View style={styles.nodeIconWrapper}>
                      <View style={[styles.nodeIconOuter, { backgroundColor: iconBg, borderColor: theme.background }]}>
                        <View style={[styles.nodeIconInner, { backgroundColor: iconColor }]}>
                          <Feather name={IconName} size={10} color="#fff" />
                        </View>
                      </View>
                    </View>

                    {/* Node Content Card */}
                    <View style={styles.nodeCard}>
                      <View style={styles.nodeHeaderRow}>
                        <View style={styles.categoryBadge}>
                          <Text style={styles.categoryBadgeText}>{remark.category}</Text>
                        </View>
                        <Text style={styles.dateText}>
                          {new Date(remark.created_at).toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' })}
                        </Text>
                      </View>
                      
                      <Text style={styles.remarkText}>"{remark.remark_text}"</Text>
                      
                      <View style={styles.facultyRow}>
                        <View style={styles.facultyAvatar}>
                          <Text style={styles.facultyAvatarText}>{remark.teachers?.full_name?.charAt(0) || 'F'}</Text>
                        </View>
                        <View>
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
        </View>

      </Animated.ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: theme.background },
  scrollContent: { paddingHorizontal: 20 },
  
  heroContainer: { marginBottom: 24, backgroundColor: '#0a0a0a', borderRadius: 24, borderWidth: 1, borderColor: theme.border, padding: 24 },
  heroTextContent: { marginBottom: 20 },
  heroTitle: { fontSize: 22, fontWeight: '300', color: '#fff' },
  heroSub: { fontSize: 13, color: theme.onSurfaceVariant, lineHeight: 20 },
  heroMetrics: { flexDirection: 'row', gap: 12 },
  metricBox: { flex: 1, padding: 16, borderRadius: 16, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  metricValue: { fontSize: 28, fontWeight: '300', marginBottom: 4 },
  metricLabel: { fontSize: 9, fontWeight: 'bold', letterSpacing: 1.5, opacity: 0.8 },

  filterScroll: { paddingBottom: 24, gap: 8 },
  filterPill: { paddingHorizontal: 20, paddingVertical: 10, borderRadius: 20, borderWidth: 1, borderColor: theme.border },
  filterPillActive: { backgroundColor: '#fff', borderColor: '#fff' },
  filterPillText: { fontSize: 12, fontWeight: '500', color: theme.onSurfaceVariant },
  filterPillTextActive: { color: '#000', fontWeight: 'bold' },

  timelineContainer: { marginTop: 8 },
  emptyState: { backgroundColor: '#0a0a0a', borderRadius: 24, padding: 40, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: theme.border },
  emptyTitle: { color: '#fff', fontSize: 16, fontWeight: '500', marginBottom: 4 },
  emptySub: { color: theme.onSurfaceVariant, fontSize: 13, textAlign: 'center' },

  timelineWrapper: { position: 'relative' },
  verticalLine: { position: 'absolute', top: 0, bottom: 0, left: 18, width: 2, backgroundColor: 'rgba(255,255,255,0.05)' },
  
  timelineNodeContainer: { flexDirection: 'row', marginBottom: 24 },
  nodeIconWrapper: { width: 40, alignItems: 'center', zIndex: 10 },
  nodeIconOuter: { width: 36, height: 36, borderRadius: 18, borderWidth: 4, justifyContent: 'center', alignItems: 'center' },
  nodeIconInner: { width: 20, height: 20, borderRadius: 10, justifyContent: 'center', alignItems: 'center' },

  nodeCard: { flex: 1, marginLeft: 16, backgroundColor: '#0a0a0a', borderRadius: 20, borderWidth: 1, borderColor: theme.border, padding: 16 },
  nodeHeaderRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 },
  categoryBadge: { backgroundColor: 'rgba(255,255,255,0.05)', paddingHorizontal: 8, paddingVertical: 4, borderRadius: 6, borderWidth: 1, borderColor: 'rgba(255,255,255,0.05)' },
  categoryBadgeText: { fontSize: 9, fontWeight: 'bold', color: theme.onSurfaceVariant, letterSpacing: 1, textTransform: 'uppercase' },
  dateText: { fontSize: 10, color: theme.onSurfaceVariant, fontFamily: 'Courier' },
  
  remarkText: { fontSize: 14, color: '#e2e8f0', lineHeight: 22, marginBottom: 16, fontStyle: 'italic' },
  
  facultyRow: { flexDirection: 'row', alignItems: 'center', gap: 12, backgroundColor: 'rgba(255,255,255,0.02)', padding: 12, borderRadius: 12, borderWidth: 1, borderColor: 'rgba(255,255,255,0.02)' },
  facultyAvatar: { width: 32, height: 32, borderRadius: 16, backgroundColor: '#1a1a1a', borderWidth: 1, borderColor: theme.border, justifyContent: 'center', alignItems: 'center' },
  facultyAvatarText: { fontSize: 12, fontWeight: 'bold', color: theme.onSurfaceVariant },
  facultyName: { fontSize: 12, fontWeight: '500', color: '#fff', marginBottom: 2 },
  facultySubject: { fontSize: 9, color: theme.onSurfaceVariant, textTransform: 'uppercase', letterSpacing: 1 }
});
