import {
  getOverviewAnalytics,
  getAnalyticsSection
} from '../services/executiveAnalyticsService.js';
import { createAsyncResultCache } from '../utils/asyncResultCache.js';

const VALID_SECTIONS = new Set(['contribution', 'returns', 'sales', 'expenses', 'credit', 'sku']);
// Each analytics build reads the full credit ledger into memory, which is the
// single largest allocation the API makes. A 5s window only merged simultaneous
// requests; 30s also covers a user moving between sections or re-opening a tab,
// which is where the repeated full loads were coming from.
const getCachedAnalytics = createAsyncResultCache({ ttlMs: 30000, maxEntries: 4 });

export const getOverview = async (req, res) => {
  try {
    const asOf = req.query.asOf || 'today';
    const data = await getCachedAnalytics(
      `overview:${asOf}`,
      () => getOverviewAnalytics(req.query.asOf)
    );
    res.set('Cache-Control', 'no-store');
    return res.status(200).json({ success: true, data });
  } catch (error) {
    const isValidationError = /date|range|YYYY-MM-DD/i.test(error.message);
    console.error('[Executive Analytics] Overview failed:', error);
    return res.status(isValidationError ? 400 : 500).json({
      success: false,
      message: isValidationError ? error.message : 'Unable to load executive analytics',
      error: process.env.NODE_ENV === 'development' ? error.message : undefined
    });
  }
};

export const getSection = async (req, res) => {
  try {
    const { section } = req.params;
    if (!VALID_SECTIONS.has(section)) {
      return res.status(404).json({ success: false, message: 'Analytics section not found' });
    }
    const options = {
      startDate: req.query.startDate,
      endDate: req.query.endDate,
      customerId: req.query.customerId
    };
    const cacheKey = `section:${section}:${options.startDate || ''}:${options.endDate || ''}:${options.customerId || ''}`;
    const data = await getCachedAnalytics(cacheKey, () => getAnalyticsSection(section, options));
    res.set('Cache-Control', 'no-store');
    return res.status(200).json({ success: true, data });
  } catch (error) {
    const isValidationError = /date|range|YYYY-MM-DD/i.test(error.message);
    console.error(`[Executive Analytics] ${req.params.section} failed:`, error);
    return res.status(isValidationError ? 400 : 500).json({
      success: false,
      message: isValidationError ? error.message : 'Unable to load analytics',
      error: process.env.NODE_ENV === 'development' ? error.message : undefined
    });
  }
};

export default { getOverview, getSection };
