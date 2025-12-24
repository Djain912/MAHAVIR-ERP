/**
 * Credit Ledger Routes
 * API endpoints for credit ledger management
 */

import express from 'express';
import {
  createLedgerEntry,
  getCustomerLedger,
  getInvoiceDetails,
  getDriverWiseCreditSummary,
  handleChequeBounce,
  getCreditSummary,
  getOutstandingInvoices,
  getPaidInvoices,
  allocatePaymentToInvoices,
  getCustomerOutstandingInvoices,
  getDayWiseInvoiceReport
} from '../services/creditLedgerService.js';

const router = express.Router();

/**
 * @route   POST /api/credit-ledger/entry
 * @desc    Create a credit ledger entry
 * @access  Private
 */
router.post('/entry', async (req, res) => {
  try {
    const ledgerEntry = await createLedgerEntry(req.body);
    res.status(201).json({
      success: true,
      data: ledgerEntry
    });
  } catch (error) {
    console.error('Error creating ledger entry:', error);
    res.status(500).json({
      success: false,
      message: error.message
    });
  }
});

/**
 * @route   GET /api/credit-ledger/customer/:customerId
 * @desc    Get customer's ledger with filters
 * @access  Private
 */
router.get('/customer/:customerId', async (req, res) => {
  try {
    const { customerId } = req.params;
    const filters = {
      startDate: req.query.startDate,
      endDate: req.query.endDate,
      transactionType: req.query.transactionType,
      driverId: req.query.driverId,
      invoiceNumber: req.query.invoiceNumber,
      source: req.query.source
    };

    const result = await getCustomerLedger(customerId, filters);
    res.json({
      success: true,
      data: result
    });
  } catch (error) {
    console.error('Error fetching customer ledger:', error);
    res.status(500).json({
      success: false,
      message: error.message
    });
  }
});

/**
 * @route   GET /api/credit-ledger/invoice/:invoiceNumber
 * @desc    Get invoice details with balance
 * @access  Private
 */
router.get('/invoice/:invoiceNumber', async (req, res) => {
  try {
    const { invoiceNumber } = req.params;
    const invoiceDetails = await getInvoiceDetails(invoiceNumber);
    
    if (!invoiceDetails) {
      return res.status(404).json({
        success: false,
        message: 'Invoice not found'
      });
    }

    res.json({
      success: true,
      data: invoiceDetails
    });
  } catch (error) {
    console.error('Error fetching invoice details:', error);
    res.status(500).json({
      success: false,
      message: error.message
    });
  }
});

/**
 * @route   GET /api/credit-ledger/driver/:driverId
 * @desc    Get driver-wise credit summary
 * @access  Private
 */
router.get('/driver/:driverId', async (req, res) => {
  try {
    const { driverId } = req.params;
    const filters = {
      startDate: req.query.startDate,
      endDate: req.query.endDate
    };

    const result = await getDriverWiseCreditSummary(driverId, filters);
    res.json({
      success: true,
      data: result
    });
  } catch (error) {
    console.error('Error fetching driver credit summary:', error);
    res.status(500).json({
      success: false,
      message: error.message
    });
  }
});

/**
 * @route   POST /api/credit-ledger/cheque-bounce
 * @desc    Handle cheque bounce with reversal entries
 * @access  Private
 */
router.post('/cheque-bounce', async (req, res) => {
  try {
    const { chequeId, bounceReason, bounceDate, bouncedBy } = req.body;

    if (!chequeId) {
      return res.status(400).json({
        success: false,
        message: 'Cheque ID is required'
      });
    }

    const result = await handleChequeBounce(chequeId, {
      bounceReason,
      bounceDate,
      bouncedBy
    });

    res.json({
      success: true,
      message: 'Cheque bounce processed successfully',
      data: result
    });
  } catch (error) {
    console.error('Error handling cheque bounce:', error);
    res.status(500).json({
      success: false,
      message: error.message
    });
  }
});

/**
 * @route   GET /api/credit-ledger/summary
 * @desc    Get overall credit summary
 * @access  Private
 */
router.get('/summary', async (req, res) => {
  try {
    const filters = {
      startDate: req.query.startDate,
      endDate: req.query.endDate,
      customerType: req.query.customerType
    };

    const summary = await getCreditSummary(filters);
    res.json({
      success: true,
      data: summary
    });
  } catch (error) {
    console.error('Error fetching credit summary:', error);
    res.status(500).json({
      success: false,
      message: error.message
    });
  }
});

