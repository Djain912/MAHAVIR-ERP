import CounterSaleOrder from '../models/CounterSaleOrder.js';
import CounterSaleCustomer from '../models/CounterSaleCustomer.js';
import Product from '../models/Product.js';
import StockIn from '../models/StockIn.js';
import CashCredit from '../models/CashCredit.js';
import Cheque from '../models/Cheque.js';
import Collection from '../models/Collection.js';

// ============================================
// CUSTOMER AUTHENTICATION
// ============================================

export const customerLogin = async (req, res) => {
  try {
    const { phone } = req.body;

    if (!phone) {
      return res.status(400).json({ message: 'Phone number is required' });
    }

    let customer = await CounterSaleCustomer.findOne({ phone });

    if (!customer) {
      return res.status(404).json({ 
        message: 'Customer not found. Please register first.',
        requiresRegistration: true
      });
    }

    if (customer.isBlocked) {
      return res.status(403).json({ message: 'Your account has been blocked. Please contact admin.' });
    }

    // Update last login
    customer.lastLoginDate = new Date();
    await customer.save();

    res.json({
      success: true,
      customer: {
        id: customer._id,
        phone: customer.phone,
        name: customer.name,
        customerType: customer.customerType
      }
    });
  } catch (error) {
    console.error('Customer login error:', error);
    res.status(500).json({ message: 'Login failed', error: error.message });
  }
};

export const customerRegister = async (req, res) => {
  try {
    const { phone, name, customerType, address, gstNumber, email } = req.body;

    if (!phone || !name || !customerType) {
      return res.status(400).json({ message: 'Phone, name, and customer type are required' });
    }

    const existingCustomer = await CounterSaleCustomer.findOne({ phone });
    if (existingCustomer) {
      return res.status(400).json({ message: 'Customer with this phone number already exists' });
    }

    const customer = await CounterSaleCustomer.create({
      phone,
      name,
      customerType,
      address: address || '',
      gstNumber: gstNumber || '',
      email: email || ''
    });

    res.status(201).json({
      success: true,
      customer: {
        id: customer._id,
        phone: customer.phone,
        name: customer.name,
        customerType: customer.customerType
      }
    });
  } catch (error) {
    console.error('Customer registration error:', error);
    res.status(500).json({ message: 'Registration failed', error: error.message });
  }
};

// ============================================
// PRODUCT SEARCH
// ============================================

export const searchAvailableProducts = async (req, res) => {
  try {
    const { search, limit = 50 } = req.query;

    // Build search query
    const query = { active: true };
    
    if (search) {
      query.$or = [
        { code: { $regex: search, $options: 'i' } },
        { name: { $regex: search, $options: 'i' } },
        { brandFullName: { $regex: search, $options: 'i' } }
      ];
    }

    // Get products
    const products = await Product.find(query)
      .select('code name brandFullName mrp sellingPrice unit category')
      .limit(parseInt(limit));

    // Get available stock for each product
    const productsWithStock = await Promise.all(
      products.map(async (product) => {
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
              totalAvailable: { $sum: '$remainingQuantity' }
            }
          }
        ]);

        return {
          _id: product._id,
          code: product.code,
          name: product.name,
          brandFullName: product.brandFullName,
          mrp: product.mrp,
          sellingPrice: product.sellingPrice,
          unit: product.unit,
          category: product.category,
          availableStock: availableStock[0]?.totalAvailable || 0
        };
      })
    );

    // Filter out products with zero stock
    const inStockProducts = productsWithStock.filter(p => p.availableStock > 0);

    res.json({
      success: true,
      products: inStockProducts,
      total: inStockProducts.length
    });
  } catch (error) {
    console.error('Product search error:', error);
    res.status(500).json({ message: 'Search failed', error: error.message });
  }
};

// ============================================
// ORDER MANAGEMENT - CUSTOMER
// ============================================

