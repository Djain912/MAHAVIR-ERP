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
const IMPORT_TAG = 'ICICI_EXCEL_IMPORT_MAR_20_23_2026';

const RAW_DATA = String.raw`INV-170326-005	Siddhivinayak	5710	5710	20.03.2026	0	ICICI 4433 GPAY
P17INV2601730	WELCOME MEDICAL	2932	2932	20.03.2026	0	ICICI 4433 GPAY
INV-200326-008	HIRAL FAST FOOD	813	813	20.03.2026	0	ICICI 4433 GPAY
INV-200326-024	CHAURASIYA 	995	995	20.03.2026	0	ICICI 4433 GPAY
INV-200326-025	SUBHASH HINDU HOTEL	918	918	20.03.2026	0	ICICI 4433 GPAY
INV-200326-026	SWAMI SAMARTH REST	2465	2465	20.03.2026	0	ICICI 4433 GPAY
INV-200326-028	GPAY	4635	4635	20.03.2026	0	ICICI 4433 GPAY
INV-200326-030	CHAUDHARI	1206	1206	20.03.2026	0	ICICI 4433 GPAY
INV-200326-018	SANJAY	3420	3420	20.03.2026	0	ICICI 4433 GPAY
INV-200326-019	SANJAY	15535	15535	20.03.2026	0	ICICI 4433 GPAY
INV-200326-059	OFFER SHOPY	5600	5600	20.03.2026	0	ICICI 4433 GPAY
INV-200326-043	STALL 5	3465	3465	20.03.2026	0	ICICI 4433 GPAY
INV-200326-044	HAV COFEE	2200	2200	20.03.2026	0	ICICI 4433 GPAY
INV-200326-049	SHAILESH	15071	15071	20.03.2026	0	ICICI 4433 GPAY
P17INV2601782	ANNADATA AAHAR	4218	4218	20.03.2026	0	ICICI 4433 GPAY
INV-200326-062	MODERN LUNCH	5478	5478	20.03.2026	0	ICICI 4433 GPAY
INV-200326-031	GPAY	1564	1564	20.03.2026	0	ICICI 4433 GPAY
INV-200326-032	GPAY	1182	1182	20.03.2026	0	ICICI 4433 GPAY
INV-200326-033	GPAY	2653	2653	20.03.2026	0	ICICI 4433 GPAY
INV-200326-034	GPAY	5249	5249	20.03.2026	0	ICICI 4433 GPAY
INV-200326-035	GPAY	1566	1566	20.03.2026	0	ICICI 4433 GPAY
INV-200326-036	GPAY	921	921	20.03.2026	0	ICICI 4433 GPAY
INV-200326-037	GPAY	981	981	20.03.2026	0	ICICI 4433 GPAY
INV-200326-038	GPAY	1441	1441	20.03.2026	0	ICICI 4433 GPAY

INV-200326-061	BARODA	2820	2820	21.03.2026	0	ICICI 4433 GPAY
INV-220326-002	GPAY	3000	3000	21.03.2026	0	ICICI 4433 GPAY
INV-220326-001	PRASHANT	2940	2940	21.03.2026	0	ICICI 4433 GPAY
INV-210326-007	STALL 26	2570	2570	21.03.2026	0	ICICI 4433 GPAY
INV-210326-010	CONVENCY EXPRES	3354	3354	21.03.2026	0	ICICI 4433 GPAY
INV-210326-013	SHAILESH	5089	5089	21.03.2026	0	ICICI 4433 GPAY

INV-240326-013	CHAUDHARI	2418	2418	22.03.2026	0	ICICI 4433 GPAY

R15INV2600039	Prabhakar Tea House	5157	5157	23.03.2026	0	ICICI 4433 GPAY
P03INV2601304	Prabhakar Tea House	2217	2217	23.03.2026	0	ICICI 4433 GPAY
P03INV2601303	Prabhakar Tea House	3496	3496	23.03.2026	0	ICICI 4433 GPAY
P03INV2601302	Prabhakar Tea House	5806	5806	23.03.2026	0	ICICI 4433 GPAY
INV-190326-025	JIJAU	1036	1036	23.03.2026	0	ICICI 4433 GPAY
INV-190326-031	CAFÉ SAMUNDRA	19410	19410	23.03.2026	0	ICICI 4433 GPAY
INV-200326-041	Wilson College	2160	2160	23.03.2026	0	ICICI 4433 GPAY
INV-210326-004	STALL 5	7390	7390	23.03.2026	0	ICICI 4433 GPAY
INV-210326-012	Wilson College	1584	78	23.03.2026	1506	ICICI 4433 GPAY
INV-230326-001	SANJAY	2997	2997	23.03.2026	0	ICICI 4433 GPAY
INV-230326-002	SANJAY	28915	28915	23.03.2026	0	ICICI 4433 GPAY
INV-230326-003	SANJAY	18076	18076	23.03.2026	0	ICICI 4433 GPAY
INV-230326-034	FARID STORE	5500	5500	23.03.2026	0	ICICI 4433 GPAY
INV-230326-011	CHAUDHARI	5928	5928	23.03.2026	0	ICICI 4433 GPAY
INV-230326-012	GPAY	3766	3766	23.03.2026	0	ICICI 4433 GPAY
INV-230326-013	GPAY	1435	1435	23.03.2026	0	ICICI 4433 GPAY
INV-230326-014	GPAY	800	800	23.03.2026	0	ICICI 4433 GPAY
INV-230326-015	GPAY	4534	4534	23.03.2026	0	ICICI 4433 GPAY
INV-230326-016	GPAY	740	740	23.03.2026	0	ICICI 4433 GPAY
INV-230326-017	GPAY	1472	1472	23.03.2026	0	ICICI 4433 GPAY
INV-230326-018	GPAY	1775	1775	23.03.2026	0	ICICI 4433 GPAY
INV-230326-019	GPAY	7674	7674	23.03.2026	0	ICICI 4433 GPAY
INV-230326-020	GPAY	1320	1320	23.03.2026	0	ICICI 4433 GPAY
INV-230326-021	GPAY	2012	2012	23.03.2026	0	ICICI 4433 GPAY
INV-230326-022	GPAY	2479	2479	23.03.2026	0	ICICI 4433 GPAY
INV-230326-023	GPAY	1938	1938	23.03.2026	0	ICICI 4433 GPAY
INV-230326-024	GPAY	1035	1035	23.03.2026	0	ICICI 4433 GPAY
INV-240326-011	ASHENA KULFI	335	335	23.03.2026	0	ICICI 4433 GPAY
INV-240326-020	PRASHANT	2900	2900	23.03.2026	0	ICICI 4433 GPAY
INV-230326-040	SHAILESH	2374	2374	23.03.2026	0	ICICI 4433 GPAY`;

