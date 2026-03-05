/**
 * CREDIT DATA MIGRATION — Phase 2: Match Excel party/driver names to DB records
 * 
 * This script:
 * 1. Reads the Excel file
 * 2. Extracts unique party names and driver names
 * 3. Fuzzy-matches them against Retailers, Wholesalers, and Drivers in DB
 * 4. Outputs a JSON mapping file for human review
 * 5. Outputs a summary to console
 * 
 * NO DATA IS WRITTEN TO DB — this is read-only matching.
 */

import mongoose from 'mongoose';
import dotenv from 'dotenv';
import XLSX from 'xlsx';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

dotenv.config();
const __dirname = path.dirname(fileURLToPath(import.meta.url));

// ========== FUZZY MATCHING FUNCTIONS ==========

function normalize(str) {
  return String(str || '').trim().toUpperCase().replace(/\s+/g, ' ');
}

function getWords(str) {
  return normalize(str).split(' ').filter(w => w.length > 0);
}

// Levenshtein distance
function levenshtein(a, b) {
  a = normalize(a); b = normalize(b);
  const m = a.length, n = b.length;
  if (m === 0) return n;
  if (n === 0) return m;
  const dp = Array.from({ length: m + 1 }, () => Array(n + 1).fill(0));
  for (let i = 0; i <= m; i++) dp[i][0] = i;
  for (let j = 0; j <= n; j++) dp[0][j] = j;
  for (let i = 1; i <= m; i++) {
    for (let j = 1; j <= n; j++) {
      dp[i][j] = a[i - 1] === b[j - 1]
        ? dp[i - 1][j - 1]
        : 1 + Math.min(dp[i - 1][j], dp[i][j - 1], dp[i - 1][j - 1]);
    }
  }
  return dp[m][n];
}

// Normalized Levenshtein similarity (0-1)
function levSimilarity(a, b) {
  const dist = levenshtein(a, b);
  const maxLen = Math.max(normalize(a).length, normalize(b).length);
  return maxLen === 0 ? 1 : 1 - dist / maxLen;
}

// Jaccard word overlap similarity (0-1)
function jaccardSimilarity(a, b) {
  const wa = new Set(getWords(a));
  const wb = new Set(getWords(b));
  if (wa.size === 0 && wb.size === 0) return 1;
  const intersection = [...wa].filter(w => wb.has(w)).length;
  const union = new Set([...wa, ...wb]).size;
  return union === 0 ? 0 : intersection / union;
}

// Contains check (one contains the other)
function containsMatch(a, b) {
  const na = normalize(a), nb = normalize(b);
  return na.includes(nb) || nb.includes(na);
}

// Combined matching score
function matchScore(excelName, dbName) {
  const na = normalize(excelName), nb = normalize(dbName);
  
  // Exact match
  if (na === nb) return { score: 1.0, method: 'EXACT' };
  
  // Contains match
  if (containsMatch(na, nb)) {
    const shorter = Math.min(na.length, nb.length);
    const longer = Math.max(na.length, nb.length);
    const containsScore = 0.75 + 0.2 * (shorter / longer);
    return { score: containsScore, method: 'CONTAINS' };
  }
  
  // Word overlap (Jaccard)
  const jaccard = jaccardSimilarity(na, nb);
  
  // Character similarity (Levenshtein)
  const lev = levSimilarity(na, nb);
  
  // Weighted combo: prioritize word overlap, then character similarity
  const combined = jaccard * 0.6 + lev * 0.4;
  
  return { score: combined, method: combined >= 0.5 ? 'FUZZY' : 'LOW' };
}

// Find best matches for a name against a list of DB records
function findBestMatches(excelName, dbRecords, topN = 3) {
  const results = dbRecords.map(rec => {
    const { score, method } = matchScore(excelName, rec.name);
    return { ...rec, score, method };
  });
  results.sort((a, b) => b.score - a.score);
  return results.slice(0, topN);
}

// ========== MAIN ==========

