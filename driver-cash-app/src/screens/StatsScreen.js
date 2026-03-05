import React, { useState, useEffect, useRef, useCallback } from 'react';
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
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import {
  BarChart3, Banknote, AlertTriangle, Wine,
  TrendingUp, TrendingDown, Package, ShoppingCart, FileText,
  Home, History, CreditCard, DollarSign, CircleDollarSign,
  Calendar, Filter,
} from 'lucide-react-native';
import { getStoredUser } from '../services/authService';
import { getDriverStats, getDriverRGBStats } from '../services/cashCollectionService';

// ₹”€₹”€₹”€ Date helpers ₹”€₹”€₹”€₹”€₹”€₹”€₹”€₹”€₹”€₹”€₹”€₹”€₹”€₹”€₹”€₹”€₹”€₹”€₹”€₹”€₹”€₹”€₹”€₹”€₹”€₹”€₹”€₹”€₹”€₹”€₹”€₹”€₹”€₹”€₹”€₹”€₹”€₹”€₹”€₹”€₹”€₹”€₹”€₹”€₹”€₹”€₹”€₹”€₹”€₹”€
const toISO = (d) => d.toISOString().split('T')[0];

const getDateRange = (preset) => {
  const today = new Date();
  switch (preset) {
    case 'today':
      return { startDate: toISO(today), endDate: toISO(today) };
    case 'week': {
      const start = new Date(today);
      start.setDate(today.getDate() - 6);
      return { startDate: toISO(start), endDate: toISO(today) };
    }
    case 'month': {
      const start = new Date(today.getFullYear(), today.getMonth(), 1);
      return { startDate: toISO(start), endDate: toISO(today) };
    }
    default:
      return { startDate: '', endDate: '' };
  }
};

