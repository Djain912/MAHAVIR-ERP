/**
 * Expense Tracking Page
 * Daily expense entry with cash denominations
 */

import { useState, useEffect, useRef } from 'react';
import { 
  createExpense,
  updateExpense,
  getAllExpenses, 
  approveExpense,
  rejectExpense,
  deleteExpense,
  getAvailableDenominations
} from '../services/expenseService';
import { getAllDrivers } from '../services/driverService';
import Card from '../components/Card';
import Button from '../components/Button';
import Input from '../components/Input';
import Select from '../components/Select';
import Modal from '../components/Modal';
import Loading from '../components/Loading';
import { requestActionPassword } from '../utils/actionPassword';

const EXPENSE_CATEGORIES = [
  'Coins',
  'Union Bank Deposit',
  'Loder Lunch',
  'Extra Loder',
  'Salary',
  'Tea',
  'Home Exp',
  'Gadi Exp',
  'Office Exp',
  'RTGS',
  'VC Exp',
  'Cut',
  'RTO Fine',
  'Others'
  
];

const PAYMENT_MODES = ['Cash', 'Bank Transfer', 'UPI', 'Cheque', 'Card', 'Other'];

// Note denominations only - coins handled separately as total amount
const NOTE_DENOMINATION_FIELDS = [
  { key: 'note2000', label: '₹2000 Notes', value: 2000 },
  { key: 'note500', label: '₹500 Notes', value: 500 },
  { key: 'note200', label: '₹200 Notes', value: 200 },
  { key: 'note100', label: '₹100 Notes', value: 100 },
  { key: 'note50', label: '₹50 Notes', value: 50 },
  { key: 'note20', label: '₹20 Notes', value: 20 },
  { key: 'note10', label: '₹10 Notes', value: 10 }
];

// Legacy field for backward compatibility
const DENOMINATION_FIELDS = [
  ...NOTE_DENOMINATION_FIELDS,
  { key: 'coin10', label: '₹10 Coins', value: 10 },
  { key: 'coin5', label: '₹5 Coins', value: 5 },
  { key: 'coin2', label: '₹2 Coins', value: 2 },
  { key: 'coin1', label: '₹1 Coins', value: 1 }
];

const buildSummaryFromExpenses = (expenseList = []) => {
  const summary = {
    totalExpenses: expenseList.length,
    totalAmount: 0,
    byCategory: {}
  };

  const denominationsUsed = {};
  let cashExpenseCount = 0;
  let cashAmount = 0;

  expenseList.forEach((expense) => {
    const amount = parseFloat(expense?.amount) || 0;
    const category = expense?.category || 'Others';

    summary.totalAmount += amount;
    if (!summary.byCategory[category]) {
      summary.byCategory[category] = { amount: 0, count: 0 };
    }
    summary.byCategory[category].amount += amount;
    summary.byCategory[category].count += 1;

      if (expense?.paymentMode === 'Cash') {
      cashExpenseCount += 1;
      cashAmount += amount;

      if (expense?.denominations && typeof expense.denominations === 'object') {
        Object.entries(expense.denominations).forEach(([key, value]) => {
          const numericValue = parseFloat(value) || 0;
            if (numericValue !== 0) {
            denominationsUsed[key] = (denominationsUsed[key] || 0) + numericValue;
          }
        });
      }
    }
  });

  return {
    summary,
    denominationsUsed,
    cashExpenseCount,
    cashAmount
  };
};

