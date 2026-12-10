export const formatSalesQty = (value) => value.toLocaleString('en-IN', { maximumFractionDigits: 2 });

const sumCancelledProductQty = (items = []) => items
  .filter(item => !/(crate|crt)|\bepc\b|rgb.*bot/i.test(String(item?.productName || item?.productCode || '')))
  .reduce((sum, item) => sum + (Number(item?.quantity) || 0), 0);

export function getSettlementSalesQty(collection) {
  const overrides = collection.salesQtyOverrides || {};
  const picklistCancelled = collection.picklistCollection?.billCancelItems || [];
  const counterCancelled = collection.counterSalesCollection?.billCancelItems || [];
  const picklistCancelItems = picklistCancelled.length || counterCancelled.length
    ? picklistCancelled
    : collection.billCancelItems || [];

  const source = {
    picklistSold: Number(collection.salesQtySource?.picklistSold ?? collection.driverLoadId?.pickListTotals?.totalSellQty) || 0,
    picklistBillCancel: sumCancelledProductQty(picklistCancelItems),
    counterSold: Number(collection.salesQtySource?.counterSold ?? collection.driverLoadId?.counterSalesTotals?.totalItems
      ?? collection.counterSalesCollection?.orders?.reduce((sum, order) => sum + (order.items?.length || 0), 0)) || 0,
    counterBillCancel: sumCancelledProductQty(counterCancelled)
  };
  const picklistSold = Number(overrides.picklistSold ?? source.picklistSold) || 0;
  const picklistBillCancel = Number(overrides.picklistBillCancel ?? source.picklistBillCancel) || 0;
  const counterSold = Number(overrides.counterSold ?? source.counterSold) || 0;
  const counterBillCancel = Number(overrides.counterBillCancel ?? source.counterBillCancel) || 0;

  const hasOverride = Object.keys(source).some(key =>
    overrides[key] != null && Math.abs(Number(overrides[key]) - source[key]) > 0.01
  );
  return {
    hasOverride,
    picklistSold,
    picklistBillCancel,
    counterSold,
    counterBillCancel,
    totalNet: (picklistSold - picklistBillCancel) + (counterSold - counterBillCancel)
  };
}
