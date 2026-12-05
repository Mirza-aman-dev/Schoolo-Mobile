import React, { useState, useEffect } from 'react';
import { View, Text, StyleSheet, TouchableOpacity, Alert, ActivityIndicator, Platform } from 'react-native';
import { createDrawerNavigator, DrawerContentScrollView, DrawerItem } from '@react-navigation/drawer';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { MaterialIcons, Feather, Ionicons } from '@expo/vector-icons';
import { BlurView } from 'expo-blur';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Animated, { useAnimatedStyle, withSpring, withTiming } from 'react-native-reanimated';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { supabase } from '../lib/supabase';

// Import Teacher Features
import TeacherDashboard from '../features/teacher/Dashboard';
import TeacherClassesDirectory from '../features/teacher/ClassesDirectory';
import TeacherMyAttendance from '../features/teacher/MyAttendance';
import TeacherClassRegistry from '../features/teacher/ClassRegistryScreen';
import TeacherClassTimetable from '../features/teacher/ClassTimetableScreen';
import TeacherClassAttendance from '../features/teacher/ClassAttendanceScreen';
import TeacherLeaveManagement from '../features/teacher/LeaveManagementScreen';
import TeacherLessonPlanner from '../features/teacher/LessonPlanner';
import TeacherClubs from '../features/teacher/Clubs';
import TeacherTestEngine from '../features/teacher/TestEngineDashboard';

const Drawer = createDrawerNavigator();
const Tab = createBottomTabNavigator();

const theme = {
  background: '#131313',
  primary: '#8b5cf6', // Premium Purple
  onPrimary: '#2e1065',
  onSurface: '#e5e2e1',
  onSurfaceVariant: '#c7c4d8',
  surfaceContainer: '#201f1f',
  tabBarBackground: '#1c1b1b',
};

const PlaceholderScreen = ({ route }) => (
  <View style={styles.placeholderContainer}>
    <Text style={styles.placeholderText}>{route?.name || 'Menu'} is under construction.</Text>
  </View>
);

