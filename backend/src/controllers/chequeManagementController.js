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
      customerName: req.query.customerName,
      driverId: req.query.driverId,
      chequeNumber: req.query.chequeNumber,
      amount: req.query.amount,
      amountMin: req.query.amountMin,
      amountMax: req.query.amountMax,
      statusDateFrom: req.query.statusDateFrom,
      statusDateTo: req.query.statusDateTo,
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
    const { status, remarks, bounceFine, statusDate } = req.body;
    const userId = req.user?._id; // From auth middleware
    
    const cheque = await chequeService.updateChequeStatus(
      req.params.id,
      status,
      userId,
      remarks,
      bounceFine !== undefined ? parseFloat(bounceFine) : undefined,
      statusDate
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
    const { chequeIds, status, remarks, statusDate } = req.body;
    const userId = req.user?._id;
    
    console.log('🔵 Bulk update request received:');
    console.log('- Cheque IDs:', chequeIds);
    console.log('- Status:', status);
    console.log('- User ID:', userId);
    console.log('- Remarks:', remarks);
    console.log('- Status Date:', statusDate);
    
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
      remarks,
      statusDate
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
      customerName: req.query.customerName,
      driverId: req.query.driverId,
      amount: req.query.amount,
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
    const doc = new PDFDocument({ margin: 50, size: 'A4', bufferPages: true });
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
    const pageW    = doc.page.width;   // 595
    const margin   = 50;
    const contentW = pageW - margin * 2; // 495

    // ══════════════════════════════════════════════════════════════════
    // HEADER — thick border box with company name (B&W)
    // ══════════════════════════════════════════════════════════════════
    const bannerH = 68;
    // Outer border box
    doc.rect(margin, 20, contentW, bannerH).lineWidth(2).stroke('#000000');
    // Horizontal divider inside box
    doc.moveTo(margin, 20 + 38).lineTo(margin + contentW, 20 + 38).lineWidth(0.5).stroke('#000000');

    // Company name (top half of box)
    doc.fontSize(20).font('Helvetica-Bold').fillColor('#000000')
       .text('MAHAVIR ENTERPRISES', margin, 28, { align: 'center', width: contentW });

    // Sub-title (bottom half of box)
    doc.fontSize(10).font('Helvetica').fillColor('#000000')
       .text('Cheque Management Report', margin, 48, { align: 'center', width: contentW });

    // ══════════════════════════════════════════════════════════════════
    // INFO BLOCK — date on left, bank details on right (below header box)
    // ══════════════════════════════════════════════════════════════════
    const downloadDate = new Date().toLocaleDateString('en-IN', { day: '2-digit', month: '2-digit', year: 'numeric' });
    const infoTop = 20 + bannerH + 12;

    // Left: print date — boxed
    doc.rect(margin, infoTop, 120, 36).lineWidth(0.5).stroke('#000000');
    doc.fontSize(7).font('Helvetica-Bold').fillColor('#555555')
       .text('PRINT DATE', margin + 6, infoTop + 5, { lineBreak: false });
    doc.fontSize(11).font('Helvetica-Bold').fillColor('#000000')
       .text(downloadDate, margin + 6, infoTop + 17, { lineBreak: false });

    // Right: bank details — boxed
    const rightColW = 260;
    const rightColX = pageW - margin - rightColW;
    doc.rect(rightColX, infoTop, rightColW, 36).lineWidth(0.5).stroke('#000000');
    doc.fontSize(7).font('Helvetica-Bold').fillColor('#555555')
       .text('BANK DETAILS', rightColX + 6, infoTop + 5, { lineBreak: false });
    doc.fontSize(9).font('Helvetica-Bold').fillColor('#000000')
       .text('ICICI BANK  |  Fort Branch', rightColX + 6, infoTop + 17, { lineBreak: false });
    doc.fontSize(8).font('Helvetica').fillColor('#000000')
       .text('A/c: 037605004433', rightColX + 6, infoTop + 28, { lineBreak: false });

    // Thin rule under info block
    const dividerY = infoTop + 44;
    doc.moveTo(margin, dividerY).lineTo(pageW - margin, dividerY).lineWidth(0.5).stroke('#000000');

    doc.y = dividerY + 10;

    // ══════════════════════════════════════════════════════════════════
    // TABLE HELPERS (B&W — header row is black fill, white text)
    // ══════════════════════════════════════════════════════════════════
    const cols = { srNo: 30, date: 80, cheque: 95, bank: 185, amount: 105 };
    const tableRight = margin + cols.srNo + cols.date + cols.cheque + cols.bank + cols.amount;

    const drawTableHeader = (y) => {
      doc.rect(margin, y, tableRight - margin, 18).fill('#000000');
      doc.fontSize(8).font('Helvetica-Bold').fillColor('#FFFFFF');
      let x = margin;
      doc.text('SR',       x, y + 5, { width: cols.srNo });                           x += cols.srNo;
      doc.text('DATE',     x, y + 5, { width: cols.date });                           x += cols.date;
      doc.text('CHEQUE #', x, y + 5, { width: cols.cheque });                         x += cols.cheque;
      doc.text('BANK',     x, y + 5, { width: cols.bank });                           x += cols.bank;
      doc.text('AMOUNT',   x, y + 5, { width: cols.amount, align: 'right' });
      doc.font('Helvetica').fillColor('#000000');
      return y + 18;
    };

    // Renders a group of cheques with heading, table, sub-total
    const renderSection = (sectionCheques, sectionTitle) => {
      if (sectionCheques.length === 0) return;
      if (doc.y > 680) doc.addPage();

      // Section heading — bordered box, no fill
      doc.rect(margin, doc.y, contentW, 20).lineWidth(1).stroke('#000000');
      doc.fontSize(10).font('Helvetica-Bold').fillColor('#000000')
         .text(sectionTitle, margin + 8, doc.y + 5, { width: contentW - 16 });
      doc.y += 24;

      const rowH = 18;
      let y = doc.y;
      y = drawTableHeader(y);

      sectionCheques.forEach((cheque, idx) => {
        if (y > 720) {
          doc.addPage();
          y = 50;
          y = drawTableHeader(y);
        }

        // Alternating rows: light grey fill for even rows (no colour)
        if (idx % 2 === 0) {
          doc.rect(margin, y, tableRight - margin, rowH).fill('#F2F2F2').stroke('#CCCCCC');
        } else {
          doc.rect(margin, y, tableRight - margin, rowH).fill('#FFFFFF').stroke('#CCCCCC');
        }

        doc.fontSize(8).font('Helvetica').fillColor('#000000');
        let x = margin;
        doc.text(String(idx + 1),                                                                    x, y + 5, { width: cols.srNo });                x += cols.srNo;
        doc.text(cheque.depositDate ? new Date(cheque.depositDate).toLocaleDateString('en-IN') : '-', x, y + 5, { width: cols.date });                x += cols.date;
        doc.text(cheque.chequeNumber || '-',                                                          x, y + 5, { width: cols.cheque });              x += cols.cheque;
        doc.text(cheque.bankName || '-',                                                              x, y + 5, { width: cols.bank });                x += cols.bank;
        doc.font('Helvetica-Bold')
           .text(fmtAmt(cheque.amount), x, y + 5, { width: cols.amount, align: 'right' });
        y += rowH;
      });

      // Bottom border
      doc.moveTo(margin, y).lineTo(tableRight, y).lineWidth(1).stroke('#000000');

      // Sub-total — bordered box, no fill
      const secTotal = sectionCheques.reduce((sum, c) => sum + (c.amount || 0), 0);
      doc.rect(margin, y + 6, contentW, 22).lineWidth(1).stroke('#000000');
      doc.fontSize(10).font('Helvetica-Bold').fillColor('#000000')
         .text(
           `Total Cheques: ${sectionCheques.length}          Total Amount: ${fmtAmt(secTotal)}`,
           margin + 8, y + 12,
           { width: contentW - 16, align: 'right' }
         );
      doc.y = y + 34;
      doc.moveDown(1);
    };

    const hasBothGroups = iciciBankCheques.length > 0 && otherCheques.length > 0;

    if (hasBothGroups) {
      renderSection(otherCheques, 'Cheque Details — Other Banks');

      // Section divider — double line
      if (doc.y > 700) doc.addPage();
      const sepY = doc.y + 4;
      doc.moveTo(margin, sepY).lineTo(pageW - margin, sepY).lineWidth(2).stroke('#000000');
      doc.moveTo(margin, sepY + 4).lineTo(pageW - margin, sepY + 4).lineWidth(0.5).stroke('#000000');
      doc.y = sepY + 14;

      renderSection(iciciBankCheques, 'ICICI Bank Cheques');

      // Grand total — thick-bordered box
      if (doc.y > 730) doc.addPage();
      doc.rect(margin, doc.y, contentW, 26).lineWidth(2).stroke('#000000');
      doc.fontSize(12).font('Helvetica-Bold').fillColor('#000000')
         .text(
           `GRAND TOTAL  —  ${cheques.length} Cheques  |  ${fmtAmt(totalAmount)}`,
           margin + 8, doc.y + 7,
           { width: contentW - 16, align: 'center' }
         );
      doc.y += 34;
    } else {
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
