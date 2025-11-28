import { BrowserRouter as Router, Routes, Route, Navigate } from 'react-router-dom';
import { useState, useEffect } from 'react';
import Login from './pages/Login';
import OrderPage from './pages/OrderPage';
import MyOrders from './pages/MyOrders';
import AdminLogin from './pages/AdminLogin';
import AdminDashboard from './pages/AdminDashboard';
import AdminOrderDetail from './pages/AdminOrderDetail';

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
    localStorage.setItem('counterSaleUser', JSON.parse(userData));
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
        <Route 
          path="/login" 
          element={
            user ? <Navigate to="/order" /> : <Login onLogin={handleLogin} />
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
        <Route path="/" element={<Navigate to="/login" />} />
      </Routes>
    </Router>
  );
}

export default App;
