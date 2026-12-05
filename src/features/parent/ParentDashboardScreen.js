import React, { useState, useEffect, useContext } from 'react';
import { View, Text, StyleSheet, ScrollView, ActivityIndicator } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useBottomTabBarHeight } from '@react-navigation/bottom-tabs';
import { Feather } from '@expo/vector-icons';
import Animated, { FadeInUp, FadeIn } from 'react-native-reanimated';
import { supabase } from '../../lib/supabase';
import { ParentContext } from '../../context/ParentContext';

const GROQ_API_KEY = process.env.EXPO_PUBLIC_GROQ_API_KEY;
const GROQ_URL = "https://api.groq.com/openai/v1/chat/completions";

const theme = {
  background: '#131313',
  primary: '#ffb95f', // Orange accent
  onSurface: '#e5e2e1',
  onSurfaceVariant: '#a1a1aa',
  emerald: '#10b981',
  rose: '#fb7185',
  blue: '#3b82f6',
  amber: '#fbbf24',
  border: 'rgba(255,255,255,0.05)'
};

const Typewriter = ({ text, speed = 15 }) => {
  const [displayedText, setDisplayedText] = useState("");
  
  useEffect(() => {
    let i = 0;
    setDisplayedText("");
    const timer = setInterval(() => {
      if (i <= text.length) {
        setDisplayedText(text.substring(0, i));
        i++;
      } else {
        clearInterval(timer);
      }
    }, speed);
    return () => clearInterval(timer);
  }, [text, speed]);
  
  return <Text style={styles.aiText}>{displayedText}</Text>;
};

