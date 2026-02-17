/**
 * Counter Sale Order Controller
 * Handles customer login, order creation, approval, and payment
 */

import CounterSaleCustomer from '../models/CounterSaleCustomer.js';
import CounterSaleOrder from '../models/CounterSaleOrder.js';
import Product from '../models/Product.js';
import CashManagement from '../models/CashManagement.js';
import ChequeManagement from '../models/ChequeManagement.js';
import CreditManagement from '../models/CreditManagement.js';
import Retailer from '../models/Retailer.js';
import Wholesaler from '../models/Wholesaler.js';
import Driver from '../models/Driver.js';
import * as creditService from '../services/creditManagementService.js';
import { createLedgerEntry } from '../services/creditLedgerService.js';
import { recordCounterSaleCashPayment } from '../services/cashCollectionService.js';
import { subtractBoxesPieces, extractPackSize, boxesPiecesToTotalPieces, totalPiecesToBoxesPieces } from '../services/stockService.js';
import jwt from 'jsonwebtoken';
import PDFDocument from 'pdfkit';
import fs from 'fs';
import path from 'path';

// Ensure bills directory exists
const billsDir = path.join(process.cwd(), 'uploads', 'counter-sale-bills');
if (!fs.existsSync(billsDir)) {
  fs.mkdirSync(billsDir, { recursive: true });
}

/**
 * Generate Compact PDF Bill for Counter Sale Order
 * Bill fits within ~50% of A4 page for small orders (< 8 items)
 * Expands for larger orders automatically
 */
