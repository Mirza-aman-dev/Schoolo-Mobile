import React, { useRef, useEffect } from 'react';
import { StyleSheet, Animated } from 'react-native';
import LottieView from 'lottie-react-native';
import * as SplashScreen from 'expo-splash-screen';

export default function AnimatedSplashScreen({ onAnimationFinish }) {
  const fadeAnim = useRef(new Animated.Value(1)).current;
  const animation = useRef(null);

  useEffect(() => {
    // Hide the native splash screen so we can show our Lottie one
    SplashScreen.hideAsync().catch(() => {});
  }, []);

  const handleAnimationFinish = () => {
    // Fade out the splash screen view
    Animated.timing(fadeAnim, {
      toValue: 0,
      duration: 500,
      useNativeDriver: true,
    }).start(() => {
      onAnimationFinish();
    });
  };

  return (
    <Animated.View style={[styles.container, { opacity: fadeAnim }]}>
      <LottieView
        ref={animation}
        source={require('../../assets/splash-animation.json')}
        autoPlay
        loop={false}
        onAnimationFinish={handleAnimationFinish}
        style={styles.lottie}
      />
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  container: {
    ...StyleSheet.absoluteFillObject,
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 999,
    backgroundColor: '#0a0a0a',
  },
  lottie: {
    width: '100%',
    height: '100%',
  },
});
