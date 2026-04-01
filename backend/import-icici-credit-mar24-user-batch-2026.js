import mongoose from 'mongoose';
import dotenv from 'dotenv';
import path from 'path';
import { fileURLToPath } from 'url';

import CreditLedger from './src/models/CreditLedger.js';
import CreditManagement from './src/models/CreditManagement.js';
import { createLedgerEntry } from './src/services/creditLedgerService.js';
import { addCreditTransaction } from './src/services/creditManagementService.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
dotenv.config({ path: path.join(__dirname, '.env') });

const APPLY = process.argv.includes('--apply');
const IMPORT_TAG = 'ICICI_EXCEL_IMPORT_USER_BATCH_MAR_24_2026';

const RAW_DATA = String.raw`P03INV2601414	TARANG REST	4920	4920	24.03.2026	0	ICICI 4433 Gpay
P06INV2601250	SAGAR STORE	24047	24047	24.03.2026	0	ICICI 4433 GPAY
INV-130326-016	SHANKAR	1000	1000	24.03.2026	0	ICICI 4433 GPAY
INV-170326-008	ZHUNKA BHAKAR	15000	15000	24.03.2026	0	ICICI 4433 GPAY
P03INV2601611	TARANG REST	5493	5493	24.03.2026	0	ICICI 4433 GPAY
INV-200326-027	IMRAN KHAN	7000	7000	24.03.2026	0	ICICI 4433 GPAY
INV-200326-055	KRISHNA PAAN	1810	1810	24.03.2026	0	ICICI 4433 GPAY
INV-230326-039	STALL 26	2395	2395	24.03.2026	0	ICICI 4433 GPAY
INV-240326-023	SANJAY	11368	11368	24.03.2026	0	ICICI 4433 GPAY
INV-240326-024	SANJAY	2246	2246	24.03.2026	0	ICICI 4433 GPAY
INV-240326-037	BIRYANI POINT	1800	1800	24.03.2026	0	ICICI 4433 GPAY
INV-240326-041	CHAUDHARI	10096	10096	24.03.2026	0	ICICI 4433 GPAY
INV-250326-056	STALL 26	1959	1959	24.03.2026	0	ICICI 4433 GPAY
INV-250326-061	CONVENCY EXPRES	3215	3215	24.03.2026	0	ICICI 4433 GPAY
INV-250326-063	SHAILESH	14720	14720	24.03.2026	0	ICICI 4433 GPAY
INV-250326-020	GPAY	10700	10700	24.03.2026	0	ICICI 4433 GPAY
INV-250326-021	GPAY	194	194	24.03.2026	0	ICICI 4433 GPAY
INV-260326-062	GPAY	5000	5000	24.03.2026	0	ICICI 4433 GPAY
GPAY	3904	3904	24.03.2026	0	ICICI 4433 GPAY
INV-250326-024	GPAY	11900	11900	24.03.2026	0	ICICI 4433 GPAY
INV-250326-013	GPAY	1964	1964	24.03.2026	0	ICICI 4433 GPAY
INV-250326-014	GPAY	3000	3000	24.03.2026	0	ICICI 4433 GPAY
INV-250326-015	GPAY	3570	3570	24.03.2026	0	ICICI 4433 GPAY
INV-250326-016	GPAY	2859	2859	24.03.2026	0	ICICI 4433 GPAY
INV-250326-017	GPAY	12238	12238	24.03.2026	0	ICICI 4433 GPAY
INV-250326-018	GPAY	1516	1516	24.03.2026	0	ICICI 4433 GPAY
INV-250326-019	GPAY	3668	3668	24.03.2026	0	ICICI 4433 GPAY`;

function normalizeText(value) {
  return String(value || '').replace(/\u00a0/g, ' ').trim();
}

function normalizeInvoice(value) {
  return normalizeText(value)
    .replace(/[\u2192\-\s>]+$/g, '')
    .replace(/\s+/g, '');
}

function parseNumber(value) {
  const cleaned = String(value || '').replace(/[^0-9.-]/g, '');
  const num = parseFloat(cleaned);
  return Number.isFinite(num) ? num : 0;
}

