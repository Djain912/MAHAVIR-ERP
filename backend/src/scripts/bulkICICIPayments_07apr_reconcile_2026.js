/**
 * Reconcile ICICI credit received entries for 07 Apr 2026 correction batch.
 *
 * Rules:
 * - Match by exact invoice number against CREDIT_GIVEN in CreditLedger
 * - Entry amount comes from the credit received amount column
 * - Credit received date comes from the bank / transactional date
 * - Payment mode is ICICI
 * - Add a Payment Received transaction in CreditManagement
 * - Skip safely if an identical CREDIT_RECEIVED entry already exists
 *
 * Usage:
 *   node src/scripts/bulkICICIPayments_07apr_reconcile_2026.js         // dry run
 *   node src/scripts/bulkICICIPayments_07apr_reconcile_2026.js --apply // apply changes
 */

import mongoose from 'mongoose';
import dotenv from 'dotenv';
import dns from 'dns';
import { resolveSrv, resolveTxt } from 'dns/promises';
import CreditLedger from '../models/CreditLedger.js';
import { createLedgerEntry } from '../services/creditLedgerService.js';
import { addCreditTransaction } from '../services/creditManagementService.js';

dns.setServers(['8.8.8.8', '1.1.1.1']);

dotenv.config();

const APPLY = process.argv.includes('--apply');

const RAW_DATA = String.raw`
IMPORT-71-20260213-1450	KADAK	1450	1450	07.04.2026	0	ICICI 4433 Gpay
INV-240326-027	DARSHNA	18400	18400	07.04.2026	0	ICICI 4433 GPAY
INV-240326-032	SANKAR	6000	6000	07.04.2026	0	ICICI 4433 GPAY
INV-290326-009	JIJAU	1084	1084	07.04.2026	0	ICICI 4433 Gpay
INV-300326-041	Krishna Pan	2147	2147	07.04.2026	0	ICICI 4433 GPAY
INV-010426-046	Narayan Dosa	2282	2282	07.04.2026	0	ICICI 4433 GPAY
P02INV2602097	Gujjubhai Ni Thali	1574	1574	07.04.2026	0	ICICI 4433 GPAY
INV-060426-034	Bhawani Wadapav	5949	5949	07.04.2026	0	ICICI 4433 GPAY
INV-060426-024	Hav Coffee	1100	1100	07.04.2026	0	ICICI 4433 GPAY
INV-060426-029	SHAILESH	2500	2500	07.04.2026	0	ICICI 4433 GPAY
P02INV2602214	Jai Hanuman Dairy	2074	2074	07.04.2026	0	ICICI 4433 GPAY
INV-070426-042	GEEKAY	579	579	07.04.2026	0	ICICI 4433 GPAY
INV-070426-044	SHAILESH	7312	7312	07.04.2026	0	ICICI 4433 GPAY
INV-070426-022	RAJESH	5800	5800	07.04.2026	0	ICICI 4433 GPAY
INV-070426-023	RAJESH	3000	3000	07.04.2026	0	ICICI 4433 GPAY
INV-070426-024	RAJESH	2969	2969	07.04.2026	0	ICICI 4433 GPAY
INV-070426-025	RAJESH	2214	2214	07.04.2026	0	ICICI 4433 GPAY
INV-070426-026	RAJESH	821	821	07.04.2026	0	ICICI 4433 GPAY
INV-070426-019	SONU K	1851	1851	07.04.2026	0	ICICI 4433 GPAY
INV-070426-008	Arun Online	2872	2872	07.04.2026	0	ICICI 4433 GPAY
INV-070426-009	Arun Online	3122	3122	07.04.2026	0	ICICI 4433 GPAY
INV-070426-010	Arun Online	434	434	07.04.2026	0	ICICI 4433 GPAY
INV-070426-011	Arun Online	1285	1285	07.04.2026	0	ICICI 4433 GPAY
INV-070426-012	Arun Online	5488	5488	07.04.2026	0	ICICI 4433 GPAY
INV-070426-013	Arun Online	11241	11241	07.04.2026	0	ICICI 4433 GPAY
INV-070426-014	Arun Online	3738	3738	07.04.2026	0	ICICI 4433 GPAY
INV-070426-016	Arun Online	2000	2000	07.04.2026	0	ICICI 4433 GPAY
INV-070426-017	Arun Online	300	300	07.04.2026	0	ICICI 4433 GPAY
INV-070426-018	Arun Online	7	7	07.04.2026	0	ICICI 4433 GPAY
INV-070426-001	Ashiya	2800	2800	07.04.2026	0	ICICI 4433 GPAY
INV-070426-002	Vulga	1705	1705	07.04.2026	0	ICICI 4433 GPAY
INV-080426-005	Chaudhary	20582	20582	07.04.2026	0	ICICI 4433 GPAY
`;

