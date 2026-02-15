import React, { useState, useEffect, useRef } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  ActivityIndicator,
  Animated,
  StatusBar,
  Platform,
} from 'react-native';
import { Wine, CheckCircle, FileText, User, Clock } from 'lucide-react-native';
import { getCollectionById } from '../services/cashCollectionService';

export default function CollectionDetailsScreen({ route }) {
  const { collectionId } = route.params;
  const [collection, setCollection] = useState(null);
  const [loading, setLoading] = useState(true);
  
  // Animation
  const fadeAnim = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    loadDetails();
    
    // Start animation
    Animated.timing(fadeAnim, {
      toValue: 1,
      duration: 400,
      useNativeDriver: true,
    }).start();
  }, []);

  const loadDetails = async () => {
    try {
      const response = await getCollectionById(collectionId);
      setCollection(response.data);
    } catch (error) {
      console.error('Error loading collection details:', error);
    } finally {
      setLoading(false);
    }
  };

  const getStatusBadge = (status) => {
    const styles = {
      Submitted: { bg: '#FEF3C7', color: '#92400E' },
      Verified: { bg: '#DBEAFE', color: '#1E40AF' },
      Reconciled: { bg: '#DCFCE7', color: '#166534' },
    };

    const style = styles[status] || styles.Submitted;

    return (
      <View style={[badgeStyles.badge, { backgroundColor: style.bg }]}>
        <Text style={[badgeStyles.text, { color: style.color }]}>{status}</Text>
      </View>
    );
  };

  const getVarianceColor = (variance) => {
    if (variance === 0) return '#16A34A';
    if (Math.abs(variance) < 100) return '#F59E0B';
    return variance > 0 ? '#DC2626' : '#16A34A'; // positive (short) = red, negative (more) = green
  };

  if (loading) {
    return (
      <View style={styles.loadingContainer}>
        <ActivityIndicator size="large" color="#000000" />
      </View>
    );
  }

  if (!collection) {
    return (
      <View style={styles.loadingContainer}>
        <Text>Collection not found</Text>
      </View>
    );
  }

  return (
    <Animated.ScrollView style={[styles.container, { opacity: fadeAnim }]}>
      {/* Header */}
      <View style={styles.card}>
        <View style={styles.headerRow}>
          <View>
            <Text style={styles.dateText}>
              {new Date(collection.collectionDate).toLocaleDateString('en-IN', {
                weekday: 'long',
                day: 'numeric',
                month: 'long',
                year: 'numeric',
              })}
            </Text>
            <Text style={styles.timeText}>
              Submitted at {new Date(collection.createdAt).toLocaleTimeString('en-IN')}
            </Text>
          </View>
          {getStatusBadge(collection.status)}
        </View>
      </View>

      {/* Summary */}
      <View style={styles.card}>
        <Text style={styles.cardTitle}>Summary</Text>
        <View style={styles.summaryBox}>
          <View style={styles.summaryRow}>
            <Text style={styles.summaryLabel}>Expected Cash:</Text>
            <Text style={styles.summaryValue}>
              ₹{collection.expectedCash?.toLocaleString() || '0'}
            </Text>
          </View>
          <View style={styles.summaryRow}>
            <Text style={styles.summaryLabel}>Cash Collected:</Text>
            <Text style={[styles.summaryValue, { color: '#16A34A' }]}>
              ₹{collection.totalCashCollected?.toLocaleString() || '0'}
            </Text>
          </View>
          <View style={[styles.summaryRow, styles.varianceRow]}>
            <Text style={styles.varianceLabel}>Day Variance:</Text>
            <Text style={[styles.varianceValue, { color: getVarianceColor(collection.variance || 0) }]}>
              {collection.variance > 0 ? '-' : collection.variance < 0 ? '+' : ''}₹{Math.abs(collection.variance || 0).toLocaleString()}
            </Text>
          </View>
          <View style={[styles.summaryRow, styles.varianceRow]}>
            <Text style={styles.varianceLabel}>Running Total:</Text>
            <Text style={[styles.varianceValue, { color: getVarianceColor(collection.cumulativeVariance || 0) }]}>
              {(collection.cumulativeVariance || 0) > 0 ? '-' : (collection.cumulativeVariance || 0) < 0 ? '+' : ''}₹{Math.abs(collection.cumulativeVariance || 0).toLocaleString()}
            </Text>
          </View>
        </View>
      </View>

      {/* Cash Denominations */}
      {collection.denominations && collection.denominations.length > 0 && (
        <View style={styles.card}>
          <Text style={styles.cardTitle}>Cash Denominations</Text>
          {collection.denominations
            .filter(d => d.noteCount > 0)
            .sort((a, b) => b.noteValue - a.noteValue)
            .map((denom, index) => (
              <View key={index} style={styles.denominationRow}>
                <Text style={styles.denominationLabel}>₹{denom.noteValue}</Text>
                <Text style={styles.denominationCount}>× {denom.noteCount}</Text>
                <Text style={styles.denominationTotal}>
                  ₹{denom.totalValue.toLocaleString()}
                </Text>
              </View>
            ))}
          
          {/* Coins Section */}
          {collection.coins > 0 && (
            <View style={styles.coinsRow}>
              <Text style={styles.coinsLabel}>Coins (₹1 + ₹2 + ₹5):</Text>
              <Text style={styles.coinsValue}>
                ₹{collection.coins.toLocaleString()}
              </Text>
            </View>
          )}
          
          <View style={styles.totalRow}>
            <Text style={styles.totalLabel}>Total:</Text>
            <Text style={styles.totalValue}>
              ₹{collection.totalCashCollected?.toLocaleString() || '0'}
            </Text>
          </View>
        </View>
      )}

      {/* Other Payment Methods */}
      {(collection.totalChequeReceived > 0 || 
        collection.totalOnlineReceived > 0 || 
        collection.totalCreditGiven > 0) && (
        <View style={styles.card}>
          <Text style={styles.cardTitle}>Other Payments</Text>
          
          {collection.totalChequeReceived > 0 && (
            <View style={styles.paymentRow}>
              <Text style={styles.paymentLabel}>Cheque Received:</Text>
              <Text style={styles.paymentValue}>
                ₹{collection.totalChequeReceived.toLocaleString()}
              </Text>
            </View>
          )}

          {collection.totalOnlineReceived > 0 && (
            <View style={styles.paymentRow}>
              <Text style={styles.paymentLabel}>Online Payment:</Text>
              <Text style={styles.paymentValue}>
                ₹{collection.totalOnlineReceived.toLocaleString()}
              </Text>
            </View>
          )}

          {collection.totalCreditGiven > 0 && (
            <View style={styles.paymentRow}>
              <Text style={styles.paymentLabel}>Credit Given:</Text>
              <Text style={styles.paymentValue}>
                ₹{collection.totalCreditGiven.toLocaleString()}
              </Text>
            </View>
          )}

          <View style={[styles.paymentRow, styles.totalPaymentRow]}>
            <Text style={styles.totalPaymentLabel}>Total Received:</Text>
            <Text style={styles.totalPaymentValue}>
              ₹{(
                (collection.totalCashCollected || 0) + 
                (collection.totalChequeReceived || 0) + 
                (collection.totalOnlineReceived || 0)
              ).toLocaleString()}
            </Text>
          </View>
        </View>
      )}

      {/* Notes */}
      {collection.notes && (
        <View style={styles.card}>
          <Text style={styles.cardTitle}>Notes</Text>
          <Text style={styles.notesText}>{collection.notes}</Text>
        </View>
      )}

      {/* RGB Calculation - Show after admin settles */}
      {collection.rgbCalculation && collection.segregationStatus !== 'Pending' && (
        <View style={styles.card}>
          <View style={styles.cardTitleRow}>
            <Wine size={18} color="#374151" strokeWidth={1.75} />
            <Text style={styles.cardTitle}>RGB Bottle Calculation</Text>
          </View>
          
          {/* Main Metrics */}
          <View style={styles.rgbGrid}>
            <View style={styles.rgbStat}>
              <Text style={styles.rgbLabel}>RGB Load</Text>
              <Text style={styles.rgbValue}>{collection.rgbCalculation.totalRGBLoaded || 0}</Text>
            </View>
            <View style={styles.rgbStat}>
              <Text style={styles.rgbLabel}>Sell Qty</Text>
              <Text style={styles.rgbValue}>{collection.rgbCalculation.sellQty || 0}</Text>
            </View>
            <View style={styles.rgbStat}>
              <Text style={styles.rgbLabel}>Actual Return</Text>
              <Text style={styles.rgbValue}>{collection.rgbCalculation.actualReturn || 0}</Text>
            </View>
            <View style={styles.rgbStat}>
              <Text style={styles.rgbLabel}>Empty Field</Text>
              <Text style={styles.rgbValue}>{collection.rgbCalculation.emptyField || 0}</Text>
            </View>
          </View>
          
          {/* Day-Wise and Cumulative Cards */}
          <View style={styles.rgbResultRow}>
            <View style={[
              styles.rgbResultCard, 
              { backgroundColor: (collection.rgbCalculation.dayWiseShort || 0) > 0 ? '#FEF2F2' : '#EFF6FF' }
            ]}>
              <Text style={styles.rgbResultLabel}>Day-Wise</Text>
              <Text style={[
                styles.rgbResultValue, 
                { color: (collection.rgbCalculation.dayWiseShort || 0) > 0 ? '#DC2626' : '#2563EB' }
              ]}>
                {(collection.rgbCalculation.dayWiseShort || 0) > 0 ? '-' : (collection.rgbCalculation.dayWiseShort || 0) < 0 ? '+' : ''}{Math.abs(collection.rgbCalculation.dayWiseShort || 0)}
              </Text>
              <Text style={styles.rgbResultNote}>
                {(collection.rgbCalculation.dayWiseShort || 0) > 0 ? 'Short' : (collection.rgbCalculation.dayWiseShort || 0) < 0 ? 'More' : 'Balanced'}
              </Text>
            </View>
            <View style={[
              styles.rgbResultCard, 
              { backgroundColor: (collection.rgbCalculation.cumulativeShort || 0) > 0 ? '#FEF2F2' : '#F0FDF4' }
            ]}>
              <Text style={styles.rgbResultLabel}>Cumulative</Text>
              <Text style={[
                styles.rgbResultValue, 
                { color: (collection.rgbCalculation.cumulativeShort || 0) > 0 ? '#DC2626' : '#16A34A' }
              ]}>
                {(collection.rgbCalculation.cumulativeShort || 0) > 0 ? '+' : ''}{collection.rgbCalculation.cumulativeShort || 0}
              </Text>
              <Text style={styles.rgbResultNote}>
                {(collection.rgbCalculation.cumulativeShort || 0) > 0 ? 'Pending Recovery' : (collection.rgbCalculation.cumulativeShort || 0) < 0 ? 'Excess' : 'Clear'}
              </Text>
            </View>
          </View>
          
          {/* Formula Display */}
          <View style={styles.rgbFormula}>
            <Text style={styles.rgbFormulaText}>
              Empty = {collection.rgbCalculation.totalRGBLoaded || 0} - {collection.rgbCalculation.sellQty || 0} = {collection.rgbCalculation.emptyField || 0}
            </Text>
            <Text style={styles.rgbFormulaText}>
              Day Short = {collection.rgbCalculation.totalRGBLoaded || 0} - ({collection.rgbCalculation.actualReturn || 0} + {collection.rgbCalculation.emptyField || 0}) = {collection.rgbCalculation.dayWiseShort || 0}
            </Text>
          </View>
        </View>
      )}

      {/* Verification Info */}
      {collection.verifiedBy && (
        <View style={styles.card}>
          <View style={styles.cardTitleRow}>
            <CheckCircle size={18} color="#059669" strokeWidth={1.75} />
            <Text style={styles.cardTitle}>Verification Details</Text>
          </View>
          <View style={styles.infoRow}>
            <Text style={styles.infoLabel}>Verified By:</Text>
            <Text style={styles.infoValue}>{collection.verifiedBy.name}</Text>
          </View>
          <View style={styles.infoRow}>
            <Text style={styles.infoLabel}>Verified At:</Text>
            <Text style={styles.infoValue}>
              {new Date(collection.verifiedAt).toLocaleString('en-IN')}
            </Text>
          </View>
        </View>
      )}

      <View style={{ height: 30 }} />
    </Animated.ScrollView>
  );
}

