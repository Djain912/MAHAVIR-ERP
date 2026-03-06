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
  Platform,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import {
  FileText,
  CheckCircle,
  XCircle,
  ChevronDown,
  ChevronUp,
  Search,
  MessageSquare,
} from 'lucide-react-native';
import { getStoredUser } from '../services/authService';
import api from '../services/api';

export default function CreditReportScreen({ navigation }) {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [invoices, setInvoices] = useState([]);
  const [summary, setSummary] = useState(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [expandedInvoices, setExpandedInvoices] = useState({});
  const [invoiceTxns, setInvoiceTxns] = useState({});
  const [txnLoading, setTxnLoading] = useState({});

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
        const response = await api.get('/credit-ledger/invoice-report', {
          params: { driverId: userData._id }
        });
        if (response.data.success) {
          setInvoices(response.data.data.invoices || []);
          setSummary(response.data.data.summary || null);
        }
      }
    } catch (error) {
      console.error('Error loading invoice report:', error);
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
    const val = Math.abs(amount || 0);
    return '\u20B9' + val.toLocaleString('en-IN');
  };

  const formatDate = (dateStr) => {
    if (!dateStr) return '-';
    const d = new Date(dateStr);
    return d.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: '2-digit' });
  };

  const toggleInvoice = async (key, invoiceNumber) => {
    const willExpand = !expandedInvoices[key];
    setExpandedInvoices(prev => ({ ...prev, [key]: willExpand }));
    if (willExpand && !invoiceTxns[invoiceNumber]) {
      setTxnLoading(prev => ({ ...prev, [invoiceNumber]: true }));
      try {
        const res = await api.get(`/credit-ledger/invoice/${encodeURIComponent(invoiceNumber)}`);
        if (res.data.success || res.data.data) {
          const data = res.data.data || res.data;
          setInvoiceTxns(prev => ({ ...prev, [invoiceNumber]: data.transactions || [] }));
        }
      } catch (e) {
        console.error('Error fetching invoice transactions:', e);
        setInvoiceTxns(prev => ({ ...prev, [invoiceNumber]: [] }));
      } finally {
        setTxnLoading(prev => ({ ...prev, [invoiceNumber]: false }));
      }
    }
  };

  if (loading) {
    return (
      <View style={styles.loadingContainer}>
        <ActivityIndicator size="large" color="#000000" />
        <Text style={styles.loadingText}>Loading Credit Report...</Text>
      </View>
    );
  }

  const filtered = invoices.filter(inv =>
    searchQuery === '' ||
    inv.customerName?.toLowerCase().includes(searchQuery.toLowerCase()) ||
    inv.invoiceNumber?.toLowerCase().includes(searchQuery.toLowerCase())
  );

  const filteredSummary = {
    count: filtered.length,
    totalAmount: filtered.reduce((s, i) => s + (i.invoiceAmount || 0), 0),
    totalReceived: filtered.reduce((s, i) => s + (i.creditReceivedAmount || 0), 0),
    totalBalance: filtered.reduce((s, i) => s + (i.balanceAmount || 0), 0),
  };

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: '#FFFFFF' }} edges={['bottom']}>
      <Animated.ScrollView
        style={[styles.container, { opacity: fadeAnim }]}
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={onRefresh} colors={['#000000']} />
        }
      >
        {/* Summary Cards */}
        <View style={styles.summaryBar}>
          <View style={styles.summaryCard}>
            <Text style={styles.summaryValue}>{filteredSummary.count}</Text>
            <Text style={styles.summaryLabel}>Invoices</Text>
          </View>
          <View style={styles.summaryCard}>
            <Text style={styles.summaryValue}>{formatCurrency(filteredSummary.totalAmount)}</Text>
            <Text style={styles.summaryLabel}>Total Credit</Text>
          </View>
          <View style={styles.summaryCard}>
            <Text style={[styles.summaryValue, { color: '#16A34A' }]}>{formatCurrency(filteredSummary.totalReceived)}</Text>
            <Text style={styles.summaryLabel}>Received</Text>
          </View>
          <View style={[styles.summaryCard, styles.summaryCardHighlight]}>
            <Text style={[styles.summaryValue, { color: '#DC2626' }]}>{formatCurrency(filteredSummary.totalBalance)}</Text>
            <Text style={styles.summaryLabel}>Balance</Text>
          </View>
        </View>

        {/* Search */}
        <View style={styles.searchWrap}>
          <Search size={16} color="#9CA3AF" strokeWidth={1.75} style={{ marginRight: 8 }} />
          <TextInput
            style={styles.searchInput}
            placeholder="Search customer or invoice..."
            value={searchQuery}
            onChangeText={setSearchQuery}
            placeholderTextColor="#9CA3AF"
          />
        </View>

        {/* Invoice List */}
        {filtered.length === 0 ? (
          <View style={styles.emptyCard}>
            <FileText size={32} color="#D1D5DB" strokeWidth={1.5} />
            <Text style={styles.emptyText}>No invoices found</Text>
            <Text style={styles.emptySubtext}>Credits will appear here after bifurcation</Text>
          </View>
        ) : (
          filtered.map((invoice, index) => {
            const key = `${invoice.invoiceNumber}_${index}`;
            const isExpanded = expandedInvoices[key];
            const isPaid = (invoice.balanceAmount || 0) <= 0;

            return (
              <TouchableOpacity
                key={key}
                activeOpacity={0.7}
                onPress={() => toggleInvoice(key, invoice.invoiceNumber)}
                style={styles.card}
              >
                {/* Row 1: Invoice # + Status + Balance */}
                <View style={styles.cardRow1}>
                  <View style={styles.cardLeft}>
                    <Text style={styles.cardInvNum}>{invoice.invoiceNumber}</Text>
                    <View style={[styles.statusBadge, isPaid ? styles.paidBadge : styles.dueBadge]}>
                      <Text style={[styles.statusText, isPaid ? styles.paidText : styles.dueText]}>
                        {isPaid ? 'PAID' : 'DUE'}
                      </Text>
                    </View>
                  </View>
                  <View style={styles.cardRight}>
                    <Text style={[styles.cardBalance, isPaid ? { color: '#16A34A' } : { color: '#DC2626' }]}>
                      {formatCurrency(invoice.balanceAmount)}
                    </Text>
                    <Text style={styles.cardBalLabel}>Balance</Text>
                  </View>
                </View>

                {/* Row 2: Customer + Date */}
                <View style={styles.cardRow2}>
                  <Text style={styles.cardCustomer} numberOfLines={1}>{invoice.customerName}</Text>
                  <Text style={styles.cardDate}>{invoice.date || formatDate(invoice.createdAt)}</Text>
                </View>

                {/* Row 3: Amount summary bar */}
                <View style={styles.amtBar}>
                  <View style={styles.amtCell}>
                    <Text style={styles.amtLabel}>Inv Amt</Text>
                    <Text style={styles.amtVal}>{formatCurrency(invoice.invoiceAmount)}</Text>
                  </View>
                  <View style={styles.amtCell}>
                    <Text style={styles.amtLabel}>Received</Text>
                    <Text style={[styles.amtVal, { color: '#16A34A' }]}>{formatCurrency(invoice.creditReceivedAmount)}</Text>
                  </View>
                  <View style={[styles.amtCell, { borderRightWidth: 0 }]}>
                    <Text style={styles.amtLabel}>Balance</Text>
                    <Text style={[styles.amtVal, { color: '#DC2626' }]}>{formatCurrency(invoice.balanceAmount)}</Text>
                  </View>
                </View>

                {/* Expand arrow */}
                <View style={styles.expandRow}>
                  {isExpanded ? (
                    <ChevronUp size={16} color="#9CA3AF" strokeWidth={1.75} />
                  ) : (
                    <ChevronDown size={16} color="#9CA3AF" strokeWidth={1.75} />
                  )}
                </View>

                {/* Expanded: Transactions */}
                {isExpanded && (
                  <View style={styles.txnSection}>
                    {/* Salesman / Type */}
                    <View style={styles.metaRow}>
                      {invoice.salesmanName ? (
                        <Text style={styles.metaText}>Salesman: {invoice.salesmanName}</Text>
                      ) : <View />}
                      {invoice.customerType ? (
                        <View style={styles.typeBadge}>
                          <Text style={styles.typeBadgeText}>{invoice.customerType}</Text>
                        </View>
                      ) : null}
                    </View>

                    {/* Last payment date */}
                    {invoice.creditReceivedDate ? (
                      <View style={styles.lastPayRow}>
                        <Text style={styles.lastPayLabel}>Last Payment:</Text>
                        <Text style={styles.lastPayValue}>{formatDate(invoice.creditReceivedDate)}</Text>
                      </View>
                    ) : null}

                    {/* Payment History / Transactions */}
                    {txnLoading[invoice.invoiceNumber] ? (
                      <View style={{ paddingVertical: 16, alignItems: 'center' }}>
                        <ActivityIndicator size="small" color="#000" />
                        <Text style={styles.noTxn}>Loading transactions...</Text>
                      </View>
                    ) : invoiceTxns[invoice.invoiceNumber] && invoiceTxns[invoice.invoiceNumber].length > 0 ? (
                      <View style={styles.txnList}>
                        <Text style={styles.txnTitle}>Transactions</Text>
                        {invoiceTxns[invoice.invoiceNumber].map((p, pi) => {
                          const isReceived = p.transactionType === 'CREDIT_RECEIVED';
                          const isBounce = p.transactionType === 'CHEQUE_BOUNCE';
                          const isGiven = p.transactionType === 'CREDIT_GIVEN';
                          const isGreen = isReceived;
                          return (
                            <View key={p._id || pi} style={styles.txnItem}>
                              <View style={styles.txnLeft}>
                                <View style={styles.txnIcon}>
                                  {isGreen ? (
                                    <CheckCircle size={14} color="#16A34A" strokeWidth={2} />
                                  ) : (
                                    <XCircle size={14} color="#DC2626" strokeWidth={2} />
                                  )}
                                </View>
                                <View>
                                  <Text style={styles.txnType}>
                                    {isReceived ? 'Credit Received' :
                                     isBounce ? 'Cheque Bounce' :
                                     isGiven ? 'Credit Given' :
                                     p.transactionType?.replace(/_/g, ' ') || 'Transaction'}
                                  </Text>
                                  <Text style={styles.txnDate}>{formatDate(p.createdAt)}</Text>
                                </View>
                              </View>
                              <Text style={[
                                styles.txnAmt,
                                isGreen ? { color: '#16A34A' } : { color: '#DC2626' }
                              ]}>
                                {isReceived ? '+' : ''}{formatCurrency(p.amount)}
                              </Text>
                            </View>
                          );
                        })}
                      </View>
                    ) : (
                      <Text style={styles.noTxn}>No transactions yet</Text>
                    )}

                    {/* Remarks */}
                    {invoice.remarks ? (
                      <View style={styles.remarksRow}>
                        <MessageSquare size={12} color="#9CA3AF" strokeWidth={1.75} />
                        <Text style={styles.remarksText}>{invoice.remarks}</Text>
                      </View>
                    ) : null}
                  </View>
                )}
              </TouchableOpacity>
            );
          })
        )}

        <View style={{ height: 40 }} />
      </Animated.ScrollView>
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
    marginTop: 12,
    fontSize: 14,
    color: '#666',
  },
  summaryBar: {
    flexDirection: 'row',
    padding: 12,
    gap: 8,
  },
  summaryCard: {
    flex: 1,
    backgroundColor: '#F9FAFB',
    padding: 10,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#E5E7EB',
  },
  summaryCardHighlight: {
    borderColor: '#DC2626',
    borderWidth: 2,
  },
  summaryValue: {
    fontSize: 14,
    fontWeight: '700',
    color: '#000',
  },
  summaryLabel: {
    fontSize: 9,
    color: '#6B7280',
    marginTop: 2,
    textTransform: 'uppercase',
    letterSpacing: 0.5,
  },
  searchWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    marginHorizontal: 12,
    marginBottom: 12,
    paddingHorizontal: 12,
    paddingVertical: 8,
    backgroundColor: '#F9FAFB',
    borderWidth: 1,
    borderColor: '#E5E7EB',
  },
  searchInput: {
    flex: 1,
    fontSize: 14,
    color: '#000',
    padding: 0,
  },
  emptyCard: {
    margin: 16,
    padding: 40,
    alignItems: 'center',
    backgroundColor: '#F9FAFB',
    borderWidth: 1,
    borderColor: '#E5E7EB',
  },
  emptyText: {
    fontSize: 14,
    color: '#6B7280',
    fontWeight: '500',
    marginTop: 12,
  },
  emptySubtext: {
    fontSize: 12,
    color: '#9CA3AF',
    marginTop: 4,
  },
  card: {
    marginHorizontal: 12,
    marginBottom: 10,
    backgroundColor: '#FFF',
    borderWidth: 1,
    borderColor: '#E5E7EB',
    overflow: 'hidden',
  },
  cardRow1: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 14,
    paddingTop: 12,
    paddingBottom: 4,
  },
  cardLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  cardInvNum: {
    fontSize: 13,
    fontWeight: '700',
    color: '#000',
    fontFamily: Platform.OS === 'ios' ? 'Menlo' : 'monospace',
  },
  statusBadge: {
    paddingHorizontal: 8,
    paddingVertical: 2,
  },
  paidBadge: {
    backgroundColor: '#DCFCE7',
  },
  dueBadge: {
    backgroundColor: '#FEE2E2',
  },
  statusText: {
    fontSize: 10,
    fontWeight: '700',
  },
  paidText: {
    color: '#16A34A',
  },
  dueText: {
    color: '#DC2626',
  },
  cardRight: {
    alignItems: 'flex-end',
  },
  cardBalance: {
    fontSize: 16,
    fontWeight: '700',
  },
  cardBalLabel: {
    fontSize: 9,
    color: '#9CA3AF',
    textTransform: 'uppercase',
    letterSpacing: 0.5,
  },
  cardRow2: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 14,
    paddingBottom: 8,
  },
  cardCustomer: {
    fontSize: 14,
    fontWeight: '600',
    color: '#111',
    flex: 1,
    marginRight: 8,
  },
  cardDate: {
    fontSize: 12,
    color: '#6B7280',
  },
  amtBar: {
    flexDirection: 'row',
    backgroundColor: '#F9FAFB',
    borderTopWidth: 1,
    borderTopColor: '#F3F4F6',
  },
  amtCell: {
    flex: 1,
    alignItems: 'center',
    paddingVertical: 8,
    borderRightWidth: 1,
    borderRightColor: '#F3F4F6',
  },
  amtLabel: {
    fontSize: 9,
    color: '#9CA3AF',
    textTransform: 'uppercase',
    letterSpacing: 0.5,
  },
  amtVal: {
    fontSize: 12,
    fontWeight: '600',
    color: '#000',
    marginTop: 2,
  },
  expandRow: {
    alignItems: 'center',
    paddingVertical: 4,
    backgroundColor: '#F9FAFB',
  },
  txnSection: {
    paddingHorizontal: 14,
    paddingVertical: 12,
    borderTopWidth: 1,
    borderTopColor: '#E5E7EB',
    backgroundColor: '#FAFAFA',
  },
  metaRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 10,
  },
  metaText: {
    fontSize: 12,
    color: '#6B7280',
  },
  typeBadge: {
    backgroundColor: '#000',
    paddingHorizontal: 8,
    paddingVertical: 3,
  },
  typeBadgeText: {
    fontSize: 10,
    color: '#FFF',
    fontWeight: '600',
  },
  lastPayRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 10,
    paddingVertical: 6,
    paddingHorizontal: 10,
    backgroundColor: '#F3F4F6',
    borderWidth: 1,
    borderColor: '#E5E7EB',
  },
  lastPayLabel: {
    fontSize: 12,
    color: '#374151',
    fontWeight: '500',
  },
  lastPayValue: {
    fontSize: 12,
    color: '#000',
    fontWeight: '700',
    marginLeft: 4,
  },
  txnList: {
    marginTop: 4,
    padding: 10,
    backgroundColor: '#FFF',
    borderWidth: 1,
    borderColor: '#E5E7EB',
  },
  txnTitle: {
    fontSize: 11,
    fontWeight: '700',
    color: '#374151',
    textTransform: 'uppercase',
    letterSpacing: 0.5,
    marginBottom: 10,
  },
  txnItem: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 8,
    borderBottomWidth: 1,
    borderBottomColor: '#F3F4F6',
  },
  txnLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  txnIcon: {
    width: 24,
    alignItems: 'center',
  },
  txnType: {
    fontSize: 12,
    fontWeight: '600',
    color: '#111',
  },
  txnDate: {
    fontSize: 10,
    color: '#9CA3AF',
    marginTop: 1,
  },
  txnAmt: {
    fontSize: 13,
    fontWeight: '700',
  },
  noTxn: {
    fontSize: 12,
    color: '#9CA3AF',
    textAlign: 'center',
    paddingVertical: 12,
  },
  remarksRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginTop: 10,
    paddingTop: 10,
    borderTopWidth: 1,
    borderTopColor: '#F3F4F6',
  },
  remarksText: {
    fontSize: 12,
    color: '#6B7280',
    fontStyle: 'italic',
    flex: 1,
  },
});
