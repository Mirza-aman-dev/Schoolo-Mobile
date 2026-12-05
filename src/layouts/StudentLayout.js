import React, { useState, useEffect } from 'react';
import { View, Text, StyleSheet, TouchableOpacity, Alert, ActivityIndicator, Platform } from 'react-native';
import { createDrawerNavigator, DrawerContentScrollView, DrawerItem } from '@react-navigation/drawer';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { MaterialIcons, Feather } from '@expo/vector-icons';
import { BlurView } from 'expo-blur';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Animated, { useAnimatedStyle, withSpring, withTiming } from 'react-native-reanimated';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { supabase } from '../lib/supabase';

// Import Student Features
import StudentDashboard from '../features/student/Dashboard';
import StudentAcademics from '../features/student/Academics';
import StudentResultsScreen from '../features/student/StudentResultsScreen';
import StudentClassProfile from '../features/student/StudentClassProfile';
import StudentTrackersScreen from '../features/student/StudentTrackersScreen';
import StudentTestDashboard from '../features/student/StudentTestDashboard';

const Drawer = createDrawerNavigator();
const Tab = createBottomTabNavigator();

const theme = {
  background: '#131313',
  primary: '#6366f1', // Indigo
  onPrimary: '#312e81',
  onSurface: '#e5e2e1',
  onSurfaceVariant: '#a1a1aa',
  surfaceContainer: '#201f1f',
  tabBarBackground: '#1c1b1b',
};

const PlaceholderScreen = ({ route }) => (
  <View style={styles.placeholderContainer}>
    <Text style={styles.placeholderText}>{route?.name || 'Menu'} is under construction.</Text>
  </View>
);

function CustomDrawerContent(props) {
  const { currentUser } = props.extraData || {};

  return (
    <DrawerContentScrollView {...props} contentContainerStyle={{ paddingTop: 40 }}>
      <View style={{ padding: 20 }}>
        <Text style={{ color: theme.primary, fontSize: 24, fontWeight: 'bold' }}>Schoolo</Text>
        <Text style={{ color: theme.onSurfaceVariant, fontSize: 12, marginTop: 4 }}>Student Workspace</Text>
        
        {currentUser && (
           <View style={{ marginTop: 12, backgroundColor: 'rgba(99, 102, 241, 0.1)', paddingHorizontal: 10, paddingVertical: 4, borderRadius: 8, alignSelf: 'flex-start' }}>
             <Text style={{ color: theme.primary, fontSize: 10, fontWeight: 'bold' }}>ROLL NO: {currentUser.roll_number || 'N/A'}</Text>
           </View>
        )}
      </View>
      
      {/* Base Tabs for all students */}
      <DrawerItem 
        label="My Hub" 
        labelStyle={{ color: theme.onSurface }}
        icon={({ color }) => <MaterialIcons name="grid-view" size={24} color={theme.onSurfaceVariant} />}
        onPress={() => props.navigation.navigate('MainTabs', { screen: 'My Hub' })} 
      />
      <DrawerItem 
        label="Academics" 
        labelStyle={{ color: theme.onSurface }}
        icon={({ color }) => <Feather name="book-open" size={24} color={theme.onSurfaceVariant} />}
        onPress={() => props.navigation.navigate('MainTabs', { screen: 'Academics' })} 
      />
      <DrawerItem 
        label="Timetable" 
        labelStyle={{ color: theme.onSurface }}
        icon={({ color }) => <Feather name="calendar" size={24} color={theme.onSurfaceVariant} />}
        onPress={() => props.navigation.navigate('MainTabs', { screen: 'Timetable' })} 
      />
      <DrawerItem 
        label="Results" 
        labelStyle={{ color: theme.onSurface }}
        icon={({ color }) => <Feather name="award" size={24} color={theme.onSurfaceVariant} />}
        onPress={() => props.navigation.navigate('MainTabs', { screen: 'Results' })} 
      />
      <DrawerItem 
        label="Behavior Tracker" 
        labelStyle={{ color: theme.onSurface }}
        icon={({ color }) => <Feather name="activity" size={24} color={theme.onSurfaceVariant} />}
        onPress={() => props.navigation.navigate('MainTabs', { screen: 'Behavior Tracker' })} 
      />
      <DrawerItem 
        label="Online Test" 
        labelStyle={{ color: theme.onSurface }}
        icon={({ color }) => <MaterialIcons name="psychology" size={24} color={theme.onSurfaceVariant} />}
        onPress={() => props.navigation.navigate('MainTabs', { screen: 'Online Test' })} 
      />
      
      <View style={{ height: 1, backgroundColor: 'rgba(255,255,255,0.1)', marginVertical: 10 }} />
      <DrawerItem 
        label="Sign Out" 
        labelStyle={{ color: '#ffb4ab' }}
        icon={({ color }) => <Feather name="log-out" size={24} color="#ffb4ab" />}
        onPress={() => {
          Alert.alert(
            "Confirm Sign Out",
            "Are you sure you want to securely end your session?",
            [
              { text: "Cancel", style: "cancel" },
              { text: "Sign Out", style: "destructive", onPress: async () => {
                const stored = await AsyncStorage.getItem('currentUser');
                if (stored) {
                  const user = JSON.parse(stored);
                  await supabase.from('students').update({ is_online: false }).eq('id', user.id);
                }
                await AsyncStorage.removeItem('currentUser');
                props.navigation.reset({ index: 0, routes: [{ name: 'Authentication' }] });
              }}
            ]
          );
        }}
      />
    </DrawerContentScrollView>
  );
}

