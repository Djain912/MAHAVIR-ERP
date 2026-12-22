/**
 * Express Server Entry Point
 * Main application file for Coca-Cola Distributor ERP Backend
 * Triggered reload 2
 */

// IMPORTANT: Load environment variables FIRST before any other imports
import 'dotenv/config';

import express from 'express';
import { spawn as spawnChild } from 'child_process';
import path from 'path';
import fs from 'fs';
import { fileURLToPath } from 'url';
import cors from 'cors';
import morgan from 'morgan';
import compression from 'compression';
import helmet from 'helmet';
import 'express-async-errors';

// Import utilities
import connectDB from './utils/database.js';
import { errorHandler, notFoundHandler } from './middlewares/errorHandler.js';

// Import Redis-based caching and rate limiting
import redisCacheMiddleware, { 
  cacheStatsHandler, 
  invalidateCacheHandler 
} from './middleware/redisCacheMiddleware.js';
import smartRateLimiter, { authRateLimiter } from './middleware/rateLimiter.js';
import cacheService from './services/cacheService.js';
import { cleanupDuplicateRecoveryCheques } from './services/chequeManagementService.js';

// Import models (to register schemas)
import './models/User.js';

// Import routes
import authRoutes from './routes/authRoutes.js';
import driverRoutes from './routes/driverRoutes.js';
import retailerRoutes from './routes/retailerRoutes.js';
import wholesalerRoutes from './routes/wholesalerRoutes.js';
import customerPricingRoutes from './routes/customerPricingRoutes.js';
import productRoutes from './routes/productRoutes.js';
import stockRoutes from './routes/stockRoutes.js';
import dispatchRoutes from './routes/dispatchRoutes.js';
import saleRoutes from './routes/saleRoutes.js';
import cashCollectionRoutes from './routes/cashCollectionRoutes.js';
import cleanupRoutes from './routes/cleanupRoutes.js';
import pickListExtractedRoutes from './routes/pickListExtractedRoutes.js';
import pickListRoutes from './routes/pickListRoutes.js';
import chequeManagementRoutes from './routes/chequeManagementRoutes.js';
import cashManagementRoutes from './routes/cashManagementRoutes.js';
import creditManagementRoutes from './routes/creditManagementRoutes.js';
import attendanceRoutes from './routes/attendanceRoutes.js';
import salarySlipRoutes from './routes/salarySlipRoutes.js';
import salaryRoutes from './routes/salaryRoutes.js';
import expenseRoutes from './routes/expenseRoutes.js';
import counterSaleRoutes from './routes/counterSaleRoutes.js';
import counterSaleOrderRoutes from './routes/counterSaleOrderRoutes.js';
import driverLoadRoutes from './routes/driverLoadRoutes.js';
import creditLedgerRoutes from './routes/creditLedger.js';
import driverPerformanceRoutes from './routes/driverPerformance.js';
import analyticsRoutes from './routes/analyticsRoutes.js';
import businessAnalyticsRoutes from './routes/businessAnalyticsRoutes.js';
import executiveAnalyticsRoutes from './routes/executiveAnalyticsRoutes.js';
import purchaseBillRoutes from './routes/purchaseBillRoutes.js';
import loaderRoutes from './routes/loaderRoutes.js';

// Create Express app
const app = express();

// Connect to MongoDB
connectDB();

// ========== SECURITY: Helmet for HTTP headers ==========
app.use(helmet({
  crossOriginResourcePolicy: { policy: 'cross-origin' }
}));

// ========== PERFORMANCE: Response Compression ==========
app.use(compression({
  level: 6, // Compression level (1-9, 6 is default)
  threshold: 1024, // Only compress responses > 1KB
  filter: (req, res) => {
    // Don't compress if client doesn't accept it
    if (req.headers['x-no-compression']) return false;
    return compression.filter(req, res);
  }
}));

// Middleware
const ALLOWED_ORIGINS = [
  // Local development
  'http://localhost:3000',
  'http://localhost:3001',
  'http://localhost:3003',
  'http://localhost:5173',
  'http://localhost:4173',
  'http://localhost:8081',
  // Admin dashboard (Netlify)
  'https://admin-mahveer.netlify.app',
  'https://adminmahveer1.netlify.app',
  'https://adminmahveer2.netlify.app',
  // Counter sale app (Netlify)
  'https://countererp1.netlify.app',
  'https://countererp2.netlify.app',
  // Render backend (self, for health checks)
  'https://mahavir-erp.onrender.com',
];

const EXTRA_ALLOWED_ORIGINS = (process.env.CORS_ALLOWED_ORIGINS || '')
  .split(',')
  .map((origin) => origin.trim())
  .filter(Boolean);

const EFFECTIVE_ALLOWED_ORIGINS = [...new Set([...ALLOWED_ORIGINS, ...EXTRA_ALLOWED_ORIGINS])];

