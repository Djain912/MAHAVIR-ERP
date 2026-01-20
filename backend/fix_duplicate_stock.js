/**
 * FIX STOCK FOR DUPLICATE ITEMS
 * 
 * These 3 products were affected by the duplicate aggregation bug:
 * - TU25028: Expected 986.21, Actual 985.07, Need to ADD 1.14
 * - SP2.25: Expected 997.06, Actual 995.04, Need to ADD 2.02  
 * - TU2.25: Expected 997.03, Actual 996.02, Need to ADD 1.01
 */

import mongoose from 'mongoose';
import dotenv from 'dotenv';
dotenv.config();
await mongoose.connect(process.env.MONGODB_URI);
const db = mongoose.connection.db;

console.log('='.repeat(80));
console.log('STOCK CORRECTION FOR DUPLICATE ITEM BUG');
console.log('='.repeat(80));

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

// Products to fix
const fixes = [
  { code: 'TU25028', packSize: 28, expected: 986.21 },
  { code: 'SP2.25', packSize: 9, expected: 997.06 },
  { code: 'TU2.25', packSize: 9, expected: 997.03 }
];

for (const fix of fixes) {
  const product = await db.collection('products').findOne({ code: fix.code });
  if (!product) {
    console.log(`\n❌ ${fix.code}: Product not found!`);
    continue;
  }
  
  const actual = product.quantity;
  const diff = fix.expected - actual;
  
  console.log(`\n📦 ${fix.code}:`);
  console.log(`   Current: ${actual}`);
  console.log(`   Expected: ${fix.expected}`);
  console.log(`   Diff: ${diff > 0 ? '+' : ''}${diff.toFixed(2)}`);
  
  if (Math.abs(diff) < 0.01) {
    console.log(`   ✅ Already correct, no fix needed`);
    continue;
  }
  
  // Calculate new quantity using boxes.pieces arithmetic
  const actualPieces = toTotalPieces(actual, fix.packSize);
  const diffPieces = toTotalPieces(Math.abs(diff), fix.packSize);
  const newPieces = diff > 0 ? actualPieces + diffPieces : actualPieces - diffPieces;
  const newQty = fromTotalPieces(newPieces, fix.packSize);
  
  console.log(`   Calculation: ${actual} → ${actualPieces} pieces`);
  console.log(`   Adjustment: ${diff > 0 ? '+' : '-'}${diffPieces} pieces`);
  console.log(`   New: ${newPieces} pieces → ${newQty}`);
  
  // Update in database
  const result = await db.collection('products').updateOne(
    { code: fix.code },
    { $set: { quantity: newQty } }
  );
  
  if (result.modifiedCount === 1) {
    console.log(`   ✅ Fixed! Updated to ${newQty}`);
  } else {
    console.log(`   ❌ Update failed`);
  }
}

// Verify
console.log('\n' + '='.repeat(80));
console.log('VERIFICATION');
console.log('='.repeat(80));

for (const fix of fixes) {
  const product = await db.collection('products').findOne({ code: fix.code });
  const match = Math.abs(product.quantity - fix.expected) < 0.01;
  console.log(`\n${fix.code}: ${product.quantity} (expected ${fix.expected}) ${match ? '✅' : '❌'}`);
}

console.log('\n' + '='.repeat(80));

await mongoose.disconnect();