const generateCounterSaleBillPDF = async (order, customer) => {
  return new Promise((resolve, reject) => {
    try {
      // Validate input
      if (!order) {
        return reject(new Error('Order data is required'));
      }
      if (!order.orderNumber) {
        return reject(new Error('Order number is missing'));
      }
      if (!order.items || !Array.isArray(order.items) || order.items.length === 0) {
        return reject(new Error('Order must have at least one item'));
      }
      if (!customer) {
        return reject(new Error('Customer data is required'));
      }

      const itemCount = order.items.length;
      const isCompact = itemCount <= 8; // Compact mode for 8 or fewer items
      
      // Calculate page height based on items (compact for small bills)
      // Minimum ~420pt (about 50% of A4 841pt), max full A4
      const baseHeight = 280; // Header + footer space
      const itemHeight = 16; // Height per item row
      const calculatedHeight = baseHeight + (itemCount * itemHeight) + 80; // +80 for summary
      const pageHeight = isCompact ? Math.min(Math.max(calculatedHeight, 420), 600) : 841;
      
      const doc = new PDFDocument({ 
        margin: 30, 
        size: [595, pageHeight], // A4 width, dynamic height
        info: {
          Title: `Counter Sale Bill - ${order.orderNumber}`,
          Author: 'Mahavir Enterprise',
          Subject: 'Counter Sale Invoice'
        }
      });
      
      const fileName = `CSO-BILL-${order.orderNumber}-${Date.now()}.pdf`;
      const filePath = path.join(billsDir, fileName);
      const writeStream = fs.createWriteStream(filePath);

      doc.pipe(writeStream);

      let y = 25;
      const leftMargin = 30;
      const rightEdge = 565;
      const contentWidth = rightEdge - leftMargin;

      // ============ HEADER SECTION ============
      // Company Name Box
      doc.rect(leftMargin, y, contentWidth, 45).stroke('#000');
      doc.fontSize(16).font('Helvetica-Bold').fillColor('#000').text('MAHAVIR ENTERPRISE', leftMargin, y + 8, { align: 'center', width: contentWidth });
      doc.fontSize(9).font('Helvetica').text('Coca-Cola Authorized Distributor | Contact: 0504233283', leftMargin, y + 28, { align: 'center', width: contentWidth });
      y += 50;

      // Invoice Title Bar
      doc.rect(leftMargin, y, contentWidth, 20).fill('#1e293b');
      doc.fontSize(11).font('Helvetica-Bold').fillColor('#fff').text('COUNTER SALE INVOICE', leftMargin, y + 5, { align: 'center', width: contentWidth });
      y += 25;

      // Invoice Details Row
      doc.fontSize(8).font('Helvetica-Bold').fillColor('#000');
      const col1 = leftMargin, col2 = leftMargin + 130, col3 = leftMargin + 280, col4 = leftMargin + 400;
      
      doc.text('Invoice No:', col1, y);
      doc.text('Date:', col2, y);
      doc.text('Time:', col3, y);
      doc.text('Status:', col4, y);
      
      doc.font('Helvetica').fontSize(8);
      doc.text(order.orderNumber, col1, y + 10);
      doc.text(new Date(order.approvedAt || order.createdAt).toLocaleDateString('en-IN'), col2, y + 10);
      doc.text(new Date(order.approvedAt || order.createdAt).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' }), col3, y + 10);
      
      // Status badge
      const status = order.paymentStatus || 'Unpaid';
      const statusColor = status === 'Paid' ? '#059669' : status === 'Partial' ? '#d97706' : '#dc2626';
      doc.fontSize(8).font('Helvetica-Bold').fillColor(statusColor).text(status.toUpperCase(), col4, y + 10);
      
      y += 25;

      // Customer Details Box
      doc.rect(leftMargin, y, contentWidth, 35).fill('#f8fafc').stroke('#e2e8f0');
      doc.fontSize(8).font('Helvetica-Bold').fillColor('#1e293b').text('BILL TO:', leftMargin + 5, y + 5);
      doc.font('Helvetica').fontSize(8).fillColor('#374151');
      doc.text(`${customer.name || order.customerName || 'Walk-in Customer'}`, leftMargin + 50, y + 5);
      doc.text(`Phone: ${customer.phone || order.customerPhone || 'N/A'}`, leftMargin + 5, y + 18);
      doc.text(`Type: ${customer.customerType || order.customerType || 'Customer'}`, leftMargin + 150, y + 18);
      if (customer.address) {
        doc.text(`Address: ${customer.address.substring(0, 50)}`, leftMargin + 280, y + 18);
      }
      y += 40;

      // ============ ITEMS TABLE ============
      // Table Header
      const tableCol = {
        sno: leftMargin,
        code: leftMargin + 25,
        name: leftMargin + 85,
        qty: leftMargin + 280,
        price: leftMargin + 330,
        amount: leftMargin + 410
      };

      doc.rect(leftMargin, y, contentWidth, 16).fill('#1e293b');
      doc.fontSize(7).font('Helvetica-Bold').fillColor('#fff');
      doc.text('#', tableCol.sno + 3, y + 4);
      doc.text('Code', tableCol.code, y + 4);
      doc.text('Product Name', tableCol.name, y + 4);
      doc.text('Qty', tableCol.qty, y + 4);
      doc.text('Price', tableCol.price, y + 4);
      doc.text('Amount', tableCol.amount, y + 4);
      y += 16;

      // Table Rows
      let totalQty = 0;
      doc.font('Helvetica').fontSize(7).fillColor('#374151');
      
      order.items.forEach((item, index) => {
        const qty = item.quantity || 0;
        const price = item.pricePerUnit || 0;
        const amount = qty * price;
        totalQty += qty;

        // Alternate row background
        if (index % 2 === 0) {
          doc.rect(leftMargin, y, contentWidth, 14).fill('#f9fafb');
        }

        doc.fillColor('#374151');
        doc.text((index + 1).toString(), tableCol.sno + 3, y + 3);
        doc.text((item.productCode || '-').substring(0, 12), tableCol.code, y + 3);
        doc.text((item.productName || '-').substring(0, 35), tableCol.name, y + 3);
        doc.text(qty.toString(), tableCol.qty, y + 3);
        doc.text(`₹${price.toFixed(0)}`, tableCol.price, y + 3);
        doc.font('Helvetica-Bold').text(`₹${amount.toFixed(0)}`, tableCol.amount, y + 3);
        doc.font('Helvetica');

        y += 14;
      });

      // Table bottom border
      doc.moveTo(leftMargin, y).lineTo(rightEdge, y).stroke('#e2e8f0');
      y += 5;

      // ============ SUMMARY SECTION ============
      // Items & Quantity Summary
      doc.fontSize(8).font('Helvetica').fillColor('#6b7280');
      doc.text(`Total Items: ${order.items.length}`, leftMargin, y);
      doc.text(`Total Qty: ${totalQty}`, leftMargin + 100, y);
      y += 15;

      // Grand Total Box
      doc.rect(leftMargin + 300, y, 235, 28).fill('#1e293b');
      doc.fontSize(12).font('Helvetica-Bold').fillColor('#fff');
      doc.text('GRAND TOTAL:', leftMargin + 310, y + 8);
      doc.fontSize(14).text(`₹${(order.totalAmount || 0).toLocaleString('en-IN')}`, leftMargin + 430, y + 7);
      y += 35;

      // Payment Status Section
      if (order.paymentStatus === 'Paid') {
        doc.rect(leftMargin, y, 100, 18).fill('#dcfce7').stroke('#22c55e');
        doc.fontSize(9).font('Helvetica-Bold').fillColor('#166534').text('✓ PAID', leftMargin + 30, y + 4);
      } else if (order.paymentStatus === 'Partial') {
        const paidAmount = (order.paymentDetails || []).reduce((sum, p) => sum + (p.amount || 0), 0);
        const balance = order.totalAmount - paidAmount;
        doc.fontSize(8).font('Helvetica').fillColor('#d97706');
        doc.text(`Paid: ₹${paidAmount.toLocaleString('en-IN')} | Balance Due: ₹${balance.toLocaleString('en-IN')}`, leftMargin, y + 2);
      } else {
        doc.rect(leftMargin, y, 120, 18).fill('#fef2f2').stroke('#ef4444');
        doc.fontSize(9).font('Helvetica-Bold').fillColor('#dc2626').text('CREDIT - UNPAID', leftMargin + 15, y + 4);
      }
      y += 25;

      // ============ FOOTER SECTION ============
      doc.moveTo(leftMargin, y).lineTo(rightEdge, y).stroke('#e2e8f0');
      y += 8;
      
      doc.fontSize(7).font('Helvetica').fillColor('#6b7280');
      doc.text('Thank you for your business!', leftMargin, y, { align: 'center', width: contentWidth });
      doc.text('MAHAVIR ENTERPRISE - Your Trusted Coca-Cola Distributor', leftMargin, y + 10, { align: 'center', width: contentWidth });
      doc.fontSize(6).text(`Generated: ${new Date().toLocaleString('en-IN')}`, leftMargin, y + 22, { align: 'center', width: contentWidth });

      doc.end();

      writeStream.on('finish', () => {
        resolve({
          fileName,
          filePath,
          relativePath: `/uploads/counter-sale-bills/${fileName}`
        });
      });

      writeStream.on('error', (err) => {
        reject(new Error(`Failed to write PDF file: ${err.message}`));
      });
    } catch (error) {
      reject(new Error(`PDF generation error: ${error.message || error}`));
    }
  });
};

/**
 * Check if Phone Number Exists
 * POST /api/counter-sale/check-phone
 */
export const checkPhone = async (req, res) => {
  try {
    const { phone } = req.body;

    // Validate input
    if (!phone) {
      return res.status(400).json({
        success: false,
        message: 'Phone number is required'
      });
    }

    // Validate phone format (Indian format)
    const phoneRegex = /^[6-9]\d{9}$/;
    if (!phoneRegex.test(phone)) {
      return res.status(400).json({
        success: false,
        message: 'Invalid phone number format. Please enter a valid 10-digit number.'
      });
    }

    // Check in Retailer table first
    let retailer = await Retailer.findOne({ phone: phone });
    if (retailer) {
      // Check if already in CounterSaleCustomer
      let counterSaleCustomer = await CounterSaleCustomer.findOne({ phone });
      
      if (!counterSaleCustomer) {
        // Create CounterSaleCustomer from Retailer data
        counterSaleCustomer = await CounterSaleCustomer.create({
          name: retailer.name,
          phone: phone,
          customerType: 'Retailer',
          originalCustomerId: retailer._id,
          originalCustomerType: 'Retailer'
        });
      }

      return res.json({
        success: true,
        exists: true,
        customer: counterSaleCustomer
      });
    }

    // Check in Wholesaler table
    let wholesaler = await Wholesaler.findOne({ phone: phone });
    if (wholesaler) {
      // Check if already in CounterSaleCustomer
      let counterSaleCustomer = await CounterSaleCustomer.findOne({ phone });
      
      if (!counterSaleCustomer) {
        // Create CounterSaleCustomer from Wholesaler data
        counterSaleCustomer = await CounterSaleCustomer.create({
          name: wholesaler.name,
          phone: phone,
          customerType: 'Wholesaler',
          originalCustomerId: wholesaler._id,
          originalCustomerType: 'Wholesaler'
        });
      }

      return res.json({
        success: true,
        exists: true,
        customer: counterSaleCustomer
      });
    }

    // Check in CounterSaleCustomer table
    const customer = await CounterSaleCustomer.findOne({ phone });
    if (customer) {
      return res.json({
        success: true,
        exists: true,
        customer
      });
    }

    // New user - not found in any table
    return res.json({
      success: true,
      exists: false
    });
  } catch (error) {
    console.error('Check phone error:', error);
    res.status(500).json({
      success: false,
      message: error.message
    });
  }
};

/**
 * Register New Customer
 * POST /api/counter-sale/register
 * Also creates entry in Retailer/Wholesaler table for collection bifurcation
 */
export const registerCustomer = async (req, res) => {
  try {
    const { name, phone, customerType } = req.body;

    // Validate input
    if (!name || !phone || !customerType) {
      return res.status(400).json({
        success: false,
        message: 'Name, phone, and customer type are required'
      });
    }

    // Validate phone format
    const phoneRegex = /^[6-9]\d{9}$/;
    if (!phoneRegex.test(phone)) {
      return res.status(400).json({
        success: false,
        message: 'Invalid phone number format'
      });
    }

    // Check if customer already exists in CounterSaleCustomer
    const existingCustomer = await CounterSaleCustomer.findOne({ phone });
    if (existingCustomer) {
      return res.status(400).json({
        success: false,
        message: 'Phone number already registered'
      });
    }

    // Check if phone exists in Retailer or Wholesaler tables
    const existingRetailer = await Retailer.findOne({ phone });
    const existingWholesaler = await Wholesaler.findOne({ phone });
    
    let originalCustomerId = null;
    let originalCustomerType = null;

    // Create entry in Retailer/Wholesaler table if not exists
    // This allows counter sale customers to appear in collection details dropdowns
    if (customerType === 'Retailer') {
      if (existingRetailer) {
        // Phone already exists in Retailer table, use that
        originalCustomerId = existingRetailer._id;
        originalCustomerType = 'Retailer';
      } else {
        // Create new Retailer entry for this counter sale customer
        const newRetailer = await Retailer.create({
          name,
          phone,
          route: 'Counter Sale',  // Default route for counter sale customers
          address: '',
          isCounterCustomer: true,
          active: true
        });
        originalCustomerId = newRetailer._id;
        originalCustomerType = 'Retailer';
        console.log(`✅ Created Retailer entry for counter sale customer: ${name} (${phone})`);
      }
    } else if (customerType === 'Wholesaler') {
      if (existingWholesaler) {
        // Phone already exists in Wholesaler table, use that
        originalCustomerId = existingWholesaler._id;
        originalCustomerType = 'Wholesaler';
      } else {
        // Create new Wholesaler entry for this counter sale customer
        const newWholesaler = await Wholesaler.create({
          name,
          businessName: name,  // Use same name for business name
          phone,
          address: 'Counter Sale Customer',  // Default address for counter sale customers
          isCounterCustomer: true,
          active: true
        });
        originalCustomerId = newWholesaler._id;
        originalCustomerType = 'Wholesaler';
        console.log(`✅ Created Wholesaler entry for counter sale customer: ${name} (${phone})`);
      }
    }

    // Create CounterSaleCustomer with reference to Retailer/Wholesaler
    const customer = await CounterSaleCustomer.create({
      name,
      phone,
      customerType,
      originalCustomerId,
      originalCustomerType
    });

    // Update Retailer/Wholesaler with counterSaleCustomerId reference
    if (originalCustomerId && originalCustomerType === 'Retailer') {
      await Retailer.findByIdAndUpdate(originalCustomerId, { counterSaleCustomerId: customer._id });
    } else if (originalCustomerId && originalCustomerType === 'Wholesaler') {
      await Wholesaler.findByIdAndUpdate(originalCustomerId, { counterSaleCustomerId: customer._id });
    }

    res.status(201).json({
      success: true,
      customer,
      message: `Customer registered successfully as ${customerType}`
    });
  } catch (error) {
    console.error('Customer registration error:', error);
    res.status(500).json({
      success: false,
      message: error.message
    });
  }
};

/**
 * Customer Login/Registration (OLD - DEPRECATED)
 * POST /api/counter-sale/login
 * Also creates entry in Retailer/Wholesaler table for collection bifurcation
 */
export const customerLogin = async (req, res) => {
  try {
    const { name, phone, customerType } = req.body;

    // Validate input
    if (!name || !phone || !customerType) {
      return res.status(400).json({
        success: false,
        message: 'Name, phone, and customer type are required'
      });
    }

    // Find or create customer
    let customer = await CounterSaleCustomer.findOne({ phone });

    if (customer) {
      // Update existing customer info
      customer.name = name;
      customer.customerType = customerType;
      await customer.save();
    } else {
      // New customer - also create in Retailer/Wholesaler table
      let originalCustomerId = null;
      let originalCustomerType = null;

      // Check if phone exists in Retailer or Wholesaler tables
      const existingRetailer = await Retailer.findOne({ phone });
      const existingWholesaler = await Wholesaler.findOne({ phone });

      if (customerType === 'Retailer') {
        if (existingRetailer) {
          originalCustomerId = existingRetailer._id;
          originalCustomerType = 'Retailer';
        } else {
          const newRetailer = await Retailer.create({
            name,
            phone,
            route: 'Counter Sale',
            address: '',
            isCounterCustomer: true,
            active: true
          });
          originalCustomerId = newRetailer._id;
          originalCustomerType = 'Retailer';
          console.log(`✅ [customerLogin] Created Retailer for counter sale: ${name} (${phone})`);
        }
      } else if (customerType === 'Wholesaler') {
        if (existingWholesaler) {
          originalCustomerId = existingWholesaler._id;
          originalCustomerType = 'Wholesaler';
        } else {
          const newWholesaler = await Wholesaler.create({
            name,
            businessName: name,  // Use same name for business name
            phone,
            address: 'Counter Sale Customer',
            isCounterCustomer: true,
            active: true
          });
          originalCustomerId = newWholesaler._id;
          originalCustomerType = 'Wholesaler';
          console.log(`✅ [customerLogin] Created Wholesaler for counter sale: ${name} (${phone})`);
        }
      }

      // Create CounterSaleCustomer with reference
      customer = await CounterSaleCustomer.create({
        name,
        phone,
        customerType,
        originalCustomerId,
        originalCustomerType
      });

      // Update Retailer/Wholesaler with counterSaleCustomerId reference
      if (originalCustomerId && originalCustomerType === 'Retailer') {
        await Retailer.findByIdAndUpdate(originalCustomerId, { counterSaleCustomerId: customer._id });
      } else if (originalCustomerId && originalCustomerType === 'Wholesaler') {
        await Wholesaler.findByIdAndUpdate(originalCustomerId, { counterSaleCustomerId: customer._id });
      }
    }

    res.json({
      success: true,
      customer
    });
  } catch (error) {
    console.error('Customer login error:', error);
    res.status(500).json({
      success: false,
      message: error.message
    });
  }
};

/**
 * Get Available Products with Stock
 * GET /api/counter-sale/products
 */
export const getAvailableProducts = async (req, res) => {
  try {
    console.log('[counterSaleOrder] === FETCHING PRODUCTS ===');
    
    // Get ALL products count to debug (lean for fast count-like operation)
    const totalCount = await Product.countDocuments({});
    console.log(`[counterSaleOrder] Total products in DB: ${totalCount}`);
    
    // Get products with only required fields and lean() for faster response
    const products = await Product.find({})
      .select('code name brandFullName brandName category mrp quantity availableQuantity active')
      .lean();  // OPTIMIZATION: Use lean() for faster read-only query
    
    console.log(`[counterSaleOrder] Products after query: ${products.length}`);

    if (products.length > 0) {
      console.log('[counterSaleOrder] Sample product:', {
        code: products[0].code,
        name: products[0].name,
        brandFullName: products[0].brandFullName,
        quantity: products[0].quantity,
        availableQuantity: products[0].availableQuantity,
        active: products[0].active
      });
    }

    // Add available quantity to products
    const productsWithStock = products.map(product => ({
      ...product,
      name: product.name || product.brandFullName || product.brandName || 'Unnamed Product',
      availableQuantity: product.availableQuantity || product.quantity || 0
    }));

    console.log(`[counterSaleOrder] Products with stock: ${productsWithStock.length}`);
    console.log(`[counterSaleOrder] Returning products to frontend...`);

    res.json({
      success: true,
      products: productsWithStock
    });
  } catch (error) {
    console.error('[counterSaleOrder] ❌ Get products error:', error);
    res.status(500).json({
      success: false,
      message: error.message
    });
  }
};

/**
 * Create Order
 * POST /api/counter-sale/orders
 */
export const createOrder = async (req, res) => {
  try {
    const { customerId, items } = req.body;

    // Validate
    if (!customerId || !items || items.length === 0) {
      return res.status(400).json({
        success: false,
        message: 'Customer ID and items are required'
      });
    }

    // Get customer details
    const customer = await CounterSaleCustomer.findById(customerId);
    if (!customer) {
      return res.status(404).json({
        success: false,
        message: 'Customer not found'
      });
    }

    // Validate products and stock
    const orderItems = [];
    for (const item of items) {
      const product = await Product.findById(item.productId);
      if (!product) {
        return res.status(404).json({
          success: false,
          message: `Product not found: ${item.productId}`
        });
      }

      // Check stock availability from Product.quantity
      const available = product.quantity || 0;
      if (available < item.quantity) {
        return res.status(400).json({
          success: false,
          message: `Insufficient stock for ${product.brandFullName || product.name || product.code}. Available: ${available}, Requested: ${item.quantity}`
        });
      }

      orderItems.push({
        productId: product._id,
        productCode: product.code,
        productName: product.brandFullName || product.name || product.brandName || product.code,
        quantity: item.quantity,
        pricePerUnit: 0 // Will be set by admin
      });
    }

    // Create order
    const order = await CounterSaleOrder.create({
      customerId: customer._id,
      customerName: customer.name,
      customerPhone: customer.phone,
      customerType: customer.customerType,
      items: orderItems,
      status: 'Pending',
      paymentStatus: 'Credited' // Unpaid
    });

    res.json({
      success: true,
      order
    });
  } catch (error) {
    console.error('Create order error:', error);
    res.status(500).json({
      success: false,
      message: error.message
    });
  }
};

/**
 * Get Customer Orders
 * GET /api/counter-sale/orders/customer/:customerId
 */
export const getCustomerOrders = async (req, res) => {
  try {
    const { customerId } = req.params;

    const orders = await CounterSaleOrder.find({ customerId })
      .populate('items.productId', 'name code brandName brandFullName')
      .sort({ createdAt: -1 })
      .lean();

    // Enrich items with product names
    const enrichedOrders = orders.map(order => ({
      ...order,
      items: (order.items || []).map(item => ({
        ...item,
        productName: item.productName || item.productId?.brandFullName || item.productId?.name || item.productId?.brandName || 'Unknown Product',
        productCode: item.productCode || item.productId?.code || 'N/A'
      }))
    }));

    res.json({
      success: true,
      orders: enrichedOrders
    });
  } catch (error) {
    console.error('Get customer orders error:', error);
    res.status(500).json({
      success: false,
      message: error.message
    });
  }
};

/**
 * Update Order (Only if Pending)
 * PUT /api/counter-sale/orders/:id
 */
export const updateOrder = async (req, res) => {
  try {
    const { id } = req.params;
    const { items } = req.body;

    const order = await CounterSaleOrder.findById(id);
    if (!order) {
      return res.status(404).json({
        success: false,
        message: 'Order not found'
      });
    }

    if (order.status !== 'Pending') {
      return res.status(400).json({
        success: false,
        message: 'Cannot edit approved orders'
      });
    }

    // Validate and update items
    const updatedItems = [];
    for (const item of items) {
      const product = await Product.findById(item.productId);
      if (!product) continue;

      updatedItems.push({
        productId: product._id,
        productCode: product.code,
        productName: product.name || product.brandFullName || product.brandName || 'Unnamed Product',
        quantity: item.quantity,
        pricePerUnit: 0
      });
    }

    order.items = updatedItems;
    await order.save();

    res.json({
      success: true,
      order
    });
  } catch (error) {
    console.error('Update order error:', error);
    res.status(500).json({
      success: false,
      message: error.message
    });
  }
};

/**
 * Cancel Order (Only if Pending)
 * DELETE /api/counter-sale/orders/:id
 */
export const cancelOrder = async (req, res) => {
  try {
    const { id } = req.params;

    const order = await CounterSaleOrder.findById(id);
    if (!order) {
      return res.status(404).json({
        success: false,
        message: 'Order not found'
      });
    }

    if (order.status !== 'Pending') {
      return res.status(400).json({
        success: false,
        message: 'Cannot cancel approved orders'
      });
    }

    order.status = 'Cancelled';
    await order.save();

    res.json({
      success: true,
      message: 'Order cancelled successfully'
    });
  } catch (error) {
    console.error('Cancel order error:', error);
    res.status(500).json({
      success: false,
      message: error.message
    });
  }
};

/**
 * ADMIN: Get All Orders
 * GET /api/counter-sale/admin/orders
 */
export const getAllOrders = async (req, res) => {
  try {
    const { status, paymentStatus, whoCreated, page = 1, limit = 20 } = req.query;

    const query = {};
    if (status) query.status = status;
    if (paymentStatus) query.paymentStatus = paymentStatus;
    if (whoCreated) query.whoCreated = whoCreated;

    const skip = (page - 1) * limit;

    const [orders, total] = await Promise.all([
      CounterSaleOrder.find(query)
        .populate('customerId', 'name phone customerType')
        .populate('items.productId', 'name code brandName brandFullName')
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(parseInt(limit))
        .lean(),
      CounterSaleOrder.countDocuments(query)
    ]);

    // Add customer info and ensure product names are populated
    const enrichedOrders = orders.map(order => ({
      ...order,
      customerName: order.customerId?.name || 'Unknown',
      customerPhone: order.customerId?.phone || 'N/A',
      customerType: order.customerId?.customerType || 'N/A',
      // Ensure items have product names (prioritize brandFullName as it's the main identifier)
      items: (order.items || []).map(item => ({
        ...item,
        productName: item.productName || item.productId?.brandFullName || item.productId?.name || item.productId?.brandName || 'Unknown Product',
        productCode: item.productCode || item.productId?.code || 'N/A'
      }))
    }));

    res.json({
      success: true,
      orders: enrichedOrders,
      pagination: {
        page: parseInt(page),
        limit: parseInt(limit),
        total,
        pages: Math.ceil(total / limit)
      }
    });
  } catch (error) {
    console.error('Get all orders error:', error);
    res.status(500).json({
      success: false,
      message: error.message
    });
  }
};

/**
 * ADMIN: Approve Order and Set Prices
 * POST /api/counter-sale/admin/orders/:id/approve
 */
export const approveOrder = async (req, res) => {
  try {
    const { id } = req.params;
    const { items, notes } = req.body; // items with pricePerUnit and quantity

    const order = await CounterSaleOrder.findById(id).populate('customerId');
    if (!order) {
      return res.status(404).json({
        success: false,
        message: 'Order not found'
      });
    }

    if (order.status !== 'Pending') {
      return res.status(400).json({
        success: false,
        message: 'Order already processed'
      });
    }

    // Update items with prices and quantities
    let totalAmount = 0;
    const updatedItems = items.map(item => {
      const pricePerUnit = item.pricePerUnit || 0;
      const quantity = item.quantity || 1;
      totalAmount += pricePerUnit * quantity;

      return {
        productId: item.productId,
        productCode: item.productCode,
        productName: item.productName,
        quantity: quantity,
        pricePerUnit: pricePerUnit
      };
    });

    order.items = updatedItems;
    order.totalAmount = totalAmount;
    order.status = 'Approved';
    order.approvedBy = req.user._id;
    order.approvedAt = new Date();
    if (notes) order.notes = notes;

    await order.save();

    // Add credit transaction for the unpaid amount
    const customer = order.customerId;
    const isNewUser = !customer.originalCustomerId;

    // For existing customers, use their original ID and type
    // For new users, use the counter sale customer info
    const partyId = customer.originalCustomerId || customer._id;
    const partyType = customer.customerType; // 'Retailer' or 'Wholesaler'

    // Add credit transaction using the service
    const creditTransaction = await creditService.addCreditTransaction(
      partyType,
      partyId,
      {
        transactionType: 'Credit Given',
        amount: totalAmount,
        remarks: `Counter Sale Order ${order.orderNumber} - ${isNewUser ? 'New Customer' : 'Existing Customer'}`,
        orderReference: order._id
      },
      req.user._id
    );

    if (creditTransaction) {
      // Store reference to the credit record
      order.creditManagementId = creditTransaction._id;
      await order.save();
    }

    // ✅ CREATE CREDIT LEDGER ENTRY for transaction tracking
    try {
      await createLedgerEntry({
        customerId: partyId,
        customerName: customer.name,
        customerType: partyType,
        transactionType: 'CREDIT_GIVEN',
        amount: totalAmount,
        invoiceNumber: order.orderNumber,
        invoiceDate: order.approvedAt || new Date(),
        paymentMode: null,
        source: 'COUNTER_SALE',
        description: `Counter Sale Order ${order.orderNumber} - ${customer.name}`,
        createdBy: req.user._id
      });
      console.log(`✅ Credit ledger entry created for order ${order.orderNumber}`);
    } catch (ledgerError) {
      console.error('❌ Failed to create credit ledger entry:', ledgerError);
      // Don't fail approval if ledger fails
    }

    // Generate PDF Bill
    let billPdf = null;
    try {
      billPdf = await generateCounterSaleBillPDF(order, customer);
      order.billPdfPath = billPdf.relativePath;
      order.billPdfFileName = billPdf.fileName;
      await order.save();
      console.log(`✅ PDF Bill generated: ${billPdf.fileName}`);
    } catch (pdfError) {
      console.error('PDF generation error (non-critical):', pdfError);
      // Don't fail the approval if PDF generation fails
    }

    res.json({
      success: true,
      order,
      creditRecord: creditTransaction,
      billPdf: billPdf ? billPdf.relativePath : null,
      message: `Order approved. ₹${totalAmount} added to credit management.${billPdf ? ' Bill PDF generated.' : ''}`
    });
  } catch (error) {
    console.error('Approve order error:', error);
    res.status(500).json({
      success: false,
      message: error.message
    });
  }
};

/**
 * ADMIN: Record Payment (Deducts from Credit Management)
 * POST /api/counter-sale/admin/orders/:id/payment
 */
export const markOrderPaid = async (req, res) => {
  try {
    const { id } = req.params;
    const { paymentType, amount, chequeNumber, chequeDate, bankName, notes, denominations } = req.body;

    const order = await CounterSaleOrder.findById(id).populate('customerId');
    if (!order) {
      return res.status(404).json({
        success: false,
        message: 'Order not found'
      });
    }

    if (order.status !== 'Approved') {
      return res.status(400).json({
        success: false,
        message: 'Order must be approved first'
      });
    }

    const paymentAmount = parseFloat(amount) || 0;
    if (paymentAmount <= 0) {
      return res.status(400).json({
        success: false,
        message: 'Invalid payment amount'
      });
    }

    // Calculate already paid amount from paymentDetails
    const alreadyPaid = (order.paymentDetails || []).reduce((sum, p) => sum + (p.amount || 0), 0);
    const remainingToPay = order.totalAmount - alreadyPaid;
    
    // Get the credit management record (may not exist for orders approved before credit integration)
    let creditRecord = null;
    
    if (order.creditManagementId) {
      creditRecord = await CreditManagement.findById(order.creditManagementId);
    }

    // Use order-based calculation (more reliable than credit record which may be out of sync)
    const maxPayable = Math.max(0, remainingToPay);

    // Check if order is already fully paid
    if (maxPayable <= 0) {
      return res.status(400).json({
        success: false,
        message: 'This order is already fully paid'
      });
    }

    // Validate payment amount against remaining amount
    if (paymentAmount > maxPayable) {
      return res.status(400).json({
        success: false,
        message: `Payment amount cannot exceed remaining balance of ₹${maxPayable.toFixed(2)}`
      });
    }

    const customer = order.customerId;
    const partyId = customer.originalCustomerId || customer._id;
    const partyType = customer.customerType;

    let chequeId = null;
    let creditTransactionAdded = false;

    // Record payment based on type
    if (paymentType === 'Cash') {
      // Save to CashManagement for reconciliation
      const cashEntry = await CashManagement.create({
        amount: paymentAmount,
        collectionDate: new Date(),
        source: 'Direct Collection',
        reconciliationStatus: 'Pending',
        retailerId: partyType === 'Retailer' ? partyId : undefined,
        remarks: notes || `Counter Sale Payment - ${order.orderNumber}`,
        createdBy: req.user._id,
        // Add reference to order
        orderReference: order._id,
        customerName: customer.name,
        customerType: partyType
      });

      // For CASH: Immediately add payment to credit management (deduct from outstanding)
      const updatedCreditRecord = await creditService.addCreditTransaction(
        partyType,
        partyId,
        {
          transactionType: 'Payment Received',
          amount: paymentAmount,
          paymentMethod: 'Cash',
          remarks: notes || `Counter Sale Cash Payment - ${order.orderNumber}`,
          orderReference: order._id,
          cashEntryId: cashEntry._id
        },
        req.user._id
      );
      creditTransactionAdded = true;

      // Link credit management to order if not already linked
      if (!order.creditManagementId && updatedCreditRecord) {
        order.creditManagementId = updatedCreditRecord._id;
      }

      console.log(`✅ Cash payment ₹${paymentAmount} recorded and credit updated for ${customer.name}`);

      // ✅ CREATE CREDIT LEDGER ENTRY for cash payment
      try {
        await createLedgerEntry({
          customerId: partyId,
          customerName: customer.name,
          customerType: partyType,
          transactionType: 'CREDIT_RECEIVED',
          amount: -paymentAmount, // Negative = credit received
          invoiceNumber: order.orderNumber,
          invoiceDate: new Date(),
          paymentMode: 'CASH',
          source: 'COUNTER_SALE',
          description: `Cash payment for Counter Sale Order ${order.orderNumber}`,
          createdBy: req.user._id
        });
        console.log(`✅ Credit ledger entry created for cash payment - Order ${order.orderNumber}`);
      } catch (ledgerError) {
        console.error('❌ CRITICAL: Failed to create credit ledger entry for cash payment:', ledgerError);
        // Return error to user instead of silent failure
        return res.status(500).json({
          success: false,
          message: `Payment recorded but ledger entry failed: ${ledgerError.message}`,
          error: ledgerError.message
        });
      }

      // ✅ RECORD TO CASH COLLECTION with denominations
      // Always record cash payment to CashCollection, even without denominations
      const hasDenominations = denominations && Object.keys(denominations).some(key => denominations[key] > 0);
      console.log('🔍 CASH COLLECTION DEBUG:', { 
        hasDenominations, 
        denominations, 
        amount: paymentAmount,
        orderId: order._id,
        orderNumber: order.orderNumber 
      });
      try {
        const cashResult = await recordCounterSaleCashPayment({
          orderId: order._id,
          orderNumber: order.orderNumber,
          customerName: customer.name,
          customerPhone: customer.phone,
          customerType: partyType,
          amount: paymentAmount,
          denominations: hasDenominations ? denominations : null,
          notes: notes || `Counter Sale Cash Payment - ${order.orderNumber}`
        }, req.user._id);
        console.log(`✅ Cash ${hasDenominations ? 'denomination' : 'payment'} recorded in CashCollection - Order ${order.orderNumber}`, cashResult);
      } catch (cashCollectionError) {
        console.error('❌ CRITICAL: Failed to record cash to CashCollection:', cashCollectionError.message);
        console.error('Stack:', cashCollectionError.stack);
        // Still continue - payment is recorded in other systems
      }

    } else if (paymentType === 'Cheque') {
      if (!chequeNumber || !chequeDate || !bankName) {
        return res.status(400).json({
          success: false,
          message: 'Cheque details (number, date, bank) are required'
        });
      }

      // Save cheque to ChequeManagement with status 'Cleared'
      // This ensures ledger and credit management are updated immediately
      const cheque = await ChequeManagement.create({
        chequeNumber,
        amount: paymentAmount,
        depositDate: new Date(chequeDate),
        bankName,
        status: 'Cleared', // Set as Cleared to update ledger immediately
        source: 'Direct Collection',
        retailerId: partyType === 'Retailer' ? partyId : undefined,
        wholesalerId: partyType === 'Wholesaler' ? partyId : undefined,
        retailerName: customer.name,
        shopType: partyType,
        createdFrom: 'Counter Sale',
        counterSaleOrderId: order._id,
        creditManagementId: order.creditManagementId,
        creditUpdated: true // Mark as credit updated since we're updating now
      });
      chequeId = cheque._id;

      // Since cheque is Cleared, update credit management immediately
      const updatedCreditRecord = await creditService.addCreditTransaction(
        partyType,
        partyId,
        {
          transactionType: 'Payment Received',
          amount: paymentAmount,
          paymentMethod: 'Cheque',
          chequeId: cheque._id,
          remarks: notes || `Cheque ${chequeNumber} - Counter Sale Payment - ${order.orderNumber}`,
          orderReference: order._id
        },
        req.user._id
      );
      creditTransactionAdded = true;

      // Link credit management to order if not already linked
      if (!order.creditManagementId && updatedCreditRecord) {
        order.creditManagementId = updatedCreditRecord._id;
      }

      console.log(`✅ Cheque ${chequeNumber} recorded as Cleared. Credit updated for ${customer.name}`);

      // ✅ CREATE CREDIT LEDGER ENTRY for cheque payment
      try {
        await createLedgerEntry({
          customerId: partyId,
          customerName: customer.name,
          customerType: partyType,
          transactionType: 'CREDIT_RECEIVED',
          amount: -paymentAmount, // Negative = credit received
          invoiceNumber: order.orderNumber,
          invoiceDate: new Date(),
          paymentMode: 'CHEQUE',
          chequeNumber: chequeNumber,
          bankName: bankName,
          source: 'COUNTER_SALE',
          description: `Cheque ${chequeNumber} - Counter Sale Payment for Order ${order.orderNumber}`,
          createdBy: req.user._id
        });
        console.log(`✅ Credit ledger entry created for cheque payment - Order ${order.orderNumber}`);
      } catch (ledgerError) {
        console.error('❌ CRITICAL: Failed to create credit ledger entry for cheque payment:', ledgerError);
        // Return error to user instead of silent failure
        return res.status(500).json({
          success: false,
          message: `Payment recorded but ledger entry failed: ${ledgerError.message}`,
          error: ledgerError.message
        });
      }
    } else {
      return res.status(400).json({
        success: false,
        message: 'Payment type must be Cash or Cheque'
      });
    }

    // Update order payment details
    if (!order.paymentDetails) {
      order.paymentDetails = [];
    }

    // Store denominations if provided (for cash payments)
    const hasDenominations = denominations && Object.keys(denominations).some(key => denominations[key] > 0);

    order.paymentDetails.push({
      paymentType,
      amount: paymentAmount,
      chequeNumber,
      chequeDate,
      bankName,
      chequeId,
      chequeStatus: paymentType === 'Cheque' ? 'Cleared' : undefined, // Cheques are now saved as Cleared
      creditUpdated: creditTransactionAdded, // Track if this payment updated credit
      denominations: hasDenominations ? denominations : undefined, // Store cash denominations
      paidAt: new Date(),
      paidBy: req.user._id
    });

    // Calculate totals for order status
    // For payment status: Count Cash immediately, Cheque (now all are Cleared)
    const cashPaid = order.paymentDetails
      .filter(p => p.paymentType === 'Cash')
      .reduce((sum, p) => sum + p.amount, 0);
    
    const clearedChequePaid = order.paymentDetails
      .filter(p => p.paymentType === 'Cheque' && p.chequeStatus === 'Cleared')
      .reduce((sum, p) => sum + p.amount, 0);
    
    const pendingChequePaid = order.paymentDetails
      .filter(p => p.paymentType === 'Cheque' && p.chequeStatus === 'Pending')
      .reduce((sum, p) => sum + p.amount, 0);
    
    const effectivePaid = cashPaid + clearedChequePaid;
    const totalRecorded = cashPaid + clearedChequePaid + pendingChequePaid;

    // Update payment status
    // Paid: when total recorded payments >= totalAmount (includes pending cheques)
    // We consider it "Paid" when all payments are recorded, even if cheques are pending
    if (totalRecorded >= order.totalAmount) {
      order.paymentStatus = 'Paid';
    } else if (totalRecorded > 0) {
      order.paymentStatus = 'Partial';
    }

    // ======== STOCK DEDUCTION ON PAYMENT (BOXES.PIECES FORMAT) ========
    // Deduct stock when payment is made (Partial or Paid) if not already deducted
    // IMPORTANT: Counter sale quantity is in boxes.pieces format (e.g., 11.06 = 11 boxes + 6 pieces)
    // Must use proper boxes.pieces arithmetic for correct deduction
    if (!order.stockDeducted && (order.paymentStatus === 'Partial' || order.paymentStatus === 'Paid')) {
      try {
        console.log(`📦 Deducting stock for counter sale order ${order.orderNumber} (boxes.pieces format)`);
        
        for (const item of order.items) {
          if (!item.productId) continue;
          
          // CRITICAL: Parse quantity as float - it might be stored as string
          const itemQuantity = parseFloat(item.quantity) || 0;
          if (itemQuantity <= 0) continue;
          
          const product = await Product.findById(item.productId);
          if (product) {
            // Get packSize for boxes.pieces conversion
            const packSize = extractPackSize(product.packSize);
            const previousQty = parseFloat(product.quantity) || 0;
            
            console.log(`  🔍 Item: ${item.productName}, Qty: ${itemQuantity} (type: ${typeof item.quantity}), packSize: ${packSize}`);
            
            // Use proper boxes.pieces arithmetic for deduction
            // itemQuantity is in boxes.pieces format (e.g., 5.06 = 5 boxes + 6 pieces)
            const newQty = subtractBoxesPieces(previousQty, itemQuantity, packSize);
            
            // Calculate pieces for logging
            const deductPieces = boxesPiecesToTotalPieces(itemQuantity, packSize);
            
            await Product.findByIdAndUpdate(item.productId, {
              quantity: newQty,
              $push: {
                quantityHistory: {
                  date: new Date(),
                  quantity: -itemQuantity,
                  reason: `Counter Sale Order ${order.orderNumber} - Payment (${order.paymentStatus}) [${itemQuantity} boxes.pieces = ${deductPieces} pieces, packSize: ${packSize}]`,
                  balanceAfter: newQty
                }
              }
            });
            
            console.log(`  ✅ ${item.productName}: ${previousQty} → ${newQty} (deducted ${itemQuantity} boxes.pieces = ${deductPieces} pieces, packSize: ${packSize})`);
          }
        }
        
        // Mark stock as deducted to prevent double deduction during finalize
        order.stockDeducted = true;
        order.stockDeductedAt = new Date();
        order.stockDeductedBy = req.user._id;
        
        console.log(`✅ Stock deducted for order ${order.orderNumber} on payment (boxes.pieces arithmetic)`);
      } catch (stockError) {
        console.error(`❌ Error deducting stock for order ${order.orderNumber}:`, stockError);
        // Don't fail the payment if stock deduction fails
      }
    }
    // ======== END STOCK DEDUCTION ========

    await order.save();

    // Get updated credit info
    let remainingAmount = order.totalAmount - effectivePaid;
    if (order.creditManagementId) {
      const creditRecord = await CreditManagement.findById(order.creditManagementId);
      if (creditRecord) {
        remainingAmount = creditRecord.outstandingBalance;
      }
    }

    res.json({
      success: true,
      order,
      message: paymentType === 'Cash' 
        ? `Cash payment of ₹${paymentAmount} recorded and credit updated`
        : `Cheque recorded. Credit will be updated when cheque is cleared`,
      totalPaid: effectivePaid,
      pendingCheques: pendingChequePaid,
      remainingAmount: Math.max(0, remainingAmount)
    });
  } catch (error) {
    console.error('Mark order paid error:', error);
    res.status(500).json({
      success: false,
      message: error.message
    });
  }
};

/**
 * ADMIN: Get Counter Sale Statistics
 * GET /api/counter-sale/admin/stats
 */
export const getCounterSaleStats = async (req, res) => {
  try {
    const [
      totalOrders,
      pendingOrders,
      approvedOrders,
      creditedOrders,
      paidOrders,
      totalRevenue
    ] = await Promise.all([
      CounterSaleOrder.countDocuments(),
      CounterSaleOrder.countDocuments({ status: 'Pending' }),
      CounterSaleOrder.countDocuments({ status: 'Approved' }),
      CounterSaleOrder.countDocuments({ paymentStatus: 'Credited' }),
      CounterSaleOrder.countDocuments({ paymentStatus: 'Paid' }),
      CounterSaleOrder.aggregate([
        { $match: { paymentStatus: 'Paid' } },
        { $group: { _id: null, total: { $sum: '$totalAmount' } } }
      ])
    ]);

    res.json({
      success: true,
      stats: {
        totalOrders,
        pendingOrders,
        approvedOrders,
        creditedOrders,
        paidOrders,
        totalRevenue: totalRevenue[0]?.total || 0
      }
    });
  } catch (error) {
    console.error('Get stats error:', error);
    res.status(500).json({
      success: false,
      message: error.message
    });
  }
};

/**
 * ADMIN: Login with ERP Credentials
 * POST /api/counter-sale/admin/login
 */
export const adminLogin = async (req, res) => {
  try {
    const { username, password } = req.body;

    // Validate input
    if (!username || !password) {
      return res.status(400).json({
        success: false,
        message: 'Username and password are required'
      });
    }

    // Find user by phone (username is phone in this system)
    const user = await Driver.findOne({ phone: username }).select('+password');
    if (!user) {
      return res.status(401).json({
        success: false,
        message: 'Invalid credentials'
      });
    }

    // Check if user is Admin or Supervisor
    if (!['Admin', 'Supervisor', 'Cashier'].includes(user.role)) {
      return res.status(403).json({
        success: false,
        message: 'Access denied. Admin or Supervisor role required.'
      });
    }

    // Check password using the Driver model's method
    const isPasswordValid = await user.comparePassword(password);
    if (!isPasswordValid) {
      return res.status(401).json({
        success: false,
        message: 'Invalid credentials'
      });
    }

    // Generate token
    const token = jwt.sign(
      { id: user._id, role: user.role },
      process.env.JWT_SECRET || 'your-secret-key',
      { expiresIn: '24h' }
    );

    res.json({
      success: true,
      user: {
        _id: user._id,
        username: user.phone,
        name: user.name,
        role: user.role
      },
      token
    });
  } catch (error) {
    console.error('Admin login error:', error);
    res.status(500).json({
      success: false,
      message: error.message
    });
  }
};

/**
 * ADMIN: Get Single Order Details
 * GET /api/counter-sale/admin/orders/:id
 */
export const getOrderById = async (req, res) => {
  try {
    const { id } = req.params;

    const order = await CounterSaleOrder.findById(id)
      .populate('customerId', 'name phone customerType')
      .lean();

    if (!order) {
      return res.status(404).json({
        success: false,
        message: 'Order not found'
      });
    }

    // Add customer info to order object
    order.customerName = order.customerId?.name || 'Unknown';
    order.customerPhone = order.customerId?.phone || 'N/A';
    order.customerType = order.customerId?.customerType || 'N/A';

    res.json({
      success: true,
      order
    });
  } catch (error) {
    console.error('Get order by ID error:', error);
    res.status(500).json({
      success: false,
      message: error.message
    });
  }
};

/**
 * ADMIN: Download Bill PDF
 * GET /api/counter-sale/admin/orders/:id/bill
 */
export const downloadBillPdf = async (req, res) => {
  try {
    const { id } = req.params;

    const order = await CounterSaleOrder.findById(id);
    if (!order) {
      return res.status(404).json({
        success: false,
        message: 'Order not found'
      });
    }

    if (!order.billPdfPath || !order.billPdfFileName) {
      return res.status(404).json({
        success: false,
        message: 'Bill PDF not found. Try regenerating the bill.'
      });
    }

    const filePath = path.join(process.cwd(), order.billPdfPath);
    
    if (!fs.existsSync(filePath)) {
      return res.status(404).json({
        success: false,
        message: 'Bill PDF file not found on server. Try regenerating the bill.'
      });
    }

    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `attachment; filename=${order.billPdfFileName}`);
    
    const fileStream = fs.createReadStream(filePath);
    fileStream.pipe(res);
  } catch (error) {
    console.error('Download bill PDF error:', error);
    res.status(500).json({
      success: false,
      message: error.message
    });
  }
};