export const createOrder = async (req, res) => {
  try {
    const { customerPhone, customerName, customerType, items, customerNotes } = req.body;

    if (!customerPhone || !customerName || !customerType || !items || items.length === 0) {
      return res.status(400).json({ message: 'All fields are required' });
    }

    // Verify customer exists
    const customer = await CounterSaleCustomer.findOne({ phone: customerPhone });
    if (!customer) {
      return res.status(404).json({ message: 'Customer not found' });
    }

    if (customer.isBlocked) {
      return res.status(403).json({ message: 'Your account is blocked' });
    }

    // Validate products and stock
    const orderItems = [];
    for (const item of items) {
      const product = await Product.findById(item.productId);
      if (!product) {
        return res.status(404).json({ message: `Product not found: ${item.productId}` });
      }

      // Check available stock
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
            totalAvailable: { $sum: '$remainingQuantity' }
          }
        }
      ]);

      const totalAvailable = availableStock[0]?.totalAvailable || 0;
      if (totalAvailable < item.requestedQuantity) {
        return res.status(400).json({
          message: `Insufficient stock for ${product.name}. Available: ${totalAvailable}`
        });
      }

      orderItems.push({
        productId: product._id,
        productCode: product.code,
        productName: product.name,
        requestedQuantity: item.requestedQuantity,
        approvedQuantity: 0,
        price: 0,
        amount: 0
      });
    }

    // Create order
    const order = await CounterSaleOrder.create({
      customerPhone,
      customerName,
      customerType,
      items: orderItems,
      customerNotes: customerNotes || '',
      status: 'pending',
      paymentStatus: 'unpaid',
      isEditable: true
    });

    // Update customer stats
    customer.totalOrders += 1;
    customer.lastOrderDate = new Date();
    await customer.save();

    res.status(201).json({
      success: true,
      order: await order.populate('items.productId', 'code name'),
      message: 'Order created successfully. Waiting for admin approval.'
    });
  } catch (error) {
    console.error('Create order error:', error);
    res.status(500).json({ message: 'Failed to create order', error: error.message });
  }
};

export const getCustomerOrders = async (req, res) => {
  try {
    const { phone } = req.params;
    const { status, page = 1, limit = 20 } = req.query;

    const query = { customerPhone: phone };
    if (status) {
      query.status = status;
    }

    const orders = await CounterSaleOrder.find(query)
      .populate('items.productId', 'code name')
      .sort({ createdAt: -1 })
      .limit(parseInt(limit))
      .skip((parseInt(page) - 1) * parseInt(limit));

    const total = await CounterSaleOrder.countDocuments(query);

    res.json({
      success: true,
      orders,
      pagination: {
        page: parseInt(page),
        limit: parseInt(limit),
        total,
        pages: Math.ceil(total / parseInt(limit))
      }
    });
  } catch (error) {
    console.error('Get customer orders error:', error);
    res.status(500).json({ message: 'Failed to fetch orders', error: error.message });
  }
};

export const getOrderById = async (req, res) => {
  try {
    const { id } = req.params;

    const order = await CounterSaleOrder.findById(id)
      .populate('items.productId', 'code name mrp')
      .populate('approvedBy', 'name');

    if (!order) {
      return res.status(404).json({ message: 'Order not found' });
    }

    res.json({ success: true, order });
  } catch (error) {
    console.error('Get order by ID error:', error);
    res.status(500).json({ message: 'Failed to fetch order', error: error.message });
  }
};

export const updateOrder = async (req, res) => {
  try {
    const { id } = req.params;
    const { items, customerNotes } = req.body;

    const order = await CounterSaleOrder.findById(id);
    if (!order) {
      return res.status(404).json({ message: 'Order not found' });
    }

    if (!order.isEditable) {
      return res.status(403).json({ message: 'Order cannot be edited after approval' });
    }

    if (items) {
      // Validate new items
      const orderItems = [];
      for (const item of items) {
        const product = await Product.findById(item.productId);
        if (!product) {
          return res.status(404).json({ message: `Product not found: ${item.productId}` });
        }

        orderItems.push({
          productId: product._id,
          productCode: product.code,
          productName: product.name,
          requestedQuantity: item.requestedQuantity,
          approvedQuantity: 0,
          price: 0,
          amount: 0
        });
      }
      order.items = orderItems;
    }

    if (customerNotes !== undefined) {
      order.customerNotes = customerNotes;
    }

    await order.save();

    res.json({
      success: true,
      order: await order.populate('items.productId', 'code name'),
      message: 'Order updated successfully'
    });
  } catch (error) {
    console.error('Update order error:', error);
    res.status(500).json({ message: 'Failed to update order', error: error.message });
  }
};

export const cancelOrder = async (req, res) => {
  try {
    const { id } = req.params;

    const order = await CounterSaleOrder.findById(id);
    if (!order) {
      return res.status(404).json({ message: 'Order not found' });
    }

    if (!order.isEditable) {
      return res.status(403).json({ message: 'Cannot cancel approved orders' });
    }

    order.status = 'rejected';
    order.rejectionReason = 'Cancelled by customer';
    order.isEditable = false;
    await order.save();

    res.json({
      success: true,
      message: 'Order cancelled successfully'
    });
  } catch (error) {
    console.error('Cancel order error:', error);
    res.status(500).json({ message: 'Failed to cancel order', error: error.message });
  }
};

// ============================================
// ORDER MANAGEMENT - ADMIN
// ============================================

