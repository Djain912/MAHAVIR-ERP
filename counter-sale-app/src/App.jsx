import { BrowserRouter as Router, Routes, Route, Navigate } from 'react-router-dom';
import { useState, useEffect } from 'react';
import Login from './pages/Login';
import OrderPage from './pages/OrderPage';
import MyOrders from './pages/MyOrders';
import AdminLogin from './pages/AdminLogin';
import AdminDashboard from './pages/AdminDashboard';
import AdminOrderDetail from './pages/AdminOrderDetail';
import AdminCreateOrder from './pages/AdminCreateOrder';

function App() {
  const [user, setUser] = useState(null);
  const [admin, setAdmin] = useState(null);

  // Load user and admin from localStorage on mount
  useEffect(() => {
    const savedUser = localStorage.getItem('counterSaleUser');
    if (savedUser) {
      setUser(JSON.parse(savedUser));
    }
    const savedAdmin = localStorage.getItem('counterSaleAdmin');
    if (savedAdmin) {
      setAdmin(JSON.parse(savedAdmin));
    }
  }, []);

  const handleLogin = (userData) => {
    setUser(userData);
    localStorage.setItem('counterSaleUser', JSON.stringify(userData));
  };

  const handleLogout = () => {
    setUser(null);
    localStorage.removeItem('counterSaleUser');
  };

  const handleAdminLogin = (adminData) => {
    setAdmin(adminData);
    localStorage.setItem('counterSaleAdmin', JSON.stringify(adminData));
  };

  const handleAdminLogout = () => {
    setAdmin(null);
    localStorage.removeItem('counterSaleAdmin');
  };

  return (
    <Router>
      <Routes>
        {/* Customer Routes */}
        <Route 
          path="/login" 
          element={
            user ? <Navigate to="/my-orders" /> : <Login onLogin={handleLogin} />
          } 
        />
        <Route 
          path="/order" 
          element={
            user ? <OrderPage user={user} onLogout={handleLogout} /> : <Navigate to="/login" />
          } 
        />
        <Route 
          path="/my-orders" 
          element={
            user ? <MyOrders user={user} onLogout={handleLogout} /> : <Navigate to="/login" />
          } 
        />

        {/* Admin Routes */}
        <Route 
          path="/admin/login" 
          element={
            admin ? <Navigate to="/admin/dashboard" /> : <AdminLogin onAdminLogin={handleAdminLogin} />
          } 
        />
        <Route 
          path="/admin/dashboard" 
          element={
            admin ? <AdminDashboard admin={admin} onLogout={handleAdminLogout} /> : <Navigate to="/admin/login" />
          } 
        />
        <Route 
          path="/admin/create-order" 
          element={
            admin ? <AdminCreateOrder admin={admin} /> : <Navigate to="/admin/login" />
          } 
        />
        <Route 
          path="/admin/order/:orderId" 
          element={
            admin ? <AdminOrderDetail admin={admin} /> : <Navigate to="/admin/login" />
          } 
        />

        <Route path="/" element={user ? <Navigate to="/my-orders" /> : <Navigate to="/login" />} />
      </Routes>
    </Router>
  );
}

export default App;
