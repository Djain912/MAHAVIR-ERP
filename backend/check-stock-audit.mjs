/**
 * Stock Audit Script
 * Checks: for the most-recently-finalized load, are all picklist + counter sale 
 * items correctly deducted from stock (starting baseline = 1000 for all products)?
 */

import mongoose from 'mongoose';

const MONGODB_URI = 'mongodb+srv://zootechxai_db_user:RnGF8oggYXsbv89o@cluster0.sb0amk4.mongodb.net/cocacola_erp?retryWrites=true&w=majority';

await mongoose.connect(MONGODB_URI);
console.log('✅ Connected to MongoDB\n');

const db = mongoose.connection.db;

// ─── Helper: boxes.pcs → total pieces ──────────────────────────────────────
const fromBoxesPcs = (val, packSize) => {
  const int = Math.floor(val);
  const pcs = Math.round((val - int) * 100);
  return int * packSize + pcs;
};

// ─── Helper: total pieces → boxes.pcs float ────────────────────────────────
const toBoxesPcs = (totalPcs, packSize) => {
  const boxes = Math.floor(totalPcs / packSize);
  const pcs   = totalPcs % packSize;
  return parseFloat(`${boxes}.${String(pcs).padStart(2, '0')}`);
};

// ─── Parse packSize from string e.g. "(Pack of 24)" → 24 ───────────────────
const parsePackSize = (str) => {
  if (!str) return 1;
  const m = String(str).match(/\d+/);
  return m ? parseInt(m[0]) : 1;
};

// ─── Parse MRP to number e.g. "RS. 10" → 10 ───────────────────────────────
const parseMrp = (val) => {
  if (typeof val === 'number') return val;
  return parseFloat(String(val || '0').replace(/[^\d.]/g, '')) || 0;
};

// ─────────────────────────────────────────────────────────────────────────────
// 1) Get most recently FINALIZED driver load
// ─────────────────────────────────────────────────────────────────────────────
// 'Assigned' = finalized & ready for driver (Draft = still being built)
const loads = await db.collection('driverloads')
  .find({ status: { $in: ['Assigned', 'InProgress', 'Completed'] } })
  .sort({ updatedAt: -1 })
  .limit(3)
  .toArray();

if (!loads.length) {
  console.error('❌ No finalized loads found.');
  process.exit(1);
}

const load = loads[0];
console.log('═══════════════════════════════════════════════════════════════');
console.log(`📦 Checking Load: ${load.loadNumber}`);
console.log(`   Driver:    ${load.driverName}`);
console.log(`   Picklist:  ${load.pickListNumber || 'N/A'}`);
console.log(`   Finalized: ${load.updatedAt}`);
console.log(`   Status:    ${load.status}`);
console.log('═══════════════════════════════════════════════════════════════\n');

// ─────────────────────────────────────────────────────────────────────────────
// 2) Get all product codes referenced in this load
// ─────────────────────────────────────────────────────────────────────────────
const picklistItems   = load.pickListItems  || [];
const manualItems     = load.manualProducts || [];
const counterOrders   = load.counterSaleOrders || [];

console.log(`📋 Load has ${picklistItems.length} picklist items, ${manualItems.length} manual items, ${counterOrders.length} counter sale orders\n`);

// Gather all product codes from picklist
const allCodes = new Set([
  ...picklistItems.map(i => i.itemCode).filter(Boolean),
]);

// Get all products (we need their current stock + packSize)
const allProducts = await db.collection('products').find({}).toArray();
const productByCode = {};
for (const p of allProducts) {
  if (!productByCode[p.code]) productByCode[p.code] = [];
  productByCode[p.code].push(p);
}

// ─────────────────────────────────────────────────────────────────────────────
// 3) For each picklist item compute expected stock after deduction from 1000
// ─────────────────────────────────────────────────────────────────────────────
const BASELINE = 1000; // You set stock = 1000 for all products before the load

console.log('┌─────────────────────────────────────────────────────────────────────────────────┐');
console.log('│                         PICKLIST ITEMS STOCK CHECK                             │');
console.log('└─────────────────────────────────────────────────────────────────────────────────┘');
console.log(`${'Code'.padEnd(16)} ${'Product Name'.padEnd(38)} ${'SellQty'.padEnd(9)} ${'Expected'.padEnd(12)} ${'Actual'.padEnd(12)} Status`);
console.log('─'.repeat(105));

let allOk = true;
const issues = [];

