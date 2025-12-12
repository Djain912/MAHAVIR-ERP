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
} from 'react-native';
import { getStoredUser, logout } from '../services/authService';
import { getActiveDispatch } from '../services/dispatchService';
import { getDriverCurrentLoad, getDriverTodayLoads } from '../services/driverLoadService';
import { getDriverStats } from '../services/cashCollectionService';

export default function HomeScreen({ navigation }) {
  const [user, setUser] = useState(null);
  const [activeDispatch, setActiveDispatch] = useState(null);
  const [driverLoad, setDriverLoad] = useState(null);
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
          
          // Get the first active load (Draft, Assigned, or InProgress)
          const activeLoad = todayLoadsData.driverLoads?.find(
            load => ['Draft', 'Assigned', 'InProgress'].includes(load.status)
          ) || todayLoadsData.driverLoads?.[0] || null;
          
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
      </View>
    );
  }

  return (
      <ScrollView
      style={styles.container}
      refreshControl={
        <RefreshControl refreshing={refreshing} onRefresh={onRefresh} colors={['#000000']} />
      }
    >
      {/* Header */}
      <Animated.View style={[styles.header, { opacity: fadeAnim }]}>
        <View>
          <Text style={styles.greeting}>Welcome back,</Text>
          <Text style={styles.userName}>{user?.name || 'Driver'}</Text>
        </View>
        <TouchableOpacity style={styles.logoutButton} onPress={handleLogout}>
          <Text style={styles.logoutButtonText}>Logout</Text>
        </TouchableOpacity>
      </Animated.View>

      {/* Driver Load Card (New System) */}
      {driverLoad ? (
        <TouchableOpacity 
          style={styles.card}
          onPress={() => navigation.navigate('LoadDetails', { driverLoad })}
          activeOpacity={0.7}
        >
          <View style={styles.cardHeader}>
            <Text style={styles.cardTitle}>Today's Load</Text>
            <View style={[styles.badge, driverLoad.status === 'InProgress' ? styles.badgeInProgress : styles.badgeActive]}>
              <Text style={[styles.badgeText, driverLoad.status === 'InProgress' && styles.badgeTextInProgress]}>
                {driverLoad.status}
              </Text>
            </View>
          </View>
          <View style={styles.dispatchInfo}>
            <View style={styles.infoRow}>
              <Text style={styles.infoLabel}>Load #:</Text>
              <Text style={styles.infoValue}>{driverLoad.loadNumber || 'N/A'}</Text>
            </View>
            <View style={styles.infoRow}>
              <Text style={styles.infoLabel}>Scheduled:</Text>
              <Text style={styles.infoValue}>
                {new Date(driverLoad.scheduledDate || driverLoad.loadDate).toLocaleDateString('en-IN', {
                  weekday: 'short', day: '2-digit', month: 'short'
                })}
              </Text>
            </View>
            {driverLoad.pickListId && (
              <>
                <View style={styles.infoRow}>
                  <Text style={styles.infoLabel}>Pick List:</Text>
                  <Text style={styles.infoValue}>{driverLoad.pickListId.pickListNumber || 'N/A'}</Text>
                </View>
                <View style={styles.infoRow}>
                  <Text style={styles.infoLabel}>Vehicle:</Text>
                  <Text style={styles.infoValue}>{driverLoad.pickListId.vehicleNumber || 'N/A'}</Text>
                </View>
                <View style={styles.infoRow}>
                  <Text style={styles.infoLabel}>Route:</Text>
                  <Text style={styles.infoValue}>{driverLoad.pickListId.route || 'N/A'}</Text>
                </View>
              </>
            )}
            {/* Summary Section */}
            <View style={styles.summarySection}>
              <Text style={styles.summaryTitle}>Load Summary</Text>
              <View style={styles.summaryRow}>
                <Text style={styles.summaryLabel}>Pick List Items:</Text>
                <Text style={styles.summaryValue}>{driverLoad.pickListItems?.length || 0}</Text>
              </View>
              <View style={styles.summaryRow}>
                <Text style={styles.summaryLabel}>Manual Products:</Text>
                <Text style={styles.summaryValue}>{driverLoad.manualProducts?.length || 0}</Text>
              </View>
              <View style={styles.summaryRow}>
                <Text style={styles.summaryLabel}>Counter Sales:</Text>
                <Text style={styles.summaryValue}>{driverLoad.counterSaleOrders?.length || 0}</Text>
              </View>
              <View style={styles.summaryRow}>
                <Text style={styles.summaryLabel}>Parties Assigned:</Text>
                <Text style={styles.summaryValue}>{driverLoad.assignedParties?.length || 0}</Text>
              </View>
              <View style={[styles.summaryRow, styles.totalRow]}>
                <Text style={styles.totalLabel}>Total Expected:</Text>
                <Text style={styles.totalValue}>₹{(driverLoad.totalValue || 0).toLocaleString()}</Text>
              </View>
            </View>
          </View>
          
          {/* Tap hint */}
          <View style={styles.tapHint}>
            <Text style={styles.tapHintText}>Tap to see full details</Text>
          </View>
        </TouchableOpacity>
      ) : activeDispatch ? (
        // Fallback to old dispatch system
        <View style={styles.card}>
          <View style={styles.cardHeader}>
            <Text style={styles.cardTitle}>Active Dispatch</Text>
            <View style={[styles.badge, styles.badgeActive]}>
              <Text style={styles.badgeText}>Active</Text>
            </View>
          </View>
          <View style={styles.dispatchInfo}>
            <View style={styles.infoRow}>
              <Text style={styles.infoLabel}>Date:</Text>
              <Text style={styles.infoValue}>
                {new Date(activeDispatch.date).toLocaleDateString()}
              </Text>
            </View>
            <View style={styles.infoRow}>
              <Text style={styles.infoLabel}>Stock Value:</Text>
              <Text style={styles.infoValue}>
                ₹{activeDispatch.totalStockValue?.toLocaleString() || '0'}
              </Text>
            </View>
            <View style={styles.infoRow}>
              <Text style={styles.infoLabel}>Cash Given:</Text>
              <Text style={styles.infoValue}>
                ₹{activeDispatch.totalCashValue?.toLocaleString() || '0'}
              </Text>
            </View>
          </View>
        </View>
      ) : (
        <Animated.View style={[styles.card, { opacity: fadeAnim }]}>
          <Text style={styles.noDispatchText}>No Active Load</Text>
          <Text style={styles.noDispatchSubtext}>
            Contact admin to assign today's delivery load
          </Text>
        </Animated.View>
      )}

      {/* Statistics Card */}
      {stats && (
        <Animated.View style={[styles.card, { opacity: fadeAnim }]}>
          <Text style={styles.cardTitle}>Your Statistics</Text>
          <View style={styles.statsGrid}>
            <View style={styles.statItem}>
              <Text style={styles.statValue}>{stats.totalCollections || 0}</Text>
              <Text style={styles.statLabel}>Total Collections</Text>
            </View>
            <View style={styles.statItem}>
              <Text style={styles.statValue}>
                ₹{(stats.totalCashCollected || 0).toLocaleString()}
              </Text>
              <Text style={styles.statLabel}>Cash Collected</Text>
            </View>
            <View style={styles.statItem}>
              <Text style={[styles.statValue, { color: (stats.cumulativeVariance || stats.totalVariance || 0) < 0 ? '#DC2626' : '#16A34A' }]}>
                {(stats.cumulativeVariance || stats.totalVariance || 0) >= 0 ? '+' : ''}₹{Math.abs(stats.cumulativeVariance || stats.totalVariance || 0).toLocaleString()}
              </Text>
              <Text style={styles.statLabel}>Running Variance</Text>
            </View>
            <View style={styles.statItem}>
              <Text style={styles.statValue}>{stats.verified || 0}</Text>
              <Text style={styles.statLabel}>Verified</Text>
            </View>
          </View>
        </Animated.View>
      )}

      {/* Action Buttons */}
      <Animated.View style={[styles.actionContainer, { opacity: fadeAnim }]}>
        <TouchableOpacity
          style={[styles.actionButton, styles.primaryButton, (!driverLoad && !activeDispatch) && styles.disabledButton]}
          onPress={handleSubmitCash}
          disabled={!driverLoad && !activeDispatch}
        >
          <Text style={styles.actionButtonText}>Submit Cash Collection</Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={[styles.actionButton, styles.secondaryButton]}
          onPress={() => navigation.navigate('CollectionHistory')}
        >
          <Text style={styles.actionButtonText}>View History</Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={[styles.actionButton, styles.creditButton]}
          onPress={() => navigation.navigate('CreditReport', { driverId: user?._id })}
        >
          <Text style={styles.creditButtonText}>Credit Report</Text>
        </TouchableOpacity>
      </Animated.View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#FFFFFF',
  },
  loadingContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  header: {
    backgroundColor: '#FFFFFF',
    padding: 20,
    paddingTop: 10,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  greeting: {
    color: '#6B7280',
    fontSize: 14,
    opacity: 0.95,
    fontFamily: 'Inter',
  },
  userName: {
    color: '#111827',
    fontSize: 22,
    fontWeight: '800',
    fontFamily: 'Inter',
  },
  logoutButton: {
    backgroundColor: '#000000',
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderRadius: 12,
  },
  logoutButtonText: {
    color: '#fff',
    fontWeight: '700',
    fontFamily: 'Inter',
  },
  card: {
    backgroundColor: '#FFFFFF',
    margin: 16,
    marginBottom: 8,
    borderRadius: 18,
    padding: 18,
    borderWidth: 1,
    borderColor: '#F3F4F6',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.06,
    shadowRadius: 6,
    elevation: 3,
  },
  cardHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 16,
  },
  cardTitle: {
    fontSize: 18,
    fontWeight: 'bold',
    color: '#111827',
  },
  badge: {
    paddingHorizontal: 12,
    paddingVertical: 4,
    borderRadius: 12,
  },
  badgeActive: {
    backgroundColor: '#DCFCE7',
  },
  badgeInProgress: {
    backgroundColor: '#FEF3C7',
  },
  badgeText: {
    color: '#16A34A',
    fontSize: 12,
    fontWeight: '600',
  },
  badgeTextInProgress: {
    color: '#D97706',
  },
  dispatchInfo: {
    gap: 12,
  },
  infoRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  infoLabel: {
    fontSize: 14,
    color: '#6B7280',
  },
  infoValue: {
    fontSize: 14,
    fontWeight: '600',
    color: '#111827',
  },
  noDispatchText: {
    fontSize: 16,
    fontWeight: '600',
    color: '#6B7280',
    textAlign: 'center',
  },
  noDispatchSubtext: {
    fontSize: 14,
    color: '#9CA3AF',
    textAlign: 'center',
    marginTop: 8,
  },
  summarySection: {
    marginTop: 16,
    paddingTop: 16,
    borderTopWidth: 1,
    borderTopColor: '#E5E7EB',
  },
  summaryTitle: {
    fontSize: 14,
    fontWeight: '600',
    color: '#374151',
    marginBottom: 10,
  },
  summaryRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingVertical: 4,
  },
  summaryLabel: {
    fontSize: 13,
    color: '#6B7280',
  },
  summaryValue: {
    fontSize: 13,
    fontWeight: '600',
    color: '#374151',
  },
  totalRow: {
    marginTop: 8,
    paddingTop: 8,
    borderTopWidth: 1,
    borderTopColor: '#E5E7EB',
  },
  totalLabel: {
    fontSize: 14,
    fontWeight: '600',
    color: '#111827',
  },
  totalValue: {
    fontSize: 16,
    fontWeight: '800',
    color: '#059669',
  },
  statsGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    marginTop: 12,
    gap: 12,
  },
  statItem: {
    flex: 1,
    minWidth: '45%',
    backgroundColor: '#F9FAFB',
    padding: 14,
    borderRadius: 12,
    alignItems: 'center',
  },
  statValue: {
    fontSize: 20,
    fontWeight: '800',
    color: '#111827',
    fontFamily: 'Inter',
  },
  statLabel: {
    fontSize: 12,
    color: '#6B7280',
    marginTop: 4,
    textAlign: 'center',
    fontFamily: 'Inter',
  },
  actionContainer: {
    padding: 16,
    gap: 12,
  },
  actionButton: {
    padding: 14,
    borderRadius: 14,
    alignItems: 'center',
  },
  primaryButton: {
    backgroundColor: '#000000',
  },
  secondaryButton: {
    backgroundColor: '#F43F5E',
  },
  creditButton: {
    backgroundColor: '#FFFFFF',
    borderWidth: 1.5,
    borderColor: '#111827',
  },
  creditButtonText: {
    color: '#111827',
    fontSize: 16,
    fontWeight: '700',
    fontFamily: 'Inter',
  },
  disabledButton: {
    backgroundColor: '#9CA3AF',
  },
  actionButtonText: {
    color: '#fff',
    fontSize: 16,
    fontWeight: '700',
    fontFamily: 'Inter',
  },
  tapHint: {
    marginTop: 12,
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: '#E5E7EB',
    alignItems: 'center',
  },
  tapHintText: {
    fontSize: 13,
    color: '#6B7280',
    fontStyle: 'italic',
  },
});
