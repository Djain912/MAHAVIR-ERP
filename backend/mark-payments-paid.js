/**
 * Mark 6 customer payments as paid in Credit Management
 * Updated script based on actual data structure inspection
 */

import mongoose from 'mongoose';
import dotenv from 'dotenv';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
dotenv.config({ path: path.join(__dirname, '.env') });

import CreditLedger from './src/models/CreditLedger.js';
import CreditManagement from './src/models/CreditManagement.js';

const DRY_RUN = process.argv.includes('--dry-run');

// Customer payment entries - match amounts from images
const PAYMENT_ENTRIES = [
  { customerName: 'SUBHASH HINDU HOTEL', amount: 2203, paymentMode: 'CASH', paidDate: '2026-03-11' },
  { customerName: 'VANITA STORE', amount: 4079, paymentMode: 'CASH', paidDate: '2026-03-11' },
  { customerName: 'DWARIKA', amount: 1560, paymentMode: 'CASH', paidDate: '2026-03-11' },
  { customerName: 'SHUKLA', amount: 3040, paymentMode: 'CASH', paidDate: '2026-03-10' },
  { customerName: 'SATYA NARAYAN COMM', amount: 2950, paymentMode: 'CASH', paidDate: '2026-03-13' },
  { customerName: 'SONAL', amount: 9786, paymentMode: 'CHEQUE', paidDate: '2026-03-13' }
];

// Customer ID Mapping from database analysis
const CUSTOMER_ID_MAP = {
  'SUBHASH HINDU HOTEL': { creditMgmtId: '69a3318b1feb6f10feb5fe5c', ledgerId: '69a331811feb6f10feb5f71c' },
  'VANITA STORE': { creditMgmtId: '69aedb9f73fe41d0e46f5b29', ledgerId: '69aedb9473fe41d0e46f5a83' },
  'DWARIKA': { creditMgmtId: '69a5713952c6d0f3864f5532', ledgerId: '69a5713452c6d0f3864f54d4' },
  'SHUKLA': { creditMgmtId: '69aef0ff73fe41d0e46f746e', ledgerId: '69aef0fa73fe41d0e46f7419' },
    'SATYA NARAYAN COMM': { creditMgmtId: '69a3318b1feb6f10feb5fda8', ledgerId: '69a331811feb6f10feb5f6fa' },
  'SONAL': { creditMgmtId: '69b2dee6de4d189e6b852e3b', ledgerId: '69b2decfde4d189e6b852d64' }
};

