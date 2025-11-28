/**
 * Counter Sale Order Controller
 * Handles customer login, order creation, approval, and payment
 */

import CounterSaleCustomer from '../models/CounterSaleCustomer.js';
import CounterSaleOrder from '../models/CounterSaleOrder.js';
import Product from '../models/Product.js';
import StockIn from '../models/StockIn.js';
import CashManagement from '../models/CashManagement.js';
import ChequeManagement from '../models/ChequeManagement.js';
import CreditManagement from '../models/CreditManagement.js';
import Retailer from '../models/Retailer.js';
import Wholesaler from '../models/Wholesaler.js';
import Driver from '../models/Driver.js';
import * as creditService from '../services/creditManagementService.js';
import jwt from 'jsonwebtoken';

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

    // Check if customer already exists
    const existingCustomer = await CounterSaleCustomer.findOne({ phone });
    if (existingCustomer) {
      return res.status(400).json({
        success: false,
        message: 'Phone number already registered'
      });
    }

    // Create new customer
    const customer = await CounterSaleCustomer.create({
      name,
      phone,
      customerType
    });

    res.status(201).json({
      success: true,
      customer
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
      // Create new customer
      customer = await CounterSaleCustomer.create({
        name,
        phone,
        customerType
      });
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
    // Get all active products
    const products = await Product.find({ active: true })
      .select('code name brandFullName brandName category mrp')
      .lean();

    // Get stock for each product
    const productIds = products.map(p => p._id);
    const stockAggregation = await StockIn.aggregate([
      {
        $match: {
          productId: { $in: productIds },
          remainingQuantity: { $gt: 0 }
        }
      },
      {
        $group: {
          _id: '$productId',
          totalQuantity: { $sum: '$remainingQuantity' }
        }
      }
    ]);

    // Create stock map
    const stockMap = new Map();
    stockAggregation.forEach(item => {
      stockMap.set(item._id.toString(), item.totalQuantity);
    });

    // Add available quantity to products
    const productsWithStock = products
      .map(product => ({
        ...product,
        // Use brandFullName or brandName as fallback if name is empty
        name: product.name || product.brandFullName || product.brandName || 'Unnamed Product',
        availableQuantity: stockMap.get(product._id.toString()) || 0
      }))
      .filter(p => p.availableQuantity > 0); // Only show products with stock

    res.json({
      success: true,
      products: productsWithStock
    });
  } catch (error) {
    console.error('Get products error:', error);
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

      // Check stock availability
      const availableStock = await StockIn.aggregate([
        {
          $match: {
            productId: product._id,
            remainingQuantity: { $gt: 0 }
          }
        },
        {
          $group: {
            _id: null,
            total: { $sum: '$remainingQuantity' }
          }
        }
      ]);

      const available = availableStock[0]?.total || 0;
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
    const { status, paymentStatus, page = 1, limit = 20 } = req.query;

    const query = {};
    if (status) query.status = status;
    if (paymentStatus) query.paymentStatus = paymentStatus;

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

    res.json({
      success: true,
      order,
      creditRecord: creditTransaction,
      message: `Order approved. ₹${totalAmount} added to credit management.`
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
    const { paymentType, amount, chequeNumber, chequeDate, bankName, notes } = req.body;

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

    } else if (paymentType === 'Cheque') {
      if (!chequeNumber || !chequeDate || !bankName) {
        return res.status(400).json({
          success: false,
          message: 'Cheque details (number, date, bank) are required'
        });
      }

      // Save cheque to ChequeManagement
      // Status is 'Pending' - credit will be updated ONLY when cheque is 'Cleared'
      const cheque = await ChequeManagement.create({
        chequeNumber,
        amount: paymentAmount,
        depositDate: new Date(chequeDate),
        bankName,
        status: 'Pending', // Will deduct from credit only when Cleared
        source: 'Direct Collection',
        retailerId: partyType === 'Retailer' ? partyId : undefined,
        wholesalerId: partyType === 'Wholesaler' ? partyId : undefined,
        retailerName: customer.name,
        shopType: partyType,
        createdFrom: 'Counter Sale',
        // Store order reference for linking when cleared
        counterSaleOrderId: order._id,
        creditManagementId: order.creditManagementId,
        creditUpdated: false // Will be set to true when cheque clears
      });
      chequeId = cheque._id;

      // For CHEQUE: DO NOT add to credit management yet
      // The payment will be recorded in credit management only when cheque is marked as 'Cleared'
      console.log(`📝 Cheque ${chequeNumber} recorded (Pending). Credit will update when cleared.`);
      
      // We don't set creditTransactionAdded = true because cheque hasn't cleared yet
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

    order.paymentDetails.push({
      paymentType,
      amount: paymentAmount,
      chequeNumber,
      chequeDate,
      bankName,
      chequeId,
      chequeStatus: paymentType === 'Cheque' ? 'Pending' : undefined,
      creditUpdated: creditTransactionAdded, // Track if this payment updated credit
      paidAt: new Date(),
      paidBy: req.user._id
    });

    // Calculate totals for order status
    // For payment status: Count Cash immediately, Cheque only when cleared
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
