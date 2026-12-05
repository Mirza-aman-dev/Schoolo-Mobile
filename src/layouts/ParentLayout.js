import React, { useState, useEffect, createContext } from 'react';
import { View, Text, StyleSheet, TouchableOpacity, ActivityIndicator, Alert, ScrollView, Platform } from 'react-native';
import { createDrawerNavigator, DrawerContentScrollView, DrawerItem } from '@react-navigation/drawer';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { MaterialIcons, Feather } from '@expo/vector-icons';
import { BlurView } from 'expo-blur';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { supabase } from '../lib/supabase';
import Animated, { useAnimatedStyle, withSpring, withTiming } from 'react-native-reanimated';
import ParentDashboard from '../features/parent/ParentDashboardScreen';
import ParentAcademics from '../features/parent/ParentAcademics';
import ParentBehavior from '../features/parent/ParentBehavior';
import ParentBroadcasts from '../features/parent/ParentBroadcasts';
import ParentResults from '../features/parent/ParentResults';
import ParentCalendar from '../features/parent/ParentCalendar';
import { ParentContext } from '../context/ParentContext';

const Drawer = createDrawerNavigator();
const Tab = createBottomTabNavigator();

const theme = {
  background: '#131313',
  primary: '#ffb95f', // Parent specific accent (Orange/Gold)
  onSurface: '#e5e2e1',
  onSurfaceVariant: '#a1a1aa',
  surface: '#1c1b1b',
  border: 'rgba(255,255,255,0.05)',
  surfaceContainer: '#201f1f',
};

const PlaceholderScreen = ({ route }) => (
  <View style={styles.placeholderContainer}>
    <Text style={styles.placeholderText}>{route?.name || 'Screen'} is under construction.</Text>
  </View>
);

