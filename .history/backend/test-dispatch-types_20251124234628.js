/**
 * Test Script for Three-Way Dispatch System
 * Tests: Pick List, Manual, and Hybrid dispatch creation
 */

import axios from 'axios';

// Configuration
const BASE_URL = 'http://localhost:5000/api';
let authToken = '';
let testDriverId = '';
let testPickListId = '';

// ANSI color codes for better output
const colors = {
  reset: '\x1b[0m',
  green: '\x1b[32m',
  red: '\x1b[31m',
  yellow: '\x1b[33m',
  blue: '\x1b[34m',
  cyan: '\x1b[36m'
};

function log(message, color = 'reset') {
  console.log(`${colors[color]}${message}${colors.reset}`);
}

function logSection(title) {
  console.log('\n' + '='.repeat(60));
  log(title, 'cyan');
  console.log('='.repeat(60) + '\n');
}

// Step 1: Login as Admin
async function loginAsAdmin() {
  logSection('Step 1: Login as Admin');
  try {
    const response = await axios.post(`${BASE_URL}/auth/login`, {
      username: 'admin',
      password: 'admin123'
    });
    
    authToken = response.data.token;
    log('✓ Login successful', 'green');
    log(`Token: ${authToken.substring(0, 20)}...`, 'blue');
    return true;
  } catch (error) {
    log('✗ Login failed', 'red');
    console.error(error.response?.data || error.message);
    return false;
  }
}

// Step 2: Get a test driver
async function getTestDriver() {
  logSection('Step 2: Get Test Driver');
  try {
    const response = await axios.get(`${BASE_URL}/drivers`, {
      headers: { Authorization: `Bearer ${authToken}` }
    });
    
    const activeDriver = response.data.data.find(d => d.isActive);
    if (!activeDriver) {
      log('✗ No active driver found', 'red');
      return false;
    }
    
    testDriverId = activeDriver._id;
    log('✓ Test driver found', 'green');
    log(`Driver: ${activeDriver.name} (${activeDriver.phoneNumber})`, 'blue');
    log(`Driver ID: ${testDriverId}`, 'blue');
    return true;
  } catch (error) {
    log('✗ Failed to get driver', 'red');
    console.error(error.response?.data || error.message);
    return false;
  }
}

// Step 3: Get unassigned pick lists
async function getUnassignedPickLists() {
  logSection('Step 3: Get Unassigned Pick Lists');
  try {
    const response = await axios.get(`${BASE_URL}/dispatches/unassigned-picklists`, {
      headers: { Authorization: `Bearer ${authToken}` }
    });
    
    const pickLists = response.data.data;
    log(`✓ Found ${pickLists.length} unassigned pick lists`, 'green');
    
    if (pickLists.length > 0) {
      const pickList = pickLists[0];
      testPickListId = pickList._id;
      log('\nFirst Unassigned Pick List:', 'blue');
      log(`  Pick List Number: ${pickList.pickListNumber}`);
      log(`  Vehicle: ${pickList.vehicleNumber}`);
      log(`  Route: ${pickList.route}`);
      log(`  RGB Crates: ${pickList.rgbCratesLoaded}`);
      log(`  Total Qty: ${pickList.totalLoQty}`);
      log(`  Expected Total: ₹${pickList.expectedTotal?.toFixed(2) || 'N/A'}`);
      log(`  Pick List ID: ${testPickListId}`, 'blue');
      return true;
    } else {
      log('⚠ No unassigned pick lists available', 'yellow');
      log('  You may need to upload a pick list PDF first', 'yellow');
      return false;
    }
  } catch (error) {
    log('✗ Failed to get unassigned pick lists', 'red');
    console.error(error.response?.data || error.message);
    return false;
  }
}