function normalizeText(value) {
  return String(value || '').replace(/\u00a0/g, ' ').trim();
}

function normalizeInvoice(value) {
  return normalizeText(value).replace(/\s+/g, '');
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
  return `₹${Math.abs(value || 0).toLocaleString('en-IN')}`;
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
    transactionDate: { $gte: start, $lte: end },
    description: { $regex: IMPORT_TAG, $options: 'i' }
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
  console.log('✅ Connected to MongoDB');
  console.log(APPLY ? '⚠️ LIVE MODE (--apply): writing changes\n' : '🧪 DRY RUN: no writes\n');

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
      console.log(`${APPLY ? '✅ Imported' : '🧪 Would import'} ${row.invoiceNumber} | ${ctx.customerName} | ${formatInr(row.creditRecAmount)} | ${row.date.toISOString().slice(0, 10)}`);
    } catch (error) {
      summary.errors.push({ invoiceNumber: row.invoiceNumber, error: error.message });
      console.error(`❌ ${row.invoiceNumber}: ${error.message}`);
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
      console.log(`• ${item.reason}: ${item.raw}`);
    });
  }

  if (summary.notFound.length) {
    console.log('\n-- Not Found Invoices --');
    summary.notFound.forEach(item => {
      console.log(`• ${item.invoiceNumber} | ${item.customerNameFromSheet} | ${formatInr(item.amount)} | ${item.date}`);
    });
  }

  if (summary.errors.length) {
    console.log('\n-- Errors --');
    summary.errors.forEach(item => {
      console.log(`• ${item.invoiceNumber}: ${item.error}`);
    });
  }

  if (!APPLY) {
    console.log('\nRun with --apply to write entries:');
    console.log('node import-icici-credit-mar20-23-2026.js --apply');
  }

  await mongoose.disconnect();
  console.log('\n✅ Done');
}

main().catch(async (error) => {
  console.error('❌ Import failed:', error.message);
  try {
    await mongoose.disconnect();
  } catch (_) {
    // ignore
  }
  process.exit(1);
});