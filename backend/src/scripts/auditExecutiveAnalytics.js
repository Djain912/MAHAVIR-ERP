import 'dotenv/config';
import mongoose from 'mongoose';
import { connectDB } from '../utils/database.js';
import {
  getOverviewAnalytics,
  getAnalyticsSection
} from '../services/executiveAnalyticsService.js';

const sections = ['contribution', 'returns', 'sales', 'expenses', 'credit', 'sku'];

const dateKeyInIndia = (date = new Date()) => {
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Asia/Kolkata',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit'
  }).formatToParts(date);
  const value = Object.fromEntries(parts.map(part => [part.type, part.value]));
  return `${value.year}-${value.month}-${value.day}`;
};

const shiftDateKey = (key, days) => {
  const [year, month, day] = key.split('-').map(Number);
  const date = new Date(Date.UTC(year, month - 1, day));
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
};

const readArg = (name, fallback) => {
  const prefix = `--${name}=`;
  const match = process.argv.find(arg => arg.startsWith(prefix));
  return match ? match.slice(prefix.length) : fallback;
};

const assertFiniteNumbers = (value, path = 'result') => {
  if (typeof value === 'number' && !Number.isFinite(value)) {
    throw new Error(`${path} contains a non-finite number`);
  }
  if (Array.isArray(value)) {
    value.forEach((item, index) => assertFiniteNumbers(item, `${path}[${index}]`));
    return;
  }
  if (value && typeof value === 'object') {
    Object.entries(value).forEach(([key, item]) => assertFiniteNumbers(item, `${path}.${key}`));
  }
};

const summarizeSection = (section, data) => ({
  section,
  range: data.range || null,
  summary: data.summary || null,
  rows: {
    daily: data.daily?.length || 0,
    monthly: data.monthly?.length || 0,
    products: data.products?.length || data.productPerformance?.length || 0,
    drivers: data.drivers?.length || data.driverPerformance?.length || 0,
    customers: data.customers?.length || 0
  }
});

const run = async () => {
  const asOf = readArg('as-of', dateKeyInIndia());
  const endDate = readArg('end', asOf);
  const startDate = readArg('start', shiftDateKey(endDate, -29));

  await connectDB();

  const overview = await getOverviewAnalytics(asOf);
  assertFiniteNumbers(overview, 'overview');

  const sectionResults = [];
  let customerDrilldown = null;
  for (const section of sections) {
    const data = await getAnalyticsSection(section, { startDate, endDate });
    assertFiniteNumbers(data, section);
    sectionResults.push(summarizeSection(section, data));
    if (section === 'credit' && data.topOutstanding?.[0]?.creditId) {
      const selected = await getAnalyticsSection('credit', {
        startDate,
        endDate,
        customerId: data.topOutstanding[0].creditId
      });
      assertFiniteNumbers(selected, 'credit.customerDrilldown');
      if (!selected.selectedCustomer) throw new Error('Credit customer drill-down did not return the selected customer');
      customerDrilldown = {
        partyName: selected.selectedCustomer.partyName,
        outstanding: selected.selectedCustomer.outstanding,
        openInvoices: selected.selectedCustomer.openInvoices?.length || 0,
        monthlyPoints: selected.selectedCustomer.monthly?.length || 0
      };
    }
  }

  console.log(JSON.stringify({
    ok: true,
    auditedAt: new Date().toISOString(),
    asOf,
    range: { startDate, endDate },
    overview: {
      kpis: overview.kpis,
      quality: overview.quality,
      chequeStatus: overview.cheques?.statuses || [],
      cashFlowDays: overview.cashFlow?.length || 0,
      monthlySalesPoints: overview.monthlySales?.length || 0,
      outstandingCredit: overview.credit?.totalOutstanding || 0,
      creditAgeingCoverage: overview.quality?.creditAgeingCoverage || 0,
      cachedCreditBalanceMismatches: overview.quality?.creditCachedBalanceMismatches || 0
    },
    sections: sectionResults,
    customerDrilldown
  }, null, 2));
};

try {
  await run();
  await mongoose.connection.close();
  process.exit(0);
} catch (error) {
  console.error('[Executive Analytics Audit] Failed:', error.message);
  if (mongoose.connection.readyState !== 0) await mongoose.connection.close();
  process.exit(1);
}
