import React, { useEffect, useState } from 'react';
import { View, Platform, StyleSheet, useWindowDimensions, Pressable, Text } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { NavigationContainer, DefaultTheme } from '@react-navigation/native';
import { linking, trackWidgetUser } from './src/widgets/linking';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { SafeAreaProvider, useSafeAreaInsets } from 'react-native-safe-area-context';
import { useFonts } from 'expo-font';
import { Ionicons } from '@expo/vector-icons';

import PermissionScreen from './src/screens/PermissionScreen';
import DashboardScreen from './src/screens/DashboardScreen';
import TransactionsScreen from './src/screens/TransactionsScreen';
import MoneyScreen from './src/screens/MoneyScreen';
import AccountDetailsScreen from './src/screens/AccountDetailsScreen';
import { TABS } from './src/navigation/tabs';
import ProfileScreen from './src/screens/ProfileScreen';
import AddTransactionScreen from './src/screens/AddTransactionScreen';
import TransactionDetailsScreen from './src/screens/TransactionDetailsScreen';
import LoginScreen from './src/screens/LoginScreen';
import LandingScreen from './src/screens/LandingScreen';
import OnboardingScreen from './src/screens/OnboardingScreen';
import ImportScreen from './src/screens/ImportScreen';
import NotificationsScreen from './src/screens/NotificationsScreen';
import AccountFormScreen from './src/screens/AccountFormScreen';
import InvestmentFormScreen from './src/screens/InvestmentFormScreen';
import InvestmentDetailsScreen from './src/screens/InvestmentDetailsScreen';
import { subscribeAuth, loadUserProfile } from './src/services/firebase';
import { routeFor } from './src/services/authRoute';
import { initialAppRoute } from './src/services/smsScan';
import { ThemeProvider, useTheme } from './src/theme/ThemeContext';
import { fontAssets, fonts } from './src/theme/fonts';
import { NetworkProvider } from './src/services/networkMonitor';
import OfflineBanner from './src/components/OfflineBanner';
import UpdateBanner from './src/components/UpdateBanner';
import { DialogProvider } from './src/components/Dialog';
import AsyncStorage from '@react-native-async-storage/async-storage';

const Stack = createNativeStackNavigator();
const Tab = createBottomTabNavigator();


function useTabPress(state, navigation) {
  return (route, index) => {
    const event = navigation.emit({ type: 'tabPress', target: route.key, canPreventDefault: true });
    if (state.index !== index && !event.defaultPrevented) {
      navigation.navigate(route.name);
    }
  };
}

// Pill height and the gap the content must leave below its last row (suite spec §1)
export const PILL_HEIGHT = 64;
export const pillContentPadding = (insetsBottom) => PILL_HEIGHT + 24 + insetsBottom;

const AddButton = ({ onPress }) => {
  const { colors } = useTheme();
  return (
    <Pressable
      accessibilityLabel="Add transaction"
      onPress={onPress}
      hitSlop={8}
      style={({ pressed }) => [styles.addBtn, { backgroundColor: colors.primary }, pressed && { opacity: 0.85 }]}
    >
      <Ionicons name="add" size={26} color={colors.onPrimary} />
    </Pressable>
  );
};

const MobileBottomTabs = ({ state, navigation }) => {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const onPress = useTabPress(state, navigation);

  const renderTab = (route, index) => {
    const isFocused = state.index === index;
    const tab = TABS[route.name];
    const color = isFocused ? colors.text : colors.textMuted;
    return (
      <Pressable
        key={route.key}
        accessibilityRole="tab"
        accessibilityState={{ selected: isFocused }}
        accessibilityLabel={tab.label}
        onPress={() => onPress(route, index)}
        style={styles.tabItem}
      >
        <Ionicons name={isFocused ? tab.active : tab.inactive} size={22} color={color} />
        <Text style={[styles.tabLabel, { color, fontFamily: isFocused ? fonts.sansSemi : fonts.sans }]}>{tab.label}</Text>
        <View style={[styles.tabDot, { backgroundColor: isFocused ? colors.primary : 'transparent' }]} />
      </Pressable>
    );
  };

  return (
    <View
      style={[styles.pill, {
        bottom: Math.max(insets.bottom, 12) + 8,
        backgroundColor: colors.surface,
        borderColor: colors.border,
      }]}
    >
      {state.routes.slice(0, 2).map((r, i) => renderTab(r, i))}
      <View style={styles.tabItem}>
        <AddButton onPress={() => navigation.navigate('AddTransaction')} />
      </View>
      {state.routes.slice(2).map((r, i) => renderTab(r, i + 2))}
    </View>
  );
};