const AnimatedTabItem = ({ isFocused, onPress, onLongPress, iconName, options }) => {
  const animatedStyles = useAnimatedStyle(() => {
    return {
      transform: [{ scale: withSpring(isFocused ? 1.15 : 1, { damping: 14, stiffness: 250 }) }],
      backgroundColor: withTiming(isFocused ? theme.primary : 'rgba(0,0,0,0)', { duration: 250 }),
      opacity: withTiming(isFocused ? 1 : 0.6, { duration: 200 }),
    };
  });

  return (
    <TouchableOpacity
      accessibilityRole="button"
      accessibilityState={isFocused ? { selected: true } : {}}
      accessibilityLabel={options.tabBarAccessibilityLabel}
      testID={options.tabBarTestID}
      onPress={onPress}
      onLongPress={onLongPress}
      style={styles.tabButton}
      activeOpacity={0.8}
    >
      <Animated.View style={[styles.tabIconContainer, animatedStyles]}>
        <Feather 
          name={iconName} 
          size={20} 
          color={isFocused ? '#000' : theme.onSurface} 
        />
      </Animated.View>
    </TouchableOpacity>
  );
};

function CustomTabBar({ state, descriptors, navigation }) {
  const bottomNavRoutes = ['My Hub', 'Academics', 'Timetable', 'MenuTrigger'];
  const renderedRoutes = state.routes.filter(r => bottomNavRoutes.includes(r.name));

  return (
    <View style={styles.tabBarContainer}>
      <BlurView intensity={Platform.OS === 'android' ? 100 : 90} tint="dark" style={styles.tabBarBlur}>
        <View style={styles.tabBar}>
          {renderedRoutes.map((route, index) => {
            const { options } = descriptors[route.key];
            const isFocused = state.routes[state.index].name === route.name;
  
            const onPress = () => {
              if (route.name === 'MenuTrigger') {
                navigation.openDrawer();
                return;
              }
              const event = navigation.emit({ type: 'tabPress', target: route.key, canPreventDefault: true });
              if (!isFocused && !event.defaultPrevented) {
                navigation.navigate(route.name);
              }
            };
  
            const onLongPress = () => {
              navigation.emit({ type: 'tabLongPress', target: route.key });
            };
  
            let iconName;
            if (route.name === 'My Hub') iconName = 'grid';
            else if (route.name === 'Academics') iconName = 'book-open';
            else if (route.name === 'Timetable') iconName = 'calendar';
            else if (route.name === 'MenuTrigger') iconName = 'menu';
  
            return (
              <AnimatedTabItem
                key={index}
                isFocused={isFocused}
                onPress={onPress}
                onLongPress={onLongPress}
                iconName={iconName}
                options={options}
              />
            );
          })}
        </View>
      </BlurView>
    </View>
  );
}

function StudentHeader({ currentUser }) {
  const insets = useSafeAreaInsets();
  return (
    <BlurView intensity={Platform.OS === 'android' ? 100 : 30} tint="dark" style={[styles.appBar, { paddingTop: Math.max(insets.top, 16) + 8 }]}>
      <View style={{flexDirection: 'row', alignItems: 'center', gap: 12}}>
         <View style={styles.profileAvatarPlaceholder}>
            <Text style={{color: theme.onSurface, fontSize: 16, fontWeight: 'bold'}}>{currentUser?.username?.charAt(0) || 'S'}</Text>
         </View>
         <Text style={styles.schoolName}>Schoolo</Text>
      </View>
      <View style={{flexDirection: 'row', gap: 12, alignItems: 'center'}}>
        <TouchableOpacity style={styles.iconBtn}>
          <MaterialIcons name="notifications" size={24} color={theme.onSurfaceVariant} />
          <View style={styles.notificationBadge} />
        </TouchableOpacity>
      </View>
    </BlurView>
  );
}