// Step 4: Get test products for manual dispatch
async function getTestProducts() {
  logSection('Step 4: Get Test Products');
  try {
    const response = await axios.get(`${BASE_URL}/products?limit=3`, {
      headers: { Authorization: `Bearer ${authToken}` }
    });
    
    const products = response.data.data.filter(p => p.isActive);
    log(`✓ Found ${products.length} active products`, 'green');
    
    const testProducts = products.slice(0, 2).map(p => ({
      productId: p._id,
      productName: p.name,
      quantity: Math.floor(Math.random() * 50) + 10,
      pricePerUnit: p.sellingPrice || 50
    }));
    
    log('\nTest Products:', 'blue');
    testProducts.forEach((p, i) => {
      log(`  ${i + 1}. ${p.productName}`);
      log(`     Qty: ${p.quantity}, Price: ₹${p.pricePerUnit}`);
    });
    
    return testProducts;
  } catch (error) {
    log('✗ Failed to get products', 'red');
    console.error(error.response?.data || error.message);
    return [];
  }
}

// Test 1: Create Pick List Dispatch
async function testPickListDispatch() {
  logSection('TEST 1: Create Pick List Dispatch');
  
  if (!testPickListId) {
    log('⚠ Skipping - No unassigned pick list available', 'yellow');
    return null;
  }
  
  try {
    log('Creating pick list dispatch...', 'blue');
    const response = await axios.post(
      `${BASE_URL}/dispatches/picklist`,
      {
        pickListId: testPickListId,
        driverId: testDriverId
      },
      {
        headers: { Authorization: `Bearer ${authToken}` }
      }
    );
    
    const dispatch = response.data.data;
    log('✓ Pick List Dispatch Created Successfully!', 'green');
    log('\nDispatch Details:', 'blue');
    log(`  Dispatch Number: ${dispatch.dispatchNumber}`);
    log(`  Dispatch Type: ${dispatch.dispatchType}`);
    log(`  Total Stock Value: ₹${dispatch.totalStockValue?.toFixed(2) || 'N/A'}`);
    log(`  Vehicle: ${dispatch.vehicleNumber || 'N/A'}`);
    log(`  Route: ${dispatch.routeName || 'N/A'}`);
    log(`  Status: ${dispatch.status}`);
    log(`  Created At: ${new Date(dispatch.createdAt).toLocaleString()}`);
    
    return dispatch._id;
  } catch (error) {
    log('✗ Failed to create pick list dispatch', 'red');
    console.error(error.response?.data || error.message);
    return null;
  }
}

// Test 2: Create Manual Dispatch
async function testManualDispatch(testProducts) {
  logSection('TEST 2: Create Manual Dispatch');
  
  if (testProducts.length === 0) {
    log('⚠ Skipping - No test products available', 'yellow');
    return null;
  }
  
  try {
    log('Creating manual dispatch...', 'blue');
    
    const manualItems = testProducts.map(p => ({
      productId: p.productId,
      quantity: p.quantity,
      pricePerUnit: p.pricePerUnit
    }));
    
    const response = await axios.post(
      `${BASE_URL}/dispatches/manual`,
      {
        driverId: testDriverId,
        items: manualItems,
        vehicleNumber: 'MH01TEST9999',
        routeName: 'Test Route - Emergency',
        notes: 'Test manual dispatch created by automated script'
      },
      {
        headers: { Authorization: `Bearer ${authToken}` }
      }
    );
    
    const dispatch = response.data.data;
    log('✓ Manual Dispatch Created Successfully!', 'green');
    log('\nDispatch Details:', 'blue');
    log(`  Dispatch Number: ${dispatch.dispatchNumber}`);
    log(`  Dispatch Type: ${dispatch.dispatchType}`);
    log(`  Total Stock Value: ₹${dispatch.totalStockValue?.toFixed(2) || 'N/A'}`);
    log(`  Vehicle: ${dispatch.vehicleNumber}`);
    log(`  Route: ${dispatch.routeName}`);
    log(`  Manual Items Count: ${dispatch.manualItems?.length || 0}`);
    log(`  Status: ${dispatch.status}`);
    
    if (dispatch.manualItems) {
      log('\n  Manual Items:', 'blue');
      dispatch.manualItems.forEach((item, i) => {
        log(`    ${i + 1}. ${item.productName}`);
        log(`       Qty: ${item.quantity}, Value: ₹${item.totalValue?.toFixed(2)}`);
      });
    }
    
    return dispatch._id;
  } catch (error) {
    log('✗ Failed to create manual dispatch', 'red');
    console.error(error.response?.data || error.message);
    return null;
  }
}