function CustomDrawerContent(props) {
  const { currentUser } = props.extraData || {};

  return (
    <DrawerContentScrollView {...props} contentContainerStyle={{ paddingTop: 40 }}>
      <View style={{ padding: 20 }}>
        <Text style={{ color: theme.primary, fontSize: 24, fontWeight: 'bold' }}>Schoolo</Text>
        <Text style={{ color: theme.onSurfaceVariant, fontSize: 12, marginTop: 4 }}>Family Hub</Text>
        
        {currentUser && (
           <View style={{ marginTop: 12, backgroundColor: 'rgba(255, 185, 95, 0.1)', paddingHorizontal: 10, paddingVertical: 4, borderRadius: 8, alignSelf: 'flex-start' }}>
             <Text style={{ color: theme.primary, fontSize: 10, fontWeight: 'bold' }}>PARENT: {currentUser.username || 'User'}</Text>
           </View>
        )}
      </View>
      
      <DrawerItem 
        label="Command Center" 
        labelStyle={{ color: theme.onSurface }}
        icon={({ color }) => <MaterialIcons name="grid-view" size={24} color={theme.onSurfaceVariant} />}
        onPress={() => props.navigation.navigate('MainTabs', { screen: 'Command Center' })} 
      />
      <DrawerItem 
        label="Academics" 
        labelStyle={{ color: theme.onSurface }}
        icon={({ color }) => <Feather name="trending-up" size={24} color={theme.onSurfaceVariant} />}
        onPress={() => props.navigation.navigate('MainTabs', { screen: 'Academics' })} 
      />
      <DrawerItem 
        label="Behavior" 
        labelStyle={{ color: theme.onSurface }}
        icon={({ color }) => <Feather name="activity" size={24} color={theme.onSurfaceVariant} />}
        onPress={() => props.navigation.navigate('MainTabs', { screen: 'Behavior' })} 
      />
      <DrawerItem 
        label="Terminal Results" 
        labelStyle={{ color: theme.onSurface }}
        icon={({ color }) => <Feather name="file-text" size={24} color={theme.onSurfaceVariant} />}
        onPress={() => props.navigation.navigate('MainTabs', { screen: 'Results' })} 
      />
      <DrawerItem 
        label="Broadcasts" 
        labelStyle={{ color: theme.onSurface }}
        icon={({ color }) => <Feather name="bell" size={24} color={theme.onSurfaceVariant} />}
        onPress={() => props.navigation.navigate('MainTabs', { screen: 'Broadcasts' })} 
      />
      <DrawerItem 
        label="Calendar" 
        labelStyle={{ color: theme.onSurface }}
        icon={({ color }) => <Feather name="calendar" size={24} color={theme.onSurfaceVariant} />}
        onPress={() => props.navigation.navigate('MainTabs', { screen: 'Calendar' })} 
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
  const bottomNavRoutes = ['Command Center', 'Academics', 'Results', 'MenuTrigger'];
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
            if (route.name === 'Command Center') iconName = 'grid';
            else if (route.name === 'Academics') iconName = 'trending-up';
            else if (route.name === 'Results') iconName = 'file-text';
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

function ParentHeader({ currentUser, childrenList, selectedChild, setSelectedChild }) {
  const insets = useSafeAreaInsets();
  const [isOpen, setIsOpen] = useState(false);
  
  return (
    <BlurView intensity={Platform.OS === 'android' ? 100 : 40} tint="dark" style={[styles.appBar, { paddingTop: Math.max(insets.top, 16) + 8 }]}>
      
      <View style={styles.appBarContent}>
         <View style={{flexDirection: 'row', alignItems: 'center', gap: 12}}>
            <View style={styles.profileAvatarPlaceholder}>
               <Text style={{color: theme.onSurface, fontSize: 16, fontWeight: 'bold'}}>{currentUser?.username?.charAt(0) || 'P'}</Text>
            </View>
            <View>
               <Text style={styles.schoolName}>Schoolo Family</Text>
            </View>
         </View>
         
         {/* Child Switcher Dropdown Trigger */}
         {childrenList.length > 0 && (
            <TouchableOpacity 
               style={styles.dropdownTrigger} 
               onPress={() => setIsOpen(!isOpen)}
               activeOpacity={0.7}
            >
               <Text style={styles.dropdownTriggerText}>
                  {selectedChild?.full_name?.split(' ')[0] || 'Select'}
               </Text>
               <Feather name={isOpen ? "chevron-up" : "chevron-down"} size={16} color={theme.primary} />
            </TouchableOpacity>
         )}
      </View>

      {/* Expanded Dropdown Menu */}
      {isOpen && childrenList.length > 0 && (
         <View style={styles.dropdownMenu}>
            {childrenList.map((child) => {
               const isActive = selectedChild?.id === child.id;
               return (
                  <TouchableOpacity 
                    key={child.id} 
                    onPress={() => {
                       setSelectedChild(child);
                       setIsOpen(false);
                    }}
                    style={[styles.dropdownItem, isActive && styles.dropdownItemActive]}
                  >
                     <View style={{flexDirection: 'row', alignItems: 'center', gap: 10}}>
                        <View style={[styles.dropdownDot, isActive && { backgroundColor: theme.primary }]} />
                        <Text style={[styles.dropdownItemText, isActive && styles.dropdownItemTextActive]}>
                           {child.full_name}
                        </Text>
                     </View>
                     {isActive && <Feather name="check" size={16} color={theme.primary} />}
                  </TouchableOpacity>
               );
            })}
         </View>
      )}
    </BlurView>
  );
}

export default function ParentLayout() {
  const [currentUser, setCurrentUser] = useState(null);
  const [childrenList, setChildrenList] = useState([]);
  const [selectedChild, setSelectedChild] = useState(null);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    const initData = async () => {
      setIsLoading(true);
      try {
         const stored = await AsyncStorage.getItem('currentUser');
         if (stored) {
            const parsed = JSON.parse(stored);
            
            // 1. Get exact record for logged in parent
            const { data: parentRecord } = await supabase
               .from('parents')
               .select('username')
               .eq('id', parsed.id)
               .single();
            
            if (parentRecord?.username) {
               setCurrentUser({ ...parsed, username: parentRecord.username });
               
               // 2. Fetch all students linked to this parent's username
               const { data: familyData, error } = await supabase
                 .from('parents')
                 .select('student_id, students(*, classes(class_name, teachers(full_name)))')
                 .eq('username', parentRecord.username);
       
               if (!error && familyData) {
                 let kids = familyData.map(record => record.students).filter(Boolean);
                 if (Array.isArray(kids[0])) kids = kids.flat(); 
                 
                 setChildrenList(kids);
                 if (kids.length > 0) setSelectedChild(kids[0]);
               }
            } else {
               setCurrentUser(parsed);
            }
         }
      } catch (err) {
         console.error("Error fetching family tree:", err);
      }
      setIsLoading(false);
    };
    
    initData();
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
          header: () => <ParentHeader 
                           currentUser={currentUser} 
                           childrenList={childrenList} 
                           selectedChild={selectedChild} 
                           setSelectedChild={setSelectedChild} 
                        />,
          headerTransparent: true,
          sceneStyle: { backgroundColor: theme.background },
          lazy: true,
        }}
      >
        <Tab.Screen name="Command Center" component={ParentDashboard} />
        <Tab.Screen name="Academics" component={ParentAcademics} />
        <Tab.Screen name="Behavior" component={ParentBehavior} />
        <Tab.Screen name="Broadcasts" component={ParentBroadcasts} />
        <Tab.Screen name="Results" component={ParentResults} />
        <Tab.Screen name="Calendar" component={ParentCalendar} />
        <Tab.Screen name="MenuTrigger" component={PlaceholderScreen} />
      </Tab.Navigator>
    </View>
  );

  return (
    <ParentContext.Provider value={{ currentUser, childrenList, selectedChild, setSelectedChild }}>
      <Drawer.Navigator
        drawerContent={(props) => <CustomDrawerContent {...props} extraData={{ currentUser }} />}
        screenOptions={{
          headerShown: false,
          drawerStyle: { backgroundColor: theme.background, width: 280 },
          drawerActiveTintColor: theme.primary,
          drawerInactiveTintColor: theme.onSurfaceVariant,
        }}
      >
        <Drawer.Screen name="MainTabs" component={BottomTabs} />
      </Drawer.Navigator>
    </ParentContext.Provider>
  );
}

