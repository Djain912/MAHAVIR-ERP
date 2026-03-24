/**
 * Debug script to inspect credit management and ledger data
 */

import mongoose from 'mongoose';
import dotenv from 'dotenv';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
dotenv.config({ path: path.join(__dirname, '.env') });

import CreditLedger from './src/models/CreditLedger.js';
import CreditManagement from './src/models/CreditManagement.js';

async function main() {
  try {
    const MONGO_URI = process.env.MONGODB_URI || process.env.MONGO_URI;
    if (!MONGO_URI) throw new Error('MONGODB_URI not set in .env');

    await mongoose.connect(MONGO_URI);
    console.log('✅ Connected to MongoDB\n');

    const customers = ['SUBHASH HINDU HOTEL', 'VANITA STORE', 'DWARIKA', 'SHUKLA', 'SONAL'];

    for (const customerName of customers) {
      console.log(`\n${'═'.repeat(80)}`);
      console.log(`🔍 Inspecting: ${customerName}`);
      console.log('═'.repeat(80));

      // Find in CreditManagement
      const creditMgmt = await CreditManagement.findOne({
        $or: [
          { 'partyName': { $regex: customerName, $options: 'i' } },
          { 'customerName': { $regex: customerName, $options: 'i' } }
        ]
      }).lean();

      if (creditMgmt) {
        console.log(`✅ Found in CreditManagement:`);
        console.log(`   ID: ${creditMgmt._id}`);
        console.log(`   Name: ${creditMgmt.partyName || creditMgmt.customerName}`);
        console.log(`   Type: ${creditMgmt.partyType}`);
        console.log(`   Outstanding: ₹${creditMgmt.outstandingBalance}`);
        console.log(`   Credit Limit: ₹${creditMgmt.creditLimit}`);
        console.log(`   Transactions: ${creditMgmt.transactions?.length || 0}`);

        // Check transactions structure
        if (creditMgmt.transactions && creditMgmt.transactions.length > 0) {
          console.log(`\n   Recent Transactions:`);
          creditMgmt.transactions.slice(-3).forEach((t, idx) => {
            console.log(`     ${idx + 1}. ${t.transactionType} | Amount: ₹${t.amount} | Date: ${t.transactionDate}`);
          });
        }
      } else {
        console.log(`❌ Not found in CreditManagement`);
      }

      // Find in CreditLedger
      const ledgerEntries = await CreditLedger.find({
        $or: [
          { 'customerName': { $regex: customerName, $options: 'i' } },
          { 'customerId': creditMgmt?._id }
        ]
      }).lean();

      console.log(`\n✅ Found ${ledgerEntries.length} entries in CreditLedger:`);
      if (ledgerEntries.length > 0) {
        ledgerEntries.slice(0, 5).forEach((entry, idx) => {
          console.log(`   ${idx + 1}. ${entry.transactionType} | Invoice: ${entry.invoiceNumber} | Amount: ₹${entry.amount} | Date: ${entry.transactionDate || entry.createdAt}`);
        });
      }
    }

    await mongoose.disconnect();
  } catch (error) {
    console.error('❌ Error:', error);
    process.exit(1);
  }
}

main();
