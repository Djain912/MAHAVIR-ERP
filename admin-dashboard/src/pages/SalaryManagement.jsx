/**
 * Salary Management — Redesigned
 * Auto-calculates ALL employee salaries, admin only marks paid/unpaid
 * Tabs: Salary Overview | Settlement & Logs
 */

import React, { useState, useEffect, useMemo, useCallback } from 'react';
import {
  FaMoneyBillWave, FaUsers, FaUser, FaTruck, FaBoxes, FaCalendarAlt,
  FaSearch, FaSync, FaCheck, FaTimes, FaPlus, FaChevronDown, FaChevronUp,
  FaFilter, FaRupeeSign, FaExclamationTriangle, FaHandHoldingUsd,
  FaInfoCircle, FaSort, FaSortUp, FaSortDown, FaEye, FaFileAlt, FaTrash,
  FaTimesCircle, FaClipboardList, FaTrophy, FaStickyNote
} from 'react-icons/fa';
import { calculateAllSalaries, markSalaryPaid, getAllSalarySlips, resetSalaryPayment, getAllAdvances } from '../services/salaryService';
import { getAvailableDenominations } from '../services/expenseService';

const DENOMINATION_FIELDS = [
  { key: 'note2000', label: '₹2000', value: 2000 },
  { key: 'note500', label: '₹500', value: 500 },
  { key: 'note200', label: '₹200', value: 200 },
  { key: 'note100', label: '₹100', value: 100 },
  { key: 'note50', label: '₹50', value: 50 },
  { key: 'note20', label: '₹20', value: 20 },
  { key: 'note10', label: '₹10', value: 10 }
];

const EMPTY_CASH_DENOMINATIONS = {
  note2000: 0,
  note500: 0,
  note200: 0,
  note100: 0,
  note50: 0,
  note20: 0,
  note10: 0,
  coins: 0
};



