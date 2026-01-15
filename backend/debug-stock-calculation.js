/**
 * Debug script to trace stock calculation issues
 * Run: node debug-stock-calculation.js
 */

import mongoose from 'mongoose';
import Product from './src/models/Product.js';
import DriverLoad from './src/models/DriverLoad.js';
import PickListExtracted from './src/models/PickListExtracted.js';
import CounterSaleOrder from './src/models/CounterSaleOrder.js';
import dotenv from 'dotenv';

dotenv.config();

// boxes.pieces conversion functions (copied from stockService.js)
const convertBoxesPiecesToDecimal = (boxesPiecesValue, packSize) => {
  if (!boxesPiecesValue || !packSize) return boxesPiecesValue || 0;
  
  const valueStr = boxesPiecesValue.toString();
  const [boxesStr, piecesStr] = valueStr.split('.');
  
  const boxes = parseInt(boxesStr) || 0;
  const pieces = parseInt(piecesStr || '0');
  
  // Total pieces = (boxes × packSize) + pieces
  const totalPieces = (boxes * packSize) + pieces;
  
  // Convert back to decimal boxes
  const decimalBoxes = totalPieces / packSize;
  
  console.log(`📊 Conversion: ${boxesPiecesValue} boxes.pieces (pack ${packSize}) = ${boxes} boxes + ${pieces} pieces = ${totalPieces} total pieces = ${decimalBoxes.toFixed(4)} decimal boxes`);
  
  return Math.round(decimalBoxes * 10000) / 10000;
};

const extractPackSize = (packSizeStr) => {
  if (!packSizeStr) return 1;
  
  // Try to extract number from string like "24", "Pack of 24", "24 pcs", etc.
  const match = packSizeStr.toString().match(/(\d+)/);
  return match ? parseInt(match[1]) : 1;
};

const debugStockCalculation = async () => {
  try {
    await mongoose.connect(process.env.MONGODB_URI);
    console.log('✅ Connected to MongoDB\n');
    
    // Get product SPR740
    const product = await Product.findOne({ 
      $or: [
        { code: 'SPR740' },
        { code: { $regex: 'SPR740', $options: 'i' } }
      ]
    });
    
    if (!product) {
      console.log('❌ Product SPR740 not found');
      process.exit(1);
    }
    
    console.log('📦 Product SPR740 Details:');
    console.log(`  Code: ${product.code}`);
    console.log(`  Name: ${product.name}`);
    console.log(`  Pack Size: ${product.packSize}`);
    console.log(`  Current Quantity: ${product.quantity} (decimal boxes)`);
    console.log('');
    
    // Check recent driver loads
    const recentLoads = await DriverLoad.find()
      .sort({ createdAt: -1 })
      .limit(5);
    
    console.log(`📋 Recent Driver Loads (${recentLoads.length}):`);
    for (const load of recentLoads) {
      console.log(`\n  Load ID: ${load._id}`);
      console.log(`  Status: ${load.status}`);
      console.log(`  Draft: ${load.isDraft}`);
      console.log(`  Finalized At: ${load.finalizedAt}`);
      console.log(`  Picklist ID: ${load.pickListId}`);
      
      if (load.pickListItems && load.pickListItems.length > 0) {
        console.log(`  Picklist Items: ${load.pickListItems.length}`);
        
        // Check if SPR740 is in the items
        const spr740Item = load.pickListItems.find(item => 
          item.itemCode?.includes('SPR740') || 
          item.productCode?.includes('SPR740') ||
          item.itemName?.includes('SPR740')
        );
        
        if (spr740Item) {
          console.log(`  ⚠️ SPR740 found in load:`);
          console.log(`     sellQty: ${spr740Item.sellQty}`);
          console.log(`     loQty: ${spr740Item.loQty}`);
        }
      }
      
      if (load.counterSaleOrders && load.counterSaleOrders.length > 0) {
        console.log(`  Counter Sale Orders: ${load.counterSaleOrders.length}`);
      }
    }
    
    // Check picklist with SPR740
    console.log('\n\n📋 Checking Picklists with SPR740:');
    const picklists = await PickListExtracted.find({ 
      'items.itemName': { $regex: 'SPR740', $options: 'i' }
    }).sort({ createdAt: -1 }).limit(5);
    
    for (const pl of picklists) {
      console.log(`\n  Picklist: ${pl.pickListNumber}`);
      console.log(`  Status: ${pl.approvalStatus}`);
      console.log(`  Stock Reduced: ${pl.stockReduced} (at ${pl.stockReducedAt})`);
      
      const spr740Items = pl.items.filter(item => 
        item.itemCode?.includes('SPR740') || 
        item.itemName?.includes('SPR740')
      );
      
      for (const item of spr740Items) {
        console.log(`    Item: ${item.itemCode}`);
        console.log(`    sellQty: ${item.sellQty}`);
        console.log(`    loQty: ${item.loQty}`);
        
        // Calculate what should be deducted
        const packSize = extractPackSize(product.packSize);
        const decimal = convertBoxesPiecesToDecimal(item.sellQty, packSize);
        console.log(`    Expected decimal deduction: ${decimal}`);
      }
    }
    
    // Check counter sale orders with SPR740
    console.log('\n\n📋 Checking Counter Sale Orders with SPR740:');
    const counterSales = await CounterSaleOrder.find({
      'items.productCode': { $regex: 'SPR740', $options: 'i' }
    }).sort({ createdAt: -1 }).limit(5);
    
    for (const order of counterSales) {
      console.log(`\n  Order: ${order.orderNumber}`);
      console.log(`  Status: ${order.status}`);
      console.log(`  Delivery Status: ${order.deliveryStatus}`);
      console.log(`  Stock Deducted: ${order.stockDeducted} (at ${order.stockDeductedAt})`);
      
      const spr740Items = order.items.filter(item => 
        item.productCode?.includes('SPR740')
      );
      
      for (const item of spr740Items) {
        console.log(`    Item: ${item.productCode}`);
        console.log(`    quantity: ${item.quantity}`);
        
        // Calculate what should be deducted
        const packSize = extractPackSize(product.packSize);
        const decimal = convertBoxesPiecesToDecimal(item.quantity, packSize);
        console.log(`    Expected decimal deduction: ${decimal}`);
      }
    }
    
    console.log('\n\n✅ Debug complete');
    process.exit(0);
    
  } catch (error) {
    console.error('❌ Error:', error);
    process.exit(1);
  }
};

debugStockCalculation();
