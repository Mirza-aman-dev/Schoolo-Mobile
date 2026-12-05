import React from 'react';
import { View, Text, StyleSheet, TouchableOpacity, Alert, Platform } from 'react-native';
import { createDrawerNavigator, DrawerContentScrollView, DrawerItem } from '@react-navigation/drawer';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { MaterialIcons, Feather } from '@expo/vector-icons';
import { BlurView } from 'expo-blur';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Animated, { useAnimatedStyle, withSpring, withTiming } from 'react-native-reanimated';
import AsyncStorage from '@react-native-async-storage/async-storage';

// Import HM Features
import HeadMasterDashboard from '../features/headmaster/Dashboard';
import ClassesTab from '../features/headmaster/ClassesTab';
import CalendarTab from '../features/headmaster/CalendarTab';
import TermTab from '../features/headmaster/TermTab';
import TeachersTab from '../features/headmaster/TeachersTab';

const Drawer = createDrawerNavigator();
const Tab = createBottomTabNavigator();

const theme = {
  background: '#131313',
  primary: '#10b981', // Emerald green
  onPrimary: '#022c22',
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
  return (
    <DrawerContentScrollView {...props} contentContainerStyle={{ paddingTop: 40 }}>
      <View style={{ padding: 20 }}>
        <Text style={{ color: theme.primary, fontSize: 24, fontWeight: 'bold' }}>Schoolo</Text>
      </View>
      <DrawerItem 
        label="Operations Hub" 
        labelStyle={{ color: theme.onSurface }}
        icon={({ color }) => <MaterialIcons name="grid-view" size={24} color={theme.onSurfaceVariant} />}
        onPress={() => props.navigation.navigate('MainTabs', { screen: 'Dashboard' })} 
      />
      <DrawerItem 
        label="Classes" 
        labelStyle={{ color: theme.onSurface }}
        icon={({ color }) => <MaterialIcons name="class" size={24} color={theme.onSurfaceVariant} />}
        onPress={() => props.navigation.navigate('MainTabs', { screen: 'Classes' })} 
      />
      <DrawerItem 
        label="Calendar" 
        labelStyle={{ color: theme.onSurface }}
        icon={({ color }) => <MaterialIcons name="event" size={24} color={theme.onSurfaceVariant} />}
        onPress={() => props.navigation.navigate('MainTabs', { screen: 'Calendar' })} 
      />
      <DrawerItem 
        label="Term" 
        labelStyle={{ color: theme.onSurface }}
        icon={({ color }) => <MaterialIcons name="schedule" size={24} color={theme.onSurfaceVariant} />}
        onPress={() => props.navigation.navigate('MainTabs', { screen: 'Term' })} 
      />
      <DrawerItem 
        label="Teachers" 
        labelStyle={{ color: theme.onSurface }}
        icon={({ color }) => <MaterialIcons name="people" size={24} color={theme.onSurfaceVariant} />}
        onPress={() => props.navigation.navigate('MainTabs', { screen: 'Teachers' })} 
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
      borderRadius: 24,
      overflow: 'hidden',
      alignItems: 'center',
      justifyContent: 'center',
      width: 48,
      height: 48,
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
      style={styles.tabItem}
      activeOpacity={0.7}
    >
      <Animated.View style={animatedStyles}>
        <Feather 
          name={iconName} 
          size={20} 
          color={isFocused ? theme.onPrimary : theme.onSurfaceVariant} 
        />
      </Animated.View>
    </TouchableOpacity>
  );
};

function CustomTabBar({ state, descriptors, navigation }) {
  const mainTabs = ['Dashboard', 'Classes', 'Teachers', 'MenuTrigger'];
  const renderedRoutes = state.routes.filter(r => mainTabs.includes(r.name));

  return (
    <View style={styles.tabBarContainer}>
      <BlurView intensity={Platform.OS === 'android' ? 100 : 80} tint="dark" style={styles.tabBarBlur}>
        <View style={styles.tabBar}>
          {renderedRoutes.map((route, index) => {
            const { options } = descriptors[route.key];
            const isFocused = state.routes[state.index].name === route.name;

            const onPress = () => {
              if (route.name === 'MenuTrigger') {
                navigation.openDrawer();
                return;
              }
              const event = navigation.emit({
                type: 'tabPress',
                target: route.key,
                canPreventDefault: true,
              });
              if (!isFocused && !event.defaultPrevented) {
                navigation.navigate(route.name);
              }
            };

            const onLongPress = () => {
              navigation.emit({ type: 'tabLongPress', target: route.key });
            };
            
            let iconName;
            if (route.name === 'Dashboard') iconName = 'grid';
            else if (route.name === 'Classes') iconName = 'layers';
            else if (route.name === 'Teachers') iconName = 'users';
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

function HMHeader() {
  const insets = useSafeAreaInsets();
  return (
    <BlurView intensity={Platform.OS === 'android' ? 100 : 30} tint="dark" style={[styles.appBar, { paddingTop: Math.max(insets.top, 16) + 8 }]}>
      <View style={{flexDirection: 'row', alignItems: 'center', gap: 12}}>
         <View style={styles.profileAvatarPlaceholder}>
            <Text style={{color: theme.onSurface, fontSize: 16, fontWeight: 'bold'}}>S</Text>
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

function HeadMasterBottomTabs() {
  return (
    <Tab.Navigator
      tabBar={props => <CustomTabBar {...props} />}
      screenOptions={{
        headerShown: true,
        header: () => <HMHeader />,
        headerTransparent: true,
        animation: 'shift',
      }}
    >
      <Tab.Screen name="Dashboard" component={HeadMasterDashboard} />
      <Tab.Screen name="Classes" component={ClassesTab} />
      <Tab.Screen name="Teachers" component={TeachersTab} />
      
      {/* Hidden from bottom nav, accessible via Drawer */}
      <Tab.Screen name="Calendar" component={CalendarTab} />
      <Tab.Screen name="Term" component={TermTab} />
      
      <Tab.Screen name="MenuTrigger" component={PlaceholderScreen} />
    </Tab.Navigator>
  );
}

export default function HeadMasterLayout() {
  return (
    <Drawer.Navigator
      drawerContent={(props) => <CustomDrawerContent {...props} />}
      screenOptions={{
        headerShown: false,
        drawerStyle: {
          backgroundColor: theme.background,
          width: 280,
        },
      }}
    >
      <Drawer.Screen name="MainTabs" component={HeadMasterBottomTabs} />
    </Drawer.Navigator>
  );
}

const styles = StyleSheet.create({
  placeholderContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: theme.background,
  },
  placeholderText: {
    color: theme.onSurface,
    fontSize: 18,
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
  tabItem: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    height: '100%'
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