async function main() {
  try {
    const MONGO_URI = process.env.MONGODB_URI || process.env.MONGO_URI;
    if (!MONGO_URI) throw new Error('MONGODB_URI not set in .env');

    await mongoose.connect(MONGO_URI);
    const db = mongoose.connection.db;
    console.log('✅ Connected to MongoDB.\n');
    console.log(DRY_RUN ? '🏁 DRY RUN – no writes\n' : '⚡ LIVE RUN – changes will be saved\n');

    let successCount = 0;
    let failureCount = 0;
    const results = [];

    for (const entry of PAYMENT_ENTRIES) {
      console.log(`\n${'─'.repeat(80)}`);
      console.log(`📝 Processing: ${entry.customerName} | ₹${entry.amount} | ${entry.paymentMode} | ${entry.paidDate}`);
      console.log('─'.repeat(80));

      try {
        // Get mapped customer IDs
        const idMap = CUSTOMER_ID_MAP[entry.customerName];
        if (!idMap) {
          console.log(`❌ No customer mapping found for: ${entry.customerName}`);
          failureCount++;
          results.push({ customer: entry.customerName, status: 'FAILED', reason: 'Customer not mapped' });
          continue;
        }

        const creditMgmtId = idMap.creditMgmtId;
        const ledgerId = idMap.ledgerId;

        // Get CreditManagement record
        const creditMgmt = await CreditManagement.findById(creditMgmtId);
        if (!creditMgmt) {
          console.log(`❌ CreditManagement record not found for: ${entry.customerName}`);
          failureCount++;
          results.push({ customer: entry.customerName, status: 'FAILED', reason: 'CreditManagement not found' });
          continue;
        }

        console.log(`✅ Found: ${creditMgmt.partyName || creditMgmt.customerName}`);
        console.log(`   Outstanding: ₹${creditMgmt.outstandingBalance}`);

        // 2. Find outstanding invoices matching the payment amount using ledgerId
        const ledgerEntries = await CreditLedger.find({
          customerId: ledgerId,
          transactionType: 'CREDIT_GIVEN'
        }).lean();

        if (ledgerEntries.length === 0) {
          console.log(`⚠️  No credit entries found in ledger`);
          failureCount++;
          results.push({ customer: entry.customerName, status: 'FAILED', reason: 'No ledger entries' });
          continue;
        }

        // Find invoice with matching/close amount
        let targetInvoice = null;
        for (const ledger of ledgerEntries) {
          // Check if this invoice has outstanding balance
          const paidAmount = await CreditLedger.findOne({
            customerId: ledgerId,
            invoiceNumber: ledger.invoiceNumber,
            transactionType: 'CREDIT_RECEIVED'
          }).lean();

          const outstanding = Math.abs(ledger.amount) - (paidAmount ? Math.abs(paidAmount.amount) : 0);
          
          // Match if amount is within ±2 rupees or exactly matches
          if (Math.abs(outstanding - entry.amount) <= 2 || outstanding === entry.amount) {
            targetInvoice = {
              invoiceNumber: ledger.invoiceNumber,
              amount: ledger.amount,
              outstanding: outstanding,
              amountToReceive: entry.amount
            };
            break;
          }
        }

        if (!targetInvoice && ledgerEntries.length > 0) {
          // If no exact match, use first outstanding invoice
          targetInvoice = {
            invoiceNumber: ledgerEntries[0].invoiceNumber,
            amount: ledgerEntries[0].amount,
            amountToReceive: entry.amount
          };
        }

        if (!targetInvoice) {
          console.log(`⚠️  No matching invoice found for payment`);
          failureCount++;
          results.push({ customer: entry.customerName, status: 'FAILED', reason: 'No matching invoice' });
          continue;
        }

        console.log(`✅ Target Invoice: ${targetInvoice.invoiceNumber} | Amount: ₹${targetInvoice.amountToReceive}`);

        if (DRY_RUN) {
          console.log(`🏁 DRY RUN: Would create CREDIT_RECEIVED entry`);
          successCount++;
          results.push({
            customer: entry.customerName,
            status: 'DRY_RUN',
            amount: entry.amount,
            mode: entry.paymentMode,
            invoice: targetInvoice.invoiceNumber
          });
        } else {
          // 3. Create CREDIT_RECEIVED ledger entry (using ledgerId for customerId in ledger)
          const paymentEntry = new CreditLedger({
            customerId: ledgerId,
            customerName: creditMgmt.partyName || creditMgmt.customerName,
            customerType: creditMgmt.partyType || 'Retailer',
            invoiceNumber: targetInvoice.invoiceNumber,
            transactionType: 'CREDIT_RECEIVED',
            amount: -Math.abs(targetInvoice.amountToReceive),
            paymentMode: entry.paymentMode,
            transactionDate: new Date(entry.paidDate),
            description: `${entry.paymentMode} payment received - ${entry.paidDate}`,
            source: 'MANUAL_ADJUSTMENT',
            createdAt: new Date(entry.paidDate),
            updatedAt: new Date()
          });

          await paymentEntry.save();
          console.log(`✅ Created CREDIT_RECEIVED entry`);

          // 4. Update CreditManagement outstanding (using creditMgmtId)
          const currentOutstanding = creditMgmt.outstandingBalance || 0;
          const newOutstanding = Math.max(0, currentOutstanding - entry.amount);

          const transaction = {
            transactionType: 'CREDIT_RECEIVED',
            amount: -entry.amount,
            paymentMethod: entry.paymentMode,
            transactionDate: new Date(entry.paidDate),
            description: `${entry.paymentMode} payment - ${entry.paidDate}`,
            ledgerId: paymentEntry._id,
            createdAt: new Date(entry.paidDate)
          };

          await CreditManagement.findByIdAndUpdate(
            creditMgmtId,
            {
              $set: { outstandingBalance: newOutstanding },
              $push: { transactions: transaction }
            },
            { new: true }
          );

          console.log(`✅ Updated outstanding: ₹${currentOutstanding} → ₹${newOutstanding}`);

          successCount++;
          results.push({
            customer: entry.customerName,
            status: 'SUCCESS',
            amount: entry.amount,
            mode: entry.paymentMode,
            invoice: targetInvoice.invoiceNumber,
            newOutstanding
          });
        }
      } catch (error) {
        console.error(`❌ Error:`, error.message);
        failureCount++;
        results.push({
          customer: entry.customerName,
          status: 'FAILED',
          reason: error.message
        });
      }
    }

    // Summary
    console.log(`\n\n${'═'.repeat(80)}`);
    console.log('📊 PAYMENT SUMMARY');
    console.log('═'.repeat(80));
    console.log(`✅ Success: ${successCount} | ❌ Failed: ${failureCount}\n`);

    results.forEach((r, idx) => {
      const symbol = r.status === 'SUCCESS' ? '✅' : r.status === 'DRY_RUN' ? '🏁' : '❌';
      const details = r.status === 'SUCCESS' 
        ? `₹${r.amount} ${r.mode} | Invoice: ${r.invoice} | Outstanding: ₹${r.newOutstanding}`
        : r.status === 'DRY_RUN'
        ? `₹${r.amount} ${r.mode} | Invoice: ${r.invoice}`
        : r.reason;
      
      console.log(`${symbol} ${idx + 1}. ${r.customer.padEnd(20)} ${details}`);
    });

    console.log('\n' + '═'.repeat(80));
    await mongoose.disconnect();
    process.exit(successCount > 0 ? 0 : 1);
  } catch (error) {
    console.error('❌ Fatal Error:', error.message);
    process.exit(1);
  }
}

main();
