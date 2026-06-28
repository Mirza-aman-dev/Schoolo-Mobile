import React, { useRef } from 'react';
import { View, Text, TouchableOpacity, StyleSheet } from 'react-native';
import { Canvas, useFrame } from '@react-three/fiber/native';
import { SafeAreaView } from 'react-native-safe-area-context';

function Box(props) {
  const meshRef = useRef(null);
  useFrame((state, delta) => {
    if (meshRef.current) {
      meshRef.current.rotation.x += delta * 0.5;
      meshRef.current.rotation.y += delta;
    }
  });

  return (
    <mesh {...props} ref={meshRef}>
      <boxGeometry args={[2, 2, 2]} />
      <meshStandardMaterial color="#6366f1" roughness={0.1} metalness={0.8} />
    </mesh>
  );
}

export default function LandingPage() {
  return (
    <SafeAreaView style={styles.container}>
      {/* 3D Background / Element Container */}
      <View style={styles.canvasContainer}>
        <Canvas>
          <ambientLight intensity={1.5} />
          <pointLight position={[10, 10, 10]} />
          <directionalLight position={[-5, 5, -5]} intensity={2} color="#10b981" />
          <Box position={[0, 0, 0]} />
        </Canvas>
      </View>

      {/* Content Container (Glassmorphism overlay) */}
      <View style={styles.contentWrapper} pointerEvents="box-none">
        <View style={styles.card}>
          <Text style={styles.title}>Schoolo</Text>
          <Text style={styles.subtitle}>Hello World!</Text>
          <Text style={styles.description}>
            Experience the future of education management with our premium, ultra-modern mobile platform.
          </Text>
          
          <TouchableOpacity 
            style={styles.button}
            activeOpacity={0.8}
          >
            <Text style={styles.buttonText}>Get Started</Text>
          </TouchableOpacity>
        </View>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#0a0a0a',
  },
  canvasContainer: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    height: '50%',
    zIndex: 0,
  },
  contentWrapper: {
    flex: 1,
    justifyContent: 'flex-end',
    paddingBottom: 48,
    paddingHorizontal: 24,
    zIndex: 10,
  },
  card: {
    backgroundColor: 'rgba(23, 23, 23, 0.8)',
    padding: 32,
    borderRadius: 24,
    borderWidth: 1,
    borderColor: 'rgba(99, 102, 241, 0.3)',
    shadowColor: 'rgba(79, 70, 229, 0.2)',
    shadowOffset: { width: 0, height: 0 },
    shadowOpacity: 1,
    shadowRadius: 15,
    elevation: 10,
  },
  title: {
    fontSize: 36,
    fontWeight: 'bold',
    color: '#ffffff',
    marginBottom: 8,
  },
  subtitle: {
    fontSize: 18,
    color: '#818cf8',
    marginBottom: 24,
    fontWeight: '500',
  },
  description: {
    color: '#a3a3a3',
    fontSize: 16,
    lineHeight: 24,
    marginBottom: 32,
  },
  button: {
    backgroundColor: '#4f46e5',
    paddingVertical: 16,
    borderRadius: 12,
    alignItems: 'center',
    shadowColor: 'rgba(79, 70, 229, 0.5)',
    shadowOffset: { width: 0, height: 10 },
    shadowOpacity: 1,
    shadowRadius: 15,
    elevation: 8,
  },
  buttonText: {
    color: '#ffffff',
    fontWeight: 'bold',
    fontSize: 18,
  },
});
