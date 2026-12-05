import React from 'react';
import { View, Text, StyleSheet, TouchableOpacity, Dimensions, LayoutAnimation, Platform, UIManager, Alert } from 'react-native';
import { createDrawerNavigator, DrawerContentScrollView, DrawerItem } from '@react-navigation/drawer';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { MaterialIcons, Feather } from '@expo/vector-icons';
import { BlurView } from 'expo-blur';
import Animated, { useAnimatedStyle, withSpring, withTiming, interpolateColor } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import AsyncStorage from '@react-native-async-storage/async-storage';
import PrincipalDashboard from '../features/principal/Dashboard';
import TeachersTab from '../features/principal/TeachersTab';
import StudentsTab from '../features/principal/StudentsTab';
import ParentsTab from '../features/principal/ParentsTab';
import ClubsTab from '../features/principal/ClubsTab';
import CalendarTab from '../features/principal/CalendarTab';
import NotificationsTab from '../features/principal/NotificationsTab';
import ApprovalsTab from '../features/principal/ApprovalsTab';
import SyllabusManager from '../features/principal/SyllabusManager';

const Drawer = createDrawerNavigator();
const Tab = createBottomTabNavigator();

const theme = {
  background: '#131313',
  primary: '#c3c0ff',
  onPrimary: '#1d00a5',
  onSurface: '#e5e2e1',
  onSurfaceVariant: '#c7c4d8',
  surfaceContainer: '#201f1f',
  tabBarBackground: '#1c1b1b',
};

const PlaceholderScreen = ({ route }) => (
  <View style={styles.placeholderContainer}>
    <Text style={styles.placeholderText}>{route.name} is under construction.</Text>
  </View>
);

function CustomDrawerContent(props) {
  return (
    <DrawerContentScrollView {...props} contentContainerStyle={{ paddingTop: 40 }}>
      <View style={{ padding: 20 }}>
        <Text style={{ color: theme.primary, fontSize: 24, fontWeight: 'bold' }}>Schoolo</Text>
      </View>
      <DrawerItem 
        label="Dashboard" 
        labelStyle={{ color: theme.onSurface }}
        icon={({ color }) => <MaterialIcons name="dashboard" size={24} color={theme.onSurfaceVariant} />}
        onPress={() => props.navigation.navigate('MainTabs', { screen: 'Dashboard' })} 
      />
      <DrawerItem 
        label="Parents" 
        labelStyle={{ color: theme.onSurface }}
        icon={({ color }) => <MaterialIcons name="family-restroom" size={24} color={theme.onSurfaceVariant} />}
        onPress={() => props.navigation.navigate('MainTabs', { screen: 'Parents' })} 
      />
      <DrawerItem 
        label="Clubs" 
        labelStyle={{ color: theme.onSurface }}
        icon={({ color }) => <MaterialIcons name="sports-soccer" size={24} color={theme.onSurfaceVariant} />}
        onPress={() => props.navigation.navigate('MainTabs', { screen: 'Clubs' })} 
      />
      <DrawerItem 
        label="Calendar" 
        labelStyle={{ color: theme.onSurface }}
        icon={({ color }) => <MaterialIcons name="calendar-today" size={24} color={theme.onSurfaceVariant} />}
        onPress={() => props.navigation.navigate('MainTabs', { screen: 'Calendar' })} 
      />
      <View style={{ height: 1, backgroundColor: 'rgba(255,255,255,0.05)', marginVertical: 10 }} />
      <Text style={{ color: theme.onSurfaceVariant, fontSize: 10, fontWeight: 'bold', marginLeft: 20, marginBottom: 10 }}>OPERATIONS</Text>
      <DrawerItem 
        label="Approvals" 
        labelStyle={{ color: theme.primary }}
        icon={({ color }) => <MaterialIcons name="fact-check" size={24} color={theme.primary} />}
        onPress={() => props.navigation.navigate('MainTabs', { screen: 'Approvals' })} 
      />
      <DrawerItem 
        label="Syllabus" 
        labelStyle={{ color: theme.onSurface }}
        icon={({ color }) => <Feather name="book-open" size={24} color={theme.onSurfaceVariant} />}
        onPress={() => props.navigation.navigate('MainTabs', { screen: 'Syllabus' })} 
      />
      <DrawerItem 
        label="Notifications" 
        labelStyle={{ color: theme.onSurface }}
        icon={({ color }) => <MaterialIcons name="notifications" size={24} color={theme.onSurfaceVariant} />}
        onPress={() => props.navigation.navigate('MainTabs', { screen: 'Notifications' })} 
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
  const mainTabs = ['Dashboard', 'Teachers', 'Students', 'MenuTrigger'];
  const renderedRoutes = state.routes.filter(r => mainTabs.includes(r.name));

  return (
    <View style={styles.tabBarContainer}>
      <BlurView intensity={Platform.OS === 'android' ? 100 : 80} tint="dark" style={styles.tabBarBlur}>
        <View style={styles.tabBar}>
          {renderedRoutes.map((route, index) => {
          const { options } = descriptors[route.key];
          
          let label = options.tabBarLabel !== undefined
              ? options.tabBarLabel
              : options.title !== undefined
              ? options.title
              : route.name;
              
          if (route.name === 'MenuTrigger') label = 'Menu';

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
            navigation.emit({
              type: 'tabLongPress',
              target: route.key,
            });
          };
          
          let iconName;
          if (route.name === 'Dashboard') iconName = 'grid';
          else if (route.name === 'Teachers') iconName = 'users';
          else if (route.name === 'Students') iconName = 'book-open';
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

function PrincipalHeader() {
  const insets = useSafeAreaInsets();
  return (
    <BlurView intensity={Platform.OS === 'android' ? 100 : 30} tint="dark" style={[styles.appBar, { paddingTop: Math.max(insets.top, 16) + 8 }]}>
      <View style={{flexDirection: 'row', alignItems: 'center', gap: 12}}>
         <View style={styles.profileAvatarPlaceholder}>
            <Text style={{color: theme.onSurface, fontSize: 16, fontWeight: 'bold'}}>P</Text>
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

function PrincipalBottomTabs() {
  return (
    <Tab.Navigator
      tabBar={props => <CustomTabBar {...props} />}
      screenOptions={{
        headerShown: true,
        header: () => <PrincipalHeader />,
        headerTransparent: true,
        animation: 'shift',
      }}
    >
      <Tab.Screen name="Dashboard" component={PrincipalDashboard} />
      <Tab.Screen name="Teachers" component={TeachersTab} />
      <Tab.Screen name="Students" component={StudentsTab} />
      <Tab.Screen name="Parents" component={ParentsTab} />
      <Tab.Screen name="Clubs" component={ClubsTab} />
      <Tab.Screen name="Calendar" component={CalendarTab} />
      <Tab.Screen name="Notifications" component={NotificationsTab} />
      <Tab.Screen name="Approvals" component={ApprovalsTab} />
      <Tab.Screen name="Syllabus" component={SyllabusManager} />
      <Tab.Screen name="MenuTrigger" component={PlaceholderScreen} />
    </Tab.Navigator>
  );
}

export default function PrincipalLayout() {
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
      <Drawer.Screen name="MainTabs" component={PrincipalBottomTabs} />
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
  // Floating Tab Bar Styles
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
    backgroundColor: 'rgba(30, 30, 30, 0.45)', // Slightly richer glassy background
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