const ALLOWED_ORIGIN_REGEX = [
  /^https:\/\/adminmahveer\d+\.netlify\.app$/,
  /^https:\/\/countererp\d+\.netlify\.app$/,
  /^https:\/\/[a-z0-9-]+\.netlify\.app$/,
  /^http:\/\/localhost(?::\d+)?$/,
  /^http:\/\/127\.0\.0\.1(?::\d+)?$/,
  /^http:\/\/192\.168\.\d{1,3}\.\d{1,3}(?::\d+)?$/,
  /^http:\/\/10\.\d{1,3}\.\d{1,3}\.\d{1,3}(?::\d+)?$/,
  /^http:\/\/172\.(1[6-9]|2\d|3[0-1])\.\d{1,3}\.\d{1,3}(?::\d+)?$/
];

const corsOptions = {
  origin: (origin, callback) => {
    if (!origin) return callback(null, true);
    const normalizedOrigin = origin.endsWith('/') ? origin.slice(0, -1) : origin;

    if (EFFECTIVE_ALLOWED_ORIGINS.includes(normalizedOrigin)) return callback(null, true);

    const isRegexAllowed = ALLOWED_ORIGIN_REGEX.some((pattern) => pattern.test(normalizedOrigin));
    if (isRegexAllowed) return callback(null, true);

    callback(new Error(`CORS: Origin ${normalizedOrigin} not allowed`));
  },
  credentials: true,
  methods: ['GET', 'POST', 'PUT', 'DELETE', 'PATCH', 'OPTIONS'],
  // Reflect requested headers to avoid preflight failures on custom headers.
  allowedHeaders: ['Content-Type', 'Authorization', 'X-Requested-With', 'Accept', 'Origin'],
  optionsSuccessStatus: 204
};

app.use(cors(corsOptions));
app.options(/.*/, cors(corsOptions));

app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true, limit: '10mb' }));

// Logging middleware (only in development)
if (process.env.NODE_ENV === 'development') {
  app.use(morgan('dev'));
}

// ========== PERFORMANCE: Rate Limiting ==========
// Protects API from abuse and ensures fair usage
app.use(smartRateLimiter);

// ========== PERFORMANCE: Redis-based API Response Caching ==========
// Caches frequently accessed static data (drivers, products, etc.)
// Falls back to in-memory cache if Redis unavailable
app.use(redisCacheMiddleware);

// Cache management endpoints
app.get('/api/cache/stats', cacheStatsHandler);
app.post('/api/cache/invalidate', invalidateCacheHandler);
app.post('/api/cache/clear', async (req, res) => {
  await cacheService.flushAll();
  res.json({ success: true, message: 'All cache cleared' });
});


// Health check route with cache status
app.get('/health', async (req, res) => {
  const cacheHealth = await cacheService.healthCheck();
  res.status(200).json({
    success: true,
    message: 'Server is running',
    timestamp: new Date().toISOString(),
    environment: process.env.NODE_ENV || 'development',
    redis: {
      connected: cacheHealth.redis,
      url: process.env.REDIS_URL ? '✓ Configured' : '✗ Not configured',
      stats: cacheHealth.stats
    }
  });
});

// API Routes
app.use('/api/auth', authRoutes);
app.use('/api/drivers', driverRoutes);
app.use('/api/retailers', retailerRoutes);
app.use('/api/wholesalers', wholesalerRoutes);
app.use('/api/customer-pricing', customerPricingRoutes);
app.use('/api/products', productRoutes);
app.use('/api/stock', stockRoutes);
app.use('/api/dispatches', dispatchRoutes);
app.use('/api/sales', saleRoutes);
app.use('/api/cash-collections', cashCollectionRoutes);
app.use('/api/cleanup', cleanupRoutes);
app.use('/api/picklists-extracted', pickListExtractedRoutes);
app.use('/api/picklists', pickListRoutes);
app.use('/api/cheques', chequeManagementRoutes);
app.use('/api/cash-management', cashManagementRoutes);
app.use('/api/credit-management', creditManagementRoutes);
app.use('/api/attendance', attendanceRoutes);
app.use('/api/salary-slips', salarySlipRoutes);
app.use('/api/salary', salaryRoutes);
app.use('/api/expenses', expenseRoutes);
app.use('/api/counter-sales', counterSaleRoutes);
app.use('/api/counter-sale', counterSaleOrderRoutes);
app.use('/api/driver-loads', driverLoadRoutes);
app.use('/api/credit-ledger', creditLedgerRoutes);
app.use('/api/driver-performance', driverPerformanceRoutes);
app.use('/api/analytics', analyticsRoutes);
app.use('/api/business-analytics', businessAnalyticsRoutes);
app.use('/api/executive-analytics', executiveAnalyticsRoutes);
app.use('/api/purchase-bills', purchaseBillRoutes);
app.use('/api/loaders', loaderRoutes);

// Root route
app.get('/', (req, res) => {
  res.status(200).json({
    success: true,
    message: 'Coca-Cola Distributor ERP API',
    version: '1.0.0',
    documentation: '/api/docs'
  });
});

// 404 handler
app.use(notFoundHandler);

