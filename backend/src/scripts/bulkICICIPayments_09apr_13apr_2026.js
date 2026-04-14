/**
 * Bulk ICICI credit received entries for 09-13 Apr 2026.
 *
 * Rules:
 * - Match by exact invoice number against CREDIT_GIVEN in CreditLedger
 * - Entry amount comes from the credit received amount column
 * - Credit received date comes from the bank / transactional date
 * - Payment mode is ICICI
 * - Add a Payment Received transaction in CreditManagement
 *
 * Usage:
 *   node src/scripts/bulkICICIPayments_09apr_13apr_2026.js         // dry run
 *   node src/scripts/bulkICICIPayments_09apr_13apr_2026.js --apply // apply changes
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
INV-090426-033	CHAUDHARI	7255	7255	09.04.2026	0	ICICI 4433 GPAY
INV-090426-022	PRAKASH STORE	1800	1800	09.04.2026	0	ICICI 4433 GPAY
INV-090426-023	SONU K	685	685	09.04.2026	0	ICICI 4433 GPAY
INV-090426-019	PRASHANT ONLINE	1662	1662	09.04.2026	0	ICICI 4433 GPAY
INV-090426-021	PRASHANT ONLINE	4171	4171	09.04.2026	0	ICICI 4433 GPAY
INV-090426-024	GEEKAY	2137	2137	09.04.2026	0	ICICI 4433 GPAY
INV-090426-032	SHAILESH	2330	2330	09.04.2026	0	ICICI 4433 GPAY
INV-090426-007	Arun Online	7119	7119	09.04.2026	0	ICICI 4433 GPAY
INV-090426-008	Arun Online	1927	1927	09.04.2026	0	ICICI 4433 GPAY
INV-090426-009	Arun Online	3664	3664	09.04.2026	0	ICICI 4433 GPAY
INV-090426-010	Arun Online	4290	4290	09.04.2026	0	ICICI 4433 GPAY
INV-090426-011	Arun Online	2100	2100	09.04.2026	0	ICICI 4433 GPAY
INV-090426-012	Arun Online	4539	4539	09.04.2026	0	ICICI 4433 GPAY
INV-090426-013	Arun Online	9804	9804	09.04.2026	0	ICICI 4433 GPAY
INV-090426-014	Arun Online	3459	3459	09.04.2026	0	ICICI 4433 GPAY
INV-090426-015	Arun Online	1900	1900	09.04.2026	0	ICICI 4433 GPAY
INV-090426-016	Arun Online	2870	2870	09.04.2026	0	ICICI 4433 GPAY
INV-090426-017	Arun Online	9850	9850	09.04.2026	0	ICICI 4433 GPAY
INV-090426-004	RAJESH	2999	2999	09.04.2026	0	ICICI 4433 GPAY
INV-090426-005	RAJESH	735	735	09.04.2026	0	ICICI 4433 GPAY
INV-090426-006	RAJESH	4040	4040	09.04.2026	0	ICICI 4433 GPAY
INV-090426-001	SANJAY	9000	9000	09.04.2026	0	ICICI 4433 GPAY
INV-090426-003	SANJAY	869	869	09.04.2026	0	ICICI 4433 GPAY
INV-090426-029	STALL 26	1790	1790	10.04.2026	0	ICICI 4433 GPAY
INV-100426-029	NRP Prestop	995	995	10.04.2026	0	ICICI 4433 GPAY
INV-100426-023	SONU K	7773	7773	10.04.2026	0	ICICI 4433 GPAY
P02INV2602337	Jai Hanuman Dairy	1800	1800	10.04.2026	0	ICICI 4433 GPAY
INV-100426-019	Stall 5	1790	1790	10.04.2026	0	ICICI 4433 GPAY
INV-100426-020	STALL 26	1010	1010	10.04.2026	0	ICICI 4433 GPAY
INV-100426-021	SHAILESH	12764	12764	10.04.2026	0	ICICI 4433 GPAY
INV-100426-016	CHAUDHARI	17284	17284	10.04.2026	0	ICICI 4433 GPAY
INV-100426-013	RAJESH	6919	6919	10.04.2026	0	ICICI 4433 GPAY
INV-100426-014	RAJESH	1321	1321	10.04.2026	0	ICICI 4433 GPAY
INV-100426-003	Arun Online	2139	2139	10.04.2026	0	ICICI 4433 GPAY
INV-100426-004	Arun Online	7069	7069	10.04.2026	0	ICICI 4433 GPAY
INV-100426-005	Arun Online	2240	2240	10.04.2026	0	ICICI 4433 GPAY
INV-100426-006	Arun Online	720	720	10.04.2026	0	ICICI 4433 GPAY
INV-100426-007	Arun Online	1426	1426	10.04.2026	0	ICICI 4433 GPAY
INV-100426-008	Arun Online	2215	2215	10.04.2026	0	ICICI 4433 GPAY
INV-100426-009	Arun Online	7452	7452	10.04.2026	0	ICICI 4433 GPAY
INV-100426-010	Arun Online	1805	1805	10.04.2026	0	ICICI 4433 GPAY
INV-100426-011	Arun Online	2229	2229	10.04.2026	0	ICICI 4433 GPAY
INV-100426-001	SANJAY	9774	9774	10.04.2026	0	ICICI 4433 GPAY
INV-100426-002	SANJAY	28655	28655	10.04.2026	0	ICICI 4433 GPAY
INV-300326-079	SHALIMAR	4719	4719	11.04.2026	0
INV-020426-026	Jijau	1201	1201	11.04.2026	0
P03INV2602060	MANOHAR HINDU HOTEL	1218	1218	11.04.2026	0
P04INV2601806	Sagar Dairy Farm	14525	14525	11.04.2026	0
INV-070426-045	Jijau Annapurna	1246	1246	11.04.2026	0
P03INV2602152	PRAVINA SANKS	2052	2052	11.04.2026	0
INV-090426-026	WILSON COLLEGE	1440	1440	11.04.2026	0
P02INV2602336	Sunil Stores	4179	4179	11.04.2026	0
INV-130426-005	CONVENY EXPRESS	5027	5027	11.04.2026	0
INV-130426-007	SHAILESH	4145	4145	11.04.2026	0
INV-110426-021	RAJESH	4500	4500	11.04.2026	0
INV-110426-022	RAJESH	2056	2056	11.04.2026	0
INV-110426-023	RAJESH	2365	2365	11.04.2026	0
INV-110426-024	RAJESH	2148	2148	11.04.2026	0
INV-110426-025	RAJESH	4221	4221	11.04.2026	0
INV-110426-026	RAJESH	5513	5513	11.04.2026	0
INV-110426-027	RAJESH	2044	2044	11.04.2026	0
INV-110426-028	RAJESH	4485	4485	11.04.2026	0
INV-110426-029	RAJESH	2704	2704	11.04.2026	0
INV-110426-013	Surendar Online	1000	1000	11.04.2026	0
INV-110426-006	Arun Online	2832	2832	11.04.2026	0
INV-110426-007	Arun Online	1028	1028	11.04.2026	0
INV-110426-008	Arun Online	2172	2172	11.04.2026	0
INV-110426-009	Arun Online	10411	10411	11.04.2026	0
INV-110426-010	Arun Online	800	800	11.04.2026	0
INV-110426-011	Arun Online	4594	4594	11.04.2026	0
INV-110426-012	Arun Online	2042	2042	11.04.2026	0
INV-110426-002	MORDEN LUNCH	7311	7311	11.04.2026	0
INV-110426-004	ANNADATA AAHAR	1121	1121	11.04.2026	0
P02INV2602335	Jijau Annapurna	1028	1028	12.04.2026	0	ICICI 4433 GPAY
P03INV2601578	PRABHAKAR TEA HOUSE	5320	5320	13.04.2026	0	iCICI 4433 GPAY
P03INV2601678	PRABHAKAR TEA HOUSE	4500	4500	13.04.2026	0	ICICI 4433 GPAY
P02INV2601854	JYOTI M R FOODS	709	709	13.04.2026	0	ICICI 4433 Gpay
P02INV2601908	JYOTI M R FOODS	1413	1413	13.04.2026	0	ICICI 4433 Gpay
P03INV2601775	PRABHAKAR TEA HOUSE	5925	5925	13.04.2026	0	ICICI 4433 GPAY
P03INV2601773	PRABHAKAR TEA HOUSE	6876	6876	13.04.2026	0	ICICI 4433 GPAY
P03INV2601774	PRABHAKAR TEA HOUSE	3349	3349	13.04.2026	0	ICICI 4433 GPAY
P02INV260270	Jyoti M R Foods	1413	1413	13.04.2026	0	ICICI 4433 GPAY
P17INV2602065	NEW UDIPI KITCHEN	9586	9586	13.04.2026	0	ICICI 4433 GPAY
P02INV2602272	jyoti M R Foods	709	709	13.04.2026	0	ICICI 4433 GPAY
P02INV2602271	jyoti M R Foods	1419	1419	13.04.2026	0	ICICI 4433 GPAY
INV-080426-008	SIDDHIVINAYAK	1380	1380	13.04.2026	0	ICICI 4433 GPAY
INV-080426-010	MANOJ	23000	23000	13.04.2026	0	ICICI 4433 GPAY
R05INV2601194	SHIVNERI ZUNKA BHAKAR	1019	1019	13.04.2026	0	ICICI 4433 GPAY
INV-090426-002	SANJAY	3992	3992	13.04.2026	0	ICICI 4433 GPAY
INV-130426-004	STALL 26	2625	2625	13.04.2026	0	ICICI 4433 GPAY
R05INV2601236	SHIVNERI ZUNKA BHAKAR	2654	2654	13.04.2026	0	ICICI 4433 GPAY
P17INV2602262	NASEEB BAKERY	3113	3113	13.04.2026	0	ICICI 4433 GPAY
INV-110426-001	SIDDHIVINAYAK	5530	5530	13.04.2026	0	ICICI 4433 GPAY
INV-130426-059	RAJESH	1200	1200	13.04.2026	0	ICICI 4433 GPAY
INV-130426-060	RAJESH	7417	7417	13.04.2026	0	ICICI 4433 GPAY
INV-130426-037	R.A. 1/2	2063	2000	13.04.2026	63	ICICI 4433 GPAY
INV-130426-039	CONVENY EXPRESS	5526	5526	13.04.2026	0	ICICI 4433 GPAY
INV-130426-045	Ganga Jamuna	2010	2010	13.04.2026	0	ICICI 4433 GPAY
INV-130426-049	SHAILESH	3728	3728	13.04.2026	0	ICICI 4433 GPAY
CS-000444	Ganga Jamuna	6750	6750	13.04.2026	0	ICICI 4433 GPAY
INV-130426-050	Arun Online	7444	7444	13.04.2026	0	ICICI 4433 GPAY
INV-130426-051	Arun Online	800	800	13.04.2026	0	ICICI 4433 GPAY
INV-130426-052	Arun Online	486	486	13.04.2026	0	ICICI 4433 GPAY
INV-130426-053	Arun Online	2250	2250	13.04.2026	0	ICICI 4433 GPAY
INV-130426-054	Arun Online	995	995	13.04.2026	0	ICICI 4433 GPAY
INV-130426-055	Arun Online	2460	2460	13.04.2026	0	ICICI 4433 GPAY
INV-130426-056	Arun Online	1068	1068	13.04.2026	0	ICICI 4433 GPAY
INV-130426-057	Arun Online	2794	2794	13.04.2026	0	ICICI 4433 GPAY
INV-130426-058	Arun Online	10173	10173	13.04.2026	0	ICICI 4433 GPAY
INV-130426-028	FARID STORE	15000	15000	13.04.2026	0	ICICI 4433 GPAY
INV-130426-029	NRP Prestop	2387	2387	13.04.2026	0	ICICI 4433 GPAY
INV-130426-030	OFFER SHOPPEE	4279	4279	13.04.2026	0	ICICI 4433 GPAY
INV-130426-032	Surendar Online	1000	1000	13.04.2026	0	ICICI 4433 GPAY
INV-130426-033	ZAHIR	1700	1700	13.04.2026	0	ICICI 4433 GPAY
INV-130426-034	ZAHIR	2000	2000	13.04.2026	0	ICICI 4433 GPAY
INV-130426-022	CHAUDHARI	8249	8249	13.04.2026	0	ICICI 4433 GPAY
INV-130426-020	SONU K	4973	4973	13.04.2026	0	ICICI 4433 GPAY
INV-130426-011	SANJAY	9844	9844	13.04.2026	0	ICICI 4433 GPAY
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

    if (parts.length >= 5) {
      const invoiceNumber = sanitizeInvoice(parts[0]);
      const customerName = parts[1] || '';
      const creditReceivedAmount = parseNumber(parts[3] || parts[2]);
      const bankDateRaw = parts[4] || '';
      const note = parts[6] || parts[5] || '';

      rows.push({ invoiceNumber, customerName, amount: creditReceivedAmount, bankDateRaw, note });
      continue;
    }

    const fallbackMatch = line.match(/^(\S+)\s+(.+?)\s+(\d+(?:\.\d+)?)\s+(\d+(?:\.\d+)?)\s+(\d{2}\.\d{2}\.\d{4})(?:\s+\d+(?:\.\d+)?)?(?:\s+(.*))?$/);
    if (!fallbackMatch) {
      rows.push({ invoiceNumber: '', customerName: '', amount: 0, bankDateRaw: '', note: '', rawLine: line });
      continue;
    }

    rows.push({
      invoiceNumber: sanitizeInvoice(fallbackMatch[1]),
      customerName: fallbackMatch[2],
      amount: parseNumber(fallbackMatch[4]),
      bankDateRaw: fallbackMatch[5],
      note: fallbackMatch[6] || ''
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
  if (atlasOptions.authSource && !query.has('authSource')) {
    query.set('authSource', atlasOptions.authSource);
  }
  if (atlasOptions.replicaSet && !query.has('replicaSet')) {
    query.set('replicaSet', atlasOptions.replicaSet);
  }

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
  const PAYMENTS = parseRows(RAW_DATA);

  await connectToMongo();
  console.log('Connected to MongoDB');
  console.log(`Parsed ${PAYMENTS.length} rows from input`);
  console.log(APPLY ? 'APPLY MODE - entries will be created' : 'DRY RUN - no changes will be made');
  console.log('-'.repeat(96));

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
    console.log('  node src/scripts/bulkICICIPayments_09apr_13apr_2026.js --apply\n');
  }

  await mongoose.disconnect();
  console.log('Done.');
}

main().catch((error) => {
  console.error('Script failed:', error);
  process.exit(1);
});