for (const item of picklistItems) {
  const code    = item.itemCode;
  const sellQty = item.sellQty || 0;
  const itemMrp = parseMrp(item.mrp);
  const itemName = (item.itemName || '').substring(0, 37);

  if (!code) {
    console.log(`  [SKIP] No code for item: ${item.itemName}`);
    continue;
  }

  // Find matching product(s)
  const candidates = productByCode[code] || [];
  let product = null;
  if (candidates.length === 1) {
    product = candidates[0];
  } else if (candidates.length > 1 && itemMrp) {
    // Disambiguate by MRP
    product = candidates.find(p => {
      const pMrp = parseMrp(p.mrp);
      return Math.abs(pMrp - itemMrp) < 0.01;
    }) || candidates[0];
  } else if (candidates.length > 1) {
    product = candidates[0];
  }

  if (!product) {
    console.log(`  ❓ ${code.padEnd(16)} ${itemName.padEnd(38)} — NO PRODUCT FOUND IN DB`);
    issues.push({ code, issue: 'Product not found in DB' });
    continue;
  }

  const packSize    = parsePackSize(product.packSize);
  const currentQty  = product.availableQuantity || product.quantity || 0;

  // Expected: 1000 - deduction
  // SellQty from picklist is in PCS (total pieces, not boxes.pcs format)
  // Deduction in boxes.pcs = toBoxesPcs(sellQty, packSize)
  const deductedBoxesPcs = toBoxesPcs(sellQty, packSize);
  
  // Baseline 1000 in pieces = 1000 * packSize pieces
  const baselinePcs  = fromBoxesPcs(BASELINE, packSize);
  const afterPcs     = baselinePcs - sellQty; // sellQty is pieces
  const expectedQty  = toBoxesPcs(afterPcs, packSize);
  
  const currentPcs   = fromBoxesPcs(currentQty, packSize);
  const diff         = Math.abs(currentPcs - afterPcs);
  const ok           = diff <= 1; // allow 1 piece rounding tolerance

  const status = ok ? '✅ OK' : `❌ MISMATCH (diff: ${diff}pcs)`;
  if (!ok) {
    allOk = false;
    issues.push({ 
      code, name: itemName, sellQty, 
      expected: expectedQty, actual: currentQty, diff,
      issue: `Expected ${expectedQty}, got ${currentQty}`
    });
  }

  console.log(
    `${code.padEnd(16)} ${itemName.padEnd(38)} ${String(sellQty).padEnd(9)} ${String(expectedQty).padEnd(12)} ${String(currentQty).padEnd(12)} ${status}`
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// 4) Check Counter Sale Order stock deductions
// ─────────────────────────────────────────────────────────────────────────────
console.log('\n┌─────────────────────────────────────────────────────────────────────────────────┐');
console.log('│                    COUNTER SALE ORDER STOCK CHECK                              │');
console.log('└─────────────────────────────────────────────────────────────────────────────────┘');

// Fetch the actual counter sale orders linked to this load
let counterSaleDbOrders = [];
if (counterOrders.length > 0) {
  const orderIds = counterOrders.map(o => {
    try { return new mongoose.Types.ObjectId(o._id || o.orderId || o); } catch { return null; }
  }).filter(Boolean);
  
  if (orderIds.length > 0) {
    counterSaleDbOrders = await db.collection('countersaleorders')
      .find({ _id: { $in: orderIds } }).toArray();
  }
}

if (counterSaleDbOrders.length === 0 && counterOrders.length > 0) {
  // Try by order IDs stored differently
  console.log('  Trying alternate lookup for counter sale orders...');
  const orderNums = counterOrders.map(o => o.orderNumber).filter(Boolean);
  if (orderNums.length) {
    counterSaleDbOrders = await db.collection('countersaleorders')
      .find({ orderNumber: { $in: orderNums } }).toArray();
  }
}

if (counterSaleDbOrders.length === 0) {
  // Fallback: search for counter sale orders linked to this driverload
  const loadIdStr = load._id.toString();
  counterSaleDbOrders = await db.collection('countersaleorders')
    .find({ driverLoadId: load._id }).toArray();
}

console.log(`  Found ${counterSaleDbOrders.length} counter sale order(s) in DB\n`);
console.log(`${'Code'.padEnd(16)} ${'Product'.padEnd(38)} ${'CS Qty'.padEnd(9)} ${'Expected'.padEnd(12)} ${'Actual'.padEnd(12)} Status`);
console.log('─'.repeat(105));

for (const order of counterSaleDbOrders) {
  console.log(`  📄 Order: ${order.orderNumber} — ${order.customerName} (Status: ${order.status})`);
  for (const item of (order.items || [])) {
    const code    = item.productCode || item.code;
    const qty     = item.quantity || 0; // in boxes.pcs format
    const itemMrp = parseMrp(item.pricePerUnit || item.mrp);
    const name    = (item.productName || '').substring(0, 37);

    if (!code) continue;

    const candidates = productByCode[code] || [];
    let product = null;
    if (candidates.length === 1) {
      product = candidates[0];
    } else if (candidates.length > 1) {
      product = candidates.find(p => Math.abs(parseMrp(p.mrp) - itemMrp) < 0.01) || candidates[0];
    }

    if (!product) {
      console.log(`    ❓ ${code} — no product found`);
      continue;
    }

    const packSize   = parsePackSize(product.packSize);
    const currentQty = product.availableQuantity || product.quantity || 0;

    // Counter sale qty is in boxes.pcs → convert to pieces for arithmetic
    const csQtyPcs    = fromBoxesPcs(qty, packSize);
    const baselinePcs = fromBoxesPcs(BASELINE, packSize);
    // Find picklist deduction for this product too (if in picklist)
    const plItem = picklistItems.find(i => i.itemCode === code);
    const plSellQtyPcs = plItem ? (plItem.sellQty || 0) : 0;
    const afterPcs   = baselinePcs - plSellQtyPcs - csQtyPcs;
    const expectedQty = toBoxesPcs(Math.max(0, afterPcs), packSize);
    const currentPcs  = fromBoxesPcs(currentQty, packSize);
    const diff        = Math.abs(currentPcs - Math.max(0, afterPcs));
    const ok          = diff <= 1;
    const status = ok ? '✅ OK' : `❌ MISMATCH (diff: ${diff}pcs)`;

    if (!ok) {
      allOk = false;
      issues.push({ code, name, csQty: qty, expected: expectedQty, actual: currentQty, diff, issue: 'Counter sale deduction mismatch' });
    }

    console.log(
      `    ${code.padEnd(14)} ${name.padEnd(38)} ${String(qty).padEnd(9)} ${String(expectedQty).padEnd(12)} ${String(currentQty).padEnd(12)} ${status}`
    );
  }
}

// ─────────────────────────────────────────────────────────────────────────────
// 5) Specifically check LIM200 (Limca 200ml RS.10) - the counter bill product
//    Code: LIM200 or LIM200P
// ─────────────────────────────────────────────────────────────────────────────
console.log('\n┌─────────────────────────────────────────────────────────────────────────────────┐');
console.log('│            SPECIFIC CHECK: LIM200 / LIM200P (Limca 200ml ₹10)                 │');
console.log('└─────────────────────────────────────────────────────────────────────────────────┘');

const limacaCodes = ['LIM200', 'LIM200P'];
for (const code of limacaCodes) {
  const prods = productByCode[code] || [];
  for (const p of prods) {
    const packSize = parsePackSize(p.packSize);
    const qty = p.availableQuantity || p.quantity || 0;
    const qtyPcs = fromBoxesPcs(qty, packSize);
    console.log(`  Code: ${p.code} | Name: ${p.name} | MRP: ${p.mrp} | PackSize: ${p.packSize}`);
    console.log(`  Stock: ${qty} (= ${qtyPcs} pieces)`);
    
    // Counter sale: Qty=10 (boxes.pcs), so 10 boxes × 24 = 240 pcs
    // Picklist deduction if any
    const plItem = picklistItems.find(i => i.itemCode === code);
    const plPcs = plItem ? (plItem.sellQty || 0) : 0;
    const csPcs = fromBoxesPcs(10, packSize); // 10 boxes = 10 * 24 = 240 pieces
    const expectedAfterPcs = fromBoxesPcs(BASELINE, packSize) - plPcs - csPcs;
    const expectedAfterBP = toBoxesPcs(Math.max(0, expectedAfterPcs), packSize);
    
    console.log(`  Baseline: 1000 boxes = ${fromBoxesPcs(BASELINE, packSize)} pcs`);
    if (plItem) console.log(`  Picklist deduction: ${plPcs} pcs (sellQty=${plItem.sellQty})`);
    console.log(`  Counter sale deduction: ${csPcs} pcs (10 boxes × ${packSize})`);
    console.log(`  Expected after deductions: ${expectedAfterBP} boxes (${expectedAfterPcs} pcs)`);
    const diff = Math.abs(qtyPcs - Math.max(0, expectedAfterPcs));
    console.log(`  ${diff <= 1 ? '✅ CORRECT' : `❌ MISMATCH — actual ${qty} (${qtyPcs}pcs), expected ${expectedAfterBP} (${expectedAfterPcs}pcs), diff=${diff}pcs`}`);
  }
  if (!prods.length) console.log(`  Code ${code}: not found in products`);
}

// ─────────────────────────────────────────────────────────────────────────────
// 6) Summary
// ─────────────────────────────────────────────────────────────────────────────
console.log('\n═══════════════════════════════════════════════════════════════');
if (allOk) {
  console.log('✅ ALL STOCK DEDUCTIONS ARE CORRECT');
} else {
  console.log(`❌ FOUND ${issues.length} ISSUE(S):`);
  for (const issue of issues) {
    console.log(`   • ${issue.code} ${issue.name || ''}: ${issue.issue}`);
  }
}
console.log('═══════════════════════════════════════════════════════════════');

await mongoose.disconnect();
