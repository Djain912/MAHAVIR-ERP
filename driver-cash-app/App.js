import React from 'react';
import { NavigationContainer } from '@react-navigation/native';
import { createStackNavigator } from '@react-navigation/stack';
import { StatusBar } from 'expo-status-bar';

// Screens
import LoginScreen from './src/screens/LoginScreen';
import HomeScreen from './src/screens/HomeScreen';
import CashCollectionScreen from './src/screens/CashCollectionScreenV2'; // Updated to V2 with dispatch-type tabs
import CollectionHistoryScreen from './src/screens/CollectionHistoryScreen';
import CollectionDetailsScreen from './src/screens/CollectionDetailsScreen';
import LoadDetailsScreen from './src/screens/LoadDetailsScreen';
import CreditReportScreen from './src/screens/CreditReportScreen';

const Stack = createStackNavigator();

export default function App() {
  return (
    <NavigationContainer>
      <StatusBar style="dark" />
      <Stack.Navigator
        initialRouteName="Login"
        screenOptions={{
          headerStyle: {
            backgroundColor: '#FFFFFF',
          },
          headerTintColor: '#111827',
          headerTitleStyle: {
            fontWeight: '700',
            fontFamily: 'Inter'
          },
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
            headerLeft: null,
            title: 'Mahavir ERP - Driver'
          }}
        />
        <Stack.Screen 
          name="CashCollection" 
          component={CashCollectionScreen}
          options={{ title: 'Submit Cash Collection' }}
        />
        <Stack.Screen 
          name="CollectionHistory" 
          component={CollectionHistoryScreen}
          options={{ title: 'Collection History' }}
        />
        <Stack.Screen 
          name="CollectionDetails" 
          component={CollectionDetailsScreen}
          options={{ title: 'Collection Details' }}
        />
        <Stack.Screen 
          name="LoadDetails" 
          component={LoadDetailsScreen}
          options={{ title: "Today's Load Details" }}
        />
        <Stack.Screen 
          name="CreditReport" 
          component={CreditReportScreen}
          options={{ title: 'Credit Report' }}
        />
      </Stack.Navigator>
    </NavigationContainer>
  );
}
