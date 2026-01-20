/**
 * COMPREHENSIVE STOCK VERIFICATION v2
 * Complete verification of ALL stock movements
 */

import mongoose from 'mongoose';
import dotenv from 'dotenv';

dotenv.config();

const MONGO_URI = process.env.MONGODB_URI || process.env.MONGO_URI;

await mongoose.connect(MONGO_URI);
console.log('✅ Connected to MongoDB\n');

const db = mongoose.connection.db;

// ============================================
// HELPER FUNCTIONS FOR BOXES.PIECES FORMAT
// ============================================

function parseBoxesPieces(value) {
  if (typeof value !== 'number' || isNaN(value)) return { boxes: 0, pieces: 0 };
  const boxes = Math.floor(value);
  const pieces = Math.round((value - boxes) * 100);
  return { boxes, pieces };
}

function formatBoxesPieces(value) {
  const { boxes, pieces } = parseBoxesPieces(value);
  return `${boxes}.${String(pieces).padStart(2, '0')}`;
}

function toTotalPieces(boxesPieces, packSize) {
  const { boxes, pieces } = parseBoxesPieces(boxesPieces);
  return (boxes * packSize) + pieces;
}

function fromTotalPieces(totalPieces, packSize) {
  const boxes = Math.floor(totalPieces / packSize);
  const pieces = totalPieces % packSize;
  return parseFloat((boxes + pieces / 100).toFixed(2));
}

function extractPackSize(packSizeStr) {
  if (!packSizeStr) return 24;
  const match = packSizeStr.match(/\(Pack of (\d+)\)/i);
  return match ? parseInt(match[1], 10) : 24;
}

// ============================================
// MAIN VERIFICATION
// ============================================

console.log('=' .repeat(80));
console.log('COMPLETE STOCK AUDIT FOR DRIVER LOAD DL-20260119-001');
console.log('=' .repeat(80));

// Get the driver load
const driverLoad = await db.collection('driverloads').findOne({ loadNumber: 'DL-20260119-001' });
const cashCollection = await db.collection('cashcollections').findOne({ driverLoadId: driverLoad._id });

console.log('\n📋 LOAD INFO:');
console.log(`   Load Number: ${driverLoad.loadNumber}`);
console.log(`   Status: ${driverLoad.status}`);
console.log(`   Finalized: ${driverLoad.finalizedAt ? 'YES' : 'NO'}`);
console.log(`   Bill Cancel Processed: ${cashCollection?.billCancelStockProcessed || false}`);

// ============================================
// BUILD EXPECTED STOCK MAP
// ============================================

// Track all stock changes by product ID
const stockChanges = new Map(); // productId -> { itemCode, productName, packSize, initial, picklistDeduct, counterDeduct, billCancelAdd }

// Get all products and set initial stock to 1000
const allProducts = await db.collection('products').find({}).toArray();
console.log(`\n📦 Total Products in DB: ${allProducts.length}`);

// Process picklist items (aggregate duplicates)
console.log('\n' + '=' .repeat(80));
console.log('PICKLIST ITEMS ANALYSIS (Non-RGB)');
console.log('=' .repeat(80));

const picklistByCode = {};
for (const item of driverLoad.pickListItems) {
  if (item.isRgb) continue;
  
  if (!picklistByCode[item.itemCode]) {
    picklistByCode[item.itemCode] = { itemCode: item.itemCode, sellQty: 0, count: 0 };
  }
  picklistByCode[item.itemCode].sellQty += item.sellQty;
  picklistByCode[item.itemCode].count++;
}

for (const [code, data] of Object.entries(picklistByCode)) {
  const product = await db.collection('products').findOne({ itemCode: code });
  if (!product) {
    console.log(`   ⚠️ ${code}: Product NOT FOUND in database!`);
    continue;
  }
  
  const packSize = extractPackSize(product.packSize);
  const key = product._id.toString();
  
  if (!stockChanges.has(key)) {
    stockChanges.set(key, {
      productId: product._id,
      itemCode: code,
      productName: product.name,
      packSize,
      initial: 1000,
      picklistDeduct: 0,
      counterDeduct: 0,
      billCancelAdd: 0
    });
  }
  
  stockChanges.get(key).picklistDeduct = data.sellQty;
  
  const dup = data.count > 1 ? ` [DUPLICATE x${data.count}]` : '';
  console.log(`   ${code}${dup}: sellQty = ${formatBoxesPieces(data.sellQty)} (pack: ${packSize})`);
}

// Process counter sale items
console.log('\n' + '=' .repeat(80));
console.log('COUNTER SALE ITEMS ANALYSIS');
console.log('=' .repeat(80));