function sanitizeInvoice(raw) {
  return String(raw || '')
    .replace(/\u00A0/g, ' ')
    .replace(/[→📋✏️]/g, '')
    .trim();
}

function parseDateToken(token) {
  const match = String(token).trim().match(/^(\d{1,2})\.(\d{1,2})\.(\d{4})$/);
  if (!match) return null;
  const day = Number(match[1]);
  const month = Number(match[2]) - 1;
  const year = Number(match[3]);
  return new Date(year, month, day, 12, 0, 0, 0);
}

function parseBankDate(raw) {
  const parts = String(raw || '')
    .split('/')
    .map((part) => part.trim())
    .filter(Boolean);

  const parsed = parts.map(parseDateToken).filter(Boolean);
  if (parsed.length === 0) return null;

  parsed.sort((a, b) => a - b);
  return parsed[parsed.length - 1];
}

function parseNumber(raw) {
  const num = Number(String(raw || '').replace(/,/g, '').trim());
  return Number.isFinite(num) ? num : 0;
}

function parseRows(raw) {
  const lines = String(raw || '')
    .split('\n')
    .map((line) => line.trim())
    .filter(Boolean);

  const rows = [];

  for (const line of lines) {
    const parts = line.split(/\t+/).map((part) => part.trim());
    if (parts.length < 5) continue;

    rows.push({
      invoiceNumber: sanitizeInvoice(parts[0]),
      customerName: parts[1] || '',
      amount: parseNumber(parts[3] || parts[2]),
      bankDateRaw: parts[4] || '',
      note: parts[6] || parts[5] || 'ICICI 4433 GPAY'
    });
  }

  return rows;
}

function formatAmount(amount) {
  return `INR ${Math.abs(amount).toLocaleString('en-IN', { maximumFractionDigits: 2 })}`;
}

function dateOnlyRange(date) {
  const start = new Date(date);
  start.setHours(0, 0, 0, 0);

  const end = new Date(date);
  end.setHours(23, 59, 59, 999);

  return { start, end };
}

function extractAtlasOptions(txtRecords) {
  const joined = txtRecords.flat().join('');
  const replicaSetMatch = joined.match(/replicaSet=([^&]+)/i);
  const authSourceMatch = joined.match(/authSource=([^&]+)/i);

  return {
    replicaSet: replicaSetMatch ? replicaSetMatch[1] : null,
    authSource: authSourceMatch ? authSourceMatch[1] : 'admin'
  };
}

