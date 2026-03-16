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
import { SafeAreaView } from 'react-native-safe-area-context';
import {
  Wine, CheckCircle, Package, Receipt, CreditCard,
  AlertCircle, FileX, Banknote,
} from 'lucide-react-native';
import { getCollectionById, getDriverCollections } from '../services/cashCollectionService';
import { getStoredUser } from '../services/authService';

export default function CollectionDetailsScreen({ route }) {
  const { collectionId } = route.params;
  const [collection, setCollection] = useState(null);
  const [computedCumulativeVariance, setComputedCumulativeVariance] = useState(null);
  const [computedRGBCumulative, setComputedRGBCumulative] = useState(null);
  const [loading, setLoading] = useState(true);
  const fadeAnim = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    loadDetails();
    Animated.timing(fadeAnim, { toValue: 1, duration: 400, useNativeDriver: true }).start();
  }, []);

  const loadDetails = async () => {
    try {
      const response = await getCollectionById(collectionId);
      const collectionData = response.data;
      setCollection(collectionData);

      const userData = await getStoredUser();
      if (userData?._id) {
        const historyResponse = await getDriverCollections(userData._id);
        const history = historyResponse?.data || [];

        if (history.length > 0) {
          const oldestFirst = [...history].reverse();
          let runningCash = 0;
          let runningRGB = 0;

          for (const item of oldestFirst) {
            const dayVariance = computePicklistVariance(item);
            const rgbDay = Number(item?.rgbCalculation?.dayWiseShort ?? item?.totalDayWiseShort ?? 0) || 0;

            runningCash += dayVariance;
            runningRGB += rgbDay;

            if (item?._id === collectionData?._id) {
              setComputedCumulativeVariance(runningCash);
              setComputedRGBCumulative(runningRGB);
              break;
            }
          }
        }
      }
    } catch (error) {
      console.error('Error loading collection details:', error);
    } finally {
      setLoading(false);
    }
  };

  // ─── Helpers ───────────────────────────────────────────────────
  const fmt = (n) =>
    `₹${Math.abs(n || 0).toLocaleString('en-IN', { maximumFractionDigits: 2 })}`;

  const computePicklistVariance = (c) => {
    const pl = c.picklistCollection;
    const co = c.commonCollection;
    if (!pl) return c.variance || 0;
    const expected  = pl.expectedAmount || 0;
    const cash      = pl.cashCollection?.totalCash || 0;
    const cheque    = pl.chequeAmount || 0;
    const credit    = pl.creditAmount || 0;
    const billCancel = pl.totalBillCancelAmount || 0;
    const expenses  = co?.totalExpenseAmount || co?.dailyExpenseAmount || 0;
    return expected - (billCancel + cash + cheque + credit + expenses);
  };

  const getVarianceColor = (v) => {
    if (v === 0) return '#16A34A';
    return v > 0 ? '#DC2626' : '#16A34A';
  };
  const getVarianceLabel = (v) => (v > 0 ? 'SHORT' : v < 0 ? 'EXTRA' : 'BALANCED');

  const getStatusBadge = (status) => {
    const map = {
      Submitted:  { bg: '#FEF3C7', color: '#92400E' },
      Verified:   { bg: '#DBEAFE', color: '#1E40AF' },
      Reconciled: { bg: '#DCFCE7', color: '#166534' },
    };
    const st = map[status] || map.Submitted;
    return (
      <View style={[badge.wrap, { backgroundColor: st.bg }]}>
        <Text style={[badge.text, { color: st.color }]}>{status}</Text>
      </View>
    );
  };

  // ─── Early returns ─────────────────────────────────────────────
  if (loading) {
    return (
      <View style={s.center}>
        <ActivityIndicator size="large" color="#000000" />
      </View>
    );
  }
  if (!collection) {
    return (
      <View style={s.center}>
        <Text>Collection not found</Text>
      </View>
    );
  }

  // ─── Derived values ────────────────────────────────────────────
  const pl        = collection.picklistCollection || {};
  const co        = collection.commonCollection  || {};
  const plCash    = pl.cashCollection            || {};

  const expected   = pl.expectedAmount          || collection.expectedCash       || 0;
  const cash       = plCash.totalCash           || collection.totalCashCollected  || 0;
  const cheque     = pl.chequeAmount            || collection.totalChequeReceived  || 0;
  const credit     = pl.creditAmount            || collection.totalCreditGiven     || 0;
  const billCancel = pl.totalBillCancelAmount   || 0;
  const expenses   = co.totalExpenseAmount      || co.dailyExpenseAmount           || 0;

  const billCancelItems     = pl.billCancelItems          || [];
  const expenseItems        = co.expenses                 || [];
  const creditReceivedCash  = co.creditReceivedCash       || 0;
  const creditReceivedCheque = co.creditReceivedCheque    || 0;
  const bounceReceivedCash  = co.bounceReceivedCash       || 0;
  const bounceReceivedCheque = co.bounceReceivedCheque    || 0;

  const picklistVariance  = computePicklistVariance(collection);
  const cumulativeVariance =
    computedCumulativeVariance ??
    collection.cumulativeVariance ??
    collection.grandTotals?.cumulativeVariance ??
    0;
  const rgbDayShort = Number(collection?.rgbCalculation?.dayWiseShort ?? collection?.totalDayWiseShort ?? 0) || 0;
  const resolvedRgbCumulativeShort = Number(
    collection?.rgbCalculation?.cumulativeShort ?? collection?.totalCumulativeShort ?? 0
  );
  const rgbCumulativeShort =
    computedRGBCumulative ??
    (Number.isFinite(resolvedRgbCumulativeShort) ? resolvedRgbCumulativeShort : 0);

  // Denominations – prefer picklistCollection, fall back to root
  const denominations = plCash.denominations || collection.denominations || [];
  const coins         = plCash.coins          || collection.coins          || 0;

  const totalAccounted = cash + cheque + credit + billCancel + expenses;

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: '#F9FAFB' }} edges={['bottom']}>
    <Animated.ScrollView
      style={[s.container, { opacity: fadeAnim }]}
      contentContainerStyle={{ paddingBottom: 30 }}
    >
      <StatusBar barStyle="dark-content" backgroundColor="#FFFFFF" />

      {/* ── 1. Header card ──────────────────────────────────────── */}
      <View style={s.card}>
        <View style={s.headerRow}>
          <View style={{ flex: 1, marginRight: 12 }}>
            <Text style={s.dateText}>
              {new Date(collection.collectionDate).toLocaleDateString('en-IN', {
                weekday: 'long', day: 'numeric', month: 'long', year: 'numeric',
              })}
            </Text>
            <Text style={s.timeText}>
              Submitted at {new Date(collection.createdAt).toLocaleTimeString('en-IN')}
            </Text>
          </View>
          {getStatusBadge(collection.status)}
        </View>
      </View>

      {/* ── 2. Picklist Breakdown ────────────────────────────────── */}
      <View style={s.card}>
        <View style={s.cardTitleRow}>
          <Package size={18} color="#374151" strokeWidth={1.75} />
          <Text style={s.cardTitleInRow}>Picklist Breakdown</Text>
        </View>

        <View style={s.breakdownBox}>
          {/* Expected */}
          <View style={s.bRow}>
            <Text style={s.bLabel}>Expected</Text>
            <Text style={[s.bValue, { fontWeight: '700', color: '#000000' }]}>{fmt(expected)}</Text>
          </View>

          <View style={s.bDivider} />

          {/* Cash */}
          <View style={s.bRow}>
            <Text style={s.bLabel}>Cash Collected</Text>
            <Text style={[s.bValue, { color: '#059669' }]}>{fmt(cash)}</Text>
          </View>

          {/* Cheque */}
          {cheque > 0 && (
            <View style={s.bRow}>
              <Text style={s.bLabel}>Cheque</Text>
              <Text style={[s.bValue, { color: '#2563EB' }]}>{fmt(cheque)}</Text>
            </View>
          )}

          {/* Credit */}
          {credit > 0 && (
            <View style={s.bRow}>
              <Text style={s.bLabel}>Credit Given</Text>
              <Text style={[s.bValue, { color: '#8B5CF6' }]}>{fmt(credit)}</Text>
            </View>
          )}

          {/* Bill Cancel */}
          {billCancel > 0 && (
            <View style={s.bRow}>
              <Text style={s.bLabel}>Bill Cancelled</Text>
              <Text style={[s.bValue, { color: '#F59E0B' }]}>{fmt(billCancel)}</Text>
            </View>
          )}

          {/* Expenses */}
          {expenses > 0 && (
            <View style={s.bRow}>
              <Text style={s.bLabel}>Total Expenses</Text>
              <Text style={[s.bValue, { color: '#F97316' }]}>{fmt(expenses)}</Text>
            </View>
          )}

          <View style={s.bDivider} />

          {/* Total accounted */}
          <View style={s.bRow}>
            <Text style={[s.bLabel, { fontWeight: '700', color: '#374151' }]}>Total Accounted</Text>
            <Text style={[s.bValue, { fontWeight: '700', color: '#374151' }]}>{fmt(totalAccounted)}</Text>
          </View>

          {/* Variance strip */}
          <View style={[
            s.varianceStrip,
            {
              backgroundColor:
                picklistVariance === 0 ? '#F0FDF4'
                : Math.abs(picklistVariance) < 100 ? '#FFFBEB'
                : picklistVariance > 0 ? '#FEF2F2' : '#F0FDF4',
            },
          ]}>
            <Text style={s.varianceStripLabel}>
              Variance  {picklistVariance !== 0 ? `(${getVarianceLabel(picklistVariance)})` : '(BALANCED)'}
            </Text>
            <Text style={[s.varianceStripValue, { color: getVarianceColor(picklistVariance) }]}>
              {fmt(Math.abs(picklistVariance))}
            </Text>
          </View>
        </View>
      </View>

      {/* ── 3. Bill Cancel Items ─────────────────────────────────── */}
      {billCancelItems.length > 0 && (
        <View style={s.card}>
          <View style={s.cardTitleRow}>
            <FileX size={18} color="#F59E0B" strokeWidth={1.75} />
            <Text style={s.cardTitleInRow}>Bill Cancelled Items ({billCancelItems.length})</Text>
          </View>
          {billCancelItems.map((item, i) => (
            <View key={i} style={s.itemRow}>
              <View style={{ flex: 1 }}>
                <Text style={s.itemName}>{item.productName || item.name || `Item ${i + 1}`}</Text>
                {(item.quantity > 0) && (
                  <Text style={s.itemSub}>Qty: {item.quantity}</Text>
                )}
              </View>
              <Text style={[s.itemValue, { color: '#F59E0B' }]}>
                {fmt(item.total || item.amount || item.totalAmount || 0)}
              </Text>
            </View>
          ))}
          <View style={s.itemTotalRow}>
            <Text style={s.itemTotalLabel}>Total Bill Cancelled</Text>
            <Text style={s.itemTotalValue}>{fmt(billCancel)}</Text>
          </View>
        </View>
      )}

      {/* ── 4. Expense Items ─────────────────────────────────────── */}
      {expenseItems.length > 0 && (
        <View style={s.card}>
          <View style={s.cardTitleRow}>
            <Receipt size={18} color="#F97316" strokeWidth={1.75} />
            <Text style={s.cardTitleInRow}>Expenses ({expenseItems.length})</Text>
          </View>
          {expenseItems.map((exp, i) => (
            <View key={i} style={s.itemRow}>
              <View style={{ flex: 1 }}>
                <Text style={s.itemName}>{exp.category || exp.description || `Expense ${i + 1}`}</Text>
                {exp.description && exp.category && (
                  <Text style={s.itemSub}>{exp.description}</Text>
                )}
              </View>
              <Text style={[s.itemValue, { color: '#F97316' }]}>{fmt(exp.amount || 0)}</Text>
            </View>
          ))}
          <View style={s.itemTotalRow}>
            <Text style={s.itemTotalLabel}>Total Expenses</Text>
            <Text style={s.itemTotalValue}>{fmt(expenses)}</Text>
          </View>
        </View>
      )}

      {/* ── 5. Credit Received ───────────────────────────────────── */}
      {(creditReceivedCash > 0 || creditReceivedCheque > 0) && (
        <View style={s.card}>
          <View style={s.cardTitleRow}>
            <CreditCard size={18} color="#059669" strokeWidth={1.75} />
            <Text style={s.cardTitleInRow}>Credit Received</Text>
          </View>
          {creditReceivedCash > 0 && (
            <View style={s.payRow}>
              <Text style={s.payLabel}>Cash</Text>
              <Text style={[s.payValue, { color: '#059669' }]}>{fmt(creditReceivedCash)}</Text>
            </View>
          )}
          {creditReceivedCheque > 0 && (
            <View style={s.payRow}>
              <Text style={s.payLabel}>Cheque</Text>
              <Text style={[s.payValue, { color: '#2563EB' }]}>{fmt(creditReceivedCheque)}</Text>
            </View>
          )}
          <View style={s.payRowTotal}>
            <Text style={s.payTotalLabel}>Total Received</Text>
            <Text style={s.payTotalValue}>{fmt(creditReceivedCash + creditReceivedCheque)}</Text>
          </View>
        </View>
      )}

      {/* ── 6. Bounce Received ───────────────────────────────────── */}
      {(bounceReceivedCash > 0 || bounceReceivedCheque > 0) && (
        <View style={s.card}>
          <View style={s.cardTitleRow}>
            <AlertCircle size={18} color="#DC2626" strokeWidth={1.75} />
            <Text style={s.cardTitleInRow}>Bounce Received</Text>
          </View>
          {bounceReceivedCash > 0 && (
            <View style={s.payRow}>
              <Text style={s.payLabel}>Cash</Text>
              <Text style={[s.payValue, { color: '#059669' }]}>{fmt(bounceReceivedCash)}</Text>
            </View>
          )}
          {bounceReceivedCheque > 0 && (
            <View style={s.payRow}>
              <Text style={s.payLabel}>Cheque</Text>
              <Text style={[s.payValue, { color: '#2563EB' }]}>{fmt(bounceReceivedCheque)}</Text>
            </View>
          )}
          <View style={s.payRowTotal}>
            <Text style={s.payTotalLabel}>Total Bounce</Text>
            <Text style={s.payTotalValue}>{fmt(bounceReceivedCash + bounceReceivedCheque)}</Text>
          </View>
        </View>
      )}

      {/* ── 7. Day Variance + Running Total ─────────────────────── */}
      <View style={s.card}>
        <View style={s.variancePairRow}>
          <View style={[
            s.variancePairCard,
            {
              backgroundColor:
                getVarianceColor(picklistVariance) === '#16A34A' ? '#F0FDF4'
                : '#FEF2F2',
            },
          ]}>
            <Text style={s.vpLabel}>Day Variance</Text>
            <Text style={[s.vpValue, { color: getVarianceColor(picklistVariance) }]}>
              {fmt(Math.abs(picklistVariance))}
            </Text>
            <Text style={[s.vpNote, { color: getVarianceColor(picklistVariance) }]}>
              {getVarianceLabel(picklistVariance)}
            </Text>
          </View>
          <View style={[
            s.variancePairCard,
            {
              backgroundColor:
                getVarianceColor(cumulativeVariance) === '#16A34A' ? '#F0FDF4'
                : '#FEF2F2',
            },
          ]}>
            <Text style={s.vpLabel}>Running Total</Text>
            <Text style={[s.vpValue, { color: getVarianceColor(cumulativeVariance) }]}>
              {fmt(Math.abs(cumulativeVariance))}
            </Text>
            <Text style={[s.vpNote, { color: getVarianceColor(cumulativeVariance) }]}>
              {getVarianceLabel(cumulativeVariance)}
            </Text>
          </View>
        </View>
      </View>

      {/* ── 8. Cash Denominations ────────────────────────────────── */}
      {denominations.length > 0 && (
        <View style={s.card}>
          <Text style={s.cardTitle}>Cash Denominations</Text>
          {denominations
            .filter(d => (d.noteCount || d.count || 0) > 0)
            .sort((a, b) => (b.noteValue || b.value || 0) - (a.noteValue || a.value || 0))
            .map((d, i) => {
              const val   = d.noteValue || d.value || 0;
              const count = d.noteCount  || d.count || 0;
              const total = d.totalValue || val * count;
              return (
                <View key={i} style={s.denomRow}>
                  <Text style={s.denomLabel}>₹{val}</Text>
                  <Text style={s.denomCount}>× {count}</Text>
                  <Text style={s.denomTotal}>₹{total.toLocaleString()}</Text>
                </View>
              );
            })}
          {coins > 0 && (
            <View style={s.coinsRow}>
              <Text style={s.coinsLabel}>Coins</Text>
              <Text style={s.coinsValue}>{fmt(coins)}</Text>
            </View>
          )}
          <View style={s.denomTotalRow}>
            <Text style={s.denomTotalLabel}>Total Cash</Text>
            <Text style={s.denomTotalValue}>{fmt(cash)}</Text>
          </View>
        </View>
      )}

      {/* ── 9. Notes ─────────────────────────────────────────────── */}
      {collection.notes && (
        <View style={s.card}>
          <Text style={s.cardTitle}>Notes</Text>
          <Text style={s.notesText}>{collection.notes}</Text>
        </View>
      )}

      {/* ── 10. RGB Bottle Calculation ───────────────────────────── */}
      {collection.rgbCalculation && collection.segregationStatus !== 'Pending' && (
        <View style={s.card}>
          <View style={s.cardTitleRow}>
            <Wine size={18} color="#374151" strokeWidth={1.75} />
            <Text style={s.cardTitleInRow}>RGB Bottle Calculation</Text>
          </View>
          <View style={s.rgbGrid}>
            {[
              { label: 'RGB Load',    value: collection.rgbCalculation.totalRGBLoaded },
              { label: 'Sell Qty',    value: collection.rgbCalculation.sellQty },
              { label: 'Actual Return', value: collection.rgbCalculation.actualReturn },
              { label: 'Empty Field', value: collection.rgbCalculation.emptyField },
            ].map((item, i) => (
              <View key={i} style={s.rgbStat}>
                <Text style={s.rgbStatLabel}>{item.label}</Text>
                <Text style={s.rgbStatValue}>{item.value || 0}</Text>
              </View>
            ))}
          </View>
          <View style={s.rgbResultRow}>
            {/* Day-Wise */}
            <View style={[
              s.rgbResultCard,
              { backgroundColor: rgbDayShort > 0 ? '#FEF2F2' : rgbDayShort < 0 ? '#F0FDF4' : '#EFF6FF' },
            ]}>
              <Text style={s.rgbResultLabel}>Day-Wise</Text>
              <Text style={[
                s.rgbResultValue,
                { color: rgbDayShort > 0 ? '#DC2626' : rgbDayShort < 0 ? '#16A34A' : '#2563EB' },
              ]}>
                {Math.abs(rgbDayShort)}
              </Text>
              <Text style={s.rgbResultNote}>
                {rgbDayShort > 0 ? 'Short' : rgbDayShort < 0 ? 'More' : 'Balanced'}
              </Text>
            </View>
            {/* Cumulative */}
            <View style={[
              s.rgbResultCard,
              { backgroundColor: rgbCumulativeShort > 0 ? '#FEF2F2' : '#F0FDF4' },
            ]}>
              <Text style={s.rgbResultLabel}>Cumulative</Text>
              <Text style={[
                s.rgbResultValue,
                { color: rgbCumulativeShort > 0 ? '#DC2626' : '#16A34A' },
              ]}>
                {Math.abs(rgbCumulativeShort)}
              </Text>
              <Text style={s.rgbResultNote}>
                {rgbCumulativeShort > 0 ? 'Pending Recovery' : rgbCumulativeShort < 0 ? 'Excess' : 'Clear'}
              </Text>
            </View>
          </View>
          <View style={s.rgbFormula}>
            <Text style={s.rgbFormulaText}>
              Empty = {collection.rgbCalculation.totalRGBLoaded || 0} - {collection.rgbCalculation.sellQty || 0} = {collection.rgbCalculation.emptyField || 0}
            </Text>
            <Text style={s.rgbFormulaText}>
              Day Short = {collection.rgbCalculation.totalRGBLoaded || 0} - ({collection.rgbCalculation.actualReturn || 0} + {collection.rgbCalculation.emptyField || 0}) = {collection.rgbCalculation.dayWiseShort || 0}
            </Text>
          </View>
        </View>
      )}

      {/* ── 11. Verification Details ─────────────────────────────── */}
      {collection.verifiedBy && (
        <View style={s.card}>
          <View style={s.cardTitleRow}>
            <CheckCircle size={18} color="#059669" strokeWidth={1.75} />
            <Text style={s.cardTitleInRow}>Verification Details</Text>
          </View>
          <View style={s.infoRow}>
            <Text style={s.infoLabel}>Verified By:</Text>
            <Text style={s.infoValue}>{collection.verifiedBy.name}</Text>
          </View>
          <View style={s.infoRow}>
            <Text style={s.infoLabel}>Verified At:</Text>
            <Text style={s.infoValue}>{new Date(collection.verifiedAt).toLocaleString('en-IN')}</Text>
          </View>
        </View>
      )}
    </Animated.ScrollView>
    </SafeAreaView>
  );
}

