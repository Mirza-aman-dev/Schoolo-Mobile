import React, { useState, useRef } from 'react';
import { 
  View, 
  Text, 
  StyleSheet, 
  TouchableOpacity,
  FlatList,
  Dimensions,
  Animated
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { MaterialIcons } from '@expo/vector-icons';
import AsyncStorage from '@react-native-async-storage/async-storage';

const { width } = Dimensions.get('window');

const theme = {
  background: '#131313',
  primary: '#c3c0ff',
  primaryContainer: '#4f46e5',
  onPrimaryContainer: '#dad7ff',
  secondary: '#4edea3',
  surfaceContainer: '#201f1f',
  onSurface: '#e5e2e1',
  onSurfaceVariant: '#c7c4d8',
  surfaceVariant: '#353534'
};

const slides = [
  {
    id: '1',
    title: '360° Academic Tracking',
    subtitle: 'Real-time insights into student growth and performance.',
    icon: 'bar-chart',
    topTag: 'Live Attendance',
    bottomTag: 'Insight Ready',
    topTagColor: theme.secondary,
    bottomTagColor: theme.primaryContainer
  },
  {
    id: '2',
    title: 'Universal Ecosystem',
    subtitle: 'Connects Principals, Teachers, Students, and Parents instantly.',
    icon: 'public',
    topTag: 'Live Sync',
    bottomTag: 'Secure Network',
    topTagColor: theme.primary,
    bottomTagColor: theme.secondary
  },
  {
    id: '3',
    title: 'Exply AI Intelligence',
    subtitle: 'Automated synthesis of your school\'s global telemetry.',
    icon: 'auto-awesome',
    topTag: 'Exply Engine',
    bottomTag: 'Instant Briefings',
    topTagColor: theme.tertiary || '#ffb95f',
    bottomTagColor: theme.primaryContainer
  }
];

export default function OnboardingScreen({ navigation }) {
  const [currentIndex, setCurrentIndex] = useState(0);
  const slidesRef = useRef(null);
  const scrollX = useRef(new Animated.Value(0)).current;

  const handleContinue = async () => {
    if (currentIndex < slides.length - 1) {
      slidesRef.current.scrollToIndex({ index: currentIndex + 1 });
    } else {
      try {
        await AsyncStorage.setItem('hasOnboarded', 'true');
        navigation.replace('Authentication');
      } catch (error) {
        console.error('Error saving onboarding state:', error);
        navigation.replace('Authentication');
      }
    }
  };

  const viewableItemsChanged = useRef(({ viewableItems }) => {
    if (viewableItems && viewableItems.length > 0) {
      setCurrentIndex(viewableItems[0].index);
    }
  }).current;

  const viewConfig = useRef({ viewAreaCoveragePercentThreshold: 50 }).current;

  const renderItem = ({ item }) => {
    return (
      <View style={[styles.slideContainer, { width }]}>
        {/* Illustration Area */}
        <View style={styles.illustrationContainer}>
          <View style={styles.ringOuter} />
          <View style={styles.ringInner} />
          <View style={styles.centerIconContainer}>
            <MaterialIcons name={item.icon} size={48} color={theme.primaryContainer} />
          </View>
          
          {/* Floating Data Points */}
          <View style={[styles.floatingTag, styles.tagTop]}>
            <View style={[styles.tagDot, { backgroundColor: item.topTagColor }]} />
            <Text style={styles.tagText}>{item.topTag}</Text>
          </View>

          <View style={[styles.floatingTag, styles.tagBottom]}>
            <View style={[styles.tagDot, { backgroundColor: item.bottomTagColor }]} />
            <Text style={styles.tagText}>{item.bottomTag}</Text>
          </View>
        </View>

        {/* Content Area */}
        <View style={styles.contentArea}>
          <View style={styles.glassCard}>
            <Text style={styles.title}>{item.title}</Text>
            <Text style={styles.subtitle}>
              {item.subtitle}
            </Text>
          </View>
        </View>
      </View>
    );
  };

  return (
    <SafeAreaView style={styles.safeArea}>
      <View style={styles.container}>
        
        <View style={styles.listContainer}>
          <FlatList 
            data={slides}
            renderItem={renderItem}
            horizontal
            showsHorizontalScrollIndicator={false}
            pagingEnabled
            bounces={false}
            keyExtractor={(item) => item.id}
            onScroll={Animated.event(
              [{ nativeEvent: { contentOffset: { x: scrollX } } }],
              { useNativeDriver: false }
            )}
            scrollEventThrottle={32}
            onViewableItemsChanged={viewableItemsChanged}
            viewabilityConfig={viewConfig}
            ref={slidesRef}
          />
        </View>

        <View style={styles.bottomSection}>
          <TouchableOpacity 
            style={styles.continueButton}
            onPress={handleContinue}
            activeOpacity={0.8}
          >
            <Text style={styles.continueButtonText}>
              {currentIndex === slides.length - 1 ? "Get Started ➔" : "Continue ➔"}
            </Text>
          </TouchableOpacity>

          {/* Progress Dots */}
          <View style={styles.progressContainer}>
            {slides.map((_, i) => {
              const inputRange = [(i - 1) * width, i * width, (i + 1) * width];
              const dotWidth = scrollX.interpolate({
                inputRange,
                outputRange: [8, 32, 8],
                extrapolate: 'clamp'
              });
              const backgroundColor = scrollX.interpolate({
                inputRange,
                outputRange: [theme.surfaceVariant, theme.primary, theme.surfaceVariant],
                extrapolate: 'clamp'
              });
              
              return (
                <Animated.View 
                  style={[styles.dot, { width: dotWidth, backgroundColor }]} 
                  key={i.toString()} 
                />
              );
            })}
          </View>
        </View>

      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: theme.background,
  },
  container: {
    flex: 1,
    justifyContent: 'space-between',
  },
  listContainer: {
    flex: 1,
  },
  slideContainer: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'flex-start',
    paddingTop: 64,
  },
  illustrationContainer: {
    height: 300,
    width: '100%',
    alignItems: 'center',
    justifyContent: 'center',
  },
  ringOuter: {
    position: 'absolute',
    width: 256,
    height: 256,
    borderRadius: 128,
    borderWidth: 1,
    borderColor: 'rgba(195, 192, 255, 0.2)',
  },
  ringInner: {
    position: 'absolute',
    width: 224,
    height: 224,
    borderRadius: 112,
    borderWidth: 1,
    borderStyle: 'dashed',
    borderColor: 'rgba(78, 222, 163, 0.3)',
  },
  centerIconContainer: {
    width: 96,
    height: 96,
    borderRadius: 48,
    borderWidth: 2,
    borderColor: theme.primaryContainer,
    backgroundColor: 'rgba(32, 31, 31, 0.5)',
    justifyContent: 'center',
    alignItems: 'center',
    shadowColor: theme.primaryContainer,
    shadowOffset: { width: 0, height: 0 },
    shadowOpacity: 0.3,
    shadowRadius: 20,
    elevation: 10,
  },
  centerIcon: {
    fontSize: 48,
  },
  floatingTag: {
    position: 'absolute',
    backgroundColor: theme.surfaceContainer,
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.05)',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.3,
    shadowRadius: 10,
    elevation: 8,
  },
  tagTop: {
    top: '20%',
    right: '15%',
  },
  tagBottom: {
    bottom: '25%',
    left: '10%',
  },
  tagDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
  },
  tagText: {
    color: theme.onSurface,
    fontSize: 12,
    fontWeight: '600',
    textTransform: 'uppercase',
  },
  contentArea: {
    width: '100%',
    paddingHorizontal: 16,
    paddingTop: 32,
    alignItems: 'center',
  },
  glassCard: {
    backgroundColor: 'rgba(23, 23, 23, 0.6)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.08)',
    borderRadius: 32,
    padding: 32,
    width: '100%',
    alignItems: 'center',
  },
  title: {
    fontSize: 28,
    fontWeight: '600',
    color: theme.onSurface,
    marginBottom: 16,
    textAlign: 'center',
  },
  subtitle: {
    fontSize: 16,
    color: theme.onSurfaceVariant,
    textAlign: 'center',
    maxWidth: 280,
  },
  bottomSection: {
    width: '100%',
    paddingHorizontal: 16,
    alignItems: 'center',
    paddingBottom: 48,
  },
  continueButton: {
    backgroundColor: theme.primaryContainer,
    width: '100%',
    maxWidth: 280,
    paddingVertical: 16,
    borderRadius: 999,
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: theme.primaryContainer,
    shadowOffset: { width: 0, height: 10 },
    shadowOpacity: 0.5,
    shadowRadius: 30,
    elevation: 10,
    marginBottom: 24,
  },
  continueButtonText: {
    color: theme.onPrimaryContainer,
    fontSize: 20,
    fontWeight: '600',
  },
  progressContainer: {
    flexDirection: 'row',
    gap: 8,
    alignItems: 'center',
  },
  dot: {
    height: 8,
    borderRadius: 4,
  },
});
