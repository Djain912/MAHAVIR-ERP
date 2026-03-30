import React, { useState, useEffect, useRef, useCallback } from 'react';
import {
  View, Text, StyleSheet, ScrollView, RefreshControl,
  ActivityIndicator, Animated, StatusBar, Platform, TouchableOpacity,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import {
  BarChart3, Wine, Banknote, Home, History, CreditCard,
  Calendar, ChevronLeft, ChevronRight, ShoppingCart, Package,
} from 'lucide-react-native';
import { getStoredUser } from '../services/authService';
import { getDriverRGBStats } from '../services/cashCollectionService';

const toISO = (d) => d.toISOString().split('T')[0];
const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const MONTHS = [
  'January','February','March','April','May','June',
  'July','August','September','October','November','December',
];

export default function StatsScreen({ navigation }) {
  const insets = useSafeAreaInsets();
  const [user, setUser] = useState(null);
  const [selectedDate, setSelectedDate] = useState(toISO(new Date()));
  const [showCalendar, setShowCalendar] = useState(false);
  const [dayStats, setDayStats] = useState(null);
  const [monthStats, setMonthStats] = useState(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const now = new Date();
  const [calMonth, setCalMonth] = useState(now.getMonth());
  const [calYear, setCalYear] = useState(now.getFullYear());

  const fadeAnim = useRef(new Animated.Value(0)).current;

  useEffect(() => { init(); }, []);

  useEffect(() => {
    if (!loading) {
      fadeAnim.setValue(0);
      Animated.timing(fadeAnim, { toValue: 1, duration: 400, useNativeDriver: true }).start();
    }
  }, [loading]);

  const init = async () => {
    const u = await getStoredUser();
    setUser(u);
    if (u) loadData(selectedDate, u);
  };

  const findMyStats = (res, uid) => {
    if (res.status !== 'fulfilled') return null;
    const arr = res.value.data?.drivers || [];
    return arr.find((d) => String(d.driverId) === String(uid)) || null;
  };

  const loadData = useCallback(async (date, u) => {
    try {
      const monthStart = date.substring(0, 7) + '-01';
      const [dayRes, monthRes] = await Promise.allSettled([
        getDriverRGBStats(u._id, date, date),
        getDriverRGBStats(u._id, monthStart, date),
      ]);
      setDayStats(findMyStats(dayRes, u._id));
      setMonthStats(findMyStats(monthRes, u._id));
    } catch (e) {
      console.error('Stats error:', e);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  const pickDate = (date) => {
    setSelectedDate(date);
    setShowCalendar(false);
    setLoading(true);
    setDayStats(null);
    setMonthStats(null);
    if (user) loadData(date, user);
  };

  const onRefresh = () => {
    setRefreshing(true);
    if (user) loadData(selectedDate, user);
  };

  /* ── Calendar helpers ─────────────────── */
  const daysIn = (m, y) => new Date(y, m + 1, 0).getDate();
  const firstDow = (m, y) => new Date(y, m, 1).getDay();
  const prevMo = () => {
    if (calMonth === 0) { setCalMonth(11); setCalYear(calYear - 1); }
    else setCalMonth(calMonth - 1);
  };
  const nextMo = () => {
    if (calMonth === 11) { setCalMonth(0); setCalYear(calYear + 1); }
    else setCalMonth(calMonth + 1);
  };

  /* ── Format helpers ───────────────────── */
  const fmtCur = (a) => {
    const v = Math.abs(a || 0);
    if (v >= 100000) return `\u20B9${(v / 100000).toFixed(1)}L`;
    if (v >= 1000) return `\u20B9${(v / 1000).toFixed(1)}K`;
    return `\u20B9${v.toLocaleString()}`;
  };
  const fmtQty = (n) => Math.abs(n || 0).toLocaleString('en-IN', { maximumFractionDigits: 2 });
  const fmtDate = (s) => {
    const d = new Date(s + 'T00:00:00');
    return `${d.getDate()} ${MONTHS[d.getMonth()].substring(0, 3)} ${d.getFullYear()}`;
  };

  /* ── Data extraction ──────────────────── */
  const hasAnyStats = !!(dayStats || monthStats);
  const dayShort = Number(dayStats?.totalDayWiseShort ?? 0) || 0;
  const cumShort = Number(dayStats?.latestCumulativeShort ?? monthStats?.latestCumulativeShort ?? 0) || 0;
  const cashDay  = Number(dayStats?.totalCashShortMore ?? 0) || 0;
  const cashCum  = Number(dayStats?.cumulativeCashShortMore ?? monthStats?.cumulativeCashShortMore ?? 0) || 0;
  const plSellQty  = Number(dayStats?.totalPicklistSellQty ?? 0) || 0;
  const plBCItems  = Number(dayStats?.picklistBillCancelItems ?? 0) || 0;
  const plNetQty   = Math.floor(plSellQty) - Math.floor(plBCItems);
  const csItems    = Number(dayStats?.totalCounterSaleItems ?? 0) || 0;
  const csBCItems  = Number(dayStats?.csBillCancelItems ?? 0) || 0;
  const csNetQty   = Math.floor(csItems) - Math.floor(csBCItems);
  const totalQty   = plNetQty + csNetQty;
  const mPlSellQty = Number(monthStats?.totalPicklistSellQty ?? 0) || 0;
  const mPlBC      = Number(monthStats?.picklistBillCancelItems ?? 0) || 0;
  const mCsItems   = Number(monthStats?.totalCounterSaleItems ?? 0) || 0;
  const mCsBC      = Number(monthStats?.csBillCancelItems ?? 0) || 0;
  const monthlyQty = (Math.floor(mPlSellQty) - Math.floor(mPlBC)) + (Math.floor(mCsItems) - Math.floor(mCsBC));

  const smLabel = (v) => (v > 0 ? 'Short' : v < 0 ? 'More' : '\u2014');
  const smColor = (v) => (v > 0 ? '#DC2626' : v < 0 ? '#16A34A' : '#6B7280');
  const smBg    = (v) => (v > 0 ? '#FEF2F2' : v < 0 ? '#F0FDF4' : '#F9FAFB');

  /* ── Loading ──────────────────────────── */
  if (loading && !refreshing) {
    return (
      <View style={st.loadBox}>
        <StatusBar barStyle="dark-content" backgroundColor="#FFFFFF" />
        <ActivityIndicator size="large" color="#000000" />
        <Text style={st.loadText}>Loading stats\u2026</Text>
      </View>
    );
  }

  /* ── Calendar grid ────────────────────── */
  const totalDays = daysIn(calMonth, calYear);
  const first = firstDow(calMonth, calYear);
  const cells = [];
  for (let i = 0; i < first; i++) cells.push(null);
  for (let i = 1; i <= totalDays; i++) cells.push(i);
  while (cells.length % 7) cells.push(null);
  const todayStr = toISO(new Date());

  return (
    <View style={st.root}>
      <StatusBar barStyle="light-content" backgroundColor="#000000" />

      <ScrollView
        style={st.scroll}
        contentContainerStyle={st.scrollPad}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} colors={['#000']} />}
        showsVerticalScrollIndicator={false}
      >
        {/* ── Header ───────────────────────── */}
        <View style={[st.header, { paddingTop: Platform.OS === 'android' ? (StatusBar.currentHeight || 0) + 16 : 56 }]}>
          <View>
            <Text style={st.hTitle}>Statistics</Text>
            <Text style={st.hSub}>{user?.name || 'Driver'}</Text>
          </View>
          <View style={st.hIcon}>
            <BarChart3 size={24} color="#FFF" strokeWidth={1.5} />
          </View>
        </View>

        {/* ── Date Selector ─────────────────── */}
        <TouchableOpacity style={st.dateBar} onPress={() => setShowCalendar(!showCalendar)} activeOpacity={0.7}>
          <Calendar size={18} color="#000" strokeWidth={1.5} />
          <Text style={st.dateText}>{fmtDate(selectedDate)}</Text>
          <Text style={st.dateArrow}>{showCalendar ? '\u25B2' : '\u25BC'}</Text>
        </TouchableOpacity>

        {/* ── Calendar ──────────────────────── */}
        {showCalendar && (
          <View style={st.cal}>
            <View style={st.calNav}>
              <TouchableOpacity onPress={prevMo} hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}>
                <ChevronLeft size={22} color="#000" strokeWidth={2} />
              </TouchableOpacity>
              <Text style={st.calTitle}>{MONTHS[calMonth]} {calYear}</Text>
              <TouchableOpacity onPress={nextMo} hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}>
                <ChevronRight size={22} color="#000" strokeWidth={2} />
              </TouchableOpacity>
            </View>
            <View style={st.calDays}>
              {DAYS.map((d) => <Text key={d} style={st.calDayLabel}>{d}</Text>)}
            </View>
            <View style={st.calGrid}>
              {cells.map((day, i) => {
                if (!day) return <View key={`e${i}`} style={st.calCell} />;
                const ds = `${calYear}-${String(calMonth + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
                const sel = ds === selectedDate;
                const isTd = ds === todayStr;
                return (
                  <TouchableOpacity
                    key={i}
                    style={[st.calCell, sel && st.calSel, isTd && !sel && st.calToday]}
                    onPress={() => pickDate(ds)}
                    activeOpacity={0.6}
                  >
                    <Text style={[st.calNum, sel && st.calNumSel, isTd && !sel && st.calNumToday]}>{day}</Text>
                  </TouchableOpacity>
                );
              })}
            </View>
          </View>
        )}

        {/* ── No data ──────────────────────── */}
        {!hasAnyStats && (
          <View style={st.empty}>
            <Wine size={36} color="#D1D5DB" strokeWidth={1} />
            <Text style={st.emptyText}>No data for {fmtDate(selectedDate)}</Text>
          </View>
        )}

        {hasAnyStats && (
          <Animated.View style={{ opacity: fadeAnim }}>
            {/* ── RGB Short / More ─────────────── */}
            <View style={st.section}>
              <View style={st.secHead}>
                <Wine size={18} color="#000" strokeWidth={1.5} />
                <Text style={st.secTitle}>RGB Short / More</Text>
              </View>
              <View style={st.row}>
                <View style={[st.card, { backgroundColor: smBg(dayShort) }]}>
                  <Text style={st.cardLabel}>DAY</Text>
                  <Text style={[st.cardVal, { color: smColor(dayShort) }]}>{fmtQty(dayShort)}</Text>
                  <Text style={[st.cardTag, { color: smColor(dayShort) }]}>{smLabel(dayShort)}</Text>
                </View>
                <View style={[st.card, { backgroundColor: smBg(cumShort) }]}>
                  <Text style={st.cardLabel}>CUMULATIVE</Text>
                  <Text style={[st.cardVal, { color: smColor(cumShort) }]}>{fmtQty(cumShort)}</Text>
                  <Text style={[st.cardTag, { color: smColor(cumShort) }]}>{smLabel(cumShort)}</Text>
                </View>
              </View>
            </View>

            {/* ── Cash Short / More ────────────── */}
            <View style={st.section}>
              <View style={st.secHead}>
                <Banknote size={18} color="#000" strokeWidth={1.5} />
                <Text style={st.secTitle}>Cash Short / More</Text>
              </View>
              <View style={st.row}>
                <View style={[st.card, { backgroundColor: smBg(cashDay) }]}>
                  <Text style={st.cardLabel}>DAY</Text>
                  <Text style={[st.cardVal, { color: smColor(cashDay) }]}>{fmtCur(cashDay)}</Text>
                  <Text style={[st.cardTag, { color: smColor(cashDay) }]}>{smLabel(cashDay)}</Text>
                </View>
                <View style={[st.card, { backgroundColor: smBg(cashCum) }]}>
                  <Text style={st.cardLabel}>CUMULATIVE</Text>
                  <Text style={[st.cardVal, { color: smColor(cashCum) }]}>{fmtCur(cashCum)}</Text>
                  <Text style={[st.cardTag, { color: smColor(cashCum) }]}>{smLabel(cashCum)}</Text>
                </View>
              </View>
            </View>

            {/* ── Sales (Qty) ─────────────────── */}
            <View style={st.section}>
              <View style={st.secHead}>
                <ShoppingCart size={18} color="#000" strokeWidth={1.5} />
                <Text style={st.secTitle}>Sales (Qty)</Text>
              </View>

              {/* PL & CS side by side */}
              <View style={st.row}>
                <View style={[st.saleCard, { borderLeftColor: '#2563EB' }]}>
                  <View style={st.saleTop}>
                    <Package size={16} color="#2563EB" strokeWidth={1.5} />
                    <Text style={st.saleLabel}>Picklist</Text>
                  </View>
                  <Text style={[st.saleQty, { color: '#2563EB' }]}>{fmtQty(plNetQty)}</Text>
                  {plBCItems > 0 && (
                    <Text style={st.saleSub}>Sold {fmtQty(plSellQty)} • BC {fmtQty(plBCItems)}</Text>
                  )}
                </View>
                <View style={[st.saleCard, { borderLeftColor: '#7C3AED' }]}>
                  <View style={st.saleTop}>
                    <ShoppingCart size={16} color="#7C3AED" strokeWidth={1.5} />
                    <Text style={st.saleLabel}>Counter Sale</Text>
                  </View>
                  <Text style={[st.saleQty, { color: '#7C3AED' }]}>{fmtQty(csNetQty)}</Text>
                  {csBCItems > 0 && (
                    <Text style={st.saleSub}>Items {fmtQty(csItems)} • BC {fmtQty(csBCItems)}</Text>
                  )}
                </View>
              </View>

              {/* Total & Monthly total */}
              <View style={st.totalBar}>
                <View style={st.totalItem}>
                  <Text style={st.totalLabel}>TODAY’S TOTAL</Text>
                  <Text style={st.totalVal}>{fmtQty(totalQty)}</Text>
                </View>
                <View style={st.totalDiv} />
                <View style={st.totalItem}>
                  <Text style={st.totalLabel}>MONTHLY TOTAL</Text>
                  <Text style={[st.totalVal, { color: '#059669' }]}>{fmtQty(monthlyQty)}</Text>
                </View>
              </View>
            </View>
          </Animated.View>
        )}

        <View style={{ height: 100 }} />
      </ScrollView>

      {/* ── Bottom Nav ─────────────────────── */}
      <View style={[st.nav, { paddingBottom: Math.max(insets.bottom, Platform.OS === 'ios' ? 28 : 12) }]}>
        <TouchableOpacity style={st.navBtn} onPress={() => navigation.navigate('Home')} activeOpacity={0.8}>
          <Home size={20} color="#6B7280" strokeWidth={1.5} />
          <Text style={st.navLabel}>Home</Text>
        </TouchableOpacity>
        <TouchableOpacity style={[st.navBtn, st.navBtnOn]} activeOpacity={0.8}>
          <BarChart3 size={20} color="#000" strokeWidth={1.75} />
          <Text style={[st.navLabel, st.navLabelOn]}>Stats</Text>
        </TouchableOpacity>
        <TouchableOpacity style={st.navBtn} onPress={() => navigation.navigate('CollectionHistory')} activeOpacity={0.8}>
          <History size={20} color="#6B7280" strokeWidth={1.5} />
          <Text style={st.navLabel}>History</Text>
        </TouchableOpacity>
        <TouchableOpacity style={st.navBtn} onPress={() => navigation.navigate('CreditReport')} activeOpacity={0.8}>
          <CreditCard size={20} color="#6B7280" strokeWidth={1.5} />
          <Text style={st.navLabel}>Credit</Text>
        </TouchableOpacity>
      </View>
    </View>
  );
}

/* ─── Styles ──────────────────────────────────── */
const st = StyleSheet.create({
  root: { flex: 1, backgroundColor: '#FFF' },
  scroll: { flex: 1 },
  scrollPad: { paddingBottom: 100 },
  loadBox: { flex: 1, justifyContent: 'center', alignItems: 'center', backgroundColor: '#FFF' },
  loadText: { marginTop: 16, fontSize: 14, color: '#6B7280', fontWeight: '500' },

  /* Header */
  header: {
    backgroundColor: '#000', paddingHorizontal: 20, paddingBottom: 24,
    flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center',
    borderBottomLeftRadius: 24, borderBottomRightRadius: 24,
  },
  hTitle: { color: '#FFF', fontSize: 24, fontWeight: '700', letterSpacing: -0.3 },
  hSub: { color: '#9CA3AF', fontSize: 14, marginTop: 4, fontWeight: '500' },
  hIcon: {
    width: 48, height: 48, backgroundColor: 'rgba(255,255,255,0.15)',
    borderRadius: 14, justifyContent: 'center', alignItems: 'center',
  },

  /* Date bar */
  dateBar: {
    flexDirection: 'row', alignItems: 'center', marginHorizontal: 16,
    marginTop: 16, padding: 14, backgroundColor: '#F9FAFB',
    borderRadius: 14, borderWidth: 1, borderColor: '#E5E7EB', gap: 10,
  },
  dateText: { flex: 1, fontSize: 16, fontWeight: '600', color: '#000' },
  dateArrow: { fontSize: 12, color: '#6B7280' },

  /* Calendar */
  cal: {
    marginHorizontal: 16, marginTop: 8, padding: 16,
    backgroundColor: '#FFF', borderRadius: 16,
    borderWidth: 1, borderColor: '#E5E7EB',
    shadowColor: '#000', shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.06, shadowRadius: 8, elevation: 3,
  },
  calNav: {
    flexDirection: 'row', alignItems: 'center',
    justifyContent: 'space-between', marginBottom: 16,
  },
  calTitle: { fontSize: 16, fontWeight: '700', color: '#000' },
  calDays: { flexDirection: 'row', marginBottom: 8 },
  calDayLabel: { flex: 1, textAlign: 'center', fontSize: 12, fontWeight: '600', color: '#9CA3AF' },
  calGrid: { flexDirection: 'row', flexWrap: 'wrap' },
  calCell: { width: '14.28%', aspectRatio: 1, justifyContent: 'center', alignItems: 'center' },
  calSel: { backgroundColor: '#000', borderRadius: 20 },
  calToday: { borderWidth: 1.5, borderColor: '#000', borderRadius: 20 },
  calNum: { fontSize: 14, fontWeight: '500', color: '#374151' },
  calNumSel: { color: '#FFF', fontWeight: '700' },
  calNumToday: { color: '#000', fontWeight: '700' },

  /* Empty */
  empty: { alignItems: 'center', paddingVertical: 48, marginTop: 24 },
  emptyText: { fontSize: 14, color: '#9CA3AF', marginTop: 12, fontWeight: '500' },

  /* Section */
  section: { paddingHorizontal: 16, marginTop: 24 },
  secHead: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 14 },
  secTitle: { fontSize: 17, fontWeight: '700', color: '#000', letterSpacing: -0.2 },

  /* Cards */
  row: { flexDirection: 'row', gap: 12 },
  card: {
    flex: 1, padding: 18, borderRadius: 16,
    borderWidth: 1, borderColor: '#E5E7EB', alignItems: 'center',
  },
  cardLabel: {
    fontSize: 11, fontWeight: '700', color: '#6B7280',
    letterSpacing: 0.8, marginBottom: 8,
  },
  cardVal: { fontSize: 26, fontWeight: '800' },
  cardValLg: { fontSize: 24, fontWeight: '800' },
  cardTag: {
    fontSize: 11, fontWeight: '700', marginTop: 6,
    letterSpacing: 0.3, textTransform: 'uppercase',
  },
  cardIco: { flexDirection: 'row', alignItems: 'center', gap: 6, marginBottom: 8 },

  /* Sale cards */
  saleCard: {
    flex: 1, padding: 16, borderRadius: 14,
    backgroundColor: '#FAFAFA', borderWidth: 1, borderColor: '#E5E7EB',
    borderLeftWidth: 4,
  },
  saleTop: { flexDirection: 'row', alignItems: 'center', gap: 6, marginBottom: 10 },
  saleLabel: { fontSize: 13, fontWeight: '600', color: '#374151' },
  saleQty: { fontSize: 30, fontWeight: '800' },
  saleSub: { fontSize: 11, color: '#9CA3AF', fontWeight: '500', marginTop: 6 },

  /* Total bar */
  totalBar: {
    flexDirection: 'row', alignItems: 'center', marginTop: 14,
    backgroundColor: '#111827', borderRadius: 16, padding: 20,
  },
  totalItem: { flex: 1, alignItems: 'center' },
  totalDiv: { width: 1, height: 36, backgroundColor: 'rgba(255,255,255,0.2)' },
  totalLabel: { fontSize: 10, fontWeight: '700', color: '#9CA3AF', letterSpacing: 0.8, marginBottom: 6 },
  totalVal: { fontSize: 24, fontWeight: '800', color: '#FFFFFF' },

  /* Nav */
  nav: {
    position: 'absolute', bottom: 0, left: 0, right: 0,
    flexDirection: 'row', backgroundColor: '#FFF',
    paddingVertical: 10, paddingHorizontal: 16,
    borderTopWidth: 1, borderTopColor: '#F3F4F6',
    shadowColor: '#000', shadowOffset: { width: 0, height: -4 },
    shadowOpacity: 0.05, shadowRadius: 12, elevation: 8,
  },
  navBtn: { flex: 1, alignItems: 'center', paddingVertical: 8, gap: 4 },
  navBtnOn: { backgroundColor: '#F3F4F6', borderRadius: 12, marginHorizontal: 4 },
  navLabel: { fontSize: 11, color: '#6B7280', fontWeight: '500' },
  navLabelOn: { color: '#000', fontWeight: '600' },
});
