/**
 * Cheque Management Controller
 * Handles all cheque-related operations including bulk updates and PDF generation
 */

import * as chequeService from '../services/chequeManagementService.js';
import PDFDocument from 'pdfkit';

/**
 * Get all cheques with filters
 * GET /api/cheques
 */
export const getAllCheques = async (req, res) => {
  try {
    const filters = {
      startDate: req.query.startDate,
      endDate: req.query.endDate,
      submitStartDate: req.query.submitStartDate,
      submitEndDate: req.query.submitEndDate,
      status: req.query.status,
      bankName: req.query.bankName,
      retailerId: req.query.retailerId,
      driverId: req.query.driverId,
      chequeNumber: req.query.chequeNumber,
      amountMin: req.query.amountMin,
      amountMax: req.query.amountMax,
      parentChequeId: req.query.parentChequeId,
      isRecoveryCheque: req.query.isRecoveryCheque,
      excludeBounced: req.query.excludeBounced,
      source: req.query.source,
      page: parseInt(req.query.page) || 1,
      limit: parseInt(req.query.limit) || 50,
      sortBy: req.query.sortBy || 'depositDate',
      sortOrder: req.query.sortOrder || 'desc'
    };

    const result = await chequeService.getAllCheques(filters);
    res.json(result);
  } catch (error) {
    console.error('Error fetching cheques:', error);
    res.status(500).json({ error: error.message });
  }
};

/**
 * Get single cheque by ID
 * GET /api/cheques/:id
 */
export const getChequeById = async (req, res) => {
  try {
    const cheque = await chequeService.getChequeById(req.params.id);
    res.json(cheque);
  } catch (error) {
    console.error('Error fetching cheque:', error);
    res.status(404).json({ error: error.message });
  }
};

/**
 * Create new cheque
 * POST /api/cheques
 */
export const createCheque = async (req, res) => {
  try {
    const cheque = await chequeService.createCheque(req.body);
    res.status(201).json(cheque);
  } catch (error) {
    console.error('Error creating cheque:', error);
    res.status(400).json({ error: error.message });
  }
};

/**
 * Update cheque status
 * PUT /api/cheques/:id/status
 */
export const updateChequeStatus = async (req, res) => {
  try {
    const { status, remarks, bounceFine } = req.body;
    const userId = req.user?._id; // From auth middleware
    
    const cheque = await chequeService.updateChequeStatus(
      req.params.id,
      status,
      userId,
      remarks,
      bounceFine !== undefined ? parseFloat(bounceFine) : undefined
    );
    
    // Extract credit warnings if any
    const creditWarnings = cheque._creditWarnings || [];
    const chequeData = { ...cheque };
    delete chequeData._creditWarnings;
    
    res.json({
      success: true,
      message: creditWarnings.length > 0
        ? `Cheque status updated to ${status} with ${creditWarnings.length} warning(s)`
        : `Cheque status updated to ${status}`,
      warnings: creditWarnings.length > 0 ? creditWarnings : undefined,
      cheque: chequeData
    });
  } catch (error) {
    console.error('Error updating cheque status:', error);
    res.status(400).json({ success: false, error: error.message });
  }
};

/**
 * Update cheque data
 * PUT /api/cheques/:id
 */
export const updateCheque = async (req, res) => {
  try {
    const cheque = await chequeService.updateCheque(req.params.id, req.body);
    res.json(cheque);
  } catch (error) {
    console.error('Error updating cheque:', error);
    res.status(400).json({ error: error.message });
  }
};

/**
 * Bulk update cheque status (for select all → mark cleared)
 * PUT /api/cheques/bulk-status
 */
