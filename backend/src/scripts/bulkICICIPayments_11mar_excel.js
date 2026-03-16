/**
 * Bulk ICICI GPay Credit Received Entries — Excel Batch (11 Mar 2026)
 *
 * Requirements implemented:
 *  - Match by invoice number from DB (CreditLedger CREDIT_GIVEN)
 *  - Entry amount taken from Excel credit received amount
 *  - Transaction date taken from bank/transaction date field
 *    (if multiple dates like "07.03.2026/11.03.2026", latest date is used)
 *  - Payment mode in ledger = ICICI
 *  - Also adds matching CreditManagement transaction as Payment Received
 *
 * Usage:
 *   node src/scripts/bulkICICIPayments_11mar_excel.js          // dry run
 *   node src/scripts/bulkICICIPayments_11mar_excel.js --apply  // apply changes
 */

import mongoose from 'mongoose';
import dotenv from 'dotenv';
import CreditLedger from '../models/CreditLedger.js';
import CreditManagement from '../models/CreditManagement.js';
import { createLedgerEntry } from '../services/creditLedgerService.js';
import { addCreditTransaction } from '../services/creditManagementService.js';

dotenv.config();

const MONGODB_URI = process.env.MONGODB_URI || 'mongodb://localhost:27017/cocacola_erp';
const APPLY = process.argv.includes('--apply');

const PAYMENTS = [
  { invoiceNumber: 'P03INV2600986', amount: 3550, bankDateRaw: '07.03.2026/11.03.2026', note: 'Tarang Rest' },
  { invoiceNumber: 'INV-080326-050', amount: 2792, bankDateRaw: '11.03.2026', note: 'Zeeshan' },
  { invoiceNumber: 'P03INV2601333', amount: 3338, bankDateRaw: '11.03.2026', note: 'Ashok Pan Shop' },
  { invoiceNumber: 'P03INV2601336', amount: 2204, bankDateRaw: '11.03.2026', note: 'Shetty Gen Store' },
  { invoiceNumber: 'INV-110326-010', amount: 493, bankDateRaw: '11.03.2026', note: 'SONU K' },
  { invoiceNumber: 'SIV-2605808', amount: 4013, bankDateRaw: '11.03.2026', note: 'EVERFRESH SUPER MARKET' },
  { invoiceNumber: 'INV-110326-012', amount: 16525, bankDateRaw: '11.03.2026', note: 'SANJAY' },
  { invoiceNumber: 'INV-110326-013', amount: 2214, bankDateRaw: '11.03.2026', note: 'SANJAY' },
  { invoiceNumber: 'INV-120326-011', amount: 2664, bankDateRaw: '11.03.2026', note: 'SHUKLA' },
  { invoiceNumber: 'INV-120326-012', amount: 425, bankDateRaw: '11.03.2026', note: 'DATT PAN' },
  { invoiceNumber: 'INV-120326-013', amount: 3223, bankDateRaw: '11.03.2026', note: 'SHRIRAM' },
  { invoiceNumber: 'INV-120326-014', amount: 6357, bankDateRaw: '11.03.2026', note: 'POOJARY' },
  { invoiceNumber: 'INV-120326-015', amount: 4161, bankDateRaw: '11.03.2026', note: 'JOFUSHT' },
  { invoiceNumber: 'INV-120326-016', amount: 7190, bankDateRaw: '11.03.2026', note: 'AJAY' },
  { invoiceNumber: 'INV-110326-034', amount: 691, bankDateRaw: '11.03.2026', note: 'GPAY' },
  { invoiceNumber: 'INV-110326-035', amount: 2000, bankDateRaw: '11.03.2026', note: 'GPAY' },
  { invoiceNumber: 'INV-110326-036', amount: 300, bankDateRaw: '11.03.2026', note: 'GPAY' },
  { invoiceNumber: 'INV-110326-037', amount: 4060, bankDateRaw: '11.03.2026', note: 'GPAY' },
  { invoiceNumber: 'INV-110326-038', amount: 4629, bankDateRaw: '11.03.2026', note: 'GPAY' },
  { invoiceNumber: 'INV-110326-039', amount: 3530, bankDateRaw: '11.03.2026', note: 'GPAY' },
  { invoiceNumber: 'INV-110326-040', amount: 2420, bankDateRaw: '11.03.2026', note: 'GPAY' },
  { invoiceNumber: 'INV-110326-041', amount: 1000, bankDateRaw: '11.03.2026', note: 'GPAY' },
  { invoiceNumber: 'INV-120326-008', amount: 2143, bankDateRaw: '11.03.2026', note: 'CHAUDHARI' },
  { invoiceNumber: 'INV-110326-050', amount: 2868, bankDateRaw: '11.03.2026', note: 'STALL 5' },
  { invoiceNumber: 'INV-110326-053', amount: 1501, bankDateRaw: '11.03.2026', note: 'GEEKEY' },
  { invoiceNumber: 'INV-110326-054', amount: 9013, bankDateRaw: '11.03.2026', note: 'SHAILESH' },
  { invoiceNumber: 'INV-110326-064', amount: 2350, bankDateRaw: '11.03.2026', note: 'KOLTE XEROX' },
  { invoiceNumber: 'INV-110326-065', amount: 2084, bankDateRaw: '11.03.2026', note: 'MISBA STORE' },
  { invoiceNumber: 'INV-110326-066', amount: 3888, bankDateRaw: '11.03.2026', note: 'AAREY 4757' },
  { invoiceNumber: 'INV-110326-067', amount: 1000, bankDateRaw: '11.03.2026', note: 'AAREY' }
];

