/**
 * Stock Repair Script
 * Fixes all data issues identified in the audit
 * 
 * Issues to fix:
 * 1. 5 products never deducted (KOC200, SPR200, TUP200, TUP300, SPR300)
 * 2. 3 duplicate items not properly aggregated (TU25028, SP2.25, TU2.25)
 * 3. Bill cancel items not restored to stock
 * 4. Counter sale SPR300 already deducted, picklist wasn't
 */

import mongoose from 'mongoose';
import dotenv from 'dotenv';
dotenv.config();

// Helper functions
function extractPackSize(packSizeStr) {
  if (!packSizeStr) return 1;
  if (typeof packSizeStr === 'number') return packSizeStr;
  const match = String(packSizeStr).match(/\d+/);
  return match ? parseInt(match[0]) : 1;
}

function boxesPiecesToTotalPieces(value, packSize) {
  const val = parseFloat(value) || 0;
  if (val <= 0) return 0;
  const boxes = Math.floor(val);
  const pieces = Math.round((val - boxes) * 100);
  return (boxes * packSize) + pieces;
}

function totalPiecesToBoxesPieces(totalPieces, packSize) {
  if (!totalPieces || totalPieces < 0) return 0;
  const boxes = Math.floor(totalPieces / packSize);
  const pieces = totalPieces % packSize;
  return parseFloat((boxes + pieces / 100).toFixed(2));
}

function subtractBoxesPieces(value1, value2, packSize) {
  const total1 = boxesPiecesToTotalPieces(value1, packSize);
  const total2 = boxesPiecesToTotalPieces(value2, packSize);
  return totalPiecesToBoxesPieces(Math.max(0, total1 - total2), packSize);
}

function addBoxesPieces(value1, value2, packSize) {
  const total1 = boxesPiecesToTotalPieces(value1, packSize);
  const total2 = boxesPiecesToTotalPieces(value2, packSize);
  return totalPiecesToBoxesPieces(total1 + total2, packSize);
}