export const bulkUpdateChequeStatus = async (req, res) => {
  try {
    const { chequeIds, status, remarks } = req.body;
    const userId = req.user?._id;
    
    console.log('🔵 Bulk update request received:');
    console.log('- Cheque IDs:', chequeIds);
    console.log('- Status:', status);
    console.log('- User ID:', userId);
    console.log('- Remarks:', remarks);
    
    if (!chequeIds || !Array.isArray(chequeIds) || chequeIds.length === 0) {
      console.log('❌ Invalid chequeIds');
      return res.status(400).json({ error: 'chequeIds array is required' });
    }

    if (!status) {
      console.log('❌ Status missing');
      return res.status(400).json({ error: 'status is required' });
    }

    const results = await chequeService.bulkUpdateChequeStatus(
      chequeIds,
      status,
      userId,
      remarks
    );
    
    console.log('✅ Bulk update completed:', results);
    res.json(results);
  } catch (error) {
    console.error('❌ Error bulk updating cheque status:', error);
    res.status(500).json({ error: error.message });
  }
};

/**
 * Delete cheque (admin only)
 * DELETE /api/cheques/:id
 */
export const deleteCheque = async (req, res) => {
  try {
    const result = await chequeService.deleteCheque(req.params.id);
    res.json(result);
  } catch (error) {
    console.error('Error deleting cheque:', error);
    res.status(400).json({ error: error.message });
  }
};

/**
 * Get cheque summary
 * GET /api/cheques/summary
 */
export const getChequeSummary = async (req, res) => {
  try {
    const { startDate, endDate } = req.query;
    const summary = await chequeService.getChequeSummary(startDate, endDate);
    res.json(summary);
  } catch (error) {
    console.error('Error fetching cheque summary:', error);
    res.status(500).json({ error: error.message });
  }
};

/**
 * Get bank-wise summary
 * GET /api/cheques/bank-summary
 */
export const getBankWiseSummary = async (req, res) => {
  try {
    const { startDate, endDate } = req.query;
    const summary = await chequeService.getBankWiseSummary(startDate, endDate);
    res.json(summary);
  } catch (error) {
    console.error('Error fetching bank-wise summary:', error);
    res.status(500).json({ error: error.message });
  }
};

/**
 * Get cheque statistics
 * GET /api/cheques/stats
 */
export const getChequeStats = async (req, res) => {
  try {
    const stats = await chequeService.getChequeStats();
    res.json(stats);
  } catch (error) {
    console.error('Error fetching cheque stats:', error);
    res.status(500).json({ error: error.message });
  }
};

/**
 * Import cheques from sales
 * POST /api/cheques/import-from-sales
 */
export const importChequesFromSales = async (req, res) => {
  try {
    const result = await chequeService.importChequesFromSales();
    res.json({ 
      message: 'Cheques imported successfully', 
      ...result 
    });
  } catch (error) {
    console.error('Error importing cheques:', error);
    res.status(500).json({ error: error.message });
  }
};

/**
 * Generate PDF report for cheques
 * GET /api/cheques/pdf
 */
