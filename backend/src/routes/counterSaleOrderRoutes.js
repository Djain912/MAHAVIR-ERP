import express from 'express';
import { requireActionPassword } from '../middlewares/actionPassword.js';
import {
  checkPhone,
  registerCustomer,
  customerLogin,
  getAvailableProducts,
  createOrder,
  getCustomerOrders,
  updateOrder,
  cancelOrder,
  getAllOrders,
  approveOrder,
  adminUpdateOrderItems,
  markOrderPaid,
  getCounterSaleStats,
  adminLogin,
  getOrderById,
  downloadBillPdf,
  regenerateBillPdf,
  adminCreateOrder,
  getAllCustomers,
  deleteOrder
} from '../controllers/counterSaleOrderController.js';
import { authenticate, authorize } from '../middlewares/auth.js';

const router = express.Router();

// Public routes (for customers)
router.post('/check-phone', checkPhone);
router.post('/register', registerCustomer);
router.post('/login', customerLogin); // Deprecated - kept for backward compatibility
router.get('/products', getAvailableProducts);
router.post('/orders', createOrder);
router.get('/orders/customer/:customerId', getCustomerOrders);
router.put('/orders/:id', updateOrder);
router.delete('/orders/:id', cancelOrder);

// Admin routes
router.post('/admin/login', adminLogin);
router.get('/admin/orders', authenticate, authorize('Admin', 'Supervisor'), getAllOrders);
router.get('/admin/orders/:id', authenticate, authorize('Admin', 'Supervisor'), getOrderById);
router.post('/admin/orders/create', authenticate, authorize('Admin', 'Supervisor'), adminCreateOrder);
router.post('/admin/orders/:id/approve', authenticate, authorize('Admin', 'Supervisor'), approveOrder);
router.put('/admin/orders/:id/items', authenticate, authorize('Admin', 'Supervisor'), requireActionPassword, adminUpdateOrderItems);
router.post('/admin/orders/:id/payment', authenticate, authorize('Admin', 'Supervisor', 'Cashier'), markOrderPaid);
// Credit payment uses the same markOrderPaid function - it handles both initial payments and credit recovery
router.post('/admin/orders/:id/credit-payment', authenticate, authorize('Admin', 'Supervisor', 'Cashier'), markOrderPaid);
router.get('/admin/stats', authenticate, authorize('Admin', 'Supervisor'), getCounterSaleStats);
router.get('/admin/customers', authenticate, authorize('Admin', 'Supervisor'), getAllCustomers);

// Bill PDF routes
router.get('/admin/orders/:id/bill', authenticate, authorize('Admin', 'Supervisor'), downloadBillPdf);
router.post('/admin/orders/:id/regenerate-bill', authenticate, authorize('Admin', 'Supervisor'), regenerateBillPdf);

// Delete order (soft-delete with credit reversal + stock restore)
router.delete('/admin/orders/:id/delete', authenticate, authorize('Admin', 'Supervisor'), requireActionPassword, deleteOrder);

export default router;
