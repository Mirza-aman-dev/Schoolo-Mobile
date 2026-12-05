import React, { useRef, useEffect } from 'react';
import { StyleSheet, Animated, Text, View, StatusBar, Platform } from 'react-native';
import * as SplashScreen from 'expo-splash-screen';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';

export default function AnimatedSplashScreen({ onAnimationFinish }) {
  const containerOpacity = useRef(new Animated.Value(1)).current;
  
  // Icon animation
  const iconTranslateY = useRef(new Animated.Value(-400)).current; // Drop from top
  const iconOpacity = useRef(new Animated.Value(0)).current;
  const iconRotate = useRef(new Animated.Value(0)).current; // 0 to 1 (first spin), 1 to 2 (second spin)

  // Title animation (whole word)
  const titleOpacity = useRef(new Animated.Value(0)).current;
  const titleTranslateY = useRef(new Animated.Value(20)).current;

  // Wave letters animation (for the color wave effect)
  const titleText = "SCHOOLO".split('');
  const letterWaveAnims = useRef(titleText.map(() => new Animated.Value(0))).current;

  // Subtitle animation
  const subtitleOpacity = useRef(new Animated.Value(0)).current;
  const subtitleTranslateY = useRef(new Animated.Value(15)).current;

  useEffect(() => {
    // Hide native splash screen immediately
    SplashScreen.hideAsync().catch(() => {});

    // Create the color wave animations array
    const waveAnimations = titleText.map((_, index) => {
      return Animated.timing(letterWaveAnims[index], {
        toValue: 1,
        duration: 800,
        useNativeDriver: false, // Must be false for color interpolation
      });
    });

    Animated.sequence([
      Animated.delay(200), // Short pause before drop
      
      // 1. Icon drops in and text arrives immediately after
      Animated.parallel([
        // Icon animations
        Animated.timing(iconOpacity, { toValue: 1, duration: 300, useNativeDriver: true }),
        Animated.spring(iconTranslateY, { 
          toValue: 0, 
          friction: 5, 
          tension: 60,
          useNativeDriver: true 
        }),
        Animated.timing(iconRotate, {
          toValue: 1,
          duration: 600,
          useNativeDriver: true,
        }),
        
        // Text animations start overlapping the end of the icon drop
        Animated.timing(titleOpacity, { toValue: 1, duration: 600, delay: 350, useNativeDriver: true }),
        Animated.timing(titleTranslateY, { toValue: 0, duration: 600, delay: 350, useNativeDriver: true }),
        
        Animated.timing(subtitleOpacity, { toValue: 1, duration: 600, delay: 450, useNativeDriver: true }),
        Animated.timing(subtitleTranslateY, { toValue: 0, duration: 600, delay: 450, useNativeDriver: true }),
      ]),
      
      // 2. Cinematic Color Wave moving left to right
      Animated.stagger(100, waveAnimations), 
      
      Animated.delay(700), // Hold on screen so user can enjoy the effect
      
      // 6. Fade out entire splash screen
      Animated.timing(containerOpacity, {
        toValue: 0,
        duration: 700,
        useNativeDriver: true,
      })
    ]).start(() => {
      onAnimationFinish();
    });
  }, []);

  // Interpolate rotation values
  const spin = iconRotate.interpolate({
    inputRange: [0, 1, 2],
    outputRange: ['0deg', '360deg', '720deg']
  });

  return (
    <Animated.View style={[styles.container, { opacity: containerOpacity }]}>
      <StatusBar barStyle="light-content" backgroundColor="#050505" />
      
      <LinearGradient colors={['#0a0a0a', '#050505', '#000000']} style={StyleSheet.absoluteFillObject} />
      
      <View style={styles.content}>
        
        <Animated.View style={[
          styles.iconContainer, 
          { 
            opacity: iconOpacity, 
            transform: [
              { translateY: iconTranslateY },
              { rotate: spin }
            ] 
          }
        ]}>
          <Ionicons name="aperture-outline" size={72} color="#ffffff" />
        </Animated.View>
        
        <Animated.View style={[styles.titleContainer, { opacity: titleOpacity, transform: [{ translateY: titleTranslateY }] }]}>
          {titleText.map((letter, index) => {
            // Interpolate color from White -> Cyan -> Purple -> Gold -> White
            const color = letterWaveAnims[index].interpolate({
              inputRange: [0, 0.25, 0.5, 0.75, 1],
              outputRange: ['#ffffff', '#00f2fe', '#4facfe', '#f093fb', '#ffffff']
            });

            return (
              <Animated.Text key={index} style={[styles.titleLetter, { color }]}>
                {letter}
              </Animated.Text>
            );
          })}
        </Animated.View>
        
        <Animated.View style={{ opacity: subtitleOpacity, transform: [{ translateY: subtitleTranslateY }], marginTop: 24, flexDirection: 'row', alignItems: 'center' }}>
          <Ionicons name="sparkles" size={14} color="#a1a1aa" style={{ marginRight: 6 }} />
          <Text style={styles.subtitle}>EXPELY AI POWERED</Text>
        </Animated.View>
        
      </View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  container: {
    position: 'absolute', top: 0, left: 0, right: 0, bottom: 0,
    width: '100%', height: '100%',
    zIndex: 9999, backgroundColor: '#000',
  },
  content: {
    flex: 1, alignItems: 'center', justifyContent: 'center',
  },
  iconContainer: {
    marginBottom: 20,
    shadowColor: '#fff',
    shadowOffset: { width: 0, height: 0 },
    shadowOpacity: 0.15,
    shadowRadius: 15,
    elevation: 8,
  },
  titleContainer: {
    flexDirection: 'row',
    justifyContent: 'center',
    marginLeft: 4, 
  },
  titleLetter: {
    fontSize: 46,
    letterSpacing: 4,
    textTransform: 'uppercase',
    ...Platform.select({
      ios: { 
        fontFamily: 'Avenir Next',
        fontWeight: '600',
      }, 
      android: { 
        fontFamily: 'sans-serif-medium',
      }
    })
  },
  subtitle: {
    fontSize: 12,
    color: '#a1a1aa',
    letterSpacing: 4,
    ...Platform.select({
      ios: { 
        fontFamily: 'Avenir Next',
        fontWeight: '500',
      },
      android: { 
        fontFamily: 'sans-serif-medium',
      }
    })
  }
});