export const generateChequePDF = async (req, res) => {
  try {
    const filters = {
      startDate: req.query.startDate,
      endDate: req.query.endDate,
      status: req.query.status,
      bankName: req.query.bankName,
      retailerId: req.query.retailerId,
      driverId: req.query.driverId,
      amountMin: req.query.amountMin,
      amountMax: req.query.amountMax
    };

    // Check if specific cheque IDs are provided (for selected cheques only)
    const chequeIds = req.query.chequeIds ? req.query.chequeIds.split(',') : null;
    
    let cheques;
    
    if (chequeIds && chequeIds.length > 0) {
      // Get only selected cheques by IDs
      const ChequeManagement = (await import('../models/ChequeManagement.js')).default;
      cheques = await ChequeManagement.find({ _id: { $in: chequeIds } })
        .populate('retailerId', 'name')
        .populate('driverId', 'name')
        .sort({ depositDate: -1 })
        .lean();
    } else {
      // Get all cheques matching filters (no pagination)
      const result = await chequeService.getAllCheques({
        ...filters,
        limit: 10000 // Get all
      });
      cheques = result.cheques;
    }

    // Calculate summary for selected cheques
    const summary = {
      totalCheques: cheques.length,
      totalAmount: cheques.reduce((sum, c) => sum + (c.amount || 0), 0),
      pending: {
        count: cheques.filter(c => c.status === 'Pending').length,
        amount: cheques.filter(c => c.status === 'Pending').reduce((sum, c) => sum + (c.amount || 0), 0)
      },
      deposited: {
        count: cheques.filter(c => c.status === 'Deposited').length,
        amount: cheques.filter(c => c.status === 'Deposited').reduce((sum, c) => sum + (c.amount || 0), 0)
      },
      cleared: {
        count: cheques.filter(c => c.status === 'Cleared').length,
        amount: cheques.filter(c => c.status === 'Cleared').reduce((sum, c) => sum + (c.amount || 0), 0)
      },
      bounced: {
        count: cheques.filter(c => c.status === 'Bounced').length,
        amount: cheques.filter(c => c.status === 'Bounced').reduce((sum, c) => sum + (c.amount || 0), 0)
      }
    };

    // Create PDF
    const doc = new PDFDocument({ margin: 50, size: 'A4' });
    
    // Set response headers
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader(
      'Content-Disposition',
      `attachment; filename=cheque-report-${Date.now()}.pdf`
    );

    // Handle PDF errors to prevent crashes
    doc.on('error', (err) => {
      console.error('PDF generation error:', err);
      if (!res.headersSent) {
        res.status(500).json({ error: 'PDF generation failed' });
      }
    });

    // Pipe PDF to response
    doc.pipe(res);

    // Header
    doc.fontSize(20).text('Cheque Management Report', { align: 'center' });
    doc.moveDown();
    doc.fontSize(10).text(`Generated on: ${new Date().toLocaleString()}`, { align: 'center' });
    doc.moveDown();

    // Filters applied
    doc.fontSize(12).text('Filters Applied:', { underline: true });
    doc.fontSize(10);
    if (filters.startDate) doc.text(`Start Date: ${new Date(filters.startDate).toLocaleDateString()}`);
    if (filters.endDate) doc.text(`End Date: ${new Date(filters.endDate).toLocaleDateString()}`);
    if (filters.status) doc.text(`Status: ${filters.status}`);
    if (filters.bankName) doc.text(`Bank: ${filters.bankName}`);
    doc.moveDown();

    // Summary section
    doc.fontSize(14).text('Summary', { underline: true });
    doc.fontSize(10);
    doc.text(`Total Cheques: ${summary.totalCheques}`);
    doc.text(`Total Amount: ₹${summary.totalAmount.toLocaleString()}`);
    doc.moveDown();
    doc.text(`Pending: ${summary.pending.count} (₹${summary.pending.amount.toLocaleString()})`);
    doc.text(`Deposited: ${summary.deposited.count} (₹${summary.deposited.amount.toLocaleString()})`);
    doc.text(`Cleared: ${summary.cleared.count} (₹${summary.cleared.amount.toLocaleString()})`);
    doc.text(`Bounced: ${summary.bounced.count} (₹${summary.bounced.amount.toLocaleString()})`);
    doc.moveDown(2);

    // Cheques table
    doc.fontSize(12).text('Cheque Details', { underline: true });
    doc.moveDown();

    // Table headers
    const tableTop = doc.y;
    const rowHeight = 20;
    const colWidths = {
      date: 70,
      cheque: 70,
      retailer: 120,
      bank: 90,
      amount: 70,
      status: 60
    };

    doc.fontSize(9).fillColor('#333');
    let x = 50;
    doc.text('Date', x, tableTop, { width: colWidths.date });
    x += colWidths.date;
    doc.text('Cheque #', x, tableTop, { width: colWidths.cheque });
    x += colWidths.cheque;
    doc.text('Retailer', x, tableTop, { width: colWidths.retailer });
    x += colWidths.retailer;
    doc.text('Bank', x, tableTop, { width: colWidths.bank });
    x += colWidths.bank;
    doc.text('Amount', x, tableTop, { width: colWidths.amount });
    x += colWidths.amount;
    doc.text('Status', x, tableTop, { width: colWidths.status });

    // Draw header line
    doc.moveTo(50, tableTop + 15)
       .lineTo(550, tableTop + 15)
       .stroke();

    // Table rows
    let y = tableTop + rowHeight;
    let pageNumber = 1;
    
    // Function to add footer to current page
    const addPageFooter = (currentPage, totalPages = '?') => {
      doc.fontSize(8)
         .fillColor('#666')
         .text(
           `Page ${currentPage} of ${totalPages}`,
           50,
           doc.page.height - 50,
           { align: 'center', width: doc.page.width - 100 }
         );
      doc.fillColor('#000'); // Reset to black
    };
    
    cheques.forEach((cheque, index) => {
      // Check if need new page
      if (y > 700) {
        addPageFooter(pageNumber, cheques.length > 0 ? Math.ceil(cheques.length / 35) + 1 : 1);
        doc.addPage();
        pageNumber++;
        y = 50;
      }

      doc.fontSize(8).fillColor('#000');
      x = 50;
      
      doc.text(
        new Date(cheque.depositDate).toLocaleDateString(),
        x,
        y,
        { width: colWidths.date }
      );
      x += colWidths.date;
      
      doc.text(cheque.chequeNumber, x, y, { width: colWidths.cheque });
      x += colWidths.cheque;
      
      doc.text(
        cheque.retailerId?.name || 'N/A',
        x,
        y,
        { width: colWidths.retailer }
      );
      x += colWidths.retailer;
      
      doc.text(cheque.bankName, x, y, { width: colWidths.bank });
      x += colWidths.bank;
      
      doc.text(
        `₹${cheque.amount.toLocaleString()}`,
        x,
        y,
        { width: colWidths.amount }
      );
      x += colWidths.amount;
      
      // Color code status
      const statusColors = {
        'Pending': '#f59e0b',
        'Deposited': '#3b82f6',
        'Cleared': '#10b981',
        'Bounced': '#ef4444',
        'Cancelled': '#6b7280'
      };
      doc.fillColor(statusColors[cheque.status] || '#000');
      doc.text(cheque.status, x, y, { width: colWidths.status });
      doc.fillColor('#000');

      y += rowHeight;
    });

    // Add footer to the last page
    addPageFooter(pageNumber, pageNumber);

    // Finalize PDF
    doc.end();
  } catch (error) {
    console.error('Error generating PDF:', error);
    
    // Only send error response if headers haven't been sent
    if (!res.headersSent) {
      res.status(500).json({ error: error.message });
    }
  }
};