function parseDate(dateText) {
  const base = normalizeText(dateText).split('/')[0].trim();
  const m = base.match(/^(\d{2})\.(\d{2})\.(\d{4})$/);
  if (!m) return null;
  const [, dd, mm, yyyy] = m;
  return new Date(Date.UTC(Number(yyyy), Number(mm) - 1, Number(dd), 6, 0, 0));
}

function isInvoiceLike(value) {
  return /^(INV-|CS-|P\d{2}INV|R\d{2}INV|Online-)/i.test(normalizeInvoice(value));
}

function splitColumns(line) {
  const tabCols = line.split('\t').map(v => normalizeText(v));
  if (tabCols.length >= 6) return tabCols;
  return line.split(/\s{2,}/).map(v => normalizeText(v));
}

function parseRows(raw) {
  const rows = [];
  const lines = String(raw)
    .split(/\r?\n/)
    .map(line => line.trim())
    .filter(Boolean);

  for (const line of lines) {
    const cols = splitColumns(line).filter(v => v !== '');

    if (cols.length < 6) {
      rows.push({ raw: line, skipReason: 'Not enough columns' });
      continue;
    }

    const invoiceNumber = normalizeInvoice(cols[0]);
    if (!isInvoiceLike(invoiceNumber)) {
      rows.push({ raw: line, skipReason: 'Invoice number missing/invalid format' });
      continue;
    }

    const customerName = normalizeText(cols[1]);
    const creditRecAmount = parseNumber(cols[3]);
    const date = parseDate(cols[4]);

    if (!creditRecAmount || creditRecAmount <= 0) {
      rows.push({ invoiceNumber, customerName, raw: line, skipReason: 'Credit received amount is zero/invalid' });
      continue;
    }

    if (!date) {
      rows.push({ invoiceNumber, customerName, raw: line, skipReason: 'Invalid date format' });
      continue;
    }

    rows.push({
      invoiceNumber,
      customerName,
      creditRecAmount,
      paymentMode: 'ICICI',
      date,
      raw: line
    });
  }

  return rows;
}

function formatInr(value) {
  return `Rs${Math.abs(value || 0).toLocaleString('en-IN')}`;
}

async function findInvoiceContext(invoiceNumber) {
  return await CreditLedger.findOne({
    invoiceNumber,
    transactionType: 'CREDIT_GIVEN'
  })
    .sort({ createdAt: 1 })
    .lean();
}

async function alreadyImported(invoiceNumber, amount, date) {
  const start = new Date(date);
  start.setUTCHours(0, 0, 0, 0);
  const end = new Date(date);
  end.setUTCHours(23, 59, 59, 999);

  const existing = await CreditLedger.findOne({
    invoiceNumber,
    transactionType: 'CREDIT_RECEIVED',
    amount: -Math.abs(amount),
    paymentMode: 'ICICI',
    transactionDate: { $gte: start, $lte: end }
  }).lean();

  return !!existing;
}

async function applyPayment(entry, context) {
  const txDate = entry.date;

  await createLedgerEntry({
    customerId: context.customerId,
    customerName: context.customerName,
    customerType: context.customerType,
    transactionType: 'CREDIT_RECEIVED',
    amount: -Math.abs(entry.creditRecAmount),
    invoiceNumber: entry.invoiceNumber,
    invoiceDate: context.invoiceDate || txDate,
    paymentMode: 'ICICI',
    source: 'COLLECTION_BIFURCATION',
    transactionDate: txDate,
    createdAt: txDate,
    description: `${IMPORT_TAG} | ICICI 4433 GPAY | ${entry.invoiceNumber}`
  });

  if (['Retailer', 'Wholesaler'].includes(context.customerType)) {
    await addCreditTransaction(
      context.customerType,
      context.customerId,
      {
        transactionType: 'Payment Received',
        amount: Math.abs(entry.creditRecAmount),
        paymentMethod: 'Online',
        date: txDate,
        remarks: `${IMPORT_TAG} | ICICI 4433 GPAY | Invoice ${entry.invoiceNumber}`
      },
      null
    );
  } else {
    const cm = await CreditManagement.findOne({ partyId: context.customerId });
    if (cm) {
      cm.transactions.push({
        transactionType: 'Payment Received',
        amount: Math.abs(entry.creditRecAmount),
        date: txDate,
        paymentMethod: 'Online',
        remarks: `${IMPORT_TAG} | ICICI 4433 GPAY | Invoice ${entry.invoiceNumber}`
      });
      cm.totalPaymentReceived += Math.abs(entry.creditRecAmount);
      await cm.save();
    }
  }
}

