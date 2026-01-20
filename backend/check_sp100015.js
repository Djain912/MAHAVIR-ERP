import mongoose from 'mongoose';
import dotenv from 'dotenv';
dotenv.config();
await mongoose.connect(process.env.MONGODB_URI);
const db = mongoose.connection.db;

console.log('='.repeat(80));
console.log('PRODUCT LOOKUP AND STOCK CHECK');
console.log('='.repeat(80));

// Check SP100015
const sp100015 = await db.collection('products').findOne({ 
  code: { $regex: 'SP100015', $options: 'i' } 
});
console.log('\n📦 SP100015 Product:');
console.log('   _id:', sp100015?._id);
console.log('   code:', sp100015?.code);
console.log('   name:', sp100015?.brandFullName);
console.log('   packSize:', sp100015?.packSize);
console.log('   quantity:', sp100015?.quantity);

// Check LIM100015
const lim100015 = await db.collection('products').findOne({ 
  code: { $regex: 'LIM100015', $options: 'i' } 
});
console.log('\n📦 LIM100015 Product:');
console.log('   _id:', lim100015?._id);
console.log('   code:', lim100015?.code);
console.log('   name:', lim100015?.brandFullName);
console.log('   packSize:', lim100015?.packSize);
console.log('   quantity:', lim100015?.quantity);

// Get Driver Load details
console.log('\n' + '='.repeat(80));
console.log('DRIVER LOAD ANALYSIS');
console.log('='.repeat(80));

const driverLoad = await db.collection('driverloads').findOne({ loadNumber: 'DL-20260119-001' });

// Check picklist for SP100015
const sp100015InPicklist = driverLoad.pickListItems.filter(i => 
  i.itemCode === 'SP100015' || i.itemCode.includes('SP100015')
);
console.log('\n📋 SP100015 in Picklist:');
for (const item of sp100015InPicklist) {
  console.log(`   sellQty: ${item.sellQty}, loQty: ${item.loQty}`);
}
if (sp100015InPicklist.length === 0) console.log('   Not found');

// Check counter sales for SP100015
console.log('\n📋 SP100015 in Counter Sales:');
for (const order of driverLoad.counterSaleOrders) {
  const items = order.items.filter(i => 
    i.productCode === 'SP100015' || i.productCode?.includes('SP100015')
  );
  for (const item of items) {
    console.log(`   Order ${order.orderNumber}: qty = ${item.quantity} (productId: ${item.productId})`);
  }
}

// Now let's check if counterSaleOrders had stockDeducted
console.log('\n' + '='.repeat(80));
console.log('COUNTER SALE ORDERS STATUS');
console.log('='.repeat(80));

const cs1 = await db.collection('countersaleorders').findOne({ 
  orderNumber: 'CS-000001' 
});
console.log('\n📦 CS-000001:');
console.log('   stockDeducted:', cs1?.stockDeducted);
console.log('   stockDeductedAt:', cs1?.stockDeductedAt);
console.log('   deliveryStatus:', cs1?.deliveryStatus);

const cs2 = await db.collection('countersaleorders').findOne({ 
  orderNumber: 'CS-000002' 
});
console.log('\n📦 CS-000002:');
console.log('   stockDeducted:', cs2?.stockDeducted);
console.log('   stockDeductedAt:', cs2?.stockDeductedAt);
console.log('   deliveryStatus:', cs2?.deliveryStatus);

// Check Picklist
console.log('\n' + '='.repeat(80));
console.log('PICKLIST STATUS');
console.log('='.repeat(80));

const picklist = await db.collection('picklistextracteds').findOne({
  pickListNumber: '11521003000269'
});
console.log('\n📋 Picklist 11521003000269:');
console.log('   status:', picklist?.status);
console.log('   stockReduced:', picklist?.stockReduced);
console.log('   stockReducedAt:', picklist?.stockReducedAt);

// Summary calculation
console.log('\n' + '='.repeat(80));
console.log('SP100015 STOCK CALCULATION');
console.log('='.repeat(80));

const packSize = 15;  // Pack of 15

// In picklist
const picklistDeduct = sp100015InPicklist.reduce((sum, i) => sum + (i.sellQty || 0), 0);
console.log(`\n   Picklist sellQty: ${picklistDeduct}`);

// In counter sales
const counterDeduct = driverLoad.counterSaleOrders.reduce((sum, o) => {
  return sum + o.items.filter(i => i.productCode === 'SP100015')
    .reduce((s, i) => s + (i.quantity || 0), 0);
}, 0);
console.log(`   Counter Sale qty: ${counterDeduct}`);

// Total
const totalDeduct = picklistDeduct + counterDeduct;
console.log(`   Total Deduct: ${totalDeduct}`);

// Calculate expected
const initial = 1000;
const initialPieces = initial * packSize;
const deductPieces = totalDeduct * packSize;
const expectedPieces = initialPieces - deductPieces;
const expectedBoxes = Math.floor(expectedPieces / packSize);
const expectedRemPieces = expectedPieces % packSize;
const expected = expectedBoxes + expectedRemPieces / 100;

console.log(`\n   Calculation:`);
console.log(`   Initial: ${initial} boxes (${initialPieces} pieces)`);
console.log(`   - Total Deduct: ${totalDeduct} boxes (${deductPieces} pieces)`);
console.log(`   = Expected: ${expected} boxes (${expectedPieces} pieces)`);
console.log(`   Actual: ${sp100015?.quantity}`);

if (sp100015?.quantity !== expected) {
  console.log(`\n   ❌ MISMATCH! Diff: ${sp100015?.quantity - expected}`);
} else {
  console.log(`\n   ✅ MATCHES!`);
}

await mongoose.disconnect();