export const getAllOrders = async (req, res) => {
  try {
    const { status, paymentStatus, customerType, page = 1, limit = 20, search } = req.query;

    const query = {};
    if (status) query.status = status;
    if (paymentStatus) query.paymentStatus = paymentStatus;
    if (customerType) query.customerType = customerType;
    if (search) {
      query.$or = [
        { orderNumber: { $regex: search, $options: 'i' } },
        { customerName: { $regex: search, $options: 'i' } },
        { customerPhone: { $regex: search, $options: 'i' } }
      ];
    }

    const orders = await CounterSaleOrder.find(query)
      .populate('items.productId', 'code name')
      .populate('approvedBy', 'name')
      .sort({ createdAt: -1 })
      .limit(parseInt(limit))
      .skip((parseInt(page) - 1) * parseInt(limit));

    const total = await CounterSaleOrder.countDocuments(query);

    res.json({
      success: true,
      orders,
      pagination: {
        page: parseInt(page),
        limit: parseInt(limit),
        total,
        pages: Math.ceil(total / parseInt(limit))
      }
    });
  } catch (error) {
    console.error('Get all orders error:', error);
    res.status(500).json({ message: 'Failed to fetch orders', error: error.message });
  }
};

export const getOrderStats = async (req, res) => {
  try {
    const stats = await CounterSaleOrder.aggregate([
      {
        $group: {
          _id: '$status',
          count: { $sum: 1 },
          totalAmount: { $sum: '$totalAmount' }
        }
      }
    ]);

    const paymentStats = await CounterSaleOrder.aggregate([
      {
        $match: { status: 'approved' }
      },
      {
        $group: {
          _id: '$paymentStatus',
          count: { $sum: 1 },
          totalAmount: { $sum: '$totalAmount' }
        }
      }
    ]);

    res.json({
      success: true,
      orderStats: stats,
      paymentStats
    });
  } catch (error) {
    console.error('Get order stats error:', error);
    res.status(500).json({ message: 'Failed to fetch stats', error: error.message });
  }
};

export const approveOrder = async (req, res) => {
  try {
    const { id } = req.params;
    const { items, adminNotes } = req.body;

    const order = await CounterSaleOrder.findById(id);
    if (!order) {
      return res.status(404).json({ message: 'Order not found' });
    }

    if (order.status !== 'pending') {
      return res.status(400).json({ message: 'Only pending orders can be approved' });
    }

    // Update items with approved quantities and prices
    for (let i = 0; i < items.length; i++) {
      order.items[i].approvedQuantity = items[i].approvedQuantity;
      order.items[i].price = items[i].price;
      order.items[i].amount = items[i].approvedQuantity * items[i].price;
    }

    order.status = 'approved';
    order.isEditable = false;
    order.approvedBy = req.user._id;
    order.approvedAt = new Date();
    if (adminNotes) order.adminNotes = adminNotes;

    await order.save();

    // Create CashCredit record (unpaid)
    const cashCredit = await CashCredit.create({
      type: 'credit',
      amount: order.totalAmount,
      customerName: order.customerName,
      customerPhone: order.customerPhone,
      description: `Counter Sale Order ${order.orderNumber}`,
      referenceType: 'CounterSaleOrder',
      referenceId: order._id,
      status: 'pending',
      date: new Date()
    });

    order.cashCreditRecordId = cashCredit._id;
    await order.save();

    // Update customer stats
    const customer = await CounterSaleCustomer.findOne({ phone: order.customerPhone });
    if (customer) {
      customer.totalPurchaseAmount += order.totalAmount;
      customer.outstandingAmount += order.totalAmount;
      await customer.save();
    }

    res.json({
      success: true,
      order: await order.populate('items.productId approvedBy'),
      message: 'Order approved successfully. Payment pending.'
    });
  } catch (error) {
    console.error('Approve order error:', error);
    res.status(500).json({ message: 'Failed to approve order', error: error.message });
  }
};

export const rejectOrder = async (req, res) => {
  try {
    const { id } = req.params;
    const { rejectionReason } = req.body;

    const order = await CounterSaleOrder.findById(id);
    if (!order) {
      return res.status(404).json({ message: 'Order not found' });
    }

    if (order.status !== 'pending') {
      return res.status(400).json({ message: 'Only pending orders can be rejected' });
    }

    order.status = 'rejected';
    order.rejectionReason = rejectionReason || 'Rejected by admin';
    order.isEditable = false;
    await order.save();

    res.json({
      success: true,
      message: 'Order rejected successfully'
    });
  } catch (error) {
    console.error('Reject order error:', error);
    res.status(500).json({ message: 'Failed to reject order', error: error.message });
  }
};

