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
  Alert,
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
  Download,
} from 'lucide-react-native';
import { getStoredUser } from '../services/authService';
import api from '../services/api';
import * as Print from 'expo-print';
import * as Sharing from 'expo-sharing';
import * as FileSystem from 'expo-file-system/legacy';

const TABS = [
  { key: 'all',    label: 'All' },
  { key: 'paid',   label: 'Paid' },
  { key: 'unpaid', label: 'Unpaid' },
  { key: 'party',  label: 'Party-wise' },
];

export default function CreditReportScreen({ navigation }) {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [invoices, setInvoices] = useState([]);
  const [summary, setSummary] = useState(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [activeTab, setActiveTab] = useState('all');
  const [expandedInvoices, setExpandedInvoices] = useState({});
  const [invoiceTxns, setInvoiceTxns] = useState({});
  const [txnLoading, setTxnLoading] = useState({});
  // Paid bills are hidden by default to avoid slow render — user taps "Show All" to load them
  const [paidVisible, setPaidVisible] = useState(false);

  const fadeAnim = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    loadData();
    Animated.timing(fadeAnim, {
      toValue: 1,
      duration: 400,
      useNativeDriver: true,
    }).start();
  }, []);

  // Reset search and paid visibility when switching tabs
  useEffect(() => {
    setSearchQuery('');
    if (activeTab !== 'paid') setPaidVisible(false);
  }, [activeTab]);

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

  const q = searchQuery.toLowerCase();

  // â”€â”€ Tab filtering â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
  const allFiltered = invoices.filter(inv =>
    q === '' ||
    inv.customerName?.toLowerCase().includes(q) ||
    inv.invoiceNumber?.toLowerCase().includes(q)
  );

  // Paid: creditReceivedAmount > 0 AND balanceAmount <= 0  (fully paid, skip if nothing received)
  const paidFiltered = invoices.filter(inv =>
    (inv.creditReceivedAmount || 0) > 0 &&
    (inv.balanceAmount || 0) <= 0 &&
    (q === '' || inv.customerName?.toLowerCase().includes(q) || inv.invoiceNumber?.toLowerCase().includes(q))
  );

  // Unpaid: balanceAmount > 0 — sorted alphabetically by party name
  const unpaidFiltered = invoices
    .filter(inv =>
      (inv.balanceAmount || 0) > 0 &&
      (q === '' || inv.customerName?.toLowerCase().includes(q) || inv.invoiceNumber?.toLowerCase().includes(q))
    )
    .sort((a, b) => (a.customerName || '').localeCompare(b.customerName || ''));

  // Party-wise: group all invoices by customerName, then apply search
  const partyMap = {};
  invoices.forEach(inv => {
    const name = inv.customerName || 'Unknown';
    if (!partyMap[name]) {
      partyMap[name] = {
        customerName: name,
        customerType: inv.customerType || '',
        totalInvoiceAmount: 0,
        totalReceived: 0,
        totalBalance: 0,
        invoiceCount: 0,
      };
    }
    partyMap[name].totalInvoiceAmount += inv.invoiceAmount || 0;
    partyMap[name].totalReceived      += inv.creditReceivedAmount || 0;
    partyMap[name].totalBalance       += inv.balanceAmount || 0;
    partyMap[name].invoiceCount       += 1;
  });
  const partyList = Object.values(partyMap).filter(p =>
    q === '' || p.customerName.toLowerCase().includes(q)
  ).sort((a, b) => b.totalBalance - a.totalBalance);

  // â”€â”€ Active list for current tab â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
  const getActiveList = () => {
    if (activeTab === 'paid')   return paidFiltered;
    if (activeTab === 'unpaid') return unpaidFiltered;
    return allFiltered;
  };

  const activeList = getActiveList();

  // ── Generate & share unpaid PDF ───────────────────────────────────────────
  const downloadUnpaidPdf = async () => {
    try {
      if (unpaidFiltered.length === 0) {
        Alert.alert('No Data', 'No unpaid invoices to download.');
        return;
      }
      // Group invoices by party (already sorted alphabetically)
      const partyGroups = {};
      unpaidFiltered.forEach(inv => {
        const name = inv.customerName || 'Unknown';
        if (!partyGroups[name]) partyGroups[name] = [];
        partyGroups[name].push(inv);
      });
      const formatAmt = (val) => {
        const n = Math.round(Math.abs(val || 0));
        return '\u20B9' + n.toLocaleString('en-IN');
      };
      const today = new Date().toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });
      let tableRows = '';
      let grandTotal = 0;
      Object.keys(partyGroups).sort((a, b) => a.localeCompare(b)).forEach(partyName => {
        const invs = partyGroups[partyName];
        const partyBalance = invs.reduce((s, i) => s + (i.balanceAmount || 0), 0);
        grandTotal += partyBalance;
        invs.forEach((inv, idx) => {
          const invDate = inv.date || (inv.createdAt ? new Date(inv.createdAt).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: '2-digit' }) : '-');
          tableRows += `<tr>
            <td>${idx === 0 ? `<strong>${partyName}</strong>` : ''}</td>
            <td style="font-family:monospace">${inv.invoiceNumber || '-'}</td>
            <td>${invDate}</td>
            <td style="text-align:right">${formatAmt(inv.invoiceAmount)}</td>
            <td style="text-align:right;color:#16A34A">${formatAmt(inv.creditReceivedAmount)}</td>
            <td style="text-align:right;color:#DC2626">${formatAmt(inv.balanceAmount)}</td>
            <td></td>
          </tr>`;
        });
        tableRows += `<tr style="background:#FEF2F2;font-weight:700">
          <td colspan="3" style="text-align:right;font-size:11px;color:#555">Total — ${partyName}</td>
          <td></td><td></td>
          <td style="text-align:right;color:#DC2626">${formatAmt(partyBalance)}</td>
          <td style="text-align:right;color:#DC2626">${formatAmt(partyBalance)}</td>
        </tr><tr><td colspan="7" style="padding:2px;border:none"></td></tr>`;
      });
      const html = `<!DOCTYPE html><html><head><meta charset="UTF-8"><style>
        body{font-family:Arial,sans-serif;margin:20px;font-size:12px;color:#000}
        h1{font-size:17px;margin-bottom:4px}
        .sub{font-size:11px;color:#555;margin-bottom:14px}
        table{width:100%;border-collapse:collapse}
        th{background:#F3F4F6;text-align:left;padding:7px 5px;font-size:10px;text-transform:uppercase;border-bottom:2px solid #000}
        td{padding:5px;border-bottom:1px solid #E5E7EB;vertical-align:top}
        .grand{font-size:13px;font-weight:700;text-align:right;margin-top:14px;border-top:2px solid #000;padding-top:7px}
        .footer{margin-top:20px;font-size:10px;color:#9CA3AF;text-align:center}
      </style></head><body>
        <h1>MAHAVIR — Unpaid Invoice Report</h1>
        <div class="sub">Generated: ${today} &nbsp;|&nbsp; Parties: ${Object.keys(partyGroups).length} &nbsp;|&nbsp; Invoices: ${unpaidFiltered.length}</div>
        <table><thead><tr>
          <th>Party Name</th><th>Invoice #</th><th>Date</th>
          <th style="text-align:right">Inv Amt</th>
          <th style="text-align:right">Received</th>
          <th style="text-align:right">Balance</th>
          <th style="text-align:right">Total</th>
        </tr></thead><tbody>${tableRows}</tbody></table>
        <div class="grand">Grand Total Outstanding: \u20B9${Math.round(grandTotal).toLocaleString('en-IN')}</div>
        <div class="footer">System-generated &copy; ${new Date().getFullYear()} Mahavir</div>
      </body></html>`;
      const { uri } = await Print.printToFileAsync({ html, base64: false });
      if (Platform.OS === 'android') {
        try {
          const permissions = await FileSystem.StorageAccessFramework.requestDirectoryPermissionsAsync();
          if (permissions.granted) {
            const base64 = await FileSystem.readAsStringAsync(uri, { encoding: FileSystem.EncodingType.Base64 });
            const todayStr = new Date().toISOString().split('T')[0];
            const filename = `Unpaid_Report_${todayStr}.pdf`;
            const newUri = await FileSystem.StorageAccessFramework.createFileAsync(permissions.directoryUri, filename, 'application/pdf');
            await FileSystem.writeAsStringAsync(newUri, base64, { encoding: FileSystem.EncodingType.Base64 });
            Alert.alert('Success', 'PDF downloaded successfully!');
          } else {
            Alert.alert('Permission denied', 'Cannot save the file without permissions.');
          }
        } catch (e) {
          console.error('Error saving PDF:', e);
          Alert.alert('Error', 'Failed to save PDF to folder.');
        }
      } else {
        if (await Sharing.isAvailableAsync()) {
          await Sharing.shareAsync(uri, { mimeType: 'application/pdf', dialogTitle: 'Download Unpaid Report', UTI: 'com.adobe.pdf' });
        } else {
          Alert.alert('Sharing not available', 'Your device does not support file sharing.');
        }
      }
    } catch (err) {
      console.error('PDF generation error:', err);
      Alert.alert('Error', 'Failed to generate PDF. Please try again.');
    }
  };

  // â”€â”€ Summary for current tab â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
  const summaryFromList = (list) => ({
    count: list.length,
    totalAmount:   list.reduce((s, i) => s + (i.invoiceAmount || 0), 0),
    totalReceived: list.reduce((s, i) => s + (i.creditReceivedAmount || 0), 0),
    totalBalance:  list.reduce((s, i) => s + (i.balanceAmount || 0), 0),
  });

  const filteredSummary = activeTab === 'party'
    ? {
        count:         partyList.length,
        totalAmount:   partyList.reduce((s, p) => s + p.totalInvoiceAmount, 0),
        totalReceived: partyList.reduce((s, p) => s + p.totalReceived, 0),
        totalBalance:  partyList.reduce((s, p) => s + p.totalBalance, 0),
      }
    : summaryFromList(activeList);

  // â”€â”€ Render invoice card (used in All / Paid / Unpaid tabs) â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
  const renderInvoiceCard = (invoice, index) => {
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

            {invoice.creditReceivedDate ? (
              <View style={styles.lastPayRow}>
                <Text style={styles.lastPayLabel}>Last Payment:</Text>
                <Text style={styles.lastPayValue}>{formatDate(invoice.creditReceivedDate)}</Text>
              </View>
            ) : null}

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
                  const isBounce   = p.transactionType === 'CHEQUE_BOUNCE';
                  const isGiven    = p.transactionType === 'CREDIT_GIVEN';
                  const isGreen    = isReceived;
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
                             isBounce   ? 'Cheque Bounce'   :
                             isGiven    ? 'Credit Given'    :
                             p.transactionType?.replace(/_/g, ' ') || 'Transaction'}
                          </Text>
                          <Text style={styles.txnDate}>{formatDate(p.createdAt)}</Text>
                        </View>
                      </View>
                      <Text style={[styles.txnAmt, isGreen ? { color: '#16A34A' } : { color: '#DC2626' }]}>
                        {isReceived ? '+' : ''}{formatCurrency(p.amount)}
                      </Text>
                    </View>
                  );
                })}
              </View>
            ) : (
              <Text style={styles.noTxn}>No transactions yet</Text>
            )}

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
  };

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: '#FFFFFF' }} edges={['bottom']}>
      <Animated.ScrollView
        style={[styles.container, { opacity: fadeAnim }]}
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={onRefresh} colors={['#000000']} />
        }
      >
        {/* —————————————————————————————————————————— Tab Bar —————————————————————————————————————————— */}
        <View style={styles.tabBar}>
          {TABS.map(tab => (
            <TouchableOpacity
              key={tab.key}
              style={[styles.tabBtn, activeTab === tab.key && styles.tabBtnActive]}
              onPress={() => setActiveTab(tab.key)}
              activeOpacity={0.75}
            >
              <Text style={[styles.tabLabel, activeTab === tab.key && styles.tabLabelActive]}>
                {tab.label}
              </Text>
            </TouchableOpacity>
          ))}
        </View>

        {/* ── Summary Cards ──────────────────────────────────────────────────────────── */}
        <View style={styles.searchRowWrap}>
          <View style={[styles.searchWrap, { flex: 1, marginHorizontal: 0, marginBottom: 0 }]}>
            <Search size={16} color="#9CA3AF" strokeWidth={1.75} style={{ marginRight: 8 }} />
            <TextInput
              style={styles.searchInput}
              placeholder={
                activeTab === 'party'
                  ? 'Search party name...'
                  : 'Search customer or invoice...'
              }
              value={searchQuery}
              onChangeText={setSearchQuery}
              placeholderTextColor="#9CA3AF"
            />
          </View>
          {activeTab === 'unpaid' && (
            <TouchableOpacity style={styles.downloadBtn} onPress={downloadUnpaidPdf} activeOpacity={0.7}>
              <Download size={14} color="#FFF" strokeWidth={2} />
              <Text style={styles.downloadBtnText}>PDF</Text>
            </TouchableOpacity>
          )}
        </View>
        <View style={styles.summaryBar}>
          <View style={styles.summaryCard}>
            <Text style={styles.summaryValue}>{filteredSummary.count}</Text>
            <Text style={styles.summaryLabel}>{activeTab === 'party' ? 'Parties' : 'Invoices'}</Text>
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

        {/* â”€â”€ Content â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€ */}
        {activeTab === 'party' ? (
          // â”€â”€ Party-wise tab â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
          partyList.length === 0 ? (
            <View style={styles.emptyCard}>
              <FileText size={32} color="#D1D5DB" strokeWidth={1.5} />
              <Text style={styles.emptyText}>No parties found</Text>
              <Text style={styles.emptySubtext}>Credits will appear here after bifurcation</Text>
            </View>
          ) : (
            partyList.map((party, idx) => {
              const isSettled = party.totalBalance <= 0;
              return (
                <View key={`${party.customerName}_${idx}`} style={styles.partyCard}>
                  {/* Party header */}
                  <View style={styles.partyHeader}>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.partyName} numberOfLines={1}>{party.customerName}</Text>
                      {party.customerType ? (
                        <View style={[styles.typeBadge, { alignSelf: 'flex-start', marginTop: 4 }]}>
                          <Text style={styles.typeBadgeText}>{party.customerType}</Text>
                        </View>
                      ) : null}
                    </View>
                    <View style={styles.cardRight}>
                      <Text style={[styles.cardBalance, isSettled ? { color: '#16A34A' } : { color: '#DC2626' }]}>
                        {formatCurrency(party.totalBalance)}
                      </Text>
                      <Text style={styles.cardBalLabel}>Balance</Text>
                    </View>
                  </View>
                  {/* Amount bar */}
                  <View style={styles.amtBar}>
                    <View style={styles.amtCell}>
                      <Text style={styles.amtLabel}>Total Credit</Text>
                      <Text style={styles.amtVal}>{formatCurrency(party.totalInvoiceAmount)}</Text>
                    </View>
                    <View style={styles.amtCell}>
                      <Text style={styles.amtLabel}>Received</Text>
                      <Text style={[styles.amtVal, { color: '#16A34A' }]}>{formatCurrency(party.totalReceived)}</Text>
                    </View>
                    <View style={[styles.amtCell, { borderRightWidth: 0 }]}>
                      <Text style={styles.amtLabel}>Balance</Text>
                      <Text style={[styles.amtVal, { color: isSettled ? '#16A34A' : '#DC2626' }]}>{formatCurrency(party.totalBalance)}</Text>
                    </View>
                  </View>
                  {/* Invoice count badge */}
                  <View style={styles.partyFooter}>
                    <Text style={styles.partyInvCount}>{party.invoiceCount} invoice{party.invoiceCount !== 1 ? 's' : ''}</Text>
                    <View style={[styles.statusBadge, isSettled ? styles.paidBadge : styles.dueBadge]}>
                      <Text style={[styles.statusText, isSettled ? styles.paidText : styles.dueText]}>
                        {isSettled ? 'SETTLED' : 'OUTSTANDING'}
                      </Text>
                    </View>
                  </View>
                </View>
              );
            })
          )
        ) : activeTab === 'paid' ? (
          !paidVisible ? (
            <View style={styles.showPaidWrap}>
              <CheckCircle size={32} color="#16A34A" strokeWidth={1.5} />
              <Text style={styles.showPaidTitle}>{paidFiltered.length} Paid Invoice{paidFiltered.length !== 1 ? 's' : ''}</Text>
              <Text style={styles.showPaidSub}>Tap below to load paid bills.</Text>
              <TouchableOpacity style={styles.showPaidBtn} onPress={() => setPaidVisible(true)} activeOpacity={0.8}>
                <Text style={styles.showPaidBtnText}>Show All Bills</Text>
              </TouchableOpacity>
            </View>
          ) : paidFiltered.length === 0 ? (
            <View style={styles.emptyCard}>
              <FileText size={32} color="#D1D5DB" strokeWidth={1.5} />
              <Text style={styles.emptyText}>No paid invoices found</Text>
              <Text style={styles.emptySubtext}>Credits will appear here after bifurcation</Text>
            </View>
          ) : (
            paidFiltered.map((invoice, index) => renderInvoiceCard(invoice, index))
          )
        ) : (
          activeList.length === 0 ? (
            <View style={styles.emptyCard}>
              <FileText size={32} color="#D1D5DB" strokeWidth={1.5} />
              <Text style={styles.emptyText}>
                {activeTab === 'unpaid' ? 'No unpaid invoices found' : 'No invoices found'}
              </Text>
              <Text style={styles.emptySubtext}>Credits will appear here after bifurcation</Text>
            </View>
          ) : (
            activeList.map((invoice, index) => renderInvoiceCard(invoice, index))
          )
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
  // â”€â”€ Tabs â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
  tabBar: {
    flexDirection: 'row',
    borderBottomWidth: 2,
    borderBottomColor: '#E5E7EB',
    backgroundColor: '#FFFFFF',
  },
  tabBtn: {
    flex: 1,
    paddingVertical: 12,
    alignItems: 'center',
    borderBottomWidth: 2,
    borderBottomColor: 'transparent',
    marginBottom: -2,
  },
  tabBtnActive: {
    borderBottomColor: '#000000',
  },
  tabLabel: {
    fontSize: 12,
    fontWeight: '500',
    color: '#9CA3AF',
    textTransform: 'uppercase',
    letterSpacing: 0.5,
  },
  tabLabelActive: {
    color: '#000000',
    fontWeight: '700',
  },
  // â”€â”€ Summary â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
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
  // â”€â”€ Search â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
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
  // â”€â”€ Empty â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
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
  // â”€â”€ Invoice card â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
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
  // â”€â”€ Transaction expand section â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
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
  // â”€â”€ Party-wise card â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
  partyCard: {
    marginHorizontal: 12,
    marginBottom: 10,
    backgroundColor: '#FFF',
    borderWidth: 1,
    borderColor: '#E5E7EB',
    overflow: 'hidden',
  },
  partyHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    paddingHorizontal: 14,
    paddingTop: 12,
    paddingBottom: 10,
  },
  partyName: {
    fontSize: 15,
    fontWeight: '700',
    color: '#000',
    flex: 1,
  },
  partyFooter: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 14,
    paddingVertical: 8,
    backgroundColor: '#F9FAFB',
    borderTopWidth: 1,
    borderTopColor: '#F3F4F6',
  },
  partyInvCount: {
    fontSize: 11,
    color: '#6B7280',
  },
  // ── Search row wrapper (search + PDF button side by side) ──
  searchRowWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    marginHorizontal: 12,
    marginBottom: 12,
    gap: 8,
  },
  downloadBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#DC2626',
    paddingHorizontal: 12,
    paddingVertical: 9,
    gap: 5,
    borderRadius: 2,
  },
  downloadBtnText: {
    color: '#FFF',
    fontSize: 12,
    fontWeight: '700',
  },
  // ── Paid tab gate ──
  showPaidWrap: {
    margin: 16,
    padding: 32,
    alignItems: 'center',
    backgroundColor: '#F0FDF4',
    borderWidth: 1,
    borderColor: '#BBF7D0',
    borderRadius: 4,
  },
  showPaidTitle: {
    fontSize: 16,
    fontWeight: '700',
    color: '#15803D',
    marginTop: 12,
  },
  showPaidSub: {
    fontSize: 12,
    color: '#6B7280',
    marginTop: 6,
    textAlign: 'center',
  },
  showPaidBtn: {
    marginTop: 18,
    backgroundColor: '#16A34A',
    paddingHorizontal: 24,
    paddingVertical: 10,
    borderRadius: 4,
  },
  showPaidBtnText: {
    color: '#FFF',
    fontSize: 14,
    fontWeight: '700',
  },
});
