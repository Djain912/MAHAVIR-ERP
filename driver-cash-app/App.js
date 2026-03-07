import React from 'react';
import { NavigationContainer } from '@react-navigation/native';
import { createStackNavigator } from '@react-navigation/stack';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaProvider } from 'react-native-safe-area-context';

// Screens
import LoginScreen from './src/screens/LoginScreen';
import HomeScreen from './src/screens/HomeScreen';
import StatsScreen from './src/screens/StatsScreen';
import CashCollectionScreen from './src/screens/CashCollectionScreenV2'; // Updated to V2 with dispatch-type tabs
import CollectionHistoryScreen from './src/screens/CollectionHistoryScreen';
import CollectionDetailsScreen from './src/screens/CollectionDetailsScreen';
import LoadDetailsScreen from './src/screens/LoadDetailsScreen';
import CreditReportScreen from './src/screens/CreditReportScreen';
import DriverReconciliationScreen from './src/screens/DriverReconciliationScreen';

const Stack = createStackNavigator();

export default function App() {
  return (
    <SafeAreaProvider>
    <NavigationContainer>
      <StatusBar style="dark" />
      <Stack.Navigator
        initialRouteName="Login"
        screenOptions={{
          headerStyle: {
            backgroundColor: '#FFFFFF',
            elevation: 0,
            shadowOpacity: 0,
            borderBottomWidth: 1,
            borderBottomColor: '#000000',
          },
          headerTintColor: '#000000',
          headerTitleStyle: {
            fontWeight: '600',
            fontSize: 16,
          },
          headerBackTitleVisible: false,
          cardStyle: { backgroundColor: '#FFFFFF' },
        }}
      >
        <Stack.Screen 
          name="Login" 
          component={LoginScreen}
          options={{ headerShown: false }}
        />
        <Stack.Screen 
          name="Home" 
          component={HomeScreen}
          options={{ 
            headerShown: false,
          }}
        />
        <Stack.Screen 
          name="Stats" 
          component={StatsScreen}
          options={{ 
            headerShown: false,
          }}
        />
        <Stack.Screen 
          name="CashCollection" 
          component={CashCollectionScreen}
          options={{ title: 'Cash Collection' }}
        />
        <Stack.Screen 
          name="CollectionHistory" 
          component={CollectionHistoryScreen}
          options={{ title: 'History' }}
        />
        <Stack.Screen 
          name="CollectionDetails" 
          component={CollectionDetailsScreen}
          options={{ title: 'Details' }}
        />
        <Stack.Screen 
          name="LoadDetails" 
          component={LoadDetailsScreen}
          options={{ title: 'Load Details' }}
        />
        <Stack.Screen 
          name="CreditReport" 
          component={CreditReportScreen}
          options={{ title: 'Credit Report' }}
        />
        <Stack.Screen 
          name="DriverReconciliation" 
          component={DriverReconciliationScreen}
          options={{ headerShown: false }}
        />
      </Stack.Navigator>
    </NavigationContainer>
    </SafeAreaProvider>
  );
}