function CustomDrawerContent(props) {
  const { assignedClass, isClubIncharge } = props.extraData;

  return (
    <DrawerContentScrollView {...props} contentContainerStyle={{ paddingTop: 40 }}>
      <View style={{ padding: 20 }}>
        <Text style={{ color: theme.primary, fontSize: 24, fontWeight: 'bold' }}>Schoolo</Text>
        <Text style={{ color: theme.onSurfaceVariant, fontSize: 12, marginTop: 4 }}>Teacher Workspace</Text>
        
        {assignedClass && (
           <View style={{ marginTop: 12, backgroundColor: 'rgba(139, 92, 246, 0.1)', paddingHorizontal: 10, paddingVertical: 4, borderRadius: 8, alignSelf: 'flex-start' }}>
             <Text style={{ color: theme.primary, fontSize: 10, fontWeight: 'bold' }}>CLASS TEACHER: {assignedClass.class_name}</Text>
           </View>
        )}
      </View>
      
      {/* Base Tabs for all teachers */}
      <DrawerItem 
        label="Dashboard" 
        labelStyle={{ color: theme.onSurface }}
        icon={({ color }) => <MaterialIcons name="grid-view" size={24} color={theme.onSurfaceVariant} />}
        onPress={() => props.navigation.navigate('MainTabs', { screen: 'Dashboard' })} 
      />
      <DrawerItem 
        label="Classes Directory" 
        labelStyle={{ color: theme.onSurface }}
        icon={({ color }) => <Feather name="layers" size={24} color={theme.onSurfaceVariant} />}
        onPress={() => props.navigation.navigate('MainTabs', { screen: 'Classes Directory' })} 
      />
      <DrawerItem 
        label="My Attendance" 
        labelStyle={{ color: theme.onSurface }}
        icon={({ color }) => <Feather name="calendar" size={24} color={theme.onSurfaceVariant} />}
        onPress={() => props.navigation.navigate('MainTabs', { screen: 'My Attendance' })} 
      />
      <DrawerItem 
        label="Lesson Planner" 
        labelStyle={{ color: theme.onSurface }}
        icon={({ color }) => <MaterialIcons name="menu-book" size={24} color={theme.onSurfaceVariant} />}
        onPress={() => props.navigation.navigate('MainTabs', { screen: 'Lesson Planner' })} 
      />
      <DrawerItem 
        label="Test Engine" 
        labelStyle={{ color: theme.onSurface }}
        icon={({ color }) => <MaterialIcons name="psychology" size={24} color={theme.onSurfaceVariant} />}
        onPress={() => props.navigation.navigate('MainTabs', { screen: 'Test Engine' })} 
      />

      {/* Class Teacher specific tabs */}
      {assignedClass && (
        <>
          <View style={{ height: 1, backgroundColor: 'rgba(255,255,255,0.05)', marginVertical: 10 }} />
          <Text style={{ color: theme.onSurfaceVariant, fontSize: 10, fontWeight: 'bold', marginLeft: 20, marginBottom: 10 }}>ADMINISTRATION</Text>
          <DrawerItem 
            label={`Class ${assignedClass.class_name} Registry`}
            labelStyle={{ color: theme.onSurface }}
            icon={({ color }) => <MaterialIcons name="fact-check" size={24} color={theme.onSurfaceVariant} />}
            onPress={() => props.navigation.navigate('MainTabs', { screen: 'Registry' })} 
          />
          <DrawerItem 
            label={`Class ${assignedClass.class_name} Timetable`}
            labelStyle={{ color: theme.onSurface }}
            icon={({ color }) => <MaterialIcons name="event-note" size={24} color={theme.onSurfaceVariant} />}
            onPress={() => props.navigation.navigate('MainTabs', { screen: 'Timetable' })} 
          />
          <DrawerItem 
            label="Daily Attendance" 
            labelStyle={{ color: theme.onSurface }}
            icon={({ color }) => <Feather name="users" size={24} color={theme.onSurfaceVariant} />}
            onPress={() => props.navigation.navigate('MainTabs', { screen: 'Daily Attendance' })} 
          />
          <DrawerItem 
            label="Leave Approvals" 
            labelStyle={{ color: theme.onSurface }}
            icon={({ color }) => <Feather name="check-circle" size={24} color={theme.onSurfaceVariant} />}
            onPress={() => props.navigation.navigate('MainTabs', { screen: 'Leave Approvals' })} 
          />
        </>
      )}

      {/* Club Incharge Tab */}
      {isClubIncharge && (
        <>
          <View style={{ height: 1, backgroundColor: 'rgba(255,255,255,0.05)', marginVertical: 10 }} />
          <Text style={{ color: theme.onSurfaceVariant, fontSize: 10, fontWeight: 'bold', marginLeft: 20, marginBottom: 10 }}>EXTRACURRICULAR</Text>
          <DrawerItem 
            label="Clubs" 
            labelStyle={{ color: theme.onSurface }}
            icon={({ color }) => <Feather name="star" size={24} color={theme.onSurfaceVariant} />}
            onPress={() => props.navigation.navigate('MainTabs', { screen: 'Clubs' })} 
          />
        </>
      )}
      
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
  // Render only tabs meant for bottom nav
  const bottomNavRoutes = ['Dashboard', 'Classes Directory', 'Registry', 'MenuTrigger'];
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
            if (route.name === 'Dashboard') iconName = 'grid';
            else if (route.name === 'Classes Directory') iconName = 'layers';
            else if (route.name === 'Registry') iconName = 'file-text';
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

function TeacherHeader({ currentUser }) {
  const insets = useSafeAreaInsets();
  return (
    <BlurView intensity={Platform.OS === 'android' ? 100 : 30} tint="dark" style={[styles.appBar, { paddingTop: Math.max(insets.top, 16) + 8 }]}>
      <View style={{flexDirection: 'row', alignItems: 'center', gap: 12}}>
         <View style={styles.profileAvatarPlaceholder}>
            <Text style={{color: theme.onSurface, fontSize: 16, fontWeight: 'bold'}}>{currentUser?.username?.charAt(0) || 'T'}</Text>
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

export default function TeacherLayout() {
  const [currentUser, setCurrentUser] = useState(null);
  const [assignedClass, setAssignedClass] = useState(null);
  const [isClubIncharge, setIsClubIncharge] = useState(false);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    const fetchUserAndRoles = async () => {
      setIsLoading(true);
      const stored = await AsyncStorage.getItem('currentUser');
      if (stored) {
        const user = JSON.parse(stored);
        setCurrentUser(user);
        
        // 1. Check if Class Teacher
        const { data: classData } = await supabase
          .from('classes')
          .select('id, class_name')
          .eq('class_teacher_id', user.id)
          .maybeSingle();
        
        if (classData) setAssignedClass(classData);

        // 2. Check if Club Incharge
        const { data: clubsData } = await supabase
          .from('clubs')
          .select('id')
          .eq('incharge_teacher_id', user.id);
          
        if (clubsData && clubsData.length > 0) setIsClubIncharge(true);
      }
      setIsLoading(false);
    };
    
    fetchUserAndRoles();
  }, []);

  if (isLoading) {
    return (
      <View style={styles.placeholderContainer}>
        <ActivityIndicator size="large" color={theme.primary} />
      </View>
    );
  }

  // Define Bottom Tabs conditionally
  const TeacherTabs = () => (
    <Tab.Navigator
      tabBar={props => <CustomTabBar {...props} />}
      screenOptions={{ 
        headerShown: true,
        header: () => <TeacherHeader currentUser={currentUser} />,
        headerTransparent: true,
        animation: 'shift',
      }}
    >
      {/* Base Tabs */}
      <Tab.Screen name="Dashboard" component={TeacherDashboard} />
      <Tab.Screen name="Classes Directory" component={TeacherClassesDirectory} />
      <Tab.Screen name="My Attendance" component={TeacherMyAttendance} />
      <Tab.Screen name="Lesson Planner" component={TeacherLessonPlanner} />
      <Tab.Screen name="Test Engine" component={TeacherTestEngine} />
      
      {/* Conditionally rendered tabs (Accessible via Drawer, but registered in Navigator) */}
      {assignedClass && (
        <>
          <Tab.Screen name="Registry" component={TeacherClassRegistry} />
          <Tab.Screen name="Timetable" component={TeacherClassTimetable} />
          <Tab.Screen name="Daily Attendance" component={TeacherClassAttendance} />
          <Tab.Screen name="Leave Approvals" component={TeacherLeaveManagement} />
        </>
      )}

      {isClubIncharge && (
        <Tab.Screen name="Clubs" component={TeacherClubs} />
      )}

      {/* Always render Menu Trigger */}
      <Tab.Screen name="MenuTrigger" component={PlaceholderScreen} />
    </Tab.Navigator>
  );

  return (
    <Drawer.Navigator
      drawerContent={(props) => <CustomDrawerContent {...props} extraData={{ assignedClass, isClubIncharge }} />}
      screenOptions={{
        headerShown: false,
        drawerStyle: { backgroundColor: theme.background, width: 280 },
      }}
    >
      <Drawer.Screen name="MainTabs" component={TeacherTabs} />
    </Drawer.Navigator>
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
    color: theme.onSurfaceVariant,
    fontSize: 16,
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
  appBar: {
    position: 'absolute', top: 0, left: 0, right: 0, zIndex: 50,
    flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center',
    paddingHorizontal: 24, paddingVertical: 16, borderBottomWidth: 1,
    borderBottomColor: 'rgba(255,255,255,0.05)',
    backgroundColor: Platform.OS === 'android' ? 'rgba(10,10,10,0.85)' : 'transparent',
  },
  profileAvatarPlaceholder: { width: 32, height: 32, borderRadius: 16, backgroundColor: 'rgba(255,255,255,0.1)', justifyContent: 'center', alignItems: 'center', borderWidth: 1, borderColor: 'rgba(255,255,255,0.1)'},
  schoolName: { fontSize: 24, fontWeight: 'bold', color: theme.primary },
  iconBtn: { width: 40, height: 40, borderRadius: 20, backgroundColor: 'rgba(255,255,255,0.05)', justifyContent: 'center', alignItems: 'center' },
  notificationBadge: { position: 'absolute', top: 8, right: 8, width: 8, height: 8, borderRadius: 4, backgroundColor: '#ffb4ab', borderWidth: 1, borderColor: theme.background }
});
