import React, { useState, useEffect, useCallback } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  RefreshControl,
  ActivityIndicator,
  TouchableOpacity,
  Platform,
  Dimensions,
  Modal,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { ArrowLeft, ChevronLeft, ChevronRight, RefreshCw, X } from 'lucide-react-native';
import api from '../services/api';
import { getStoredUser } from '../services/authService';

const { width } = Dimensions.get('window');

const formatCurrency = (amount) => `₹${Math.abs(amount || 0).toLocaleString('en-IN', { maximumFractionDigits: 2 })}`;
const formatQty = (qty) => {
  if (qty === 0 || qty === null || qty === undefined) return '0';
  const n = Math.abs(Number(qty) || 0);
  return n.toLocaleString('en-IN', { maximumFractionDigits: 2 });
};

const getTodayStr = () => new Date().toISOString().split('T')[0];

const formatShortDate = (dateStr) => {
  const d = new Date(dateStr + 'T00:00:00');
  const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  return `${d.getDate()} ${months[d.getMonth()]} ${d.getFullYear()}`;
};

const shiftDate = (dateStr, days) => {
  const d = new Date(dateStr + 'T00:00:00');
  d.setDate(d.getDate() + days);
  return d.toISOString().split('T')[0];
};

const MONTH_NAMES = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const DAY_HEADERS = ['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa'];

const getCalendarDays = (year, month) => {
  const firstDay = new Date(year, month, 1).getDay();
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const days = [];
  for (let i = 0; i < firstDay; i++) days.push(null);
  for (let d = 1; d <= daysInMonth; d++) days.push(d);
  return days;
};