/**
 * ADMIN: Regenerate Bill PDF
 * POST /api/counter-sale/admin/orders/:id/regenerate-bill
 */
export const regenerateBillPdf = async (req, res) => {
  try {
    const { id } = req.params;

    const order = await CounterSaleOrder.findById(id).populate('customerId');
    if (!order) {
      return res.status(404).json({
        success: false,
        message: 'Order not found'
      });
    }

    if (order.status !== 'Approved') {
      return res.status(400).json({
        success: false,
        message: 'Only approved orders can have bills generated'
      });
    }

    // Validate customer data
    if (!order.customerId) {
      return res.status(400).json({
        success: false,
        message: 'Customer information is missing for this order'
      });
    }

    // Delete old PDF if exists
    if (order.billPdfPath) {
      const oldFilePath = path.join(process.cwd(), order.billPdfPath);
      if (fs.existsSync(oldFilePath)) {
        try {
          fs.unlinkSync(oldFilePath);
        } catch (unlinkError) {
          console.warn('Could not delete old PDF:', unlinkError.message);
        }
      }
    }

    // Generate new PDF
    const customer = order.customerId;
    const billPdf = await generateCounterSaleBillPDF(order, customer);
    
    order.billPdfPath = billPdf.relativePath;
    order.billPdfFileName = billPdf.fileName;
    await order.save();

    console.log(`✅ PDF Bill regenerated: ${billPdf.fileName}`);

    res.json({
      success: true,
      message: 'Bill PDF regenerated successfully',
      billPdf: billPdf.relativePath
    });
  } catch (error) {
    console.error('Regenerate bill PDF error:', error);
    res.status(500).json({
      success: false,
      message: error.message || 'Failed to regenerate bill PDF'
    });
  }
};