function buildDirectMongoUriFromSrv(uri, srvRecords, atlasOptions) {
  const parsed = new URL(uri);
  const username = parsed.username ? encodeURIComponent(decodeURIComponent(parsed.username)) : '';
  const password = parsed.password ? encodeURIComponent(decodeURIComponent(parsed.password)) : '';
  const authPart = username || password ? `${username}:${password}@` : '';
  const hosts = srvRecords.map((record) => `${record.name}:${record.port}`).join(',');
  const dbName = parsed.pathname.replace(/^\//, '');
  const query = new URLSearchParams(parsed.search);

  query.set('tls', 'true');
  query.set('retryWrites', 'true');
  query.set('w', 'majority');
  if (atlasOptions.authSource && !query.has('authSource')) query.set('authSource', atlasOptions.authSource);
  if (atlasOptions.replicaSet && !query.has('replicaSet')) query.set('replicaSet', atlasOptions.replicaSet);

  return `mongodb://${authPart}${hosts}/${dbName}?${query.toString()}`;
}

function buildKnownAtlasFallbackUri(uri) {
  return buildDirectMongoUriFromSrv(uri, [
    { name: 'ac-dgaeqlt-shard-00-00.sb0amk4.mongodb.net', port: 27017 },
    { name: 'ac-dgaeqlt-shard-00-01.sb0amk4.mongodb.net', port: 27017 },
    { name: 'ac-dgaeqlt-shard-00-02.sb0amk4.mongodb.net', port: 27017 }
  ], {
    replicaSet: 'atlas-g0s7ej-shard-0',
    authSource: 'admin'
  });
}

async function connectToMongo() {
  const mongoUri = process.env.MONGODB_URI || 'mongodb://localhost:27017/cocacola_erp';

  if (!mongoUri.startsWith('mongodb+srv://')) {
    await mongoose.connect(mongoUri);
    return;
  }

  const atlasHost = new URL(mongoUri).hostname;

  try {
    const srvRecords = await resolveSrv(`_mongodb._tcp.${atlasHost}`);
    const txtRecords = await resolveTxt(atlasHost).catch(() => []);
    const atlasOptions = extractAtlasOptions(txtRecords);
    const directUri = buildDirectMongoUriFromSrv(mongoUri, srvRecords, atlasOptions);

    console.log(`Resolved Atlas seed list for ${atlasHost}`);
    await mongoose.connect(directUri);
    return;
  } catch (error) {
    const directUri = buildKnownAtlasFallbackUri(mongoUri);
    console.log(`Using known Atlas seed list fallback for ${atlasHost}`);
    await mongoose.connect(directUri);
  }
}

async function main() {
  const payments = parseRows(RAW_DATA);

  await connectToMongo();
  console.log('Connected to MongoDB');
  console.log(`Parsed ${payments.length} rows from input`);
  console.log(APPLY ? 'APPLY MODE - entries will be created' : 'DRY RUN - no changes will be made');
  console.log('-'.repeat(96));

  let created = 0;
  let skipped = 0;
  let notFound = 0;
  let invalid = 0;
  let failed = 0;

  for (const row of payments) {
    const invoiceNumber = sanitizeInvoice(row.invoiceNumber);
    const amount = Number(row.amount || 0);
    const bankDate = parseBankDate(row.bankDateRaw);

    if (!invoiceNumber || amount <= 0 || !bankDate) {
      console.log(`INVALID  invoice=${invoiceNumber || '(blank)'} amount=${row.amount} date=${row.bankDateRaw || '(blank)'}`);
      invalid += 1;
      continue;
    }

    const given = await CreditLedger.findOne({
      invoiceNumber,
      transactionType: 'CREDIT_GIVEN'
    })
      .sort({ createdAt: 1 })
      .lean();

    if (!given) {
      console.log(`NOT FOUND  ${invoiceNumber} (${row.customerName}) - no CREDIT_GIVEN in ledger`);
      notFound += 1;
      continue;
    }

    const { start, end } = dateOnlyRange(bankDate);
    const existing = await CreditLedger.findOne({
      invoiceNumber,
      transactionType: 'CREDIT_RECEIVED',
      paymentMode: 'ICICI',
      amount: -amount,
      transactionDate: { $gte: start, $lte: end }
    }).lean();

    if (existing) {
      console.log(`ALREADY EXISTS  ${invoiceNumber}  ${formatAmount(amount)}  date=${bankDate.toLocaleDateString('en-IN')}`);
      skipped += 1;
      continue;
    }

    if (!APPLY) {
      console.log(`WILL CREATE  ${invoiceNumber}  (${given.customerName})  ${formatAmount(amount)}  date=${bankDate.toLocaleDateString('en-IN')}`);
      created += 1;
      continue;
    }

    try {
      const paymentNote = row.note && /icici/i.test(row.note) ? row.note : 'ICICI 4433 GPAY';
      const description = `${paymentNote} - ${row.customerName} | INV: ${invoiceNumber}`;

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
        description,
        transactionDate: bankDate,
        createdAt: bankDate
      });

      await addCreditTransaction(
        given.customerType,
        given.customerId,
        {
          transactionType: 'Payment Received',
          amount,
          date: bankDate,
          paymentMethod: 'Online',
          remarks: description
        },
        null
      );

      console.log(`CREATED  ${invoiceNumber}  (${given.customerName})  ${formatAmount(amount)}  date=${bankDate.toLocaleDateString('en-IN')}`);
      created += 1;
    } catch (error) {
      console.log(`ERROR  ${invoiceNumber}  - ${error.message}`);
      failed += 1;
    }
  }

  console.log('-'.repeat(96));
  console.log(`Summary: ${created} ${APPLY ? 'created' : 'to create'} | ${skipped} skipped | ${notFound} not found | ${invalid} invalid | ${failed} failed`);

  if (!APPLY) {
    console.log('\nRun with --apply to insert the entries:');
    console.log('  node src/scripts/bulkICICIPayments_07apr_reconcile_2026.js --apply\n');
  }

  await mongoose.disconnect();
  console.log('Done.');
}

main().catch((error) => {
  console.error('Script failed:', error);
  process.exit(1);
});