/**
 * @route   GET /api/credit-ledger/outstanding-invoices
 * @desc    Get all outstanding invoices
 * @access  Private
 */
router.get('/outstanding-invoices', async (req, res) => {
  try {
    const filters = {
      customerId: req.query.customerId,
      customerType: req.query.customerType
    };

    const invoices = await getOutstandingInvoices(filters);
    res.json({
      success: true,
      data: invoices
    });
  } catch (error) {
    console.error('Error fetching outstanding invoices:', error);
    res.status(500).json({
      success: false,
      message: error.message
    });
  }
});

/**
 * @route   GET /api/credit-ledger/paid-invoices
 * @desc    Get all fully paid invoices
 * @access  Private
 */
router.get('/paid-invoices', async (req, res) => {
  try {
    const filters = {
      customerId: req.query.customerId,
      customerType: req.query.customerType
    };

    const invoices = await getPaidInvoices(filters);
    res.json({
      success: true,
      data: invoices
    });
  } catch (error) {
    console.error('Error fetching paid invoices:', error);
    res.status(500).json({
      success: false,
      message: error.message
    });
  }
});

/**
 * @route   GET /api/credit-ledger/customer-outstanding/:customerId
 * @desc    Get all outstanding invoices for a specific customer
 * @access  Private
 */
router.get('/customer-outstanding/:customerId', async (req, res) => {
  try {
    const { customerId } = req.params;
    const { customerType } = req.query;

    const result = await getCustomerOutstandingInvoices(customerId, customerType);
    res.json({
      success: true,
      data: result
    });
  } catch (error) {
    console.error('Error fetching customer outstanding invoices:', error);
    res.status(500).json({
      success: false,
      message: error.message
    });
  }
});

/**
 * @route   POST /api/credit-ledger/allocate-payment
 * @desc    Allocate payment to one or more invoices
 * @access  Private
 * @body    {
 *            customerId, customerName, customerType,
 *            paymentMode ('CASH'|'CHEQUE'|'ONLINE'),
 *            totalAmount,
 *            allocations: [{invoiceNumber, amount}, ...],
 *            chequeDetails: {chequeNumber, chequeDate, bankName} (if cheque),
 *            source, description, createdBy
 *          }
 */
router.post('/allocate-payment', async (req, res) => {
  try {
    const {
      customerId,
      customerName,
      customerType,
      paymentMode,
      totalAmount,
      allocations,
      chequeDetails,
      driverId,
      driverName,
      source,
      collectionId,
      description
    } = req.body;

    // Get user from request (if auth middleware sets it)
    const createdBy = req.user?._id;

    if (!customerId || !customerType) {
      return res.status(400).json({
        success: false,
        message: 'Customer ID and type are required'
      });
    }

    if (!allocations || allocations.length === 0) {
      return res.status(400).json({
        success: false,
        message: 'At least one invoice allocation is required'
      });
    }

    if (!totalAmount || totalAmount <= 0) {
      return res.status(400).json({
        success: false,
        message: 'Total amount must be greater than 0'
      });
    }

    const result = await allocatePaymentToInvoices({
      customerId,
      customerName,
      customerType,
      paymentMode,
      totalAmount,
      allocations,
      chequeDetails,
      driverId,
      driverName,
      source: source || 'MANUAL_ADJUSTMENT',
      collectionId,
      description,
      createdBy
    });

    res.status(201).json({
      success: true,
      message: `Payment of ₹${totalAmount} allocated to ${allocations.length} invoice(s)`,
      data: result
    });
  } catch (error) {
    console.error('Error allocating payment to invoices:', error);
    res.status(500).json({
      success: false,
      message: error.message
    });
  }
});

/**
 * @route   GET /api/credit-ledger/invoice-report
 * @desc    Get day-wise invoice report for credit management
 * @access  Private
 */
router.get('/invoice-report', async (req, res) => {
  try {
    const filters = {
      startDate: req.query.startDate,
      endDate: req.query.endDate,
      partyType: req.query.partyType,
      search: req.query.search,
      salesmanId: req.query.salesmanId,
      driverId: req.query.driverId
    };

    console.log('[GET /invoice-report] Filters:', filters);
    const result = await getDayWiseInvoiceReport(filters);
    
    res.json({
      success: true,
      data: result.data
    });
  } catch (error) {
    console.error('Error fetching invoice report:', error);
    res.status(500).json({
      success: false,
      message: error.message
    });
  }
});

export default router;