async function main() {
  const mongoUri = process.env.MONGODB_URI || process.env.MONGO_URI;
  if (!mongoUri) {
    throw new Error('MONGODB_URI / MONGO_URI is not configured in backend/.env');
  }

  await mongoose.connect(mongoUri);
  console.log('Connected to MongoDB');
  console.log(APPLY ? 'LIVE MODE (--apply): writing changes\n' : 'DRY RUN: no writes\n');

  const parsed = parseRows(RAW_DATA);

  const summary = {
    totalInputRows: parsed.length,
    parseSkipped: [],
    matched: 0,
    inserted: 0,
    alreadyPresent: 0,
    notFound: [],
    errors: []
  };

  for (const row of parsed) {
    if (row.skipReason) {
      summary.parseSkipped.push({ raw: row.raw, reason: row.skipReason });
      continue;
    }

    try {
      const ctx = await findInvoiceContext(row.invoiceNumber);
      if (!ctx) {
        summary.notFound.push({
          invoiceNumber: row.invoiceNumber,
          customerNameFromSheet: row.customerName,
          amount: row.creditRecAmount,
          date: row.date.toISOString().slice(0, 10)
        });
        continue;
      }

      summary.matched += 1;

      const duplicate = await alreadyImported(row.invoiceNumber, row.creditRecAmount, row.date);
      if (duplicate) {
        summary.alreadyPresent += 1;
        continue;
      }

      if (APPLY) {
        await applyPayment(row, ctx);
      }

      summary.inserted += 1;
      console.log(`${APPLY ? 'Imported' : 'Would import'} ${row.invoiceNumber} | ${ctx.customerName} | ${formatInr(row.creditRecAmount)} | ${row.date.toISOString().slice(0, 10)}`);
    } catch (error) {
      summary.errors.push({ invoiceNumber: row.invoiceNumber, error: error.message });
      console.error(`ERROR ${row.invoiceNumber}: ${error.message}`);
    }
  }

  const totalAmount = parsed
    .filter(r => !r.skipReason)
    .reduce((sum, r) => sum + (r.creditRecAmount || 0), 0);

  console.log('\n================ IMPORT SUMMARY ================');
  console.log(`Rows parsed: ${summary.totalInputRows}`);
  console.log(`Parse skipped: ${summary.parseSkipped.length}`);
  console.log(`Matched invoices in DB: ${summary.matched}`);
  console.log(`Already imported (duplicate-safe): ${summary.alreadyPresent}`);
  console.log(`${APPLY ? 'Inserted' : 'Would insert'}: ${summary.inserted}`);
  console.log(`Not found in ledger (CREDIT_GIVEN missing): ${summary.notFound.length}`);
  console.log(`Errors: ${summary.errors.length}`);
  console.log(`Sheet payment total: ${formatInr(totalAmount)}`);

  if (summary.parseSkipped.length) {
    console.log('\n-- Parse Skipped --');
    summary.parseSkipped.forEach(item => {
      console.log(`- ${item.reason}: ${item.raw}`);
    });
  }

  if (summary.notFound.length) {
    console.log('\n-- Not Found Invoices --');
    summary.notFound.forEach(item => {
      console.log(`- ${item.invoiceNumber} | ${item.customerNameFromSheet} | ${formatInr(item.amount)} | ${item.date}`);
    });
  }

  if (summary.errors.length) {
    console.log('\n-- Errors --');
    summary.errors.forEach(item => {
      console.log(`- ${item.invoiceNumber}: ${item.error}`);
    });
  }

  if (!APPLY) {
    console.log('\nRun with --apply to write entries:');
    console.log('node import-icici-credit-mar24-user-batch-2026.js --apply');
  }

  await mongoose.disconnect();
  console.log('\nDone.');
}

main().catch(async err => {
  console.error(err);
  try {
    await mongoose.disconnect();
  } catch {
    // ignore
  }
  process.exit(1);
});
