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
const IMPORT_TAG = 'ICICI_EXCEL_IMPORT_MAR_24_29_2026';

const RAW_DATA = String.raw`INV-230326-039	STALL 26	2395	2395	24.03.2026	0	ICICI 4433 GPAY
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
INV-250326-019	GPAY	3668	3668	24.03.2026	0	ICICI 4433 GPAY

P03INV2601624	JYOTI COLDDRINK	4835	4835	25.03.2026	0	ICICI 4433 GPAY
INV-230326-004	Siddhivinayak	5588	5588	25.03.2026	0	ICICI 4433 GPAY
INV-230326-008	M.K.PROVISION	2844	2844	25.03.2026	0	ICICI 4433 GPAY
INV-240326-038	IMRAN KHAN	4565	4565	25.03.2026	0	ICICI 4433 GPAY
P20INV2601735	NATIONAL DAIRY	5000	5000	25.03.2026	0	ICICI 4433 GPAY
INV-250326-025	SANJAY	7510	7510	25.03.2026	0	ICICI 4433 GPAY
INV-250326-026	SANJAY	3631	3631	25.03.2026	0	ICICI 4433 GPAY
INV-250326-027	SANJAY	2669	2669	25.03.2026	0	ICICI 4433 GPAY
INV-250326-028	SANJAY	1480	1480	25.03.2026	0	ICICI 4433 GPAY
INV-250326-029	GPAY	180	180	25.03.2026	0	ICICI 4433 GPAY
INV-250326-033	CHAUDHARI	6298	6298	25.03.2026	0	ICICI 4433 GPAY
INV-250326-038	GPAY	2452	2452	25.03.2026	0	ICICI 4433 GPAY
INV-250326-039	GPAY	1910	1910	25.03.2026	0	ICICI 4433 GPAY
INV-250326-040	GPAY	660	660	25.03.2026	0	ICICI 4433 GPAY
INV-250326-041	GPAY	1395	1395	25.03.2026	0	ICICI 4433 GPAY
INV-250326-042	GPAY	834	834	25.03.2026	0	ICICI 4433 GPAY
INV-250326-043	GPAY	2416	2416	25.03.2026	0	ICICI 4433 GPAY
INV-250326-044	GPAY	2300	2300	25.03.2026	0	ICICI 4433 GPAY
INV-250326-045	GPAY	2200	2200	25.03.2026	0	ICICI 4433 GPAY
INV-250326-046	GPAY	2900	2900	25.03.2026	0	ICICI 4433 GPAY
INV-250326-047	GPAY	6333	6333	25.03.2026	0	ICICI 4433 GPAY
INV-250326-048	GPAY	1610	1610	25.03.2026	0	ICICI 4433 GPAY
INV-250326-052	SONU K	2984	2984	25.03.2026	0	ICICI 4433 GPAY
INV-260326-001	GPAY	23229	23229	25.03.2026	0	ICICI 4433 GPAY
INV-260326-002	GPAY	5316	5316	25.03.2026	0	ICICI 4433 GPAY
INV-260326-003	GPAY	2510	2510	25.03.2026	0	ICICI 4433 GPAY
INV-260326-004	GPAY	4501	4501	25.03.2026	0	ICICI 4433 GPAY
INV-260326-005	GPAY	3832	3832	25.03.2026	0	ICICI 4433 GPAY
INV-260326-006	GPAY	1400	1400	25.03.2026	0	ICICI 4433 GPAY
INV-260326-007	GPAY	3970	3970	25.03.2026	0	ICICI 4433 GPAY
INV-260326-008	GPAY	1400	1400	25.03.2026	0	ICICI 4433 GPAY
INV-260326-009	GPAY	4000	4000	25.03.2026	0	ICICI 4433 GPAY
INV-260326-010	GPAY	2000	2000	25.03.2026	0	ICICI 4433 GPAY
P02INV2601947	JAY HAMUMAN	1200	1200	25.03.2026	0	ICICI 4433 GPAY
INV-260326-018	CONVENCY EXPRES	3039	3039	25.03.2026	0	ICICI 4433 GPAY
INV-260326-020	SHAILESH	7257	7257	25.03.2026	0	ICICI 4433 GPAY
CS-000278	GANGA JAMUNA	25050	25050	25.03.2026	0	ICICI 4433 Gpay
INV-260326-028	KISHORE PEPAR	2000	2000	25.03.2026	0	ICICI 4433 GPAY
INV-260326-029	TIP TOP CANTEEN	4285	4285	25.03.2026	0	ICICI 4433 GPAY
INV-260326-030	AAREY 67	2836	2836	25.03.2026	0	ICICI 4433 GPAY
INV-260326-031	AAREY 67	3260	3260	25.03.2026	0	ICICI 4433 GPAY
INV-260326-033	IMRAN KHAN	3902	3902	25.03.2026	0	ICICI 4433 GPAY
INV-260326-034	PRADEEP	400	400	25.03.2026	0	ICICI 4433 Gpay
INV-260326-035	WASIM BHAI	1500	1500	25.03.2026	0	ICICI 4433 GPAY

INV-250326-059	JIJAU	1897	1897	26.03.2026	0	ICICI 4433 GPAY
P02INV2601946	SUNIL STORES	2834	2834	26.03.2026	0	ICICI 4433 GPAY
INV-260326-011	GEEKAY	1087	1087	26.03.2026	0	ICICI 4433 GPAY
INV-260326-015	STALL 26	3405	3405	26.03.2026	0	ICICI 4433 GPAY
INV-260326-022	SWAMI SAMARTH REST	1616	1616	26.03.2026	0	ICICI 4433 GPAY
INV-280326-037	SANJAY	4933	4933	26.03.2026	0	ICICI 4433 GPAY
INV-280326-038	SANJAY	2259	2259	26.03.2026	0	ICICI 4433 GPAY
INV-260326-041	GPAY	1244	1244	26.03.2026	0	ICICI 4433 GPAY
INV-260326-042	GPAY	434	434	26.03.2026	0	ICICI 4433 GPAY
INV-260326-043	GPAY	7396	7396	26.03.2026	0	ICICI 4433 GPAY
INV-260326-044	GPAY	7453	7453	26.03.2026	0	ICICI 4433 GPAY
INV-260326-045	GPAY	1100	1100	26.03.2026	0	ICICI 4433 GPAY
INV-260326-046	GPAY	1724	1724	26.03.2026	0	ICICI 4433 GPAY
INV-260326-047	GPAY	1234	1234	26.03.2026	0	ICICI 4433 GPAY
INV-260326-048	GPAY	3552	3552	26.03.2026	0	ICICI 4433 GPAY
INV-260326-049	GPAY	2831	2831	26.03.2026	0	ICICI 4433 GPAY
INV-260326-050	GPAY	3870	3870	26.03.2026	0	ICICI 4433 GPAY
INV-260326-051	GPAY	1000	1000	26.03.2026	0	ICICI 4433 GPAY
INV-260326-056	OFFER SHOPY	4000	4000	26.03.2026	0	ICICI 4433 GPAY
P03INV2601808	S R SHETTY	2051	2051	26.03.2026	0	ICICI 4433 GPAY
INV-260326-058	GPAY	11115	11115	26.03.2026	0	ICICI 4433 GPAY
INV-260326-059	GPAY	4323	4323	26.03.2026	0	ICICI 4433 GPAY
INV-260326-060	GPAY	840	840	26.03.2026	0	ICICI 4433 Gpay
INV-260326-061	GPAY	2680	2680	26.03.2026	0	ICICI 4433 GPAY
INV-260326-062	GPAY	5000	5000	26.03.2026	0	ICICI 4433 GPAY
INV-260326-063	GPAY	3265	3265	26.03.2026	0	ICICI 4433 GPAY
INV-260326-064	CAFE SAMUNDRA	7320	7320	26.03.2026	0	ICICI 4433 GPAY
INV-280326-042	CHAUDHARI	9145	9145	26.03.2026	0	ICICI 4433 GPAY
INV-260326-071	DHANLAXMI DAIRY	2050	2050	26.03.2026	0	ICICI 4433 GPAY
INV-260326-072	DIAIMOND REST	800	800	26.03.2026	0	ICICI 4433 GPAY
INV-260326-073	BHAIRI BHAVANI	2000	2000	26.03.2026	0	ICICI 4433 GPAY
INV-260326-074	TIP TOP CHAINES	1380	1380	26.03.2026	0	ICICI 4433 GPAY
INV-260326-075	ASHESH KULFI	508	508	26.03.2026	0	ICICI 4433 GPAY
INV-260326-076	MUNCH AND SHIP	4163	4163	26.03.2026	0	ICICI 4433 GPAY

INV-280326-060	GPAY	735	735	27.03.2026	0	ICICI 4433 GPAY
INV-280326-061	GPAY	1208	1208	27.03.2026	0	ICICI 4433 GPAY
INV-280326-063	VALGA	975	975	27.03.2026	0	ICICI 4433 GPAY
INV-280326-040	CHAUDHARI	2208	2208	27.03.2026	0	ICICI 4433 Gpay
INV-280326-070	SWAMI SAMARTHA REST	400	400	27.03.2026	0	ICICI 4433 GPAY
INV-280326-065	GPAY	2914	2914	27.03.2026	0	ICICI 4433 GPAY
P02INV2601978	JAI HANUMAN DAIRY	2736	2736	27.03.2026	0	ICICI 4433 GPAY
INV-280326-046	STALL 5	4435	4435	27.03.2026	0	ICICI 4433 GPAY
INV-280326-052	SHAILESH	2358	2358	27.03.2026	0	ICICI 4433 GPAY
CS-000296	GANGA JAMUNA	11250	11250	27.03.2026	0	ICICI 4433 GPAY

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
INV-290326-012	SHAILESH	439	439	28.03.2026	0	ICICI 4433 GPAY

INV-290326-002	STALL 5	5740	5740	29.03.2026	0	ICICI 4433 GPAY
P02INV2602034	JAI HANUMAN DAIRY	1699	1699	29.03.2026	0	ICICI 4433 GPAY
INV-290326-047	SHAILESH	1879	1879	29.03.2026	0	ICICI 4433 GPAY
INV-290326-049	Rajesh	8567	8567	29.03.2026	0	ICICI 4433 GPAY
INV-290326-052	Mau Family	3650	3650	29.03.2026	0	ICICI 4433 GPAY
INV-290326-061	Bhai jannn	4805	4805	29.03.2026	0	ICICI 4433 GPAY
INV-290326-063	IMRAN KHAN	3144	3144	29.03.2026	0	ICICI 4433 GPAY
INV-290326-064	Anesha Kulfi	243	243	29.03.2026	0	ICICI 4433 GPAY
INV-290326-065	G-PAY	5868	5868	29.03.2026	0	ICICI 4433 GPAY
INV-290326-066	G-PAY	7984	7984	29.03.2026	0	ICICI 4433 GPAY
INV-290326-067	G-PAY	2636	2636	29.03.2026	0	ICICI 4433 GPAY
INV-290326-068	G-PAY	4000	4000	29.03.2026	0	ICICI 4433 GPAY
INV-290326-069	G-PAY	1721	1721	29.03.2026	0	ICICI 4433 GPAY
INV-290326-070	G-PAY	1581	1581	29.03.2026	0	ICICI 4433 GPAY
INV-290326-071	G-PAY	1803	1803	29.03.2026	0	ICICI 4433 GPAY
INV-290326-072	G-PAY	833	833	29.03.2026	0	ICICI 4433 GPAY`;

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
