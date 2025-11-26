/**
 * Fix PickList Totals
 * Recalculates and updates totalLOQty, totalSalesQty, totalLIQty for all picklists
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

async function fixPickListTotals() {
  try {
    // Connect to MongoDB
    console.log('📡 Connecting to MongoDB...');
    await mongoose.connect(process.env.MONGODB_URI);
    console.log('✅ Connected to MongoDB\n');

    // Get all picklists
    const pickLists = await PickList.find({});
    console.log(`📋 Found ${pickLists.length} picklists\n`);

    let updated = 0;
    let skipped = 0;

    for (const pickList of pickLists) {
      // Recalculate totals from items
      const totalLOQty = pickList.items.reduce((sum, item) => sum + (item.loQty || 0), 0);
      const totalSalesQty = pickList.items.reduce((sum, item) => sum + (item.sellQty || 0), 0);
      const totalLIQty = pickList.items.reduce((sum, item) => sum + (item.totLoadInQty || 0), 0);

      // Check if update needed
      const needsUpdate = 
        pickList.totalLOQty !== totalLOQty ||
        pickList.totalSalesQty !== totalSalesQty ||
        pickList.totalLIQty !== totalLIQty;

      if (needsUpdate) {
        console.log(`🔧 Updating ${pickList.loadoutNo}:`);
        console.log(`   LO Qty: ${pickList.totalLOQty?.toFixed(2) || 'undefined'} → ${totalLOQty.toFixed(2)}`);
        console.log(`   Sales Qty: ${pickList.totalSalesQty?.toFixed(2) || 'undefined'} → ${totalSalesQty.toFixed(2)}`);
        console.log(`   LI Qty: ${pickList.totalLIQty?.toFixed(2) || 'undefined'} → ${totalLIQty.toFixed(2)}\n`);

        // Update
        pickList.totalLOQty = totalLOQty;
        pickList.totalSalesQty = totalSalesQty;
        pickList.totalLIQty = totalLIQty;
        await pickList.save();

        updated++;
      } else {
        console.log(`✓ ${pickList.loadoutNo} - Already correct`);
        skipped++;
      }
    }

    console.log('\n' + '='.repeat(60));
    console.log('📊 Summary:');
    console.log(`   Total PickLists: ${pickLists.length}`);
    console.log(`   ✅ Updated: ${updated}`);
    console.log(`   ⏭️  Skipped (already correct): ${skipped}`);
    console.log('='.repeat(60));

  } catch (error) {
    console.error('❌ Error:', error);
  } finally {
    await mongoose.connection.close();
    console.log('\n✅ Database connection closed');
  }
}

// Run the script
fixPickListTotals();
