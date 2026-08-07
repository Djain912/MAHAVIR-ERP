/**
 * Main App Component
 * Root component with routing
 */

import React from 'react';
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { ToastContainer } from 'react-toastify';
import 'react-toastify/dist/ReactToastify.css';

// Auth
import { isAuthenticated } from './services/authService';

// Pages
import Login from './pages/Login';
import Dashboard from './pages/DashboardEnhanced';
import StockIntake from './pages/StockIntake';
import DriverDispatch from './pages/DriverDispatch';
import UserManagement from './pages/UserManagement';
import Reports from './pages/ReportsNew';
import RetailerManagement from './pages/RetailerManagement';
import ProductManagement from './pages/ProductManagement';
import WholesalerManagement from './pages/WholesalerManagement';
import CashReconciliation from './pages/CashReconciliation';
import PickListExtraction from './pages/PickListExtraction';
import PickListManagement from './pages/PickListManagement';
import DriverLoadBuilder from './pages/DriverLoadBuilder';
import IndependentLoadAssignment from './pages/IndependentLoadAssignment';
import DriverLoadManagement from './pages/DriverLoadManagement';
import RGBReconciliation from './pages/RGBReconciliation';
import ChequeManagement from './pages/ChequeManagement';
import CreditManagement from './pages/CreditManagement';
import CreditCollections from './pages/CreditCollections';
import CashCollections from './pages/CashCollections';
import AttendanceMarking from './pages/AttendanceMarking';
import SalaryManagement from './pages/SalaryManagement';
import SalaryManagementNew from './pages/SalaryManagementNew';
import ExpenseTracking from './pages/ExpenseTracking';
import CounterSales from './pages/CounterSales';
import DriverCollectionsManagement from './pages/DriverCollectionsManagement';
import CollectionDetails from './pages/CollectionDetails';
import DriverPerformanceReport from './pages/DriverPerformanceReport';
import BusinessAnalytics from './pages/BusinessAnalyticsNew';
import BusinessAnalyticsOld from './pages/BusinessAnalytics';
import CustomerPricing from './pages/CustomerPricing';
import EmployeeManagement from './pages/EmployeeManagement';
import ExecutiveHome from './pages/ExecutiveHome';
import ExecutiveAnalyticsDetail from './pages/ExecutiveAnalyticsDetail';

// Layout
import Layout from './components/Layout';
import DenomCalculator from './components/DenomCalculator';
import MultiplyCalculator from './components/MultiplyCalculator';

/**
 * Protected Route Component
 */
const ProtectedRoute = ({ children }) => {
  return isAuthenticated() ? children : <Navigate to="/login" replace />;
};

function App() {
  return (
    <BrowserRouter>
      <DenomCalculator />
      <MultiplyCalculator />
      <ToastContainer position="top-right" autoClose={3000} />
      <Routes>
        <Route path="/login" element={<Login />} />
        
        <Route
          path="/"
          element={
            <ProtectedRoute>
              <Layout />
            </ProtectedRoute>
          }
        >
          <Route index element={<Dashboard />} />
          <Route path="home" element={<ExecutiveHome />} />
          <Route path="home/analytics/:section" element={<ExecutiveAnalyticsDetail />} />
          <Route path="stock-intake" element={<StockIntake />} />
          <Route path="dispatch" element={<DriverDispatch />} />
          <Route path="users" element={<UserManagement />} />
          <Route path="retailers" element={<RetailerManagement />} />
          <Route path="wholesalers" element={<WholesalerManagement />} />
          <Route path="products" element={<ProductManagement />} />
          <Route path="cash-reconciliation" element={<CashReconciliation />} />
          <Route path="picklist-extraction" element={<PickListExtraction />} />
          <Route path="picklist-management" element={<PickListManagement />} />
          <Route path="driver-loads" element={<DriverLoadManagement />} />
          <Route path="driver-load-builder" element={<DriverLoadBuilder />} />
          <Route path="independent-loads" element={<IndependentLoadAssignment />} />
          <Route path="rgb-reconciliation" element={<RGBReconciliation />} />
          <Route path="cheques" element={<ChequeManagement />} />
          <Route path="credit-management" element={<CreditManagement />} />
          <Route path="credit-collections" element={<CreditCollections />} />
          <Route path="cash-collections" element={<CashCollections />} />
          <Route path="attendance" element={<AttendanceMarking />} />
          <Route path="salary" element={<SalaryManagementNew />} />
          <Route path="salary-new" element={<SalaryManagement />} />
          <Route path="expenses" element={<ExpenseTracking />} />
          <Route path="counter-sales" element={<CounterSales />} />
          <Route path="customer-pricing" element={<CustomerPricing />} />
          <Route path="driver-collections" element={<DriverCollectionsManagement />} />
          <Route path="collection-details/:collectionId" element={<CollectionDetails />} />
          <Route path="driver-performance" element={<DriverPerformanceReport />} />
          <Route path="reports" element={<Reports />} />
          <Route path="analytics" element={<BusinessAnalytics />} />
          <Route path="analytics-old" element={<BusinessAnalyticsOld />} />
          <Route path="employees" element={<EmployeeManagement />} />
          <Route path="collections/:collectionId" element={<CollectionDetails />} />
        
        </Route>
        
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </BrowserRouter>
  );
}

export default App;
