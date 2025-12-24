/**
 * Fix Missing Credit Ledger Entries
 * Creates ledger entries for payments that were recorded in CreditManagement
 * but not in CreditLedger
 */

import mongoose from 'mongoose';
import dotenv from 'dotenv';
import CreditLedger from './src/models/CreditLedger.js';
import CreditManagement from './src/models/CreditManagement.js';

dotenv.config();

async function fixMissingLedgerEntries() {
  try {
    // Connect to MongoDB
    const mongoUri = process.env.MONGODB_URI || 'mongodb://localhost:27017/cocacola_erp';
    await mongoose.connect(mongoUri);
    console.log('✅ Connected to MongoDB');

    // Get all credit management records with transactions
    const creditRecords = await CreditManagement.find({ 'transactions.0': { $exists: true } }).lean();
    
    console.log(`Found ${creditRecords.length} credit records with transactions`);

    let fixed = 0;
    let skipped = 0;

    // Process credit management records
    for (const record of creditRecords) {
      await processCustomer(record);
    }

    console.log(`\n✅ Fixed ${fixed} missing ledger entries`);
    console.log(`⏭️  Skipped ${skipped} entries (already exist)`);

    async function processCustomer(creditRecord) {
      const customerId = creditRecord.partyId;
      const customerName = creditRecord.partyName;
      const customerType = creditRecord.partyType;

      // Get existing ledger entries for this customer
      const existingEntries = await CreditLedger.find({ customerId }).lean();
      const existingDates = new Set(existingEntries.map(e => e.createdAt.toISOString()));

      // Process each transaction
      for (const transaction of creditRecord.transactions || []) {
        const transDate = transaction.date?.toISOString();
        
        // Skip if ledger entry already exists for this transaction date
        if (existingDates.has(transDate)) {
          skipped++;
          continue;
        }

        // Determine transaction type and amount
        let transactionType;
        let amount;
        let paymentMode = null;
        let source = 'MANUAL_ADJUSTMENT';

        if (transaction.transactionType === 'Credit Given') {
          transactionType = 'CREDIT_GIVEN';
          amount = Math.abs(transaction.amount);
        } else if (transaction.transactionType === 'Payment Received') {
          transactionType = 'CREDIT_RECEIVED';
          amount = -Math.abs(transaction.amount); // Negative for payment
          paymentMode = transaction.paymentMethod ? transaction.paymentMethod.toUpperCase() : 'CASH';
        } else {
          console.log(`⚠️  Unknown transaction type: ${transaction.transactionType}`);
          continue;
        }

        // Get running balance at this point
        const previousBalance = await CreditLedger.getCurrentBalance(customerId);
        const runningBalance = previousBalance + amount;

        // Create ledger entry
        try {
          await CreditLedger.create({
            customerId,
            customerName,
            customerType,
            transactionType,
            amount,
            paymentMode,
            source,
            runningBalance,
            previousBalance,
            description: transaction.remarks || `Migrated from CreditManagement - ${transactionType}`,
            createdBy: transaction.createdBy,
            createdAt: transaction.date || new Date(),
            updatedAt: transaction.date || new Date()
          });

          console.log(`✅ Created ${transactionType} entry for ${customerName}: ₹${Math.abs(amount)}`);
          fixed++;
        } catch (error) {
          console.error(`❌ Failed to create entry for ${customerName}:`, error.message);
        }
      }
    }

  } catch (error) {
    console.error('❌ Error:', error);
  } finally {
    await mongoose.disconnect();
    console.log('Disconnected from MongoDB');
  }
}

// Run the fix
fixMissingLedgerEntries()
  .then(() => {
    console.log('✅ Migration complete');
    process.exit(0);
  })
  .catch((error) => {
    console.error('❌ Migration failed:', error);
    process.exit(1);
  });
