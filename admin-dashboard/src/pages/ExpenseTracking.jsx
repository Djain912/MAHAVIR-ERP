/**
 * Expense Tracking Page
 * Daily expense entry with cash denominations
 */

import { useState, useEffect } from 'react';
import { 
  createExpense, 
  getAllExpenses, 
  getDailySummary,
  approveExpense,
  rejectExpense,
  deleteExpense 
} from '../services/expenseService';
import Card from '../components/Card';
import Button from '../components/Button';
import Input from '../components/Input';
import Select from '../components/Select';
import Modal from '../components/Modal';
import Loading from '../components/Loading';

const EXPENSE_CATEGORIES = [
  'COIN',
  'TEA',
  'Loder Lunch',
  'Extra Loder',
  '10 LODER',
  'Office Supplies',
  'Transport',
  'Maintenance',
  'Utilities',
  'Salary Advance',
  'Petty Cash',
  'Other'
];

const PAYMENT_MODES = ['Cash', 'Bank Transfer', 'UPI', 'Cheque', 'Card'];

const DENOMINATION_FIELDS = [
  { key: 'note2000', label: '₹2000 Notes', value: 2000 },
  { key: 'note500', label: '₹500 Notes', value: 500 },
  { key: 'note200', label: '₹200 Notes', value: 200 },
  { key: 'note100', label: '₹100 Notes', value: 100 },
  { key: 'note50', label: '₹50 Notes', value: 50 },
  { key: 'note20', label: '₹20 Notes', value: 20 },
  { key: 'note10', label: '₹10 Notes', value: 10 },
  { key: 'coin10', label: '₹10 Coins', value: 10 },
  { key: 'coin5', label: '₹5 Coins', value: 5 },
  { key: 'coin2', label: '₹2 Coins', value: 2 },
  { key: 'coin1', label: '₹1 Coins', value: 1 }
];

