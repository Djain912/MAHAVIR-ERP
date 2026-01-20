import mongoose from 'mongoose';
import dotenv from 'dotenv';
dotenv.config();
await mongoose.connect(process.env.MONGODB_URI);
const db = mongoose.connection.db;

console.log('='.repeat(100));
console.log('DUPLICATE ITEM ANALYSIS - TU25028, SP2.25, TU2.25');
console.log('='.repeat(100));

const driverLoad = await db.collection('driverloads').findOne({ loadNumber: 'DL-20260119-001' });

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

// =========================
// TU25028 ANALYSIS
// =========================
console.log('\n' + '='.repeat(80));
console.log('TU25028 ANALYSIS (Pack of 28)');
console.log('='.repeat(80));

const tu25028Items = driverLoad.pickListItems.filter(i => i.itemCode === 'TU25028');
console.log(`\nOccurrences in picklist: ${tu25028Items.length}`);

let totalSellQtyRaw = 0;
for (let i = 0; i < tu25028Items.length; i++) {
  console.log(`   Item ${i+1}: sellQty = ${tu25028Items[i].sellQty}`);
  totalSellQtyRaw += tu25028Items[i].sellQty;
}
console.log(`\nRaw sum (JS floating point): ${totalSellQtyRaw}`);

// Correct way using pieces
const packSize28 = 28;
let totalPieces = 0;
for (const item of tu25028Items) {
  const pieces = toTotalPieces(item.sellQty, packSize28);
  console.log(`   ${item.sellQty} = ${pieces} pieces`);
  totalPieces += pieces;
}
console.log(`\nTotal pieces: ${totalPieces}`);
const correctBoxesPieces = fromTotalPieces(totalPieces, packSize28);
console.log(`Correct boxes.pieces: ${correctBoxesPieces}`);

// Expected vs Actual
const tu25028Product = await db.collection('products').findOne({ code: 'TU25028' });
console.log(`\nDB quantity: ${tu25028Product?.quantity}`);

const expected28 = fromTotalPieces(toTotalPieces(1000, packSize28) - totalPieces, packSize28);
console.log(`Expected: 1000 - ${correctBoxesPieces} = ${expected28}`);
console.log(`Actual: ${tu25028Product?.quantity}`);
console.log(`Match: ${Math.abs(tu25028Product?.quantity - expected28) < 0.01 ? '✅' : '❌'}`);

// =========================
// SP2.25 ANALYSIS
// =========================
console.log('\n' + '='.repeat(80));
console.log('SP2.25 ANALYSIS (Pack of 9)');
console.log('='.repeat(80));

const sp225Items = driverLoad.pickListItems.filter(i => i.itemCode === 'SP2.25');
console.log(`\nOccurrences in picklist: ${sp225Items.length}`);

let totalSellQtyRaw2 = 0;
for (let i = 0; i < sp225Items.length; i++) {
  console.log(`   Item ${i+1}: sellQty = ${sp225Items[i].sellQty}`);
  totalSellQtyRaw2 += sp225Items[i].sellQty;
}
console.log(`\nRaw sum (JS floating point): ${totalSellQtyRaw2}`);

const packSize9 = 9;
let totalPieces2 = 0;
for (const item of sp225Items) {
  const pieces = toTotalPieces(item.sellQty, packSize9);
  console.log(`   ${item.sellQty} = ${pieces} pieces`);
  totalPieces2 += pieces;
}
console.log(`\nTotal pieces: ${totalPieces2}`);
const correctBoxesPieces2 = fromTotalPieces(totalPieces2, packSize9);
console.log(`Correct boxes.pieces: ${correctBoxesPieces2}`);

const sp225Product = await db.collection('products').findOne({ code: 'SP2.25' });
console.log(`\nDB quantity: ${sp225Product?.quantity}`);