function sanitizeInvoice(raw) {
  return String(raw || '')
    .replace(/\u00A0/g, ' ')
    .replace(/[→📋✏️]/g, '')
    .trim();
}

function parseDateToken(token) {
  const t = token.trim();
  const m = t.match(/^(\d{1,2})\.(\d{1,2})\.(\d{4})$/);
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

  for (const entry of PAYMENTS) {
    const invoiceNumber = sanitizeInvoice(entry.invoiceNumber);
    const amount = Number(entry.amount || 0);
    const bankDate = parseBankDate(entry.bankDateRaw);

    if (!invoiceNumber || amount <= 0 || !bankDate) {
      console.log(`⚠️ INVALID  invoice=${invoiceNumber || '(blank)'} amount=${entry.amount} date=${entry.bankDateRaw}`);
      invalid++;
      continue;
    }

    const given = await CreditLedger.findOne({
      invoiceNumber,
      transactionType: 'CREDIT_GIVEN'
    }).lean();

    if (!given) {
      console.log(`❌ NOT FOUND  ${invoiceNumber} (${entry.note}) — no CREDIT_GIVEN in ledger`);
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
      console.log(`🔍 WILL CREATE  ${invoiceNumber}  ${given.customerName}  ${fmt(amount)}  date=${bankDate.toLocaleDateString('en-IN')}`);
      created++;
      continue;
    }

    const session = await mongoose.startSession();
    try {
      await session.withTransaction(async () => {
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
          description: `ICICI 4433 GPAY — ${entry.note}`,
          transactionDate: bankDate,
          createdAt: bankDate,
        });

        const cm = await CreditManagement.findOne({
          partyId: given.customerId,
          partyType: given.customerType
        }).session(session);

        if (cm) {
          const cmHasTx = (cm.transactions || []).some(tx =>
            tx.transactionType === 'Payment Received' &&
            tx.invoiceNumber === invoiceNumber &&
            Number(tx.amount) === amount &&
            tx.paymentMethod === 'Online' &&
            new Date(tx.date).toDateString() === bankDate.toDateString()
          );

          if (!cmHasTx) {
            await addCreditTransaction(
              given.customerType,
              given.customerId,
              {
                transactionType: 'Payment Received',
                amount,
                date: bankDate,
                paymentMethod: 'Online',
                invoiceNumber,
                remarks: `ICICI 4433 GPAY — ${entry.note}`
              },
              null
            );
          }
        }
      });

      console.log(`✅ CREATED  ${invoiceNumber}  ${given.customerName}  ${fmt(amount)}  date=${bankDate.toLocaleDateString('en-IN')}`);
      created++;
    } catch (err) {
      console.log(`❌ ERROR  ${invoiceNumber}  — ${err.message}`);
      failed++;
    } finally {
      await session.endSession();
    }
  }

  console.log('─'.repeat(88));
  console.log(`Summary: ${created} ${APPLY ? 'created' : 'to create'} | ${skipped} skipped | ${notFound} not found | ${invalid} invalid | ${failed} failed`);

  if (!APPLY) {
    console.log('\nRun with --apply to insert entries:');
    console.log('  node src/scripts/bulkICICIPayments_11mar_excel.js --apply\n');
  }

  await mongoose.disconnect();
  console.log('✅ Done.');
}

main().catch(err => {
  console.error('❌ Script failed:', err);
  process.exit(1);
});
