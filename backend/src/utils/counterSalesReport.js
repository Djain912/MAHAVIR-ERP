export const counterSaleProductKey = (item) => {
  const id = item.productId?._id || item.productId;
  if (id) return `id:${id}`;
  if (item.productCode) return `sku:${item.productCode}`;
  return `name:${item.productName || 'Unknown'}`;
};

export function buildCounterSalePartyReport(orders, productKey) {
  const lines = [];
  const parties = new Map();
  for (const order of orders) {
    for (const item of order.items || []) {
      const key = counterSaleProductKey(item);
      if (productKey && key !== productKey) continue;
      const quantity = Number(item.quantity) || 0;
      const unitPrice = Number(item.pricePerUnit) || 0;
      const line = {
        date: order.createdAt,
        orderNumber: order.orderNumber || '',
        party: order.customerName || 'Unknown',
        phone: order.customerPhone || '',
        partyType: order.customerType || '',
        sku: item.productCode || item.productId?.code || '',
        product: item.productName || item.productId?.name || 'Unknown',
        quantity, unitPrice, lineAmount: quantity * unitPrice, status: order.status
      };
      lines.push(line);
      const partyId = order.customerId?.toString() || JSON.stringify([line.partyType, line.party, line.phone]);
      const groupKey = JSON.stringify([partyId, key]);
      if (!parties.has(groupKey)) {
        parties.set(groupKey, { ...line, quantity: 0, lineAmount: 0, orders: new Set() });
      }
      const summary = parties.get(groupKey);
      summary.quantity += quantity;
      summary.lineAmount += line.lineAmount;
      summary.orders.add(String(order._id || order.orderNumber));
    }
  }
  return {
    lines,
    parties: [...parties.values()].map(({ orders, ...row }) => ({ ...row, orderCount: orders.size }))
      .sort((a, b) => a.product.localeCompare(b.product) || b.quantity - a.quantity || a.party.localeCompare(b.party))
  };
}
