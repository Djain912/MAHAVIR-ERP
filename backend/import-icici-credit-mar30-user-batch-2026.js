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
const IMPORT_TAG = 'ICICI_EXCEL_IMPORT_USER_BATCH_MAR_30_2026';

const RAW_DATA = String.raw`P03INV2601301	Prabhakar Tea House	4217	4217	30.03.2026	0	ICICI 4433 GPAY
P03INV2601378	PRABHAKAR TEA HOUSE	3481	3481	30.03.2026	0	ICICI 4433 Gpay
P03INV2601379	PRABHAKAR TEA HOUSE	2500	2500	30.03.2026	0	ICICI 4433 Gpay
P17INV2601533	ANNADATA AAHAR	2085	2085	30.03.2026	0	ICICI 4433 GPAY
INV-180326-035	GPAY	1500	1500	30.03.2026	0	ICICI 4433 GPAY
INV-290326-038	CHAUDHARI	10968	10968	30.03.2026	0	ICICI 4433 GPAY
INV-290326-003	STALL 26	2866	2866	30.03.2026	0	ICICI 4433 GPAY
INV-290326-006	CONVENY EXPRES	3354	3354	30.03.2026	0	ICICI 4433 GPAY
INV-300326-081	CAFÉ SAMUNDRA	10830	10830	30.03.2026	0	ICICI 4433 GPAY
INV-300326-048	G-PAY	709	709	30.03.2026	0	ICICI 4433 GPAY
INV-300326-050	G-PAY	6000	6000	30.03.2026	0	ICICI 4433 GPAY
INV-300326-051	G-PAY	2228	2228	30.03.2026	0	ICICI 4433 GPAY
INV-300326-052	G-PAY	577	577	30.03.2026	0	ICICI 4433 GPAY
INV-300326-054	G-PAY	1176	1176	30.03.2026	0	ICICI 4433 GPAY
INV-300326-062	Gpay	341	341	30.03.2026	0	ICICI 4433 GPAY
INV-300326-063	Gpay	132	132	30.03.2026	0	ICICI 4433 GPAY
INV-300326-064	Sanjay	1872	1872	30.03.2026	0	ICICI 4433 GPAY
INV-300326-043	Farid	17000	17000	30.03.2026	0	ICICI 4433 GPAY
INV-300326-058	Rajesh	2761	2761	30.03.2026	0	ICICI 4433 GPAY
INV-300326-059	Rajesh	600	600	30.03.2026	0	ICICI 4433 GPAY
INV-300326-060	Rajesh	721	721	30.03.2026	0	ICICI 4433 GPAY
INV-300326-061	Rajesh	4104	4104	30.03.2026	0	ICICI 4433 GPAY
INV-300326-031	Babus	3300	3300	30.03.2026	0	ICICI 4433 GPAY
INV-300326-032	Anita Ramesh	3537	3537	30.03.2026	0	ICICI 4433 GPAY
INV-300326-033	Diamond Rest	1400	1400	30.03.2026	0	ICICI 4433 GPAY
INV-300326-030	Shree Krishna Fast	5234	5234	30.03.2026	0	ICICI 4433 GPAY
Kali Prasad	3840	3840	30.03.2026	0	ICICI 4433 GPAY
INV-300326-047	Chaudhari	522	522	30.03.2026	0	ICICI 4433 GPAY
INV-310326-004	Eastern Emporium	5308	5308	30.03.2026	0	ICICI 4433 GPAY
INV-310326-005	CONVENY EXPRES	2956	2956	30.03.2026	0	ICICI 4433 GPAY
INV-310326-012	Ganesh	2210	2210	30.03.2026	0	ICICI 4433 GPAY
INV-310326-014	Shailesh	989	989	30.03.2026	0	ICICI 4433 GPAY`;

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
    console.log('node import-icici-credit-mar30-user-batch-2026.js --apply');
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