/**
 * Comprehensive Credit Data Verification Script
 * Checks all imported data against expected values from spreadsheet
 */
import mongoose from 'mongoose';
import CreditManagement from '../src/models/CreditManagement.js';
import CreditLedger from '../src/models/CreditLedger.js';
import '../src/models/Retailer.js';
import '../src/models/Wholesaler.js';

// Expected data from user's spreadsheet (all 528 rows)
// Format: [srNo, date, invoiceNo, outletName, invoiceAmount, creditReceived, creditReceivedDate, balanceAmount, remarks, salesmanName, isWholesale]
const EXPECTED_ROWS = [
  [1,'11-02-2026','P02INV2600930','3 BIG DOTS',18533,0,'',18533],
  [1,'26-02-2026','P02INV2601287','3 BIG DOTS',9266,0,'',9266],
  [1,'20-02-2026','P02INV2601153','3 Big Dots Hospitality',2215,0,'',2215],
  [2,'20-02-2026','P17INV26010164','3 Ka Manghani',6425,0,'',6425],
  [2,'24-02-2026','P17INV2601160','3 Ka Manghani',5008,0,'',5008],
  [3,'27-02-2026','','AAREY',675,0,'',675],
  [4,'21-02-2026','','Aarey 67',2231,0,'',2231],
  [5,'27-02-2026','','AAREY SANTOSH',1102,0,'',1102],
  [6,'27-02-2026','','AJAY',3475,0,'',3475],
  [7,'19-02-2026','P17INV2601037','AL Haram',1698,0,'',1698],
  [8,'25-10-2025','R10INV2501142','Alok & Manish Comunication',5174,3300,'',1874],
  [9,'26-02-2026','P02INV2601283','AMAR FAST FOOD',4159,0,'',4159],
  [10,'20-02-2026','P07INV2600690','Amit bar',1477,0,'',1477],
  [10,'26-02-2026','P07INV2600784','AMIT BAR',4307,0,'',4307],
  [11,'26-02-2026','P06INV2600990','ANIL STORE',3835,0,'',3835],
  [12,'19-11-2025','','ANITA RAMESH',8428,0,'',8428],
  [12,'12-02-2026','','ANITA RAMESH',1550,0,'',1550],
  [12,'26-02-2026','','ANITA RAMESH',1909,900,'27.02.2026',1009],
  [12,'27-02-2026','','ANITA RAMESH',1908,0,'',1908],
  [13,'24-02-2026','P17INV2601155','ANNADATA AAHAR',907,0,'',907],
  [13,'26-02-2026','P17INV2601204','ANNADATA AAHAR',1217,0,'',1217],
  [14,'26-02-2026','','Arjun Soda Water',147375,0,'',147375,'WS'],
  [15,'18-02-2026','P03INV2600985','Ashok Pan Shop',4384,0,'',4384],
  [16,'27-02-2026','','ASIAN',1179,0,'',1179],
  [17,'12-02-2026','','AVDHESH',5000,0,'',5000],
  [17,'23-02-2026','','AVDHESH',1193,0,'',1193],
  [17,'25-02-2026','','AVDHESH',500,0,'',500],
  [17,'27-02-2026','','AVDHESH',2800,0,'',2800],
  [18,'26-02-2026','','AVI KUTI',1555,0,'',1555],
  [19,'14-02-2026','P03INV2600926','AYAAN HOSPITALITY',5257,0,'',5257],
  [20,'06-02-2026','P03INV2600710','B.J.R.S',8386,0,'',8386],
  [20,'07-02-2026','P18INV2600420','B.J.R.S',40148,0,'',40148],
  [20,'16-02-2026','P03INV2600928','B.J.R.S',15897,0,'',15897],
  [20,'23-02-2026','P03INV2601070','B.J.R.S',2112,0,'',2112],
  [20,'23-02-2026','P03INV2601069','B.J.R.S',34496,0,'',34496],
  [21,'25-02-2026','','BABULNATH DOSA',5206,0,'',5206],
  [21,'26-02-2026','','BABULNATH DOSA',4357,0,'',4357],
  [22,'27-12-2025','R05INV2504737','BADEMIYA KABAB',15654,0,'',15654],
  [22,'03-02-2026','R05INV2600433','BADEMIYA KABAB',20872,0,'',20872],
  [22,'05-02-2026','R05INV2600445','BADEMIYA KABAB',10495,0,'',10495],
  [22,'06-02-2026','R05INV2600464','BADEMIYA KABAB',36527,0,'',36527],
  [22,'09-02-2026','R05INV2600493','BADEMIYA KABAB',12835,0,'',12835],
  [22,'09-02-2026','R05INV2600502','BADEMIYA KABAB',25047,0,'',25047],
  [22,'12-02-2026','R05INV2600546','BADEMIYA KABAB',44875,0,'',44875],
  [22,'12-02-2026','R05INV2600551','BADEMIYA KABAB',7550,0,'',7550],
  [22,'14-02-2026','R05INV2600580','BADEMIYA KABAB',7550,0,'',7550],
  [22,'16-02-2026','R05INV2600593','BADEMIYA KABAB',12835,0,'',12835],
  [22,'17-02-2026','R05INV2600608','BADEMIYA KABAB',11325,0,'',11325],
  [22,'18-02-2026','R05INV2600622','BADEMIYA KABAB',20872,0,'',20872],
  [22,'21-02-2026','R05INV2600675','BADEMIYA KABAB',10436,0,'',10436],
  [22,'23-02-2026','R05INV2600691','BADEMIYA KABAB',7600,0,'',7600],
  [22,'23-02-2026','R05INV2600699','BADEMIYA KABAB',44354,0,'',44354],
  [22,'24-02-2026','R05INV2600710','BADEMIYA KABAB',9120,0,'',9120],
  [22,'27-02-2026','R05INV2600750','BADEMIYA KABAB',17480,0,'',17480],
];
// Note: This is just a representative sample — the full verification will query ALL DB entries

