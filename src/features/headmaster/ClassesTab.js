import React from 'react';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import ClassListScreen from './ClassListScreen';
import ClassRegistryScreen from './ClassRegistryScreen';

const Stack = createNativeStackNavigator();

export default function ClassesTab() {
  return (
    <Stack.Navigator screenOptions={{ headerShown: false, animation: 'slide_from_right' }}>
      <Stack.Screen name="ClassList" component={ClassListScreen} />
      <Stack.Screen name="ClassRegistry" component={ClassRegistryScreen} />
    </Stack.Navigator>
  );
}
