import {
  getOverviewAnalytics,
  getAnalyticsSection
} from '../services/executiveAnalyticsService.js';

const VALID_SECTIONS = new Set(['contribution', 'returns', 'sales', 'expenses', 'credit', 'sku']);

export const getOverview = async (req, res) => {
  try {
    const data = await getOverviewAnalytics(req.query.asOf);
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
    const data = await getAnalyticsSection(section, {
      startDate: req.query.startDate,
      endDate: req.query.endDate,
      customerId: req.query.customerId
    });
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
