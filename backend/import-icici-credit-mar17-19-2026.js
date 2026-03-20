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
const IMPORT_TAG = 'ICICI_EXCEL_IMPORT_MAR_17_19_2026';

const RAW_DATA = String.raw`Online-012	RAJU BHAI	3900	3900	17.03.2026	0	ICICI 4433 GPAY
INV-040326-022	RAJU BHAI	3900	3900	17.03.2026	0	ICICI 4433 GPAY
INV-080326-032	Raju Bhai	1560	1560	17.03.2026	0	ICICI 4433 GPAY
P03INV2601348	MANOHAR HINDU HOTEL	1682	1682	17.03.2026	0	ICICI 4433 GPAY
INV-150326-027	RAJU BHAI	2340	2340	17.03.2026	0	ICICI 4433 GPAY
INV-160326-014	BARODA	2580	2580	17.03.2026	0	ICICI 4433 GPAY
INV-170326-001	SANJAY	15582	15582	17.03.2026	0	ICICI 4433 GPAY
INV-170326-002	SANJAY	3500	3500	17.03.2026	0	ICICI 4433 GPAY
INV-170326-032	GPAY	1028	1028	17.03.2026	0	ICICI 4433 GPAY
INV-170326-015	KISHOR PEPAR	1652	1652	17.03.2026	0	ICICI 4433 GPAY
INV-170326-017	SHREE KRISHNA FAST FOOD	1488	1488	17.03.2026	0	ICICI 4433 GPAY
INV-170326-018	RADHA KRISHNA DAIRY	7177	7177	17.03.2026	0	ICICI 4433 GPAY
INV-170326-019	GANESH GENRAL	2250	2250	17.03.2026	0	ICICI 4433 GPAY
INV-170326-020	CHAURASIYA	1016	1016	17.03.2026	0	ICICI 4433 GPAY
INV-170326-021	PAAN ADDA	2997	2997	17.03.2026	0	ICICI 4433 GPAY
INV-170326-022	GPAY	2713	2713	17.03.2026	0	ICICI 4433 GPAY
INV-170326-023	GPAY	5325	5325	17.03.2026	0	ICICI 4433 GPAY
INV-170326-024	GPAY	3343	3343	17.03.2026	0	ICICI 4433 GPAY
INV-170326-025	GPAY	2389	2389	17.03.2026	0	ICICI 4433 GPAY
INV-170326-026	GPAY	12521	12521	17.03.2026	0	ICICI 4433 GPAY
INV-170326-027	GPAY	2000	2000	17.03.2026	0	ICICI 4433 GPAY
INV-170326-028	GPAY	2750	2750	17.03.2026	0	ICICI 4433 GPAY
INV-170326-029	GPAY	4021	4021	17.03.2026	0	ICICI 4433 GPAY
INV-170326-036	BHUMI	3600	3600	17.03.2026	0	ICICI 4433 GPAY
INV-170326-039	WILSONE	2544	2544	17.03.2026	0	ICICI 4433 GPAY
INV-170326-040	STALL 5	1855	1855	17.03.2026	0	ICICI 4433 GPAY
INV-170326-045	SHAILESH	10401	10401	17.03.2026	0	ICICI 4433 GPAY
INV-170326-031	CHAUDHARI	26203	26203	17.03.2026	0	ICICI 4433 GPAY

P02INV2601556	JIJAU ANNAPURNA	942	942	18.03.2026	0	ICICI 4433 GPAY
CS-000187	AJAY	11900	11900	18.03.2026	0	ICICI 4433 GPAY
INV-170326-043	GEEKAY	1450	1450	18.03.2026	0	ICICI 4433 GPAY
INV-180326-043	SAHIL STORE	2580	2580	18.03.2026	0	ICICI 4433 GPAY
INV-180326-010	STALL 5	780	780	18.03.2026	0	ICICI 4433 GPAY
INV-180326-014	SHAILESH	2526	2526	18.03.2026	0	ICICI 4433 GPAY
INV-180326-015	GPAY	706	706	18.03.2026	0	ICICI 4433 GPAY
INV-180326-016	GPAY	680	680	18.03.2026	0	ICICI 4433 GPAY
INV-180326-017	GPAY	6921	6921	18.03.2026	0	ICICI 4433 GPAY
INV-180326-018	GPAY	2972	2972	18.03.2026	0	ICICI 4433 GPAY
INV-180326-019	GPAY	6000	6000	18.03.2026	0	ICICI 4433 GPAY
INV-180326-020	GPAY	1800	1800	18.03.2026	0	ICICI 4433 GPAY
INV-180326-021	GPAY	4968	4968	18.03.2026	0	ICICI 4433 GPAY
INV-180326-022	GPAY	6580	6580	18.03.2026	0	ICICI 4433 GPAY
INV-180326-028	CHAUDHARI	7305	7305	18.03.2026	0	ICICI 4433 GPAY
CS-000213	Arjun Soda Water	112200	112200	18.03.2026/18.03.2026	0	ICICI 4433 GPAY
INV-180326-036	SHALIMAR	9000	9000	18.03.2026	0	ICICI 4433 GPAY
INV-180326-037	ROYAL BAR	2439	2439	18.03.2026	0	ICICI 4433 GPAY
P03INV2601625	PRAVINA SNAKS	1578	1500	18.03.2026	78	ICICI 4433 GPAY
INV-180326-029	GPAY	857	857	18.03.2026	0	ICICI 4433 GPAY
INV-180326-030	GPAY	1075	1075	18.03.2026	0	ICICI 4433 GPAY
INV-180326-031	GPAY	2636	2636	18.03.2026	0	ICICI 4433 GPAY
INV-180326-032	GPAY	4097	4097	18.03.2026	0	ICICI 4433 GPAY
INV-180326-033	GPAY	3053	3053	18.03.2026	0	ICICI 4433 GPAY
INV-180326-034	GPAY	2400	2400	18.03.2026	0	ICICI 4433 GPAY

P02INV2601396	CATER INC	18147	18147	19.03.2026	0	ICICI 4433 GPAY
INV-140326-008	JIJAU	604	604	19.03.2026	0	ICICI 4433 GPAY
INV-160326-026	CAFÉ SAMUNDRA	6970	6970	19.03.2026	0	ICICI 4433 GPAY
INV-170326-006	NITESH	6362	6362	19.03.2026	0	ICICI 4433 GPAY
INV-180326-038	SONU K	1351	1351	19.03.2026	0	ICICI 4433 GPAY
INV-180326-001	SANJAY	3703	3703	19.03.2026	0	ICICI 4433 GPAY
INV-190326-002	GPAY	180	180	19.03.2026	0	ICICI 4433 GPAY
INV-190326-005	SANJAY	3773	3773	19.03.2026	0	ICICI 4433 GPAY
INV-190326-006	SANJAY	5800	5800	19.03.2026	0	ICICI 4433 GPAY
P04INV2601473	JAY AMBE FARSAN	5372	5372	19.03.2026	0	ICICI 4433 GPAY
P04INV2601480	KWIK COMBO	1571	1571	19.03.2026	0	ICICI 4433 GPAY
P04INV2601474	SAGAR DAIRY	14063	14063	19.03.2026	0	ICICI 4433 GPAY
INV-190326-007	GPAY	8285	8285	19.03.2026	0	ICICI 4433 GPAY
INV-190326-008	GPAY	6000	6000	19.03.2026	0	ICICI 4433 GPAY
INV-190326-009	GPAY	2704	2704	19.03.2026	0	ICICI 4433 GPAY
INV-190326-011	GPAY	1405	1405	19.03.2026	0	ICICI 4433 GPAY
INV-190326-012	GPAY	1200	1200	19.03.2026	0	ICICI 4433 GPAY
INV-190326-013	GPAY	4250	4250	19.03.2026	0	ICICI 4433 GPAY
INV-190326-014	GPAY	1639	1639	19.03.2026	0	ICICI 4433 GPAY
INV-190326-015	GPAY	1973	1973	19.03.2026	0	ICICI 4433 GPAY
INV-190326-016	GPAY	2376	2376	19.03.2026	0	ICICI 4433 GPAY
INV-190326-017	GPAY	708	708	19.03.2026	0	ICICI 4433 GPAY
INV-190326-019	GPAY	1675	1675	19.03.2026	0	ICICI 4433 GPAY
INV-190326-022	STALL 5	1945	1945	19.03.2026	0	ICICI 4433 GPAY
INV-190326-023	STALL 26	3910	3910	19.03.2026	0	ICICI 4433 GPAY
INV-190326-028	SHAILESH	54	54	19.03.2026	0	ICICI 4433 GPAY
INV-190326-029	SHAILESH	5730	5730	19.03.2026	0	ICICI 4433 GPAY
INV-190326-030	GEEKAY	486	486	19.03.2026	0	ICICI 4433 GPAY
INV-190326-035	NEW UDIPI	4566	4566	19.03.2026	0	ICICI 4433 GPAY
INV-200326-004	DWARIKA MILK	1500	1500	19.03.2026	0	ICICI 4433 GPAY
INV-200326-007	SUBHASH HINDU HOTEL	4438	4438	19.03.2026	0	ICICI 4433 GPAY
INV-200326-011	FAMILLY REST	1721	1721	19.03.2026	0	ICICI 4433 GPAY
INV-200326-012	BHAIRI BHAWANI	1126	1126	19.03.2026	0	ICICI 4433 GPAY
INV-200326-013	GODEN FAST	1582	1582	19.03.2026	0	ICICI 4433 GPAY
INV-200326-014	MUCHHAD PAAN	1590	1590	19.03.2026	0	ICICI 4433 GPAY
INV-200326-015	ANITA RAMESH	3841	3841	19.03.2026	0	ICICI 4433 GPAY
INV-200326-016	BHAI JAAN	4782	4782	19.03.2026	0	ICICI 4433 GPAY`;

