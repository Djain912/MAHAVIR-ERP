/**
 * Bulk ICICI GPay Credit Received Entries — Excel Batch (13 Mar 2026)
 *
 * Rules:
 *  - Match by exact invoice number against CREDIT_GIVEN in CreditLedger
 *  - Entry amount from Excel credit received amount
 *  - Credit received date from bank/transaction date (if multiple, latest date)
 *  - Payment mode = ICICI
 *  - Add Payment Received transaction in CreditManagement
 *
 * Usage:
 *   node src/scripts/bulkICICIPayments_13mar_excel.js          // dry run
 *   node src/scripts/bulkICICIPayments_13mar_excel.js --apply  // apply changes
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
  { invoiceNumber: 'P17INV2601347', amount: 3740, bankDateRaw: '13.03.2026', note: 'ANNADATA AAHAR' },
  { invoiceNumber: 'INV-110326-004', amount: 2395, bankDateRaw: '10.03.2026/13.03.2026', note: 'STALL 26' },
  { invoiceNumber: 'INV-120326-038', amount: 1729, bankDateRaw: '13.03.2026', note: 'COOL POINT' },
  { invoiceNumber: 'INV-120326-043', amount: 840, bankDateRaw: '13.03.2026', note: 'NARAYAN DOSA' },
  { invoiceNumber: 'INV-120326-079', amount: 13374, bankDateRaw: '13.03.2026', note: 'IMARN KHAN' },
  { invoiceNumber: 'INV-130326-001', amount: 4466, bankDateRaw: '13.03.2026', note: 'SANJAY' },
  { invoiceNumber: 'P04INV261330', amount: 1196, bankDateRaw: '13.03.2026', note: 'KWIK COMBO' },
  { invoiceNumber: 'INV-130326-020', amount: 3513, bankDateRaw: '13.03.2026', note: 'CHAUDHARI' },
  { invoiceNumber: 'INV-130326-022', amount: 2200, bankDateRaw: '13.03.2026', note: 'SONU MT' },
  { invoiceNumber: 'INV-130326-011', amount: 6235, bankDateRaw: '13.03.2026', note: 'SUBHASH HINDU HOTEL' },
  { invoiceNumber: 'INV-130326-023', amount: 4672, bankDateRaw: '13.03.2026', note: 'GAURI' },
  { invoiceNumber: 'INV-130326-024', amount: 5318, bankDateRaw: '13.03.2026', note: 'GOKUL' },
  { invoiceNumber: 'INV-130326-025', amount: 4960, bankDateRaw: '13.03.2026', note: 'SAI NATH' },
  { invoiceNumber: 'INV-130326-026', amount: 3000, bankDateRaw: '13.03.2026', note: 'AAREY 67' },
  { invoiceNumber: 'INV-130326-027', amount: 3854, bankDateRaw: '13.03.2026', note: 'GANESH' },
  { invoiceNumber: 'INV-130326-028', amount: 800, bankDateRaw: '13.03.2026', note: 'ASIAN' },
  { invoiceNumber: 'INV-130326-029', amount: 1214, bankDateRaw: '13.03.2026', note: 'SAI CHAINECS' },
  { invoiceNumber: 'INV-130326-030', amount: 5887, bankDateRaw: '13.03.2026', note: 'SACHIN' },
  { invoiceNumber: 'INV-130326-031', amount: 1889, bankDateRaw: '13.03.2026', note: 'MARATHI' },
  { invoiceNumber: 'INV-140326-010', amount: 1350, bankDateRaw: '13.03.2026', note: 'STALL 5' },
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
    console.log('  node src/scripts/bulkICICIPayments_13mar_excel.js --apply\n');
  }

  await mongoose.disconnect();
  console.log('✅ Done.');
}

main().catch(err => {
  console.error('❌ Script failed:', err);
  process.exit(1);
});