// Global error handler
app.use(errorHandler);

// Start server
const PORT = process.env.PORT || 5000;
app.listen(PORT, '0.0.0.0', () => {
  console.log(`\n🚀 Server running in ${process.env.NODE_ENV || 'development'} mode`);
  console.log(`📡 Listening on port ${PORT}`);
  console.log(`🌐 API URL: http://localhost:${PORT}`);
  console.log(`🌍 Network accessible on: http://<your-ip>:${PORT}`);
  console.log(`💊 Health check: http://localhost:${PORT}/health\n`);

  // One-time cleanup: remove duplicate recovery cheques from old bug
  cleanupDuplicateRecoveryCheques().catch(err => console.error('Cleanup error:', err.message));

  // Start persistent picklist Python server (pre-loads pdfplumber once for fast PDF extraction)
  startPicklistServer();
});

// ─── Persistent Picklist Python Server ───────────────────────────────────────
/**
 * Spawns picklist_server.py ONCE at startup.
 * It pre-loads pdfplumber so that subsequent PDF extractions skip the ~2-4s
 * cold-start overhead per upload. The controller automatically falls back to
 * the original spawn() behaviour if this server is unavailable.
 */
function startPicklistServer() {
  try {
    // The Python helper pre-loads pdfplumber, which costs ~80-150MB of RSS in the
    // same container as Node. On a 512MB instance that is a large share of the
    // budget for a feature used a few times a day, so it is opt-in off-localhost.
    // Set PICKLIST_SERVER=on to enable it; the controller already falls back to
    // spawning Python per upload when this server is not running.
    const picklistServerMode = process.env.PICKLIST_SERVER
      || (process.env.NODE_ENV === 'production' ? 'off' : 'on');

    if (picklistServerMode !== 'on') {
      console.log('🐍 Picklist Python server disabled (PICKLIST_SERVER!=on) — PDF extraction uses per-upload spawn');
      return;
    }

    const __selfFilename = fileURLToPath(import.meta.url);
    const __selfDir = path.dirname(__selfFilename);
    // backend/src/index.js → go up one level to reach backend/
    const backendRoot = path.resolve(__selfDir, '../');
    const serverScript = path.join(backendRoot, 'picklist_server.py');

    if (!fs.existsSync(serverScript)) {
      console.warn('⚠️  picklist_server.py not found — PDF extraction uses fallback spawn mode');
      return;
    }

    const isWindows = process.platform === 'win32';
    const projectRoot = path.resolve(backendRoot, '../');
    const pythonCandidates = [
      process.env.PYTHON_PATH,
      isWindows ? path.join(projectRoot, '.venv/Scripts/python.exe') : path.join(projectRoot, '.venv/bin/python'),
      isWindows ? path.join(backendRoot, '.venv/Scripts/python.exe') : path.join(backendRoot, '.venv/bin/python'),
      isWindows ? path.join(backendRoot, 'venv/Scripts/python.exe') : path.join(backendRoot, 'venv/bin/python'),
      isWindows ? 'py' : 'python'
    ].filter(Boolean);
    const pythonPath = pythonCandidates.find((candidate) => {
      // Keep launcher commands (py/python) as final fallback.
      if (candidate === 'py' || candidate === 'python') return true;
      return fs.existsSync(candidate);
    });

    const pyServer = spawnChild(pythonPath, [serverScript], {
      cwd: backendRoot,
      stdio: ['ignore', 'ignore', 'pipe']
    });

    pyServer.stderr.on('data', d => {
      const msg = d.toString().trim();
      if (msg) console.log(`  ${msg}`);
    });

    pyServer.on('exit', (code) => {
      if (code !== 0 && code !== null)
        console.warn(`⚠️  Picklist Python server exited unexpectedly (code ${code})`);
    });

    pyServer.on('error', err => {
      console.warn('⚠️  Failed to start picklist server:', err.message, '— will use fallback spawn mode');
    });

    // Kill the Python child when Node.js exits
    const killPyServer = () => { try { pyServer.kill('SIGTERM'); } catch (_) {} };
    process.once('exit', killPyServer);
    process.once('SIGINT', () => { killPyServer(); process.exit(0); });
    process.once('SIGTERM', () => { killPyServer(); process.exit(0); });

    console.log('🐍 Picklist Python server starting (pre-loading pdfplumber for fast PDF extraction)...');
  } catch (err) {
    console.warn('⚠️  Could not start picklist server:', err.message, '— will use fallback spawn mode');
  }
}

// Handle unhandled promise rejections.
// Previously this called process.exit(1), so one stray rejection anywhere in the
// app took the whole API down and forced a cold start — which reads to users as
// "the ERP froze". The rejection is logged loudly instead; the process only dies
// on a genuinely unrecoverable uncaughtException.
process.on('unhandledRejection', (err) => {
  console.error('❌ Unhandled Promise Rejection:', err);
});

process.on('uncaughtException', (err) => {
  console.error('❌ Uncaught Exception — shutting down:', err);
  process.exit(1);
});

export default app;