const toDateStr = (year, month, day) => {
  return `${year}-${String(month + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
};

export default function DriverReconciliationScreen({ navigation }) {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [startDate, setStartDate] = useState(getTodayStr());
  const [endDate, setEndDate] = useState(getTodayStr());
  const [activePicker, setActivePicker] = useState(null); // 'start' | 'end' | null
  const [calendarMonth, setCalendarMonth] = useState(() => {
    const t = new Date(); return { year: t.getFullYear(), month: t.getMonth() };
  });
  const [stats, setStats] = useState(null);
  const [error, setError] = useState(null);

  useEffect(() => {
    loadUser();
  }, []);

  useEffect(() => {
    if (user?._id) {
      fetchStats();
    }
  }, [user, startDate, endDate]);

  const loadUser = async () => {
    try {
      const userData = await getStoredUser();
      setUser(userData);
    } catch (err) {
      console.error('Error loading user:', err);
    }
  };

  const fetchStats = async () => {
    try {
      setError(null);
      const response = await api.get('/cash-collections/rgb-stats/driver-wise', {
        params: {
          startDate: startDate,
          endDate: endDate,
          driverId: user._id,
        },
      });
      if (response.data.success && response.data.data?.drivers?.length > 0) {
        setStats(response.data.data.drivers[0]);
      } else {
        setStats(null);
      }
    } catch (err) {
      console.error('Error fetching reconciliation stats:', err);
      setError('Failed to load data');
      setStats(null);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  const onRefresh = useCallback(() => {
    setRefreshing(true);
    fetchStats();
  }, [user, startDate, endDate]);

  const goToday = () => {
    setStartDate(getTodayStr());
    setEndDate(getTodayStr());
  };

  const shiftActiveDateBack = (field) => {
    if (field === 'start') {
      const prev = shiftDate(startDate, -1);
      setStartDate(prev);
      if (prev > endDate) setEndDate(prev);
    } else {
      const prev = shiftDate(endDate, -1);
      if (prev >= startDate) setEndDate(prev);
    }
  };

  const shiftActiveDateForward = (field) => {
    const today = getTodayStr();
    if (field === 'start') {
      const next = shiftDate(startDate, 1);
      if (next <= today) {
        setStartDate(next);
        if (next > endDate) setEndDate(next);
      }
    } else {
      const next = shiftDate(endDate, 1);
      if (next <= today) setEndDate(next);
    }
  };

  const openPicker = (field) => {
    const dateStr = field === 'start' ? startDate : endDate;
    const d = new Date(dateStr + 'T00:00:00');
    setCalendarMonth({ year: d.getFullYear(), month: d.getMonth() });
    setActivePicker(field);
  };

  const selectCalendarDate = (day) => {
    const selected = toDateStr(calendarMonth.year, calendarMonth.month, day);
    const today = getTodayStr();
    if (selected > today) return;
    if (activePicker === 'start') {
      setStartDate(selected);
      if (selected > endDate) setEndDate(selected);
    } else {
      if (selected < startDate) return;
      setEndDate(selected);
    }
    setActivePicker(null);
  };

  const shiftCalendarMonth = (dir) => {
    setCalendarMonth(prev => {
      let m = prev.month + dir;
      let y = prev.year;
      if (m < 0) { m = 11; y--; }
      if (m > 11) { m = 0; y++; }
      return { year: y, month: m };
    });
  };

  // Derived values
  const dayShort = stats?.totalDayWiseShort || 0;
  const cumShort = stats?.latestCumulativeShort || 0;
  const cashSMDay = stats?.totalCashShortMore || 0;
  const cashSMCum = stats?.cumulativeCashShortMore || 0;
  const plLoadedQty = stats?.totalPicklistLoadedQty || 0;
  const counterSaleAmt = stats?.totalCounterSale || 0;
  const soldPL = stats?.totalPicklistSellQty || 0;
  const bcPL = stats?.picklistBillCancelItems || 0;
  const salesPL = Math.floor(soldPL) - Math.floor(bcPL);
  const csItems = stats?.totalCounterSaleItems || 0;
  const bcCS = stats?.csBillCancelItems || 0;
  const salesCS = Math.floor(csItems) - Math.floor(bcCS);
  const totalSale = salesPL + salesCS;

  const getShortColor = (val) => (val > 0 ? '#DC2626' : val < 0 ? '#16A34A' : '#6B7280');
  const getShortBg = (val) => (val > 0 ? '#FEF2F2' : val < 0 ? '#F0FDF4' : '#F9FAFB');

  if (loading && !stats) {
    return (
      <SafeAreaView style={styles.container} edges={['bottom']}>
        <View style={styles.loadingContainer}>
          <ActivityIndicator size="large" color="#000000" />
          <Text style={styles.loadingText}>Loading reconciliation...</Text>
        </View>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.container} edges={['bottom']}>
      {/* Header */}
      <View style={styles.header}>
        <TouchableOpacity onPress={() => navigation.goBack()} style={styles.backButton}>
          <ArrowLeft size={22} color="#000" strokeWidth={2} />
        </TouchableOpacity>
        {/* <Text style={styles.headerTitle}>My Reconciliation</Text> */}
        <TouchableOpacity onPress={onRefresh} style={styles.refreshButton}>
          <RefreshCw size={18} color="#000" strokeWidth={2} />
        </TouchableOpacity>
      </View>

      {/* Date Range Picker */}
      <View style={styles.dateRow}>
        {/* From Date */}
        <View style={styles.dateFieldGroup}>
          <TouchableOpacity onPress={() => shiftActiveDateBack('start')} style={styles.dateArrow}>
            <ChevronLeft size={18} color="#000" strokeWidth={2} />
          </TouchableOpacity>
          <TouchableOpacity onPress={() => openPicker('start')} style={styles.dateField}>
            <Text style={styles.dateFieldLabel}>FROM</Text>
            <Text style={[styles.dateFieldValue, activePicker === 'start' && { color: '#2563EB' }]}>{formatShortDate(startDate)}</Text>
          </TouchableOpacity>
          <TouchableOpacity
            onPress={() => shiftActiveDateForward('start')}
            style={[styles.dateArrow, startDate >= getTodayStr() && { opacity: 0.3 }]}
            disabled={startDate >= getTodayStr()}
          >
            <ChevronRight size={18} color="#000" strokeWidth={2} />
          </TouchableOpacity>
        </View>

        {/* Today button */}
        <TouchableOpacity onPress={goToday} style={styles.todayButton}>
          <Text style={styles.todayButtonText}>Today</Text>
        </TouchableOpacity>

        {/* To Date */}
        <View style={styles.dateFieldGroup}>
          <TouchableOpacity onPress={() => shiftActiveDateBack('end')} style={[styles.dateArrow, endDate <= startDate && { opacity: 0.3 }]} disabled={endDate <= startDate}>
            <ChevronLeft size={18} color="#000" strokeWidth={2} />
          </TouchableOpacity>
          <TouchableOpacity onPress={() => openPicker('end')} style={styles.dateField}>
            <Text style={styles.dateFieldLabel}>TO</Text>
            <Text style={[styles.dateFieldValue, activePicker === 'end' && { color: '#2563EB' }]}>{formatShortDate(endDate)}</Text>
          </TouchableOpacity>
          <TouchableOpacity
            onPress={() => shiftActiveDateForward('end')}
            style={[styles.dateArrow, endDate >= getTodayStr() && { opacity: 0.3 }]}
            disabled={endDate >= getTodayStr()}
          >
            <ChevronRight size={18} color="#000" strokeWidth={2} />
          </TouchableOpacity>
        </View>
      </View>

      {/* Calendar Modal */}
      <Modal visible={activePicker !== null} transparent animationType="fade" onRequestClose={() => setActivePicker(null)}>
        <TouchableOpacity style={styles.modalOverlay} activeOpacity={1} onPress={() => setActivePicker(null)}>
          <TouchableOpacity activeOpacity={1} style={styles.calendarCard} onPress={() => {}}>
            {/* Calendar Header */}
            <View style={styles.calendarHeader}>
              <TouchableOpacity onPress={() => shiftCalendarMonth(-1)} style={styles.calendarNavBtn}>
                <ChevronLeft size={20} color="#111827" strokeWidth={2} />
              </TouchableOpacity>
              <Text style={styles.calendarMonthText}>{MONTH_NAMES[calendarMonth.month]} {calendarMonth.year}</Text>
              <TouchableOpacity onPress={() => shiftCalendarMonth(1)} style={styles.calendarNavBtn}>
                <ChevronRight size={20} color="#111827" strokeWidth={2} />
              </TouchableOpacity>
            </View>
            {/* Day headers */}
            <View style={styles.calendarDayRow}>
              {DAY_HEADERS.map(d => (
                <Text key={d} style={styles.calendarDayHeader}>{d}</Text>
              ))}
            </View>
            {/* Day grid */}
            <View style={styles.calendarGrid}>
              {getCalendarDays(calendarMonth.year, calendarMonth.month).map((day, i) => {
                if (day === null) return <View key={`e${i}`} style={styles.calendarDayCell} />;
                const ds = toDateStr(calendarMonth.year, calendarMonth.month, day);
                const isToday = ds === getTodayStr();
                const isSelected = ds === (activePicker === 'start' ? startDate : endDate);
                const isFuture = ds > getTodayStr();
                const isBeforeStart = activePicker === 'end' && ds < startDate;
                const disabled = isFuture || isBeforeStart;
                return (
                  <TouchableOpacity
                    key={i}
                    style={[styles.calendarDayCell, isSelected && styles.calendarDaySelected, isToday && !isSelected && styles.calendarDayToday]}
                    onPress={() => selectCalendarDate(day)}
                    disabled={disabled}
                    activeOpacity={0.6}
                  >
                    <Text style={[
                      styles.calendarDayText,
                      isSelected && styles.calendarDayTextSelected,
                      isToday && !isSelected && styles.calendarDayTextToday,
                      disabled && { color: '#D1D5DB' },
                    ]}>{day}</Text>
                  </TouchableOpacity>
                );
              })}
            </View>
            {/* Close */}
            <TouchableOpacity onPress={() => setActivePicker(null)} style={styles.calendarCloseBtn}>
              <Text style={styles.calendarCloseBtnText}>Cancel</Text>
            </TouchableOpacity>
          </TouchableOpacity>
        </TouchableOpacity>
      </Modal>

      <ScrollView
        style={styles.scrollView}
        contentContainerStyle={styles.scrollContent}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor="#000" />}
        showsVerticalScrollIndicator={false}
      >
        {error && (
          <View style={styles.errorCard}>
            <Text style={styles.errorText}>{error}</Text>
          </View>
        )}

        {!stats && !error && (
          <View style={styles.emptyCard}>
            <Text style={styles.emptyTitle}>No Data</Text>
            <Text style={styles.emptySubtitle}>No reconciliation data for this date</Text>
          </View>
        )}

        {stats && (
          <>
            {/* ===== SUMMARY CARDS ===== */}
            <View style={styles.summaryGrid}>
              {/* RGB Day Short */}
              <View style={[styles.summaryCard, { backgroundColor: getShortBg(dayShort), borderColor: dayShort > 0 ? '#FECACA' : dayShort < 0 ? '#BBF7D0' : '#E5E7EB' }]}>
                <Text style={styles.summaryLabel}>RGB Day Short</Text>
                <Text style={[styles.summaryValue, { color: getShortColor(dayShort) }]}>
                  {dayShort !== 0 ? (dayShort > 0 ? '+' : '-') : ''}{formatQty(dayShort)}
                </Text>
              </View>
              {/* RGB Cumulative */}
              <View style={[styles.summaryCard, { backgroundColor: getShortBg(cumShort), borderColor: cumShort > 0 ? '#FECACA' : cumShort < 0 ? '#BBF7D0' : '#E5E7EB' }]}>
                <Text style={styles.summaryLabel}>RGB Cumulative</Text>
                <Text style={[styles.summaryValue, { color: getShortColor(cumShort) }]}>
                  {cumShort !== 0 ? (cumShort > 0 ? '+' : '-') : ''}{formatQty(cumShort)}
                </Text>
              </View>
              {/* Cash Short/More Day */}
              <View style={[styles.summaryCard, { backgroundColor: getShortBg(cashSMDay), borderColor: cashSMDay > 0 ? '#FECACA' : cashSMDay < 0 ? '#BBF7D0' : '#E5E7EB' }]}>
                <Text style={styles.summaryLabel}>Cash Short (Day)</Text>
                <Text style={[styles.summaryValue, { color: getShortColor(cashSMDay) }]}>
                  {formatCurrency(cashSMDay)}
                </Text>
              </View>
              {/* Cash Short/More Cumulative */}
              <View style={[styles.summaryCard, { backgroundColor: getShortBg(cashSMCum), borderColor: cashSMCum > 0 ? '#FECACA' : cashSMCum < 0 ? '#BBF7D0' : '#E5E7EB' }]}>
                <Text style={styles.summaryLabel}>Cash Short (Cumul)</Text>
                <Text style={[styles.summaryValue, { color: getShortColor(cashSMCum) }]}>
                  {formatCurrency(cashSMCum)}
                </Text>
              </View>
            </View>

            {/* PL Loaded + Counter Sale Row */}
            {/* <View style={styles.summaryRow}>
              <View style={[styles.summaryCard, styles.summaryCardWide, { backgroundColor: '#FFFFFF', borderColor: '#E5E7EB' }]}>
                <Text style={styles.summaryLabel}>Picklist Loaded Qty</Text>
                <Text style={[styles.summaryValue, { color: '#111827' }]}>{formatQty(plLoadedQty)}</Text>
              </View>
              <View style={[styles.summaryCard, styles.summaryCardWide, { backgroundColor: '#FFFFFF', borderColor: '#E5E7EB' }]}>
                <Text style={styles.summaryLabel}>Counter Sale Amt</Text>
                <Text style={[styles.summaryValue, { color: '#111827' }]}>{formatCurrency(counterSaleAmt)}</Text>
              </View>
            </View> */}

            {/* ===== SALE DETAILS ===== */}
            <View style={styles.sectionCard}>
              <Text style={styles.sectionTitle}>Picklist Sales</Text>
              <View style={styles.detailRow}>
                <Text style={styles.detailLabel}>Sold (PL)</Text>
                <Text style={styles.detailValue}>{formatQty(soldPL)}</Text>
              </View>
              <View style={styles.detailRow}>
                <Text style={styles.detailLabel}>Bill Cancel (PL)</Text>
                <Text style={[styles.detailValue, bcPL > 0 && { color: '#DC2626' }]}>{formatQty(bcPL)}</Text>
              </View>
              <View style={[styles.detailRow, styles.detailRowHighlight]}>
                <Text style={styles.detailLabelBold}>Net Sales PL</Text>
                <Text style={styles.detailValueBold}>{formatQty(salesPL)}</Text>
              </View>
            </View>

            <View style={styles.sectionCard}>
              <Text style={styles.sectionTitle}>Counter Sales</Text>
              <View style={styles.detailRow}>
                <Text style={styles.detailLabel}>CS Items</Text>
                <Text style={styles.detailValue}>{formatQty(csItems)}</Text>
              </View>
              <View style={styles.detailRow}>
                <Text style={styles.detailLabel}>Bill Cancel (CS)</Text>
                <Text style={[styles.detailValue, bcCS > 0 && { color: '#DC2626' }]}>{formatQty(bcCS)}</Text>
              </View>
              <View style={[styles.detailRow, styles.detailRowHighlight]}>
                <Text style={styles.detailLabelBold}>Net Sales CS</Text>
                <Text style={styles.detailValueBold}>{formatQty(salesCS)}</Text>
              </View>
            </View>

            {/* TOTAL SALE */}
            <View style={styles.totalCard}>
              <Text style={styles.totalLabel}>Total Sale (Qty)</Text>
              <Text style={styles.totalValue}>{formatQty(totalSale)}</Text>
            </View>
          </>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#F9FAFB',
  },
  loadingContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  loadingText: {
    marginTop: 12,
    fontSize: 14,
    color: '#6B7280',
  },
  // Header
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 12,
    backgroundColor: '#FFFFFF',
    borderBottomWidth: 1,
    borderBottomColor: '#E5E7EB',
  },
  backButton: {
    padding: 4,
  },
  headerTitle: {
    fontSize: 17,
    fontWeight: '700',
    color: '#111827',
  },
  refreshButton: {
    padding: 4,
  },
  // Date picker row
  dateRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 8,
    paddingVertical: 8,
    backgroundColor: '#FFFFFF',
    borderBottomWidth: 1,
    borderBottomColor: '#E5E7EB',
  },
  dateFieldGroup: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  dateField: {
    alignItems: 'center',
    paddingHorizontal: 4,
  },
  dateFieldLabel: {
    fontSize: 9,
    fontWeight: '700',
    color: '#9CA3AF',
    letterSpacing: 1,
    marginBottom: 1,
  },
  dateFieldValue: {
    fontSize: 12,
    fontWeight: '600',
    color: '#111827',
  },
  dateArrow: {
    padding: 4,
  },
  todayButton: {
    backgroundColor: '#111827',
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 6,
  },
  todayButtonText: {
    fontSize: 11,
    fontWeight: '700',
    color: '#FFFFFF',
  },
  // ScrollView
  scrollView: {
    flex: 1,
  },
  scrollContent: {
    padding: 16,
    paddingBottom: 32,
  },
  // Error / Empty
  errorCard: {
    backgroundColor: '#FEF2F2',
    borderWidth: 1,
    borderColor: '#FECACA',
    borderRadius: 10,
    padding: 16,
    alignItems: 'center',
  },
  errorText: {
    color: '#DC2626',
    fontSize: 14,
    fontWeight: '500',
  },
  emptyCard: {
    alignItems: 'center',
    paddingVertical: 48,
  },
  emptyTitle: {
    fontSize: 16,
    fontWeight: '700',
    color: '#9CA3AF',
    marginBottom: 4,
  },
  emptySubtitle: {
    fontSize: 13,
    color: '#9CA3AF',
  },
  // Summary grid (2x2)
  summaryGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
    marginBottom: 10,
  },
  summaryRow: {
    flexDirection: 'row',
    gap: 10,
    marginBottom: 16,
  },
  summaryCard: {
    width: (width - 42) / 2,
    borderWidth: 1,
    borderRadius: 10,
    padding: 12,
  },
  summaryCardWide: {
    flex: 1,
    width: undefined,
  },
  summaryLabel: {
    fontSize: 11,
    fontWeight: '600',
    color: '#6B7280',
    textTransform: 'uppercase',
    letterSpacing: 0.5,
    marginBottom: 4,
  },
  summaryValue: {
    fontSize: 20,
    fontWeight: '800',
  },
  // Section cards
  sectionCard: {
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E5E7EB',
    borderRadius: 10,
    padding: 14,
    marginBottom: 10,
  },
  sectionTitle: {
    fontSize: 13,
    fontWeight: '700',
    color: '#374151',
    textTransform: 'uppercase',
    letterSpacing: 0.5,
    marginBottom: 10,
    paddingBottom: 8,
    borderBottomWidth: 1,
    borderBottomColor: '#F3F4F6',
  },
  detailRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 6,
  },
  detailRowHighlight: {
    marginTop: 4,
    paddingTop: 8,
    borderTopWidth: 1,
    borderTopColor: '#E5E7EB',
  },
  detailLabel: {
    fontSize: 14,
    color: '#6B7280',
  },
  detailValue: {
    fontSize: 14,
    fontWeight: '600',
    color: '#111827',
  },
  detailLabelBold: {
    fontSize: 14,
    fontWeight: '700',
    color: '#111827',
  },
  detailValueBold: {
    fontSize: 16,
    fontWeight: '800',
    color: '#2563EB',
  },
  // Modal & Calendar
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.45)',
    justifyContent: 'center',
    alignItems: 'center',
  },
  calendarCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 14,
    padding: 16,
    width: width - 48,
    maxWidth: 360,
  },
  calendarHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 12,
  },
  calendarNavBtn: {
    padding: 6,
  },
  calendarMonthText: {
    fontSize: 16,
    fontWeight: '700',
    color: '#111827',
  },
  calendarDayRow: {
    flexDirection: 'row',
    marginBottom: 4,
  },
  calendarDayHeader: {
    flex: 1,
    textAlign: 'center',
    fontSize: 11,
    fontWeight: '700',
    color: '#9CA3AF',
  },
  calendarGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
  },
  calendarDayCell: {
    width: (width - 80) / 7,
    maxWidth: (360 - 32) / 7,
    aspectRatio: 1,
    justifyContent: 'center',
    alignItems: 'center',
    borderRadius: 20,
  },
  calendarDayText: {
    fontSize: 14,
    fontWeight: '500',
    color: '#111827',
  },
  calendarDaySelected: {
    backgroundColor: '#111827',
  },
  calendarDayTextSelected: {
    color: '#FFFFFF',
    fontWeight: '700',
  },
  calendarDayToday: {
    borderWidth: 1.5,
    borderColor: '#2563EB',
  },
  calendarDayTextToday: {
    color: '#2563EB',
    fontWeight: '700',
  },
  calendarCloseBtn: {
    alignItems: 'center',
    paddingVertical: 10,
    marginTop: 8,
  },
  calendarCloseBtnText: {
    fontSize: 14,
    fontWeight: '600',
    color: '#6B7280',
  },
  // Total card
  totalCard: {
    backgroundColor: '#111827',
    borderRadius: 10,
    padding: 16,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: 6,
  },
  totalLabel: {
    fontSize: 14,
    fontWeight: '700',
    color: '#D1D5DB',
    textTransform: 'uppercase',
    letterSpacing: 0.5,
  },
  totalValue: {
    fontSize: 22,
    fontWeight: '800',
    color: '#FFFFFF',
  },
});
