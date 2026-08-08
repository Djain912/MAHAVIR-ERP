import 'dotenv/config';
import mongoose from 'mongoose';
import { connectDB } from '../utils/database.js';
import { getComprehensiveAnalytics } from '../services/businessAnalyticsService.js';
import { getAllCreditRecords } from '../services/creditManagementService.js';
import { getOverviewAnalytics } from '../services/executiveAnalyticsService.js';

const readArg = (name, fallback) => {
  const prefix = `--${name}=`;
  const match = process.argv.find(arg => arg.startsWith(prefix));
  return match ? match.slice(prefix.length) : fallback;
};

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

const mb = bytes => Number((bytes / 1024 / 1024).toFixed(2));

const run = async () => {
  const endDate = readArg('end', dateKeyInIndia());
  const startDate = readArg('start', shiftDateKey(endDate, -29));

  await connectDB();

  const initialRss = process.memoryUsage().rss;
  let startedAt = Date.now();
  const overview = await getOverviewAnalytics(endDate);
  const overviewMs = Date.now() - startedAt;
  const afterOverviewRss = process.memoryUsage().rss;

  startedAt = Date.now();
  const analytics = await getComprehensiveAnalytics(startDate, endDate);
  const analyticsMs = Date.now() - startedAt;
  const afterAnalyticsRss = process.memoryUsage().rss;

  startedAt = Date.now();
  const credits = await getAllCreditRecords({ limit: 10000 });
  const creditMs = Date.now() - startedAt;
  const finalRss = process.memoryUsage().rss;
  const creditPayloadBytes = Buffer.byteLength(JSON.stringify(credits.creditRecords || []));

  console.log(JSON.stringify({
    ok: true,
    auditedAt: new Date().toISOString(),
    range: { startDate, endDate },
    executiveOverview: {
      durationMs: overviewMs,
      rssDeltaMb: mb(afterOverviewRss - initialRss),
      cashFlowDays: overview.cashFlow?.length || 0,
      monthlySalesPoints: overview.monthlySales?.length || 0,
      outstandingCredit: overview.credit?.totalOutstanding || 0
    },
    analytics: {
      durationMs: analyticsMs,
      rssDeltaMb: mb(afterAnalyticsRss - afterOverviewRss),
      collections: analytics.collections?.totalCollections || 0,
      counterSaleOrders: analytics.counterSales?.totalOrders || 0,
      products: analytics.products?.totalProducts || 0,
      drivers: analytics.drivers?.length || 0
    },
    creditManagement: {
      durationMs: creditMs,
      records: credits.creditRecords?.length || 0,
      payloadMb: mb(creditPayloadBytes)
    },
    processRssMb: mb(finalRss)
  }, null, 2));
};

try {
  await run();
  await mongoose.connection.close();
  process.exit(0);
} catch (error) {
  console.error('[Performance Audit] Failed:', error.message);
  if (mongoose.connection.readyState !== 0) await mongoose.connection.close();
  process.exit(1);
}