const styles = StyleSheet.create({
  placeholderContainer: { flex: 1, backgroundColor: theme.background, justifyContent: 'center', alignItems: 'center' },
  placeholderText: { color: theme.onSurface, fontSize: 16 },
  
  appBar: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    zIndex: 100,
    overflow: 'hidden',
    borderBottomWidth: 1,
    borderColor: 'rgba(255,255,255,0.05)',
    backgroundColor: Platform.OS === 'android' ? 'rgba(10,10,10,0.85)' : 'transparent',
  },
  appBarContent: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 20,
    paddingBottom: 16,
  },
  profileAvatarPlaceholder: {
    width: 36, height: 36,
    borderRadius: 18,
    backgroundColor: 'rgba(255, 185, 95, 0.1)',
    borderWidth: 1, borderColor: 'rgba(255, 185, 95, 0.2)',
    justifyContent: 'center', alignItems: 'center'
  },
  schoolName: { color: '#fff', fontSize: 18, fontWeight: 'bold', letterSpacing: 0.5 },
  
  dropdownTrigger: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: 'rgba(255,255,255,0.05)',
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.1)'
  },
  dropdownTriggerText: { color: theme.onSurface, fontSize: 13, fontWeight: '600' },
  
  dropdownMenu: {
    paddingHorizontal: 20,
    paddingBottom: 20,
    paddingTop: 10,
    gap: 8,
    backgroundColor: 'rgba(20,20,20,0.5)', 
    borderTopWidth: 1,
    borderColor: 'rgba(255,255,255,0.03)',
  },
  dropdownItem: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 14,
    paddingHorizontal: 16,
    backgroundColor: 'rgba(40,40,40,0.6)',
    borderRadius: 16,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.05)'
  },
  dropdownItemActive: {
    backgroundColor: 'rgba(255, 185, 95, 0.15)',
    borderColor: 'rgba(255, 185, 95, 0.3)'
  },
  dropdownItemText: { color: theme.onSurface, fontSize: 14, fontWeight: '500' },
  dropdownItemTextActive: { color: theme.primary, fontWeight: 'bold' },
  dropdownDot: { width: 8, height: 8, borderRadius: 4, backgroundColor: 'rgba(255,255,255,0.1)' },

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
    justifyContent: 'space-around', 
    paddingHorizontal: 12,
    backgroundColor: 'rgba(30, 30, 30, 0.45)',
  },
  tabButton: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  tabIconContainer: { width: 44, height: 44, borderRadius: 22, justifyContent: 'center', alignItems: 'center' }
});