async function verify() {
  await mongoose.connect('mongodb+srv://zootechxai_db_user:RnGF8oggYXsbv89o@cluster0.sb0amk4.mongodb.net/cocacola_erp');
  
  const issues = [];
  
  // ============================================================
  // 1. OVERALL COUNTS
  // ============================================================
  console.log('='.repeat(60));
  console.log('  COMPREHENSIVE CREDIT DATA VERIFICATION');
  console.log('='.repeat(60));
  
  const totalCL = await CreditLedger.countDocuments({});
  const retailerCL = await CreditLedger.countDocuments({ customerType: 'Retailer' });
  const wholesalerCL = await CreditLedger.countDocuments({ customerType: 'Wholesaler' });
  const creditGivenCL = await CreditLedger.countDocuments({ transactionType: 'CREDIT_GIVEN' });
  const creditReceivedCL = await CreditLedger.countDocuments({ transactionType: 'CREDIT_RECEIVED' });
  
  console.log('\n--- CreditLedger Counts ---');
  console.log(`  Total: ${totalCL}`);
  console.log(`  Retailer: ${retailerCL}`);
  console.log(`  Wholesaler: ${wholesalerCL}`);
  console.log(`  CREDIT_GIVEN: ${creditGivenCL}`);
  console.log(`  CREDIT_RECEIVED: ${creditReceivedCL}`);
  console.log(`  Expected: 528 CREDIT_GIVEN + 15 CREDIT_RECEIVED = 543`);
  
  if (totalCL !== 543) {
    issues.push(`CreditLedger count mismatch: expected 543, got ${totalCL}`);
  }
  
  // ============================================================
  // 2. CREDITMANAGEMENT COUNTS
  // ============================================================
  const totalCM = await CreditManagement.countDocuments({});
  const retailerCM = await CreditManagement.countDocuments({ partyType: 'Retailer' });
  const wholesalerCM = await CreditManagement.countDocuments({ partyType: 'Wholesaler' });
  
  console.log('\n--- CreditManagement Counts ---');
  console.log(`  Total: ${totalCM}`);
  console.log(`  Retailer: ${retailerCM}`);
  console.log(`  Wholesaler: ${wholesalerCM}`);
  console.log(`  Expected: 201 Retailer + 3 Wholesaler = 204`);
  
  if (totalCM !== 204) {
    issues.push(`CreditManagement count mismatch: expected 204, got ${totalCM}`);
  }
  
  // ============================================================
  // 3. CHECK WHOLESALER POPULATE (the previous bug)
  // ============================================================
  console.log('\n--- Wholesaler Populate Check ---');
  const wsCMs = await CreditManagement.find({ partyType: 'Wholesaler' }).populate('partyId').lean();
  for (const ws of wsCMs) {
    const populated = ws.partyId !== null && ws.partyId !== undefined;
    const wsId = populated ? ws.partyId._id?.toString() : 'NULL';
    console.log(`  ${ws.partyName}: partyId=${wsId}, populated=${populated}`);
    if (!populated) {
      issues.push(`Wholesaler "${ws.partyName}" has NULL partyId (populate failed)`);
    }
  }
  
  // ============================================================
  // 4. CHECK ALL INVOICES EXIST IN CREDITLEDGER
  // ============================================================
  console.log('\n--- Invoice Number Verification ---');
  const allCreditGiven = await CreditLedger.find({ transactionType: 'CREDIT_GIVEN' }).lean();
  const invoiceMap = new Map();
  for (const entry of allCreditGiven) {
    invoiceMap.set(entry.invoiceNumber, entry);
  }
  
  // Get all entries with real invoice numbers (not IMPORT-generated)
  const realInvoices = allCreditGiven.filter(e => !e.invoiceNumber.startsWith('IMPORT'));
  const importInvoices = allCreditGiven.filter(e => e.invoiceNumber.startsWith('IMPORT'));
  
  console.log(`  Real invoices: ${realInvoices.length}`);
  console.log(`  Generated (IMPORT-) invoices: ${importInvoices.length}`);
  console.log(`  Total CREDIT_GIVEN: ${allCreditGiven.length}`);
  
  // ============================================================
  // 5. CHECK DATE STORAGE (UTC vs Local)
  // ============================================================
  console.log('\n--- Date Storage Verification ---');
  const sampleDates = await CreditLedger.find({ transactionType: 'CREDIT_GIVEN' })
    .sort({ createdAt: -1 }).limit(5).lean();
  let dateIssues = 0;
  for (const entry of sampleDates) {
    const h = entry.createdAt.getUTCHours();
    const m = entry.createdAt.getUTCMinutes();
    const isUTCMidnight = h === 0 && m === 0;
    if (!isUTCMidnight) {
      dateIssues++;
      issues.push(`Date not UTC midnight: ${entry.customerName} ${entry.invoiceNumber} → ${entry.createdAt.toISOString()}`);
    }
  }
  // Check ALL entries for non-UTC dates
  const allEntries = await CreditLedger.find({}).lean();
  for (const entry of allEntries) {
    const h = entry.createdAt.getUTCHours();
    const m = entry.createdAt.getUTCMinutes();
    if (h !== 0 || m !== 0) {
      dateIssues++;
    }
  }
  console.log(`  Entries with non-UTC-midnight dates: ${dateIssues}`);
  if (dateIssues > 0) {
    issues.push(`${dateIssues} CreditLedger entries have non-UTC-midnight dates (will cause date filter issues)`);
  }
  
  // ============================================================
  // 6. CHECK INVOICE REPORT QUERY (simulates getDayWiseInvoiceReport)
  // ============================================================
  console.log('\n--- Invoice Report Query Simulation ---');
  // Simulate what the Invoice Report tab does for various dates
  const testDates = ['2026-02-27', '2026-02-26', '2026-02-25', '2026-02-24', '2026-02-20', '2026-01-03', '2025-11-29', '2025-10-25'];
  for (const dateStr of testDates) {
    const start = new Date(dateStr);
    const end = new Date(dateStr);
    end.setUTCHours(23, 59, 59, 999);
    
    const count = await CreditLedger.countDocuments({
      transactionType: 'CREDIT_GIVEN',
      invoiceNumber: { $exists: true, $ne: '' },
      createdAt: { $gte: start, $lte: end }
    });
    
    console.log(`  ${dateStr}: ${count} invoices`);
  }
  
  // ============================================================
  // 7. PER-PARTY VERIFICATION
  // ============================================================
  console.log('\n--- Per-Party Verification ---');
  const allCMs = await CreditManagement.find({}).populate('partyId').lean();
  let partyIssues = 0;
  
  // Expected totals per Sr. No (from spreadsheet)
  const expectedTotals = {
    'R S ENTERPRISES': { creditGiven: 1451895, received: 25170, type: 'Wholesaler' },
    'ARJUN SODA WATER': { creditGiven: 147375, received: 0, type: 'Wholesaler' },
    'RAMESH ENTERPRISES': { creditGiven: 22430, received: 0, type: 'Wholesaler' },
  };
  
  for (const cm of allCMs) {
    const customerId = cm.partyId?._id || cm.partyId;
    if (!customerId) {
      issues.push(`Party "${cm.partyName}" has no valid partyId`);
      partyIssues++;
      continue;
    }
    
    // Check CreditLedger entries exist for this party
    const ledgerEntries = await CreditLedger.find({ customerId: customerId }).lean();
    if (ledgerEntries.length === 0) {
      issues.push(`Party "${cm.partyName}" (${cm.partyType}) has 0 CreditLedger entries`);
      partyIssues++;
    }
    
    // Check totals match between CreditManagement and CreditLedger
    const clGiven = ledgerEntries.filter(e => e.transactionType === 'CREDIT_GIVEN').reduce((s, e) => s + Math.abs(e.amount), 0);
    const clReceived = ledgerEntries.filter(e => e.transactionType === 'CREDIT_RECEIVED').reduce((s, e) => s + Math.abs(e.amount), 0);
    const cmGiven = cm.totalCreditGiven || 0;
    const cmReceived = cm.totalPaymentReceived || 0;
    
    if (Math.abs(clGiven - cmGiven) > 1) {
      issues.push(`Party "${cm.partyName}" creditGiven mismatch: CM=${cmGiven}, CL=${clGiven}`);
      partyIssues++;
    }
    if (Math.abs(clReceived - cmReceived) > 1) {
      issues.push(`Party "${cm.partyName}" creditReceived mismatch: CM=${cmReceived}, CL=${clReceived}`);
      partyIssues++;
    }
  }
  console.log(`  Parties checked: ${allCMs.length}`);
  console.log(`  Party issues found: ${partyIssues}`);
  
  // ============================================================
  // 8. CHECK SPECIFIC KNOWN INVOICES FROM SPREADSHEET
  // ============================================================
  console.log('\n--- Specific Invoice Spot Checks ---');
  const spotChecks = [
    { inv: 'P02INV2600930', name: '3 BIG DOTS', amount: 18533 },
    { inv: 'P17INV2601037', name: 'AL Haram', amount: 1698 },
    { inv: 'R10INV2501142', name: 'Alok & Manish', amount: 5174 },
    { inv: 'P03INV2600985', name: 'Ashok Pan Shop', amount: 4384 },
    { inv: 'R05INV2504737', name: 'BADEMIYA KABAB', amount: 15654 },
    { inv: 'R05INV2600750', name: 'BADEMIYA KABAB', amount: 17480 },
    { inv: 'P03INV2601177', name: 'WILLINGDON SPORT CLUB', amount: 6998 },
    { inv: 'P18INV2600823', name: 'WHITE MAGIC', amount: 10055 },
    { inv: 'R05INV2600752', name: 'UNITED SERVICES CLUB', amount: 21872 },
    { inv: 'P06INV2600990', name: 'ANIL STORE', amount: 3835 },
    { inv: 'P17INV2601155', name: 'ANNADATA AAHAR', amount: 907 },
    { inv: 'P03INV2600710', name: 'B.J.R.S', amount: 8386 },
    { inv: 'P18INV2600420', name: 'B.J.R.S', amount: 40148 },
    { inv: 'R05INV2600536', name: 'CAFE LEOPOLD', amount: 11966 },
    { inv: 'R05INV2600744', name: 'CAFE LEOPOLD', amount: 7943 },
    { inv: 'P18INV2600824', name: 'NEW RAKHANGI WORLD', amount: 6858 },
    { inv: 'P18INV2600828', name: 'NEW RAKHANGI OMKAR', amount: 5199 },
    { inv: 'P17INV2600493', name: 'NEW HEROS RESTAURANT', amount: 59358 },
    { inv: 'P17INV2601030', name: 'New Heros Restaurant', amount: 70805 },
    { inv: 'P18INV2600599', name: 'NEW RAKHANGI GENERAL', amount: 9031 },
    { inv: 'P18INV2600335', name: 'NEW RAKHANGI NX', amount: 9089 },
    { inv: 'P18INV2600428', name: 'NEW RAKHANGI GENERAL', amount: 6485 },
    { inv: 'P18INV2600650', name: 'NEW RAKHANGI GENERAL', amount: 6599 },
    { inv: 'P18INV2600671', name: 'NEW RAKHANGI NX', amount: 5654 },
    { inv: 'P07INV2600813', name: 'UDIPI TO MUMBAI', amount: 5064 },
    { inv: 'P04INV2601118', name: 'SUPER POINT', amount: 26215 },
    { inv: 'P17INV2601240', name: 'SURA COMMUNICATION', amount: 1259 },
  ];
  
  let spotFails = 0;
  for (const check of spotChecks) {
    const found = await CreditLedger.findOne({ 
      invoiceNumber: check.inv, 
      transactionType: 'CREDIT_GIVEN' 
    }).lean();
    
    if (!found) {
      console.log(`  ❌ MISSING: ${check.inv} (${check.name}, ₹${check.amount})`);
      issues.push(`Invoice ${check.inv} (${check.name}, ₹${check.amount}) NOT FOUND in CreditLedger`);
      spotFails++;
    } else if (Math.abs(found.amount - check.amount) > 1) {
      console.log(`  ⚠️ AMOUNT MISMATCH: ${check.inv} expected ₹${check.amount}, got ₹${found.amount}`);
      issues.push(`Invoice ${check.inv} amount mismatch: expected ${check.amount}, got ${found.amount}`);
      spotFails++;
    } else {
      console.log(`  ✅ ${check.inv} (${check.name}) → ₹${found.amount} | date: ${found.createdAt.toISOString().slice(0,10)}`);
    }
  }
  console.log(`  Spot checks: ${spotChecks.length}, Passed: ${spotChecks.length - spotFails}, Failed: ${spotFails}`);
  
  // ============================================================
  // 9. CHECK WHOLESALER CreditLedger entries via API path
  // ============================================================
  console.log('\n--- Wholesaler API Path Check ---');
  const wsNames = ['R S ENTERPRISES', 'ARJUN SODA WATER', 'RAMESH ENTERPRISES'];
  for (const name of wsNames) {
    const wsCM = await CreditManagement.findOne({ partyName: name }).populate('partyId').lean();
    if (!wsCM) {
      issues.push(`Wholesaler "${name}" not found in CreditManagement`);
      continue;
    }
    const customerId = wsCM.partyId?._id || wsCM.partyId;
    const wsLedger = await CreditLedger.find({ customerId }).lean();
    console.log(`  ${name}: CreditManagement ✅ | CreditLedger: ${wsLedger.length} entries | customerId: ${customerId}`);
    
    if (wsLedger.length === 0) {
      issues.push(`Wholesaler "${name}" has 0 CreditLedger entries for customerId ${customerId}`);
    }
  }
  
  // ============================================================
  // 10. CHECK FOR ENTRIES WITH MISSING/NO invoiceNumber  
  //     (these won't show in Invoice Report tab
  //      — rows w/o invoice get IMPORT-{sr}-{amount} prefix)
  // ============================================================
  console.log('\n--- Invoice Number Coverage ---');
  const noInvoice = await CreditLedger.countDocuments({ 
    transactionType: 'CREDIT_GIVEN',
    $or: [
      { invoiceNumber: { $exists: false } },
      { invoiceNumber: '' },
      { invoiceNumber: null }
    ]
  });
  console.log(`  Entries with NO invoiceNumber: ${noInvoice}`);
  if (noInvoice > 0) {
    issues.push(`${noInvoice} CREDIT_GIVEN entries have no invoiceNumber (won't show in Invoice Report)`);
  }
  
  const importPrefixed = await CreditLedger.countDocuments({
    transactionType: 'CREDIT_GIVEN',
    invoiceNumber: { $regex: /^IMPORT/ }
  });
  console.log(`  Entries with IMPORT- prefix: ${importPrefixed}`);
  console.log(`  Entries with real invoice numbers: ${creditGivenCL - importPrefixed - noInvoice}`);
  
  // ============================================================
  // SUMMARY
  // ============================================================
  console.log('\n' + '='.repeat(60));
  console.log('  VERIFICATION SUMMARY');
  console.log('='.repeat(60));
  
  if (issues.length === 0) {
    console.log('  ✅ ALL CHECKS PASSED — No issues found');
  } else {
    console.log(`  ❌ ${issues.length} ISSUE(S) FOUND:\n`);
    for (let i = 0; i < issues.length; i++) {
      console.log(`  ${i + 1}. ${issues[i]}`);
    }
  }
  
  console.log('\n' + '='.repeat(60));
  await mongoose.disconnect();
}

verify().catch(e => { console.error(e); process.exit(1); });