const WebSidebar = ({ state, navigation }) => {
  const { colors } = useTheme();
  const onPress = useTabPress(state, navigation);

  return (
    <View style={[styles.sidebar, { backgroundColor: colors.bg, borderRightColor: colors.border }]}>
      <Text style={[styles.sidebarTitle, { color: colors.text }]}>RupeeTrail</Text>
      {state.routes.map((route, index) => {
        const isFocused = state.index === index;
        const tab = TABS[route.name];
        return (
          <Pressable
            key={route.key}
            onPress={() => onPress(route, index)}
            style={[styles.sidebarLink, isFocused && { backgroundColor: colors.surface, borderColor: colors.border }]}
          >
            <Ionicons name={isFocused ? tab.active : tab.inactive} size={20} color={isFocused ? colors.text : colors.textMuted} />
            <Text style={[styles.sidebarLinkText, { color: isFocused ? colors.text : colors.textMuted, fontFamily: isFocused ? fonts.sansSemi : fonts.sans }]}>
              {tab.label}
            </Text>
          </Pressable>
        );
      })}
      <Pressable
        onPress={() => navigation.navigate('AddTransaction')}
        style={[styles.sidebarAdd, { backgroundColor: colors.primary }]}
      >
        <Ionicons name="add" size={20} color={colors.onPrimary} />
        <Text style={[styles.sidebarAddText, { color: colors.onPrimary }]}>Add transaction</Text>
      </Pressable>
    </View>
  );
};

function MainTabs() {
  const { width } = useWindowDimensions();
  const isWebWide = Platform.OS === 'web' && width > 768;
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();

  return (
    <Tab.Navigator
      tabBar={(props) => isWebWide ? <WebSidebar {...props} /> : <MobileBottomTabs {...props} />}
      screenOptions={{ headerShown: false }}
      sceneContainerStyle={{
        backgroundColor: colors.bg,
        marginLeft: isWebWide ? 250 : 0,
        paddingBottom: isWebWide ? 0 : pillContentPadding(insets.bottom),
      }}
    >
      <Tab.Screen name="Dashboard" component={DashboardScreen} />
      <Tab.Screen name="Transactions" component={TransactionsScreen} />
      <Tab.Screen name="Money" component={MoneyScreen} />
      <Tab.Screen name="Profile" component={ProfileScreen} />
    </Tab.Navigator>
  );
}

