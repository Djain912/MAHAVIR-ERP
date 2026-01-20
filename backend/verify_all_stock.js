import mongoose from 'mongoose';
import dotenv from 'dotenv';
dotenv.config();
await mongoose.connect(process.env.MONGODB_URI);
const db = mongoose.connection.db;

console.log('='.repeat(100));
console.log('COMPLETE STOCK VERIFICATION FOR ALL PRODUCTS');
console.log('='.repeat(100));

// Helper functions
function extractPackSize(packSizeStr) {
  if (!packSizeStr) return 24;
  const match = packSizeStr.match(/\(Pack of (\d+)\)/i);
  return match ? parseInt(match[1], 10) : 24;
}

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

// Get Driver Load
const driverLoad = await db.collection('driverloads').findOne({ loadNumber: 'DL-20260119-001' });
const cashCollection = await db.collection('cashcollections').findOne({ driverLoadId: driverLoad._id });

console.log(`\n📋 Load: ${driverLoad.loadNumber}`);
console.log(`   Finalized: ${driverLoad.finalizedAt ? 'YES' : 'NO'}`);
console.log(`   Bill Cancel Processed: ${cashCollection?.billCancelStockProcessed || false}`);

// Get all products from DB
const allProducts = await db.collection('products').find({}).toArray();
const productByCode = {};
allProducts.forEach(p => {
  productByCode[p.code] = p;
  // Also map variations
  if (p.code) {
    const parts = p.code.split('/');
    parts.forEach(part => {
      if (!productByCode[part]) productByCode[part] = p;
    });
  }
});

console.log(`\n📦 Total Products in DB: ${allProducts.length}`);

// Track all changes
const stockChanges = {}; // code -> { initial, picklistDeduct, counterDeduct, billCancelAdd, expected, actual }

// STEP 1: Process Picklist Items (aggregate duplicates)
console.log('\n' + '='.repeat(100));
console.log('STEP 1: PICKLIST STOCK DEDUCTIONS');
console.log('='.repeat(100));

const picklistByCode = {};
for (const item of driverLoad.pickListItems) {
  if (item.isRgb) continue;
  
  const code = item.itemCode;
  if (!picklistByCode[code]) {
    picklistByCode[code] = { sellQty: 0, count: 0 };
  }
  picklistByCode[code].sellQty += item.sellQty;
  picklistByCode[code].count++;
}

let picklistMissing = 0;
let picklistFound = 0;

for (const [code, data] of Object.entries(picklistByCode)) {
  const product = productByCode[code];
  if (!product) {
    console.log(`   ⚠️  ${code}: NOT FOUND in DB`);
    picklistMissing++;
    continue;
  }
  
  picklistFound++;
  const packSize = extractPackSize(product.packSize);
  const dup = data.count > 1 ? ` [x${data.count}]` : '';
  
  if (!stockChanges[product.code]) {
    stockChanges[product.code] = {
      productId: product._id,
      packSize,
      initial: 1000,
      picklistDeduct: 0,
      counterDeduct: 0,
      billCancelAdd: 0
    };
  }
  stockChanges[product.code].picklistDeduct = data.sellQty;
  
  console.log(`   ✅ ${code}${dup}: sellQty=${data.sellQty} (pack: ${packSize})`);
}

console.log(`\n   Summary: ${picklistFound} found, ${picklistMissing} missing`);

// STEP 2: Process Counter Sale Items
console.log('\n' + '='.repeat(100));
console.log('STEP 2: COUNTER SALE STOCK DEDUCTIONS');
console.log('='.repeat(100));

for (const order of driverLoad.counterSaleOrders) {
  console.log(`\n   📦 ${order.orderNumber} - ${order.customerName}:`);
  
  for (const item of order.items) {
    // Counter sales store productId, not code - need to find product
    const product = allProducts.find(p => p._id.toString() === item.productId.toString());
    if (!product) {
      console.log(`      ⚠️  ProductId ${item.productId}: NOT FOUND`);
      continue;
    }
    
    const packSize = extractPackSize(product.packSize);
    
    if (!stockChanges[product.code]) {
      stockChanges[product.code] = {
        productId: product._id,
        packSize,
        initial: 1000,
        picklistDeduct: 0,
        counterDeduct: 0,
        billCancelAdd: 0
      };
    }
    stockChanges[product.code].counterDeduct += item.quantity;
    
    console.log(`      ✅ ${product.code}: qty=${item.quantity} (pack: ${packSize})`);
  }
}

// STEP 3: Process Bill Cancel Items
console.log('\n' + '='.repeat(100));
console.log('STEP 3: BILL CANCEL ITEMS (TO BE ADDED BACK)');
console.log('='.repeat(100));

const billCancelItems = [];

