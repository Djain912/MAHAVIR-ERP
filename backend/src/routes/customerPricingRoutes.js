import express from 'express';
import { authenticate } from '../middlewares/auth.js';
import {
  getWholesaleCustomers,
  getCustomerProducts,
  setCustomPrice,
  bulkSetPrices,
  removeCustomPrice,
  getCustomerRates
} from '../controllers/customerPricingController.js';

const router = express.Router();

// All routes require authentication
router.use(authenticate);

// Get all wholesaler customers (with custom price count)
router.get('/customers', getWholesaleCustomers);

// Get all products with custom pricing for a specific customer
router.get('/customers/:customerId/products', getCustomerProducts);

// Set custom price for a single customer-product pair
router.post('/set', setCustomPrice);

// Bulk set prices for a customer (multiple products at once)
router.post('/bulk-set', bulkSetPrices);

// Remove custom price (revert to default)
router.delete('/:pricingId', removeCustomPrice);

// Get rate map for a customer (used by counter sale bill creation)
router.get('/rates/:customerId', getCustomerRates);

export default router;