export default function ExpenseTracking() {
  const [loading, setLoading] = useState(false);
  const [expenses, setExpenses] = useState([]);
  const [dailySummary, setDailySummary] = useState(null);
  const [showModal, setShowModal] = useState(false);
  const [selectedDate, setSelectedDate] = useState(new Date().toISOString().split('T')[0]);
  const [filterStatus, setFilterStatus] = useState('All');
  const [filterCategory, setFilterCategory] = useState('All');
  
  const [formData, setFormData] = useState({
    category: 'COIN',
    amount: '',
    description: '',
    paymentMode: 'Cash',
    date: new Date().toISOString().split('T')[0],
    denominations: {
      note2000: 0,
      note500: 0,
      note200: 0,
      note100: 0,
      note50: 0,
      note20: 0,
      note10: 0,
      coin10: 0,
      coin5: 0,
      coin2: 0,
      coin1: 0
    }
  });

  useEffect(() => {
    fetchExpenses();
    fetchDailySummary();
  }, [selectedDate, filterStatus, filterCategory]);

  const fetchExpenses = async () => {
    try {
      setLoading(true);
      const filters = {
        startDate: selectedDate,
        endDate: selectedDate
      };
      if (filterStatus !== 'All') filters.status = filterStatus;
      if (filterCategory !== 'All') filters.category = filterCategory;
      
      const data = await getAllExpenses(filters);
      console.log('Expenses data:', data);
      setExpenses(data.expenses || []);
    } catch (error) {
      console.error('Error fetching expenses:', error);
      alert('Failed to fetch expenses');
    } finally {
      setLoading(false);
    }
  };

  const fetchDailySummary = async () => {
    try {
      const summary = await getDailySummary(selectedDate);
      console.log('Daily summary:', summary);
      setDailySummary(summary);
    } catch (error) {
      console.error('Error fetching summary:', error);
    }
  };

  const calculateDenominationTotal = () => {
    return DENOMINATION_FIELDS.reduce((total, field) => {
      return total + (formData.denominations[field.key] * field.value);
    }, 0);
  };

  const handleDenominationChange = (key, value) => {
    const numValue = parseInt(value) || 0;
    setFormData(prev => ({
      ...prev,
      denominations: {
        ...prev.denominations,
        [key]: numValue
      }
    }));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    
    if (formData.paymentMode === 'Cash') {
      const denominationTotal = calculateDenominationTotal();
      const enteredAmount = parseFloat(formData.amount);
      
      if (denominationTotal !== enteredAmount) {
        alert(`Denomination total (₹${denominationTotal}) doesn't match amount (₹${enteredAmount})`);
        return;
      }
    }
    
    try {
      setLoading(true);
      await createExpense(formData);
      alert('Expense created successfully');
      setShowModal(false);
      resetForm();
      fetchExpenses();
      fetchDailySummary();
    } catch (error) {
      console.error('Error creating expense:', error);
      alert('Failed to create expense');
    } finally {
      setLoading(false);
    }
  };

  const handleApprove = async (id) => {
    if (!window.confirm('Approve this expense?')) return;
    
    try {
      await approveExpense(id);
      alert('Expense approved');
      fetchExpenses();
      fetchDailySummary();
    } catch (error) {
      console.error('Error approving expense:', error);
      alert('Failed to approve expense');
    }
  };

  const handleReject = async (id) => {
    const remarks = prompt('Enter rejection reason:');
    if (!remarks) return;
    
    try {
      await rejectExpense(id, remarks);
      alert('Expense rejected');
      fetchExpenses();
      fetchDailySummary();
    } catch (error) {
      console.error('Error rejecting expense:', error);
      alert('Failed to reject expense');
    }
  };

  const handleDelete = async (id) => {
    if (!window.confirm('Delete this expense?')) return;
    
    try {
      await deleteExpense(id);
      alert('Expense deleted');
      fetchExpenses();
      fetchDailySummary();
    } catch (error) {
      console.error('Error deleting expense:', error);
      alert('Failed to delete expense');
    }
  };

  const resetForm = () => {
    setFormData({
      category: 'COIN',
      amount: '',
      description: '',
      paymentMode: 'Cash',
      date: new Date().toISOString().split('T')[0],
      denominations: {
        note2000: 0,
        note500: 0,
        note200: 0,
        note100: 0,
        note50: 0,
        note20: 0,
        note10: 0,
        coin10: 0,
        coin5: 0,
        coin2: 0,
        coin1: 0
      }
    });
  };

  const getStatusBadge = (status) => {
    const colors = {
      Pending: 'bg-amber-100 text-amber-800 border-amber-300',
      Approved: 'bg-emerald-100 text-emerald-800 border-emerald-300',
      Rejected: 'bg-rose-100 text-rose-800 border-rose-300'
    };
    return (
      <span className={`px-2 py-0.5 rounded text-xs font-bold border ${colors[status]}`}>
        {status}
      </span>
    );
  };

  if (loading && !expenses.length) return <Loading />;

  return (
    <div className="min-h-screen bg-white p-4">
      {/* Header */}
      <div className="flex justify-between items-center mb-3 pb-2 border-b border-gray-400">
        <h1 className="text-lg font-bold text-gray-900 uppercase flex items-center gap-2">
          <span className="text-blue-600">💸</span>
          EXPENSE TRACKING
        </h1>
        <Button onClick={() => setShowModal(true)} className="px-3 py-1.5 bg-blue-600 text-white rounded text-xs font-bold hover:bg-blue-700 border border-blue-700">
          Add Expense
        </Button>
      </div>

      {/* Daily Summary Cards */}
      {dailySummary?.summary && (
        <div className="grid grid-cols-2 md:grid-cols-4 gap-3 mb-4">
          <div className="bg-blue-50 border border-blue-300 rounded p-3">
            <div className="text-xs text-blue-700 font-bold mb-1">Total Expenses</div>
            <div className="text-xl font-bold text-blue-900">{dailySummary.summary.totalExpenses}</div>
          </div>
          <div className="bg-gray-50 border border-gray-300 rounded p-3">
            <div className="text-xs text-gray-700 font-bold mb-1">Total Amount</div>
            <div className="text-xl font-bold text-gray-900">₹{(dailySummary.summary.totalAmount || 0).toLocaleString('en-IN')}</div>
          </div>
          <div className="bg-amber-50 border border-amber-300 rounded p-3">
            <div className="text-xs text-amber-700 font-bold mb-1">Pending</div>
            <div className="text-xl font-bold text-amber-900">{dailySummary.summary.byStatus?.Pending || 0}</div>
          </div>
          <div className="bg-emerald-50 border border-emerald-300 rounded p-3">
            <div className="text-xs text-emerald-700 font-bold mb-1">Approved</div>
            <div className="text-xl font-bold text-emerald-900">{dailySummary.summary.byStatus?.Approved || 0}</div>
          </div>
        </div>
      )}

      {/* Category Breakdown */}
      {dailySummary?.summary?.byCategory && Object.keys(dailySummary.summary.byCategory).length > 0 && (
        <div className="border border-gray-300 rounded p-3 mb-3">
          <h3 className="text-sm font-bold uppercase text-gray-900 mb-3 pb-2 border-b border-gray-300">Category Breakdown</h3>
          <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
            {Object.entries(dailySummary.summary.byCategory).map(([category, data]) => (
              <div key={category} className="bg-gray-50 border border-gray-300 rounded p-2">
                <div className="text-xs font-bold text-gray-700">{category}</div>
                <div className="text-sm font-bold text-gray-900">₹{(data.amount || 0).toLocaleString('en-IN')}</div>
                <div className="text-xs text-gray-600">{data.count} entries</div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Filters */}
      <div className="bg-gray-50 border border-gray-300 rounded p-3 mb-3">
        <div className="grid grid-cols-3 gap-2">
          <div>
            <label className="block text-xs font-bold text-gray-700 mb-1">Date</label>
            <input
              type="date"
              value={selectedDate}
              onChange={(e) => setSelectedDate(e.target.value)}
              className="w-full border border-gray-400 rounded px-2 py-1.5 text-xs focus:outline-none focus:ring-1 focus:ring-blue-500"
            />
          </div>
          <div>
            <label className="block text-xs font-bold text-gray-700 mb-1">Status</label>
            <select
              value={filterStatus}
              onChange={(e) => setFilterStatus(e.target.value)}
              className="w-full border border-gray-400 rounded px-2 py-1.5 text-xs focus:outline-none focus:ring-1 focus:ring-blue-500"
            >
              <option value="All">All Status</option>
              <option value="Pending">Pending</option>
              <option value="Approved">Approved</option>
              <option value="Rejected">Rejected</option>
            </select>
          </div>
          <div>
            <label className="block text-xs font-bold text-gray-700 mb-1">Category</label>
            <select
              value={filterCategory}
              onChange={(e) => setFilterCategory(e.target.value)}
              className="w-full border border-gray-400 rounded px-2 py-1.5 text-xs focus:outline-none focus:ring-1 focus:ring-blue-500"
            >
              <option value="All">All Categories</option>
              {EXPENSE_CATEGORIES.map(cat => (
                <option key={cat} value={cat}>{cat}</option>
              ))}
            </select>
          </div>
        </div>
      </div>

      {/* Expenses Table */}
      <div className="border border-gray-300 rounded overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full">
            <thead className="bg-blue-50 border-b border-gray-300">
              <tr>
                <th className="px-3 py-2 text-left text-xs font-bold text-gray-700 uppercase">Date</th>
                <th className="px-3 py-2 text-left text-xs font-bold text-gray-700 uppercase">Category</th>
                <th className="px-3 py-2 text-left text-xs font-bold text-gray-700 uppercase">Description</th>
                <th className="px-3 py-2 text-right text-xs font-bold text-gray-700 uppercase">Amount</th>
                <th className="px-3 py-2 text-center text-xs font-bold text-gray-700 uppercase">Payment</th>
                <th className="px-3 py-2 text-center text-xs font-bold text-gray-700 uppercase">Status</th>
                <th className="px-3 py-2 text-center text-xs font-bold text-gray-700 uppercase">Actions</th>
              </tr>
            </thead>
            <tbody className="bg-white divide-y divide-slate-200">
              {expenses.length === 0 ? (
                <tr>
                  <td colSpan="7" className="px-6 py-4 text-center text-slate-500">
                    No expenses found for selected date
                  </td>
                </tr>
              ) : (
                expenses.map((expense) => (
                  <tr key={expense._id}>
                    <td className="px-6 py-4 whitespace-nowrap text-sm text-slate-600">
                      {new Date(expense.date).toLocaleDateString()}
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap">
                      <span className="text-sm font-medium text-slate-800">{expense.category}</span>
                    </td>
                    <td className="px-6 py-4 text-sm text-slate-600">
                      {expense.description || '-'}
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap text-sm font-semibold text-slate-800">
                      ₹{expense.amount?.toFixed(2)}
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap text-sm">
                      {expense.paymentMode}
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap">
                      {getStatusBadge(expense.status)}
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap text-sm flex gap-2">
                      {expense.status === 'Pending' && (
                        <>
                          <button
                            onClick={() => handleApprove(expense._id)}
                            className="text-emerald-600 hover:text-emerald-800"
                          >
                            Approve
                          </button>
                          <button
                            onClick={() => handleReject(expense._id)}
                            className="text-rose-600 hover:text-rose-800"
                          >
                            Reject
                          </button>
                        </>
                      )}
                      <button
                        onClick={() => handleDelete(expense._id)}
                        className="text-slate-600 hover:text-slate-800"
                      >
                        Delete
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Add Expense Modal */}
      <Modal
        isOpen={showModal}
        onClose={() => {
          setShowModal(false);
          resetForm();
        }}
        title="Add New Expense"
      >
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="grid grid-cols-2 gap-4">
            <Select
              label="Category"
              required
              value={formData.category}
              onChange={(e) => setFormData({ ...formData, category: e.target.value })}
              options={EXPENSE_CATEGORIES.map(cat => ({ value: cat, label: cat }))}
            />
            <Input
              type="date"
              label="Date"
              required
              value={formData.date}
              onChange={(e) => setFormData({ ...formData, date: e.target.value })}
            />
          </div>

          <Input
            type="number"
            label="Amount (₹)"
            required
            step="0.01"
            value={formData.amount}
            onChange={(e) => setFormData({ ...formData, amount: e.target.value })}
          />

          <Input
            label="Description"
            value={formData.description}
            onChange={(e) => setFormData({ ...formData, description: e.target.value })}
          />

          <Select
            label="Payment Mode"
            required
            value={formData.paymentMode}
            onChange={(e) => setFormData({ ...formData, paymentMode: e.target.value })}
            options={PAYMENT_MODES.map(mode => ({ value: mode, label: mode }))}
          />

          {formData.paymentMode === 'Cash' && (
            <div className="border-t border-slate-200 pt-4">
              <div className="flex justify-between items-center mb-3">
                <h4 className="font-semibold text-slate-800">Cash Denomination Breakdown</h4>
                <div className="text-lg font-bold text-slate-800">
                  Total: ₹{calculateDenominationTotal()}
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                {DENOMINATION_FIELDS.map((field) => (
                  <div key={field.key}>
                    <label className="block text-sm font-medium text-slate-700 mb-1">
                      {field.label}
                    </label>
                    <input
                      type="number"
                      min="0"
                      value={formData.denominations[field.key]}
                      onChange={(e) => handleDenominationChange(field.key, e.target.value)}
                      className="w-full px-3 py-2 border border-slate-300 rounded-xl focus:ring-2 focus:ring-slate-500"
                    />
                  </div>
                ))}
              </div>
            </div>
          )}

          <div className="flex gap-3 pt-4">
            <Button type="submit" disabled={loading}>
              {loading ? 'Creating...' : 'Create Expense'}
            </Button>
            <Button
              type="button"
              variant="secondary"
              onClick={() => {
                setShowModal(false);
                resetForm();
              }}
            >
              Cancel
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
