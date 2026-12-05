import React, { useState, useEffect } from 'react';
import { 
  View, 
  Text, 
  StyleSheet, 
  ScrollView, 
  TouchableOpacity,
 
  ActivityIndicator
, Alert } from 'react-native';
import { MaterialIcons } from '@expo/vector-icons';
import { supabase } from '../../lib/supabase'
import AsyncStorage from '@react-native-async-storage/async-storage';
import { SafeAreaView } from 'react-native-safe-area-context';

const theme = {
  background: '#131313',
  primary: '#ffb95f',
  onSurface: '#e5e2e1',
  onSurfaceVariant: '#918fa1',
  surface: '#171717',
};

export default function ParentDashboard({ navigation }) {
  const [currentUser, setCurrentUser] = useState(null);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    const init = async () => {
      try {
        const userStr = await AsyncStorage.getItem('currentUser');
        if (userStr) {
          setCurrentUser(JSON.parse(userStr));
        } else {
          navigation.replace('Authentication');
        }
      } catch (error) {
        console.error(error);
      } finally {
        setIsLoading(false);
      }
    };
    init();
  }, []);

  const handleLogout = async () => {
    await AsyncStorage.removeItem('currentUser');
    if (currentUser?.role === 'Parent') {
        await supabase.from('parents').update({ is_online: false }).eq('id', currentUser.id);
    }
    navigation.replace('Authentication');
  };

  if (isLoading) {
    return (
      <View style={[styles.safeArea, { justifyContent: 'center', alignItems: 'center' }]}>
        <ActivityIndicator size="large" color={theme.primary} />
      </View>
    );
  }

  return (
    <SafeAreaView style={styles.safeArea}>
      <View style={styles.container}>
        
        {/* Top App Bar */}
        <View style={styles.appBar}>
          <View style={styles.appBarLeft}>
            <Text style={styles.schoolName}>Schoolo System</Text>
            <Text style={styles.portalName}>PARENT PORTAL</Text>
          </View>
          <View style={{flexDirection: 'row', gap: 16, alignItems: 'center'}}>
            <MaterialIcons name="notifications-none" size={24} color={theme.onSurfaceVariant} />
            <TouchableOpacity onPress={handleLogout}>
              <MaterialIcons name="logout" size={24} color={theme.error || '#ffb4ab'} />
            </TouchableOpacity>
          </View>
        </View>

        <ScrollView contentContainerStyle={styles.scrollContent} showsVerticalScrollIndicator={false}>
          
          <View style={styles.glassSurface}>
            <Text style={styles.welcomeTitle}>Welcome, {currentUser?.username || 'Parent'}</Text>
            <Text style={styles.welcomeSub}>Stay connected with your child's progress.</Text>
          </View>

          <View style={[styles.glassSurface, { flex: 1, minHeight: 200, justifyContent: 'center', alignItems: 'center' }]}>
            <MaterialIcons name="dashboard" size={48} color={theme.primary} />
            <Text style={styles.syncTitle}>Dashboard Initialized</Text>
            <Text style={{color: theme.onSurfaceVariant, marginTop: 8}}>Please note: The exact design from screenshot #6 is required to map specific UI components.</Text>
          </View>

        </ScrollView>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: theme.background },
  container: { flex: 1 },
  appBar: {
    flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center',
    paddingHorizontal: 16, paddingVertical: 16, backgroundColor: theme.background,
  },
  appBarLeft: { flexDirection: 'column', alignItems: 'flex-start' },
  schoolName: { fontSize: 18, fontWeight: 'bold', color: theme.onSurface },
  portalName: { fontSize: 10, fontWeight: 'bold', color: theme.primary, letterSpacing: 1, marginTop: 4 },
  scrollContent: { padding: 16, paddingBottom: 100, gap: 16 },
  welcomeTitle: { fontSize: 24, fontWeight: 'bold', color: theme.onSurface, marginBottom: 8 },
  welcomeSub: { fontSize: 14, color: theme.onSurfaceVariant },
  glassSurface: { backgroundColor: 'rgba(23, 23, 23, 0.8)', borderRadius: 16, padding: 20, borderWidth: 1, borderColor: 'rgba(255,255,255,0.05)' },
  syncTitle: { fontSize: 16, fontWeight: 'bold', color: theme.onSurface, marginTop: 12 },
});