export default function StudentLayout() {
  const [currentUser, setCurrentUser] = useState(null);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    const fetchUser = async () => {
      setIsLoading(true);
      const stored = await AsyncStorage.getItem('currentUser');
      if (stored) {
        const parsed = JSON.parse(stored);
        const { data, error } = await supabase.from('students').select('*').eq('id', parsed.id).single();
        if (data && !error) {
          setCurrentUser(data);
        } else {
          setCurrentUser(parsed);
        }
      }
      setIsLoading(false);
    };
    
    fetchUser();
  }, []);

  if (isLoading) {
    return (
      <View style={styles.placeholderContainer}>
        <ActivityIndicator size="large" color={theme.primary} />
      </View>
    );
  }

  const BottomTabs = () => (
    <View style={{ flex: 1 }}>
      <Tab.Navigator
        tabBar={(props) => <CustomTabBar {...props} />}
        screenOptions={{
          headerTransparent: true,
          header: () => <StudentHeader currentUser={currentUser} />,
          sceneStyle: { backgroundColor: theme.background },
        }}
      >
        <Tab.Screen name="My Hub" component={StudentDashboard} />
        <Tab.Screen name="Academics" component={StudentAcademics} />
        <Tab.Screen name="Timetable" component={StudentClassProfile} />
        <Tab.Screen name="Results" component={StudentResultsScreen} />
        <Tab.Screen name="Behavior Tracker" component={StudentTrackersScreen} />
        <Tab.Screen name="Online Test" component={StudentTestDashboard} />
        <Tab.Screen 
          name="MenuTrigger" 
          component={PlaceholderScreen} 
          options={{ tabBarButton: () => null }}
        />
      </Tab.Navigator>
    </View>
  );

  return (
    <View style={{ flex: 1, backgroundColor: theme.background }}>
      <Drawer.Navigator
        drawerContent={(props) => <CustomDrawerContent {...props} extraData={{ currentUser }} />}
        screenOptions={{
          headerShown: false,
          drawerType: 'front',
          drawerStyle: {
            backgroundColor: theme.background,
            width: 300,
          },
          sceneContainerStyle: { backgroundColor: theme.background },
        }}
      >
        <Drawer.Screen name="MainTabs" component={BottomTabs} />
      </Drawer.Navigator>
    </View>
  );
}

const styles = StyleSheet.create({
  placeholderContainer: {
    flex: 1,
    backgroundColor: theme.background,
    justifyContent: 'center',
    alignItems: 'center',
  },
  placeholderText: {
    color: theme.onSurface,
    fontSize: 18,
  },
  appBar: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 20,
    paddingBottom: 16,
    zIndex: 100,
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(255,255,255,0.05)',
    backgroundColor: Platform.OS === 'android' ? 'rgba(10,10,10,0.85)' : 'transparent',
  },
  profileAvatarPlaceholder: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: 'rgba(255,255,255,0.1)',
    justifyContent: 'center',
    alignItems: 'center',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.2)'
  },
  schoolName: {
    color: theme.onSurface,
    fontSize: 18,
    fontWeight: 'bold',
    letterSpacing: 0.5,
  },
  iconBtn: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: 'rgba(255,255,255,0.05)',
    justifyContent: 'center',
    alignItems: 'center',
  },
  notificationBadge: {
    position: 'absolute',
    top: 10,
    right: 10,
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: theme.primary,
    borderWidth: 2,
    borderColor: theme.background
  },
  tabBarContainer: {
    position: 'absolute',
    bottom: 24,
    left: 24,
    right: 24,
    height: 68,
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 10 },
    shadowOpacity: 0.5,
    shadowRadius: 15,
    elevation: 10,
  },
  tabBarBlur: {
    width: '100%',
    maxWidth: 400,
    borderRadius: 34,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.15)',
    backgroundColor: Platform.OS === 'android' ? 'rgba(10,10,10,0.85)' : 'transparent',
  },
  tabBar: {
    flexDirection: 'row',
    height: 68,
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 12,
    backgroundColor: 'rgba(30, 30, 30, 0.45)', 
  },
  tabButton: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  tabIconContainer: {
    width: 48,
    height: 48,
    borderRadius: 24,
    justifyContent: 'center',
    alignItems: 'center',
  },
});
