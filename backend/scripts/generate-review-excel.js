/**
 * Generate a review Excel file for the user to confirm/correct party & driver mappings.
 * 
 * Output: backend/data/CREDIT_MAPPING_REVIEW.xlsx
 * 
 * Sheet 1: PARTY MAPPING (all 224 entries)
 * Sheet 2: DRIVER MAPPING (all 20 entries)
 * Sheet 3: DB RETAILERS (full list for manual lookup)
 * Sheet 4: DB WHOLESALERS (full list for manual lookup)
 * Sheet 5: DB DRIVERS (full list for manual lookup)
 */

import fs from 'fs';
import XLSX from 'xlsx';
import mongoose from 'mongoose';
import dotenv from 'dotenv';

dotenv.config();

const MONGO_URI = process.env.MONGODB_URI || 'mongodb+srv://zootechxai_db_user:RnGF8oggYXsbv89o@cluster0.sb0amk4.mongodb.net/cocacola_erp';

async function main() {
  await mongoose.connect(MONGO_URI);
  console.log('✅ Connected to MongoDB');

  // Load all DB entities
  const Retailer = mongoose.connection.collection('retailers');
  const Wholesaler = mongoose.connection.collection('wholesalers');
  const Driver = mongoose.connection.collection('drivers');

  const retailers = await Retailer.find({}).sort({ name: 1 }).toArray();
  const wholesalers = await Wholesaler.find({}).sort({ name: 1 }).toArray();
  const drivers = await Driver.find({}).sort({ name: 1 }).toArray();

  // Load matching results
  const data = JSON.parse(fs.readFileSync('data/credit-matching-result.json', 'utf8'));

  // ===== Sheet 1: PARTY MAPPING =====
  const partyRows = [];
  // Sort: MANUAL first, then REVIEW, then AUTO
  const partyEntries = Object.values(data.partyMapping).sort((a, b) => {
    const order = { MANUAL: 0, REVIEW: 1, AUTO: 2 };
    return (order[a.status] ?? 3) - (order[b.status] ?? 3);
  });

  for (const p of partyEntries) {
    const alt1 = p.alternatives?.[0];
    const alt2 = p.alternatives?.[1];
    partyRows.push({
      'STATUS': p.status,
      'EXCEL NAME': p.excelName,
      'ROWS': p.rowCount,
      'TOTAL CREDIT (₹)': p.totalCredit,
      'TOTAL BALANCE (₹)': p.totalBalance,
      'BEST MATCH': p.bestMatch?.name || '',
      'MATCH TYPE': p.bestMatch?.type || '',
      'MATCH SCORE %': p.bestMatch?.score || 0,
      'MATCH METHOD': p.bestMatch?.method || '',
      'ALT 1': alt1 ? `${alt1.name} (${alt1.type}, ${alt1.score}%)` : '',
      'ALT 2': alt2 ? `${alt2.name} (${alt2.type}, ${alt2.score}%)` : '',
      'YOUR DECISION': p.status === 'AUTO' ? 'OK' : '',
      'CORRECT NAME (if different)': '',
      'CORRECT TYPE (Retailer/Wholesaler)': '',
      'SKIP? (YES to exclude)': '',
    });
  }

  // ===== Sheet 2: DRIVER MAPPING =====
  const driverRows = [];
  const driverEntries = Object.values(data.driverMapping).sort((a, b) => {
    const order = { MANUAL: 0, REVIEW: 1, AUTO: 2 };
    return (order[a.status] ?? 3) - (order[b.status] ?? 3);
  });

  for (const d of driverEntries) {
    const alt1 = d.alternatives?.[0];
    const alt2 = d.alternatives?.[1];
    driverRows.push({
      'STATUS': d.status,
      'EXCEL DRIVER NAME': d.excelName,
      'ROWS': d.rowCount,
      'BEST MATCH': d.bestMatch?.name || '',
      'MATCH SCORE %': d.bestMatch?.score || 0,
      'ALT 1': alt1 ? `${alt1.name} (${alt1.score}%)` : '',
      'ALT 2': alt2 ? `${alt2.name} (${alt2.score}%)` : '',
      'YOUR DECISION': d.status === 'AUTO' ? 'OK' : '',
      'CORRECT DRIVER NAME (if different)': '',
      'SKIP? (YES to exclude)': '',
    });
  }

  // ===== Sheet 3: DB RETAILERS =====
  const retailerRows = retailers.map((r, i) => ({
    '#': i + 1,
    'NAME': r.name,
    'ROUTE': r.route || '',
    'ID': r._id.toString(),
  }));

  // ===== Sheet 4: DB WHOLESALERS =====
  const wholesalerRows = wholesalers.map((w, i) => ({
    '#': i + 1,
    'NAME': w.name,
    'ID': w._id.toString(),
  }));

  // ===== Sheet 5: DB DRIVERS =====
  const driverListRows = drivers.map((d, i) => ({
    '#': i + 1,
    'NAME': d.name,
    'ID': d._id.toString(),
  }));

  // Build workbook
  const wb = XLSX.utils.book_new();

  const ws1 = XLSX.utils.json_to_sheet(partyRows);
  // Set column widths
  ws1['!cols'] = [
    { wch: 10 },  // STATUS
    { wch: 35 },  // EXCEL NAME
    { wch: 6 },   // ROWS
    { wch: 15 },  // TOTAL CREDIT
    { wch: 15 },  // TOTAL BALANCE
    { wch: 35 },  // BEST MATCH
    { wch: 12 },  // MATCH TYPE
    { wch: 12 },  // MATCH SCORE
    { wch: 12 },  // MATCH METHOD
    { wch: 40 },  // ALT 1
    { wch: 40 },  // ALT 2
    { wch: 15 },  // YOUR DECISION
    { wch: 35 },  // CORRECT NAME
    { wch: 25 },  // CORRECT TYPE
    { wch: 15 },  // SKIP
  ];
  XLSX.utils.book_append_sheet(wb, ws1, 'PARTY MAPPING');

  const ws2 = XLSX.utils.json_to_sheet(driverRows);
  ws2['!cols'] = [
    { wch: 10 }, { wch: 20 }, { wch: 6 }, { wch: 20 }, { wch: 12 },
    { wch: 25 }, { wch: 25 }, { wch: 15 }, { wch: 30 }, { wch: 15 },
  ];
  XLSX.utils.book_append_sheet(wb, ws2, 'DRIVER MAPPING');

  const ws3 = XLSX.utils.json_to_sheet(retailerRows);
  ws3['!cols'] = [{ wch: 5 }, { wch: 40 }, { wch: 25 }, { wch: 28 }];
  XLSX.utils.book_append_sheet(wb, ws3, 'DB RETAILERS');

  const ws4 = XLSX.utils.json_to_sheet(wholesalerRows);
  ws4['!cols'] = [{ wch: 5 }, { wch: 40 }, { wch: 28 }];
  XLSX.utils.book_append_sheet(wb, ws4, 'DB WHOLESALERS');

  const ws5 = XLSX.utils.json_to_sheet(driverListRows);
  ws5['!cols'] = [{ wch: 5 }, { wch: 25 }, { wch: 28 }];
  XLSX.utils.book_append_sheet(wb, ws5, 'DB DRIVERS');

  const outPath = 'data/CREDIT_MAPPING_REVIEW.xlsx';
  XLSX.writeFile(wb, outPath);

  console.log(`\n📊 Review file created: ${outPath}`);
  console.log(`\nSheets:`);
  console.log(`  1. PARTY MAPPING  — ${partyRows.length} entries (${partyRows.filter(r => r.STATUS === 'MANUAL').length} MANUAL, ${partyRows.filter(r => r.STATUS === 'REVIEW').length} REVIEW, ${partyRows.filter(r => r.STATUS === 'AUTO').length} AUTO)`);
  console.log(`  2. DRIVER MAPPING — ${driverRows.length} entries (${driverRows.filter(r => r.STATUS === 'MANUAL').length} MANUAL, ${driverRows.filter(r => r.STATUS === 'REVIEW').length} REVIEW, ${driverRows.filter(r => r.STATUS === 'AUTO').length} AUTO)`);
  console.log(`  3. DB RETAILERS   — ${retailerRows.length} records (reference)`);
  console.log(`  4. DB WHOLESALERS — ${wholesalerRows.length} records (reference)`);
  console.log(`  5. DB DRIVERS     — ${driverListRows.length} records (reference)`);
  console.log(`\n📝 Instructions:`);
  console.log(`  - For MANUAL/REVIEW entries, fill in "YOUR DECISION" column:`);
  console.log(`    • Write "OK" if the best match is correct`);
  console.log(`    • Write the correct name in "CORRECT NAME" column if wrong`);
  console.log(`    • Write "YES" in "SKIP?" column to exclude those rows from import`);
  console.log(`  - Sheets 3-5 list ALL retailers/wholesalers/drivers in DB for reference`);

  await mongoose.disconnect();
}

main().catch(e => { console.error(e); process.exit(1); });