// Test 3: Create Hybrid Dispatch
async function testHybridDispatch(testProducts) {
  logSection('TEST 3: Create Hybrid Dispatch');
  
  // Get a fresh unassigned pick list for hybrid test
  try {
    const response = await axios.get(`${BASE_URL}/dispatches/unassigned-picklists`, {
      headers: { Authorization: `Bearer ${authToken}` }
    });
    
    const pickLists = response.data.data;
    if (pickLists.length === 0) {
      log('⚠ Skipping - No unassigned pick list available for hybrid dispatch', 'yellow');
      return null;
    }
    
    const hybridPickListId = pickLists[0]._id;
    
    if (testProducts.length === 0) {
      log('⚠ Skipping - No test products available for additional items', 'yellow');
      return null;
    }
    
    log('Creating hybrid dispatch...', 'blue');
    
    const additionalItems = testProducts.slice(0, 1).map(p => ({
      productId: p.productId,
      quantity: Math.floor(Math.random() * 20) + 5,
      pricePerUnit: p.pricePerUnit
    }));
    
    const hybridResponse = await axios.post(
      `${BASE_URL}/dispatches/hybrid`,
      {
        driverId: testDriverId,
        pickListId: hybridPickListId,
        additionalItems: additionalItems,
        notes: 'Test hybrid dispatch: pick list + extra items'
      },
      {
        headers: { Authorization: `Bearer ${authToken}` }
      }
    );
    
    const dispatch = hybridResponse.data.data;
    log('✓ Hybrid Dispatch Created Successfully!', 'green');
    log('\nDispatch Details:', 'blue');
    log(`  Dispatch Number: ${dispatch.dispatchNumber}`);
    log(`  Dispatch Type: ${dispatch.dispatchType}`);
    log(`  Total Stock Value: ₹${dispatch.totalStockValue?.toFixed(2) || 'N/A'}`);
    log(`  Vehicle: ${dispatch.vehicleNumber || 'N/A'}`);
    log(`  Route: ${dispatch.routeName || 'N/A'}`);
    log(`  Pick List ID: ${dispatch.pickListId}`);
    log(`  Additional Items Count: ${dispatch.manualItems?.length || 0}`);
    log(`  Status: ${dispatch.status}`);
    
    if (dispatch.manualItems) {
      log('\n  Additional Manual Items:', 'blue');
      dispatch.manualItems.forEach((item, i) => {
        log(`    ${i + 1}. ${item.productName}`);
        log(`       Qty: ${item.quantity}, Value: ₹${item.totalValue?.toFixed(2)}`);
      });
    }
    
    return dispatch._id;
  } catch (error) {
    log('✗ Failed to create hybrid dispatch', 'red');
    console.error(error.response?.data || error.message);
    return null;
  }
}

