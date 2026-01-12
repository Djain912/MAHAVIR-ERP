import React, { useState, useEffect, useRef } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  ScrollView,
  RefreshControl,
  Alert,
  ActivityIndicator,
  Animated,
  Dimensions,
  StatusBar,
  Platform,
} from 'react-native';
import { getStoredUser, logout } from '../services/authService';
import { getActiveDispatch } from '../services/dispatchService';
import { getDriverCurrentLoad, getDriverTodayLoads } from '../services/driverLoadService';
import { getDriverStats } from '../services/cashCollectionService';

const { width } = Dimensions.get('window');

export default function HomeScreen({ navigation }) {
  const [user, setUser] = useState(null);
  const [activeDispatch, setActiveDispatch] = useState(null);
  const [driverLoad, setDriverLoad] = useState(null);
  const [todayLoads, setTodayLoads] = useState([]); // All loads for today
  const [stats, setStats] = useState(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  // Animation values
  const fadeAnim = useRef(new Animated.Value(0)).current;
  const slideAnim = useRef(new Animated.Value(30)).current;

  useEffect(() => {
    loadData();
  }, []);

  // Trigger animations when loading completes
  useEffect(() => {
    if (!loading) {
      Animated.parallel([
        Animated.timing(fadeAnim, {
          toValue: 1,
          duration: 400,
          useNativeDriver: true,
        }),
        Animated.timing(slideAnim, {
          toValue: 0,
          duration: 400,
          useNativeDriver: true,
        }),
      ]).start();
    }
  }, [loading]);

  const loadData = async () => {
    try {
      const userData = await getStoredUser();
      setUser(userData);

      if (userData) {
        // First try: Get loads scheduled for TODAY (based on scheduledDate)
        try {
          const todayLoadsData = await getDriverTodayLoads(userData._id);
          console.log('[Today Loads] Response:', JSON.stringify(todayLoadsData, null, 2));
          
          // Store all today's loads
          const allLoads = todayLoadsData.driverLoads || [];
          setTodayLoads(allLoads);
          
          // Get the first active load (Draft, Assigned, or InProgress)
          const activeLoad = allLoads.find(
            load => ['Draft', 'Assigned', 'InProgress'].includes(load.status)
          ) || allLoads[0] || null;
          
          if (activeLoad) {
            console.log('[Load] Found scheduled load for today:', activeLoad.loadNumber);
            setDriverLoad(activeLoad);
          } else {
            // Fallback: Get current load (legacy method)
            try {
              const driverLoadData = await getDriverCurrentLoad(userData._id);
              console.log('[Driver Load] Response (fallback):', JSON.stringify(driverLoadData, null, 2));
              setDriverLoad(driverLoadData.driverLoad);
            } catch (error) {
              console.log('No current load found:', error.message);
              setDriverLoad(null);
            }
          }
        } catch (error) {
          if (error.response?.status === 401) {
            Alert.alert(
              'Session Expired',
              'Your session has expired. Please login again.',
              [
                {
                  text: 'Login',
                  onPress: async () => {
                    await logout();
                    navigation.replace('Login');
                  },
                },
              ]
            );
            return;
          }
          console.log('Error fetching today\'s loads, trying fallback:', error.message);
          
          // Fallback: Get current driver load (legacy method)
          try {
            const driverLoadData = await getDriverCurrentLoad(userData._id);
            console.log('[Driver Load] Response:', JSON.stringify(driverLoadData, null, 2));
            setDriverLoad(driverLoadData.driverLoad);
          } catch (fallbackError) {
            console.log('No driver load found:', fallbackError.message);
            setDriverLoad(null);
          }
        }

        // Fetch active dispatch (old system - fallback)
        try {
          const dispatchData = await getActiveDispatch(userData._id);
          setActiveDispatch(dispatchData.data);
        } catch (error) {
          // Check if it's an authentication error
          if (error.response?.status === 401) {
            Alert.alert(
              'Session Expired',
              'Your session has expired. Please login again.',
              [
                {
                  text: 'Login',
                  onPress: async () => {
                    await logout();
                    navigation.replace('Login');
                  },
                },
              ]
            );
            return;
          }
          console.log('No active dispatch found');
          setActiveDispatch(null);
        }

        // Fetch driver stats
        try {
          const statsData = await getDriverStats(userData._id);
          console.log('[Stats] API Response:', JSON.stringify(statsData, null, 2));
          console.log('[Stats] Data:', JSON.stringify(statsData.data, null, 2));
          setStats(statsData.data);
        } catch (error) {
          // Check if it's an authentication error
          if (error.response?.status === 401) {
            Alert.alert(
              'Session Expired',
              'Your session has expired. Please login again.',
              [
                {
                  text: 'Login',
                  onPress: async () => {
                    await logout();
                    navigation.replace('Login');
                  },
                },
              ]
            );
            return;
          }
          console.log('Error loading stats:', error);
        }
      }
    } catch (error) {
      console.error('Error loading data:', error);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  const onRefresh = () => {
    setRefreshing(true);
    loadData();
  };

  const handleLogout = () => {
    Alert.alert(
      'Logout',
      'Are you sure you want to logout?',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Logout',
          style: 'destructive',
          onPress: async () => {
            await logout();
            navigation.replace('Login');
          },
        },
      ]
    );
  };

  const handleSubmitCash = () => {
    if (!driverLoad && !activeDispatch) {
      Alert.alert('No Active Load', 'You need an active load to submit cash collection.');
      return;
    }
    // Pass driver load if available, otherwise fallback to old dispatch
    navigation.navigate('CashCollection', { 
      dispatch: activeDispatch,
      driverLoad: driverLoad 
    });
  };

  if (loading) {
    return (
      <View style={styles.loadingContainer}>
        <ActivityIndicator size="large" color="#000000" />
        <Text style={styles.loadingText}>Loading your dashboard...</Text>
      </View>
    );
  }

  return (
    <View style={styles.mainContainer}>
    <ScrollView
      style={styles.container}
      contentContainerStyle={styles.scrollContent}
      refreshControl={
        <RefreshControl refreshing={refreshing} onRefresh={onRefresh} colors={['#000000']} tintColor="#000000" />
      }
      showsVerticalScrollIndicator={false}
    >
      {/* Header */}
      <Animated.View style={[styles.header, { opacity: fadeAnim }]}>
        <View style={styles.headerLeft}>
          <Text style={styles.greeting}>Hello,</Text>
          <Text style={styles.userName}>{user?.name || 'Driver'} 👋</Text>
          <Text style={styles.dateText}>
            {new Date().toLocaleDateString('en-IN', { weekday: 'long', day: 'numeric', month: 'short' })}
          </Text>
        </View>
        <TouchableOpacity style={styles.logoutButton} onPress={handleLogout} activeOpacity={0.7}>
          <Text style={styles.logoutIcon}>⏻</Text>
        </TouchableOpacity>
      </Animated.View>

      {/* Driver Load Cards (New System - supports multiple loads) */}
      {todayLoads.length > 0 ? (
        <Animated.View style={[styles.loadCardWrapper, { opacity: fadeAnim, transform: [{ translateY: slideAnim }] }]}>
          {/* Header showing load count */}
          {todayLoads.length > 1 && (
            <View style={styles.multiLoadHeader}>
              <Text style={styles.multiLoadTitle}>📦 Today's Loads ({todayLoads.length})</Text>
            </View>
          )}
          
          {/* Render each load as a card */}
          {todayLoads.map((load, index) => (
            <TouchableOpacity 
              key={load._id}
              style={[styles.loadCard, todayLoads.length > 1 && index < todayLoads.length - 1 && styles.loadCardWithMargin]}
              onPress={() => navigation.navigate('LoadDetails', { driverLoad: load })}
              activeOpacity={0.8}
            >
              <View style={styles.loadCardHeader}>
                <View style={styles.loadTitleRow}>
                  <Text style={styles.loadIcon}>📦</Text>
                  <Text style={styles.loadTitle}>{todayLoads.length > 1 ? `Load ${index + 1}` : "Today's Load"}</Text>
                </View>
                <View style={[styles.statusBadge, load.status === 'InProgress' ? styles.statusInProgress : load.status === 'Completed' ? styles.statusCompleted : styles.statusActive]}>
                  <Text style={[styles.statusText, load.status === 'InProgress' && styles.statusTextInProgress]}>
                    {load.status}
                  </Text>
                </View>
              </View>

              <View style={styles.loadDetails}>
                <View style={styles.loadDetailRow}>
                  <Text style={styles.loadLabel}>Load #</Text>
                  <Text style={styles.loadValue}>{load.loadNumber || 'N/A'}</Text>
                </View>
                {load.pickListId && (
                  <>
                    <View style={styles.loadDetailRow}>
                      <Text style={styles.loadLabel}>Vehicle</Text>
                      <Text style={styles.loadValue}>{load.pickListId.vehicleNumber || 'N/A'}</Text>
                    </View>
                    <View style={styles.loadDetailRow}>
                      <Text style={styles.loadLabel}>Route</Text>
                      <Text style={styles.loadValue}>{load.pickListId.route || 'N/A'}</Text>
                    </View>
                  </>
                )}
              </View>

              <View style={styles.loadSummary}>
                <View style={styles.summaryItem}>
                  <Text style={styles.summaryNumber}>{load.pickListItems?.length || 0}</Text>
                  <Text style={styles.summaryLabel}>Items</Text>
                </View>
                <View style={styles.summaryDivider} />
                <View style={styles.summaryItem}>
                  <Text style={styles.summaryNumber}>{load.assignedParties?.length || 0}</Text>
                  <Text style={styles.summaryLabel}>Parties</Text>
                </View>
                <View style={styles.summaryDivider} />
                <View style={styles.summaryItem}>
                  <Text style={[styles.summaryNumber, styles.totalAmount]}>₹{((load.grandTotals?.totalExpectedCollection || load.totalValue || 0) / 1000).toFixed(1)}K</Text>
                  <Text style={styles.summaryLabel}>Expected</Text>
                </View>
              </View>

              <View style={styles.tapHint}>
                <Text style={styles.tapHintText}>Tap for details →</Text>
              </View>
            </TouchableOpacity>
          ))}
        </Animated.View>
      ) : activeDispatch ? (
        <Animated.View style={[styles.loadCardWrapper, { opacity: fadeAnim }]}>
          <View style={styles.loadCard}>
            <View style={styles.loadCardHeader}>
              <View style={styles.loadTitleRow}>
                <Text style={styles.loadIcon}>📦</Text>
                <Text style={styles.loadTitle}>Active Dispatch</Text>
              </View>
              <View style={[styles.statusBadge, styles.statusActive]}>
                <Text style={styles.statusText}>Active</Text>
              </View>
            </View>
            <View style={styles.loadDetails}>
              <View style={styles.loadDetailRow}>
                <Text style={styles.loadLabel}>Date</Text>
                <Text style={styles.loadValue}>{new Date(activeDispatch.date).toLocaleDateString()}</Text>
              </View>
              <View style={styles.loadDetailRow}>
                <Text style={styles.loadLabel}>Stock Value</Text>
                <Text style={styles.loadValue}>₹{activeDispatch.totalStockValue?.toLocaleString() || '0'}</Text>
              </View>
            </View>
          </View>
        </Animated.View>
      ) : (
        <Animated.View style={[styles.emptyCard, { opacity: fadeAnim }]}>
          <Text style={styles.emptyIcon}>📭</Text>
          <Text style={styles.emptyTitle}>No Active Load</Text>
          <Text style={styles.emptySubtitle}>Contact admin to assign today's delivery</Text>
        </Animated.View>
      )}

      {/* Quick Stats */}
      {stats && (
        <Animated.View style={[styles.statsSection, { opacity: fadeAnim }]}>
          <Text style={styles.sectionTitle}>Your Performance</Text>
          <View style={styles.statsGrid}>
            <View style={styles.statCard}>
              <Text style={styles.statIcon}>📊</Text>
              <Text style={styles.statValue}>{stats.totalCollections || 0}</Text>
              <Text style={styles.statLabel}>Collections</Text>
            </View>
            <View style={styles.statCard}>
              <Text style={styles.statIcon}>💰</Text>
              <Text style={styles.statValue}>₹{((stats.totalCashCollected || 0) / 1000).toFixed(0)}K</Text>
              <Text style={styles.statLabel}>Cash Collected</Text>
            </View>
            <View style={[styles.statCard, (stats.cumulativeVariance || stats.totalVariance || 0) < 0 && styles.statCardDanger]}>
              <Text style={styles.statIcon}>{(stats.cumulativeVariance || stats.totalVariance || 0) >= 0 ? '✅' : '⚠️'}</Text>
              <Text style={[styles.statValue, { color: (stats.cumulativeVariance || stats.totalVariance || 0) < 0 ? '#DC2626' : '#059669' }]}>
                {(stats.cumulativeVariance || stats.totalVariance || 0) >= 0 ? '+' : ''}₹{Math.abs(stats.cumulativeVariance || stats.totalVariance || 0).toLocaleString()}
              </Text>
              <Text style={styles.statLabel}>Variance</Text>
            </View>
            <View style={styles.statCard}>
              <Text style={styles.statIcon}>✓</Text>
              <Text style={styles.statValue}>{stats.verified || 0}</Text>
              <Text style={styles.statLabel}>Verified</Text>
            </View>
          </View>
        </Animated.View>
      )}

      {/* RGB Stats */}
      {stats?.rgbStats && (
        <Animated.View style={[styles.rgbSection, { opacity: fadeAnim }]}>
          <Text style={styles.sectionTitle}>🍾 RGB Status</Text>
          <View style={styles.rgbGrid}>
            <View style={styles.rgbItem}>
              <Text style={styles.rgbValue}>{stats.rgbStats.totalSold || 0}</Text>
              <Text style={styles.rgbLabel}>Sell Qty</Text>
            </View>
            <View style={styles.rgbItem}>
              <Text style={styles.rgbValue}>{stats.rgbStats.totalReturned || 0}</Text>
              <Text style={styles.rgbLabel}>Returned</Text>
            </View>
            <View style={styles.rgbItem}>
              <Text style={[styles.rgbValue, { color: (stats.rgbStats.dayWiseShort || 0) > 0 ? '#DC2626' : '#059669' }]}>
                {(stats.rgbStats.dayWiseShort || 0) > 0 ? '+' : ''}{stats.rgbStats.dayWiseShort || 0}
              </Text>
              <Text style={styles.rgbLabel}>Day Short</Text>
            </View>
            <View style={styles.rgbItem}>
              <Text style={[styles.rgbValue, { color: (stats.rgbStats.cumulativeShort || 0) > 0 ? '#DC2626' : '#059669' }]}>
                {(stats.rgbStats.cumulativeShort || 0) > 0 ? '+' : ''}{stats.rgbStats.cumulativeShort || 0}
              </Text>
              <Text style={styles.rgbLabel}>Cumulative</Text>
            </View>
          </View>
        </Animated.View>
      )}

      {/* Submit Cash Button (above bottom nav) */}
      <Animated.View style={[styles.submitSection, { opacity: fadeAnim }]}>
        <TouchableOpacity
          style={[styles.primaryButton, (!driverLoad && !activeDispatch) && styles.buttonDisabled]}
          onPress={handleSubmitCash}
          disabled={!driverLoad && !activeDispatch}
          activeOpacity={0.8}
        >
          <Text style={styles.primaryButtonIcon}>💵</Text>
          <Text style={styles.primaryButtonText}>Submit Cash Collection</Text>
        </TouchableOpacity>
      </Animated.View>

      <View style={styles.bottomPadding} />
    </ScrollView>

    {/* Fixed Bottom Navigation */}
    <View style={styles.bottomNav}>
      <TouchableOpacity
        style={[styles.bottomNavItem, styles.bottomNavItemActive]}
        activeOpacity={0.8}
      >
        <Text style={styles.bottomNavIcon}>🏠</Text>
        <Text style={[styles.bottomNavText, styles.bottomNavTextActive]}>Home</Text>
      </TouchableOpacity>

      <TouchableOpacity
        style={styles.bottomNavItem}
        onPress={() => navigation.navigate('CollectionHistory')}
        activeOpacity={0.8}
      >
        <Text style={styles.bottomNavIcon}>📋</Text>
        <Text style={styles.bottomNavText}>History</Text>
      </TouchableOpacity>

      <TouchableOpacity
        style={styles.bottomNavItem}
        onPress={() => navigation.navigate('CreditReport', { driverId: user?._id })}
        activeOpacity={0.8}
      >
        <Text style={styles.bottomNavIcon}>📊</Text>
        <Text style={styles.bottomNavText}>Credit</Text>
      </TouchableOpacity>
    </View>
  </View>
  );
}

const styles = StyleSheet.create({
  mainContainer: {
    flex: 1,
    backgroundColor: '#FFFFFF',
  },
  container: {
    flex: 1,
    backgroundColor: '#FFFFFF',
  },
  scrollContent: {
    paddingBottom: 80,
  },
  loadingContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
  },
  loadingText: {
    marginTop: 12,
    fontSize: 14,
    color: '#666666',
  },
  header: {
    backgroundColor: '#000000',
    paddingHorizontal: 20,
    paddingTop: Platform.OS === 'android' ? StatusBar.currentHeight + 10 : 50,
    paddingBottom: 20,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
  },
  headerLeft: {},
  greeting: {
    color: '#999999',
    fontSize: 13,
    fontWeight: '500',
  },
  userName: {
    color: '#FFFFFF',
    fontSize: 22,
    fontWeight: '700',
    marginTop: 2,
  },
  dateText: {
    color: '#CCCCCC',
    fontSize: 12,
    marginTop: 4,
  },
  logoutButton: {
    width: 40,
    height: 40,
    backgroundColor: '#333333',
    justifyContent: 'center',
    alignItems: 'center',
  },
  logoutIcon: {
    fontSize: 16,
    color: '#FFFFFF',
  },
  loadCardWrapper: {
    paddingHorizontal: 16,
    paddingTop: 16,
  },
  multiLoadHeader: {
    marginBottom: 12,
  },
  multiLoadTitle: {
    fontSize: 14,
    fontWeight: '600',
    color: '#000000',
    textTransform: 'uppercase',
    letterSpacing: 0.5,
  },
  loadCard: {
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#000000',
    padding: 16,
  },
  loadCardWithMargin: {
    marginBottom: 12,
  },
  loadCardHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 16,
    paddingBottom: 12,
    borderBottomWidth: 1,
    borderBottomColor: '#E0E0E0',
  },
  loadTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  loadIcon: {
    fontSize: 18,
  },
  loadTitle: {
    fontSize: 16,
    fontWeight: '600',
    color: '#000000',
  },
  statusBadge: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderWidth: 1,
    borderColor: '#000000',
  },
  statusActive: {
    backgroundColor: '#FFFFFF',
  },
  statusInProgress: {
    backgroundColor: '#F5F5F5',
  },
  statusCompleted: {
    backgroundColor: '#000000',
  },
  statusText: {
    fontSize: 11,
    fontWeight: '600',
    color: '#000000',
    textTransform: 'uppercase',
  },
  statusTextInProgress: {
    color: '#000000',
  },
  loadDetails: {
    gap: 8,
  },
  loadDetailRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  loadLabel: {
    fontSize: 13,
    color: '#666666',
  },
  loadValue: {
    fontSize: 13,
    fontWeight: '600',
    color: '#000000',
  },
  loadSummary: {
    flexDirection: 'row',
    marginTop: 16,
    paddingTop: 16,
    borderTopWidth: 1,
    borderTopColor: '#E0E0E0',
  },
  summaryItem: {
    flex: 1,
    alignItems: 'center',
  },
  summaryDivider: {
    width: 1,
    backgroundColor: '#E0E0E0',
  },
  summaryNumber: {
    fontSize: 20,
    fontWeight: '700',
    color: '#000000',
  },
  summaryLabel: {
    fontSize: 10,
    color: '#666666',
    marginTop: 2,
    textTransform: 'uppercase',
    fontWeight: '600',
    letterSpacing: 0.5,
  },
  totalAmount: {
    color: '#000000',
  },
  tapHint: {
    marginTop: 16,
    alignItems: 'center',
  },
  tapHintText: {
    fontSize: 12,
    color: '#999999',
    fontWeight: '500',
  },
  emptyCard: {
    margin: 16,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#000000',
    padding: 32,
    alignItems: 'center',
  },
  emptyIcon: {
    fontSize: 40,
    marginBottom: 12,
  },
  emptyTitle: {
    fontSize: 16,
    fontWeight: '600',
    color: '#000000',
  },
  emptySubtitle: {
    fontSize: 13,
    color: '#666666',
    marginTop: 4,
    textAlign: 'center',
  },
  statsSection: {
    paddingHorizontal: 16,
    paddingTop: 20,
  },
  sectionTitle: {
    fontSize: 12,
    fontWeight: '600',
    color: '#000000',
    marginBottom: 12,
    paddingLeft: 4,
    textTransform: 'uppercase',
    letterSpacing: 0.5,
  },
  statsGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
  },
  statCard: {
    width: (width - 42) / 2,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E0E0E0',
    padding: 14,
    alignItems: 'center',
  },
  statCardDanger: {
    borderColor: '#000000',
    borderWidth: 2,
  },
  statIcon: {
    fontSize: 20,
    marginBottom: 6,
  },
  statValue: {
    fontSize: 18,
    fontWeight: '700',
    color: '#000000',
  },
  statLabel: {
    fontSize: 10,
    color: '#666666',
    marginTop: 4,
    textTransform: 'uppercase',
    fontWeight: '600',
    letterSpacing: 0.5,
  },
  rgbSection: {
    paddingHorizontal: 16,
    paddingTop: 20,
  },
  rgbGrid: {
    flexDirection: 'row',
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E0E0E0',
    padding: 14,
  },
  rgbItem: {
    flex: 1,
    alignItems: 'center',
  },
  rgbValue: {
    fontSize: 18,
    fontWeight: '700',
    color: '#000000',
  },
  rgbLabel: {
    fontSize: 10,
    color: '#666666',
    marginTop: 4,
    textTransform: 'uppercase',
    fontWeight: '600',
    letterSpacing: 0.5,
  },
  submitSection: {
    paddingHorizontal: 16,
    paddingTop: 20,
    paddingBottom: 10,
  },
  primaryButton: {
    backgroundColor: '#000000',
    paddingVertical: 16,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
  },
  buttonDisabled: {
    backgroundColor: '#CCCCCC',
  },
  primaryButtonIcon: {
    fontSize: 20,
  },
  primaryButtonText: {
    color: '#FFFFFF',
    fontSize: 15,
    fontWeight: '600',
  },
  bottomPadding: {
    height: 20,
  },
  // Bottom Navigation
  bottomNav: {
    flexDirection: 'row',
    backgroundColor: '#FFFFFF',
    borderTopWidth: 2,
    borderTopColor: '#000000',
    paddingVertical: 8,
    paddingHorizontal: 16,
  },
  bottomNavItem: {
    flex: 1,
    alignItems: 'center',
    paddingVertical: 8,
  },
  bottomNavItemActive: {
    borderBottomWidth: 2,
    borderBottomColor: '#000000',
  },
  bottomNavIcon: {
    fontSize: 20,
    marginBottom: 4,
  },
  bottomNavText: {
    fontSize: 11,
    fontWeight: '600',
    color: '#666666',
    textTransform: 'uppercase',
    letterSpacing: 0.5,
  },
  bottomNavTextActive: {
    color: '#000000',
  },
});
