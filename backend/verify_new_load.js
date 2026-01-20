/**
 * STOCK VERIFICATION FOR NEW DRIVER LOAD
 * Driver Load: DL-20260119-001 (New one with driverLoadId: 696fabc76d1828041a4bbea9)
 * Initial Stock: 1000 for all products
 */

import mongoose from 'mongoose';
import dotenv from 'dotenv';
dotenv.config();

await mongoose.connect(process.env.MONGODB_URI);
console.log('✅ Connected to MongoDB\n');

const db = mongoose.connection.db;

// Helper functions
function toTotalPieces(boxesPieces, packSize) {
  const boxes = Math.floor(boxesPieces);
  const pieces = Math.round((boxesPieces - boxes) * 100);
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

function fmt(val) {
  return val.toFixed(2).padStart(8);
}

console.log('='.repeat(100));
console.log('STOCK VERIFICATION FOR DRIVER LOAD DL-20260119-001');
console.log('='.repeat(100));

// Get the driver load by ID
const driverLoadId = new mongoose.Types.ObjectId('696fabc76d1828041a4bbea9');
const driverLoad = await db.collection('driverloads').findOne({ _id: driverLoadId });

if (!driverLoad) {
  console.log('❌ Driver load not found!');
  process.exit(1);
}

// Get cash collection
const cashCollection = await db.collection('cashcollections').findOne({ driverLoadId: driverLoadId });

console.log('\n📋 LOAD INFO:');
console.log(`   Load Number: ${driverLoad.loadNumber}`);
console.log(`   Load ID: ${driverLoad._id}`);
console.log(`   Status: ${driverLoad.status}`);
console.log(`   Finalized: ${driverLoad.finalizedAt ? 'YES' : 'NO'}`);
console.log(`   Cash Collection Status: ${cashCollection?.status || 'Not found'}`);
console.log(`   Bill Cancel Stock Processed: ${cashCollection?.billCancelStockProcessed || false}`);

// ============================================
// BUILD EXPECTED STOCK MAP
// ============================================

const stockChanges = new Map();

// STEP 1: Process Picklist Items (aggregate duplicates)
console.log('\n' + '='.repeat(100));
console.log('STEP 1: PICKLIST ITEMS (Non-RGB) - Stock DEDUCTED on finalize');
console.log('='.repeat(100));

const picklistByCode = {};
for (const item of driverLoad.pickListItems) {
  if (item.isRgb) continue; // Skip RGB items
  
  if (!picklistByCode[item.itemCode]) {
    picklistByCode[item.itemCode] = { itemCode: item.itemCode, sellQty: 0, count: 0 };
  }
  picklistByCode[item.itemCode].sellQty += item.sellQty;
  picklistByCode[item.itemCode].count++;
}

console.log('\n   Aggregated picklist items:');
for (const [code, data] of Object.entries(picklistByCode)) {
  const product = await db.collection('products').findOne({ code: code });
  if (!product) {
    console.log(`   ⚠️ ${code}: NOT FOUND in products!`);
    continue;
  }
  
  const packSize = extractPackSize(product.packSize);
  const key = product._id.toString();
  
  if (!stockChanges.has(key)) {
    stockChanges.set(key, {
      productId: product._id,
      code: code,
      name: product.brandFullName || product.name,
      packSize,
      initial: 1000,
      picklistDeduct: 0,
      counterDeduct: 0,
      billCancelAdd: 0
    });
  }
  
  stockChanges.get(key).picklistDeduct = parseFloat(data.sellQty.toFixed(2));
  
  const dup = data.count > 1 ? ` [DUPLICATE x${data.count}]` : '';
  console.log(`   ${code}${dup}: sellQty = ${data.sellQty.toFixed(2)} (pack: ${packSize})`);
}

// STEP 2: Process Counter Sale Items
console.log('\n' + '='.repeat(100));
console.log('STEP 2: COUNTER SALE ITEMS - Stock DEDUCTED on finalize');
console.log('='.repeat(100));

for (const order of driverLoad.counterSaleOrders || []) {
  console.log(`\n   📦 ${order.orderNumber} - ${order.customerName}:`);
  
  for (const item of order.items || []) {
    const product = await db.collection('products').findOne({ _id: item.productId });
    if (!product) {
      console.log(`   ⚠️ ${item.productCode}: NOT FOUND!`);
      continue;
    }
    
    const packSize = extractPackSize(product.packSize);
    const key = product._id.toString();
    
    if (!stockChanges.has(key)) {
      stockChanges.set(key, {
        productId: product._id,
        code: item.productCode || product.code,
        name: item.productName,
        packSize,
        initial: 1000,
        picklistDeduct: 0,
        counterDeduct: 0,
        billCancelAdd: 0
      });
    }
    
    stockChanges.get(key).counterDeduct += item.quantity;
    console.log(`      ${item.productCode}: qty = ${item.quantity} boxes (pack: ${packSize})`);
  }
}

// STEP 3: Process Bill Cancel Items (to be added back when admin saves)
console.log('\n' + '='.repeat(100));
console.log('STEP 3: BILL CANCEL ITEMS - Stock to be ADDED BACK when admin saves');
console.log('='.repeat(100));

const allBillCancelItems = [];

// Picklist bill cancel
if (cashCollection?.picklistCollection?.billCancelItems?.length > 0) {
  console.log('\n   📋 Picklist Bill Cancel:');
  for (const item of cashCollection.picklistCollection.billCancelItems) {
    const product = await db.collection('products').findOne({ _id: item.productId });
    const packSize = product ? extractPackSize(product.packSize) : 40;
    
    allBillCancelItems.push({
      productId: item.productId,
      code: product?.code || 'UNKNOWN',
      name: item.productName,
      quantity: item.quantity,
      packSize
    });
    
    console.log(`      ${product?.code || 'UNKNOWN'}: +${item.quantity} (pack: ${packSize})`);
    console.log(`         Product: ${item.productName}`);
    
    if (product) {
      const key = product._id.toString();
      if (!stockChanges.has(key)) {
        stockChanges.set(key, {
          productId: product._id,
          code: product.code,
          name: item.productName,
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
  console.log('\n   📋 Counter Sales Bill Cancel:');
  for (const item of cashCollection.counterSalesCollection.billCancelItems) {
    const product = await db.collection('products').findOne({ _id: item.productId });
    const packSize = product ? extractPackSize(product.packSize) : 15;
    
    allBillCancelItems.push({
      productId: item.productId,
      code: product?.code || 'UNKNOWN',
      name: item.productName,
      quantity: item.quantity,
      packSize
    });
    
    console.log(`      ${product?.code || 'UNKNOWN'}: +${item.quantity} (pack: ${packSize})`);
    console.log(`         Product: ${item.productName}`);
    
    if (product) {
      const key = product._id.toString();
      if (!stockChanges.has(key)) {
        stockChanges.set(key, {
          productId: product._id,
          code: product.code,
          name: item.productName,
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

console.log('\n' + '='.repeat(100));
console.log('STEP 4: STOCK VERIFICATION TABLE');
console.log('='.repeat(100));

const billCancelProcessed = cashCollection?.billCancelStockProcessed || false;

console.log(`\n   ⚠️ Bill Cancel Stock Processed: ${billCancelProcessed}`);
if (!billCancelProcessed) {
  console.log('   → Bill cancel items will be added back when admin saves collection details\n');
}

console.log('-'.repeat(120));
console.log('| Code          | Pack | Initial | Picklist- | Counter- | BillCancel+ | Expected  | Actual    | Status      |');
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
  
  // Bill cancel is ONLY added if billCancelStockProcessed is true
  if (billCancelProcessed) {
    totalPieces += toTotalPieces(data.billCancelAdd, packSize);
  }
  
  const expectedStock = fromTotalPieces(totalPieces, packSize);
  
  const diff = Math.abs(actualStock - expectedStock);
  const status = diff < 0.01 ? '✅ OK' : `❌ DIFF: ${(actualStock - expectedStock).toFixed(2)}`;
  
  const codeStr = (data.code || 'UNKNOWN').padEnd(13);
  console.log(`| ${codeStr} | ${String(packSize).padStart(4)} | ${fmt(data.initial)} | ${fmt(data.picklistDeduct)} | ${fmt(data.counterDeduct)} | ${fmt(data.billCancelAdd)} | ${fmt(expectedStock)} | ${fmt(actualStock)} | ${status.padEnd(11)} |`);
  
  if (diff >= 0.01) {
    errors.push({
      code: data.code,
      packSize,
      picklistDeduct: data.picklistDeduct,
      counterDeduct: data.counterDeduct,
      billCancelAdd: data.billCancelAdd,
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
// DETAILED ANALYSIS OF DUPLICATE ITEMS
// ============================================

console.log('\n' + '='.repeat(100));
console.log('STEP 5: DUPLICATE ITEMS ANALYSIS');
console.log('='.repeat(100));

const duplicates = Object.entries(picklistByCode).filter(([_, data]) => data.count > 1);
if (duplicates.length > 0) {
  console.log('\n   Duplicate items found in picklist (should be aggregated correctly):');
  for (const [code, data] of duplicates) {
    const product = await db.collection('products').findOne({ code: code });
    const packSize = product ? extractPackSize(product.packSize) : 24;
    
    // Find individual items
    const items = driverLoad.pickListItems.filter(i => i.itemCode === code);
    console.log(`\n   📦 ${code} (Pack of ${packSize}):`);
    let totalPieces = 0;
    for (let i = 0; i < items.length; i++) {
      const pieces = toTotalPieces(items[i].sellQty, packSize);
      totalPieces += pieces;
      console.log(`      Item ${i+1}: sellQty = ${items[i].sellQty} → ${pieces} pieces`);
    }
    const aggregatedBoxesPieces = fromTotalPieces(totalPieces, packSize);
    console.log(`      Total: ${totalPieces} pieces = ${aggregatedBoxesPieces} boxes.pieces`);
    console.log(`      Actual DB qty: ${product?.quantity}`);
    
    const expectedQty = fromTotalPieces(toTotalPieces(1000, packSize) - totalPieces, packSize);
    console.log(`      Expected: 1000 - ${aggregatedBoxesPieces} = ${expectedQty}`);
    console.log(`      Match: ${Math.abs(product?.quantity - expectedQty) < 0.01 ? '✅' : '❌'}`);
  }
} else {
  console.log('\n   No duplicate items found.');
}

// ============================================
// SUMMARY
// ============================================

console.log('\n' + '='.repeat(100));
console.log('SUMMARY');
console.log('='.repeat(100));

console.log(`\n📊 Products Verified: ${stockChanges.size}`);
console.log(`   ✅ Correct: ${okCount}`);
console.log(`   ❌ Mismatches: ${errors.length}`);

if (errors.length > 0) {
  console.log('\n⚠️  MISMATCHES FOUND:');
  for (const err of errors) {
    console.log(`   - ${err.code}: Expected ${err.expected}, Got ${err.actual} (diff: ${err.diff})`);
  }
}

console.log('\n📋 BILL CANCEL STATUS:');
console.log(`   Flag: billCancelStockProcessed = ${billCancelProcessed}`);

if (!billCancelProcessed && allBillCancelItems.length > 0) {
  console.log(`\n   ⚠️  Bill cancel items NOT YET added back to stock!`);
  console.log(`   When admin saves collection, these will be added:`);
  for (const item of allBillCancelItems) {
    console.log(`   - ${item.code}: +${item.quantity} (${item.name})`);
  }
  
  console.log('\n   📊 After bill cancel processing, expected stock will be:');
  for (const item of allBillCancelItems) {
    const product = await db.collection('products').findOne({ _id: item.productId });
    if (product) {
      const currentQty = product.quantity || 0;
      const addPieces = toTotalPieces(item.quantity, item.packSize);
      const currentPieces = toTotalPieces(currentQty, item.packSize);
      const newPieces = currentPieces + addPieces;
      const newQty = fromTotalPieces(newPieces, item.packSize);
      console.log(`   - ${item.code}: ${currentQty} + ${item.quantity} = ${newQty}`);
    }
  }
} else if (billCancelProcessed) {
  console.log(`\n   ✅ Bill cancel items have been added back to stock.`);
}

console.log('\n' + '='.repeat(100));

await mongoose.disconnect();