function parseNumber(value) {
  const cleaned = String(value || '').replace(/[^0-9.-]/g, '');
  const num = parseFloat(cleaned);
  return Number.isFinite(num) ? num : 0;
}

function parseDate(dateText) {
  const base = String(dateText || '').split('/')[0].trim();
  const m = base.match(/^(\d{2})\.(\d{2})\.(\d{4})$/);
  if (!m) return null;
  const [, dd, mm, yyyy] = m;
  // Keep date stable for reports; set 06:00 UTC
  return new Date(Date.UTC(Number(yyyy), Number(mm) - 1, Number(dd), 6, 0, 0));
}

function isInvoiceLike(value) {
  return /^(INV-|CS-|P\d{2}INV|Online-)/i.test(String(value || '').trim());
}

function parseRows(raw) {
  const rows = [];
  const lines = raw
    .split(/\r?\n/)
    .map(line => line.trim())
    .filter(Boolean);

  for (const line of lines) {
    const cols = line.split('\t').map(v => v.trim()).filter(v => v !== '');

    if (cols.length < 6) {
      rows.push({ raw: line, skipReason: 'Not enough columns' });
      continue;
    }

    const invoiceNumber = cols[0];
    if (!isInvoiceLike(invoiceNumber)) {
      rows.push({ raw: line, skipReason: 'Invoice number missing/invalid format' });
      continue;
    }

    const customerName = cols[1] || '';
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
      raw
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
    console.log('node import-icici-credit-mar17-19-2026.js --apply');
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
