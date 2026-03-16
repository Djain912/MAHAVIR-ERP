/**
 * Bulk UNION BANK GPay Credit Received Entries — Excel Batch (14 Mar 2026)
 *
 * Rules:
 *  - Match by exact invoice number against CREDIT_GIVEN in CreditLedger
 *  - Entry amount from Excel credit received amount
 *  - Credit received date from bank/transaction date
 *  - Payment mode = UNION
 *  - Add Payment Received transaction in CreditManagement
 *
 * Usage:
 *   node src/scripts/bulkUnionPayments_14mar_excel_set2.js          // dry run
 *   node src/scripts/bulkUnionPayments_14mar_excel_set2.js --apply  // apply changes
 */

import mongoose from 'mongoose';
import dotenv from 'dotenv';
import CreditLedger from '../models/CreditLedger.js';
import { createLedgerEntry } from '../services/creditLedgerService.js';
import { addCreditTransaction } from '../services/creditManagementService.js';

dotenv.config();

const MONGODB_URI = process.env.MONGODB_URI || 'mongodb://localhost:27017/cocacola_erp';
const APPLY = process.argv.includes('--apply');

const PAYMENTS = [
  { invoiceNumber: 'P18INV2600409', amount: 21168, bankDateRaw: '14.03.2026', note: 'NEW RAKHANGI WORLD' },
  { invoiceNumber: 'P06INV2600971', amount: 21097, bankDateRaw: '14.03.2026', note: 'LEGEND SUPRE BAZAAR' },
  { invoiceNumber: 'P18INV2600828', amount: 5199, bankDateRaw: '14.03.2026', note: 'NEW RAKHANGI OMKAR' },
  { invoiceNumber: 'R09INV2600102', amount: 10989, bankDateRaw: '14.03.2026', note: 'LEGEND SUPER BAZAAR' }
];

function sanitizeInvoice(raw) {
  return String(raw || '')
    .replace(/\u00A0/g, ' ')
    .replace(/[→📋✏️]/g, '')
    .trim();
}

function parseDateToken(token) {
  const m = String(token).trim().match(/^(\d{1,2})\.(\d{1,2})\.(\d{4})$/);
  if (!m) return null;
  const day = Number(m[1]);
  const month = Number(m[2]) - 1;
  const year = Number(m[3]);
  return new Date(year, month, day, 12, 0, 0, 0);
}

function parseBankDate(raw) {
  const parts = String(raw || '').split('/').map(s => s.trim()).filter(Boolean);
  const parsed = parts.map(parseDateToken).filter(Boolean);
  if (parsed.length === 0) return null;
  parsed.sort((a, b) => a - b);
  return parsed[parsed.length - 1];
}

function fmt(n) {
  return `₹${Math.abs(n).toLocaleString('en-IN', { maximumFractionDigits: 2 })}`;
}

async function main() {
  await mongoose.connect(MONGODB_URI);
  console.log('✅ Connected to MongoDB');
  console.log(APPLY ? '🔧 APPLY MODE — entries will be created' : '🔍 DRY RUN — no changes');
  console.log('─'.repeat(88));

  let created = 0;
  let skipped = 0;
  let notFound = 0;
  let invalid = 0;
  let failed = 0;

  for (const row of PAYMENTS) {
    const invoiceNumber = sanitizeInvoice(row.invoiceNumber);
    const amount = Number(row.amount || 0);
    const bankDate = parseBankDate(row.bankDateRaw);

    if (!invoiceNumber || amount <= 0 || !bankDate) {
      console.log(`⚠️ INVALID  invoice=${invoiceNumber || '(blank)'} amount=${row.amount} date=${row.bankDateRaw}`);
      invalid++;
      continue;
    }

    const given = await CreditLedger.findOne({
      invoiceNumber,
      transactionType: 'CREDIT_GIVEN'
    }).lean();

    if (!given) {
      console.log(`❌ NOT FOUND  ${invoiceNumber} (${row.note}) — no CREDIT_GIVEN in ledger`);
      notFound++;
      continue;
    }

    const existing = await CreditLedger.findOne({
      invoiceNumber,
      transactionType: 'CREDIT_RECEIVED',
      paymentMode: 'UNION',
      amount: -amount,
      transactionDate: {
        $gte: new Date(bankDate.getFullYear(), bankDate.getMonth(), bankDate.getDate(), 0, 0, 0, 0),
        $lte: new Date(bankDate.getFullYear(), bankDate.getMonth(), bankDate.getDate(), 23, 59, 59, 999),
      }
    }).lean();

    if (existing) {
      console.log(`⏭️ ALREADY EXISTS  ${invoiceNumber}  ${fmt(amount)}  date=${bankDate.toLocaleDateString('en-IN')}`);
      skipped++;
      continue;
    }

    if (!APPLY) {
      console.log(`🔍 WILL CREATE  ${invoiceNumber}  (${given.customerName})  ${fmt(amount)}  date=${bankDate.toLocaleDateString('en-IN')}`);
      created++;
      continue;
    }

    try {
      await createLedgerEntry({
        customerId: given.customerId,
        customerName: given.customerName,
        customerType: given.customerType,
        transactionType: 'CREDIT_RECEIVED',
        amount: -amount,
        invoiceNumber,
        invoiceDate: given.invoiceDate || bankDate,
        paymentMode: 'UNION',
        source: 'MANUAL_ADJUSTMENT',
        managerName: given.managerName || '',
        description: `UNION BANK GPAY — ${row.note} | INV: ${invoiceNumber}`,
        transactionDate: bankDate,
        createdAt: bankDate,
      });

      await addCreditTransaction(
        given.customerType,
        given.customerId,
        {
          transactionType: 'Payment Received',
          amount,
          date: bankDate,
          paymentMethod: 'Online',
          remarks: `UNION BANK GPAY — ${row.note} | INV: ${invoiceNumber}`
        },
        null
      );

      console.log(`✅ CREATED  ${invoiceNumber}  (${given.customerName})  ${fmt(amount)}  date=${bankDate.toLocaleDateString('en-IN')}`);
      created++;
    } catch (err) {
      console.log(`❌ ERROR  ${invoiceNumber}  — ${err.message}`);
      failed++;
    }
  }

  console.log('─'.repeat(88));
  console.log(`Summary: ${created} ${APPLY ? 'created' : 'to create'} | ${skipped} skipped | ${notFound} not found | ${invalid} invalid | ${failed} failed`);

  if (!APPLY) {
    console.log('\nRun with --apply to insert entries:');
    console.log('  node src/scripts/bulkUnionPayments_14mar_excel_set2.js --apply\n');
  }

  await mongoose.disconnect();
  console.log('✅ Done.');
}

main().catch(err => {
  console.error('❌ Script failed:', err);
  process.exit(1);
});
