import React, { useState, useEffect } from 'react';
import { View, StyleSheet } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import * as SplashScreen from 'expo-splash-screen';

import AnimatedSplashScreen from './src/components/AnimatedSplashScreen';
import LandingPage from './src/screens/LandingPage';

// Prevent native splash screen from auto-hiding
SplashScreen.preventAutoHideAsync().catch(() => {});

export default function App() {
  const [isAppReady, setAppReady] = useState(false);
  const [isSplashAnimationComplete, setSplashAnimationComplete] = useState(false);

  useEffect(() => {
    // Perform any data fetching or asset loading here
    setTimeout(() => {
      setAppReady(true);
    }, 500); // Simulate some loading time
  }, []);

  return (
    <SafeAreaProvider>
      <View style={styles.container}>
        {(!isAppReady || !isSplashAnimationComplete) && (
          <AnimatedSplashScreen 
            onAnimationFinish={() => setSplashAnimationComplete(true)} 
          />
        )}
        
        {isAppReady && isSplashAnimationComplete && (
          <LandingPage />
        )}
      </View>
    </SafeAreaProvider>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#0a0a0a',
  },
});