for (const order of driverLoad.counterSaleOrders) {
  console.log(`\n📦 ${order.orderNumber} - ${order.customerName}:`);
  
  for (const item of order.items) {
    const product = await db.collection('products').findOne({ _id: item.productId });
    if (!product) {
      console.log(`   ⚠️ ${item.productCode}: Product NOT FOUND!`);
      continue;
    }
    
    const packSize = extractPackSize(product.packSize);
    const key = product._id.toString();
    
    if (!stockChanges.has(key)) {
      stockChanges.set(key, {
        productId: product._id,
        itemCode: item.productCode,
        productName: product.name,
        packSize,
        initial: 1000,
        picklistDeduct: 0,
        counterDeduct: 0,
        billCancelAdd: 0
      });
    }
    
    stockChanges.get(key).counterDeduct += item.quantity;
    console.log(`   ${item.productCode}: qty = ${item.quantity} boxes (pack: ${packSize})`);
  }
}

// Process bill cancel items
console.log('\n' + '=' .repeat(80));
console.log('BILL CANCEL ITEMS ANALYSIS');
console.log('=' .repeat(80));

const allBillCancelItems = [];

// Picklist bill cancel
if (cashCollection?.picklistCollection?.billCancelItems?.length > 0) {
  console.log('\n📋 Picklist Bill Cancel:');
  for (const item of cashCollection.picklistCollection.billCancelItems) {
    const product = await db.collection('products').findOne({ _id: item.productId });
    const packSize = product ? extractPackSize(product.packSize) : 24;
    
    allBillCancelItems.push({
      productId: item.productId,
      itemCode: product?.itemCode || 'UNKNOWN',
      productName: item.productName,
      quantity: item.quantity,
      packSize
    });
    
    console.log(`   ${product?.itemCode || 'UNKNOWN'}: +${formatBoxesPieces(item.quantity)} (pack: ${packSize})`);
    
    if (product) {
      const key = product._id.toString();
      if (!stockChanges.has(key)) {
        stockChanges.set(key, {
          productId: product._id,
          itemCode: product.itemCode,
          productName: product.name,
          packSize,
          initial: 1000,
          picklistDeduct: 0,
          counterDeduct: 0,
          billCancelAdd: 0
        });
      }
      stockChanges.get(key).billCancelAdd += item.quantity;
    }
  }
}

// Counter sales bill cancel
if (cashCollection?.counterSalesCollection?.billCancelItems?.length > 0) {
  console.log('\n📋 Counter Sales Bill Cancel:');
  for (const item of cashCollection.counterSalesCollection.billCancelItems) {
    const product = await db.collection('products').findOne({ _id: item.productId });
    const packSize = product ? extractPackSize(product.packSize) : 24;
    
    allBillCancelItems.push({
      productId: item.productId,
      itemCode: product?.itemCode || 'UNKNOWN',
      productName: item.productName,
      quantity: item.quantity,
      packSize
    });
    
    console.log(`   ${product?.itemCode || 'UNKNOWN'}: +${formatBoxesPieces(item.quantity)} (pack: ${packSize})`);
    
    if (product) {
      const key = product._id.toString();
      if (!stockChanges.has(key)) {
        stockChanges.set(key, {
          productId: product._id,
          itemCode: product.itemCode,
          productName: product.name,
          packSize,
          initial: 1000,
          picklistDeduct: 0,
          counterDeduct: 0,
          billCancelAdd: 0
        });
      }
      stockChanges.get(key).billCancelAdd += item.quantity;
    }
  }
}

// ============================================
// VERIFY STOCK IN DATABASE
// ============================================

console.log('\n' + '=' .repeat(80));
console.log('STOCK VERIFICATION TABLE');
console.log('=' .repeat(80));

console.log('\n' + '-'.repeat(120));
console.log('| Item Code    | Pack | Initial | Picklist - | Counter - | BillCancel + | Expected  | Actual    | Status      |');
console.log('-'.repeat(120));

let errors = [];
let okCount = 0;

for (const [key, data] of stockChanges) {
  const product = await db.collection('products').findOne({ _id: data.productId });
  const actualStock = product?.quantity || 0;
  const packSize = data.packSize;
  
  // Calculate expected using boxes.pieces arithmetic
  let totalPieces = toTotalPieces(data.initial, packSize);
  totalPieces -= toTotalPieces(data.picklistDeduct, packSize);
  totalPieces -= toTotalPieces(data.counterDeduct, packSize);
  
  // Bill cancel is NOT processed yet (billCancelStockProcessed = false)
  // So we DON'T add it to expected
  
  const expectedStock = fromTotalPieces(totalPieces, packSize);
  
  const diff = Math.abs(actualStock - expectedStock);
  const status = diff < 0.01 ? '✅ OK' : `❌ DIFF: ${(actualStock - expectedStock).toFixed(2)}`;
  
  console.log(`| ${data.itemCode.padEnd(12)} | ${String(packSize).padStart(4)} | ${formatBoxesPieces(data.initial).padStart(7)} | ${formatBoxesPieces(data.picklistDeduct).padStart(10)} | ${formatBoxesPieces(data.counterDeduct).padStart(9)} | ${formatBoxesPieces(data.billCancelAdd).padStart(12)} | ${formatBoxesPieces(expectedStock).padStart(9)} | ${formatBoxesPieces(actualStock).padStart(9)} | ${status.padEnd(11)} |`);
  
  if (diff >= 0.01) {
    errors.push({
      itemCode: data.itemCode,
      packSize,
      picklistDeduct: data.picklistDeduct,
      counterDeduct: data.counterDeduct,
      expected: expectedStock,
      actual: actualStock,
      diff: actualStock - expectedStock
    });
  } else {
    okCount++;
  }
}

