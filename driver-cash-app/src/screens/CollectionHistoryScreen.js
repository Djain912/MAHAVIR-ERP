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
} from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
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
      Submitted: { bg: '#FEF3C7', color: '#92400E', icon: '⏳', gradient: ['#FEF3C7', '#FDE68A'] },
      Verified: { bg: '#DBEAFE', color: '#1E40AF', icon: '✓', gradient: ['#DBEAFE', '#93C5FD'] },
      Reconciled: { bg: '#DCFCE7', color: '#166534', icon: '✓✓', gradient: ['#DCFCE7', '#86EFAC'] },
    };
    return configs[status] || configs.Submitted;
  };

  const getVarianceColor = (variance) => {
    if (variance === 0) return '#10B981';
    if (Math.abs(variance) < 100) return '#F59E0B';
    return '#EF4444';
  };

  const renderItem = ({ item, index }) => {
    const statusConfig = getStatusConfig(item.status);
    const animDelay = index * 50;
    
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
              <Text style={[styles.statusIcon]}>{statusConfig.icon}</Text>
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
              <Text style={[styles.varianceValue, { color: getVarianceColor(item.variance || 0) }]}>
                {(item.variance || 0) >= 0 ? '+' : ''}₹{(item.variance || 0).toLocaleString()}
              </Text>
            </View>
            <View style={styles.varianceDivider} />
            <View style={styles.varianceItem}>
              <Text style={styles.varianceLabel}>Running Total</Text>
              <Text style={[styles.varianceValue, styles.runningTotal, { color: getVarianceColor(item.cumulativeVariance || 0) }]}>
                {(item.cumulativeVariance || 0) >= 0 ? '+' : ''}₹{Math.abs(item.cumulativeVariance || 0).toLocaleString()}
              </Text>
            </View>
          </View>

          {/* Verified Badge */}
          {item.verifiedBy && (
            <View style={styles.verifiedBadge}>
              <Text style={styles.verifiedText}>
                ✓ Verified on {new Date(item.verifiedAt).toLocaleDateString('en-IN', { day: '2-digit', month: 'short' })}
              </Text>
            </View>
          )}
          
          {/* Tap Hint */}
          <View style={styles.tapHint}>
            <Text style={styles.tapHintText}>👆 Tap for details</Text>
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
        <LinearGradient
          colors={['#f8fafc', '#e2e8f0']}
          style={StyleSheet.absoluteFill}
        />
        <ActivityIndicator size="large" color="#e94560" />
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
        <LinearGradient
          colors={['#1a1a2e', '#16213e']}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
          style={styles.summaryGradient}
        >
          <View style={styles.summaryRow}>
            <View style={styles.summaryItem}>
              <Text style={styles.summaryValue}>{summaryStats.total}</Text>
              <Text style={styles.summaryLabel}>Total</Text>
            </View>
            <View style={styles.summaryDivider} />
            <View style={styles.summaryItem}>
              <Text style={[styles.summaryValue, { color: '#10B981' }]}>{summaryStats.verified}</Text>
              <Text style={styles.summaryLabel}>Verified</Text>
            </View>
            <View style={styles.summaryDivider} />
            <View style={styles.summaryItem}>
              <Text style={styles.summaryValue}>₹{(summaryStats.totalCollected / 1000).toFixed(0)}K</Text>
              <Text style={styles.summaryLabel}>Collected</Text>
            </View>
          </View>
        </LinearGradient>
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
            colors={['#e94560']}
            tintColor="#e94560"
          />
        }
        ListEmptyComponent={
          <View style={styles.emptyContainer}>
            <Text style={styles.emptyIcon}>📭</Text>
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
    backgroundColor: '#f8fafc',
  },
  loadingContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  loadingText: {
    marginTop: 16,
    color: '#64748b',
    fontSize: 14,
  },
  // Summary Header
  summaryHeader: {
    marginBottom: 8,
  },
  summaryGradient: {
    paddingVertical: 16,
    paddingHorizontal: 20,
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
    fontWeight: '800',
  },
  summaryLabel: {
    color: 'rgba(255, 255, 255, 0.7)',
    fontSize: 11,
    marginTop: 2,
  },
  summaryDivider: {
    width: 1,
    height: 30,
    backgroundColor: 'rgba(255, 255, 255, 0.2)',
  },
  // List
  listContent: {
    paddingHorizontal: 16,
    paddingBottom: 20,
  },
  // Card
  cardWrapper: {
    marginBottom: 12,
  },
  collectionCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 20,
    padding: 16,
    elevation: 4,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.08,
    shadowRadius: 8,
  },
  cardHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 16,
    paddingBottom: 12,
    borderBottomWidth: 1,
    borderBottomColor: '#f1f5f9',
  },
  dateContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  dateDay: {
    fontSize: 28,
    fontWeight: '800',
    color: '#1e293b',
  },
  dateMonth: {
    fontSize: 13,
    fontWeight: '600',
    color: '#64748b',
  },
  dateYear: {
    fontSize: 11,
    color: '#94a3b8',
  },
  statusBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 20,
    gap: 4,
  },
  statusIcon: {
    fontSize: 12,
  },
  statusText: {
    fontSize: 12,
    fontWeight: '600',
  },
  // Amount Grid
  amountGrid: {
    flexDirection: 'row',
    gap: 12,
    marginBottom: 12,
  },
  amountItem: {
    flex: 1,
    backgroundColor: '#f8fafc',
    padding: 12,
    borderRadius: 12,
  },
  amountLabel: {
    fontSize: 11,
    color: '#64748b',
    marginBottom: 4,
  },
  amountValue: {
    fontSize: 18,
    fontWeight: '700',
    color: '#1e293b',
  },
  // Variance Section
  varianceSection: {
    flexDirection: 'row',
    backgroundColor: '#f1f5f9',
    borderRadius: 12,
    padding: 12,
  },
  varianceItem: {
    flex: 1,
    alignItems: 'center',
  },
  varianceDivider: {
    width: 1,
    backgroundColor: '#e2e8f0',
    marginHorizontal: 8,
  },
  varianceLabel: {
    fontSize: 10,
    color: '#64748b',
    marginBottom: 4,
  },
  varianceValue: {
    fontSize: 14,
    fontWeight: '700',
  },
  runningTotal: {
    fontSize: 16,
    fontWeight: '800',
  },
  // Verified Badge
  verifiedBadge: {
    marginTop: 12,
    paddingTop: 10,
    borderTopWidth: 1,
    borderTopColor: '#f1f5f9',
    alignItems: 'center',
  },
  verifiedText: {
    fontSize: 12,
    color: '#10b981',
    fontWeight: '500',
  },
  // Tap Hint
  tapHint: {
    marginTop: 12,
    alignItems: 'center',
  },
  tapHintText: {
    fontSize: 11,
    color: '#94a3b8',
  },
  // Empty State
  emptyContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    paddingTop: 80,
  },
  emptyIcon: {
    fontSize: 64,
    marginBottom: 16,
  },
  emptyTitle: {
    fontSize: 20,
    fontWeight: '700',
    color: '#1e293b',
    marginBottom: 8,
  },
  emptySubtitle: {
    fontSize: 14,
    color: '#64748b',
    textAlign: 'center',
  },
});
