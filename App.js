import React, { useEffect, useState } from 'react';
import { View, Platform, StyleSheet } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { NavigationContainer, DarkTheme } from '@react-navigation/native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { Ionicons } from '@expo/vector-icons';

import { colors } from './src/theme/colors';
import PermissionScreen from './src/screens/PermissionScreen';
import DashboardScreen from './src/screens/DashboardScreen';
import TransactionsScreen from './src/screens/TransactionsScreen';
import AddTransactionScreen from './src/screens/AddTransactionScreen';
import TransactionDetailsScreen from './src/screens/TransactionDetailsScreen';
import ProfileScreen from './src/screens/ProfileScreen';
import LoginScreen from './src/screens/LoginScreen';
import { flushPendingWrites, subscribeAuth } from './src/services/firebase';

const Stack = createNativeStackNavigator();
const Tab = createBottomTabNavigator();

const navTheme = {
  ...DarkTheme,
  colors: {
    ...DarkTheme.colors,
    background: colors.bg,
    card: colors.surface,
    primary: colors.primary,
    text: colors.text,
    border: colors.border,
  },
};

const TAB_ICONS = {
  Dashboard: { active: 'home', inactive: 'home-outline' },
  Transactions: { active: 'list', inactive: 'list-outline' },
  Profile: { active: 'person', inactive: 'person-outline' },
};

function MainTabs() {
  return (
    <Tab.Navigator
      screenOptions={({ route }) => ({
        headerStyle: { backgroundColor: colors.bg, elevation: 0, shadowOpacity: 0 },
        headerTintColor: colors.text,
        tabBarStyle: {
          position: 'absolute',
          bottom: 24,
          left: 20,
          right: 20,
          elevation: 0,
          backgroundColor: 'rgba(18, 42, 31, 0.85)',
          borderRadius: 30,
          height: 64,
          paddingBottom: 0,
          borderTopColor: 'transparent',
          shadowColor: '#000',
          shadowOffset: { width: 0, height: 10 },
          shadowOpacity: 0.3,
          shadowRadius: 15,
        },
        tabBarShowLabel: false,
        tabBarActiveTintColor: colors.bg,
        tabBarInactiveTintColor: colors.textMuted,
        tabBarIcon: ({ focused, color, size }) => {
          const icons = TAB_ICONS[route.name];
          if (focused) {
            return (
              <View style={{ backgroundColor: colors.primary, padding: 10, borderRadius: 20 }}>
                <Ionicons name={icons.active} size={22} color={color} />
              </View>
            );
          }
          return <Ionicons name={icons.inactive} size={24} color={color} />;
        },
      })}
    >
      <Tab.Screen name="Dashboard" component={DashboardScreen} />
      <Tab.Screen name="Transactions" component={TransactionsScreen} />
      <Tab.Screen name="Profile" component={ProfileScreen} />
    </Tab.Navigator>
  );
}

export default function App() {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    flushPendingWrites();
    
    const unsubscribe = subscribeAuth((u) => {
      setUser(u);
      setLoading(false);
    });
    
    return () => unsubscribe();
  }, []);

  if (loading) {
    return <View style={{ flex: 1, backgroundColor: colors.bg }} />;
  }

  // A user is fully authenticated if they exist and are NOT anonymous
  const isAuthenticated = user && !user.isAnonymous;

  return (
    <View style={styles.appWrapper}>
      <View style={styles.webContainer}>
        <NavigationContainer theme={navTheme}>
          <StatusBar style="light" />
          <Stack.Navigator screenOptions={{ headerShown: false }}>
            {!isAuthenticated ? (
              <Stack.Screen name="Login" component={LoginScreen} />
            ) : (
              <>
                <Stack.Screen name="Permission" component={PermissionScreen} />
                <Stack.Screen name="Main" component={MainTabs} />
                <Stack.Screen
                  name="AddTransaction"
                  component={AddTransactionScreen}
                  options={{ presentation: 'modal' }}
                />
                <Stack.Screen
                  name="TransactionDetails"
                  component={TransactionDetailsScreen}
                  options={{ presentation: 'modal' }}
                />
              </>
            )}
          </Stack.Navigator>
        </NavigationContainer>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  appWrapper: {
    flex: 1,
    backgroundColor: Platform.OS === 'web' ? '#06110c' : colors.bg,
    alignItems: Platform.OS === 'web' ? 'center' : 'stretch',
  },
  webContainer: {
    flex: 1,
    width: '100%',
    maxWidth: Platform.OS === 'web' ? 480 : '100%',
    backgroundColor: colors.bg,
    overflow: 'hidden',
    ...(Platform.OS === 'web' ? {
      boxShadow: '0px 0px 40px rgba(0,0,0,0.5)',
      maxHeight: '100vh',
    } : {})
  }
});