async function main() {
  await mongoose.connect(process.env.MONGODB_URI);
  console.log('✅ Connected to MongoDB');
  const db = mongoose.connection.db;

  // 1. Load DB records
  const retailers = await db.collection('retailers').find({}).project({ name: 1, phone: 1, route: 1, isPremium: 1 }).toArray();
  const wholesalers = await db.collection('wholesalers').find({}).project({ name: 1, phone: 1 }).toArray();
  const drivers = await db.collection('drivers').find({}).project({ name: 1, phone: 1 }).toArray();

  const dbRetailers = retailers.map(r => ({ id: r._id.toString(), name: r.name, phone: r.phone || '', route: r.route || '', type: 'Retailer' }));
  const dbWholesalers = wholesalers.map(w => ({ id: w._id.toString(), name: w.name, phone: w.phone || '', type: 'Wholesaler' }));
  const dbDrivers = drivers.map(d => ({ id: d._id.toString(), name: d.name, phone: d.phone || '', type: 'Driver' }));
  const dbAllParties = [...dbRetailers, ...dbWholesalers];

  console.log(`📦 DB: ${dbRetailers.length} retailers, ${dbWholesalers.length} wholesalers, ${dbDrivers.length} drivers`);

  // 2. Read Excel
  const wb = XLSX.readFile(path.join(__dirname, '..', 'data', 'CREDIT DATA.xlsx'));
  const rawData = XLSX.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]], { header: 1, defval: '' });
  
  // Skip header (row 0) and total row (last row)
  const dataRows = rawData.slice(1, rawData.length - 1);
  console.log(`📊 Excel: ${dataRows.length} data rows`);

  // 3. Extract unique names
  const uniqueParties = new Map(); // uppercase name → { originalNames, rowCount }
  const uniqueDrivers = new Map();

  for (const row of dataRows) {
    const party = String(row[2] || '').trim();
    const driver = String(row[8] || '').trim();
    
    if (party) {
      const key = normalize(party);
      if (!uniqueParties.has(key)) uniqueParties.set(key, { originals: new Set(), rowCount: 0, totalCredit: 0, totalBalance: 0 });
      const p = uniqueParties.get(key);
      p.originals.add(party);
      p.rowCount++;
      p.totalCredit += parseFloat(row[3]) || 0;
      p.totalBalance += parseFloat(row[6]) || 0;
    }
    
    if (driver) {
      const key = normalize(driver);
      if (!uniqueDrivers.has(key)) uniqueDrivers.set(key, { originals: new Set(), rowCount: 0 });
      const d = uniqueDrivers.get(key);
      d.originals.add(driver);
      d.rowCount++;
    }
  }

  console.log(`\n🏪 Unique party names: ${uniqueParties.size}`);
  console.log(`🚗 Unique driver names: ${uniqueDrivers.size}\n`);

  // 4. Match parties
  console.log('=' .repeat(120));
  console.log('PARTY NAME MATCHING');
  console.log('=' .repeat(120));

  const partyMapping = {};
  let autoCount = 0, reviewCount = 0, manualCount = 0;

  for (const [key, info] of [...uniqueParties.entries()].sort((a, b) => a[0].localeCompare(b[0]))) {
    const matches = findBestMatches(key, dbAllParties, 3);
    const best = matches[0];
    
    let status;
    if (best && best.score >= 0.90) {
      status = 'AUTO';
      autoCount++;
    } else if (best && best.score >= 0.55) {
      status = 'REVIEW';
      reviewCount++;
    } else {
      status = 'MANUAL';
      manualCount++;
    }

    partyMapping[key] = {
      excelName: key,
      excelOriginals: [...info.originals],
      rowCount: info.rowCount,
      totalCredit: Math.round(info.totalCredit),
      totalBalance: Math.round(info.totalBalance),
      status,
      bestMatch: best ? { name: best.name, type: best.type, id: best.id, score: Math.round(best.score * 100), method: best.method, route: best.route || '' } : null,
      alternatives: matches.slice(1).map(m => ({ name: m.name, type: m.type, id: m.id, score: Math.round(m.score * 100), method: m.method }))
    };

    // Console output
    const icon = status === 'AUTO' ? '✅' : status === 'REVIEW' ? '⚠️' : '❌';
    const matchStr = best ? `→ ${best.name} (${best.type}, ${Math.round(best.score * 100)}%, ${best.method})` : '→ NO MATCH';
    console.log(`${icon} [${status}] "${key}" (${info.rowCount} rows, ₹${Math.round(info.totalBalance)}) ${matchStr}`);
    
    if (status !== 'AUTO' && matches.length > 1) {
      matches.slice(1).forEach(m => {
        console.log(`      ALT: ${m.name} (${m.type}, ${Math.round(m.score * 100)}%, ${m.method})`);
      });
    }
  }

  // 5. Match drivers
  console.log('\n' + '=' .repeat(120));
  console.log('DRIVER / SALESMAN NAME MATCHING');
  console.log('=' .repeat(120));

  const driverMapping = {};
  let dAutoCount = 0, dReviewCount = 0, dManualCount = 0;

  for (const [key, info] of [...uniqueDrivers.entries()].sort((a, b) => a[0].localeCompare(b[0]))) {
    const matches = findBestMatches(key, dbDrivers, 3);
    const best = matches[0];
    
    let status;
    if (best && best.score >= 0.85) {
      status = 'AUTO';
      dAutoCount++;
    } else if (best && best.score >= 0.50) {
      status = 'REVIEW';
      dReviewCount++;
    } else {
      status = 'MANUAL';
      dManualCount++;
    }

    driverMapping[key] = {
      excelName: key,
      excelOriginals: [...info.originals],
      rowCount: info.rowCount,
      status,
      bestMatch: best ? { name: best.name, id: best.id, score: Math.round(best.score * 100), method: best.method } : null,
      alternatives: matches.slice(1).map(m => ({ name: m.name, id: m.id, score: Math.round(m.score * 100), method: m.method }))
    };

    const icon = status === 'AUTO' ? '✅' : status === 'REVIEW' ? '⚠️' : '❌';
    const matchStr = best ? `→ ${best.name} (${Math.round(best.score * 100)}%, ${best.method})` : '→ NO MATCH';
    console.log(`${icon} [${status}] "${key}" (${info.rowCount} rows) ${matchStr}`);
    
    if (status !== 'AUTO' && matches.length > 1) {
      matches.slice(1).forEach(m => {
        console.log(`      ALT: ${m.name} (${Math.round(m.score * 100)}%, ${m.method})`);
      });
    }
  }

  // 6. Summary
  console.log('\n' + '=' .repeat(80));
  console.log('SUMMARY');
  console.log('=' .repeat(80));
  console.log(`\nPARTIES (${uniqueParties.size} unique names):`);
  console.log(`  ✅ AUTO (≥90% match):   ${autoCount}`);
  console.log(`  ⚠️  REVIEW (55-89%):     ${reviewCount}`);
  console.log(`  ❌ MANUAL (<55%):        ${manualCount}`);
  console.log(`\nDRIVERS (${uniqueDrivers.size} unique names):`);
  console.log(`  ✅ AUTO (≥85% match):   ${dAutoCount}`);
  console.log(`  ⚠️  REVIEW (50-84%):     ${dReviewCount}`);
  console.log(`  ❌ MANUAL (<50%):        ${dManualCount}`);

  // 7. Save mapping to JSON for review
  const outputPath = path.join(__dirname, '..', 'data', 'credit-matching-result.json');
  fs.writeFileSync(outputPath, JSON.stringify({ partyMapping, driverMapping, summary: { 
    totalParties: uniqueParties.size, autoParties: autoCount, reviewParties: reviewCount, manualParties: manualCount,
    totalDrivers: uniqueDrivers.size, autoDrivers: dAutoCount, reviewDrivers: dReviewCount, manualDrivers: dManualCount,
    totalExcelRows: dataRows.length
  }}, null, 2));
  console.log(`\n💾 Full mapping saved to: ${outputPath}`);

  await mongoose.disconnect();
}

main().catch(err => { console.error(err); process.exit(1); });
