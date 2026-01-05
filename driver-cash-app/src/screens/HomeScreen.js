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
        <ActivityIndicator size="large" color="#111827" />
        <Text style={styles.loadingText}>Loading your dashboard...</Text>
      </View>
    );
  }

  return (
    <ScrollView
      style={styles.container}
      contentContainerStyle={styles.scrollContent}
      refreshControl={
        <RefreshControl refreshing={refreshing} onRefresh={onRefresh} colors={['#111827']} tintColor="#111827" />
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

      {/* Action Buttons */}
      <Animated.View style={[styles.actionsSection, { opacity: fadeAnim }]}>
        <TouchableOpacity
          style={[styles.primaryButton, (!driverLoad && !activeDispatch) && styles.buttonDisabled]}
          onPress={handleSubmitCash}
          disabled={!driverLoad && !activeDispatch}
          activeOpacity={0.8}
        >
          <Text style={styles.primaryButtonIcon}>💵</Text>
          <Text style={styles.primaryButtonText}>Submit Cash Collection</Text>
        </TouchableOpacity>

        <View style={styles.secondaryButtonsRow}>
          <TouchableOpacity
            style={styles.secondaryButton}
            onPress={() => navigation.navigate('CollectionHistory')}
            activeOpacity={0.8}
          >
            <Text style={styles.secondaryButtonIcon}>📋</Text>
            <Text style={styles.secondaryButtonText}>History</Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={styles.secondaryButton}
            onPress={() => navigation.navigate('CreditReport', { driverId: user?._id })}
            activeOpacity={0.8}
          >
            <Text style={styles.secondaryButtonIcon}>📊</Text>
            <Text style={styles.secondaryButtonText}>Credit Report</Text>
          </TouchableOpacity>
        </View>
      </Animated.View>

      <View style={styles.bottomPadding} />
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#F8FAFC',
  },
  scrollContent: {
    paddingBottom: 20,
  },
  loadingContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: '#F8FAFC',
  },
  loadingText: {
    marginTop: 12,
    fontSize: 14,
    color: '#6B7280',
  },
  header: {
    backgroundColor: '#FFFFFF',
    paddingHorizontal: 20,
    paddingTop: 16,
    paddingBottom: 20,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    borderBottomWidth: 1,
    borderBottomColor: '#F1F5F9',
  },
  headerLeft: {},
  greeting: {
    color: '#9CA3AF',
    fontSize: 14,
    fontWeight: '500',
  },
  userName: {
    color: '#111827',
    fontSize: 24,
    fontWeight: '800',
    marginTop: 2,
  },
  dateText: {
    color: '#6B7280',
    fontSize: 13,
    marginTop: 4,
  },
  logoutButton: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: '#FEE2E2',
    justifyContent: 'center',
    alignItems: 'center',
  },
  logoutIcon: {
    fontSize: 18,
    color: '#DC2626',
  },
  loadCardWrapper: {
    paddingHorizontal: 16,
    paddingTop: 16,
  },
  multiLoadHeader: {
    marginBottom: 12,
  },
  multiLoadTitle: {
    fontSize: 16,
    fontWeight: '700',
    color: '#374151',
  },
  loadCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 20,
    padding: 20,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.08,
    shadowRadius: 12,
    elevation: 4,
  },
  loadCardWithMargin: {
    marginBottom: 12,
  },
  loadCardHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 16,
  },
  loadTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  loadIcon: {
    fontSize: 20,
  },
  loadTitle: {
    fontSize: 18,
    fontWeight: '700',
    color: '#111827',
  },
  statusBadge: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 20,
  },
  statusActive: {
    backgroundColor: '#DCFCE7',
  },
  statusInProgress: {
    backgroundColor: '#FEF3C7',
  },
  statusCompleted: {
    backgroundColor: '#E0E7FF',
  },
  statusText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#059669',
  },
  statusTextInProgress: {
    color: '#D97706',
  },
  loadDetails: {
    gap: 10,
  },
  loadDetailRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  loadLabel: {
    fontSize: 14,
    color: '#6B7280',
  },
  loadValue: {
    fontSize: 14,
    fontWeight: '600',
    color: '#111827',
  },
  loadSummary: {
    flexDirection: 'row',
    marginTop: 20,
    paddingTop: 16,
    borderTopWidth: 1,
    borderTopColor: '#F1F5F9',
  },
  summaryItem: {
    flex: 1,
    alignItems: 'center',
  },
  summaryDivider: {
    width: 1,
    backgroundColor: '#E5E7EB',
  },
  summaryNumber: {
    fontSize: 22,
    fontWeight: '800',
    color: '#111827',
  },
  summaryLabel: {
    fontSize: 11,
    color: '#6B7280',
    marginTop: 2,
    textTransform: 'uppercase',
    fontWeight: '600',
  },
  totalAmount: {
    color: '#059669',
  },
  tapHint: {
    marginTop: 16,
    alignItems: 'center',
  },
  tapHintText: {
    fontSize: 13,
    color: '#9CA3AF',
    fontWeight: '500',
  },
  emptyCard: {
    margin: 16,
    backgroundColor: '#FFFFFF',
    borderRadius: 20,
    padding: 32,
    alignItems: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.05,
    shadowRadius: 8,
    elevation: 2,
  },
  emptyIcon: {
    fontSize: 48,
    marginBottom: 12,
  },
  emptyTitle: {
    fontSize: 18,
    fontWeight: '700',
    color: '#374151',
  },
  emptySubtitle: {
    fontSize: 14,
    color: '#9CA3AF',
    marginTop: 4,
    textAlign: 'center',
  },
  statsSection: {
    paddingHorizontal: 16,
    paddingTop: 20,
  },
  sectionTitle: {
    fontSize: 16,
    fontWeight: '700',
    color: '#374151',
    marginBottom: 12,
    paddingLeft: 4,
  },
  statsGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
  },
  statCard: {
    width: (width - 42) / 2,
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    padding: 16,
    alignItems: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.04,
    shadowRadius: 6,
    elevation: 2,
  },
  statCardDanger: {
    backgroundColor: '#FEF2F2',
  },
  statIcon: {
    fontSize: 24,
    marginBottom: 8,
  },
  statValue: {
    fontSize: 20,
    fontWeight: '800',
    color: '#111827',
  },
  statLabel: {
    fontSize: 11,
    color: '#6B7280',
    marginTop: 4,
    textTransform: 'uppercase',
    fontWeight: '600',
  },
  rgbSection: {
    paddingHorizontal: 16,
    paddingTop: 20,
  },
  rgbGrid: {
    flexDirection: 'row',
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    padding: 16,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.04,
    shadowRadius: 6,
    elevation: 2,
  },
  rgbItem: {
    flex: 1,
    alignItems: 'center',
  },
  rgbValue: {
    fontSize: 22,
    fontWeight: '800',
    color: '#111827',
  },
  rgbLabel: {
    fontSize: 11,
    color: '#6B7280',
    marginTop: 4,
    textTransform: 'uppercase',
    fontWeight: '600',
  },
  actionsSection: {
    paddingHorizontal: 16,
    paddingTop: 24,
    gap: 12,
  },
  primaryButton: {
    backgroundColor: '#111827',
    borderRadius: 16,
    paddingVertical: 18,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.15,
    shadowRadius: 8,
    elevation: 4,
  },
  buttonDisabled: {
    backgroundColor: '#D1D5DB',
  },
  primaryButtonIcon: {
    fontSize: 22,
  },
  primaryButtonText: {
    color: '#FFFFFF',
    fontSize: 17,
    fontWeight: '700',
  },
  secondaryButtonsRow: {
    flexDirection: 'row',
    gap: 10,
  },
  secondaryButton: {
    flex: 1,
    backgroundColor: '#FFFFFF',
    borderRadius: 14,
    paddingVertical: 16,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    borderWidth: 1.5,
    borderColor: '#E5E7EB',
  },
  secondaryButtonIcon: {
    fontSize: 18,
  },
  secondaryButtonText: {
    color: '#374151',
    fontSize: 15,
    fontWeight: '600',
  },
  bottomPadding: {
    height: 20,
  },
});
