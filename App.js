import './polyfill';
import React, { useState, useEffect } from 'react';
import { View, StyleSheet, StatusBar, LogBox, AppState } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import * as SplashScreen from 'expo-splash-screen';
import { NavigationContainer, DarkTheme } from '@react-navigation/native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import AsyncStorage from '@react-native-async-storage/async-storage';

import { supabase } from './src/lib/supabase';
import AnimatedSplashScreen from './src/components/AnimatedSplashScreen';
import OnboardingScreen from './src/pages/OnboardingScreen';
import Authentication from './src/pages/Authentication';

import PrincipalLayout from './src/layouts/PrincipalLayout';
import HeadMasterLayout from './src/layouts/HeadMasterLayout';
import TeacherLayout from './src/layouts/TeacherLayout';
import StudentLayout from './src/layouts/StudentLayout';
import ParentLayout from './src/layouts/ParentLayout';

// Global Teacher Screens (Hidden from Tabs/Drawer)
import CreateTestWizard from './src/features/teacher/CreateTestWizard';
import ManualQuestionBuilder from './src/features/teacher/ManualQuestionBuilder';
import AIGenerationExperience from './src/features/teacher/AIGenerationExperience';
import TeacherTestAnalytics from './src/features/teacher/TeacherTestAnalytics';
import StudentAttemptReview from './src/features/teacher/StudentAttemptReview';

// Global Student Screens (Hidden from Tabs/Drawer)
import ActiveTestEngine from './src/features/student/ActiveTestEngine';
import ExplyAcademicSummary from './src/features/student/ExplyAcademicSummary';

// Global Parent Screens
import ParentAcademicInsights from './src/features/parent/ParentAcademicInsights';

// Prevent native splash screen from auto-hiding
SplashScreen.preventAutoHideAsync().catch(() => {});

// Suppress internal React Native deprecation warnings caused by third-party packages
LogBox.ignoreLogs([
  'InteractionManager has been deprecated',
]);

const Stack = createNativeStackNavigator();

export default function App() {
  const [isAppReady, setAppReady] = useState(false);
  const [initialRoute, setInitialRoute] = useState('OnboardingScreen');

  useEffect(() => {
    async function prepare() {
      try {
        const userStr = await AsyncStorage.getItem('currentUser');
        if (userStr) {
          const user = JSON.parse(userStr);
          switch(user.role) {
            case 'Principal':
              setInitialRoute('PrincipalLayout');
              break;
            case 'HeadMaster':
              setInitialRoute('HeadMasterLayout');
              break;
            case 'Teacher':
              setInitialRoute('TeacherLayout');
              break;
            case 'Parent':
              setInitialRoute('ParentLayout');
              break;
            case 'Student':
              setInitialRoute('StudentLayout');
              break;
            default:
              setInitialRoute('Authentication');
          }
        } else {
          const hasOnboarded = await AsyncStorage.getItem('hasOnboarded');
          if (hasOnboarded === 'true') {
            setInitialRoute('Authentication');
          }
        }
      } catch (e) {
        console.warn(e);
      }
    }
    prepare();

    const handleAppStateChange = async (nextAppState) => {
      try {
        const userStr = await AsyncStorage.getItem('currentUser');
        if (userStr) {
          const user = JSON.parse(userStr);
          let table = '';
          if (user.role === 'Principal') table = 'principals';
          else if (user.role === 'HeadMaster') table = 'head_masters';
          else if (user.role === 'Teacher') table = 'teachers';
          else if (user.role === 'Parent') table = 'parents';
          else if (user.role === 'Student') table = 'students';
          
          if (table) {
            await supabase.from(table).update({ is_online: nextAppState === 'active' }).eq('id', user.id);
          }
        }
      } catch (err) {
        console.warn('AppState update error:', err);
      }
    };
    
    const subscription = AppState.addEventListener('change', handleAppStateChange);
    return () => {
      subscription.remove();
    };
  }, []);

  return (
    <SafeAreaProvider>
      <StatusBar barStyle="light-content" backgroundColor="#131313" />
      <View style={styles.container}>
        {!isAppReady ? (
          <AnimatedSplashScreen 
            onAnimationFinish={() => setAppReady(true)} 
          />
        ) : (
          <NavigationContainer theme={DarkTheme}>
            <Stack.Navigator 
              initialRouteName={initialRoute}
              screenOptions={{ 
                headerShown: false,
                contentStyle: { backgroundColor: '#131313' } 
              }}
            >
              <Stack.Screen name="OnboardingScreen" component={OnboardingScreen} />
              <Stack.Screen name="Authentication" component={Authentication} />
              <Stack.Screen name="PrincipalLayout" component={PrincipalLayout} />
              <Stack.Screen name="HeadMasterLayout" component={HeadMasterLayout} />
              <Stack.Screen name="TeacherLayout" component={TeacherLayout} />
              <Stack.Screen name="StudentLayout" component={StudentLayout} />
              <Stack.Screen name="ParentLayout" component={ParentLayout} />
              <Stack.Screen name="CreateTestWizard" component={CreateTestWizard} options={{ presentation: 'modal' }} />
              <Stack.Screen name="ManualQuestionBuilder" component={ManualQuestionBuilder} options={{ presentation: 'fullScreenModal' }} />
              <Stack.Screen name="AIGenerationExperience" component={AIGenerationExperience} options={{ presentation: 'fullScreenModal' }} />
              <Stack.Screen name="TeacherTestAnalytics" component={TeacherTestAnalytics} />
              <Stack.Screen name="StudentAttemptReview" component={StudentAttemptReview} />
              <Stack.Screen name="ActiveTestEngine" component={ActiveTestEngine} options={{ presentation: 'fullScreenModal', gestureEnabled: false }} />
              <Stack.Screen name="ExplyAcademicSummary" component={ExplyAcademicSummary} options={{ presentation: 'modal' }} />
              <Stack.Screen name="ParentAcademicInsights" component={ParentAcademicInsights} options={{ presentation: 'modal' }} />
            </Stack.Navigator>
          </NavigationContainer>
        )}
      </View>
    </SafeAreaProvider>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#131313',
  },
});
