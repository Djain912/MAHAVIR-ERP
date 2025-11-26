import express from 'express';
import * as counterSaleOrderController from '../controllers/counterSaleOrderController.js';
import { authenticate } from '../middlewares/auth.js';

const router = express.Router();

// ============================================
// CUSTOMER ENDPOINTS (Phone-based auth)
// ============================================

// Customer authentication
router.post('/auth/login', counterSaleOrderController.customerLogin);
router.post('/auth/register', counterSaleOrderController.customerRegister);

// Product search for customers
router.get('/products/search', counterSaleOrderController.searchAvailableProducts);

// Customer orders
router.post('/orders', counterSaleOrderController.createOrder);
router.get('/orders/my/:phone', counterSaleOrderController.getCustomerOrders);
router.get('/orders/:id', counterSaleOrderController.getOrderById);
router.put('/orders/:id', counterSaleOrderController.updateOrder); // Only if editable
router.delete('/orders/:id', counterSaleOrderController.cancelOrder);

// ============================================
// ADMIN ENDPOINTS (Requires authentication)
// ============================================

// Get all orders (with filtering)
router.get('/admin/orders', auth, counterSaleOrderController.getAllOrders);

// Get orders statistics
router.get('/admin/stats', auth, counterSaleOrderController.getOrderStats);

// Order approval workflow
router.put('/admin/orders/:id/approve', auth, counterSaleOrderController.approveOrder);
router.put('/admin/orders/:id/reject', auth, counterSaleOrderController.rejectOrder);

// Payment management
router.put('/admin/orders/:id/payment', auth, counterSaleOrderController.updatePayment);

// Customer management
router.get('/admin/customers', auth, counterSaleOrderController.getAllCustomers);
router.put('/admin/customers/:id', auth, counterSaleOrderController.updateCustomer);
router.put('/admin/customers/:id/block', auth, counterSaleOrderController.blockCustomer);
router.put('/admin/customers/:id/unblock', auth, counterSaleOrderController.unblockCustomer);

export default router;