const expected9 = fromTotalPieces(toTotalPieces(1000, packSize9) - totalPieces2, packSize9);
console.log(`Expected: 1000 - ${correctBoxesPieces2} = ${expected9}`);
console.log(`Actual: ${sp225Product?.quantity}`);
console.log(`Match: ${Math.abs(sp225Product?.quantity - expected9) < 0.01 ? '✅' : '❌'}`);

// =========================
// TU2.25 ANALYSIS  
// =========================
console.log('\n' + '='.repeat(80));
console.log('TU2.25 ANALYSIS (Pack of 9)');
console.log('='.repeat(80));

const tu225Items = driverLoad.pickListItems.filter(i => i.itemCode === 'TU2.25');
console.log(`\nOccurrences in picklist: ${tu225Items.length}`);

let totalSellQtyRaw3 = 0;
for (let i = 0; i < tu225Items.length; i++) {
  console.log(`   Item ${i+1}: sellQty = ${tu225Items[i].sellQty}`);
  totalSellQtyRaw3 += tu225Items[i].sellQty;
}
console.log(`\nRaw sum (JS floating point): ${totalSellQtyRaw3}`);

let totalPieces3 = 0;
for (const item of tu225Items) {
  const pieces = toTotalPieces(item.sellQty, packSize9);
  console.log(`   ${item.sellQty} = ${pieces} pieces`);
  totalPieces3 += pieces;
}
console.log(`\nTotal pieces: ${totalPieces3}`);
const correctBoxesPieces3 = fromTotalPieces(totalPieces3, packSize9);
console.log(`Correct boxes.pieces: ${correctBoxesPieces3}`);

const tu225Product = await db.collection('products').findOne({ code: 'TU2.25' });
console.log(`\nDB quantity: ${tu225Product?.quantity}`);

const expected9b = fromTotalPieces(toTotalPieces(1000, packSize9) - totalPieces3, packSize9);
console.log(`Expected: 1000 - ${correctBoxesPieces3} = ${expected9b}`);
console.log(`Actual: ${tu225Product?.quantity}`);
console.log(`Match: ${Math.abs(tu225Product?.quantity - expected9b) < 0.01 ? '✅' : '❌'}`);

// WHAT THE CODE IS DOING vs WHAT IT SHOULD DO
console.log('\n' + '='.repeat(100));
console.log('ROOT CAUSE ANALYSIS');
console.log('='.repeat(100));

console.log('\nThe current code aggregates sellQty using floating-point addition:');
console.log('   existing.totalSellQty = existingPieces + additionalPieces -> totalPiecesToBoxesPieces()');
console.log('\nBUT the original items have floating-point precision issues:');
console.log(`   TU25028: 0.21 + 12.14 = ${0.21 + 12.14} (should be 12.35)`);
console.log(`   SP2.25: 1.01 + 1.02 = ${1.01 + 1.02} (should be 2.03)`);
console.log(`   TU2.25: 0.05 + 2.01 = ${0.05 + 2.01} (should be 2.06)`);

console.log('\nThe fix should convert to pieces FIRST, then aggregate:');

// TU25028 correct calculation
const tu_item1_pieces = toTotalPieces(0.21, 28); // 21 pieces
const tu_item2_pieces = toTotalPieces(12.14, 28); // 12*28 + 14 = 336 + 14 = 350 pieces
console.log(`\nTU25028 CORRECT: ${tu_item1_pieces} + ${tu_item2_pieces} = ${tu_item1_pieces + tu_item2_pieces} pieces`);
console.log(`   = ${fromTotalPieces(tu_item1_pieces + tu_item2_pieces, 28)} boxes.pieces`);

// What code currently does (with floating point error)
console.log(`\nTU25028 CURRENT (buggy): 0.21 + 12.14 = ${0.21 + 12.14}`);
console.log(`   toTotalPieces(${0.21 + 12.14}, 28) = ${toTotalPieces(0.21 + 12.14, 28)} pieces`);

await mongoose.disconnect();