const SalaryManagement = () => {
  const now = new Date();
  const [activeTab, setActiveTab] = useState('salary');
  const [month, setMonth] = useState(now.getMonth() + 1);
  const [year, setYear] = useState(now.getFullYear());
  const [loading, setLoading] = useState(false);
  const [salaryData, setSalaryData] = useState(null);
  const [searchText, setSearchText] = useState('');
  const [typeFilter, setTypeFilter] = useState('Driver');
  const [expandedRow, setExpandedRow] = useState(null);
  const [sortConfig, setSortConfig] = useState({ key: null, direction: 'asc' });

  // Salary history state
  const [ledgerLoading, setLedgerLoading] = useState(false);
  const [salarySlipsHistory, setSalarySlipsHistory] = useState([]);
  const [carryForwardSalaryByEmployee, setCarryForwardSalaryByEmployee] = useState({});
  const [employeeAdvances, setEmployeeAdvances] = useState([]);

  // Pay modal
  const [payModal, setPayModal] = useState(null);
  const [payForm, setPayForm] = useState({ paymentMode: 'Cash', paymentReference: '', payDate: new Date().toLocaleDateString('en-CA'), partialAmount: '' });
  const [salaryCashDenominations, setSalaryCashDenominations] = useState(EMPTY_CASH_DENOMINATIONS);
  const [availableSalaryCash, setAvailableSalaryCash] = useState(EMPTY_CASH_DENOMINATIONS);
  const [cashAvailabilityLoading, setCashAvailabilityLoading] = useState(false);
  const [advSubTab, setAdvSubTab] = useState('settlement'); // 'settlement' | 'payment-log'
  const [logMonthFilter, setLogMonthFilter] = useState('Default');
  const [logEmployeeFilter, setLogEmployeeFilter] = useState('All');
  // Employee summary modal
  const [employeeSummaryModal, setEmployeeSummaryModal] = useState(null); // { row, empData }
  const [empSummaryMonthFilter, setEmpSummaryMonthFilter] = useState('all'); // 'all' | 'YYYY-M'
  // Employee Profile Modal (salary tab name click)
  const [employeeProfileModal, setEmployeeProfileModal] = useState(null); // emp object
  // Toast
  const [toast, setToast] = useState(null);
  const showToast = (msg, type = 'success') => { setToast({ msg, type }); setTimeout(() => setToast(null), 3000); };

  // Load salary data
  const loadSalaries = useCallback(async () => {
    setLoading(true);
    try {
      const data = await calculateAllSalaries(month, year);
      setSalaryData(data);
    } catch (err) {
      console.error(err);
      showToast('Failed to load salary data', 'error');
    } finally {
      setLoading(false);
    }
  }, [month, year]);

  const loadLedgerData = useCallback(async () => {
    setLedgerLoading(true);
    try {
      const allSlipsData = await getAllSalarySlips({});
      const allSlipsList = Array.isArray(allSlipsData) ? allSlipsData : allSlipsData?.slips || [];
      setSalarySlipsHistory(allSlipsList);

      // Carry-forward: ONLY slips from the IMMEDIATELY preceding month
      // that were explicitly carry-forwarded (remarks === '__CARRY_FORWARD__').
      const carryForwardMap = {};
      allSlipsList.forEach((slip) => {
        const slipMonth = Number(slip?.month || 0);
        const slipYear = Number(slip?.year || 0);
        if (slipYear > year || (slipYear === year && slipMonth >= month)) return;
        if (slip?.remarks !== '__CARRY_FORWARD__') return;

        const pendingForSlip = Math.max(0, Number(slip?.netSalary || 0) - Number(slip?.paidAmount || 0));
        if (pendingForSlip <= 0) return;

        const employeeId = String(slip?.employeeId?._id || slip?.employeeId || '');
        if (!employeeId) return;
        carryForwardMap[employeeId] = (carryForwardMap[employeeId] || 0) + pendingForSlip;
      });
      setCarryForwardSalaryByEmployee(carryForwardMap);
    } catch (err) {
      console.error(err);
      showToast('Failed to load salary ledger data', 'error');
    } finally {
      setLedgerLoading(false);
    }
  }, [month, year]);

  useEffect(() => {
    loadSalaries();
    loadLedgerData();
  }, [activeTab, month, year]);

  // Keep employee profile modal in sync when month/year changes
  useEffect(() => {
    if (employeeProfileModal && salaryData?.employees) {
      const empId = employeeProfileModal.employeeId || employeeProfileModal._id;
      const updatedEmp = salaryData.employees.find(e => String(e.employeeId || e._id) === String(empId));
      if (updatedEmp) {
        setEmployeeProfileModal(updatedEmp);
      }
    }
  }, [salaryData, month, year]);

  const profileEmpId = employeeProfileModal ? (employeeProfileModal.employeeId || employeeProfileModal._id) : null;
  useEffect(() => {
    if (!profileEmpId) {
      setEmployeeAdvances([]);
      return;
    }
    const fetchAdvances = async () => {
      try {
        const allAdv = await getAllAdvances({ employeeId: profileEmpId });
        setEmployeeAdvances(Array.isArray(allAdv) ? allAdv : []);
      } catch (err) {
        console.error("Failed to fetch employee advances:", err);
      }
    };
    fetchAdvances();
  }, [profileEmpId, month, year]);

  // Filter and sort employees
  const filteredEmployees = useMemo(() => {
    if (!salaryData?.employees) return [];
    let list = salaryData.employees;
    if (typeFilter === 'Driver') {
      list = list.filter(e => e.employeeType === 'Driver');
    } else if (typeFilter === 'loader-shift1') {
      list = list.filter(e => e.employeeType === 'Loader' && (e.shiftCount || 2) === 1);
    } else if (typeFilter === 'loader-shift2') {
      list = list.filter(e => e.employeeType === 'Loader' && (e.shiftCount || 2) === 2);
    }
    if (searchText) {
      const s = searchText.toLowerCase();
      list = list.filter(e => e.employeeName?.toLowerCase().includes(s) || e.employeePhone?.includes(s));
    }
    if (sortConfig.key) {
      list = [...list].sort((a, b) => {
        let av = a[sortConfig.key] ?? a.attendance?.[sortConfig.key] ?? 0;
        let bv = b[sortConfig.key] ?? b.attendance?.[sortConfig.key] ?? 0;
        if (typeof av === 'string') return sortConfig.direction === 'asc' ? av.localeCompare(bv) : bv.localeCompare(av);
        return sortConfig.direction === 'asc' ? av - bv : bv - av;
      });
    }
    return list;
  }, [salaryData, typeFilter, searchText, sortConfig]);

  const handleSort = (key) => {
    setSortConfig(prev => ({ key, direction: prev.key === key && prev.direction === 'asc' ? 'desc' : 'asc' }));
  };

  const SortIcon = ({ col }) => {
    if (sortConfig.key !== col) return <FaSort className="text-slate-400 inline ml-0.5 text-[8px]" />;
    return sortConfig.direction === 'asc' ? <FaSortUp className="text-indigo-600 inline ml-0.5 text-[8px]" /> : <FaSortDown className="text-indigo-600 inline ml-0.5 text-[8px]" />;
  };

  const fmt = (v) => {
    const val = Number(v) || 0;
    const prefix = val < 0 ? '-' : '';
    return `${prefix}₹${Math.abs(val).toLocaleString('en-IN', { maximumFractionDigits: 0 })}`;
  };
  const fmtRate = (v) => `₹${Math.abs(Number(v || 0)).toLocaleString('en-IN', { maximumFractionDigits: 2 })}`;
  const fmtQty = (v) => {
    if (!v && v !== 0) return '0';
    return Number(v).toLocaleString('en-IN', { maximumFractionDigits: 2 });
  };

  const getDisplayGross = (emp) => {
    if ((emp.grossSalary || 0) > 0) return emp.grossSalary;
    return emp.paidAmount || 0;
  };

  const getDisplayNet = (emp) => {
    if ((emp.netSalary || 0) > 0) return emp.netSalary;
    return emp.paidAmount || 0;
  };

  const settlementRows = useMemo(() => {
    return filteredEmployees.map((emp) => {
      const employeeId = String(emp.employeeId);
      // carryForwardSalary: take max of what backend computed and what ledger computed
      const carryForwardSalary = Math.max(
        Number(emp.carryForwardSalary || 0),
        Number(carryForwardSalaryByEmployee[employeeId] || 0)
      );
      const currentMonthAmount = Number(getDisplayNet(emp) || 0);
      // Settlement base = carry-forward from last month + this month's net salary
      const settlementBaseAmount = carryForwardSalary + currentMonthAmount;
      // Current month's slip — used only for badge/status display
      const currentSlip = salarySlipsHistory.find(s =>
        String(s.employeeId?._id || s.employeeId) === employeeId &&
        Number(s.month) === month &&
        Number(s.year) === year
      );
      // isCarriedForward: the CURRENT month's slip was carry-forwarded
      const isCarriedForward = currentSlip?.remarks === '__CARRY_FORWARD__';
      // How much of the current-month slip is already carry-forwarded (pending, not paid)
      const currentSlipCarriedAmt = isCarriedForward
        ? Math.max(0, Number(currentSlip.netSalary || 0) - Number(currentSlip.paidAmount || 0))
        : 0;
      // totalPayable = base - already paid this month - carry-forwarded portion
      // Can go negative if overpaid (credit for next period)
      const totalPayable = settlementBaseAmount - Number(emp.paidAmount || 0) - currentSlipCarriedAmt;
      const salaryPaid = Number(emp.paidAmount || 0);
      const salaryPending = Math.max(0, totalPayable);

      return {
        ...emp,
        carryForwardSalary,
        currentMonthNet: currentMonthAmount,
        settlementBaseAmount,
        totalPayable,
        salaryPaid,
        salaryPending,
        carryForwarded: isCarriedForward,
        carriedForwardAmount: currentSlipCarriedAmt,
      };
    });
  }, [filteredEmployees, carryForwardSalaryByEmployee, salarySlipsHistory, month, year]);

  const getSalaryCashDenominationTotal = (denominations) => {
    const notesTotal = DENOMINATION_FIELDS.reduce((sum, field) => {
      return sum + ((denominations[field.key] || 0) * field.value);
    }, 0);
    return notesTotal + (parseFloat(denominations.coins) || 0);
  };

  const openPayModal = async (row) => {
    const todayStr = new Date().toLocaleDateString('en-CA');
    setPayModal({
      ...row,
      netSalary: row.settlementBaseAmount,
      grossSalary: row.settlementBaseAmount,
      totalDeductions: 0
    });
    setPayForm({
      paymentMode: 'Cash',
      paymentReference: '',
      payDate: todayStr,
      partialAmount: '' // empty = pay full amount
    });
    setSalaryCashDenominations(EMPTY_CASH_DENOMINATIONS);
    await loadSalaryCashAvailability(todayStr);
  };

  const openEmployeeSummary = (row) => {
    const empId = String(row.employeeId);
    // All salary slips for this employee
    const empSlips = salarySlipsHistory
      .filter(s => String(s.employeeId?._id || s.employeeId) === empId)
      .sort((a, b) => (a.year !== b.year ? a.year - b.year : a.month - b.month));
    setEmpSummaryMonthFilter('all');
    setEmployeeSummaryModal({ row, empSlips });
  };

  const openEmployeeProfile = async (emp) => {
    setEmployeeAdvances([]);
    // Ensure ledger data is loaded so history and pending sections work
    if (salarySlipsHistory.length === 0) {
      await loadLedgerData();
    }
    try {
      const allAdv = await getAllAdvances({ employeeId: emp.employeeId });
      setEmployeeAdvances(Array.isArray(allAdv) ? allAdv : []);
    } catch (err) {
      console.error("Failed to fetch employee advances:", err);
    }
    setEmployeeProfileModal(emp);
  };

  const loadSalaryCashAvailability = useCallback(async (date = null) => {
    setCashAvailabilityLoading(true);
    try {
      const data = await getAvailableDenominations(date);
      setAvailableSalaryCash({
        note2000: data?.available?.note2000 || 0,
        note500: data?.available?.note500 || 0,
        note200: data?.available?.note200 || 0,
        note100: data?.available?.note100 || 0,
        note50: data?.available?.note50 || 0,
        note20: data?.available?.note20 || 0,
        note10: data?.available?.note10 || 0,
        coins: data?.available?.coins || 0
      });
    } catch (err) {
      showToast('Failed to load available cash notes', 'error');
    } finally {
      setCashAvailabilityLoading(false);
    }
  }, []);



  // Mark as paid — supports any amount (overpayment = negative future payable)
  const handleMarkPaid = async (emp) => {
    try {
      const settlementBaseAmount = Number(emp.settlementBaseAmount ?? getDisplayNet(emp) ?? 0);
      const alreadyPaid = Number(emp.paidAmount || 0);
      const alreadyCarried = Number(emp.carriedForwardAmount || 0);
      const remaining = settlementBaseAmount - alreadyPaid - alreadyCarried;

      // Partial payment: if admin typed a custom amount, use it; otherwise pay the full remaining
      const partialAmt = parseFloat(payForm.partialAmount || 0);
      // Allow any positive amount (even > remaining — it becomes an overpayment / credit)
      const finalPayAmount = partialAmt > 0 ? partialAmt : Math.max(0, remaining);

      if (finalPayAmount <= 0) {
        showToast('Payment amount must be greater than 0', 'error');
        return;
      }

      if (payForm.paymentMode === 'Cash') {
        const denominationTotal = getSalaryCashDenominationTotal(salaryCashDenominations);
        if (Math.round(denominationTotal) !== Math.round(finalPayAmount)) {
          showToast(`Cash denominations total ${fmt(denominationTotal)} must match pay amount ${fmt(finalPayAmount)}`, 'error');
          return;
        }
      }

      await markSalaryPaid({
        employeeId: emp.employeeId,
        employeeType: emp.employeeType,
        month, year,
        salarySnapshot: {
          salaryCalcType: emp.salaryCalcType,
          basicSalary: emp.basicSalary,
          monthlySalary: emp.monthlySalary,
          dailyWage: emp.dailyWage,
          attendance: emp.attendance,
          leaveDetails: emp.leaveDetails,
          earnings: emp.earnings,
          deductions: emp.deductions,
          grossSalary: emp.grossSalary,
          totalDeductions: emp.totalDeductions,
          netSalary: getDisplayNet(emp)
        },
        paymentMode: payForm.paymentMode,
        paymentReference: payForm.paymentReference,
        paymentDate: payForm.payDate,
        paidAmount: finalPayAmount,
        cashDenominations: payForm.paymentMode === 'Cash' ? salaryCashDenominations : undefined,
      });
      showToast(`${emp.employeeName} — ${fmt(finalPayAmount)} marked as paid`);
      setPayModal(null);
      setPayForm({ paymentMode: 'Cash', paymentReference: '', payDate: new Date().toLocaleDateString('en-CA'), partialAmount: '' });
      setSalaryCashDenominations(EMPTY_CASH_DENOMINATIONS);
      loadSalaries();
      loadLedgerData();
    } catch (err) {
      showToast(err.message || 'Failed to mark as paid', 'error');
    }
  };

  const handleDeletePaymentLogEntry = async (entry) => {
    const confirmMsg = `Are you sure you want to delete this payment log entry?\nType: ${entry.label}\nAmount: ${fmt(entry.amount)}\nEmployee: ${entry.employeeName}\n\nThis will reverse the transaction and fix balances/expenses everywhere.`;
    if (!window.confirm(confirmMsg)) return;

    try {
      await resetSalaryPayment(entry.id);
      showToast('Salary payment deleted and reverted successfully');
      loadSalaries();
      loadLedgerData();
    } catch (err) {
      console.error(err);
      showToast(err.response?.data?.message || err.message || 'Failed to delete payment entry', 'error');
    }
  };

  const handleCarryForward = async (emp) => {
    try {
      await markSalaryPaid({
        employeeId: emp.employeeId,
        employeeType: emp.employeeType,
        month,
        year,
        salarySnapshot: {
          salaryCalcType: emp.salaryCalcType,
          basicSalary: emp.basicSalary,
          monthlySalary: emp.monthlySalary,
          dailyWage: emp.dailyWage,
          attendance: emp.attendance,
          leaveDetails: emp.leaveDetails,
          earnings: emp.earnings,
          deductions: emp.deductions,
          grossSalary: emp.grossSalary,
          totalDeductions: emp.totalDeductions,
          netSalary: getDisplayNet(emp)
        },
        carryForwardOnly: true
      });

      showToast(`${emp.employeeName} salary moved to carry forward`);
      setPayModal(null);
      setPayForm({ paymentMode: 'Cash', paymentReference: '', payDate: new Date().toLocaleDateString('en-CA'), partialAmount: '' });
      setSalaryCashDenominations(EMPTY_CASH_DENOMINATIONS);
      loadSalaries();
      loadLedgerData();
    } catch (err) {
      showToast(err.message || 'Failed to carry forward salary', 'error');
    }
  };

  const monthNames = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

  // Payment log: EACH entry in slip.paymentHistory = ONE separate log row (with its own timestamp)
  const paymentLogEntries = useMemo(() => {
    const entries = [];

    (salarySlipsHistory || []).forEach(slip => {
      const slipM = Number(slip?.month);
      const slipY = Number(slip?.year);
      const slipPeriod = `${monthNames[slipM - 1]} ${slipY}`;
      const empName = slip.employeeName || slip.employeeId?.name || String(slip.employeeId || '-');

      // If slip has paymentHistory, use those individual entries
      const history = Array.isArray(slip.paymentHistory) ? slip.paymentHistory : [];
      if (history.length > 0) {
        history.forEach((ph, idx) => {
          entries.push({
            type: 'salary',
            label: 'Salary Paid',
            date: ph.paymentDate || ph.createdAt || slip.updatedAt,
            employeeName: empName,
            employeeType: slip.employeeType,
            amount: Number(ph.amount),
            mode: ph.paymentMode || '-',
            reference: ph.paymentReference || '-',
            note: ph.note || '',
            settlementMonth: slipM,
            settlementYear: slipY,
            settlementPeriod: slipPeriod,
            description: `${slipPeriod} salary`,
            details: `Net Salary: ${fmt(slip.netSalary)} | This Payment: ${fmt(ph.amount)} | Total Paid: ${fmt(slip.paidAmount)} | Remaining: ${fmt(Math.max(0, (slip.netSalary||0) - (slip.paidAmount||0)))}`,
            color: 'green',
            id: `${slip._id}-${idx}`
          });
        });
      } else if (Number(slip.paidAmount || 0) > 0) {
        // Legacy slip with no paymentHistory — show as single entry
        const remainingPending = Math.max(0, (slip.netSalary || 0) - (slip.paidAmount || 0));
        entries.push({
          type: 'salary',
          label: 'Salary Paid',
          date: slip.paymentDate || slip.updatedAt || slip.createdAt,
          employeeName: empName,
          employeeType: slip.employeeType,
          amount: Number(slip.paidAmount),
          mode: slip.paymentMode || '-',
          reference: slip.paymentReference || '-',
          note: '',
          settlementMonth: slipM,
          settlementYear: slipY,
          settlementPeriod: slipPeriod,
          description: `${slipPeriod} salary`,
          details: `Net Salary: ${fmt(slip.netSalary)} | Paid: ${fmt(slip.paidAmount)} | Pending: ${fmt(remainingPending)}`,
          color: 'green',
          id: String(slip._id)
        });
      }

      // Carry Forward row
      if (slip.remarks === '__CARRY_FORWARD__') {
        const pending = Math.max(0, Number(slip.netSalary || 0) - Number(slip.paidAmount || 0));
        if (pending > 0) {
          entries.push({
            type: 'carry_forward',
            label: 'Carry Forward',
            date: slip.updatedAt || slip.createdAt,
            employeeName: empName,
            employeeType: slip.employeeType,
            amount: pending,
            mode: '—',
            reference: '—',
            note: 'Pending carried to next month',
            settlementMonth: slipM,
            settlementYear: slipY,
            settlementPeriod: slipPeriod,
            description: `${slipPeriod} carry forward`,
            details: `Net: ${fmt(slip.netSalary)} | Paid: ${fmt(slip.paidAmount)} | Pending CF: ${fmt(pending)}`,
            color: 'amber',
            id: `${slip._id}-cf`
          });
        }
      }
    });

    return entries.sort((a, b) => new Date(b.date) - new Date(a.date));
  }, [salarySlipsHistory]);

  // Unique settlement months present in logs
  const uniqueLogMonths = useMemo(() => {
    const set = new Set();
    paymentLogEntries.forEach(entry => {
      if (entry.settlementPeriod) set.add(entry.settlementPeriod);
    });
    return Array.from(set).sort((a, b) => {
      const [ma, ya] = a.split(' ');
      const [mb, yb] = b.split(' ');
      const idxA = monthNames.indexOf(ma) + Number(ya) * 12;
      const idxB = monthNames.indexOf(mb) + Number(yb) * 12;
      return idxB - idxA; // descending (newest first)
    });
  }, [paymentLogEntries]);

  // Unique employee names present in logs
  const uniqueLogEmployees = useMemo(() => {
    const set = new Set();
    paymentLogEntries.forEach(entry => {
      if (entry.employeeName) set.add(entry.employeeName);
    });
    return Array.from(set).sort();
  }, [paymentLogEntries]);

  // Filtered payment log entries to display
  const filteredLogEntries = useMemo(() => {
    return paymentLogEntries.filter(entry => {
      // 1. Settlement Month Filter
      if (logMonthFilter === 'Default') {
        const globalPeriod = `${monthNames[month - 1]} ${year}`;
        if (entry.settlementPeriod !== globalPeriod) return false;
      } else if (logMonthFilter !== 'All') {
        if (entry.settlementPeriod !== logMonthFilter) return false;
      }

      // 2. Employee Filter
      if (logEmployeeFilter !== 'All') {
        if (entry.employeeName !== logEmployeeFilter) return false;
      }

      // 3. Search filter
      if (searchText) {
        return String(entry.employeeName || '').toLowerCase().includes(searchText.toLowerCase());
      }

      return true;
    });
  }, [paymentLogEntries, logMonthFilter, logEmployeeFilter, month, year, searchText]);


  // ============ RENDER ============
  if (loading && !salaryData) {
    return (
      <div className="flex items-center justify-center min-h-screen bg-slate-50">
        <div className="text-center">
          <div className="animate-spin rounded-full h-8 w-8 border-4 border-indigo-600 border-t-transparent mx-auto" />
          <p className="mt-3 text-slate-600 text-sm">Calculating salaries...</p>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-slate-50 p-4">
      {/* Toast */}
      {toast && (
        <div className={`fixed top-4 right-4 z-50 px-4 py-2 rounded-lg shadow-lg text-sm font-bold ${toast.type === 'error' ? 'bg-red-600 text-white' : 'bg-green-600 text-white'}`}>
          {toast.msg}
        </div>
      )}

      {/* Header */}
      <div className="flex justify-between items-center mb-3 pb-2 border-b border-slate-200">
        <h1 className="text-lg font-bold text-slate-800 flex items-center gap-2">
          <FaMoneyBillWave className="text-indigo-600" />
          Salary Management
        </h1>
        <div className="flex items-center gap-2">
          <button onClick={() => setActiveTab('salary')}
            className={`px-3 py-1.5 text-xs font-bold border transition-colors rounded-lg ${activeTab === 'salary' ? 'bg-indigo-600 text-white border-indigo-600 shadow-sm' : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'}`}>
            <FaRupeeSign className="inline mr-1" /> Salary
          </button>
          {/*
          <button onClick={() => { setActiveTab('advances'); loadLedgerData(); }}
            className={`px-3 py-1.5 text-xs font-bold border transition-colors rounded-lg ${activeTab === 'advances' ? 'bg-indigo-600 text-white border-indigo-600 shadow-sm' : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'}`}>
            <FaUsers className="inline mr-1" /> Settlement
          </button>
          */}
        </div>
      </div>

      {/* Month/Year + Filters */}
      <div className="bg-white border border-slate-200 rounded-lg shadow-sm px-4 py-2 mb-3 flex items-center gap-3 flex-wrap">
        <div className="flex items-center gap-1.5">
          <FaCalendarAlt className="text-slate-500 text-xs" />
          <select value={month} onChange={e => setMonth(parseInt(e.target.value))}
            className="px-2 py-1 border border-slate-200 rounded-lg text-xs font-bold">
            {monthNames.map((mn, i) => <option key={i} value={i + 1}>{mn}</option>)}
          </select>
          <select value={year} onChange={e => setYear(parseInt(e.target.value))}
            className="px-2 py-1 border border-slate-200 rounded-lg text-xs font-bold">
            {[2024, 2025, 2026, 2027].map(y => <option key={y} value={y}>{y}</option>)}
          </select>
        </div>
        {(activeTab === 'salary' || activeTab === 'advances') && (
          <>
            <select value={typeFilter} onChange={e => setTypeFilter(e.target.value)}
              className="px-2 py-1 border border-slate-200 rounded-lg text-xs min-w-[100px]">
              <option value="Driver">Driver</option>
              <option value="loader-shift1">Loader Shift 1</option>
              <option value="loader-shift2">Loader Shift 2</option>
            </select>
            <div className="relative flex-1 max-w-[180px]">
              <FaSearch className="absolute left-2 top-1/2 -translate-y-1/2 text-slate-400 text-xs" />
              <input type="text" placeholder="Search..." value={searchText} onChange={e => setSearchText(e.target.value)}
                className="w-full pl-7 pr-2 py-1 border border-slate-200 rounded-lg text-xs" />
            </div>
          </>
        )}
        <div className="ml-auto">
          <button onClick={() => {
            loadSalaries();
            if (activeTab === 'advances') {
              loadLedgerData();
            }
          }}
            className="px-3 py-1 bg-indigo-600 text-white text-xs font-bold hover:bg-indigo-700 rounded-lg shadow-sm flex items-center gap-1">
            <FaSync className={`text-xs ${loading || ledgerLoading ? 'animate-spin' : ''}`} /> Refresh
          </button>
        </div>
      </div>

      {/* ========== SALARY TAB ========== */}
      {activeTab === 'salary' && (
        <>
          {/* Summary Cards */}
          {salaryData?.summary && (
            <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-6 gap-3 mb-3">
              <div className="bg-white border border-slate-200 p-3 rounded-lg shadow-sm">
                <div className="text-[10px] font-semibold text-slate-500 uppercase tracking-wider">Employees</div>
                <div className="text-xl font-bold text-slate-800">{salaryData.summary.totalEmployees}</div>
                <div className="text-[9px] text-slate-500">{salaryData.summary.totalDrivers}D / {salaryData.summary.totalLoaders}L</div>
              </div>
              <div className="bg-white border border-slate-200 p-3 rounded-lg shadow-sm">
                <div className="text-[10px] font-semibold text-slate-500 uppercase tracking-wider">Total Gross</div>
                <div className="text-xl font-bold text-slate-800">{fmt(salaryData.summary.totalGrossSalary)}</div>
              </div>
              <div className="bg-white border border-slate-200 p-3 rounded-lg shadow-sm">
                <div className="text-[10px] font-semibold text-slate-500 uppercase tracking-wider">Deductions</div>
                <div className="text-xl font-bold text-red-600">{fmt(salaryData.summary.totalDeductions)}</div>
              </div>
              <div className="bg-indigo-50 border border-indigo-200 p-3 rounded-lg shadow-sm">
                <div className="text-[10px] font-semibold text-indigo-600 uppercase tracking-wider">Net Payable</div>
                <div className="text-xl font-bold text-indigo-700">{fmt(salaryData.summary.totalNetSalary)}</div>
              </div>
              <div className="bg-green-50 border border-green-200 p-3 rounded-lg shadow-sm">
                <div className="text-[10px] font-semibold text-green-600 uppercase tracking-wider">Paid</div>
                <div className="text-xl font-bold text-green-700">{fmt(salaryData.summary.totalPaid)}</div>
              </div>
              <div className="bg-amber-50 border border-amber-200 p-3 rounded-lg shadow-sm">
                <div className="text-[10px] font-semibold text-amber-600 uppercase tracking-wider">Pending</div>
                <div className="text-xl font-bold text-amber-700">{fmt(salaryData.summary.totalPending)}</div>
              </div>
            </div>
          )}

          {/* Salary Table */}
          <div className="bg-white border border-slate-200 rounded-lg shadow-sm">
            <div className="bg-gradient-to-r from-slate-50 to-slate-100 border-b-2 border-slate-200 px-4 py-2 flex items-center justify-between rounded-t-lg">
              <div className="flex items-center gap-2">
                <FaUsers className="text-slate-700 text-xs" />
                <span className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider">
                  {monthNames[month - 1]} {year} — Salary Sheet
                </span>
                <span className="text-xs text-slate-500">({filteredEmployees.length} employees)</span>
              </div>
            </div>

            {filteredEmployees.length > 0 ? (
              <div className="overflow-x-auto">
                <table className="min-w-full text-xs border-collapse">
                  <thead>
                    <tr className="bg-gradient-to-r from-slate-50 to-slate-100 border-b-2 border-slate-200">
                      {typeFilter === 'Driver' ? (
                        <>
                          <th className="px-3 py-2 text-left text-[10px] font-semibold text-slate-500 uppercase tracking-wider border-r border-slate-200 min-w-[150px]">Name</th>
                          <th className="px-2 py-2 text-right text-[10px] font-semibold text-slate-500 uppercase tracking-wider border-r border-slate-200">Present</th>
                          <th className="px-2 py-2 text-right text-[10px] font-semibold text-slate-500 uppercase tracking-wider border-r border-slate-200">Rate/Day</th>
                          <th className="px-2 py-2 text-right text-[10px] font-semibold text-slate-500 uppercase tracking-wider border-r border-slate-200">Base Salary</th>
                          <th className="px-2 py-2 text-right text-[10px] font-semibold text-slate-500 uppercase tracking-wider border-r border-slate-200">Sales</th>
                          <th className="px-2 py-2 text-right text-[10px] font-semibold text-slate-500 uppercase tracking-wider border-r border-slate-200">Commission/Case</th>
                          <th className="px-2 py-2 text-right text-[10px] font-semibold text-slate-500 uppercase tracking-wider border-r border-slate-200">Commission Amount</th>
                          <th className="px-2 py-2 text-right text-[10px] font-semibold text-indigo-600 uppercase tracking-wider">Net</th>
                        </>
                      ) : typeFilter === 'loader-shift1' ? (
                        <>
                          <th className="px-3 py-2 text-left text-[10px] font-semibold text-slate-500 uppercase tracking-wider border-r border-slate-200 min-w-[150px]">Name</th>
                          <th className="px-2 py-2 text-right text-[10px] font-semibold text-slate-500 uppercase tracking-wider border-r border-slate-200">Present</th>
                          <th className="px-2 py-2 text-right text-[10px] font-semibold text-slate-500 uppercase tracking-wider border-r border-slate-200">Rate/Day</th>
                          <th className="px-2 py-2 text-right text-[10px] font-semibold text-indigo-600 uppercase tracking-wider">Net</th>
                        </>
                      ) : (
                        <>
                          <th className="px-3 py-2 text-left text-[10px] font-semibold text-slate-500 uppercase tracking-wider border-r border-slate-200 min-w-[150px]">Name</th>
                          <th className="px-2 py-2 text-right text-[10px] font-semibold text-slate-500 uppercase tracking-wider border-r border-slate-200">Salary</th>
                          <th className="px-2 py-2 text-right text-[10px] font-semibold text-slate-500 uppercase tracking-wider border-r border-slate-200">Rate/Day</th>
                          <th className="px-2 py-2 text-right text-[10px] font-semibold text-slate-500 uppercase tracking-wider border-r border-slate-200">Present</th>
                          <th className="px-2 py-2 text-right text-[10px] font-semibold text-slate-500 uppercase tracking-wider border-r border-slate-200">Absent</th>
                          <th className="px-2 py-2 text-right text-[10px] font-semibold text-indigo-600 uppercase tracking-wider">Net</th>
                        </>
                      )}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {filteredEmployees.map((emp) => {
                      const presentDays = Number(emp.attendance?.presentDays || 0);
                      const halfDays = Number(emp.attendance?.halfDays || 0);
                      const absentDays = Number(emp.attendance?.absentDays || 0);
                      // workingDays = present + (halfDay * 0.5) — already computed by backend
                      const workingDays = Number(emp.attendance?.workingDays ?? (presentDays + halfDays * 0.5));
                      const dailyRate = Number(emp.dailyWage || 0);

                      const monthlySalary = Number(emp.monthlySalary || emp.salary || 0);

                      const salesCases = Number(emp.saleQty ?? emp.totalSalesCases ?? emp.totalSales ?? 0);
                      const commissionPerCase = Number(emp.commissionPerUnit || 0);
                      const driverBaseSalary = emp.earnings?.basicAmount ?? Math.round(workingDays * dailyRate);
                      const driverCommissionAmount = emp.earnings?.commission ?? Math.round(salesCases * commissionPerCase);
                      const driverNet = emp.netSalary ?? (driverBaseSalary + driverCommissionAmount);

                      const loaderS1Net = emp.netSalary ?? Math.round(workingDays * dailyRate);
                      const loaderS2Net = emp.netSalary ?? Math.round(dailyRate * workingDays);

                      return (
                        <tr key={emp.employeeId} className="hover:bg-indigo-50/30">
                          {typeFilter === 'Driver' ? (
                            <>
                              <td className="px-3 py-2 border-r border-slate-200">
                                <button
                                  onClick={() => openEmployeeProfile(emp)}
                                  className="font-bold text-indigo-700 hover:text-indigo-900 hover:underline text-left"
                                >{emp.employeeName}</button>
                              </td>
                              <td className="px-2 py-2 text-right border-r border-slate-200 text-green-700 font-bold">{fmtQty(workingDays)}</td>
                              <td className="px-2 py-2 text-right border-r border-slate-200">{fmt(dailyRate)}</td>
                              <td className="px-2 py-2 text-right border-r border-slate-200">{fmt(driverBaseSalary)}</td>
                              <td className="px-2 py-2 text-right border-r border-slate-200">{fmtQty(salesCases)}</td>
                              <td className="px-2 py-2 text-right border-r border-slate-200">{fmtRate(commissionPerCase)}</td>
                              <td className="px-2 py-2 text-right border-r border-slate-200">{fmt(driverCommissionAmount)}</td>
                              <td className="px-2 py-2 text-right font-bold text-indigo-700">{fmt(driverNet)}</td>
                            </>
                          ) : typeFilter === 'loader-shift1' ? (
                            <>
                              <td className="px-3 py-2 border-r border-slate-200">
                                <button
                                  onClick={() => openEmployeeProfile(emp)}
                                  className="font-bold text-indigo-700 hover:text-indigo-900 hover:underline text-left"
                                >{emp.employeeName}</button>
                              </td>
                              <td className="px-2 py-2 text-right border-r border-slate-200 text-green-700 font-bold">{fmtQty(workingDays)}</td>
                              <td className="px-2 py-2 text-right border-r border-slate-200">{fmt(dailyRate)}</td>
                              <td className="px-2 py-2 text-right font-bold text-indigo-700">{fmt(loaderS1Net)}</td>
                            </>
                          ) : (
                            <>
                              <td className="px-3 py-2 border-r border-slate-200">
                                <button
                                  onClick={() => openEmployeeProfile(emp)}
                                  className="font-bold text-indigo-700 hover:text-indigo-900 hover:underline text-left"
                                >{emp.employeeName}</button>
                              </td>
                              <td className="px-2 py-2 text-right border-r border-slate-200">{fmt(monthlySalary)}</td>
                              <td className="px-2 py-2 text-right border-r border-slate-200">{fmt(dailyRate)}</td>
                              <td className="px-2 py-2 text-right border-r border-slate-200 text-green-700 font-bold">{fmtQty(workingDays)}</td>
                              <td className="px-2 py-2 text-right border-r border-slate-200 text-red-600 font-bold">{fmtQty(absentDays)}</td>
                              <td className="px-2 py-2 text-right font-bold text-indigo-700">{fmt(loaderS2Net)}</td>
                            </>
                          )}
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            ) : (
              <div className="text-center py-8 text-slate-500">
                <FaExclamationTriangle className="mx-auto text-2xl mb-2 text-slate-400" />
                <p className="font-bold text-sm">No salary data</p>
                <p className="text-xs mt-1">Select a month/year and ensure attendance is marked</p>
              </div>
            )}
          </div>
        </>
      )}

      {/* ========== SETTLEMENT TAB ========== */}
      {activeTab === 'advances' && (
        <div className="space-y-3">

          {/* —— Sub-tab navigation —— */}
          <div className="bg-white border border-slate-200 rounded-lg shadow-sm p-2 flex items-center gap-2 flex-wrap">
            <button onClick={() => setAdvSubTab('settlement')}
              className={`px-3 py-1.5 text-xs font-bold rounded-lg transition-colors flex items-center gap-1 ${advSubTab === 'settlement' ? 'bg-indigo-600 text-white shadow-sm' : 'bg-slate-100 text-slate-600 hover:bg-slate-200'}`}>
              <FaUsers className="text-[9px]" /> Salary Settlement
            </button>
            <button onClick={() => setAdvSubTab('payment-log')}
              className={`px-3 py-1.5 text-xs font-bold rounded-lg transition-colors flex items-center gap-1 ${advSubTab === 'payment-log' ? 'bg-indigo-600 text-white shadow-sm' : 'bg-slate-100 text-slate-600 hover:bg-slate-200'}`}>
              <FaInfoCircle className="text-[9px]" /> Payment Log
            </button>
          </div>

          {/* —— Salary Settlement —— */}
          {advSubTab === 'settlement' && (
            <div className="bg-white border border-slate-200 rounded-lg shadow-sm">
              <div className="bg-gradient-to-r from-slate-50 to-slate-100 border-b-2 border-slate-200 px-4 py-2 flex items-center justify-between rounded-t-lg">
                <div className="flex items-center gap-2">
                  <FaUsers className="text-slate-700 text-xs" />
                  <span className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider">Salary Settlement</span>
                </div>
              </div>

              {(loading || ledgerLoading) ? (
                <div className="p-8 text-center text-slate-500 text-xs">Loading salary settlement...</div>
              ) : settlementRows.length > 0 ? (
                <div className="overflow-x-auto">
                  <table className="min-w-full text-xs border-collapse">
                    <thead>
                      <tr className="bg-gradient-to-r from-slate-50 to-slate-100 border-b-2 border-slate-200">
                        <th className="px-3 py-2 text-left text-[10px] font-semibold text-slate-500 uppercase">Name</th>
                        <th className="px-2 py-2 text-right text-[10px] font-semibold text-slate-500 uppercase">Carry Forward</th>
                        <th className="px-2 py-2 text-right text-[10px] font-semibold text-slate-500 uppercase">Current Month</th>
                        <th className="px-2 py-2 text-right text-[10px] font-semibold text-emerald-600 uppercase">Salary Paid</th>
                        <th className="px-2 py-2 text-right text-[10px] font-semibold text-amber-600 uppercase">Salary Pending</th>
                        <th className="px-2 py-2 text-right text-[10px] font-semibold text-indigo-600 uppercase">Payable Now</th>
                        <th className="px-2 py-2 text-center text-[10px] font-semibold text-slate-500 uppercase">Action</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {settlementRows.map((row) => (
                        <tr key={`settlement-${row.employeeId}`} className="hover:bg-indigo-50/30">
                          <td className="px-3 py-2 font-bold text-slate-800">{row.employeeName}</td>
                          <td className="px-2 py-2 text-right text-amber-700 font-bold">{fmt(row.carryForwardSalary)}</td>
                          <td className="px-2 py-2 text-right text-slate-700 font-bold">{fmt(row.currentMonthNet)}</td>
                          <td className="px-2 py-2 text-right text-emerald-600 font-bold">
                            {row.salaryPaid > 0 ? fmt(row.salaryPaid) : <span className="text-slate-300">—</span>}
                          </td>
                          <td className="px-2 py-2 text-right text-amber-600 font-bold">
                            {row.salaryPending > 0 ? fmt(row.salaryPending) : <span className="text-slate-300">—</span>}
                          </td>
                          <td className="px-2 py-2 text-right font-bold">
                            <span className={row.totalPayable < 0 ? 'text-red-600' : 'text-indigo-700'}>
                              {fmt(row.totalPayable)}
                            </span>
                          </td>
                          <td className="px-2 py-2 text-center">
                            <div className="flex items-center justify-center gap-2 flex-wrap">
                              {row.paymentStatus === 'Paid' && (
                                <span className="inline-flex px-2 py-1 bg-green-100 text-green-700 text-[10px] font-bold rounded-lg">Paid ✓</span>
                              )}
                              {row.carryForwarded && (
                                <span className="inline-flex px-2 py-1 bg-amber-100 text-amber-700 text-[10px] font-bold rounded-lg">Carried Fwd</span>
                              )}
                              {row.totalPayable < 0 && (
                                <span className="inline-flex px-2 py-1 bg-red-100 text-red-700 text-[10px] font-bold rounded-lg" title="Overpaid — credit for next month">Credit</span>
                              )}
                              {/* Pay button always shown so admin can pay any additional amount */}
                              <button onClick={() => openPayModal(row)}
                                className="px-2 py-1 bg-green-600 text-white text-[10px] font-bold rounded-lg hover:bg-green-700 shadow-sm">
                                Pay Salary
                              </button>
                              <button
                                onClick={() => openEmployeeSummary(row)}
                                title="View Full Statement"
                                className="p-1.5 bg-indigo-50 text-indigo-600 border border-indigo-200 rounded-lg hover:bg-indigo-100 hover:text-indigo-800 transition-colors shadow-sm"
                              >
                                <FaEye className="text-[10px]" />
                              </button>
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ) : (
                <div className="text-center py-6 text-slate-500 text-xs">No employees found for selected filter</div>
              )}
            </div>
          )}



          {/* —— Payment Log —— */}
          {advSubTab === 'payment-log' && (
            <div className="bg-white border border-slate-200 rounded-lg shadow-sm">
              <div className="bg-gradient-to-r from-slate-50 to-slate-100 border-b-2 border-slate-200 px-4 py-2 flex items-center justify-between rounded-t-lg">
                <div className="flex items-center gap-2">
                  <FaInfoCircle className="text-slate-700 text-xs" />
                  <span className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider">
                    Payment Log — {logMonthFilter === 'Default' ? `${monthNames[month - 1]} ${year}` : logMonthFilter === 'All' ? 'All History' : logMonthFilter}
                  </span>
                </div>
                <span className="text-xs text-slate-400">{filteredLogEntries.length} entries</span>
              </div>

              {/* Toolbar filters */}
              <div className="bg-slate-50 border-b border-slate-200 p-3 flex flex-wrap items-center gap-4">
                <div className="flex items-center gap-1.5">
                  <span className="text-[10px] font-bold text-slate-500 uppercase tracking-wider">Settlement Month:</span>
                  <select
                    value={logMonthFilter}
                    onChange={e => setLogMonthFilter(e.target.value)}
                    className="px-2.5 py-1 border border-slate-200 rounded-lg text-xs bg-white font-semibold text-slate-700 hover:border-slate-300 focus:outline-none focus:ring-1 focus:ring-indigo-500"
                  >
                    <option value="Default">Current View ({monthNames[month - 1]} {year})</option>
                    <option value="All">All Months</option>
                    {uniqueLogMonths.map(m => (
                      <option key={m} value={m}>{m}</option>
                    ))}
                  </select>
                </div>

                <div className="flex items-center gap-1.5">
                  <span className="text-[10px] font-bold text-slate-500 uppercase tracking-wider">Employee/Driver:</span>
                  <select
                    value={logEmployeeFilter}
                    onChange={e => setLogEmployeeFilter(e.target.value)}
                    className="px-2.5 py-1 border border-slate-200 rounded-lg text-xs bg-white font-semibold text-slate-700 hover:border-slate-300 focus:outline-none focus:ring-1 focus:ring-indigo-500"
                  >
                    <option value="All">All Employees</option>
                    {uniqueLogEmployees.map(emp => (
                      <option key={emp} value={emp}>{emp}</option>
                    ))}
                  </select>
                </div>
              </div>

              {(loading || ledgerLoading) ? (
                <div className="p-8 text-center text-slate-500 text-xs">Loading payment log...</div>
              ) : filteredLogEntries.length > 0 ? (
                <div className="overflow-x-auto">
                  <table className="min-w-full text-xs border-collapse">
                    <thead>
                      <tr className="bg-gradient-to-r from-slate-50 to-slate-100 border-b-2 border-slate-200">
                        <th className="px-3 py-2 text-left text-[10px] font-semibold text-slate-500 uppercase">Date & Time</th>
                        <th className="px-3 py-2 text-left text-[10px] font-semibold text-slate-500 uppercase">Employee</th>
                        <th className="px-2 py-2 text-left text-[10px] font-semibold text-slate-500 uppercase">Type</th>
                        <th className="px-2 py-2 text-left text-[10px] font-semibold text-slate-500 uppercase">Description</th>
                        <th className="px-2 py-2 text-left text-[10px] font-semibold text-slate-500 uppercase">Note</th>
                        <th className="px-2 py-2 text-left text-[10px] font-semibold text-slate-500 uppercase">Details</th>
                        <th className="px-2 py-2 text-right text-[10px] font-semibold text-slate-500 uppercase">Amount</th>
                        <th className="px-2 py-2 text-left text-[10px] font-semibold text-slate-500 uppercase">Mode</th>
                        <th className="px-2 py-2 text-left text-[10px] font-semibold text-slate-500 uppercase">Reference</th>
                        <th className="px-2 py-2 text-center text-[10px] font-semibold text-slate-500 uppercase">Action</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {filteredLogEntries.map((entry, idx) => (
                        <tr key={`${entry.id}-${idx}`} className={`hover:bg-slate-50 ${entry.type === 'carry_forward' ? 'bg-amber-50/40' : idx % 2 === 0 ? '' : 'bg-slate-50/40'}`}>
                          <td className="px-3 py-2 text-slate-600 font-mono text-[10px] whitespace-nowrap">
                            {entry.date ? (
                              <>
                                <div>{new Date(entry.date).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' })}</div>
                                <div className="text-[9px] text-slate-400">{new Date(entry.date).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', hour12: true })}</div>
                              </>
                            ) : '—'}
                          </td>
                          <td className="px-3 py-2 font-bold text-slate-800">{entry.employeeName || '—'}</td>
                          <td className="px-2 py-2">
                            <span className={`px-1.5 py-0.5 rounded text-[9px] font-bold ${
                              entry.type === 'carry_forward' ? 'bg-amber-100 text-amber-700' :
                              entry.color === 'green' ? 'bg-green-100 text-green-700' :
                              entry.color === 'blue' ? 'bg-blue-100 text-blue-700' : 'bg-slate-100 text-slate-600'
                            }`}>
                              {entry.label}
                            </span>
                          </td>
                          <td className="px-2 py-2 text-slate-600 max-w-[130px] truncate">{entry.description || '—'}</td>
                          <td className="px-2 py-2">
                            {entry.note && <span className={`px-1.5 py-0.5 rounded text-[9px] font-bold ${
                              entry.note === 'Overpayment' ? 'bg-red-100 text-red-700' :
                              entry.note === 'Partial' ? 'bg-blue-100 text-blue-600' :
                              'bg-amber-100 text-amber-700'
                            }`}>{entry.note}</span>}
                          </td>
                          <td className="px-2 py-2 text-slate-500 font-mono text-[9px] max-w-[200px] truncate" title={entry.details}>
                            {entry.details || '—'}
                          </td>
                          <td className="px-2 py-2 text-right font-bold">
                            <span className={entry.type === 'carry_forward' ? 'text-amber-700' : entry.color === 'green' ? 'text-green-700' : entry.color === 'blue' ? 'text-red-600' : 'text-amber-700'}>
                              {fmt(entry.amount)}
                            </span>
                          </td>
                          <td className="px-2 py-2 text-slate-600 capitalize">{entry.mode}</td>
                          <td className="px-2 py-2 text-slate-500 max-w-[100px] truncate">{entry.reference || '—'}</td>
                          <td className="px-2 py-2 text-center">
                            {entry.type !== 'carry_forward' && (
                              <button
                                onClick={() => handleDeletePaymentLogEntry(entry)}
                                title="Delete Payment Entry"
                                className="p-1 bg-red-50 text-red-600 border border-red-100 rounded hover:bg-red-100 hover:text-red-800 transition-colors shadow-sm"
                              >
                                <FaTrash className="text-[9px]" />
                              </button>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ) : (
                <div className="text-center py-8 text-slate-500">
                  <FaInfoCircle className="mx-auto text-2xl mb-2 text-slate-400" />
                  <p className="font-bold text-sm">No payment entries found</p>
                  <p className="text-xs mt-1">Try adjusting your filters above</p>
                </div>
              )}
            </div>
          )}

        </div>
      )}


      {/* ========== PAY MODAL ========== */}
      {payModal && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50" onClick={() => setPayModal(null)}>
          <div className="bg-white rounded-xl shadow-2xl w-full max-w-lg mx-4 max-h-[92vh] flex flex-col" onClick={e => e.stopPropagation()}>
            <div className="px-4 py-3 border-b border-slate-200 flex items-center justify-between flex-shrink-0">
              <h3 className="font-bold text-slate-800 text-sm">Pay Salary — {payModal.employeeName}</h3>
              <button onClick={() => setPayModal(null)} className="text-slate-400 hover:text-slate-600"><FaTimes /></button>
            </div>
            <div className="p-4 space-y-3 overflow-y-auto flex-1">
              {/* Summary */}
              <div className="bg-slate-50 rounded-lg p-3 text-xs space-y-1">
                <div className="flex justify-between"><span className="text-slate-500">Employee:</span><span className="font-bold">{payModal.employeeName}</span></div>
                <div className="flex justify-between"><span className="text-slate-500">Type:</span><span className="font-bold">{payModal.employeeType}</span></div>
                <div className="flex justify-between"><span className="text-slate-500">Carry Forward:</span><span className="font-bold">{fmt(payModal.carryForwardSalary)}</span></div>
                <div className="flex justify-between"><span className="text-slate-500">Current Month:</span><span className="font-bold">{fmt(payModal.currentMonthNet)}</span></div>
                <div className="flex justify-between"><span className="text-slate-500">Settlement Base:</span><span className="font-bold">{fmt(payModal.settlementBaseAmount)}</span></div>
                {Number(payModal.paidAmount || 0) > 0 && (
                  <div className="flex justify-between text-green-700 font-semibold"><span className="text-slate-500">Already Paid:</span><span>{fmt(payModal.paidAmount)}</span></div>
                )}
                {Number(payModal.carriedForwardAmount || 0) > 0 && (
                  <div className="flex justify-between text-amber-700 font-semibold"><span className="text-slate-500">Already Carried Forward:</span><span>{fmt(payModal.carriedForwardAmount)}</span></div>
                )}
                <div className="flex justify-between border-t pt-1"><span className="text-indigo-700 font-bold">Total Payable:</span><span className="font-bold text-indigo-700">{fmt(payModal.totalPayable)}</span></div>
              </div>


              {/* —— Amount to Pay (supports any amount; overpayment = credit) —— */}
              {(() => {
                const remaining = Math.max(0, payModal.settlementBaseAmount - Number(payModal.paidAmount || 0) - Number(payModal.carriedForwardAmount || 0));
                const partialAmt = parseFloat(payForm.partialAmount || 0);
                const paying = partialAmt > 0 ? partialAmt : remaining;
                const overpaid = paying > remaining;
                return (
                  <div className="bg-indigo-50 border border-indigo-200 rounded-lg p-3 space-y-2">
                    <label className="text-[10px] font-bold text-indigo-700 uppercase block">Amount to Pay Now</label>
                    <input
                      type="number" min="1" step="1"
                      value={payForm.partialAmount}
                      onChange={e => setPayForm(f => ({ ...f, partialAmount: e.target.value }))}
                      placeholder={`Full: ₹${Math.round(remaining)}`}
                      className="w-full px-2 py-1.5 border border-indigo-300 rounded-lg text-xs font-bold"
                    />
                    <div className="flex justify-between text-[10px]">
                      <span className="text-indigo-700 font-bold">Paying now: {fmt(paying)}</span>
                      {overpaid
                        ? <span className="text-red-600 font-bold">⚠ Overpayment — credit of {fmt(paying - remaining)} next month</span>
                        : remaining - paying > 0.5
                          ? <span className="text-amber-600 font-bold">Remaining unpaid: {fmt(remaining - paying)}</span>
                          : <span className="text-green-600 font-bold">Full payment ✓</span>}
                    </div>
                  </div>
                );
              })()}

              {/* Payment Mode */}
              <div>
                <label className="text-[10px] font-bold text-slate-600 uppercase block mb-1">Payment Mode</label>
                <select value={payForm.paymentMode} onChange={async e => {
                  const value = e.target.value;
                  setPayForm(f => ({ ...f, paymentMode: value }));
                  if (value === 'Cash') await loadSalaryCashAvailability(payForm.payDate);
                }} className="w-full px-2 py-1.5 border border-slate-200 rounded-lg text-xs">
                  <option value="Cash">Cash</option>
                  <option value="Bank Transfer">Bank Transfer</option>
                  <option value="UPI">UPI</option>
                  <option value="Cheque">Cheque</option>
                  <option value="Other">Other</option>
                </select>
              </div>

              {/* Payment Date (all modes) */}
              <div>
                <label className="text-[10px] font-bold text-slate-600 uppercase block mb-1">Payment Date</label>
                <input type="date" value={payForm.payDate}
                  onChange={async e => {
                    const d = e.target.value;
                    setPayForm(f => ({ ...f, payDate: d }));
                    if (payForm.paymentMode === 'Cash') await loadSalaryCashAvailability(d);
                  }}
                  className="w-full px-2 py-1.5 border border-slate-200 rounded-lg text-xs" />
              </div>

              {/* Cash Denominations (date-aware) */}
              {payForm.paymentMode === 'Cash' && (
                <div className="bg-amber-50 border border-amber-200 rounded-lg p-3 space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-[10px] font-bold text-amber-700 uppercase">Cash Denominations — {payForm.payDate || 'Today'}</span>
                    <button type="button" onClick={() => loadSalaryCashAvailability(payForm.payDate)}
                      className="px-2 py-0.5 bg-amber-100 text-amber-700 text-[9px] font-bold rounded hover:bg-amber-200">
                      Refresh Available
                    </button>
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    {DENOMINATION_FIELDS.map((field) => (
                      <div key={field.key} className="bg-white border border-amber-200 rounded p-2">
                        <div className="flex items-center justify-between mb-1">
                          <span className="text-[10px] font-bold text-slate-700">{field.label}</span>
                          <span className="text-[9px] text-amber-700">Avail: {cashAvailabilityLoading ? '...' : (availableSalaryCash[field.key] || 0)}</span>
                        </div>
                        <input type="number" min="0" value={salaryCashDenominations[field.key] || ''}
                          onChange={(e) => { const value = Math.max(0, parseInt(e.target.value, 10) || 0); setSalaryCashDenominations((prev) => ({ ...prev, [field.key]: value })); }}
                          className="w-full px-2 py-1 border border-slate-200 rounded text-xs" placeholder="0" />
                      </div>
                    ))}
                  </div>
                  <div className="bg-white border border-amber-200 rounded p-2">
                    <div className="flex items-center justify-between mb-1">
                      <span className="text-[10px] font-bold text-slate-700">Coins (₹ total)</span>
                      <span className="text-[9px] text-amber-700">Avail: ₹{cashAvailabilityLoading ? '...' : (availableSalaryCash.coins || 0)}</span>
                    </div>
                    <input type="number" min="0" value={salaryCashDenominations.coins || ''}
                      onChange={(e) => { const value = Math.max(0, parseFloat(e.target.value) || 0); setSalaryCashDenominations((prev) => ({ ...prev, coins: value })); }}
                      className="w-full px-2 py-1 border border-slate-200 rounded text-xs" placeholder="0" />
                  </div>
                  <div className="text-[11px] font-bold text-slate-700 bg-white border border-amber-200 rounded p-2 flex justify-between">
                    <span>Denomination Total</span>
                    <span>{fmt(getSalaryCashDenominationTotal(salaryCashDenominations))}</span>
                  </div>
                </div>
              )}

              <div>
                <label className="text-[10px] font-bold text-slate-600 uppercase block mb-1">Reference (Optional)</label>
                <input type="text" value={payForm.paymentReference} onChange={e => setPayForm(f => ({ ...f, paymentReference: e.target.value }))}
                  className="w-full px-2 py-1.5 border border-slate-200 rounded-lg text-xs" placeholder="Transaction ID / Reference" />
              </div>
            </div>
            <div className="px-4 py-3 border-t border-slate-200 flex justify-end gap-2 flex-shrink-0">
              <button onClick={() => setPayModal(null)}
                className="px-4 py-1.5 bg-slate-200 text-slate-700 text-xs font-bold rounded-lg">Cancel</button>
              <button onClick={() => handleCarryForward(payModal)}
                className="px-4 py-1.5 bg-amber-600 text-white text-xs font-bold rounded-lg hover:bg-amber-700">
                Carry Forward
              </button>
              <button onClick={() => handleMarkPaid(payModal)}
                className="px-4 py-1.5 bg-green-600 text-white text-xs font-bold rounded-lg hover:bg-green-700 flex items-center gap-1">
                <FaCheck className="text-[8px]" /> Confirm Payment
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ════════ Employee Summary / Transaction Statement Modal ════════ */}
      {employeeSummaryModal && (() => {
        const { row, empSlips } = employeeSummaryModal;
        const mnShort = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];

        // Build list of distinct months from slips
        const monthOptions = [];
        const seen = new Set();
        empSlips.forEach(item => {
          const m = item.month;
          const y = item.year;
          if (m && y) {
            const k = `${y}-${m}`;
            if (!seen.has(k)) { seen.add(k); monthOptions.push({ label: `${mnShort[m-1]} ${y}`, value: k, m: Number(m), y: Number(y) }); }
          }
        });
        monthOptions.sort((a, b) => a.y !== b.y ? a.y - b.y : a.m - b.m);

        // Filter slips by selected month
        const filteredSlips = empSummaryMonthFilter === 'all'
          ? empSlips
          : empSlips.filter(s => `${s.year}-${s.month}` === empSummaryMonthFilter);

        // Build transaction log — individual payment entries + earned + carry-forward
        const txns = [];
        filteredSlips.forEach(slip => {
          const slipPeriod = `${mnShort[Number(slip.month)-1]} ${slip.year}`;
          // Salary earned entry
          txns.push({
            date: slip.createdAt,
            type: 'earned',
            label: 'Salary Earned',
            period: slipPeriod,
            amount: Number(slip.netSalary || 0),
            mode: '—',
            reference: '',
            note: slip.remarks === '__CARRY_FORWARD__' ? 'Carry Forward' : ''
          });

          // Carry forward (unpaid portion carried to next month)
          if (slip.remarks === '__CARRY_FORWARD__') {
            const cfAmt = Math.max(0, Number(slip.netSalary || 0) - Number(slip.paidAmount || 0));
            if (cfAmt > 0) {
              txns.push({
                date: slip.updatedAt || slip.createdAt,
                type: 'carry_forward',
                label: 'Carry Forward',
                period: slipPeriod,
                amount: cfAmt,
                mode: '—',
                reference: '',
                note: 'Pending → Next Month'
              });
            }
          }

          // Individual payment entries from paymentHistory (each = one payment action)
          const history = Array.isArray(slip.paymentHistory) ? slip.paymentHistory : [];
          if (history.length > 0) {
            history.forEach(ph => {
              txns.push({
                date: ph.paymentDate || ph.createdAt || slip.updatedAt,
                type: 'salary_paid',
                label: 'Salary Paid',
                period: slipPeriod,
                amount: Number(ph.amount),
                mode: ph.paymentMode || '—',
                reference: ph.paymentReference || '',
                note: ph.note || ''
              });
            });
          } else if (Number(slip.paidAmount || 0) > 0) {
            // Legacy slip with no paymentHistory
            txns.push({
              date: slip.paymentDate || slip.updatedAt || slip.createdAt,
              type: 'salary_paid',
              label: 'Salary Paid',
              period: slipPeriod,
              amount: Number(slip.paidAmount),
              mode: slip.paymentMode || '—',
              reference: slip.paymentReference || '',
              note: Number(slip.paidAmount) > Number(slip.netSalary) ? 'Overpayment' : ''
            });
          }
        });
        txns.sort((a, b) => new Date(a.date) - new Date(b.date));

        // Summary stats
        const totalEarned = filteredSlips.reduce((s, sl) => s + Number(sl.netSalary || 0), 0);
        const totalPaid = filteredSlips.reduce((s, sl) => s + Number(sl.paidAmount || 0), 0);
        const totalCarryForward = filteredSlips.reduce((s, sl) => {
          if (sl.remarks === '__CARRY_FORWARD__') return s + Math.max(0, Number(sl.netSalary || 0) - Number(sl.paidAmount || 0));
          return s;
        }, 0);
        const balancePending = totalEarned - totalPaid;

        const typeStyle = {
          earned: { bg: 'bg-blue-50', border: 'border-blue-200', text: 'text-blue-700', dot: 'bg-blue-500', sign: '+', amtCol: 'text-blue-700' },
          salary_paid: { bg: 'bg-green-50', border: 'border-green-200', text: 'text-green-700', dot: 'bg-green-500', sign: '−', amtCol: 'text-green-700' },
          carry_forward: { bg: 'bg-amber-50', border: 'border-amber-200', text: 'text-amber-700', dot: 'bg-amber-400', sign: '→', amtCol: 'text-amber-700' },
        };

        const fmtDate = (d) => {
          if (!d) return '—';
          const dt = new Date(d);
          if (isNaN(dt.getTime())) return '—';
          return dt.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' })
            + ' ' + dt.toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', hour12: true });
        };


        return (
          <div className="fixed inset-0 bg-black/60 backdrop-blur-sm z-50 flex items-center justify-center p-2" onClick={() => setEmployeeSummaryModal(null)}>
            <div className="bg-white rounded-2xl shadow-2xl w-full max-w-2xl max-h-[92vh] flex flex-col" onClick={e => e.stopPropagation()}>

              {/* Header */}
              <div className="bg-gradient-to-r from-indigo-600 to-indigo-800 rounded-t-2xl px-5 py-4 flex items-start justify-between flex-shrink-0">
                <div>
                  <div className="flex items-center gap-2">
                    <FaFileAlt className="text-white text-sm" />
                    <span className="text-white font-bold text-sm">Employee Statement</span>
                  </div>
                  <div className="text-indigo-200 text-xs mt-0.5">{row.employeeName} · {row.employeeType}</div>
                </div>
                <button onClick={() => setEmployeeSummaryModal(null)} className="text-white/70 hover:text-white text-lg leading-none">✕</button>
              </div>

              {/* Month Filter */}
              <div className="px-5 py-3 bg-slate-50 border-b border-slate-200 flex items-center gap-2 flex-wrap flex-shrink-0">
                <span className="text-[10px] font-bold text-slate-500 uppercase">Filter by Month:</span>
                <button
                  onClick={() => setEmpSummaryMonthFilter('all')}
                  className={`px-2.5 py-1 rounded-full text-[10px] font-bold border transition-colors ${empSummaryMonthFilter === 'all' ? 'bg-indigo-600 text-white border-indigo-600' : 'bg-white text-slate-600 border-slate-300 hover:border-indigo-400'}`}
                >All Months</button>
                {monthOptions.map(opt => (
                  <button key={opt.value}
                    onClick={() => setEmpSummaryMonthFilter(opt.value)}
                    className={`px-2.5 py-1 rounded-full text-[10px] font-bold border transition-colors ${empSummaryMonthFilter === opt.value ? 'bg-indigo-600 text-white border-indigo-600' : 'bg-white text-slate-600 border-slate-300 hover:border-indigo-400'}`}
                  >{opt.label}</button>
                ))}
              </div>

              {/* Summary Cards */}
              <div className="px-5 py-3 grid grid-cols-2 sm:grid-cols-4 gap-2 flex-shrink-0 border-b border-slate-200">
                {[
                  { label: 'Total Earned', value: totalEarned, color: 'text-blue-700', bg: 'bg-blue-50' },
                  { label: 'Total Salary Paid', value: totalPaid, color: 'text-green-700', bg: 'bg-green-50' },
                  { label: 'Carry Forward', value: totalCarryForward, color: 'text-amber-700', bg: 'bg-amber-50' },
                  { label: 'Balance Pending', value: balancePending, color: balancePending < 0 ? 'text-red-600' : 'text-indigo-700', bg: balancePending < 0 ? 'bg-red-50' : 'bg-indigo-50' },
                ].map(c => (
                  <div key={c.label} className={`${c.bg} rounded-xl px-3 py-2`}>
                    <div className="text-[9px] font-bold text-slate-500 uppercase">{c.label}</div>
                    <div className={`text-sm font-bold ${c.color} mt-0.5`}>{fmt(c.value)}</div>
                  </div>
                ))}
              </div>

              {/* Per-Month Salary Breakdown (only when "All" selected) */}
              {empSummaryMonthFilter === 'all' && filteredSlips.length > 0 && (
                <div className="px-5 py-3 border-b border-slate-200 flex-shrink-0">
                  <div className="text-[10px] font-bold text-slate-500 uppercase mb-2">Month-wise Salary Breakdown</div>
                  <div className="overflow-x-auto">
                    <table className="w-full text-[10px]">
                      <thead>
                        <tr className="bg-slate-100 rounded">
                          <th className="px-2 py-1 text-left font-bold text-slate-600">Month</th>
                          <th className="px-2 py-1 text-right font-bold text-slate-600">Days</th>
                          <th className="px-2 py-1 text-right font-bold text-slate-600">Rate/Day</th>
                          <th className="px-2 py-1 text-right font-bold text-slate-600">Gross</th>
                          <th className="px-2 py-1 text-right font-bold text-slate-600">Net Earned</th>
                          <th className="px-2 py-1 text-right font-bold text-slate-600">Paid</th>
                          <th className="px-2 py-1 text-right font-bold text-slate-600">Pending</th>
                          <th className="px-2 py-1 text-center font-bold text-slate-600">Status</th>
                        </tr>
                      </thead>
                      <tbody>
                        {filteredSlips.map((slip, i) => {
                          const earned = Number(slip.netSalary || 0);
                          const paid = Number(slip.paidAmount || 0);
                          const pending = Math.max(0, earned - paid);
                          const daysWorked = slip.attendance?.presentDays ?? slip.daysWorked ?? '—';
                          const ratePerDay = slip.ratePerDay ?? slip.salaryPerDay ?? (slip.monthlySalary ? Math.round(slip.monthlySalary / 26) : '—');
                          const gross = slip.grossSalary || earned;
                          return (
                            <tr key={i} className="border-t border-slate-100 hover:bg-slate-50">
                              <td className="px-2 py-1.5 font-semibold text-slate-700">{mnShort[Number(slip.month)-1]} {slip.year}</td>
                              <td className="px-2 py-1.5 text-right text-slate-600">{typeof daysWorked === 'number' ? Number(daysWorked).toLocaleString('en-IN', { maximumFractionDigits: 1 }) : daysWorked}</td>
                              <td className="px-2 py-1.5 text-right text-slate-600">{typeof ratePerDay === 'number' ? fmt(ratePerDay) : ratePerDay}</td>
                              <td className="px-2 py-1.5 text-right text-slate-600">{fmt(gross)}</td>
                              <td className="px-2 py-1.5 text-right font-bold text-blue-700">{fmt(earned)}</td>
                              <td className="px-2 py-1.5 text-right text-green-700 font-bold">{paid > 0 ? fmt(paid) : '—'}</td>
                              <td className="px-2 py-1.5 text-right text-red-600 font-bold">{pending > 0 ? fmt(pending) : <span className="text-green-600">✓</span>}</td>
                              <td className="px-2 py-1.5 text-center">
                                <span className={`px-1.5 py-0.5 rounded text-[9px] font-bold ${slip.status === 'Paid' ? 'bg-green-100 text-green-700' : slip.remarks === '__CARRY_FORWARD__' ? 'bg-amber-100 text-amber-700' : 'bg-slate-100 text-slate-600'}`}>
                                  {slip.status === 'Paid' ? 'Paid' : slip.remarks === '__CARRY_FORWARD__' ? 'CF' : 'Pending'}
                                </span>
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}

              {/* Transaction Log */}
              <div className="flex-1 overflow-y-auto px-5 py-3">
                <div className="text-[10px] font-bold text-slate-500 uppercase mb-2">Transaction Log</div>
                {txns.length === 0 ? (
                  <div className="text-center text-xs text-slate-400 py-6">No transactions found for this period.</div>
                ) : (
                  <div className="space-y-1.5">
                    {txns.map((tx, i) => {
                      const st = typeStyle[tx.type] || typeStyle.earned;
                      return (
                        <div key={i} className={`flex items-center gap-3 px-3 py-2 rounded-xl border ${st.bg} ${st.border}`}>
                          <div className={`w-2 h-2 rounded-full flex-shrink-0 ${st.dot}`} />
                          <div className="flex-1 min-w-0">
                            <div className="flex items-center gap-1.5 flex-wrap">
                              <span className={`text-[10px] font-bold ${st.text}`}>{tx.label}</span>
                              <span className="text-[9px] text-slate-400">·</span>
                              <span className="text-[9px] text-slate-500 font-medium">{tx.period}</span>
                              {tx.note && <span className="text-[9px] bg-white/70 border border-current px-1 rounded font-bold" style={{color:'inherit'}}>{tx.note}</span>}
                            </div>
                            <div className="flex items-center gap-2 mt-0.5 flex-wrap">
                              <span className="text-[9px] text-slate-500">{fmtDate(tx.date)}</span>
                              {tx.mode && tx.mode !== '—' && <span className="text-[9px] text-slate-400 bg-white/60 px-1 rounded">{tx.mode}</span>}
                              {tx.reference && tx.reference !== '—' && <span className="text-[9px] text-slate-400 truncate max-w-[120px]">{tx.reference}</span>}
                            </div>
                          </div>
                          <div className={`text-[11px] font-bold flex-shrink-0 ${st.amtCol}`}>
                            {st.sign} {fmt(tx.amount)}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* Footer */}
              <div className="px-5 py-3 border-t border-slate-200 flex justify-end flex-shrink-0 bg-slate-50 rounded-b-2xl">
                <button onClick={() => setEmployeeSummaryModal(null)}
                  className="px-5 py-1.5 bg-indigo-600 text-white text-xs font-bold rounded-lg hover:bg-indigo-700">
                  Close
                </button>
              </div>
            </div>
          </div>
        );
      })()}

      {/* ════════ EMPLOYEE PROFILE MODAL ════════ */}
      {employeeProfileModal && (() => {
        const emp = employeeProfileModal;
        const mn = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];

        const empId = String(emp.employeeId);

        const currentSlip = salarySlipsHistory.find(s =>
          String(s.employeeId?._id || s.employeeId) === empId &&
          Number(s.month) === month &&
          Number(s.year) === year
        ) || emp;

        // Attendance
        const presentDays   = Number(emp.attendance?.presentDays ?? 0);
        const halfDays      = Number(emp.attendance?.halfDays ?? 0);
        const absentDays    = Number(emp.attendance?.absentDays ?? 0);
        const totalWorkDays = Number(emp.attendance?.totalDays ?? (presentDays + absentDays));
        const workingDays   = Number(emp.attendance?.workingDays ?? (presentDays + halfDays * 0.5));
        const dailyRate     = Number(emp.dailyWage || 0);
        const salesCases    = Number(emp.saleQty ?? emp.totalSalesCases ?? emp.totalSales ?? 0);
        const commPerCase   = Number(emp.commissionPerUnit || 0);

        // Earnings
        const baseSalary    = emp.earnings?.basicAmount ?? Math.round(workingDays * dailyRate);
        const commAmount    = emp.earnings?.commission  ?? Math.round(salesCases * commPerCase);
        const additions     = Number(emp.earnings?.additions ?? 0);
        const totalEarned   = Number(emp.grossSalary ?? (baseSalary + commAmount + additions));

        // Total Paid in Current Month from paymentHistory
        const totalPaidCurrentMonth = currentSlip
          ? (currentSlip.paymentHistory || []).reduce((sum, ph) => sum + Number(ph.amount || 0), 0)
          : Number(emp.paidAmount || 0);

        // Deductions & Advance Split from Payment History
        const inMonthPayments = currentSlip ? (currentSlip.paymentHistory || []) : [];
        const sortedPayments = [...inMonthPayments].sort((a, b) => new Date(a.paymentDate || a.createdAt) - new Date(b.paymentDate || b.createdAt));

        const advancesTakenList = [];
        const inMonthAdvancesList = [];

        let runningSum = 0;
        sortedPayments.forEach((p) => {
          const amt = Number(p.amount || 0);
          const pDate = p.paymentDate || p.createdAt;
          const pMode = p.paymentMode || 'Cash';
          const pRef = p.paymentReference || '';
          
          if (runningSum + amt <= totalEarned) {
            inMonthAdvancesList.push({
              date: pDate,
              amount: amt,
              reason: `Salary Payment (${pMode})${pRef ? ` Ref: ${pRef}` : ''}`
            });
          } else if (runningSum >= totalEarned) {
            advancesTakenList.push({
              date: pDate,
              amount: amt,
              reason: `Advance (Overpaid) (${pMode})${pRef ? ` Ref: ${pRef}` : ''}`,
              status: 'Active'
            });
          } else {
            const salaryPart = totalEarned - runningSum;
            const advancePart = runningSum + amt - totalEarned;
            
            inMonthAdvancesList.push({
              date: pDate,
              amount: salaryPart,
              reason: `Salary portion (${pMode})${pRef ? ` Ref: ${pRef}` : ''}`
            });
            advancesTakenList.push({
              date: pDate,
              amount: advancePart,
              reason: `Advance portion (Overpaid) (${pMode})${pRef ? ` Ref: ${pRef}` : ''}`,
              status: 'Active'
            });
          }
          runningSum += amt;
        });

        // Totals
        let totalAdvance = 0;
        let totalPending = 0;
        if (totalPaidCurrentMonth > totalEarned) {
          totalAdvance = totalPaidCurrentMonth - totalEarned;
          totalPending = 0;
        } else {
          totalAdvance = 0;
          totalPending = totalEarned - totalPaidCurrentMonth;
        }

        // Calculate cumulative overpayments from previous months (as advances)
        let previousMonthsOverpayments = 0;
        salarySlipsHistory.forEach(s => {
          const sEmpId = String(s.employeeId?._id || s.employeeId);
          const sM = Number(s.month), sY = Number(s.year);
          if (sEmpId === empId) {
            if (sY < year || (sY === year && sM < month)) {
              const overpayment = Math.max(0, Number(s.paidAmount || 0) - Number(s.netSalary || 0));
              previousMonthsOverpayments += overpayment;
            }
          }
        });

        const totalPendingAdvances = employeeAdvances
          .filter(a => ['Pending', 'Approved', 'Recovering'].includes(a.status))
          .reduce((sum, a) => sum + (a.recovery?.remainingAmount || 0), 0) + previousMonthsOverpayments;
        const overallTotalAdvance = totalPendingAdvances + totalAdvance;

        // Keep variables for other sections
        const netSalary     = totalEarned - totalPaidCurrentMonth;
        const paidAmount    = totalPaidCurrentMonth;
        const amtToBePaid   = totalPending;

        // Salary history from ledger (last 6 months for this employee)
        const empHistory = salarySlipsHistory
          .filter(s => String(s.employeeId?._id || s.employeeId) === empId)
          .sort((a, b) => (a.year !== b.year ? b.year - a.year : b.month - a.month))
          .slice(0, 6);

        // Old month salaries (all slips from previous months)
        const oldMonthSlips = salarySlipsHistory
          .filter(s => {
            const sEmpId = String(s.employeeId?._id || s.employeeId);
            const sM = Number(s.month), sY = Number(s.year);
            if (sEmpId !== empId) return false;
            if (sY === year && sM === month) return false; // skip current
            return true;
          })
          .sort((a, b) => (a.year !== b.year ? b.year - a.year : b.month - a.month))
          .slice(0, 3); // show last 3 slips for Old Month Salaries

        const totalOldMonthSlipsNet = oldMonthSlips.reduce((sum, sl) => sum + Number(sl.netSalary || 0), 0);
        const totalOldPending = oldMonthSlips.reduce((sum, sl) => sum + Math.max(0, Number(sl.netSalary || 0) - Number(sl.paidAmount || 0)), 0);

        // Build list of all advances taken (both database advances and current/previous overpayments)
        const mergedAdvances = [];

        // 1. Database advances
        employeeAdvances
          .filter(a => ['Pending', 'Approved', 'Recovering'].includes(a.status))
          .forEach(a => {
            mergedAdvances.push({
              date: a.advanceDate || a.createdAt,
              amount: a.amount,
              remaining: a.recovery?.remainingAmount ?? a.amount,
              reason: a.reason || 'Salary Advance',
              status: a.status === 'Pending' ? 'Pending Approval' : a.status
            });
          });

        // 2. Previous months' overpayments
        salarySlipsHistory.forEach(s => {
          const sEmpId = String(s.employeeId?._id || s.employeeId);
          const sM = Number(s.month), sY = Number(s.year);
          if (sEmpId === empId) {
            if (sY < year || (sY === year && sM < month)) {
              const overpayment = Math.max(0, Number(s.paidAmount || 0) - Number(s.netSalary || 0));
              if (overpayment > 0) {
                mergedAdvances.push({
                  date: s.paymentDate || s.updatedAt || s.createdAt,
                  amount: overpayment,
                  remaining: overpayment,
                  reason: `Overpayment (${mn[sM - 1]} ${sY})`,
                  status: 'Active'
                });
              }
            }
          }
        });

        // 3. Current month's overpayments (from advancesTakenList)
        advancesTakenList.forEach(a => {
          mergedAdvances.push({
            date: a.date,
            amount: a.amount,
            remaining: a.amount,
            reason: a.reason,
            status: a.status
          });
        });

        mergedAdvances.sort((a, b) => new Date(b.date) - new Date(a.date)); // Sort descending by date (most recent first)

        const totalAdvancesTakenAmount = mergedAdvances.reduce((sum, a) => sum + (a.amount || 0), 0);
        const totalPendingAdvancesAmount = mergedAdvances.reduce((sum, a) => sum + (a.remaining || 0), 0);
        const totalInMonthAmount = inMonthAdvancesList.reduce((sum, a) => sum + (a.amount || 0), 0);

        const overallTotalPending = totalPending + totalOldPending;
        const grandTotalBalance = overallTotalPending - overallTotalAdvance;

        // Initials avatar
        const initials = (emp.employeeName || '?').split(' ').map(w => w[0]).join('').toUpperCase().slice(0, 2);
        const avatarPalette = [
          ['#4f46e5', '#312e81'], // Indigo
          ['#0891b2', '#083344'], // Cyan
          ['#059669', '#022c22'], // Emerald
          ['#d97706', '#451a03'], // Amber
          ['#dc2626', '#450a0a'], // Red
          ['#7c3aed', '#2e1065'], // Violet
        ];
        const [av1, av2] = avatarPalette[(emp.employeeName || '').charCodeAt(0) % avatarPalette.length];

        // Open pay modal for this employee
        const handleProfilePay = () => {
          const settRow = settlementRows.find(r => String(r.employeeId) === empId);
          if (settRow) {
            openPayModal(settRow);
          } else {
            // build a fake row from current emp
            openPayModal({ ...emp, settlementBaseAmount: netSalary, currentMonthNet: netSalary, carryForwardSalary: 0, carriedForwardAmount: 0, totalPayable: amtToBePaid });
          }
          setEmployeeProfileModal(null);
        };

        return (
          <div
            className="fixed inset-0 bg-black/60 backdrop-blur-sm z-50 flex items-center justify-center p-4"
            onClick={() => setEmployeeProfileModal(null)}
          >
            <div
              className="bg-[#f8fafc] rounded-2xl shadow-2xl w-full max-w-7xl max-h-[96vh] flex flex-col overflow-hidden"
              onClick={e => e.stopPropagation()}
            >
              {/* ── TOP BAR ── */}
              <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200 bg-white flex-shrink-0">
                <div className="flex items-center gap-3">
                  <button
                    onClick={() => setEmployeeProfileModal(null)}
                    className="text-slate-500 hover:text-slate-800 text-lg flex items-center justify-center p-1.5 rounded-full hover:bg-slate-100 transition-colors"
                  >
                    ←
                  </button>
                  <h2 className="text-lg font-bold text-slate-800 flex items-center gap-2">
                    Employee Profile
                  </h2>
                </div>
                <div className="flex items-center gap-3">
                  <div className="flex items-center gap-1 text-xs font-bold text-slate-600 bg-slate-100 border border-slate-200 px-2.5 py-1 rounded-lg">
                    <FaCalendarAlt className="text-slate-500 text-xs mr-1" />
                    <select
                      value={month}
                      onChange={e => setMonth(parseInt(e.target.value))}
                      className="bg-transparent border-none text-xs font-bold text-slate-600 focus:outline-none cursor-pointer"
                    >
                      {mn.map((mName, i) => <option key={i} value={i + 1}>{mName}</option>)}
                    </select>
                    <select
                      value={year}
                      onChange={e => setYear(parseInt(e.target.value))}
                      className="bg-transparent border-none text-xs font-bold text-slate-600 focus:outline-none cursor-pointer"
                    >
                      {[2024, 2025, 2026, 2027].map(y => <option key={y} value={y}>{y}</option>)}
                    </select>
                  </div>
                  <button
                    onClick={handleProfilePay}
                    className="flex items-center gap-1.5 px-4 py-2 bg-blue-600 text-white text-xs font-bold rounded-lg hover:bg-blue-700 shadow-sm transition-all active:scale-95"
                  >
                    <FaMoneyBillWave className="text-xs" /> Pay Salary
                  </button>
                  <button
                    onClick={() => setEmployeeProfileModal(null)}
                    className="text-slate-400 hover:text-slate-600 text-xl leading-none p-1.5 hover:bg-slate-100 rounded-full transition-colors"
                  >✕</button>
                </div>
              </div>

              {/* ── SCROLLABLE BODY ── */}
              <div className="overflow-y-auto flex-1 p-6 space-y-6">

                {/* ── EMPLOYEE HEADER CARD ── */}
                <div className="bg-white border border-slate-200 rounded-2xl p-5 flex flex-wrap items-center gap-5 shadow-sm">
                  {/* Avatar */}
                  <div
                    className="w-20 h-20 rounded-full flex items-center justify-center text-white text-2xl font-bold flex-shrink-0 shadow-md"
                    style={{ background: `linear-gradient(135deg, ${av1}, ${av2})` }}
                  >
                    {initials}
                  </div>
                  {/* Name + Type */}
                  <div className="flex-1 min-w-[200px]">
                    <div className="text-2xl font-bold text-slate-900 leading-tight">{emp.employeeName}</div>
                    <div className="text-indigo-600 text-sm font-semibold mt-0.5">{emp.employeeType || 'Labour / Warehouse Worker'}</div>
                    <div className="text-slate-400 text-xs mt-2 flex flex-wrap gap-x-4 gap-y-1">
                      <span>Emp. ID: EMP-{empId.slice(-4).toUpperCase()}</span>
                      <span>Mobile: {emp.employeePhone || '—'}</span>
                    </div>
                  </div>
                  {/* Details grid */}
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-6 sm:gap-10 border-t sm:border-t-0 sm:border-l border-slate-200 pt-4 sm:pt-0 sm:pl-10">
                    <div>
                      <div className="text-[10px] text-slate-400 uppercase font-bold tracking-wider">Department</div>
                      <div className="text-sm font-bold text-slate-800 mt-1">{emp.employeeType === 'Driver' ? 'Logistics' : 'Warehouse'}</div>
                    </div>
                    <div>
                      <div className="text-[10px] text-slate-400 uppercase font-bold tracking-wider">Date of Joining</div>
                      <div className="text-sm font-bold text-slate-800 mt-1">12 Jan 2023</div>
                    </div>
                    <div>
                      <div className="text-[10px] text-slate-400 uppercase font-bold tracking-wider">Daily Wage</div>
                      <div className="text-sm font-bold text-slate-800 mt-1">₹ {dailyRate.toLocaleString('en-IN')}.00</div>
                    </div>
                    <div>
                      <div className="text-[10px] text-slate-400 uppercase font-bold tracking-wider">Payment Mode</div>
                      <div className="text-sm font-bold text-slate-800 mt-1">Cash</div>
                    </div>
                  </div>
                </div>

                {/* ── STAT CARDS ── */}
                <div className="grid grid-cols-1 sm:grid-cols-5 gap-4">
                  {[
                    { icon: <FaCalendarAlt className="text-blue-600 text-2xl" />, label: 'Days Present',      value: `${workingDays} Days`, color: 'text-blue-700',  bg: 'bg-blue-50/50',  border: 'border-blue-100' },
                    { icon: <FaTimesCircle className="text-red-600 text-2xl" />, label: 'Days Absent',       value: `${absentDays} Days`,  color: 'text-red-600',   bg: 'bg-red-50/50',   border: 'border-red-100' },
                    { icon: <FaClipboardList className="text-indigo-600 text-2xl" />, label: 'Total Working Days',value: `${totalWorkDays} Days`,color: 'text-indigo-700',bg: 'bg-indigo-50/50',border: 'border-indigo-100' },
                    { icon: <FaRupeeSign className="text-teal-600 text-2xl" />, label: 'Daily Wage',         value: `₹ ${dailyRate.toLocaleString('en-IN')}.00`, color: 'text-teal-700',   bg: 'bg-teal-50/50',  border: 'border-teal-100' },
                    { icon: <FaTrophy className="text-orange-600 text-2xl" />, label: 'Total Earned',       value: `₹ ${totalEarned.toLocaleString('en-IN')}.00`,color: 'text-orange-700',bg: 'bg-orange-50/50',border: 'border-orange-100' },
                  ].map(c => (
                    <div key={c.label} className={`${c.bg} border ${c.border} rounded-2xl p-4 flex items-center gap-4 shadow-sm`}>
                      <div className="flex-shrink-0">{c.icon}</div>
                      <div>
                        <div className="text-[10px] text-slate-500 font-bold uppercase tracking-wider">{c.label}</div>
                        <div className={`text-base font-black ${c.color} mt-1`}>
                          {c.value}
                        </div>
                      </div>
                    </div>
                  ))}
                </div>

                {/* ── ROW 1: CALC | DEDUCTIONS | SUMMARY ── */}
                <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">

                  {/* SALARY CALCULATION */}
                  <div className="bg-white border border-slate-200 rounded-xl overflow-hidden shadow-sm flex flex-col">
                    <div className="bg-slate-50 border-b border-slate-200 px-4 py-2.5">
                      <div className="text-xs font-bold text-slate-700">Salary Calculation ({mn[month - 1]} {year})</div>
                    </div>
                    <div className="p-4 flex-1">
                      <table className="w-full text-xs">
                        <thead>
                          <tr className="border-b border-slate-100 text-slate-400 font-bold uppercase text-[9px] tracking-wider">
                            <th className="pb-2 text-left font-semibold">Particulars</th>
                            <th className="pb-2 text-right font-semibold">Amount (₹)</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-50">
                          <tr><td className="py-2 text-slate-600 font-medium">Total Days</td><td className="py-2 text-right text-slate-700 font-bold">{totalWorkDays}</td></tr>
                          <tr><td className="py-2 text-slate-600 font-medium">Present Days</td><td className="py-2 text-right text-slate-700 font-bold">{workingDays}</td></tr>
                          <tr><td className="py-2 text-slate-600 font-medium">Absent Days</td><td className="py-2 text-right text-slate-700 font-bold">{absentDays}</td></tr>
                          <tr><td className="py-2 text-slate-600 font-medium">Daily Wage</td><td className="py-2 text-right text-slate-700 font-bold">₹{dailyRate.toLocaleString('en-IN')}.00</td></tr>
                          
                          <tr className="bg-blue-50/70 border-y border-blue-100">
                            <td className="py-2 px-2 text-blue-700 font-semibold">Basic Salary ({workingDays} × {dailyRate})</td>
                            <td className="py-2 px-2 text-right text-blue-700 font-bold">₹{baseSalary.toLocaleString('en-IN')}.00</td>
                          </tr>

                          {emp.employeeType === 'Driver' && (
                            <>
                              <tr><td className="py-2 text-slate-600 font-medium">Sales (Cases)</td><td className="py-2 text-right text-slate-700 font-bold">{fmtQty(salesCases)}</td></tr>
                              <tr><td className="py-2 text-slate-600 font-medium">Commission/Case</td><td className="py-2 text-right text-slate-700 font-bold">₹{fmtQty(commPerCase)}</td></tr>
                              <tr className="border-t border-slate-100">
                                <td className="py-2 text-indigo-600 font-semibold">Commission</td>
                                <td className="py-2 text-right text-indigo-600 font-bold">₹{commAmount.toLocaleString('en-IN')}.00</td>
                              </tr>
                            </>
                          )}
                          {additions > 0 && (
                            <tr>
                              <td className="py-2 text-green-700 font-medium">Additions</td>
                              <td className="py-2 text-right text-green-700 font-bold">₹{additions.toLocaleString('en-IN')}.00</td>
                            </tr>
                          )}
                          <tr className="border-t-2 border-slate-300 font-bold bg-slate-50/40">
                            <td className="py-2.5 text-slate-900">Total Earnings</td>
                            <td className="py-2.5 text-right text-blue-600">₹{totalEarned.toLocaleString('en-IN')}.00</td>
                          </tr>
                        </tbody>
                      </table>
                    </div>
                  </div>

                  {/* TRANSACTION LOG */}
                  <div className="bg-white border border-slate-200 rounded-xl overflow-hidden shadow-sm flex flex-col">
                    <div className="bg-slate-50 border-b border-slate-200 px-4 py-2.5">
                      <div className="text-xs font-bold text-slate-700">Transaction Log ({mn[month - 1]} {year})</div>
                    </div>
                    <div className="p-4 flex-1 overflow-y-auto max-h-[220px]">
                      {currentSlip && currentSlip.paymentHistory && currentSlip.paymentHistory.length > 0 ? (
                        <table className="w-full text-xs">
                          <thead>
                            <tr className="border-b border-slate-100 text-slate-400 font-bold uppercase text-[9px] tracking-wider">
                              <th className="pb-2 text-left font-semibold">Date</th>
                              <th className="pb-2 text-right font-semibold">Amount (₹)</th>
                              <th className="pb-2 text-center font-semibold">Mode</th>
                              <th className="pb-2 text-left font-semibold pl-4">Note/Ref</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-50">
                            {currentSlip.paymentHistory.map((ph, idx) => (
                              <tr key={idx} className="hover:bg-slate-50/50">
                                <td className="py-2 text-slate-600">
                                  {new Date(ph.paymentDate || ph.createdAt).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: '2-digit' })}
                                </td>
                                <td className="py-2 text-right text-slate-800 font-bold">
                                  ₹{Number(ph.amount).toLocaleString('en-IN')}.00
                                </td>
                                <td className="py-2 text-center text-slate-600">
                                  {ph.paymentMode || 'Cash'}
                                </td>
                                <td className="py-2 text-slate-600 pl-4 truncate max-w-[100px]">
                                  {ph.note || ph.paymentReference || '—'}
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      ) : (
                        <div className="py-8 text-center text-slate-400 text-xs">No transactions found for this period.</div>
                      )}
                    </div>
                  </div>

                  {/* SALARY SUMMARY */}
                  <div className="bg-white border border-slate-200 rounded-xl overflow-hidden shadow-sm flex flex-col">
                    <div className="bg-slate-50 border-b border-slate-200 px-4 py-2.5">
                      <div className="text-xs font-bold text-slate-700">Salary Summary</div>
                    </div>
                    <div className="p-4 flex-1 flex flex-col justify-between">
                      <div className="space-y-3">
                        <div className="flex justify-between items-center text-xs text-slate-600">
                          <span>Total Earnings</span>
                          <span className="font-semibold text-slate-800">₹{totalEarned.toLocaleString('en-IN')}.00</span>
                        </div>
                        <div className="flex justify-between items-center text-xs text-slate-600">
                          <span>Total Paid</span>
                          <span className="font-semibold text-indigo-600">₹{totalPaidCurrentMonth.toLocaleString('en-IN')}.00</span>
                        </div>
                        <div className="flex justify-between items-center text-xs text-slate-600">
                          <span>Total Advance</span>
                          <span className="font-semibold text-teal-600">₹{overallTotalAdvance.toLocaleString('en-IN')}.00</span>
                        </div>
                        <div className="flex justify-between items-center text-xs text-slate-600">
                          <span>Total Pending</span>
                          <span className={`font-semibold ${totalPending > 0 ? 'text-red-600' : 'text-slate-500'}`}>₹{totalPending.toLocaleString('en-IN')}.00</span>
                        </div>
                      </div>
                      <div className={`mt-4 rounded-xl p-3 flex justify-between items-center border ${
                        grandTotalBalance > 0
                          ? 'bg-amber-50 border-amber-100 text-amber-800'
                          : grandTotalBalance < 0
                          ? 'bg-blue-50 border-blue-100 text-blue-800'
                          : 'bg-emerald-50 border-emerald-100 text-emerald-800'
                      }`}>
                        <div>
                          <div className="text-[10px] uppercase font-bold tracking-wider">
                            {grandTotalBalance > 0 ? 'Pending Payment' : grandTotalBalance < 0 ? 'Advance Balance' : 'Fully Settled'}
                          </div>
                        </div>
                        <span className="text-lg font-black">
                          ₹{Math.abs(grandTotalBalance).toLocaleString('en-IN')}.00
                        </span>
                      </div>
                    </div>
                  </div>
                </div>

                {/* ── ROW 2: OLD MONTH SALARIES | ADVANCES | IN-MONTH TAKEN ── */}
                <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">

                  {/* OLD MONTH SALARIES */}
                  <div className="bg-white border border-slate-200 rounded-xl overflow-hidden shadow-sm">
                    <div className="bg-slate-50 border-b border-slate-200 px-4 py-2.5">
                      <div className="text-xs font-bold text-slate-700">Old Month Salarys to be Paid</div>
                    </div>
                    <div className="p-4">
                      {oldMonthSlips.length > 0 ? (
                        <table className="w-full text-xs">
                          <thead>
                            <tr className="border-b border-slate-100 text-slate-400 font-bold uppercase text-[9px] tracking-wider">
                              <th className="pb-2 text-left font-semibold">Month</th>
                              <th className="pb-2 text-right font-semibold">Net Salary (₹)</th>
                              <th className="pb-2 text-right font-semibold">Pending (₹)</th>
                              <th className="pb-2 text-right font-semibold">Status</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-50">
                            {oldMonthSlips.map((sl, i) => {
                              const pending = Math.max(0, Number(sl.netSalary || 0) - Number(sl.paidAmount || 0));
                              const isPaid = pending <= 0;
                              return (
                                <tr key={i} className="hover:bg-slate-50/50">
                                  <td className="py-2 text-slate-700 font-medium">{mn[Number(sl.month) - 1]} {sl.year}</td>
                                  <td className="py-2 text-right text-slate-800 font-bold">₹{sl.netSalary.toLocaleString('en-IN')}.00</td>
                                  <td className="py-2 text-right text-red-600 font-bold">₹{pending.toLocaleString('en-IN')}.00</td>
                                  <td className="py-2 text-right">
                                    <span className={`inline-block px-2.5 py-0.5 rounded-full text-[9px] font-bold border ${
                                      isPaid ? 'bg-green-50 text-green-700 border-green-200' : 'bg-amber-50 text-amber-700 border-amber-200'
                                    }`}>
                                      {isPaid ? 'Paid' : 'Pending'}
                                    </span>
                                  </td>
                                </tr>
                              );
                            })}
                            <tr className="font-bold border-t border-slate-200 bg-slate-50/40">
                              <td className="py-2.5 text-slate-900">Total</td>
                              <td className="py-2.5 text-right text-indigo-600">₹{totalOldMonthSlipsNet.toLocaleString('en-IN')}.00</td>
                              <td className="py-2.5 text-right text-red-600">₹{totalOldPending.toLocaleString('en-IN')}.00</td>
                              <td></td>
                            </tr>
                          </tbody>
                        </table>
                      ) : (
                        <div className="py-8 text-center text-slate-400 text-xs">No old salary slips found</div>
                      )}
                    </div>
                  </div>

                  {/* ADVANCES TAKEN */}
                  <div className="bg-white border border-slate-200 rounded-xl overflow-hidden shadow-sm">
                    <div className="bg-slate-50 border-b border-slate-200 px-4 py-2.5">
                      <div className="text-xs font-bold text-slate-700">Advances Taken</div>
                    </div>
                     <div className="p-4 overflow-y-auto max-h-[220px]">
                      {mergedAdvances.length > 0 ? (
                        <table className="w-full text-xs">
                          <thead>
                            <tr className="border-b border-slate-100 text-slate-400 font-bold uppercase text-[9px] tracking-wider">
                              <th className="pb-2 text-left font-semibold">Date</th>
                              <th className="pb-2 text-right font-semibold">Amount (₹)</th>
                              <th className="pb-2 text-left font-semibold pl-4">Remarks</th>
                              <th className="pb-2 text-right font-semibold">Status</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-50">
                            {mergedAdvances.map((adv, i) => {
                              return (
                                <tr key={i} className="hover:bg-slate-50/50">
                                  <td className="py-2 text-slate-600">
                                    {new Date(adv.date).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: '2-digit' })}
                                  </td>
                                  <td className="py-2 text-right text-slate-800 font-bold">
                                    <div>₹{adv.amount.toLocaleString('en-IN')}.00</div>
                                    {adv.remaining !== adv.amount && (
                                      <div className="text-[9px] text-slate-400 font-semibold text-right">Bal: ₹{adv.remaining.toLocaleString('en-IN')}.00</div>
                                    )}
                                  </td>
                                  <td className="py-2 text-slate-600 pl-4 max-w-[120px] truncate" title={adv.reason}>{adv.reason}</td>
                                  <td className="py-2 text-right">
                                    <span className={`inline-block px-2.5 py-0.5 rounded-full text-[9px] font-bold border ${
                                      adv.status === 'Pending Approval'
                                        ? 'bg-amber-50 text-amber-700 border-amber-200'
                                        : adv.status === 'Recovering'
                                        ? 'bg-indigo-50 text-indigo-700 border-indigo-200'
                                        : adv.status === 'Recovered'
                                        ? 'bg-green-50 text-green-700 border-green-200'
                                        : 'bg-blue-50 text-blue-700 border-blue-200'
                                    }`}>
                                      {adv.status}
                                    </span>
                                  </td>
                                </tr>
                              );
                            })}
                            <tr className="font-bold border-t border-slate-200 bg-slate-50/40">
                              <td className="py-2.5 text-slate-900">Total</td>
                              <td className="py-2.5 text-right text-indigo-600">
                                <div>₹{totalAdvancesTakenAmount.toLocaleString('en-IN')}.00</div>
                                {totalPendingAdvancesAmount !== totalAdvancesTakenAmount && (
                                  <div className="text-[9px] text-slate-500 text-right">Pending: ₹{totalPendingAdvancesAmount.toLocaleString('en-IN')}.00</div>
                                )}
                              </td>
                              <td></td>
                              <td></td>
                            </tr>
                          </tbody>
                        </table>
                      ) : (
                        <div className="py-8 text-center text-slate-400 text-xs">No advances recorded</div>
                      )}</div>
                  </div>

                  {/* SALARY TAKEN (IN-MONTH) */}
                  <div className="bg-white border border-slate-200 rounded-xl overflow-hidden shadow-sm">
                    <div className="bg-slate-50 border-b border-slate-200 px-4 py-2.5">
                      <div className="text-xs font-bold text-slate-700">Salary Taken (In-Month)</div>
                    </div>
                    <div className="p-4 overflow-y-auto max-h-[220px]">
                      {inMonthAdvancesList.length > 0 ? (
                        <table className="w-full text-xs">
                          <thead>
                            <tr className="border-b border-slate-100 text-slate-400 font-bold uppercase text-[9px] tracking-wider">
                              <th className="pb-2 text-left font-semibold">Date</th>
                              <th className="pb-2 text-right font-semibold">Amount (₹)</th>
                              <th className="pb-2 text-left font-semibold pl-4">Remarks</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-50">
                            {inMonthAdvancesList.map((adv, i) => {
                              return (
                                <tr key={i} className="hover:bg-slate-50/50">
                                  <td className="py-2 text-slate-600">
                                    {new Date(adv.date).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: '2-digit' })}
                                  </td>
                                  <td className="py-2 text-right text-slate-800 font-bold">₹{adv.amount.toLocaleString('en-IN')}.00</td>
                                  <td className="py-2 text-slate-600 pl-4 max-w-[150px] truncate">{adv.reason}</td>
                                </tr>
                              );
                            })}
                            <tr className="font-bold border-t border-slate-200 bg-slate-50/40">
                              <td className="py-2.5 text-slate-900">Total</td>
                              <td className="py-2.5 text-right text-indigo-600">₹{totalInMonthAmount.toLocaleString('en-IN')}.00</td>
                              <td></td>
                            </tr>
                          </tbody>
                        </table>
                      ) : (
                        <div className="py-8 text-center text-slate-400 text-xs">No salary payments taken this month</div>
                      )}
                    </div>
                  </div>
                </div>

                {/* ── ROW 3: SALARY HISTORY | NOTES & GRAND TOTAL ── */}
                <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">

                  {/* SALARY HISTORY */}
                  <div className="lg:col-span-2 bg-white border border-slate-200 rounded-xl overflow-hidden shadow-sm">
                    <div className="bg-slate-50 border-b border-slate-200 px-4 py-2.5">
                      <div className="text-xs font-bold text-slate-700">Salary History (Last 6 Months)</div>
                    </div>
                    <div className="p-4 overflow-x-auto">
                      {empHistory.length > 0 ? (
                        <table className="w-full text-xs">
                          <thead>
                            <tr className="border-b border-slate-100 text-slate-400 font-bold uppercase text-[9px] tracking-wider">
                              <th className="pb-2 text-left font-semibold">Month</th>
                              <th className="pb-2 text-right font-semibold">Total Earnings (₹)</th>
                              <th className="pb-2 text-right font-semibold">Total Pending (₹)</th>
                              <th className="pb-2 text-right font-semibold">Net Salary (₹)</th>
                              <th className="pb-2 text-center font-semibold">Status</th>
                              <th className="pb-2 text-right font-semibold">Paid Date</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-50">
                            {empHistory.map((sl, i) => {
                              const earned  = Number(sl.grossSalary || sl.netSalary || 0);
                              const net     = Number(sl.netSalary || 0);
                              const paid    = Number(sl.paidAmount || 0);
                              
                              let pending = 0;
                              let advance = 0;
                              let statusText = '';
                              let statusBadgeClass = '';
                              
                              if (paid > net) {
                                advance = paid - net;
                                statusText = 'Advance';
                                statusBadgeClass = 'bg-blue-50 text-blue-700 border-blue-200';
                              } else if (net > paid) {
                                pending = net - paid;
                                statusText = 'Pending';
                                statusBadgeClass = 'bg-amber-50 text-amber-700 border-amber-200';
                              } else {
                                statusText = '✓ Paid';
                                statusBadgeClass = 'bg-emerald-50 text-emerald-700 border-emerald-200';
                              }

                              const lastPayDate = sl.paymentDate
                                ? new Date(sl.paymentDate).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: '2-digit' })
                                : (sl.paymentHistory?.slice(-1)[0]?.paymentDate
                                  ? new Date(sl.paymentHistory.slice(-1)[0].paymentDate).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: '2-digit' })
                                  : '—');
                              return (
                                <tr key={i} className="hover:bg-slate-50/50">
                                  <td className="py-2.5 text-slate-700 font-bold">{mn[Number(sl.month) - 1]} {sl.year}</td>
                                  <td className="py-2.5 text-right text-slate-600">₹{earned.toLocaleString('en-IN')}.00</td>
                                  <td className="py-2.5 text-right text-red-500">₹{pending.toLocaleString('en-IN')}.00</td>
                                  <td className="py-2.5 text-right text-indigo-700 font-black">₹{net.toLocaleString('en-IN')}.00</td>
                                  <td className="py-2.5 text-center">
                                    <span className={`inline-flex px-2.5 py-0.5 rounded-full text-[9px] font-bold border ${statusBadgeClass}`}>
                                      {statusText}
                                    </span>
                                  </td>
                                  <td className="py-2.5 text-right text-slate-400">{lastPayDate}</td>
                                </tr>
                              );
                            })}
                          </tbody>
                        </table>
                      ) : (
                        <div className="py-12 text-center text-slate-400 text-xs">No salary slips history found</div>
                      )}
                    </div>
                  </div>

                  {/* NOTES & TOTALS CARD */}
                  <div className="bg-white border border-slate-200 rounded-xl p-4 flex flex-col gap-4 shadow-sm">
                    <div>
                      <div className="text-xs font-bold text-slate-700 flex items-center gap-1.5">
                        <FaStickyNote className="text-slate-500 text-xs" /> Notes
                      </div>
                      <div className="mt-2 text-xs text-slate-600 bg-slate-50 rounded-xl p-3 border border-slate-100 min-h-[70px] leading-relaxed">
                        {emp.remarks || emp.notes || <span className="text-slate-300 italic">No notes recorded for this employee.</span>}
                      </div>
                    </div>
                    <div className="space-y-3 pt-3 border-t border-slate-100 flex-1 flex flex-col justify-end">
                      <div className="flex justify-between items-center text-xs text-slate-600">
                        <span>Total Old Salaries Pending</span>
                        <span className="font-semibold text-slate-800">₹{totalOldPending.toLocaleString('en-IN')}.00</span>
                      </div>
                      <div className="flex justify-between items-center text-xs text-slate-600">
                        <span>Current Month Pending</span>
                        <span className="font-semibold text-slate-800">₹{totalPending.toLocaleString('en-IN')}.00</span>
                      </div>
                      <div className="flex justify-between items-center text-xs text-slate-600">
                        <span>Current Month Advance</span>
                        <span className="font-semibold text-slate-800">₹{totalAdvance.toLocaleString('en-IN')}.00</span>
                      </div>
                      <div className="flex justify-between items-center text-sm font-black pt-3 border-t border-slate-200">
                        <span className="text-emerald-700 uppercase tracking-wider text-[10px] font-bold">
                          {grandTotalBalance >= 0 ? 'Grand Total Payable' : 'Net Advance Balance'}
                        </span>
                        <span className={`text-xl ${grandTotalBalance >= 0 ? 'text-emerald-600' : 'text-blue-600'}`}>
                          ₹{Math.abs(grandTotalBalance).toLocaleString('en-IN')}.00
                        </span>
                      </div>
                    </div>
                  </div>
                </div>

              </div>{/* end scrollable body */}
            </div>
          </div>
        );
      })()}

    </div>
  );
};

export default SalaryManagement;
