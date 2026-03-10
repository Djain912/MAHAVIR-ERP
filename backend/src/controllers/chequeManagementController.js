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
      sortBy: req.query.sortBy || 'createdAt',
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
      const ChequeManagement = (await import('../models/ChequeManagement.js')).default;
      cheques = await ChequeManagement.find({ _id: { $in: chequeIds } })
        .populate('retailerId', 'name')
        .populate('driverId', 'name')
        .sort({ depositDate: -1 })
        .lean();
    } else {
      const result = await chequeService.getAllCheques({ ...filters, limit: 10000 });
      cheques = result.cheques;
    }

    // Segregate ICICI vs other banks
    const iciciBankCheques = cheques.filter(c => (c.bankName || '').toUpperCase().includes('ICICI'));
    const otherCheques     = cheques.filter(c => !(c.bankName || '').toUpperCase().includes('ICICI'));
    const totalAmount      = cheques.reduce((sum, c) => sum + (c.amount || 0), 0);

    // Create PDF
    const doc = new PDFDocument({ margin: 50, size: 'A4' });
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `attachment; filename=cheque-report-${Date.now()}.pdf`);

    doc.on('error', (err) => {
      console.error('PDF generation error:', err);
      if (!res.headersSent) res.status(500).json({ error: 'PDF generation failed' });
    });
    doc.pipe(res);

    // NOTE: PDFKit's built-in Helvetica font does not support the Rs. (rupee) Unicode symbol (U+20B9).
    // We use "Rs." as the currency prefix throughout the PDF to avoid rendering as "1".
    const fmtAmt = (n) => `Rs.${(n || 0).toLocaleString('en-IN')}`;

    // ── Title at the very top ───────────────────────────────────────────────
    doc.fontSize(18).font('Helvetica-Bold').fillColor('#000')
       .text('Cheque Management Report', 50, 40, { align: 'center', width: doc.page.width - 100 });

    // ── Header info block (plain, no box) ──────────────────────────────────
    const downloadDate = new Date().toLocaleDateString('en-IN', { day: '2-digit', month: '2-digit', year: 'numeric' });
    const hLabelX = 60, hValueX = 175, hLineGap = 18;
    let hY = 72;

    doc.fontSize(10).font('Helvetica-Bold').fillColor('#000').text('DATE :-',           hLabelX, hY, { continued: false });
    doc.fontSize(10).font('Helvetica').text(downloadDate, hValueX, hY);
    hY += hLineGap;
    doc.fontSize(10).font('Helvetica-Bold').text('Bank Name :',         hLabelX, hY);
    doc.fontSize(10).font('Helvetica').text('ICICI BANK',               hValueX, hY);
    hY += hLineGap;
    doc.fontSize(10).font('Helvetica-Bold').text('Branch :',            hLabelX, hY);
    doc.fontSize(10).font('Helvetica').text('Fort',                     hValueX, hY);
    hY += hLineGap;
    doc.fontSize(10).font('Helvetica-Bold').text('Bank Account No :',   hLabelX, hY);
    doc.fontSize(10).font('Helvetica').text('037605004433',             hValueX, hY);

    // Thin separator line under header info
    const afterHeaderY = hY + 22;
    doc.moveTo(50, afterHeaderY).lineTo(doc.page.width - 50, afterHeaderY).lineWidth(0.5).stroke('#AAAAAA');
    doc.y = afterHeaderY + 8;

    // ── Column definitions: Sr.No | Date | Cheque # | Bank | Amount  (Status removed) ──
    const cols = { srNo: 35, date: 85, cheque: 90, bank: 185, amount: 100 };
    const tableRight = 50 + cols.srNo + cols.date + cols.cheque + cols.bank + cols.amount; // 545

    const drawTableHeader = (y) => {
      doc.fontSize(9).font('Helvetica-Bold').fillColor('#333');
      let x = 50;
      doc.text('Sr.No',    x, y, { width: cols.srNo });   x += cols.srNo;
      doc.text('Date',     x, y, { width: cols.date });   x += cols.date;
      doc.text('Cheque #', x, y, { width: cols.cheque }); x += cols.cheque;
      doc.text('Bank',     x, y, { width: cols.bank });   x += cols.bank;
      doc.text('Amount',   x, y, { width: cols.amount });
      doc.moveTo(50, y + 15).lineTo(tableRight, y + 15).stroke('#333');
      doc.font('Helvetica');
    };

    // Renders a group of cheques with its own heading, table, and bold sub-total
    const renderSection = (sectionCheques, sectionTitle) => {
      if (sectionCheques.length === 0) return;

      if (doc.y > 680) doc.addPage();

      doc.fontSize(12).font('Helvetica-Bold').fillColor('#000').text(sectionTitle, { underline: true });
      doc.font('Helvetica').moveDown(0.5);

      const rowHeight = 20;
      let y = doc.y;
      drawTableHeader(y);
      y += rowHeight;

      sectionCheques.forEach((cheque, idx) => {
        if (y > 720) {
          doc.addPage();
          y = 50;
          drawTableHeader(y);
          y += rowHeight;
        }

        doc.fontSize(8).fillColor('#000');
        let x = 50;
        doc.text(String(idx + 1), x, y, { width: cols.srNo }); x += cols.srNo;
        doc.text(
          cheque.depositDate ? new Date(cheque.depositDate).toLocaleDateString('en-IN') : '-',
          x, y, { width: cols.date }
        ); x += cols.date;
        doc.text(cheque.chequeNumber || '-', x, y, { width: cols.cheque }); x += cols.cheque;
        doc.text(cheque.bankName || '-',     x, y, { width: cols.bank });   x += cols.bank;
        doc.text(fmtAmt(cheque.amount),      x, y, { width: cols.amount });
        y += rowHeight;
      });

      // Bottom border under last row
      doc.moveTo(50, y).lineTo(tableRight, y).stroke('#333');

      // ── Sub-total immediately below table — Big & Bold ──
      const secTotal = sectionCheques.reduce((sum, c) => sum + (c.amount || 0), 0);
      doc.fontSize(13).font('Helvetica-Bold').fillColor('#000')
         .text(
           `Total Cheques : ${sectionCheques.length}        Total Amount : ${fmtAmt(secTotal)}`,
           50, y + 8
         );
      doc.moveDown(2);
    };

    const hasBothGroups = iciciBankCheques.length > 0 && otherCheques.length > 0;

    if (hasBothGroups) {
      renderSection(otherCheques, 'Cheque Details (Other Banks)');

      // ── Divider between Other Banks and ICICI ───────────────────────────
      if (doc.y > 700) doc.addPage();
      const divY = doc.y + 4;
      doc.moveTo(50, divY).lineTo(doc.page.width - 50, divY).lineWidth(2).stroke('#000000');
      doc.moveTo(50, divY + 4).lineTo(doc.page.width - 50, divY + 4).lineWidth(0.5).stroke('#555555');
      doc.y = divY + 16;
      // ──────────────────────────────────────────────────────────────────────

      renderSection(iciciBankCheques, 'ICICI Bank Cheques');
      // Grand total when both groups are present
      if (doc.y > 730) doc.addPage();
      doc.fontSize(14).font('Helvetica-Bold').fillColor('#000')
         .text(
           `Grand Total — Cheques : ${cheques.length}        Total Amount : ${fmtAmt(totalAmount)}`,
           50, doc.y,
           { align: 'center', width: doc.page.width - 100 }
         );
    } else {
      // Single group — no segregation needed
      renderSection(cheques, 'Cheque Details');
    }

    doc.end();
  } catch (error) {
    console.error('Error generating PDF:', error);
    if (!res.headersSent) res.status(500).json({ error: error.message });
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