/**
 * ADMIN: Create Order Directly (with prices, auto-approved)
 * POST /api/counter-sale/admin/orders/create
 * 
 * This allows admin to create an order on behalf of a customer:
 * - Select existing customer or create new one
 * - Add products with prices (set by admin)
 * - Auto-approve the order
 * - Optionally record payment (Cash/Cheque) or keep as Credit
 */
export const adminCreateOrder = async (req, res) => {
  try {
    const { customer, items, totalAmount, paymentMode, payment, whoCreated } = req.body;

    // Validate input
    if (!customer || !items || items.length === 0) {
      return res.status(400).json({
        success: false,
        message: 'Customer and items are required'
      });
    }

    // Validate all items have prices
    for (const item of items) {
      if (!item.pricePerUnit || item.pricePerUnit <= 0) {
        return res.status(400).json({
          success: false,
          message: `Price is required for ${item.productName || item.productCode}`
        });
      }
      if (!item.quantity || item.quantity <= 0) {
        return res.status(400).json({
          success: false,
          message: `Invalid quantity for ${item.productName || item.productCode}`
        });
      }
    }

    // Handle customer - existing or new
    let customerRecord;
    
    if (customer.isNew) {
      // Create new counter sale customer
      const existingCustomer = await CounterSaleCustomer.findOne({ phone: customer.phone });
      if (existingCustomer) {
        return res.status(400).json({
          success: false,
          message: 'A customer with this phone number already exists'
        });
      }

      customerRecord = await CounterSaleCustomer.create({
        name: customer.name,
        phone: customer.phone,
        customerType: customer.customerType || 'Retailer',
        isActive: true
      });
      console.log(`✅ New customer created: ${customerRecord.name} (${customerRecord.phone})`);
    } else {
      // Use existing customer - look up from correct collection based on source
      const source = customer.source || 'CounterSale';
      
      if (source === 'Retailer') {
        const retailer = await Retailer.findById(customer.customerId).lean();
        if (!retailer) {
          return res.status(404).json({ success: false, message: 'Retailer not found' });
        }
        // Check if a CounterSaleCustomer already exists linked to this retailer
        let existingCSC = await CounterSaleCustomer.findOne({ originalCustomerId: retailer._id });
        if (existingCSC) {
          // Use the existing linked CounterSaleCustomer to keep credit unified
          customerRecord = existingCSC;
        } else {
          // Create a linked CounterSaleCustomer so credit is tracked in one place
          customerRecord = await CounterSaleCustomer.create({
            name: retailer.retailerName,
            phone: retailer.phone,
            customerType: 'Retailer',
            originalCustomerId: retailer._id,
            isActive: true
          });
          console.log(`✅ Auto-linked Retailer "${retailer.retailerName}" as CounterSaleCustomer`);
        }
      } else if (source === 'Wholesaler') {
        const wholesaler = await Wholesaler.findById(customer.customerId).lean();
        if (!wholesaler) {
          return res.status(404).json({ success: false, message: 'Wholesaler not found' });
        }
        // Check if a CounterSaleCustomer already exists linked to this wholesaler
        let existingCSC = await CounterSaleCustomer.findOne({ originalCustomerId: wholesaler._id });
        if (existingCSC) {
          customerRecord = existingCSC;
        } else {
          customerRecord = await CounterSaleCustomer.create({
            name: wholesaler.name,
            phone: wholesaler.phone,
            customerType: 'Wholesaler',
            originalCustomerId: wholesaler._id,
            isActive: true
          });
          console.log(`✅ Auto-linked Wholesaler "${wholesaler.name}" as CounterSaleCustomer`);
        }
      } else {
        // Default: Counter Sale Customer
        customerRecord = await CounterSaleCustomer.findById(customer.customerId);
        if (!customerRecord) {
          return res.status(404).json({ success: false, message: 'Customer not found' });
        }
      }
    }

    // Validate stock availability
    for (const item of items) {
      const product = await Product.findById(item.productId);
      if (!product) {
        return res.status(404).json({
          success: false,
          message: `Product not found: ${item.productName || item.productCode}`
        });
      }
      
      const available = product.quantity || 0;
      if (available < item.quantity) {
        return res.status(400).json({
          success: false,
          message: `Insufficient stock for ${product.brandFullName || product.name}. Available: ${available}, Requested: ${item.quantity}`
        });
      }
    }

    // Calculate total amount from items
    const calculatedTotal = items.reduce((sum, item) => sum + (item.quantity * item.pricePerUnit), 0);

    // Create order with pre-approved status
    const order = await CounterSaleOrder.create({
      customerId: customerRecord._id,
      customerName: customerRecord.name,
      customerPhone: customerRecord.phone,
      customerType: customerRecord.customerType,
      items: items.map(item => ({
        productId: item.productId,
        productCode: item.productCode,
        productName: item.productName,
        quantity: item.quantity,
        pricePerUnit: item.pricePerUnit
      })),
      totalAmount: calculatedTotal,
      status: 'Approved', // Auto-approved since admin is creating
      paymentStatus: paymentMode === 'Credit' ? 'Credited' : 'Pending',
      approvedBy: req.user._id,
      approvedAt: new Date(),
      whoCreated: whoCreated || null,
      notes: `Order created by admin${customer.isNew ? ' (New Customer)' : ''}${whoCreated ? ` - By ${whoCreated}` : ''}`
    });

    console.log(`✅ Admin created order: ${order.orderNumber}`);

    // Add credit transaction using the service
    const partyId = customerRecord.originalCustomerId || customerRecord._id;
    const partyType = customerRecord.customerType;

    const creditTransaction = await creditService.addCreditTransaction(
      partyType,
      partyId,
      {
        transactionType: 'Credit Given',
        amount: calculatedTotal,
        remarks: `Counter Sale Order ${order.orderNumber} - Admin Created`,
        orderReference: order._id
      },
      req.user._id
    );

    if (creditTransaction) {
      order.creditManagementId = creditTransaction._id;
      await order.save();
    }

    // Create credit ledger entry
    try {
      await createLedgerEntry({
        customerId: partyId,
        customerName: customerRecord.name,
        customerType: partyType,
        transactionType: 'CREDIT_GIVEN',
        amount: calculatedTotal,
        invoiceNumber: order.orderNumber,
        invoiceDate: order.approvedAt,
        paymentMode: null,
        source: 'COUNTER_SALE',
        description: `Counter Sale Order ${order.orderNumber} - Admin Created - ${customerRecord.name}`,
        createdBy: req.user._id
      });
      console.log(`✅ Credit ledger entry created for order ${order.orderNumber}`);
    } catch (ledgerError) {
      console.error('❌ Failed to create credit ledger entry:', ledgerError);
    }

    // Generate PDF Bill
    let billPdf = null;
    try {
      billPdf = await generateCounterSaleBillPDF(order, customerRecord);
      order.billPdfPath = billPdf.relativePath;
      order.billPdfFileName = billPdf.fileName;
      await order.save();
      console.log(`✅ PDF Bill generated: ${billPdf.fileName}`);
    } catch (pdfError) {
      console.error('PDF generation error (non-critical):', pdfError);
    }

    // Handle payment if not Credit mode
    let paymentRecord = null;
    
    if (paymentMode === 'Cash' && payment) {
      // Record cash payment
      const cashAmount = payment.amount || calculatedTotal;
      
      // Save to CashManagement
      const cashEntry = await CashManagement.create({
        amount: cashAmount,
        collectionDate: new Date(),
        source: 'Counter Sale - Admin',
        reconciliationStatus: 'Pending',
        retailerId: partyType === 'Retailer' ? partyId : undefined,
        remarks: `Counter Sale Payment - ${order.orderNumber} (Admin Created)`,
        createdBy: req.user._id,
        orderReference: {
          type: 'CounterSaleOrder',
          id: order._id,
          orderNumber: order.orderNumber
        }
      });

      // Deduct from credit
      await creditService.addCreditTransaction(
        partyType,
        partyId,
        {
          transactionType: 'Credit Received',
          amount: cashAmount,
          remarks: `Cash Payment - ${order.orderNumber}`,
          paymentType: 'Cash',
          orderReference: order._id
        },
        req.user._id
      );

      // Create ledger entry for payment
      try {
        await createLedgerEntry({
          customerId: partyId,
          customerName: customerRecord.name,
          customerType: partyType,
          transactionType: 'CREDIT_RECEIVED',
          amount: cashAmount,
          invoiceNumber: order.orderNumber,
          invoiceDate: new Date(),
          paymentMode: 'CASH',
          source: 'COUNTER_SALE',
          description: `Cash Payment for ${order.orderNumber} - Admin Created`,
          createdBy: req.user._id
        });
      } catch (ledgerError) {
        console.error('Ledger entry error:', ledgerError);
      }

      order.paymentStatus = cashAmount >= calculatedTotal ? 'Paid' : 'Partial';
      order.paymentDetails = order.paymentDetails || [];
      order.paymentDetails.push({
        paymentType: 'Cash',
        amount: cashAmount,
        date: new Date(),
        recordedBy: req.user._id
      });
      await order.save();

      paymentRecord = { type: 'Cash', amount: cashAmount };
      console.log(`✅ Cash payment recorded: ₹${cashAmount}`);

    } else if (paymentMode === 'Cheque' && payment) {
      // Record cheque payment
      const chequeAmount = calculatedTotal;
      
      // Save to ChequeManagement
      const chequeEntry = await ChequeManagement.create({
        amount: chequeAmount,
        chequeNumber: payment.chequeNumber,
        chequeDate: payment.chequeDate,
        bankName: payment.bankName,
        chequeStatus: 'Pending',
        customerName: customerRecord.name,
        customerPhone: customerRecord.phone,
        remarks: `Counter Sale - ${order.orderNumber} (Admin Created)`,
        createdBy: req.user._id,
        orderReference: {
          type: 'CounterSaleOrder',
          id: order._id,
          orderNumber: order.orderNumber
        }
      });

      // Note: Credit is NOT deducted for cheque until it clears
      order.paymentStatus = 'Cheque Pending';
      order.paymentDetails = order.paymentDetails || [];
      order.paymentDetails.push({
        paymentType: 'Cheque',
        amount: chequeAmount,
        chequeNumber: payment.chequeNumber,
        chequeDate: payment.chequeDate,
        bankName: payment.bankName,
        date: new Date(),
        recordedBy: req.user._id,
        chequeManagementId: chequeEntry._id
      });
      await order.save();

      paymentRecord = { 
        type: 'Cheque', 
        amount: chequeAmount, 
        chequeNumber: payment.chequeNumber 
      };
      console.log(`✅ Cheque recorded: ${payment.chequeNumber} for ₹${chequeAmount}`);
    }

    res.json({
      success: true,
      order: {
        _id: order._id,
        orderNumber: order.orderNumber,
        customerName: order.customerName,
        totalAmount: order.totalAmount,
        status: order.status,
        paymentStatus: order.paymentStatus
      },
      creditRecord: creditTransaction,
      payment: paymentRecord,
      billPdf: billPdf ? billPdf.relativePath : null,
      message: `Order ${order.orderNumber} created successfully.${paymentRecord ? ` Payment (${paymentRecord.type}) recorded.` : ' Credit entry created.'}`
    });

  } catch (error) {
    console.error('Admin create order error:', error);
    res.status(500).json({
      success: false,
      message: error.message || 'Failed to create order'
    });
  }
};

