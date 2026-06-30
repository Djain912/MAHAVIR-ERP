import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import axios from 'axios';
import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';

const MyOrders = ({ user, onLogout }) => {
  const navigate = useNavigate();
  const [orders, setOrders] = useState([]);
  const [loading, setLoading] = useState(true);
  const [expandedOrder, setExpandedOrder] = useState(null);
  const [filter, setFilter] = useState('all'); // all, pending, approved, paid
  const [showProfile, setShowProfile] = useState(false);

  useEffect(() => {
    fetchOrders();
  }, []);

  const fetchOrders = async () => {
    try {
      const response = await axios.get(`/api/counter-sale/orders/customer/${user.customerId}`);
      setOrders(response.data.orders);
    } catch (err) {
      console.error('Error fetching orders:', err);
    } finally {
      setLoading(false);
    }
  };

  const getStatusConfig = (order) => {
    if (order.paymentStatus === 'Paid') {
      return { label: 'Paid', bg: 'bg-emerald-500', textColor: 'text-emerald-600', icon: '✓' };
    }
    if (order.status === 'Approved') {
      return { label: 'Pay Now', bg: 'bg-amber-500', textColor: 'text-amber-600', icon: '₹' };
    }
    return { label: 'Pending', bg: 'bg-gray-400', textColor: 'text-gray-500', icon: '○' };
  };

  const handleCancelOrder = async (orderId) => {
    if (!confirm('Cancel this order?')) return;
    try {
      await axios.delete(`/api/counter-sale/orders/${orderId}`);
      fetchOrders();
    } catch (err) {
      console.error('Error canceling order:', err);
    }
  };

  const filteredOrders = orders.filter(order => {
    if (filter === 'all') return true;
    if (filter === 'pending') return order.status === 'Pending';
    if (filter === 'approved') return order.status === 'Approved' && order.paymentStatus !== 'Paid';
    if (filter === 'paid') return order.paymentStatus === 'Paid';
    return true;
  });

  const totalStats = {
    total: orders.length,
    totalAmount: orders.reduce((sum, o) => sum + (o.totalAmount || 0), 0),
    pending: orders.filter(o => o.status === 'Pending').length,
    pendingAmount: orders.filter(o => o.status === 'Pending').reduce((sum, o) => sum + (o.totalAmount || 0), 0),
    toPay: orders.filter(o => o.status === 'Approved' && o.paymentStatus !== 'Paid').length,
    toPayAmount: orders.filter(o => o.status === 'Approved' && o.paymentStatus !== 'Paid').reduce((sum, o) => sum + (o.totalAmount || 0), 0),
    paid: orders.filter(o => o.paymentStatus === 'Paid').length,
    paidAmount: orders.filter(o => o.paymentStatus === 'Paid').reduce((sum, o) => sum + (o.totalAmount || 0), 0)
  };

  const handleDownloadPDF = (order) => {
    try {
      const doc = new jsPDF({
        orientation: 'portrait',
        unit: 'mm',
        format: 'a4'
      });

      const today = new Date().toLocaleString('en-IN', {
        day: '2-digit', month: '2-digit', year: 'numeric',
        hour: '2-digit', minute: '2-digit', second: '2-digit',
        hour12: true
      });

      const orderDateTime = new Date(order.createdAt).toLocaleString('en-IN', {
        day: '2-digit', month: '2-digit', year: 'numeric',
        hour: '2-digit', minute: '2-digit',
        hour12: true
      });

      // Header Info
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(16);
      doc.setTextColor(30, 41, 59);
      doc.text('MAHAVIR ENTERPRISE', 14, 15);

      doc.setFontSize(9);
      doc.setFont('helvetica', 'normal');
      doc.setTextColor(100, 116, 139);
      doc.text('Your Trusted Coca-Cola Distributor', 14, 20);

      doc.setFont('helvetica', 'bold');
      doc.setFontSize(11);
      doc.setTextColor(30, 41, 59);
      doc.text('COUNTER SALE INVOICE', 14, 26);

      // Metadata Box
      doc.setFillColor(248, 250, 252);
      doc.setDrawColor(226, 232, 240);
      doc.rect(14, 30, 182, 16, 'FD');

      doc.setFont('helvetica', 'bold');
      doc.setFontSize(8.5);
      doc.setTextColor(30, 41, 59);
      doc.text(`Invoice No: ${order.orderNumber || '-'}`, 18, 35);
      doc.text(`Date & Time: ${orderDateTime}`, 75, 35);
      doc.text(`Type: ${order.customerType || 'Customer'}`, 140, 35);

      doc.text(`BILL TO: ${order.customerName || '-'}`, 18, 41);
      doc.text(`Phone: ${order.customerPhone || '-'}`, 140, 41);

      const tableData = order.items.map((item, idx) => {
        const qty = parseFloat(item.quantity) || 0;
        const price = item.pricePerUnit || 0;
        const packSz = item.packSize || 12;
        const boxes = Math.floor(qty);
        const pieces = Math.round((qty - boxes) * 100);
        const amount = price > 0 ? (boxes * price + pieces * (price / packSz)) : 0;

        const qtyDisplay = qty % 1 === 0 ? String(qty) : qty.toFixed(2);

        return [
          idx + 1,
          item.productCode || '-',
          item.productName || 'Product',
          qtyDisplay,
          `Rs. ${Math.round(price).toLocaleString('en-IN')}`,
          `Rs. ${Math.round(amount).toLocaleString('en-IN')}`
        ];
      });

      autoTable(doc, {
        startY: 50,
        head: [['#', 'Code', 'Product Name', 'Qty', 'Price', 'Amount']],
        body: tableData,
        theme: 'striped',
        headStyles: {
          fillColor: [30, 41, 59],
          textColor: [255, 255, 255],
          fontSize: 8.5,
          cellPadding: 2
        },
        columnStyles: {
          0: { cellWidth: 10, halign: 'center' },
          1: { cellWidth: 25 },
          2: { cellWidth: 77 },
          3: { cellWidth: 15, halign: 'center' },
          4: { cellWidth: 25, halign: 'right' },
          5: { cellWidth: 30, halign: 'right' }
        },
        styles: {
          fontSize: 8.5,
          cellPadding: 2,
          valign: 'middle'
        }
      });

      const finalY = doc.lastAutoTable.finalY + 8;
      const totalItems = order.items.length;
      const totalQty = order.items.reduce((sum, item) => sum + (parseFloat(item.quantity) || 0), 0);
      const totalQtyDisplay = totalQty % 1 === 0 ? String(totalQty) : totalQty.toFixed(2);
      const grandTotal = order.totalAmount || 0;

      doc.setFont('helvetica', 'normal');
      doc.setFontSize(9);
      doc.setTextColor(71, 85, 105);
      doc.text(`Total Items: ${totalItems}   |   Total Qty: ${totalQtyDisplay}`, 14, finalY);

      doc.setFont('helvetica', 'bold');
      doc.setFontSize(10.5);
      doc.setTextColor(30, 41, 59);
      doc.text(`GRAND TOTAL: Rs. ${Math.round(grandTotal).toLocaleString('en-IN')}`, 14, finalY + 6);

      let statusLabel = 'CREDIT - UNPAID';
      let statusColor = [220, 38, 38]; // Red
      if (order.paymentStatus === 'Paid') {
        statusLabel = 'PAID - COMPLETED';
        statusColor = [16, 185, 129]; // Green
      } else if (order.status === 'Approved') {
        statusLabel = 'CREDIT - UNPAID';
        statusColor = [220, 38, 38]; // Unpaid
      } else if (order.status === 'Pending') {
        statusLabel = 'PENDING - UNPAID';
        statusColor = [100, 116, 139]; // Slate
      }

      doc.setFillColor(...statusColor);
      doc.rect(14, finalY + 10, 45, 6, 'F');
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(8);
      doc.setTextColor(255, 255, 255);
      doc.text(statusLabel, 18, finalY + 14);

      if (order.description) {
        doc.setFont('helvetica', 'normal');
        doc.setFontSize(9);
        doc.setTextColor(71, 85, 105);
        doc.text(`Note: ${order.description}`, 14, finalY + 22);
      }

      const footerY = doc.internal.pageSize.getHeight() - 12;
      doc.setLineWidth(0.2);
      doc.setDrawColor(226, 232, 240);
      doc.line(14, footerY - 4, 196, footerY - 4);

      doc.setFont('helvetica', 'normal');
      doc.setFontSize(7.5);
      doc.setTextColor(148, 163, 184);
      doc.text(`Thank you for your business!  |  Generated: ${today}`, 14, footerY);

      doc.save(`Counter_Sale_Invoice_${order.orderNumber || order._id}.pdf`);
    } catch (err) {
      console.error('Failed to generate invoice PDF:', err);
      alert('Failed to generate PDF');
    }
  };

  return (
    <div className="min-h-screen bg-gray-100 pb-20">
      {/* Clean Header */}
      <header className="bg-white border-b border-gray-200 sticky top-0 z-50 safe-area-top">
        <div className="px-4 py-3">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-3">
              <div className="w-9 h-9 bg-gray-900 rounded-full flex items-center justify-center">
                <span className="text-white font-semibold text-sm">
                  {user.name?.charAt(0)?.toUpperCase() || 'U'}
                </span>
              </div>
              <div>
                <h1 className="text-base font-semibold text-gray-900">My Orders</h1>
                <p className="text-xs text-gray-500">{user.name}</p>
              </div>
            </div>
            <button
              onClick={onLogout}
              className="p-2 text-gray-400 hover:text-gray-600 hover:bg-gray-100 rounded-lg transition-colors"
            >
              <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M17 16l4-4m0 0l-4-4m4 4H7m6 4v1a3 3 0 01-3 3H6a3 3 0 01-3-3V7a3 3 0 013-3h4a3 3 0 013 3v1" />
              </svg>
            </button>
          </div>
        </div>

        {/* Filter Pills */}
        <div className="px-4 pb-3">
          <div className="flex gap-2 overflow-x-auto hide-scrollbar -mx-4 px-4">
            {[
              { key: 'all', label: 'All', count: totalStats.total, amount: totalStats.totalAmount },
              { key: 'pending', label: 'Pending', count: totalStats.pending, amount: totalStats.pendingAmount },
              { key: 'approved', label: 'To Pay', count: totalStats.toPay, amount: totalStats.toPayAmount, highlight: totalStats.toPay > 0 },
              { key: 'paid', label: 'Completed', count: totalStats.paid, amount: totalStats.paidAmount },
            ].map(item => (
              <button
                key={item.key}
                onClick={() => setFilter(item.key)}
                className={`flex-shrink-0 px-3 py-1.5 rounded-full text-xs font-medium transition-all ${
                  filter === item.key
                    ? 'bg-gray-900 text-white'
                    : item.highlight
                    ? 'bg-amber-100 text-amber-700 border border-amber-200'
                    : 'bg-gray-100 text-gray-600'
                }`}
              >
                {item.label} ({item.count}) - ₹{Math.round(item.amount).toLocaleString('en-IN')}
              </button>
            ))}
          </div>
        </div>
      </header>

      {/* Orders List */}
      <main className="px-4 py-3">
        {loading ? (
          <div className="flex flex-col items-center justify-center py-20">
            <div className="w-8 h-8 border-2 border-gray-200 border-t-gray-900 rounded-full animate-spin"></div>
            <p className="mt-3 text-sm text-gray-500">Loading...</p>
          </div>
        ) : filteredOrders.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-20">
            <div className="w-16 h-16 bg-gray-200 rounded-2xl flex items-center justify-center mb-4">
              <svg className="w-8 h-8 text-gray-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
              </svg>
            </div>
            <p className="text-gray-900 font-medium">No orders yet</p>
            <p className="text-sm text-gray-500 mt-1">Create your first order below</p>
          </div>
        ) : (
          <div className="space-y-2.5">
            {filteredOrders.map(order => {
              const status = getStatusConfig(order);
              const isExpanded = expandedOrder === order._id;
              const totalItems = order.items.reduce((sum, item) => sum + (parseFloat(item.quantity) || 0), 0);
              const totalItemsDisplay = totalItems % 1 === 0 ? String(totalItems) : totalItems.toFixed(2);
              
              return (
                <div 
                  key={order._id} 
                  className="bg-white rounded-xl overflow-hidden shadow-sm border border-gray-100"
                >
                  {/* Order Header */}
                  <div 
                    onClick={() => setExpandedOrder(isExpanded ? null : order._id)}
                    className="p-3.5 cursor-pointer active:bg-gray-50 transition-colors"
                  >
                    <div className="flex items-start justify-between">
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-2 mb-1">
                          <span className="font-semibold text-gray-900 text-sm">#{order.orderNumber}</span>
                          <span className={`px-2 py-0.5 rounded-full text-[10px] font-semibold text-white ${status.bg}`}>
                            {status.icon} {status.label}
                          </span>
                        </div>
                        <div className="flex items-center gap-2 text-xs text-gray-500">
                          <span>
                            {new Date(order.createdAt).toLocaleDateString('en-IN', {
                              day: 'numeric', month: 'short'
                            })}
                          </span>
                          <span>•</span>
                          <span>{totalItemsDisplay} item{totalItems !== 1 ? 's' : ''}</span>
                        </div>
                      </div>
                      <div className="flex items-center gap-2">
                        {order.totalAmount > 0 && (
                          <span className="font-bold text-gray-900">₹{order.totalAmount.toFixed(0)}</span>
                        )}
                        <svg 
                          className={`w-4 h-4 text-gray-400 transition-transform ${isExpanded ? 'rotate-180' : ''}`} 
                          fill="none" stroke="currentColor" viewBox="0 0 24 24"
                        >
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
                        </svg>
                      </div>
                    </div>
                  </div>

                  {/* Expanded Content */}
                  {isExpanded && (
                    <div className="border-t border-gray-100">
                      {/* Description (if any) */}
                      {order.description && (
                        <div className="px-3.5 py-2.5 bg-amber-50 flex items-start gap-2 border-b border-gray-100">
                          <svg className="w-3.5 h-3.5 text-amber-500 flex-shrink-0 mt-0.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
                          </svg>
                          <p className="text-xs text-gray-700">{order.description}</p>
                        </div>
                      )}
                      {/* Items List */}
                      <div className="px-3.5 py-2.5 bg-gray-50/50">
                        {order.items.map((item, idx) => (
                          <div key={idx} className="flex justify-between items-center py-2 border-b border-gray-100/80 last:border-0">
                            <div className="flex-1 min-w-0 pr-3">
                              <p className="text-sm text-gray-800 truncate">{item.productName || 'Product'}</p>
                              {item.productCode && (
                                <p className="text-[10px] text-gray-400">{item.productCode}</p>
                              )}
                            </div>
                            <div className="text-right flex-shrink-0">
                              {order.status === 'Approved' && item.pricePerUnit ? (() => {
                                const qty = parseFloat(item.quantity) || 0;
                                const price = item.pricePerUnit || 0;
                                const packSz = item.packSize || 12;
                                const boxes = Math.floor(qty);
                                const pieces = Math.round((qty - boxes) * 100);
                                const amount = boxes * price + pieces * (price / packSz);
                                const qtyDisplay = qty % 1 === 0 ? String(qty) : qty.toFixed(2);
                                return (
                                  <>
                                    <p className="text-sm font-medium text-gray-900">₹{amount.toFixed(0)}</p>
                                    <p className="text-[10px] text-gray-400">₹{price} × {qtyDisplay}</p>
                                  </>
                                );
                              })() : (
                                <p className="text-sm text-gray-600">×{(() => { const q = parseFloat(item.quantity) || 0; return q % 1 === 0 ? String(q) : q.toFixed(2); })()}</p>
                              )}
                            </div>
                          </div>
                        ))}
                      </div>

                      {/* Total + Actions */}
                      <div className="px-3.5 py-3 bg-white">
                        {order.status === 'Approved' && order.totalAmount && (
                          <div className="flex justify-between items-center mb-3 pb-3 border-b border-gray-100">
                            <span className="text-sm text-gray-600">Total</span>
                            <span className="text-lg font-bold text-gray-900">₹{order.totalAmount.toFixed(0)}</span>
                          </div>
                        )}

                        {/* Action Buttons */}
                        {order.status === 'Pending' && (
                          <div className="flex gap-2">
                            <button
                              onClick={(e) => { e.stopPropagation(); navigate('/order', { state: { editOrder: order } }); }}
                              className="flex-1 py-2.5 bg-gray-900 text-white rounded-lg text-sm font-medium active:scale-[0.98] transition-transform"
                            >
                              Edit Order
                            </button>
                            <button
                              onClick={(e) => { e.stopPropagation(); handleCancelOrder(order._id); }}
                              className="px-4 py-2.5 bg-gray-100 text-gray-600 rounded-lg text-sm font-medium active:bg-gray-200 transition-colors"
                            >
                              Cancel
                            </button>
                          </div>
                        )}

                        {order.status === 'Approved' && order.paymentStatus !== 'Paid' && (
                          <div className="flex items-center justify-center gap-2 py-2 bg-amber-50 rounded-lg">
                            <span className="text-amber-600 text-xs font-medium">⏳ Pay at store counter</span>
                          </div>
                        )}

                        {order.paymentStatus === 'Paid' && (
                          <div className="flex items-center justify-center gap-1.5 py-2 bg-emerald-50 rounded-lg">
                            <svg className="w-4 h-4 text-emerald-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5} d="M5 13l4 4L19 7" />
                            </svg>
                            <span className="text-emerald-600 text-xs font-medium">Payment Complete</span>
                          </div>
                        )}

                        {/* Download PDF Button */}
                        <div className="mt-3 pt-3 border-t border-gray-100">
                          <button
                            onClick={(e) => { e.stopPropagation(); handleDownloadPDF(order); }}
                            className="w-full py-2 bg-indigo-50 hover:bg-indigo-100 text-indigo-700 rounded-lg text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors border border-indigo-100"
                          >
                            <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-4l-4 4m0 0l-4-4m4 4V4" />
                            </svg>
                            Download Bill PDF
                          </button>
                        </div>
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </main>

      {/* Profile Sheet */}
      {showProfile && (
        <div 
          className="fixed inset-0 bg-black/40 backdrop-blur-sm z-50"
          onClick={() => setShowProfile(false)}
        >
          <div 
            className="absolute bottom-0 left-0 right-0 bg-white rounded-t-2xl safe-area-bottom animate-slide-up"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex justify-center pt-2 pb-1">
              <div className="w-8 h-1 bg-gray-300 rounded-full"></div>
            </div>
            
            {/* Profile Info */}
            <div className="px-5 py-4 border-b border-gray-100">
              <div className="flex items-center gap-3">
                <div className="w-12 h-12 bg-gray-900 rounded-full flex items-center justify-center">
                  <span className="text-white font-bold text-lg">{user.name?.charAt(0)?.toUpperCase() || 'U'}</span>
                </div>
                <div>
                  <h2 className="text-lg font-semibold text-gray-900">{user.name}</h2>
                  <p className="text-sm text-gray-500">{user.phone}</p>
                </div>
              </div>
            </div>

            {/* Quick Stats */}
            <div className="px-5 py-4 grid grid-cols-3 gap-4 border-b border-gray-100">
              <div className="text-center">
                <p className="text-xl font-bold text-gray-900">{totalStats.total}</p>
                <p className="text-[10px] text-gray-500 uppercase">Orders</p>
              </div>
              <div className="text-center">
                <p className="text-xl font-bold text-emerald-600">{totalStats.paid}</p>
                <p className="text-[10px] text-gray-500 uppercase">Completed</p>
              </div>
              <div className="text-center">
                <p className="text-xl font-bold text-amber-600">{totalStats.toPay}</p>
                <p className="text-[10px] text-gray-500 uppercase">Pending</p>
              </div>
            </div>

            {/* Actions */}
            <div className="p-4 space-y-2">
              <button
                onClick={() => { setShowProfile(false); navigate('/order'); }}
                className="w-full flex items-center gap-3 p-3 bg-gray-50 hover:bg-gray-100 rounded-xl transition-colors"
              >
                <div className="w-9 h-9 bg-gray-900 rounded-full flex items-center justify-center">
                  <svg className="w-4 h-4 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5} d="M12 4v16m8-8H4" />
                  </svg>
                </div>
                <span className="font-medium text-gray-900">New Order</span>
                <svg className="w-4 h-4 text-gray-400 ml-auto" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5l7 7-7 7" />
                </svg>
              </button>

              <button
                onClick={() => { setShowProfile(false); onLogout(); }}
                className="w-full flex items-center gap-3 p-3 hover:bg-red-50 rounded-xl transition-colors"
              >
                <div className="w-9 h-9 bg-red-100 rounded-full flex items-center justify-center">
                  <svg className="w-4 h-4 text-red-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M17 16l4-4m0 0l-4-4m4 4H7m6 4v1a3 3 0 01-3 3H6a3 3 0 01-3-3V7a3 3 0 013-3h4a3 3 0 013 3v1" />
                  </svg>
                </div>
                <span className="font-medium text-red-600">Logout</span>
              </button>
            </div>

            <div className="px-4 pb-4">
              <button
                onClick={() => setShowProfile(false)}
                className="w-full py-2.5 bg-gray-100 text-gray-700 rounded-xl text-sm font-medium"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Bottom Navigation - Minimal */}
      <nav className="fixed bottom-0 left-0 right-0 bg-white border-t border-gray-200 safe-area-bottom z-40">
        <div className="flex items-center justify-around py-2">
          <button
            onClick={() => navigate('/my-orders')}
            className="flex flex-col items-center py-1 px-6 text-gray-900"
          >
            <svg className="w-5 h-5" fill="currentColor" viewBox="0 0 24 24">
              <path d="M19 3H5c-1.1 0-2 .9-2 2v14c0 1.1.9 2 2 2h14c1.1 0 2-.9 2-2V5c0-1.1-.9-2-2-2zm0 16H5V5h14v14zM7 10h2v7H7zm4-3h2v10h-2zm4 6h2v4h-2z"/>
            </svg>
            <span className="text-[10px] mt-0.5 font-medium">Orders</span>
          </button>

          <button
            onClick={() => navigate('/order')}
            className="flex items-center justify-center w-12 h-12 bg-gray-900 rounded-full -mt-5 shadow-lg active:scale-95 transition-transform"
          >
            <svg className="w-6 h-6 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5} d="M12 4v16m8-8H4" />
            </svg>
          </button>

          <button
            onClick={() => setShowProfile(true)}
            className="flex flex-col items-center py-1 px-6 text-gray-400"
          >
            <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M16 7a4 4 0 11-8 0 4 4 0 018 0zM12 14a7 7 0 00-7 7h14a7 7 0 00-7-7z" />
            </svg>
            <span className="text-[10px] mt-0.5 font-medium">Account</span>
          </button>
        </div>
      </nav>
    </div>
  );
};

export default MyOrders;
