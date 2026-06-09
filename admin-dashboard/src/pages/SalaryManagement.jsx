/**
 * Salary Management — Redesigned
 * Auto-calculates ALL employee salaries, admin only marks paid/unpaid
 * Tabs: Salary Overview | Advance Payments
 */

import React, { useState, useEffect, useMemo, useCallback } from 'react';
import {
  FaMoneyBillWave, FaUsers, FaUser, FaTruck, FaBoxes, FaCalendarAlt,
  FaSearch, FaSync, FaCheck, FaTimes, FaPlus, FaChevronDown, FaChevronUp,
  FaFilter, FaRupeeSign, FaExclamationTriangle, FaHandHoldingUsd,
  FaInfoCircle, FaSort, FaSortUp, FaSortDown, FaEye, FaFileAlt, FaTrash
} from 'react-icons/fa';
import { calculateAllSalaries, markSalaryPaid, createAdvance, getAllAdvances, getAllSalarySlips, approveAdvance, rejectAdvance, deleteAdvance, returnAdvance, resetSalaryPayment, deleteAdvanceReturn } from '../services/salaryService';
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

const isAdvanceApplicableForPeriod = (advance, month, year) => {
  if (!advance?.advanceDate) return true;

  const advanceDate = new Date(advance.advanceDate);
  if (Number.isNaN(advanceDate.getTime())) return true;

  if (advanceDate.getFullYear() < year) return true;
  if (advanceDate.getFullYear() > year) return false;
  return (advanceDate.getMonth() + 1) <= month;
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

  // Advance state
  const [advances, setAdvances] = useState([]);
  const [allAdvancesHistory, setAllAdvancesHistory] = useState([]);
  const [advLoading, setAdvLoading] = useState(false);
  const [ledgerLoading, setLedgerLoading] = useState(false);
  const [salarySlipsHistory, setSalarySlipsHistory] = useState([]);
  const [advanceOutstandingByEmployee, setAdvanceOutstandingByEmployee] = useState({});
  const [carryForwardSalaryByEmployee, setCarryForwardSalaryByEmployee] = useState({});
  const [showAdvanceForm, setShowAdvanceForm] = useState(false);
  const [advanceForm, setAdvanceForm] = useState({ employeeId: '', employeeType: 'Driver', amount: '', reason: '', paymentMethod: 'Cash', paymentReference: '', advanceDate: new Date().toLocaleDateString('en-CA') });
  const [advanceCashDenominations, setAdvanceCashDenominations] = useState(EMPTY_CASH_DENOMINATIONS);
  const [returnAdvanceModal, setReturnAdvanceModal] = useState(null);
  const [returnAdvanceForm, setReturnAdvanceForm] = useState({
    amount: '',
    reason: '',
    paymentMode: 'Cash',
    paymentReference: '',
    returnDate: new Date().toLocaleDateString('en-CA')
  });
  const [returnAdvanceCashDenominations, setReturnAdvanceCashDenominations] = useState(EMPTY_CASH_DENOMINATIONS);

  // Pay modal
  const [payModal, setPayModal] = useState(null);
  const [payForm, setPayForm] = useState({ paymentMode: 'Cash', paymentReference: '', deductAdvance: false, advanceDeductionAmount: 0, payDate: new Date().toLocaleDateString('en-CA'), partialAmount: '' });
  const [salaryCashDenominations, setSalaryCashDenominations] = useState(EMPTY_CASH_DENOMINATIONS);
  const [availableSalaryCash, setAvailableSalaryCash] = useState(EMPTY_CASH_DENOMINATIONS);
  const [cashAvailabilityLoading, setCashAvailabilityLoading] = useState(false);
  const [showPaymentModal, setShowPaymentModal] = useState(false);
  const [showSlipModal, setShowSlipModal] = useState(false);
  const [advSubTab, setAdvSubTab] = useState('settlement'); // 'settlement' | 'advances' | 'payment-log'
  const [logMonthFilter, setLogMonthFilter] = useState('Default');
  const [logEmployeeFilter, setLogEmployeeFilter] = useState('All');
  // Employee summary modal
  const [employeeSummaryModal, setEmployeeSummaryModal] = useState(null); // { row, empData }
  const [empSummaryMonthFilter, setEmpSummaryMonthFilter] = useState('all'); // 'all' | 'YYYY-M'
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

  // Load advances
  const loadAdvances = useCallback(async () => {
    setAdvLoading(true);
    try {
      const data = await getAllAdvances({ month, year });
      setAdvances(Array.isArray(data) ? data : data?.advances || []);
    } catch (err) {
      console.error(err);
    } finally {
      setAdvLoading(false);
    }
  }, [month, year]);

  const loadAdvanceLedgerData = useCallback(async () => {
    setLedgerLoading(true);
    try {
      const [allAdvancesData, allSlipsData] = await Promise.all([
        getAllAdvances({}),
        getAllSalarySlips({})
      ]);

      const allAdvancesList = Array.isArray(allAdvancesData) ? allAdvancesData : allAdvancesData?.advances || [];
      const allSlipsList = Array.isArray(allSlipsData) ? allSlipsData : allSlipsData?.slips || [];
      setSalarySlipsHistory(allSlipsList);
      setAllAdvancesHistory(allAdvancesList);

      const pendingAdvanceMap = {};
      allAdvancesList.forEach((advance) => {
        if (!isAdvanceApplicableForPeriod(advance, month, year)) return;
        const remainingAmount = Number(advance?.recovery?.remainingAmount ?? advance?.amount ?? 0);
        if (remainingAmount <= 0) return;
        if (!['Approved', 'Recovering'].includes(advance?.status)) return;

        const employeeId = String(advance?.employeeId?._id || advance?.employeeId || '');
        if (!employeeId) return;

        if (!pendingAdvanceMap[employeeId]) {
          pendingAdvanceMap[employeeId] = {
            total: 0,
            firstAdvanceId: advance?._id,
            latestReason: advance?.reason || '',
            latestDate: advance?.advanceDate || null
          };
        }
        pendingAdvanceMap[employeeId].total += remainingAmount;
      });
      setAdvanceOutstandingByEmployee(pendingAdvanceMap);

      // Carry-forward: ONLY slips from the IMMEDIATELY preceding month
      // that were explicitly carry-forwarded (remarks === '__CARRY_FORWARD__').
      // Partially-paid slips that are NOT explicitly carry-forwarded must NOT
      // bleed into the next month's carry-forward column.
      const prevMonth = month === 1 ? 12 : month - 1;
      const prevYear = month === 1 ? year - 1 : year;
      const carryForwardMap = {};
      allSlipsList.forEach((slip) => {
        const slipMonth = Number(slip?.month || 0);
        const slipYear = Number(slip?.year || 0);
        if (slipMonth !== prevMonth || slipYear !== prevYear) return;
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
    if (activeTab === 'salary') {
      loadSalaries();
    } else {
      loadSalaries();
      loadAdvances();
      loadAdvanceLedgerData();
    }
  }, [activeTab, month, year]);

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
      // (they should now agree since both only look at prev-month carry-forward slips)
      const carryForwardSalary = Math.max(
        Number(emp.carryForwardSalary || 0),
        Number(carryForwardSalaryByEmployee[employeeId] || 0)
      );
      const pendingAdvanceMeta = advanceOutstandingByEmployee[employeeId] || null;
      const pendingAdvanceAmount = Number(pendingAdvanceMeta?.total || 0);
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
      // (i.e. admin clicked 'Carry Forward' for this month's slip)
      const isCarriedForward = currentSlip?.remarks === '__CARRY_FORWARD__';
      // How much of the current-month slip is already carry-forwarded (pending, not paid)
      // This amount is NOT yet paid so should NOT be in totalPayable for this month
      const currentSlipCarriedAmt = isCarriedForward
        ? Math.max(0, Number(currentSlip.netSalary || 0) - Number(currentSlip.paidAmount || 0))
        : 0;
      // Advance recovered this month from current slip
      const advancePaidThisMonth = Number(currentSlip?.deductions?.advanceDeduction || 0);
      // totalPayable = base - advance pending - advance already deducted from this slip - already paid this month - carry-forwarded portion
      // advancePaidThisMonth: the advance already recovered from this slip must reduce payable (it is no longer in pendingAdvanceAmount
      // because the advance record was decremented, but no cash was actually paid — so paidAmount doesn't cover it either)
      const totalPayable = settlementBaseAmount - pendingAdvanceAmount - advancePaidThisMonth - Number(emp.paidAmount || 0) - currentSlipCarriedAmt;
      
      const salaryPending = Math.max(0, settlementBaseAmount - advancePaidThisMonth - Number(emp.paidAmount || 0) - currentSlipCarriedAmt);

      return {
        ...emp,
        carryForwardSalary,
        currentMonthNet: currentMonthAmount,
        settlementBaseAmount,
        totalPayable,
        salaryPending,
        carryForwarded: isCarriedForward,
        carriedForwardAmount: currentSlipCarriedAmt,
        advancePaidThisMonth,
        pendingAdvance: pendingAdvanceAmount > 0 ? {
          _id: pendingAdvanceMeta?.firstAdvanceId,
          remainingAmount: pendingAdvanceAmount,
          reason: pendingAdvanceMeta?.latestReason,
          advanceDate: pendingAdvanceMeta?.latestDate
        } : null
      };
    });
  }, [filteredEmployees, carryForwardSalaryByEmployee, advanceOutstandingByEmployee, salarySlipsHistory, month, year]);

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
      deductAdvance: Boolean(row.pendingAdvance?.remainingAmount),
      advanceDeductionAmount: Number(row.pendingAdvance?.remainingAmount || 0),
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
    // All advances for this employee
    const empAdvances = allAdvancesHistory.filter(a => {
      const aId = String(a.employeeId?._id || a.employeeId);
      return aId === empId;
    });
    setEmpSummaryMonthFilter('all');
    setEmployeeSummaryModal({ row, empSlips, empAdvances });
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

  useEffect(() => {
    if (showAdvanceForm && advanceForm.paymentMethod === 'Cash') {
      loadSalaryCashAvailability();
    }
  }, [showAdvanceForm, advanceForm.paymentMethod, loadSalaryCashAvailability]);

  // Mark as paid
  const handleMarkPaid = async (emp) => {
    try {
      const settlementBaseAmount = Number(emp.settlementBaseAmount ?? getDisplayNet(emp) ?? 0);
      const advanceDeductionAmount = payForm.deductAdvance && emp.pendingAdvance
        ? Math.min(
            settlementBaseAmount,
            Number(emp.pendingAdvance.remainingAmount || 0),
            Math.max(0, Number(payForm.advanceDeductionAmount || 0)) || Number(emp.pendingAdvance.remainingAmount || 0)
          )
        : 0;

      const netAfterAdvance = payForm.deductAdvance && emp.pendingAdvance
        ? Math.max(0, settlementBaseAmount - advanceDeductionAmount - Number(emp.paidAmount || 0) - Number(emp.carriedForwardAmount || 0))
        : Math.max(0, settlementBaseAmount - Number(emp.paidAmount || 0) - Number(emp.carriedForwardAmount || 0));

      // Partial payment: if admin typed a custom amount, use it; otherwise pay the full net
      const partialAmt = parseFloat(payForm.partialAmount || 0);
      const finalPayAmount = partialAmt > 0 && partialAmt < netAfterAdvance ? partialAmt : netAfterAdvance;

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
        advanceDeductionAmount,
        cashDenominations: payForm.paymentMode === 'Cash' ? salaryCashDenominations : undefined,
        deductAdvance: payForm.deductAdvance,
        advanceId: payForm.deductAdvance ? emp.pendingAdvance?._id : undefined
      });
      showToast(`${emp.employeeName} — ${fmt(finalPayAmount)} marked as paid`);
      setPayModal(null);
      setPayForm({ paymentMode: 'Cash', paymentReference: '', deductAdvance: false, advanceDeductionAmount: 0, payDate: new Date().toLocaleDateString('en-CA'), partialAmount: '' });
      setSalaryCashDenominations(EMPTY_CASH_DENOMINATIONS);
      loadSalaries();
      loadAdvances();
      loadAdvanceLedgerData();
    } catch (err) {
      showToast(err.message || 'Failed to mark as paid', 'error');
    }
  };

  const handleDeletePaymentLogEntry = async (entry) => {
    const confirmMsg = `Are you sure you want to delete this payment log entry?\nType: ${entry.label}\nAmount: ${fmt(entry.amount)}\nEmployee: ${entry.employeeName}\n\nThis will reverse the transaction and fix balances/expenses everywhere.`;
    if (!window.confirm(confirmMsg)) return;

    try {
      if (entry.type === 'salary') {
        await resetSalaryPayment(entry.id);
        showToast('Salary payment deleted and reverted successfully');
      } else if (entry.type === 'advance') {
        await deleteAdvance(entry.id);
        showToast('Advance deleted and reverted successfully');
      } else if (entry.type === 'return') {
        await deleteAdvanceReturn(entry.advanceId, entry.id);
        showToast('Advance return transaction deleted and reverted successfully');
      }
      
      // Reload everything
      loadSalaries();
      loadAdvances();
      loadAdvanceLedgerData();
    } catch (err) {
      console.error(err);
      showToast(err.response?.data?.message || err.message || 'Failed to delete payment entry', 'error');
    }
  };

  const handleCarryForward = async (emp) => {
    try {
      const settlementBaseAmount = Number(emp.settlementBaseAmount ?? getDisplayNet(emp) ?? 0);
      const advanceDeductionAmount = payForm.deductAdvance && emp.pendingAdvance
        ? Math.min(
            settlementBaseAmount,
            Number(emp.pendingAdvance.remainingAmount || 0),
            Math.max(0, Number(payForm.advanceDeductionAmount || 0)) || Number(emp.pendingAdvance.remainingAmount || 0)
          )
        : 0;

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
        deductAdvance: payForm.deductAdvance,
        advanceId: payForm.deductAdvance ? emp.pendingAdvance?._id : undefined,
        advanceDeductionAmount,
        carryForwardOnly: true
      });

      showToast(`${emp.employeeName} salary moved to carry forward`);
      setPayModal(null);
      setPayForm({ paymentMode: 'Cash', paymentReference: '', deductAdvance: false, advanceDeductionAmount: 0, payDate: new Date().toLocaleDateString('en-CA'), partialAmount: '' });
      setSalaryCashDenominations(EMPTY_CASH_DENOMINATIONS);
      loadSalaries();
      loadAdvances();
      loadAdvanceLedgerData();
    } catch (err) {
      showToast(err.message || 'Failed to carry forward salary', 'error');
    }
  };

  // Create advance
  const handleCreateAdvance = async () => {
    try {
      if (!advanceForm.employeeId || !advanceForm.amount || !advanceForm.reason) {
        showToast('Fill all required fields', 'error');
        return;
      }

      const amountValue = Math.max(0, parseFloat(advanceForm.amount) || 0);
      if (amountValue <= 0) {
        showToast('Enter a valid amount', 'error');
        return;
      }

      if (advanceForm.paymentMethod === 'Cash') {
        const denominationTotal = getSalaryCashDenominationTotal(advanceCashDenominations);
        if (Math.round(denominationTotal) !== Math.round(amountValue)) {
          showToast(`Cash denominations total ${fmt(denominationTotal)} must match advance amount ${fmt(amountValue)}`, 'error');
          return;
        }
      }

      await createAdvance({
        employeeId: advanceForm.employeeId,
        employeeType: advanceForm.employeeType,
        amount: amountValue,
        reason: advanceForm.reason,
        paymentMethod: advanceForm.paymentMethod,
        paymentReference: advanceForm.paymentReference,
        cashDenominations: advanceForm.paymentMethod === 'Cash' ? advanceCashDenominations : undefined,
        disburseNow: true,
        advanceDate: advanceForm.advanceDate ? new Date(advanceForm.advanceDate) : new Date()
      });
      showToast('Advance created');
      setShowAdvanceForm(false);
      setAdvanceForm({ employeeId: '', employeeType: 'Driver', amount: '', reason: '', paymentMethod: 'Cash', paymentReference: '', advanceDate: new Date().toLocaleDateString('en-CA') });
      setAdvanceCashDenominations(EMPTY_CASH_DENOMINATIONS);
      loadAdvances();
    } catch (err) {
      showToast(err.message || 'Failed to create advance', 'error');
    }
  };

  const openReturnAdvanceModal = (advance) => {
    const remainingAmount = Number(advance?.recovery?.remainingAmount ?? advance?.amount ?? 0);
    if (remainingAmount <= 0) {
      showToast('This advance is already recovered', 'error');
      return;
    }

    setReturnAdvanceModal(advance);
    setReturnAdvanceForm({
      amount: String(Math.round(remainingAmount)),
      reason: '',
      paymentMode: 'Cash',
      paymentReference: '',
      returnDate: new Date().toLocaleDateString('en-CA')
    });
    setReturnAdvanceCashDenominations(EMPTY_CASH_DENOMINATIONS);
  };

  const handleSubmitAdvanceReturn = async () => {
    try {
      if (!returnAdvanceModal?._id) {
        showToast('No advance selected', 'error');
        return;
      }

      const remainingAmount = Number(returnAdvanceModal?.recovery?.remainingAmount ?? returnAdvanceModal?.amount ?? 0);
      const amountValue = Math.max(0, Number(returnAdvanceForm.amount || 0));

      if (amountValue <= 0) {
        showToast('Enter a valid return amount', 'error');
        return;
      }

      if (amountValue > remainingAmount) {
        showToast(`Return amount cannot exceed remaining ${fmt(remainingAmount)}`, 'error');
        return;
      }

      if (!returnAdvanceForm.reason?.trim()) {
        showToast('Reason is required', 'error');
        return;
      }

      if (returnAdvanceForm.paymentMode === 'Cash') {
        const denominationTotal = getSalaryCashDenominationTotal(returnAdvanceCashDenominations);
        if (Math.round(denominationTotal) !== Math.round(amountValue)) {
          showToast(`Cash denominations total ${fmt(denominationTotal)} must match return amount ${fmt(amountValue)}`, 'error');
          return;
        }
      }

      await returnAdvance(returnAdvanceModal._id, {
        amount: amountValue,
        reason: returnAdvanceForm.reason.trim(),
        paymentMode: returnAdvanceForm.paymentMode,
        paymentReference: returnAdvanceForm.paymentReference,
        returnDate: returnAdvanceForm.returnDate,
        cashDenominations: returnAdvanceForm.paymentMode === 'Cash' ? returnAdvanceCashDenominations : undefined
      });

      showToast('Advance return recorded');
      setReturnAdvanceModal(null);
      setReturnAdvanceForm({ amount: '', reason: '', paymentMode: 'Cash', paymentReference: '', returnDate: new Date().toLocaleDateString('en-CA') });
      setReturnAdvanceCashDenominations(EMPTY_CASH_DENOMINATIONS);
      loadAdvances();
      loadAdvanceLedgerData();
    } catch (err) {
      showToast(err.response?.data?.message || err.message || 'Failed to return advance', 'error');
    }
  };

  const monthNames = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

  // Unified payment log: salary payments + advances given + advance returns (entire history, filtered dynamically in UI)
  const paymentLogEntries = useMemo(() => {
    const entries = [];

    // Salary slip payments
    (salarySlipsHistory || []).forEach(slip => {
      if (Number(slip.paidAmount || 0) <= 0) return;
      const slipM = Number(slip?.month);
      const slipY = Number(slip?.year);
      const advDeducted = Number(slip.deductions?.advanceDeduction || 0);
      const remainingPending = Math.max(0, slip.netSalary - slip.paidAmount);
      entries.push({
        type: 'salary',
        label: 'Salary Paid',
        date: slip.paymentDate || slip.updatedAt || slip.createdAt,
        employeeName: slip.employeeName || slip.employeeId?.name || String(slip.employeeId || '-'),
        employeeType: slip.employeeType,
        amount: Number(slip.paidAmount),
        mode: slip.paymentMode || '-',
        reference: slip.paymentReference || '-',
        settlementMonth: slipM,
        settlementYear: slipY,
        settlementPeriod: `${monthNames[slipM - 1]} ${slipY}`,
        description: `${monthNames[slipM - 1]} ${slipY} salary`,
        details: `Net Salary: ${fmt(slip.netSalary + advDeducted)} | Adv. Deducted: ${fmt(advDeducted)} | Paid: ${fmt(slip.paidAmount)} | Pending: ${fmt(remainingPending)}`,
        color: 'green',
        id: String(slip._id)
      });
    });

    // Advances given + their returns
    (allAdvancesHistory || []).forEach(adv => {
      const advDate = new Date(adv.advanceDate);
      const advM = advDate.getMonth() + 1;
      const advY = advDate.getFullYear();

      entries.push({
        type: 'advance',
        label: 'Advance Given',
        date: adv.advanceDate,
        employeeName: adv.employeeId?.name || 'Unknown',
        employeeType: adv.employeeType,
        amount: Number(adv.amount || 0),
        mode: adv.paymentMethod || '-',
        reference: adv.paymentReference || '-',
        settlementMonth: advM,
        settlementYear: advY,
        settlementPeriod: `${monthNames[advM - 1]} ${advY}`,
        description: adv.reason || 'Advance',
        details: `Total: ${fmt(adv.amount)} | Recovered: ${fmt(adv.recovery?.totalRecovered || 0)} | Outstanding: ${fmt(adv.recovery?.remainingAmount || 0)}`,
        color: 'blue',
        id: String(adv._id)
      });

      // Advance returns (recovery transactions)
      const recoveryTxns = adv.recovery?.recoveredMonths || adv.recovery?.transactions || adv.recovery?.history || adv.recoveries || [];
      recoveryTxns.forEach((tx, txIdx) => {
        if (!tx.returnDate && !tx.date && !tx.recoveredAt) return;
        const txDate = new Date(tx.returnDate || tx.date || tx.recoveredAt);
        const txM = txDate.getMonth() + 1;
        const txY = txDate.getFullYear();
        entries.push({
          type: 'return',
          label: 'Advance Returned',
          date: tx.returnDate || tx.date || tx.recoveredAt,
          employeeName: adv.employeeId?.name || 'Unknown',
          employeeType: adv.employeeType,
          amount: Number(tx.amount || 0),
          mode: tx.paymentMode || '-',
          reference: tx.paymentReference || tx.reason || '-',
          settlementMonth: txM,
          settlementYear: txY,
          settlementPeriod: `${monthNames[txM - 1]} ${txY}`,
          description: tx.reason || `Advance return`,
          details: `Amount Returned: ${fmt(tx.amount)} | Outstanding Advance: ${fmt(adv.recovery?.remainingAmount || 0)}`,
          color: 'amber',
          id: String(tx._id || `${adv._id}-ret-${txIdx}`),
          advanceId: String(adv._id)
        });
      });
    });

    return entries.sort((a, b) => new Date(b.date) - new Date(a.date));
  }, [salarySlipsHistory, allAdvancesHistory]);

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
          <button onClick={() => setActiveTab('advances')}
            className={`px-3 py-1.5 text-xs font-bold border transition-colors rounded-lg ${activeTab === 'advances' ? 'bg-indigo-600 text-white border-indigo-600 shadow-sm' : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'}`}>
            <FaHandHoldingUsd className="inline mr-1" /> Advances
          </button>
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
            if (activeTab === 'salary') {
              loadSalaries();
            } else {
              loadSalaries();
              loadAdvances();
              loadAdvanceLedgerData();
            }
          }}
            className="px-3 py-1 bg-indigo-600 text-white text-xs font-bold hover:bg-indigo-700 rounded-lg shadow-sm flex items-center gap-1">
            <FaSync className={`text-xs ${loading || advLoading ? 'animate-spin' : ''}`} /> Refresh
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
                              <td className="px-3 py-2 border-r border-slate-200 font-bold text-slate-800">{emp.employeeName}</td>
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
                              <td className="px-3 py-2 border-r border-slate-200 font-bold text-slate-800">{emp.employeeName}</td>
                              <td className="px-2 py-2 text-right border-r border-slate-200 text-green-700 font-bold">{fmtQty(workingDays)}</td>
                              <td className="px-2 py-2 text-right border-r border-slate-200">{fmt(dailyRate)}</td>
                              <td className="px-2 py-2 text-right font-bold text-indigo-700">{fmt(loaderS1Net)}</td>
                            </>
                          ) : (
                            <>
                              <td className="px-3 py-2 border-r border-slate-200 font-bold text-slate-800">{emp.employeeName}</td>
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

      {/* ========== ADVANCES TAB ========== */}
      {activeTab === 'advances' && (
        <div className="space-y-3">

          {/* —— Sub-tab navigation —— */}
          <div className="bg-white border border-slate-200 rounded-lg shadow-sm p-2 flex items-center gap-2 flex-wrap">
            <button onClick={() => setAdvSubTab('settlement')}
              className={`px-3 py-1.5 text-xs font-bold rounded-lg transition-colors flex items-center gap-1 ${advSubTab === 'settlement' ? 'bg-indigo-600 text-white shadow-sm' : 'bg-slate-100 text-slate-600 hover:bg-slate-200'}`}>
              <FaUsers className="text-[9px]" /> Salary Settlement
            </button>
            <button onClick={() => setAdvSubTab('advances')}
              className={`px-3 py-1.5 text-xs font-bold rounded-lg transition-colors flex items-center gap-1 ${advSubTab === 'advances' ? 'bg-indigo-600 text-white shadow-sm' : 'bg-slate-100 text-slate-600 hover:bg-slate-200'}`}>
              <FaHandHoldingUsd className="text-[9px]" /> Advance Requests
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
                        <th className="px-2 py-2 text-right text-[10px] font-semibold text-slate-500 uppercase">Advance Pending</th>
                        <th className="px-2 py-2 text-right text-[10px] font-semibold text-teal-600 uppercase">Advance Paid</th>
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
                            {row.paidAmount > 0 ? fmt(row.paidAmount) : <span className="text-slate-300">—</span>}
                          </td>
                          <td className="px-2 py-2 text-right text-amber-600 font-bold">
                            {row.salaryPending > 0 ? fmt(row.salaryPending) : <span className="text-slate-300">—</span>}
                          </td>
                          <td className="px-2 py-2 text-right text-orange-600 font-bold">{fmt(row.pendingAdvance?.remainingAmount || 0)}</td>
                          <td className="px-2 py-2 text-right text-teal-600 font-bold">
                            {row.advancePaidThisMonth > 0 ? fmt(row.advancePaidThisMonth) : <span className="text-slate-300">—</span>}
                          </td>
                          <td className="px-2 py-2 text-right text-indigo-700 font-bold">{fmt(row.totalPayable)}</td>
                          <td className="px-2 py-2 text-center">
                            <div className="flex items-center justify-center gap-2 flex-wrap">
                              {row.paymentStatus === 'Paid' && (
                                <span className="inline-flex px-2 py-1 bg-green-100 text-green-700 text-[10px] font-bold rounded-lg">Paid ✓</span>
                              )}
                              {row.carryForwarded && (
                                <span className="inline-flex px-2 py-1 bg-amber-100 text-amber-700 text-[10px] font-bold rounded-lg">Carried Fwd</span>
                              )}
                              {/* Pay button shows when there's something payable or when the salary is not fully paid yet,
                                  so that admin has the choice to pay salary without deducting outstanding advance. */}
                              {(row.totalPayable > 0 || row.paymentStatus !== 'Paid') && (
                                <button onClick={() => openPayModal(row)}
                                  className="px-2 py-1 bg-green-600 text-white text-[10px] font-bold rounded-lg hover:bg-green-700 shadow-sm">
                                  Pay Salary
                                </button>
                              )}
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

          {/* —— Advance Requests —— */}
          {advSubTab === 'advances' && (
            <div className="bg-white border border-slate-200 rounded-lg shadow-sm">
              <div className="bg-gradient-to-r from-slate-50 to-slate-100 border-b-2 border-slate-200 px-4 py-2 flex items-center justify-between rounded-t-lg">
                <div className="flex items-center gap-2">
                  <FaHandHoldingUsd className="text-slate-700 text-xs" />
                  <span className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider">Advance Requests</span>
                </div>
                <button onClick={() => setShowAdvanceForm(!showAdvanceForm)}
                  className="px-3 py-1 bg-indigo-600 text-white text-xs font-bold rounded-lg hover:bg-indigo-700 flex items-center gap-1">
                  <FaPlus className="text-[8px]" /> Give Advance
                </button>
              </div>

              {showAdvanceForm && (
                <div className="p-4 bg-indigo-50 border-b border-indigo-200">
                  <div className="grid grid-cols-2 md:grid-cols-4 gap-3 mb-3">
                    <div>
                      <label className="text-[10px] font-bold text-slate-600 uppercase block mb-1">Employee Type</label>
                      <select value={advanceForm.employeeType} onChange={e => setAdvanceForm(f => ({ ...f, employeeType: e.target.value }))}
                        className="w-full px-2 py-1.5 border border-slate-200 rounded-lg text-xs">
                        <option value="Driver">Driver</option>
                        <option value="Loader">Loader</option>
                      </select>
                    </div>
                    <div>
                      <label className="text-[10px] font-bold text-slate-600 uppercase block mb-1">Employee</label>
                      <select value={advanceForm.employeeId} onChange={e => setAdvanceForm(f => ({ ...f, employeeId: e.target.value }))}
                        className="w-full px-2 py-1.5 border border-slate-200 rounded-lg text-xs">
                        <option value="">Select...</option>
                        {salaryData?.employees?.filter(e => e.employeeType === advanceForm.employeeType).map(e => (
                          <option key={e.employeeId} value={e.employeeId}>{e.employeeName}</option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="text-[10px] font-bold text-slate-600 uppercase block mb-1">Amount (₹)</label>
                      <input type="number" value={advanceForm.amount} onChange={e => setAdvanceForm(f => ({ ...f, amount: e.target.value }))}
                        className="w-full px-2 py-1.5 border border-slate-200 rounded-lg text-xs" placeholder="Amount" />
                    </div>
                    <div>
                      <label className="text-[10px] font-bold text-slate-600 uppercase block mb-1">Advance Date</label>
                      <input type="date" value={advanceForm.advanceDate}
                        onChange={async e => {
                          const d = e.target.value;
                          setAdvanceForm(f => ({ ...f, advanceDate: d }));
                          if (advanceForm.paymentMethod === 'Cash') await loadSalaryCashAvailability(d);
                        }}
                        className="w-full px-2 py-1.5 border border-slate-200 rounded-lg text-xs" />
                    </div>
                    <div>
                      <label className="text-[10px] font-bold text-slate-600 uppercase block mb-1">Reason</label>
                      <input type="text" value={advanceForm.reason} onChange={e => setAdvanceForm(f => ({ ...f, reason: e.target.value }))}
                        className="w-full px-2 py-1.5 border border-slate-200 rounded-lg text-xs" placeholder="Reason" />
                    </div>
                    <div>
                      <label className="text-[10px] font-bold text-slate-600 uppercase block mb-1">Payment Mode</label>
                      <select value={advanceForm.paymentMethod}
                        onChange={async (e) => {
                          const value = e.target.value;
                          setAdvanceForm(f => ({ ...f, paymentMethod: value }));
                          if (value === 'Cash') await loadSalaryCashAvailability(advanceForm.advanceDate);
                        }}
                        className="w-full px-2 py-1.5 border border-slate-200 rounded-lg text-xs">
                        <option value="Cash">Cash</option>
                        <option value="UPI">UPI</option>
                        <option value="Bank Transfer">Bank Transfer</option>
                        <option value="Cheque">Cheque</option>
                        <option value="Other">Other</option>
                      </select>
                    </div>
                    <div>
                      <label className="text-[10px] font-bold text-slate-600 uppercase block mb-1">Reference</label>
                      <input type="text" value={advanceForm.paymentReference}
                        onChange={e => setAdvanceForm(f => ({ ...f, paymentReference: e.target.value }))}
                        className="w-full px-2 py-1.5 border border-slate-200 rounded-lg text-xs" placeholder="Txn/Cheque Ref" />
                    </div>
                    <div className="flex items-end gap-2">
                      <button onClick={handleCreateAdvance}
                        className="px-4 py-1.5 bg-indigo-600 text-white text-xs font-bold rounded-lg hover:bg-indigo-700">Save</button>
                      <button onClick={() => {
                        setShowAdvanceForm(false);
                        setAdvanceCashDenominations(EMPTY_CASH_DENOMINATIONS);
                        setAdvanceForm({ employeeId: '', employeeType: 'Driver', amount: '', reason: '', paymentMethod: 'Cash', paymentReference: '', advanceDate: new Date().toLocaleDateString('en-CA') });
                      }}
                        className="px-4 py-1.5 bg-slate-200 text-slate-700 text-xs font-bold rounded-lg hover:bg-slate-300">Cancel</button>
                    </div>
                  </div>

                  {advanceForm.paymentMethod === 'Cash' && (
                    <div className="bg-amber-50 border border-amber-200 rounded-lg p-3 space-y-2">
                      <div className="flex items-center justify-between">
                        <span className="text-[10px] font-bold text-amber-700 uppercase">Cash Denominations — {advanceForm.advanceDate || 'Today'}</span>
                        <button type="button" onClick={() => loadSalaryCashAvailability(advanceForm.advanceDate)}
                          className="px-2 py-0.5 bg-amber-100 text-amber-700 text-[9px] font-bold rounded hover:bg-amber-200">
                          Refresh Available
                        </button>
                      </div>
                      <div className="grid grid-cols-2 md:grid-cols-4 gap-2">
                        {DENOMINATION_FIELDS.map((field) => (
                          <div key={`advance-${field.key}`} className="bg-white border border-amber-200 rounded p-2">
                            <div className="flex items-center justify-between mb-1">
                              <span className="text-[10px] font-bold text-slate-700">{field.label}</span>
                              <span className="text-[9px] text-amber-700">Avail: {cashAvailabilityLoading ? '...' : (availableSalaryCash[field.key] || 0)}</span>
                            </div>
                            <input type="number" min="0" value={advanceCashDenominations[field.key] || ''}
                              onChange={(e) => { const value = Math.max(0, parseInt(e.target.value, 10) || 0); setAdvanceCashDenominations((prev) => ({ ...prev, [field.key]: value })); }}
                              className="w-full px-2 py-1 border border-slate-200 rounded text-xs" placeholder="0" />
                          </div>
                        ))}
                      </div>
                      <div className="bg-white border border-amber-200 rounded p-2">
                        <div className="flex items-center justify-between mb-1">
                          <span className="text-[10px] font-bold text-slate-700">Coins (₹ total)</span>
                          <span className="text-[9px] text-amber-700">Avail: ₹{cashAvailabilityLoading ? '...' : (availableSalaryCash.coins || 0)}</span>
                        </div>
                        <input type="number" min="0" value={advanceCashDenominations.coins || ''}
                          onChange={(e) => { const value = Math.max(0, parseFloat(e.target.value) || 0); setAdvanceCashDenominations((prev) => ({ ...prev, coins: value })); }}
                          className="w-full px-2 py-1 border border-slate-200 rounded text-xs" placeholder="0" />
                      </div>
                      <div className="text-[11px] font-bold text-slate-700 bg-white border border-amber-200 rounded p-2 flex justify-between">
                        <span>Denomination Total</span>
                        <span>{fmt(getSalaryCashDenominationTotal(advanceCashDenominations))}</span>
                      </div>
                    </div>
                  )}
                </div>
              )}

              {advLoading ? (
                <div className="p-8 text-center text-slate-500">Loading advances...</div>
              ) : advances.length > 0 ? (
                <div className="overflow-x-auto">
                  <table className="min-w-full text-xs border-collapse">
                    <thead>
                      <tr className="bg-gradient-to-r from-slate-50 to-slate-100 border-b-2 border-slate-200">
                        <th className="px-3 py-2 text-left text-[10px] font-semibold text-slate-500 uppercase">Employee</th>
                        <th className="px-2 py-2 text-right text-[10px] font-semibold text-slate-500 uppercase">Amount</th>
                        <th className="px-2 py-2 text-right text-[10px] font-semibold text-slate-500 uppercase">Remaining</th>
                        <th className="px-2 py-2 text-center text-[10px] font-semibold text-slate-500 uppercase">Return Advance</th>
                        <th className="px-2 py-2 text-left text-[10px] font-semibold text-slate-500 uppercase">Reason</th>
                        <th className="px-2 py-2 text-left text-[10px] font-semibold text-slate-500 uppercase">Date</th>
                        <th className="px-2 py-2 text-center text-[10px] font-semibold text-slate-500 uppercase">Status</th>
                        <th className="px-2 py-2 text-center text-[10px] font-semibold text-slate-500 uppercase">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {advances
                        .filter(adv => {
                          if (typeFilter === 'Driver' && adv.employeeType !== 'Driver') return false;
                          if ((typeFilter === 'loader-shift1' || typeFilter === 'loader-shift2') && adv.employeeType !== 'Loader') return false;
                          if (searchText) {
                            const s = searchText.toLowerCase();
                            const name = String(adv.employeeId?.name || '').toLowerCase();
                            if (!name.includes(s)) return false;
                          }
                          return true;
                        })
                        .map(adv => (
                          <tr key={adv._id} className="hover:bg-indigo-50/40">
                            <td className="px-3 py-2 font-bold text-slate-800">{adv.employeeId?.name || 'Unknown'}</td>
                            <td className="px-2 py-2 text-right font-bold">{fmt(adv.amount)}</td>
                            <td className="px-2 py-2 text-right font-bold text-orange-600">{fmt(adv.recovery?.remainingAmount ?? adv.amount)}</td>
                            <td className="px-2 py-2 text-center">
                              <button type="button" onClick={() => openReturnAdvanceModal(adv)}
                                disabled={!(adv.status === 'Approved' || adv.status === 'Recovering') || Number(adv.recovery?.remainingAmount ?? adv.amount ?? 0) <= 0}
                                className="px-2 py-0.5 bg-indigo-600 text-white text-[9px] font-bold rounded hover:bg-indigo-700 disabled:opacity-40">
                                Return
                              </button>
                            </td>
                            <td className="px-2 py-2 text-slate-600 max-w-[200px] truncate">{adv.reason}</td>
                            <td className="px-2 py-2 text-slate-600">{new Date(adv.advanceDate).toLocaleDateString('en-IN')}</td>
                            <td className="px-2 py-2 text-center">
                              <span className={`px-1.5 py-0.5 rounded text-[9px] font-bold ${adv.status === 'Recovered' ? 'bg-green-100 text-green-700' : adv.status === 'Approved' || adv.status === 'Recovering' ? 'bg-blue-100 text-blue-700' : adv.status === 'Pending' ? 'bg-amber-100 text-amber-700' : 'bg-red-100 text-red-700'}`}>{adv.status}</span>
                            </td>
                            <td className="px-2 py-2 text-center">
                              {adv.status === 'Pending' && (
                                <div className="flex items-center justify-center gap-1">
                                  <button onClick={async () => { try { await approveAdvance(adv._id); showToast('Advance approved'); loadAdvances(); loadAdvanceLedgerData(); } catch (e) { showToast('Failed', 'error'); } }}
                                    className="px-2 py-0.5 bg-green-600 text-white text-[9px] font-bold rounded hover:bg-green-700">Approve</button>
                                  <button onClick={async () => { try { await rejectAdvance(adv._id, 'Rejected by admin'); showToast('Advance rejected'); loadAdvances(); loadAdvanceLedgerData(); } catch (e) { showToast('Failed', 'error'); } }}
                                    className="px-2 py-0.5 bg-red-600 text-white text-[9px] font-bold rounded hover:bg-red-700">Reject</button>
                                </div>
                              )}
                              {(adv.status === 'Pending' || adv.status === 'Rejected') && (
                                <button onClick={async () => { try { await deleteAdvance(adv._id); showToast('Advance deleted'); loadAdvances(); loadAdvanceLedgerData(); } catch (e) { showToast('Failed', 'error'); } }}
                                  className="px-2 py-0.5 bg-slate-200 text-slate-700 text-[9px] font-bold rounded hover:bg-slate-300 mt-1">Delete</button>
                              )}
                            </td>
                          </tr>
                        ))}
                    </tbody>
                  </table>
                </div>
              ) : (
                <div className="text-center py-8 text-slate-500">
                  <FaHandHoldingUsd className="mx-auto text-2xl mb-2 text-slate-400" />
                  <p className="font-bold text-sm">No advances found</p>
                  <p className="text-xs mt-1">Click "Give Advance" to create one</p>
                </div>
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

              {(loading || ledgerLoading || advLoading) ? (
                <div className="p-8 text-center text-slate-500 text-xs">Loading payment log...</div>
              ) : filteredLogEntries.length > 0 ? (
                <div className="overflow-x-auto">
                  <table className="min-w-full text-xs border-collapse">
                    <thead>
                      <tr className="bg-gradient-to-r from-slate-50 to-slate-100 border-b-2 border-slate-200">
                        <th className="px-3 py-2 text-left text-[10px] font-semibold text-slate-500 uppercase">Date</th>
                        <th className="px-3 py-2 text-left text-[10px] font-semibold text-slate-500 uppercase">Employee</th>
                        <th className="px-2 py-2 text-left text-[10px] font-semibold text-slate-500 uppercase">Type</th>
                        <th className="px-2 py-2 text-left text-[10px] font-semibold text-slate-500 uppercase">Description</th>
                        <th className="px-2 py-2 text-left text-[10px] font-semibold text-slate-500 uppercase">Details</th>
                        <th className="px-2 py-2 text-right text-[10px] font-semibold text-slate-500 uppercase">Amount</th>
                        <th className="px-2 py-2 text-left text-[10px] font-semibold text-slate-500 uppercase">Mode</th>
                        <th className="px-2 py-2 text-left text-[10px] font-semibold text-slate-500 uppercase">Reference</th>
                        <th className="px-2 py-2 text-center text-[10px] font-semibold text-slate-500 uppercase">Action</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {filteredLogEntries.map((entry, idx) => (
                        <tr key={`${entry.id}-${idx}`} className={`hover:bg-slate-50 ${idx % 2 === 0 ? '' : 'bg-slate-50/40'}`}>
                          <td className="px-3 py-2 text-slate-600 font-mono text-[10px] whitespace-nowrap">
                            {entry.date ? new Date(entry.date).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' }) : '—'}
                          </td>
                          <td className="px-3 py-2 font-bold text-slate-800">{entry.employeeName || '—'}</td>
                          <td className="px-2 py-2">
                            <span className={`px-1.5 py-0.5 rounded text-[9px] font-bold ${entry.color === 'green' ? 'bg-green-100 text-green-700' : entry.color === 'blue' ? 'bg-blue-100 text-blue-700' : 'bg-amber-100 text-amber-700'}`}>
                              {entry.label}
                            </span>
                          </td>
                          <td className="px-2 py-2 text-slate-600 max-w-[150px] truncate">{entry.description || '—'}</td>
                          <td className="px-2 py-2 text-slate-500 font-mono text-[9px] max-w-[250px] truncate" title={entry.details}>
                            {entry.details || '—'}
                          </td>
                          <td className="px-2 py-2 text-right font-bold">
                            <span className={entry.color === 'green' ? 'text-green-700' : entry.color === 'blue' ? 'text-red-600' : 'text-amber-700'}>
                              {entry.color === 'blue' ? '−' : '+'}{fmt(entry.amount)}
                            </span>
                          </td>
                          <td className="px-2 py-2 text-slate-600 capitalize">{entry.mode}</td>
                          <td className="px-2 py-2 text-slate-500 max-w-[120px] truncate">{entry.reference || '—'}</td>
                          <td className="px-2 py-2 text-center">
                            <button
                              onClick={() => handleDeletePaymentLogEntry(entry)}
                              title="Delete Payment Entry"
                              className="p-1 bg-red-50 text-red-600 border border-red-100 rounded hover:bg-red-100 hover:text-red-800 transition-colors shadow-sm"
                            >
                              <FaTrash className="text-[9px]" />
                            </button>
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

      {/* ========== RETURN ADVANCE MODAL ========== */}

      {returnAdvanceModal && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4" onClick={() => setReturnAdvanceModal(null)}>
          <div className="bg-white rounded-xl shadow-2xl w-full max-w-sm mx-auto max-h-[90vh] flex flex-col" onClick={e => e.stopPropagation()}>
            {/* Header */}
            <div className="px-4 py-2.5 border-b border-slate-200 flex items-center justify-between flex-shrink-0">
              <h3 className="font-bold text-slate-800 text-sm">Return Advance</h3>
              <button onClick={() => setReturnAdvanceModal(null)} className="text-slate-400 hover:text-slate-600"><FaTimes /></button>
            </div>
            {/* Scrollable body */}
            <div className="p-3 space-y-2.5 overflow-y-auto flex-1">
              {/* Summary strip */}
              <div className="bg-slate-50 rounded-lg px-3 py-2 text-xs flex gap-4">
                <div><span className="text-slate-400 mr-1">Employee:</span><span className="font-bold">{returnAdvanceModal.employeeId?.name || 'Unknown'}</span></div>
                <div><span className="text-slate-400 mr-1">Total:</span><span className="font-bold">{fmt(returnAdvanceModal.amount)}</span></div>
                <div><span className="text-slate-400 mr-1">Remaining:</span><span className="font-bold text-orange-600">{fmt(returnAdvanceModal.recovery?.remainingAmount ?? returnAdvanceModal.amount)}</span></div>
              </div>

              {/* Row 1: Return Amount + Reason */}
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="text-[10px] font-bold text-slate-600 uppercase block mb-1">Return Amount</label>
                  <input
                    type="number" min="0"
                    max={Number(returnAdvanceModal?.recovery?.remainingAmount ?? returnAdvanceModal?.amount ?? 0)}
                    value={returnAdvanceForm.amount}
                    onChange={(e) => setReturnAdvanceForm((prev) => ({ ...prev, amount: e.target.value }))}
                    className="w-full px-2 py-1.5 border border-slate-200 rounded-lg text-xs"
                  />
                </div>
                <div>
                  <label className="text-[10px] font-bold text-slate-600 uppercase block mb-1">Reason</label>
                  <input
                    type="text"
                    value={returnAdvanceForm.reason}
                    onChange={(e) => setReturnAdvanceForm((prev) => ({ ...prev, reason: e.target.value }))}
                    className="w-full px-2 py-1.5 border border-slate-200 rounded-lg text-xs"
                    placeholder="Why employee returned"
                  />
                </div>
              </div>

              {/* Row 2: Mode + Date + Reference */}
              <div className="grid grid-cols-3 gap-2">
                <div>
                  <label className="text-[10px] font-bold text-slate-600 uppercase block mb-1">Mode</label>
                  <select
                    value={returnAdvanceForm.paymentMode}
                    onChange={(e) => {
                      const mode = e.target.value;
                      setReturnAdvanceForm((prev) => ({ ...prev, paymentMode: mode }));
                      if (mode !== 'Cash') setReturnAdvanceCashDenominations(EMPTY_CASH_DENOMINATIONS);
                    }}
                    className="w-full px-2 py-1.5 border border-slate-200 rounded-lg text-xs"
                  >
                    <option value="Cash">Cash</option>
                    <option value="Bank Transfer">Bank</option>
                    <option value="UPI">UPI</option>
                    <option value="Cheque">Cheque</option>
                    <option value="Other">Other</option>
                  </select>
                </div>
                <div>
                  <label className="text-[10px] font-bold text-slate-600 uppercase block mb-1">Date</label>
                  <input
                    type="date"
                    value={returnAdvanceForm.returnDate}
                    onChange={(e) => setReturnAdvanceForm((prev) => ({ ...prev, returnDate: e.target.value }))}
                    className="w-full px-2 py-1.5 border border-slate-200 rounded-lg text-xs"
                  />
                </div>
                <div>
                  <label className="text-[10px] font-bold text-slate-600 uppercase block mb-1">Reference</label>
                  <input
                    type="text"
                    value={returnAdvanceForm.paymentReference}
                    onChange={(e) => setReturnAdvanceForm((prev) => ({ ...prev, paymentReference: e.target.value }))}
                    className="w-full px-2 py-1.5 border border-slate-200 rounded-lg text-xs"
                    placeholder="Txn / Ref"
                  />
                </div>
              </div>

              {/* Cash denominations — compact 4-col grid */}
              {returnAdvanceForm.paymentMode === 'Cash' && (
                <div className="bg-amber-50 border border-amber-200 rounded-lg p-2.5 space-y-2">
                  <div className="text-[10px] font-bold text-amber-700 uppercase">Cash Denominations</div>
                  <div className="grid grid-cols-4 gap-1.5">
                    {DENOMINATION_FIELDS.map((field) => (
                      <div key={field.key} className="bg-white border border-amber-200 rounded p-1.5">
                        <div className="text-[10px] font-bold text-slate-700 mb-1 text-center">{field.label}</div>
                        <input
                          type="number" min="0"
                          value={returnAdvanceCashDenominations[field.key] || ''}
                          onChange={(e) => {
                            const value = Math.max(0, parseInt(e.target.value, 10) || 0);
                            setReturnAdvanceCashDenominations((prev) => ({ ...prev, [field.key]: value }));
                          }}
                          className="w-full px-1.5 py-1 border border-slate-200 rounded text-xs text-center"
                          placeholder="0"
                        />
                      </div>
                    ))}
                  </div>
                  <div className="grid grid-cols-2 gap-1.5">
                    <div className="bg-white border border-amber-200 rounded p-1.5">
                      <div className="text-[10px] font-bold text-slate-700 mb-1">Coins (₹)</div>
                      <input
                        type="number" min="0"
                        value={returnAdvanceCashDenominations.coins || ''}
                        onChange={(e) => {
                          const value = Math.max(0, parseFloat(e.target.value) || 0);
                          setReturnAdvanceCashDenominations((prev) => ({ ...prev, coins: value }));
                        }}
                        className="w-full px-1.5 py-1 border border-slate-200 rounded text-xs"
                        placeholder="0"
                      />
                    </div>
                    <div className="bg-white border border-amber-200 rounded p-1.5 flex flex-col justify-center">
                      <div className="text-[10px] text-slate-500">Total</div>
                      <div className="text-xs font-bold text-slate-800">{fmt(getSalaryCashDenominationTotal(returnAdvanceCashDenominations))}</div>
                    </div>
                  </div>
                </div>
              )}
            </div>
            {/* Footer */}
            <div className="px-4 py-2.5 border-t border-slate-200 flex justify-end gap-2 flex-shrink-0">
              <button onClick={() => setReturnAdvanceModal(null)} className="px-4 py-1.5 bg-slate-200 text-slate-700 text-xs font-bold rounded-lg">Cancel</button>
              <button onClick={handleSubmitAdvanceReturn} className="px-4 py-1.5 bg-indigo-600 text-white text-xs font-bold rounded-lg hover:bg-indigo-700">
                Save Return
              </button>
            </div>
          </div>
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

              {/* Advance Deduction */}
              {payModal.pendingAdvance && (
                <div className="bg-orange-50 border border-orange-200 rounded-lg p-3">
                  <label className="flex items-center gap-2 cursor-pointer">
                    <input type="checkbox" checked={payForm.deductAdvance}
                      onChange={e => setPayForm(f => ({ ...f, deductAdvance: e.target.checked, advanceDeductionAmount: e.target.checked ? Number(payModal.pendingAdvance.remainingAmount || 0) : 0 }))}
                      className="w-4 h-4 text-indigo-600 rounded" />
                    <div>
                      <div className="text-xs font-bold text-orange-700">Deduct Advance ({fmt(payModal.pendingAdvance.remainingAmount)})</div>
                      <div className="text-[9px] text-orange-600">{payModal.pendingAdvance.reason} — {new Date(payModal.pendingAdvance.advanceDate).toLocaleDateString('en-IN')}</div>
                    </div>
                  </label>
                  {payForm.deductAdvance && (
                    <div className="mt-2">
                      <label className="text-[10px] font-bold text-orange-700 uppercase block mb-1">Advance Deduction Amount</label>
                      <input type="number" min="0"
                        max={Math.min(payModal.settlementBaseAmount, Number(payModal.pendingAdvance.remainingAmount || 0))}
                        value={payForm.advanceDeductionAmount}
                        onChange={e => setPayForm(f => ({ ...f, advanceDeductionAmount: Math.max(0, parseFloat(e.target.value) || 0) }))}
                        className="w-full px-2 py-1.5 border border-orange-200 rounded-lg text-xs" placeholder="Enter amount to deduct" />
                    </div>
                  )}
                  {payForm.deductAdvance && (
                    <div className="mt-2 text-xs font-bold text-orange-800 bg-orange-100 rounded p-1.5 text-center">
                      After Advance Deduction: {fmt(Math.max(0, payModal.settlementBaseAmount - Math.min(Number(payModal.pendingAdvance.remainingAmount || 0), Math.max(0, Number(payForm.advanceDeductionAmount || 0)) || Number(payModal.pendingAdvance.remainingAmount || 0))))}
                    </div>
                  )}
                </div>
              )}

              {/* —— Amount to Pay (partial payment support) —— */}
              {(() => {
                const netAfterAdvBase = payForm.deductAdvance && payModal.pendingAdvance
                  ? Math.max(0, payModal.settlementBaseAmount - Math.min(Number(payModal.pendingAdvance.remainingAmount || 0), Math.max(0, Number(payForm.advanceDeductionAmount || 0)) || Number(payModal.pendingAdvance.remainingAmount || 0)))
                  : payModal.settlementBaseAmount;
                // Also subtract advance already recovered from the slip in a prior session
                const alreadyRecoveredOnSlip = Number(payModal.advancePaidThisMonth || 0);
                const netAfterAdv = Math.max(0, netAfterAdvBase - alreadyRecoveredOnSlip - Number(payModal.paidAmount || 0) - Number(payModal.carriedForwardAmount || 0));
                const partialAmt = parseFloat(payForm.partialAmount || 0);
                const paying = partialAmt > 0 && partialAmt < netAfterAdv ? partialAmt : netAfterAdv;
                const remaining = netAfterAdv - paying;
                return (
                  <div className="bg-indigo-50 border border-indigo-200 rounded-lg p-3 space-y-2">
                    <label className="text-[10px] font-bold text-indigo-700 uppercase block">Amount to Pay Now</label>
                    <input
                      type="number" min="1" max={netAfterAdv} step="1"
                      value={payForm.partialAmount}
                      onChange={e => setPayForm(f => ({ ...f, partialAmount: e.target.value }))}
                      placeholder={`Full: ₹${Math.round(netAfterAdv)}`}
                      className="w-full px-2 py-1.5 border border-indigo-300 rounded-lg text-xs font-bold"
                    />
                    <div className="flex justify-between text-[10px]">
                      <span className="text-indigo-700 font-bold">Paying now: {fmt(paying)}</span>
                      {remaining > 0.5
                        ? <span className="text-amber-600 font-bold">Remaining unpaid: {fmt(remaining)}</span>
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
        const { row, empSlips, empAdvances } = employeeSummaryModal;
        const mnNames = ['January','February','March','April','May','June','July','August','September','October','November','December'];
        const mnShort = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];

        // Build list of distinct months available across slips & advances
        const monthOptions = [];
        const seen = new Set();
        [...empSlips, ...empAdvances].forEach(item => {
          const m = item.month ?? (item.advanceDate ? new Date(item.advanceDate).getMonth() + 1 : null);
          const y = item.year ?? (item.advanceDate ? new Date(item.advanceDate).getFullYear() : null);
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

        // Build transaction log
        const txns = [];

        // From salary slips
        filteredSlips.forEach(slip => {
          const slipPeriod = `${mnShort[Number(slip.month)-1]} ${slip.year}`;
          const advDeducted = Number(slip.deductions?.advanceDeduction || 0);
          // Salary earned entry
          txns.push({
            date: slip.createdAt,
            type: 'earned',
            label: `Salary Earned`,
            period: slipPeriod,
            amount: Number(slip.netSalary || 0) + advDeducted,
            mode: '—',
            reference: '',
            note: slip.remarks === '__CARRY_FORWARD__' ? 'Carried Forward' : ''
          });
          // Advance deduction from this slip
          if (Number(slip.deductions?.advanceDeduction || 0) > 0) {
            txns.push({
              date: slip.paymentDate || slip.updatedAt || slip.createdAt,
              type: 'advance_deducted',
              label: `Advance Deducted from Salary`,
              period: slipPeriod,
              amount: Number(slip.deductions.advanceDeduction),
              mode: '—',
              reference: '',
              note: ''
            });
          }
          // Salary paid from this slip
          if (Number(slip.paidAmount || 0) > 0) {
            txns.push({
              date: slip.paymentDate || slip.updatedAt || slip.createdAt,
              type: 'salary_paid',
              label: `Salary Paid`,
              period: slipPeriod,
              amount: Number(slip.paidAmount),
              mode: slip.paymentMode || '—',
              reference: slip.paymentReference || '',
              note: ''
            });
          }
        });

        // Advances given
        const filteredAdvances = empSummaryMonthFilter === 'all'
          ? empAdvances
          : empAdvances.filter(a => {
              const ad = new Date(a.advanceDate);
              return `${ad.getFullYear()}-${ad.getMonth()+1}` === empSummaryMonthFilter;
            });

        filteredAdvances.forEach(adv => {
          const ad = new Date(adv.advanceDate);
          const advPeriod = `${mnShort[ad.getMonth()]} ${ad.getFullYear()}`;
          txns.push({
            date: adv.advanceDate,
            type: 'advance_given',
            label: `Advance Given`,
            period: advPeriod,
            amount: Number(adv.amount || 0),
            mode: adv.paymentMethod || '—',
            reference: adv.paymentReference || adv.reason || '',
            note: adv.status
          });
          // Recovery transactions
          const recoveries = adv.recovery?.recoveredMonths || adv.recovery?.transactions || adv.recovery?.history || adv.recoveries || [];
          recoveries.forEach((tx, i) => {
            const rxDate = new Date(tx.returnDate || tx.date || tx.recoveredAt);
            const rxPeriod = `${mnShort[rxDate.getMonth()]} ${rxDate.getFullYear()}`;
            const rKey = `${rxDate.getFullYear()}-${rxDate.getMonth()+1}`;
            if (empSummaryMonthFilter !== 'all' && rKey !== empSummaryMonthFilter) return;
            txns.push({
              date: tx.returnDate || tx.date || tx.recoveredAt,
              type: 'advance_returned',
              label: `Advance Returned`,
              period: rxPeriod,
              amount: Number(tx.amount || 0),
              mode: tx.paymentMode || '—',
              reference: tx.paymentReference || tx.reason || '',
              note: ''
            });
          });
        });

        txns.sort((a, b) => new Date(a.date) - new Date(b.date));

        // Summary stats across filtered slips
        const totalEarned = filteredSlips.reduce((s, sl) => s + Number(sl.netSalary || 0) + Number(sl.deductions?.advanceDeduction || 0), 0);
        const totalPaid = filteredSlips.reduce((s, sl) => s + Number(sl.paidAmount || 0), 0);
        const totalAdvDeducted = filteredSlips.reduce((s, sl) => s + Number(sl.deductions?.advanceDeduction || 0), 0);
        const totalAdvGiven = filteredAdvances.reduce((s, a) => s + Number(a.amount || 0), 0);
        const totalAdvReturned = filteredAdvances.reduce((s, a) => {
          const rxs = a.recovery?.recoveredMonths || a.recovery?.transactions || a.recovery?.history || a.recoveries || [];
          return s + rxs.reduce((rs, tx) => rs + Number(tx.amount || 0), 0);
        }, 0);

        const typeStyle = {
          earned: { bg: 'bg-blue-50', border: 'border-blue-200', text: 'text-blue-700', dot: 'bg-blue-500', sign: '+', amtCol: 'text-blue-700' },
          salary_paid: { bg: 'bg-green-50', border: 'border-green-200', text: 'text-green-700', dot: 'bg-green-500', sign: '−', amtCol: 'text-green-700' },
          advance_given: { bg: 'bg-red-50', border: 'border-red-200', text: 'text-red-700', dot: 'bg-red-500', sign: '−', amtCol: 'text-red-700' },
          advance_returned: { bg: 'bg-amber-50', border: 'border-amber-200', text: 'text-amber-700', dot: 'bg-amber-500', sign: '+', amtCol: 'text-amber-700' },
          advance_deducted: { bg: 'bg-purple-50', border: 'border-purple-200', text: 'text-purple-700', dot: 'bg-purple-500', sign: '−', amtCol: 'text-purple-700' },
        };

        const fmtDate = (d) => {
          if (!d) return '—';
          const dt = new Date(d);
          return isNaN(dt.getTime()) ? '—' : dt.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });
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
              <div className="px-5 py-3 grid grid-cols-2 sm:grid-cols-3 gap-2 flex-shrink-0 border-b border-slate-200">
                {[
                  { label: 'Total Earned', value: totalEarned, color: 'text-blue-700', bg: 'bg-blue-50' },
                  { label: 'Total Salary Paid', value: totalPaid, color: 'text-green-700', bg: 'bg-green-50' },
                  { label: 'Advance Deducted', value: totalAdvDeducted, color: 'text-purple-700', bg: 'bg-purple-50' },
                  { label: 'Advance Given', value: totalAdvGiven, color: 'text-red-700', bg: 'bg-red-50' },
                  { label: 'Advance Returned', value: totalAdvReturned, color: 'text-amber-700', bg: 'bg-amber-50' },
                  { label: 'Balance Pending', value: totalEarned - totalPaid - totalAdvDeducted, color: 'text-indigo-700', bg: 'bg-indigo-50' },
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
                          <th className="px-2 py-1 text-right font-bold text-slate-600">Adv.Ded.</th>
                          <th className="px-2 py-1 text-right font-bold text-slate-600">Net Earned</th>
                          <th className="px-2 py-1 text-right font-bold text-slate-600">Paid</th>
                          <th className="px-2 py-1 text-right font-bold text-slate-600">Pending</th>
                          <th className="px-2 py-1 text-center font-bold text-slate-600">Status</th>
                        </tr>
                      </thead>
                      <tbody>
                        {filteredSlips.map((slip, i) => {
                          const advDed = Number(slip.deductions?.advanceDeduction || 0);
                          const earned = Number(slip.netSalary || 0) + advDed;
                          const paid = Number(slip.paidAmount || 0);
                          const pending = Math.max(0, earned - paid - advDed);
                          const daysWorked = slip.attendance?.presentDays ?? slip.daysWorked ?? '—';
                          const ratePerDay = slip.ratePerDay ?? slip.salaryPerDay ?? (slip.monthlySalary ? Math.round(slip.monthlySalary / 26) : '—');
                          const gross = slip.grossSalary || earned;
                          return (
                            <tr key={i} className="border-t border-slate-100 hover:bg-slate-50">
                              <td className="px-2 py-1.5 font-semibold text-slate-700">{mnShort[Number(slip.month)-1]} {slip.year}</td>
                              <td className="px-2 py-1.5 text-right text-slate-600">{typeof daysWorked === 'number' ? Number(daysWorked).toLocaleString('en-IN', { maximumFractionDigits: 1 }) : daysWorked}</td>
                              <td className="px-2 py-1.5 text-right text-slate-600">{typeof ratePerDay === 'number' ? fmt(ratePerDay) : ratePerDay}</td>
                              <td className="px-2 py-1.5 text-right text-slate-600">{fmt(gross)}</td>
                              <td className="px-2 py-1.5 text-right text-purple-700">{advDed > 0 ? fmt(advDed) : '—'}</td>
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

    </div>
  );
};

export default SalaryManagement;
