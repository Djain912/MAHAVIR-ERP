/**
 * Bulk ICICI GPay Credit Received Entries — Excel Batch (14 Mar 2026)
 *
 * Rules:
 *  - Match by exact invoice number against CREDIT_GIVEN in CreditLedger
 *  - Entry amount from Excel credit received amount
 *  - Credit received date from bank/transaction date (if multiple, latest date)
 *  - Payment mode = ICICI
 *  - Add Payment Received transaction in CreditManagement
 *
 * Usage:
 *   node src/scripts/bulkICICIPayments_14mar_excel.js          // dry run
 *   node src/scripts/bulkICICIPayments_14mar_excel.js --apply  // apply changes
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
  { invoiceNumber: 'INV-060326-015', amount: 3292, bankDateRaw: '14.03.2026', note: 'NITESH' },
  { invoiceNumber: 'INV-100326-063', amount: 5115, bankDateRaw: '14.03.2026', note: 'NITESH' },
  { invoiceNumber: 'INV-110326-014', amount: 5142, bankDateRaw: '14.03.2026', note: 'Siddhivinayak' },
  { invoiceNumber: 'INV-120326-036', amount: 6407, bankDateRaw: '14.03.2026', note: 'SONU K' },
  { invoiceNumber: 'INV-130326-014', amount: 1610, bankDateRaw: '14.03.2026', note: 'Siddhivinayak' },
  { invoiceNumber: 'INV-150326-030', amount: 1120, bankDateRaw: '14.03.2026', note: 'SONU K' },
  { invoiceNumber: 'INV-140326-013', amount: 1941, bankDateRaw: '14.03.2026', note: 'GEEKEY' },
  { invoiceNumber: 'INV-140326-035', amount: 5105, bankDateRaw: '14.03.2026', note: 'SANJAY' },
  { invoiceNumber: 'INV-140326-017', amount: 1929, bankDateRaw: '14.03.2026', note: 'SHUKLA' },
  { invoiceNumber: 'INV-140326-018', amount: 5040, bankDateRaw: '14.03.2026', note: 'CHETAN' },
  { invoiceNumber: 'INV-140326-019', amount: 425, bankDateRaw: '14.03.2026', note: 'SAI DATT' },
  { invoiceNumber: 'INV-140326-020', amount: 2489, bankDateRaw: '14.03.2026', note: 'MORDEN' },
  { invoiceNumber: 'INV-140326-021', amount: 5377, bankDateRaw: '14.03.2026', note: 'POOJARI' },
  { invoiceNumber: 'INV-140326-022', amount: 1378, bankDateRaw: '14.03.2026', note: 'SHRDDHA' },
  { invoiceNumber: 'INV-140326-023', amount: 8500, bankDateRaw: '14.03.2026', note: 'PARVIN' },
  { invoiceNumber: 'INV-140326-024', amount: 4727, bankDateRaw: '14.03.2026', note: 'VASHI' },
  { invoiceNumber: 'INV-140326-025', amount: 3000, bankDateRaw: '14.03.2026', note: 'Siddhivinayak' },
  { invoiceNumber: 'INV-140326-026', amount: 476, bankDateRaw: '14.03.2026', note: 'Siddhivinayak' },
  { invoiceNumber: 'INV-140326-027', amount: 1180, bankDateRaw: '14.03.2026', note: 'ASIAN' },
  { invoiceNumber: 'INV-140326-028', amount: 1300, bankDateRaw: '14.03.2026', note: 'SONU' },
  { invoiceNumber: 'INV-140326-034', amount: 14215, bankDateRaw: '14.03.2026', note: 'CHAUDHARI' },
  { invoiceNumber: 'INV-140326-038', amount: 4510, bankDateRaw: '14.03.2026', note: 'SONU K' },
  { invoiceNumber: 'INV-150326-022', amount: 3270, bankDateRaw: '14.03.2026', note: 'STALL 5' },
  { invoiceNumber: 'INV-150326-023', amount: 2525, bankDateRaw: '14.03.2026', note: 'STALL 26' },
  { invoiceNumber: 'INV-150326-029', amount: 12176, bankDateRaw: '14.03.2026', note: 'SHAILESH' },
  { invoiceNumber: 'INV-140326-049', amount: 2725, bankDateRaw: '14.03.2026', note: 'GPAY' },
  { invoiceNumber: 'INV-140326-050', amount: 4400, bankDateRaw: '14.03.2026', note: 'GPAY' },
  { invoiceNumber: 'INV-140326-051', amount: 450, bankDateRaw: '14.03.2026', note: 'GPAY' },
  { invoiceNumber: 'INV-140326-052', amount: 1870, bankDateRaw: '14.03.2026', note: 'GPAY' },
  { invoiceNumber: 'INV-140326-053', amount: 11489, bankDateRaw: '14.03.2026', note: 'GPAY' },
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
      paymentMode: 'ICICI',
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
        paymentMode: 'ICICI',
        source: 'MANUAL_ADJUSTMENT',
        managerName: given.managerName || '',
        description: `ICICI 4433 GPAY — ${row.note} | INV: ${invoiceNumber}`,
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
          remarks: `ICICI 4433 GPAY — ${row.note} | INV: ${invoiceNumber}`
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
    console.log('  node src/scripts/bulkICICIPayments_14mar_excel.js --apply\n');
  }

  await mongoose.disconnect();
  console.log('✅ Done.');
}

main().catch(err => {
  console.error('❌ Script failed:', err);
  process.exit(1);
});