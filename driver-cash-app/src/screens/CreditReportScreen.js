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
  TextInput,
} from 'react-native';
import { getStoredUser } from '../services/authService';
import api from '../services/api';

export default function CreditReportScreen({ navigation }) {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [report, setReport] = useState(null);
  const [invoiceReport, setInvoiceReport] = useState(null);
  const [activeTab, setActiveTab] = useState('invoices'); // invoices, parties, pending, awaiting, settled
  const [searchQuery, setSearchQuery] = useState('');
  const [expandedParties, setExpandedParties] = useState({});
  const [expandedInvoices, setExpandedInvoices] = useState({});
  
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
        // Load both reports in parallel
        const [creditResponse, invoiceResponse] = await Promise.all([
          api.get(`/cash-collections/credit-report/${userData._id}`),
          api.get(`/cash-collections/invoice-credits/${userData._id}`)
        ]);
        setReport(creditResponse.data.data);
        setInvoiceReport(invoiceResponse.data.data);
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

  const togglePartyExpand = (partyId) => {
    setExpandedParties(prev => ({
      ...prev,
      [partyId]: !prev[partyId]
    }));
  };

  const toggleInvoiceExpand = (invoiceId) => {
    setExpandedInvoices(prev => ({
      ...prev,
      [invoiceId]: !prev[invoiceId]
    }));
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
  const partyWiseCredits = report?.partyWiseCredits || [];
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

      {/* Tab Selector - Horizontal Scroll */}
      <ScrollView 
        horizontal 
        showsHorizontalScrollIndicator={false} 
        style={styles.tabScrollContainer}
        contentContainerStyle={styles.tabContainer}
      >
        <TouchableOpacity
          style={[styles.tab, activeTab === 'invoices' && styles.activeTab]}
          onPress={() => setActiveTab('invoices')}
        >
          <Text style={[styles.tabText, activeTab === 'invoices' && styles.activeTabText]}>
            📋 Invoices ({invoiceReport?.count || 0})
          </Text>
        </TouchableOpacity>
        <TouchableOpacity
          style={[styles.tab, activeTab === 'parties' && styles.activeTab]}
          onPress={() => setActiveTab('parties')}
        >
          <Text style={[styles.tabText, activeTab === 'parties' && styles.activeTabText]}>
            Parties ({summary.partyCount || 0})
          </Text>
        </TouchableOpacity>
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
      </ScrollView>

      {/* INVOICE-WISE VIEW - Excel-like format */}
      {activeTab === 'invoices' && (
        <View style={styles.section}>
          {/* Invoice Summary Header */}
          <View style={styles.invoiceSummaryHeader}>
            <Text style={styles.sectionTitle}>Invoice-wise Credits</Text>
            <View style={styles.invoiceSummaryRow}>
              <View style={styles.invoiceSummaryStat}>
                <Text style={styles.invoiceSummaryValue}>{invoiceReport?.count || 0}</Text>
                <Text style={styles.invoiceSummaryLabel}>Invoices</Text>
              </View>
              <View style={styles.invoiceSummaryStat}>
                <Text style={styles.invoiceSummaryValue}>{invoiceReport?.outletCount || 0}</Text>
                <Text style={styles.invoiceSummaryLabel}>Outlets</Text>
              </View>
              <View style={styles.invoiceSummaryStat}>
                <Text style={[styles.invoiceSummaryValue, styles.negative]}>
                  {formatCurrency(invoiceReport?.totals?.totalBalance || 0)}
                </Text>
                <Text style={styles.invoiceSummaryLabel}>Pending</Text>
              </View>
            </View>
          </View>

          {/* Search Bar */}
          <View style={styles.searchContainer}>
            <TextInput
              style={styles.searchInput}
              placeholder="Search outlet name..."
              value={searchQuery}
              onChangeText={setSearchQuery}
              placeholderTextColor="#94A3B8"
            />
          </View>

          {/* Invoice List */}
          {(!invoiceReport?.invoices || invoiceReport.invoices.length === 0) ? (
            <View style={styles.emptyCard}>
              <Text style={styles.emptyText}>No invoice credits found</Text>
              <Text style={styles.emptySubtext}>Credits will appear here after bifurcation</Text>
            </View>
          ) : (
            invoiceReport.invoices
              .filter(inv => 
                searchQuery === '' || 
                inv.outletName?.toLowerCase().includes(searchQuery.toLowerCase()) ||
                inv.invoiceNumber?.toLowerCase().includes(searchQuery.toLowerCase())
              )
              .map((invoice, index) => (
                <View key={`${invoice.invoiceNumber}_${index}`} style={styles.invoiceCard}>
                  {/* Invoice Header Row */}
                  <TouchableOpacity 
                    style={styles.invoiceCardHeader}
                    onPress={() => toggleInvoiceExpand(`${invoice.invoiceNumber}_${index}`)}
                  >
                    <View style={styles.invoiceCardInfo}>
                      <Text style={styles.invoiceCardNumber}>{invoice.invoiceNumber}</Text>
                      <Text style={styles.invoiceCardOutlet}>{invoice.outletName}</Text>
                      <Text style={styles.invoiceCardDate}>📅 {invoice.invoiceDate}</Text>
                    </View>
                    <View style={styles.invoiceCardAmounts}>
                      <Text style={[styles.invoiceCardBalance, invoice.balanceAmount > 0 ? styles.negative : styles.positive]}>
                        {formatCurrency(invoice.balanceAmount)}
                      </Text>
                      <Text style={styles.invoiceCardBalanceLabel}>Balance</Text>
                      <Text style={styles.expandIcon}>
                        {expandedInvoices[`${invoice.invoiceNumber}_${index}`] ? '▲' : '▼'}
                      </Text>
                    </View>
                  </TouchableOpacity>

                  {/* Expanded Invoice Details */}
                  {expandedInvoices[`${invoice.invoiceNumber}_${index}`] && (
                    <View style={styles.invoiceCardDetails}>
                      {/* Amount Summary */}
                      <View style={styles.invoiceAmountGrid}>
                        <View style={styles.invoiceAmountCell}>
                          <Text style={styles.invoiceAmountCellLabel}>Invoice Amt</Text>
                          <Text style={styles.invoiceAmountCellValue}>{formatCurrency(invoice.invoiceAmount)}</Text>
                        </View>
                        <View style={styles.invoiceAmountCell}>
                          <Text style={styles.invoiceAmountCellLabel}>Received</Text>
                          <Text style={[styles.invoiceAmountCellValue, styles.positive]}>
                            {formatCurrency(invoice.creditReceivedAmount)}
                          </Text>
                        </View>
                        <View style={styles.invoiceAmountCell}>
                          <Text style={styles.invoiceAmountCellLabel}>Balance</Text>
                          <Text style={[styles.invoiceAmountCellValue, styles.negative]}>
                            {formatCurrency(invoice.balanceAmount)}
                          </Text>
                        </View>
                      </View>

                      {/* Last Payment Info */}
                      {invoice.creditReceivedDate ? (
                        <View style={styles.invoiceLastPayment}>
                          <Text style={styles.invoiceLastPaymentLabel}>Last Payment:</Text>
                          <Text style={styles.invoiceLastPaymentValue}>{invoice.creditReceivedDate}</Text>
                        </View>
                      ) : null}

                      {/* Customer Contact */}
                      {invoice.outletPhone ? (
                        <View style={styles.invoiceContact}>
                          <Text style={styles.invoiceContactLabel}>📞 {invoice.outletPhone}</Text>
                          <Text style={styles.invoiceContactType}>{invoice.outletType}</Text>
                        </View>
                      ) : null}

                      {/* Payment History/Ledger */}
                      {invoice.payments && invoice.payments.length > 0 && (
                        <View style={styles.paymentHistory}>
                          <Text style={styles.paymentHistoryTitle}>Payment History</Text>
                          {invoice.payments.slice(0, 5).map((payment, pIndex) => (
                            <View key={pIndex} style={styles.paymentHistoryItem}>
                              <View style={styles.paymentHistoryLeft}>
                                <Text style={styles.paymentHistoryDate}>{payment.date}</Text>
                                <Text style={styles.paymentHistoryType}>
                                  {payment.type === 'CREDIT_RECEIVED' ? '✅ Received' : 
                                   payment.type === 'CHEQUE_BOUNCE' ? '❌ Bounce' : payment.type}
                                </Text>
                              </View>
                              <Text style={[
                                styles.paymentHistoryAmount,
                                payment.type === 'CREDIT_RECEIVED' ? styles.positive : styles.negative
                              ]}>
                                {payment.type === 'CREDIT_RECEIVED' ? '+' : '-'}{formatCurrency(payment.amount)}
                              </Text>
                            </View>
                          ))}
                        </View>
                      )}

                      {/* Remarks */}
                      {invoice.remarks ? (
                        <Text style={styles.invoiceRemarks}>📝 {invoice.remarks}</Text>
                      ) : null}
                    </View>
                  )}
                </View>
              ))
          )}
        </View>
      )}

      {/* PARTY-WISE VIEW - Invoices grouped by customer */}
      {activeTab === 'parties' && (
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Party-wise Credits ({summary.partyCount || 0} Parties)</Text>
          <Text style={styles.sectionSubtitle}>
            All invoices grouped by customer - tap to expand
          </Text>
          
          {/* Search Bar */}
          <View style={styles.searchContainer}>
            <TextInput
              style={styles.searchInput}
              placeholder="Search party name..."
              value={searchQuery}
              onChangeText={setSearchQuery}
              placeholderTextColor="#94A3B8"
            />
          </View>
          
          {partyWiseCredits.length === 0 ? (
            <View style={styles.emptyCard}>
              <Text style={styles.emptyText}>No party credits found</Text>
            </View>
          ) : (
            partyWiseCredits
              .filter(party => 
                searchQuery === '' || 
                party.customerName?.toLowerCase().includes(searchQuery.toLowerCase())
              )
              .map((party, index) => (
                <View key={party.customerId || index} style={styles.partyCard}>
                  {/* Party Header - Tap to expand */}
                  <TouchableOpacity 
                    style={styles.partyHeader}
                    onPress={() => togglePartyExpand(party.customerId || index)}
                  >
                    <View style={styles.partyInfo}>
                      <Text style={styles.partyName}>{party.customerName}</Text>
                      <Text style={styles.partyMeta}>
                        {party.customerType} • {party.invoiceCount} Invoice(s)
                        {party.customerPhone ? ` • ${party.customerPhone}` : ''}
                      </Text>
                    </View>
                    <View style={styles.partyAmounts}>
                      <Text style={[styles.partyPending, styles.negative]}>
                        {formatCurrency(party.totalPending)}
                      </Text>
                      <Text style={styles.expandIcon}>
                        {expandedParties[party.customerId || index] ? '▲' : '▼'}
                      </Text>
                    </View>
                  </TouchableOpacity>
                  
                  {/* Expanded Invoices List */}
                  {expandedParties[party.customerId || index] && (
                    <View style={styles.invoicesContainer}>
                      {/* Party Summary */}
                      <View style={styles.partySummary}>
                        <View style={styles.partySummaryRow}>
                          <Text style={styles.partySummaryLabel}>Total Credit:</Text>
                          <Text style={styles.partySummaryValue}>{formatCurrency(party.totalCredit)}</Text>
                        </View>
                        <View style={styles.partySummaryRow}>
                          <Text style={styles.partySummaryLabel}>Received:</Text>
                          <Text style={[styles.partySummaryValue, styles.positive]}>{formatCurrency(party.totalReceived)}</Text>
                        </View>
                        <View style={styles.partySummaryRow}>
                          <Text style={styles.partySummaryLabel}>Pending:</Text>
                          <Text style={[styles.partySummaryValue, styles.negative, styles.bold]}>{formatCurrency(party.totalPending)}</Text>
                        </View>
                      </View>
                      
                      {/* Individual Invoices */}
                      {party.invoices.map((invoice, invIndex) => (
                        <View key={invoice.id || invIndex} style={styles.invoiceItem}>
                          <View style={styles.invoiceHeader}>
                            <View style={styles.invoiceBadge}>
                              <Text style={styles.invoiceBadgeText}>{invoice.sourceType}</Text>
                            </View>
                            <Text style={styles.invoiceDate}>{formatDate(invoice.date)}</Text>
                          </View>
                          <View style={styles.invoiceDetails}>
                            <Text style={styles.invoiceLabel}>Invoice #: <Text style={styles.invoiceValue}>{invoice.invoiceNumber || invoice.billNumber}</Text></Text>
                            <Text style={styles.invoiceLabel}>Load #: <Text style={styles.invoiceValue}>{invoice.loadNumber}</Text></Text>
                          </View>
                          <View style={styles.invoiceAmounts}>
                            <View style={styles.invoiceAmountRow}>
                              <Text style={styles.invoiceAmountLabel}>Credit Amount:</Text>
                              <Text style={styles.invoiceAmountValue}>{formatCurrency(invoice.creditAmount)}</Text>
                            </View>
                            <View style={styles.invoiceAmountRow}>
                              <Text style={styles.invoiceAmountLabel}>Received:</Text>
                              <Text style={[styles.invoiceAmountValue, styles.positive]}>{formatCurrency(invoice.receivedAmount)}</Text>
                            </View>
                            <View style={styles.invoiceAmountRow}>
                              <Text style={styles.invoiceAmountLabel}>Outstanding:</Text>
                              <Text style={[styles.invoiceAmountValue, styles.negative, styles.bold]}>{formatCurrency(invoice.pendingAmount)}</Text>
                            </View>
                          </View>
                          {invoice.remarks && (
                            <Text style={styles.invoiceRemarks}>Note: {invoice.remarks}</Text>
                          )}
                        </View>
                      ))}
                    </View>
                  )}
                </View>
              ))
          )}
        </View>
      )}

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
    paddingHorizontal: 16,
    backgroundColor: '#E2E8F0',
    borderRadius: 8,
    padding: 4,
    marginHorizontal: 16,
    gap: 4,
  },
  tab: {
    paddingVertical: 10,
    paddingHorizontal: 12,
    alignItems: 'center',
    borderRadius: 6,
    minWidth: 80,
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
  // Search Container
  searchContainer: {
    marginBottom: 12,
  },
  searchInput: {
    backgroundColor: '#FFFFFF',
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 14,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    color: '#1E293B',
  },
  // Party Card Styles
  partyCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 12,
    marginBottom: 10,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    overflow: 'hidden',
  },
  partyHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    padding: 14,
    backgroundColor: '#F8FAFC',
  },
  partyInfo: {
    flex: 1,
  },
  partyName: {
    fontSize: 15,
    fontWeight: '700',
    color: '#1E293B',
  },
  partyMeta: {
    fontSize: 12,
    color: '#64748B',
    marginTop: 2,
  },
  partyAmounts: {
    alignItems: 'flex-end',
    flexDirection: 'row',
    gap: 8,
  },
  partyPending: {
    fontSize: 16,
    fontWeight: '700',
  },
  expandIcon: {
    fontSize: 12,
    color: '#64748B',
  },
  invoicesContainer: {
    padding: 12,
    backgroundColor: '#FFFFFF',
  },
  partySummary: {
    backgroundColor: '#F1F5F9',
    borderRadius: 8,
    padding: 12,
    marginBottom: 12,
  },
  partySummaryRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: 4,
  },
  partySummaryLabel: {
    fontSize: 13,
    color: '#64748B',
  },
  partySummaryValue: {
    fontSize: 13,
    fontWeight: '600',
    color: '#1E293B',
  },
  invoiceItem: {
    backgroundColor: '#FAFAFA',
    borderRadius: 8,
    padding: 12,
    marginBottom: 8,
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  invoiceHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 8,
  },
  invoiceBadge: {
    backgroundColor: '#000000',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 4,
  },
  invoiceBadgeText: {
    color: '#FFFFFF',
    fontSize: 10,
    fontWeight: '600',
  },
  invoiceDate: {
    fontSize: 12,
    color: '#64748B',
  },
  invoiceDetails: {
    flexDirection: 'row',
    gap: 16,
    marginBottom: 8,
  },
  invoiceLabel: {
    fontSize: 12,
    color: '#64748B',
  },
  invoiceValue: {
    color: '#1E293B',
    fontWeight: '500',
  },
  invoiceAmounts: {
    backgroundColor: '#F1F5F9',
    borderRadius: 6,
    padding: 8,
  },
  invoiceAmountRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: 2,
  },
  invoiceAmountLabel: {
    fontSize: 12,
    color: '#64748B',
  },
  invoiceAmountValue: {
    fontSize: 12,
    fontWeight: '500',
    color: '#1E293B',
  },
  invoiceRemarks: {
    fontSize: 11,
    color: '#64748B',
    fontStyle: 'italic',
    marginTop: 6,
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
  // Tab scroll container
  tabScrollContainer: {
    marginBottom: 16,
    maxHeight: 50,
  },
  // Invoice Summary Header
  invoiceSummaryHeader: {
    backgroundColor: '#1E293B',
    borderRadius: 12,
    padding: 16,
    marginBottom: 16,
  },
  invoiceSummaryRow: {
    flexDirection: 'row',
    justifyContent: 'space-around',
    marginTop: 12,
  },
  invoiceSummaryStat: {
    alignItems: 'center',
  },
  invoiceSummaryValue: {
    fontSize: 18,
    fontWeight: '700',
    color: '#FFFFFF',
  },
  invoiceSummaryLabel: {
    fontSize: 11,
    color: '#94A3B8',
    marginTop: 2,
  },
  // Invoice Card
  invoiceCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 12,
    marginBottom: 12,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    overflow: 'hidden',
  },
  invoiceCardHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    padding: 14,
    backgroundColor: '#F8FAFC',
  },
  invoiceCardInfo: {
    flex: 1,
  },
  invoiceCardNumber: {
    fontSize: 13,
    fontWeight: '700',
    color: '#3B82F6',
    marginBottom: 4,
  },
  invoiceCardOutlet: {
    fontSize: 15,
    fontWeight: '600',
    color: '#1E293B',
    marginBottom: 2,
  },
  invoiceCardDate: {
    fontSize: 12,
    color: '#64748B',
  },
  invoiceCardAmounts: {
    alignItems: 'flex-end',
    justifyContent: 'center',
  },
  invoiceCardBalance: {
    fontSize: 16,
    fontWeight: '700',
  },
  invoiceCardBalanceLabel: {
    fontSize: 10,
    color: '#64748B',
  },
  expandIcon: {
    fontSize: 12,
    color: '#94A3B8',
    marginTop: 4,
  },
  invoiceCardDetails: {
    padding: 14,
    borderTopWidth: 1,
    borderTopColor: '#E2E8F0',
  },
  invoiceAmountGrid: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: 12,
  },
  invoiceAmountCell: {
    flex: 1,
    alignItems: 'center',
    padding: 8,
    backgroundColor: '#F8FAFC',
    borderRadius: 8,
    marginHorizontal: 4,
  },
  invoiceAmountCellLabel: {
    fontSize: 10,
    color: '#64748B',
    marginBottom: 2,
  },
  invoiceAmountCellValue: {
    fontSize: 14,
    fontWeight: '600',
    color: '#1E293B',
  },
  invoiceLastPayment: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 8,
    padding: 8,
    backgroundColor: '#ECFDF5',
    borderRadius: 6,
  },
  invoiceLastPaymentLabel: {
    fontSize: 12,
    color: '#059669',
    fontWeight: '500',
  },
  invoiceLastPaymentValue: {
    fontSize: 12,
    color: '#059669',
    fontWeight: '600',
    marginLeft: 4,
  },
  invoiceContact: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 8,
    padding: 8,
    backgroundColor: '#F1F5F9',
    borderRadius: 6,
  },
  invoiceContactLabel: {
    fontSize: 12,
    color: '#475569',
  },
  invoiceContactType: {
    fontSize: 11,
    color: '#64748B',
    backgroundColor: '#E2E8F0',
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 4,
  },
  paymentHistory: {
    marginTop: 8,
    padding: 10,
    backgroundColor: '#FEFCE8',
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#FEF08A',
  },
  paymentHistoryTitle: {
    fontSize: 12,
    fontWeight: '600',
    color: '#854D0E',
    marginBottom: 8,
  },
  paymentHistoryItem: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 6,
    borderBottomWidth: 1,
    borderBottomColor: '#FEF08A',
  },
  paymentHistoryLeft: {
    flex: 1,
  },
  paymentHistoryDate: {
    fontSize: 11,
    color: '#713F12',
    fontWeight: '500',
  },
  paymentHistoryType: {
    fontSize: 10,
    color: '#A16207',
  },
  paymentHistoryAmount: {
    fontSize: 13,
    fontWeight: '600',
  },
  invoiceRemarks: {
    marginTop: 8,
    fontSize: 12,
    color: '#64748B',
    fontStyle: 'italic',
  },
});
