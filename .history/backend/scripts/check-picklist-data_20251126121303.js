/**
 * Check PickList Data
 * Displays detailed information about picklists to verify data
 */

import mongoose from 'mongoose';
import dotenv from 'dotenv';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Load environment variables
dotenv.config({ path: path.join(__dirname, '..', '.env') });

// Import models
import PickList from '../src/models/PickList.js';

async function checkPickListData() {
  try {
    // Connect to MongoDB
    console.log('📡 Connecting to MongoDB...');
    await mongoose.connect(process.env.MONGODB_URI);
    console.log('✅ Connected to MongoDB\n');

    // Get the most recent picklist
    const pickList = await PickList.findOne({}).sort({ createdAt: -1 });
    
    if (!pickList) {
      console.log('❌ No picklists found');
      return;
    }

    console.log('=' .repeat(80));
    console.log(`📋 PickList: ${pickList.loadoutNo}`);
    console.log(`Status: ${pickList.status}`);
    console.log(`Sales Man: ${pickList.salesMan}`);
    console.log(`Stock Deducted: ${pickList.stockDeducted ? 'Yes' : 'No'}`);
    console.log('='.repeat(80));
    console.log();

    console.log('📊 TOTALS:');
    console.log(`   Total LO Qty: ${pickList.totalLOQty?.toFixed(2) || 'N/A'}`);
    console.log(`   Total Sales Qty: ${pickList.totalSalesQty?.toFixed(2) || 'N/A'}`);
    console.log(`   Total LI Qty: ${pickList.totalLIQty?.toFixed(2) || 'N/A'}`);
    console.log();

    console.log('📦 FIRST 5 ITEMS:');
    console.log('─'.repeat(80));
    console.log('Code'.padEnd(15) + 'Name'.padEnd(20) + 'LO Qty'.padEnd(10) + 'Sell Qty'.padEnd(12) + 'Load In');
    console.log('─'.repeat(80));

    const itemsToShow = pickList.items.slice(0, 5);
    for (const item of itemsToShow) {
      console.log(
        item.itemCode.padEnd(15) +
        (item.itemName || '').padEnd(20).substring(0, 20) +
        (item.loQty?.toFixed(2) || '0').padStart(8).padEnd(10) +
        (item.sellQty?.toFixed(2) || '0').padStart(8).padEnd(12) +
        (item.totLoadInQty?.toFixed(2) || '0').padStart(6)
      );
    }
    console.log('─'.repeat(80));
    console.log(`Total items: ${pickList.items.length}`);
    console.log();

    // Verify totals
    const calculatedLO = pickList.items.reduce((sum, item) => sum + (item.loQty || 0), 0);
    const calculatedSell = pickList.items.reduce((sum, item) => sum + (item.sellQty || 0), 0);
    const calculatedLI = pickList.items.reduce((sum, item) => sum + (item.totLoadInQty || 0), 0);

    console.log('✅ VERIFICATION:');
    console.log(`   LO Qty - Stored: ${pickList.totalLOQty?.toFixed(2)}, Calculated: ${calculatedLO.toFixed(2)} ${Math.abs((pickList.totalLOQty || 0) - calculatedLO) < 0.01 ? '✓' : '✗'}`);
    console.log(`   Sales Qty - Stored: ${pickList.totalSalesQty?.toFixed(2)}, Calculated: ${calculatedSell.toFixed(2)} ${Math.abs((pickList.totalSalesQty || 0) - calculatedSell) < 0.01 ? '✓' : '✗'}`);
    console.log(`   LI Qty - Stored: ${pickList.totalLIQty?.toFixed(2)}, Calculated: ${calculatedLI.toFixed(2)} ${Math.abs((pickList.totalLIQty || 0) - calculatedLI) < 0.01 ? '✓' : '✗'}`);

  } catch (error) {
    console.error('❌ Error:', error);
  } finally {
    await mongoose.connection.close();
    console.log('\n✅ Database connection closed');
  }
}

// Run the script
checkPickListData();
