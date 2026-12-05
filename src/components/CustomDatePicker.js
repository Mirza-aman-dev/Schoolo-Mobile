import React, { useState } from 'react';
import { View, Text, TouchableOpacity, StyleSheet, Platform } from 'react-native';
import DateTimePicker from '@react-native-community/datetimepicker';
import { Feather } from '@expo/vector-icons';

export default function CustomDatePicker({ 
  value, 
  onChange, 
  placeholder = 'Select Date',
  style
}) {
  const [show, setShow] = useState(false);

  // Safely parse date or fallback to today
  const dateObj = value ? new Date(value) : new Date();

  const handleDateChange = (event, selectedDate) => {
    if (Platform.OS === 'android') {
      setShow(false);
    }
    
    // If the user cancelled on Android, selectedDate is undefined
    if (selectedDate && event.type !== 'dismissed') {
      const year = selectedDate.getFullYear();
      const month = String(selectedDate.getMonth() + 1).padStart(2, '0');
      const day = String(selectedDate.getDate()).padStart(2, '0');
      onChange(`${year}-${month}-${day}`);
    }
  };

  return (
    <View style={[styles.container, style]}>
      {Platform.OS === 'ios' ? (
        <View style={styles.iosWrapper}>
          <DateTimePicker
            value={dateObj}
            mode="date"
            display="compact"
            onChange={handleDateChange}
            themeVariant="dark" // explicitly telling native UI to render dark mode picker
            textColor="#ffffff"
          />
        </View>
      ) : (
        <>
          <TouchableOpacity 
            style={styles.androidBtn} 
            onPress={() => setShow(true)}
            activeOpacity={0.7}
          >
            <Text style={{ color: value ? '#fff' : '#a1a1aa', fontSize: 14 }}>
              {value || placeholder}
            </Text>
            <Feather name="calendar" size={16} color="#a1a1aa" />
          </TouchableOpacity>
          
          {show && (
            <DateTimePicker
              value={dateObj}
              mode="date"
              display="default"
              onChange={handleDateChange}
            />
          )}
        </>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    width: '100%',
  },
  iosWrapper: {
    backgroundColor: '#0a0a0a',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.05)',
    borderRadius: 12,
    paddingHorizontal: 8,
    height: 48,
    justifyContent: 'center',
    alignItems: 'flex-start'
  },
  androidBtn: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    backgroundColor: '#0a0a0a',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.05)',
    borderRadius: 12,
    paddingHorizontal: 16,
    height: 48
  }
});
