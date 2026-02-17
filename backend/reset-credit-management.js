/**
 * ⚠️ CREDIT MANAGEMENT RESET SCRIPT ⚠️
 * 
 * This script will:
 * 1. Reset all Retailer totalCreditBalance to 0
 * 2. Reset all CreditManagement amounts to 0
 * 3. Clear all transaction arrays in CreditManagement
 * 4. Set credit status to 'Cleared'
 * 
 * DANGER: This will DELETE ALL CREDIT DATA permanently!
 * 
 * Usage: node reset-credit-management.js
 */

import mongoose from 'mongoose';
import dotenv from 'dotenv';
import path from 'path';
import { fileURLToPath } from 'url';

// ES Module equivalent of __dirname
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Load environment variables
dotenv.config({ path: path.join(__dirname, '.env') });

// MongoDB connection string
const MONGODB_URI = process.env.MONGODB_URI || 'mongodb+srv://zootechxai_db_user:RnGF8oggYXsbv89o@cluster0.sb0amk4.mongodb.net/cocacola_erp';

console.log('🔧 Credit Management Reset Script');
console.log('⚠️  WARNING: This will DELETE ALL credit data permanently!');
console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━\n');

// Simple schemas for the reset
const retailerSchema = new mongoose.Schema({}, { strict: false, collection: 'retailers' });
const creditManagementSchema = new mongoose.Schema({}, { strict: false, collection: 'creditmanagements' });

const Retailer = mongoose.model('Retailer', retailerSchema);
const CreditManagement = mongoose.model('CreditManagement', creditManagementSchema);

async function resetCreditManagement() {
  try {
    // Connect to MongoDB
    console.log('📡 Connecting to MongoDB...');
    await mongoose.connect(MONGODB_URI);
    console.log('✅ Connected to MongoDB Atlas\n');

    // ========== STEP 1: Get current counts ==========
    const retailerCount = await Retailer.countDocuments();
    const creditManagementCount = await CreditManagement.countDocuments();
    
    console.log('📊 Current Database State:');
    console.log(`   Retailers: ${retailerCount}`);
    console.log(`   Credit Management Records: ${creditManagementCount}\n`);

    // ========== STEP 2: Show current credit data ==========
    const retailersWithCredit = await Retailer.find({ 
      totalCreditBalance: { $gt: 0 } 
    }).select('name totalCreditBalance').limit(10);
    
    const creditRecordsWithBalance = await CreditManagement.find({ 
      outstandingBalance: { $gt: 0 } 
    }).select('partyName outstandingBalance totalCreditGiven totalPaymentReceived transactions').limit(10);

    console.log('💰 Current Credit Data (Sample):');
    console.log('\n📋 Retailers with Credit Balance:');
    if (retailersWithCredit.length > 0) {
      retailersWithCredit.forEach(retailer => {
        console.log(`   ${retailer.name}: ₹${retailer.totalCreditBalance.toFixed(2)}`);
      });
      if (retailerCount > 10) {
        console.log(`   ... and ${Math.max(0, retailerCount - 10)} more`);
      }
    } else {
      console.log('   No retailers with credit balance');
    }

    console.log('\n📋 Credit Management Records with Outstanding Balance:');
    if (creditRecordsWithBalance.length > 0) {
      creditRecordsWithBalance.forEach(record => {
        console.log(`   ${record.partyName}: Outstanding ₹${record.outstandingBalance.toFixed(2)}`);
        console.log(`      Credit Given: ₹${record.totalCreditGiven.toFixed(2)}, Payment Received: ₹${record.totalPaymentReceived.toFixed(2)}`);
        console.log(`      Transactions: ${record.transactions?.length || 0} entries`);
      });
      if (creditManagementCount > 10) {
        console.log(`   ... and ${Math.max(0, creditManagementCount - 10)} more`);
      }
    } else {
      console.log('   No credit management records with outstanding balance');
    }

    // ========== PAUSE FOR CONFIRMATION ==========
    console.log('\n━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
    console.log('⚠️  DANGER ZONE: This will PERMANENTLY DELETE all credit data!');
    console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
    console.log('\n🔄 Proceeding with reset in 3 seconds...\n');
    
    await new Promise(resolve => setTimeout(resolve, 3000));

    // ========== STEP 3: Reset Retailer credit balances ==========
    console.log('🔄 Resetting Retailer credit balances...');
    const retailerUpdateResult = await Retailer.updateMany(
      {},
      {
        $set: {
          totalCreditBalance: 0,
          lastCreditUpdate: null
        }
      }
    );
    console.log(`✅ Updated ${retailerUpdateResult.modifiedCount} retailers\n`);

    // ========== STEP 4: Reset CreditManagement records ==========
    console.log('🔄 Resetting CreditManagement records...');
    const creditUpdateResult = await CreditManagement.updateMany(
      {},
      {
        $set: {
          totalCreditGiven: 0,
          totalPaymentReceived: 0,
          outstandingBalance: 0,
          overdueAmount: 0,
          daysPastDue: 0,
          lastCreditDate: null,
          lastPaymentDate: null,
          creditStatus: 'Cleared',
          transactions: []  // Clear the entire transactions array
        }
      }
    );
    console.log(`✅ Updated ${creditUpdateResult.modifiedCount} credit management records\n`);

    // ========== STEP 5: Verification ==========
    console.log('🔍 Verifying reset...');
    
    const retailersWithCreditAfter = await Retailer.countDocuments({ 
      totalCreditBalance: { $gt: 0 } 
    });
    
    const creditRecordsWithBalanceAfter = await CreditManagement.countDocuments({ 
      outstandingBalance: { $gt: 0 } 
    });
    
    const creditRecordsWithTransactionsAfter = await CreditManagement.countDocuments({ 
      'transactions.0': { $exists: true } 
    });

    console.log('\n📊 Verification Results:');
    console.log(`   Retailers with credit balance: ${retailersWithCreditAfter} (should be 0)`);
    console.log(`   Credit records with outstanding balance: ${creditRecordsWithBalanceAfter} (should be 0)`);
    console.log(`   Credit records with transactions: ${creditRecordsWithTransactionsAfter} (should be 0)`);

    if (retailersWithCreditAfter === 0 && 
        creditRecordsWithBalanceAfter === 0 && 
        creditRecordsWithTransactionsAfter === 0) {
      console.log('\n✅ PERFECT: All credit data has been reset successfully!');
    } else {
      console.log('\n⚠️  WARNING: Some records still have credit data. Please investigate.');
    }

    // ========== STEP 6: Summary ==========
    console.log('\n━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
    console.log('✅ RESET COMPLETE');
    console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
    console.log(`\n📋 Retailers reset: ${retailerUpdateResult.modifiedCount}`);
    console.log(`📋 Credit Management records reset: ${creditUpdateResult.modifiedCount}`);
    console.log('\n💾 All credit balances are now ZERO');
    console.log('💾 All transaction arrays are now EMPTY');
    console.log('💾 All credit statuses set to "Cleared"');
    
  } catch (error) {
    console.error('\n❌ Error during reset:', error);
    process.exit(1);
  } finally {
    await mongoose.connection.close();
    console.log('\n📡 Disconnected from MongoDB\n');
  }
}

// Run the reset
resetCreditManagement();
