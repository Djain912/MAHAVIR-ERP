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
const IMPORT_TAG = 'ICICI_EXCEL_IMPORT_USER_BATCH_MAR_28_2026';

const RAW_DATA = String.raw`P03INV2601516	JYOTI COLDDRINK	4476	4476	28.03.2026	0	ICICI 4433 GPAY
P03INV2601513	VAIBHAV GENRAL STORE	3078	3078	28.03.2026	0	ICICI 4433 GPAY
INV-190326-032	AL HARAM	2543	2543	28.03.2026	0	ICICI 4433 GPAY
INV-200326-053	SAI ELECTRICAL	9998	9998	28.03.2026	0	ICICI 4433 GPAY
P03INV2601701	TARANG REST	1397	1397	28.03.2026	0	ICICI 4433 GPAY
INV-230326-006	AMAR	1010	1010	28.03.2026	0	ICICI 4433 GPAY
INV-250326-035	PANT SAGAR	1000	1000	28.03.2026	0	ICICI 4433 GPAY
P03INV2601787	TARANG REST	7398	7398	28.03.2026	0	ICICI 4433 GPAY
P03INV2601794	VAIBHAV GEN STORES	1431	922	28.03.2026	509	ICICI 4433 GPAY
INV-260326-066	SONU K	1843	1843	28.03.2026	0	ICICI 4433 GPAY
INV-280326-059	SONU K	1902	1902	28.03.2026	0	ICICI 4433 GPAY
INV-280326-043	GEEKAY	994	994	28.03.2026	0	ICICI 4433 GPAY
INV-280326-072	SANJAY	14000	14000	28.03.2026	0	ICICI 4433 GPAY
INV-280326-073	SANJAY	6034	6034	28.03.2026	0	ICICI 4433 GPAY
INV-290326-023	GPAY	2792	2792	28.03.2026	0	ICICI 4433 GPAY
INV-290326-024	GPAY	2235	2235	28.03.2026	0	ICICI 4433 GPAY
INV-290326-025	GPAY	995	995	28.03.2026	0	ICICI 4433 GPAY
INV-290326-026	GPAY	1723	1723	28.03.2026	0	ICICI 4433 Gpay
INV-290326-027	GPAY	1156	1156	28.03.2026	0	ICICI 4433 Gpay
INV-290326-028	GPAY	3531	3531	28.03.2026	0	ICICI 4433 Gpay
INV-290326-029	GPAY	1300	1300	28.03.2026	0	ICICI 4433 GPAY
INV-290326-030	GPAY	920	920	28.03.2026	0	ICICI 4433 GPAY
INV-290326-031	GPAY	3017	3017	28.03.2026	0	ICICI 4433 GPAY
INV-290326-032	GPAY	1803	1803	28.03.2026	0	ICICI 4433 GPAY
INV-290326-036	PRASHANT.	25000	25000	28.03.2026	0	ICICI 4433 GPAY
INV-290326-021	SHAILESH	720	720	28.03.2026	0	ICICI 4433 GPAY
INV-280326-078	IMRAN KHAN	6340	6340	28.03.2026	0	ICICI 4433 GPAY
P04INV2601648	KWIK COMBO	1704	1704	28.03.2026	0	ICICI 4433 GPAY
INV-290326-039	GPAY	700	700	28.03.2026	0	ICICI 4433 GPAY
INV-290326-040	GPAY	3300	3300	28.03.2026	0	ICICI 4433 GPAY
INV-290326-041	GPAY	1420	1420	28.03.2026	0	ICICI 4433 GPAY
INV-290326-012	SHAILESH	439	439	28.03.2026	0	ICICI 4433 GPAY`;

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
    console.log('node import-icici-credit-mar28-user-batch-2026.js --apply');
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