// Picklist bill cancel
if (cashCollection?.picklistCollection?.billCancelItems?.length > 0) {
  console.log('\n   📋 Picklist Bill Cancel:');
  for (const item of cashCollection.picklistCollection.billCancelItems) {
    const product = allProducts.find(p => p._id.toString() === item.productId.toString());
    console.log(`      ${product?.code || 'UNKNOWN'}: +${item.quantity}`);
    
    if (product) {
      const packSize = extractPackSize(product.packSize);
      if (!stockChanges[product.code]) {
        stockChanges[product.code] = {
          productId: product._id,
          packSize,
          initial: 1000,
          picklistDeduct: 0,
          counterDeduct: 0,
          billCancelAdd: 0
        };
      }
      stockChanges[product.code].billCancelAdd += item.quantity;
      billCancelItems.push({ code: product.code, qty: item.quantity });
    }
  }
}

// Counter sales bill cancel
if (cashCollection?.counterSalesCollection?.billCancelItems?.length > 0) {
  console.log('\n   📋 Counter Sales Bill Cancel:');
  for (const item of cashCollection.counterSalesCollection.billCancelItems) {
    const product = allProducts.find(p => p._id.toString() === item.productId.toString());
    console.log(`      ${product?.code || 'UNKNOWN'}: +${item.quantity}`);
    
    if (product) {
      const packSize = extractPackSize(product.packSize);
      if (!stockChanges[product.code]) {
        stockChanges[product.code] = {
          productId: product._id,
          packSize,
          initial: 1000,
          picklistDeduct: 0,
          counterDeduct: 0,
          billCancelAdd: 0
        };
      }
      stockChanges[product.code].billCancelAdd += item.quantity;
      billCancelItems.push({ code: product.code, qty: item.quantity });
    }
  }
}

// STEP 4: Verify Stock
console.log('\n' + '='.repeat(100));
console.log('STEP 4: STOCK VERIFICATION TABLE');
console.log('='.repeat(100));

console.log('\n' + '-'.repeat(115));
console.log('| Code          | Pack | Initial | Picklist- | Counter- | BillCancel+ | Expected | Actual   | Status      |');
console.log('-'.repeat(115));

let errors = [];
let okCount = 0;

for (const [code, data] of Object.entries(stockChanges)) {
  const product = productByCode[code];
  const actualStock = product?.quantity || 0;
  const packSize = data.packSize;
  
  // Calculate expected (bill cancel NOT processed yet)
  let totalPieces = toTotalPieces(data.initial, packSize);
  totalPieces -= toTotalPieces(data.picklistDeduct, packSize);
  totalPieces -= toTotalPieces(data.counterDeduct, packSize);
  // Bill cancel NOT added because billCancelStockProcessed = false
  
  const expectedStock = fromTotalPieces(totalPieces, packSize);
  
  const diff = Math.abs(actualStock - expectedStock);
  const status = diff < 0.01 ? '✅ OK' : `❌ ${(actualStock - expectedStock).toFixed(2)}`;
  
  const codeStr = code.substring(0, 13).padEnd(13);
  const packStr = String(packSize).padStart(4);
  const initStr = String(data.initial.toFixed(2)).padStart(7);
  const pickStr = String(data.picklistDeduct.toFixed(2)).padStart(9);
  const countStr = String(data.counterDeduct.toFixed(2)).padStart(8);
  const billStr = String(data.billCancelAdd.toFixed(2)).padStart(11);
  const expStr = String(expectedStock.toFixed(2)).padStart(8);
  const actStr = String(actualStock.toFixed(2)).padStart(8);
  
  console.log(`| ${codeStr} | ${packStr} | ${initStr} | ${pickStr} | ${countStr} | ${billStr} | ${expStr} | ${actStr} | ${status.padEnd(11)} |`);
  
  if (diff >= 0.01) {
    errors.push({ code, expected: expectedStock, actual: actualStock, diff: actualStock - expectedStock });
  } else {
    okCount++;
  }
}

console.log('-'.repeat(115));

// SUMMARY
console.log('\n' + '='.repeat(100));
console.log('SUMMARY');
console.log('='.repeat(100));

console.log(`\n📊 Products Verified: ${Object.keys(stockChanges).length}`);
console.log(`   ✅ Correct: ${okCount}`);
console.log(`   ❌ Mismatches: ${errors.length}`);

if (errors.length > 0) {
  console.log('\n⚠️  MISMATCHES:');
  for (const err of errors) {
    console.log(`   - ${err.code}: Expected ${err.expected}, Got ${err.actual} (diff: ${err.diff})`);
  }
}

console.log('\n📋 Bill Cancel Status:');
console.log(`   billCancelStockProcessed: ${cashCollection?.billCancelStockProcessed}`);
if (!cashCollection?.billCancelStockProcessed) {
  console.log(`\n   ⚠️  Bill cancel items NOT YET added back to stock!`);
  console.log(`   When admin saves collection, these will be added back:`);
  for (const item of billCancelItems) {
    console.log(`   - ${item.code}: +${item.qty}`);
  }
}

console.log('\n' + '='.repeat(100));

await mongoose.disconnect();