const badgeStyles = StyleSheet.create({
  badge: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderWidth: 1,
    borderColor: '#000000',
  },
  text: {
    fontSize: 12,
    fontWeight: '600',
    color: '#000000',
  },
});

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
  card: {
    backgroundColor: '#FFFFFF',
    marginHorizontal: 16,
    marginTop: 14,
    padding: 18,
    borderWidth: 1,
    borderColor: '#E5E7EB',
    borderRadius: 16,
  },
  cardTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginBottom: 14,
  },
  cardTitle: {
    fontSize: 15,
    fontWeight: '700',
    color: '#374151',
    marginBottom: 14,
  },
  headerRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
  },
  dateText: {
    fontSize: 18,
    fontWeight: '700',
    color: '#000000',
  },
  timeText: {
    fontSize: 13,
    color: '#6B7280',
    marginTop: 4,
    fontWeight: '500',
  },
  summaryBox: {
    backgroundColor: '#F9FAFB',
    padding: 18,
    borderWidth: 1,
    borderColor: '#E5E7EB',
    borderRadius: 12,
  },
  summaryRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: 12,
  },
  summaryLabel: {
    fontSize: 13,
    color: '#6B7280',
    fontWeight: '500',
  },
  summaryValue: {
    fontSize: 15,
    fontWeight: '700',
    color: '#000000',
  },
  varianceRow: {
    backgroundColor: '#FFFFFF',
    padding: 14,
    marginTop: 10,
    borderWidth: 1,
    borderColor: '#000000',
  },
  varianceLabel: {
    fontSize: 14,
    fontWeight: '700',
    color: '#000000',
  },
  varianceValue: {
    fontSize: 18,
    fontWeight: '700',
    color: '#000000',
  },
  denominationRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: '#E0E0E0',
  },
  denominationLabel: {
    flex: 1,
    fontSize: 15,
    fontWeight: '700',
    color: '#000000',
  },
  denominationCount: {
    fontSize: 13,
    color: '#666666',
    marginRight: 16,
    backgroundColor: '#F5F5F5',
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
  denominationTotal: {
    fontSize: 15,
    fontWeight: '700',
    color: '#000000',
    minWidth: 100,
    textAlign: 'right',
  },
  coinsRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: 14,
    padding: 14,
    backgroundColor: '#F5F5F5',
    borderWidth: 1,
    borderColor: '#000000',
  },
  coinsLabel: {
    fontSize: 14,
    fontWeight: '700',
    color: '#000000',
  },
  coinsValue: {
    fontSize: 16,
    fontWeight: '700',
    color: '#000000',
  },
  totalRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingTop: 14,
    marginTop: 10,
    borderTopWidth: 2,
    borderTopColor: '#000000',
  },
  totalLabel: {
    fontSize: 16,
    fontWeight: '700',
    color: '#000000',
  },
  totalValue: {
    fontSize: 18,
    fontWeight: '700',
    color: '#000000',
  },
  paymentRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingVertical: 10,
  },
  paymentLabel: {
    fontSize: 13,
    color: '#666666',
  },
  paymentValue: {
    fontSize: 15,
    fontWeight: '700',
    color: '#000000',
  },
  totalPaymentRow: {
    borderTopWidth: 2,
    borderTopColor: '#000000',
    paddingTop: 14,
    marginTop: 10,
  },
  totalPaymentLabel: {
    fontSize: 15,
    fontWeight: '700',
    color: '#000000',
  },
  totalPaymentValue: {
    fontSize: 17,
    fontWeight: '700',
    color: '#000000',
  },
  notesText: {
    fontSize: 14,
    color: '#000000',
    lineHeight: 22,
  },
  infoRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: 10,
  },
  infoLabel: {
    fontSize: 13,
    color: '#666666',
  },
  infoValue: {
    fontSize: 13,
    fontWeight: '700',
    color: '#000000',
  },
  // RGB Calculation Styles
  rgbGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
    marginBottom: 14,
  },
  rgbStat: {
    flex: 1,
    minWidth: '45%',
    backgroundColor: '#F5F5F5',
    padding: 12,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#E0E0E0',
  },
  rgbLabel: {
    fontSize: 10,
    color: '#666666',
    marginBottom: 4,
    fontWeight: '600',
    textTransform: 'uppercase',
    letterSpacing: 0.5,
  },
  rgbValue: {
    fontSize: 18,
    fontWeight: '700',
    color: '#000000',
  },
  rgbResultRow: {
    flexDirection: 'row',
    gap: 12,
    marginTop: 10,
  },
  rgbResultCard: {
    flex: 1,
    padding: 16,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#000000',
    backgroundColor: '#F5F5F5',
  },
  rgbResultLabel: {
    fontSize: 11,
    color: '#666666',
    fontWeight: '600',
    textTransform: 'uppercase',
    letterSpacing: 0.5,
  },
  rgbResultValue: {
    fontSize: 24,
    fontWeight: '700',
    marginTop: 6,
    color: '#000000',
  },
  rgbResultNote: {
    fontSize: 11,
    color: '#666666',
    marginTop: 4,
  },
  rgbFormula: {
    marginTop: 14,
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: '#E0E0E0',
  },
  rgbFormulaText: {
    fontSize: 11,
    color: '#999999',
    fontFamily: 'monospace',
    marginBottom: 4,
  },
});