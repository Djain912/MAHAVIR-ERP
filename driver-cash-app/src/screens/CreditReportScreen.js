import React, { useState, useEffect, useRef } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  RefreshControl,
  ActivityIndicator,
  Animated,
} from 'react-native';
import { getStoredUser } from '../services/authService';
import api from '../services/api';

export default function CreditReportScreen({ navigation }) {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [report, setReport] = useState(null);
  const [activeTab, setActiveTab] = useState('pending'); // pending, awaiting, settled
  
  // Animation
  const fadeAnim = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    loadData();
    
    Animated.timing(fadeAnim, {
      toValue: 1,
      duration: 400,
      useNativeDriver: true,
    }).start();
  }, []);

  const loadData = async () => {
    try {
      const userData = await getStoredUser();
      setUser(userData);

      if (userData) {
        const response = await api.get(`/cash-collections/credit-report/${userData._id}`);
        setReport(response.data.data);
      }
    } catch (error) {
      console.error('Error loading credit report:', error);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  const onRefresh = () => {
    setRefreshing(true);
    loadData();
  };

  const formatCurrency = (amount) => {
    return `Rs.${(amount || 0).toLocaleString('en-IN')}`;
  };

  const formatDate = (dateStr) => {
    const date = new Date(dateStr);
    return date.toLocaleDateString('en-IN', {
      weekday: 'short',
      day: '2-digit',
      month: 'short',
    });
  };

  if (loading) {
    return (
      <View style={styles.loadingContainer}>
        <ActivityIndicator size="large" color="#000000" />
        <Text style={styles.loadingText}>Loading Credit Report...</Text>
      </View>
    );
  }

  const summary = report?.summary || {};
  const segregatedCredits = report?.segregatedCredits || [];
  const pendingBifurcation = report?.pendingBifurcation || [];
  const settledCredits = report?.settledCredits || [];
  const dayWise = report?.dayWise || [];

  // Render a single credit item card
  const renderCreditItem = (item, index) => (
    <View key={item.id || index} style={styles.creditCard}>
      {/* Header with status badge */}
      <View style={styles.creditHeader}>
        <View style={[
          styles.sourceBadge, 
          { backgroundColor: item.isSegregated ? '#16A34A' : '#F59E0B' }
        ]}>
          <Text style={styles.sourceBadgeText}>
            {item.isSegregated ? 'OK' : 'PB'}
          </Text>
        </View>
        <View style={styles.creditHeaderInfo}>
          <Text style={styles.sourceType}>
            {item.isSegregated ? 'Assigned Credit' : item.sourceType}
          </Text>
          <Text style={styles.creditDate}>{formatDate(item.date)} - Load: {item.loadNumber}</Text>
        </View>
        <View style={styles.creditAmount}>
          <Text style={styles.creditAmountValue}>{formatCurrency(item.pendingAmount || item.creditAmount)}</Text>
          <Text style={[styles.creditStatus, item.isSettled && styles.settledStatus]}>
            {item.status}
          </Text>
        </View>
      </View>

      {/* Customer Details - Only show if segregated by admin */}
      {item.isSegregated ? (
        <View style={styles.customerSection}>
          <Text style={styles.customerLabel}>Collect From:</Text>
          <Text style={styles.customerName}>{item.customerName}</Text>
          {item.customerPhone ? (
            <Text style={styles.customerPhone}>Phone: {item.customerPhone}</Text>
          ) : null}
          {item.customerType && (
            <Text style={styles.customerType}>{item.customerType}</Text>
          )}
        </View>
      ) : (
        <View style={[styles.customerSection, styles.pendingSection]}>
          <Text style={styles.pendingLabel}>Awaiting Admin Bifurcation</Text>
          <Text style={styles.pendingText}>
            Admin needs to assign this credit to specific customers
          </Text>
        </View>
      )}

      {/* Amount Breakdown */}
      <View style={styles.amountSection}>
        <View style={styles.amountRow}>
          <Text style={styles.amountLabel}>Credit Amount:</Text>
          <Text style={[styles.amountValue, styles.negative]}>{formatCurrency(item.creditAmount)}</Text>
        </View>
        {item.receivedAmount > 0 && (
          <View style={styles.amountRow}>
            <Text style={styles.amountLabel}>Already Received:</Text>
            <Text style={[styles.amountValue, styles.positive]}>{formatCurrency(item.receivedAmount)}</Text>
          </View>
        )}
        <View style={[styles.amountRow, styles.creditRow]}>
          <Text style={styles.amountLabel}>Pending to Collect:</Text>
          <Text style={[styles.amountValue, styles.negative, styles.bold]}>
            {formatCurrency(item.pendingAmount || item.creditAmount)}
          </Text>
        </View>
        {item.remarks ? (
          <Text style={styles.remarks}>Note: {item.remarks}</Text>
        ) : null}
      </View>
    </View>
  );

  return (
    <Animated.ScrollView
      style={[styles.container, { opacity: fadeAnim }]}
      refreshControl={
        <RefreshControl refreshing={refreshing} onRefresh={onRefresh} colors={['#000000']} />
      }
    >
      {/* Summary Cards */}
      <View style={styles.summarySection}>
        <Text style={styles.sectionTitle}>Credit Summary</Text>
        
        {/* Today's Stats */}
        <View style={styles.todayCard}>
          <Text style={styles.todayTitle}>Today</Text>
          <View style={styles.todayRow}>
            <View style={styles.todayStat}>
              <Text style={styles.todayValue}>{formatCurrency(summary.today?.creditsGiven || 0)}</Text>
              <Text style={styles.todayLabel}>Credits Given</Text>
            </View>
            <View style={styles.todayStat}>
              <Text style={[styles.todayValue, styles.positive]}>
                {formatCurrency(summary.today?.creditsReceived || 0)}
              </Text>
              <Text style={styles.todayLabel}>Received</Text>
            </View>
            <View style={styles.todayStat}>
              <Text style={styles.todayValue}>{summary.today?.itemCount || 0}</Text>
              <Text style={styles.todayLabel}>Items</Text>
            </View>
          </View>
        </View>

        {/* Overall Stats */}
        <View style={styles.statsGrid}>
          <View style={[styles.statCard, styles.alertStat]}>
            <Text style={[styles.statValue, styles.negative]}>
              {formatCurrency(summary.netPending || 0)}
            </Text>
            <Text style={styles.statLabel}>Net Pending</Text>
            <Text style={styles.statNote}>To collect from customers</Text>
          </View>
          
          <View style={styles.statCard}>
            <Text style={[styles.statValue, summary.cumulativeVariance < 0 ? styles.positive : styles.negative]}>
              {formatCurrency(Math.abs(summary.cumulativeVariance || 0))}
            </Text>
            <Text style={styles.statLabel}>Running Variance</Text>
            <Text style={styles.statNote}>
              {summary.cumulativeVariance < 0 ? 'Excess' : 'Shortfall'}
            </Text>
          </View>
        </View>

        <View style={styles.statsRow}>
          <View style={styles.miniStat}>
            <Text style={[styles.miniValue, styles.positive]}>{summary.segregatedCount || 0}</Text>
            <Text style={styles.miniLabel}>Assigned</Text>
          </View>
          <View style={styles.miniStat}>
            <Text style={[styles.miniValue, { color: '#F59E0B' }]}>{summary.pendingBifurcationCount || 0}</Text>
            <Text style={styles.miniLabel}>Pending Assign</Text>
          </View>
          <View style={styles.miniStat}>
            <Text style={[styles.miniValue, styles.positive]}>{summary.settledCount || 0}</Text>
            <Text style={styles.miniLabel}>Settled</Text>
          </View>
        </View>
      </View>

      {/* Tab Selector */}
      <View style={styles.tabContainer}>
        <TouchableOpacity
          style={[styles.tab, activeTab === 'pending' && styles.activeTab]}
          onPress={() => setActiveTab('pending')}
        >
          <Text style={[styles.tabText, activeTab === 'pending' && styles.activeTabText]}>
            To Collect ({segregatedCredits.length})
          </Text>
        </TouchableOpacity>
        <TouchableOpacity
          style={[styles.tab, activeTab === 'awaiting' && styles.activeTab]}
          onPress={() => setActiveTab('awaiting')}
        >
          <Text style={[styles.tabText, activeTab === 'awaiting' && styles.activeTabText]}>
            Awaiting ({pendingBifurcation.length})
          </Text>
        </TouchableOpacity>
        <TouchableOpacity
          style={[styles.tab, activeTab === 'settled' && styles.activeTab]}
          onPress={() => setActiveTab('settled')}
        >
          <Text style={[styles.tabText, activeTab === 'settled' && styles.activeTabText]}>
            Settled ({settledCredits.length})
          </Text>
        </TouchableOpacity>
      </View>

      {/* TO COLLECT - Admin has assigned to specific customers */}
      {activeTab === 'pending' && (
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Credits to Collect</Text>
          <Text style={styles.sectionSubtitle}>
            Admin has assigned these credits - collect from listed customers
          </Text>
          
          {segregatedCredits.length === 0 ? (
            <View style={styles.emptyCard}>
              <Text style={styles.emptyText}>No pending credits to collect</Text>
              <Text style={styles.emptySubtext}>All assigned credits have been collected</Text>
            </View>
          ) : (
            segregatedCredits.map((item, index) => renderCreditItem(item, index))
          )}
        </View>
      )}

      {/* AWAITING BIFURCATION - Admin hasn't assigned yet */}
      {activeTab === 'awaiting' && (
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Awaiting Admin Assignment</Text>
          <Text style={styles.sectionSubtitle}>
            These credits need admin to assign to specific customers
          </Text>
          
          {pendingBifurcation.length === 0 ? (
            <View style={styles.emptyCard}>
              <Text style={styles.emptyText}>No pending bifurcation</Text>
              <Text style={styles.emptySubtext}>All credits have been assigned by admin</Text>
            </View>
          ) : (
            pendingBifurcation.map((item, index) => renderCreditItem(item, index))
          )}
        </View>
      )}

      {/* SETTLED - Already collected */}
      {activeTab === 'settled' && (
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Settled Credits</Text>
          <Text style={styles.sectionSubtitle}>
            These credits have been fully collected
          </Text>
          
          {settledCredits.length === 0 ? (
            <View style={styles.emptyCard}>
              <Text style={styles.emptyText}>No settled credits yet</Text>
            </View>
          ) : (
            settledCredits.map((item, index) => renderCreditItem(item, index))
          )}
        </View>
      )}

      <View style={{ height: 40 }} />
    </Animated.ScrollView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#F8FAFC',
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
    color: '#64748B',
  },
  summarySection: {
    padding: 16,
  },
  sectionTitle: {
    fontSize: 16,
    fontWeight: '700',
    color: '#1E293B',
    marginBottom: 12,
  },
  sectionSubtitle: {
    fontSize: 13,
    color: '#64748B',
    marginBottom: 12,
    marginTop: -8,
  },
  todayCard: {
    backgroundColor: '#1E293B',
    borderRadius: 12,
    padding: 16,
    marginBottom: 12,
  },
  todayTitle: {
    fontSize: 14,
    fontWeight: '600',
    color: '#94A3B8',
    marginBottom: 12,
  },
  todayRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  todayStat: {
    alignItems: 'center',
  },
  todayValue: {
    fontSize: 18,
    fontWeight: '700',
    color: '#FFFFFF',
  },
  todayLabel: {
    fontSize: 11,
    color: '#94A3B8',
    marginTop: 4,
  },
  statsGrid: {
    flexDirection: 'row',
    gap: 12,
    marginBottom: 12,
  },
  statCard: {
    flex: 1,
    backgroundColor: '#FFFFFF',
    borderRadius: 12,
    padding: 16,
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  alertStat: {
    borderColor: '#FECACA',
    backgroundColor: '#FEF2F2',
  },
  statValue: {
    fontSize: 20,
    fontWeight: '700',
    color: '#1E293B',
  },
  statLabel: {
    fontSize: 12,
    color: '#64748B',
    marginTop: 4,
  },
  statNote: {
    fontSize: 10,
    color: '#94A3B8',
    marginTop: 4,
  },
  statsRow: {
    flexDirection: 'row',
    gap: 8,
  },
  miniStat: {
    flex: 1,
    backgroundColor: '#FFFFFF',
    borderRadius: 8,
    padding: 12,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  miniValue: {
    fontSize: 14,
    fontWeight: '700',
    color: '#1E293B',
  },
  miniLabel: {
    fontSize: 10,
    color: '#64748B',
    marginTop: 2,
  },
  positive: {
    color: '#16A34A',
  },
  negative: {
    color: '#DC2626',
  },
  bold: {
    fontWeight: '700',
  },
  tabContainer: {
    flexDirection: 'row',
    marginHorizontal: 16,
    marginBottom: 16,
    backgroundColor: '#E2E8F0',
    borderRadius: 8,
    padding: 4,
  },
  tab: {
    flex: 1,
    paddingVertical: 10,
    alignItems: 'center',
    borderRadius: 6,
  },
  activeTab: {
    backgroundColor: '#FFFFFF',
  },
  tabText: {
    fontSize: 12,
    fontWeight: '500',
    color: '#64748B',
  },
  activeTabText: {
    color: '#1E293B',
    fontWeight: '600',
  },
  section: {
    paddingHorizontal: 16,
  },
  emptyCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 12,
    padding: 24,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  emptyText: {
    fontSize: 14,
    color: '#64748B',
    fontWeight: '500',
  },
  emptySubtext: {
    fontSize: 12,
    color: '#94A3B8',
    marginTop: 4,
  },
  // Credit Item Card
  creditCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 12,
    padding: 16,
    marginBottom: 12,
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  creditHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 12,
  },
  sourceBadge: {
    width: 36,
    height: 36,
    borderRadius: 8,
    justifyContent: 'center',
    alignItems: 'center',
  },
  sourceBadgeText: {
    color: '#FFFFFF',
    fontSize: 12,
    fontWeight: '700',
  },
  creditHeaderInfo: {
    flex: 1,
    marginLeft: 12,
  },
  sourceType: {
    fontSize: 14,
    fontWeight: '600',
    color: '#1E293B',
  },
  creditDate: {
    fontSize: 12,
    color: '#64748B',
    marginTop: 2,
  },
  creditAmount: {
    alignItems: 'flex-end',
  },
  creditAmountValue: {
    fontSize: 18,
    fontWeight: '700',
    color: '#DC2626',
  },
  creditStatus: {
    fontSize: 11,
    color: '#F59E0B',
    fontWeight: '500',
    marginTop: 2,
  },
  settledStatus: {
    color: '#16A34A',
  },
  customerSection: {
    backgroundColor: '#F0FDF4',
    borderRadius: 8,
    padding: 12,
    marginBottom: 12,
    borderLeftWidth: 3,
    borderLeftColor: '#16A34A',
  },
  customerLabel: {
    fontSize: 11,
    color: '#16A34A',
    fontWeight: '600',
    marginBottom: 4,
  },
  customerName: {
    fontSize: 16,
    fontWeight: '700',
    color: '#1E293B',
  },
  customerPhone: {
    fontSize: 14,
    color: '#16A34A',
    marginTop: 4,
    fontWeight: '500',
  },
  customerType: {
    fontSize: 11,
    color: '#64748B',
    marginTop: 2,
  },
  pendingSection: {
    backgroundColor: '#FEF3C7',
    borderLeftColor: '#F59E0B',
  },
  pendingLabel: {
    fontSize: 13,
    fontWeight: '600',
    color: '#92400E',
  },
  pendingText: {
    fontSize: 12,
    color: '#A16207',
    marginTop: 4,
  },
  billSection: {
    marginBottom: 12,
  },
  billRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingVertical: 4,
  },
  billLabel: {
    fontSize: 13,
    color: '#64748B',
  },
  billValue: {
    fontSize: 13,
    fontWeight: '500',
    color: '#1E293B',
  },
  amountSection: {
    borderTopWidth: 1,
    borderTopColor: '#E2E8F0',
    paddingTop: 12,
  },
  amountRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingVertical: 4,
  },
  amountLabel: {
    fontSize: 13,
    color: '#64748B',
  },
  amountValue: {
    fontSize: 13,
    fontWeight: '500',
    color: '#1E293B',
  },
  creditRow: {
    backgroundColor: '#FEF2F2',
    marginHorizontal: -12,
    paddingHorizontal: 12,
    paddingVertical: 8,
    marginTop: 8,
    borderRadius: 6,
  },
  remarks: {
    fontSize: 12,
    color: '#64748B',
    fontStyle: 'italic',
    marginTop: 8,
  },
  // Day Card
  dayCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 12,
    padding: 16,
    marginBottom: 12,
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  dayHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    marginBottom: 12,
  },
  dayDate: {
    fontSize: 15,
    fontWeight: '600',
    color: '#1E293B',
  },
  dayItemCount: {
    fontSize: 12,
    color: '#64748B',
    marginTop: 2,
  },
  dayStats: {
    alignItems: 'flex-end',
  },
  dayPending: {
    fontSize: 18,
    fontWeight: '700',
  },
  dayPendingLabel: {
    fontSize: 11,
    color: '#64748B',
  },
  sourceBreakdown: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginBottom: 12,
  },
  sourceTag: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 6,
  },
  sourceTagText: {
    fontSize: 11,
    fontWeight: '600',
  },
  expandedContent: {
    marginTop: 12,
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: '#E2E8F0',
  },
  tapHint: {
    fontSize: 11,
    color: '#94A3B8',
    textAlign: 'center',
    marginTop: 8,
  },
});