async function repairStock() {
  await mongoose.connect(process.env.MONGODB_URI);
  const db = mongoose.connection.db;
  
  console.log('\n' + '='.repeat(70));
  console.log('STOCK REPAIR SCRIPT');
  console.log('='.repeat(70));
  
  const dryRun = process.argv.includes('--dry-run');
  if (dryRun) {
    console.log('\n⚠️  DRY RUN MODE - No changes will be made');
  } else {
    console.log('\n🔴 LIVE MODE - Changes will be applied to database');
  }
  
  // Get driver load
  const load = await db.collection('driverloads').findOne({ 
    _id: new mongoose.Types.ObjectId('696f7f74f82ce00ccc06a9cf') 
  });
  
  // Get counter sales
  const csOrders = await db.collection('countersaleorders').find({ 
    driverLoadId: new mongoose.Types.ObjectId('696f7f74f82ce00ccc06a9cf') 
  }).toArray();
  
  // Get collection
  const collection = await db.collection('cashcollections').findOne({ 
    _id: new mongoose.Types.ObjectId('696f809ff82ce00ccc06acc4') 
  });
  
  console.log('\nLoad:', load.loadNumber);
  console.log('Counter Sales:', csOrders.length);
  console.log('Collection Status:', collection.status);
  
  // ═══════════════════════════════════════════════════════════════════════
  // STEP 1: Calculate what the correct stock should be for ALL products
  // ═══════════════════════════════════════════════════════════════════════
  console.log('\n' + '─'.repeat(70));
  console.log('STEP 1: CALCULATE CORRECT STOCK LEVELS');
  console.log('─'.repeat(70));
  
  // Map productId -> { totalDeductions, packSize, code }
  const productCorrections = new Map();
  
  // Process all picklist items
  for (const item of load.pickListItems) {
    const code = item.itemCode;
    
    // Find product (using regex for /xxxP suffix)
    let product = await db.collection('products').findOne({ code });
    if (!product) {
      product = await db.collection('products').findOne({ 
        code: { $regex: new RegExp('^' + code + '/') } 
      });
    }
    
    if (!product) {
      console.log(`⚠️  Product not found: ${code}`);
      continue;
    }
    
    const productId = product._id.toString();
    const packSize = extractPackSize(product.packSize);
    
    if (productCorrections.has(productId)) {
      const existing = productCorrections.get(productId);
      existing.picklistTotal = addBoxesPieces(existing.picklistTotal, item.sellQty || 0, packSize);
    } else {
      productCorrections.set(productId, {
        code: product.code,
        packSize,
        picklistTotal: item.sellQty || 0,
        counterSaleTotal: 0,
        billCancelTotal: 0,
        currentStock: product.quantity
      });
    }
  }
  
  // Process all counter sales
  for (const order of csOrders) {
    for (const item of order.items || []) {
      const productId = item.productId.toString();
      const product = await db.collection('products').findOne({ 
        _id: new mongoose.Types.ObjectId(item.productId) 
      });
      
      if (!product) continue;
      
      const packSize = extractPackSize(product.packSize);
      
      if (productCorrections.has(productId)) {
        const existing = productCorrections.get(productId);
        existing.counterSaleTotal = addBoxesPieces(existing.counterSaleTotal, item.quantity || 0, packSize);
      } else {
        productCorrections.set(productId, {
          code: product.code,
          packSize,
          picklistTotal: 0,
          counterSaleTotal: item.quantity || 0,
          billCancelTotal: 0,
          currentStock: product.quantity
        });
      }
    }
  }
  
  // Process bill cancel items (should be ADDED back to stock)
  const allBillCancelItems = [
    ...(collection.picklistCollection?.billCancelItems || []),
    ...(collection.counterSalesCollection?.billCancelItems || [])
  ];
  
  for (const item of allBillCancelItems) {
    if (!item.productId) continue;
    
    const productId = item.productId.toString();
    const product = await db.collection('products').findOne({ 
      _id: new mongoose.Types.ObjectId(item.productId) 
    });
    
    if (!product) continue;
    
    const packSize = extractPackSize(product.packSize);
    
    if (productCorrections.has(productId)) {
      const existing = productCorrections.get(productId);
      existing.billCancelTotal = addBoxesPieces(existing.billCancelTotal, item.quantity || 0, packSize);
    } else {
      productCorrections.set(productId, {
        code: product.code,
        packSize,
        picklistTotal: 0,
        counterSaleTotal: 0,
        billCancelTotal: item.quantity || 0,
        currentStock: product.quantity
      });
    }
  }
  
  // ═══════════════════════════════════════════════════════════════════════
  // STEP 2: Calculate expected stock and determine corrections
  // ═══════════════════════════════════════════════════════════════════════
  console.log('\n' + '─'.repeat(70));
  console.log('STEP 2: DETERMINE CORRECTIONS');
  console.log('─'.repeat(70));
  
  const corrections = [];
  
  for (const [productId, data] of productCorrections) {
    const { picklistTotal, counterSaleTotal, billCancelTotal, packSize, code, currentStock } = data;
    
    // Expected = 1000 - Picklist - CounterSales + BillCancel
    const initialPcs = boxesPiecesToTotalPieces(1000, packSize);
    const picklistPcs = boxesPiecesToTotalPieces(picklistTotal, packSize);
    const counterSalePcs = boxesPiecesToTotalPieces(counterSaleTotal, packSize);
    const billCancelPcs = boxesPiecesToTotalPieces(billCancelTotal, packSize);
    
    const expectedPcs = initialPcs - picklistPcs - counterSalePcs + billCancelPcs;
    const expectedStock = totalPiecesToBoxesPieces(expectedPcs, packSize);
    
    const diff = Math.abs(currentStock - expectedStock);
    
    if (diff >= 0.01) {
      corrections.push({
        productId,
        code,
        picklistTotal,
        counterSaleTotal,
        billCancelTotal,
        currentStock,
        expectedStock,
        diff: diff.toFixed(4),
        formula: `1000 - ${picklistTotal}(PL) - ${counterSaleTotal}(CS) + ${billCancelTotal}(BC) = ${expectedStock}`
      });
    }
  }
  
  console.log(`\nProducts needing correction: ${corrections.length}`);
  
  if (corrections.length > 0) {
    console.log('\n--- CORRECTIONS NEEDED ---');
    for (const c of corrections) {
      console.log(`\n${c.code}:`);
      console.log(`  Formula: ${c.formula}`);
      console.log(`  Current: ${c.currentStock} → Expected: ${c.expectedStock} (diff: ${c.diff})`);
    }
  }
  
  // ═══════════════════════════════════════════════════════════════════════
  // STEP 3: Apply corrections
  // ═══════════════════════════════════════════════════════════════════════
  if (!dryRun && corrections.length > 0) {
    console.log('\n' + '─'.repeat(70));
    console.log('STEP 3: APPLYING CORRECTIONS');
    console.log('─'.repeat(70));
    
    for (const c of corrections) {
      const result = await db.collection('products').updateOne(
        { _id: new mongoose.Types.ObjectId(c.productId) },
        { $set: { quantity: c.expectedStock } }
      );
      
      if (result.modifiedCount > 0) {
        console.log(`✅ ${c.code}: ${c.currentStock} → ${c.expectedStock}`);
      } else {
        console.log(`❌ Failed to update ${c.code}`);
      }
    }
    
    // Update billCancelStockProcessed flag
    await db.collection('cashcollections').updateOne(
      { _id: new mongoose.Types.ObjectId('696f809ff82ce00ccc06acc4') },
      { $set: { billCancelStockProcessed: true } }
    );
    console.log('\n✅ Set billCancelStockProcessed = true');
  }
  
  // ═══════════════════════════════════════════════════════════════════════
  // SUMMARY
  // ═══════════════════════════════════════════════════════════════════════
  console.log('\n' + '='.repeat(70));
  console.log('REPAIR SUMMARY');
  console.log('='.repeat(70));
  
  console.log(`\nTotal products in scope: ${productCorrections.size}`);
  console.log(`Products needing correction: ${corrections.length}`);
  console.log(`Bill cancel items: ${allBillCancelItems.length}`);
  
  if (dryRun) {
    console.log('\n⚠️  DRY RUN - No changes were made');
    console.log('   Run without --dry-run to apply corrections');
  } else {
    console.log('\n✅ All corrections applied');
  }
  
  await mongoose.disconnect();
}

repairStock().catch(console.error);
