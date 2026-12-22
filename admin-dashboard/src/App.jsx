/**
 * Main App Component
 * Root component with routing
 */

import React, { lazy, Suspense } from 'react';
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { ToastContainer } from 'react-toastify';
import 'react-toastify/dist/ReactToastify.css';

// Auth
import { isAuthenticated } from './services/authService';

// Pages
const Login = lazy(() => import('./pages/Login'));
const Dashboard = lazy(() => import('./pages/DashboardEnhanced'));
const StockIntake = lazy(() => import('./pages/StockIntake'));
const DriverDispatch = lazy(() => import('./pages/DriverDispatch'));
const UserManagement = lazy(() => import('./pages/UserManagement'));
const Reports = lazy(() => import('./pages/ReportsNew'));
const RetailerManagement = lazy(() => import('./pages/RetailerManagement'));
const ProductManagement = lazy(() => import('./pages/ProductManagement'));
const WholesalerManagement = lazy(() => import('./pages/WholesalerManagement'));
const CashReconciliation = lazy(() => import('./pages/CashReconciliation'));
const PickListExtraction = lazy(() => import('./pages/PickListExtraction'));
const PickListManagement = lazy(() => import('./pages/PickListManagement'));
const DriverLoadBuilder = lazy(() => import('./pages/DriverLoadBuilder'));
const IndependentLoadAssignment = lazy(() => import('./pages/IndependentLoadAssignment'));
const DriverLoadManagement = lazy(() => import('./pages/DriverLoadManagement'));
const RGBReconciliation = lazy(() => import('./pages/RGBReconciliation'));
const ChequeManagement = lazy(() => import('./pages/ChequeManagement'));
const CreditManagement = lazy(() => import('./pages/CreditManagement'));
const CreditAnalytics = lazy(() => import('./pages/CreditAnalytics'));
const CreditCollections = lazy(() => import('./pages/CreditCollections'));
const CashCollections = lazy(() => import('./pages/CashCollections'));
const AttendanceMarking = lazy(() => import('./pages/AttendanceMarking'));
const SalaryManagement = lazy(() => import('./pages/SalaryManagement'));
const SalaryManagementNew = lazy(() => import('./pages/SalaryManagementNew'));
const ExpenseTracking = lazy(() => import('./pages/ExpenseTracking'));
const CounterSales = lazy(() => import('./pages/CounterSales'));
const DriverCollectionsManagement = lazy(() => import('./pages/DriverCollectionsManagement'));
const CollectionDetails = lazy(() => import('./pages/CollectionDetails'));
const DriverPerformanceReport = lazy(() => import('./pages/DriverPerformanceReport'));
const BusinessAnalytics = lazy(() => import('./pages/BusinessAnalyticsNew'));
const BusinessAnalyticsOld = lazy(() => import('./pages/BusinessAnalytics'));
const CustomerPricing = lazy(() => import('./pages/CustomerPricing'));
const EmployeeManagement = lazy(() => import('./pages/EmployeeManagement'));
const ExecutiveHome = lazy(() => import('./pages/ExecutiveHome'));
const ExecutiveAnalyticsDetail = lazy(() => import('./pages/ExecutiveAnalyticsDetail'));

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
      <Suspense fallback={<div className="flex min-h-[50vh] items-center justify-center text-sm font-semibold text-slate-500">Loading page...</div>}>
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
          <Route path="credit-analytics" element={<CreditAnalytics />} />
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
      </Suspense>
    </BrowserRouter>
  );
}

export default App;