export default function StatsScreen({ navigation }) {
  const insets = useSafeAreaInsets();
  const [user, setUser]       = useState(null);
  const [stats, setStats]     = useState(null);
  const [rgbStats, setRgbStats] = useState(null);   // from rgb-stats/driver-wise
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [datePreset, setDatePreset] = useState('today');
  const [dateRange, setDateRange]   = useState(getDateRange('today'));

  // Animation
  const fadeAnim  = useRef(new Animated.Value(0)).current;
  const slideAnim = useRef(new Animated.Value(20)).current;

  useEffect(() => { loadAll(); }, []);

  useEffect(() => {
    if (!loading && stats) {
      Animated.parallel([
        Animated.timing(fadeAnim,  { toValue: 1, duration: 400, useNativeDriver: true }),
        Animated.timing(slideAnim, { toValue: 0, duration: 400, useNativeDriver: true }),
      ]).start();
    }
  }, [loading, stats]);

  const loadAll = useCallback(async (range = dateRange) => {
    try {
      const userData = await getStoredUser();
      setUser(userData);
      if (!userData) return;

      const [statsRes, rgbRes] = await Promise.allSettled([
        getDriverStats(userData._id, range.startDate, range.endDate),
        getDriverRGBStats(userData._id, range.startDate, range.endDate),
      ]);

      if (statsRes.status === 'fulfilled') {
        setStats(statsRes.value.data);
      }
      if (rgbRes.status === 'fulfilled' && rgbRes.value.data?.drivers?.length > 0) {
        setRgbStats(rgbRes.value.data.drivers[0]);
      } else {
        setRgbStats(null);
      }
    } catch (error) {
      console.error('Error loading stats:', error);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [dateRange]);

  const onRefresh = () => {
    setRefreshing(true);
    loadAll();
  };

  const handlePreset = (preset) => {
    const range = getDateRange(preset);
    setDatePreset(preset);
    setDateRange(range);
    setLoading(true);
    setStats(null);
    setRgbStats(null);
    loadAll(range);
  };

  const formatCurrency = (amount) => {
    if (amount >= 100000) return `₹${(amount / 100000).toFixed(1)}L`;
    if (amount >= 1000)   return `₹${(amount / 1000).toFixed(1)}K`;
    return `₹${(amount || 0).toLocaleString()}`;
  };

  const fmtQty = (n) =>
    Math.abs(n || 0).toLocaleString('en-IN', { maximumFractionDigits: 2 });

  const getVarianceColor = (v) => {
    if (v === 0) return '#16A34A';
    return Math.abs(v) < 100 ? '#F59E0B' : v > 0 ? '#DC2626' : '#16A34A';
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

  const PRESETS = [
    { key: 'today', label: 'Today' },
    { key: 'week',  label: '7 Days' },
    { key: 'month', label: 'Month' },
    { key: 'all',   label: 'All' },
  ];

  // ₹”€₹”€ RGB reconciliation fields
  const dayShort   = rgbStats?.totalDayWiseShort    || 0;
  const cumShort   = rgbStats?.latestCumulativeShort || 0;
  const cashSM     = rgbStats?.totalCashShortMore    || 0;
  const counterSaleAmt = rgbStats?.totalCounterSale  || 0;
  const plSellQty  = rgbStats?.totalPicklistSellQty  || 0;
  const plBCItems  = rgbStats?.picklistBillCancelItems || 0;
  const csItems    = rgbStats?.totalCounterSaleItems || 0;
  const csBCItems  = rgbStats?.csBillCancelItems     || 0;
  const plNetSale  = Math.floor(plSellQty)  - Math.floor(plBCItems);
  const csNetSale  = Math.floor(csItems)    - Math.floor(csBCItems);
  const totalSale  = plNetSale + csNetSale;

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
        {/* ₹”€₹”€ Header ₹”€₹”€₹”€₹”€₹”€₹”€₹”€₹”€₹”€₹”€₹”€₹”€₹”€₹”€₹”€₹”€₹”€₹”€₹”€₹”€₹”€₹”€₹”€₹”€₹”€₹”€₹”€₹”€₹”€₹”€₹”€₹”€₹”€₹”€₹”€₹”€₹”€₹”€₹”€₹”€₹”€₹”€₹”€₹”€₹”€₹”€₹”€ */}
        <Animated.View style={[styles.header, { opacity: fadeAnim }]}>
          <View>
            <Text style={styles.headerTitle}>Statistics</Text>
            <Text style={styles.headerSubtitle}>Your complete performance overview</Text>
          </View>
          <View style={styles.headerIcon}>
            <BarChart3 size={24} color="#FFFFFF" strokeWidth={1.5} />
          </View>
        </Animated.View>

        {/* ₹”€₹”€ Date Filter ₹”€₹”€₹”€₹”€₹”€₹”€₹”€₹”€₹”€₹”€₹”€₹”€₹”€₹”€₹”€₹”€₹”€₹”€₹”€₹”€₹”€₹”€₹”€₹”€₹”€₹”€₹”€₹”€₹”€₹”€₹”€₹”€₹”€₹”€₹”€₹”€₹”€₹”€₹”€₹”€₹”€₹”€₹”€ */}
        <Animated.View style={[styles.filterBar, { opacity: fadeAnim }]}>
          <View style={styles.filterIcon}>
            <Filter size={14} color="#6B7280" strokeWidth={1.5} />
          </View>
          {PRESETS.map((p) => (
            <TouchableOpacity
              key={p.key}
              style={[styles.filterBtn, datePreset === p.key && styles.filterBtnActive]}
              onPress={() => handlePreset(p.key)}
              activeOpacity={0.8}
            >
              <Text style={[styles.filterBtnText, datePreset === p.key && styles.filterBtnTextActive]}>
                {p.label}
              </Text>
            </TouchableOpacity>
          ))}
        </Animated.View>

        {/* ₹”€₹”€ Overview summary cards ₹”€₹”€₹”€₹”€₹”€₹”€₹”€₹”€₹”€₹”€₹”€₹”€₹”€₹”€₹”€₹”€₹”€₹”€₹”€₹”€₹”€₹”€₹”€₹”€₹”€₹”€₹”€₹”€₹”€₹”€₹”€₹”€₹”€ */}
        <Animated.View style={[styles.section, { opacity: fadeAnim, transform: [{ translateY: slideAnim }] }]}>
          <Text style={styles.sectionTitle}>Overview</Text>
          <View style={styles.summaryGrid}>
            <SCard icon={<BarChart3 size={22} color="#374151" strokeWidth={1.5} />} bg="#F3F4F6"
              value={stats?.totalCollections || 0} label="Total Collections" large />
            <SCard icon={<Banknote size={22} color="#16A34A" strokeWidth={1.5} />} bg="#DCFCE7"
              value={formatCurrency(stats?.totalCashCollected || 0)} label="Total Cash" />
            <SCard icon={<CreditCard size={22} color="#4F46E5" strokeWidth={1.5} />} bg="#E0E7FF"
              value={formatCurrency(stats?.totalChequeCollected || 0)} label="Total Cheque" />
            <SCard icon={<TrendingUp size={22} color="#D97706" strokeWidth={1.5} />} bg="#FEF3C7"
              value={formatCurrency(stats?.totalCreditGiven || 0)} label="Credit Given" />
            <SCard icon={<AlertTriangle size={22} color="#DC2626" strokeWidth={1.5} />} bg="#FEE2E2"
              value={formatCurrency(stats?.totalVariance || 0)} label="Total Variance" />
            <SCard icon={<DollarSign size={22} color="#2563EB" strokeWidth={1.5} />} bg="#DBEAFE"
              value={formatCurrency(stats?.totalExpenseAmount || 0)} label="Expenses" />
            <SCard icon={<CircleDollarSign size={22} color="#059669" strokeWidth={1.5} />} bg="#D1FAE5"
              value={formatCurrency(stats?.totalCreditReceived || 0)} label="Credit Received" />
          </View>
        </Animated.View>

        {/* ₹”€₹”€ RGB Reconciliation ₹”€₹”€₹”€₹”€₹”€₹”€₹”€₹”€₹”€₹”€₹”€₹”€₹”€₹”€₹”€₹”€₹”€₹”€₹”€₹”€₹”€₹”€₹”€₹”€₹”€₹”€₹”€₹”€₹”€₹”€₹”€₹”€₹”€₹”€₹”€₹”€ */}
        <Animated.View style={[styles.section, { opacity: fadeAnim, transform: [{ translateY: slideAnim }] }]}>
          <View style={styles.sectionHeader}>
            <Wine size={18} color="#000000" strokeWidth={1.5} />
            <Text style={styles.sectionTitle}>RGB Reconciliation</Text>
          </View>

          {rgbStats ? (
            <ScrollView horizontal showsHorizontalScrollIndicator={false}>
              <View style={styles.tblOuter}>

                {/* ── Group header row 1 ─────────────────────────── */}
                <View style={[styles.tblRow, styles.tblHeaderGroup]}>
                  {/* RGB Short/More group */}
                  <View style={[styles.tblGroupCell, { width: 130 }]}>
                    <Text style={styles.tblGroupText}>RGB Short/More</Text>
                  </View>
                  {/* Cash group */}
                  <View style={[styles.tblGroupCell, { width: 150 }]}>
                    <Text style={styles.tblGroupText}>Cash</Text>
                  </View>
                  {/* Sale Details group */}
                  <View style={[styles.tblGroupCell, { width: 490, borderRightWidth: 0 }]}>
                    <Text style={styles.tblGroupText}>Sale Details (Qty)</Text>
                  </View>
                </View>

                {/* ── Sub-header row 2 ───────────────────────────── */}
                <View style={[styles.tblRow, styles.tblHeaderSub]}>
                  <TH label="Day" w={65} />
                  <TH label="Cumul" w={65} />
                  <TH label="Short/More" w={90} />
                  <TH label="Counter Sale" w={90} />
                  <TH label="Sold" w={65} />
                  <TH label="BC (PL)" w={65} />
                  <TH label="Sales PL" w={70} />
                  <TH label="CS Items" w={65} />
                  <TH label="BC (CS)" w={65} />
                  <TH label="Sales CS" w={70} />
                  <TH label="Sale" w={70} last />
                </View>

                {/* ── Data row ───────────────────────────────────── */}
                <View style={[styles.tblRow, styles.tblDataRow]}>
                  {/* Day short */}
                  <TD w={65} color={dayShort > 0 ? '#DC2626' : dayShort < 0 ? '#16A34A' : '#374151'}
                    bg={dayShort > 0 ? '#FEF2F2' : dayShort < 0 ? '#F0FDF4' : undefined}>
                    {fmtQty(dayShort)}
                  </TD>
                  {/* Cumul short */}
                  <TD w={65} color={cumShort > 0 ? '#DC2626' : cumShort < 0 ? '#16A34A' : '#374151'}
                    bg={cumShort > 0 ? '#FEF2F2' : cumShort < 0 ? '#F0FDF4' : undefined}>
                    {fmtQty(cumShort)}
                  </TD>
                  {/* Cash short/more */}
                  <TD w={90} color={cashSM > 0 ? '#DC2626' : cashSM < 0 ? '#16A34A' : '#374151'}
                    bg={cashSM > 0 ? '#FEF2F2' : cashSM < 0 ? '#F0FDF4' : undefined}>
                    {formatCurrency(cashSM)}
                  </TD>
                  {/* Counter Sale */}
                  <TD w={90} bold>{formatCurrency(counterSaleAmt)}</TD>
                  {/* Sold (PL) */}
                  <TD w={65}>{fmtQty(plSellQty)}</TD>
                  {/* BC (PL) */}
                  <TD w={65}>{fmtQty(plBCItems)}</TD>
                  {/* Sales PL */}
                  <TD w={70} color="#2563EB" bold>{fmtQty(plNetSale)}</TD>
                  {/* CS Items */}
                  <TD w={65}>{fmtQty(csItems)}</TD>
                  {/* BC (CS) */}
                  <TD w={65}>{fmtQty(csBCItems)}</TD>
                  {/* Sales CS */}
                  <TD w={70} color="#2563EB" bold>{fmtQty(csNetSale)}</TD>
                  {/* Total Sale */}
                  <TD w={70} color="#4F46E5" bold last>{fmtQty(totalSale)}</TD>
                </View>

              </View>
            </ScrollView>
          ) : (
            <View style={styles.emptyCard}>
              <Wine size={32} color="#D1D5DB" strokeWidth={1} />
              <Text style={styles.emptyText}>No RGB data for this period</Text>
            </View>
          )}
        </Animated.View>

        {/* ₹”€₹”€ Variance Breakdown ₹”€₹”€₹”€₹”€₹”€₹”€₹”€₹”€₹”€₹”€₹”€₹”€₹”€₹”€₹”€₹”€₹”€₹”€₹”€₹”€₹”€₹”€₹”€₹”€₹”€₹”€₹”€₹”€₹”€₹”€₹”€₹”€₹”€₹”€₹”€₹”€ */}
        <Animated.View style={[styles.section, { opacity: fadeAnim, transform: [{ translateY: slideAnim }] }]}>
          <Text style={styles.sectionTitle}>Variance Breakdown</Text>

          {/* Cumulative variance */}
          <View style={[
            styles.varianceCard,
            { backgroundColor: (stats?.cumulativeVariance || stats?.totalVariance || 0) >= 0 ? '#F0FDF4' : '#FEF2F2' },
          ]}>
            <View style={styles.varianceHeader}>
              <View style={[
                styles.varianceIconBg,
                { backgroundColor: (stats?.cumulativeVariance || stats?.totalVariance || 0) >= 0 ? '#DCFCE7' : '#FEE2E2' },
              ]}>
                {(stats?.cumulativeVariance || stats?.totalVariance || 0) >= 0
                  ? <TrendingUp size={24} color="#16A34A" strokeWidth={1.5} />
                  : <TrendingDown size={24} color="#DC2626" strokeWidth={1.5} />}
              </View>
              <View style={styles.varianceHeaderText}>
                <Text style={styles.varianceTitle}>Cumulative Variance</Text>
                <Text style={styles.varianceSubtitle}>Total variance across selected period</Text>
              </View>
            </View>
            <Text style={[
              styles.varianceAmount,
              { color: (stats?.cumulativeVariance || stats?.totalVariance || 0) > 0 ? '#DC2626' : '#16A34A' },
            ]}>
              {(stats?.cumulativeVariance || stats?.totalVariance || 0) > 0 ? '-'
                : (stats?.cumulativeVariance || stats?.totalVariance || 0) < 0 ? '+' : ''}
              ₹{Math.abs(stats?.cumulativeVariance || stats?.totalVariance || 0).toLocaleString()}
            </Text>
          </View>

          {/* Picklist + Counter Sales detail */}
          <View style={styles.varianceDetailGrid}>
            <VCard
              icon={<Package size={18} color="#6B7280" strokeWidth={1.5} />}
              title="Picklist"
              variance={stats?.varianceBreakdown?.picklist?.variance}
              expected={stats?.varianceBreakdown?.picklist?.expected}
              collected={stats?.varianceBreakdown?.picklist?.collected}
              creditGiven={stats?.varianceBreakdown?.picklist?.creditGiven}
              billCancelled={stats?.varianceBreakdown?.picklist?.billCancelled}
            />
            <VCard
              icon={<ShoppingCart size={18} color="#6B7280" strokeWidth={1.5} />}
              title="Counter Sales"
              variance={stats?.varianceBreakdown?.counterSales?.variance}
              expected={stats?.varianceBreakdown?.counterSales?.expected}
              collected={stats?.varianceBreakdown?.counterSales?.collected}
              creditGiven={stats?.varianceBreakdown?.counterSales?.creditGiven}
              billCancelled={stats?.varianceBreakdown?.counterSales?.billCancelled}
            />
          </View>

          {/* Bill Cancelled + Credit Given */}
          <View style={styles.varianceDetailGrid}>
            <View style={styles.varianceDetailCard}>
              <View style={styles.varianceDetailHeader}>
                <FileText size={18} color="#F59E0B" strokeWidth={1.5} />
                <Text style={styles.varianceDetailTitle}>Bill Cancelled</Text>
              </View>
              <Text style={styles.varianceDetailValueNeutral}>
                ₹{((stats?.varianceBreakdown?.picklist?.billCancelled || 0) + (stats?.varianceBreakdown?.counterSales?.billCancelled || 0)).toLocaleString()}
              </Text>
              <DRow label="Picklist" value={`₹${(stats?.varianceBreakdown?.picklist?.billCancelled || 0).toLocaleString()}`} />
              <DRow label="Counter"  value={`₹${(stats?.varianceBreakdown?.counterSales?.billCancelled || 0).toLocaleString()}`} />
            </View>
            <View style={styles.varianceDetailCard}>
              <View style={styles.varianceDetailHeader}>
                <CreditCard size={18} color="#8B5CF6" strokeWidth={1.5} />
                <Text style={styles.varianceDetailTitle}>Credit Given</Text>
              </View>
              <Text style={styles.varianceDetailValueNeutral}>
                ₹{((stats?.varianceBreakdown?.picklist?.creditGiven || 0) + (stats?.varianceBreakdown?.counterSales?.creditGiven || 0)).toLocaleString()}
              </Text>
              <DRow label="Picklist" value={`₹${(stats?.varianceBreakdown?.picklist?.creditGiven || 0).toLocaleString()}`} />
              <DRow label="Counter"  value={`₹${(stats?.varianceBreakdown?.counterSales?.creditGiven || 0).toLocaleString()}`} />
            </View>
          </View>
        </Animated.View>

        {/* ₹”€₹”€ Collection Methods ₹”€₹”€₹”€₹”€₹”€₹”€₹”€₹”€₹”€₹”€₹”€₹”€₹”€₹”€₹”€₹”€₹”€₹”€₹”€₹”€₹”€₹”€₹”€₹”€₹”€₹”€₹”€₹”€₹”€₹”€₹”€₹”€₹”€₹”€₹”€₹”€ */}
        <Animated.View style={[styles.section, { opacity: fadeAnim, transform: [{ translateY: slideAnim }] }]}>
          <Text style={styles.sectionTitle}>Collection Methods</Text>
          <View style={styles.methodsGrid}>
            {[
              { icon: <Banknote size={24} color="#16A34A" strokeWidth={1.5} />, value: formatCurrency(stats?.totalCashCollected || 0), label: 'Cash', pct: stats?.totalCashCollected },
              { icon: <FileText size={24} color="#2563EB" strokeWidth={1.5} />, value: formatCurrency(stats?.totalChequeCollected || 0), label: 'Cheque', pct: stats?.totalChequeCollected },
              { icon: <CreditCard size={24} color="#8B5CF6" strokeWidth={1.5} />, value: formatCurrency(stats?.totalCreditGiven || 0), label: 'Credit', pct: stats?.totalCreditGiven },
            ].map((m, i) => (
              <View key={i} style={styles.methodCard}>
                {m.icon}
                <Text style={styles.methodValue}>{m.value}</Text>
                <Text style={styles.methodLabel}>{m.label}</Text>
                <Text style={styles.methodPercent}>
                  {stats?.totalCollected > 0 ? `${((m.pct || 0) / stats.totalCollected * 100).toFixed(0)}%` : '0%'}
                </Text>
              </View>
            ))}
          </View>
        </Animated.View>

        <View style={styles.bottomPadding} />
      </ScrollView>

      {/* ₹”€₹”€ Fixed Bottom Navigation ₹”€₹”€₹”€₹”€₹”€₹”€₹”€₹”€₹”€₹”€₹”€₹”€₹”€₹”€₹”€₹”€₹”€₹”€₹”€₹”€₹”€₹”€₹”€₹”€₹”€₹”€₹”€₹”€₹”€₹”€₹”€ */}
      <View style={[styles.bottomNav, { paddingBottom: Math.max(insets.bottom, Platform.OS === 'ios' ? 28 : 12) }]}>
        <TouchableOpacity style={styles.bottomNavItem} onPress={() => navigation.navigate('Home')} activeOpacity={0.8}>
          <Home size={20} color="#6B7280" strokeWidth={1.5} />
          <Text style={styles.bottomNavText}>Home</Text>
        </TouchableOpacity>
        <TouchableOpacity style={[styles.bottomNavItem, styles.bottomNavItemActive]} activeOpacity={0.8}>
          <BarChart3 size={20} color="#000000" strokeWidth={1.75} />
          <Text style={[styles.bottomNavText, styles.bottomNavTextActive]}>Stats</Text>
        </TouchableOpacity>
        <TouchableOpacity style={styles.bottomNavItem} onPress={() => navigation.navigate('CollectionHistory')} activeOpacity={0.8}>
          <History size={20} color="#6B7280" strokeWidth={1.5} />
          <Text style={styles.bottomNavText}>History</Text>
        </TouchableOpacity>
        <TouchableOpacity style={styles.bottomNavItem} onPress={() => navigation.navigate('CreditReport')} activeOpacity={0.8}>
          <CreditCard size={20} color="#6B7280" strokeWidth={1.5} />
          <Text style={styles.bottomNavText}>Credit</Text>
        </TouchableOpacity>
      </View>
    </View>
  );
}

// ₹”€₹”€₹”€ Small reusable components ₹”€₹”€₹”€₹”€₹”€₹”€₹”€₹”€₹”€₹”€₹”€₹”€₹”€₹”€₹”€₹”€₹”€₹”€₹”€₹”€₹”€₹”€₹”€₹”€₹”€₹”€₹”€₹”€₹”€₹”€₹”€₹”€₹”€₹”€₹”€₹”€₹”€
function SCard({ icon, bg, value, label, large }) {
  return (
    <View style={styles.summaryCard}>
      <View style={[styles.summaryIcon, { backgroundColor: bg }]}>{icon}</View>
      <Text style={large ? styles.summaryValueLarge : styles.summaryValue}>{value}</Text>
      <Text style={styles.summaryLabel}>{label}</Text>
    </View>
  );
}

function VCard({ icon, title, variance, expected, collected, creditGiven, billCancelled }) {
  const v = variance || 0;
  const color = v > 0 ? '#DC2626' : '#16A34A';
  return (
    <View style={styles.varianceDetailCard}>
      <View style={styles.varianceDetailHeader}>
        {icon}
        <Text style={styles.varianceDetailTitle}>{title}</Text>
      </View>
      <Text style={[styles.varianceDetailValue, { color }]}>
        {v > 0 ? '-' : v < 0 ? '+' : ''}₹{Math.abs(v).toLocaleString()}
      </Text>
      <DRow label="Expected"  value={`₹${(expected  || 0).toLocaleString()}`} />
      <DRow label="Collected" value={`₹${(collected || 0).toLocaleString()}`} />
      {(creditGiven   || 0) > 0 && <DRow label="Credit"    value={`₹${(creditGiven   || 0).toLocaleString()}`} color="#8B5CF6" />}
      {(billCancelled || 0) > 0 && <DRow label="Cancelled" value={`₹${(billCancelled || 0).toLocaleString()}`} color="#F59E0B" />}
    </View>
  );
}

function DRow({ label, value, color }) {
  return (
    <View style={styles.varianceDetailRow}>
      <Text style={styles.varianceDetailLabel}>{label}</Text>
      <Text style={[styles.varianceDetailAmount, color ? { color } : null]}>{value}</Text>
    </View>
  );
}

// Table sub-header cell
function TH({ label, w, last }) {
  return (
    <View style={[styles.thCell, { width: w }, last ? { borderRightWidth: 0 } : null]}>
      <Text style={styles.thText}>{label}</Text>
    </View>
  );
}

// Table data cell
function TD({ children, w, color, bg, bold, last }) {
  return (
    <View style={[styles.tdCell, { width: w }, bg ? { backgroundColor: bg } : null, last ? { borderRightWidth: 0 } : null]}>
      <Text style={[styles.tdText, color ? { color } : null, bold ? { fontWeight: '700' } : null]}>
        {children}
      </Text>
    </View>
  );
}

// ₹”€₹”€₹”€ Styles ₹”€₹”€₹”€₹”€₹”€₹”€₹”€₹”€₹”€₹”€₹”€₹”€₹”€₹”€₹”€₹”€₹”€₹”€₹”€₹”€₹”€₹”€₹”€₹”€₹”€₹”€₹”€₹”€₹”€₹”€₹”€₹”€₹”€₹”€₹”€₹”€₹”€₹”€₹”€₹”€₹”€₹”€₹”€₹”€₹”€₹”€₹”€₹”€₹”€₹”€₹”€₹”€₹”€₹”€₹”€₹”€
const styles = StyleSheet.create({
  mainContainer: { flex: 1, backgroundColor: '#FFFFFF' },
  container:     { flex: 1 },
  scrollContent: { paddingBottom: 100 },
  loadingContainer: { flex: 1, justifyContent: 'center', alignItems: 'center', backgroundColor: '#FFFFFF' },
  loadingText: { marginTop: 16, fontSize: 14, color: '#6B7280', fontWeight: '500' },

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
  headerTitle:    { color: '#FFFFFF', fontSize: 24, fontWeight: '700', letterSpacing: -0.3 },
  headerSubtitle: { color: '#9CA3AF', fontSize: 14, marginTop: 4, fontWeight: '500' },
  headerIcon: {
    width: 48, height: 48, backgroundColor: 'rgba(255,255,255,0.15)',
    borderRadius: 14, justifyContent: 'center', alignItems: 'center',
  },

  // Date Filter Bar
  filterBar: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 12,
    gap: 8,
    backgroundColor: '#FFFFFF',
    borderBottomWidth: 1,
    borderBottomColor: '#F3F4F6',
  },
  filterIcon: { marginRight: 4 },
  filterBtn: {
    paddingHorizontal: 14, paddingVertical: 7,
    borderRadius: 20, borderWidth: 1, borderColor: '#E5E7EB',
    backgroundColor: '#FFFFFF',
  },
  filterBtnActive: { backgroundColor: '#000000', borderColor: '#000000' },
  filterBtnText:   { fontSize: 13, fontWeight: '600', color: '#6B7280' },
  filterBtnTextActive: { color: '#FFFFFF' },

  // Sections
  section: { paddingHorizontal: 16, marginTop: 24 },
  sectionHeader: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 16 },
  sectionTitle: { fontSize: 17, fontWeight: '700', color: '#000000', marginBottom: 16, letterSpacing: -0.2 },

  // Summary Grid
  summaryGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 12 },
  summaryCard: {
    width: '47%', backgroundColor: '#FFFFFF', padding: 18, borderRadius: 16,
    borderWidth: 1, borderColor: '#E5E7EB', alignItems: 'center',
  },
  summaryIcon:       { width: 48, height: 48, borderRadius: 14, justifyContent: 'center', alignItems: 'center', marginBottom: 12 },
  summaryValue:      { fontSize: 22, fontWeight: '700', color: '#000000', marginBottom: 4 },
  summaryValueLarge: { fontSize: 28, fontWeight: '700', color: '#000000', marginBottom: 4 },
  summaryLabel:      { fontSize: 12, color: '#6B7280', fontWeight: '500', textAlign: 'center' },

  // RGB Reconciliation table
  tblOuter: {
    backgroundColor: '#FFFFFF',
    borderRadius: 14,
    borderWidth: 1,
    borderColor: '#E5E7EB',
    overflow: 'hidden',
  },
  tblRow: { flexDirection: 'row' },
  tblHeaderGroup: { backgroundColor: '#1E293B' },
  tblHeaderSub:   { backgroundColor: '#334155' },
  tblGroupCell: {
    paddingVertical: 7,
    paddingHorizontal: 6,
    alignItems: 'center',
    borderRightWidth: 1,
    borderRightColor: 'rgba(255,255,255,0.15)',
  },
  tblGroupText: { fontSize: 11, fontWeight: '700', color: '#FFFFFF', textTransform: 'uppercase', letterSpacing: 0.4 },
  tblDataRow: { backgroundColor: '#FFFFFF', borderTopWidth: 1, borderTopColor: '#E5E7EB' },
  thCell: {
    paddingVertical: 7,
    paddingHorizontal: 5,
    alignItems: 'center',
    justifyContent: 'center',
    borderRightWidth: 1,
    borderRightColor: 'rgba(255,255,255,0.15)',
  },
  thText: { fontSize: 10, fontWeight: '600', color: '#CBD5E1', textTransform: 'uppercase', letterSpacing: 0.3, textAlign: 'center' },
  tdCell: {
    paddingVertical: 10,
    paddingHorizontal: 5,
    alignItems: 'center',
    justifyContent: 'center',
    borderRightWidth: 1,
    borderRightColor: '#F3F4F6',
  },
  tdText: { fontSize: 12, fontWeight: '500', color: '#374151', textAlign: 'center' },

  // Empty state  
  emptyCard: { backgroundColor: '#F9FAFB', borderRadius: 16, padding: 32, alignItems: 'center', borderWidth: 1, borderColor: '#E5E7EB' },
  emptyText: { fontSize: 13, color: '#9CA3AF', marginTop: 10, fontWeight: '500' },

  // Variance
  varianceCard: { borderRadius: 16, padding: 20, marginBottom: 16 },
  varianceHeader: { flexDirection: 'row', alignItems: 'center', gap: 14 },
  varianceIconBg: { width: 52, height: 52, borderRadius: 14, justifyContent: 'center', alignItems: 'center' },
  varianceHeaderText: { flex: 1 },
  varianceTitle:    { fontSize: 16, fontWeight: '700', color: '#000000' },
  varianceSubtitle: { fontSize: 13, color: '#6B7280', marginTop: 2 },
  varianceAmount:   { fontSize: 32, fontWeight: '700', marginTop: 16, textAlign: 'center' },

  varianceDetailGrid: { flexDirection: 'row', gap: 12, marginBottom: 12 },
  varianceDetailCard: { flex: 1, backgroundColor: '#FFFFFF', padding: 16, borderRadius: 14, borderWidth: 1, borderColor: '#E5E7EB' },
  varianceDetailHeader: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 10 },
  varianceDetailTitle:        { fontSize: 13, fontWeight: '600', color: '#374151' },
  varianceDetailValue:        { fontSize: 20, fontWeight: '700', marginBottom: 12 },
  varianceDetailValueNeutral: { fontSize: 20, fontWeight: '700', color: '#374151', marginBottom: 12 },
  varianceDetailRow:   { flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 4 },
  varianceDetailLabel: { fontSize: 12, color: '#6B7280' },
  varianceDetailAmount: { fontSize: 12, fontWeight: '600', color: '#374151' },

  // Collection Methods
  methodsGrid: { flexDirection: 'row', gap: 12 },
  methodCard: {
    flex: 1, backgroundColor: '#FFFFFF', padding: 18, borderRadius: 16,
    borderWidth: 1, borderColor: '#E5E7EB', alignItems: 'center',
  },
  methodValue:   { fontSize: 16, fontWeight: '700', color: '#000000', marginTop: 10 },
  methodLabel:   { fontSize: 12, color: '#6B7280', marginTop: 4, fontWeight: '500' },
  methodPercent: { fontSize: 11, color: '#9CA3AF', marginTop: 6, fontWeight: '600' },

  // Bottom Nav
  bottomNav: {
    position: 'absolute', bottom: 0, left: 0, right: 0,
    flexDirection: 'row', backgroundColor: '#FFFFFF',
    paddingVertical: 10, paddingBottom: Platform.OS === 'ios' ? 28 : 12,
    paddingHorizontal: 16, borderTopWidth: 1, borderTopColor: '#F3F4F6',
    shadowColor: '#000', shadowOffset: { width: 0, height: -4 }, shadowOpacity: 0.05, shadowRadius: 12, elevation: 8,
  },
  bottomNavItem:       { flex: 1, alignItems: 'center', paddingVertical: 8, gap: 4 },
  bottomNavItemActive: { backgroundColor: '#F3F4F6', borderRadius: 12, marginHorizontal: 4 },
  bottomNavText:       { fontSize: 11, color: '#6B7280', fontWeight: '500' },
  bottomNavTextActive: { color: '#000000', fontWeight: '600' },

  bottomPadding: { height: 40 },
});
