import dotenv from 'dotenv';
import mongoose from 'mongoose';
dotenv.config();

import Product from './src/models/Product.js';
import CashCollection from './src/models/CashCollection.js';

// boxes.pieces functions
const boxesPiecesToTotalPieces = (value, packSize) => {
  const v = parseFloat(value) || 0;
  if (v <= 0) return 0;
  const boxes = Math.floor(v);
  const pieces = Math.round((v - boxes) * 100);
  return (boxes * packSize) + pieces;
};

const totalPiecesToBoxesPieces = (totalPieces, packSize) => {
  if (!totalPieces || totalPieces < 0) return 0;
  const boxes = Math.floor(totalPieces / packSize);
  const pieces = totalPieces % packSize;
  return boxes + (pieces / 100);
};

const addBoxesPieces = (stock, add, pack) => {
  const stockPcs = boxesPiecesToTotalPieces(stock, pack);
  const addPcs = boxesPiecesToTotalPieces(add, pack);
  return totalPiecesToBoxesPieces(stockPcs + addPcs, pack);
};

const extractPackSize = (packStr) => {
  if (!packStr) return 1;
  if (typeof packStr === 'number') return packStr;
  const match = String(packStr).match(/\d+/);
  return match ? parseInt(match[0]) : 1;
};

async function fixStock() {
  await mongoose.connect(process.env.MONGODB_URI);
  console.log('✅ Connected to MongoDB');
  
  // Reset the flag first
  const collection = await CashCollection.findById('696fac4d6d1828041a4bc08b');
  collection.billCancelStockProcessed = false;
  await collection.save();
  console.log('Reset billCancelStockProcessed to false');
  
  // MMNM135 - should be 1000 before bill cancel
  const mmnm = await Product.findById('69037556e507dc10400f6d8f');
  const mmnm_pack = extractPackSize(mmnm.packSize);
  console.log('\nMMNM135:');
  console.log('  Current:', mmnm.quantity);
  console.log('  Pack size:', mmnm_pack);
  
  // Reset to 1000 first (what it was before bill cancel)
  mmnm.quantity = 1000;
  await mmnm.save();
  console.log('  Reset to: 1000');
  
  // Now apply correct bill cancel: +1.5 (1 box + 50 pieces)
  // For pack of 40: 1 box = 40 pieces, 50 pieces = 50 pieces
  // Total: 90 pieces
  const mmnm_billCancel = 1.5;
  const mmnm_addPieces = boxesPiecesToTotalPieces(mmnm_billCancel, mmnm_pack);
  console.log('  Bill cancel:', mmnm_billCancel, '=', mmnm_addPieces, 'pieces');
  
  const mmnm_newQty = addBoxesPieces(1000, mmnm_billCancel, mmnm_pack);
  console.log('  New qty calculation: 1000 + ' + mmnm_billCancel + ' =', mmnm_newQty);
  
  mmnm.quantity = mmnm_newQty;
  await mmnm.save();
  console.log('  ✅ Final stock:', mmnm_newQty);
  
  // SP100015 - should be 999 before bill cancel
  const sp = await Product.findById('69037556e507dc10400f6d78');
  const sp_pack = extractPackSize(sp.packSize);
  console.log('\nSP100015:');
  console.log('  Current:', sp.quantity);
  console.log('  Pack size:', sp_pack);
  
  // Reset to 999 first
  sp.quantity = 999;
  await sp.save();
  console.log('  Reset to: 999');
  
  // Now apply correct bill cancel: +1.05 (1 box + 5 pieces)
  // For pack of 15: 1 box = 15 pieces, 5 pieces = 5 pieces
  // Total: 20 pieces
  const sp_billCancel = 1.05;
  const sp_addPieces = boxesPiecesToTotalPieces(sp_billCancel, sp_pack);
  console.log('  Bill cancel:', sp_billCancel, '=', sp_addPieces, 'pieces');
  
  const sp_newQty = addBoxesPieces(999, sp_billCancel, sp_pack);
  console.log('  New qty calculation: 999 + ' + sp_billCancel + ' =', sp_newQty);
  
  sp.quantity = sp_newQty;
  await sp.save();
  console.log('  ✅ Final stock:', sp_newQty);
  
  // Now mark as processed
  collection.billCancelStockProcessed = true;
  await collection.save();
  console.log('\n✅ Marked billCancelStockProcessed = true');
  
  // Verify
  console.log('\n' + '='.repeat(60));
  console.log('FINAL VERIFICATION');
  console.log('='.repeat(60));
  const mmnm_final = await Product.findById('69037556e507dc10400f6d8f');
  const sp_final = await Product.findById('69037556e507dc10400f6d78');
  
  console.log('\nMMNM135 (Pack of 40):');
  console.log('  Stock:', mmnm_final.quantity);
  console.log('  Expected: 1000 + 1.5 = 1002.10 (90 pieces / 40 = 2 boxes + 10 pieces)');
  console.log('  Match:', mmnm_final.quantity === 1002.1 ? '✅' : '❌');
  
  console.log('\nSP100015 (Pack of 15):');
  console.log('  Stock:', sp_final.quantity);
  console.log('  Expected: 999 + 1.05 = 1000.05 (20 pieces / 15 = 1 box + 5 pieces)');
  console.log('  Match:', sp_final.quantity === 1000.05 ? '✅' : '❌');
  
  await mongoose.disconnect();
}

fixStock().catch(console.error);
