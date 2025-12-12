/**
 * Debug: Check why cash denomination totals aren't being calculated
 */

import mongoose from 'mongoose';
import dotenv from 'dotenv';

dotenv.config();

import CashCollection from './src/models/CashCollection.js';
import Driver from './src/models/Driver.js';
import DriverLoad from './src/models/DriverLoad.js';

async function debugDenominationIssue() {
  try {
    await mongoose.connect(process.env.MONGODB_URI);
    console.log('✅ Connected\n');

    const collection = await CashCollection.findOne().sort({ createdAt: -1 });

    if (!collection) {
      console.log('No collections');
      process.exit(1);
    }

    console.log('═══ DENOMINATION DATA DEEP DIVE ═══\n');

    // Check what's in cashCollection
    const pc = collection.picklistCollection;
    console.log('Picklist Collection cashCollection:');
    console.log(JSON.stringify(pc?.cashCollection, null, 2));

    console.log('\n---\n');

    // Check legacy denominations field
    console.log('Picklist Collection denominations (legacy):');
    console.log(JSON.stringify(pc?.denominations, null, 2));

    console.log('\n---\n');

    // Check at root level
    console.log('Root-level denominations (legacy):');
    console.log(JSON.stringify(collection.denominations, null, 2));

    console.log('\n---\n');

    // Show what calculateSectionTotals would calculate
    const mockSection = {
      denominations: collection.denominations || [],
      coins: collection.coins || 0
    };

    const cashTotal = mockSection.denominations.reduce((sum, d) => sum + (d.totalValue || 0), 0) + mockSection.coins;
    console.log('If backend uses root-level denominations:');
    console.log(`  Calculated Cash Total: ₹${cashTotal}`);

    console.log('\nBut backend stored in grandTotals:');
    console.log(`  totalCashCollected: ₹${collection.grandTotals?.totalCashCollected || 0}`);

  } catch (error) {
    console.error('Error:', error.message);
    process.exit(1);
  } finally {
    await mongoose.disconnect();
  }
}

debugDenominationIssue();
