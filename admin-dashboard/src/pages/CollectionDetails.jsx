/**
 * Collection Details Page v3.0 - Keyboard-First UI
 * Excel-like keyboard navigation - NO MOUSE NEEDED
 * Enter = Add New Entry, Tab = Move Fields, Esc = Cancel, Arrow Keys = Navigate
 */

import React, { useState, useEffect, useRef, useMemo, useCallback } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { toast } from 'react-toastify';
import { 
  FaArrowLeft, FaMoneyBillWave, FaFileInvoiceDollar, 
  FaCreditCard, FaStore, FaPlus, FaEdit, FaTrash,
  FaCheckCircle, FaTimesCircle, FaSave, FaTimes, FaSearch,
  FaHandHoldingUsd, FaExclamationTriangle, FaHistory,
  FaUserTie, FaReceipt, FaBan, FaUndo, FaCoins,
  FaMoneyCheck, FaShoppingCart, FaClipboardList, FaWineBottle,
  FaTruck, FaCalendarAlt, FaCashRegister, FaMoneyBill,
  FaFileExcel, FaSort, FaFilter, FaDownload, FaEye, FaCheck,
  FaKeyboard, FaSpinner
} from 'react-icons/fa';
import Card from '../components/Card';

// Helper: cap year to 4 digits for date inputs
const limitDateYear = (value) => {
  if (!value) return value;
  const parts = value.split('-');
  if (parts[0] && parts[0].length > 4) parts[0] = parts[0].slice(0, 4);
  return parts.join('-');
};
import { getCashCollectionById, updateCollectionDetails, updateCashCollection, saveBifurcationDraft, getBifurcationDraft, deleteBifurcationDraft, getDriverAvailableCredit, unlockCollection, surgicalUpdateAllocation } from '../services/cashCollectionService';
import { getAllRetailers, createRetailer } from '../services/retailerService';
import { getAllWholesalers, createWholesaler } from '../services/wholesalerService';
import { createCheque, searchBouncedCheques, recordBounceRecovery } from '../services/chequeService';
import { createExpense } from '../services/expenseService';
import { createLedgerEntry, searchInvoices } from '../services/creditLedgerService';
import { getAllProducts } from '../services/productService';
import { getCounterSaleOrders } from '../services/counterSaleService';
import api from '../services/api';

// Expense Categories - must match backend CashCollection model
const EXPENSE_CATEGORIES = [
  'Coins',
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

// Bank name suggestions for cheque/credit/bounce forms
const BANK_NAMES = [
  'Abhyudaya Co Op Bank',
  'AU Small Finance Bank',
  'Apna Sahakari Bank Ltd.',
  'Axis Bank',
  'Bandhan Bank',
  'Bank of Baroda',
  'Bank of India',
  'Bank of Maharashtra',
  'Bharat Cooperative Bank Ltd.',
  'Bombay Mercantile Co-operative Bank Ltd.',
  'Canara Bank',
  'Central Bank of India',
  'Citizen Credit Co-operative Bank Ltd.',
  'DCB Bank',
  'Federal Bank',
  'HDFC Bank',
  'ICICI Bank',
  'Indian Bank',
  'Indian Overseas Bank',
  'INDUSIND BANK',
  'Kotak Mahindra Bank',
  'Mumbai District Central Co-op Bank Ltd.',
  'Punjab National Bank',
  'Saraswat Co-operative Bank Ltd.',
  'SOUTH INDIAN BANK',
  'State Bank of India (SBI)',
  'SVC Co-operative Bank',
  'The Cosmos Co-operative Bank',
  'The Greater Bombay Co-operative Bank Ltd.',
  'THE PRATAP CO-OPERATIVE BANK LTD',
  'Union Bank of India',
  'YES Bank',
];

const CollectionDetails = () => {
  const { collectionId } = useParams();
  const navigate = useNavigate();
  
  const [loading, setLoading] = useState(false);
  const [activeTab, setActiveTab] = useState('cheque');
  const [collection, setCollection] = useState(null);
  const [settlementDriverStats, setSettlementDriverStats] = useState(null);
  const [lastAutoSave, setLastAutoSave] = useState(null); // Track last auto-save time
  
  // Keyboard navigation state
  const [isAddingNew, setIsAddingNew] = useState(false);
  const [editingRowId, setEditingRowId] = useState(null);
  const [showKeyboardHelp, setShowKeyboardHelp] = useState(false);
  
  // Refs for keyboard focus management
  const firstInputRef = useRef(null);
  const tableContainerRef = useRef(null);
  const shopInputRefs = useRef({});
  
  // Products for bill cancel item search
  const [allProducts, setAllProducts] = useState([]);
  const [productSearchTerm, setProductSearchTerm] = useState('');
  const [showProductDropdown, setShowProductDropdown] = useState(null); // 'picklist' or 'counter'
  const [filteredProducts, setFilteredProducts] = useState([]);
  
  // Shop search
  const [shops, setShops] = useState([]);
  const [shopSearchTerm, setShopSearchTerm] = useState('');
  const [showShopDropdown, setShowShopDropdown] = useState(false);
  const [filteredShops, setFilteredShops] = useState([]);
  const [selectedShopIndex, setSelectedShopIndex] = useState(0);
  const shopDropdownRef = useRef(null);

  // Prevent mouse-wheel from changing focused number inputs inside modals.
  const preventNumberInputScroll = useCallback((e) => {
    const target = e.target;
    if (target && target.tagName === 'INPUT' && target.type === 'number') {
      e.preventDefault();
      target.blur();
    }
  }, []);
  
  // Driver credit limit info (for non-premium store enforcement)
  const [driverCreditInfo, setDriverCreditInfo] = useState(null);
  
  // Cash allocations
  const [cashAllocations, setCashAllocations] = useState([]);
  const [showAddCashModal, setShowAddCashModal] = useState(false);
  const [cashForm, setCashForm] = useState({
    shopId: '',
    shopName: '',
    billType: 'Picklist',
    amount: '',
    remarks: '',
    counterSaleOrderId: '', // To store selected counter sale order ID
    denominations: {
      2000: 0,
      500: 0,
      200: 0,
      100: 0,
      50: 0,
      20: 0,
      10: 0,
    },
    coins: 0
  });
  
  // Surgical row-edit state (used by cheque / credit / creditReceived tabs)
  const [editRowData, setEditRowData] = useState({});     // copy of that row's fields
  const [isSavingRow, setIsSavingRow] = useState(false);  // spinner while saving

  // Cheque allocations
  const [chequeAllocations, setChequeAllocations] = useState([]);
  const [showAddChequeModal, setShowAddChequeModal] = useState(false);
  const [chequeForm, setChequeForm] = useState({
    shopId: '',
    shopName: '',
    billType: 'Picklist',
    counterSaleOrderId: '', // To store selected counter sale order ID
    chequeNumber: '',
    chequeDate: '',
    bankName: '',
    amount: '',
    status: 'Pending',
    remarks: ''
  });

  // Credit allocations
  const [creditAllocations, setCreditAllocations] = useState([]);
  const [showAddCreditModal, setShowAddCreditModal] = useState(false);
  const [creditForm, setCreditForm] = useState({
    shopId: '',
    shopName: '',
    shopType: '',
    shopPhone: '',
    isPremium: false,
    billType: 'Picklist',
    counterSaleOrderId: '', // To store selected counter sale order ID
    creditAmount: '',
    receivedAmount: '',
    invoiceNumber: '',
    creditDate: new Date().toISOString().split('T')[0], // Today's date auto
    driverName: '', // Driver dropdown selection
    mgr: '', // MGR from Route
    remarks: ''
  });
  
  // Previous credits (for shop-wise credit history)
  const [previousCredits, setPreviousCredits] = useState([]);
  const [showPreviousCreditModal, setShowPreviousCreditModal] = useState(false);
  const [previousCreditForm, setPreviousCreditForm] = useState({
    shopId: '',
    shopName: '',
    creditAmount: '',
    dateGiven: '',
    remarks: ''
  });

  // Credit Received allocations
  const [creditReceivedAllocations, setCreditReceivedAllocations] = useState([]);
  const [showAddCreditReceivedModal, setShowAddCreditReceivedModal] = useState(false);
  const [creditReceivedForm, setCreditReceivedForm] = useState({
    shopId: '',
    shopName: '',
    paymentType: 'cash', // 'cash' or 'cheque'
    cashAmount: '',
    chequeAmount: '',
    chequeNumber: '',
    chequeDate: '',
    bankName: '',
    remarks: '',
    driverName: '',
    mgr: '',
    invoiceNumber: '',
    creditDate: ''
  });

  // Bounce Received allocations
  const [bounceReceivedAllocations, setBounceReceivedAllocations] = useState([]);
  const [showAddBounceReceivedModal, setShowAddBounceReceivedModal] = useState(false);
  const [bounceReceivedForm, setBounceReceivedForm] = useState({
    bouncedChequeId: '',
    bouncedChequeNumber: '',
    bouncedChequeAmount: 0,
    outstandingAmount: 0,
    customerName: '',
    bankName: '',
    recoveryMethod: 'Cash', // 'Cash' or 'Cheque'
    cashAmount: '',
    chequeAmount: '',
    chequeNumber: '',
    chequeDate: '',
    recoveryBankName: '',
    remarks: ''
  });
  // Bounced cheque search state
  const [bouncedChequeSearch, setBouncedChequeSearch] = useState('');
  const [bouncedChequeResults, setBouncedChequeResults] = useState([]);
  const [showBouncedChequeDropdown, setShowBouncedChequeDropdown] = useState(false);
  const [selectedBouncedCheque, setSelectedBouncedCheque] = useState(null);
  const [searchingBouncedCheques, setSearchingBouncedCheques] = useState(false);
  const [selectedBouncedChequeIndex, setSelectedBouncedChequeIndex] = useState(0);

  // Bill Cancelled allocations (for Counter Sales)
  const [billCancelledAllocations, setBillCancelledAllocations] = useState([]);
  const [billCancelledForm, setBillCancelledForm] = useState({
    counterSaleOrderId: '',
    orderNumber: '',
    customerName: '',
    customerPhone: '',
    originalAmount: 0,
    cancelledAmount: '',
    remarks: ''
  });

  // Expanded counter sales bills state
  const [expandedCounterBills, setExpandedCounterBills] = useState({});
  // Counter Sales bill search for Credit Received / Bounce Received / Bill Cancelled
  const [counterSaleBillSearch, setCounterSaleBillSearch] = useState('');
  const [counterSaleBills, setCounterSaleBills] = useState([]);
  const [showCounterSaleBillDropdown, setShowCounterSaleBillDropdown] = useState(false);
  const [selectedCounterSaleBill, setSelectedCounterSaleBill] = useState(null);
  const [selectedCounterSaleBillIndex, setSelectedCounterSaleBillIndex] = useState(0);
  const [allCounterSaleOrders, setAllCounterSaleOrders] = useState([]);
  const [counterSaleOrdersLoaded, setCounterSaleOrdersLoaded] = useState(false);
  // Toggle for Counter Sale Bill search in Credit Received / Bounce Received
  const [useCounterSaleBillSearch, setUseCounterSaleBillSearch] = useState(false);

  // Invoice search for Credit Received (Retailer/Wholesaler)
  const [invoiceSearch, setInvoiceSearch] = useState('');
  const [invoiceSearchResults, setInvoiceSearchResults] = useState([]);
  const [showInvoiceDropdown, setShowInvoiceDropdown] = useState(false);
  const [selectedInvoice, setSelectedInvoice] = useState(null);
  const [selectedInvoiceIndex, setSelectedInvoiceIndex] = useState(0);

  // Edit Collection Source Data state
  const [isEditingSourceData, setIsEditingSourceData] = useState(false);
  const [editSourceForm, setEditSourceForm] = useState({
    // Picklist section
    cashAmount: 0,
    chequeAmount: 0,
    creditAmount: 0,
    creditReceivedCash: 0,
    creditReceivedCheque: 0,
    bounceReceivedCash: 0,
    bounceReceivedCheque: 0,
    dailyExpenseAmount: 0,
    // Counter Sales section
    counterSalesCash: 0,
    counterSalesCredit: 0,
    counterSalesCheque: 0,
    counterSalesBillCancel: 0,
    // Sales Qty overrides
    salesPicklist: 0,
    salesPicklistBillCancel: 0,
    salesCounter: 0,
    salesCounterBillCancel: 0
  });

  // Expense tracking state
  const [expenseCreated, setExpenseCreated] = useState(false);
  const [expenseData, setExpenseData] = useState(null);

  // Unlock to Edit password modal
  const [showUnlockModal, setShowUnlockModal] = useState(false);
  const [unlockPassword, setUnlockPassword] = useState('');
  const [unlockError, setUnlockError] = useState('');
  const [unlockLoading, setUnlockLoading] = useState(false);

  // Cash Denomination Edit state
  const [showEditDenominationModal, setShowEditDenominationModal] = useState(false);
  const [showDenominationSourceModal, setShowDenominationSourceModal] = useState(false);
  const [denominationSource, setDenominationSource] = useState(null); // 'picklist' or 'common'
  const [editDenominations, setEditDenominations] = useState({
    2000: 0, 500: 0, 200: 0, 100: 0, 50: 0, 20: 0, 10: 0, coins: 0
  });

  // Mandatory pre-submit checklist for settlement verification.
  const [submitChecklist, setSubmitChecklist] = useState({
    verifiedTotalDenominations: false,
    countedPicklistCash: false,
    countedCommonCash: false,
    commonCashMatchesSources: false
  });

  // RGB (Bottle) tracking state
  const [rgbData, setRgbData] = useState({
    emptyBottlesReceived: 0,
    emptyBottlesReturned: 0,
    netBottles: 0,
    calculated: false
  });
  const [inlineEmptyBottles, setInlineEmptyBottles] = useState('');
  const [savingEmptyBottles, setSavingEmptyBottles] = useState(false);

  // ============================================
  // RGB PCS FORMAT HELPERS (pack size = 24)
  // Values are in boxes.pieces format: 10.06 = 10 cases + 6 pieces
  // ============================================
  const RGB_PACK_SIZE = 24;

  // Convert boxes.pieces → total pieces (e.g., 10.06 → 246 pieces)
  const pcsToTotalPieces = (boxesPieces) => {
    const val = parseFloat(boxesPieces) || 0;
    if (val === 0) return 0;
    // Preserve sign — driver can enter negative (excess crates)
    const sign = val < 0 ? -1 : 1;
    const absVal = Math.abs(val);
    const boxes = Math.floor(absVal);
    const pieces = Math.round((absVal - boxes) * 100);
    return sign * ((boxes * RGB_PACK_SIZE) + pieces);
  };

  // Convert total pieces → boxes.pieces (e.g., 246 → 10.06)
  const totalPiecesToPcs = (totalPieces) => {
    if (!totalPieces || totalPieces === 0) return 0;
    // Preserve sign — result can be negative (excess)
    const sign = totalPieces < 0 ? -1 : 1;
    const absPieces = Math.abs(totalPieces);
    const boxes = Math.floor(absPieces / RGB_PACK_SIZE);
    const pieces = absPieces % RGB_PACK_SIZE;
    return sign * parseFloat((boxes + pieces / 100).toFixed(2));
  };

  // Format pcs value for display: normalizes and shows as XX.PP
  const formatPcs = (boxesPieces) => {
    const totalPieces = pcsToTotalPieces(boxesPieces);
    const sign = totalPieces < 0 ? '-' : '';
    const absPieces = Math.abs(totalPieces);
    const boxes = Math.floor(absPieces / RGB_PACK_SIZE);
    const pieces = absPieces % RGB_PACK_SIZE;
    return `${sign}${boxes}.${pieces.toString().padStart(2, '0')}`;
  };

  // Subtract two pcs values properly: a - b (returns in boxes.pieces)
  const subtractPcs = (a, b) => {
    const totalA = pcsToTotalPieces(a);
    const totalB = pcsToTotalPieces(b);
    const diff = totalA - totalB;
    if (diff >= 0) return totalPiecesToPcs(diff);
    // Negative result
    return -totalPiecesToPcs(Math.abs(diff));
  };

  // Add two pcs values properly: a + b
  const addPcs = (a, b) => {
    return totalPiecesToPcs(pcsToTotalPieces(a) + pcsToTotalPieces(b));
  };

  const toLocalISODate = (value) => {
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) return '';
    const year = date.getFullYear();
    const month = String(date.getMonth() + 1).padStart(2, '0');
    const day = String(date.getDate()).padStart(2, '0');
    return `${year}-${month}-${day}`;
  };

  const fetchSettlementDriverStats = async (collectionData) => {
    try {
      const driverId = collectionData?.driverId?._id || collectionData?.driverId;
      const dateValue = collectionData?.collectionDate || collectionData?.date;
      const targetDate = toLocalISODate(dateValue);

      if (!driverId || !targetDate) {
        setSettlementDriverStats(null);
        return;
      }

      const response = await api.get('/cash-collections/rgb-stats/driver-wise', {
        params: {
          driverId,
          startDate: targetDate,
          endDate: targetDate
        }
      });

      const stats = response?.data?.data?.drivers?.[0] || null;
      setSettlementDriverStats(stats);
    } catch (error) {
      console.error('Failed to fetch settlement driver stats:', error);
      setSettlementDriverStats(null);
    }
  };

  const getSalesQtyBreakdown = (collectionData = collection, statsData = settlementDriverStats) => {
    const override = collectionData?.salesQtyOverrides || {};
    const hasOverride = ['picklistSold', 'picklistBillCancel', 'counterSold', 'counterBillCancel']
      .some((key) => override?.[key] !== undefined && override?.[key] !== null);

    const toNum = (value) => Number(value || 0);
    const nonCrateQty = (items = []) => (items || [])
      .filter(item => !/(crate|crt)|\bepc\b|rgb.*bot/i.test(String(item?.productName || item?.productCode || '')))
      .reduce((sum, item) => sum + (Number(item?.quantity) || 0), 0);

    // AUTHORITATIVE per-collection source values from driverLoadId.
    // These are always correct for THIS specific settlement/picklist.
    // statsData (driver-wise aggregated) is ONLY used as a last-resort fallback
    // when no per-collection data exists (e.g., very old records).
    const perCollectionPicklist = toNum(collectionData?.driverLoadId?.pickListTotals?.totalSellQty);
    const perCollectionCounter = toNum(
      collectionData?.driverLoadId?.counterSalesTotals?.totalItems ??
      collectionData?.counterSalesCollection?.orders?.reduce((sum, order) => sum + (order?.items?.length || 0), 0) ??
      0
    );

    const picklistSoldSource = perCollectionPicklist || toNum(statsData?.totalPicklistSellQty) || 0;
    const picklistBillCancelSource = toNum(
      nonCrateQty(collectionData?.picklistCollection?.billCancelItems || [])
    ) || toNum(statsData?.picklistBillCancelItems) || 0;
    const counterSoldSource = perCollectionCounter || toNum(statsData?.totalCounterSaleItems) || 0;
    const counterBillCancelSource = toNum(
      nonCrateQty(collectionData?.counterSalesCollection?.billCancelItems || [])
    ) || toNum(statsData?.csBillCancelItems) || 0;

    // Show saved settlement edits back in the settlement UI and edit modal.
    // Fall back to the source data only when no override has been stored yet.
    const picklistSold = (override.picklistSold !== undefined && override.picklistSold !== null)
      ? toNum(override.picklistSold)
      : picklistSoldSource;
    const picklistBillCancel = (override.picklistBillCancel !== undefined && override.picklistBillCancel !== null)
      ? toNum(override.picklistBillCancel)
      : picklistBillCancelSource;
    const counterSold = (override.counterSold !== undefined && override.counterSold !== null)
      ? toNum(override.counterSold)
      : counterSoldSource;
    const counterBillCancel = (override.counterBillCancel !== undefined && override.counterBillCancel !== null)
      ? toNum(override.counterBillCancel)
      : counterBillCancelSource;

    const picklistNet = picklistSold - picklistBillCancel;
    const counterNet = counterSold - counterBillCancel;
    const totalNet = picklistNet + counterNet;

    // Only flag as "override" if the override actually changed the displayed value
    const effectiveOverride = hasOverride && (
      (Math.abs(picklistSold - picklistSoldSource) > 0.01) ||
      (Math.abs(picklistBillCancel - picklistBillCancelSource) > 0.01) ||
      (Math.abs(counterSold - counterSoldSource) > 0.01) ||
      (Math.abs(counterBillCancel - counterBillCancelSource) > 0.01)
    );

    return {
      hasOverride: effectiveOverride,
      picklistSold,
      picklistBillCancel,
      counterSold,
      counterBillCancel,
      picklistNet,
      counterNet,
      totalNet
    };
  };

  // All existing useEffect hooks and business logic remain exactly the same...
  // Only the UI rendering part will be modified for better Excel-like appearance

  useEffect(() => {
    // Reset the guard when collection changes so auto-save waits for fresh data load
    initialLoadCompleteRef.current = false;
    fetchCollectionDetails();
    fetchShops();
    fetchProducts();
  }, [collectionId]);
  
  // Fetch all products for bill cancel item search
  const fetchProducts = async () => {
    try {
      const products = await getAllProducts(true);
      setAllProducts(Array.isArray(products) ? products : []);
    } catch (error) {
      console.error('Failed to fetch products:', error);
    }
  };
  
  // Filter products based on search term
  useEffect(() => {
    if (productSearchTerm.length >= 2) {
      const filtered = allProducts.filter(p => 
        (p.name || '').toLowerCase().includes(productSearchTerm.toLowerCase()) ||
        (p.code || '').toLowerCase().includes(productSearchTerm.toLowerCase())
      ).slice(0, 10);
      setFilteredProducts(filtered);
    } else {
      setFilteredProducts([]);
    }
  }, [productSearchTerm, allProducts]);

  useEffect(() => {
    // Close dropdown when clicking outside
    const handleClickOutside = (event) => {
      if (shopDropdownRef.current && !shopDropdownRef.current.contains(event.target)) {
        setShowShopDropdown(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  // Global keyboard shortcuts
  useEffect(() => {
    const handleGlobalKeyDown = (e) => {
      // Don't handle if user is in an input/select/textarea
      const tagName = e.target.tagName.toLowerCase();
      const isInputElement = tagName === 'input' || tagName === 'select' || tagName === 'textarea';
      
      // F1 = Toggle keyboard help
      if (e.key === 'F1') {
        e.preventDefault();
        setShowKeyboardHelp(prev => !prev);
        return;
      }
      
      // Tab switching with Ctrl+1/2/3/4/5/6/7
      if (e.ctrlKey && ['1', '2', '3', '4', '5', '6'].includes(e.key)) {
        e.preventDefault();
        const tabMap = {
          '1': 'cheque',
          '2': 'credit', 
          '3': 'creditReceived',
          '4': 'bounceReceived',
          '5': 'expense', // billCancelled disabled - driver app handles it
          '6': 'rgb'
        };
        setActiveTab(tabMap[e.key]);
        setIsAddingNew(false);
        return;
      }
      
      // Ctrl+S = Save all
      if (e.ctrlKey && e.key === 's') {
        e.preventDefault();
        if (!collection?.segregationStatus || collection.segregationStatus !== 'Fully Segregated') {
          handleSaveAllAllocations();
        }
        return;
      }
      
      // Insert/+ = Start adding new entry (when not already in input)
      if (!isInputElement && (e.key === 'Insert' || e.key === '+' || e.key === '=')) {
        e.preventDefault();
        if (!isAddingNew && collection?.segregationStatus !== 'Fully Segregated') {
          startAddingNewEntry();
        }
        return;
      }
      
      // Escape = Cancel adding/editing
      if (e.key === 'Escape') {
        if (isAddingNew) {
          cancelAddingNewEntry();
        }
        if (showKeyboardHelp) {
          setShowKeyboardHelp(false);
        }
        setShowShopDropdown(false);
        return;
      }
    };
    
    document.addEventListener('keydown', handleGlobalKeyDown);
    return () => document.removeEventListener('keydown', handleGlobalKeyDown);
  }, [isAddingNew, activeTab, collection, showKeyboardHelp]);

  // Focus first input when adding new entry
  useEffect(() => {
    if (isAddingNew && firstInputRef.current) {
      setTimeout(() => {
        firstInputRef.current.focus();
      }, 50);
    }
  }, [isAddingNew]);

  // Ref to track debounce timer for server draft saves
  const draftSaveTimerRef = useRef(null);
  // Guard: prevent auto-save from running (and deleting drafts) until initial data load completes
  // Without this, on slow production servers (Render cold start), the 2s debounce timer fires
  // BEFORE fetchCollectionDetails returns, sees empty allocations, and DELETES the saved draft.
  const initialLoadCompleteRef = useRef(false);

  // Save allocations to SERVER whenever they change (debounced 2 seconds)
  useEffect(() => {
    // Don't save if collection is already segregated or no collectionId
    if (!collectionId || collection?.segregationStatus === 'Fully Segregated') return;
    
    // CRITICAL: Don't run auto-save until initial data + draft restore has completed.
    // On mount, allocations are empty [] which would trigger a DELETE of the existing draft.
    // In production (slow API), this DELETE fires before fetchCollectionDetails returns,
    // destroying the draft the user needs to recover their work.
    if (!initialLoadCompleteRef.current) return;
    
    // Only save if we have some allocations or denomination edits in progress
    const hasAllocations = cashAllocations.length > 0 || 
                    chequeAllocations.length > 0 || 
                    creditAllocations.length > 0 ||
                    creditReceivedAllocations.length > 0 ||
                    bounceReceivedAllocations.length > 0 ||
                    billCancelledAllocations.length > 0;
    
    const hasDenominationEdits = Object.values(editDenominations).some(val => val > 0);
    
    // Debounce: wait 2 seconds after last change before saving/deleting draft
    if (draftSaveTimerRef.current) clearTimeout(draftSaveTimerRef.current);
    draftSaveTimerRef.current = setTimeout(async () => {
      if (hasAllocations || hasDenominationEdits) {
        // Has data → save draft to server
        const draftData = {
          cashAllocations,
          chequeAllocations,
          creditAllocations,
          creditReceivedAllocations,
          bounceReceivedAllocations,
          billCancelledAllocations,
          editDenominations,
          denominationSource,
          activeTab
        };
        const result = await saveBifurcationDraft(collectionId, draftData);
        if (result.success) {
          setLastAutoSave(new Date());
          console.log('[ServerDraft] Auto-saved to server at', new Date().toLocaleTimeString());
          // Also save to localStorage as fallback
          try {
            localStorage.setItem(`bifurcation-draft-${collectionId}`, JSON.stringify({ ...draftData, savedAt: new Date().toISOString() }));
          } catch (e) { /* localStorage full or unavailable */ }
        } else {
          // Server save failed — save to localStorage as fallback
          console.warn('[ServerDraft] Server save failed, falling back to localStorage');
          try {
            localStorage.setItem(`bifurcation-draft-${collectionId}`, JSON.stringify({ ...draftData, savedAt: new Date().toISOString() }));
            setLastAutoSave(new Date());
          } catch (e) { /* localStorage full or unavailable */ }
        }
      } else {
        // Everything deleted → remove draft from server so it doesn't restore stale data
        try {
          await deleteBifurcationDraft(collectionId);
          localStorage.removeItem(`bifurcation-draft-${collectionId}`);
          setLastAutoSave(null);
          console.log('[ServerDraft] All entries removed — draft deleted from server');
        } catch (e) {
          // non-fatal
        }
      }
    }, 2000);
    
    return () => {
      if (draftSaveTimerRef.current) clearTimeout(draftSaveTimerRef.current);
    };
  }, [cashAllocations, chequeAllocations, creditAllocations, creditReceivedAllocations, bounceReceivedAllocations, billCancelledAllocations, editDenominations, denominationSource, collection?.segregationStatus, collectionId, activeTab]);

  // Warn user before leaving page with unsaved allocations
  useEffect(() => {
    const hasUnsavedWork = cashAllocations.length > 0 || 
      chequeAllocations.length > 0 || 
      creditAllocations.length > 0 ||
      creditReceivedAllocations.length > 0 ||
      bounceReceivedAllocations.length > 0 ||
      billCancelledAllocations.length > 0;
    
    if (!hasUnsavedWork || collection?.segregationStatus === 'Fully Segregated') return;
    
    const handleBeforeUnload = (e) => {
      e.preventDefault();
      e.returnValue = 'You have unsaved changes. Are you sure you want to leave?';
    };
    window.addEventListener('beforeunload', handleBeforeUnload);
    return () => window.removeEventListener('beforeunload', handleBeforeUnload);
  }, [cashAllocations, chequeAllocations, creditAllocations, creditReceivedAllocations, bounceReceivedAllocations, billCancelledAllocations, collection?.segregationStatus]);

  // Function to clear server draft after successful save
  const clearDraftFromStorage = async () => {
    try {
      await deleteBifurcationDraft(collectionId);
    } catch (e) {
      console.error('[ServerDraft] Failed to delete draft:', e);
    }
    try {
      localStorage.removeItem(`bifurcation-draft-${collectionId}`);
    } catch (e) { /* non-fatal */ }
    setLastAutoSave(null);
    console.log('[ServerDraft] Draft deleted after successful save');
  };

  // Start adding new entry based on current tab
  const startAddingNewEntry = () => {
    setIsAddingNew(true);
    // Reset forms based on active tab
    if (activeTab === 'cheque') {
      setChequeForm({
        shopId: '', shopName: '', shopType: '', shopPhone: '',
        billType: 'Picklist', counterSaleOrderId: '',
        chequeNumber: '', chequeDate: '', bankName: '',
        amount: '', status: 'Pending', remarks: ''
      });
    } else if (activeTab === 'credit') {
      setCreditForm({
        shopId: '', shopName: '', shopType: '', shopPhone: '',
        billType: 'Picklist', counterSaleOrderId: '',
        creditAmount: '', receivedAmount: '', invoiceNumber: '',
        creditDate: new Date().toISOString().split('T')[0],
        driverName: '', mgr: '', remarks: ''
      });
    } else if (activeTab === 'creditReceived') {
      setCreditReceivedForm({
        shopId: '', shopName: '', paymentType: 'cash',
        cashAmount: '', chequeAmount: '', chequeNumber: '',
        chequeDate: '', bankName: '', remarks: '',
        driverName: '', mgr: '', invoiceNumber: '', creditDate: ''
      });
      // Always default to Invoice search mode when opening add form
      setUseCounterSaleBillSearch(false);
      setInvoiceSearch('');
      setSelectedInvoice(null);
      setInvoiceSearchResults([]);
      setCounterSaleBillSearch('');
      setSelectedCounterSaleBill(null);
    } else if (activeTab === 'bounceReceived') {
      setBounceReceivedForm({
        bouncedChequeId: '',
        bouncedChequeNumber: '',
        bouncedChequeAmount: 0,
        outstandingAmount: 0,
        customerName: '',
        bankName: '',
        recoveryMethod: 'Cash',
        cashAmount: '',
        chequeAmount: '',
        chequeNumber: '',
        chequeDate: '',
        recoveryBankName: '',
        remarks: ''
      });
      setBouncedChequeSearch('');
      setBouncedChequeResults([]);
      setSelectedBouncedCheque(null);
    } else if (activeTab === 'billCancelled') {
      setBillCancelledForm({
        counterSaleOrderId: '', orderNumber: '', customerName: '',
        customerPhone: '', originalAmount: 0, cancelledAmount: '', remarks: ''
      });
      setCounterSaleBillSearch('');
      setSelectedCounterSaleBill(null);
    }
  };

  // Cancel adding new entry
  const cancelAddingNewEntry = () => {
    setIsAddingNew(false);
    setShopSearchTerm('');
    setShowShopDropdown(false);
    setCounterSaleBillSearch('');
    setShowCounterSaleBillDropdown(false);
    setSelectedCounterSaleBill(null);
    setUseCounterSaleBillSearch(false);
  };

  // Handle Enter key in inline form - submit the entry
  const handleInlineFormKeyDown = (e, submitHandler) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      submitHandler();
    } else if (e.key === 'Escape') {
      e.preventDefault();
      cancelAddingNewEntry();
    }
  };

  // Handle shop dropdown keyboard navigation
  const handleShopSearchKeyDown = (e, formType) => {
    if (showShopDropdown && filteredShops.length > 0) {
      if (e.key === 'ArrowDown') {
        e.preventDefault();
        setSelectedShopIndex(prev => Math.min(prev + 1, filteredShops.length - 1));
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        setSelectedShopIndex(prev => Math.max(prev - 1, 0));
      } else if (e.key === 'Enter') {
        e.preventDefault();
        if (filteredShops[selectedShopIndex]) {
          handleSelectShop(filteredShops[selectedShopIndex], formType);
        }
      } else if (e.key === 'Escape') {
        e.preventDefault();
        setShowShopDropdown(false);
      }
    } else if (e.key === 'Enter' && !e.shiftKey) {
      // Dropdown not open — submit the form directly
      e.preventDefault();
      if (formType === 'cheque') handleAddCheque();
      else if (formType === 'credit') handleAddCredit();
    } else if (e.key === 'Escape') {
      e.preventDefault();
      cancelAddingNewEntry();
    }
  };

  // Memoized shop filtering - only recalculates when shops or search term changes
  const memoizedFilteredShops = useMemo(() => {
    if (!shopSearchTerm.trim()) return [];
    return shops.filter(shop => 
      shop.name.toLowerCase().includes(shopSearchTerm.toLowerCase()) ||
      shop.phone?.toLowerCase().includes(shopSearchTerm.toLowerCase()) ||
      shop.shopName?.toLowerCase().includes(shopSearchTerm.toLowerCase())
    );
  }, [shopSearchTerm, shops]);

  useEffect(() => {
    // Update filtered shops and dropdown visibility
    setFilteredShops(memoizedFilteredShops);
    setShowShopDropdown(memoizedFilteredShops.length > 0 && shopSearchTerm.trim().length > 0);
  }, [memoizedFilteredShops, shopSearchTerm]);

  const fetchCollectionDetails = async () => {
    try {
      setLoading(true);
      const response = await getCashCollectionById(collectionId);
      console.log('Collection response:', response);
      
      if (response.success) {
        const collectionData = response.data;
        console.log('Bill Cancel Items:', collectionData.billCancelItems);
        console.log('Total Bill Cancel Amount:', collectionData.totalBillCancelAmount);
        setCollection(collectionData);
        await fetchSettlementDriverStats(collectionData);
        
        // Fetch driver credit limit info for non-premium store enforcement
        const drvId = collectionData.driverId?._id || collectionData.driverId;
        if (drvId) {
          getDriverAvailableCredit(drvId).then(info => {
            console.log('[CreditLimit] Driver credit info:', info);
            setDriverCreditInfo(info);
          }).catch(err => console.error('[CreditLimit] Error:', err));
        }
        
        // Load existing allocations if they exist
        if (collectionData.cashAllocations) {
          setCashAllocations(collectionData.cashAllocations.map((item, idx) => ({ ...item, id: Date.now() + idx })));
        }
        if (collectionData.chequeAllocations) {
          setChequeAllocations(collectionData.chequeAllocations.map((item, idx) => ({ ...item, id: Date.now() + idx })));
        }
        if (collectionData.creditAllocations) {
          setCreditAllocations(collectionData.creditAllocations.map((item, idx) => ({ ...item, id: Date.now() + idx })));
        }
        if (collectionData.previousCredits) {
          setPreviousCredits(collectionData.previousCredits.map((item, idx) => ({ ...item, id: Date.now() + idx })));
        }
        if (collectionData.creditReceivedAllocations) {
          console.log('[Load] Credit Received Allocations:', collectionData.creditReceivedAllocations);
          setCreditReceivedAllocations(collectionData.creditReceivedAllocations.map((item, idx) => ({ ...item, id: Date.now() + idx })));
        } else {
          console.log('[Load] No Credit Received Allocations found');
        }
        if (collectionData.bounceReceivedAllocations) {
          console.log('[Load] Bounce Received Allocations:', collectionData.bounceReceivedAllocations);
          setBounceReceivedAllocations(collectionData.bounceReceivedAllocations.map((item, idx) => ({ ...item, id: Date.now() + idx })));
        } else {
          console.log('[Load] No Bounce Received Allocations found');
        }
        
        // ============================================
        // RESTORE FROM SERVER DRAFT (after API data is loaded)
        // Falls back to localStorage if server draft not found
        // ============================================
        if (collectionData.segregationStatus !== 'Fully Segregated') {
          let draftData = null;
          let draftSource = null;
          
          // Try server draft first
          try {
            const draftResponse = await getBifurcationDraft(collectionId);
            if (draftResponse.success && draftResponse.draft) {
              draftData = draftResponse.draft;
              draftSource = 'server';
            }
          } catch (draftError) {
            console.error('[ServerDraft] Error fetching server draft:', draftError);
          }
          
          // Fallback: try localStorage if no server draft found
          if (!draftData) {
            try {
              const localDraft = localStorage.getItem(`bifurcation-draft-${collectionId}`);
              if (localDraft) {
                draftData = JSON.parse(localDraft);
                draftSource = 'localStorage';
                console.log('[ServerDraft] No server draft, using localStorage fallback');
              }
            } catch (e) {
              console.error('[ServerDraft] Error reading localStorage draft:', e);
            }
          }
          
          if (draftData) {
            const savedAt = new Date(draftData.savedAt);
            const ageInMinutes = (Date.now() - savedAt.getTime()) / (1000 * 60);
            
            const hasAllocations = 
              (draftData.cashAllocations?.length > 0) ||
              (draftData.chequeAllocations?.length > 0) ||
              (draftData.creditAllocations?.length > 0) ||
              (draftData.creditReceivedAllocations?.length > 0) ||
              (draftData.bounceReceivedAllocations?.length > 0) ||
              (draftData.billCancelledAllocations?.length > 0);
            
            // Only restore drafts less than 24 hours old
            if (hasAllocations && ageInMinutes < 1440) {
              console.log(`[ServerDraft] Restoring draft from ${draftSource} - saved`, savedAt.toLocaleString());
              if (draftData.cashAllocations?.length > 0) setCashAllocations(draftData.cashAllocations);
              if (draftData.chequeAllocations?.length > 0) setChequeAllocations(draftData.chequeAllocations);
              if (draftData.creditAllocations?.length > 0) setCreditAllocations(draftData.creditAllocations);
              if (draftData.creditReceivedAllocations?.length > 0) setCreditReceivedAllocations(draftData.creditReceivedAllocations);
              if (draftData.bounceReceivedAllocations?.length > 0) setBounceReceivedAllocations(draftData.bounceReceivedAllocations);
              if (draftData.billCancelledAllocations?.length > 0) setBillCancelledAllocations(draftData.billCancelledAllocations);
              if (draftData.editDenominations) setEditDenominations(draftData.editDenominations);
              if (draftData.denominationSource) setDenominationSource(draftData.denominationSource);
              if (draftData.activeTab) setActiveTab(draftData.activeTab);
              
              setLastAutoSave(savedAt);
              
              const ageText = ageInMinutes < 60 
                ? `${Math.round(ageInMinutes)} minutes ago`
                : `${Math.round(ageInMinutes / 60)} hours ago`;
              toast.success(`✓ Recovered unsaved work from ${ageText} (${draftSource})`, { autoClose: 4000 });
              console.log(`[ServerDraft] Draft restored successfully from ${draftSource}`);
            }
          }
        }
        
        // Mark initial load complete — auto-save useEffect can now safely run
        initialLoadCompleteRef.current = true;
      }
    } catch (error) {
      console.error('Error fetching collection:', error);
      toast.error('Failed to load collection details');
    } finally {
      setLoading(false);
    }
  };

  const fetchShops = async () => {
    try {
      const [retailersResponse, wholesalersResponse] = await Promise.all([
        getAllRetailers({ limit: 1000 }),
        getAllWholesalers({ limit: 1000 })
      ]);
      
      console.log('Retailers response:', retailersResponse);
      console.log('Wholesalers response:', wholesalersResponse);
      
      // Handle retailers - response is directly an array
      const retailers = (Array.isArray(retailersResponse) ? retailersResponse : []).map(r => ({
        ...r,
        type: 'Retailer',
        displayName: `${r.shopName || r.name} (${r.phone}) - Retailer`
      }));
      
      // Handle wholesalers - response has nested data structure
      let wholesalersData = [];
      if (wholesalersResponse) {
        if (Array.isArray(wholesalersResponse.data)) {
          wholesalersData = wholesalersResponse.data;
        } else if (wholesalersResponse.data && Array.isArray(wholesalersResponse.data.data)) {
          wholesalersData = wholesalersResponse.data.data;
        } else if (Array.isArray(wholesalersResponse)) {
          wholesalersData = wholesalersResponse;
        }
      }
      
      const wholesalers = wholesalersData.map(w => ({
        ...w,
        type: 'Wholesaler',
        displayName: `${w.name} (${w.phone}) - Wholesaler`
      }));
      
      console.log('Processed retailers:', retailers.length);
      console.log('Processed wholesalers:', wholesalers.length);
      
      setShops([...retailers, ...wholesalers]);
    } catch (error) {
      console.error('Error fetching shops:', error);
      toast.error('Failed to load shops');
    }
  };

  // Helper function to get shop payment history
  const getShopPaymentHistory = (shopId, shopName) => {
    const cashHistory = cashAllocations.filter(c => c.shopId === shopId || c.shopName === shopName);
    const chequeHistory = chequeAllocations.filter(c => c.shopId === shopId || c.shopName === shopName);
    const creditHistory = creditAllocations.filter(c => c.shopId === shopId || c.shopName === shopName);
    
    const totalCash = cashHistory.reduce((sum, c) => sum + parseFloat(c.amount || 0), 0);
    const totalCheque = chequeHistory.reduce((sum, c) => sum + parseFloat(c.amount || 0), 0);
    const totalCredit = creditHistory.reduce((sum, c) => sum + parseFloat(c.creditAmount || 0), 0);
    const totalReceived = creditHistory.reduce((sum, c) => sum + parseFloat(c.receivedAmount || 0), 0);
    
    return {
      cashHistory,
      chequeHistory,
      creditHistory,
      totalCash,
      totalCheque,
      totalCredit,
      totalReceived,
      totalOutstanding: totalCredit - totalReceived
    };
  };

  // Helper function to detect bill reference for a shop with section auto-detection
  const detectBillReference = (shopId, shopName) => {
    if (!collection) return null;

    // Priority 1: Check Counter Sales Collection (most specific)
    if (collection.counterSalesCollection?.orders && collection.counterSalesCollection.orders.length > 0) {
      // Try to find specific order for this shop
      const shopOrder = collection.counterSalesCollection.orders.find(
        order => order.customerName === shopName || 
                (order.customerPhone && order.customerPhone === shopId)
      );
      
      if (shopOrder) {
        return {
          type: 'Counter',
          section: 'counterSales',
          billNumber: shopOrder.orderNumber || 'Counter-' + collection._id?.substring(0, 8),
          dispatchId: collection.dispatchId?._id || collection.dispatchId
        };
      }
    }

    // Priority 2: Check Manual Products Collection
    if (collection.manualProductsCollection && collection.manualProductsCollection.expectedAmount > 0) {
      const manualBillNumber = collection.manualProductsCollection.billNumber || 'Manual-' + collection._id?.substring(0, 8);
      return {
        type: 'Manual',
        section: 'manualProducts',
        billNumber: manualBillNumber,
        dispatchId: collection.dispatchId?._id || collection.dispatchId
      };
    }

    // Priority 3: Check Picklist Collection (default for regular route customers)
    if (collection.picklistCollection && collection.picklistCollection.expectedAmount > 0) {
      const pickListNumber = collection.picklistCollection.pickListNumber || 
                            collection.pickListId?.pickListNumber || 
                            'N/A';
      return {
        type: 'Picklist',
        section: 'picklist',
        billNumber: pickListNumber,
        dispatchId: collection.dispatchId?._id || collection.dispatchId
      };
    }

    // Fallback: If only counter sales exist without specific match
    if (collection.counterSalesCollection?.orders && collection.counterSalesCollection.orders.length > 0) {
      return {
        type: 'Counter',
        section: 'counterSales',
        billNumber: 'Counter-' + collection._id?.substring(0, 8),
        dispatchId: collection.dispatchId?._id || collection.dispatchId
      };
    }

    // No specific bill type detected
    return null;
  };

  // Get section totals from collection
  // Memoized section totals calculation - only recalculates when collection changes
  const getSectionTotals = useMemo(() => {
    if (!collection) return { picklist: {}, manualProducts: {}, counterSales: {} };
    
    const sections = {
      picklist: {
        expectedCash: 0,
        expectedCheque: 0,
        expectedCredit: 0,
        collectedCash: 0,
        collectedCheque: 0,
        collectedCredit: 0
      },
      manualProducts: {
        expectedCash: 0,
        expectedCheque: 0,
        expectedCredit: 0,
        collectedCash: 0,
        collectedCheque: 0,
        collectedCredit: 0
      },
      counterSales: {
        expectedCash: 0,
        expectedCheque: 0,
        expectedCredit: 0,
        collectedCash: 0,
        collectedCheque: 0,
        collectedCredit: 0
      }
    };

    // Picklist section
    if (collection.picklistCollection) {
      sections.picklist.collectedCash = collection.picklistCollection.cashCollection?.totalCash || 0;
      sections.picklist.collectedCheque = collection.picklistCollection.chequeAmount || 0;
      sections.picklist.collectedCredit = collection.picklistCollection.creditAmount || 0;
      sections.picklist.expectedCash = collection.picklistCollection.cashCollection?.totalCash || 0;
      sections.picklist.expectedCheque = collection.picklistCollection.chequeAmount || 0;
      sections.picklist.expectedCredit = collection.picklistCollection.creditAmount || 0;
    }

    // Manual Products section
    if (collection.manualProductsCollection) {
      sections.manualProducts.collectedCash = collection.manualProductsCollection.cashCollection?.totalCash || 0;
      sections.manualProducts.collectedCheque = collection.manualProductsCollection.chequeAmount || 0;
      sections.manualProducts.collectedCredit = collection.manualProductsCollection.creditAmount || 0;
      sections.manualProducts.expectedCash = collection.manualProductsCollection.cashCollection?.totalCash || 0;
      sections.manualProducts.expectedCheque = collection.manualProductsCollection.chequeAmount || 0;
      sections.manualProducts.expectedCredit = collection.manualProductsCollection.creditAmount || 0;
    }

    // Counter Sales section
    if (collection.counterSalesCollection) {
      sections.counterSales.collectedCash = collection.counterSalesCollection.totalCashCollected || 0;
      sections.counterSales.collectedCheque = collection.counterSalesCollection.totalChequeCollected || 0;
      sections.counterSales.collectedCredit = collection.counterSalesCollection.totalCreditGiven || 0;
      sections.counterSales.expectedCash = collection.counterSalesCollection.totalCashCollected || 0;
      sections.counterSales.expectedCheque = collection.counterSalesCollection.totalChequeCollected || 0;
      sections.counterSales.expectedCredit = collection.counterSalesCollection.totalCreditGiven || 0;
    }

    return sections;
  }, [collection]);

  // Memoized section allocations - only recalculates when allocations change
  const getSectionAllocations = useMemo(() => {
    const allocated = {
      picklist: { cash: 0, cheque: 0, credit: 0 },
      manualProducts: { cash: 0, cheque: 0, credit: 0 },
      counterSales: { cash: 0, cheque: 0, credit: 0 }
    };

    // Sum cash allocations by section
    cashAllocations.forEach(alloc => {
      const section = alloc.billReference?.section || 'picklist';
      allocated[section].cash += parseFloat(alloc.amount) || 0;
    });

    // Sum cheque allocations by section
    chequeAllocations.forEach(alloc => {
      const section = alloc.billReference?.section || 'picklist';
      allocated[section].cheque += parseFloat(alloc.amount) || 0;
    });

    // Sum credit allocations by section
    creditAllocations.forEach(alloc => {
      const section = alloc.billReference?.section || 'picklist';
      allocated[section].credit += parseFloat(alloc.creditAmount) || 0;
    });

    return allocated;
  }, [cashAllocations, chequeAllocations, creditAllocations]);

  // Memoized remaining amounts - only recalculates when totals or allocations change
  const getSectionRemaining = useMemo(() => {
    const totals = getSectionTotals;
    const allocated = getSectionAllocations;
    
    const remaining = {
      picklist: {
        cash: (totals.picklist?.expectedCash || 0) - (allocated.picklist?.cash || 0),
        cheque: (totals.picklist?.expectedCheque || 0) - (allocated.picklist?.cheque || 0),
        credit: (totals.picklist?.expectedCredit || 0) - (allocated.picklist?.credit || 0)
      },
      manualProducts: {
        cash: (totals.manualProducts?.expectedCash || 0) - (allocated.manualProducts?.cash || 0),
        cheque: (totals.manualProducts?.expectedCheque || 0) - (allocated.manualProducts?.cheque || 0),
        credit: (totals.manualProducts?.expectedCredit || 0) - (allocated.manualProducts?.credit || 0)
      },
      counterSales: {
        cash: (totals.counterSales?.expectedCash || 0) - (allocated.counterSales?.cash || 0),
        cheque: (totals.counterSales?.expectedCheque || 0) - (allocated.counterSales?.cheque || 0),
        credit: (totals.counterSales?.expectedCredit || 0) - (allocated.counterSales?.credit || 0)
      }
    };

    return remaining;
  }, [getSectionTotals, getSectionAllocations]);

  // Helper function to select shop from dropdown
  const handleSelectShop = (shop, formType) => {
    // Determine customer type based on billType
    let customerType = shop.type; // Default from shop data
    
    // Auto-determine type based on billType if shop is new/untyped
    if (formType === 'cash' && cashForm.billType) {
      customerType = cashForm.billType === 'Picklist' ? 'Retailer' : 'Wholesaler';
    } else if (formType === 'cheque' && chequeForm.billType) {
      customerType = chequeForm.billType === 'Picklist' ? 'Retailer' : 'Wholesaler';
    } else if (formType === 'credit' && creditForm.billType) {
      customerType = creditForm.billType === 'Picklist' ? 'Retailer' : 'Wholesaler';
    }
    
    const shopData = {
      shopId: shop._id,
      shopName: shop.shopName || shop.name,
      shopType: customerType,
      shopPhone: shop.phone,
      isPremium: shop.isPremium || false
    };
    
    if (formType === 'cash') {
      setCashForm({ ...cashForm, ...shopData });
    } else if (formType === 'cheque') {
      setChequeForm({ ...chequeForm, ...shopData });
    } else if (formType === 'credit') {
      setCreditForm({ ...creditForm, ...shopData });
    } else if (formType === 'previousCredit') {
      setPreviousCreditForm({ ...previousCreditForm, ...shopData });
    } else if (formType === 'creditReceived') {
      setCreditReceivedForm({ ...creditReceivedForm, ...shopData });
    } else if (formType === 'bounceReceived') {
      setBounceReceivedForm({ ...bounceReceivedForm, ...shopData });
    }
    
    setShopSearchTerm('');
    setShowShopDropdown(false);
  };

  // Handle counter sale order selection - auto-fill customer info
  const handleSelectCounterSaleOrder = (order, formType) => {
    // Determine customer type based on billType
    let customerType = 'Counter Customer'; // Default for counter sale
    
    if (formType === 'cash' && cashForm.billType) {
      customerType = cashForm.billType === 'Picklist' ? 'Retailer' : 'Wholesaler';
    } else if (formType === 'cheque' && chequeForm.billType) {
      customerType = chequeForm.billType === 'Picklist' ? 'Retailer' : 'Wholesaler';
    } else if (formType === 'credit' && creditForm.billType) {
      customerType = creditForm.billType === 'Picklist' ? 'Retailer' : 'Wholesaler';
    }
    
    const customerData = {
      shopId: order.customerId || order.customerPhone || '',
      shopName: order.customerName || '',
      shopType: customerType,
      shopPhone: order.customerPhone || '',
      counterSaleOrderId: order._id || order.orderId || ''
    };
    
    if (formType === 'cash') {
      setCashForm({ ...cashForm, ...customerData });
    } else if (formType === 'cheque') {
      setChequeForm({ ...chequeForm, ...customerData });
    } else if (formType === 'credit') {
      setCreditForm({ ...creditForm, ...customerData });
    }
  };

  // Calculate totals
  const getTotalAllocatedCash = () => {
    // Cash from regular cash allocations
    const regularCash = cashAllocations.reduce((sum, item) => sum + parseFloat(item.amount || 0), 0);
    
    // Cash from credit received allocations
    const creditReceivedCash = creditReceivedAllocations.reduce((sum, item) => sum + parseFloat(item.cashAmount || 0), 0);
    
    // Cash from bounce received allocations
    const bounceReceivedCash = bounceReceivedAllocations.reduce((sum, item) => sum + parseFloat(item.cashAmount || 0), 0);
    
    return regularCash + creditReceivedCash + bounceReceivedCash;
  };

  const getTotalAllocatedCheque = () => {
    // Cheques from regular cheque allocations
    const regularCheques = chequeAllocations.reduce((sum, item) => sum + parseFloat(item.amount || 0), 0);
    
    // Cheques from credit received allocations
    const creditReceivedCheques = creditReceivedAllocations.reduce((sum, item) => sum + parseFloat(item.chequeAmount || 0), 0);
    
    // Cheques from bounce received allocations
    const bounceReceivedCheques = bounceReceivedAllocations.reduce((sum, item) => sum + parseFloat(item.chequeAmount || 0), 0);
    
    return regularCheques + creditReceivedCheques + bounceReceivedCheques;
  };

  const getTotalAllocatedCredit = () => {
    return creditAllocations.reduce((sum, item) => sum + parseFloat(item.creditAmount || 0), 0);
  };

  const getRemainingCash = () => {
    return (collection?.grandTotals?.totalCashCollected || collection?.totalCashCollected || 0) - getTotalAllocatedCash();
  };

  const getRemainingCheque = () => {
    return (collection?.grandTotals?.totalChequeCollected || collection?.totalChequeReceived || 0) - getTotalAllocatedCheque();
  };

  const getRemainingCredit = () => {
    return (collection?.grandTotals?.totalCreditGiven || collection?.totalCreditGiven || 0) - getTotalAllocatedCredit();
  };

  const getPicklistBillCancelAmount = () => {
    const counterSaleSignatures = new Set([
      ...((collection?.counterSalesCollection?.billCancelItems || []) || []),
      ...((collection?.billCancelledAllocations || []) || [])
    ].map((item) => {
      const amount = Number(item?.total ?? item?.cancelledAmount ?? ((item?.quantity || 0) * (item?.price || 0))) || 0;
      const quantity = Number(item?.quantity || 0) || 0;
      const name = String(item?.productName || item?.name || item?.orderNumber || item?.billNumber || '').trim().toLowerCase();
      return `${name}|${quantity}|${amount.toFixed(2)}`;
    }));

    const isRodgodBillCancel = (item) => {
      const text = String(
        item?.productName ||
        item?.name ||
        item?.productCode ||
        item?.code ||
        item?.orderNumber ||
        item?.billNumber ||
        ''
      ).trim().toLowerCase();

      return /crate\s*epc|crate\b|rgb\s*bottle|crate\s*bottle|rgb\b/.test(text);
    };

    const isCounterSaleSignature = (item) => {
      const amount = Number(item?.total ?? item?.cancelledAmount ?? ((item?.quantity || 0) * (item?.price || 0))) || 0;
      const quantity = Number(item?.quantity || 0) || 0;
      const name = String(item?.productName || item?.name || item?.orderNumber || item?.billNumber || '').trim().toLowerCase();
      return counterSaleSignatures.has(`${name}|${quantity}|${amount.toFixed(2)}`);
    };

    // Filter out items that belong to counter sales orders or are explicitly marked as counter-sale sourced.
    const picklistItemsTotal = (collection?.picklistCollection?.billCancelItems || [])
      // Every item submitted in the Picklist Bill Cancel list is part of
      // Bill Cancel, including positive/negative crate and RGB adjustments.
      .filter(item => !isCounterSalesBillCancel(item) && !isCounterSaleSignature(item))
      .reduce(
        (sum, item) => sum + (item.total || ((item.quantity || 0) * (item.price || 0))),
        0
      );
    if (picklistItemsTotal !== 0) return picklistItemsTotal;

    // Legacy fallback for old records where items were kept only at root.
    // Also filter out counter sales items
    const legacyTopLevelTotal = (collection?.billCancelItems || [])
      .filter(item => !isCounterSalesBillCancel(item) && !isCounterSaleSignature(item))
      .reduce(
        (sum, item) => sum + (item.total || ((item.quantity || 0) * (item.price || 0))),
        0
      );
    return legacyTopLevelTotal;
  };

  const getPicklistRodgodAmount = () => {
    // Picklist bill-cancel rows are now accounted for directly as Bill Cancel
    // so they must not be counted a second time as RODGOD.
    return 0;

    const counterSaleSignatures = new Set([
      ...((collection?.counterSalesCollection?.billCancelItems || []) || []),
      ...((collection?.billCancelledAllocations || []) || [])
    ].map((item) => {
      const amount = Number(item?.total ?? item?.cancelledAmount ?? ((item?.quantity || 0) * (item?.price || 0))) || 0;
      const quantity = Number(item?.quantity || 0) || 0;
      const name = String(item?.productName || item?.name || item?.orderNumber || item?.billNumber || '').trim().toLowerCase();
      return `${name}|${quantity}|${amount.toFixed(2)}`;
    }));

    const isCounterSaleSignature = (item) => {
      const amount = Number(item?.total ?? item?.cancelledAmount ?? ((item?.quantity || 0) * (item?.price || 0))) || 0;
      const quantity = Number(item?.quantity || 0) || 0;
      const name = String(item?.productName || item?.name || item?.orderNumber || item?.billNumber || '').trim().toLowerCase();
      return counterSaleSignatures.has(`${name}|${quantity}|${amount.toFixed(2)}`);
    };

    const isRodgodBillCancel = (item) => {
      const text = String(
        item?.productName ||
        item?.name ||
        item?.productCode ||
        item?.code ||
        item?.orderNumber ||
        item?.billNumber ||
        ''
      ).trim().toLowerCase();

      const amount = Number(item?.total ?? ((item?.quantity || 0) * (item?.price || 0))) || 0;
      return amount >= 0 && /crate\s*epc|crate\b|rgb\s*bottle|crate\s*bottle|rgb\b/.test(text);
    };

    const picklistItemsTotal = (collection?.picklistCollection?.billCancelItems || [])
      .filter(item => !isCounterSalesBillCancel(item) && !isCounterSaleSignature(item) && isRodgodBillCancel(item))
      .reduce(
        (sum, item) => sum + (item.total || ((item.quantity || 0) * (item.price || 0))),
        0
      );

    if (picklistItemsTotal !== 0) return picklistItemsTotal;

    const legacyTopLevelTotal = (collection?.billCancelItems || [])
      .filter(item => !isCounterSalesBillCancel(item) && !isCounterSaleSignature(item) && isRodgodBillCancel(item))
      .reduce(
        (sum, item) => sum + (item.total || ((item.quantity || 0) * (item.price || 0))),
        0
      );

    return legacyTopLevelTotal;
  };

  const getCounterSalesBillCancelAmount = () => {
    // Sum all bill cancel items from ALL counter sales orders
    const orders = collection?.counterSalesCollection?.orders || [];
    const fromOrders = orders.reduce((orderSum, order) => {
      const orderBillCancelTotal = (order.billCancelItems || []).reduce(
        (sum, item) => sum + (item.total || ((item.quantity || 0) * (item.price || 0))),
        0
      );
      return orderSum + orderBillCancelTotal;
    }, 0);
    
    // Check section-level counterSalesCollection.billCancelItems (driver app stores items here)
    const fromSectionLevel = (collection?.counterSalesCollection?.billCancelItems || [])
      .reduce(
        (sum, item) => sum + (item.total || ((item.quantity || 0) * (item.price || 0))),
        0
      );
    
    // Also check if any root-level billCancelItems have orderId (counter sales items stored at root)
    const fromRootLevel = (collection?.billCancelItems || [])
      .filter(item => item.orderId) // Only counter sales items (have orderId)
      .reduce(
        (sum, item) => sum + (item.total || ((item.quantity || 0) * (item.price || 0))),
        0
      );
    
    // Also check picklist collection's billCancelItems for counter sales items
    const fromPicklistCollection = (collection?.picklistCollection?.billCancelItems || [])
      .filter(item => item.orderId) // Only counter sales items (have orderId)
      .reduce(
        (sum, item) => sum + (item.total || ((item.quantity || 0) * (item.price || 0))),
        0
      );
    
    // Use max of fromOrders vs fromSectionLevel to avoid double-counting
    // (they represent the same data stored in different locations)
    const counterTotal = Math.max(fromOrders, fromSectionLevel);

    // FIX: The backend always syncs counterSalesCollection.billCancelItems → root billCancelItems.
    // Adding fromRootLevel on top of counterTotal DOUBLE-COUNTS (e.g. ₹4,620 + ₹4,620 = ₹9,240).
    // Only fall back to root/picklist when neither section-level nor order-level data exists.
    if (counterTotal > 0) {
      return counterTotal;
    }
    return fromRootLevel + fromPicklistCollection;
  };

  // Helper to check if a bill cancel item is from counter sales.
  const isCounterSalesBillCancel = (item) => {
    const source = String(item?.source || item?.origin || '').toUpperCase();
    const customerType = String(item?.customerType || '').toLowerCase();
    const billNumber = String(item?.billNumber || item?.orderNumber || '').toUpperCase();
    const loadNumber = String(item?.loadNumber || '').toUpperCase();

    return !!item?.orderId ||
      source.includes('COUNTER_SALE') ||
      customerType === 'counter sale' ||
      billNumber.startsWith('CS-') ||
      loadNumber === 'COUNTER SALE';
  };

  // Helper to get display label for bill cancel item
  const getBillCancelLabel = (item) => {
    if (isCounterSalesBillCancel(item)) {
      return ` (CS)`; // Counter Sales marker
    }
    return '';
  };

  const normalizeBillCancelItems = (items = []) => {
    return (items || [])
      .filter(item => item && (item.productName || item.productCode))
      .map(item => {
        const quantity = parseFloat(item.quantity) || 0;
        const storedPrice = parseFloat(item.price) || 0;
        const total = parseFloat(item.total);
        // Use effective price from total/qty when total exists (driver enters total directly)
        const effectivePrice = (Number.isFinite(total) && quantity !== 0) ? (total / quantity) : storedPrice;

        return {
          productId: item.productId || item.product?._id || undefined,
          productCode: item.productCode || item.product?.code || '',
          productName: item.productName || item.product?.name || '',
          quantity,
          price: effectivePrice,
          total: Number.isFinite(total) ? total : (quantity * storedPrice),
          orderId: item.orderId || undefined,
          orderNumber: item.orderNumber || item.billNumber || undefined,
          customerName: item.customerName || undefined
        };
      });
  };

  const getEditSourceBillCancelItems = (collectionData = collection) => {
    const dedupeItems = (items = []) => {
      const seen = new Set();
      return items.filter(item => {
        const key = `${item.productId || item.productName}-${item.orderId || item.orderNumber || ''}-${item.quantity}-${item.price}`;
        if (seen.has(key)) return false;
        seen.add(key);
        return true;
      });
    };

    const picklistItems = normalizeBillCancelItems(collectionData?.picklistCollection?.billCancelItems || []);

    const counterOrderItems = normalizeBillCancelItems(
      (collectionData?.counterSalesCollection?.orders || []).flatMap(order =>
        (order?.billCancelItems || []).map(item => ({
          ...item,
          orderNumber: item.orderNumber || order.orderNumber,
          customerName: item.customerName || order.customerName
        }))
      )
    );

    const counterSectionItems = normalizeBillCancelItems(collectionData?.counterSalesCollection?.billCancelItems || []);
    const counterItems = counterOrderItems.length > 0 ? counterOrderItems : counterSectionItems;

    const legacyItems = normalizeBillCancelItems(collectionData?.billCancelItems || []);

    const finalPicklistItems = picklistItems.length > 0
      ? picklistItems
      : (counterItems.length === 0 ? legacyItems : []);

    return {
      picklistItems: dedupeItems(finalPicklistItems),
      counterItems: dedupeItems(counterItems)
    };
  };

  // Check if all amounts are fully bifurcated (section-wise validation)
  const isFullyBifurcated = () => {
    const remaining = getSectionRemaining;
    const totals = getSectionTotals;
    
    // Only check sections that have amounts (EXCLUDING CASH - cash goes directly to Cash Management)
    const picklistHasAmount = (totals.picklist?.expectedCheque || 0) > 0 || (totals.picklist?.expectedCredit || 0) > 0;
    const picklistComplete = !picklistHasAmount || ((remaining.picklist?.cheque || 0) === 0 && (remaining.picklist?.credit || 0) === 0);
    
    const manualHasAmount = (totals.manualProducts?.expectedCheque || 0) > 0 || (totals.manualProducts?.expectedCredit || 0) > 0;
    const manualComplete = !manualHasAmount || ((remaining.manualProducts?.cheque || 0) === 0 && (remaining.manualProducts?.credit || 0) === 0);
    
    const counterHasAmount = (totals.counterSales?.expectedCheque || 0) > 0 || (totals.counterSales?.expectedCredit || 0) > 0;
    const counterComplete = !counterHasAmount || ((remaining.counterSales?.cheque || 0) === 0 && (remaining.counterSales?.credit || 0) === 0);
    
    // Credit received and bounce received (from commonCollection)
    const creditReceivedTotal = (collection?.creditReceivedCash || 0) + (collection?.creditReceivedCheque || 0);
    const bounceReceivedTotal = (collection?.bounceReceivedCash || 0) + (collection?.bounceReceivedCheque || 0);
    
    const creditReceivedComplete = creditReceivedTotal === 0 || getRemainingCreditReceived() === 0;
    const bounceReceivedComplete = bounceReceivedTotal === 0 || getRemainingBounceReceived() === 0;
    
    // All sections with amounts must be complete
    return picklistComplete && manualComplete && counterComplete && 
           creditReceivedComplete && bounceReceivedComplete;
  };

  // Get driver's available denominations (what driver brought from ALL sections)
  const getDriverDenominations = () => {
    const driverDenoms = { 2000: 0, 500: 0, 200: 0, 100: 0, 50: 0, 20: 0, 10: 0, coins: 0 };
    
    // From Picklist collection
    if (collection?.picklistCollection?.cashCollection?.denominations) {
      collection.picklistCollection.cashCollection.denominations.forEach(d => {
        if (driverDenoms.hasOwnProperty(d.noteValue)) {
          driverDenoms[d.noteValue] += d.noteCount || 0;
        }
      });
      driverDenoms.coins += collection.picklistCollection.cashCollection.coins || 0;
    }
    
    // From Manual Products collection
    if (collection?.manualProductsCollection?.cashCollection?.denominations) {
      collection.manualProductsCollection.cashCollection.denominations.forEach(d => {
        if (driverDenoms.hasOwnProperty(d.noteValue)) {
          driverDenoms[d.noteValue] += d.noteCount || 0;
        }
      });
      driverDenoms.coins += collection.manualProductsCollection.cashCollection.coins || 0;
    }
    
    // From Counter Sales collection
    if (collection?.counterSalesCollection?.orders) {
      collection.counterSalesCollection.orders.forEach(order => {
        if (order.cashCollection?.denominations) {
          order.cashCollection.denominations.forEach(d => {
            if (driverDenoms.hasOwnProperty(d.noteValue)) {
              driverDenoms[d.noteValue] += d.noteCount || 0;
            }
          });
          driverDenoms.coins += order.cashCollection.coins || 0;
        }
      });
    }
    
    // ========== ADD COMBINED CASH DENOMINATIONS (Credit + Bounce Received) ==========
    // New approach: Single combined denominations for Credit Cash + Bounce Cash
    if (collection?.commonCollection?.combinedCashDenominations?.length > 0) {
      collection.commonCollection.combinedCashDenominations.forEach(d => {
        if (driverDenoms.hasOwnProperty(d.noteValue)) {
          driverDenoms[d.noteValue] += d.noteCount || 0;
        }
      });
      driverDenoms.coins += collection.commonCollection.combinedCashCoins || 0;
    } else {
      // Fallback to legacy separate denominations for old data
      if (collection?.commonCollection?.creditReceivedCashDenominations) {
        collection.commonCollection.creditReceivedCashDenominations.forEach(d => {
          if (driverDenoms.hasOwnProperty(d.noteValue)) {
            driverDenoms[d.noteValue] += d.noteCount || 0;
          }
        });
        driverDenoms.coins += collection.commonCollection.creditReceivedCashCoins || 0;
      }
      
      if (collection?.commonCollection?.bounceReceivedCashDenominations) {
        collection.commonCollection.bounceReceivedCashDenominations.forEach(d => {
          if (driverDenoms.hasOwnProperty(d.noteValue)) {
            driverDenoms[d.noteValue] += d.noteCount || 0;
          }
        });
        driverDenoms.coins += collection.commonCollection.bounceReceivedCashCoins || 0;
      }
    }
    
    // Fallback to legacy denominations if V2 collections not available
    if (!collection?.picklistCollection && !collection?.manualProductsCollection && !collection?.counterSalesCollection) {
      if (collection?.denominations) {
        collection.denominations.forEach(d => {
          driverDenoms[d.noteValue] = d.noteCount || 0;
        });
      }
    }
    
    return driverDenoms;
  };

  const getCommonCashTotals = () => {
    const common = collection?.commonCollection || {};
    const hasCombined = Array.isArray(common.combinedCashDenominations) && common.combinedCashDenominations.length > 0;

    const combinedDenoms = hasCombined ? common.combinedCashDenominations : [];
    const combinedCoins = hasCombined ? (common.combinedCashCoins || 0) : 0;

    const legacyCreditDenoms = !hasCombined && Array.isArray(common.creditReceivedCashDenominations)
      ? common.creditReceivedCashDenominations
      : [];
    const legacyBounceDenoms = !hasCombined && Array.isArray(common.bounceReceivedCashDenominations)
      ? common.bounceReceivedCashDenominations
      : [];
    const legacyCreditCoins = !hasCombined ? (common.creditReceivedCashCoins || 0) : 0;
    const legacyBounceCoins = !hasCombined ? (common.bounceReceivedCashCoins || 0) : 0;

    const denomRows = hasCombined ? combinedDenoms : [...legacyCreditDenoms, ...legacyBounceDenoms];
    const denomTotal = denomRows.reduce((sum, d) => sum + ((d.noteValue || 0) * (d.noteCount || 0)), 0) +
      (hasCombined ? combinedCoins : (legacyCreditCoins + legacyBounceCoins));

    const creditCash = common.creditReceivedCash ?? collection?.creditReceivedCash ?? 0;
    const bounceCash = common.bounceReceivedCash ?? collection?.bounceReceivedCash ?? 0;
    const counterCash = common.counterSalesCash ?? collection?.counterSalesCash ?? 0;
    const sourceTotal = creditCash + bounceCash + counterCash;

    const hasDenoms = hasCombined || legacyCreditDenoms.length > 0 || legacyBounceDenoms.length > 0 ||
      combinedCoins !== 0 || legacyCreditCoins !== 0 || legacyBounceCoins !== 0;

    return {
      denomTotal,
      sourceTotal,
      diff: denomTotal - sourceTotal,
      creditCash,
      bounceCash,
      counterCash,
      hasDenoms
    };
  };

  // Get total used denominations across all cash allocations (including credit received and bounce received cash)
  const getTotalUsedDenominations = () => {
    const used = { 2000: 0, 500: 0, 200: 0, 100: 0, 50: 0, 20: 0, 10: 0, coins: 0 };
    
    // From cash allocations
    cashAllocations.forEach(alloc => {
      if (alloc.denominations && Array.isArray(alloc.denominations)) {
        alloc.denominations.forEach(d => {
          if (used.hasOwnProperty(d.noteValue)) {
            used[d.noteValue] += d.noteCount || 0;
          }
        });
      }
      used.coins += alloc.coins || 0;
    });
    
    // From credit received allocations (cash portion)
    creditReceivedAllocations.forEach(alloc => {
      if (alloc.denominations && Array.isArray(alloc.denominations)) {
        alloc.denominations.forEach(d => {
          if (used.hasOwnProperty(d.noteValue)) {
            used[d.noteValue] += d.noteCount || 0;
          }
        });
      }
      used.coins += alloc.coins || 0;
    });
    
    // From bounce received allocations (cash portion)
    bounceReceivedAllocations.forEach(alloc => {
      if (alloc.denominations && Array.isArray(alloc.denominations)) {
        alloc.denominations.forEach(d => {
          if (used.hasOwnProperty(d.noteValue)) {
            used[d.noteValue] += d.noteCount || 0;
          }
        });
      }
      used.coins += alloc.coins || 0;
    });
    
    return used;
  };

  // Get remaining available denominations (driver brought - already used)
  const getRemainingDenominations = () => {
    const driverDenoms = getDriverDenominations();
    const usedDenoms = getTotalUsedDenominations();
    const remaining = {};
    
    [2000, 500, 200, 100, 50, 20, 10].forEach(note => {
      remaining[note] = (driverDenoms[note] || 0) - (usedDenoms[note] || 0);
    });
    remaining.coins = (collection?.coins || 0) - usedDenoms.coins;
    
    return remaining;
  };

  // Check if denomination entry exceeds available (only for cash tab, not credit/bounce received)
  const isDenominationExceeded = (noteValue, count, formType = 'cash') => {
    if (formType !== 'cash') return false; // No denomination tracking for credit/bounce received
    const remaining = getRemainingDenominations();
    const currentFormCount = cashForm.denominations[noteValue] || 0;
    
    // Available = remaining + what's currently in this form (since it's not saved yet)
    const available = (remaining[noteValue] || 0) + currentFormCount;
    return count > available;
  };

  // Calculate denomination total from cashForm
  const getDenominationTotal = () => {
    const denomTotal = Object.entries(cashForm.denominations).reduce((sum, [noteValue, count]) => {
      return sum + (parseInt(noteValue) * (parseInt(count) || 0));
    }, 0);
    return denomTotal + (parseFloat(cashForm.coins) || 0);
  };

  // Calculate denomination total from creditReceivedForm (just returns cash amount since no denominations)
  const getCreditReceivedDenominationTotal = () => {
    return parseFloat(creditReceivedForm.cashAmount) || 0;
  };

  // Calculate denomination total from bounceReceivedForm (just returns cash amount since no denominations)
  const getBounceReceivedDenominationTotal = () => {
    return parseFloat(bounceReceivedForm.cashAmount) || 0;
  };

  // Check if any denomination in cashForm exceeds available
  const hasDenominationExceeded = () => {
    const remaining = getRemainingDenominations();
    for (const [noteValue, count] of Object.entries(cashForm.denominations)) {
      if ((count || 0) > (remaining[noteValue] || 0) + (cashForm.denominations[noteValue] || 0)) {
        return true;
      }
    }
    if ((cashForm.coins || 0) > (remaining.coins || 0) + (cashForm.coins || 0)) {
      return true;
    }
    return false;
  };

  // Check if any denomination in creditReceivedForm exceeds available (no longer using denominations)
  const hasCreditReceivedDenominationExceeded = () => {
    return false; // No denomination tracking for credit received
  };

  // Check if any denomination in bounceReceivedForm exceeds available (no longer using denominations)
  const hasBounceReceivedDenominationExceeded = () => {
    return false; // No denomination tracking for bounce received
  };

  // Cash handlers
  const handleAddCash = () => {
    if (!cashForm.shopName || !cashForm.amount) {
      toast.error('Please fill shop name and amount');
      return;
    }

    const amount = parseFloat(cashForm.amount);
    
    // Validate amount is positive
    if (amount <= 0) {
      toast.error('Amount must be greater than 0');
      return;
    }

    // Validate denomination breakdown matches amount
    const denominationTotal = getDenominationTotal();
    if (denominationTotal !== amount) {
      toast.error(`Denomination total (₹${denominationTotal.toLocaleString()}) must match amount (₹${amount.toLocaleString()})`);
      return;
    }

    // Map billType to section
    const sectionMap = {
      'Picklist': 'picklist',
      'Manual': 'manualProducts',
      'Counter': 'counterSales'
    };
    const section = sectionMap[cashForm.billType];

    // Validate section-wise remaining
    const sectionRemainingCash = getSectionRemaining[section]?.cash || 0;
    
    if (amount > sectionRemainingCash) {
      toast.error(`Amount exceeds ${cashForm.billType} section remaining cash (₹${sectionRemainingCash.toLocaleString()})`);
      return;
    }

    // Build bill reference from selected billType
    const billReference = {
      type: cashForm.billType,
      section: section,
      billNumber: cashForm.billType === 'Picklist' ? (collection.picklistCollection?.pickListNumber || 'N/A') :
                  cashForm.billType === 'Manual' ? (collection.manualProductsCollection?.billNumber || 'Manual-' + collection._id?.substring(0, 8)) :
                  'Counter-' + collection._id?.substring(0, 8),
      dispatchId: collection.dispatchId?._id || collection.dispatchId
    };

    // Build denominations array for the allocation
    const denominationsArray = Object.entries(cashForm.denominations)
      .filter(([_, count]) => parseInt(count) > 0)
      .map(([noteValue, noteCount]) => ({
        noteValue: parseInt(noteValue),
        noteCount: parseInt(noteCount),
        totalValue: parseInt(noteValue) * parseInt(noteCount)
      }));

    setCashAllocations([...cashAllocations, { 
      ...cashForm, 
      amount, 
      id: Date.now(),
      denominations: denominationsArray,
      coins: parseFloat(cashForm.coins) || 0,
      billReference: billReference
    }]);
    setCashForm({ 
      shopId: '', 
      shopName: '', 
      shopType: '', 
      shopPhone: '',
      billType: 'Picklist',
      amount: '', 
      remarks: '',
      denominations: { 2000: 0, 500: 0, 200: 0, 100: 0, 50: 0, 20: 0, 10: 0 },
      coins: 0
    });
    setShowAddCashModal(false);
  };

  const handleDeleteCash = (id) => {
    setCashAllocations(cashAllocations.filter(item => item.id !== id));
  };

  // Cheque handlers
  const handleAddCheque = () => {
    if (!chequeForm.shopName || !chequeForm.amount || !chequeForm.chequeNumber) {
      toast.error('Please fill all required fields');
      return;
    }

    // Validate cheque number (6 digits, not all zeros)
    if (!/^\d{6}$/.test(chequeForm.chequeNumber)) {
      toast.error('Cheque number must be exactly 6 digits');
      return;
    }
    if (/^0+$/.test(chequeForm.chequeNumber)) {
      toast.error('Cheque number cannot be all zeros');
      return;
    }

    // Validate bank name is provided
    if (!chequeForm.bankName || !chequeForm.bankName.trim()) {
      toast.error('Please enter the bank name');
      return;
    }

    const amount = parseFloat(chequeForm.amount);
    
    // Validate amount is positive
    if (amount <= 0) {
      toast.error('Amount must be greater than 0');
      return;
    }

    // Auto-set shopType based on billType if shop was manually typed (not selected from dropdown)
    // Picklist = Retailer, Counter = Wholesaler
    let shopType = chequeForm.shopType;
    if (!shopType || shopType === '') {
      if (chequeForm.billType === 'Picklist') {
        shopType = 'Retailer';
      } else if (chequeForm.billType === 'Counter') {
        shopType = 'Wholesaler';
      } else {
        shopType = 'Other';
      }
    }

    // Map billType to section
    const sectionMap = {
      'Picklist': 'picklist',
      'Manual': 'manualProducts',
      'Counter': 'counterSales'
    };
    const section = sectionMap[chequeForm.billType];

    // Validate section-wise remaining
    const sectionRemainingCheque = getSectionRemaining[section]?.cheque || 0;
    
    if (amount > sectionRemainingCheque) {
      toast.error(`Amount exceeds ${chequeForm.billType} section remaining cheque (₹${sectionRemainingCheque.toLocaleString()})`);
      return;
    }

    // Build bill reference from selected billType
    const billReference = {
      type: chequeForm.billType,
      section: section,
      billNumber: chequeForm.billType === 'Picklist' ? (collection.picklistCollection?.pickListNumber || 'N/A') :
                  chequeForm.billType === 'Manual' ? (collection.manualProductsCollection?.billNumber || 'Manual-' + collection._id?.substring(0, 8)) :
                  'Counter-' + collection._id?.substring(0, 8),
      dispatchId: collection.dispatchId?._id || collection.dispatchId
    };

    setChequeAllocations([...chequeAllocations, { 
      ...chequeForm, 
      shopType, // Use the determined shopType
      amount, 
      id: Date.now(),
      billReference: billReference
    }]);
    setChequeForm({
      shopId: '',
      shopName: '',
      shopType: '',
      shopPhone: '',
      billType: 'Picklist',
      chequeNumber: '',
      chequeDate: '',
      bankName: '',
      amount: '',
      status: 'Pending',
      remarks: ''
    });
    setShowAddChequeModal(false);
    setIsAddingNew(false);
    toast.success('Cheque added! Press + or Insert to add another');
  };

  // Surgical per-row update handler
  const handleSaveEditRow = async (tab) => {
    if (!editingRowId) return;
    setIsSavingRow(true);
    try {
      await surgicalUpdateAllocation(collectionId, tab, editingRowId, editRowData);
      toast.success('Entry updated successfully');
      // Optimistically update local state
      if (tab === 'cheque') {
        setChequeAllocations(prev => prev.map(r => r._id === editingRowId ? { ...r, ...editRowData } : r));
      } else if (tab === 'credit') {
        setCreditAllocations(prev => prev.map(r => r._id === editingRowId ? { ...r, ...editRowData } : r));
      } else if (tab === 'creditReceived') {
        setCreditReceivedAllocations(prev => prev.map(r => r._id === editingRowId ? { ...r, ...editRowData } : r));
      }
      setEditingRowId(null);
      setEditRowData({});
    } catch (err) {
      toast.error(err?.response?.data?.message || err?.message || 'Failed to update entry');
    } finally {
      setIsSavingRow(false);
    }
  };

  const handleDeleteCheque = (id) => {
    setChequeAllocations(chequeAllocations.filter(item => item.id !== id));
  };

  const handleUpdateChequeStatus = (id, newStatus) => {
    setChequeAllocations(
      chequeAllocations.map(item =>
        item.id === id ? { ...item, status: newStatus } : item
      )
    );
  };

  // Credit handlers
  const handleAddCredit = () => {
    if (!creditForm.shopName || !creditForm.creditAmount) {
      toast.error('Please fill shop name and credit amount');
      return;
    }

    const creditAmount = parseFloat(creditForm.creditAmount);
    const receivedAmount = parseFloat(creditForm.receivedAmount || 0);
    
    // Validate amounts are positive
    if (creditAmount <= 0) {
      toast.error('Credit amount must be greater than 0');
      return;
    }
    
    if (receivedAmount < 0) {
      toast.error('Received amount cannot be negative');
      return;
    }
    
    if (receivedAmount > creditAmount) {
      toast.error('Received amount cannot exceed credit amount');
      return;
    }

    // Auto-set shopType based on billType if shop was manually typed (not selected from dropdown)
    // Picklist = Retailer, Counter = Wholesaler
    let shopType = creditForm.shopType;
    if (!shopType || shopType === '') {
      if (creditForm.billType === 'Picklist') {
        shopType = 'Retailer';
      } else if (creditForm.billType === 'Counter') {
        shopType = 'Wholesaler';
      } else {
        shopType = 'Other';
      }
    }

    // Map billType to section
    const sectionMap = {
      'Picklist': 'picklist',
      'Manual': 'manualProducts',
      'Counter': 'counterSales'
    };
    const section = sectionMap[creditForm.billType];

    // Validate section-wise remaining
    const sectionRemainingCredit = getSectionRemaining[section]?.credit || 0;
    
    if (creditAmount > sectionRemainingCredit) {
      toast.error(`Amount exceeds ${creditForm.billType} section remaining credit (₹${sectionRemainingCredit.toLocaleString()})`);
      return;
    }

    // ===== CREDIT LIMIT CHECK FOR NON-PREMIUM STORES =====
    const isShopPremium = creditForm.isPremium || false;
    if (!isShopPremium && driverCreditInfo && !driverCreditInfo.isUnlimited) {
      // Calculate how much non-premium credit is already allocated in current session (not yet saved)
      const currentSessionNonPremiumCredit = creditAllocations
        .filter(a => !a.isPremium)
        .reduce((sum, a) => sum + ((parseFloat(a.creditAmount) || 0) - (parseFloat(a.receivedAmount) || 0)), 0);
      
      // Also account for credit received in current session (reduces outstanding)
      const currentSessionCreditReceived = (creditReceivedAllocations || [])
        .reduce((sum, a) => sum + (parseFloat(a.amount) || 0), 0);
      
      const serverAvailable = driverCreditInfo.availableCredit || 0;
      const effectiveAvailable = serverAvailable - currentSessionNonPremiumCredit + currentSessionCreditReceived;
      const netNewCredit = creditAmount - receivedAmount;
      
      if (netNewCredit > effectiveAvailable) {
        toast.error(
          `Credit limit exceeded! Driver limit: ₹${driverCreditInfo.creditLimit.toLocaleString()}, ` +
          `Available: ₹${Math.max(0, effectiveAvailable).toLocaleString()}, ` +
          `Requested: ₹${netNewCredit.toLocaleString()}`
        );
        return;
      }
    }

    // Build bill reference from selected billType
    const billReference = {
      type: creditForm.billType,
      section: section,
      billNumber: creditForm.billType === 'Picklist' ? (collection.picklistCollection?.pickListNumber || '') :
                  creditForm.billType === 'Manual' ? (collection.manualProductsCollection?.billNumber || 'Manual-' + collection._id?.substring(0, 8)) :
                  'Counter-' + collection._id?.substring(0, 8),
      dispatchId: collection.dispatchId?._id || collection.dispatchId
    };

    setCreditAllocations([...creditAllocations, { 
      ...creditForm, 
      mgr: creditForm.mgr || collection?.driverLoadId?.route || collection?.driverLoadId?.pickListId?.route || collection?.picklistCollection?.route || collection?.dispatchId?.routeName || '',
      shopType, // Use the determined shopType
      isPremium: isShopPremium,
      creditAmount, 
      receivedAmount, 
      creditDate: creditForm.creditDate || new Date().toISOString().split('T')[0],
      id: Date.now(),
      billReference: billReference
    }]);
    setCreditForm({ 
      shopId: '', 
      shopName: '', 
      shopType: '', 
      shopPhone: '', 
      isPremium: false,
      billType: 'Picklist', 
      creditAmount: '', 
      receivedAmount: '', 
      invoiceNumber: '',
      creditDate: new Date().toISOString().split('T')[0],
      driverName: '',
      mgr: '',
      remarks: '' 
    });
    setShowAddCreditModal(false);
    setIsAddingNew(false);
    toast.success('Credit added! Press + or Insert to add another');
  };

  const handleDeleteCredit = (id) => {
    setCreditAllocations(creditAllocations.filter(item => item.id !== id));
  };

  // Previous credit handlers
  const handleAddPreviousCredit = () => {
    if (!previousCreditForm.shopName || !previousCreditForm.creditAmount) {
      toast.error('Please fill shop name and credit amount');
      return;
    }

    const creditAmount = parseFloat(previousCreditForm.creditAmount);
    
    // Validate amount is positive
    if (creditAmount <= 0) {
      toast.error('Credit amount must be greater than 0');
      return;
    }

    // Auto-detect bill reference with collectionId for previous credits
    const billReference = detectBillReference(previousCreditForm.shopId, previousCreditForm.shopName);
    if (billReference) {
      billReference.collectionId = collection?._id; // Link to source collection
    }

    setPreviousCredits([...previousCredits, { 
      ...previousCreditForm, 
      creditAmount, 
      id: Date.now(),
      billReference: billReference
    }]);
    setPreviousCreditForm({ shopId: '', shopName: '', shopType: '', shopPhone: '', creditAmount: '', dateGiven: '', remarks: '' });
    setShowPreviousCreditModal(false);
    toast.success('Previous credit added');
  };

  const handleDeletePreviousCredit = (id) => {
    setPreviousCredits(previousCredits.filter(item => item.id !== id));
  };

  // Credit Received calculation functions
  const getTotalAllocatedCreditReceived = () => {
    return creditReceivedAllocations.reduce((sum, item) => 
      sum + parseFloat(item.cashAmount || 0) + parseFloat(item.chequeAmount || 0), 0
    );
  };

  const getRemainingCreditReceived = () => {
    const creditTotal = collection?.commonCollection?.totalCreditReceived || 0;
    const counterSalesTotal = collection?.commonCollection?.totalCounterSales ||
      ((collection?.commonCollection?.counterSalesCash || 0) + (collection?.commonCollection?.counterSalesCheque || 0));
    const total = creditTotal + counterSalesTotal;
    return total - getTotalAllocatedCreditReceived();
  };

  // Bounce Received calculation functions
  const getTotalAllocatedBounceReceived = () => {
    return bounceReceivedAllocations.reduce((sum, item) => 
      sum + parseFloat(item.cashAmount || 0) + parseFloat(item.chequeAmount || 0), 0
    );
  };

  const getRemainingBounceReceived = () => {
    const total = collection?.commonCollection?.totalBounceReceived || 0;
    return total - getTotalAllocatedBounceReceived();
  };

  // Bill Cancelled calculation functions
  const getTotalBillCancelled = () => {
    return billCancelledAllocations.reduce((sum, item) => 
      sum + parseFloat(item.cancelledAmount || 0), 0
    );
  };

  const getRemainingBillCancelled = () => {
    // Calculate total from counter bill cancel items if available
    const itemsTotal = (collection?.counterSalesCollection?.billCancelItems || [])
      .reduce((sum, item) => sum + ((item.quantity || 0) * (item.price || 0)), 0);
    
    // Use the calculated items total or fallback to stored totalBillCancelAmount
    const total = itemsTotal || collection?.counterSalesCollection?.totalBillCancelAmount || 0;
    return total - getTotalBillCancelled();
  };

  // Counter Sales Bill Search handler - Searches ALL counter sale orders from database
  const handleCounterSaleBillSearch = async (searchTerm, options = {}) => {
    const { excludeSettled = false } = options;
    if (!searchTerm || searchTerm.length < 2) {
      setCounterSaleBills([]);
      setShowCounterSaleBillDropdown(false);
      return;
    }

    try {
      // Fetch all counter sale orders once, then filter locally for fast searches.
      console.log('[BillCancel Debug] Searching ALL counter sale orders for:', searchTerm);

      let allOrders = allCounterSaleOrders;
      if (!counterSaleOrdersLoaded) {
        const response = await getCounterSaleOrders({ limit: 0 });
        allOrders = response.orders || response.data || response || [];
        setAllCounterSaleOrders(allOrders);
        setCounterSaleOrdersLoaded(true);
      }
      
      console.log('[BillCancel Debug] API returned orders:', allOrders.length);
      
      // Filter by search term — order number, customer name, or amount
      const numericTerm = parseFloat(searchTerm);
      const isAmountSearch = !isNaN(numericTerm) && numericTerm > 0 && /^\d+(\.\d+)?$/.test(searchTerm.trim());
      const filtered = allOrders.filter(order => {
        const orderNum = order.orderNumber || '';
        const custName = order.customerName || '';
        const orderAmt = parseFloat(order.totalAmount || order.grandTotal || 0);
        const paidAmt = parseFloat(order.paidAmount || 0);
        const outstandingAmt = Math.max(orderAmt - paidAmt, 0);
        const status = String(order.status || '').toLowerCase();
        const paymentStatus = String(order.paymentStatus || '').toLowerCase();
        const isExplicitlyUnpaid =
          paymentStatus === 'credited' ||
          paymentStatus === 'partial' ||
          paymentStatus === 'pending' ||
          paymentStatus === 'cheque pending' ||
          paymentStatus === 'unpaid';
        const isSettled =
          paymentStatus === 'paid' ||
          paymentStatus === 'completed' ||
          status === 'paid' ||
          status === 'completed' ||
          status === 'cancelled' ||
          status === 'deleted' ||
          (!isExplicitlyUnpaid && outstandingAmt <= 0);

        if (excludeSettled && isSettled) return false;

        const searchableAmount = excludeSettled ? outstandingAmt : orderAmt;
        const matchesText = orderNum.toLowerCase().includes(searchTerm.toLowerCase()) ||
               custName.toLowerCase().includes(searchTerm.toLowerCase());
        const matchesAmount = isAmountSearch && Math.abs(searchableAmount - numericTerm) < 0.5;
        return matchesText || matchesAmount;
      }).map(order => {
        const orderAmt = parseFloat(order.totalAmount || order.grandTotal || 0);
        const paidAmt = parseFloat(order.paidAmount || 0);
        const outstandingAmt = Math.max(orderAmt - paidAmt, 0);
        console.log('[BillCancel Debug] Mapping order:', {
          _id: order._id,
          orderNumber: order.orderNumber,
          customerName: order.customerName
        });
        return {
          _id: order._id,
          counterSaleOrderId: order._id,
          orderNumber: order.orderNumber,
          customerName: order.customerName,
          customerPhone: order.customerPhone,
          totalAmount: orderAmt,
          paidAmount: paidAmt,
          outstandingAmount: outstandingAmt,
          status: order.status,
          paymentStatus: order.paymentStatus,
          billCancelAmount: order.billCancelAmount || 0
        };
      });

      console.log('[BillCancel Debug] Filtered results:', filtered.length);
      setCounterSaleBills(filtered);
      setShowCounterSaleBillDropdown(true);
    } catch (error) {
      console.error('Error searching counter sale bills:', error);
      toast.error('Failed to search counter sale bills');
    }
  };

  // Handle selecting a counter sale bill
  const handleSelectCounterSaleBill = (bill, formType) => {
    console.log('[BillCancel Debug] Selected bill:', bill, 'formType:', formType);
    
    setSelectedCounterSaleBill(bill);
    setCounterSaleBillSearch(bill.orderNumber);
    setShowCounterSaleBillDropdown(false);

    // Use counterSaleOrderId if available, otherwise fall back to _id
    const orderId = bill.counterSaleOrderId || bill._id;
    console.log('[BillCancel Debug] Using orderId:', orderId);

    if (formType === 'billCancelled') {
      setBillCancelledForm({
        ...billCancelledForm,
        counterSaleOrderId: orderId,
        orderNumber: bill.orderNumber,
        customerName: bill.customerName,
        customerPhone: bill.customerPhone,
        originalAmount: bill.totalAmount
      });
    } else if (formType === 'creditReceived') {
      setCreditReceivedForm({
        ...creditReceivedForm,
        shopId: bill._id,
        shopName: bill.customerName,
        counterSaleOrderId: bill._id,
        counterSaleOrderNumber: bill.orderNumber
      });
    } else if (formType === 'bounceReceived') {
      setBounceReceivedForm({
        ...bounceReceivedForm,
        shopId: bill._id,
        shopName: bill.customerName,
        counterSaleOrderId: bill._id,
        counterSaleOrderNumber: bill.orderNumber
      });
    }
  };

  // Invoice Search handler for Credit Received (Retailer/Wholesaler)
  const rankInvoiceSearchResult = (invoice, normalizedSearch, isNumericSearch) => {
    const invoiceNumber = String(invoice?.invoiceNumber || '').toLowerCase();
    const customerName = String(invoice?.customerName || '').toLowerCase();
    const invoiceAmount = String(invoice?.invoiceAmount ?? '').toLowerCase();
    const balanceAmount = String(invoice?.balanceAmount ?? '').toLowerCase();

    if (isNumericSearch) {
      if (balanceAmount.includes(normalizedSearch) || invoiceAmount.includes(normalizedSearch)) return 0;
      if (invoiceNumber.includes(normalizedSearch)) return 1;
      if (customerName.includes(normalizedSearch)) return 2;
      return 3;
    }

    if (invoiceNumber.includes(normalizedSearch)) return 0;
    if (customerName.includes(normalizedSearch)) return 1;
    if (balanceAmount.includes(normalizedSearch) || invoiceAmount.includes(normalizedSearch)) return 2;
    return 3;
  };

  const handleInvoiceSearch = async (searchTerm) => {
    setInvoiceSearch(searchTerm);
    
    if (!searchTerm || searchTerm.length < 2) {
      setInvoiceSearchResults([]);
      setShowInvoiceDropdown(false);
      return;
    }

    try {
      console.log('[InvoiceSearch] Searching for:', searchTerm);
      const response = await searchInvoices(searchTerm, null, 20);
      
      if (response.success && response.data) {
        console.log('[InvoiceSearch] Found:', response.data.length, 'invoices');
        const normalizedSearch = searchTerm.trim().toLowerCase();
        const isNumericSearch = /^\d+(\.\d+)?$/.test(normalizedSearch);

        const prioritizedResults = [...response.data].sort((a, b) => {
          const rankA = rankInvoiceSearchResult(a, normalizedSearch, isNumericSearch);
          const rankB = rankInvoiceSearchResult(b, normalizedSearch, isNumericSearch);
          if (rankA !== rankB) return rankA - rankB;
          return String(a?.invoiceNumber || '').localeCompare(String(b?.invoiceNumber || ''));
        });

        setInvoiceSearchResults(prioritizedResults);
        setShowInvoiceDropdown(true);
        setSelectedInvoiceIndex(0);
      } else {
        setInvoiceSearchResults([]);
        setShowInvoiceDropdown(false);
      }
    } catch (error) {
      console.error('[InvoiceSearch] Error:', error);
      setInvoiceSearchResults([]);
      setShowInvoiceDropdown(false);
    }
  };

  // Handle selecting an invoice for Credit Received
  const handleSelectInvoice = (invoice) => {
    console.log('[SelectInvoice] Selected:', invoice);
    setSelectedInvoice(invoice);
    setInvoiceSearch(invoice.invoiceNumber);
    setShowInvoiceDropdown(false);

    // Populate credit received form with invoice details
    setCreditReceivedForm({
      ...creditReceivedForm,
      shopId: invoice.customerId,
      shopName: invoice.customerName,
      shopType: invoice.customerType,
      invoiceNumber: invoice.invoiceNumber,
      driverName: invoice.driverName || '',
      mgr: invoice.managerName || ''
    });
  };

  // Handle keyboard navigation in invoice search dropdown
  const handleInvoiceSearchKeyDown = (e) => {
    if (!showInvoiceDropdown || invoiceSearchResults.length === 0) return;

    switch (e.key) {
      case 'ArrowDown':
        e.preventDefault();
        setSelectedInvoiceIndex(prev => 
          prev < invoiceSearchResults.length - 1 ? prev + 1 : prev
        );
        break;
      case 'ArrowUp':
        e.preventDefault();
        setSelectedInvoiceIndex(prev => prev > 0 ? prev - 1 : prev);
        break;
      case 'Enter':
        e.preventDefault();
        if (invoiceSearchResults[selectedInvoiceIndex]) {
          handleSelectInvoice(invoiceSearchResults[selectedInvoiceIndex]);
        }
        break;
      case 'Escape':
        setShowInvoiceDropdown(false);
        break;
    }
  };

  // Bill Cancelled handlers
  const handleAddBillCancelled = () => {
    console.log('[BillCancel Debug] handleAddBillCancelled called');
    console.log('[BillCancel Debug] selectedCounterSaleBill:', selectedCounterSaleBill);
    console.log('[BillCancel Debug] billCancelledForm:', billCancelledForm);
    
    if (!selectedCounterSaleBill) {
      toast.error('Please select a Counter Sales bill');
      return;
    }

    const cancelledAmount = parseFloat(billCancelledForm.cancelledAmount || 0);

    if (cancelledAmount <= 0) {
      toast.error('Please enter cancelled amount');
      return;
    }

    const remaining = getRemainingBillCancelled();
    if (cancelledAmount > remaining) {
      toast.error(`Amount exceeds remaining bill cancel amount (₹${remaining.toLocaleString()})`);
      return;
    }

    const newAllocation = {
      id: Date.now(),
      counterSaleOrderId: billCancelledForm.counterSaleOrderId,
      orderNumber: billCancelledForm.orderNumber,
      customerName: billCancelledForm.customerName,
      customerPhone: billCancelledForm.customerPhone,
      originalAmount: billCancelledForm.originalAmount,
      cancelledAmount: cancelledAmount,
      remarks: billCancelledForm.remarks,
      createdAt: new Date().toISOString()
    };

    console.log('[BillCancel Debug] Creating allocation:', newAllocation);
    setBillCancelledAllocations(prev => [...prev, newAllocation]);
    toast.success(`Bill cancellation of ₹${cancelledAmount.toLocaleString()} allocated to ${billCancelledForm.orderNumber}`);

    // Reset form
    setBillCancelledForm({
      counterSaleOrderId: '', orderNumber: '', customerName: '',
      customerPhone: '', originalAmount: 0, cancelledAmount: '', remarks: ''
    });
    setCounterSaleBillSearch('');
    setSelectedCounterSaleBill(null);
    setIsAddingNew(false);
  };

  const handleDeleteBillCancelled = (id) => {
    setBillCancelledAllocations(prev => prev.filter(item => item.id !== id));
    toast.success('Bill cancellation removed');
  };

  const handleSaveInlineEmptyBottles = async () => {
    const val = parseFloat(inlineEmptyBottles);
    if (isNaN(val)) { toast.error('Enter a valid number'); return; }
    try {
      setSavingEmptyBottles(true);
      await updateCashCollection(collection._id, {
        emptyBottlesReceived: val,
        commonCollection: {
          ...(collection.commonCollection || {}),
          emptyBottlesReceived: val
        }
      });
      setCollection(prev => ({
        ...prev,
        emptyBottlesReceived: val,
        commonCollection: { ...(prev.commonCollection || {}), emptyBottlesReceived: val }
      }));
      setInlineEmptyBottles('');
      toast.success('Empty bottles updated!');
    } catch (e) {
      toast.error('Failed to update empty bottles');
    } finally {
      setSavingEmptyBottles(false);
    }
  };

  // Credit Received handlers
  const handleAddCreditReceived = () => {
    // Strict validation to prevent mismatch
    if (!useCounterSaleBillSearch && selectedCounterSaleBill) {
      toast.error('⚠️ You selected "Invoice" mode but have a Counter Sale bill selected. Please click the "Counter Sale Bill" radio button.');
      return;
    }
    
    if (useCounterSaleBillSearch && selectedInvoice) {
      toast.error('⚠️ You selected "Counter Sale" mode but have an Invoice selected. Please click the "Invoice" radio button.');
      return;
    }
    
    // For Invoice mode (Retailer/Wholesaler), require selectedInvoice
    if (!useCounterSaleBillSearch && !selectedInvoice) {
      toast.error('Please search and select an invoice');
      return;
    }
    
    // For Counter Sale mode, require selectedCounterSaleBill
    if (useCounterSaleBillSearch && !selectedCounterSaleBill) {
      toast.error('Please search and select a Counter Sale Bill');
      return;
    }
    
    if (!creditReceivedForm.shopName) {
      toast.error('Please select a shop/customer');
      return;
    }

    const cashAmount = parseFloat(creditReceivedForm.cashAmount || 0);
    const chequeAmount = parseFloat(creditReceivedForm.chequeAmount || 0);
    const totalAmount = cashAmount + chequeAmount;

    if (totalAmount <= 0) {
      toast.error('Please enter at least cash or cheque amount');
      return;
    }

    // Validate amount does not exceed the invoice/bill balance
    const invoiceMax = !useCounterSaleBillSearch && selectedInvoice
      ? selectedInvoice.balanceAmount
      : useCounterSaleBillSearch && selectedCounterSaleBill
        ? (selectedCounterSaleBill.outstandingAmount ?? selectedCounterSaleBill.totalAmount)
        : null;
    if (invoiceMax !== null && totalAmount > invoiceMax) {
      toast.error(`Amount ₹${totalAmount.toLocaleString()} exceeds invoice balance ₹${invoiceMax.toLocaleString()}`);
      return;
    }

    // Auto-set shopType if not set (for manually typed shop names)
    // Default to Retailer for credit recovery
    let shopType = creditReceivedForm.shopType;
    if (!shopType || shopType === '') {
      shopType = 'Retailer';
    }

    // Validate denomination breakdown only if user has entered any denominations
    const denominationTotal = getCreditReceivedDenominationTotal();
    const hasDenominationsEntered = denominationTotal > 0;
    if (cashAmount > 0 && hasDenominationsEntered && denominationTotal !== cashAmount) {
      toast.error(`Denomination total (₹${denominationTotal.toLocaleString()}) must match cash amount (₹${cashAmount.toLocaleString()})`);
      return;
    }

    if (chequeAmount > 0 && !creditReceivedForm.chequeNumber) {
      toast.error('Please enter cheque number');
      return;
    }

    // Validate cheque number is exactly 6 digits and not all zeros
    if (chequeAmount > 0 && !/^\d{6}$/.test(creditReceivedForm.chequeNumber)) {
      toast.error('Cheque number must be exactly 6 digits');
      return;
    }
    if (chequeAmount > 0 && /^0+$/.test(creditReceivedForm.chequeNumber)) {
      toast.error('Cheque number cannot be all zeros');
      return;
    }

    // Validate bank name when cheque is used
    if (chequeAmount > 0 && (!creditReceivedForm.bankName || !creditReceivedForm.bankName.trim())) {
      toast.error('Please enter bank name for the cheque');
      return;
    }

    // Calculate remaining cash and cheque separately based on search mode
    let totalSourceCash, totalSourceCheque, sourceLabel;

    if (useCounterSaleBillSearch) {
      // Counter Bill mode: pool is Counter Sales Collection cash/cheque
      totalSourceCash = collection?.commonCollection?.counterSalesCash || 0;
      totalSourceCheque = collection?.commonCollection?.counterSalesCheque || 0;
      sourceLabel = 'counter sales';
    } else {
      // Invoice mode: pool is Credit Received + Bounce Received cash/cheque
      const creditCash = collection?.commonCollection?.creditReceivedCash || collection?.creditReceivedCash || 0;
      const bounceCash = collection?.commonCollection?.bounceReceivedCash || collection?.bounceReceivedCash || 0;
      const creditCheque = collection?.commonCollection?.creditReceivedCheque || collection?.creditReceivedCheque || 0;
      const bounceCheque = collection?.commonCollection?.bounceReceivedCheque || collection?.bounceReceivedCheque || 0;
      totalSourceCash = creditCash + bounceCash;
      totalSourceCheque = creditCheque + bounceCheque;
      sourceLabel = 'credit + bounce';
    }

    // Only count allocations from the same pool
    // For legacy entries without searchMode, fall back to billReference.section to determine pool
    const isCounterSaleAllocation = (a) =>
      a.searchMode === 'counterSale' ||
      (!a.searchMode && (a.billReference?.section === 'counterSales' || a.billReference?.type === 'Counter'));
    const samePoolAllocations = useCounterSaleBillSearch
      ? creditReceivedAllocations.filter(a => isCounterSaleAllocation(a))
      : creditReceivedAllocations.filter(a => !isCounterSaleAllocation(a));

    const allocatedCash = samePoolAllocations.reduce((sum, item) => sum + parseFloat(item.cashAmount || 0), 0);
    const allocatedCheque = samePoolAllocations.reduce((sum, item) => sum + parseFloat(item.chequeAmount || 0), 0);

    const remainingCash = totalSourceCash - allocatedCash;
    const remainingCheque = totalSourceCheque - allocatedCheque;

    // Validate cash doesn't exceed remaining cash in this pool
    if (cashAmount > remainingCash + 0.01) {
      toast.error(`Cash amount (₹${cashAmount.toLocaleString()}) exceeds remaining ${sourceLabel} cash (₹${remainingCash.toLocaleString()})`);
      return;
    }

    // Validate cheque doesn't exceed remaining cheque in this pool
    if (chequeAmount > remainingCheque + 0.01) {
      toast.error(`Cheque amount (₹${chequeAmount.toLocaleString()}) exceeds remaining ${sourceLabel} cheque (₹${remainingCheque.toLocaleString()})`);
      return;
    }

    // NEW VALIDATION: When allocating to a specific invoice, ensure total allocation 
    // doesn't exceed the invoice's remaining balance
    if (!useCounterSaleBillSearch && selectedInvoice) {
      const invoiceBalance = selectedInvoice.balanceAmount || 0;
      const allocatingToThisInvoice = parseFloat(cashAmount) + parseFloat(chequeAmount);
      
      // Check if this allocation would overpay the invoice
      if (allocatingToThisInvoice > invoiceBalance + 0.01) {
        toast.error(
          `Cannot allocate ₹${allocatingToThisInvoice.toLocaleString()} to invoice ${selectedInvoice.invoiceNumber}. ` +
          `Invoice balance is only ₹${invoiceBalance.toLocaleString()}. ` +
          `Remaining to collect: ₹${allocatingToThisInvoice - invoiceBalance > 0 ? (allocatingToThisInvoice - invoiceBalance).toLocaleString() : '0'}`
        );
        return;
      }
    }

    // Build bill reference based on selected mode
    let billReference = null;
    
    if (!useCounterSaleBillSearch && selectedInvoice) {
      // Invoice mode - use invoice data
      billReference = {
        type: selectedInvoice.billType || 'Picklist', // Picklist or Counter based on invoice
        section: selectedInvoice.billType === 'Counter' ? 'counterSales' : 'picklist',
        billNumber: selectedInvoice.invoiceNumber,
        invoiceId: selectedInvoice._id,
        customerType: selectedInvoice.customerType,
        collectionId: collection?._id,
        dispatchId: collection?.dispatchId?._id || collection?.dispatchId
      };
      
      // Override shopType with the one from invoice
      shopType = selectedInvoice.customerType || shopType;
      
    } else if (useCounterSaleBillSearch && selectedCounterSaleBill) {
      // Counter Sale mode - use counter sale bill data
      billReference = {
        type: 'Counter',
        section: 'counterSales',
        billNumber: selectedCounterSaleBill.orderNumber,
        counterSaleOrderId: selectedCounterSaleBill._id,
        collectionId: collection?._id,
        dispatchId: collection?.dispatchId?._id || collection?.dispatchId
      };
      
      // Override shopType for counter sales
      shopType = 'Wholesaler'; // Counter sales are typically wholesalers/others
      
    } else {
      // Fallback to auto-detection (legacy behavior)
      billReference = detectBillReference(creditReceivedForm.shopId, creditReceivedForm.shopName);
      if (billReference) {
        billReference.collectionId = collection?._id;
      }
    }

    const newAllocation = { 
      ...creditReceivedForm, 
      shopType, // Use the determined shopType
      cashAmount, 
      chequeAmount,
      totalAmount,
      status: 'Pending',
      billReference: billReference,
      searchMode: useCounterSaleBillSearch ? 'counterSale' : 'invoice', // Track which mode was used
      id: Date.now() 
    };
    
    console.log('[Add] Credit Received Allocation:', newAllocation);
    const updatedAllocations = [...creditReceivedAllocations, newAllocation];
    console.log('[Add] Total Credit Received Allocations after add:', updatedAllocations.length);
    setCreditReceivedAllocations(updatedAllocations);
    
    setCreditReceivedForm({
      shopId: '',
      shopName: '',
      shopType: '',
      shopPhone: '',
      cashAmount: '',
      chequeAmount: '',
      chequeNumber: '',
      chequeDate: '',
      bankName: '',
      remarks: '',
      driverName: '',
      mgr: '',
      invoiceNumber: '',
      creditDate: ''
    });
    
    // Reset search states
    setInvoiceSearch('');
    setSelectedInvoice(null);
    setInvoiceSearchResults([]);
    setCounterSaleBillSearch('');
    setSelectedCounterSaleBill(null);
    
    setShowAddCreditReceivedModal(false);
    setIsAddingNew(false);
    toast.success('Credit received added! Press + or Insert to add another');
  };

  const handleDeleteCreditReceived = (id) => {
    setCreditReceivedAllocations(creditReceivedAllocations.filter(item => item.id !== id));
  };

  // Bounce Received handlers
  const handleAddBounceReceived = () => {
    // Validate bounced cheque is selected
    if (!selectedBouncedCheque) {
      toast.error('Please search and select a bounced cheque');
      return;
    }

    const recoveryMethod = bounceReceivedForm.recoveryMethod || 'Cash';
    let recoveryAmount = 0;
    
    if (recoveryMethod === 'Cash') {
      recoveryAmount = parseFloat(bounceReceivedForm.cashAmount || 0);
      if (recoveryAmount <= 0) {
        toast.error('Please enter cash amount');
        return;
      }
      
      // Validate denomination breakdown only if user has entered any denominations
      const denominationTotal = getBounceReceivedDenominationTotal();
      const hasDenominationsEntered = denominationTotal > 0;
      if (hasDenominationsEntered && denominationTotal !== recoveryAmount) {
        toast.error(`Denomination total (₹${denominationTotal.toLocaleString()}) must match cash amount (₹${recoveryAmount.toLocaleString()})`);
        return;
      }
    } else {
      // Cheque recovery
      recoveryAmount = parseFloat(bounceReceivedForm.chequeAmount || 0);
      if (recoveryAmount <= 0) {
        toast.error('Please enter cheque amount');
        return;
      }
      if (!bounceReceivedForm.chequeNumber) {
        toast.error('Please enter recovery cheque number');
        return;
      }
      // Validate cheque number is exactly 6 digits
      if (!/^\d{6}$/.test(bounceReceivedForm.chequeNumber)) {
        toast.error('Cheque number must be exactly 6 digits');
        return;
      }
      if (!bounceReceivedForm.recoveryBankName) {
        toast.error('Please enter bank name for recovery cheque');
        return;
      }
    }

    // Validate against outstanding amount
    const outstandingAmount = parseFloat(selectedBouncedCheque.outstandingAmount || selectedBouncedCheque.amount);
    if (recoveryAmount > outstandingAmount) {
      toast.error(`Recovery amount cannot exceed outstanding amount (₹${outstandingAmount.toLocaleString()})`);
      return;
    }

    // Check against remaining bounce received from collection (separate cash/cheque limits)
    const totalBounceReceivedCash = collection?.bounceReceivedCash || collection?.commonCollection?.bounceReceivedCash || 0;
    const totalBounceReceivedCheque = collection?.bounceReceivedCheque || collection?.commonCollection?.bounceReceivedCheque || 0;
    
    // Calculate already allocated cash and cheque for bounce received
    const allocatedBounceCash = bounceReceivedAllocations.reduce((sum, item) => sum + parseFloat(item.cashAmount || 0), 0);
    const allocatedBounceCheque = bounceReceivedAllocations.reduce((sum, item) => sum + parseFloat(item.chequeAmount || 0), 0);
    
    const remainingBounceCash = totalBounceReceivedCash - allocatedBounceCash;
    const remainingBounceCheque = totalBounceReceivedCheque - allocatedBounceCheque;

    // Validate based on recovery method
    if (recoveryMethod === 'Cash' && recoveryAmount > remainingBounceCash) {
      toast.error(`Cash recovery (₹${recoveryAmount.toLocaleString()}) exceeds remaining bounce cash (₹${remainingBounceCash.toLocaleString()})`);
      return;
    }
    if (recoveryMethod === 'Cheque' && recoveryAmount > remainingBounceCheque) {
      toast.error(`Cheque recovery (₹${recoveryAmount.toLocaleString()}) exceeds remaining bounce cheque (₹${remainingBounceCheque.toLocaleString()})`);
      return;
    }

    // Store locally - API will be called when collection is saved
    const newAllocation = {
      id: Date.now(),
      bouncedChequeId: selectedBouncedCheque._id,
      bouncedChequeNumber: selectedBouncedCheque.chequeNumber,
      originalAmount: selectedBouncedCheque.amount,
      outstandingBefore: outstandingAmount,
      outstandingAfter: outstandingAmount - recoveryAmount,
      customerName: selectedBouncedCheque.retailerName || selectedBouncedCheque.distributorName || 'Unknown',
      originalBankName: selectedBouncedCheque.bankName,
      recoveryMethod,
      cashAmount: recoveryMethod === 'Cash' ? recoveryAmount : 0,
      chequeAmount: recoveryMethod === 'Cheque' ? recoveryAmount : 0,
      totalAmount: recoveryAmount,
      chequeNumber: recoveryMethod === 'Cheque' ? bounceReceivedForm.chequeNumber : null,
      chequeDate: recoveryMethod === 'Cheque' ? bounceReceivedForm.chequeDate : null,
      recoveryBankName: recoveryMethod === 'Cheque' ? bounceReceivedForm.recoveryBankName : null,
      remarks: bounceReceivedForm.remarks,
      status: 'Pending', // Will be updated when saved
      // Store recovery data for API call when saving
      recoveryData: {
        recoveryMethod,
        amount: recoveryAmount,
        cashAmount: recoveryMethod === 'Cash' ? recoveryAmount : 0,
        chequeAmount: recoveryMethod === 'Cheque' ? recoveryAmount : 0,
        chequeNumber: recoveryMethod === 'Cheque' ? bounceReceivedForm.chequeNumber : null,
        chequeDate: recoveryMethod === 'Cheque' ? bounceReceivedForm.chequeDate : null,
        bankName: recoveryMethod === 'Cheque' ? bounceReceivedForm.recoveryBankName : null,
        remarks: bounceReceivedForm.remarks || ''
      }
    };

    console.log('[Add] Bounce Recovery Allocation (local):', newAllocation);
    const updatedAllocations = [...bounceReceivedAllocations, newAllocation];
    console.log('[Add] Total Bounce Recovery Allocations after add:', updatedAllocations.length);
    setBounceReceivedAllocations(updatedAllocations);

    // Reset form
    setBounceReceivedForm({
      bouncedChequeId: '',
      bouncedChequeNumber: '',
      bouncedChequeAmount: 0,
      outstandingAmount: 0,
      customerName: '',
      bankName: '',
      recoveryMethod: 'Cash',
      cashAmount: '',
      chequeAmount: '',
      chequeNumber: '',
      chequeDate: '',
      recoveryBankName: '',
      remarks: ''
    });
    setBouncedChequeSearch('');
    setBouncedChequeResults([]);
    setSelectedBouncedCheque(null);

    setShowAddBounceReceivedModal(false);
    setIsAddingNew(false);
    toast.success(`Recovery entry added! Will be saved when you click "Save All"`);
  };

  const handleDeleteBounceReceived = (id) => {
    setBounceReceivedAllocations(bounceReceivedAllocations.filter(item => item.id !== id));
  };

  // Handle saving edited denominations
  const handleSaveDenominations = async () => {
    try {
      // Build denominations array from edit form
      const denominationsArray = [2000, 500, 200, 100, 50, 20, 10]
        .filter(noteValue => editDenominations[noteValue] !== 0 && editDenominations[noteValue] != null)
        .map(noteValue => ({
          noteValue: noteValue,
          noteCount: editDenominations[noteValue] || 0,
          totalValue: noteValue * (editDenominations[noteValue] || 0)
        }));

      const newCoins = editDenominations.coins || 0;
      const totalCash = denominationsArray.reduce((sum, d) => sum + d.totalValue, 0) + newCoins;

      // Update collection based on selected source
      if (denominationSource === 'picklist') {
        // Update Picklist collection
        await updateCashCollection(collection._id, {
          denominationType: 'picklist',
          denominations: denominationsArray,
          coins: newCoins,
          totalCash: totalCash
        });

        setCollection(prev => ({
          ...prev,
          picklistCollection: prev.picklistCollection ? {
            ...prev.picklistCollection,
            cashCollection: {
              ...prev.picklistCollection.cashCollection,
              denominations: denominationsArray,
              coins: newCoins,
              totalCash: totalCash
            }
          } : prev.picklistCollection
        }));

        toast.success('Picklist denominations updated successfully');
      } else if (denominationSource === 'common') {
        // Update Common collection (Credit + Bounce + Counter Sales combined)
        await updateCashCollection(collection._id, {
          denominationType: 'common',
          denominations: denominationsArray,
          coins: newCoins,
          totalCash: totalCash
        });

        setCollection(prev => ({
          ...prev,
          commonCollection: prev.commonCollection ? {
            ...prev.commonCollection,
            combinedCashDenominations: denominationsArray,
            combinedCashCoins: newCoins,
            combinedCashTotal: totalCash
          } : prev.commonCollection
        }));

        toast.success('Common denominations (Credit + Bounce + Counter Sales) updated successfully');
      }

      // Reset state
      setDenominationSource(null);
      setShowEditDenominationModal(false);
      setEditDenominations({ 2000: 0, 500: 0, 200: 0, 100: 0, 50: 0, 20: 0, 10: 0, coins: 0 });
    } catch (error) {
      console.error('Error updating denominations:', error);
      toast.error('Failed to update denominations');
    }
  };

  // Initialize Edit Source Form when opening the modal
  const initializeEditSourceForm = () => {
    const salesQty = getSalesQtyBreakdown(collection, settlementDriverStats);
    const { picklistItems, counterItems } = getEditSourceBillCancelItems(collection);
    const counterItemsTotal = counterItems.reduce(
      (sum, item) => sum + (item.total || ((item.quantity || 0) * (item.price || 0))),
      0
    );

    setEditSourceForm({
      // Common Collection fields (editable)
      creditReceivedCash: collection?.commonCollection?.creditReceivedCash || collection?.creditReceivedCash || 0,
      creditReceivedCheque: collection?.commonCollection?.creditReceivedCheque || collection?.creditReceivedCheque || 0,
      bounceReceivedCash: collection?.commonCollection?.bounceReceivedCash || collection?.bounceReceivedCash || 0,
      bounceReceivedCheque: collection?.commonCollection?.bounceReceivedCheque || collection?.bounceReceivedCheque || 0,
      // Counter Sales Collection (common section)
      counterSalesCollectionCash: collection?.commonCollection?.counterSalesCash ?? collection?.counterSalesCash ?? 0,
      counterSalesCollectionCheque: collection?.commonCollection?.counterSalesCheque ?? collection?.counterSalesCheque ?? 0,
      // Multiple expenses array (NEW structure)
      expenses: collection?.commonCollection?.expenses || [],
      // Legacy single expense (for backward compatibility)
      dailyExpenseAmount: collection?.commonCollection?.totalExpenseAmount || collection?.commonCollection?.dailyExpenseAmount || collection?.dailyExpenseAmount || 0,
      emptyBottlesReceived: collection?.commonCollection?.emptyBottlesReceived || collection?.emptyBottlesReceived || 0,
      // Picklist fields - Expected, Cash, Cheque, Credit, Bill Cancel
      picklistExpected: collection?.picklistCollection?.expectedAmount || 0,
      picklistCash: collection?.picklistCollection?.cashCollection?.totalCash || collection?.picklistCollection?.totalCashCollected || 0,
      picklistCheque: collection?.picklistCollection?.chequeAmount || collection?.picklistCollection?.chequeCollection?.totalChequeReceived || 0,
      picklistCredit: collection?.picklistCollection?.creditAmount || collection?.picklistCollection?.creditCollection?.totalCreditGiven || 0,
      picklistBillCancel: getPicklistBillCancelAmount(),
      // Picklist Bill Cancel Items array
      picklistBillCancelItems: picklistItems,
      // Counter Sales fields - Expected, Cash, Cheque, Credit, Bill Cancel
      counterSalesExpected: collection?.counterSalesCollection?.expectedAmount || collection?.counterSalesCollection?.totalExpected || 0,
      counterSalesCash: collection?.counterSalesCollection?.cashCollection?.totalCash || collection?.counterSalesCollection?.totalCashCollected || 0,
      counterSalesCheque: collection?.counterSalesCollection?.chequeAmount || collection?.counterSalesCollection?.totalChequeCollected || 0,
      counterSalesCredit: collection?.counterSalesCollection?.creditAmount || collection?.counterSalesCollection?.totalCreditGiven || 0,
      counterSalesBillCancel: collection?.counterSalesCollection?.totalBillCancelAmount || counterItemsTotal || 0,
      // Counter Sales Bill Cancel Items array
      counterBillCancelItems: counterItems,
      // Sales Qty overrides
      salesPicklist: collection?.salesQtyOverrides?.picklistSold ?? salesQty.picklistSold,
      salesPicklistBillCancel: collection?.salesQtyOverrides?.picklistBillCancel ?? salesQty.picklistBillCancel,
      salesCounter: collection?.salesQtyOverrides?.counterSold ?? salesQty.counterSold,
      salesCounterBillCancel: collection?.salesQtyOverrides?.counterBillCancel ?? salesQty.counterBillCancel
    });
    setIsEditingSourceData(true);
  };

  // Handle saving edited source data
  const handleSaveSourceData = async () => {
    try {
      setLoading(true);
      
      // Parse all values
      const picklistExpected = parseFloat(editSourceForm.picklistExpected) || 0;
      const picklistCash = parseFloat(editSourceForm.picklistCash) || 0;
      const picklistCheque = parseFloat(editSourceForm.picklistCheque) || 0;
      const picklistCredit = parseFloat(editSourceForm.picklistCredit) || 0;
      const picklistBillCancel = parseFloat(editSourceForm.picklistBillCancel) || 0;
      const counterSalesExpected = parseFloat(editSourceForm.counterSalesExpected) || 0;
      const counterSalesCash = parseFloat(editSourceForm.counterSalesCash) || 0;
      const counterSalesCheque = parseFloat(editSourceForm.counterSalesCheque) || 0;
      const counterSalesCredit = parseFloat(editSourceForm.counterSalesCredit) || 0;
      const counterSalesBillCancel = parseFloat(editSourceForm.counterSalesBillCancel) || 0;
      const salesPicklist = parseFloat(editSourceForm.salesPicklist) || 0;
      const salesPicklistBillCancel = parseFloat(editSourceForm.salesPicklistBillCancel) || 0;
      const salesCounter = parseFloat(editSourceForm.salesCounter) || 0;
      const salesCounterBillCancel = parseFloat(editSourceForm.salesCounterBillCancel) || 0;
      // Parse counter sales collection fields
      const counterSalesCollectionCash = parseFloat(editSourceForm.counterSalesCollectionCash) || 0;
      const counterSalesCollectionCheque = parseFloat(editSourceForm.counterSalesCollectionCheque) || 0;
      const creditReceivedCash = parseFloat(editSourceForm.creditReceivedCash) || 0;
      const creditReceivedCheque = parseFloat(editSourceForm.creditReceivedCheque) || 0;
      const bounceReceivedCash = parseFloat(editSourceForm.bounceReceivedCash) || 0;
      const bounceReceivedCheque = parseFloat(editSourceForm.bounceReceivedCheque) || 0;
      const dailyExpenseAmount = parseFloat(editSourceForm.dailyExpenseAmount) || 0;
      const emptyBottlesReceived = parseFloat(editSourceForm.emptyBottlesReceived) || 0;
      
      // RECALCULATE GRAND TOTALS
      const totalCashCollected = picklistCash + counterSalesCash;
      const totalChequeCollected = picklistCheque + counterSalesCheque;
      const picklistRodgod = getPicklistRodgodAmount();
      const totalCreditGiven = picklistCredit + counterSalesCredit;
      const totalBillCancelAmount = picklistBillCancel + counterSalesBillCancel;
      const totalRodgodAmount = picklistRodgod;
      const totalCreditReceived = creditReceivedCash + creditReceivedCheque;
      const totalBounceReceived = bounceReceivedCash + bounceReceivedCheque;
      
      // Calculate total collected (for variance)
      const totalCollected = totalCashCollected + totalChequeCollected + totalCreditReceived + totalBounceReceived;
      
      // Calculate expected collection (sum of both sections)
      const expectedCollection = picklistExpected + counterSalesExpected;
      // VARIANCE = Expected - (Cash + Cheque + Credit + BillCancel + RODGOD + DailyExpense)
      // What driver accounts for: money collected + credit given + bill cancel + rodgod + daily expense
      const totalAccountedFor = totalCashCollected + totalChequeCollected + totalCreditGiven + totalBillCancelAmount + totalRodgodAmount + dailyExpenseAmount;
      const diffAmount = expectedCollection - totalAccountedFor;
      
      // Calculate section variances
      const picklistVariance = picklistExpected - (picklistBillCancel + picklistRodgod + picklistCash + picklistCheque + picklistCredit + dailyExpenseAmount);
      const counterVariance = counterSalesExpected - (counterSalesBillCancel + counterSalesCash + counterSalesCheque + counterSalesCredit);
      
      // Build update payload with all editable source data
      const updateData = {
        // Update expectedCollection
        expectedCollection,
        // Update commonCollection - Preserve existing denominations and other fields
        commonCollection: {
          ...(collection.commonCollection || {}),
          creditReceivedCash,
          creditReceivedCheque,
          bounceReceivedCash,
          bounceReceivedCheque,
          counterSalesCash: counterSalesCollectionCash,
          counterSalesCheque: counterSalesCollectionCheque,
          totalCounterSales: counterSalesCollectionCash + counterSalesCollectionCheque,
          dailyExpenseAmount,
          totalExpenseAmount: dailyExpenseAmount, // Keep in sync
          emptyBottlesReceived,
          totalCreditReceived,
          totalBounceReceived,
          // Use edited expenses array from form (or preserve original if not edited)
          expenses: editSourceForm.expenses && editSourceForm.expenses.length > 0 
            ? editSourceForm.expenses.filter(exp => exp.category || exp.amount > 0)
            : (collection?.commonCollection?.expenses || [])
        },
        // Update picklistCollection with all fields
        picklistCollection: {
          ...(collection.picklistCollection || {}),
          expectedAmount: picklistExpected,
          cashCollection: {
            ...(collection.picklistCollection?.cashCollection || {}),
            totalCash: picklistCash,
            totalCashCollected: picklistCash
          },
          chequeCollection: {
            ...(collection.picklistCollection?.chequeCollection || {}),
            totalChequeReceived: picklistCheque
          },
          creditCollection: {
            ...(collection.picklistCollection?.creditCollection || {}),
            totalCreditGiven: picklistCredit
          },
          chequeAmount: picklistCheque,
          creditAmount: picklistCredit,
          billCancelAmount: picklistBillCancel,
          totalBillCancelAmount: picklistBillCancel,
          // Bill Cancel Items array (edited) - format properly
          billCancelItems: (editSourceForm.picklistBillCancelItems || collection?.picklistCollection?.billCancelItems || [])
            .filter(item => {
              if (!item?.productName) return false;
              const qty = parseFloat(item.quantity) || 0;
              if (qty > 0) return true;
              // Allow negative quantities for special products: crates, EPC, RGB Bottels
              const isSpecial = /(crate|crt)|\bepc\b|rgb.*bot/i.test(String(item.productName || item.productCode || ''));
              return isSpecial && qty < 0;
            })
            .map(item => ({
              productId: item.productId || undefined,
              productCode: item.productCode || '',
              productName: item.productName,
              quantity: parseFloat(item.quantity) || 0,
              price: parseFloat(item.price) || 0,
              total: (parseFloat(item.quantity) || 0) * (parseFloat(item.price) || 0),
              orderId: item.orderId || undefined,
              orderNumber: item.orderNumber || '',
              customerName: item.customerName || ''
            })),
          // Recalculate picklist variance: Expected - (BillCancel + Cash + Cheque + Credit + DailyExpense)
          variance: picklistVariance
        },
        // Update counterSalesCollection with correct structure matching driver app
        counterSalesCollection: {
          ...(collection.counterSalesCollection || {}),
          // Use same field names as driver app formatSection
          expectedAmount: counterSalesExpected,
          totalExpected: counterSalesExpected, // Keep for backward compat
          // Cash in nested cashCollection structure
          cashCollection: {
            ...(collection.counterSalesCollection?.cashCollection || {}),
            totalCash: counterSalesCash
          },
          // Cheque and Credit at root level (simplified)
          chequeAmount: counterSalesCheque,
          creditAmount: counterSalesCredit,
          // Bill Cancel
          totalBillCancelAmount: counterSalesBillCancel,
          billCancelAmount: counterSalesBillCancel,
          // Bill Cancel Items array (edited) - format properly
          billCancelItems: (editSourceForm.counterBillCancelItems || collection?.counterSalesCollection?.billCancelItems || [])
            .filter(item => {
              if (!item?.productName) return false;
              const qty = parseFloat(item.quantity) || 0;
              if (qty > 0) return true;
              // Allow negative quantities for special products: crates, EPC, RGB Bottels
              const isSpecial = /(crate|crt)|\bepc\b|rgb.*bot/i.test(String(item.productName || item.productCode || ''));
              return isSpecial && qty < 0;
            })
            .map(item => ({
              productId: item.productId || undefined,
              productCode: item.productCode || '',
              productName: item.productName,
              quantity: parseFloat(item.quantity) || 0,
              price: parseFloat(item.price) || 0,
              total: (parseFloat(item.quantity) || 0) * (parseFloat(item.price) || 0),
              orderId: item.orderId || undefined,
              orderNumber: item.orderNumber || '',
              customerName: item.customerName || ''
            })),
          // Legacy fields for backward compat
          totalCashCollected: counterSalesCash,
          totalChequeCollected: counterSalesCheque,
          totalCreditGiven: counterSalesCredit,
          // Recalculate counter variance: Expected - (BillCancel + Cash + Cheque + Credit) - NO expenses
          variance: counterVariance,
          totalVariance: counterVariance
        },
        // Flag to recalculate grand totals on backend
        recalculateGrandTotals: true,
        // Counter Sales Collection (common section)
        counterSalesCash: counterSalesCollectionCash,
        counterSalesCheque: counterSalesCollectionCheque,
        // Editable Sales Qty overrides for settlement/short-more calculations
        salesQtyOverrides: {
          picklistSold: salesPicklist,
          picklistBillCancel: salesPicklistBillCancel,
          counterSold: salesCounter,
          counterBillCancel: salesCounterBillCancel,
          totalNet: (salesPicklist - salesPicklistBillCancel) + (salesCounter - salesCounterBillCancel),
          updatedAt: new Date()
        }
      };

      // Update using API and prefer server-returned collection to avoid stale local order-level bill-cancel data.
      const updateResponse = await updateCashCollection(collection._id, updateData);
      const updatedCollectionFromApi = updateResponse?.data || null;

      if (updatedCollectionFromApi) {
        // Preserve the populated driverLoadId from previous state if the API response
        // returns it as a bare ObjectId (not an object). This prevents RGB data from
        // disappearing after Edit Source saves.
        setCollection(prev => ({
          ...updatedCollectionFromApi,
          driverLoadId: (updatedCollectionFromApi.driverLoadId && typeof updatedCollectionFromApi.driverLoadId === 'object')
            ? updatedCollectionFromApi.driverLoadId
            : prev?.driverLoadId
        }));
      } else {
        // Fallback: update local state with all changes and recalculated totals
        setCollection(prev => ({
          ...prev,
          commonCollection: updateData.commonCollection,
          picklistCollection: updateData.picklistCollection,
          counterSalesCollection: updateData.counterSalesCollection,
          billCancelItems: [
            ...(updateData.picklistCollection?.billCancelItems || []),
            ...(updateData.counterSalesCollection?.billCancelItems || [])
          ],
          // Update expected collection
          expectedCollection,
          // Also update flat fields for backward compatibility
          totalCashCollected,
          totalChequeReceived: totalChequeCollected,
          totalCreditGiven,
          totalBillCancelAmount,
          creditReceivedCash,
          creditReceivedCheque,
          bounceReceivedCash,
          bounceReceivedCheque,
          counterSalesCash: counterSalesCollectionCash,
          counterSalesCheque: counterSalesCollectionCheque,
          dailyExpenseAmount,
          emptyBottlesReceived,
          salesQtyOverrides: updateData.salesQtyOverrides,
          // Calculated variance
          diffAmount,
          // Update grandTotals for UI consistency
          grandTotals: {
            ...prev.grandTotals,
            totalExpected: expectedCollection,
            totalCashCollected,
            totalChequeCollected,
            totalCreditGiven,
            totalBillCancelAmount,
            totalCreditReceived,
            totalBounceReceived,
            totalDailyExpense: dailyExpenseAmount,
            totalCollected,
            diffAmount
          },
          // Also update convenience fields used in UI
          cashAmount: totalCashCollected,
          chequeAmount: totalChequeCollected,
          creditAmount: totalCreditGiven
        }));
      }

      // NOTE: Do NOT update settlementDriverStats with per-collection values.
      // settlementDriverStats is an aggregated view across ALL driver settlements
      // for the date; mutating it with per-collection values would corrupt the
      // aggregated RGB/Cash short-more displayed for the driver's total day.
      // The sales qty breakdown function already uses per-collection data directly.

      setIsEditingSourceData(false);
      toast.success('Collection source data updated successfully!');
    } catch (error) {
      console.error('Error updating source data:', error);
      toast.error('Failed to update source data');
    } finally {
      setLoading(false);
    }
  };

  // Helper function to create customer if missing - auto-creates based on bill type
  // Picklist → Retailer, Counter Sale → Wholesaler
  const ensureCustomerExists = async (shopId, shopName, shopType, shopPhone, billType = null) => {
    // If shopId exists, customer already exists
    if (shopId) {
      return shopId;
    }
    
    // Determine customer type based on billType if shopType not provided
    let customerType = shopType;
    if (!customerType && billType) {
      customerType = billType === 'Picklist' ? 'Retailer' : 'Wholesaler';
    }
    customerType = customerType || 'Retailer'; // Default to Retailer
    
    // Create new customer based on type
    try {
      const customerData = {
        name: shopName || 'Unknown',
        shopName: shopName || 'Unknown', // For retailers
        phone: shopPhone || '',
        address: '',
        gstin: '',
        creditLimit: 0,
        totalCreditBalance: 0,
        active: true
      };
      
      if (customerType === 'Retailer') {
        console.log('[Customer] Creating new Retailer:', customerData);
        const newRetailer = await createRetailer(customerData);
        console.log('[OK] Retailer created:', newRetailer._id);
        return newRetailer._id;
      } else {
        console.log('[Customer] Creating new Wholesaler:', customerData);
        const newWholesaler = await createWholesaler(customerData);
        console.log('[OK] Wholesaler created:', newWholesaler._id);
        return newWholesaler._id;
      }
    } catch (error) {
      console.error('[ERR] Failed to create customer:', error);
      throw new Error(`Failed to create customer ${shopName}: ${error.message}`);
    }
  };

  const handleSaveAllAllocations = async () => {
    try {
      setLoading(true);

      // Mandatory checklist validation before submit.
      const hasPicklistDenoms = Boolean(collection?.picklistCollection?.cashCollection?.denominations?.length);
      const hasCombinedCommonDenoms = Boolean(collection?.commonCollection?.combinedCashDenominations?.length);
      const hasLegacyCommonCreditDenoms = Boolean(collection?.commonCollection?.creditReceivedCashDenominations?.length);
      const hasLegacyCommonBounceDenoms = Boolean(collection?.commonCollection?.bounceReceivedCashDenominations?.length);
      const hasCommonDenoms = hasCombinedCommonDenoms || hasLegacyCommonCreditDenoms || hasLegacyCommonBounceDenoms;
      const allDenoms = getDriverDenominations();
      const hasTotalDenoms = [2000, 500, 200, 100, 50, 20, 10].some(note => (allDenoms[note] || 0) !== 0) || (allDenoms.coins || 0) !== 0;

      if (hasTotalDenoms && !submitChecklist.verifiedTotalDenominations) {
        toast.error('Please confirm TOTAL CASH DENOMINATIONS before submitting.');
        setLoading(false);
        return;
      }

      if (hasPicklistDenoms && !submitChecklist.countedPicklistCash) {
        toast.error('Please confirm PICKLIST cash count before submitting.');
        setLoading(false);
        return;
      }

      if (hasCommonDenoms && !submitChecklist.countedCommonCash) {
        toast.error('Please confirm COMMON (Credit + Bounce + Counter Sales) cash count before submitting.');
        setLoading(false);
        return;
      }

      const commonCashTotals = getCommonCashTotals();
      const hasCommonCashSources = commonCashTotals.sourceTotal > 0;
      if ((commonCashTotals.hasDenoms || hasCommonCashSources) && Math.abs(commonCashTotals.diff) > 0.5) {
        toast.error(
          `COMMON cash mismatch: Denoms ₹${commonCashTotals.denomTotal.toLocaleString()} vs Credit + Bounce + Counter Sales ₹${commonCashTotals.sourceTotal.toLocaleString()} (diff ₹${Math.abs(commonCashTotals.diff).toLocaleString()})`
        );
        setLoading(false);
        return;
      }

      if ((commonCashTotals.hasDenoms || hasCommonCashSources) && !submitChecklist.commonCashMatchesSources) {
        toast.error('Please confirm COMMON cash matches Credit + Bounce + Counter Sales totals.');
        setLoading(false);
        return;
      }
      
      // ✅ BLOCK RE-SUBMISSION: If already fully segregated, don't allow
      if (collection.segregationStatus === 'Fully Segregated') {
        toast.error('Collection already submitted. Cannot re-submit bifurcation.');
        setLoading(false);
        return;
      }
      
      console.log('[Save] Current State Before Save:');
      console.log('  Cash Allocations:', cashAllocations.length);
      console.log('  Cheque Allocations:', chequeAllocations.length);
      console.log('  Credit Allocations:', creditAllocations.length);
      console.log('  Previous Credits:', previousCredits.length);
      console.log('  Credit Received Allocations:', creditReceivedAllocations.length, creditReceivedAllocations);
      console.log('  Bounce Received Allocations:', bounceReceivedAllocations.length, bounceReceivedAllocations);
      
      // VALIDATION: Check if all amounts are fully bifurcated
      const remainingCheque = getRemainingCheque();
      const remainingCredit = getRemainingCredit();
      
      // Cash bifurcation removed - cash automatically goes to Cash Management
      
      if (remainingCheque > 0) {
        toast.error(`Please bifurcate all cheque amount. ₹${remainingCheque.toLocaleString()} remaining`);
        setLoading(false);
        return;
      }
      
      if (remainingCredit > 0) {
        toast.error(`Please bifurcate all credit amount. ₹${remainingCredit.toLocaleString()} remaining`);
        setLoading(false);
        return;
      }

      const remainingCreditReceived = getRemainingCreditReceived();
      const creditReceivedTotal = (collection?.creditReceivedCash || 0) + (collection?.creditReceivedCheque || 0);
      if (creditReceivedTotal > 0 && remainingCreditReceived > 0) {
        toast.error(`Please bifurcate all credit received amount. ₹${remainingCreditReceived.toLocaleString()} remaining`);
        setLoading(false);
        return;
      }

      const remainingBounceReceived = getRemainingBounceReceived();
      const bounceReceivedTotal = (collection?.bounceReceivedCash || 0) + (collection?.bounceReceivedCheque || 0);
      if (bounceReceivedTotal > 0 && remainingBounceReceived > 0) {
        toast.error(`Please bifurcate all bounce received amount. ₹${remainingBounceReceived.toLocaleString()} remaining`);
        setLoading(false);
        return;
      }
      
      // Validation: Only require allocations if there's something to allocate
      // If cheque=0, credit=0, creditReceived=0, bounceReceived=0 - then no allocations needed
      const totalCheque = collection?.chequeAmount || 0;
      const totalCredit = collection?.creditAmount || 0;
      const hasSomethingToAllocate = totalCheque > 0 || totalCredit > 0 || creditReceivedTotal > 0 || bounceReceivedTotal > 0;
      
      if (hasSomethingToAllocate && cashAllocations.length === 0 && chequeAllocations.length === 0 && creditAllocations.length === 0 && creditReceivedAllocations.length === 0 && bounceReceivedAllocations.length === 0) {
        toast.error('Please add at least one allocation before saving');
        setLoading(false);
        return;
      }

      // NOTE: Bill cancellation is now handled directly by driver app
      // The driver selects specific bills and items to cancel, which is sent to backend
      // Backend processes: stock restoration, order amount update, credit ledger update
      // No bifurcation needed here anymore
      console.log('[Save] Bill Cancel processing skipped - handled by driver app');
      
      const data = {
        cashAllocations,
        chequeAllocations,
        creditAllocations,
        previousCredits,
        creditReceivedAllocations,
        bounceReceivedAllocations,
        // NOTE: billCancelledAllocations removed - driver app now handles bill cancellations
        // Backend processes: stock restoration, order amount update, credit ledger update
        // directly from counterSalesCollection.billCancelItems submitted by driver
      };
      
      console.log('[Save] Saving allocations:', data);
      console.log('[Save] Credit Received Count:', creditReceivedAllocations.length);
      console.log('[Save] Bounce Received Count:', bounceReceivedAllocations.length);
      console.log('[Save] Main Cheque Allocations Count:', chequeAllocations.length);
      console.log('[Save] Bill Cancelled - Handled by driver app, not sending from admin');
      console.log('[Save] Credit Received Data:', JSON.stringify(creditReceivedAllocations, null, 2));
      console.log('[Save] Bounce Received Data:', JSON.stringify(bounceReceivedAllocations, null, 2));
      console.log('[Save] Main Cheque Allocations Data:', JSON.stringify(chequeAllocations, null, 2));
      
      const response = await updateCollectionDetails(collectionId, data);
      
      if (response.success) {
        // ============================================
        // SHOW BACKEND WARNINGS (cheque creation failures, etc.)
        // ============================================
        if (response.warnings && response.warnings.length > 0) {
          response.warnings.forEach((warning, idx) => {
            setTimeout(() => {
              toast.error(warning, { duration: 8000, icon: '⚠️' });
            }, idx * 500);
          });
          console.warn('[Save] Backend returned warnings:', response.warnings);
        }

        // ============================================
        // STEP 1: Record Bounce Recovery entries to ChequeManagement
        // ============================================
        if (bounceReceivedAllocations.length > 0) {
          console.log('[BounceRecovery] Processing bounce recovery API calls...');
          for (const allocation of bounceReceivedAllocations) {
            if (allocation.bouncedChequeId && allocation.recoveryData) {
              try {
                const result = await recordBounceRecovery(
                  allocation.bouncedChequeId, 
                  {
                    ...allocation.recoveryData,
                    collectionId: collectionId
                  }
                );
                console.log(`[BounceRecovery] Recorded recovery for cheque ${allocation.bouncedChequeNumber}:`, result);
              } catch (recoveryError) {
                console.error(`[BounceRecovery] Failed to record recovery for cheque ${allocation.bouncedChequeNumber}:`, recoveryError);
                toast.error(`⚠️ Bounce recovery failed for cheque ${allocation.bouncedChequeNumber}: ${recoveryError.message || 'Unknown error'}`, { duration: 8000 });
              }
            }
          }
          console.log('[BounceRecovery] All bounce recovery API calls completed');
        }

        // ============================================
        // STEP 2: Extract and create all cheques in Cheque Management
        // ============================================
        const allCheques = [];
        
        // 1. Cheque Allocations (from main cheque collection)
        console.log(`[Cheque] Processing ${chequeAllocations.length} main cheque allocations`);
        chequeAllocations.forEach((cheque, index) => {
          console.log(`[Cheque] Main Cheque Allocation ${index}:`, {
            chequeNumber: cheque.chequeNumber,
            amount: cheque.amount,
            bankName: cheque.bankName,
            chequeDate: cheque.chequeDate,
            shopName: cheque.shopName
          });
          
          allCheques.push({
            collectionId: collectionId,
            driverId: collection.driverId._id || collection.driverId,
            retailerId: cheque.shopId,
            retailerName: cheque.shopName,
            shopType: cheque.shopType,
            chequeNumber: cheque.chequeNumber,
            chequeDate: cheque.chequeDate,
            depositDate: cheque.chequeDate || new Date(),
            bankName: cheque.bankName,
            amount: cheque.amount,
            status: cheque.status || 'Pending',
            remarks: cheque.remarks || '',
            source: 'Direct Collection'
          });
          console.log(`[OK] Added main cheque ${cheque.chequeNumber} to creation queue`);
        });
        
        // 2. Credit Received Allocations (cheques from credit recovery)
        creditReceivedAllocations.forEach((allocation, index) => {
          console.log(`[Cheque] Credit Allocation ${index}:`, {
            chequeAmount: allocation.chequeAmount,
            chequeNumber: allocation.chequeNumber,
            hasAmount: allocation.chequeAmount > 0,
            hasChequeNumber: !!allocation.chequeNumber,
            willCreate: allocation.chequeAmount > 0 && allocation.chequeNumber
          });
          
          if (allocation.chequeAmount > 0 && allocation.chequeNumber) {
            console.log(`[OK] Creating credit cheque for: ${allocation.chequeNumber}`);
            allCheques.push({
              collectionId: collectionId,
              driverId: collection.driverId._id || collection.driverId,
              retailerId: allocation.shopId,
              retailerName: allocation.shopName,
              shopType: allocation.shopType,
              chequeNumber: allocation.chequeNumber,
              chequeDate: allocation.chequeDate,
              depositDate: allocation.chequeDate || new Date(),
              bankName: allocation.bankName,
              amount: allocation.chequeAmount,
              status: allocation.status || 'Pending',
              remarks: `Credit Received - ${allocation.remarks || ''}`,
              source: 'Credit Recovery'
            });
          } else {
            console.log(`[Skip] Skipping credit allocation ${index}:`, {
              reason: !allocation.chequeAmount ? 'No cheque amount' : 'No cheque number'
            });
          }
        });
        
        // 3. Bounce Received Allocations - SKIPPED HERE
        // Recovery cheques are already created by recordBounceRecovery() API call in STEP 1 above
        // That API properly links the recovery cheque to the parent bounced cheque with:
        // - parentChequeId: links to bounced cheque
        // - isRecoveryCheque: true
        // - bounceRecoveryMethod: 'Cash' or 'Cheque'
        // Creating another cheque here would result in duplicates!
        console.log(`[Cheque] Bounce Received Allocations: ${bounceReceivedAllocations.length} - SKIPPED (already handled by recordBounceRecovery API)`);
        
        console.log('[Cheque] Total cheques to create:', allCheques.length);
        console.log('[Cheque] Breakdown:');
        console.log('  - Main Cheque Allocations:', chequeAllocations.length);
        console.log('  - Credit Received Cheques:', creditReceivedAllocations.filter(a => a.chequeAmount > 0 && a.chequeNumber).length);
        console.log('  - Bounce Received Cheques: 0 (handled by recordBounceRecovery)');
        console.log('[Cheque] All Cheques Details:', JSON.stringify(allCheques, null, 2));
        
        // Cheque creation is now handled ENTIRELY by the backend's autoCreateChequesFromAllocations
        // which runs inside updateCollectionDetails. This prevents the dual-creation duplicate bug
        // where both frontend and backend tried to create the same cheques.
        if (allCheques.length > 0) {
          console.log(`[Cheque] ${allCheques.length} cheques will be auto-created by backend (no frontend creation needed)`);
          toast.success(`All allocations saved successfully! ${allCheques.length} cheque(s) auto-synced to Cheque Management.`);
        } else {
          toast.success('All allocations saved successfully!');
        }

        // NOTE: Expense entries are now created by the backend in updateCollectionDetails
        // This avoids duplicate entries. The backend auto-creates expense when dailyExpenseAmount > 0
        console.log('[Expense] Expense entries handled by backend to avoid duplicates');
        
        // NOTE: Credit Ledger entries are now created by the backend in updateCollectionDetails
        // This avoids duplicate entries. The backend handles:
        // - CREDIT_GIVEN entries for credit allocations
        // - CREDIT_RECEIVED entries for cheque allocations
        // - Credit recovery entries
        console.log('[Ledger] Ledger entries handled by backend to avoid duplicates');

        // Calculate RGB (Bottle) data — using PCS format (boxes.pieces, pack=24)
        // Note: driver app sends emptyBottlesReceived at ROOT level (not inside commonCollection),
        // so always fall back to collection.emptyBottlesReceived to support negative values.
        const _emptyBottlesReceivedForRgb = collection?.commonCollection?.emptyBottlesReceived ?? collection?.emptyBottlesReceived ?? 0;
        if (_emptyBottlesReceivedForRgb !== 0 || collection?.emptyBottlesReturned) {
          const bottlesReceived = _emptyBottlesReceivedForRgb;
          const bottlesReturned = collection.emptyBottlesReturned || 0;
          const netBottles = subtractPcs(bottlesReceived, bottlesReturned);
          
          setRgbData({
            emptyBottlesReceived: bottlesReceived,
            emptyBottlesReturned: bottlesReturned,
            netBottles: netBottles,
            calculated: true
          });
          
          console.log('[RGB] Bottle calculation (pcs format):', {
            received: bottlesReceived,
            returned: bottlesReturned,
            net: netBottles,
            receivedPieces: pcsToTotalPieces(bottlesReceived),
            returnedPieces: pcsToTotalPieces(bottlesReturned)
          });
        }

        // Clear server draft after successful save
        clearDraftFromStorage();
        
        // Show confirmation that draft was cleared
        console.log('[ServerDraft] All data saved and draft cleared - ready for new settlement');
        
        // Navigate back preserving the original collection date so the list filter stays on the right day
        const originalDate = collection.collectionDate
          ? new Date(collection.collectionDate).toLocaleDateString('en-CA')
          : new Date().toLocaleDateString('en-CA');
        navigate('/driver-collections', { state: { filterDate: originalDate } });
      } else {
        toast.error(response.message || 'Failed to save allocations');
      }
    } catch (error) {
      console.error('Error saving allocations:', error);
      toast.error(error.message || 'Failed to save allocations');
    } finally {
      setLoading(false);
    }
  };

  if (!collection) {
    return (
      <div className="flex items-center justify-center h-screen">
        <div className="text-sm text-slate-500">Loading collection details...</div>
      </div>
    );
  }

  const isAlreadySegregated = collection.segregationStatus === 'Fully Segregated';

  // Excel-inspired tabs configuration with shortcuts
  // NOTE: Bill Cancel tab disabled - driver app now handles bill cancellations directly
  const tabs = [
    { id: 'cheque', label: 'CHEQUE', icon: FaFileInvoiceDollar, color: 'blue', shortcut: '1' },
    { id: 'credit', label: 'CREDIT', icon: FaCreditCard, color: 'orange', shortcut: '2' },
    { id: 'creditReceived', label: 'CREDIT RECV', icon: FaCoins, color: 'teal', shortcut: '3' },
    { id: 'bounceReceived', label: 'BOUNCE RECV', icon: FaBan, color: 'purple', shortcut: '4' },
    // { id: 'billCancelled', label: 'BILL CANCEL', icon: FaTimesCircle, color: 'red', shortcut: '5' }, // DISABLED - Driver app handles this
    { id: 'expense', label: 'EXPENSE', icon: FaMoneyBill, color: 'pink', shortcut: '5' },
    { id: 'rgb', label: 'RGB', icon: FaWineBottle, color: 'green', shortcut: '6' }
  ];

  const formatCurrency = (amount) => {
    return `₹${(amount || 0).toLocaleString('en-IN')}`;
  };

  const formatCurrencyNoGrouping = (amount) => {
    const value = Number(amount || 0);
    if (Number.isInteger(value)) {
      return `₹${value}`;
    }
    return `₹${value.toFixed(2).replace(/\.00$/, '')}`;
  };

  const formatDate = (dateStr) => {
    if (!dateStr) return '-';
    const date = new Date(dateStr);
    return date.toLocaleDateString('en-IN', {
      day: '2-digit',
      month: 'short',
      year: '2-digit'
    });
  };

  return (
    <div className={`min-h-screen bg-slate-50 p-3 ${isAlreadySegregated ? 'pt-14' : 'pb-14'}`}>
      {/* Bank name datalist — used by all bank name inputs across all tabs */}
      <datalist id="bank-names-list">
        {BANK_NAMES.map(b => <option key={b} value={b} />)}
      </datalist>
      {/* ✅ ALREADY SUBMITTED WARNING BANNER */}
      {isAlreadySegregated && (
        <div className="fixed top-0 left-0 right-0 bg-slate-800 text-white text-center py-2 z-50 shadow-lg">
          <div className="flex items-center justify-center gap-3">
            <FaCheckCircle className="text-lg" />
            <span className="font-bold">This collection has already been submitted.</span>
            <span className="text-slate-200 text-sm">
              (Submitted on: {collection.segregatedAt ? new Date(collection.segregatedAt).toLocaleDateString('en-IN') : 'Unknown'})
            </span>
            <button
              onClick={() => { setUnlockPassword(''); setUnlockError(''); setShowUnlockModal(true); }}
              className="ml-3 px-3 py-1 bg-amber-500 hover:bg-amber-400 text-slate-900 text-xs font-bold rounded-lg flex items-center gap-1 transition-colors"
            >
              <FaEdit className="text-xs" /> Unlock to Edit
            </button>
          </div>
        </div>
      )}
      
      {/* Unlock to Edit — Password Modal */}
      {showUnlockModal && (
        <div className="fixed inset-0 bg-black/60 flex items-center justify-center z-[9999]" onClick={() => setShowUnlockModal(false)}>
          <div className="bg-white rounded-xl shadow-2xl w-full max-w-sm mx-4 overflow-hidden" onClick={e => e.stopPropagation()}>
            {/* Header */}
            <div className="bg-amber-500 px-5 py-4 flex items-center gap-3">
              <FaEdit className="text-slate-900 text-lg" />
              <div>
                <h3 className="text-slate-900 font-bold text-sm">Unlock Collection for Editing</h3>
                <p className="text-slate-800 text-xs mt-0.5">Enter the admin password to proceed</p>
              </div>
            </div>
            {/* Body */}
            <div className="px-5 py-5 space-y-4">
              <p className="text-xs text-slate-500 bg-amber-50 border border-amber-200 rounded-lg p-3">
                ⚠️ Existing downstream records (cheques, ledger) will <strong>NOT</strong> be reversed — you can correct individual entries after unlocking.
              </p>
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1.5">Password</label>
                <input
                  type="password"
                  autoFocus
                  value={unlockPassword}
                  onChange={e => { setUnlockPassword(e.target.value); setUnlockError(''); }}
                  onKeyDown={async e => {
                    if (e.key === 'Enter') {
                      if (unlockPassword !== '7282') { setUnlockError('Incorrect password. Please try again.'); return; }
                      setUnlockLoading(true);
                      try {
                        await unlockCollection(collectionId);
                        toast.success('Collection unlocked. You can now edit individual entries.');
                        setShowUnlockModal(false);
                        window.location.reload();
                      } catch (err) {
                        toast.error(err?.message || 'Failed to unlock collection');
                      } finally { setUnlockLoading(false); }
                    }
                    if (e.key === 'Escape') setShowUnlockModal(false);
                  }}
                  placeholder="Enter password"
                  className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-amber-400 focus:border-amber-400"
                />
                {unlockError && (
                  <p className="text-red-600 text-xs mt-1.5 font-medium">{unlockError}</p>
                )}
              </div>
            </div>
            {/* Footer */}
            <div className="px-5 py-3 bg-slate-50 border-t border-slate-200 flex justify-end gap-2">
              <button
                onClick={() => setShowUnlockModal(false)}
                className="px-4 py-1.5 text-xs font-semibold text-slate-600 bg-white border border-slate-300 rounded-lg hover:bg-slate-100 transition-colors"
              >
                Cancel
              </button>
              <button
                disabled={unlockLoading}
                onClick={async () => {
                  if (unlockPassword !== '7282') { setUnlockError('Incorrect password. Please try again.'); return; }
                  setUnlockLoading(true);
                  try {
                    await unlockCollection(collectionId);
                    toast.success('Collection unlocked. You can now edit individual entries.');
                    setShowUnlockModal(false);
                    window.location.reload();
                  } catch (err) {
                    toast.error(err?.message || 'Failed to unlock collection');
                  } finally { setUnlockLoading(false); }
                }}
                className="px-4 py-1.5 text-xs font-bold text-slate-900 bg-amber-500 hover:bg-amber-400 rounded-lg transition-colors disabled:opacity-50 flex items-center gap-1.5"
              >
                {unlockLoading ? 'Unlocking…' : <><FaEdit className="text-xs" /> Unlock</>}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Keyboard Shortcuts Help Modal */}
      {showKeyboardHelp && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50" onClick={() => setShowKeyboardHelp(false)}>
          <div className="bg-white rounded-lg border border-slate-200 shadow-xl max-w-md w-full mx-4" onClick={e => e.stopPropagation()}>
            <div className="bg-slate-800 text-white px-4 py-3 flex items-center justify-between rounded-t-lg">
              <h3 className="text-sm font-bold flex items-center gap-2">
                <FaKeyboard /> Keyboard Shortcuts
              </h3>
              <span className="text-xs bg-slate-600 px-2 py-0.5 rounded">Press ESC to close</span>
            </div>
            <div className="p-4 space-y-3">
              <div className="grid grid-cols-2 gap-2 text-xs">
                <div className="flex items-center gap-2 p-2 bg-slate-50 rounded">
                  <kbd className="px-2 py-1 bg-slate-200 rounded font-mono text-xs">F1</kbd>
                  <span>Toggle this help</span>
                </div>
                <div className="flex items-center gap-2 p-2 bg-slate-50 rounded">
                  <kbd className="px-2 py-1 bg-slate-200 rounded font-mono text-xs">Insert</kbd> / <kbd className="px-2 py-1 bg-slate-200 rounded font-mono text-xs">+</kbd>
                  <span>Add new entry</span>
                </div>
                <div className="flex items-center gap-2 p-2 bg-slate-50 rounded">
                  <kbd className="px-2 py-1 bg-slate-200 rounded font-mono text-xs">Enter</kbd>
                  <span>Confirm entry</span>
                </div>
                <div className="flex items-center gap-2 p-2 bg-slate-50 rounded">
                  <kbd className="px-2 py-1 bg-slate-200 rounded font-mono text-xs">Esc</kbd>
                  <span>Cancel / Close</span>
                </div>
                <div className="flex items-center gap-2 p-2 bg-slate-50 rounded">
                  <kbd className="px-2 py-1 bg-slate-200 rounded font-mono text-xs">Tab</kbd>
                  <span>Next field</span>
                </div>
                <div className="flex items-center gap-2 p-2 bg-slate-50 rounded">
                  <kbd className="px-2 py-1 bg-slate-200 rounded font-mono text-xs">Shift+Tab</kbd>
                  <span>Previous field</span>
                </div>
                <div className="flex items-center gap-2 p-2 bg-slate-50 rounded">
                  <kbd className="px-2 py-1 bg-slate-200 rounded font-mono text-xs">↑↓</kbd>
                  <span>Navigate dropdown</span>
                </div>
                <div className="flex items-center gap-2 p-2 bg-slate-50 rounded">
                  <kbd className="px-2 py-1 bg-slate-200 rounded font-mono text-xs">Ctrl+S</kbd>
                  <span>Save & Submit</span>
                </div>
              </div>
              <div className="border-t pt-3">
                <p className="text-xs font-bold text-slate-600 mb-2">Tab Switching:</p>
                <div className="grid grid-cols-3 gap-1 text-xs">
                  <div className="p-1.5 bg-slate-100 rounded text-center"><kbd className="font-mono">Ctrl+1</kbd> Cheque</div>
                  <div className="p-1.5 bg-slate-50 rounded text-center"><kbd className="font-mono">Ctrl+2</kbd> Credit</div>
                  <div className="p-1.5 bg-slate-100 rounded text-center"><kbd className="font-mono">Ctrl+3</kbd> Credit Recv</div>
                  <div className="p-1.5 bg-slate-100 rounded text-center"><kbd className="font-mono">Ctrl+4</kbd> Bounce Recv</div>
                  <div className="p-1.5 bg-slate-100 rounded text-center"><kbd className="font-mono">Ctrl+5</kbd> Expense</div>
                  <div className="p-1.5 bg-slate-100 rounded text-center"><kbd className="font-mono">Ctrl+6</kbd> RGB</div>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Compact Header */}
      <div className="flex items-center justify-between mb-3 pb-2 border-b border-slate-200">
        <div className="flex items-center gap-2">
          <button
            onClick={() => navigate('/driver-collections')}
            className="p-1.5 text-slate-500 hover:text-slate-800 hover:bg-indigo-50/40 rounded"
            tabIndex={-1}
          >
            <FaArrowLeft className="text-xs" />
          </button>
          <div>
            <h1 className="text-base font-bold text-slate-800 flex items-center gap-2">
              <span className="text-indigo-600 mr-1.5">■</span>Collection Bifurcation
              <button
                onClick={() => setShowKeyboardHelp(true)}
                className="text-slate-500 hover:text-slate-700"
                title="Keyboard Shortcuts (F1)"
                tabIndex={-1}
              >
                <FaKeyboard className="text-sm" />
              </button>
            </h1>
            <div className="flex items-center gap-2 text-xs text-slate-500">
              <span className="flex items-center gap-1">
                <FaTruck className="text-slate-400" />
                {collection.driverId?.name || collection.driverName || 'N/A'}
              </span>
              <span className="text-slate-300">|</span>
              <span className="flex items-center gap-1">
                <FaCalendarAlt className="text-slate-400" />
                {new Date(collection.collectionDate || collection.date).toLocaleDateString()}
              </span>
              <span className="text-slate-300">|</span>
              <span className="text-slate-500 font-medium">Press F1 for shortcuts</span>
            </div>
          </div>
        </div>
        
        {isAlreadySegregated ? (
          <div className="flex items-center gap-1 px-2 py-1 bg-slate-100 text-slate-600 rounded border border-slate-300">
            <FaCheckCircle className="text-xs" />
            <span className="text-xs font-bold">Submitted</span>
          </div>
        ) : (
          <div className="flex items-center gap-2">
            {/* Auto-save indicator */}
            {lastAutoSave && !isAlreadySegregated && (
              <div className="text-[10px] text-slate-400 flex items-center gap-1">
                <span className="w-1.5 h-1.5 bg-green-500 rounded-full animate-pulse"></span>
                Auto-saved {Math.floor((Date.now() - lastAutoSave.getTime()) / 1000) < 60 
                  ? 'just now' 
                  : `${Math.floor((Date.now() - lastAutoSave.getTime()) / 60000)}m ago`}
              </div>
            )}
            <div className="text-xs text-slate-400">
              <kbd className="px-1.5 py-0.5 bg-slate-100 rounded text-xs font-mono">Ctrl+S</kbd> to save
            </div>
            <button
              onClick={handleSaveAllAllocations}
              disabled={loading || isAlreadySegregated}
              className={`flex items-center gap-1 px-3 py-1.5 rounded-lg text-xs font-bold ${!isAlreadySegregated && !loading ? 'bg-indigo-600 text-white hover:bg-indigo-700 shadow-sm' : 'bg-slate-300 text-slate-400 cursor-not-allowed'}`}
              tabIndex={-1}
            >
              <FaSave /> {loading ? 'Saving...' : 'Save & Submit'}
            </button>
          </div>
        )}
      </div>

      {/* Quick Stats */}
      <div className="grid grid-cols-6 gap-1.5 mb-3">
        <div className="bg-white border border-slate-200 rounded-lg shadow-sm p-2.5">
          <div className="flex items-center justify-between">
            <div>
              <div className="text-xs text-slate-400 font-bold mb-0.5">TOTAL</div>
              <div className="text-sm font-bold text-slate-800">{formatCurrency((collection.grandTotals?.totalCollected || collection.totalCashCollected || 0) + (collection.grandTotals?.totalChequeCollected || collection.totalChequeReceived || 0) + (collection.grandTotals?.totalCreditGiven || collection.totalCreditGiven || 0))}</div>
            </div>
            <FaMoneyBillWave className="text-slate-400 text-sm" />
          </div>
        </div>
        
        <div className={`bg-white border border-slate-200 rounded-lg shadow-sm p-2.5 ${getRemainingCash() === 0 ? 'text-slate-600' : 'text-slate-600'}`}>
          <div className="flex items-center justify-between">
            <div>
              <div className="text-xs text-slate-400 font-bold mb-0.5">CASH</div>
              <div className="text-sm font-bold">{formatCurrency(collection.grandTotals?.totalCashCollected || collection.totalCashCollected || 0)}</div>
            </div>
            <FaMoneyBillWave className="text-sm" />
          </div>
        </div>
        
        <div className={`bg-white border border-slate-200 rounded-lg shadow-sm p-2.5 ${getRemainingCheque() === 0 ? 'text-slate-600' : 'text-slate-600'}`}>
          <div className="flex items-center justify-between">
            <div>
              <div className="text-xs text-slate-400 font-bold mb-0.5">CHEQUE</div>
              <div className="text-sm font-bold">{formatCurrency(collection.grandTotals?.totalChequeCollected || collection.totalChequeReceived || 0)}</div>
            </div>
            <FaFileInvoiceDollar className="text-sm" />
          </div>
        </div>
        
        <div className={`bg-white border border-slate-200 rounded-lg shadow-sm p-2.5 ${getRemainingCredit() === 0 ? 'text-slate-600' : 'text-slate-600'}`}>
          <div className="flex items-center justify-between">
            <div>
              <div className="text-xs text-slate-400 font-bold mb-0.5">CREDIT</div>
              <div className="text-sm font-bold">{formatCurrency(collection.grandTotals?.totalCreditGiven || collection.totalCreditGiven || 0)}</div>
            </div>
            <FaCreditCard className="text-sm" />
          </div>
        </div>
        
        <div className={`bg-white border border-slate-200 rounded-lg shadow-sm p-2.5 ${(getRemainingCreditReceived() + getRemainingBounceReceived()) === 0 ? 'text-slate-600' : 'text-slate-600'}`}>
          <div className="flex items-center justify-between">
            <div>
              <div className="text-xs text-slate-400 font-bold mb-0.5">CREDIT RECV</div>
              <div className="text-sm font-bold">{formatCurrency((collection.creditReceivedCash || 0) + (collection.creditReceivedCheque || 0) + (collection.bounceReceivedCash || 0) + (collection.bounceReceivedCheque || 0))}</div>
            </div>
            <FaCoins className="text-sm" />
          </div>
        </div>
        
        {((collection?.counterSalesCash || 0) + (collection?.counterSalesCheque || 0) > 0) && (
          <div className="bg-white border border-indigo-200 rounded-lg shadow-sm p-2.5 text-indigo-600">
            <div className="flex items-center justify-between">
              <div>
                <div className="text-xs text-indigo-400 font-bold mb-0.5">CTR SALES</div>
                <div className="text-sm font-bold">{formatCurrency((collection.counterSalesCash || 0) + (collection.counterSalesCheque || 0))}</div>
              </div>
              <FaStore className="text-sm" />
            </div>
          </div>
        )}
      </div>

       {/* Denomination Summary with Edit Option */}
      {(() => {
        // Check if ANY denominations exist (from main collection OR credit/bounce received)
        const allDenoms = getDriverDenominations();
        const hasDenominations = [2000, 500, 200, 100, 50, 20, 10].some(note => (allDenoms[note] || 0) !== 0) || (allDenoms.coins || 0) !== 0;
        return hasDenominations;
      })() && (
        <div className="mb-3 bg-slate-50 border border-slate-200 rounded p-2">
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
            {/* SECTION 1 - Total Cash Denominations */}
            <div className="bg-white border border-slate-200 rounded-lg shadow-sm p-2">
              <div className="flex justify-between items-center mb-1">
                <div className="text-xs font-bold text-slate-600">TOTAL CASH DENOMINATIONS</div>
                {!isAlreadySegregated && (
                  <button
                    onClick={() => {
                      // Show source selection modal first
                      setShowDenominationSourceModal(true);
                    }}
                    className="flex items-center gap-1 px-1.5 py-0.5 bg-indigo-600 text-white text-[10px] rounded-lg hover:bg-indigo-700"
                  >
                    <FaEdit className="text-[10px]" /> Edit
                  </button>
                )}
              </div>
              <div className="flex flex-wrap gap-1.5">
                {[2000, 500, 200, 100, 50, 20, 10].map(noteValue => {
                  // Show denominations from ALL sources (using getDriverDenominations which includes credit/bounce received)
                  const allDenoms = getDriverDenominations();
                  const totalCount = allDenoms[noteValue] || 0;
                  if (totalCount === 0) return null;
                  return (
                    <span key={noteValue} className="text-[10px] bg-slate-100 border border-slate-200 px-1.5 py-0.5 rounded">
                      <span className="font-bold text-slate-800">₹{noteValue}</span>
                      <span className="text-slate-500 ml-1">×{totalCount}</span>
                    </span>
                  );
                })}
                {(() => {
                  // Show coins from ALL sources
                  const allDenoms = getDriverDenominations();
                  const totalCoins = allDenoms.coins || 0;
                  if (totalCoins === 0) return null;
                  return (
                    <span className={`text-[10px] bg-slate-100 border px-1.5 py-0.5 rounded ${totalCoins < 0 ? 'border-red-300 text-red-600' : 'border-slate-200'}`}>
                      <span className={`font-bold ${totalCoins < 0 ? 'text-red-600' : 'text-slate-600'}`}>Coins</span>
                      <span className={`ml-1 ${totalCoins < 0 ? 'text-red-500' : 'text-slate-500'}`}>₹{totalCoins}</span>
                    </span>
                  );
                })()}
              </div>
              {/* Show calculated total */}
              <div className="mt-1 text-[10px] text-slate-500 font-bold">
                Total: ₹{(() => {
                  const allDenoms = getDriverDenominations();
                  const grandTotal = [2000, 500, 200, 100, 50, 20, 10].reduce((sum, note) => sum + (note * (allDenoms[note] || 0)), 0) + (allDenoms.coins || 0);
                  return grandTotal.toLocaleString();
                })()}
              </div>
            </div>
            
            {/* SECTION 2 - Picklist */}
            {collection?.picklistCollection?.cashCollection?.denominations?.length > 0 && (
              <div className="bg-slate-50 border border-slate-200 rounded p-2">
                <div className="text-xs font-bold text-slate-600 mb-1">📦 PICKLIST</div>
                <div className="flex flex-wrap gap-1">
                  {[2000, 500, 200, 100, 50, 20, 10].map(noteValue => {
                    const count = collection.picklistCollection.cashCollection.denominations
                      .filter(d => d.noteValue === noteValue)
                      .reduce((sum, d) => sum + (d.noteCount || 0), 0);
                    if (count === 0) return null;
                    return (
                      <span key={noteValue} className="text-[10px] bg-white border border-slate-200 px-1.5 py-0.5 rounded">
                        ₹{noteValue}×{count}
                      </span>
                    );
                  })}
                  {(collection.picklistCollection.cashCollection.coins || 0) !== 0 && (
                    <span className={`text-[10px] bg-white border px-1.5 py-0.5 rounded ${(collection.picklistCollection.cashCollection.coins || 0) < 0 ? 'border-red-300 text-red-600' : 'border-slate-200'}`}>
                      Coins ₹{collection.picklistCollection.cashCollection.coins}
                    </span>
                  )}
                </div>
                <div className="text-[10px] text-slate-500 font-bold mt-1">
                  Total: ₹{(collection.picklistCollection.cashCollection.denominations.reduce((sum, d) => sum + ((d.noteValue || 0) * (d.noteCount || 0)), 0) + (collection.picklistCollection.cashCollection.coins || 0)).toLocaleString()}
                </div>
                {(() => {
                  const picklistCash = collection.picklistCollection.cashCollection;
                  const picklistDenomTotal = picklistCash.denominations.reduce(
                    (sum, d) => sum + ((d.noteValue || 0) * (d.noteCount || 0)), 0
                  ) + (picklistCash.coins || 0);
                  const cashTotal = collection.grandTotals?.totalCashCollected ?? collection.totalCashCollected ?? 0;
                  const picklistDiff = picklistDenomTotal - cashTotal;

                  return (
                    <div className={`text-[10px] mt-0.5 font-bold ${Math.abs(picklistDiff) > 0.5 ? 'text-red-500' : 'text-slate-400'}`}>
                      CASH total: ₹{Number(cashTotal).toLocaleString()} | Diff: ₹{picklistDiff.toLocaleString()}
                    </div>
                  );
                })()}
              </div>
            )}

            {/* SECTION 3 - Common (Credit + Bounce + Counter Sales) */}
            {(() => {
              // Check for combined cash denominations first (new approach)
              const hasCombined = collection?.commonCollection?.combinedCashDenominations?.length > 0;
              const combinedDenoms = hasCombined ? collection.commonCollection.combinedCashDenominations : [];
              const combinedCoins = hasCombined ? (collection.commonCollection.combinedCashCoins || 0) : 0;
              
              // Fallback to legacy separate denominations
              const legacyCreditDenoms = !hasCombined && collection?.commonCollection?.creditReceivedCashDenominations?.length > 0 
                ? collection.commonCollection.creditReceivedCashDenominations : [];
              const legacyBounceDenoms = !hasCombined && collection?.commonCollection?.bounceReceivedCashDenominations?.length > 0 
                ? collection.commonCollection.bounceReceivedCashDenominations : [];
              const legacyCreditCoins = !hasCombined ? (collection?.commonCollection?.creditReceivedCashCoins || 0) : 0;
              const legacyBounceCoins = !hasCombined ? (collection?.commonCollection?.bounceReceivedCashCoins || 0) : 0;
              
              // Merge legacy denominations
              const commonDenoms = { 2000: 0, 500: 0, 200: 0, 100: 0, 50: 0, 20: 0, 10: 0 };
              let commonCoins = 0;
              
              if (hasCombined) {
                combinedDenoms.forEach(d => {
                  if (commonDenoms.hasOwnProperty(d.noteValue)) {
                    commonDenoms[d.noteValue] += d.noteCount || 0;
                  }
                });
                commonCoins = combinedCoins;
              } else {
                [...legacyCreditDenoms, ...legacyBounceDenoms].forEach(d => {
                  if (commonDenoms.hasOwnProperty(d.noteValue)) {
                    commonDenoms[d.noteValue] += d.noteCount || 0;
                  }
                });
                commonCoins = legacyCreditCoins + legacyBounceCoins;
              }
              
              const hasCommonDenoms = Object.values(commonDenoms).some(v => v !== 0) || commonCoins !== 0;
              if (!hasCommonDenoms) return null;
              
              const creditCash = collection?.commonCollection?.creditReceivedCash || 0;
              const bounceCash = collection?.commonCollection?.bounceReceivedCash || 0;
              const counterCash = collection?.commonCollection?.counterSalesCash || 0;
              const commonDenomTotal = Object.entries(commonDenoms)
                .reduce((sum, [note, count]) => sum + (parseInt(note, 10) * count), 0) + commonCoins;
              const commonSourceTotal = creditCash + bounceCash + counterCash;
              const commonDiff = commonDenomTotal - commonSourceTotal;
              
              return (
                <div className="bg-slate-50 border border-slate-200 rounded p-2">
                  <div className="text-xs font-bold text-slate-600 mb-1">💰 COMMON (Credit + Bounce + Counter Sales)</div>
                  <div className="flex flex-wrap gap-1">
                    {[2000, 500, 200, 100, 50, 20, 10].map(noteValue => {
                      if (commonDenoms[noteValue] === 0) return null;
                      return (
                        <span key={noteValue} className="text-[10px] bg-white border border-slate-200 px-1.5 py-0.5 rounded">
                          ₹{noteValue}×{commonDenoms[noteValue]}
                        </span>
                      );
                    })}
                    {commonCoins !== 0 && (
                      <span className={`text-[10px] bg-white border px-1.5 py-0.5 rounded ${commonCoins < 0 ? 'border-red-300 text-red-600' : 'border-slate-200'}`}>
                        Coins ₹{commonCoins}
                      </span>
                    )}
                  </div>
                  <div className="text-[10px] text-slate-500 font-bold mt-1">
                    Total: ₹{commonDenomTotal.toLocaleString()}
                  </div>
                  <div className="text-[10px] text-slate-400 mt-0.5">
                    Credit: ₹{creditCash.toLocaleString()} | Bounce: ₹{bounceCash.toLocaleString()} | Counter: ₹{counterCash.toLocaleString()}
                  </div>
                  <div className={`text-[10px] mt-0.5 ${Math.abs(commonDiff) > 0.5 ? 'text-red-500' : 'text-slate-400'}`}>
                    Sources total: ₹{commonSourceTotal.toLocaleString()} | Diff: ₹{commonDiff.toLocaleString()}
                  </div>
                </div>
              );
            })()}

          </div>

          {/* Mandatory pre-submit checklist */}
          {!isAlreadySegregated && (
            <div className="mt-3 bg-white border border-amber-200 rounded-lg p-2.5">
              <div className="text-xs font-bold text-amber-700 mb-2">Before Save & Submit, tick all required checks:</div>
              <div className="grid grid-cols-1 md:grid-cols-4 gap-2">
                <label className="flex items-start gap-2 text-xs text-slate-700 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={submitChecklist.verifiedTotalDenominations}
                    onChange={(e) => setSubmitChecklist(prev => ({ ...prev, verifiedTotalDenominations: e.target.checked }))}
                    className="mt-0.5 h-4 w-4 rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
                  />
                  <span>I verified TOTAL CASH DENOMINATIONS</span>
                </label>

                <label className="flex items-start gap-2 text-xs text-slate-700 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={submitChecklist.countedPicklistCash}
                    onChange={(e) => setSubmitChecklist(prev => ({ ...prev, countedPicklistCash: e.target.checked }))}
                    className="mt-0.5 h-4 w-4 rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
                  />
                  <span>I counted PICKLIST cash</span>
                </label>

                <label className="flex items-start gap-2 text-xs text-slate-700 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={submitChecklist.countedCommonCash}
                    onChange={(e) => setSubmitChecklist(prev => ({ ...prev, countedCommonCash: e.target.checked }))}
                    className="mt-0.5 h-4 w-4 rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
                  />
                  <span>I counted COMMON cash (Credit + Bounce + Counter Sales)</span>
                </label>

                <label className="flex items-start gap-2 text-xs text-slate-700 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={submitChecklist.commonCashMatchesSources}
                    onChange={(e) => setSubmitChecklist(prev => ({ ...prev, commonCashMatchesSources: e.target.checked }))}
                    className="mt-0.5 h-4 w-4 rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
                  />
                  <span>COMMON cash matches Credit + Bounce + Counter Sales totals</span>
                </label>
              </div>
            </div>
          )}
        </div>
      )}

      {/* Bill Cancelled Products - Picklist ONLY (exclude Counter Sales) */}
      {(() => {
        // Gather bill cancel items from PICKLIST ONLY - Counter Sales bills should NOT appear here
        const counterSaleSignatures = new Set([
          ...((collection?.counterSalesCollection?.billCancelItems || []) || []),
          ...((collection?.billCancelledAllocations || []) || [])
        ].map((item) => {
          const amount = Number(item?.total ?? item?.cancelledAmount ?? ((item?.quantity || 0) * (item?.price || 0))) || 0;
          const quantity = Number(item?.quantity || 0) || 0;
          const name = String(item?.productName || item?.name || item?.orderNumber || item?.billNumber || '').trim().toLowerCase();
          return `${name}|${quantity}|${amount.toFixed(2)}`;
        }));

        const isCounterSaleSignature = (item) => {
          const amount = Number(item?.total ?? item?.cancelledAmount ?? ((item?.quantity || 0) * (item?.price || 0))) || 0;
          const quantity = Number(item?.quantity || 0) || 0;
          const name = String(item?.productName || item?.name || item?.orderNumber || item?.billNumber || '').trim().toLowerCase();
          return counterSaleSignatures.has(`${name}|${quantity}|${amount.toFixed(2)}`);
        };

        const picklistItems = (collection?.picklistCollection?.billCancelItems || [])
          .filter(item => !isCounterSalesBillCancel(item) && !isCounterSaleSignature(item)); // Exclude counter sales items
        
        // Only use legacy top-level billCancelItems if NO picklist items exist
        // (legacy items are the same data but without orderNumber, causing duplicates)
        const legacyItems = picklistItems.length > 0 ? [] : (collection?.billCancelItems || []).filter(item => {
          // Filter out any items that might be from counter sales
          // Legacy items should be picklist-only (no orderId)
          return item && (item.productName || item.productCode) && !isCounterSalesBillCancel(item) && !isCounterSaleSignature(item);
        });
        
        const allBillCancelItems = [...legacyItems, ...picklistItems];
        
        // Deduplicate by productId+orderId+quantity+price as final safety net
        const seen = new Set();
        const uniqueItems = allBillCancelItems.filter(item => {
          const key = `${item.productId}-${item.orderId || ''}-${item.quantity}-${item.price || 0}`;
          if (seen.has(key)) return false;
          seen.add(key);
          return true;
        });
        
        if (uniqueItems.length === 0) return null;
        
        const totalAmount = uniqueItems.reduce((sum, item) => sum + (item.total || (item.quantity || 0) * (item.price || 0)), 0);

        return (
          <div className="mb-3 bg-white border border-slate-200 rounded-lg shadow-sm overflow-hidden">
            <div className="bg-slate-800 text-white px-3 py-1.5 text-xs font-bold flex justify-between items-center">
              <span>🚫 BILL CANCELLED PRODUCTS (Picklist)</span>
              <span className="bg-white text-slate-700 px-2 py-0.5 rounded text-xs font-bold">
                Total: {formatCurrency(totalAmount)}
              </span>
            </div>
            <div className="p-2">
              <table className="w-full text-xs">
                <thead>
                  <tr className="bg-gradient-to-r from-slate-50 to-slate-100 border-b-2 border-slate-200">
                    <th className="text-left p-1.5 text-[11px] font-semibold text-slate-500 uppercase tracking-wider">#</th>
                    <th className="text-left p-1.5 text-[11px] font-semibold text-slate-500 uppercase tracking-wider">Bill Number</th>
                    <th className="text-left p-1.5 text-[11px] font-semibold text-slate-500 uppercase tracking-wider">Product</th>
                    <th className="text-right p-1.5 text-[11px] font-semibold text-slate-500 uppercase tracking-wider">Qty</th>
                    <th className="text-right p-1.5 text-[11px] font-semibold text-slate-500 uppercase tracking-wider">Price</th>
                    <th className="text-right p-1.5 text-[11px] font-semibold text-slate-500 uppercase tracking-wider">Total</th>
                  </tr>
                </thead>
                <tbody>
                  {uniqueItems.map((item, index) => (
                    <tr key={index} className="border-b border-slate-100 hover:bg-slate-50">
                      <td className="p-1.5 text-slate-500">{index + 1}</td>
                      <td className="p-1.5 font-mono text-xs text-blue-600 font-semibold">{item.orderNumber || item.billNumber || '-'}</td>
                      <td className="p-1.5 font-medium text-slate-700">{item.productName || 'Unknown Product'}</td>
                      <td className="p-1.5 text-right text-slate-600">{item.quantity || 0}</td>
                      <td className="p-1.5 text-right text-slate-600">{formatCurrency((item.total && item.quantity) ? item.total / item.quantity : (item.price || 0))}</td>
                      <td className="p-1.5 text-right font-bold text-slate-800">{formatCurrency(item.total || (item.quantity || 0) * (item.price || 0))}</td>
                    </tr>
                  ))}
                </tbody>
                <tfoot>
                  <tr className="bg-slate-100 font-bold">
                    <td colSpan="5" className="p-1.5 text-right text-slate-600">Grand Total:</td>
                    <td className="p-1.5 text-right text-slate-800">
                      {formatCurrency(getPicklistBillCancelAmount())}
                    </td>
                  </tr>
                </tfoot>
              </table>
            </div>
          </div>
        );
      })()}

      {/* Bill Cancelled Products - Counter Sales */}
      {(() => {
        // Collect counter sales bill cancel items
        let counterItems = [];
        
        // 1. From counter sales collection directly
        if (collection?.counterSalesCollection?.billCancelItems?.length > 0) {
          counterItems = [...counterItems, ...collection.counterSalesCollection.billCancelItems];
        }
        
        // 2. From counter sales orders
        if (collection?.counterSalesCollection?.orders?.length > 0) {
          collection.counterSalesCollection.orders.forEach(order => {
            if (order.billCancelItems?.length > 0) {
              counterItems = [...counterItems, ...order.billCancelItems];
            }
          });
        }
        
        // 3. From root level or picklist collection that are marked as counter sales
        const rootItems = (collection?.billCancelItems || []).filter(item => isCounterSalesBillCancel(item));
        const picklistRootItems = (collection?.picklistCollection?.billCancelItems || []).filter(item => isCounterSalesBillCancel(item));
        
        counterItems = [...counterItems, ...rootItems, ...picklistRootItems];
        
        // Deduplicate by productName+orderId
        const seen = new Set();
        const uniqueItems = counterItems.filter(item => {
          if (!item || (!item.productName && !item.productCode)) return false;
          // Use productName instead of productId as productId might be populated/unpopulated
          const key = `${item.productName}-${item.orderId || item.orderNumber || ''}`;
          if (seen.has(key)) return false;
          seen.add(key);
          return true;
        });
        
        if (uniqueItems.length === 0) return null;
        
        const totalAmount = uniqueItems.reduce((sum, item) => sum + (item.total || (item.quantity || 0) * (item.price || 0)), 0);

        return (
          <div className="mb-3 bg-white border border-slate-200 rounded-lg shadow-sm overflow-hidden">
            <div className="bg-slate-800 text-white px-3 py-1.5 text-xs font-bold flex justify-between items-center">
              <span>🚫 BILL CANCELLED PRODUCTS (Counter Sales)</span>
              <span className="bg-white text-slate-700 px-2 py-0.5 rounded text-xs font-bold">
                Total: {formatCurrency(totalAmount)}
              </span>
            </div>
            <div className="p-2">
              <table className="w-full text-xs">
                <thead>
                  <tr className="bg-gradient-to-r from-slate-50 to-slate-100 border-b-2 border-slate-200">
                    <th className="text-left p-1.5 text-[11px] font-semibold text-slate-500 uppercase tracking-wider">#</th>
                    <th className="text-left p-1.5 text-[11px] font-semibold text-slate-500 uppercase tracking-wider">Bill Number</th>
                    <th className="text-left p-1.5 text-[11px] font-semibold text-slate-500 uppercase tracking-wider">Product</th>
                    <th className="text-right p-1.5 text-[11px] font-semibold text-slate-500 uppercase tracking-wider">Qty</th>
                    <th className="text-right p-1.5 text-[11px] font-semibold text-slate-500 uppercase tracking-wider">Price</th>
                    <th className="text-right p-1.5 text-[11px] font-semibold text-slate-500 uppercase tracking-wider">Total</th>
                  </tr>
                </thead>
                <tbody>
                  {uniqueItems.map((item, index) => (
                    <tr key={index} className="border-b border-slate-100 hover:bg-slate-50">
                      <td className="p-1.5 text-slate-500">{index + 1}</td>
                      <td className="p-1.5 font-mono text-xs text-blue-600 font-semibold">{item.orderNumber || item.billNumber || '-'}</td>
                      <td className="p-1.5 font-medium text-slate-700">{item.productName || 'Unknown Product'}</td>
                      <td className="p-1.5 text-right text-slate-600">{item.quantity || 0}</td>
                      <td className="p-1.5 text-right text-slate-600">{formatCurrency((item.total && item.quantity) ? item.total / item.quantity : (item.price || 0))}</td>
                      <td className="p-1.5 text-right font-bold text-slate-800">{formatCurrency(item.total || (item.quantity || 0) * (item.price || 0))}</td>
                    </tr>
                  ))}
                </tbody>
                <tfoot>
                  <tr className="bg-slate-100 font-bold">
                    <td colSpan="5" className="p-1.5 text-right text-slate-600">Grand Total:</td>
                    <td className="p-1.5 text-right text-slate-800">
                      {formatCurrency(totalAmount)}
                    </td>
                  </tr>
                </tfoot>
              </table>
            </div>
          </div>
        );
      })()}

      {/* Collection Breakdown & Bifurcation Status - MERGED VIEW */}
      <div className="mb-3 bg-white border border-slate-200 rounded-lg shadow-sm overflow-hidden">
        <div className="bg-slate-800 text-white px-3 py-1.5 text-xs font-bold flex justify-between items-center">
          <span>COLLECTION BREAKDOWN & BIFURCATION STATUS</span>
          {!isAlreadySegregated && (
            <button
              onClick={initializeEditSourceForm}
              className="flex items-center gap-1 px-2 py-0.5 bg-white text-slate-800 text-xs rounded hover:bg-slate-100"
              title="Edit source amounts"
            >
              <FaEdit className="text-xs" /> Edit Source
            </button>
          )}
        </div>
        <div className="p-2">
          {/* Picklist Section */}
          {collection.picklistCollection && (
            <div className="mb-3 pb-3 border-b border-slate-200">
              <div className="flex justify-between items-center mb-2">
                <span className="text-xs font-bold text-slate-700 bg-slate-200 px-2 py-0.5 rounded">📦 PICKLIST</span>
                <div className="flex gap-4 items-center">
                  <span className="text-xs text-slate-500 font-bold">
                    Cash: {formatCurrencyNoGrouping(collection.picklistCollection.cashCollection?.totalCash || 0)}
                  </span>
                  <span className="text-xs text-slate-500 font-bold">
                    Rest: {formatCurrencyNoGrouping((() => {
                      const cheque = collection.picklistCollection.chequeAmount || 0;
                      const credit = collection.picklistCollection.creditAmount || 0;
                      const billCancel = getPicklistBillCancelAmount();
                      const totalExpense = collection.commonCollection?.dailyExpenseAmount || collection.dailyExpenseAmount || 0;
                      return cheque + credit + billCancel + totalExpense;
                    })())}
                  </span>
                  <span className="text-xs text-orange-500 font-bold">
                    RODGOD: {formatCurrencyNoGrouping(getPicklistRodgodAmount())}
                  </span>
                  <span className="text-xs text-slate-500 font-bold">Expected: {formatCurrencyNoGrouping(collection.picklistCollection.expectedAmount || 0)}</span>
                </div>
              </div>
              <div className="grid grid-cols-6 gap-2 text-xs mb-2">
                <div className="bg-slate-50 rounded p-1.5 text-center">
                  <div className="text-slate-400 text-[10px]">Cash</div>
                  <div className="font-bold text-slate-700">{formatCurrency(collection.picklistCollection.cashCollection?.totalCash || 0)}</div>
                </div>
                <div className="bg-slate-50 rounded p-1.5 text-center">
                  <div className="text-slate-400 text-[10px]">Cheque</div>
                  <div className="font-bold text-slate-700">{formatCurrency(collection.picklistCollection.chequeAmount || 0)}</div>
                  <div className={`text-[10px] ${getSectionRemaining.picklist?.cheque === 0 ? 'text-green-600' : 'text-orange-600'}`}>
                    {getSectionRemaining.picklist?.cheque === 0 ? '✓' : `${formatCurrency(getSectionRemaining.picklist?.cheque || 0)} left`}
                  </div>
                </div>
                <div className="bg-slate-50 rounded p-1.5 text-center">
                  <div className="text-slate-400 text-[10px]">Credit</div>
                  <div className="font-bold text-slate-700">{formatCurrency(collection.picklistCollection.creditAmount || 0)}</div>
                  <div className={`text-[10px] ${getSectionRemaining.picklist?.credit === 0 ? 'text-green-600' : 'text-orange-600'}`}>
                    {getSectionRemaining.picklist?.credit === 0 ? '✓' : `${formatCurrency(getSectionRemaining.picklist?.credit || 0)} left`}
                  </div>
                </div>
                <div className="bg-slate-50 rounded p-1.5 text-center">
                  <div className="text-slate-400 text-[10px]">Bill Cancel</div>
                  <div className="font-bold text-slate-700">{formatCurrency(getPicklistBillCancelAmount())}</div>
                </div>
                <div className="bg-orange-50 rounded p-1.5 text-center border border-orange-100">
                  <div className="text-orange-500 text-[10px]">RODGOD</div>
                  <div className="font-bold text-orange-700">{formatCurrency(getPicklistRodgodAmount())}</div>
                </div>
                <div className="bg-slate-50 rounded p-1.5 text-center">
                  <div className="text-slate-400 text-[10px]">Total Expenses</div>
                  <div className="font-bold text-slate-700">{formatCurrency(collection.commonCollection?.dailyExpenseAmount || collection.dailyExpenseAmount || 0)}</div>
                </div>
                {/* Picklist Variance = Expected - (BillCancel + Cash + Cheque + Credit + Daily Expenses) */}
                {(() => {
                  const expected = collection.picklistCollection.expectedAmount || 0;
                  const cash = collection.picklistCollection.cashCollection?.totalCash || 0;
                  const cheque = collection.picklistCollection.chequeAmount || 0;
                  const credit = collection.picklistCollection.creditAmount || 0;
                  const billCancel = getPicklistBillCancelAmount();
                  const rodgod = getPicklistRodgodAmount();
                  const dailyExpense = collection.commonCollection?.dailyExpenseAmount || collection.dailyExpenseAmount || 0;
                  const calculatedVariance = expected - (billCancel + rodgod + cash + cheque + credit + dailyExpense);
                  return (
                    <div className={`rounded p-1.5 text-center ${calculatedVariance > 0 ? 'bg-red-50' : calculatedVariance < 0 ? 'bg-green-50' : 'bg-slate-50'}`}>
                      <div className="text-slate-400 text-[10px]">Variance</div>
                      <div className={`font-bold ${calculatedVariance > 0 ? 'text-red-700' : calculatedVariance < 0 ? 'text-green-700' : 'text-slate-500'}`}>
                        {formatCurrency(Math.abs(calculatedVariance))}
                      </div>
                    </div>
                  );
                })()}
              </div>
            </div>
          )}

          {/* Counter Sales Section */}
          {collection.counterSalesCollection && (
            <div className="mb-3 pb-3 border-b border-slate-200">
              <div className="flex justify-between items-center mb-2">
                <span className="text-xs font-bold text-slate-700 bg-slate-200 px-2 py-0.5 rounded">🛒 COUNTER SALES</span>
                <div className="flex gap-4 items-center">
                  <span className="text-xs text-slate-500 font-bold">
                    Total: {formatCurrency(collection.counterSalesCollection.expectedAmount || collection.counterSalesCollection.totalExpected || 0)}
                  </span>
                </div>
              </div>
              
              {/* Counter Sales Breakdown Grid */}
              <div className="grid grid-cols-5 gap-2 text-xs mb-2">
                <div className="bg-slate-50 rounded p-1.5 text-center">
                  <div className="text-slate-400 text-[10px]">Cash</div>
                  <div className="font-bold text-slate-700">{formatCurrency(collection.counterSalesCollection.totalCashCollected || 0)}</div>
                </div>
                <div className="bg-slate-50 rounded p-1.5 text-center">
                  <div className="text-slate-400 text-[10px]">Cheque</div>
                  <div className="font-bold text-slate-700">{formatCurrency(collection.counterSalesCollection.totalChequeCollected || 0)}</div>
                </div>
                <div className="bg-slate-50 rounded p-1.5 text-center">
                  <div className="text-slate-400 text-[10px]">Credit</div>
                  <div className="font-bold text-slate-700">{formatCurrency(collection.counterSalesCollection.totalCreditGiven || 0)}</div>
                </div>
                <div className="bg-slate-50 rounded p-1.5 text-center">
                  <div className="text-slate-400 text-[10px]">Bill Cancel</div>
                  <div className="font-bold text-slate-700">{formatCurrency(getCounterSalesBillCancelAmount())}</div>
                </div>
                {(() => {
                  const expected = collection.counterSalesCollection.expectedAmount || 0;
                  const cash = collection.counterSalesCollection.totalCashCollected || 0;
                  const cheque = collection.counterSalesCollection.totalChequeCollected || 0;
                  const credit = collection.counterSalesCollection.totalCreditGiven || 0;
                  // NOTE: Counter sales bill cancels are EXCLUDED from variance calculation
                  // They represent items that were not sold, so they reduce the expected amount
                  const calculatedVariance = expected - (cash + cheque + credit);
                  return (
                    <div className={`rounded p-1.5 text-center ${calculatedVariance > 0 ? 'bg-red-50' : calculatedVariance < 0 ? 'bg-green-50' : 'bg-slate-50'}`}>
                      <div className="text-slate-400 text-[10px]">Variance</div>
                      <div className={`font-bold ${calculatedVariance > 0 ? 'text-red-700' : calculatedVariance < 0 ? 'text-green-700' : 'text-slate-500'}`}>
                        {formatCurrency(Math.abs(calculatedVariance))}
                      </div>
                    </div>
                  );
                })()}
              </div>
              
              {/* Counter Sales Bills List */}
              {collection.counterSalesCollection.orders && collection.counterSalesCollection.orders.length > 0 ? (
                <div className="space-y-1">
                  {collection.counterSalesCollection.orders.map((order, idx) => {
                    const isExpanded = expandedCounterBills[order._id || idx];
                    const orderTotal = order.expectedAmount || order.totalAmount || (order.items || []).reduce((sum, item) => sum + ((item.quantity || 0) * (item.pricePerUnit || item.price || 0)), 0);
                    
                    return (
                      <div key={order._id || idx} className="border border-slate-200 rounded overflow-hidden">
                        {/* Bill Header - Clickable */}
                        <div 
                          onClick={() => setExpandedCounterBills(prev => ({ ...prev, [order._id || idx]: !prev[order._id || idx] }))}
                          className="flex items-center justify-between p-2 bg-slate-50 hover:bg-slate-100 cursor-pointer"
                        >
                          <div className="flex items-center gap-2">
                            <span className="text-slate-400">
                              {isExpanded ? '▼' : '▶'}
                            </span>
                            <span className="font-mono text-xs font-bold text-blue-600">{order.orderNumber || '-'}</span>
                            <span className="text-xs text-slate-600">{order.customerName || ''}</span>
                          </div>
                          <div className="flex items-center gap-3 text-xs">
                            <span className="font-bold text-slate-700">{formatCurrency(orderTotal)}</span>
                            <span className="text-[10px] text-slate-400">{order.items?.length || 0} items</span>
                          </div>
                        </div>
                        
                        {/* Bill Items - Expandable */}
                        {isExpanded && (
                          <div className="bg-white space-y-2 p-2 border-t border-slate-200">
                            {/* Bill Regular Items */}
                            {order.items && order.items.length > 0 ? (
                              <table className="w-full text-xs">
                                <thead>
                                  <tr className="bg-slate-100 border-b border-slate-200">
                                    <th className="text-left p-1.5 text-[10px] font-semibold text-slate-500 uppercase">#</th>
                                    <th className="text-left p-1.5 text-[10px] font-semibold text-slate-500 uppercase">Product</th>
                                    <th className="text-right p-1.5 text-[10px] font-semibold text-slate-500 uppercase">Qty</th>
                                    <th className="text-right p-1.5 text-[10px] font-semibold text-slate-500 uppercase">Price</th>
                                    <th className="text-right p-1.5 text-[10px] font-semibold text-slate-500 uppercase">Total</th>
                                  </tr>
                                </thead>
                                <tbody>
                                  {order.items.map((item, itemIdx) => (
                                    <tr key={itemIdx} className="border-b border-slate-100">
                                      <td className="p-1.5 text-slate-400">{itemIdx + 1}</td>
                                      <td className="p-1.5 text-slate-700">{item.productName || item.name || '-'}</td>
                                      <td className="p-1.5 text-right text-slate-600">{item.quantity || 0}</td>
                                      <td className="p-1.5 text-right text-slate-600">{formatCurrency(item.pricePerUnit || item.price || 0)}</td>
                                      <td className="p-1.5 text-right font-bold text-slate-700">{formatCurrency((item.quantity || 0) * (item.pricePerUnit || item.price || 0))}</td>
                                    </tr>
                                  ))}
                                </tbody>
                                <tfoot>
                                  <tr className="bg-slate-50 font-bold">
                                    <td colSpan="4" className="p-1.5 text-right text-slate-600 text-[11px]">Bill Total:</td>
                                    <td className="p-1.5 text-right text-slate-800">{formatCurrency(orderTotal)}</td>
                                  </tr>
                                </tfoot>
                              </table>
                            ) : (
                              <div className="p-3 text-center">
                                <div className="text-xs text-slate-400">Bill Amount: {formatCurrency(orderTotal)}</div>
                                <div className="text-[10px] text-slate-300 mt-1">Item details not available for this bill</div>
                              </div>
                            )}
                            
                            {/* Bill Cancelled Items for this Order */}
                            {order.billCancelItems && order.billCancelItems.length > 0 && (
                              <div className="border-t pt-2">
                                <div className="text-xs font-bold text-red-600 mb-1">🚫 Cancelled Items:</div>
                                <table className="w-full text-xs">
                                  <thead>
                                    <tr className="bg-red-50 border-b border-red-200">
                                      <th className="text-left p-1 text-[10px] font-semibold text-red-600 uppercase">#</th>
                                      <th className="text-left p-1 text-[10px] font-semibold text-red-600 uppercase">Product</th>
                                      <th className="text-right p-1 text-[10px] font-semibold text-red-600 uppercase">Qty</th>
                                      <th className="text-right p-1 text-[10px] font-semibold text-red-600 uppercase">Price</th>
                                      <th className="text-right p-1 text-[10px] font-semibold text-red-600 uppercase">Total</th>
                                    </tr>
                                  </thead>
                                  <tbody>
                                    {order.billCancelItems.map((item, itemIdx) => (
                                      <tr key={itemIdx} className="border-b border-red-100 bg-blue-50">
                                        <td className="p-1 text-red-600">{itemIdx + 1}</td>
                                        <td className="p-1 text-red-700 font-semibold">
                                          {item.productName || item.name || '-'}
                                          <span className="ml-1.5 text-xs font-bold text-blue-600">(CS)</span>
                                        </td>
                                        <td className="p-1 text-right text-red-600">{item.quantity || 0}</td>
                                        <td className="p-1 text-right text-red-600">{formatCurrency(item.pricePerUnit || item.price || 0)}</td>
                                        <td className="p-1 text-right font-bold text-red-700">{formatCurrency((item.quantity || 0) * (item.pricePerUnit || item.price || 0))}</td>
                                      </tr>
                                    ))}
                                  </tbody>
                                </table>
                              </div>
                            )}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              ) : (
                <div className="text-xs text-slate-400 text-center py-2">No counter sales bills found</div>
              )}
            </div>
          )}

          {/* Common Section - Credit+Bounce Received & Counter Sales Collection */}
          {((collection?.creditReceivedCash || 0) + (collection?.creditReceivedCheque || 0) > 0 || 
            (collection?.bounceReceivedCash || 0) + (collection?.bounceReceivedCheque || 0) > 0 ||
            (collection?.counterSalesCash || 0) + (collection?.counterSalesCheque || 0) > 0) && (
            <div className="mb-3 pb-3 border-b border-slate-200">
              <div className="flex items-center gap-2 mb-2">
                <span className="text-xs font-bold text-slate-700 bg-slate-200 px-2 py-0.5 rounded">📋 COMMON</span>
              </div>
              <div className="grid grid-cols-2 gap-3">
                {/* Box 1: Credit Received (Picklist Credit + Bounce combined) */}
                {((collection?.creditReceivedCash || 0) + (collection?.creditReceivedCheque || 0) + (collection?.bounceReceivedCash || 0) + (collection?.bounceReceivedCheque || 0)) > 0 && (() => {
                  const creditCash = (collection?.creditReceivedCash || 0);
                  const creditCheque = (collection?.creditReceivedCheque || 0);
                  const bounceCash = (collection?.bounceReceivedCash || 0);
                  const bounceCheque = (collection?.bounceReceivedCheque || 0);
                  const totalCash = creditCash + bounceCash;
                  const totalCheque = creditCheque + bounceCheque;
                  const grandTotal = totalCash + totalCheque;
                  return (
                    <div className="bg-slate-50 border border-slate-200 rounded p-2">
                      <div className="text-xs font-bold text-slate-700 mb-1">💳 CREDIT RECEIVED</div>
                      <div className="text-[10px] text-slate-400 mb-1">(Picklist Credit + Bounce Recovery)</div>
                      <div className="grid grid-cols-2 gap-2 text-xs">
                        <div>Cash: <span className="font-bold">{formatCurrency(totalCash)}</span></div>
                        <div>Cheque: <span className="font-bold">{formatCurrency(totalCheque)}</span></div>
                      </div>
                      {(creditCash + creditCheque > 0 && bounceCash + bounceCheque > 0) && (
                        <div className="grid grid-cols-2 gap-2 text-[10px] text-slate-400 mt-0.5">
                          <div>Credit: {formatCurrency(creditCash + creditCheque)}</div>
                          <div>Bounce: {formatCurrency(bounceCash + bounceCheque)}</div>
                        </div>
                      )}
                      <div className="flex justify-between items-center mt-1 pt-1 border-t border-slate-200">
                        <span className="text-xs font-bold">Total: {formatCurrency(grandTotal)}</span>
                        <span className={`text-xs font-bold ${(getRemainingCreditReceived() + getRemainingBounceReceived()) === 0 ? 'text-green-600' : 'text-orange-600'}`}>
                          {(getRemainingCreditReceived() + getRemainingBounceReceived()) === 0 ? '✓ Done' : `${formatCurrency(getRemainingCreditReceived() + getRemainingBounceReceived())} left`}
                        </span>
                      </div>
                    </div>
                  );
                })()}
                {/* Box 2: Counter Sales Collection */}
                {(collection?.counterSalesCash || 0) + (collection?.counterSalesCheque || 0) > 0 && (
                  <div className="bg-indigo-50 border border-indigo-200 rounded p-2">
                    <div className="text-xs font-bold text-indigo-700 mb-1">🏪 COUNTER SALES COLLECTION</div>
                    <div className="grid grid-cols-2 gap-2 text-xs">
                      <div>Cash: <span className="font-bold">{formatCurrency(collection?.counterSalesCash || 0)}</span></div>
                      <div>Cheque: <span className="font-bold">{formatCurrency(collection?.counterSalesCheque || 0)}</span></div>
                    </div>
                    <div className="mt-1 pt-1 border-t border-indigo-200">
                      <span className="text-xs font-bold">Total: {formatCurrency((collection?.counterSalesCash || 0) + (collection?.counterSalesCheque || 0))}</span>
                    </div>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* Overall Bifurcation Status */}
          <div className={`text-center py-2 rounded ${isFullyBifurcated() ? 'bg-slate-100' : 'bg-slate-200'}`}>
            <span className={`text-xs font-bold ${isFullyBifurcated() ? 'text-slate-600' : 'text-slate-700'}`}>
              {isFullyBifurcated() ? '✓ All amounts bifurcated - Ready to Submit' : '⚠ Pending bifurcation - Complete all sections'}
            </span>
          </div>
        </div>
      </div>

      {/* Settlement Driver Stats (RGB/Cash Short-More + Sales) */}
      {(() => {
        const stats = settlementDriverStats;
        if (!stats) return null;

        const dayRgb = Number(stats.totalDayWiseShort || 0);
        const cumulativeRgb = Number(stats.latestCumulativeShort || 0);
        const dayCash = Number(stats.totalCashShortMore || 0);
        const cumulativeCash = Number(stats.cumulativeCashShortMore || 0);

        const salesQty = getSalesQtyBreakdown(collection, stats);
        const picklistSold = Number(salesQty.picklistSold || 0);
        const picklistBillCancel = Number(salesQty.picklistBillCancel || 0);
        const counterSold = Number(salesQty.counterSold || 0);
        const counterBillCancel = Number(salesQty.counterBillCancel || 0);
        const totalNet = Number(salesQty.totalNet || 0);

        const fmtQty = (value) => Number(value || 0).toLocaleString('en-IN', { maximumFractionDigits: 2 });
        const fmtCash = (value) => {
          const abs = Math.abs(Number(value || 0));
          return `${Number(value || 0) < 0 ? '-₹' : '₹'}${abs.toLocaleString('en-IN', { maximumFractionDigits: 2 })}`;
        };

        return (
          <div className="mb-3 bg-white border border-slate-200 rounded-lg shadow-sm overflow-hidden">
            <div className="bg-slate-800 text-white px-3 py-1.5 text-xs font-bold">SETTLEMENT DRIVER STATS (SAME DATE)</div>
            <div className="p-2 grid grid-cols-3 gap-2">
              <div className="bg-slate-50 border border-slate-200 rounded p-2 text-xs">
                <div className="text-slate-500 font-semibold mb-1">RGB SHORT / MORE</div>
                <div className="flex justify-between"><span>Day</span><span className="font-bold">{fmtQty(dayRgb)}</span></div>
                <div className="flex justify-between"><span>Cumulative</span><span className="font-bold">{fmtQty(cumulativeRgb)}</span></div>
              </div>
              <div className="bg-slate-50 border border-slate-200 rounded p-2 text-xs">
                <div className="text-slate-500 font-semibold mb-1">CASH SHORT / MORE</div>
                <div className="flex justify-between"><span>Day</span><span className="font-bold">{fmtCash(dayCash)}</span></div>
                <div className="flex justify-between"><span>Cumulative</span><span className="font-bold">{fmtCash(cumulativeCash)}</span></div>
              </div>
              <div className="bg-slate-50 border border-slate-200 rounded p-2 text-xs">
                <div className="text-slate-500 font-semibold mb-1">SALES (QTY)</div>
                {salesQty.hasOverride && (
                  <div className="mb-1 text-[10px] text-indigo-600 font-semibold">Edited (override)</div>
                )}
                <div className="flex justify-between"><span>Picklist</span><span className="font-bold">{fmtQty(picklistSold)}</span></div>
                <div className="flex justify-between"><span>Picklist BC</span><span className="font-bold">{fmtQty(picklistBillCancel)}</span></div>
                <div className="flex justify-between"><span>Counter</span><span className="font-bold">{fmtQty(counterSold)}</span></div>
                <div className="flex justify-between"><span>Counter BC</span><span className="font-bold">{fmtQty(counterBillCancel)}</span></div>
                <div className="mt-1 pt-1 border-t border-slate-200 flex justify-between"><span className="font-semibold">Net Total</span><span className="font-bold">{fmtQty(totalNet)}</span></div>
              </div>
            </div>
          </div>
        );
      })()}

      

      {/* Tab Navigation with Keyboard Shortcuts */}
      <div className="flex overflow-x-auto border-b border-slate-200 mb-3">
        {tabs.map((tab) => {
          const Icon = tab.icon;
          const isActive = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              onClick={() => { setActiveTab(tab.id); setIsAddingNew(false); }}
              className={`flex items-center gap-1.5 px-3 py-2 text-xs font-bold whitespace-nowrap border-b-2 -mb-px ${
                isActive
                  ? 'bg-indigo-600 text-white rounded-lg'
                  : 'text-slate-600 border-transparent hover:bg-slate-50'
              }`}
              tabIndex={-1}
              title={`Ctrl+${tab.shortcut}`}
            >
              <Icon className={isActive ? 'text-white' : 'text-slate-400'} />
              <span>{tab.label}</span>
              <kbd className="ml-1 px-1 bg-slate-200 rounded text-[10px] font-mono text-slate-500">{tab.shortcut}</kbd>
            </button>
          );
        })}
      </div>

      {/* Tab Content */}
      <div className="bg-white border border-slate-200 rounded-lg shadow-sm" ref={tableContainerRef}>
        {/* Cheque Tab */}
        {activeTab === 'cheque' && (
          <div>
            <div className="flex justify-between items-center p-2 border-b border-slate-200">
              <div>
                <div className="text-sm font-bold text-slate-800"><span className="text-indigo-600 mr-1.5">&#9632;</span> Cheque Allocations</div>
                <div className="text-xs text-slate-400 flex items-center gap-2 flex-wrap">
                  <span>Total: {formatCurrency(collection?.totalChequeReceived || 0)}</span>
                  <span className="text-slate-200">│</span>
                  {collection?.picklistCollection && (getSectionRemaining.picklist?.cheque || 0) > 0 && (
                    <span className="px-1.5 py-0.5 rounded bg-slate-200 text-slate-700 font-medium">
                      Picklist: ₹{(getSectionRemaining.picklist?.cheque || 0).toLocaleString()}
                    </span>
                  )}
                  {collection?.counterSalesCollection && (getSectionRemaining.counterSales?.cheque || 0) > 0 && (
                    <span className="px-1.5 py-0.5 rounded bg-slate-200 text-slate-700 font-medium">
                      Counter: ₹{(getSectionRemaining.counterSales?.cheque || 0).toLocaleString()}
                    </span>
                  )}
                  {getRemainingCheque() === 0 && (
                    <span className="px-1.5 py-0.5 rounded bg-green-100 text-green-700 font-bold">✓ Complete</span>
                  )}
                  <span className="text-slate-200">│</span>
                  <span className="text-slate-400">Press <kbd className="px-1 bg-slate-200 rounded font-mono text-[10px]">+</kbd> to add</span>
                </div>
              </div>
              {!isAlreadySegregated && !isAddingNew && (
                <button
                  onClick={startAddingNewEntry}
                  className="flex items-center gap-1 px-2 py-1 bg-indigo-600 text-white text-xs font-bold rounded-lg hover:bg-indigo-700"
                  tabIndex={-1}
                >
                  <FaPlus /> Add (Insert)
                </button>
              )}
            </div>

            {/* Inline Add Row for Cheque */}
            {isAddingNew && activeTab === 'cheque' && (
              <div className="bg-slate-50 border-b-2 border-indigo-200 p-2">
                <div className="flex items-center gap-2 mb-2">
                  <FaPlus className="text-slate-500" />
                  <span className="text-xs font-bold text-slate-700">Adding New Cheque</span>
                  <span className="text-xs text-slate-400 ml-2">Tab to move, Enter to save, Esc to cancel</span>
                </div>
                <div className="grid grid-cols-12 gap-2">
                   {/* Date */}
                  <div className="col-span-2">
                    <input
                      ref={firstInputRef}
                      type="date"
                      value={chequeForm.chequeDate}
                      onChange={(e) => setChequeForm({ ...chequeForm, chequeDate: limitDateYear(e.target.value) })}
                      onKeyDown={(e) => handleInlineFormKeyDown(e, handleAddCheque)}
                      className="w-full border border-slate-200 rounded-lg px-2 py-1.5 text-xs focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
                    />
                  </div>
                  {/* Bank */}
                  <div className="col-span-2">
                    <input
                      type="text"
                      list="bank-names-list"
                      value={chequeForm.bankName}
                      onChange={(e) => setChequeForm({ ...chequeForm, bankName: e.target.value })}
                      onKeyDown={(e) => handleInlineFormKeyDown(e, handleAddCheque)}
                      className="w-full border border-slate-200 rounded-lg px-2 py-1.5 text-xs focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
                      placeholder="Bank name"
                    />
                  </div>
                   {/* Cheque Number */}
                  <div className="col-span-2">
                    <input
                      type="text"
                      inputMode="numeric"
                      pattern="[0-9]*"
                      value={chequeForm.chequeNumber}
                      onChange={(e) => setChequeForm({ ...chequeForm, chequeNumber: e.target.value.replace(/\D/g, '').slice(0, 6) })}
                      onKeyDown={(e) => handleInlineFormKeyDown(e, handleAddCheque)}
                      className="w-full border border-slate-200 rounded-lg px-2 py-1.5 text-xs focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
                      placeholder="6-digit cheque #"
                      maxLength={6}
                    />
                  </div>
                  
                 
                  {/* Amount */}
                  <div className="col-span-1">
                    <input
                      type="number"
                      value={chequeForm.amount}
                      onChange={(e) => setChequeForm({ ...chequeForm, amount: e.target.value })}
                      onKeyDown={(e) => handleInlineFormKeyDown(e, handleAddCheque)}
                      className="w-full border border-slate-200 rounded-lg px-2 py-1.5 text-xs focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
                      placeholder="₹"
                    />
                  </div>
                  {/* Shop Name */}
                  <div className="col-span-3 relative">
                    <input
                      type="text"
                      value={shopSearchTerm || chequeForm.shopName}
                      onChange={(e) => {
                        const value = e.target.value;
                        setShopSearchTerm(value);
                        setChequeForm({ ...chequeForm, shopName: value });
                        setSelectedShopIndex(0);
                      }}
                      onFocus={() => shopSearchTerm && setShowShopDropdown(true)}
                      onKeyDown={(e) => handleShopSearchKeyDown(e, 'cheque')}
                      className="w-full border border-slate-200 rounded-lg px-2 py-1.5 text-xs focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
                      placeholder="Shop name (type to search)"
                    />
                    {showShopDropdown && filteredShops.length > 0 && (
                      <div className="absolute z-20 w-full bg-white border border-slate-300 rounded mt-1 max-h-32 overflow-y-auto shadow-lg">
                        {filteredShops.map((shop, idx) => (
                          <div
                            key={shop._id}
                            onClick={() => handleSelectShop(shop, 'cheque')}
                            className={`px-2 py-1.5 cursor-pointer text-xs border-b border-slate-200 ${idx === selectedShopIndex ? 'bg-slate-100' : 'hover:bg-indigo-50/40'}`}
                          >
                            <div className="font-medium">{shop.shopName || shop.name}</div>
                            <div className="text-slate-400">{shop.phone} • {shop.type}</div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                  {/* Bill Type - Disabled, always Picklist */}
                  <div className="col-span-1">
                    <select
                      value="Picklist"
                      disabled
                      className="w-full border border-slate-200 rounded-lg px-1 py-1.5 text-xs bg-slate-200 text-slate-500 cursor-not-allowed"
                    >
                      <option value="Picklist">Picklist</option>
                    </select>
                  </div>
                 
                  {/* Actions */}
                  <div className="col-span-1 flex items-center gap-1">
                    <button
                      onClick={handleAddCheque}
                      className="p-1.5 bg-indigo-600 text-white rounded-lg hover:bg-indigo-700"
                      title="Add (Enter)"
                      tabIndex={-1}
                    >
                      <FaCheck className="text-xs" />
                    </button>
                    <button
                      onClick={cancelAddingNewEntry}
                      className="p-1.5 bg-slate-400 text-white rounded-lg hover:bg-slate-500"
                      title="Cancel (Esc)"
                      tabIndex={-1}
                    >
                      <FaTimes className="text-xs" />
                    </button>
                  </div>
                </div>
              </div>
            )}

            {chequeAllocations.length === 0 && !isAddingNew ? (
              <div className="text-center py-8">
                <FaFileInvoiceDollar className="text-3xl mx-auto mb-2 text-slate-200" />
                <p className="text-sm text-slate-400">No cheque allocations</p>
                <p className="text-xs text-slate-500 mt-1">Press <kbd className="px-1.5 py-0.5 bg-slate-100 rounded">+</kbd> or <kbd className="px-1.5 py-0.5 bg-slate-100 rounded">Insert</kbd> to add</p>
              </div>
            ) : chequeAllocations.length > 0 && (
              <div className="overflow-x-auto">
                <div className="grid grid-cols-12 gap-1 px-2 py-2 bg-gradient-to-r from-slate-50 to-slate-100 border-b-2 border-slate-200 text-[11px] font-semibold text-slate-500 uppercase tracking-wider">
                  <div className="col-span-3">SHOP</div>
                  <div className="col-span-1">SECTION</div>
                  <div className="col-span-2">CHEQUE NO</div>
                  <div className="col-span-2">BANK</div>
                  <div className="col-span-2">DATE</div>
                  <div className="col-span-1">AMOUNT</div>
                  <div className="col-span-1">ACTION</div>
                </div>
                {chequeAllocations.map((item) => (
                  editingRowId === item._id ? (
                    /* ── EDIT MODE ROW ────────────────────────────────────── */
                    <div key={item.id} className="grid grid-cols-12 gap-1 px-2 py-2 border-b border-amber-200 bg-amber-50">
                      <div className="col-span-3 text-xs">
                        <div className="font-medium text-slate-800">{item.shopName}</div>
                        <div className="text-slate-400">{item.shopType || 'N/A'}</div>
                      </div>
                      <div className="col-span-1">
                        <span className="text-xs px-1.5 py-0.5 rounded bg-slate-100 text-slate-700">
                          {item.billReference?.type?.charAt(0) || 'N'}
                        </span>
                      </div>
                      <div className="col-span-2">
                        <input
                          type="text"
                          value={editRowData.chequeNumber || ''}
                          onChange={e => setEditRowData({ ...editRowData, chequeNumber: e.target.value })}
                          className="w-full border border-amber-300 rounded px-1 py-0.5 text-xs font-mono focus:ring-1 focus:ring-amber-400"
                          placeholder="Cheque #"
                          maxLength={6}
                        />
                      </div>
                      <div className="col-span-2">
                        <input
                          type="text"
                          value={editRowData.bankName || ''}
                          onChange={e => setEditRowData({ ...editRowData, bankName: e.target.value })}
                          list="bank-names-list"
                          className="w-full border border-amber-300 rounded px-1 py-0.5 text-xs focus:ring-1 focus:ring-amber-400"
                          placeholder="Bank"
                        />
                      </div>
                      <div className="col-span-1">
                        <input
                          type="date"
                          value={editRowData.chequeDate || ''}
                          onChange={e => setEditRowData({ ...editRowData, chequeDate: limitDateYear(e.target.value) })}
                          className="w-full border border-amber-300 rounded px-1 py-0.5 text-[10px] focus:ring-1 focus:ring-amber-400"
                        />
                      </div>
                      <div className="col-span-1">
                        <input
                          type="number"
                          value={editRowData.amount || ''}
                          onChange={e => setEditRowData({ ...editRowData, amount: e.target.value })}
                          className="w-full border border-amber-300 rounded px-1 py-0.5 text-xs focus:ring-1 focus:ring-amber-400"
                          placeholder="Amt"
                          min="0"
                        />
                      </div>
                      <div className="col-span-2 flex gap-1 items-center">
                        <button
                          onClick={() => handleSaveEditRow('cheque')}
                          disabled={isSavingRow}
                          className="px-2 py-0.5 bg-green-600 text-white rounded text-xs hover:bg-green-700 disabled:opacity-50 flex items-center gap-0.5"
                          title="Save changes"
                        >
                          {isSavingRow ? <FaSpinner className="animate-spin text-[10px]" /> : <FaCheck className="text-[10px]" />}
                          Save
                        </button>
                        <button
                          onClick={() => { setEditingRowId(null); setEditRowData({}); }}
                          className="px-1.5 py-0.5 bg-slate-400 text-white rounded text-xs hover:bg-slate-500"
                          title="Cancel"
                        >
                          <FaTimes className="text-[10px]" />
                        </button>
                      </div>
                    </div>
                  ) : (
                    /* ── NORMAL VIEW ROW ──────────────────────────────────── */
                    <div key={item.id} className="grid grid-cols-12 gap-1 px-2 py-1.5 border-b border-slate-200 hover:bg-indigo-50/40">
                      <div className="col-span-3 text-xs">
                        <div className="font-medium text-slate-800">{item.shopName}</div>
                        <div className="text-slate-400">{item.shopType || 'N/A'}</div>
                      </div>
                      <div className="col-span-1">
                        <span className={`text-xs px-1.5 py-0.5 rounded ${
                          item.billReference?.type === 'Picklist' ? 'bg-slate-100 text-slate-700' :
                          item.billReference?.type === 'Manual' ? 'bg-slate-100 text-slate-700' :
                          'bg-slate-100 text-slate-700'
                        }`}>
                          {item.billReference?.type?.charAt(0) || 'N'}
                        </span>
                      </div>
                      <div className="col-span-2 text-xs font-mono text-slate-800">{item.chequeNumber}</div>
                      <div className="col-span-2 text-xs text-slate-600">{item.bankName || '-'}</div>
                      <div className="col-span-2 text-xs text-slate-600">
                        {item.chequeDate ? new Date(item.chequeDate).toLocaleDateString('en-IN', { day: '2-digit', month: 'short' }) : '-'}
                      </div>
                      <div className="col-span-1 text-xs font-bold text-slate-800">{formatCurrency(item.amount)}</div>
                      <div className="col-span-1 flex items-center gap-0.5">
                        {!isAlreadySegregated && item._id && (
                          <button
                            onClick={() => {
                              setEditingRowId(item._id);
                              setEditRowData({
                                chequeNumber: item.chequeNumber || '',
                                bankName: item.bankName || '',
                                chequeDate: item.chequeDate ? item.chequeDate.slice(0, 10) : '',
                                amount: item.amount || ''
                              });
                            }}
                            className="text-blue-500 hover:text-blue-700 p-0.5"
                            title="Edit this entry"
                            tabIndex={-1}
                          >
                            <FaEdit className="text-xs" />
                          </button>
                        )}
                        {!isAlreadySegregated && (
                          <button
                            onClick={() => handleDeleteCheque(item.id)}
                            className="text-slate-500 hover:text-slate-700 p-1"
                            title="Delete"
                            tabIndex={-1}
                          >
                            <FaTrash className="text-xs" />
                          </button>
                        )}
                      </div>
                    </div>
                  )
                ))}
              </div>
            )}
          </div>
        )}

        {/* Credit Tab */}
        {activeTab === 'credit' && (
          <div>
            <div className="flex justify-between items-center p-2 border-b border-slate-200">
              <div>
                <div className="text-sm font-bold text-slate-800"><span className="text-indigo-600 mr-1.5">&#9632;</span> Credit Allocations</div>
                <div className="text-xs text-slate-400 flex items-center gap-2 flex-wrap">
                  <span>Total: {formatCurrency(collection?.totalCreditGiven || 0)}</span>
                  <span className="text-slate-200">│</span>
                  {collection?.picklistCollection && (getSectionRemaining.picklist?.credit || 0) > 0 && (
                    <span className="px-1.5 py-0.5 rounded bg-slate-200 text-slate-700 font-medium">
                      Picklist: ₹{(getSectionRemaining.picklist?.credit || 0).toLocaleString()}
                    </span>
                  )}
                  {collection?.counterSalesCollection && (getSectionRemaining.counterSales?.credit || 0) > 0 && (
                    <span className="px-1.5 py-0.5 rounded bg-slate-200 text-slate-700 font-medium">
                      Counter: ₹{(getSectionRemaining.counterSales?.credit || 0).toLocaleString()}
                    </span>
                  )}
                  {getRemainingCredit() === 0 && (
                    <span className="px-1.5 py-0.5 rounded bg-green-100 text-green-700 font-bold">✓ Complete</span>
                  )}
                  <span className="text-slate-200">│</span>
                  <span className="text-slate-400">Press <kbd className="px-1 bg-slate-200 rounded font-mono text-[10px]">+</kbd> to add</span>
                </div>
              </div>
              {!isAlreadySegregated && !isAddingNew && (
                <button
                  onClick={startAddingNewEntry}
                  className="flex items-center gap-1 px-2 py-1 bg-indigo-600 text-white text-xs font-bold rounded-lg hover:bg-indigo-700"
                  tabIndex={-1}
                >
                  <FaPlus /> Add (Insert)
                </button>
              )}
            </div>

            {/* Driver Credit Limit Banner */}
            {driverCreditInfo && !driverCreditInfo.isUnlimited && (
              <div className={`mx-2 mt-2 px-3 py-2 rounded-lg border text-xs flex items-center justify-between ${
                (() => {
                  const sessionNonPremium = creditAllocations
                    .filter(a => !a.isPremium)
                    .reduce((s, a) => s + ((parseFloat(a.creditAmount) || 0) - (parseFloat(a.receivedAmount) || 0)), 0);
                  const sessionReceived = (creditReceivedAllocations || [])
                    .reduce((s, a) => s + (parseFloat(a.amount) || 0), 0);
                  const eff = (driverCreditInfo.availableCredit || 0) - sessionNonPremium + sessionReceived;
                  return eff <= 0 ? 'bg-red-50 border-red-300 text-red-700' : eff < driverCreditInfo.creditLimit * 0.2 ? 'bg-amber-50 border-amber-300 text-amber-700' : 'bg-blue-50 border-blue-200 text-blue-700';
                })()
              }`}>
                <div className="flex items-center gap-3">
                  <span className="font-bold">Credit Limit: ₹{driverCreditInfo.creditLimit.toLocaleString()}</span>
                  <span>Outstanding: ₹{driverCreditInfo.totalNonPremiumOutstanding.toLocaleString()}</span>
                  <span className="font-bold">
                    Available: ₹{Math.max(0, 
                      (driverCreditInfo.availableCredit || 0) - 
                      creditAllocations.filter(a => !a.isPremium).reduce((s, a) => s + ((parseFloat(a.creditAmount) || 0) - (parseFloat(a.receivedAmount) || 0)), 0) +
                      (creditReceivedAllocations || []).reduce((s, a) => s + (parseFloat(a.amount) || 0), 0)
                    ).toLocaleString()}
                  </span>
                </div>
                <span className="text-[10px] opacity-70">Non-premium stores only | Premium stores = unlimited</span>
              </div>
            )}

            {/* Inline Add Row for Credit */}
            {isAddingNew && activeTab === 'credit' && (
              <div className="bg-slate-50 border-b-2 border-indigo-200 p-3">
                <div className="flex items-center justify-between mb-3">
                  <div className="flex items-center gap-2">
                    <FaPlus className="text-slate-500" />
                    <span className="text-sm font-bold text-slate-700">Adding New Credit</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      onClick={handleAddCredit}
                      className="flex items-center gap-1 px-3 py-1.5 bg-indigo-600 text-white rounded-lg hover:bg-indigo-700 text-xs font-bold"
                      title="Save (Enter)"
                    >
                      <FaCheck /> Save
                    </button>
                    <button
                      onClick={cancelAddingNewEntry}
                      className="flex items-center gap-1 px-3 py-1.5 bg-slate-400 text-white rounded-lg hover:bg-slate-500 text-xs font-bold"
                      title="Cancel (Esc)"
                    >
                      <FaTimes /> Cancel
                    </button>
                  </div>
                </div>
                
                {/* Row 1: Invoice, Shop, Amount, Bill Type, Remarks */}
                <div className="grid grid-cols-12 gap-2 mb-2">
                  {/* Invoice Number */}
                  <div className="col-span-2">
                    <label className="block text-[11px] font-semibold text-slate-500 uppercase tracking-wider mb-1">Invoice # *</label>
                    <input
                      ref={firstInputRef}
                      type="text"
                      value={creditForm.invoiceNumber}
                      onChange={(e) => setCreditForm({ ...creditForm, invoiceNumber: e.target.value })}
                      onKeyDown={(e) => handleInlineFormKeyDown(e, handleAddCredit)}
                      className="w-full border border-slate-200 rounded-lg px-2 py-1.5 text-xs focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
                      placeholder="Invoice number"
                    />
                  </div>
                  {/* Shop Name */}
                  <div className="col-span-3 relative">
                    <label className="block text-[11px] font-semibold text-slate-500 uppercase tracking-wider mb-1">Shop Name *</label>
                    <input
                      type="text"
                      value={shopSearchTerm || creditForm.shopName}
                      onChange={(e) => {
                        const value = e.target.value;
                        setShopSearchTerm(value);
                        setCreditForm({ ...creditForm, shopName: value });
                        setSelectedShopIndex(0);
                      }}
                      onFocus={() => shopSearchTerm && setShowShopDropdown(true)}
                      onKeyDown={(e) => handleShopSearchKeyDown(e, 'credit')}
                      className="w-full border border-slate-200 rounded-lg px-2 py-1.5 text-xs focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
                      placeholder="Type to search shop..."
                    />
                    {showShopDropdown && filteredShops.length > 0 && (
                      <div className="absolute z-20 w-full bg-white border border-slate-300 rounded mt-1 max-h-32 overflow-y-auto shadow-lg">
                        {filteredShops.map((shop, idx) => (
                          <div
                            key={shop._id}
                            onClick={() => handleSelectShop(shop, 'credit')}
                            className={`px-2 py-1.5 cursor-pointer text-xs border-b border-slate-200 ${idx === selectedShopIndex ? 'bg-slate-100' : 'hover:bg-indigo-50/40'}`}
                          >
                            <div className="font-medium">
                              {shop.shopName || shop.name}
                              {shop.isPremium && <span className="ml-1 text-[9px] bg-amber-100 text-amber-700 px-1 rounded font-bold">⭐ Premium</span>}
                            </div>
                            <div className="text-slate-400">{shop.phone} • {shop.type}</div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                  {/* Credit Amount */}
                  <div className="col-span-2">
                    <label className="block text-[11px] font-semibold text-slate-500 uppercase tracking-wider mb-1">Amount *</label>
                    <input
                      type="number"
                      value={creditForm.creditAmount}
                      onChange={(e) => setCreditForm({ ...creditForm, creditAmount: e.target.value })}
                      onKeyDown={(e) => handleInlineFormKeyDown(e, handleAddCredit)}
                      className="w-full border border-slate-200 rounded-lg px-2 py-1.5 text-xs focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
                      placeholder="Credit ₹"
                    />
                  </div>
                  {/* Bill Type - Only Picklist */}
                  <div className="col-span-2">
                    <label className="block text-[11px] font-semibold text-slate-500 uppercase tracking-wider mb-1">Bill Type</label>
                    <select
                      value={creditForm.billType}
                      onChange={(e) => setCreditForm({ ...creditForm, billType: e.target.value })}
                      className="w-full border border-slate-200 rounded-lg px-2 py-1.5 text-xs focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
                    >
                      <option value="Picklist">Picklist</option>
                      {/* Counter Sales & Manual excluded */}
                    </select>
                  </div>
                  {/* Remarks */}
                  <div className="col-span-3">
                    <label className="block text-[11px] font-semibold text-slate-500 uppercase tracking-wider mb-1">Remarks</label>
                    <input
                      type="text"
                      value={creditForm.remarks}
                      onChange={(e) => setCreditForm({ ...creditForm, remarks: e.target.value })}
                      onKeyDown={(e) => handleInlineFormKeyDown(e, handleAddCredit)}
                      className="w-full border border-slate-200 rounded-lg px-2 py-1.5 text-xs focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
                      placeholder="Optional notes"
                    />
                  </div>
                </div>

                {/* Row 2: Driver, MGR */}
                <div className="grid grid-cols-12 gap-2">
                  {/* Driver (who submitted collection) */}
                  <div className="col-span-3">
                    <label className="block text-[11px] font-semibold text-slate-500 uppercase tracking-wider mb-1">Driver (Submitter)</label>
                    <input
                      type="text"
                      value={creditForm.driverName || collection?.driverId?.name || collection?.driverName || ''}
                      onChange={(e) => setCreditForm({ ...creditForm, driverName: e.target.value })}
                      onKeyDown={(e) => handleInlineFormKeyDown(e, handleAddCredit)}
                      className="w-full border border-slate-200 rounded-lg px-2 py-1.5 text-xs focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 bg-slate-50"
                      placeholder="Driver who submitted"
                    />
                  </div>
                  {/* MGR (Route) */}
                  <div className="col-span-3">
                    <label className="block text-[11px] font-semibold text-slate-500 uppercase tracking-wider mb-1">MGR (Route)</label>
                    <input
                      type="text"
                      value={creditForm.mgr || collection?.driverLoadId?.route || collection?.driverLoadId?.pickListId?.route || collection?.picklistCollection?.route || collection?.dispatchId?.routeName || ''}
                      onChange={(e) => setCreditForm({ ...creditForm, mgr: e.target.value })}
                      onKeyDown={(e) => handleInlineFormKeyDown(e, handleAddCredit)}
                      className="w-full border border-slate-200 rounded-lg px-2 py-1.5 text-xs focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 bg-slate-50"
                      placeholder="Auto-fetch from picklist"
                    />
                  </div>
                </div>
              </div>
            )}

            {creditAllocations.length === 0 && !isAddingNew ? (
              <div className="text-center py-8">
                <FaCreditCard className="text-3xl mx-auto mb-2 text-slate-200" />
                <p className="text-sm text-slate-400">No credit allocations</p>
                <p className="text-xs text-slate-500 mt-1">Press <kbd className="px-1.5 py-0.5 bg-slate-100 rounded">+</kbd> or <kbd className="px-1.5 py-0.5 bg-slate-100 rounded">Insert</kbd> to add</p>
              </div>
            ) : creditAllocations.length > 0 && (
              <div className="overflow-x-auto">
                <div className="grid grid-cols-12 gap-1 px-2 py-2 bg-gradient-to-r from-slate-50 to-slate-100 border-b-2 border-slate-200 text-[11px] font-semibold text-slate-500 uppercase tracking-wider">
                  <div className="col-span-4">SHOP</div>
                  <div className="col-span-2">SECTION</div>
                  <div className="col-span-3">CREDIT AMOUNT</div>
                  <div className="col-span-2">REMARKS</div>
                  <div className="col-span-1">ACTION</div>
                </div>
                {creditAllocations.map((item) => {
                  return editingRowId === item._id ? (
                    /* ── CREDIT EDIT MODE ROW ────────────────────────────── */
                    <div key={item.id} className="grid grid-cols-12 gap-1 px-2 py-2 border-b border-amber-200 bg-amber-50">
                      <div className="col-span-4 text-xs">
                        <div className="font-medium text-slate-800">
                          {item.shopName}
                          {item.isPremium && <span className="ml-1 text-[9px] bg-amber-100 text-amber-700 px-1 rounded font-bold">⭐P</span>}
                        </div>
                        <div className="text-slate-400">{item.invoiceNumber || 'N/A'}</div>
                      </div>
                      <div className="col-span-2">
                        <span className="text-xs px-1.5 py-0.5 rounded bg-slate-100 text-slate-700">
                          {item.billReference?.type || 'Picklist'}
                        </span>
                      </div>
                      <div className="col-span-2">
                        <input
                          type="number"
                          value={editRowData.creditAmount || ''}
                          onChange={e => setEditRowData({ ...editRowData, creditAmount: e.target.value })}
                          className="w-full border border-amber-300 rounded px-1 py-0.5 text-xs focus:ring-1 focus:ring-amber-400"
                          placeholder="Credit Amt"
                          min="0"
                        />
                      </div>
                      <div className="col-span-2">
                        <input
                          type="text"
                          value={editRowData.remarks || ''}
                          onChange={e => setEditRowData({ ...editRowData, remarks: e.target.value })}
                          className="w-full border border-amber-300 rounded px-1 py-0.5 text-xs focus:ring-1 focus:ring-amber-400"
                          placeholder="Remarks"
                        />
                      </div>
                      <div className="col-span-2 flex gap-1 items-center">
                        <button
                          onClick={() => handleSaveEditRow('credit')}
                          disabled={isSavingRow}
                          className="px-2 py-0.5 bg-green-600 text-white rounded text-xs hover:bg-green-700 disabled:opacity-50 flex items-center gap-0.5"
                        >
                          {isSavingRow ? <FaSpinner className="animate-spin text-[10px]" /> : <FaCheck className="text-[10px]" />}
                          Save
                        </button>
                        <button
                          onClick={() => { setEditingRowId(null); setEditRowData({}); }}
                          className="px-1.5 py-0.5 bg-slate-400 text-white rounded text-xs hover:bg-slate-500"
                        >
                          <FaTimes className="text-[10px]" />
                        </button>
                      </div>
                    </div>
                  ) : (
                    /* ── CREDIT NORMAL VIEW ROW ──────────────────────────── */
                    <div key={item.id} className="grid grid-cols-12 gap-1 px-2 py-1.5 border-b border-slate-200 hover:bg-indigo-50/40">
                      <div className="col-span-4 text-xs">
                        <div className="font-medium text-slate-800">
                          {item.shopName}
                          {item.isPremium && <span className="ml-1 text-[9px] bg-amber-100 text-amber-700 px-1 rounded font-bold">⭐P</span>}
                        </div>
                        <div className="text-slate-400">{item.shopType || 'N/A'} {item.shopPhone ? `• ${item.shopPhone}` : ''}</div>
                      </div>
                      <div className="col-span-2">
                        <span className={`text-xs px-1.5 py-0.5 rounded bg-slate-100 text-slate-700`}>
                          {item.billReference?.type || 'Picklist'}
                        </span>
                      </div>
                      <div className="col-span-3 text-xs font-bold text-slate-600">{formatCurrency(item.creditAmount)}</div>
                      <div className="col-span-2 text-xs text-slate-500 truncate">{item.remarks || '-'}</div>
                      <div className="col-span-1 flex items-center gap-0.5">
                        {!isAlreadySegregated && item._id && (
                          <button
                            onClick={() => {
                              setEditingRowId(item._id);
                              setEditRowData({
                                creditAmount: item.creditAmount || '',
                                remarks: item.remarks || ''
                              });
                            }}
                            className="text-blue-500 hover:text-blue-700 p-0.5"
                            title="Edit this entry"
                          >
                            <FaEdit className="text-xs" />
                          </button>
                        )}
                        {!isAlreadySegregated && (
                          <button
                            onClick={() => handleDeleteCredit(item.id)}
                            className="text-slate-500 hover:text-slate-700"
                            title="Delete"
                          >
                            <FaTrash className="text-xs" />
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {/* Credit Received Tab */}
        {activeTab === 'creditReceived' && (
          <div>
            <div className="flex justify-between items-center p-2 border-b border-slate-200">
              <div>
                <div className="text-sm font-bold text-slate-800"><span className="text-indigo-600 mr-1.5">&#9632;</span> Credit Received</div>
                <div className="text-xs text-slate-400 flex items-center gap-2">
                  <span>Total: {formatCurrency((collection?.commonCollection?.totalCreditReceived || 0) + (collection?.commonCollection?.totalCounterSales || (collection?.commonCollection?.counterSalesCash || 0) + (collection?.commonCollection?.counterSalesCheque || 0)))}</span>
                  <span className="text-slate-200">│</span>
                  {getRemainingCreditReceived() > 0 ? (
                    <span className="px-1.5 py-0.5 rounded bg-slate-200 text-slate-700 font-medium">
                      Pending: ₹{getRemainingCreditReceived().toLocaleString()}
                    </span>
                  ) : (
                    <span className="px-1.5 py-0.5 rounded bg-green-100 text-green-700 font-bold">✓ Complete</span>
                  )}
                  <span className="text-slate-200">│</span>
                  <span className="text-slate-400">Press <kbd className="px-1 bg-slate-200 rounded font-mono text-[10px]">+</kbd> to add</span>
                </div>
              </div>
              {!isAlreadySegregated && (collection?.commonCollection?.totalCreditReceived || 0) > 0 && getRemainingCreditReceived() > 0 && !isAddingNew && (
                <button
                  onClick={startAddingNewEntry}
                  className="flex items-center gap-1 px-2 py-1 text-xs font-bold rounded bg-indigo-600 text-white hover:bg-indigo-700 shadow-sm"
                  tabIndex={-1}
                >
                  <FaPlus /> Add (Insert)
                </button>
              )}
            </div>

            {/* Compact Add Form for Credit Received */}
            {isAddingNew && activeTab === 'creditReceived' && (
              <div className="bg-slate-50 border-b-2 border-indigo-200 p-3">
                <div className="flex items-center gap-2 mb-2">
                  <FaPlus className="text-slate-500" />
                  <span className="text-xs font-bold text-slate-700">Adding Credit Received</span>
                  <span className="text-xs text-slate-400 ml-1">Tab to move · Enter to save · Esc to cancel</span>
                </div>

                {/* Row 1: Search type + search input + save/cancel */}
                <div className="grid grid-cols-12 gap-2 mb-2 items-end">
                  <div className="col-span-2">
                    <label className="block text-[11px] font-semibold text-slate-500 uppercase tracking-wider mb-1">Search Type</label>
                    <div className="flex flex-col gap-1">
                      <label className="flex items-center gap-1 cursor-pointer">
                        <input type="radio" name="creditReceivedSearchType" checked={!useCounterSaleBillSearch}
                          onChange={() => { setUseCounterSaleBillSearch(false); setSelectedCounterSaleBill(null); setCounterSaleBillSearch(''); setInvoiceSearch(''); setSelectedInvoice(null); }} />
                        <span className="text-xs">Invoice</span>
                      </label>
                      <label className="flex items-center gap-1 cursor-pointer">
                        <input type="radio" name="creditReceivedSearchType" checked={useCounterSaleBillSearch}
                          onChange={() => { setUseCounterSaleBillSearch(true); setSelectedCounterSaleBill(null); setCounterSaleBillSearch(''); setShopSearchTerm(''); setInvoiceSearch(''); setSelectedInvoice(null); }} />
                        <span className="text-xs">Counter Bill</span>
                      </label>
                    </div>
                  </div>

                  <div className="col-span-8 relative">
                    <label className="block text-[11px] font-semibold text-slate-500 uppercase tracking-wider mb-1">
                      {!useCounterSaleBillSearch ? 'Invoice # / Customer / Amount *' : 'Counter Sale Bill *'}
                    </label>
                    {!useCounterSaleBillSearch ? (
                      <>
                        <input ref={firstInputRef} type="text" value={invoiceSearch}
                          onChange={(e) => handleInvoiceSearch(e.target.value)}
                          onFocus={() => invoiceSearch && invoiceSearchResults.length > 0 && setShowInvoiceDropdown(true)}
                          onKeyDown={handleInvoiceSearchKeyDown}
                          className="w-full border border-slate-200 rounded-lg px-2 py-1.5 text-xs focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
                          placeholder="Invoice number, customer name, or amount..." />
                        {showInvoiceDropdown && invoiceSearchResults.length > 0 && (
                          <div className="absolute z-20 w-full bg-white border border-slate-300 rounded mt-1 max-h-40 overflow-y-auto shadow-lg">
                            {invoiceSearchResults.map((invoice, idx) => (
                              <div key={invoice.invoiceNumber} onClick={() => handleSelectInvoice(invoice)}
                                className={`px-3 py-2 cursor-pointer text-xs border-b border-slate-200 ${idx === selectedInvoiceIndex ? 'bg-slate-200' : 'hover:bg-indigo-50/40'}`}>
                                <div className="flex justify-between"><span className="font-bold">{invoice.invoiceNumber}</span><span className="text-[10px] px-1 bg-slate-100 rounded">{invoice.customerType}</span></div>
                                <div className="text-slate-500">{invoice.customerName} · Bal: <span className="font-bold text-red-600">₹{invoice.balanceAmount?.toLocaleString()}</span></div>
                              </div>
                            ))}
                          </div>
                        )}
                      </>
                    ) : (
                      <>
                        <input ref={firstInputRef} type="text" value={counterSaleBillSearch}
                          onChange={(e) => { setCounterSaleBillSearch(e.target.value); setSelectedCounterSaleBillIndex(0); handleCounterSaleBillSearch(e.target.value, { excludeSettled: true }); }}
                          onKeyDown={(e) => {
                            if (!showCounterSaleBillDropdown || counterSaleBills.length === 0) return;
                            if (e.key === 'ArrowDown') { e.preventDefault(); setSelectedCounterSaleBillIndex(prev => Math.min(prev + 1, counterSaleBills.length - 1)); }
                            else if (e.key === 'ArrowUp') { e.preventDefault(); setSelectedCounterSaleBillIndex(prev => Math.max(prev - 1, 0)); }
                            else if (e.key === 'Enter') { e.preventDefault(); if (counterSaleBills[selectedCounterSaleBillIndex]) handleSelectCounterSaleBill(counterSaleBills[selectedCounterSaleBillIndex], 'creditReceived'); }
                            else if (e.key === 'Escape') setShowCounterSaleBillDropdown(false);
                          }}
                          className="w-full border border-slate-200 rounded-lg px-2 py-1.5 text-xs focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
                          placeholder="Bill number, customer name, or amount..." />
                        {showCounterSaleBillDropdown && counterSaleBills.length > 0 && (
                          <div className="absolute z-20 w-full bg-white border border-slate-300 rounded mt-1 max-h-40 overflow-y-auto shadow-lg">
                            {counterSaleBills.map((bill, idx) => (
                              <div key={bill._id} onClick={() => handleSelectCounterSaleBill(bill, 'creditReceived')}
                                className={`px-3 py-2 cursor-pointer text-xs border-b border-slate-200 ${idx === selectedCounterSaleBillIndex ? 'bg-slate-100' : 'hover:bg-indigo-50/40'}`}>
                                <div className="font-medium">{bill.orderNumber}</div>
                                <div className="text-slate-400">{bill.customerName} · Bal: ₹{(bill.outstandingAmount ?? bill.totalAmount)?.toLocaleString()}</div>
                              </div>
                            ))}
                          </div>
                        )}
                      </>
                    )}
                  </div>

                  <div className="col-span-2 flex items-end gap-1 pb-0.5">
                    <button onClick={handleAddCreditReceived} className="flex-1 flex items-center justify-center gap-1 px-2 py-1.5 bg-indigo-600 text-white rounded-lg hover:bg-indigo-700 text-xs font-bold" title="Save (Enter)"><FaCheck /> Save</button>
                    <button onClick={cancelAddingNewEntry} className="p-1.5 bg-slate-400 text-white rounded-lg hover:bg-slate-500" title="Cancel (Esc)" tabIndex={-1}><FaTimes className="text-xs" /></button>
                  </div>
                </div>

                {/* Compact selected summary */}
                {selectedInvoice && !useCounterSaleBillSearch && (
                  <div className="mb-2 px-2 py-1.5 bg-indigo-50 border border-indigo-200 rounded-lg flex gap-4 items-center text-xs">
                    <span className="font-bold text-indigo-700">{selectedInvoice.invoiceNumber}</span>
                    <span className="text-slate-600">{selectedInvoice.customerName} ({selectedInvoice.customerType})</span>
                    <span className="text-slate-400">Inv: ₹{selectedInvoice.invoiceAmount?.toLocaleString()}</span>
                    <span className="font-bold text-red-600">Bal: ₹{selectedInvoice.balanceAmount?.toLocaleString()}</span>
                  </div>
                )}
                {selectedCounterSaleBill && useCounterSaleBillSearch && (
                  <div className="mb-2 px-2 py-1.5 bg-indigo-50 border border-indigo-200 rounded-lg flex gap-4 items-center text-xs">
                    <span className="font-bold text-indigo-700">{selectedCounterSaleBill.orderNumber}</span>
                    <span className="text-slate-600">{selectedCounterSaleBill.customerName}</span>
                    <span className="text-slate-400">Bill: ₹{selectedCounterSaleBill.totalAmount?.toLocaleString()}</span>
                    <span className="font-bold text-red-600">Bal: ₹{(selectedCounterSaleBill.outstandingAmount ?? selectedCounterSaleBill.totalAmount)?.toLocaleString()}</span>
                  </div>
                )}

                {/* Row 2: Payment type + amount fields + remarks */}
                <div className="grid grid-cols-12 gap-2 items-end">
                  <div className="col-span-2">
                    <label className="block text-[11px] font-semibold text-slate-500 uppercase tracking-wider mb-1">Payment *</label>
                    <div className="flex flex-col gap-1">
                      <label className="flex items-center gap-1 cursor-pointer">
                        <input type="radio" name="creditReceivedPaymentType" checked={creditReceivedForm.paymentType === 'cash'}
                          onChange={() => setCreditReceivedForm({ ...creditReceivedForm, paymentType: 'cash', chequeAmount: '', chequeNumber: '', chequeDate: '', bankName: '' })} />
                        <span className="text-xs">💵 Cash</span>
                      </label>
                      <label className="flex items-center gap-1 cursor-pointer">
                        <input type="radio" name="creditReceivedPaymentType" checked={creditReceivedForm.paymentType === 'cheque'}
                          onChange={() => setCreditReceivedForm({ ...creditReceivedForm, paymentType: 'cheque', cashAmount: '' })} />
                        <span className="text-xs">🏦 Cheque</span>
                      </label>
                    </div>
                  </div>

                  {creditReceivedForm.paymentType === 'cash' && (
                    <>
                      <div className="col-span-2">
                        <label className="block text-[11px] font-semibold text-slate-500 uppercase tracking-wider mb-1">Cash Amount *</label>
                        <input type="number" min="0" step="0.01"
                          value={creditReceivedForm.cashAmount || ''}
                          onChange={(e) => {
                            const maxVal = !useCounterSaleBillSearch && selectedInvoice ? selectedInvoice.balanceAmount
                              : useCounterSaleBillSearch && selectedCounterSaleBill ? selectedCounterSaleBill.totalAmount
                              : undefined;
                            const val = e.target.value;
                            if (maxVal !== undefined && parseFloat(val) > maxVal) return;
                            setCreditReceivedForm({ ...creditReceivedForm, cashAmount: val, chequeAmount: '', chequeNumber: '', chequeDate: '', bankName: '' });
                          }}
                          onKeyDown={(e) => handleInlineFormKeyDown(e, handleAddCreditReceived)}
                          className="w-full border border-green-300 rounded-lg px-2 py-1.5 text-xs focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
                          placeholder="₹ Amount" autoFocus />
                      </div>
                      <div className="col-span-5">
                        <label className="block text-[11px] font-semibold text-slate-500 uppercase tracking-wider mb-1">Remarks</label>
                        <input type="text" value={creditReceivedForm.remarks}
                          onChange={(e) => setCreditReceivedForm({ ...creditReceivedForm, remarks: e.target.value })}
                          onKeyDown={(e) => handleInlineFormKeyDown(e, handleAddCreditReceived)}
                          className="w-full border border-slate-200 rounded-lg px-2 py-1.5 text-xs focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
                          placeholder="Optional notes" />
                      </div>
                      <div className="col-span-3 flex items-end">
                        <div className="px-3 py-1.5 bg-slate-100 rounded-lg text-xs font-bold text-slate-700 w-full text-right">
                          Total: ₹{(parseFloat(creditReceivedForm.cashAmount) || 0).toLocaleString()}
                        </div>
                      </div>
                    </>
                  )}

                  {creditReceivedForm.paymentType === 'cheque' && (
                    <>
                      <div className="col-span-2">
                        <label className="block text-[11px] font-semibold text-slate-500 uppercase tracking-wider mb-1">Date *</label>
                        <input type="date" value={creditReceivedForm.chequeDate}
                          onChange={(e) => setCreditReceivedForm({ ...creditReceivedForm, chequeDate: limitDateYear(e.target.value) })}
                          onKeyDown={(e) => handleInlineFormKeyDown(e, handleAddCreditReceived)}
                          className="w-full border border-slate-200 rounded-lg px-2 py-1.5 text-xs focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500" autoFocus />
                      </div>
                      <div className="col-span-2">
                        <label className="block text-[11px] font-semibold text-slate-500 uppercase tracking-wider mb-1">Bank *</label>
                        <input type="text" list="bank-names-list" value={creditReceivedForm.bankName}
                          onChange={(e) => setCreditReceivedForm({ ...creditReceivedForm, bankName: e.target.value })}
                          onKeyDown={(e) => handleInlineFormKeyDown(e, handleAddCreditReceived)}
                          className="w-full border border-slate-200 rounded-lg px-2 py-1.5 text-xs focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
                          placeholder="Bank name" />
                      </div>
                      <div className="col-span-2">
                        <label className="block text-[11px] font-semibold text-slate-500 uppercase tracking-wider mb-1">Cheque # *</label>
                        <input type="text" inputMode="numeric" pattern="[0-9]*"
                          value={creditReceivedForm.chequeNumber}
                          onChange={(e) => setCreditReceivedForm({ ...creditReceivedForm, chequeNumber: e.target.value.replace(/\D/g, '').slice(0, 6) })}
                          onKeyDown={(e) => handleInlineFormKeyDown(e, handleAddCreditReceived)}
                          className="w-full border border-slate-200 rounded-lg px-2 py-1.5 text-xs focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
                          placeholder="6-digit" maxLength={6} />
                      </div>
                      <div className="col-span-2">
                        <label className="block text-[11px] font-semibold text-slate-500 uppercase tracking-wider mb-1">Amount *</label>
                        <input type="number" min="0" step="0.01"
                          value={creditReceivedForm.chequeAmount}
                          onChange={(e) => {
                            const maxVal = !useCounterSaleBillSearch && selectedInvoice ? selectedInvoice.balanceAmount
                              : useCounterSaleBillSearch && selectedCounterSaleBill ? selectedCounterSaleBill.totalAmount
                              : undefined;
                            const val = e.target.value;
                            if (maxVal !== undefined && parseFloat(val) > maxVal) return;
                            setCreditReceivedForm({ ...creditReceivedForm, chequeAmount: val, cashAmount: '' });
                          }}
                          onKeyDown={(e) => handleInlineFormKeyDown(e, handleAddCreditReceived)}
                          className="w-full border border-slate-200 rounded-lg px-2 py-1.5 text-xs focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
                          placeholder="₹" />
                      </div>
                      <div className="col-span-2">
                        <label className="block text-[11px] font-semibold text-slate-500 uppercase tracking-wider mb-1">Remarks</label>
                        <input type="text" value={creditReceivedForm.remarks}
                          onChange={(e) => setCreditReceivedForm({ ...creditReceivedForm, remarks: e.target.value })}
                          onKeyDown={(e) => handleInlineFormKeyDown(e, handleAddCreditReceived)}
                          className="w-full border border-slate-200 rounded-lg px-2 py-1.5 text-xs focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
                          placeholder="Notes" />
                      </div>
                    </>
                  )}
                </div>
              </div>
            )}

            {creditReceivedAllocations.length === 0 && !isAddingNew ? (
              <div className="text-center py-8">
                <FaCoins className="text-3xl mx-auto mb-2 text-slate-200" />
                <p className="text-sm text-slate-400">No credit received allocations</p>
                <p className="text-xs text-slate-500 mt-1">Press <kbd className="px-1.5 py-0.5 bg-slate-100 rounded">+</kbd> to add</p>
              </div>
            ) : creditReceivedAllocations.length > 0 && (
              <div className="overflow-x-auto">
                <div className="grid grid-cols-12 gap-1 px-2 py-2 bg-gradient-to-r from-slate-50 to-slate-100 border-b-2 border-slate-200 text-[11px] font-semibold text-slate-500 uppercase tracking-wider">
                  <div className="col-span-2">SHOP</div>
                  <div className="col-span-2">CASH</div>
                  <div className="col-span-2">CHEQUE</div>
                  <div className="col-span-2">CHEQUE NO</div>
                  <div className="col-span-2">BANK/DATE</div>
                  <div className="col-span-1">TOTAL</div>
                  <div className="col-span-1">ACTION</div>
                </div>
                {creditReceivedAllocations.map((item) => (
                  editingRowId === item._id ? (
                    /* ── CREDIT RECEIVED EDIT MODE ROW ───────────────────── */
                    <div key={item.id} className="grid grid-cols-12 gap-1 px-2 py-2 border-b border-amber-200 bg-amber-50">
                      <div className="col-span-2 text-xs">
                        <div className="font-medium text-slate-800 truncate">{item.shopName}</div>
                        <div className="text-slate-400 text-[10px]">{item.invoiceNumber || item.shopType || 'N/A'}</div>
                      </div>
                      <div className="col-span-1">
                        <label className="block text-[9px] text-slate-400 mb-0.5">Cash</label>
                        <input
                          type="number"
                          value={editRowData.cashAmount || ''}
                          onChange={e => setEditRowData({ ...editRowData, cashAmount: e.target.value })}
                          className="w-full border border-amber-300 rounded px-1 py-0.5 text-xs focus:ring-1 focus:ring-amber-400"
                          placeholder="0"
                          min="0"
                        />
                      </div>
                      <div className="col-span-1">
                        <label className="block text-[9px] text-slate-400 mb-0.5">Cheque</label>
                        <input
                          type="number"
                          value={editRowData.chequeAmount || ''}
                          onChange={e => setEditRowData({ ...editRowData, chequeAmount: e.target.value })}
                          className="w-full border border-amber-300 rounded px-1 py-0.5 text-xs focus:ring-1 focus:ring-amber-400"
                          placeholder="0"
                          min="0"
                        />
                      </div>
                      <div className="col-span-2">
                        <label className="block text-[9px] text-slate-400 mb-0.5">Cheque No</label>
                        <input
                          type="text"
                          value={editRowData.chequeNumber || ''}
                          onChange={e => setEditRowData({ ...editRowData, chequeNumber: e.target.value })}
                          className="w-full border border-amber-300 rounded px-1 py-0.5 text-xs font-mono focus:ring-1 focus:ring-amber-400"
                          placeholder="6-digit"
                          maxLength={6}
                        />
                      </div>
                      <div className="col-span-2">
                        <label className="block text-[9px] text-slate-400 mb-0.5">Bank</label>
                        <input
                          type="text"
                          value={editRowData.bankName || ''}
                          onChange={e => setEditRowData({ ...editRowData, bankName: e.target.value })}
                          list="bank-names-list"
                          className="w-full border border-amber-300 rounded px-1 py-0.5 text-xs focus:ring-1 focus:ring-amber-400"
                          placeholder="Bank"
                        />
                      </div>
                      <div className="col-span-1">
                        <label className="block text-[9px] text-slate-400 mb-0.5">Date</label>
                        <input
                          type="date"
                          value={editRowData.chequeDate || ''}
                          onChange={e => setEditRowData({ ...editRowData, chequeDate: limitDateYear(e.target.value) })}
                          className="w-full border border-amber-300 rounded px-0.5 py-0.5 text-[10px] focus:ring-1 focus:ring-amber-400"
                        />
                      </div>
                      <div className="col-span-3 flex gap-1 items-end pb-0.5">
                        <button
                          onClick={() => handleSaveEditRow('creditReceived')}
                          disabled={isSavingRow}
                          className="px-2 py-0.5 bg-green-600 text-white rounded text-xs hover:bg-green-700 disabled:opacity-50 flex items-center gap-0.5"
                        >
                          {isSavingRow ? <FaSpinner className="animate-spin text-[10px]" /> : <FaCheck className="text-[10px]" />}
                          Save
                        </button>
                        <button
                          onClick={() => { setEditingRowId(null); setEditRowData({}); }}
                          className="px-1.5 py-0.5 bg-slate-400 text-white rounded text-xs hover:bg-slate-500"
                        >
                          <FaTimes className="text-[10px]" />
                        </button>
                      </div>
                    </div>
                  ) : (
                    /* ── CREDIT RECEIVED NORMAL VIEW ROW ─────────────────── */
                    <div key={item.id} className="grid grid-cols-12 gap-1 px-2 py-1.5 border-b border-slate-200 hover:bg-indigo-50/40">
                      <div className="col-span-2 text-xs">
                        <div className="font-medium text-slate-800 truncate">{item.shopName}</div>
                        <div className="text-slate-400">{item.shopType || 'N/A'}</div>
                      </div>
                      <div className="col-span-2 text-xs">
                        <div className="font-bold text-slate-600">{item.cashAmount > 0 ? formatCurrency(item.cashAmount) : '-'}</div>
                        {item.denominations && Object.values(item.denominations).some(v => v > 0) && (
                          <div className="text-slate-300 text-[10px]">w/ denom</div>
                        )}
                      </div>
                      <div className="col-span-2 text-xs font-bold text-slate-600">
                        {item.chequeAmount > 0 ? formatCurrency(item.chequeAmount) : '-'}
                      </div>
                      <div className="col-span-2 text-xs font-mono text-slate-800">
                        {item.chequeNumber || '-'}
                      </div>
                      <div className="col-span-2 text-xs text-slate-500">
                        <div>{item.bankName || '-'}</div>
                        <div className="text-slate-300">{item.chequeDate ? new Date(item.chequeDate).toLocaleDateString('en-IN', { day: '2-digit', month: 'short' }) : ''}</div>
                      </div>
                      <div className="col-span-1 text-xs font-bold text-slate-800">
                        {formatCurrency(item.totalAmount || 0)}
                      </div>
                      <div className="col-span-1 flex items-center gap-0.5">
                        {!isAlreadySegregated && item._id && (
                          <button
                            onClick={() => {
                              setEditingRowId(item._id);
                              setEditRowData({
                                cashAmount: item.cashAmount || '',
                                chequeAmount: item.chequeAmount || '',
                                chequeNumber: item.chequeNumber || '',
                                bankName: item.bankName || '',
                                chequeDate: item.chequeDate ? item.chequeDate.slice(0, 10) : ''
                              });
                            }}
                            className="text-blue-500 hover:text-blue-700 p-0.5"
                            title="Edit this entry"
                          >
                            <FaEdit className="text-xs" />
                          </button>
                        )}
                        {!isAlreadySegregated && (
                          <button
                            onClick={() => handleDeleteCreditReceived(item.id)}
                            className="text-slate-500 hover:text-slate-700"
                            title="Delete"
                          >
                            <FaTrash className="text-xs" />
                          </button>
                        )}
                      </div>
                    </div>
                  )
                ))}
              </div>
            )}
          </div>
        )}

        {/* Bounce Received Tab - Bounced Cheque Recovery */}
        {activeTab === 'bounceReceived' && (
          <div>
            <div className="flex justify-between items-center p-2 border-b border-slate-200">
              <div>
                <div className="text-sm font-bold text-slate-800"><span className="text-indigo-600 mr-1.5">&#9632;</span> Bounce Recovery</div>
                <div className="text-xs text-slate-400 flex items-center gap-2">
                  <span>Total: {formatCurrency(collection?.commonCollection?.totalBounceReceived || 0)}</span>
                  <span className="text-slate-200">│</span>
                  {getRemainingBounceReceived() > 0 ? (
                    <span className="px-1.5 py-0.5 rounded bg-slate-200 text-slate-700 font-medium">
                      Pending: ₹{getRemainingBounceReceived().toLocaleString()}
                    </span>
                  ) : (
                    <span className="px-1.5 py-0.5 rounded bg-green-100 text-green-700 font-bold">✓ Complete</span>
                  )}
                  <span className="text-slate-200">│</span>
                  <span className="text-slate-400">Press <kbd className="px-1 bg-slate-200 rounded font-mono text-[10px]">+</kbd> to add</span>
                </div>
              </div>
              {!isAlreadySegregated && (collection?.commonCollection?.totalBounceReceived || 0) > 0 && getRemainingBounceReceived() > 0 && !isAddingNew && (
                <button
                  onClick={startAddingNewEntry}
                  className="flex items-center gap-1 px-2 py-1 text-xs font-bold rounded bg-indigo-600 text-white hover:bg-indigo-700 shadow-sm"
                  tabIndex={-1}
                >
                  <FaPlus /> Add (Insert)
                </button>
              )}
            </div>

            {/* Compact Add Form for Bounce Recovery */}
            {isAddingNew && activeTab === 'bounceReceived' && (
              <div className="bg-slate-50 border-b-2 border-indigo-200 p-3">
                <div className="flex items-center gap-2 mb-2">
                  <FaBan className="text-slate-500" />
                  <span className="text-xs font-bold text-slate-700">Record Bounce Recovery</span>
                  <span className="text-xs text-slate-400 ml-1">Tab to move · Enter to save · Esc to cancel</span>
                </div>

                {/* Row 1: Bounced cheque search + Save/Cancel */}
                <div className="grid grid-cols-12 gap-2 mb-2 items-end">
                  <div className="col-span-10 relative">
                    <label className="block text-[11px] font-semibold text-slate-500 uppercase tracking-wider mb-1">Search Bounced Cheque (# / Customer / Bank / Amount) *</label>
                    <input ref={firstInputRef} type="text" value={bouncedChequeSearch}
                      onChange={async (e) => {
                        const value = e.target.value;
                        setBouncedChequeSearch(value);
                        setShowBouncedChequeDropdown(true);
                        if (value.length >= 2) {
                          setSearchingBouncedCheques(true);
                          try {
                            const results = await searchBouncedCheques(value);
                            setBouncedChequeResults(results.cheques || []);
                          } catch (error) { setBouncedChequeResults([]); }
                          setSearchingBouncedCheques(false);
                        } else { setBouncedChequeResults([]); }
                      }}
                      onFocus={() => bouncedChequeResults.length > 0 && setShowBouncedChequeDropdown(true)}
                      onKeyDown={(e) => {
                        if (!showBouncedChequeDropdown || bouncedChequeResults.length === 0) return;
                        if (e.key === 'ArrowDown') { e.preventDefault(); setSelectedBouncedChequeIndex(prev => Math.min(prev + 1, bouncedChequeResults.length - 1)); }
                        else if (e.key === 'ArrowUp') { e.preventDefault(); setSelectedBouncedChequeIndex(prev => Math.max(prev - 1, 0)); }
                        else if (e.key === 'Enter') {
                          e.preventDefault();
                          const cheque = bouncedChequeResults[selectedBouncedChequeIndex];
                          if (cheque) {
                            setSelectedBouncedCheque(cheque);
                            setBouncedChequeSearch(`${cheque.chequeNumber} - ${cheque.retailerName || cheque.distributorName || 'Unknown'}`);
                            setShowBouncedChequeDropdown(false);
                            setBounceReceivedForm(prev => ({ ...prev, bouncedChequeId: cheque._id, bouncedChequeNumber: cheque.chequeNumber, bouncedChequeAmount: cheque.amount, outstandingAmount: cheque.outstandingAmount || cheque.amount, customerName: cheque.retailerName || cheque.distributorName || 'Unknown', bankName: cheque.bankName }));
                          }
                        }
                        else if (e.key === 'Escape') { setShowBouncedChequeDropdown(false); }
                      }}
                      className="w-full border border-slate-200 rounded-lg px-2 py-1.5 text-xs focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
                      placeholder="Cheque number, customer, bank, or amount..." />
                    {searchingBouncedCheques && <div className="absolute right-3 top-7 text-slate-300"><FaSpinner className="animate-spin text-xs" /></div>}
                    {showBouncedChequeDropdown && bouncedChequeResults.length > 0 && (
                      <div className="absolute z-20 w-full bg-white border border-slate-300 rounded mt-1 max-h-40 overflow-y-auto shadow-lg">
                        {bouncedChequeResults.map((cheque, idx) => (
                          <div key={cheque._id}
                            onClick={() => {
                              setSelectedBouncedCheque(cheque);
                              setBouncedChequeSearch(`${cheque.chequeNumber} - ${cheque.retailerName || cheque.distributorName || 'Unknown'}`);
                              setShowBouncedChequeDropdown(false);
                              setBounceReceivedForm(prev => ({
                                ...prev,
                                bouncedChequeId: cheque._id,
                                bouncedChequeNumber: cheque.chequeNumber,
                                bouncedChequeAmount: cheque.amount,
                                outstandingAmount: cheque.outstandingAmount || cheque.amount,
                                customerName: cheque.retailerName || cheque.distributorName || 'Unknown',
                                bankName: cheque.bankName
                              }));
                            }}
                            className={`px-3 py-2 cursor-pointer text-sm border-b border-slate-200 ${idx === selectedBouncedChequeIndex ? 'bg-slate-100' : 'hover:bg-indigo-50/40'}`}
                          >
                            <div className="flex justify-between items-start">
                              <div>
                                <div className="font-medium text-slate-800">Cheque #{cheque.chequeNumber}</div>
                                <div className="text-slate-500 text-xs">{cheque.retailerName || cheque.distributorName || 'Unknown'}</div>
                                <div className="text-slate-400 text-xs">{cheque.bankName}</div>
                              </div>
                              <div className="text-right">
                                <div className="font-bold text-slate-700">₹{(cheque.amount || 0).toLocaleString()}</div>
                                <div className="text-xs text-slate-500">
                                  Outstanding: ₹{(cheque.outstandingAmount || cheque.amount || 0).toLocaleString()}
                                </div>
                              </div>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                  {/* Save / Cancel */}
                  <div className="col-span-2 flex items-end gap-1 pb-0.5">
                    <button onClick={handleAddBounceReceived} className="flex-1 flex items-center justify-center gap-1 px-2 py-1.5 bg-indigo-600 text-white rounded-lg hover:bg-indigo-700 text-xs font-bold" title="Save (Enter)"><FaCheck /> Save</button>
                    <button onClick={cancelAddingNewEntry} className="p-1.5 bg-slate-400 text-white rounded-lg hover:bg-slate-500" title="Cancel (Esc)" tabIndex={-1}><FaTimes className="text-xs" /></button>
                  </div>
                </div>

                {/* Compact selected cheque amber summary */}
                {selectedBouncedCheque && (
                  <div className="mb-2 px-2 py-1.5 bg-amber-50 border border-amber-200 rounded-lg flex items-center gap-4 text-xs">
                    <span className="font-bold text-amber-700">#{selectedBouncedCheque.chequeNumber}</span>
                    <span className="text-slate-600">{selectedBouncedCheque.retailerName || selectedBouncedCheque.distributorName || 'Unknown'}</span>
                    <span className="text-slate-500">{selectedBouncedCheque.bankName}</span>
                    <span className="text-slate-600">Orig: ₹{(selectedBouncedCheque.amount || 0).toLocaleString()}</span>
                    <span className="font-bold text-red-600">Outstanding: ₹{(selectedBouncedCheque.outstandingAmount || selectedBouncedCheque.amount || 0).toLocaleString()}</span>
                    <button onClick={() => { setSelectedBouncedCheque(null); setBouncedChequeSearch(''); setBounceReceivedForm(prev => ({ ...prev, bouncedChequeId: '', bouncedChequeNumber: '', bouncedChequeAmount: 0, outstandingAmount: 0, customerName: '', bankName: '' })); }} className="ml-auto text-slate-400 hover:text-slate-600"><FaTimes className="text-[10px]" /></button>
                  </div>
                )}

                {/* Row 2: Recovery fields (shown when cheque selected) */}
                {selectedBouncedCheque && (
                  <div className="grid grid-cols-12 gap-2 items-end">
                    <div className="col-span-2">
                      <label className="block text-[11px] font-semibold text-slate-500 uppercase tracking-wider mb-1">Method *</label>
                      <div className="flex flex-col gap-1">
                        <label className="flex items-center gap-1 cursor-pointer">
                          <input type="radio" name="recoveryMethod" checked={bounceReceivedForm.recoveryMethod === 'Cash'}
                            onChange={() => setBounceReceivedForm(prev => ({ ...prev, recoveryMethod: 'Cash', chequeAmount: '', chequeNumber: '', chequeDate: '', recoveryBankName: '' }))} />
                          <span className="text-xs">💵 Cash</span>
                        </label>
                        <label className="flex items-center gap-1 cursor-pointer">
                          <input type="radio" name="recoveryMethod" checked={bounceReceivedForm.recoveryMethod === 'Cheque'}
                            onChange={() => setBounceReceivedForm(prev => ({ ...prev, recoveryMethod: 'Cheque', cashAmount: '' }))} />
                          <span className="text-xs">🏦 Cheque</span>
                        </label>
                      </div>
                    </div>

                    {bounceReceivedForm.recoveryMethod === 'Cash' && (
                      <>
                        <div className="col-span-2">
                          <label className="block text-[11px] font-semibold text-slate-500 uppercase tracking-wider mb-1">Cash Amount *</label>
                          <input type="number" min="0"
                            value={bounceReceivedForm.cashAmount || ''}
                            onChange={(e) => setBounceReceivedForm({ ...bounceReceivedForm, cashAmount: parseFloat(e.target.value) || 0 })}
                            onKeyDown={(e) => handleInlineFormKeyDown(e, handleAddBounceReceived)}
                            className="w-full border border-green-300 rounded-lg px-2 py-1.5 text-xs focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
                            placeholder="₹ Amount"
                            max={selectedBouncedCheque?.outstandingAmount || selectedBouncedCheque?.amount || 999999999} />
                        </div>
                        <div className="col-span-5">
                          <label className="block text-[11px] font-semibold text-slate-500 uppercase tracking-wider mb-1">Remarks</label>
                          <input type="text" value={bounceReceivedForm.remarks}
                            onChange={(e) => setBounceReceivedForm({ ...bounceReceivedForm, remarks: e.target.value })}
                            onKeyDown={(e) => handleInlineFormKeyDown(e, handleAddBounceReceived)}
                            className="w-full border border-slate-200 rounded-lg px-2 py-1.5 text-xs focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
                            placeholder="Optional notes" />
                        </div>
                        <div className="col-span-3 flex items-end">
                          <div className="px-3 py-1.5 bg-slate-100 rounded-lg text-xs font-bold text-slate-700 w-full text-right">
                            Recovery: ₹{(parseFloat(bounceReceivedForm.cashAmount) || 0).toLocaleString()}
                          </div>
                        </div>
                      </>
                    )}

                    {bounceReceivedForm.recoveryMethod === 'Cheque' && (
                      <>
                        <div className="col-span-2">
                          <label className="block text-[11px] font-semibold text-slate-500 uppercase tracking-wider mb-1">Date *</label>
                          <input type="date" value={bounceReceivedForm.chequeDate}
                            onChange={(e) => setBounceReceivedForm({ ...bounceReceivedForm, chequeDate: limitDateYear(e.target.value) })}
                            onKeyDown={(e) => handleInlineFormKeyDown(e, handleAddBounceReceived)}
                            className="w-full border border-slate-200 rounded-lg px-2 py-1.5 text-xs focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500" />
                        </div>
                        <div className="col-span-2">
                          <label className="block text-[11px] font-semibold text-slate-500 uppercase tracking-wider mb-1">Bank *</label>
                          <input type="text" list="bank-names-list" value={bounceReceivedForm.recoveryBankName}
                            onChange={(e) => setBounceReceivedForm({ ...bounceReceivedForm, recoveryBankName: e.target.value })}
                            onKeyDown={(e) => handleInlineFormKeyDown(e, handleAddBounceReceived)}
                            className="w-full border border-slate-200 rounded-lg px-2 py-1.5 text-xs focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
                            placeholder="Recovery bank" />
                        </div>
                        <div className="col-span-2">
                          <label className="block text-[11px] font-semibold text-slate-500 uppercase tracking-wider mb-1">Cheque # *</label>
                          <input type="text" inputMode="numeric" pattern="[0-9]*"
                            value={bounceReceivedForm.chequeNumber}
                            onChange={(e) => setBounceReceivedForm({ ...bounceReceivedForm, chequeNumber: e.target.value.replace(/\D/g, '').slice(0, 6) })}
                            onKeyDown={(e) => handleInlineFormKeyDown(e, handleAddBounceReceived)}
                            className="w-full border border-slate-200 rounded-lg px-2 py-1.5 text-xs focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
                            placeholder="6-digit" maxLength={6} />
                        </div>
                        <div className="col-span-2">
                          <label className="block text-[11px] font-semibold text-slate-500 uppercase tracking-wider mb-1">Amount *</label>
                          <input type="number"
                            value={bounceReceivedForm.chequeAmount}
                            onChange={(e) => setBounceReceivedForm({ ...bounceReceivedForm, chequeAmount: e.target.value })}
                            onKeyDown={(e) => handleInlineFormKeyDown(e, handleAddBounceReceived)}
                            className="w-full border border-slate-200 rounded-lg px-2 py-1.5 text-xs focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
                            placeholder="₹"
                            max={selectedBouncedCheque?.outstandingAmount || selectedBouncedCheque?.amount || 999999999} />
                        </div>
                        <div className="col-span-2">
                          <label className="block text-[11px] font-semibold text-slate-500 uppercase tracking-wider mb-1">Remarks</label>
                          <input type="text" value={bounceReceivedForm.remarks}
                            onChange={(e) => setBounceReceivedForm({ ...bounceReceivedForm, remarks: e.target.value })}
                            onKeyDown={(e) => handleInlineFormKeyDown(e, handleAddBounceReceived)}
                            className="w-full border border-slate-200 rounded-lg px-2 py-1.5 text-xs focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
                            placeholder="Notes" />
                        </div>
                      </>
                    )}
                  </div>
                )}
              </div>
            )}

            {bounceReceivedAllocations.length === 0 && !isAddingNew ? (
              <div className="text-center py-8">
                <FaBan className="text-3xl mx-auto mb-2 text-slate-200" />
                <p className="text-sm text-slate-400">No bounce recovery allocations</p>
                <p className="text-xs text-slate-500 mt-1">Press <kbd className="px-1.5 py-0.5 bg-slate-100 rounded">+</kbd> to add</p>
              </div>
            ) : bounceReceivedAllocations.length > 0 && (
              <div className="overflow-x-auto">
                <div className="grid grid-cols-12 gap-1 px-2 py-2 bg-gradient-to-r from-slate-50 to-slate-100 border-b-2 border-slate-200 text-[11px] font-semibold text-slate-500 uppercase tracking-wider">
                  <div className="col-span-2">BOUNCED CHQ</div>
                  <div className="col-span-2">CUSTOMER</div>
                  <div className="col-span-1">METHOD</div>
                  <div className="col-span-2">RECOVERY</div>
                  <div className="col-span-2">OUTSTANDING</div>
                  <div className="col-span-2">STATUS</div>
                  <div className="col-span-1">ACTION</div>
                </div>
                {bounceReceivedAllocations.map((item) => (
                  <div key={item.id} className="grid grid-cols-12 gap-1 px-2 py-1.5 border-b border-slate-200 hover:bg-indigo-50/40">
                    <div className="col-span-2 text-xs">
                      <div className="font-mono font-bold text-slate-800">{item.bouncedChequeNumber || item.chequeNumber || '-'}</div>
                      <div className="text-slate-400">{item.originalBankName || item.bankName || '-'}</div>
                    </div>
                    <div className="col-span-2 text-xs">
                      <div className="font-medium text-slate-800 truncate">{item.customerName || item.shopName || '-'}</div>
                      <div className="text-slate-400">Orig: ₹{(item.originalAmount || item.bouncedChequeAmount || 0).toLocaleString()}</div>
                    </div>
                    <div className="col-span-1 text-xs">
                      <span className={`px-1.5 py-0.5 rounded text-[10px] font-bold ${item.recoveryMethod === 'Cash' ? 'bg-slate-200 text-slate-600' : 'bg-slate-200 text-slate-600'}`}>
                        {item.recoveryMethod || (item.cashAmount > 0 && item.chequeAmount > 0 ? 'Both' : item.cashAmount > 0 ? 'Cash' : 'Cheque')}
                      </span>
                    </div>
                    <div className="col-span-2 text-xs">
                      <div className="font-bold text-slate-600">₹{(item.totalAmount || 0).toLocaleString()}</div>
                      {item.recoveryMethod === 'Cheque' && item.chequeNumber && (
                        <div className="text-slate-400 text-[10px]">Chq: {item.chequeNumber}</div>
                      )}
                    </div>
                    <div className="col-span-2 text-xs">
                      <div className="text-slate-500">Before: ₹{(item.outstandingBefore || item.outstandingAmount || 0).toLocaleString()}</div>
                      <div className="text-slate-600 font-medium">After: ₹{(item.outstandingAfter !== undefined ? item.outstandingAfter : (item.outstandingAmount - item.totalAmount) || 0).toLocaleString()}</div>
                    </div>
                    <div className="col-span-2 text-xs">
                      <span className={`px-1.5 py-0.5 rounded text-[10px] font-bold ${item.status === 'Cleared' ? 'bg-slate-200 text-slate-600' : 'bg-slate-200 text-slate-500'}`}>
                        {item.status || 'Recorded'}
                      </span>
                    </div>
                    <div className="col-span-1">
                      {!isAlreadySegregated && (
                        <button
                          onClick={() => handleDeleteBounceReceived(item.id)}
                          className="text-slate-500 hover:text-slate-700"
                          title="Delete"
                        >
                          <FaTrash className="text-xs" />
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* Bill Cancelled Tab - For Counter Sales */}
        {activeTab === 'billCancelled' && (
          <div>
            <div className="flex justify-between items-center p-2 border-b border-slate-200">
              <div>
                <div className="text-sm font-bold text-slate-800"><span className="text-indigo-600 mr-1.5">&#9632;</span> Bill Cancelled (Counter Sales)</div>
                <div className="text-xs text-slate-400">
                  Total Cancelled: {formatCurrency(getTotalBillCancelled())} / Available: {formatCurrency((() => {
                    const itemsTotal = (collection?.counterSalesCollection?.billCancelItems || [])
                      .reduce((sum, item) => sum + ((item.quantity || 0) * (item.price || 0)), 0);
                    return itemsTotal || collection?.counterSalesCollection?.totalBillCancelAmount || 0;
                  })())}
                  <span className="ml-2 text-slate-500">Press <kbd className="px-1 bg-slate-100 rounded font-mono">+</kbd> to add</span>
                </div>
              </div>
              {!isAlreadySegregated && (() => {
                const itemsTotal = (collection?.counterSalesCollection?.billCancelItems || [])
                  .reduce((sum, item) => sum + ((item.quantity || 0) * (item.price || 0)), 0);
                const available = itemsTotal || collection?.counterSalesCollection?.totalBillCancelAmount || 0;
                return available > 0 && getRemainingBillCancelled() > 0 && !isAddingNew;
              })() && (
                <button
                  onClick={startAddingNewEntry}
                  className="flex items-center gap-1 px-2 py-1 text-xs font-bold rounded bg-indigo-600 text-white hover:bg-indigo-700 shadow-sm"
                  tabIndex={-1}
                >
                  <FaPlus /> Add (Insert)
                </button>
              )}
            </div>

            {/* Inline Add Form for Bill Cancelled */}
            {isAddingNew && activeTab === 'billCancelled' && (
              <div className="bg-slate-50 border-b-2 border-indigo-200 p-4">
                <div className="flex items-center justify-between mb-4">
                  <div className="flex items-center gap-2">
                    <FaPlus className="text-slate-500" />
                    <span className="text-sm font-bold text-slate-700">Allocate Bill Cancellation</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      onClick={handleAddBillCancelled}
                      className="flex items-center gap-1 px-3 py-1.5 bg-indigo-600 text-white rounded-lg hover:bg-indigo-700 text-xs font-bold"
                      title="Save (Enter)"
                    >
                      <FaCheck /> Save
                    </button>
                    <button
                      onClick={cancelAddingNewEntry}
                      className="flex items-center gap-1 px-3 py-1.5 bg-slate-400 text-white rounded-lg hover:bg-slate-500 text-xs font-bold"
                      title="Cancel (Esc)"
                    >
                      <FaTimes /> Cancel
                    </button>
                  </div>
                </div>

                {/* Counter Sales Bill Search */}
                <div className="mb-4">
                  <label className="block text-[11px] font-semibold text-slate-500 uppercase tracking-wider mb-1">Search Counter Sales Bill *</label>
                  <div className="relative">
                    <input
                      ref={firstInputRef}
                      type="text"
                      value={counterSaleBillSearch}
                      onChange={(e) => {
                        setCounterSaleBillSearch(e.target.value);
                        setSelectedCounterSaleBillIndex(0);
                        handleCounterSaleBillSearch(e.target.value);
                      }}
                      onFocus={() => counterSaleBillSearch && setShowCounterSaleBillDropdown(true)}
                      onKeyDown={(e) => {
                        if (!showCounterSaleBillDropdown || counterSaleBills.length === 0) return;
                        if (e.key === 'ArrowDown') { e.preventDefault(); setSelectedCounterSaleBillIndex(prev => Math.min(prev + 1, counterSaleBills.length - 1)); }
                        else if (e.key === 'ArrowUp') { e.preventDefault(); setSelectedCounterSaleBillIndex(prev => Math.max(prev - 1, 0)); }
                        else if (e.key === 'Enter') { e.preventDefault(); if (counterSaleBills[selectedCounterSaleBillIndex]) handleSelectCounterSaleBill(counterSaleBills[selectedCounterSaleBillIndex], 'billCancelled'); }
                        else if (e.key === 'Escape') setShowCounterSaleBillDropdown(false);
                      }}
                      className="w-full md:w-1/2 border border-slate-200 rounded-lg px-3 py-2 text-sm focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
                      placeholder="Search by Bill Number or Customer Name..."
                    />
                    {showCounterSaleBillDropdown && counterSaleBills.length > 0 && (
                      <div className="absolute z-20 w-full md:w-1/2 bg-white border border-slate-300 rounded mt-1 max-h-48 overflow-y-auto shadow-lg">
                        {counterSaleBills.map((bill, idx) => (
                          <div
                            key={bill._id}
                            onClick={() => handleSelectCounterSaleBill(bill, 'billCancelled')}
                            className={`px-3 py-2 cursor-pointer text-sm border-b border-slate-200 ${idx === selectedCounterSaleBillIndex ? 'bg-slate-100' : 'hover:bg-indigo-50/40'}`}
                          >
                            <div className="flex justify-between items-center">
                              <span className="font-medium">{bill.orderNumber}</span>
                              <span className="text-xs text-slate-500 font-bold">{formatCurrency(bill.totalAmount)}</span>
                            </div>
                            <div className="text-slate-400 text-xs">{bill.customerName} • {bill.customerPhone}</div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </div>

                {/* Selected Bill Info */}
                {selectedCounterSaleBill && (
                  <div className="mb-4 bg-white border border-slate-200 rounded-lg shadow-sm p-3">
                    <div className="flex justify-between items-start">
                      <div>
                        <div className="text-sm font-bold text-slate-800">{selectedCounterSaleBill.orderNumber}</div>
                        <div className="text-xs text-slate-500">{selectedCounterSaleBill.customerName} • {selectedCounterSaleBill.customerPhone}</div>
                      </div>
                      <div className="text-right">
                        <div className="text-xs text-slate-400">Bill Amount</div>
                        <div className="text-sm font-bold text-slate-500">{formatCurrency(selectedCounterSaleBill.totalAmount)}</div>
                      </div>
                    </div>
                  </div>
                )}

                {/* Cancelled Amount Input */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-500 uppercase tracking-wider mb-1">Cancelled Amount *</label>
                    <input
                      type="number"
                      value={billCancelledForm.cancelledAmount}
                      onChange={(e) => setBillCancelledForm({ ...billCancelledForm, cancelledAmount: e.target.value })}
                      onKeyDown={(e) => handleInlineFormKeyDown(e, handleAddBillCancelled)}
                      className="w-full border border-slate-200 rounded-lg px-3 py-2 text-sm focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
                      placeholder="Enter cancelled amount"
                      min="0"
                    />
                    <div className="text-xs text-slate-400 mt-1">
                      Only enter the amount to be cancelled (partial cancellation allowed)
                    </div>
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-500 uppercase tracking-wider mb-1">Remarks</label>
                    <input
                      type="text"
                      value={billCancelledForm.remarks}
                      onChange={(e) => setBillCancelledForm({ ...billCancelledForm, remarks: e.target.value })}
                      onKeyDown={(e) => handleInlineFormKeyDown(e, handleAddBillCancelled)}
                      className="w-full border border-slate-200 rounded-lg px-3 py-2 text-sm focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
                      placeholder="Optional remarks"
                    />
                  </div>
                </div>
              </div>
            )}

            {/* Bill Cancelled List */}
            {billCancelledAllocations.length === 0 && !isAddingNew ? (
              <div className="p-4 text-center text-slate-400 text-sm">
                No bill cancellations allocated yet. Press <kbd className="px-1 bg-slate-200 rounded font-mono">+</kbd> to add.
              </div>
            ) : (
              <div className="divide-y divide-slate-200">
                {/* Header */}
                <div className="grid grid-cols-12 gap-2 p-2 bg-gradient-to-r from-slate-50 to-slate-100 text-[11px] font-semibold text-slate-500 uppercase tracking-wider sticky top-0">
                  <div className="col-span-2">Bill Number</div>
                  <div className="col-span-3">Customer</div>
                  <div className="col-span-2">Bill Amount</div>
                  <div className="col-span-2">Cancelled Amt</div>
                  <div className="col-span-2">Remarks</div>
                  <div className="col-span-1">Actions</div>
                </div>
                {/* Rows */}
                {billCancelledAllocations.map((item, index) => (
                  <div key={item.id || index} className="grid grid-cols-12 gap-2 p-2 hover:bg-indigo-50/40 items-center">
                    <div className="col-span-2 text-xs font-mono text-slate-800">{item.orderNumber || '-'}</div>
                    <div className="col-span-3 text-xs">
                      <div className="font-medium text-slate-800">{item.customerName || '-'}</div>
                      <div className="text-slate-400">{item.customerPhone || ''}</div>
                    </div>
                    <div className="col-span-2 text-xs font-bold text-slate-600">
                      {formatCurrency(item.originalAmount || 0)}
                    </div>
                    <div className="col-span-2 text-xs font-bold text-slate-500">
                      {formatCurrency(item.cancelledAmount || 0)}
                    </div>
                    <div className="col-span-2 text-xs text-slate-500 truncate" title={item.remarks || ''}>
                      {item.remarks || '-'}
                    </div>
                    <div className="col-span-1">
                      {!isAlreadySegregated && (
                        <button
                          onClick={() => handleDeleteBillCancelled(item.id)}
                          className="text-slate-500 hover:text-slate-700"
                          title="Delete"
                        >
                          <FaTrash className="text-xs" />
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* Expense Tab */}
        {activeTab === 'expense' && (
          <div className="p-3">
            <div className="text-sm font-bold text-slate-800 mb-2"><span className="text-indigo-600 mr-1.5">&#9632;</span> Daily Expense</div>
            
            {/* Driver Submitted Expenses - New Multiple Expense Format */}
            {collection?.commonCollection?.expenses && collection.commonCollection.expenses.length > 0 ? (
              <div className="space-y-3">
                {/* Total Summary Card */}
                <div className="bg-slate-50 border border-slate-200 rounded p-3">
                  <div className="flex items-center justify-between mb-2">
                    <div className="flex items-center gap-2">
                      <FaMoneyBill className="text-slate-600" />
                      <span className="text-xs font-bold text-slate-700">Driver Expenses</span>
                    </div>
                    <div className="text-lg font-bold text-slate-800">
                      {formatCurrency(collection.commonCollection.totalExpenseAmount || 
                        collection.commonCollection.expenses.reduce((sum, exp) => sum + (exp.amount || 0), 0))}
                    </div>
                  </div>
                  <div className="text-xs text-slate-500">
                    {collection.commonCollection.expenses.length} expense{collection.commonCollection.expenses.length !== 1 ? 's' : ''} submitted by driver
                  </div>
                </div>

                {/* Individual Expense Items */}
                <div className="space-y-2">
                  {collection.commonCollection.expenses.map((expense, index) => (
                    <div key={index} className="bg-white border border-slate-200 rounded-lg shadow-sm p-2 flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <div className={`w-2 h-2 rounded-full ${
                          expense.category === 'COIN' ? 'bg-yellow-500' :
                          expense.category === 'TEA' ? 'bg-amber-600' :
                          expense.category === 'Loder Lunch' ? 'bg-orange-500' :
                          expense.category === 'Extra Loder' ? 'bg-red-500' :
                          expense.category === '10 LODER' ? 'bg-purple-500' :
                          expense.category === 'Office Supplies' ? 'bg-blue-500' :
                          expense.category === 'Transport' ? 'bg-green-500' :
                          expense.category === 'Maintenance' ? 'bg-slate-500' :
                          expense.category === 'Utilities' ? 'bg-cyan-500' :
                          expense.category === 'Salary Advance' ? 'bg-pink-500' :
                          expense.category === 'Petty Cash' ? 'bg-indigo-500' :
                          'bg-slate-400'
                        }`}></div>
                        <div>
                          <div className="text-xs font-medium text-slate-700">{expense.category}</div>
                          {expense.description && (
                            <div className="text-xs text-slate-400">{expense.description}</div>
                          )}
                        </div>
                      </div>
                      <div className="text-sm font-bold text-slate-600">{formatCurrency(expense.amount)}</div>
                    </div>
                  ))}
                </div>

                {/* Expense Created Status */}
                {expenseCreated && expenseData && (
                  <div className="bg-slate-100 border border-slate-200 rounded p-2 flex items-center gap-2">
                    <FaCheckCircle className="text-slate-500" />
                    <span className="text-xs text-slate-600">Expense record created in system</span>
                  </div>
                )}
              </div>
            ) : expenseCreated && expenseData ? (
              <div className="bg-slate-100 border border-slate-200 rounded p-3">
                <div className="flex items-center gap-2 mb-2">
                  <FaCheckCircle className="text-slate-500" />
                  <span className="text-xs font-bold text-slate-700">Expense Created</span>
                </div>
                <div className="grid grid-cols-2 gap-2 text-xs">
                  <div>
                    <div className="text-slate-400">Amount</div>
                    <div className="font-bold text-slate-600">{formatCurrency(expenseData.amount)}</div>
                  </div>
                  <div>
                    <div className="text-slate-400">Category</div>
                    <div className="font-bold text-slate-800">{expenseData.category}</div>
                  </div>
                </div>
              </div>
            ) : (collection?.commonCollection?.dailyExpenseAmount || 0) > 0 ? (
              <div className="bg-slate-100 border border-slate-200 rounded p-3">
                <div className="flex items-center gap-2 mb-2">
                  <FaMoneyBill className="text-slate-500" />
                  <span className="text-xs font-bold text-slate-700">Pending Expense (Legacy)</span>
                </div>
                <div className="text-xs">
                  <div className="font-bold text-slate-800 mb-1">{formatCurrency(collection?.commonCollection?.dailyExpenseAmount || 0)}</div>
                  <div className="text-slate-500">Will be created when saving bifurcation</div>
                </div>
              </div>
            ) : (
              <div className="bg-slate-50 border border-slate-200 rounded p-3">
                <div className="flex items-center gap-2 mb-2">
                  <FaMoneyBill className="text-slate-300" />
                  <span className="text-xs font-bold text-slate-400">No Expenses</span>
                </div>
                <div className="text-xs text-slate-400">
                  No expenses submitted by driver for this collection
                </div>
              </div>
            )}
          </div>
        )}

        {/* RGB Tab */}
        {activeTab === 'rgb' && (
          <div className="p-3">
            <div className="text-sm font-bold text-slate-800 mb-2"><span className="text-indigo-600 mr-1.5">&#9632;</span> RGB - Bottle Reconciliation</div>
            
            {/* Calculate RGB values with fallback from items if stored value is 0 */}
            {/* ALL arithmetic done in PCS format (boxes.pieces, pack size 24) */}
            {(() => {
              // Get stored values — NEVER use sales qty override for RGB calculations
              // rgbCalculation.sellQty is RGB-only and must be preserved for accurate short/more
              let sellQty = collection?.rgbCalculation?.sellQty || 0;
              let rgbLoaded = collection?.rgbCalculation?.totalRGBLoaded || 0;
              const actualReturn = collection?.rgbCalculation?.actualReturn || 0;
              const salesQty = getSalesQtyBreakdown(collection, settlementDriverStats);

              // ⚠️ IMPORTANT: Do NOT use sales qty override for RGB short/more calculations
              // The override is for settlement display only; RGB uses its own tracked quantities
              // if (salesQty.hasOverride) { sellQty = salesQty.totalNet; } // ← REMOVED: causes wrong short/more
              
              // FALLBACK: If sellQty is 0 but we have pickListItems, calculate from RGB items
              // Match by category1/category2 OR by the isRgb flag set during enrichment
              // NOTE: Do NOT gate on salesQty.hasOverride — sales overrides are independent of RGB values
              if (sellQty === 0 && collection?.driverLoadId?.pickListItems?.length > 0) {
                const rgbItems = collection.driverLoadId.pickListItems.filter(item => {
                  const cat1 = (item.category1 || '').toUpperCase();
                  const cat2 = (item.category2 || '').toUpperCase();
                  return cat1.includes('RGB') || cat2.includes('RGB') || item.isRgb === true;
                });
                // Sum sellQty in pcs format: convert each to pieces, sum, convert back
                const totalSellPieces = rgbItems.reduce((sum, item) => sum + pcsToTotalPieces(item.sellQty || 0), 0);
                sellQty = totalPiecesToPcs(totalSellPieces);
                const totalLoadPieces = rgbItems.reduce((sum, item) => sum + pcsToTotalPieces(item.loQty || 0), 0);
                rgbLoaded = totalPiecesToPcs(totalLoadPieces);
                console.log('RGB Fallback (pcs):', { sellQty, rgbLoaded, itemCount: rgbItems.length });
              }
              
              // Also check pickListTotals
              if (sellQty === 0) {
                sellQty = collection?.driverLoadId?.pickListTotals?.rgbTotalSellQty || 0;
                rgbLoaded = collection?.driverLoadId?.pickListTotals?.rgbTotalLoQty || 0;
              }
              
              // Also check from populated pickListId
              if (sellQty === 0) {
                sellQty = collection?.driverLoadId?.pickListId?.rgbTotalSellQty || 0;
                rgbLoaded = collection?.driverLoadId?.pickListId?.rgbTotalLoQty || 0;
              }
              
              // Recalculate day-wise short/more using PCS format (not direct decimal subtraction)
              // When RGB calc exists, use stored dayWiseShort (already calculated correctly on backend)
              // Otherwise calculate from sellQty - actualReturn
              const dayWiseShort = collection?.rgbCalculation?.dayWiseShort !== undefined && collection.rgbCalculation.dayWiseShort !== null
                ? collection.rgbCalculation.dayWiseShort
                : subtractPcs(sellQty, actualReturn);
              
              // Cumulative: use stored cumulativeShort if available from rgbCalculation
              // Otherwise use driver-wise stats or fallback to day-wise
              const storedCumulative = collection?.rgbCalculation?.cumulativeShort || 0;
              const statsCumulative = settlementDriverStats?.latestCumulativeShort;
              const hasStatsCumulative = statsCumulative !== null && statsCumulative !== undefined;
              const cumulativeShort = storedCumulative !== 0
                ? storedCumulative
                : (hasStatsCumulative ? Number(statsCumulative) : dayWiseShort);
              
              return (
            <>
            {/* Show RGB Calculation from collection if available (after admin settles) */}
            {collection?.rgbCalculation && isAlreadySegregated ? (
              <div className="space-y-3">
                {/* RGB Summary Card */}
                <div className="bg-slate-100 border border-slate-200 rounded p-3">
                  <div className="flex items-center gap-2 mb-3">
                    <FaCheckCircle className="text-slate-500" />
                    <span className="text-xs font-bold text-slate-700">RGB Calculation Complete</span>
                    {sellQty !== (collection?.rgbCalculation?.sellQty || 0) && (
                      <span className="text-xs text-slate-500 ml-2">(Recalculated from items)</span>
                    )}
                  </div>
                  
                  {/* Main Metrics Grid — all values shown in pcs format */}
                  <div className="grid grid-cols-4 gap-2 text-xs mb-3">
                    <div className="text-center bg-white rounded p-2 border border-slate-200">
                      <div className="text-slate-400">RGB Load</div>
                      <div className="font-bold text-slate-600 text-lg">{formatPcs(rgbLoaded)}</div>
                    </div>
                    <div className="text-center bg-white rounded p-2 border border-slate-200">
                      <div className="text-slate-400">Sell Qty</div>
                      <div className="font-bold text-slate-600 text-lg">{formatPcs(sellQty)}</div>
                    </div>
                    <div className="text-center bg-white rounded p-2 border border-slate-200">
                      <div className="text-slate-400">Actual Return</div>
                      <div className="font-bold text-slate-600 text-lg">{formatPcs(actualReturn)}</div>
                    </div>
                    <div className="text-center bg-white rounded p-2 border border-slate-200">
                      <div className="text-slate-400">Empty Field</div>
                      <div className="font-bold text-slate-600 text-lg">{formatPcs(collection.rgbCalculation.emptyField || 0)}</div>
                    </div>
                  </div>
                  
                  {/* Day-Wise and Cumulative */}
                  <div className="grid grid-cols-2 gap-3">
                    <div className={`text-center rounded p-3 border ${dayWiseShort > 0 ? 'bg-slate-100 border-slate-200' : 'bg-slate-100 border-slate-200'}`}>
                      <div className="text-slate-500 text-xs font-medium">Day-Wise Short/More</div>
                      <div className={`font-bold text-xl ${dayWiseShort > 0 ? 'text-slate-600' : 'text-slate-600'}`}>
                        {formatPcs(Math.abs(dayWiseShort))}
                      </div>
                      <div className="text-xs text-slate-400 mt-1">
                        {dayWiseShort > 0 ? 'Short (Missing)' : dayWiseShort < 0 ? 'More (Excess)' : 'Balanced'}
                      </div>
                    </div>
                    <div className={`text-center rounded p-3 border ${cumulativeShort > 0 ? 'bg-slate-100 border-slate-200' : 'bg-slate-100 border-slate-200'}`}>
                      <div className="text-slate-500 text-xs font-medium">Cumulative Short/More</div>
                      <div className={`font-bold text-xl ${cumulativeShort > 0 ? 'text-slate-600' : 'text-slate-600'}`}>
                        {formatPcs(Math.abs(cumulativeShort))}
                      </div>
                      <div className="text-xs text-slate-400 mt-1">
                        {cumulativeShort > 0 ? 'Total Pending Recovery' : cumulativeShort < 0 ? 'Excess with Driver' : 'All Clear'}
                      </div>
                    </div>
                  </div>
                  
                  {/* Formula Display - PCS FORMAT */}
                  <div className="mt-3 pt-2 border-t border-slate-200">
                    <div className="text-xs text-slate-500 font-medium">Calculation (Boxes.Pcs, Pack=24):</div>
                    <div className="text-xs text-slate-400 mt-1">
                      Day Short/More = Sell Qty − Actual Return = {formatPcs(sellQty)} − {formatPcs(actualReturn)} = {formatPcs(Math.abs(dayWiseShort))}
                    </div>
                    <div className="text-xs text-slate-300 mt-0.5">
                      ({pcsToTotalPieces(sellQty)} pcs − {pcsToTotalPieces(actualReturn)} pcs = {Math.abs(pcsToTotalPieces(sellQty) - pcsToTotalPieces(actualReturn))} pcs)
                    </div>
                    <div className="text-xs text-slate-300 italic">
                      Positive = Short (driver owes), Negative = More (excess returned)
                    </div>
                  </div>
                </div>
              </div>
            ) : (
              // PREVIEW: Show calculated RGB details BEFORE saving (effects run AFTER saving)
              (() => {
                // Calculate preview values from source data
                let previewSellQty = 0;
                let previewRgbLoaded = 0;
                // Try from pickListItems first — sum in pcs format
                // Match by category1/category2 containing 'RGB', OR by the isRgb flag
                if (collection?.driverLoadId?.pickListItems?.length > 0) {
                  const rgbItems = collection.driverLoadId.pickListItems.filter(item => {
                    const cat1 = (item.category1 || '').toUpperCase();
                    const cat2 = (item.category2 || '').toUpperCase();
                    return cat1.includes('RGB') || cat2.includes('RGB') || item.isRgb === true;
                  });
                  const totalSellPieces = rgbItems.reduce((sum, item) => sum + pcsToTotalPieces(item.sellQty || 0), 0);
                  previewSellQty = totalPiecesToPcs(totalSellPieces);
                  const totalLoadPieces = rgbItems.reduce((sum, item) => sum + pcsToTotalPieces(item.loQty || 0), 0);
                  previewRgbLoaded = totalPiecesToPcs(totalLoadPieces);
                }
                
                // Fallback to pickListTotals (now correctly populated by backend repair logic)
                if (previewSellQty === 0) {
                  previewSellQty = collection?.driverLoadId?.pickListTotals?.rgbTotalSellQty || 0;
                  previewRgbLoaded = collection?.driverLoadId?.pickListTotals?.rgbTotalLoQty || 0;
                }
                
                // Fallback to pickListId (populated PickListExtracted document)
                if (previewSellQty === 0) {
                  previewSellQty = collection?.driverLoadId?.pickListId?.rgbTotalSellQty || 0;
                  previewRgbLoaded = collection?.driverLoadId?.pickListId?.rgbTotalLoQty || 0;
                }
                
                // Get empty bottles received from driver's submission.
                // Driver app sends at ROOT level; commonCollection may be absent for older records.
                const previewEmptyReceived = collection?.commonCollection?.emptyBottlesReceived ?? collection?.emptyBottlesReceived ?? 0;
                
                // Calculate preview day-wise short in PCS format (what WILL be saved)
                const previewDayWiseShort = subtractPcs(previewSellQty, previewEmptyReceived);
                
                return (
                  <div className="space-y-3">
                    {/* Preview Header */}
                    <div className="bg-slate-50 border border-slate-200 rounded p-3">
                      <div className="flex items-center gap-2 mb-3">
                        <FaWineBottle className="text-slate-600" />
                        <span className="text-sm font-bold text-slate-700">RGB Preview</span>
                        <div className="flex items-center gap-2 ml-auto">
                          <span className="text-sm text-slate-500 font-medium">Edit Empty Received:</span>
                          <input
                            type="number"
                            value={inlineEmptyBottles}
                            onChange={e => setInlineEmptyBottles(e.target.value)}
                            placeholder={String(previewEmptyReceived)}
                            className="w-24 border border-slate-300 rounded px-2 py-1.5 text-sm text-center focus:ring-1 focus:ring-indigo-400 focus:outline-none"
                            onKeyDown={e => { if (e.key === 'Enter') handleSaveInlineEmptyBottles(); if (e.key === 'Escape') setInlineEmptyBottles(''); }}
                          />
                          <button
                            onClick={handleSaveInlineEmptyBottles}
                            disabled={savingEmptyBottles || inlineEmptyBottles === ''}
                            className="px-3 py-1.5 bg-indigo-600 text-white text-sm font-semibold rounded hover:bg-indigo-700 disabled:opacity-40"
                          >
                            {savingEmptyBottles ? '...' : 'Save'}
                          </button>
                        </div>
                      </div>
                      
                      {/* Main Metrics Grid - Preview */}
                      <div className="grid grid-cols-3 gap-2 text-xs mb-3">
                            <div className="text-center bg-white rounded p-2 border border-slate-200">
                              <div className="text-slate-400">RGB Load</div>
                              <div className="font-bold text-slate-600 text-lg">{formatPcs(previewRgbLoaded)}</div>
                            </div>
                            <div className="text-center bg-white rounded p-2 border border-slate-200">
                              <div className="text-slate-400">Sell Qty</div>
                              <div className="font-bold text-slate-600 text-lg">{formatPcs(previewSellQty)}</div>
                            </div>
                            <div className="text-center bg-white rounded p-2 border border-slate-200">
                              <div className="text-slate-400">Empty Received</div>
                              <div className="font-bold text-slate-600 text-lg">{formatPcs(previewEmptyReceived)}</div>
                            </div>
                          </div>
                          
                          {/* Preview Day-Wise Short */}
                          <div className={`text-center rounded p-3 border ${previewDayWiseShort > 0 ? 'bg-red-50 border-red-300' : previewDayWiseShort < 0 ? 'bg-green-50 border-green-300' : 'bg-slate-100 border-slate-200'}`}>
                            <div className="text-slate-500 text-xs font-medium">Day-Wise Short/More (Preview)</div>
                            <div className={`font-bold text-xl ${previewDayWiseShort > 0 ? 'text-red-600' : previewDayWiseShort < 0 ? 'text-green-600' : 'text-slate-600'}`}>
                              {formatPcs(Math.abs(previewDayWiseShort))}
                            </div>
                            <div className="text-xs text-slate-400 mt-1">
                              {previewDayWiseShort > 0 ? 'Short (Driver owes bottles)' : previewDayWiseShort < 0 ? 'More (Excess returned)' : 'Balanced'}
                            </div>
                          </div>
                          
                          {/* Formula Display — PCS format */}
                          <div className="mt-3 pt-2 border-t border-slate-200">
                            <div className="text-xs text-slate-600 font-medium">Calculation (Boxes.Pcs, Pack=24):</div>
                            <div className="text-xs text-slate-500 mt-1">
                              Day Short/More = Sell Qty − Empty Received = {formatPcs(previewSellQty)} − {formatPcs(previewEmptyReceived)} = {formatPcs(Math.abs(previewDayWiseShort))}
                            </div>
                            <div className="text-xs text-slate-300 mt-0.5">
                              ({pcsToTotalPieces(previewSellQty)} pcs − {pcsToTotalPieces(previewEmptyReceived)} pcs = {Math.abs(pcsToTotalPieces(previewSellQty) - pcsToTotalPieces(previewEmptyReceived))} pcs)
                            </div>
                          </div>
                          
                          {/* Info Note */}
                          <div className="mt-3 pt-2 border-t border-slate-200">
                            <div className="text-xs text-slate-500 italic">
                              ⓘ This is a preview. Cumulative tracking & ledger effects will be applied after saving.
                            </div>
                          </div>
                    </div>
                  </div>
                );
              })()
            )}
            </>
              );
            })()}
          </div>
        )}
      </div>

      {/* ========== STICKY BIFURCATION STATUS BAR - COMPACT ========== */}
      {!isAlreadySegregated && collection && (
        <div
          className="fixed bottom-0 right-0 z-30 border-t border-indigo-700/60 shadow-2xl"
          style={{
            left: 'var(--sidebar-w, 14rem)',
            background: 'linear-gradient(90deg, #1e1b4b 0%, #312e81 50%, #3730a3 100%)'
          }}
        >
          <div className="px-4 py-2">
            <div className="flex items-center justify-between gap-2 text-[11px]">
              
              {/* PICKLIST */}
              {collection.picklistCollection && (
                <div className="flex items-center gap-2">
                  <span className="font-bold text-indigo-200 uppercase tracking-wider">Picklist:</span>
                  <span className={`px-1.5 py-0.5 rounded font-semibold ${getSectionRemaining.picklist?.cheque === 0 ? 'bg-emerald-500/90 text-white' : 'bg-amber-400 text-slate-900'}`}>
                    Chq {getSectionRemaining.picklist?.cheque === 0 ? '✓' : `₹${(getSectionRemaining.picklist?.cheque || 0).toLocaleString()}`}
                  </span>
                  <span className={`px-1.5 py-0.5 rounded font-semibold ${getSectionRemaining.picklist?.credit === 0 ? 'bg-emerald-500/90 text-white' : 'bg-amber-400 text-slate-900'}`}>
                    Crd {getSectionRemaining.picklist?.credit === 0 ? '✓' : `₹${(getSectionRemaining.picklist?.credit || 0).toLocaleString()}`}
                  </span>
                </div>
              )}

              <div className="h-4 w-px bg-indigo-600/60"></div>

              {/* COUNTER */}
              {collection.counterSalesCollection && (
                <div className="flex items-center gap-2">
                  <span className="font-bold text-indigo-200 uppercase tracking-wider">Counter:</span>
                  <span className={`px-1.5 py-0.5 rounded font-semibold ${getSectionRemaining.counterSales?.cheque === 0 ? 'bg-emerald-500/90 text-white' : 'bg-amber-400 text-slate-900'}`}>
                    Chq {getSectionRemaining.counterSales?.cheque === 0 ? '✓' : `₹${(getSectionRemaining.counterSales?.cheque || 0).toLocaleString()}`}
                  </span>
                  <span className={`px-1.5 py-0.5 rounded font-semibold ${getSectionRemaining.counterSales?.credit === 0 ? 'bg-emerald-500/90 text-white' : 'bg-amber-400 text-slate-900'}`}>
                    Crd {getSectionRemaining.counterSales?.credit === 0 ? '✓' : `₹${(getSectionRemaining.counterSales?.credit || 0).toLocaleString()}`}
                  </span>
                  {/* Bill Cancel status - driver app handles this now, show as info only */}
                  {((collection?.counterSalesCollection?.billCancelItems || []).length > 0) && (
                    <span className="px-1.5 py-0.5 rounded bg-indigo-600/70 text-indigo-100 text-xs">
                      Cancel: ₹{(collection?.counterSalesCollection?.billCancelItems || [])
                        .reduce((sum, item) => sum + ((item.quantity || 0) * (item.price || 0)), 0).toLocaleString()} (Driver)
                    </span>
                  )}
                </div>
              )}

              <div className="h-4 w-px bg-indigo-600/60"></div>

              {/* COMMON */}
              {((collection?.commonCollection?.totalCreditReceived || 0) > 0 || (collection?.commonCollection?.totalBounceReceived || 0) > 0) && (
                <div className="flex items-center gap-2">
                  <span className="font-bold text-indigo-200 uppercase tracking-wider">Common:</span>
                  {(collection?.commonCollection?.totalCreditReceived || 0) > 0 && (
                    <span className={`px-1.5 py-0.5 rounded font-semibold ${getRemainingCreditReceived() === 0 ? 'bg-emerald-500/90 text-white' : 'bg-amber-400 text-slate-900'}`}>
                      CrRecv {getRemainingCreditReceived() === 0 ? '✓' : `₹${getRemainingCreditReceived().toLocaleString()}`}
                    </span>
                  )}
                  {(collection?.commonCollection?.totalBounceReceived || 0) > 0 && (
                    <span className={`px-1.5 py-0.5 rounded font-semibold ${getRemainingBounceReceived() === 0 ? 'bg-emerald-500/90 text-white' : 'bg-amber-400 text-slate-900'}`}>
                      Bounce {getRemainingBounceReceived() === 0 ? '✓' : `₹${getRemainingBounceReceived().toLocaleString()}`}
                    </span>
                  )}
                </div>
              )}

              {/* STATUS */}
              <div className={`ml-auto px-3 py-1 rounded-lg font-bold text-xs tracking-wide border ${isFullyBifurcated() ? 'bg-emerald-500 text-white border-emerald-400 shadow-emerald-500/30 shadow-md' : 'bg-amber-400 text-slate-900 border-amber-300 shadow-amber-400/30 shadow-md'}`}>
                {isFullyBifurcated() ? '✅ Ready to Submit' : '⏳ Pending'}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Add Cheque Modal - Compact */}
      {showAddChequeModal && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-3">
          <div className="bg-white rounded-lg border border-slate-200 shadow-lg max-w-md w-full">
            <div className="bg-slate-800 text-white px-3 py-2 flex items-center justify-between">
              <h3 className="text-sm font-bold">Add Cheque</h3>
              <button onClick={() => {
                setShowAddChequeModal(false);
              }} className="text-white/80 hover:text-white">
                <FaTimes className="text-xs" />
              </button>
            </div>
            <div className="p-3 space-y-3">
              {/* Customer Selection */}
              <div>
                <label className="block text-[11px] font-semibold text-slate-500 uppercase tracking-wider mb-1">Shop</label>
                <div className="relative" ref={shopDropdownRef}>
                  <FaSearch className="absolute left-2 top-2 text-slate-300 text-xs" />
                  <input
                    type="text"
                    value={shopSearchTerm || chequeForm.shopName}
                    onChange={(e) => {
                      const value = e.target.value;
                      setShopSearchTerm(value);
                      setChequeForm({ ...chequeForm, shopName: value });
                    }}
                    onFocus={() => shopSearchTerm && setShowShopDropdown(true)}
                    className="w-full border border-slate-200 rounded-lg pl-8 pr-2 py-1.5 text-xs"
                    placeholder="Search or type customer name..."
                  />
                  {showShopDropdown && filteredShops.length > 0 && (
                    <div className="absolute z-10 w-full bg-white border border-slate-300 rounded mt-1 max-h-40 overflow-y-auto">
                      {filteredShops.map(shop => (
                        <div
                          key={shop._id}
                          onClick={() => handleSelectShop(shop, 'cheque')}
                          className="px-2 py-1.5 hover:bg-indigo-50/40 cursor-pointer text-xs border-b border-slate-200"
                        >
                          <div className="font-medium">{shop.shopName || shop.name}</div>
                          <div className="text-slate-400">{shop.phone} • {shop.type}</div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
                <p className="text-xs text-slate-400 mt-0.5">If customer not found, it will be auto-created on save</p>
              </div>

              {/* Bill Type Selection with Remaining Info */}
              <div>
                <label className="block text-[11px] font-semibold text-slate-500 uppercase tracking-wider mb-1">Bill Type</label>
                <select
                  value={chequeForm.billType}
                  onChange={(e) => setChequeForm({ ...chequeForm, billType: e.target.value })}
                  className="w-full border border-slate-200 rounded-lg px-2 py-1.5 text-xs"
                >
                  <option value="Picklist">Picklist</option>
                  <option value="Counter">Counter Sales</option>
                </select>
                {/* Show remaining amount for selected bill type */}
                <div className={`mt-1 px-2 py-1 rounded text-xs font-bold ${
                  (chequeForm.billType === 'Picklist' ? getSectionRemaining.picklist?.cheque : getSectionRemaining.counterSales?.cheque) === 0 
                    ? 'bg-slate-100 text-slate-500' 
                    : 'bg-slate-200 text-slate-700'
                }`}>
                  💡 {chequeForm.billType} Cheque Remaining: ₹{(
                    chequeForm.billType === 'Picklist' 
                      ? getSectionRemaining.picklist?.cheque || 0 
                      : getSectionRemaining.counterSales?.cheque || 0
                  ).toLocaleString()}
                </div>
              </div>

              {/* Cheque Details */}
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-[11px] font-semibold text-slate-500 uppercase tracking-wider mb-1">Cheque # (6 digits)</label>
                  <input
                    type="text"
                    inputMode="numeric"
                    pattern="[0-9]*"
                    value={chequeForm.chequeNumber}
                    onChange={(e) => setChequeForm({ ...chequeForm, chequeNumber: e.target.value.replace(/\D/g, '').slice(0, 6) })}
                    className="w-full border border-slate-200 rounded-lg px-2 py-1.5 text-xs"
                    placeholder="123456"
                    maxLength={6}
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-slate-500 uppercase tracking-wider mb-1">Amount</label>
                  <input
                    type="number"
                    value={chequeForm.amount}
                    onChange={(e) => setChequeForm({ ...chequeForm, amount: e.target.value })}
                    className="w-full border border-slate-200 rounded-lg px-2 py-1.5 text-xs"
                    placeholder="0.00"
                  />
                  {/* Show remaining after this entry */}
                  {chequeForm.amount && (
                    <div className="text-[10px] text-slate-400 mt-0.5">
                      After this: ₹{Math.max(0, (
                        chequeForm.billType === 'Picklist' 
                          ? (getSectionRemaining.picklist?.cheque || 0) 
                          : (getSectionRemaining.counterSales?.cheque || 0)
                      ) - parseFloat(chequeForm.amount || 0)).toLocaleString()} left
                    </div>
                  )}
                </div>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-[11px] font-semibold text-slate-500 uppercase tracking-wider mb-1">Bank</label>
                  <input
                    type="text"
                    list="bank-names-list"
                    value={chequeForm.bankName}
                    onChange={(e) => setChequeForm({ ...chequeForm, bankName: e.target.value })}
                    className="w-full border border-slate-200 rounded-lg px-2 py-1.5 text-xs"
                    placeholder="Bank name"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-slate-500 uppercase tracking-wider mb-1">Cheque Date</label>
                  <input
                    type="date"
                    value={chequeForm.chequeDate}
                    onChange={(e) => setChequeForm({ ...chequeForm, chequeDate: limitDateYear(e.target.value) })}
                    className="w-full border border-slate-200 rounded-lg px-2 py-1.5 text-xs"
                  />
                </div>
              </div>

              {/* Remarks */}
              <div>
                <label className="block text-[11px] font-semibold text-slate-500 uppercase tracking-wider mb-1">Remarks</label>
                <input
                  type="text"
                  value={chequeForm.remarks}
                  onChange={(e) => setChequeForm({ ...chequeForm, remarks: e.target.value })}
                  className="w-full border border-slate-200 rounded-lg px-2 py-1.5 text-xs"
                  placeholder="Optional notes..."
                />
              </div>

              {/* Info Message */}
              <div className="bg-slate-100 border border-slate-200 rounded p-2">
                <p className="text-xs text-slate-700">
                  <span className="font-bold">Note:</span> Cheque will be stored in Cheque Management and Credit Ledger will be auto-updated for the selected party on save.
                </p>
              </div>

              {/* Action Buttons */}
              <div className="flex gap-2 pt-2">
                <button
                  onClick={() => {
                    setShowAddChequeModal(false);
                  }}
                  className="flex-1 px-3 py-1.5 border border-slate-300 rounded text-xs font-bold text-slate-600 hover:bg-slate-50"
                >
                  Cancel
                </button>
                <button
                  onClick={handleAddCheque}
                  className="flex-1 px-3 py-1.5 bg-indigo-600 text-white rounded-lg text-xs font-bold hover:bg-indigo-700"
                >
                  Add Cheque
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Add Credit Modal - Compact */}
      {showAddCreditModal && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-3">
          <div className="bg-white rounded-lg border border-slate-200 shadow-lg max-w-lg w-full max-h-[90vh] overflow-y-auto">
            <div className="bg-slate-800 text-white px-3 py-2 flex items-center justify-between sticky top-0 z-10">
              <h3 className="text-sm font-bold">Add Credit</h3>
              <button onClick={() => setShowAddCreditModal(false)} className="text-white/80 hover:text-white">
                <FaTimes className="text-xs" />
              </button>
            </div>
            <div className="p-3 space-y-2">
              {/* Date (Auto Today) */}
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-[11px] font-semibold text-slate-500 uppercase tracking-wider mb-1">Date</label>
                  <input
                    type="date"
                    value={creditForm.creditDate || new Date().toISOString().split('T')[0]}
                    onChange={(e) => setCreditForm({ ...creditForm, creditDate: e.target.value })}
                    className="w-full border border-slate-200 rounded-lg px-2 py-1.5 text-xs bg-slate-100"
                    readOnly
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-slate-500 uppercase tracking-wider mb-1">Invoice Number</label>
                  <input
                    type="text"
                    value={creditForm.invoiceNumber}
                    onChange={(e) => setCreditForm({ ...creditForm, invoiceNumber: e.target.value })}
                    className="w-full border border-slate-200 rounded-lg px-2 py-1.5 text-xs"
                    placeholder="Enter invoice #"
                  />
                </div>
              </div>

              {/* Outlet Name */}
              <div>
                <label className="block text-[11px] font-semibold text-slate-500 uppercase tracking-wider mb-1">Outlet Name</label>
                <div className="relative" ref={shopDropdownRef}>
                  <FaSearch className="absolute left-2 top-2 text-slate-300 text-xs" />
                  <input
                    type="text"
                    value={shopSearchTerm || creditForm.shopName}
                    onChange={(e) => {
                      const value = e.target.value;
                      setShopSearchTerm(value);
                      setCreditForm({ ...creditForm, shopName: value });
                    }}
                    onFocus={() => shopSearchTerm && setShowShopDropdown(true)}
                    className="w-full border border-slate-200 rounded-lg pl-8 pr-2 py-1.5 text-xs"
                    placeholder="Search or type outlet name..."
                  />
                  {showShopDropdown && filteredShops.length > 0 && (
                    <div className="absolute z-10 w-full bg-white border border-slate-300 rounded mt-1 max-h-40 overflow-y-auto">
                      {filteredShops.map(shop => (
                        <div
                          key={shop._id}
                          onClick={() => handleSelectShop(shop, 'credit')}
                          className="px-2 py-1.5 hover:bg-indigo-50/40 cursor-pointer text-xs border-b border-slate-200"
                        >
                          <div className="font-medium">{shop.shopName || shop.name}</div>
                          <div className="text-slate-400">{shop.phone} • {shop.type}</div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
                <p className="text-xs text-slate-400 mt-0.5">If outlet not found, it will be auto-created on save</p>
              </div>

              {/* Bill Type */}
              <div>
                <label className="block text-[11px] font-semibold text-slate-500 uppercase tracking-wider mb-1">Bill Type</label>
                <select
                  value={creditForm.billType}
                  onChange={(e) => setCreditForm({ ...creditForm, billType: e.target.value })}
                  className="w-full border border-slate-200 rounded-lg px-2 py-1.5 text-xs"
                >
                  <option value="Picklist">Picklist</option>
                  <option value="Counter">Counter Sales</option>
                </select>
                {/* Show remaining amount for selected bill type */}
                <div className={`mt-1 px-2 py-1 rounded text-xs font-bold ${
                  (creditForm.billType === 'Picklist' ? getSectionRemaining.picklist?.credit : getSectionRemaining.counterSales?.credit) === 0 
                    ? 'bg-slate-100 text-slate-500' 
                    : 'bg-slate-200 text-slate-700'
                }`}>
                  💡 {creditForm.billType} Credit Remaining: ₹{(
                    creditForm.billType === 'Picklist' 
                      ? getSectionRemaining.picklist?.credit || 0 
                      : getSectionRemaining.counterSales?.credit || 0
                  ).toLocaleString()}
                </div>
              </div>

              {/* Amount Fields */}
              <div>
                <div>
                  <label className="block text-[11px] font-semibold text-slate-500 uppercase tracking-wider mb-1">Credit Amount *</label>
                  <input
                    type="number"
                    value={creditForm.creditAmount}
                    onChange={(e) => setCreditForm({ ...creditForm, creditAmount: e.target.value })}
                    className="w-full border border-slate-200 rounded-lg px-2 py-1.5 text-xs"
                    placeholder="0.00"
                  />
                  {/* Show remaining after this entry */}
                  {creditForm.creditAmount && (
                    <div className="text-[10px] text-slate-400 mt-0.5">
                      After this: ₹{Math.max(0, (
                        creditForm.billType === 'Picklist' 
                          ? (getSectionRemaining.picklist?.credit || 0) 
                          : (getSectionRemaining.counterSales?.credit || 0)
                      ) - parseFloat(creditForm.creditAmount || 0)).toLocaleString()} left
                    </div>
                  )}
                </div>
              </div>

              {/* Driver and MGR */}
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-[11px] font-semibold text-slate-500 uppercase tracking-wider mb-1">Driver (Submitter)</label>
                  <input
                    type="text"
                    value={creditForm.driverName || collection?.driverId?.name || collection?.driverName || ''}
                    onChange={(e) => setCreditForm({ ...creditForm, driverName: e.target.value })}
                    className="w-full border border-slate-200 rounded-lg px-2 py-1.5 text-xs bg-slate-50"
                    placeholder="Driver/Salesman name"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-slate-500 uppercase tracking-wider mb-1">MGR (Route)</label>
                  <input
                    type="text"
                    value={creditForm.mgr || collection?.driverLoadId?.route || collection?.driverLoadId?.pickListId?.route || collection?.picklistCollection?.route || collection?.dispatchId?.routeName || ''}
                    onChange={(e) => setCreditForm({ ...creditForm, mgr: e.target.value })}
                    className="w-full border border-slate-200 rounded-lg px-2 py-1.5 text-xs bg-slate-50"
                    placeholder="MGR/Route"
                  />
                </div>
              </div>

              {/* Remarks */}
              <div>
                <label className="block text-[11px] font-semibold text-slate-500 uppercase tracking-wider mb-1">Remarks</label>
                <input
                  type="text"
                  value={creditForm.remarks}
                  onChange={(e) => setCreditForm({ ...creditForm, remarks: e.target.value })}
                  className="w-full border border-slate-200 rounded-lg px-2 py-1.5 text-xs"
                  placeholder="Optional notes..."
                />
              </div>

              <div className="flex gap-2 pt-2">
                <button
                  onClick={() => setShowAddCreditModal(false)}
                  className="flex-1 px-3 py-1.5 border border-slate-300 rounded text-xs font-bold text-slate-600 hover:bg-slate-50"
                >
                  Cancel
                </button>
                <button
                  onClick={handleAddCredit}
                  className="flex-1 px-3 py-1.5 bg-indigo-600 text-white rounded-lg text-xs font-bold hover:bg-indigo-700"
                >
                  Add Credit
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Add Credit Received Modal */}
      {showAddCreditReceivedModal && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-3">
          <div className="bg-white rounded-lg border border-slate-200 shadow-lg max-w-lg w-full max-h-[90vh] overflow-y-auto">
            <div className="bg-slate-800 text-white px-3 py-2 flex items-center justify-between sticky top-0 z-10">
              <h3 className="text-sm font-bold">Add Credit Received</h3>
              <button onClick={() => setShowAddCreditReceivedModal(false)} className="text-white/80 hover:text-white">
                <FaTimes className="text-xs" />
              </button>
            </div>
            <div className="p-3 space-y-2">
              {/* Shop Selection */}
              <div>
                <label className="block text-[11px] font-semibold text-slate-500 uppercase tracking-wider mb-1">Shop</label>
                <div className="relative" ref={shopDropdownRef}>
                  <FaSearch className="absolute left-2 top-2 text-slate-300 text-xs" />
                  <input
                    type="text"
                    value={shopSearchTerm || creditReceivedForm.shopName}
                    onChange={(e) => {
                      const value = e.target.value;
                      setShopSearchTerm(value);
                      setCreditReceivedForm({ ...creditReceivedForm, shopName: value });
                    }}
                    onFocus={() => shopSearchTerm && setShowShopDropdown(true)}
                    className="w-full border border-slate-200 rounded-lg pl-8 pr-2 py-1.5 text-xs"
                    placeholder="Search shop..."
                  />
                  {showShopDropdown && filteredShops.length > 0 && (
                    <div className="absolute z-10 w-full bg-white border border-slate-300 rounded mt-1 max-h-40 overflow-y-auto">
                      {filteredShops.map(shop => (
                        <div
                          key={shop._id}
                          onClick={() => handleSelectShop(shop, 'creditReceived')}
                          className="px-2 py-1.5 hover:bg-indigo-50/40 cursor-pointer text-xs border-b border-slate-200"
                        >
                          <div className="font-medium">{shop.shopName || shop.name}</div>
                          <div className="text-slate-400">{shop.phone} • {shop.type}</div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>

              {/* Amount Fields */}
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-[11px] font-semibold text-slate-500 uppercase tracking-wider mb-1">Cash Amount</label>
                  <input
                    type="number"
                    value={creditReceivedForm.cashAmount}
                    onChange={(e) => setCreditReceivedForm({ ...creditReceivedForm, cashAmount: e.target.value })}
                    className="w-full border border-slate-200 rounded-lg px-2 py-1.5 text-xs"
                    placeholder="0.00"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-slate-500 uppercase tracking-wider mb-1">Cheque Amount</label>
                  <input
                    type="number"
                    value={creditReceivedForm.chequeAmount}
                    onChange={(e) => setCreditReceivedForm({ ...creditReceivedForm, chequeAmount: e.target.value })}
                    className="w-full border border-slate-200 rounded-lg px-2 py-1.5 text-xs"
                    placeholder="0.00"
                  />
                </div>
              </div>

              {/* Cheque Details (if cheque amount > 0) */}
              {parseFloat(creditReceivedForm.chequeAmount) > 0 && (
                <div className="border border-slate-200 rounded p-2 bg-slate-100/50">
                  <div className="grid grid-cols-3 gap-2">
                    <div>
                      <label className="block text-[11px] font-semibold text-slate-500 uppercase tracking-wider mb-1">Cheque #</label>
                      <input
                        type="text"
                        inputMode="numeric"
                        pattern="[0-9]*"
                        value={creditReceivedForm.chequeNumber}
                        onChange={(e) => setCreditReceivedForm({ ...creditReceivedForm, chequeNumber: e.target.value.replace(/\D/g, '').slice(0, 6) })}
                        className="w-full border border-slate-200 rounded-lg px-2 py-1.5 text-xs"
                        placeholder="123456"
                        maxLength={6}
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-semibold text-slate-500 uppercase tracking-wider mb-1">Bank</label>
                      <input
                        type="text"
                        list="bank-names-list"
                        value={creditReceivedForm.bankName}
                        onChange={(e) => setCreditReceivedForm({ ...creditReceivedForm, bankName: e.target.value })}
                        className="w-full border border-slate-200 rounded-lg px-2 py-1.5 text-xs"
                        placeholder="Bank name"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-semibold text-slate-500 uppercase tracking-wider mb-1">Date</label>
                      <input
                        type="date"
                        value={creditReceivedForm.chequeDate}
                        onChange={(e) => setCreditReceivedForm({ ...creditReceivedForm, chequeDate: limitDateYear(e.target.value) })}
                        className="w-full border border-slate-200 rounded-lg px-2 py-1.5 text-xs"
                      />
                    </div>
                  </div>
                </div>
              )}

              {/* Date and Invoice Number */}
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-[11px] font-semibold text-slate-500 uppercase tracking-wider mb-1">Date</label>
                  <input
                    type="date"
                    value={creditReceivedForm.creditDate || new Date().toISOString().split('T')[0]}
                    onChange={(e) => setCreditReceivedForm({ ...creditReceivedForm, creditDate: limitDateYear(e.target.value) })}
                    className="w-full border border-slate-200 rounded-lg px-2 py-1.5 text-xs"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-slate-500 uppercase tracking-wider mb-1">Invoice Number</label>
                  <input
                    type="text"
                    value={creditReceivedForm.invoiceNumber || ''}
                    onChange={(e) => setCreditReceivedForm({ ...creditReceivedForm, invoiceNumber: e.target.value })}
                    className="w-full border border-slate-200 rounded-lg px-2 py-1.5 text-xs"
                    placeholder="Invoice #"
                  />
                </div>
              </div>

              {/* Driver and MGR */}
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-[11px] font-semibold text-slate-500 uppercase tracking-wider mb-1">Driver (Salesman)</label>
                  <input
                    type="text"
                    value={creditReceivedForm.driverName || collection?.driverId?.name || collection?.driverName || ''}
                    onChange={(e) => setCreditReceivedForm({ ...creditReceivedForm, driverName: e.target.value })}
                    className="w-full border border-slate-200 rounded-lg px-2 py-1.5 text-xs bg-slate-50"
                    placeholder="Driver/Salesman name"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-slate-500 uppercase tracking-wider mb-1">MGR (Route)</label>
                  <input
                    type="text"
                    value={creditReceivedForm.mgr || collection?.driverLoadId?.route || collection?.driverLoadId?.pickListId?.route || collection?.picklistCollection?.route || collection?.dispatchId?.routeName || ''}
                    onChange={(e) => setCreditReceivedForm({ ...creditReceivedForm, mgr: e.target.value })}
                    className="w-full border border-slate-200 rounded-lg px-2 py-1.5 text-xs bg-slate-50"
                    placeholder="MGR/Route"
                  />
                </div>
              </div>

              {/* Remarks */}
              <div>
                <label className="block text-[11px] font-semibold text-slate-500 uppercase tracking-wider mb-1">Remarks</label>
                <input
                  type="text"
                  value={creditReceivedForm.remarks}
                  onChange={(e) => setCreditReceivedForm({ ...creditReceivedForm, remarks: e.target.value })}
                  className="w-full border border-slate-200 rounded-lg px-2 py-1.5 text-xs"
                  placeholder="Optional notes..."
                />
              </div>

              <div className="flex gap-2 pt-2">
                <button
                  onClick={() => setShowAddCreditReceivedModal(false)}
                  className="flex-1 px-3 py-1.5 border border-slate-300 rounded text-xs font-bold text-slate-600 hover:bg-slate-50"
                >
                  Cancel
                </button>
                <button
                  onClick={handleAddCreditReceived}
                  className="flex-1 px-3 py-1.5 bg-indigo-600 text-white rounded-lg text-xs font-bold hover:bg-indigo-700"
                >
                  Add
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Add Bounce Received Modal */}
      {showAddBounceReceivedModal && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-3">
          <div className="bg-white rounded-lg border border-slate-200 shadow-lg max-w-lg w-full max-h-[90vh] overflow-y-auto">
            <div className="bg-slate-800 text-white px-3 py-2 flex items-center justify-between sticky top-0 z-10">
              <h3 className="text-sm font-bold">Add Bounce Received</h3>
              <button onClick={() => setShowAddBounceReceivedModal(false)} className="text-white/80 hover:text-white">
                <FaTimes className="text-xs" />
              </button>
            </div>
            <div className="p-3 space-y-2">
              {/* Shop Selection */}
              <div>
                <label className="block text-[11px] font-semibold text-slate-500 uppercase tracking-wider mb-1">Shop</label>
                <div className="relative" ref={shopDropdownRef}>
                  <FaSearch className="absolute left-2 top-2 text-slate-300 text-xs" />
                  <input
                    type="text"
                    value={shopSearchTerm || bounceReceivedForm.shopName}
                    onChange={(e) => {
                      const value = e.target.value;
                      setShopSearchTerm(value);
                      setBounceReceivedForm({ ...bounceReceivedForm, shopName: value });
                    }}
                    onFocus={() => shopSearchTerm && setShowShopDropdown(true)}
                    className="w-full border border-slate-200 rounded-lg pl-8 pr-2 py-1.5 text-xs"
                    placeholder="Search shop..."
                  />
                  {showShopDropdown && filteredShops.length > 0 && (
                    <div className="absolute z-10 w-full bg-white border border-slate-300 rounded mt-1 max-h-40 overflow-y-auto">
                      {filteredShops.map(shop => (
                        <div
                          key={shop._id}
                          onClick={() => handleSelectShop(shop, 'bounceReceived')}
                          className="px-2 py-1.5 hover:bg-indigo-50/40 cursor-pointer text-xs border-b border-slate-200"
                        >
                          <div className="font-medium">{shop.shopName || shop.name}</div>
                          <div className="text-slate-400">{shop.phone} • {shop.type}</div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>

              {/* Amount Fields */}
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-[11px] font-semibold text-slate-500 uppercase tracking-wider mb-1">Cash Amount</label>
                  <input
                    type="number"
                    value={bounceReceivedForm.cashAmount}
                    onChange={(e) => setBounceReceivedForm({ ...bounceReceivedForm, cashAmount: e.target.value })}
                    className="w-full border border-slate-200 rounded-lg px-2 py-1.5 text-xs"
                    placeholder="0.00"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-slate-500 uppercase tracking-wider mb-1">Cheque Amount</label>
                  <input
                    type="number"
                    value={bounceReceivedForm.chequeAmount}
                    onChange={(e) => setBounceReceivedForm({ ...bounceReceivedForm, chequeAmount: e.target.value })}
                    className="w-full border border-slate-200 rounded-lg px-2 py-1.5 text-xs"
                    placeholder="0.00"
                  />
                </div>
              </div>

              {/* Cheque Details (if cheque amount > 0) */}
              {parseFloat(bounceReceivedForm.chequeAmount) > 0 && (
                <div className="border border-slate-200 rounded p-2 bg-slate-100/50">
                  <div className="grid grid-cols-3 gap-2">
                    <div>
                      <label className="block text-[11px] font-semibold text-slate-500 uppercase tracking-wider mb-1">Cheque #</label>
                      <input
                        type="text"
                        inputMode="numeric"
                        pattern="[0-9]*"
                        value={bounceReceivedForm.chequeNumber}
                        onChange={(e) => setBounceReceivedForm({ ...bounceReceivedForm, chequeNumber: e.target.value.replace(/\D/g, '').slice(0, 6) })}
                        className="w-full border border-slate-200 rounded-lg px-2 py-1.5 text-xs"
                        placeholder="123456"
                        maxLength={6}
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-semibold text-slate-500 uppercase tracking-wider mb-1">Bank</label>
                      <input
                        type="text"
                        list="bank-names-list"
                        value={bounceReceivedForm.bankName}
                        onChange={(e) => setBounceReceivedForm({ ...bounceReceivedForm, bankName: e.target.value })}
                        className="w-full border border-slate-200 rounded-lg px-2 py-1.5 text-xs"
                        placeholder="Bank name"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-semibold text-slate-500 uppercase tracking-wider mb-1">Date</label>
                      <input
                        type="date"
                        value={bounceReceivedForm.chequeDate}
                        onChange={(e) => setBounceReceivedForm({ ...bounceReceivedForm, chequeDate: limitDateYear(e.target.value) })}
                        className="w-full border border-slate-200 rounded-lg px-2 py-1.5 text-xs"
                      />
                    </div>
                  </div>
                  <p className="text-xs text-slate-600 mt-1">
                    <span className="font-bold">Note:</span> This cheque will be stored as a regular cheque (not bounce cheque).
                  </p>
                </div>
              )}

              {/* Remarks */}
              <div>
                <label className="block text-[11px] font-semibold text-slate-500 uppercase tracking-wider mb-1">Remarks</label>
                <input
                  type="text"
                  value={bounceReceivedForm.remarks}
                  onChange={(e) => setBounceReceivedForm({ ...bounceReceivedForm, remarks: e.target.value })}
                  className="w-full border border-slate-200 rounded-lg px-2 py-1.5 text-xs"
                  placeholder="Optional notes..."
                />
              </div>

              <div className="flex gap-2 pt-2">
                <button
                  onClick={() => setShowAddBounceReceivedModal(false)}
                  className="flex-1 px-3 py-1.5 border border-slate-300 rounded text-xs font-bold text-slate-600 hover:bg-slate-50"
                >
                  Cancel
                </button>
                <button
                  onClick={handleAddBounceReceived}
                  className="flex-1 px-3 py-1.5 bg-indigo-600 text-white rounded-lg text-xs font-bold hover:bg-indigo-700"
                >
                  Add
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Denomination Source Selection Modal */}
      {showDenominationSourceModal && (
        <div className="fixed inset-0 bg-black/60 flex items-center justify-center z-50">
          <div className="bg-white rounded-lg shadow-2xl w-[400px]">
            <div className="bg-indigo-600 text-white px-4 py-3 flex justify-between items-center">
              <h2 className="text-sm font-bold">Select Denomination Source to Edit</h2>
              <button 
                onClick={() => setShowDenominationSourceModal(false)} 
                className="text-white hover:text-slate-300"
              >
                <FaTimes className="text-sm" />
              </button>
            </div>
            <div className="p-6 space-y-4">
              <p className="text-xs text-slate-500 mb-4">Choose which denomination source you want to edit. This is important as it affects cash reconciliation.</p>
              
              {/* Picklist Option */}
              <button
                onClick={() => {
                  setDenominationSource('picklist');
                  setShowDenominationSourceModal(false);
                  // Load picklist denominations
                  const picklistDenoms = { 2000: 0, 500: 0, 200: 0, 100: 0, 50: 0, 20: 0, 10: 0, coins: 0 };
                  if (collection?.picklistCollection?.cashCollection?.denominations) {
                    collection.picklistCollection.cashCollection.denominations.forEach(d => {
                      if (picklistDenoms.hasOwnProperty(d.noteValue)) {
                        picklistDenoms[d.noteValue] = d.noteCount || 0;
                      }
                    });
                    picklistDenoms.coins = collection.picklistCollection.cashCollection.coins || 0;
                  }
                  setEditDenominations(picklistDenoms);
                  setShowEditDenominationModal(true);
                }}
                className="w-full p-4 border-2 border-slate-200 rounded-lg hover:border-indigo-500 hover:bg-indigo-50/40 transition text-left"
              >
                <div className="flex items-start gap-3">
                  <div className="text-2xl">📦</div>
                  <div>
                    <div className="font-bold text-slate-800 text-sm">PICKLIST Denominations</div>
                    <div className="text-xs text-slate-500 mt-1">
                      Edit cash denominations collected from Picklist collection
                    </div>
                    <div className="text-[10px] text-slate-400 mt-2 font-mono">
                      Current: ₹{(() => {
                        if (!collection?.picklistCollection?.cashCollection?.denominations) return '0';
                        const total = collection.picklistCollection.cashCollection.denominations.reduce((sum, d) => sum + ((d.noteValue || 0) * (d.noteCount || 0)), 0) + (collection.picklistCollection.cashCollection.coins || 0);
                        return total.toLocaleString();
                      })()}
                    </div>
                  </div>
                </div>
              </button>

              {/* Common Option */}
              <button
                onClick={() => {
                  setDenominationSource('common');
                  setShowDenominationSourceModal(false);
                  // Load common denominations (Credit + Bounce combined)
                  const commonDenoms = { 2000: 0, 500: 0, 200: 0, 100: 0, 50: 0, 20: 0, 10: 0, coins: 0 };
                  if (collection?.commonCollection?.combinedCashDenominations?.length > 0) {
                    collection.commonCollection.combinedCashDenominations.forEach(d => {
                      if (commonDenoms.hasOwnProperty(d.noteValue)) {
                        commonDenoms[d.noteValue] = d.noteCount || 0;
                      }
                    });
                    commonDenoms.coins = collection.commonCollection.combinedCashCoins || 0;
                  } else {
                    // Fallback to legacy if combined not available
                    if (collection?.commonCollection?.creditReceivedCashDenominations) {
                      collection.commonCollection.creditReceivedCashDenominations.forEach(d => {
                        if (commonDenoms.hasOwnProperty(d.noteValue)) {
                          commonDenoms[d.noteValue] += d.noteCount || 0;
                        }
                      });
                      commonDenoms.coins += collection.commonCollection.creditReceivedCashCoins || 0;
                    }
                    if (collection?.commonCollection?.bounceReceivedCashDenominations) {
                      collection.commonCollection.bounceReceivedCashDenominations.forEach(d => {
                        if (commonDenoms.hasOwnProperty(d.noteValue)) {
                          commonDenoms[d.noteValue] += d.noteCount || 0;
                        }
                      });
                      commonDenoms.coins += collection.commonCollection.bounceReceivedCashCoins || 0;
                    }
                  }
                  setEditDenominations(commonDenoms);
                  setShowEditDenominationModal(true);
                }}
                className="w-full p-4 border-2 border-slate-200 rounded-lg hover:border-indigo-500 hover:bg-indigo-50/40 transition text-left"
              >
                <div className="flex items-start gap-3">
                  <div className="text-2xl">💰</div>
                  <div>
                    <div className="font-bold text-slate-800 text-sm">COMMON Denominations</div>
                    <div className="text-xs text-slate-500 mt-1">
                      Edit cash denominations from Credit Received + Bounce Received
                    </div>
                    <div className="text-[10px] text-slate-400 mt-2 font-mono">
                      Current: ₹{(() => {
                        let total = 0;
                        if (collection?.commonCollection?.combinedCashDenominations?.length > 0) {
                          total = collection.commonCollection.combinedCashDenominations.reduce((sum, d) => sum + ((d.noteValue || 0) * (d.noteCount || 0)), 0) + (collection.commonCollection.combinedCashCoins || 0);
                        } else {
                          if (collection?.commonCollection?.creditReceivedCashDenominations) {
                            total += collection.commonCollection.creditReceivedCashDenominations.reduce((sum, d) => sum + ((d.noteValue || 0) * (d.noteCount || 0)), 0) + (collection.commonCollection.creditReceivedCashCoins || 0);
                          }
                          if (collection?.commonCollection?.bounceReceivedCashDenominations) {
                            total += collection.commonCollection.bounceReceivedCashDenominations.reduce((sum, d) => sum + ((d.noteValue || 0) * (d.noteCount || 0)), 0) + (collection.commonCollection.bounceReceivedCashCoins || 0);
                          }
                        }
                        return total.toLocaleString();
                      })()}
                    </div>
                  </div>
                </div>
              </button>

              <div className="pt-2 border-t border-slate-200">
                <button
                  onClick={() => setShowDenominationSourceModal(false)}
                  className="w-full px-3 py-2 bg-slate-100 border border-slate-200 rounded text-xs font-bold text-slate-600 hover:bg-slate-100"
                >
                  Cancel
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Edit Denomination Modal */}
      {showEditDenominationModal && (
        <div className="fixed inset-0 bg-black/60 flex items-center justify-center z-50">
          <div
            className="bg-white rounded-lg shadow-2xl w-[450px] max-h-[90vh] overflow-y-auto"
            onWheelCapture={preventNumberInputScroll}
          >
            <div className="bg-indigo-600 text-white px-4 py-2.5 flex justify-between items-center sticky top-0">
              <h2 className="text-sm font-bold">Edit Cash Denominations - {denominationSource === 'picklist' ? '📦 PICKLIST' : '💰 COMMON'}</h2>
              <button 
                onClick={() => setShowEditDenominationModal(false)} 
                className="text-white hover:text-slate-300"
              >
                <FaTimes className="text-sm" />
              </button>
            </div>
            <div className="p-4 space-y-4">
              <div className="grid grid-cols-2 gap-3">
                {[2000, 500, 200, 100, 50, 20, 10].map(noteValue => (
                  <div key={noteValue} className="flex items-center justify-between border border-slate-200 rounded p-2 bg-slate-50">
                    <span className="text-sm font-bold text-slate-600">₹{noteValue}</span>
                    <div className="flex items-center gap-2">
                      <span className="text-xs text-slate-400">×</span>
                      <input
                        type="number"
                        min="0"
                        value={editDenominations[noteValue] || 0}
                        onChange={(e) => setEditDenominations({
                          ...editDenominations,
                          [noteValue]: parseInt(e.target.value) || 0
                        })}
                        className="w-16 border border-slate-200 rounded-lg px-2 py-1 text-sm text-center font-medium"
                      />
                      <span className="text-xs text-slate-600 font-medium w-16 text-right">
                        ₹{((editDenominations[noteValue] || 0) * noteValue).toLocaleString()}
                      </span>
                    </div>
                  </div>
                ))}
                <div className="flex items-center justify-between border border-slate-200 rounded p-2 bg-slate-50">
                  <span className="text-sm font-bold text-slate-600">Coins</span>
                  <div className="flex items-center gap-2">
                    <span className="text-xs text-slate-400">₹</span>
                    <input
                      type="number"
                      min="0"
                      value={editDenominations.coins || 0}
                      onChange={(e) => setEditDenominations({
                        ...editDenominations,
                        coins: parseInt(e.target.value) || 0
                      })}
                      className="w-16 border border-slate-200 rounded-lg px-2 py-1 text-sm text-center font-medium"
                    />
                    <span className="text-xs text-slate-600 font-medium w-16 text-right">
                      ₹{(editDenominations.coins || 0).toLocaleString()}
                    </span>
                  </div>
                </div>
              </div>

              {/* Total Display */}
              <div className="bg-slate-100 border border-slate-200 rounded p-3">
                <div className="flex justify-between items-center">
                  <span className="text-sm font-bold text-slate-700">TOTAL CASH</span>
                  <span className="text-lg font-bold text-slate-600">
                    ₹{(
                      [2000, 500, 200, 100, 50, 20, 10].reduce((sum, nv) => 
                        sum + ((editDenominations[nv] || 0) * nv), 0
                      ) + (editDenominations.coins || 0)
                    ).toLocaleString()}
                  </span>
                </div>
              </div>

              <div className="flex gap-2 pt-2">
                <button
                  onClick={() => setShowEditDenominationModal(false)}
                  className="flex-1 px-3 py-2 border border-slate-300 rounded text-sm font-bold text-slate-600 hover:bg-slate-50"
                >
                  Cancel
                </button>
                <button
                  onClick={handleSaveDenominations}
                  className="flex-1 px-3 py-2 bg-indigo-600 text-white rounded-lg text-sm font-bold hover:bg-indigo-700"
                >
                  <FaSave className="inline mr-1" /> Save Changes
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Edit Source Data Modal */}
      {isEditingSourceData && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50">
          <div
            className="bg-white rounded-lg shadow-xl max-w-4xl w-full max-h-[90vh] overflow-y-auto m-4"
            onWheelCapture={preventNumberInputScroll}
          >
            <div className="bg-slate-800 text-white px-4 py-3 flex justify-between items-center rounded-t-lg">
              <h3 className="text-sm font-bold">Edit Collection Source Data</h3>
              <button
                onClick={() => setIsEditingSourceData(false)}
                className="text-white hover:text-slate-300"
              >
                <FaTimes />
              </button>
            </div>
            
            <div className="p-4 space-y-4">
              {/* Warning */}
              <div className="bg-yellow-50 border border-yellow-300 rounded p-3">
                <div className="flex items-center gap-2 text-yellow-800">
                  <FaExclamationTriangle />
                  <span className="text-xs font-bold">Warning: Editing source data will recalculate variance and totals</span>
                </div>
                <p className="text-xs text-yellow-700 mt-1">
                  Changes here will update the allocation requirements and recalculate all totals automatically.
                </p>
              </div>

              {/* Picklist Collection Section */}
              <div className="border border-slate-200 rounded p-3 bg-slate-50">
                <h4 className="text-xs font-bold text-slate-700 mb-2 flex items-center gap-2">
                  <FaFileInvoiceDollar className="text-slate-600" /> PICKLIST COLLECTION
                </h4>
                <div className="grid grid-cols-5 gap-3">
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-500 uppercase tracking-wider mb-1">Expected</label>
                    <input
                      type="number"
                      value={editSourceForm.picklistExpected}
                      onChange={(e) => setEditSourceForm({
                        ...editSourceForm,
                        picklistExpected: e.target.value
                      })}
                      className="w-full border border-slate-300 rounded px-3 py-2 text-sm focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 bg-slate-200 font-bold"
                      min="0"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-500 uppercase tracking-wider mb-1">Cash</label>
                    <input
                      type="number"
                      value={editSourceForm.picklistCash}
                      onChange={(e) => setEditSourceForm({
                        ...editSourceForm,
                        picklistCash: e.target.value
                      })}
                      className="w-full border border-slate-200 rounded-lg px-3 py-2 text-sm focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
                      min="0"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-500 uppercase tracking-wider mb-1">Cheque</label>
                    <input
                      type="number"
                      value={editSourceForm.picklistCheque}
                      onChange={(e) => setEditSourceForm({
                        ...editSourceForm,
                        picklistCheque: e.target.value
                      })}
                      className="w-full border border-slate-200 rounded-lg px-3 py-2 text-sm focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
                      min="0"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-500 uppercase tracking-wider mb-1">Credit</label>
                    <input
                      type="number"
                      value={editSourceForm.picklistCredit}
                      onChange={(e) => setEditSourceForm({
                        ...editSourceForm,
                        picklistCredit: e.target.value
                      })}
                      className="w-full border border-slate-200 rounded-lg px-3 py-2 text-sm focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
                      min="0"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-500 uppercase tracking-wider mb-1">Bill Cancel</label>
                    <input
                      type="number"
                      value={editSourceForm.picklistBillCancel}
                      onChange={(e) => setEditSourceForm({
                        ...editSourceForm,
                        picklistBillCancel: e.target.value
                      })}
                      className="w-full border border-slate-200 rounded-lg px-3 py-2 text-sm focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
                      min="0"
                    />
                  </div>
                </div>
                <div className="mt-2 text-xs text-slate-600 flex justify-between">
                  <span>Accounted: <span className="font-bold">₹{((parseFloat(editSourceForm.picklistCash) || 0) + (parseFloat(editSourceForm.picklistCheque) || 0) + (parseFloat(editSourceForm.picklistCredit) || 0) + (parseFloat(editSourceForm.picklistBillCancel) || 0) + (parseFloat(editSourceForm.dailyExpenseAmount) || 0)).toLocaleString()}</span></span>
                  {(() => {
                    const variance = (parseFloat(editSourceForm.picklistExpected) || 0) - 
                      ((parseFloat(editSourceForm.picklistCash) || 0) + (parseFloat(editSourceForm.picklistCheque) || 0) + 
                       (parseFloat(editSourceForm.picklistCredit) || 0) + (parseFloat(editSourceForm.picklistBillCancel) || 0) + 
                       (parseFloat(editSourceForm.dailyExpenseAmount) || 0));
                    return (
                      <span className={`font-bold ${variance >= 0 ? 'text-red-600' : 'text-green-600'}`}>
                        Variance: ₹{variance.toLocaleString()}
                      </span>
                    );
                  })()}
                </div>

                {/* Picklist Bill Cancel Items Editor */}
                <div className="mt-3 border-t border-slate-200 pt-2">
                  <div className="flex justify-between items-center mb-1">
                    <div className="text-xs text-slate-700 font-medium">📦 Picklist Bill Cancel Items</div>
                  </div>
                  
                  {/* Add New Product Search */}
                  <div className="mb-2 relative">
                    <div className="flex gap-2">
                      <input
                        type="text"
                        value={showProductDropdown === 'picklist' ? productSearchTerm : ''}
                        onChange={(e) => {
                          setProductSearchTerm(e.target.value);
                          setShowProductDropdown('picklist');
                        }}
                        onFocus={() => setShowProductDropdown('picklist')}
                        placeholder="🔍 Search product to add..."
                        className="flex-1 border border-slate-200 rounded-lg px-2 py-1 text-xs focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
                      />
                    </div>
                    {showProductDropdown === 'picklist' && filteredProducts.length > 0 && (
                      <div className="absolute z-10 w-full bg-white border border-slate-200 rounded shadow-lg max-h-40 overflow-y-auto mt-1">
                        {filteredProducts.map((product) => (
                          <div
                            key={product._id}
                            onClick={() => {
                              const newItem = {
                                productId: product._id,
                                productCode: product.code,
                                productName: product.name,
                                quantity: 1,
                                price: product.price || 0,
                                total: product.price || 0
                              };
                              const newItems = [...(editSourceForm.picklistBillCancelItems || []), newItem];
                              const total = newItems.reduce((sum, i) => sum + ((i.quantity || 0) * (i.price || 0)), 0);
                              const qtyTotal = newItems
                                .filter(item => !/(crate|crt)|\bepc\b|rgb.*bot/i.test(String(item.productName || item.productCode || '')))
                                .reduce((sum, item) => sum + (parseFloat(item.quantity) || 0), 0);
                              setEditSourceForm({
                                ...editSourceForm,
                                picklistBillCancelItems: newItems,
                                picklistBillCancel: total,
                                salesPicklistBillCancel: qtyTotal
                              });
                              setProductSearchTerm('');
                              setShowProductDropdown(null);
                            }}
                            className="px-3 py-2 hover:bg-indigo-50/40 cursor-pointer text-xs border-b border-slate-200"
                          >
                            <span className="font-bold">{product.code}</span> - {product.name}
                            <span className="text-slate-400 ml-2">₹{product.price}</span>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                  
                  {editSourceForm.picklistBillCancelItems && editSourceForm.picklistBillCancelItems.length > 0 && (
                    <table className="w-full text-xs border border-slate-200">
                      <thead className="bg-gradient-to-r from-slate-50 to-slate-100">
                        <tr>
                          <th className="border border-slate-200 px-2 py-1 text-left">Product</th>
                          <th className="border border-slate-200 px-2 py-1 text-right w-20">Qty</th>
                          <th className="border border-slate-200 px-2 py-1 text-right w-24">Price</th>
                          <th className="border border-slate-200 px-2 py-1 text-right w-24">Total</th>
                          <th className="border border-slate-200 px-2 py-1 w-12">×</th>
                        </tr>
                      </thead>
                      <tbody>
                        {editSourceForm.picklistBillCancelItems.map((item, idx) => (
                          <tr key={idx}>
                            <td className="border border-slate-200 px-2 py-1">{item.productName || item.productCode || 'Unknown'}</td>
                            <td className="border border-slate-200 px-1 py-1">
                              <input
                                type="number"
                                value={item.quantity}
                                onChange={(e) => {
                                  const newItems = [...editSourceForm.picklistBillCancelItems];
                                  const rawQty = e.target.value;
                                  const numQty = parseFloat(rawQty) || 0;
                                  newItems[idx] = { ...newItems[idx], quantity: rawQty, total: numQty * (parseFloat(item.price) || 0) };
                                  const total = newItems.reduce((sum, i) => sum + (i.total || 0), 0);
                                  const qtyTotal = newItems
                                    .filter(item => !/(crate|crt)|\bepc\b|rgb.*bot/i.test(String(item.productName || item.productCode || '')))
                                    .reduce((sum, item) => sum + (parseFloat(item.quantity) || 0), 0);
                                  setEditSourceForm({
                                    ...editSourceForm,
                                    picklistBillCancelItems: newItems,
                                    picklistBillCancel: total,
                                    salesPicklistBillCancel: qtyTotal
                                  });
                                }}
                                className="w-full border-0 bg-transparent text-xs text-right"
                              />
                            </td>
                            <td className="border border-slate-200 px-1 py-1">
                              <input
                                type="number"
                                value={item.price}
                                onChange={(e) => {
                                  const newItems = [...editSourceForm.picklistBillCancelItems];
                                  const rawPrice = e.target.value;
                                  const numPrice = parseFloat(rawPrice) || 0;
                                  newItems[idx] = { ...newItems[idx], price: rawPrice, total: (parseFloat(item.quantity) || 0) * numPrice };
                                  const total = newItems.reduce((sum, i) => sum + (i.total || 0), 0);
                                  setEditSourceForm({ ...editSourceForm, picklistBillCancelItems: newItems, picklistBillCancel: total });
                                }}
                                className="w-full border-0 bg-transparent text-xs text-right"
                              />
                            </td>
                            <td className="border border-slate-200 px-2 py-1 text-right font-bold">
                              ₹{((parseFloat(item.quantity) || 0) * (parseFloat(item.price) || 0)).toLocaleString()}
                            </td>
                            <td className="border border-slate-200 px-1 py-1 text-center">
                              <button
                                onClick={() => {
                                  const newItems = editSourceForm.picklistBillCancelItems.filter((_, i) => i !== idx);
                                  const total = newItems.reduce((sum, i) => sum + ((i.quantity || 0) * (i.price || 0)), 0);
                                  const qtyTotal = newItems
                                    .filter(item => !/(crate|crt)|\bepc\b|rgb.*bot/i.test(String(item.productName || item.productCode || '')))
                                    .reduce((sum, item) => sum + (parseFloat(item.quantity) || 0), 0);
                                  setEditSourceForm({
                                    ...editSourceForm,
                                    picklistBillCancelItems: newItems,
                                    picklistBillCancel: total,
                                    salesPicklistBillCancel: qtyTotal
                                  });
                                }}
                                className="text-red-600 hover:text-red-800"
                              >
                                <FaTimes />
                              </button>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                      <tfoot className="bg-slate-200">
                        <tr>
                          <td colSpan="3" className="border border-slate-200 px-2 py-1 font-bold text-right">Total:</td>
                          <td className="border border-slate-200 px-2 py-1 text-right font-bold">
                            ₹{editSourceForm.picklistBillCancelItems.reduce((sum, i) => sum + ((parseFloat(i.quantity) || 0) * (parseFloat(i.price) || 0)), 0).toLocaleString()}
                          </td>
                          <td className="border border-slate-200"></td>
                        </tr>
                      </tfoot>
                    </table>
                  )}
                  {(!editSourceForm.picklistBillCancelItems || editSourceForm.picklistBillCancelItems.length === 0) && (
                    <div className="text-xs text-slate-400 italic">No bill cancel items. Use search above to add products.</div>
                  )}
                </div>
              </div>

              {/* Counter Sales Collection Section */}
              <div className="border border-slate-200 rounded p-3 bg-slate-50">
                <h4 className="text-xs font-bold text-slate-700 mb-2 flex items-center gap-2">
                  <FaStore className="text-slate-600" /> COUNTER SALES COLLECTION
                </h4>
                {/* <div className="grid grid-cols-5 gap-3">
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-500 uppercase tracking-wider mb-1">Expected</label>
                    <input
                      type="number"
                      value={editSourceForm.counterSalesExpected}
                      onChange={(e) => setEditSourceForm({
                        ...editSourceForm,
                        counterSalesExpected: e.target.value
                      })}
                      className="w-full border border-slate-300 rounded px-3 py-2 text-sm focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 bg-slate-200 font-bold"
                      min="0"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-500 uppercase tracking-wider mb-1">Cash</label>
                    <input
                      type="number"
                      value={editSourceForm.counterSalesCash}
                      onChange={(e) => setEditSourceForm({
                        ...editSourceForm,
                        counterSalesCash: e.target.value
                      })}
                      className="w-full border border-slate-200 rounded-lg px-3 py-2 text-sm focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
                      min="0"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-500 uppercase tracking-wider mb-1">Cheque</label>
                    <input
                      type="number"
                      value={editSourceForm.counterSalesCheque}
                      onChange={(e) => setEditSourceForm({
                        ...editSourceForm,
                        counterSalesCheque: e.target.value
                      })}
                      className="w-full border border-slate-200 rounded-lg px-3 py-2 text-sm focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
                      min="0"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-500 uppercase tracking-wider mb-1">Credit</label>
                    <input
                      type="number"
                      value={editSourceForm.counterSalesCredit}
                      onChange={(e) => setEditSourceForm({
                        ...editSourceForm,
                        counterSalesCredit: e.target.value
                      })}
                      className="w-full border border-slate-200 rounded-lg px-3 py-2 text-sm focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
                      min="0"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-500 uppercase tracking-wider mb-1">Bill Cancel</label>
                    <input
                      type="number"
                      value={editSourceForm.counterSalesBillCancel}
                      onChange={(e) => setEditSourceForm({
                        ...editSourceForm,
                        counterSalesBillCancel: e.target.value
                      })}
                      className="w-full border border-slate-200 rounded-lg px-3 py-2 text-sm focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
                      min="0"
                    />
                  </div>
                </div> */}
                <div className="mt-2 text-xs text-slate-600 flex justify-between">
                  <span>Accounted: <span className="font-bold">₹{((parseFloat(editSourceForm.counterSalesCash) || 0) + (parseFloat(editSourceForm.counterSalesCheque) || 0) + (parseFloat(editSourceForm.counterSalesCredit) || 0) + (parseFloat(editSourceForm.counterSalesBillCancel) || 0)).toLocaleString()}</span></span>
                  {(() => {
                    const variance = (parseFloat(editSourceForm.counterSalesExpected) || 0) - 
                      ((parseFloat(editSourceForm.counterSalesCash) || 0) + (parseFloat(editSourceForm.counterSalesCheque) || 0) + 
                       (parseFloat(editSourceForm.counterSalesCredit) || 0) + (parseFloat(editSourceForm.counterSalesBillCancel) || 0));
                    return (
                      <span className={`font-bold ${variance >= 0 ? 'text-red-600' : 'text-green-600'}`}>
                        Variance: ₹{variance.toLocaleString()}
                      </span>
                    );
                  })()}
                </div>

                {/* Counter Bill Cancel Items Editor */}
                <div className="mt-3 border-t border-slate-200 pt-2">
                  <div className="flex justify-between items-center mb-1">
                    <div className="text-xs text-slate-700 font-medium">🛒 Counter Bill Cancel Items</div>
                  </div>
                  
                  {/* Add New Product Search */}
                  <div className="mb-2 relative">
                    <div className="flex gap-2">
                      <input
                        type="text"
                        value={showProductDropdown === 'counter' ? productSearchTerm : ''}
                        onChange={(e) => {
                          setProductSearchTerm(e.target.value);
                          setShowProductDropdown('counter');
                        }}
                        onFocus={() => setShowProductDropdown('counter')}
                        placeholder="🔍 Search product to add..."
                        className="flex-1 border border-slate-200 rounded-lg px-2 py-1 text-xs focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
                      />
                    </div>
                    {showProductDropdown === 'counter' && filteredProducts.length > 0 && (
                      <div className="absolute z-10 w-full bg-white border border-slate-200 rounded shadow-lg max-h-40 overflow-y-auto mt-1">
                        {filteredProducts.map((product) => (
                          <div
                            key={product._id}
                            onClick={() => {
                              // FIX: Inherit orderId/orderNumber from the first existing bill cancel item.
                              // All items in a counter settlement belong to the same order, so the orderId
                              // is the same for all. Without this, the backend cannot find the order to
                              // update the credit ledger (cancelsByOrder grouping needs orderId).
                              const existingItems = editSourceForm.counterBillCancelItems || [];
                              const firstWithOrderId = existingItems.find(i => i.orderId);
                              const newItem = {
                                productId: product._id,
                                productCode: product.code,
                                productName: product.name,
                                quantity: 1,
                                price: product.price || 0,
                                total: product.price || 0,
                                // Carry over orderId/orderNumber so backend can link to credit ledger
                                orderId: firstWithOrderId?.orderId || undefined,
                                orderNumber: firstWithOrderId?.orderNumber || '',
                                customerName: firstWithOrderId?.customerName || ''
                              };
                              const newItems = [...existingItems, newItem];
                              const total = newItems.reduce((sum, i) => sum + ((i.quantity || 0) * (i.price || 0)), 0);
                              const qtyTotal = newItems
                                .filter(item => !/(crate|crt)|\bepc\b|rgb.*bot/i.test(String(item.productName || item.productCode || '')))
                                .reduce((sum, item) => sum + (parseFloat(item.quantity) || 0), 0);
                              setEditSourceForm({
                                ...editSourceForm,
                                counterBillCancelItems: newItems,
                                counterSalesBillCancel: total,
                                salesCounterBillCancel: qtyTotal
                              });
                              setProductSearchTerm('');
                              setShowProductDropdown(null);
                            }}
                            className="px-3 py-2 hover:bg-indigo-50/40 cursor-pointer text-xs border-b border-slate-200"
                          >
                            <span className="font-bold">{product.code}</span> - {product.name}
                            <span className="text-slate-400 ml-2">₹{product.price}</span>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                  
                  {editSourceForm.counterBillCancelItems && editSourceForm.counterBillCancelItems.length > 0 && (
                    <table className="w-full text-xs border border-slate-200">
                      <thead className="bg-gradient-to-r from-slate-50 to-slate-100">
                        <tr>
                          <th className="border border-slate-200 px-2 py-1 text-left">Product</th>
                          <th className="border border-slate-200 px-2 py-1 text-right w-20">Qty</th>
                          <th className="border border-slate-200 px-2 py-1 text-right w-24">Price</th>
                          <th className="border border-slate-200 px-2 py-1 text-right w-24">Total</th>
                          <th className="border border-slate-200 px-2 py-1 w-12">×</th>
                        </tr>
                      </thead>
                      <tbody>
                        {editSourceForm.counterBillCancelItems.map((item, idx) => (
                          <tr key={idx}>
                            <td className="border border-slate-200 px-2 py-1">{item.productName || item.productCode || 'Unknown'}</td>
                            <td className="border border-slate-200 px-1 py-1">
                              <input
                                type="number"
                                value={item.quantity}
                                onChange={(e) => {
                                  const newItems = [...editSourceForm.counterBillCancelItems];
                                  const rawQty = e.target.value;
                                  const numQty = parseFloat(rawQty) || 0;
                                  newItems[idx] = { ...newItems[idx], quantity: rawQty, total: numQty * (parseFloat(item.price) || 0) };
                                  const total = newItems.reduce((sum, i) => sum + (i.total || 0), 0);
                                  const qtyTotal = newItems
                                    .filter(item => !/(crate|crt)|\bepc\b|rgb.*bot/i.test(String(item.productName || item.productCode || '')))
                                    .reduce((sum, item) => sum + (parseFloat(item.quantity) || 0), 0);
                                  setEditSourceForm({
                                    ...editSourceForm,
                                    counterBillCancelItems: newItems,
                                    counterSalesBillCancel: total,
                                    salesCounterBillCancel: qtyTotal
                                  });
                                }}
                                className="w-full border-0 bg-transparent text-xs text-right"
                              />
                            </td>
                            <td className="border border-slate-200 px-1 py-1">
                              <input
                                type="number"
                                value={item.price}
                                onChange={(e) => {
                                  const newItems = [...editSourceForm.counterBillCancelItems];
                                  const rawPrice = e.target.value;
                                  const numPrice = parseFloat(rawPrice) || 0;
                                  newItems[idx] = { ...newItems[idx], price: rawPrice, total: (parseFloat(item.quantity) || 0) * numPrice };
                                  const total = newItems.reduce((sum, i) => sum + (i.total || 0), 0);
                                  setEditSourceForm({ ...editSourceForm, counterBillCancelItems: newItems, counterSalesBillCancel: total });
                                }}
                                className="w-full border-0 bg-transparent text-xs text-right"
                              />
                            </td>
                            <td className="border border-slate-200 px-2 py-1 text-right font-bold">
                              ₹{((parseFloat(item.quantity) || 0) * (parseFloat(item.price) || 0)).toLocaleString()}
                            </td>
                            <td className="border border-slate-200 px-1 py-1 text-center">
                              <button
                                onClick={() => {
                                  const newItems = editSourceForm.counterBillCancelItems.filter((_, i) => i !== idx);
                                  const total = newItems.reduce((sum, i) => sum + ((i.quantity || 0) * (i.price || 0)), 0);
                                  const qtyTotal = newItems
                                    .filter(item => !/(crate|crt)|\bepc\b|rgb.*bot/i.test(String(item.productName || item.productCode || '')))
                                    .reduce((sum, item) => sum + (parseFloat(item.quantity) || 0), 0);
                                  setEditSourceForm({
                                    ...editSourceForm,
                                    counterBillCancelItems: newItems,
                                    counterSalesBillCancel: total,
                                    salesCounterBillCancel: qtyTotal
                                  });
                                }}
                                className="text-red-600 hover:text-red-800"
                              >
                                <FaTimes />
                              </button>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                      <tfoot className="bg-slate-200">
                        <tr>
                          <td colSpan="3" className="border border-slate-200 px-2 py-1 font-bold text-right">Total:</td>
                          <td className="border border-slate-200 px-2 py-1 text-right font-bold">
                            ₹{editSourceForm.counterBillCancelItems.reduce((sum, i) => sum + ((parseFloat(i.quantity) || 0) * (parseFloat(i.price) || 0)), 0).toLocaleString()}
                          </td>
                          <td className="border border-slate-200"></td>
                        </tr>
                      </tfoot>
                    </table>
                  )}
                  {(!editSourceForm.counterBillCancelItems || editSourceForm.counterBillCancelItems.length === 0) && (
                    <div className="text-xs text-slate-400 italic">No bill cancel items. Use search above to add products.</div>
                  )}
                </div>
              </div>

              <div className="border border-slate-200 rounded p-3 bg-slate-50">
                <h4 className="text-xs font-bold text-slate-700 mb-2">SALES (QTY)</h4>
                <div className="grid grid-cols-4 gap-3">
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-500 uppercase tracking-wider mb-1">Picklist</label>
                    <input
                      type="number"
                      value={editSourceForm.salesPicklist}
                      onChange={(e) => setEditSourceForm({ ...editSourceForm, salesPicklist: e.target.value })}
                      className="w-full border border-slate-200 rounded-lg px-3 py-2 text-sm focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
                      min="0"
                      step="0.01"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-500 uppercase tracking-wider mb-1">Picklist BC</label>
                    <input
                      type="number"
                      value={editSourceForm.salesPicklistBillCancel}
                      onChange={(e) => setEditSourceForm({ ...editSourceForm, salesPicklistBillCancel: e.target.value })}
                      className="w-full border border-slate-200 rounded-lg px-3 py-2 text-sm focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
                      min="0"
                      step="0.01"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-500 uppercase tracking-wider mb-1">Counter</label>
                    <input
                      type="number"
                      value={editSourceForm.salesCounter}
                      onChange={(e) => setEditSourceForm({ ...editSourceForm, salesCounter: e.target.value })}
                      className="w-full border border-slate-200 rounded-lg px-3 py-2 text-sm focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
                      min="0"
                      step="0.01"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-500 uppercase tracking-wider mb-1">Counter BC</label>
                    <input
                      type="number"
                      value={editSourceForm.salesCounterBillCancel}
                      onChange={(e) => setEditSourceForm({ ...editSourceForm, salesCounterBillCancel: e.target.value })}
                      className="w-full border border-slate-200 rounded-lg px-3 py-2 text-sm focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
                      min="0"
                      step="0.01"
                    />
                  </div>
                </div>
                <div className="mt-2 text-xs text-slate-600">
                  Net Total: <span className="font-bold">{(
                    (parseFloat(editSourceForm.salesPicklist) || 0) -
                    (parseFloat(editSourceForm.salesPicklistBillCancel) || 0) +
                    (parseFloat(editSourceForm.salesCounter) || 0) -
                    (parseFloat(editSourceForm.salesCounterBillCancel) || 0)
                  ).toLocaleString('en-IN', { maximumFractionDigits: 2 })}</span>
                </div>
              </div>

              {/* Credit Received Section */}
              <div className="border border-slate-200 rounded p-3 bg-slate-50">
                <h4 className="text-xs font-bold text-slate-700 mb-2 flex items-center gap-2">
                  <FaCoins className="text-slate-600" /> CREDIT RECEIVED (Previous Credit Recovery)
                </h4>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-500 uppercase tracking-wider mb-1">Cash Amount</label>
                    <input
                      type="number"
                      value={editSourceForm.creditReceivedCash}
                      onChange={(e) => setEditSourceForm({
                        ...editSourceForm,
                        creditReceivedCash: e.target.value
                      })}
                      className="w-full border border-slate-200 rounded-lg px-3 py-2 text-sm focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
                      min="0"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-500 uppercase tracking-wider mb-1">Cheque Amount</label>
                    <input
                      type="number"
                      value={editSourceForm.creditReceivedCheque}
                      onChange={(e) => setEditSourceForm({
                        ...editSourceForm,
                        creditReceivedCheque: e.target.value
                      })}
                      className="w-full border border-slate-200 rounded-lg px-3 py-2 text-sm focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
                      min="0"
                    />
                  </div>
                </div>
                <div className="mt-2 text-xs text-slate-600">
                  Total Credit Received: <span className="font-bold">₹{((parseFloat(editSourceForm.creditReceivedCash) || 0) + (parseFloat(editSourceForm.creditReceivedCheque) || 0)).toLocaleString()}</span>
                </div>
              </div>

              {/* Bounce Received Section */}
              <div className="border border-slate-200 rounded p-3 bg-slate-50">
                <h4 className="text-xs font-bold text-slate-700 mb-2 flex items-center gap-2">
                  <FaBan className="text-slate-600" /> BOUNCE RECEIVED (Bounce Recovery)
                </h4>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-500 uppercase tracking-wider mb-1">Cash Amount</label>
                    <input
                      type="number"
                      value={editSourceForm.bounceReceivedCash}
                      onChange={(e) => setEditSourceForm({
                        ...editSourceForm,
                        bounceReceivedCash: e.target.value
                      })}
                      className="w-full border border-slate-200 rounded-lg px-3 py-2 text-sm focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
                      min="0"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-500 uppercase tracking-wider mb-1">Cheque Amount</label>
                    <input
                      type="number"
                      value={editSourceForm.bounceReceivedCheque}
                      onChange={(e) => setEditSourceForm({
                        ...editSourceForm,
                        bounceReceivedCheque: e.target.value
                      })}
                      className="w-full border border-slate-200 rounded-lg px-3 py-2 text-sm focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
                      min="0"
                    />
                  </div>
                </div>
                <div className="mt-2 text-xs text-slate-600">
                  Total Bounce Received: <span className="font-bold">₹{((parseFloat(editSourceForm.bounceReceivedCash) || 0) + (parseFloat(editSourceForm.bounceReceivedCheque) || 0)).toLocaleString()}</span>
                </div>
              </div>

              {/* Counter Sales Collection Section */}
              <div className="border border-slate-200 rounded p-3 bg-slate-50">
                <h4 className="text-xs font-bold text-slate-700 mb-2 flex items-center gap-2">
                  <FaStore className="text-slate-600" /> COUNTER SALES COLLECTION
                </h4>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-500 uppercase tracking-wider mb-1">Cash Amount</label>
                    <input
                      type="number"
                      value={editSourceForm.counterSalesCollectionCash}
                      onChange={(e) => setEditSourceForm({
                        ...editSourceForm,
                        counterSalesCollectionCash: e.target.value
                      })}
                      className="w-full border border-slate-200 rounded-lg px-3 py-2 text-sm focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
                      min="0"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-500 uppercase tracking-wider mb-1">Cheque Amount</label>
                    <input
                      type="number"
                      value={editSourceForm.counterSalesCollectionCheque}
                      onChange={(e) => setEditSourceForm({
                        ...editSourceForm,
                        counterSalesCollectionCheque: e.target.value
                      })}
                      className="w-full border border-slate-200 rounded-lg px-3 py-2 text-sm focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
                      min="0"
                    />
                  </div>
                </div>
                <div className="mt-2 text-xs text-slate-600">
                  Total Counter Sales: <span className="font-bold">₹{((parseFloat(editSourceForm.counterSalesCollectionCash) || 0) + (parseFloat(editSourceForm.counterSalesCollectionCheque) || 0)).toLocaleString()}</span>
                </div>
              </div>

              {/* Daily Expense & Empty Bottles Section */}
              <div className="border border-slate-200 rounded p-3 bg-slate-50">
                <h4 className="text-xs font-bold text-slate-700 mb-2 flex items-center gap-2">
                  <FaMoneyBill className="text-slate-600" /> EXPENSES & BOTTLES
                </h4>
                
                {/* Multiple Expenses Editor */}
                {editSourceForm.expenses && editSourceForm.expenses.length > 0 ? (
                  <div className="mb-3">
                    <div className="text-xs text-slate-500 mb-1 font-medium">Expenses (Multiple)</div>
                    <table className="w-full text-xs border border-slate-200">
                      <thead className="bg-gradient-to-r from-slate-50 to-slate-100">
                        <tr>
                          <th className="border border-slate-200 px-2 py-1 text-left">Category</th>
                          <th className="border border-slate-200 px-2 py-1 text-right">Amount</th>
                          <th className="border border-slate-200 px-2 py-1 text-left">Description</th>
                          <th className="border border-slate-200 px-2 py-1 w-16">Action</th>
                        </tr>
                      </thead>
                      <tbody>
                        {editSourceForm.expenses.map((expense, idx) => (
                          <tr key={idx}>
                            <td className="border border-slate-200 px-1 py-1">
                              <select
                                value={expense.category}
                                onChange={(e) => {
                                  const newExpenses = [...editSourceForm.expenses];
                                  newExpenses[idx] = { ...newExpenses[idx], category: e.target.value };
                                  setEditSourceForm({ ...editSourceForm, expenses: newExpenses });
                                }}
                                className="w-full border-0 bg-transparent text-xs px-1"
                              >
                                <option value="">Select Category</option>
                                {EXPENSE_CATEGORIES.map(cat => (
                                  <option key={cat} value={cat}>{cat}</option>
                                ))}
                              </select>
                            </td>
                            <td className="border border-slate-200 px-1 py-1">
                              <input
                                type="number"
                                value={expense.amount}
                                onChange={(e) => {
                                  const newExpenses = [...editSourceForm.expenses];
                                  newExpenses[idx] = { ...newExpenses[idx], amount: parseFloat(e.target.value) || 0 };
                                  // Recalculate total expense
                                  const totalExp = newExpenses.reduce((sum, exp) => sum + (parseFloat(exp.amount) || 0), 0);
                                  setEditSourceForm({ ...editSourceForm, expenses: newExpenses, dailyExpenseAmount: totalExp });
                                }}
                                className="w-full border-0 bg-transparent text-xs px-1 text-right"
                                min="0"
                              />
                            </td>
                            <td className="border border-slate-200 px-1 py-1">
                              <input
                                type="text"
                                value={expense.description || ''}
                                onChange={(e) => {
                                  const newExpenses = [...editSourceForm.expenses];
                                  newExpenses[idx] = { ...newExpenses[idx], description: e.target.value };
                                  setEditSourceForm({ ...editSourceForm, expenses: newExpenses });
                                }}
                                className="w-full border-0 bg-transparent text-xs px-1"
                                placeholder="Description"
                              />
                            </td>
                            <td className="border border-slate-200 px-1 py-1 text-center">
                              <button
                                onClick={() => {
                                  const newExpenses = editSourceForm.expenses.filter((_, i) => i !== idx);
                                  const totalExp = newExpenses.reduce((sum, exp) => sum + (parseFloat(exp.amount) || 0), 0);
                                  setEditSourceForm({ ...editSourceForm, expenses: newExpenses, dailyExpenseAmount: totalExp });
                                }}
                                className="text-red-600 hover:text-red-800"
                                title="Remove expense"
                              >
                                <FaTimes />
                              </button>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                      <tfoot className="bg-slate-100">
                        <tr>
                          <td className="border border-slate-200 px-2 py-1 font-bold">Total</td>
                          <td className="border border-slate-200 px-2 py-1 text-right font-bold">
                            ₹{editSourceForm.expenses.reduce((sum, exp) => sum + (parseFloat(exp.amount) || 0), 0).toLocaleString()}
                          </td>
                          <td className="border border-slate-200 px-2 py-1" colSpan="2">
                            <button
                              onClick={() => {
                                const newExpenses = [...editSourceForm.expenses, { category: '', amount: 0, description: '', addedAt: new Date().toISOString() }];
                                setEditSourceForm({ ...editSourceForm, expenses: newExpenses });
                              }}
                              className="text-xs text-slate-500 hover:text-slate-700 flex items-center gap-1"
                            >
                              <FaPlus className="text-[10px]" /> Add Expense
                            </button>
                          </td>
                        </tr>
                      </tfoot>
                    </table>
                  </div>
                ) : (
                  <div className="mb-3">
                    <div className="flex items-center gap-2 mb-2">
                      <div className="flex-1">
                        <label className="block text-[11px] font-semibold text-slate-500 uppercase tracking-wider mb-1">Daily Expense Amount (Legacy)</label>
                        <input
                          type="number"
                          value={editSourceForm.dailyExpenseAmount}
                          onChange={(e) => setEditSourceForm({
                            ...editSourceForm,
                            dailyExpenseAmount: e.target.value
                          })}
                          className="w-full border border-slate-200 rounded-lg px-3 py-2 text-sm focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
                          min="0"
                        />
                      </div>
                      <button
                        onClick={() => {
                          // Convert legacy single expense to array format
                          const amount = parseFloat(editSourceForm.dailyExpenseAmount) || 0;
                          const newExpenses = amount > 0 
                            ? [{ category: 'Daily Expense', amount, description: '', addedAt: new Date().toISOString() }]
                            : [{ category: '', amount: 0, description: '', addedAt: new Date().toISOString() }];
                          setEditSourceForm({ ...editSourceForm, expenses: newExpenses });
                        }}
                        className="mt-5 text-xs text-slate-500 hover:text-slate-700 flex items-center gap-1"
                      >
                        <FaPlus className="text-[10px]" /> Add Multiple
                      </button>
                    </div>
                  </div>
                )}
                
                {/* Empty Bottles */}
                <div>
                  <label className="block text-[11px] font-semibold text-slate-500 uppercase tracking-wider mb-1">Empty Bottles Received</label>
                  <input
                    type="number"
                    value={editSourceForm.emptyBottlesReceived}
                    onChange={(e) => setEditSourceForm({
                      ...editSourceForm,
                      emptyBottlesReceived: e.target.value
                    })}
                    className="w-full border border-slate-200 rounded-lg px-3 py-2 text-sm focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
                    min="0"
                  />
                </div>
              </div>

              {/* Live Calculated Summary */}
              <div className="border border-slate-300 rounded p-3 bg-slate-100">
                <h4 className="text-xs font-bold text-slate-700 mb-2">CALCULATED TOTALS (Live Preview)</h4>
                <div className="grid grid-cols-3 gap-2 text-xs">
                  <div className="bg-white p-2 rounded border">
                    <span className="text-slate-400">Total Cash:</span>
                    <span className="font-bold ml-1">₹{((parseFloat(editSourceForm.picklistCash) || 0) + (parseFloat(editSourceForm.counterSalesCash) || 0)).toLocaleString()}</span>
                  </div>
                  <div className="bg-white p-2 rounded border">
                    <span className="text-slate-400">Total Cheque:</span>
                    <span className="font-bold ml-1">₹{((parseFloat(editSourceForm.picklistCheque) || 0) + (parseFloat(editSourceForm.counterSalesCheque) || 0)).toLocaleString()}</span>
                  </div>
                  <div className="bg-white p-2 rounded border">
                    <span className="text-slate-400">Total Credit:</span>
                    <span className="font-bold ml-1">₹{((parseFloat(editSourceForm.picklistCredit) || 0) + (parseFloat(editSourceForm.counterSalesCredit) || 0)).toLocaleString()}</span>
                  </div>
                  <div className="bg-white p-2 rounded border">
                    <span className="text-slate-400">Bill Cancel:</span>
                    <span className="font-bold ml-1">₹{((parseFloat(editSourceForm.picklistBillCancel) || 0) + (parseFloat(editSourceForm.counterSalesBillCancel) || 0)).toLocaleString()}</span>
                  </div>
                  <div className="bg-white p-2 rounded border">
                    <span className="text-slate-400">Credit Recv:</span>
                    <span className="font-bold ml-1">₹{((parseFloat(editSourceForm.creditReceivedCash) || 0) + (parseFloat(editSourceForm.creditReceivedCheque) || 0)).toLocaleString()}</span>
                  </div>
                  <div className="bg-white p-2 rounded border">
                    <span className="text-slate-400">Bounce Recv:</span>
                    <span className="font-bold ml-1">₹{((parseFloat(editSourceForm.bounceReceivedCash) || 0) + (parseFloat(editSourceForm.bounceReceivedCheque) || 0)).toLocaleString()}</span>
                  </div>
                </div>
                <div className="mt-2 pt-2 border-t border-slate-200">
                  {(() => {
                    const expectedTotal = (parseFloat(editSourceForm.picklistExpected) || 0) + (parseFloat(editSourceForm.counterSalesExpected) || 0);
                    const accountedFor = (parseFloat(editSourceForm.picklistCash) || 0) + (parseFloat(editSourceForm.counterSalesCash) || 0) +
                        (parseFloat(editSourceForm.picklistCheque) || 0) + (parseFloat(editSourceForm.counterSalesCheque) || 0) +
                        (parseFloat(editSourceForm.picklistCredit) || 0) + (parseFloat(editSourceForm.counterSalesCredit) || 0) +
                        (parseFloat(editSourceForm.picklistBillCancel) || 0) + (parseFloat(editSourceForm.counterSalesBillCancel) || 0) +
                        (parseFloat(editSourceForm.dailyExpenseAmount) || 0);
                    const variance = expectedTotal - accountedFor;
                    return (
                      <div className="flex justify-between text-sm">
                        <span className="font-bold">Expected: ₹{expectedTotal.toLocaleString()}</span>
                        <span className={`font-bold ${variance >= 0 ? 'text-red-600' : 'text-green-600'}`}>
                          Variance: ₹{variance.toLocaleString()}
                        </span>
                      </div>
                    );
                  })()}
                </div>
                {/* Section-wise Variance Preview */}
                <div className="mt-2 grid grid-cols-2 gap-2 text-xs">
                  {(() => {
                    const picklistVar = (parseFloat(editSourceForm.picklistExpected) || 0) - 
                      ((parseFloat(editSourceForm.picklistBillCancel) || 0) + (parseFloat(editSourceForm.picklistCash) || 0) + 
                       (parseFloat(editSourceForm.picklistCheque) || 0) + (parseFloat(editSourceForm.picklistCredit) || 0) + 
                       (parseFloat(editSourceForm.dailyExpenseAmount) || 0));
                    return (
                      <div className={`p-2 rounded border ${picklistVar >= 0 ? 'bg-red-50 border-red-300' : 'bg-green-50 border-green-300'}`}>
                        <span className="text-slate-500">Picklist Variance:</span>
                        <span className={`font-bold ml-1 ${picklistVar >= 0 ? 'text-red-600' : 'text-green-600'}`}>₹{picklistVar.toLocaleString()}</span>
                      </div>
                    );
                  })()}
                  {(() => {
                    const counterVar = (parseFloat(editSourceForm.counterSalesExpected) || 0) - 
                      ((parseFloat(editSourceForm.counterSalesBillCancel) || 0) + (parseFloat(editSourceForm.counterSalesCash) || 0) + 
                       (parseFloat(editSourceForm.counterSalesCheque) || 0) + (parseFloat(editSourceForm.counterSalesCredit) || 0));
                    return (
                      <div className={`p-2 rounded border ${counterVar >= 0 ? 'bg-red-50 border-red-300' : 'bg-green-50 border-green-300'}`}>
                        <span className="text-slate-500">Counter Variance:</span>
                        <span className={`font-bold ml-1 ${counterVar >= 0 ? 'text-red-600' : 'text-green-600'}`}>₹{counterVar.toLocaleString()}</span>
                      </div>
                    );
                  })()}
                </div>
              </div>

              {/* Action Buttons */}
              <div className="flex gap-2 pt-2 border-t border-slate-200">
                <button
                  onClick={() => setIsEditingSourceData(false)}
                  className="flex-1 px-3 py-2 border border-slate-300 rounded text-sm font-bold text-slate-600 hover:bg-slate-50"
                  disabled={loading}
                >
                  Cancel
                </button>
                <button
                  onClick={handleSaveSourceData}
                  className="flex-1 px-3 py-2 bg-indigo-600 text-white rounded-lg text-sm font-bold hover:bg-indigo-700 flex items-center justify-center gap-2"
                  disabled={loading}
                >
                  {loading ? (
                    <>Saving...</>
                  ) : (
                    <><FaSave /> Save & Recalculate</>
                  )}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default CollectionDetails;
