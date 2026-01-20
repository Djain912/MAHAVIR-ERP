/**
 * COMPREHENSIVE STOCK VERIFICATION SCRIPT
 * Verifies all stock calculations for Driver Load DL-20260119-001
 */

import mongoose from 'mongoose';
import dotenv from 'dotenv';

dotenv.config();

const MONGO_URI = process.env.MONGODB_URI || process.env.MONGO_URI || 'mongodb://localhost:27017/aborishudh';

// Connect to MongoDB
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
  return `${boxes} boxes + ${pieces} pieces (${value})`;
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

function subtractBoxesPieces(current, toSubtract, packSize) {
  const currentPieces = toTotalPieces(current, packSize);
  const subtractPieces = toTotalPieces(toSubtract, packSize);
  const resultPieces = currentPieces - subtractPieces;
  return fromTotalPieces(resultPieces, packSize);
}

function addBoxesPieces(current, toAdd, packSize) {
  const currentPieces = toTotalPieces(current, packSize);
  const addPieces = toTotalPieces(toAdd, packSize);
  const resultPieces = currentPieces + addPieces;
  return fromTotalPieces(resultPieces, packSize);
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
console.log('STOCK CALCULATION VERIFICATION FOR DRIVER LOAD DL-20260119-001');
console.log('=' .repeat(80));
console.log('\nINITIAL CONDITION: All products started with stock = 1000.00 (1000 boxes + 0 pieces)\n');

// Get the driver load
const driverLoad = await db.collection('driverloads').findOne({ loadNumber: 'DL-20260119-001' });
if (!driverLoad) {
  console.log('❌ Driver load not found!');
  process.exit(1);
}

console.log(`📦 Driver Load: ${driverLoad.loadNumber}`);
console.log(`   Status: ${driverLoad.status}`);
console.log(`   Driver: ${driverLoad.driverName}`);
console.log(`   Finalized: ${driverLoad.finalizedAt ? 'YES' : 'NO'}\n`);

// Get the cash collection
const cashCollection = await db.collection('cashcollections').findOne({ 
  driverLoadId: driverLoad._id 
});

console.log(`💰 Cash Collection Status: ${cashCollection?.status || 'Not Found'}`);
console.log(`   Bill Cancel Stock Processed: ${cashCollection?.billCancelStockProcessed || false}\n`);

// ============================================
// STEP 1: ANALYZE PICKLIST ITEMS TO DEDUCT
// ============================================

console.log('=' .repeat(80));
console.log('STEP 1: PICKLIST ITEMS STOCK DEDUCTION (on finalizeDriverLoad)');
console.log('=' .repeat(80));
console.log('\nFormula: newStock = currentStock - sellQty (in boxes.pieces format)\n');

// Aggregate duplicate items in picklist (like we fixed in the code)
const picklistAggregated = {};
for (const item of driverLoad.pickListItems) {
  if (item.isRgb) continue; // RGB items don't affect stock
  
  const key = item.itemCode;
  if (!picklistAggregated[key]) {
    picklistAggregated[key] = {
      itemCode: item.itemCode,
      itemName: item.itemName,
      sellQty: 0,
      occurrences: 0
    };
  }
  picklistAggregated[key].sellQty = parseFloat((picklistAggregated[key].sellQty + item.sellQty).toFixed(2));
  picklistAggregated[key].occurrences++;
}

console.log('📋 PICKLIST ITEMS (Non-RGB, Aggregated for duplicates):');
console.log('-'.repeat(80));

let picklistDeductionLog = [];
for (const [code, item] of Object.entries(picklistAggregated)) {
  const product = await db.collection('products').findOne({ itemCode: code });
  const packSize = product ? extractPackSize(product.packSize) : 24;
  
  const deductPieces = toTotalPieces(item.sellQty, packSize);
  const expectedAfterDeduct = fromTotalPieces(toTotalPieces(1000, packSize) - deductPieces, packSize);
  
  const dupNote = item.occurrences > 1 ? ` [DUPLICATE x${item.occurrences}]` : '';
  console.log(`   ${code}${dupNote}:`);
  console.log(`      Pack Size: ${packSize}`);
  console.log(`      Sell Qty: ${formatBoxesPieces(item.sellQty)} = ${deductPieces} pieces`);
  console.log(`      Expected Stock: 1000 - ${item.sellQty} = ${expectedAfterDeduct}`);
  
  picklistDeductionLog.push({
    itemCode: code,
    packSize,
    sellQty: item.sellQty,
    deductPieces,
    expectedStock: expectedAfterDeduct,
    isDuplicate: item.occurrences > 1
  });
}

// ============================================
// STEP 2: ANALYZE COUNTER SALE ITEMS TO DEDUCT
// ============================================

console.log('\n' + '=' .repeat(80));
console.log('STEP 2: COUNTER SALE ITEMS STOCK DEDUCTION (on finalizeDriverLoad)');
console.log('=' .repeat(80));
console.log('\nFormula: newStock = currentStock - quantity (in boxes.pieces format)\n');

let counterSaleDeductionLog = [];
for (const order of driverLoad.counterSaleOrders) {
  console.log(`📦 Order: ${order.orderNumber} - ${order.customerName}`);
  
  for (const item of order.items) {
    const product = await db.collection('products').findOne({ _id: item.productId });
    const packSize = product ? extractPackSize(product.packSize) : 15;
    
    // Counter sale quantity is in boxes (whole number usually)
    const deductPieces = toTotalPieces(item.quantity, packSize);
    const expectedAfterDeduct = fromTotalPieces(toTotalPieces(1000, packSize) - deductPieces, packSize);
    
    console.log(`   ${item.productCode}:`);
    console.log(`      Product: ${item.productName}`);
    console.log(`      Pack Size: ${packSize}`);
    console.log(`      Quantity: ${item.quantity} boxes = ${deductPieces} pieces`);
    console.log(`      Expected Stock: 1000 - ${item.quantity} = ${expectedAfterDeduct}`);
    
    counterSaleDeductionLog.push({
      itemCode: item.productCode,
      productId: item.productId,
      packSize,
      quantity: item.quantity,
      deductPieces,
      expectedStock: expectedAfterDeduct
    });
  }
}

// ============================================
// STEP 3: ANALYZE BILL CANCEL ITEMS TO ADD BACK
// ============================================

console.log('\n' + '=' .repeat(80));
console.log('STEP 3: BILL CANCEL ITEMS STOCK ADDITION (on admin save collection)');
console.log('=' .repeat(80));
console.log('\nFormula: newStock = currentStock + billCancelQty (in boxes.pieces format)\n');

let billCancelAdditionLog = [];

// From picklist collection
if (cashCollection?.picklistCollection?.billCancelItems?.length > 0) {
  console.log('📋 PICKLIST BILL CANCEL ITEMS:');
  for (const item of cashCollection.picklistCollection.billCancelItems) {
    const product = await db.collection('products').findOne({ _id: item.productId });
    const packSize = product ? extractPackSize(product.packSize) : 40;
    
    const addPieces = toTotalPieces(item.quantity, packSize);
    
    console.log(`   ${product?.itemCode || 'Unknown'}:`);
    console.log(`      Product: ${item.productName}`);
    console.log(`      Pack Size: ${packSize}`);
    console.log(`      Cancel Qty: ${formatBoxesPieces(item.quantity)} = ${addPieces} pieces`);
    console.log(`      Stock to ADD BACK: +${item.quantity}`);
    
    billCancelAdditionLog.push({
      productId: item.productId,
      itemCode: product?.itemCode,
      productName: item.productName,
      packSize,
      quantity: item.quantity,
      addPieces
    });
  }
}

// From counter sales collection
if (cashCollection?.counterSalesCollection?.billCancelItems?.length > 0) {
  console.log('\n📋 COUNTER SALES BILL CANCEL ITEMS:');
  for (const item of cashCollection.counterSalesCollection.billCancelItems) {
    const product = await db.collection('products').findOne({ _id: item.productId });
    const packSize = product ? extractPackSize(product.packSize) : 15;
    
    const addPieces = toTotalPieces(item.quantity, packSize);
    
    console.log(`   ${product?.itemCode || 'Unknown'}:`);
    console.log(`      Product: ${item.productName}`);
    console.log(`      Pack Size: ${packSize}`);
    console.log(`      Cancel Qty: ${formatBoxesPieces(item.quantity)} = ${addPieces} pieces`);
    console.log(`      Stock to ADD BACK: +${item.quantity}`);
    
    billCancelAdditionLog.push({
      productId: item.productId,
      itemCode: product?.itemCode,
      productName: item.productName,
      packSize,
      quantity: item.quantity,
      addPieces
    });
  }
}

// ============================================
// STEP 4: VERIFY ACTUAL STOCK IN DATABASE
// ============================================

console.log('\n' + '=' .repeat(80));
console.log('STEP 4: ACTUAL STOCK VERIFICATION');
console.log('=' .repeat(80));
console.log('\nChecking current stock values in database...\n');

// Combine all products that should have been affected
const allAffectedProducts = new Map();

// Add picklist items
for (const item of picklistDeductionLog) {
  const product = await db.collection('products').findOne({ itemCode: item.itemCode });
  if (product) {
    const key = product._id.toString();
    if (!allAffectedProducts.has(key)) {
      allAffectedProducts.set(key, {
        productId: product._id,
        itemCode: item.itemCode,
        productName: product.name,
        packSize: item.packSize,
        initialStock: 1000,
        picklistDeduct: 0,
        counterDeduct: 0,
        billCancelAdd: 0
      });
    }
    allAffectedProducts.get(key).picklistDeduct += item.sellQty;
  }
}

// Add counter sale items
for (const item of counterSaleDeductionLog) {
  const key = item.productId.toString();
  if (!allAffectedProducts.has(key)) {
    const product = await db.collection('products').findOne({ _id: item.productId });
    allAffectedProducts.set(key, {
      productId: item.productId,
      itemCode: item.itemCode,
      productName: product?.name,
      packSize: item.packSize,
      initialStock: 1000,
      picklistDeduct: 0,
      counterDeduct: 0,
      billCancelAdd: 0
    });
  }
  allAffectedProducts.get(key).counterDeduct += item.quantity;
}

// Add bill cancel items
for (const item of billCancelAdditionLog) {
  const key = item.productId.toString();
  if (!allAffectedProducts.has(key)) {
    const product = await db.collection('products').findOne({ _id: item.productId });
    allAffectedProducts.set(key, {
      productId: item.productId,
      itemCode: item.itemCode,
      productName: item.productName,
      packSize: item.packSize,
      initialStock: 1000,
      picklistDeduct: 0,
      counterDeduct: 0,
      billCancelAdd: 0
    });
  }
  allAffectedProducts.get(key).billCancelAdd += item.quantity;
}

// Now verify each product
console.log('PRODUCT STOCK VERIFICATION:');
console.log('-'.repeat(100));
console.log('| Item Code    | Pack | Initial | Picklist | Counter | BillCancel | Expected | Actual   | Status |');
console.log('-'.repeat(100));

let errors = [];
let warnings = [];

for (const [key, data] of allAffectedProducts) {
  const product = await db.collection('products').findOne({ _id: data.productId });
  const actualStock = product?.quantity || 0;
  
  // Calculate expected stock using boxes.pieces arithmetic
  const packSize = data.packSize;
  
  // Start with initial
  let totalPieces = toTotalPieces(data.initialStock, packSize);
  
  // Subtract picklist
  totalPieces -= toTotalPieces(data.picklistDeduct, packSize);
  
  // Subtract counter sales
  totalPieces -= toTotalPieces(data.counterDeduct, packSize);
  
  // Add bill cancel (if processed)
  if (cashCollection?.billCancelStockProcessed) {
    totalPieces += toTotalPieces(data.billCancelAdd, packSize);
  }
  
  const expectedStock = fromTotalPieces(totalPieces, packSize);
  
  const status = Math.abs(actualStock - expectedStock) < 0.01 ? '✅ OK' : '❌ MISMATCH';
  
  const itemCodeStr = (data.itemCode || 'UNKNOWN').padEnd(12);
  console.log(`| ${itemCodeStr} | ${String(packSize).padStart(4)} | ${String(data.initialStock).padStart(7)} | ${String(data.picklistDeduct).padStart(8)} | ${String(data.counterDeduct).padStart(7)} | ${String(data.billCancelAdd).padStart(10)} | ${String(expectedStock).padStart(8)} | ${String(actualStock).padStart(8)} | ${status} |`);
  
  if (Math.abs(actualStock - expectedStock) >= 0.01) {
    errors.push({
      itemCode: data.itemCode || 'UNKNOWN',
      expected: expectedStock,
      actual: actualStock,
      diff: actualStock - expectedStock
    });
  }
}

console.log('-'.repeat(100));

// ============================================
// STEP 5: CHECK BILL CANCEL STOCK PROCESSED FLAG
// ============================================

console.log('\n' + '=' .repeat(80));
console.log('STEP 5: BILL CANCEL STOCK PROCESSING STATUS');
console.log('=' .repeat(80));

console.log(`\n📌 billCancelStockProcessed flag: ${cashCollection?.billCancelStockProcessed}`);

if (!cashCollection?.billCancelStockProcessed) {
  console.log('\n⚠️  Bill cancel stock has NOT been processed yet!');
  console.log('   This means the bill cancel items have not been added back to stock.');
  console.log('   The stock should be added back when admin saves the collection details.\n');
  
  console.log('   Bill Cancel Items that SHOULD be added back:');
  for (const item of billCancelAdditionLog) {
    console.log(`   - ${item.itemCode}: +${item.quantity} (${formatBoxesPieces(item.quantity)})`);
  }
} else {
  console.log('\n✅ Bill cancel stock has been processed!');
  console.log('   Stock for cancelled items should have been added back.\n');
}

// ============================================
// STEP 6: CREDIT MANAGEMENT VERIFICATION
// ============================================

console.log('\n' + '=' .repeat(80));
console.log('STEP 6: CREDIT MANAGEMENT ENTRIES (for reference)');
console.log('=' .repeat(80));

// Check cheque allocations
console.log('\n📋 CHEQUE ALLOCATIONS:');
if (cashCollection?.chequeAllocations?.length > 0) {
  for (const cheque of cashCollection.chequeAllocations) {
    console.log(`   Shop: ${cheque.shopName} (${cheque.shopType})`);
    console.log(`   Amount: ₹${cheque.amount}`);
    console.log(`   Cheque #: ${cheque.chequeNumber}`);
    console.log(`   Status: ${cheque.status}`);
    console.log('');
  }
} else {
  console.log('   No cheque allocations found.');
}

// Check credit allocations
console.log('\n📋 CREDIT ALLOCATIONS:');
if (cashCollection?.creditAllocations?.length > 0) {
  for (const credit of cashCollection.creditAllocations) {
    console.log(`   Shop: ${credit.shopName}`);
    console.log(`   Amount: ₹${credit.amount}`);
    console.log('');
  }
} else {
  console.log('   No credit allocations found (user confirmed this is expected).');
}

// ============================================
// SUMMARY
// ============================================

console.log('\n' + '=' .repeat(80));
console.log('SUMMARY');
console.log('=' .repeat(80));

console.log('\n📊 STOCK FLOW SUMMARY:');
console.log('   1. Initial Stock: 1000.00 for all products');
console.log(`   2. Driver Load Finalized: ${driverLoad.finalizedAt ? 'YES' : 'NO'}`);
console.log(`   3. Stock Deducted: ${driverLoad.status === 'Assigned' ? 'YES (on finalize)' : 'PENDING'}`);
console.log(`   4. Bill Cancel Processed: ${cashCollection?.billCancelStockProcessed ? 'YES' : 'NO'}`);

console.log('\n📊 CALCULATION VERIFICATION:');
if (errors.length === 0) {
  console.log('   ✅ All stock calculations are CORRECT!');
} else {
  console.log(`   ❌ Found ${errors.length} stock mismatches:`);
  for (const err of errors) {
    console.log(`      - ${err.itemCode}: Expected ${err.expected}, Got ${err.actual} (diff: ${err.diff})`);
  }
}

console.log('\n📊 DUPLICATE ITEM HANDLING:');
const duplicates = picklistDeductionLog.filter(p => p.isDuplicate);
if (duplicates.length > 0) {
  console.log('   Found duplicate items in picklist (aggregated correctly):');
  for (const dup of duplicates) {
    console.log(`   - ${dup.itemCode}: Total sellQty = ${dup.sellQty}`);
  }
} else {
  console.log('   No duplicate items in picklist.');
}

console.log('\n' + '=' .repeat(80));
console.log('END OF VERIFICATION');
console.log('=' .repeat(80));

await mongoose.disconnect();
