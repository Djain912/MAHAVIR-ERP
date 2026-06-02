import React, { useState, useEffect, useRef, useMemo } from 'react';
import {
  View,
  Text,
  StyleSheet,
  FlatList,
  TouchableOpacity,
  RefreshControl,
  ActivityIndicator,
  Animated,
  Dimensions,
  StatusBar,
  Platform,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Clock, CheckCircle, AlertCircle, ChevronRight, Package, Banknote, Wine } from '../components/Icons';
import { getStoredUser } from '../services/authService';
import { getDriverCollections } from '../services/cashCollectionService';

const { width } = Dimensions.get('window');

export default function CollectionHistoryScreen({ navigation }) {
  const [user, setUser] = useState(null);
  const [collections, setCollections] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  
  // Animation
  const fadeAnim = useRef(new Animated.Value(0)).current;
  const headerAnim = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    loadData();
    
    // Start animations
    Animated.stagger(150, [
      Animated.spring(headerAnim, { toValue: 1, tension: 50, friction: 8, useNativeDriver: true }),
      Animated.timing(fadeAnim, { toValue: 1, duration: 400, useNativeDriver: true }),
    ]).start();
  }, []);

  const loadData = async () => {
    try {
      const userData = await getStoredUser();
      setUser(userData);

      if (userData) {
        const response = await getDriverCollections(userData._id, { limit: 9999 });
        setCollections(response.data || []);
      }
    } catch (error) {
      console.error('Error loading collections:', error);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  const onRefresh = () => {
    setRefreshing(true);
    loadData();
  };

  const getStatusConfig = (status) => {
    const configs = {
      Submitted: { bg: '#FEF3C7', color: '#92400E', Icon: Clock },
      Verified: { bg: '#DBEAFE', color: '#1E40AF', Icon: CheckCircle },
      Reconciled: { bg: '#D1FAE5', color: '#166534', Icon: CheckCircle },
    };
    return configs[status] || configs.Submitted;
  };

  // ========== PICKLIST-STYLE VARIANCE (EXACT same formula as admin CollectionDetails.jsx line 2372) ==========
  // Formula: picklistExpected - (picklistBillCancel + cash + cheque + credit + dailyExpense)
  // Positive = driver is SHORT | Negative = driver has EXTRA
  const computePicklistVariance = (item) => {
    const pc = item.picklistCollection;
    const cc = item.commonCollection;

    // Primary: use picklistCollection fields directly (matches CollectionDetails formula exactly)
    if (pc && (pc.expectedAmount > 0 || pc.cashCollection?.totalCash > 0)) {
      const expected   = pc.expectedAmount                                                       || 0;
      const cash       = pc.cashCollection?.totalCash || pc.totalCashCollected                    || 0;
      const cheque     = pc.chequeAmount || pc.chequeCollection?.totalChequeReceived              || 0;
      const credit     = pc.creditAmount || pc.creditCollection?.totalCreditGiven                 || 0;
      const billCancel = pc.totalBillCancelAmount || pc.billCancelAmount                          || 0;
      // expense: totalExpenseAmount is the multi-expense sum, dailyExpenseAmount is legacy single
      const expense    = cc?.totalExpenseAmount || cc?.dailyExpenseAmount || item.dailyExpenseAmount || 0;
      return expected - (billCancel + cash + cheque + credit + expense);
    }

    // Fallback: grandTotals (NOTE: grandTotals.totalDailyExpense is NOT in DB schema, so read from commonCollection)
    const gt = item.grandTotals;
    if (gt && gt.totalExpected > 0) {
      const expense = cc?.totalExpenseAmount || cc?.dailyExpenseAmount || item.dailyExpenseAmount || 0;
      return (gt.totalExpected || 0) -
             ((gt.totalCashCollected || 0) + (gt.totalChequeCollected || 0) +
              (gt.totalCreditGiven || 0) + (gt.totalBillCancelled || 0) + expense);
    }

    // Final fallback: flip sign (backend stores variance as collected - expected, opposite convention)
    return -(item.variance || 0);
  };

  // Total Collected shown on card: cash + cheque + credit (from picklistCollection directly)
  const computeCollected = (item) => {
    const pc = item.picklistCollection;
    if (pc && (pc.expectedAmount > 0 || pc.cashCollection?.totalCash > 0)) {
      return (pc.cashCollection?.totalCash    || pc.totalCashCollected                   || 0) +
             (pc.chequeAmount                 || pc.chequeCollection?.totalChequeReceived || 0) +
             (pc.creditAmount                 || pc.creditCollection?.totalCreditGiven    || 0);
    }
    const gt = item.grandTotals;
    if (gt) {
      return (gt.totalCashCollected || 0) + (gt.totalChequeCollected || 0) + (gt.totalCreditGiven || 0);
    }
    return item.totalCashCollected || 0;
  };

  // Expected shown on card: picklistCollection.expectedAmount
  const computeExpected = (item) => {
    return item.picklistCollection?.expectedAmount
        || item.grandTotals?.totalExpected
        || item.expectedCash
        || 0;
  };

  // Compute per-item variance & cumulative running total (oldest → newest)
  // Always locally accumulate using the picklist variance formula — this matches
  // the admin "driver short/more" report exactly.  The backend-stored
  // `cumulativeVariance` is computed via a DIFFERENT formula (grandTotals pre-save
  // hook) and is NOT the same as the picklist variance, so we must NOT use it.
  const enrichedCollections = useMemo(() => {
    if (!collections.length) return [];
    const sorted = [...collections].reverse(); // oldest first
    let runningCash = 0;
    let runningRGB = 0;
    const mapped = sorted.map(c => {
      const v = computePicklistVariance(c);
      const rgbDay = Number(c?.rgbCalculation?.dayWiseShort ?? c?.totalDayWiseShort ?? 0) || 0;

      runningCash += v;
      runningRGB += rgbDay;

      return {
        ...c,
        _variance: v,
        _cumulative: runningCash,
        _rgbDay: rgbDay,
        _rgbCumulative: runningRGB,
      };
    });
    return mapped.reverse(); // back to newest-first for display
  }, [collections]);

  // Sign-based color rule: positive = red (short), negative = green (more), zero = balanced green
  const getVarianceColor = (variance) => {
    if (variance === 0) return '#10B981';
    return variance > 0 ? '#EF4444' : '#10B981';
  };

  const renderItem = ({ item, index }) => {
    const statusConfig = getStatusConfig(item.status);
    const StatusIcon = statusConfig.Icon;
    // Use enriched variance values (Picklist-style)
    const dayVariance  = item._variance   ?? 0;
    const runningTotal = item._cumulative ?? 0;
    const expected     = computeExpected(item);
    const collected    = computeCollected(item);
    
    return (
      <Animated.View 
        style={[
          styles.cardWrapper,
          { 
            opacity: fadeAnim,
            transform: [{ 
              translateY: fadeAnim.interpolate({
                inputRange: [0, 1],
                outputRange: [30, 0]
              })
            }]
          }
        ]}
      >
        <TouchableOpacity
          style={styles.collectionCard}
          onPress={() => navigation.navigate('CollectionDetails', { collectionId: item._id })}
          activeOpacity={0.8}
        >
          {/* Date Header with Status */}
          <View style={styles.cardHeader}>
            <View style={styles.dateContainer}>
              <Text style={styles.dateDay}>
                {new Date(item.collectionDate).getDate()}
              </Text>
              <View>
                <Text style={styles.dateMonth}>
                  {new Date(item.collectionDate).toLocaleDateString('en-IN', { month: 'short' })}
                </Text>
                <Text style={styles.dateYear}>
                  {new Date(item.collectionDate).getFullYear()}
                </Text>
              </View>
            </View>
            <View style={[styles.statusBadge, { backgroundColor: statusConfig.bg }]}>
              <StatusIcon size={14} color={statusConfig.color} strokeWidth={1.5} />
              <Text style={[styles.statusText, { color: statusConfig.color }]}>{item.status}</Text>
            </View>
          </View>

          {/* Amount Grid */}
          <View style={styles.amountGrid}>
            <View style={styles.amountItem}>
              <Text style={styles.amountLabel}>Expected</Text>
              <Text style={styles.amountValue}>₹{expected.toLocaleString()}</Text>
            </View>
            <View style={styles.amountItem}>
              <Text style={styles.amountLabel}>Collected</Text>
              <Text style={[styles.amountValue, { color: '#10B981' }]}>
                ₹{collected.toLocaleString()}
              </Text>
            </View>
          </View>

          {/* Variance Section — Picklist formula: Expected - (Cash+Cheque+Credit+BillCancel+Expense) */}
          <View style={styles.varianceSection}>
            <View style={styles.varianceItem}>
              <Text style={styles.varianceLabel}>Day Variance</Text>
              <View style={styles.varianceValueRow}>
                <Text style={[styles.varianceValue, { color: getVarianceColor(dayVariance) }]}>
                  ₹{Math.abs(dayVariance).toLocaleString()}
                </Text>
              </View>
            </View>
            <View style={styles.varianceDivider} />
            <View style={styles.varianceItem}>
              <Text style={styles.varianceLabel}>Running Total</Text>
              <Text style={[styles.varianceValue, styles.runningTotal, { color: getVarianceColor(runningTotal) }]}>
                ₹{Math.abs(runningTotal).toLocaleString()}
              </Text>
            </View>
          </View>

          {/* Bottle Collection: Day-Wise & Cumulative */}
          {item.rgbCalculation && item.segregationStatus !== 'Pending' && (
            <View style={styles.bottleSection}>
              {(() => {
                const rgbDay = item._rgbDay ?? 0;
                const rgbCumulative = item._rgbCumulative ?? 0;

                return (
                  <>
              <View style={styles.bottleSectionHeader}>
                <Wine size={13} color="#6B7280" strokeWidth={1.75} />
                <Text style={styles.bottleSectionTitle}>Bottle Collection</Text>
              </View>
              <View style={styles.bottleRow}>
                <View style={[
                  styles.bottleBox,
                  { backgroundColor: rgbDay > 0 ? '#FEF2F2' : rgbDay < 0 ? '#F0FDF4' : '#EFF6FF' }
                ]}>
                  <Text style={styles.bottleBoxLabel}>Day-Wise</Text>
                  <Text style={[styles.bottleBoxValue, { color: rgbDay > 0 ? '#DC2626' : rgbDay < 0 ? '#16A34A' : '#2563EB' }]}>
                    {Math.abs(rgbDay)}
                  </Text>
                  <Text style={styles.bottleBoxNote}>
                    {rgbDay > 0 ? 'Short' : rgbDay < 0 ? 'More' : 'Balanced'}
                  </Text>
                </View>
                <View style={[
                  styles.bottleBox,
                  { backgroundColor: rgbCumulative > 0 ? '#FEF2F2' : '#F0FDF4' }
                ]}>
                  <Text style={styles.bottleBoxLabel}>Cumulative</Text>
                  <Text style={[styles.bottleBoxValue, { color: rgbCumulative > 0 ? '#DC2626' : '#16A34A' }]}>
                    {Math.abs(rgbCumulative)}
                  </Text>
                  <Text style={styles.bottleBoxNote}>
                    {rgbCumulative > 0 ? 'Pending' : rgbCumulative < 0 ? 'Excess' : 'Clear'}
                  </Text>
                </View>
              </View>
                  </>
                );
              })()}
            </View>
          )}

          {/* Verified Badge */}
          {item.verifiedBy && (
            <View style={styles.verifiedBadge}>
              <CheckCircle size={12} color="#059669" strokeWidth={1.5} />
              <Text style={styles.verifiedText}>
                Verified on {new Date(item.verifiedAt).toLocaleDateString('en-IN', { day: '2-digit', month: 'short' })}
              </Text>
            </View>
          )}
          
          {/* Tap Hint */}
          <View style={styles.tapHint}>
            <Text style={styles.tapHintText}>Tap for details</Text>
            <ChevronRight size={14} color="#9CA3AF" strokeWidth={1.5} />
          </View>
        </TouchableOpacity>
      </Animated.View>
    );
  };

  // Calculate summary stats (using enriched collections with Picklist-style values)
  const summaryStats = {
    total: enrichedCollections.length,
    verified: enrichedCollections.filter(c => c.status === 'Verified' || c.status === 'Reconciled').length,
    totalCollected: enrichedCollections.reduce((sum, c) => sum + computeCollected(c), 0),
  };

  if (loading) {
    return (
      <View style={styles.loadingContainer}>
        <ActivityIndicator size="large" color="#000000" />
        <Text style={styles.loadingText}>Loading history...</Text>
      </View>
    );
  }

  return (
    <SafeAreaView style={styles.container} edges={['bottom']}>
      {/* Summary Header */}}
      <Animated.View style={[
        styles.summaryHeader,
        { 
          opacity: headerAnim,
          transform: [{ scale: headerAnim }]
        }
      ]}>
        <View style={styles.summaryGradient}>
          <View style={styles.summaryRow}>
            <View style={styles.summaryItem}>
              <Text style={styles.summaryValue}>{summaryStats.total}</Text>
              <Text style={styles.summaryLabel}>Total</Text>
            </View>
            <View style={styles.summaryDivider} />
            <View style={styles.summaryItem}>
              <Text style={styles.summaryValue}>{summaryStats.verified}</Text>
              <Text style={styles.summaryLabel}>Verified</Text>
            </View>
            <View style={styles.summaryDivider} />
            <View style={styles.summaryItem}>
              <Text style={styles.summaryValue}>₹{(summaryStats.totalCollected / 1000).toFixed(0)}K</Text>
              <Text style={styles.summaryLabel}>Collected</Text>
            </View>
          </View>
        </View>
      </Animated.View>

      <FlatList
        data={enrichedCollections}
        renderItem={renderItem}
        keyExtractor={(item) => item._id}
        contentContainerStyle={styles.listContent}
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl 
            refreshing={refreshing} 
            onRefresh={onRefresh} 
            colors={['#000000']}
            tintColor="#000000"
          />
        }
        ListEmptyComponent={
          <View style={styles.emptyContainer}>
            <Package size={48} color="#D1D5DB" strokeWidth={1} />
            <Text style={styles.emptyTitle}>No Collections Yet</Text>
            <Text style={styles.emptySubtitle}>Your submitted cash collections will appear here</Text>
          </View>
        }
      />
    </SafeAreaView>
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
    backgroundColor: '#FFFFFF',
  },
  loadingText: {
    marginTop: 16,
    color: '#6B7280',
    fontSize: 14,
    fontWeight: '500',
  },
  // Summary Header
  summaryHeader: {
    marginBottom: 12,
  },
  summaryGradient: {
    paddingVertical: 20,
    paddingHorizontal: 20,
    backgroundColor: '#000000',
    borderBottomLeftRadius: 20,
    borderBottomRightRadius: 20,
  },
  summaryRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  summaryItem: {
    flex: 1,
    alignItems: 'center',
  },
  summaryValue: {
    color: '#FFFFFF',
    fontSize: 20,
    fontWeight: '700',
  },
  summaryLabel: {
    color: 'rgba(255, 255, 255, 0.6)',
    fontSize: 10,
    marginTop: 4,
    textTransform: 'uppercase',
    letterSpacing: 0.5,
    fontWeight: '600',
  },
  summaryDivider: {
    width: 1,
    height: 32,
    backgroundColor: 'rgba(255, 255, 255, 0.15)',
  },
  // List
  listContent: {
    paddingHorizontal: 16,
    paddingBottom: 24,
    paddingTop: 4,
  },
  // Card
  cardWrapper: {
    marginBottom: 12,
  },
  collectionCard: {
    backgroundColor: '#FFFFFF',
    padding: 18,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#E5E7EB',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.04,
    shadowRadius: 8,
    elevation: 2,
  },
  cardHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 16,
    paddingBottom: 14,
    borderBottomWidth: 1,
    borderBottomColor: '#F3F4F6',
  },
  dateContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  dateDay: {
    fontSize: 28,
    fontWeight: '700',
    color: '#000000',
  },
  dateMonth: {
    fontSize: 13,
    fontWeight: '600',
    color: '#374151',
  },
  dateYear: {
    fontSize: 11,
    color: '#9CA3AF',
    fontWeight: '500',
  },
  statusBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 8,
    gap: 6,
  },
  statusText: {
    fontSize: 11,
    fontWeight: '600',
    textTransform: 'uppercase',
    letterSpacing: 0.3,
  },
  // Amount Grid
  amountGrid: {
    flexDirection: 'row',
    gap: 10,
    marginBottom: 12,
  },
  amountItem: {
    flex: 1,
    backgroundColor: '#F9FAFB',
    padding: 14,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#E5E7EB',
  },
  amountLabel: {
    fontSize: 10,
    color: '#6B7280',
    marginBottom: 6,
    textTransform: 'uppercase',
    letterSpacing: 0.5,
    fontWeight: '600',
  },
  amountValue: {
    fontSize: 17,
    fontWeight: '700',
    color: '#000000',
  },
  // Variance Section
  varianceSection: {
    flexDirection: 'row',
    backgroundColor: '#F9FAFB',
    padding: 14,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#E5E7EB',
  },
  varianceItem: {
    flex: 1,
    alignItems: 'center',
  },
  varianceDivider: {
    width: 1,
    backgroundColor: '#E5E7EB',
    marginHorizontal: 8,
  },
  varianceLabel: {
    fontSize: 10,
    color: '#6B7280',
    marginBottom: 6,
    textTransform: 'uppercase',
    letterSpacing: 0.5,
    fontWeight: '600',
  },
  varianceValueRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  varianceValue: {
    fontSize: 15,
    fontWeight: '700',
  },
  runningTotal: {
    fontSize: 17,
    fontWeight: '700',
  },
  // Verified Badge
  verifiedBadge: {
    marginTop: 14,
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: '#F3F4F6',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  verifiedText: {
    fontSize: 12,
    color: '#059669',
    fontWeight: '500',
  },
  // Tap Hint
  tapHint: {
    marginTop: 14,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
  },
  tapHintText: {
    fontSize: 12,
    color: '#9CA3AF',
    fontWeight: '500',
  },
  // Bottle Collection Section
  bottleSection: {
    marginTop: 10,
    borderTopWidth: 1,
    borderTopColor: '#F3F4F6',
    paddingTop: 10,
  },
  bottleSectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    marginBottom: 8,
  },
  bottleSectionTitle: {
    fontSize: 10,
    color: '#6B7280',
    textTransform: 'uppercase',
    letterSpacing: 0.5,
    fontWeight: '600',
  },
  bottleRow: {
    flexDirection: 'row',
    gap: 10,
  },
  bottleBox: {
    flex: 1,
    borderRadius: 10,
    padding: 10,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#E5E7EB',
  },
  bottleBoxLabel: {
    fontSize: 10,
    color: '#6B7280',
    textTransform: 'uppercase',
    letterSpacing: 0.5,
    fontWeight: '600',
    marginBottom: 4,
  },
  bottleBoxValue: {
    fontSize: 18,
    fontWeight: '700',
  },
  bottleBoxNote: {
    fontSize: 10,
    color: '#9CA3AF',
    marginTop: 2,
    fontWeight: '500',
  },
  // Empty State
  emptyContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    paddingTop: 80,
    paddingHorizontal: 24,
  },
  emptyTitle: {
    fontSize: 18,
    fontWeight: '600',
    color: '#374151',
    marginTop: 16,
    marginBottom: 8,
  },
  emptySubtitle: {
    fontSize: 14,
    color: '#6B7280',
    textAlign: 'center',
  },
});
