import React, { useState, useEffect, useRef } from 'react';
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
import { Clock, CheckCircle, AlertCircle, ChevronRight, Package, Banknote, TrendingUp, TrendingDown } from '../components/Icons';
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
        const response = await getDriverCollections(userData._id);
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

  const getVarianceColor = (variance) => {
    if (variance === 0) return '#10B981';
    if (Math.abs(variance) < 100) return '#F59E0B';
    return variance > 0 ? '#EF4444' : '#10B981'; // positive (short) = red, negative (more) = green
  };

  const renderItem = ({ item, index }) => {
    const statusConfig = getStatusConfig(item.status);
    const StatusIcon = statusConfig.Icon;
    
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
              <Text style={styles.amountValue}>₹{item.expectedCash?.toLocaleString() || '0'}</Text>
            </View>
            <View style={styles.amountItem}>
              <Text style={styles.amountLabel}>Collected</Text>
              <Text style={[styles.amountValue, { color: '#10B981' }]}>
                ₹{item.totalCashCollected?.toLocaleString() || '0'}
              </Text>
            </View>
          </View>

          {/* Variance Section */}
          <View style={styles.varianceSection}>
            <View style={styles.varianceItem}>
              <Text style={styles.varianceLabel}>Day Variance</Text>
              <View style={styles.varianceValueRow}>
                {(item.variance || 0) > 0 ? (
                  <TrendingDown size={14} color={getVarianceColor(item.variance || 0)} strokeWidth={1.5} />
                ) : (item.variance || 0) < 0 ? (
                  <TrendingUp size={14} color={getVarianceColor(item.variance || 0)} strokeWidth={1.5} />
                ) : null}
                <Text style={[styles.varianceValue, { color: getVarianceColor(item.variance || 0) }]}>
                  {(item.variance || 0) > 0 ? '-' : (item.variance || 0) < 0 ? '+' : ''}₹{Math.abs(item.variance || 0).toLocaleString()}
                </Text>
              </View>
            </View>
            <View style={styles.varianceDivider} />
            <View style={styles.varianceItem}>
              <Text style={styles.varianceLabel}>Running Total</Text>
              <Text style={[styles.varianceValue, styles.runningTotal, { color: getVarianceColor(item.cumulativeVariance || 0) }]}>
                {(item.cumulativeVariance || 0) > 0 ? '-' : (item.cumulativeVariance || 0) < 0 ? '+' : ''}₹{Math.abs(item.cumulativeVariance || 0).toLocaleString()}
              </Text>
            </View>
          </View>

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

  // Calculate summary stats
  const summaryStats = {
    total: collections.length,
    verified: collections.filter(c => c.status === 'Verified' || c.status === 'Reconciled').length,
    totalCollected: collections.reduce((sum, c) => sum + (c.totalCashCollected || 0), 0),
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
    <View style={styles.container}>
      {/* Summary Header */}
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
        data={collections}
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
    </View>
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
