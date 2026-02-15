import React, { useState, useEffect, useRef } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  RefreshControl,
  ActivityIndicator,
  Animated,
  StatusBar,
  Platform,
  TouchableOpacity,
} from 'react-native';
import { 
  BarChart3, Banknote, CheckCircle, AlertTriangle, Wine,
  TrendingUp, TrendingDown, Package, ShoppingCart, FileText,
  Home, History, CreditCard, Calendar, DollarSign, Percent, CircleDollarSign
} from 'lucide-react-native';
import { getStoredUser } from '../services/authService';
import { getDriverStats } from '../services/cashCollectionService';

export default function StatsScreen({ navigation }) {
  const [user, setUser] = useState(null);
  const [stats, setStats] = useState(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  // Animation values
  const fadeAnim = useRef(new Animated.Value(0)).current;
  const slideAnim = useRef(new Animated.Value(20)).current;

  useEffect(() => {
    loadStats();
  }, []);

  useEffect(() => {
    if (!loading && stats) {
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
  }, [loading, stats]);

  const loadStats = async () => {
    try {
      const userData = await getStoredUser();
      setUser(userData);

      if (userData) {
        const statsData = await getDriverStats(userData._id);
        console.log('[Stats Screen] API Response:', JSON.stringify(statsData, null, 2));
        setStats(statsData.data);
      }
    } catch (error) {
      console.error('Error loading stats:', error);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  const onRefresh = () => {
    setRefreshing(true);
    loadStats();
  };

  const formatCurrency = (amount) => {
    if (amount >= 100000) {
      return `₹${(amount / 100000).toFixed(1)}L`;
    } else if (amount >= 1000) {
      return `₹${(amount / 1000).toFixed(1)}K`;
    }
    return `₹${amount.toLocaleString()}`;
  };

  if (loading) {
    return (
      <View style={styles.loadingContainer}>
        <StatusBar barStyle="dark-content" backgroundColor="#FFFFFF" />
        <ActivityIndicator size="large" color="#000000" />
        <Text style={styles.loadingText}>Loading your stats...</Text>
      </View>
    );
  }

  return (
    <View style={styles.mainContainer}>
      <StatusBar barStyle="light-content" backgroundColor="#000000" />
      
      <ScrollView
        style={styles.container}
        contentContainerStyle={styles.scrollContent}
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={onRefresh} colors={['#000000']} />
        }
        showsVerticalScrollIndicator={false}
      >
        {/* Header */}
        <Animated.View style={[styles.header, { opacity: fadeAnim }]}>
          <View>
            <Text style={styles.headerTitle}>Statistics</Text>
            <Text style={styles.headerSubtitle}>Your complete performance overview</Text>
          </View>
          <View style={styles.headerIcon}>
            <BarChart3 size={24} color="#FFFFFF" strokeWidth={1.5} />
          </View>
        </Animated.View>

        {/* Summary Cards */}
        <Animated.View style={[styles.section, { opacity: fadeAnim, transform: [{ translateY: slideAnim }] }]}>
          <Text style={styles.sectionTitle}>Overview</Text>
          <View style={styles.summaryGrid}>
            <View style={styles.summaryCard}>
              <View style={[styles.summaryIcon, { backgroundColor: '#F3F4F6' }]}>
                <BarChart3 size={22} color="#374151" strokeWidth={1.5} />
              </View>
              <Text style={styles.summaryValue}>{stats?.totalCollections || 0}</Text>
              <Text style={styles.summaryLabel}>Total Collections</Text>
            </View>
            
            <View style={styles.summaryCard}>
              <View style={[styles.summaryIcon, { backgroundColor: '#DCFCE7' }]}>
                <Banknote size={22} color="#16A34A" strokeWidth={1.5} />
              </View>
              <Text style={styles.summaryValue}>{formatCurrency(stats?.totalCashCollected || 0)}</Text>
              <Text style={styles.summaryLabel}>Total Cash Collected</Text>
            </View>
            
            <View style={styles.summaryCard}>
              <View style={[styles.summaryIcon, { backgroundColor: '#E0E7FF' }]}>
                <CreditCard size={22} color="#4F46E5" strokeWidth={1.5} />
              </View>
              <Text style={styles.summaryValue}>{formatCurrency(stats?.totalChequeCollected || 0)}</Text>
              <Text style={styles.summaryLabel}>Total Cheque</Text>
            </View>
            
            <View style={styles.summaryCard}>
              <View style={[styles.summaryIcon, { backgroundColor: '#FEF3C7' }]}>
                <TrendingUp size={22} color="#D97706" strokeWidth={1.5} />
              </View>
              <Text style={styles.summaryValue}>{formatCurrency(stats?.totalCreditGiven || 0)}</Text>
              <Text style={styles.summaryLabel}>Total Credit</Text>
            </View>
            
            <View style={styles.summaryCard}>
              <View style={[styles.summaryIcon, { backgroundColor: '#FEE2E2' }]}>
                <AlertTriangle size={22} color="#DC2626" strokeWidth={1.5} />
              </View>
              <Text style={styles.summaryValue}>{formatCurrency(stats?.totalVariance || 0)}</Text>
              <Text style={styles.summaryLabel}>Total Variance</Text>
            </View>
            
            <View style={styles.summaryCard}>
              <View style={[styles.summaryIcon, { backgroundColor: '#DBEAFE' }]}>
                <DollarSign size={22} color="#2563EB" strokeWidth={1.5} />
              </View>
              <Text style={styles.summaryValue}>{formatCurrency(stats?.totalExpenseAmount || 0)}</Text>
              <Text style={styles.summaryLabel}>Total Expenses</Text>
            </View>
            
            <View style={styles.summaryCard}>
              <View style={[styles.summaryIcon, { backgroundColor: '#D1FAE5' }]}>
                <CircleDollarSign size={22} color="#059669" strokeWidth={1.5} />
              </View>
              <Text style={styles.summaryValue}>{formatCurrency(stats?.totalCreditReceived || 0)}</Text>
              <Text style={styles.summaryLabel}>Credit Received</Text>
            </View>
          </View>
        </Animated.View>

        {/* Variance Breakdown */}
        <Animated.View style={[styles.section, { opacity: fadeAnim, transform: [{ translateY: slideAnim }] }]}>
          <Text style={styles.sectionTitle}>Variance Breakdown</Text>
          
          {/* Total/Cumulative Variance */}
          <View style={[
            styles.varianceCard, 
            { backgroundColor: (stats?.cumulativeVariance || stats?.totalVariance || 0) >= 0 ? '#F0FDF4' : '#FEF2F2' }
          ]}>
            <View style={styles.varianceHeader}>
              <View style={[
                styles.varianceIconBg,
                { backgroundColor: (stats?.cumulativeVariance || stats?.totalVariance || 0) >= 0 ? '#DCFCE7' : '#FEE2E2' }
              ]}>
                {(stats?.cumulativeVariance || stats?.totalVariance || 0) >= 0 ? (
                  <TrendingUp size={24} color="#16A34A" strokeWidth={1.5} />
                ) : (
                  <TrendingDown size={24} color="#DC2626" strokeWidth={1.5} />
                )}
              </View>
              <View style={styles.varianceHeaderText}>
                <Text style={styles.varianceTitle}>Cumulative Variance</Text>
                <Text style={styles.varianceSubtitle}>Total variance across all collections</Text>
              </View>
            </View>
            <Text style={[
              styles.varianceAmount,
              { color: (stats?.cumulativeVariance || stats?.totalVariance || 0) > 0 ? '#DC2626' : '#16A34A' }
            ]}>
              {(stats?.cumulativeVariance || stats?.totalVariance || 0) > 0 ? '-' : (stats?.cumulativeVariance || stats?.totalVariance || 0) < 0 ? '+' : ''}
              ₹{Math.abs(stats?.cumulativeVariance || stats?.totalVariance || 0).toLocaleString()}
            </Text>
          </View>

          {/* Detailed Variance Breakdown */}
          <View style={styles.varianceDetailGrid}>
            {/* Picklist Variance */}
            <View style={styles.varianceDetailCard}>
              <View style={styles.varianceDetailHeader}>
                <Package size={18} color="#6B7280" strokeWidth={1.5} />
                <Text style={styles.varianceDetailTitle}>Picklist</Text>
              </View>
              <Text style={[
                styles.varianceDetailValue,
                { color: (stats?.varianceBreakdown?.picklist?.variance || 0) > 0 ? '#DC2626' : '#16A34A' }
              ]}>
                {(stats?.varianceBreakdown?.picklist?.variance || 0) > 0 ? '-' : (stats?.varianceBreakdown?.picklist?.variance || 0) < 0 ? '+' : ''}
                ₹{Math.abs(stats?.varianceBreakdown?.picklist?.variance || 0).toLocaleString()}
              </Text>
              <View style={styles.varianceDetailRow}>
                <Text style={styles.varianceDetailLabel}>Expected</Text>
                <Text style={styles.varianceDetailAmount}>₹{(stats?.varianceBreakdown?.picklist?.expected || 0).toLocaleString()}</Text>
              </View>
              <View style={styles.varianceDetailRow}>
                <Text style={styles.varianceDetailLabel}>Collected</Text>
                <Text style={styles.varianceDetailAmount}>₹{(stats?.varianceBreakdown?.picklist?.collected || 0).toLocaleString()}</Text>
              </View>
              {(stats?.varianceBreakdown?.picklist?.creditGiven || 0) > 0 && (
                <View style={styles.varianceDetailRow}>
                  <Text style={styles.varianceDetailLabel}>Credit</Text>
                  <Text style={[styles.varianceDetailAmount, { color: '#8B5CF6' }]}>₹{(stats?.varianceBreakdown?.picklist?.creditGiven || 0).toLocaleString()}</Text>
                </View>
              )}
              {(stats?.varianceBreakdown?.picklist?.billCancelled || 0) > 0 && (
                <View style={styles.varianceDetailRow}>
                  <Text style={styles.varianceDetailLabel}>Cancelled</Text>
                  <Text style={[styles.varianceDetailAmount, { color: '#F59E0B' }]}>₹{(stats?.varianceBreakdown?.picklist?.billCancelled || 0).toLocaleString()}</Text>
                </View>
              )}
            </View>

            {/* Counter Sales Variance */}
            <View style={styles.varianceDetailCard}>
              <View style={styles.varianceDetailHeader}>
                <ShoppingCart size={18} color="#6B7280" strokeWidth={1.5} />
                <Text style={styles.varianceDetailTitle}>Counter Sales</Text>
              </View>
              <Text style={[
                styles.varianceDetailValue,
                { color: (stats?.varianceBreakdown?.counterSales?.variance || 0) > 0 ? '#DC2626' : '#16A34A' }
              ]}>
                {(stats?.varianceBreakdown?.counterSales?.variance || 0) > 0 ? '-' : (stats?.varianceBreakdown?.counterSales?.variance || 0) < 0 ? '+' : ''}
                ₹{Math.abs(stats?.varianceBreakdown?.counterSales?.variance || 0).toLocaleString()}
              </Text>
              <View style={styles.varianceDetailRow}>
                <Text style={styles.varianceDetailLabel}>Expected</Text>
                <Text style={styles.varianceDetailAmount}>₹{(stats?.varianceBreakdown?.counterSales?.expected || 0).toLocaleString()}</Text>
              </View>
              <View style={styles.varianceDetailRow}>
                <Text style={styles.varianceDetailLabel}>Collected</Text>
                <Text style={styles.varianceDetailAmount}>₹{(stats?.varianceBreakdown?.counterSales?.collected || 0).toLocaleString()}</Text>
              </View>
              {(stats?.varianceBreakdown?.counterSales?.creditGiven || 0) > 0 && (
                <View style={styles.varianceDetailRow}>
                  <Text style={styles.varianceDetailLabel}>Credit</Text>
                  <Text style={[styles.varianceDetailAmount, { color: '#8B5CF6' }]}>₹{(stats?.varianceBreakdown?.counterSales?.creditGiven || 0).toLocaleString()}</Text>
                </View>
              )}
              {(stats?.varianceBreakdown?.counterSales?.billCancelled || 0) > 0 && (
                <View style={styles.varianceDetailRow}>
                  <Text style={styles.varianceDetailLabel}>Cancelled</Text>
                  <Text style={[styles.varianceDetailAmount, { color: '#F59E0B' }]}>₹{(stats?.varianceBreakdown?.counterSales?.billCancelled || 0).toLocaleString()}</Text>
                </View>
              )}
            </View>
          </View>

          {/* Bill Cancellation & Credit */}
          <View style={styles.varianceDetailGrid}>
            {/* Bill Cancel Items */}
            <View style={styles.varianceDetailCard}>
              <View style={styles.varianceDetailHeader}>
                <FileText size={18} color="#F59E0B" strokeWidth={1.5} />
                <Text style={styles.varianceDetailTitle}>Bill Cancelled</Text>
              </View>
              <Text style={styles.varianceDetailValueNeutral}>
                ₹{((stats?.varianceBreakdown?.picklist?.billCancelled || 0) + (stats?.varianceBreakdown?.counterSales?.billCancelled || 0)).toLocaleString()}
              </Text>
              <View style={styles.varianceDetailRow}>
                <Text style={styles.varianceDetailLabel}>Picklist</Text>
                <Text style={styles.varianceDetailAmount}>₹{(stats?.varianceBreakdown?.picklist?.billCancelled || 0).toLocaleString()}</Text>
              </View>
              <View style={styles.varianceDetailRow}>
                <Text style={styles.varianceDetailLabel}>Counter</Text>
                <Text style={styles.varianceDetailAmount}>₹{(stats?.varianceBreakdown?.counterSales?.billCancelled || 0).toLocaleString()}</Text>
              </View>
            </View>

            {/* Credit Given */}
            <View style={styles.varianceDetailCard}>
              <View style={styles.varianceDetailHeader}>
                <CreditCard size={18} color="#8B5CF6" strokeWidth={1.5} />
                <Text style={styles.varianceDetailTitle}>Credit Given</Text>
              </View>
              <Text style={styles.varianceDetailValueNeutral}>
                ₹{((stats?.varianceBreakdown?.picklist?.creditGiven || 0) + (stats?.varianceBreakdown?.counterSales?.creditGiven || 0)).toLocaleString()}
              </Text>
              <View style={styles.varianceDetailRow}>
                <Text style={styles.varianceDetailLabel}>Picklist</Text>
                <Text style={styles.varianceDetailAmount}>₹{(stats?.varianceBreakdown?.picklist?.creditGiven || 0).toLocaleString()}</Text>
              </View>
              <View style={styles.varianceDetailRow}>
                <Text style={styles.varianceDetailLabel}>Counter</Text>
                <Text style={styles.varianceDetailAmount}>₹{(stats?.varianceBreakdown?.counterSales?.creditGiven || 0).toLocaleString()}</Text>
              </View>
            </View>
          </View>
        </Animated.View>

        {/* RGB Stats */}
        {stats?.rgbStats && (
          <Animated.View style={[styles.section, { opacity: fadeAnim, transform: [{ translateY: slideAnim }] }]}>
            <View style={styles.sectionHeader}>
              <Wine size={18} color="#000000" strokeWidth={1.5} />
              <Text style={styles.sectionTitle}>RGB Bottle Status</Text>
            </View>
            
            <View style={styles.rgbCard}>
              <View style={styles.rgbMainStats}>
                <View style={styles.rgbMainItem}>
                  <Text style={styles.rgbMainValue}>{stats.rgbStats.totalSold || 0}</Text>
                  <Text style={styles.rgbMainLabel}>Sell Qty</Text>
                </View>
                <View style={styles.rgbDivider} />
                <View style={styles.rgbMainItem}>
                  <Text style={styles.rgbMainValue}>{stats.rgbStats.totalReturned || 0}</Text>
                  <Text style={styles.rgbMainLabel}>Returned</Text>
                </View>
                <View style={styles.rgbDivider} />
                <View style={styles.rgbMainItem}>
                  <Text style={styles.rgbMainValue}>{stats.rgbStats.totalLoaded || 0}</Text>
                  <Text style={styles.rgbMainLabel}>Loaded</Text>
                </View>
              </View>

              <View style={styles.rgbShortageRow}>
                <View style={[
                  styles.rgbShortageCard,
                  { backgroundColor: (stats.rgbStats.dayWiseShort || 0) > 0 ? '#FEF2F2' : '#F0FDF4' }
                ]}>
                  <Text style={styles.rgbShortageLabel}>Day Short</Text>
                  <Text style={[
                    styles.rgbShortageValue,
                    { color: (stats.rgbStats.dayWiseShort || 0) > 0 ? '#DC2626' : '#16A34A' }
                  ]}>
                    {(stats.rgbStats.dayWiseShort || 0) > 0 ? '-' : (stats.rgbStats.dayWiseShort || 0) < 0 ? '+' : ''}{Math.abs(stats.rgbStats.dayWiseShort || 0)}
                  </Text>
                  <Text style={styles.rgbShortageStatus}>
                    {(stats.rgbStats.dayWiseShort || 0) > 0 ? 'Short' : 'OK'}
                  </Text>
                </View>
                
                <View style={[
                  styles.rgbShortageCard,
                  { backgroundColor: (stats.rgbStats.cumulativeShort || 0) > 0 ? '#FEF2F2' : '#F0FDF4' }
                ]}>
                  <Text style={styles.rgbShortageLabel}>Cumulative</Text>
                  <Text style={[
                    styles.rgbShortageValue,
                    { color: (stats.rgbStats.cumulativeShort || 0) > 0 ? '#DC2626' : '#16A34A' }
                  ]}>
                    {(stats.rgbStats.cumulativeShort || 0) > 0 ? '+' : ''}{stats.rgbStats.cumulativeShort || 0}
                  </Text>
                  <Text style={styles.rgbShortageStatus}>
                    {(stats.rgbStats.cumulativeShort || 0) > 0 ? 'Pending' : 'Clear'}
                  </Text>
                </View>
              </View>
            </View>
          </Animated.View>
        )}

        {/* Collection Method Breakdown */}
        <Animated.View style={[styles.section, { opacity: fadeAnim, transform: [{ translateY: slideAnim }] }]}>
          <Text style={styles.sectionTitle}>Collection Methods</Text>
          
          <View style={styles.methodsGrid}>
            <View style={styles.methodCard}>
              <Banknote size={24} color="#16A34A" strokeWidth={1.5} />
              <Text style={styles.methodValue}>{formatCurrency(stats?.totalCashCollected || 0)}</Text>
              <Text style={styles.methodLabel}>Cash</Text>
              <Text style={styles.methodPercent}>
                {stats?.totalCollected > 0 
                  ? `${((stats?.totalCashCollected || 0) / stats.totalCollected * 100).toFixed(0)}%` 
                  : '0%'}
              </Text>
            </View>
            
            <View style={styles.methodCard}>
              <FileText size={24} color="#2563EB" strokeWidth={1.5} />
              <Text style={styles.methodValue}>{formatCurrency(stats?.totalChequeCollected || 0)}</Text>
              <Text style={styles.methodLabel}>Cheque</Text>
              <Text style={styles.methodPercent}>
                {stats?.totalCollected > 0 
                  ? `${((stats?.totalChequeCollected || 0) / stats.totalCollected * 100).toFixed(0)}%` 
                  : '0%'}
              </Text>
            </View>
            
            <View style={styles.methodCard}>
              <CreditCard size={24} color="#8B5CF6" strokeWidth={1.5} />
              <Text style={styles.methodValue}>{formatCurrency(stats?.totalCreditGiven || 0)}</Text>
              <Text style={styles.methodLabel}>Credit</Text>
              <Text style={styles.methodPercent}>
                {stats?.totalCollected > 0 
                  ? `${((stats?.totalCreditGiven || 0) / stats.totalCollected * 100).toFixed(0)}%` 
                  : '0%'}
              </Text>
            </View>
          </View>
        </Animated.View>

        <View style={styles.bottomPadding} />
      </ScrollView>

      {/* Fixed Bottom Navigation */}
      <View style={styles.bottomNav}>
        <TouchableOpacity
          style={styles.bottomNavItem}
          onPress={() => navigation.navigate('Home')}
          activeOpacity={0.8}
        >
          <Home size={20} color="#6B7280" strokeWidth={1.5} />
          <Text style={styles.bottomNavText}>Home</Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={[styles.bottomNavItem, styles.bottomNavItemActive]}
          activeOpacity={0.8}
        >
          <BarChart3 size={20} color="#000000" strokeWidth={1.75} />
          <Text style={[styles.bottomNavText, styles.bottomNavTextActive]}>Stats</Text>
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
          onPress={() => navigation.navigate('CreditReport')}
          activeOpacity={0.8}
        >
          <CreditCard size={20} color="#6B7280" strokeWidth={1.5} />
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

  // Header
  header: {
    backgroundColor: '#000000',
    paddingHorizontal: 20,
    paddingTop: Platform.OS === 'android' ? StatusBar.currentHeight + 16 : 56,
    paddingBottom: 24,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    borderBottomLeftRadius: 24,
    borderBottomRightRadius: 24,
  },
  headerTitle: {
    color: '#FFFFFF',
    fontSize: 24,
    fontWeight: '700',
    letterSpacing: -0.3,
  },
  headerSubtitle: {
    color: '#9CA3AF',
    fontSize: 14,
    marginTop: 4,
    fontWeight: '500',
  },
  headerIcon: {
    width: 48,
    height: 48,
    backgroundColor: 'rgba(255,255,255,0.15)',
    borderRadius: 14,
    justifyContent: 'center',
    alignItems: 'center',
  },

  // Section
  section: {
    paddingHorizontal: 16,
    marginTop: 24,
  },
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginBottom: 16,
  },
  sectionTitle: {
    fontSize: 17,
    fontWeight: '700',
    color: '#000000',
    marginBottom: 16,
    letterSpacing: -0.2,
  },

  // Summary Grid
  summaryGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 12,
  },
  summaryCard: {
    width: '47%',
    backgroundColor: '#FFFFFF',
    padding: 18,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#E5E7EB',
    alignItems: 'center',
  },
  summaryIcon: {
    width: 48,
    height: 48,
    borderRadius: 14,
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 12,
  },
  summaryValue: {
    fontSize: 22,
    fontWeight: '700',
    color: '#000000',
    marginBottom: 4,
  },
  summaryLabel: {
    fontSize: 12,
    color: '#6B7280',
    fontWeight: '500',
  },

  // Variance Cards
  varianceCard: {
    borderRadius: 16,
    padding: 20,
    marginBottom: 16,
  },
  varianceHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
  },
  varianceIconBg: {
    width: 52,
    height: 52,
    borderRadius: 14,
    justifyContent: 'center',
    alignItems: 'center',
  },
  varianceHeaderText: {
    flex: 1,
  },
  varianceTitle: {
    fontSize: 16,
    fontWeight: '700',
    color: '#000000',
  },
  varianceSubtitle: {
    fontSize: 13,
    color: '#6B7280',
    marginTop: 2,
  },
  varianceAmount: {
    fontSize: 32,
    fontWeight: '700',
    marginTop: 16,
    textAlign: 'center',
  },

  // Variance Detail Grid
  varianceDetailGrid: {
    flexDirection: 'row',
    gap: 12,
    marginBottom: 12,
  },
  varianceDetailCard: {
    flex: 1,
    backgroundColor: '#FFFFFF',
    padding: 16,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: '#E5E7EB',
  },
  varianceDetailHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginBottom: 10,
  },
  varianceDetailTitle: {
    fontSize: 13,
    fontWeight: '600',
    color: '#374151',
  },
  varianceDetailValue: {
    fontSize: 20,
    fontWeight: '700',
    marginBottom: 12,
  },
  varianceDetailValueNeutral: {
    fontSize: 20,
    fontWeight: '700',
    color: '#374151',
    marginBottom: 12,
  },
  varianceDetailRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingVertical: 4,
  },
  varianceDetailLabel: {
    fontSize: 12,
    color: '#6B7280',
  },
  varianceDetailAmount: {
    fontSize: 12,
    fontWeight: '600',
    color: '#374151',
  },

  // RGB Section
  rgbCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#E5E7EB',
    overflow: 'hidden',
  },
  rgbMainStats: {
    flexDirection: 'row',
    padding: 20,
    backgroundColor: '#F9FAFB',
  },
  rgbMainItem: {
    flex: 1,
    alignItems: 'center',
  },
  rgbMainValue: {
    fontSize: 24,
    fontWeight: '700',
    color: '#000000',
  },
  rgbMainLabel: {
    fontSize: 12,
    color: '#6B7280',
    marginTop: 4,
    fontWeight: '500',
  },
  rgbDivider: {
    width: 1,
    backgroundColor: '#E5E7EB',
  },
  rgbShortageRow: {
    flexDirection: 'row',
    gap: 12,
    padding: 16,
  },
  rgbShortageCard: {
    flex: 1,
    padding: 16,
    borderRadius: 12,
    alignItems: 'center',
  },
  rgbShortageLabel: {
    fontSize: 12,
    color: '#6B7280',
    fontWeight: '500',
  },
  rgbShortageValue: {
    fontSize: 28,
    fontWeight: '700',
    marginVertical: 4,
  },
  rgbShortageStatus: {
    fontSize: 11,
    fontWeight: '600',
    color: '#6B7280',
    textTransform: 'uppercase',
    letterSpacing: 0.5,
  },

  // Methods Grid
  methodsGrid: {
    flexDirection: 'row',
    gap: 12,
  },
  methodCard: {
    flex: 1,
    backgroundColor: '#FFFFFF',
    padding: 18,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#E5E7EB',
    alignItems: 'center',
  },
  methodValue: {
    fontSize: 16,
    fontWeight: '700',
    color: '#000000',
    marginTop: 10,
  },
  methodLabel: {
    fontSize: 12,
    color: '#6B7280',
    marginTop: 4,
    fontWeight: '500',
  },
  methodPercent: {
    fontSize: 11,
    color: '#9CA3AF',
    marginTop: 6,
    fontWeight: '600',
  },

  // Bottom Navigation
  bottomNav: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    flexDirection: 'row',
    backgroundColor: '#FFFFFF',
    paddingVertical: 10,
    paddingBottom: Platform.OS === 'ios' ? 28 : 12,
    paddingHorizontal: 16,
    borderTopWidth: 1,
    borderTopColor: '#F3F4F6',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: -4 },
    shadowOpacity: 0.05,
    shadowRadius: 12,
    elevation: 8,
  },
  bottomNavItem: {
    flex: 1,
    alignItems: 'center',
    paddingVertical: 8,
    gap: 4,
  },
  bottomNavItemActive: {
    backgroundColor: '#F3F4F6',
    borderRadius: 12,
    marginHorizontal: 4,
  },
  bottomNavText: {
    fontSize: 11,
    color: '#6B7280',
    fontWeight: '500',
  },
  bottomNavTextActive: {
    color: '#000000',
    fontWeight: '600',
  },

  bottomPadding: {
    height: 40,
  },
});