// ─── Badge ─────────────────────────────────────────────────────────
const badge = StyleSheet.create({
  wrap: { paddingHorizontal: 12, paddingVertical: 6, borderRadius: 8, borderWidth: 1, borderColor: 'rgba(0,0,0,0.12)' },
  text: { fontSize: 12, fontWeight: '600' },
});

// ─── Styles ────────────────────────────────────────────────────────
const s = StyleSheet.create({
  center:    { flex: 1, justifyContent: 'center', alignItems: 'center', backgroundColor: '#FFFFFF' },
  container: { flex: 1, backgroundColor: '#F9FAFB' },

  card: {
    backgroundColor: '#FFFFFF',
    marginHorizontal: 16,
    marginTop: 14,
    padding: 18,
    borderWidth: 1,
    borderColor: '#E5E7EB',
    borderRadius: 16,
  },

  cardTitleRow: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 14 },
  cardTitleInRow: { fontSize: 15, fontWeight: '700', color: '#374151' },
  cardTitle:      { fontSize: 15, fontWeight: '700', color: '#374151', marginBottom: 14 },

  headerRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start' },
  dateText:  { fontSize: 18, fontWeight: '700', color: '#000000' },
  timeText:  { fontSize: 13, color: '#6B7280', marginTop: 4, fontWeight: '500' },

  // ── Breakdown box
  breakdownBox: { backgroundColor: '#F9FAFB', borderWidth: 1, borderColor: '#E5E7EB', borderRadius: 12, overflow: 'hidden' },
  bRow:    { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingHorizontal: 16, paddingVertical: 12 },
  bLabel:  { fontSize: 13, color: '#6B7280', fontWeight: '500' },
  bValue:  { fontSize: 15, fontWeight: '600', color: '#374151' },
  bDivider: { height: 1, backgroundColor: '#E5E7EB', marginHorizontal: 16 },

  varianceStrip: { paddingHorizontal: 16, paddingVertical: 14, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  varianceStripLabel: { fontSize: 14, fontWeight: '700', color: '#374151' },
  varianceStripValue: { fontSize: 20, fontWeight: '700' },

  // ── Day variance / running total pair
  variancePairRow:  { flexDirection: 'row', gap: 12 },
  variancePairCard: { flex: 1, padding: 16, borderRadius: 12, alignItems: 'center', borderWidth: 1, borderColor: '#E5E7EB' },
  vpLabel: { fontSize: 11, fontWeight: '600', color: '#6B7280', textTransform: 'uppercase', letterSpacing: 0.5 },
  vpValue: { fontSize: 22, fontWeight: '700', marginTop: 6 },
  vpNote:  { fontSize: 11, fontWeight: '600', marginTop: 4, textTransform: 'uppercase', letterSpacing: 0.5 },

  // ── Item lists (bill cancel / expenses)
  itemRow:        { flexDirection: 'row', alignItems: 'center', paddingVertical: 10, borderBottomWidth: 1, borderBottomColor: '#F3F4F6' },
  itemName:       { fontSize: 13, fontWeight: '600', color: '#374151' },
  itemSub:        { fontSize: 11, color: '#9CA3AF', marginTop: 2 },
  itemValue:      { fontSize: 14, fontWeight: '700', minWidth: 80, textAlign: 'right' },
  itemTotalRow:   { flexDirection: 'row', justifyContent: 'space-between', paddingTop: 12, marginTop: 4, borderTopWidth: 2, borderTopColor: '#E5E7EB' },
  itemTotalLabel: { fontSize: 13, fontWeight: '700', color: '#374151' },
  itemTotalValue: { fontSize: 15, fontWeight: '700', color: '#374151' },

  // ── Payment rows (credit received / bounce)
  payRow:      { flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 10, borderBottomWidth: 1, borderBottomColor: '#F3F4F6' },
  payLabel:    { fontSize: 13, color: '#6B7280', fontWeight: '500' },
  payValue:    { fontSize: 14, fontWeight: '700' },
  payRowTotal:   { flexDirection: 'row', justifyContent: 'space-between', paddingTop: 12, marginTop: 4, borderTopWidth: 2, borderTopColor: '#E5E7EB' },
  payTotalLabel: { fontSize: 13, fontWeight: '700', color: '#374151' },
  payTotalValue: { fontSize: 15, fontWeight: '700', color: '#374151' },

  // ── Denominations
  denomRow:       { flexDirection: 'row', alignItems: 'center', paddingVertical: 10, borderBottomWidth: 1, borderBottomColor: '#F0F0F0' },
  denomLabel:     { flex: 1, fontSize: 15, fontWeight: '700', color: '#000000' },
  denomCount:     { fontSize: 13, color: '#666666', marginRight: 16, backgroundColor: '#F5F5F5', paddingHorizontal: 10, paddingVertical: 4 },
  denomTotal:     { fontSize: 15, fontWeight: '700', color: '#000000', minWidth: 100, textAlign: 'right' },
  coinsRow:       { flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 10 },
  coinsLabel:     { fontSize: 13, color: '#6B7280', fontWeight: '500' },
  coinsValue:     { fontSize: 14, fontWeight: '700', color: '#374151' },
  denomTotalRow:  { flexDirection: 'row', justifyContent: 'space-between', paddingTop: 12, borderTopWidth: 2, borderTopColor: '#000000', marginTop: 8 },
  denomTotalLabel: { fontSize: 15, fontWeight: '700', color: '#000000' },
  denomTotalValue: { fontSize: 17, fontWeight: '700', color: '#000000' },

  // ── Notes
  notesText: { fontSize: 14, color: '#374151', lineHeight: 22 },

  // ── Info rows (verification)
  infoRow:   { flexDirection: 'row', justifyContent: 'space-between', marginBottom: 10 },
  infoLabel: { fontSize: 13, color: '#6B7280', fontWeight: '500' },
  infoValue: { fontSize: 13, fontWeight: '700', color: '#000000' },

  // ── RGB
  rgbGrid:      { flexDirection: 'row', flexWrap: 'wrap', gap: 10, marginBottom: 14 },
  rgbStat:      { flex: 1, minWidth: '45%', backgroundColor: '#F5F5F5', padding: 12, alignItems: 'center', borderWidth: 1, borderColor: '#E0E0E0', borderRadius: 8 },
  rgbStatLabel: { fontSize: 10, color: '#666666', marginBottom: 4, fontWeight: '600', textTransform: 'uppercase', letterSpacing: 0.5 },
  rgbStatValue: { fontSize: 18, fontWeight: '700', color: '#000000' },
  rgbResultRow: { flexDirection: 'row', gap: 12, marginTop: 10 },
  rgbResultCard: { flex: 1, padding: 16, alignItems: 'center', borderWidth: 1, borderColor: '#E5E7EB', borderRadius: 12 },
  rgbResultLabel: { fontSize: 11, color: '#666666', fontWeight: '600', textTransform: 'uppercase', letterSpacing: 0.5 },
  rgbResultValue: { fontSize: 24, fontWeight: '700', marginTop: 6 },
  rgbResultNote:  { fontSize: 11, color: '#666666', marginTop: 4 },
  rgbFormula:     { marginTop: 14, paddingTop: 12, borderTopWidth: 1, borderTopColor: '#E0E0E0' },
  rgbFormulaText: { fontSize: 11, color: '#999999', fontFamily: 'monospace', marginBottom: 4 },
});