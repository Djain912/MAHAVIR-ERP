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
import { SafeAreaView } from 'react-native-safe-area-context';
import { 
  Home, Package, ChevronRight, LogOut, Banknote, 
  CheckCircle, AlertTriangle, Wine,
  History, CreditCard, TrendingUp, TrendingDown,
  Truck, MapPin, Users
} from 'lucide-react-native';
import { getStoredUser, logout } from '../services/authService';
import { getActiveDispatch } from '../services/dispatchService';
import { getDriverCurrentLoad, getDriverTodayLoads } from '../services/driverLoadService';

const { width } = Dimensions.get('window');

export default function HomeScreen({ navigation }) {
  const [user, setUser] = useState(null);
  const [activeDispatch, setActiveDispatch] = useState(null);
  const [driverLoad, setDriverLoad] = useState(null);
  const [todayLoads, setTodayLoads] = useState([]); // All loads for today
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
      <StatusBar barStyle="dark-content" backgroundColor="#FFFFFF" />
      <ActivityIndicator size="large" color="#000000" />
      <Text style={styles.loadingText}>Loading your dashboard...</Text>
    </View>
  );
}

  return (
    <SafeAreaView style={styles.mainContainer} edges={['bottom']}>
      <StatusBar barStyle="light-content" backgroundColor="#000000" />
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
          <Text style={styles.userName}>{user?.name || 'Driver'}</Text>
          <Text style={styles.dateText}>
            {new Date().toLocaleDateString('en-IN', { weekday: 'long', day: 'numeric', month: 'short' })}
          </Text>
        </View>
        <TouchableOpacity style={styles.logoutButton} onPress={handleLogout} activeOpacity={0.7}>
          <LogOut size={18} color="#FFFFFF" strokeWidth={1.5} />
        </TouchableOpacity>
      </Animated.View>

      {/* Driver Load Cards (New System - supports multiple loads) */}
      {todayLoads.length > 0 ? (
        <Animated.View style={[styles.loadCardWrapper, { opacity: fadeAnim, transform: [{ translateY: slideAnim }] }]}>
          {/* Header showing load count */}
          {todayLoads.length > 1 && (
            <View style={styles.multiLoadHeader}>
              <Package size={16} color="#000000" strokeWidth={1.5} />
              <Text style={styles.multiLoadTitle}>Today's Loads ({todayLoads.length})</Text>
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
                  <View style={styles.loadIconWrapper}>
                    <Package size={18} color="#000000" strokeWidth={1.5} />
                  </View>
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
                      <View style={styles.loadDetailIcon}>
                        <Truck size={14} color="#6B7280" strokeWidth={1.5} />
                      </View>
                      <Text style={styles.loadLabel}>Vehicle</Text>
                      <Text style={styles.loadValue}>{load.pickListId.vehicleNumber || 'N/A'}</Text>
                    </View>
                    <View style={styles.loadDetailRow}>
                      <View style={styles.loadDetailIcon}>
                        <MapPin size={14} color="#6B7280" strokeWidth={1.5} />
                      </View>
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
                <Text style={styles.tapHintText}>Tap for details</Text>
                <ChevronRight size={14} color="#9CA3AF" strokeWidth={1.5} />
              </View>
            </TouchableOpacity>
          ))}
        </Animated.View>
      ) : activeDispatch ? (
        <Animated.View style={[styles.loadCardWrapper, { opacity: fadeAnim }]}>
          <View style={styles.loadCard}>
            <View style={styles.loadCardHeader}>
              <View style={styles.loadTitleRow}>
                <View style={styles.loadIconWrapper}>
                  <Package size={18} color="#000000" strokeWidth={1.5} />
                </View>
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
          <Package size={48} color="#D1D5DB" strokeWidth={1} />
          <Text style={styles.emptyTitle}>No Active Load</Text>
          <Text style={styles.emptySubtitle}>Contact admin to assign today's delivery</Text>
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
          <Banknote size={22} color="#FFFFFF" strokeWidth={1.5} />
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
        <Home size={20} color="#000000" strokeWidth={1.75} />
        <Text style={[styles.bottomNavText, styles.bottomNavTextActive]}>Home</Text>
      </TouchableOpacity>

      <TouchableOpacity
        style={styles.bottomNavItem}
        onPress={() => navigation.navigate('CollectionHistory')}
        activeOpacity={0.8}
      >
        <History size={20} color="#6B7280" strokeWidth={1.5} />
        <Text style={styles.bottomNavText}>History</Text>
      </TouchableOpacity>

      <TouchableOpacity
        style={styles.bottomNavItem}
        onPress={() => navigation.navigate('CreditReport', { driverId: user?._id })}
        activeOpacity={0.8}
      >
        <CreditCard size={20} color="#6B7280" strokeWidth={1.5} />
        <Text style={styles.bottomNavText}>Credit</Text>
      </TouchableOpacity>

      <TouchableOpacity
        style={styles.bottomNavItem}
        onPress={() => navigation.navigate('DriverReconciliation')}
        activeOpacity={0.8}
      >
        <TrendingUp size={20} color="#6B7280" strokeWidth={1.5} />
        <Text style={styles.bottomNavText}>Stats</Text>
      </TouchableOpacity>
    </View>
  </SafeAreaView>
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
    paddingBottom: 100,
  },
  loadingContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
  },
  loadingText: {
    marginTop: 16,
    fontSize: 14,
    color: '#6B7280',
    fontWeight: '500',
  },
  header: {
    backgroundColor: '#000000',
    paddingHorizontal: 20,
    paddingTop: Platform.OS === 'android' ? StatusBar.currentHeight + 16 : 56,
    paddingBottom: 24,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    borderBottomLeftRadius: 24,
    borderBottomRightRadius: 24,
  },
  headerLeft: {},
  greeting: {
    color: '#9CA3AF',
    fontSize: 14,
    fontWeight: '500',
  },
  userName: {
    color: '#FFFFFF',
    fontSize: 24,
    fontWeight: '700',
    marginTop: 2,
    letterSpacing: -0.3,
  },
  dateText: {
    color: '#9CA3AF',
    fontSize: 13,
    marginTop: 6,
    fontWeight: '500',
  },
  logoutButton: {
    width: 44,
    height: 44,
    backgroundColor: 'rgba(255,255,255,0.15)',
    borderRadius: 12,
    justifyContent: 'center',
    alignItems: 'center',
  },
  loadCardWrapper: {
    paddingHorizontal: 16,
    paddingTop: 20,
  },
  multiLoadHeader: {
    marginBottom: 14,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  multiLoadTitle: {
    fontSize: 14,
    fontWeight: '600',
    color: '#000000',
    letterSpacing: -0.2,
  },
  loadCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    padding: 18,
    borderWidth: 1,
    borderColor: '#E5E7EB',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.05,
    shadowRadius: 8,
    elevation: 2,
  },
  loadCardWithMargin: {
    marginBottom: 12,
  },
  loadCardHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 16,
    paddingBottom: 14,
    borderBottomWidth: 1,
    borderBottomColor: '#F3F4F6',
  },
  loadTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  loadIconWrapper: {
    width: 36,
    height: 36,
    backgroundColor: '#F3F4F6',
    borderRadius: 10,
    justifyContent: 'center',
    alignItems: 'center',
  },
  loadTitle: {
    fontSize: 16,
    fontWeight: '600',
    color: '#000000',
  },
  statusBadge: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 8,
  },
  statusActive: {
    backgroundColor: '#F3F4F6',
  },
  statusInProgress: {
    backgroundColor: '#FEF3C7',
  },
  statusCompleted: {
    backgroundColor: '#D1FAE5',
  },
  statusText: {
    fontSize: 11,
    fontWeight: '600',
    color: '#374151',
    textTransform: 'uppercase',
    letterSpacing: 0.3,
  },
  statusTextInProgress: {
    color: '#92400E',
  },
  loadDetails: {
    gap: 10,
  },
  loadDetailRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  loadDetailIcon: {
    marginRight: 8,
  },
  loadLabel: {
    fontSize: 13,
    color: '#6B7280',
    flex: 1,
  },
  loadValue: {
    fontSize: 13,
    fontWeight: '600',
    color: '#000000',
  },
  loadSummary: {
    flexDirection: 'row',
    marginTop: 18,
    paddingTop: 16,
    borderTopWidth: 1,
    borderTopColor: '#F3F4F6',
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
    fontSize: 20,
    fontWeight: '700',
    color: '#000000',
  },
  summaryLabel: {
    fontSize: 11,
    color: '#6B7280',
    marginTop: 4,
    textTransform: 'uppercase',
    fontWeight: '600',
    letterSpacing: 0.3,
  },
  totalAmount: {
    color: '#059669',
  },
  tapHint: {
    marginTop: 16,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
  },
  tapHintText: {
    fontSize: 13,
    color: '#9CA3AF',
    fontWeight: '500',
  },
  emptyCard: {
    margin: 16,
    backgroundColor: '#F9FAFB',
    borderRadius: 16,
    padding: 40,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#E5E7EB',
  },
  emptyTitle: {
    fontSize: 17,
    fontWeight: '600',
    color: '#374151',
    marginTop: 16,
  },
  emptySubtitle: {
    fontSize: 14,
    color: '#6B7280',
    marginTop: 6,
    textAlign: 'center',
  },
  statsSection: {
    paddingHorizontal: 16,
    paddingTop: 24,
  },
  sectionTitle: {
    fontSize: 14,
    fontWeight: '600',
    color: '#000000',
    marginBottom: 14,
    marginLeft: 4,
    letterSpacing: -0.2,
  },
  statsGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
  },
  statCard: {
    width: (width - 42) / 2,
    backgroundColor: '#FFFFFF',
    borderRadius: 14,
    borderWidth: 1,
    borderColor: '#E5E7EB',
    padding: 16,
    alignItems: 'center',
  },
  statCardDanger: {
    borderColor: '#FCA5A5',
    backgroundColor: '#FEF2F2',
  },
  statIconWrapper: {
    marginBottom: 10,
  },
  statValue: {
    fontSize: 20,
    fontWeight: '700',
    color: '#000000',
  },
  statLabel: {
    fontSize: 11,
    color: '#6B7280',
    marginTop: 4,
    textTransform: 'uppercase',
    fontWeight: '600',
    letterSpacing: 0.3,
  },
  rgbSection: {
    paddingHorizontal: 16,
    paddingTop: 24,
  },
  rgbHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginBottom: 14,
    marginLeft: 4,
  },
  rgbGrid: {
    flexDirection: 'row',
    backgroundColor: '#FFFFFF',
    borderRadius: 14,
    borderWidth: 1,
    borderColor: '#E5E7EB',
    padding: 16,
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
    color: '#6B7280',
    marginTop: 4,
    textTransform: 'uppercase',
    fontWeight: '600',
    letterSpacing: 0.3,
  },
  submitSection: {
    paddingHorizontal: 16,
    paddingTop: 24,
    paddingBottom: 10,
  },
  primaryButton: {
    backgroundColor: '#000000',
    paddingVertical: 16,
    borderRadius: 14,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.2,
    shadowRadius: 8,
    elevation: 4,
  },
  buttonDisabled: {
    backgroundColor: '#D1D5DB',
  },
  primaryButtonText: {
    color: '#FFFFFF',
    fontSize: 16,
    fontWeight: '600',
  },
  bottomPadding: {
    height: 20,
  },
  // Bottom Navigation
  bottomNav: {
    flexDirection: 'row',
    backgroundColor: '#FFFFFF',
    borderTopWidth: 1,
    borderTopColor: '#E5E7EB',
    paddingVertical: 10,
    paddingHorizontal: 16,
    paddingBottom: Platform.OS === 'ios' ? 24 : 10,
  },
  bottomNavItem: {
    flex: 1,
    alignItems: 'center',
    paddingVertical: 8,
  },
  bottomNavItemActive: {
    backgroundColor: '#F3F4F6',
    borderRadius: 12,
    marginHorizontal: 4,
  },
  bottomNavText: {
    fontSize: 11,
    fontWeight: '600',
    color: '#6B7280',
    marginTop: 4,
  },
  bottomNavTextActive: {
    color: '#000000',
  },
});