/**
 * ADMIN: Get all customers for admin dropdown
 * GET /api/counter-sale/admin/customers
 * Now includes Counter Sale Customers, Retailers, and Wholesalers
 */
export const getAllCustomers = async (req, res) => {
  try {
    // Fetch Counter Sale Customers
    const counterSaleCustomers = await CounterSaleCustomer.find({ isActive: { $ne: false } })
      .sort({ name: 1 })
      .select('name phone customerType originalCustomerId')
      .lean();

    // Fetch Retailers
    const retailers = await Retailer.find({ isActive: { $ne: false } })
      .sort({ retailerName: 1 })
      .select('retailerName phone retailerCode')
      .lean();

    // Fetch Wholesalers
    const wholesalers = await Wholesaler.find({ isActive: { $ne: false } })
      .sort({ name: 1 })
      .select('name phone code')
      .lean();

    // Build a set of originalCustomerIds already linked in CounterSaleCustomer
    // to avoid showing duplicate entries
    const linkedOriginalIds = new Set(
      counterSaleCustomers
        .filter(c => c.originalCustomerId)
        .map(c => c.originalCustomerId.toString())
    );

    // Normalize all customers to same format
    const allCustomers = [
      // Counter sale customers (always include)
      ...counterSaleCustomers.map(c => ({
        _id: c._id,
        name: c.name,
        phone: c.phone,
        customerType: c.customerType || 'Counter Sale',
        originalCustomerId: c.originalCustomerId,
        source: 'CounterSale'
      })),
      // Retailers - only if NOT already linked as a CounterSaleCustomer
      ...retailers
        .filter(r => !linkedOriginalIds.has(r._id.toString()))
        .map(r => ({
          _id: r._id,
          name: r.retailerName,
          phone: r.phone,
          customerType: 'Retailer',
          originalCustomerId: r._id,
          retailerCode: r.retailerCode,
          source: 'Retailer'
        })),
      // Wholesalers - only if NOT already linked as a CounterSaleCustomer
      ...wholesalers
        .filter(w => !linkedOriginalIds.has(w._id.toString()))
        .map(w => ({
          _id: w._id,
          name: w.name,
          phone: w.phone,
          customerType: 'Wholesaler',
          originalCustomerId: w._id,
          wholesalerCode: w.code,
          source: 'Wholesaler'
        }))
    ];

    // Sort alphabetically by name
    allCustomers.sort((a, b) => (a.name || '').localeCompare(b.name || ''));

    res.json({
      success: true,
      customers: allCustomers,
      counts: {
        counterSale: counterSaleCustomers.length,
        retailers: retailers.length,
        wholesalers: wholesalers.length,
        total: allCustomers.length
      }
    });
  } catch (error) {
    console.error('Get all customers error:', error);
    res.status(500).json({
      success: false,
      message: error.message
    });
  }
};
