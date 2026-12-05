import React, { useState } from 'react';
import { 
  View, 
  Text, 
  TextInput, 
  TouchableOpacity, 
  StyleSheet, 
  KeyboardAvoidingView, 
  Platform,
  TouchableWithoutFeedback,
  Keyboard,
  ActivityIndicator,
  Alert,
  ScrollView
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { MaterialIcons } from '@expo/vector-icons';
import { supabase } from '../lib/supabase';
import AsyncStorage from '@react-native-async-storage/async-storage';

const theme = {
  background: '#131313',
  primary: '#c3c0ff',
  primaryContainer: '#4f46e5',
  onPrimaryContainer: '#dad7ff',
  secondaryContainer: '#00a572',
  surfaceContainer: '#201f1f',
  surfaceBright: '#393939',
  surfaceContainerLowest: '#0e0e0e',
  onSurface: '#e5e2e1',
  onSurfaceVariant: '#c7c4d8',
  error: '#ffb4ab'
};

export default function Authentication({ navigation }) {
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [showPassword, setShowPassword] = useState(false);

  const handleLogin = async () => {
    const cleanUsername = username.trim();
    const cleanPassword = password.trim();

    if (!cleanUsername || !cleanPassword) {
      Alert.alert('Error', 'Please enter both username and password.');
      return;
    }

    setIsLoading(true);

    try {
      let userData = null;
      let assignedRole = '';

      // 1. Check Principal
      const { data: principalData, error: pErr } = await supabase
        .from('principals')
        .select('*, schools(school_name)')
        .eq('username', cleanUsername)
        .eq('access_password', cleanPassword)
        .limit(1)
        .maybeSingle();
      if (principalData) { userData = principalData; assignedRole = 'Principal'; }

      // 2. Check Head Master
      if (!userData) {
        const { data: hmData } = await supabase
          .from('head_masters')
          .select('*, schools(school_name)')
          .eq('username', cleanUsername)
          .eq('access_password', cleanPassword)
          .limit(1)
          .maybeSingle();
        if (hmData) { userData = hmData; assignedRole = 'HeadMaster'; }
      }

      // 3. Check Teacher
      if (!userData) {
        const { data: teacherData } = await supabase
          .from('teachers')
          .select('*, schools(school_name)')
          .eq('email', cleanUsername)
          .eq('access_password', cleanPassword)
          .limit(1)
          .maybeSingle();
        if (teacherData) { userData = teacherData; assignedRole = 'Teacher'; }
      }

      // 4. Check Parent
      if (!userData) {
        const { data: parentData } = await supabase
          .from('parents')
          .select('*, schools(school_name)')
          .eq('username', cleanUsername)
          .eq('access_password', cleanPassword)
          .limit(1)
          .maybeSingle();
        if (parentData) { userData = parentData; assignedRole = 'Parent'; }
      }

      // 5. Check Student
      if (!userData) {
        const { data: studentData } = await supabase
          .from('students')
          .select('*, schools(school_name)')
          .eq('username', cleanUsername)
          .eq('access_password', cleanPassword)
          .limit(1)
          .maybeSingle();
        if (studentData) { userData = studentData; assignedRole = 'Student'; }
      }

      if (!userData) {
        Alert.alert('Access Denied', 'Invalid credentials or unauthorized access.');
        setIsLoading(false);
        return;
      }

      // Track online status for faculty
      const tableToUpdate = assignedRole === 'Teacher' ? 'teachers' : 
                            assignedRole === 'HeadMaster' ? 'head_masters' : 
                            assignedRole === 'Principal' ? 'principals' : null;

      if (tableToUpdate) {
        await supabase.from(tableToUpdate).update({ is_online: true }).eq('id', userData.id);
      }

      // Save session context
      const sessionUser = {
        id: userData.id,
        username: userData.parent_names || userData.full_name || userData.username, 
        school_id: userData.school_id,
        school_name: userData.schools?.school_name,
        role: assignedRole,
        class_id: userData.class_id || null
      };

      await AsyncStorage.setItem('currentUser', JSON.stringify(sessionUser));
      
      switch (assignedRole) {
        case 'Principal':
          navigation.replace('PrincipalLayout');
          break;
        case 'HeadMaster':
          navigation.replace('HeadMasterLayout'); 
          break;
        case 'Teacher':
          navigation.replace('TeacherLayout');
          break;
        case 'Student':
          navigation.replace('StudentLayout');
          break;
        case 'Parent':
          navigation.replace('ParentLayout');
          break;
        default:
          navigation.replace('Authentication');
      }
    } catch (err) {
      console.error('Login error:', err);
      Alert.alert('System Error', 'An error occurred during authentication.');
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <KeyboardAvoidingView 
      style={{ flex: 1, backgroundColor: theme.background }} 
      behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
    >
      <ScrollView 
        contentContainerStyle={{ flexGrow: 1 }} 
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.container}>
          
          {/* Ambient Background Orbs */}
          <View style={styles.ambientTop} />
          <View style={styles.ambientBottom} />

          <SafeAreaView style={styles.safeArea}>
            <View style={styles.glassPanel}>
              
              {/* Header */}
              <View style={styles.headerContainer}>
                <Text style={styles.title}>Schoolo</Text>
                <Text style={styles.subtitle}>Global Ecosystem Access</Text>
              </View>

              {/* Biometric Placeholder */}
              <View style={styles.biometricContainer}>
                <TouchableOpacity style={styles.biometricButton}>
                  <MaterialIcons name="fingerprint" size={32} color={theme.primary} />
                </TouchableOpacity>
                <Text style={styles.biometricText}>Tap to use FaceID or Fingerprint</Text>
              </View>

              {/* Divider */}
              <View style={styles.dividerContainer}>
                <View style={styles.dividerLine} />
                <Text style={styles.dividerText}>OR USE CREDENTIALS</Text>
                <View style={styles.dividerLine} />
              </View>

              {/* Form Fields */}
              <View style={styles.formContainer}>
                <View style={styles.inputContainer}>
                  <MaterialIcons name="mail-outline" size={20} color={theme.onSurfaceVariant} style={styles.inputIcon} />
                  <TextInput 
                    style={styles.input}
                    placeholder="Official Username"
                    placeholderTextColor={theme.onSurfaceVariant}
                    value={username}
                    onChangeText={setUsername}
                    autoCapitalize="none"
                    keyboardType="email-address"
                    editable={!isLoading}
                  />
                </View>

                <View style={styles.inputContainer}>
                  <MaterialIcons name="lock-outline" size={20} color={theme.onSurfaceVariant} style={styles.inputIcon} />
                  <TextInput 
                    style={styles.input}
                    placeholder="Access Protocol (Password)"
                    placeholderTextColor={theme.onSurfaceVariant}
                    value={password}
                    onChangeText={setPassword}
                    secureTextEntry={!showPassword}
                    editable={!isLoading}
                  />
                  <TouchableOpacity onPress={() => setShowPassword(!showPassword)} style={styles.eyeIcon}>
                    <MaterialIcons 
                      name={showPassword ? "visibility" : "visibility-off"} 
                      size={20} 
                      color={theme.onSurfaceVariant} 
                    />
                  </TouchableOpacity>
                </View>

                <TouchableOpacity 
                  style={styles.loginButton}
                  onPress={handleLogin}
                  activeOpacity={0.8}
                  disabled={isLoading}
                >
                  {isLoading ? (
                    <ActivityIndicator color={theme.onPrimaryContainer} />
                  ) : (
                    <>
                      <Text style={styles.loginButtonText}>Initiate Secure Session</Text>
                      <MaterialIcons name="arrow-forward" size={20} color={theme.onPrimaryContainer} />
                    </>
                  )}
                </TouchableOpacity>
              </View>

            </View>
          </SafeAreaView>
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    justifyContent: 'center',
    padding: 16,
  },
  ambientTop: {
    position: 'absolute',
    top: '-10%',
    left: '-10%',
    width: '60%',
    height: '40%',
    backgroundColor: 'rgba(79, 70, 229, 0.15)', // primary-container
    borderRadius: 999,
    transform: [{ scale: 1.5 }],
  },
  ambientBottom: {
    position: 'absolute',
    bottom: '-10%',
    right: '-10%',
    width: '60%',
    height: '40%',
    backgroundColor: 'rgba(0, 165, 114, 0.15)', // secondary-container
    borderRadius: 999,
    transform: [{ scale: 1.5 }],
  },
  safeArea: {
    flex: 1,
    justifyContent: 'center',
  },
  glassPanel: {
    backgroundColor: 'rgba(10, 10, 10, 0.8)',
    borderColor: 'rgba(255, 255, 255, 0.08)',
    borderWidth: 1,
    borderRadius: 24,
    padding: 24,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 10 },
    shadowOpacity: 0.5,
    shadowRadius: 20,
    elevation: 10,
  },
  headerContainer: {
    alignItems: 'center',
    marginBottom: 32,
  },
  title: {
    fontSize: 40,
    fontWeight: '300',
    color: '#ffffff',
    marginBottom: 4,
    letterSpacing: -1,
  },
  subtitle: {
    fontSize: 12,
    color: theme.onSurfaceVariant,
    textTransform: 'uppercase',
    letterSpacing: 2,
  },
  biometricContainer: {
    alignItems: 'center',
    marginBottom: 32,
  },
  biometricButton: {
    width: 80,
    height: 80,
    borderRadius: 40,
    backgroundColor: theme.surfaceContainerLowest,
    borderWidth: 1,
    borderColor: 'rgba(195, 192, 255, 0.2)',
    justifyContent: 'center',
    alignItems: 'center',
  },
  biometricText: {
    fontSize: 14,
    color: theme.onSurfaceVariant,
    marginTop: 16,
  },
  dividerContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 24,
  },
  dividerLine: {
    flex: 1,
    height: 1,
    backgroundColor: 'rgba(255, 255, 255, 0.1)',
  },
  dividerText: {
    marginHorizontal: 16,
    fontSize: 12,
    fontWeight: '600',
    color: theme.onSurfaceVariant,
    letterSpacing: 0.5,
  },
  formContainer: {
    gap: 16,
  },
  inputContainer: {
    backgroundColor: 'rgba(20, 20, 20, 0.6)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.1)',
    borderRadius: 12,
    height: 56,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
  },
  inputIcon: {
    marginRight: 12,
  },
  input: {
    flex: 1,
    color: theme.onSurface,
    fontSize: 16,
    height: '100%',
  },
  eyeIcon: {
    padding: 8,
  },
  loginButton: {
    backgroundColor: '#ffffff',
    height: 56,
    borderRadius: 12,
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    gap: 8,
    marginTop: 16,
  },
  loginButtonText: {
    color: '#000000',
    fontSize: 16,
    fontWeight: '500',
  }
});