/**
 * Search bounced cheques for recovery
 * GET /api/cheques/bounced-search
 */
export const searchBouncedCheques = async (req, res) => {
  try {
    const { search, limit = 50 } = req.query;
    
    const result = await chequeService.searchBouncedCheques(search, parseInt(limit));
    res.json(result);
  } catch (error) {
    console.error('Error searching bounced cheques:', error);
    res.status(500).json({ error: error.message });
  }
};

/**
 * Record bounce recovery for a cheque
 * POST /api/cheques/:id/recovery
 */
export const recordBounceRecovery = async (req, res) => {
  try {
    const { id } = req.params;
    const recoveryData = req.body;
    const userId = req.user?._id;
    
    const result = await chequeService.recordBounceRecovery(id, recoveryData, userId);
    res.json(result);
  } catch (error) {
    console.error('Error recording bounce recovery:', error);
    res.status(400).json({ error: error.message });
  }
};

/**
 * Debug endpoint to check bounced cheques in database
 * GET /api/cheques/debug-bounced
 */
export const debugBouncedCheques = async (req, res) => {
  try {
    const ChequeManagement = (await import('../models/ChequeManagement.js')).default;
    
    // Get all cheques grouped by status
    const statusCounts = await ChequeManagement.aggregate([
      { $group: { _id: '$status', count: { $sum: 1 } } }
    ]);
    
    // Get sample bounced cheques
    const bouncedCheques = await ChequeManagement.find({ status: 'Bounced' })
      .limit(10)
      .lean();
    
    res.json({
      statusCounts,
      bouncedCount: bouncedCheques.length,
      sampleBounced: bouncedCheques.map(c => ({
        _id: c._id,
        chequeNumber: c.chequeNumber,
        amount: c.amount,
        status: c.status,
        retailerName: c.retailerName,
        bankName: c.bankName,
        outstandingAmount: c.outstandingAmount,
        totalRecovered: c.totalRecovered
      }))
    });
  } catch (error) {
    console.error('Debug bounced error:', error);
    res.status(500).json({ error: error.message });
  }
};