export default function ExpenseTracking() {
  const today = new Date().toISOString().split('T')[0];
  const [loading, setLoading] = useState(false);
  const [expenses, setExpenses] = useState([]);
  const [dailySummary, setDailySummary] = useState(null);
  const [showModal, setShowModal] = useState(false);
  const [editingExpense, setEditingExpense] = useState(null);
  const [expenseEditPassword, setExpenseEditPassword] = useState(null);
  const [fromDate, setFromDate] = useState(today);
  const [toDate, setToDate] = useState(today);
  const [filterStatus, setFilterStatus] = useState('All');
  const [filterCategory, setFilterCategory] = useState('All');
  const [filterDriver, setFilterDriver] = useState('All');
  const [filterPaymentMode, setFilterPaymentMode] = useState('All');
  const [drivers, setDrivers] = useState([]);
  const [availableDenoms, setAvailableDenoms] = useState(null);
  const [loadingDenoms, setLoadingDenoms] = useState(false);
  const [expensePage, setExpensePage] = useState(1);
  const [expensePagination, setExpensePagination] = useState({ page: 1, limit: 100, total: 0, pages: 0 });
  const expenseRequestRef = useRef(0);
  
  const [formData, setFormData] = useState({
    category: '',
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
      note10: 0
    },
    totalCoins: 0  // Single coins field as total amount
  });

  useEffect(() => {
    const timer = setTimeout(() => {
      setExpensePage(1);
      fetchExpenses(1);
    }, 300);
    return () => clearTimeout(timer);
  }, [fromDate, toDate, filterStatus, filterCategory, filterDriver, filterPaymentMode]);

  // Fetch drivers list on mount
  useEffect(() => {
    const fetchDrivers = async () => {
      try {
        const data = await getAllDrivers();
        // Handle various API response structures
        const driverList = Array.isArray(data) ? data : 
                          Array.isArray(data?.drivers) ? data.drivers : 
                          Array.isArray(data?.data) ? data.data : [];
        setDrivers(driverList);
      } catch (error) {
        console.error('Error fetching drivers:', error);
        setDrivers([]);
      }
    };
    fetchDrivers();
  }, []);

  // Fetch available denominations when modal opens or date changes
  useEffect(() => {
    if (showModal) {
      fetchAvailableDenominations(formData.date);
    }
  }, [showModal, formData.date, editingExpense]);

  const fetchAvailableDenominations = async (date = null) => {
    try {
      setLoadingDenoms(true);
      const data = await getAvailableDenominations(date, editingExpense?._id);
      console.log(`Available denominations for ${date || 'all time'}:`, data);
      setAvailableDenoms(data);
    } catch (error) {
      console.error('Error fetching available denominations:', error);
      setAvailableDenoms(null);
    } finally {
      setLoadingDenoms(false);
    }
  };

  const fetchExpenses = async (page = expensePage) => {
    const requestId = ++expenseRequestRef.current;
    try {
      setLoading(true);
      const effectiveFromDate = fromDate <= toDate ? fromDate : toDate;
      const effectiveToDate = fromDate <= toDate ? toDate : fromDate;
      const filters = {
        startDate: effectiveFromDate,
        endDate: effectiveToDate,
        page,
        limit: 100
      };
      if (filterStatus !== 'All') filters.status = filterStatus;
      if (filterCategory !== 'All') filters.category = filterCategory;
      if (filterDriver !== 'All') filters.createdBy = filterDriver;
      if (filterPaymentMode !== 'All') filters.paymentMode = filterPaymentMode;
      
      const data = await getAllExpenses(filters);
      console.log('Expenses data:', data);
      // Handle various API response structures
      const expenseList = Array.isArray(data) ? data :
                         Array.isArray(data?.expenses) ? data.expenses :
                         Array.isArray(data?.data) ? data.data : [];
      if (requestId !== expenseRequestRef.current) return;
      setExpenses(expenseList);
      setExpensePage(data?.pagination?.page || page);
      setExpensePagination(data?.pagination || { page, limit: 100, total: expenseList.length, pages: 1 });

      // Prefer backend summary when available for accurate totals across the full range
      if (data && data.summary) {
        setDailySummary({
          summary: data.summary,
          denominationsUsed: {},
          cashExpenseCount: 0,
          cashAmount: 0
        });
      } else {
        setDailySummary(buildSummaryFromExpenses(expenseList));
      }
    } catch (error) {
      console.error('Error fetching expenses:', error);
      if (requestId === expenseRequestRef.current) {
        setExpenses([]);
        setDailySummary(buildSummaryFromExpenses([]));
      }
    } finally {
      if (requestId === expenseRequestRef.current) setLoading(false);
    }
  };

  const calculateDenominationTotal = () => {
    // Calculate notes total
    const notesTotal = NOTE_DENOMINATION_FIELDS.reduce((total, field) => {
      return total + ((formData.denominations[field.key] || 0) * field.value);
    }, 0);
    // Add coins total (stored as amount, not count)
    return notesTotal + (parseFloat(formData.totalCoins) || 0);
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
      
      // Validate if denominations are sufficient
      if (availableDenoms?.available) {
        const insufficientDenoms = [];
        const denominationLabels = {
          note2000: '₹2000 Notes',
          note500: '₹500 Notes',
          note200: '₹200 Notes',
          note100: '₹100 Notes',
          note50: '₹50 Notes',
          note20: '₹20 Notes',
          note10: '₹10 Notes'
        };
        
        // Check notes
        for (const [key, count] of Object.entries(formData.denominations)) {
          if (count > 0) {
            const available = availableDenoms.available[key] || 0;
            if (count > available) {
              insufficientDenoms.push(`${denominationLabels[key]}: Need ${count}, Available ${available}`);
            }
          }
        }
        
        // Check coins (as total amount)
        const coinsNeeded = parseFloat(formData.totalCoins) || 0;
        const coinsAvailable = availableDenoms.available.coins || 0;
        if (coinsNeeded > coinsAvailable) {
          insufficientDenoms.push(`Coins: Need ₹${coinsNeeded}, Available ₹${coinsAvailable}`);
        }
        
        if (insufficientDenoms.length > 0) {
          alert(`Insufficient denominations available!\n\n${insufficientDenoms.join('\n')}\n\nPlease adjust your denomination breakdown or check if more cash collections are needed.`);
          return;
        }
      }
    }
    
    try {
      setLoading(true);
      // Send coins as total amount directly (new format)
      const coinsAmount = parseFloat(formData.totalCoins) || 0;
      const expenseData = {
        ...formData,
        denominations: {
          ...formData.denominations,
          // Store coins as total amount (not individual counts)
          coins: coinsAmount
        }
      };
      if (editingExpense) {
        await updateExpense(editingExpense._id, expenseData, expenseEditPassword);
      } else {
        await createExpense(expenseData);
      }
      alert(editingExpense ? 'Expense updated successfully' : 'Expense created successfully');
      setShowModal(false);
      resetForm();
      fetchExpenses();
    } catch (error) {
      console.error('Error saving expense:', error);
      alert(error?.response?.data?.message || 'Failed to save expense');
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
    } catch (error) {
      console.error('Error rejecting expense:', error);
      alert('Failed to reject expense');
    }
  };

  const handleDelete = async (id) => {
    const password = requestActionPassword('delete this expense');
    if (!password) return;

    if (!window.confirm('Delete this expense?')) return;
    
    try {
      await deleteExpense(id, password);
      alert('Expense deleted');
      fetchExpenses();
    } catch (error) {
      console.error('Error deleting expense:', error);
      alert('Failed to delete expense');
    }
  };

  const handleEdit = (expense) => {
    const password = requestActionPassword('edit this expense');
    if (!password) return;
    const denominations = Object.fromEntries(NOTE_DENOMINATION_FIELDS.map(field => [field.key, Number(expense.denominations?.[field.key]) || 0]));
    const coins = Number(expense.denominations?.coins) ||
      (Number(expense.denominations?.coin10) || 0) * 10 + (Number(expense.denominations?.coin5) || 0) * 5
      + (Number(expense.denominations?.coin2) || 0) * 2 + (Number(expense.denominations?.coin1) || 0);
    setEditingExpense(expense);
    setExpenseEditPassword(password);
    setAvailableDenoms(null);
    setFormData({
      category: expense.category, amount: expense.amount, description: expense.description || '',
      paymentMode: expense.paymentMode, date: new Date(expense.date).toLocaleDateString('en-CA'),
      denominations, totalCoins: coins
    });
    setShowModal(true);
  };

  const resetForm = () => {
    setEditingExpense(null);
    setExpenseEditPassword(null);
    setFormData({
      category: '',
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
        note10: 0
      },
      totalCoins: 0
    });
    setAvailableDenoms(null);
  };

  const getStatusBadge = (status) => {
    const colors = {
      Pending: 'bg-slate-100 text-slate-700 border-slate-200 rounded-lg',
      Approved: 'bg-white text-slate-700 border-slate-200 rounded-lg',
      Rejected: 'bg-slate-50 text-slate-700 border-slate-200 rounded-lg'
    };
    return (
      <span className={`px-1.5 py-0.5 text-[10px] font-bold border ${colors[status]}`}>
        {status}
      </span>
    );
  };

  const isAdminCreatedExpense = (expense) => {
    if (expense?.createdBy?.role === 'Admin') return true;
    const creatorName = (expense?.createdBy?.name || expense?.createdByName || '').toLowerCase();
    return creatorName.includes('admin');
  };

  if (loading && !expenses.length) return <Loading />;

  return (
    <div className="min-h-screen bg-slate-50 p-2">
      {/* Header */}
      <div className="bg-white border-b border-slate-200 p-2 flex justify-between items-center mb-2 rounded-lg shadow-sm">
        <h1 className="text-sm font-bold text-slate-800 tracking-wider flex items-center gap-1.5">
          <span className="text-indigo-600">■</span> Expense Tracking
        </h1>
        <button onClick={() => setShowModal(true)} className="px-2 py-1 bg-indigo-600 hover:bg-indigo-700 rounded-lg shadow-sm text-sm font-medium text-white">
          Add Expense
        </button>
      </div>

      {/* Daily Summary Cards */}
      {dailySummary?.summary && (
        <div className="grid grid-cols-2 md:grid-cols-4 gap-2 mb-2">
          <div className="bg-white border border-slate-200 rounded-lg p-3.5 shadow-sm">
            <div className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider mb-0.5">Total Expenses</div>
            <div className="text-lg font-bold text-slate-800">{dailySummary.summary.totalExpenses}</div>
          </div>
          <div className="bg-white border border-slate-200 rounded-lg p-3.5 shadow-sm">
            <div className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider mb-0.5">Total Amount</div>
            <div className="text-lg font-bold text-slate-800">₹{(dailySummary.summary.totalAmount || 0).toLocaleString('en-IN')}</div>
          </div>
          {/* <div className="bg-white border border-slate-200 rounded-lg p-3.5 shadow-sm">
            <div className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider mb-0.5">Pending</div>
            <div className="text-lg font-bold text-slate-800">{dailySummary.summary.byStatus?.Pending || 0}</div>
          </div> */}
          {/* <div className="bg-white border border-slate-200 rounded-lg p-3.5 shadow-sm">
            <div className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider mb-0.5">Approved</div>
            <div className="text-lg font-bold text-slate-800">{dailySummary.summary.byStatus?.Approved || 0}</div>
          </div> */}
        </div>
      )}

      {/* Category Breakdown */}
      {dailySummary?.summary?.byCategory && Object.keys(dailySummary.summary.byCategory).length > 0 && (
        <div className="border border-slate-200 rounded-lg bg-white p-2 mb-2 shadow-sm">
          <h3 className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider mb-2 pb-1 border-b border-slate-200">Category Breakdown</h3>
          <div className="grid grid-cols-2 md:grid-cols-4 gap-2">
            {Object.entries(dailySummary.summary.byCategory).map(([category, data]) => (
              <div key={category} className="bg-white border border-slate-200 rounded-lg p-2 shadow-sm">
                <div className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider">{category}</div>
                <div className="text-[11px] font-bold text-slate-800">₹{(data.amount || 0).toLocaleString('en-IN')}</div>
                <div className="text-[10px] text-slate-500">{data.count} entries</div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Cash Denominations Used - Compact View */}
      {dailySummary?.denominationsUsed && dailySummary.cashExpenseCount > 0 && (
        <div className="border border-slate-200 rounded-lg bg-white p-2 mb-2 shadow-sm">
          <div className="flex items-center justify-between mb-1">
            <span className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider">💸 Cash Used ({dailySummary.cashExpenseCount})</span>
            <span className="text-[10px] font-bold text-slate-800">₹{(dailySummary.cashAmount || 0).toLocaleString('en-IN')}</span>
          </div>
          <div className="flex flex-wrap gap-1">
            {DENOMINATION_FIELDS.filter(d => d.key.startsWith('note') && (dailySummary.denominationsUsed[d.key] || 0) !== 0).map(field => {
              const movement = dailySummary.denominationsUsed[field.key] || 0;
              const movementLabel = movement > 0 ? `-${movement}` : `+${Math.abs(movement)}`;
              const movementAmount = Math.abs(movement * field.value);

              return (
              <div key={field.key} className="bg-white border border-slate-200 rounded-lg px-2 py-0.5 text-center shadow-sm">
                <span className="text-[9px] text-slate-600">{field.label.replace(' Notes', '')}</span>
                <span className="text-[10px] font-bold text-slate-800 ml-1">{movementLabel}</span>
                <span className="text-[9px] text-slate-500 ml-1">(₹{movementAmount.toLocaleString('en-IN')})</span>
              </div>
              );
            })}
            {DENOMINATION_FIELDS.filter(d => d.key.startsWith('coin') && (dailySummary.denominationsUsed[d.key] || 0) > 0).map(field => (
              <div key={field.key} className="bg-yellow-50 border border-yellow-400 px-2 py-0.5 text-center">
                <span className="text-[9px] text-slate-600">{field.label.replace(' Coins', '¢')}</span>
                <span className="text-[10px] font-bold text-black ml-1">×{dailySummary.denominationsUsed[field.key]}</span>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Cash Denominations Used
      {dailySummary?.denominationsUsed && dailySummary.cashExpenseCount > 0 && (
        <div className="border-2 border-rose-400 bg-rose-50 rounded p-3 mb-3">
          <h3 className="text-sm font-bold uppercase text-rose-800 mb-3 pb-2 border-b border-rose-300">
            💸 Cash Denominations Used Today ({dailySummary.cashExpenseCount} cash expenses)
          </h3>
          <div className="grid grid-cols-4 md:grid-cols-7 gap-2">
            {DENOMINATION_FIELDS.filter(d => d.key.startsWith('note')).map(field => (
              <div key={field.key} className="bg-white border border-rose-300 rounded p-2 text-center">
                <div className="text-[10px] text-rose-600 font-bold">{field.label.replace(' Notes', '')}</div>
                <div className="text-lg font-bold text-rose-800">{dailySummary.denominationsUsed[field.key] || 0}</div>
                <div className="text-[9px] text-rose-500">
                  ₹{((dailySummary.denominationsUsed[field.key] || 0) * field.value).toLocaleString('en-IN')}
                </div>
              </div>
            ))}
          </div>
          <div className="grid grid-cols-4 gap-2 mt-2">
            {DENOMINATION_FIELDS.filter(d => d.key.startsWith('coin')).map(field => (
              <div key={field.key} className="bg-white border border-rose-300 rounded p-2 text-center">
                <div className="text-[10px] text-rose-600 font-bold">{field.label.replace(' Coins', '')}</div>
                <div className="text-sm font-bold text-rose-800">{dailySummary.denominationsUsed[field.key] || 0}</div>
              </div>
            ))}
          </div>
        </div>
      )} */}

      {/* Filters */}
      <div className="bg-white border border-slate-200 rounded-lg p-2 mb-2 shadow-sm">
        <div className="grid grid-cols-2 md:grid-cols-5 gap-2">
          <div>
            <label className="block text-[11px] font-semibold text-slate-500 uppercase tracking-wider mb-0.5">From Date</label>
            <input
              type="date"
              value={fromDate}
              onChange={(e) => setFromDate(e.target.value)}
              className="w-full border border-slate-200 rounded-lg px-2 py-1 text-[11px] focus:outline-none"
            />
          </div>
          <div>
            <label className="block text-[11px] font-semibold text-slate-500 uppercase tracking-wider mb-0.5">To Date</label>
            <input
              type="date"
              value={toDate}
              onChange={(e) => setToDate(e.target.value)}
              className="w-full border border-slate-200 rounded-lg px-2 py-1 text-[11px] focus:outline-none"
            />
          </div>
          <div>
            <label className="block text-[11px] font-semibold text-slate-500 uppercase tracking-wider mb-0.5">Driver</label>
            <select
              value={filterDriver}
              onChange={(e) => setFilterDriver(e.target.value)}
              className="w-full border border-slate-200 rounded-lg px-2 py-1 text-[11px] focus:outline-none bg-white"
            >
              <option value="All">All Drivers</option>
              {Array.isArray(drivers) && drivers.map(driver => (
                <option key={driver._id} value={driver._id}>{driver.name}</option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-[11px] font-semibold text-slate-500 uppercase tracking-wider mb-0.5">Category*</label>
            <select
              value={filterCategory}
              onChange={(e) => setFilterCategory(e.target.value)}
              className="w-full border border-slate-200 rounded-lg px-2 py-1 text-[11px] focus:outline-none bg-white"
            >
              <option value="All">All Categories</option>
              {EXPENSE_CATEGORIES.map(cat => (
                <option key={cat} value={cat}>{cat}</option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-[11px] font-semibold text-slate-500 uppercase tracking-wider mb-0.5">Payment Mode</label>
            <select
              value={filterPaymentMode}
              onChange={(e) => setFilterPaymentMode(e.target.value)}
              className="w-full border border-slate-200 rounded-lg px-2 py-1 text-[11px] focus:outline-none bg-white"
            >
              <option value="All">All Modes</option>
              {PAYMENT_MODES.map(mode => (
                <option key={mode} value={mode}>{mode}</option>
              ))}
            </select>
          </div>
        </div>
      </div>

      {/* Expenses Table */}
      <div className="border border-slate-200 rounded-lg bg-white shadow-sm">
        <div className="overflow-x-auto">
          <table className="w-full">
            <thead className="bg-gradient-to-r from-slate-50 to-slate-100 border-b-2 border-slate-200">
              <tr>
                <th className="px-2 py-1.5 text-left text-[11px] font-semibold text-slate-500 uppercase tracking-wider">Driver</th>
                <th className="px-2 py-1.5 text-left text-[11px] font-semibold text-slate-500 uppercase tracking-wider">Date</th>
                <th className="px-2 py-1.5 text-left text-[11px] font-semibold text-slate-500 uppercase tracking-wider">Category</th>
                <th className="px-2 py-1.5 text-left text-[11px] font-semibold text-slate-500 uppercase tracking-wider">Description</th>
                <th className="px-2 py-1.5 text-right text-[11px] font-semibold text-slate-500 uppercase tracking-wider">Amount</th>
                <th className="px-2 py-1.5 text-center text-[11px] font-semibold text-slate-500 uppercase tracking-wider">Payment</th>
                <th className="px-2 py-1.5 text-center text-[11px] font-semibold text-slate-500 uppercase tracking-wider">Action</th>
                {/* <th className="px-2 py-1.5 text-center text-[10px] font-bold text-black uppercase">Status</th> */}
              </tr>
            </thead>
            <tbody className="bg-white">
              {!Array.isArray(expenses) || expenses.length === 0 ? (
                <tr>
                  <td colSpan="8" className="px-6 py-4 text-center text-slate-500">
                    No expenses found for selected filters
                  </td>
                </tr>
              ) : (
                expenses.map((expense, index) => (
                  <tr key={expense._id} className={`border-b border-slate-200 hover:bg-indigo-50/40 ${index % 2 === 0 ? 'bg-white' : 'bg-slate-50/50'}`}>
                    <td className="px-2 py-1.5 whitespace-nowrap text-[11px] text-slate-700 font-medium">
                      {expense.createdBy?.name || expense.createdByName || 'Admin'}
                    </td>
                    <td className="px-2 py-1.5 whitespace-nowrap text-[11px] text-slate-700">
                      {new Date(expense.date).toLocaleDateString()}
                    </td>
                    <td className="px-2 py-1.5 whitespace-nowrap">
                      <span className="text-[11px] font-bold text-slate-800">{expense.category}</span>
                    </td>
                    <td className="px-2 py-1.5 text-[11px] text-slate-500">
                      {expense.description || '-'}
                    </td>
                    <td className="px-2 py-1.5 whitespace-nowrap text-[11px] font-bold text-slate-800 text-right">
                      ₹{expense.amount?.toFixed(2)}
                    </td>
                    <td className="px-2 py-1.5 whitespace-nowrap text-[11px] text-center">
                      {expense.paymentMode}
                    </td>
                    <td className="px-2 py-1.5 whitespace-nowrap text-[11px] text-center">
                      {isAdminCreatedExpense(expense) ? (
                        <div className="flex justify-center gap-1">
                          <button onClick={() => handleEdit(expense)} className="px-2 py-1 bg-indigo-600 hover:bg-indigo-700 text-white rounded-lg text-[10px] font-semibold">Edit</button>
                        <button
                          onClick={() => handleDelete(expense._id)}
                          className="px-2 py-1 bg-red-600 hover:bg-red-700 text-white rounded-lg text-[10px] font-semibold"
                        >
                          Delete
                        </button>
                        </div>
                      ) : (
                        <span className="text-slate-400">-</span>
                      )}
                    </td>
                    {/* <td className="px-2 py-1.5 whitespace-nowrap text-center">
                      {getStatusBadge(expense.status)}
                    </td> */}
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
        {(expensePagination.pages || 0) > 1 && (
          <div className="flex items-center justify-between gap-3 border-t border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-600">
            <span>
              Showing {(expensePage - 1) * (expensePagination.limit || 100) + 1}–{Math.min(expensePage * (expensePagination.limit || 100), expensePagination.total || 0)} of {expensePagination.total || 0} expenses
            </span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => fetchExpenses(expensePage - 1)}
                disabled={expensePage <= 1 || loading}
                className="rounded border border-slate-200 bg-white px-3 py-1 font-semibold disabled:cursor-not-allowed disabled:opacity-40"
              >
                Previous
              </button>
              <span>Page {expensePage} of {expensePagination.pages}</span>
              <button
                type="button"
                onClick={() => fetchExpenses(expensePage + 1)}
                disabled={expensePage >= expensePagination.pages || loading}
                className="rounded border border-slate-200 bg-white px-3 py-1 font-semibold disabled:cursor-not-allowed disabled:opacity-40"
              >
                Next
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Add Expense Modal */}
      <Modal
        isOpen={showModal}
        onClose={() => {
          setShowModal(false);
          resetForm();
        }}
        title={editingExpense ? 'Edit Expense' : 'Add New Expense'}
      >
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="grid grid-cols-2 gap-4">
            <Select
              label="Category"
              required
              placeholder="Select a category"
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
            placeholder="Enter expense description"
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
              
              {/* Available Denominations Summary */}
              {loadingDenoms ? (
                <div className="bg-gray-100 border border-gray-300 p-2 mb-3 text-center text-sm">
                  Loading available denominations...
                </div>
              ) : availableDenoms?.totals ? (
                <div className="bg-green-50 border border-green-300 p-2 mb-3">
                  <div className="text-xs font-bold text-green-800 mb-1">💰 Total Cash Available in Drawer</div>
                  <div className="text-sm text-green-700">
                    Total Available: <span className="font-bold text-lg">₹{availableDenoms.totals.totalAvailable?.toLocaleString('en-IN')}</span>
                    <span className="text-xs ml-2">(All Collections: ₹{availableDenoms.totals.totalCollected?.toLocaleString('en-IN')} - All Expenses: ₹{availableDenoms.totals.totalUsed?.toLocaleString('en-IN')})</span>
                  </div>
                </div>
              ) : null}
              
              <div className="space-y-1.5">
                {NOTE_DENOMINATION_FIELDS.map((field) => {
                  const available = availableDenoms?.available?.[field.key] || 0;
                  const count = parseInt(formData.denominations[field.key]) || 0;
                  const isInsufficient = count > available && availableDenoms?.available;

                  return (
                    <div key={field.key} className="flex items-center gap-2">
                      <div className="w-28 text-xs font-bold text-slate-700 text-right shrink-0">
                        {field.label}
                        {availableDenoms?.available && (
                          <div className={`text-[10px] font-normal ${isInsufficient ? 'text-red-500' : 'text-slate-400'}`}>
                            Avail: {available}
                          </div>
                        )}
                      </div>
                      <input
                        type="number"
                        value={(parseInt(formData.denominations[field.key]) || 0) === 0 ? '' : formData.denominations[field.key]}
                        onChange={(e) => handleDenominationChange(field.key, e.target.value)}
                        onWheel={e => e.target.blur()}
                        className={`flex-1 text-center border rounded-lg px-2 py-1 text-xs focus:outline-none focus:ring-2 focus:ring-slate-500/20 focus:border-slate-500 [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none ${isInsufficient ? 'border-red-500 bg-red-50' : 'border-slate-300'}`}
                      />
                      <div className={`w-20 text-right text-xs font-medium tabular-nums shrink-0 ${isInsufficient ? 'text-red-600' : 'text-slate-600'}`}>
                        = ₹{(field.value * count).toLocaleString('en-IN')}
                      </div>
                    </div>
                  );
                })}

                {/* Coins */}
                <div className="flex items-center gap-2 pt-1 border-t border-slate-200">
                  <div className="w-28 text-xs font-bold text-slate-700 text-right shrink-0">
                    🪙 Coins (₹)
                    {availableDenoms?.available && (
                      <div className={`text-[10px] font-normal ${(parseFloat(formData.totalCoins) || 0) > (availableDenoms.available.coins || 0) ? 'text-red-500' : 'text-slate-400'}`}>
                        Avail: ₹{availableDenoms.available.coins || 0}
                      </div>
                    )}
                  </div>
                  <input
                    type="number"
                    value={(parseFloat(formData.totalCoins) || 0) === 0 ? '' : formData.totalCoins}
                    onChange={(e) => setFormData({ ...formData, totalCoins: parseFloat(e.target.value) || 0 })}
                    onWheel={e => e.target.blur()}
                    className={`flex-1 border rounded-lg px-2 py-1 text-xs focus:outline-none focus:ring-2 focus:ring-slate-500/20 focus:border-slate-500 [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none ${
                      (parseFloat(formData.totalCoins) || 0) > (availableDenoms?.available?.coins || 0) && availableDenoms?.available
                        ? 'border-red-500 bg-red-50'
                        : 'border-slate-300'
                    }`}
                    placeholder=""
                  />
                  <div className={`w-20 text-right text-xs font-medium tabular-nums shrink-0 ${
                    (parseFloat(formData.totalCoins) || 0) > (availableDenoms?.available?.coins || 0) && availableDenoms?.available ? 'text-red-600' : 'text-slate-600'
                  }`}>
                    = ₹{(parseFloat(formData.totalCoins) || 0).toLocaleString('en-IN')}
                  </div>
                </div>
              </div>
            </div>
          )}

          <div className="flex gap-3 pt-4">
            <Button type="submit" disabled={loading}>
              {loading ? 'Saving...' : editingExpense ? 'Save Changes' : 'Create Expense'}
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