function RootApp() {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);
  const [onboardingDone, setOnboardingDone] = useState(true);
  const [startRoute, setStartRoute] = useState('Permission');
  const [fontsLoaded] = useFonts(fontAssets);
  const { colors, isDarkMode } = useTheme();

  const navTheme = {
    ...DefaultTheme,
    colors: {
      ...DefaultTheme.colors,
      background: colors.bg,
      card: colors.surface,
      primary: colors.primary,
      text: colors.text,
      border: colors.border,
    },
  };

  useEffect(() => {
    const unsubscribe = subscribeAuth(async (u) => {
      trackWidgetUser(u?.uid || null);
      if (u && !u.isAnonymous) {
        let done = await AsyncStorage.getItem('onboarding_done');
        // Returning user: check local storage first, then Firestore profile
        if (done !== 'true') {
          const profile = await loadUserProfile(u.uid);
          if (profile?.onboardingDone || profile?.displayName || u.displayName || u.email) {
            done = 'true';
            await AsyncStorage.setItem('onboarding_done', 'true');
            if (profile) {
              await AsyncStorage.setItem('user_profile', JSON.stringify({
                age: profile.age || '',
                gender: profile.gender || '',
                preferredTheme: profile.preferredTheme || '',
              }));
            }
          }
        }
        setOnboardingDone(done === 'true');
      }
      // Returning Google user starts directly on Main
      if (u) {
        const start = (!u.isAnonymous && u.displayName) ? 'Main' : await initialAppRoute(u.uid).catch(() => 'Permission');
        setStartRoute(start);
      }
      setUser(u);
      setLoading(false);
    });

    return () => unsubscribe();
  }, []);

  if (loading || !fontsLoaded) {
    return <View style={[styles.loadingContainer, { backgroundColor: colors.bg }]} />;
  }

  // Guests are signed in too (C2); only Google accounts go through onboarding
  const route = routeFor(user, onboardingDone);

  const appScreens = (
    <>
      <Stack.Screen name="Permission" component={PermissionScreen} />
      <Stack.Screen name="Main" component={MainTabs} />
      <Stack.Screen
        name="AddTransaction"
        component={AddTransactionScreen}
        options={{ presentation: 'modal' }}
      />
      <Stack.Screen
        name="Import"
        component={ImportScreen}
        options={{ presentation: 'modal' }}
      />
      <Stack.Screen
        name="TransactionDetails"
        component={TransactionDetailsScreen}
        options={{ presentation: 'modal' }}
      />
      <Stack.Screen
        name="AccountDetails"
        component={AccountDetailsScreen}
        options={{ presentation: 'modal' }}
      />
      <Stack.Screen
        name="AccountForm"
        component={AccountFormScreen}
        options={{ presentation: 'modal' }}
      />
      <Stack.Screen
        name="InvestmentDetails"
        component={InvestmentDetailsScreen}
        options={{ presentation: 'modal' }}
      />
      <Stack.Screen
        name="InvestmentForm"
        component={InvestmentFormScreen}
        options={{ presentation: 'modal' }}
      />
      <Stack.Screen
        name="Notifications"
        component={NotificationsScreen}
        options={{ presentation: 'modal' }}
      />
    </>
  );

  return (
      <View style={[styles.webContainer, { backgroundColor: colors.bg }]}>
        <OfflineBanner />
        <UpdateBanner />
        <NavigationContainer theme={navTheme} linking={linking}>
          <StatusBar style={isDarkMode ? 'light' : 'dark'} />
          <Stack.Navigator key={user?.uid || 'signed-out'} initialRouteName={route === 'app' ? startRoute : undefined} screenOptions={{ headerShown: false, contentStyle: { backgroundColor: colors.bg } }}>
            {route === 'auth' ? (
              <>
                <Stack.Screen name="Landing" component={LandingScreen} />
                <Stack.Screen name="Login" component={LoginScreen} />
              </>
            ) : route === 'onboarding' ? (
              <>
                <Stack.Screen name="Onboarding" component={OnboardingScreen} />
                {appScreens}
              </>
            ) : (
              appScreens
            )}
          </Stack.Navigator>
        </NavigationContainer>
      </View>
  );
}

export default function App() {
  return (
    <SafeAreaProvider>
      <ThemeProvider>
        <NetworkProvider>
          <DialogProvider>
            <RootApp />
          </DialogProvider>
        </NetworkProvider>
      </ThemeProvider>
    </SafeAreaProvider>
  );
}

const styles = StyleSheet.create({
  webContainer: {
    flex: 1,
    width: '100%',
  },
  pill: {
    position: 'absolute',
    left: 16,
    right: 16,
    height: PILL_HEIGHT,
    borderRadius: 32,
    borderWidth: 1,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 4,
    elevation: 8,
    shadowColor: '#000',
    shadowOpacity: 0.08,
    shadowRadius: 16,
    shadowOffset: { width: 0, height: 6 },
  },
  tabItem: {
    flex: 1,
    minHeight: 48,
    alignItems: 'center',
    justifyContent: 'center',
  },
  tabLabel: {
    fontSize: 11,
    marginTop: 2,
  },
  tabDot: {
    width: 4,
    height: 4,
    borderRadius: 2,
    marginTop: 3,
  },
  addBtn: {
    width: 48,
    height: 48,
    borderRadius: 24,
    alignItems: 'center',
    justifyContent: 'center',
  },
  loadingContainer: {
    flex: 1,
  },
  sidebar: {
    position: 'absolute',
    left: 0,
    top: 0,
    bottom: 0,
    width: 250,
    borderRightWidth: 1,
    paddingVertical: 32,
    paddingHorizontal: 20,
    gap: 6,
  },
  sidebarTitle: {
    fontFamily: fonts.serif,
    fontSize: 28,
    marginBottom: 32,
    paddingHorizontal: 12,
  },
  sidebarLink: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 12,
    paddingHorizontal: 12,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: 'transparent',
  },
  sidebarLinkText: {
    fontSize: 15,
    marginLeft: 12,
  },
  sidebarAdd: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 24,
    paddingVertical: 12,
    borderRadius: 14,
  },
  sidebarAddText: {
    fontFamily: fonts.sansSemi,
    fontSize: 15,
    marginLeft: 8,
  },
});