export const updatePayment = async (req, res) => {
  try {
    const { id } = req.params;
    const { paymentMode, paidAmount, chequeDetails } = req.body;

    const order = await CounterSaleOrder.findById(id);
    if (!order) {
      return res.status(404).json({ message: 'Order not found' });
    }

    if (order.status !== 'approved') {
      return res.status(400).json({ message: 'Only approved orders can be marked as paid' });
    }

    order.paymentStatus = 'paid';
    order.paymentMode = paymentMode;
    order.paidAmount = paidAmount || order.totalAmount;
    await order.save();

    // Update CashCredit record
    if (order.cashCreditRecordId) {
      await CashCredit.findByIdAndUpdate(order.cashCreditRecordId, {
        status: 'collected',
        collectedAt: new Date()
      });
    }

    // Create Collection record
    const collection = await Collection.create({
      amount: order.paidAmount,
      collectionType: paymentMode,
      customerName: order.customerName,
      customerPhone: order.customerPhone,
      description: `Payment for Order ${order.orderNumber}`,
      referenceType: 'CounterSaleOrder',
      referenceId: order._id,
      collectedBy: req.user._id,
      collectionDate: new Date()
    });

    order.collectionId = collection._id;

    // If payment mode is cheque, create Cheque record
    if (paymentMode === 'cheque' && chequeDetails) {
      const cheque = await Cheque.create({
        chequeNumber: chequeDetails.chequeNumber,
        amount: order.paidAmount,
        bankName: chequeDetails.bankName,
        chequeDate: chequeDetails.chequeDate,
        customerName: order.customerName,
        customerPhone: order.customerPhone,
        referenceType: 'CounterSaleOrder',
        referenceId: order._id,
        status: 'pending'
      });

      order.chequeId = cheque._id;
    }

    await order.save();

    // Update customer outstanding
    const customer = await CounterSaleCustomer.findOne({ phone: order.customerPhone });
    if (customer) {
      customer.outstandingAmount -= order.paidAmount;
      await customer.save();
    }

    res.json({
      success: true,
      order,
      message: 'Payment recorded successfully'
    });
  } catch (error) {
    console.error('Update payment error:', error);
    res.status(500).json({ message: 'Failed to update payment', error: error.message });
  }
};

// ============================================
// CUSTOMER MANAGEMENT - ADMIN
// ============================================

export const getAllCustomers = async (req, res) => {
  try {
    const { customerType, isActive, search, page = 1, limit = 50 } = req.query;

    const query = {};
    if (customerType) query.customerType = customerType;
    if (isActive !== undefined) query.isActive = isActive === 'true';
    if (search) {
      query.$or = [
        { name: { $regex: search, $options: 'i' } },
        { phone: { $regex: search, $options: 'i' } }
      ];
    }

    const customers = await CounterSaleCustomer.find(query)
      .sort({ createdAt: -1 })
      .limit(parseInt(limit))
      .skip((parseInt(page) - 1) * parseInt(limit));

    const total = await CounterSaleCustomer.countDocuments(query);

    res.json({
      success: true,
      customers,
      pagination: {
        page: parseInt(page),
        limit: parseInt(limit),
        total,
        pages: Math.ceil(total / parseInt(limit))
      }
    });
  } catch (error) {
    console.error('Get all customers error:', error);
    res.status(500).json({ message: 'Failed to fetch customers', error: error.message });
  }
};

export const updateCustomer = async (req, res) => {
  try {
    const { id } = req.params;
    const updates = req.body;

    const customer = await CounterSaleCustomer.findByIdAndUpdate(id, updates, { new: true });
    if (!customer) {
      return res.status(404).json({ message: 'Customer not found' });
    }

    res.json({
      success: true,
      customer,
      message: 'Customer updated successfully'
    });
  } catch (error) {
    console.error('Update customer error:', error);
    res.status(500).json({ message: 'Failed to update customer', error: error.message });
  }
};

export const blockCustomer = async (req, res) => {
  try {
    const { id } = req.params;

    const customer = await CounterSaleCustomer.findByIdAndUpdate(
      id,
      { isBlocked: true, isActive: false },
      { new: true }
    );

    if (!customer) {
      return res.status(404).json({ message: 'Customer not found' });
    }

    res.json({
      success: true,
      message: 'Customer blocked successfully'
    });
  } catch (error) {
    console.error('Block customer error:', error);
    res.status(500).json({ message: 'Failed to block customer', error: error.message });
  }
};

export const unblockCustomer = async (req, res) => {
  try {
    const { id } = req.params;

    const customer = await CounterSaleCustomer.findByIdAndUpdate(
      id,
      { isBlocked: false, isActive: true },
      { new: true }
    );

    if (!customer) {
      return res.status(404).json({ message: 'Customer not found' });
    }

    res.json({
      success: true,
      message: 'Customer unblocked successfully'
    });
  } catch (error) {
    console.error('Unblock customer error:', error);
    res.status(500).json({ message: 'Failed to unblock customer', error: error.message });
  }
};