console.log('-'.repeat(120));

// ============================================
// ANALYSIS OF SP100015 ISSUE
// ============================================

console.log('\n' + '=' .repeat(80));
console.log('DETAILED ANALYSIS: SP100015 (MISMATCH INVESTIGATION)');
console.log('=' .repeat(80));

const sp100015 = await db.collection('products').findOne({ itemCode: 'SP100015' });
console.log(`\n📦 SP100015 Product Details:`);
console.log(`   Name: ${sp100015?.name}`);
console.log(`   Pack Size: ${sp100015?.packSize} -> ${extractPackSize(sp100015?.packSize)}`);
console.log(`   Current Stock: ${sp100015?.quantity}`);

console.log('\n📋 In Picklist:');
const sp100015InPicklist = driverLoad.pickListItems.filter(i => i.itemCode === 'SP100015');
for (const item of sp100015InPicklist) {
  console.log(`   sellQty: ${item.sellQty}`);
}

console.log('\n📋 In Counter Sales:');
for (const order of driverLoad.counterSaleOrders) {
  const items = order.items.filter(i => i.productCode === 'SP100015');
  for (const item of items) {
    console.log(`   Order ${order.orderNumber}: qty = ${item.quantity}`);
  }
}

console.log('\n📊 Calculation:');
const sp100015PackSize = extractPackSize(sp100015?.packSize);
const sp100015PicklistDeduct = sp100015InPicklist.reduce((sum, i) => sum + i.sellQty, 0);
const sp100015CounterDeduct = driverLoad.counterSaleOrders.reduce((sum, o) => {
  return sum + o.items.filter(i => i.productCode === 'SP100015').reduce((s, i) => s + i.quantity, 0);
}, 0);

console.log(`   Pack Size: ${sp100015PackSize}`);
console.log(`   Picklist Deduct: ${sp100015PicklistDeduct}`);
console.log(`   Counter Deduct: ${sp100015CounterDeduct}`);
console.log(`   Total Deduct: ${sp100015PicklistDeduct + sp100015CounterDeduct}`);

const sp100015InitialPieces = toTotalPieces(1000, sp100015PackSize);
const sp100015PicklistPieces = toTotalPieces(sp100015PicklistDeduct, sp100015PackSize);
const sp100015CounterPieces = toTotalPieces(sp100015CounterDeduct, sp100015PackSize);
const sp100015ExpectedPieces = sp100015InitialPieces - sp100015PicklistPieces - sp100015CounterPieces;
const sp100015Expected = fromTotalPieces(sp100015ExpectedPieces, sp100015PackSize);

console.log(`\n   Calculation in Pieces:`);
console.log(`   Initial: ${sp100015InitialPieces} pieces (1000 boxes × ${sp100015PackSize})`);
console.log(`   - Picklist: ${sp100015PicklistPieces} pieces (${sp100015PicklistDeduct} boxes × ${sp100015PackSize})`);
console.log(`   - Counter: ${sp100015CounterPieces} pieces (${sp100015CounterDeduct} boxes × ${sp100015PackSize})`);
console.log(`   = Expected: ${sp100015ExpectedPieces} pieces = ${sp100015Expected} boxes.pieces`);
console.log(`   Actual: ${sp100015?.quantity}`);

if (Math.abs(sp100015?.quantity - sp100015Expected) >= 0.01) {
  console.log(`\n   ❌ MISMATCH FOUND! Diff: ${(sp100015?.quantity - sp100015Expected)}`);
  console.log(`   Possible cause: Counter sale deducted twice or picklist sellQty incorrectly matched`);
} else {
  console.log(`\n   ✅ Stock matches expected`);
}

// ============================================
// SUMMARY
// ============================================

console.log('\n' + '=' .repeat(80));
console.log('FINAL SUMMARY');
console.log('=' .repeat(80));

console.log(`\n📊 Products Verified: ${stockChanges.size}`);
console.log(`   ✅ Correct: ${okCount}`);
console.log(`   ❌ Mismatches: ${errors.length}`);

if (errors.length > 0) {
  console.log('\n⚠️  MISMATCHES FOUND:');
  for (const err of errors) {
    console.log(`   - ${err.itemCode}: Expected ${formatBoxesPieces(err.expected)}, Got ${formatBoxesPieces(err.actual)} (diff: ${err.diff})`);
  }
}

console.log('\n📋 Bill Cancel Status:');
console.log(`   Flag billCancelStockProcessed: ${cashCollection?.billCancelStockProcessed}`);
if (!cashCollection?.billCancelStockProcessed) {
  console.log(`   ⚠️  Bill cancel items NOT YET added back to stock!`);
  console.log(`   Items pending:`)
  for (const item of allBillCancelItems) {
    console.log(`   - ${item.itemCode}: +${formatBoxesPieces(item.quantity)}`);
  }
}

console.log('\n' + '=' .repeat(80));

await mongoose.disconnect();