// Test 4: Get Driver Active Dispatches (Detailed)
async function testDriverActiveDispatches() {
  logSection('TEST 4: Get Driver Active Dispatches (Detailed View)');
  
  try {
    log('Fetching driver active dispatches...', 'blue');
    const response = await axios.get(
      `${BASE_URL}/dispatches/driver/${testDriverId}/detailed`,
      {
        headers: { Authorization: `Bearer ${authToken}` }
      }
    );
    
    const dispatches = response.data.data;
    log(`✓ Found ${dispatches.length} active dispatches for driver`, 'green');
    
    dispatches.forEach((dispatch, i) => {
      log(`\n--- Dispatch ${i + 1} ---`, 'blue');
      log(`  Dispatch Number: ${dispatch.dispatchNumber}`);
      log(`  Source: ${dispatch.source}`, 'yellow');
      log(`  Dispatch Type: ${dispatch.dispatchType}`);
      log(`  Total Value: ₹${dispatch.totalStockValue?.toFixed(2) || 'N/A'}`);
      log(`  Status: ${dispatch.status}`);
      
      if (dispatch.pickList) {
        log(`  Pick List Number: ${dispatch.pickList.pickListNumber}`);
        log(`  RGB Crates: ${dispatch.pickList.rgbCratesLoaded}`);
        log(`  Vehicle: ${dispatch.pickList.vehicleNumber}`);
      }
      
      if (dispatch.manualItems && dispatch.manualItems.length > 0) {
        log(`  Manual Items: ${dispatch.manualItems.length} products`);
      }
      
      log(`  Total Manual Items: ${dispatch.totalManualItems || 0}`);
      log(`  Total Manual Value: ₹${dispatch.totalManualValue?.toFixed(2) || '0.00'}`);
    });
    
    return true;
  } catch (error) {
    log('✗ Failed to get driver dispatches', 'red');
    console.error(error.response?.data || error.message);
    return false;
  }
}

// Test 5: Verify pick list assignment prevention
async function testDuplicateAssignment() {
  logSection('TEST 5: Verify Duplicate Pick List Assignment Prevention');
  
  if (!testPickListId) {
    log('⚠ Skipping - No pick list ID available', 'yellow');
    return;
  }
  
  try {
    log('Attempting to assign already-assigned pick list...', 'blue');
    await axios.post(
      `${BASE_URL}/dispatches/picklist`,
      {
        pickListId: testPickListId,
        driverId: testDriverId
      },
      {
        headers: { Authorization: `Bearer ${authToken}` }
      }
    );
    
    log('✗ FAILED: Duplicate assignment was allowed (should have been prevented)', 'red');
  } catch (error) {
    if (error.response?.status === 400 && error.response?.data?.message?.includes('already assigned')) {
      log('✓ Duplicate assignment correctly prevented!', 'green');
      log(`  Error Message: ${error.response.data.message}`, 'blue');
    } else {
      log('✗ Unexpected error', 'red');
      console.error(error.response?.data || error.message);
    }
  }
}

// Main test runner
async function runTests() {
  console.clear();
  logSection('🧪 THREE-WAY DISPATCH SYSTEM - TEST SUITE');
  log('Testing Pick List, Manual, and Hybrid dispatch creation\n', 'yellow');
  
  // Step 1: Login
  if (!await loginAsAdmin()) {
    log('\n❌ Tests aborted - Login failed', 'red');
    return;
  }
  
  // Step 2: Get test driver
  if (!await getTestDriver()) {
    log('\n❌ Tests aborted - No driver available', 'red');
    return;
  }
  
  // Step 3: Get unassigned pick lists
  await getUnassignedPickLists();
  
  // Step 4: Get test products
  const testProducts = await getTestProducts();
  
  // Run dispatch creation tests
  await testPickListDispatch();
  await testManualDispatch(testProducts);
  await testHybridDispatch(testProducts);
  
  // Verify driver can see all dispatches
  await testDriverActiveDispatches();
  
  // Test duplicate assignment prevention
  await testDuplicateAssignment();
  
  // Summary
  logSection('🎉 TEST SUITE COMPLETED');
  log('Review the results above to verify all dispatch types work correctly', 'green');
  log('\nNext Steps:', 'cyan');
  log('  1. Check admin dashboard to see created dispatches');
  log('  2. Open driver app to verify dispatch display');
  log('  3. Test status updates and collections');
}

// Run the tests
runTests().catch(error => {
  console.error('\n❌ Test suite failed:', error);
  process.exit(1);
});