export default function ParentDashboardScreen() {
  const insets = useSafeAreaInsets();
  const tabBarHeight = useBottomTabBarHeight();
  
  const { selectedChild } = useContext(ParentContext);
  
  const [isLoading, setIsLoading] = useState(true);
  const [attendance, setAttendance] = useState({ percent: 100, text: "Calculating..." });
  const [academics, setAcademics] = useState({ percent: 0, latest: null });
  const [latestRemark, setLatestRemark] = useState(null);
  const [aiNarrative, setAiNarrative] = useState("");

  useEffect(() => {
    if (selectedChild) {
      fetchChildData();
    }
  }, [selectedChild]);

  const fetchChildData = async () => {
    setIsLoading(true);
    setAiNarrative("");

    try {
      // 1. Fetch Attendance
      const { data: attData } = await supabase.from('daily_attendance').select('*').eq('student_id', selectedChild.id);
      let attPercent = 100;
      if (attData && attData.length > 0) {
          const absences = attData.filter(a => a.status === 'Absent').length;
          attPercent = Math.max(0, Math.round(((30 - absences) / 30) * 100)); // Demo assumption of 30 days
      }
      setAttendance({ 
          percent: attPercent, 
          text: attPercent >= 90 ? "Excellent consistency" : attPercent >= 75 ? "Needs monitoring" : "Critical concern"
      });

      // 2. Fetch Academics
      const { data: acadData } = await supabase.from('academic_records').select('*').eq('student_id', selectedChild.id).order('created_at', { ascending: false });
      let acPercent = 0;
      let latestTest = null;
      if (acadData && acadData.length > 0) {
          latestTest = acadData[0];
          let earned = 0; let possible = 0;
          acadData.forEach(r => { earned += parseFloat(r.score_obtained||0); possible += parseFloat(r.total_score||0); });
          acPercent = possible > 0 ? Math.round((earned / possible) * 100) : 0;
      }
      setAcademics({ percent: acPercent, latest: latestTest });

      // 3. Fetch Behavior Remark
      const { data: remarkData } = await supabase.from('student_remarks').select('*, teachers(full_name)').eq('student_id', selectedChild.id).order('created_at', { ascending: false }).limit(1);
      const remark = remarkData && remarkData.length > 0 ? remarkData[0] : null;
      setLatestRemark(remark);

      // 4. Generate Expely AI Narrative
      await generateSmartNarrative(selectedChild.full_name, attPercent, acPercent, latestTest, remark);

    } catch (error) {
      console.error("Error fetching child data:", error);
    }
    
    setIsLoading(false);
  };

  const generateSmartNarrative = async (name, att, acad, test, remark) => {
    try {
      const firstName = name.split(' ')[0];
      
      const prompt = `
        You are 'Expely', a highly professional, encouraging, and articulate AI summarizer embedded in a school app for parents.
        Write a single, cohesive 2-paragraph summary for the parent of a student named ${firstName}.
        
        Here is the student's current status data:
        - Attendance: ${att}%
        - Overall Academic Aggregate: ${acad}%
        - Latest Test: ${test ? `"${test.title}" (${test.assessment_type}) where they scored ${test.score_obtained}/${test.total_score}` : 'No recent tests.'}
        - Latest Faculty Remark: ${remark ? `"${remark.remark_text}" by ${remark.teachers?.full_name}` : 'No recent remarks.'}
        
        Requirements:
        1. Paragraph 1: Analyze their operational rhythm (attendance) and behavior (faculty remark if any). Frame it positively but constructively if attendance is low.
        2. Paragraph 2: Analyze their academic standing (overall aggregate and latest test). Provide a brief, actionable recommendation for the parent.
        3. Do NOT include greetings (like "Dear Parent") or sign-offs. Write exactly the two paragraphs.
        4. Keep it under 150 words total. Tone: Premium, insightful, supportive.
      `;

      if (!GROQ_API_KEY) {
        setAiNarrative("AI Summarization is currently offline. Please configure the Groq API Key.");
        return;
      }

      const res = await fetch(GROQ_URL, {
        method: "POST",
        headers: { "Content-Type": "application/json", "Authorization": `Bearer ${GROQ_API_KEY}` },
        body: JSON.stringify({
          model: "llama-3.3-70b-versatile",
          messages: [{ role: "user", content: prompt }],
          temperature: 0.7,
        })
      });

      const json = await res.json();
      if (json.choices && json.choices.length > 0) {
        setAiNarrative(json.choices[0].message.content.trim());
      } else {
        setAiNarrative("Unable to generate AI narrative at this time.");
      }
    } catch (err) {
      console.error("AI Error:", err);
      setAiNarrative("The AI narrative engine encountered an error.");
    }
  };

  if (!selectedChild) {
    return (
      <View style={styles.container}>
         <View style={{flex: 1, justifyContent: 'center', alignItems: 'center'}}>
            <Feather name="users" size={48} color={theme.onSurfaceVariant} style={{marginBottom: 16, opacity: 0.5}} />
            <Text style={{color: theme.onSurfaceVariant}}>No child selected or linked to this account.</Text>
         </View>
      </View>
    );
  }

  return (
    <View style={styles.container}>
      <Animated.ScrollView 
        entering={FadeIn} 
        contentContainerStyle={[styles.scrollContent, { paddingTop: Math.max(insets.top, 16) + 70, paddingBottom: tabBarHeight + 20 }]}
        showsVerticalScrollIndicator={false}
      >
        
        {/* HEADER AREA */}
        <Animated.View entering={FadeInUp} style={styles.heroCard}>
          <View style={styles.heroRow}>
            <View style={styles.childAvatar}>
               <Text style={styles.childAvatarText}>{selectedChild.full_name.charAt(0)}</Text>
            </View>
            <View style={{ flex: 1 }}>
               <Text style={styles.heroTitle}>{selectedChild.full_name}</Text>
               <View style={styles.heroBadges}>
                 <View style={styles.badge}><Text style={styles.badgeText}>Class {selectedChild.classes?.class_name || 'N/A'}</Text></View>
                 <Text style={styles.metaText}>Roll: {selectedChild.roll_number}</Text>
                 <Text style={styles.metaText}>Adm: {selectedChild.admission_number}</Text>
               </View>
            </View>
          </View>

          <View style={styles.tutorBox}>
             <Text style={styles.tutorLabel}>FORM TUTOR</Text>
             <Text style={styles.tutorName}>{selectedChild.classes?.teachers?.full_name || 'Pending Allocation'}</Text>
          </View>
        </Animated.View>

        {/* EXPELY AI NARRATIVE */}
        <Animated.View entering={FadeInUp.delay(100)} style={styles.aiCard}>
           {/* Decorative Glow */}
           <View style={styles.aiGlow} />
           
           <View style={styles.aiHeader}>
              <View style={{flexDirection: 'row', alignItems: 'center', gap: 12, marginBottom: 16}}>
                 <View style={styles.aiIconBox}>
                    <Feather name="cpu" size={20} color={theme.emerald} />
                 </View>
                 <View>
                    <View style={{flexDirection: 'row', alignItems: 'center', gap: 6, marginBottom: 4}}>
                       <View style={styles.aiPulsingDot} />
                       <Text style={styles.aiTitle}>EXPELY AI SYNTHESIS</Text>
                    </View>
                 </View>
              </View>
              
              <View>
                 {isLoading || !aiNarrative ? (
                    <View style={{marginTop: 4}}>
                       <ActivityIndicator size="small" color={theme.emerald} style={{alignSelf: 'flex-start', marginBottom: 8}} />
                       <Text style={styles.aiLoadingText}>Compiling analytical report for {selectedChild.full_name.split(' ')[0]}...</Text>
                    </View>
                 ) : (
                    <Typewriter text={aiNarrative} speed={12} />
                 )}
              </View>
           </View>
        </Animated.View>

        {/* KPIs */}
        <View style={styles.kpiGrid}>
           <View style={{ flexDirection: 'row', gap: 16 }}>
             <Animated.View entering={FadeInUp.delay(200)} style={[styles.kpiCard, { flex: 1 }]}>
                <View style={[styles.kpiBgIcon, { right: -15, top: -15 }]}><Feather name="check-circle" size={100} color="rgba(255,255,255,0.02)" /></View>
                <Text style={styles.kpiTitle}>ATTENDANCE</Text>
                <Text style={[styles.kpiValue, { color: attendance.percent >= 85 ? '#fff' : theme.rose }]}>{attendance.percent}%</Text>
                <View style={styles.kpiFooter}>
                   <Feather name={attendance.percent >= 85 ? "trending-up" : "alert-circle"} size={14} color={attendance.percent >= 85 ? theme.emerald : theme.rose} />
                   <Text style={[styles.kpiFooterText, { color: attendance.percent >= 85 ? theme.emerald : theme.rose }]} numberOfLines={1}>{attendance.text}</Text>
                </View>
             </Animated.View>

             <Animated.View entering={FadeInUp.delay(250)} style={[styles.kpiCard, { flex: 1 }]}>
              <View style={[styles.kpiBgIcon, { right: -15, top: -15 }]}><Feather name="target" size={100} color="rgba(255,255,255,0.02)" /></View>
              <Text style={styles.kpiTitle}>ACADEMIC AGGREGATE</Text>
              <Text style={styles.kpiValue}>{academics.percent}%</Text>
              <View style={styles.kpiFooter}>
                 <Feather name="award" size={12} color={theme.blue} />
                 <Text style={[styles.kpiFooterText, { color: theme.blue }]}>Across all recorded modules</Text>
              </View>
           </Animated.View>
           </View>

           {/* LATEST TEST */}
           <Animated.View entering={FadeInUp.delay(300)} style={[styles.kpiCard, { marginBottom: 20 }]}>
              <Text style={styles.kpiTitle}>LATEST ASSESSMENT TARGET</Text>
              
              {academics.latest ? (
                 <View style={{marginTop: 8}}>
                    <View style={styles.testTypeBadge}>
                       <Text style={styles.testTypeText}>{academics.latest.assessment_type}</Text>
                    </View>
                    <Text style={styles.testTitle}>{academics.latest.title}</Text>
                    
                    <View style={styles.testScoreBox}>
                       <Text style={styles.testScoreLabel}>Score Achieved:</Text>
                       <View style={styles.testScorePill}>
                          <Text style={styles.testScoreText}>{academics.latest.score_obtained} / {academics.latest.total_score}</Text>
                       </View>
                    </View>
                 </View>
              ) : (
                 <View style={{flex: 1, justifyContent: 'center', alignItems: 'center', opacity: 0.6, marginTop: 12}}>
                    <Feather name="alert-circle" size={24} color={theme.onSurfaceVariant} style={{marginBottom: 8}} />
                    <Text style={{fontSize: 12, color: theme.onSurfaceVariant}}>No recent assessments logged.</Text>
                 </View>
              )}
           </Animated.View>

        </View>

      </Animated.ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: theme.background },
  scrollContent: { paddingHorizontal: 20 },
  
  heroCard: { borderBottomWidth: 1, borderColor: theme.border, paddingBottom: 24, marginBottom: 24 },
  heroRow: { flexDirection: 'row', alignItems: 'center', gap: 16, marginBottom: 16 },
  childAvatar: { width: 64, height: 64, borderRadius: 32, backgroundColor: 'rgba(255, 185, 95, 0.1)', borderWidth: 1, borderColor: 'rgba(255, 185, 95, 0.3)', justifyContent: 'center', alignItems: 'center' },
  childAvatarText: { fontSize: 24, fontWeight: '300', color: theme.primary },
  heroTitle: { fontSize: 28, fontWeight: '300', color: '#fff', marginBottom: 6 },
  heroBadges: { flexDirection: 'row', alignItems: 'center', gap: 12, flexWrap: 'wrap' },
  badge: { backgroundColor: '#1a1a1a', borderWidth: 1, borderColor: theme.border, paddingHorizontal: 8, paddingVertical: 4, borderRadius: 6 },
  badgeText: { fontSize: 10, color: theme.onSurfaceVariant, fontFamily: 'Courier' },
  metaText: { fontSize: 11, color: theme.onSurfaceVariant, fontFamily: 'Courier' },

  tutorBox: { backgroundColor: '#0a0a0a', borderWidth: 1, borderColor: theme.border, padding: 12, borderRadius: 12, alignItems: 'center' },
  tutorLabel: { fontSize: 9, fontWeight: 'bold', color: theme.onSurfaceVariant, letterSpacing: 1, marginBottom: 2 },
  tutorName: { fontSize: 13, fontWeight: '500', color: '#fff' },

  aiCard: { backgroundColor: '#050505', borderRadius: 24, borderWidth: 1, borderColor: 'rgba(16, 185, 129, 0.2)', padding: 24, marginBottom: 24, overflow: 'hidden', position: 'relative' },
  aiGlow: { position: 'absolute', top: -50, right: -50, width: 150, height: 150, borderRadius: 75, backgroundColor: 'rgba(16, 185, 129, 0.05)' },
  aiHeader: { flexDirection: 'column', position: 'relative', zIndex: 10 },
  aiIconBox: { width: 44, height: 44, borderRadius: 14, backgroundColor: '#000', borderWidth: 1, borderColor: 'rgba(16, 185, 129, 0.3)', justifyContent: 'center', alignItems: 'center' },
  aiPulsingDot: { width: 6, height: 6, borderRadius: 3, backgroundColor: theme.emerald },
  aiTitle: { fontSize: 11, fontWeight: 'bold', color: theme.emerald, letterSpacing: 1 },
  aiText: { fontSize: 15, color: '#e5e7eb', lineHeight: 24 },
  aiLoadingText: { fontSize: 14, color: theme.onSurfaceVariant, fontStyle: 'italic' },

  kpiGrid: { gap: 16 },
  kpiCard: { backgroundColor: '#0a0a0a', borderRadius: 20, borderWidth: 1, borderColor: theme.border, padding: 20, overflow: 'hidden', position: 'relative' },
  kpiBgIcon: { position: 'absolute', zIndex: -1 },
  kpiTitle: { fontSize: 10, fontWeight: 'bold', color: theme.onSurfaceVariant, letterSpacing: 1, marginBottom: 16 },
  kpiValue: { fontSize: 48, fontWeight: '300', color: '#fff' },
  kpiFooter: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 12 },
  kpiFooterText: { fontSize: 11, fontWeight: '500' },

  testTypeBadge: { alignSelf: 'flex-start', backgroundColor: 'rgba(245, 158, 11, 0.1)', borderWidth: 1, borderColor: 'rgba(245, 158, 11, 0.3)', paddingHorizontal: 8, paddingVertical: 4, borderRadius: 6, marginBottom: 12 },
  testTypeText: { fontSize: 9, color: theme.amber, fontWeight: 'bold', letterSpacing: 1, textTransform: 'uppercase' },
  testTitle: { fontSize: 14, fontWeight: '500', color: '#fff', marginBottom: 16 },
  
  testScoreBox: { backgroundColor: '#050505', borderRadius: 12, borderWidth: 1, borderColor: theme.border, padding: 12, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  testScoreLabel: { fontSize: 12, color: theme.onSurfaceVariant },
  testScorePill: { backgroundColor: '#1a1a1a', paddingHorizontal: 10, paddingVertical: 4, borderRadius: 6 },
  testScoreText: { fontSize: 13, color: '#fff', fontFamily: 'Courier', fontWeight: 'bold' }
});
