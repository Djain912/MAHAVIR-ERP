/**
 * Bulk ICICI GPay Credit Received Entries — Excel Batch (12 Mar 2026)
 *
 * Rules:
 *  - Match by exact invoice number against CREDIT_GIVEN in CreditLedger
 *  - Entry amount from Excel credit received amount
 *  - Credit received date from bank/transaction date
 *  - Payment mode = ICICI
 *  - Add Payment Received transaction in CreditManagement
 *
 * Usage:
 *   node src/scripts/bulkICICIPayments_12mar_excel.js          // dry run
 *   node src/scripts/bulkICICIPayments_12mar_excel.js --apply  // apply changes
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
  { invoiceNumber: 'P03INV2600804', amount: 6325, bankDateRaw: '12.03.2026', note: 'Prabhakar Tea House' },
  { invoiceNumber: 'P03INV2600803', amount: 5901, bankDateRaw: '12.03.2026', note: 'Prabhakar Tea House' },
  { invoiceNumber: 'P03INV2600876', amount: 1579, bankDateRaw: '12.03.2026', note: 'Prabhakar Tea House' },
  { invoiceNumber: 'P03INV2600874', amount: 4309, bankDateRaw: '12.03.2026', note: 'Prabhakar Tea House' },
  { invoiceNumber: 'P03INV2601241', amount: 1615, bankDateRaw: '12.03.2026', note: 'MANOHAR HINDU HOTEL' },
  { invoiceNumber: 'R05INV2600860', amount: 1652, bankDateRaw: '12.03.2026', note: 'Shivneri Zunka Bhakar' },
  { invoiceNumber: 'INV-100326-030', amount: 7070, bankDateRaw: '12.03.2026', note: 'CAFÉ SAMUNDRA' },
  { invoiceNumber: 'R05INV2600874', amount: 2933, bankDateRaw: '12.03.2026', note: 'Shivneri Zunka Bhakar' },
  { invoiceNumber: 'R05INV2600886', amount: 2286, bankDateRaw: '12.03.2026', note: 'Shivneri Zunka Bhakar' },
  { invoiceNumber: 'INV-110326-043', amount: 4815, bankDateRaw: '12.03.2026', note: 'SHALIMAR' },
  { invoiceNumber: 'INV-110326-044', amount: 6434, bankDateRaw: '12.03.2026', note: 'SONU K' },
  { invoiceNumber: 'INV-120326-051', amount: 10550, bankDateRaw: '12.03.2026', note: 'SANJAY' },
  { invoiceNumber: 'INV-120326-048', amount: 475, bankDateRaw: '12.03.2026', note: 'SONU MT' },
  { invoiceNumber: 'INV-120326-029', amount: 4364, bankDateRaw: '12.03.2026', note: 'GPAY' },
  { invoiceNumber: 'INV-120326-030', amount: 1500, bankDateRaw: '12.03.2026', note: 'GPAY' },
  { invoiceNumber: 'INV-120326-031', amount: 14978, bankDateRaw: '12.03.2026', note: 'GPAY' },
  { invoiceNumber: 'INV-120326-032', amount: 2480, bankDateRaw: '12.03.2026', note: 'GPAY' },
  { invoiceNumber: 'INV-120326-037', amount: 3449, bankDateRaw: '12.03.2026', note: 'CHAUDHARI' },
  { invoiceNumber: 'INV-120326-039', amount: 434, bankDateRaw: '12.03.2026', note: 'GEEKEY' },
  { invoiceNumber: 'INV-120326-042', amount: 2040, bankDateRaw: '12.03.2026', note: 'STALL 5' },
  { invoiceNumber: 'INV-120326-047', amount: 3688, bankDateRaw: '12.03.2026', note: 'SHAILESH' },
  { invoiceNumber: 'INV-150326-006', amount: 3058, bankDateRaw: '12.03.2026', note: 'SAI NATH' },
  { invoiceNumber: 'INV-150326-007', amount: 1799, bankDateRaw: '12.03.2026', note: 'AAREY 19' },
  { invoiceNumber: 'INV-150326-008', amount: 1380, bankDateRaw: '12.03.2026', note: 'MILIND' },
  { invoiceNumber: 'INV-150326-009', amount: 2149, bankDateRaw: '12.03.2026', note: 'SHRADHA' },
  { invoiceNumber: 'INV-150326-010', amount: 1000, bankDateRaw: '12.03.2026', note: 'ASIAN' },
  { invoiceNumber: 'INV-150326-011', amount: 2075, bankDateRaw: '12.03.2026', note: 'SAI CHAINES' },
  { invoiceNumber: 'INV-150326-012', amount: 400, bankDateRaw: '12.03.2026', note: 'SIDDHI STORE' },
  { invoiceNumber: 'INV-150326-013', amount: 2400, bankDateRaw: '12.03.2026', note: 'SONU STORE' },
  { invoiceNumber: 'INV-150326-014', amount: 4760, bankDateRaw: '12.03.2026', note: 'SITALA' },
  { invoiceNumber: 'INV-150326-015', amount: 2000, bankDateRaw: '12.03.2026', note: 'VINOD' },
  { invoiceNumber: 'INV-150326-016', amount: 506, bankDateRaw: '12.03.2026', note: 'VINOD' },
  { invoiceNumber: 'INV-120326-074', amount: 1380, bankDateRaw: '12.03.2026', note: 'FAIMILI REST' },
  { invoiceNumber: 'INV-120326-075', amount: 200, bankDateRaw: '12.03.2026', note: 'SAI POOJA DHANYA' },
  { invoiceNumber: 'INV-120326-076', amount: 3378, bankDateRaw: '12.03.2026', note: 'OM SAI LEELA' },
  { invoiceNumber: 'INV-120326-077', amount: 2000, bankDateRaw: '12.03.2026', note: 'GODEN SPOON' },
  { invoiceNumber: 'INV-120326-078', amount: 320, bankDateRaw: '12.03.2026', note: 'GODEN SPOON' },
  { invoiceNumber: 'INV-120326-080', amount: 1000, bankDateRaw: '12.03.2026', note: 'SHREE BHAIRI BHAVANI' },
  { invoiceNumber: 'INV-120326-081', amount: 432, bankDateRaw: '12.03.2026', note: 'MUNCH AND SHIP' }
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
    console.log('  node src/scripts/bulkICICIPayments_12mar_excel.js --apply\n');
  }

  await mongoose.disconnect();
  console.log('✅ Done.');
}

main().catch(err => {
  console.error('❌ Script failed:', err);
  process.exit(1);
});