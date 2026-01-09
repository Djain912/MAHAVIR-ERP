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
  FaKeyboard
} from 'react-icons/fa';
import Card from '../components/Card';
import { getCashCollectionById, updateCollectionDetails, updateCashCollection } from '../services/cashCollectionService';
import { getAllRetailers, createRetailer } from '../services/retailerService';
import { getAllWholesalers, createWholesaler } from '../services/wholesalerService';
import { createCheque } from '../services/chequeService';
import { createExpense } from '../services/expenseService';
import { createLedgerEntry } from '../services/creditLedgerService';

const CollectionDetails = () => {
  const { collectionId } = useParams();
  const navigate = useNavigate();
  
  const [loading, setLoading] = useState(false);
  const [activeTab, setActiveTab] = useState('cheque');
  const [collection, setCollection] = useState(null);
  
  // Keyboard navigation state
  const [isAddingNew, setIsAddingNew] = useState(false);
  const [editingRowId, setEditingRowId] = useState(null);
  const [showKeyboardHelp, setShowKeyboardHelp] = useState(false);
  
  // Refs for keyboard focus management
  const firstInputRef = useRef(null);
  const tableContainerRef = useRef(null);
  const shopInputRefs = useRef({});
  
  // Shop search
  const [shops, setShops] = useState([]);
  const [shopSearchTerm, setShopSearchTerm] = useState('');
  const [showShopDropdown, setShowShopDropdown] = useState(false);
  const [filteredShops, setFilteredShops] = useState([]);
  const [selectedShopIndex, setSelectedShopIndex] = useState(0);
  const shopDropdownRef = useRef(null);
  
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
    cashAmount: '',
    chequeAmount: '',
    chequeNumber: '',
    chequeDate: '',
    bankName: '',
    remarks: '',
    driverName: '',
    mgr: '',
    invoiceNumber: '',
    creditDate: '',
    // Denomination breakdown for cash
    denominations: { 2000: 0, 500: 0, 200: 0, 100: 0, 50: 0, 20: 0, 10: 0 },
    coins: 0
  });

  // Bounce Received allocations
  const [bounceReceivedAllocations, setBounceReceivedAllocations] = useState([]);
  const [showAddBounceReceivedModal, setShowAddBounceReceivedModal] = useState(false);
  const [bounceReceivedForm, setBounceReceivedForm] = useState({
    shopId: '',
    shopName: '',
    cashAmount: '',
    chequeAmount: '',
    chequeNumber: '',
    chequeDate: '',
    bankName: '',
    remarks: '',
    // Denomination breakdown for cash
    denominations: { 2000: 0, 500: 0, 200: 0, 100: 0, 50: 0, 20: 0, 10: 0 },
    coins: 0
  });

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
  // Counter Sales bill search for Credit Received / Bounce Received / Bill Cancelled
  const [counterSaleBillSearch, setCounterSaleBillSearch] = useState('');
  const [counterSaleBills, setCounterSaleBills] = useState([]);
  const [showCounterSaleBillDropdown, setShowCounterSaleBillDropdown] = useState(false);
  const [selectedCounterSaleBill, setSelectedCounterSaleBill] = useState(null);
  // Toggle for Counter Sale Bill search in Credit Received / Bounce Received
  const [useCounterSaleBillSearch, setUseCounterSaleBillSearch] = useState(false);

  // Expense tracking state
  const [expenseCreated, setExpenseCreated] = useState(false);
  const [expenseData, setExpenseData] = useState(null);

  // Cash Denomination Edit state
  const [showEditDenominationModal, setShowEditDenominationModal] = useState(false);
  const [editDenominations, setEditDenominations] = useState({
    2000: 0, 500: 0, 200: 0, 100: 0, 50: 0, 20: 0, 10: 0, coins: 0
  });

  // RGB (Bottle) tracking state
  const [rgbData, setRgbData] = useState({
    emptyBottlesReceived: 0,
    emptyBottlesReturned: 0,
    netBottles: 0,
    calculated: false
  });

  // All existing useEffect hooks and business logic remain exactly the same...
  // Only the UI rendering part will be modified for better Excel-like appearance

  useEffect(() => {
    fetchCollectionDetails();
    fetchShops();
  }, [collectionId]);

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
      if (e.ctrlKey && ['1', '2', '3', '4', '5', '6', '7'].includes(e.key)) {
        e.preventDefault();
        const tabMap = {
          '1': 'cheque',
          '2': 'credit', 
          '3': 'creditReceived',
          '4': 'bounceReceived',
          '5': 'billCancelled',
          '6': 'expense',
          '7': 'rgb'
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
        shopId: '', shopName: '',
        cashAmount: '', chequeAmount: '', chequeNumber: '',
        chequeDate: '', bankName: '', remarks: '',
        driverName: '', mgr: '', invoiceNumber: '', creditDate: '',
        denominations: { 2000: 0, 500: 0, 200: 0, 100: 0, 50: 0, 20: 0, 10: 0 },
        coins: 0
      });
    } else if (activeTab === 'bounceReceived') {
      setBounceReceivedForm({
        shopId: '', shopName: '',
        cashAmount: '', chequeAmount: '', chequeNumber: '',
        chequeDate: '', bankName: '', remarks: '',
        denominations: { 2000: 0, 500: 0, 200: 0, 100: 0, 50: 0, 20: 0, 10: 0 },
        coins: 0
      });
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
      shopPhone: shop.phone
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

  // Check if denomination entry exceeds available
  const isDenominationExceeded = (noteValue, count, formType = 'cash') => {
    const remaining = getRemainingDenominations();
    const currentFormCount = formType === 'cash' 
      ? (cashForm.denominations[noteValue] || 0)
      : formType === 'creditReceived'
        ? (creditReceivedForm.denominations[noteValue] || 0)
        : (bounceReceivedForm.denominations[noteValue] || 0);
    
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

  // Calculate denomination total from creditReceivedForm
  const getCreditReceivedDenominationTotal = () => {
    const denomTotal = Object.entries(creditReceivedForm.denominations).reduce((sum, [noteValue, count]) => {
      return sum + (parseInt(noteValue) * (parseInt(count) || 0));
    }, 0);
    return denomTotal + (parseFloat(creditReceivedForm.coins) || 0);
  };

  // Calculate denomination total from bounceReceivedForm
  const getBounceReceivedDenominationTotal = () => {
    const denomTotal = Object.entries(bounceReceivedForm.denominations).reduce((sum, [noteValue, count]) => {
      return sum + (parseInt(noteValue) * (parseInt(count) || 0));
    }, 0);
    return denomTotal + (parseFloat(bounceReceivedForm.coins) || 0);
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

  // Check if any denomination in creditReceivedForm exceeds available  
  const hasCreditReceivedDenominationExceeded = () => {
    const remaining = getRemainingDenominations();
    for (const [noteValue, count] of Object.entries(creditReceivedForm.denominations)) {
      if ((count || 0) > (remaining[noteValue] || 0)) {
        return true;
      }
    }
    if ((creditReceivedForm.coins || 0) > (remaining.coins || 0)) {
      return true;
    }
    return false;
  };

  // Check if any denomination in bounceReceivedForm exceeds available
  const hasBounceReceivedDenominationExceeded = () => {
    const remaining = getRemainingDenominations();
    for (const [noteValue, count] of Object.entries(bounceReceivedForm.denominations)) {
      if ((count || 0) > (remaining[noteValue] || 0)) {
        return true;
      }
    }
    if ((bounceReceivedForm.coins || 0) > (remaining.coins || 0)) {
      return true;
    }
    return false;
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

    // Validate cheque number (6 digits)
    if (!/^\d{6}$/.test(chequeForm.chequeNumber)) {
      toast.error('Cheque number must be exactly 6 digits');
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

    // Build bill reference from selected billType
    const billReference = {
      type: creditForm.billType,
      section: section,
      billNumber: creditForm.billType === 'Picklist' ? (collection.picklistCollection?.pickListNumber || 'N/A') :
                  creditForm.billType === 'Manual' ? (collection.manualProductsCollection?.billNumber || 'Manual-' + collection._id?.substring(0, 8)) :
                  'Counter-' + collection._id?.substring(0, 8),
      dispatchId: collection.dispatchId?._id || collection.dispatchId
    };

    setCreditAllocations([...creditAllocations, { 
      ...creditForm, 
      shopType, // Use the determined shopType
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
    const total = collection?.commonCollection?.totalCreditReceived || 0;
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
    const total = collection?.counterSalesCollection?.totalBillCancelAmount || 0;
    return total - getTotalBillCancelled();
  };

  // Counter Sales Bill Search handler
  const handleCounterSaleBillSearch = async (searchTerm) => {
    if (!searchTerm || searchTerm.length < 2) {
      setCounterSaleBills([]);
      setShowCounterSaleBillDropdown(false);
      return;
    }

    try {
      // Search from collection's counter sales orders
      const orders = collection?.counterSalesCollection?.orders || [];
      const filtered = orders.filter(order => 
        (order.orderNumber && order.orderNumber.toLowerCase().includes(searchTerm.toLowerCase())) ||
        (order.customerName && order.customerName.toLowerCase().includes(searchTerm.toLowerCase()))
      ).map(order => ({
        _id: order.counterSaleOrderId || order._id,
        orderNumber: order.orderNumber,
        customerName: order.customerName,
        customerPhone: order.customerPhone,
        totalAmount: order.expectedAmount || 0,
        billCancelAmount: order.totalBillCancelAmount || 0
      }));

      setCounterSaleBills(filtered);
      setShowCounterSaleBillDropdown(true);
    } catch (error) {
      console.error('Error searching counter sale bills:', error);
    }
  };

  // Handle selecting a counter sale bill
  const handleSelectCounterSaleBill = (bill, formType) => {
    setSelectedCounterSaleBill(bill);
    setCounterSaleBillSearch(bill.orderNumber);
    setShowCounterSaleBillDropdown(false);

    if (formType === 'billCancelled') {
      setBillCancelledForm({
        ...billCancelledForm,
        counterSaleOrderId: bill._id,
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

  // Bill Cancelled handlers
  const handleAddBillCancelled = () => {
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

  // Credit Received handlers
  const handleAddCreditReceived = () => {
    if (!creditReceivedForm.shopName) {
      toast.error('Please select a shop');
      return;
    }

    const cashAmount = parseFloat(creditReceivedForm.cashAmount || 0);
    const chequeAmount = parseFloat(creditReceivedForm.chequeAmount || 0);
    const totalAmount = cashAmount + chequeAmount;

    if (totalAmount <= 0) {
      toast.error('Please enter at least cash or cheque amount');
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

    const remaining = getRemainingCreditReceived();
    if (totalAmount > remaining) {
      toast.error(`Amount exceeds remaining credit received (₹${remaining})`);
      return;
    }

    // Build denominations array for the allocation
    const denominationsArray = Object.entries(creditReceivedForm.denominations)
      .filter(([_, count]) => parseInt(count) > 0)
      .map(([noteValue, noteCount]) => ({
        noteValue: parseInt(noteValue),
        noteCount: parseInt(noteCount),
        totalValue: parseInt(noteValue) * parseInt(noteCount)
      }));

    // Auto-detect bill reference with collectionId for credit recovery tracking
    const billReference = detectBillReference(creditReceivedForm.shopId, creditReceivedForm.shopName);
    if (billReference) {
      billReference.collectionId = collection?._id; // Link to source collection
    }

    const newAllocation = { 
      ...creditReceivedForm, 
      shopType, // Use the determined shopType
      cashAmount, 
      chequeAmount,
      totalAmount,
      status: 'Pending',
      denominations: denominationsArray,
      coins: parseFloat(creditReceivedForm.coins) || 0,
      billReference: billReference,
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
      creditDate: '',
      denominations: { 2000: 0, 500: 0, 200: 0, 100: 0, 50: 0, 20: 0, 10: 0 },
      coins: 0
    });
    
    setShowAddCreditReceivedModal(false);
    setIsAddingNew(false);
    toast.success('Credit received added! Press + or Insert to add another');
  };

  const handleDeleteCreditReceived = (id) => {
    setCreditReceivedAllocations(creditReceivedAllocations.filter(item => item.id !== id));
  };

  // Bounce Received handlers
  const handleAddBounceReceived = () => {
    if (!bounceReceivedForm.shopName) {
      toast.error('Please select a shop');
      return;
    }

    const cashAmount = parseFloat(bounceReceivedForm.cashAmount || 0);
    const chequeAmount = parseFloat(bounceReceivedForm.chequeAmount || 0);
    const totalAmount = cashAmount + chequeAmount;

    if (totalAmount <= 0) {
      toast.error('Please enter at least cash or cheque amount');
      return;
    }

    // Auto-set shopType if not set (for manually typed shop names)
    // Default to Retailer for bounce recovery
    let shopType = bounceReceivedForm.shopType;
    if (!shopType || shopType === '') {
      shopType = 'Retailer';
    }

    // Validate denomination breakdown only if user has entered any denominations
    const denominationTotal = getBounceReceivedDenominationTotal();
    const hasDenominationsEntered = denominationTotal > 0;
    if (cashAmount > 0 && hasDenominationsEntered && denominationTotal !== cashAmount) {
      toast.error(`Denomination total (₹${denominationTotal.toLocaleString()}) must match cash amount (₹${cashAmount.toLocaleString()})`);
      return;
    }

    if (chequeAmount > 0 && !bounceReceivedForm.chequeNumber) {
      toast.error('Please enter cheque number');
      return;
    }

    const remaining = getRemainingBounceReceived();
    if (totalAmount > remaining) {
      toast.error(`Amount exceeds remaining bounce received (₹${remaining})`);
      return;
    }

    // Build denominations array for the allocation
    const denominationsArray = Object.entries(bounceReceivedForm.denominations)
      .filter(([_, count]) => parseInt(count) > 0)
      .map(([noteValue, noteCount]) => ({
        noteValue: parseInt(noteValue),
        noteCount: parseInt(noteCount),
        totalValue: parseInt(noteValue) * parseInt(noteCount)
      }));

    // Auto-detect bill reference with collectionId for bounce recovery tracking
    const billReference = detectBillReference(bounceReceivedForm.shopId, bounceReceivedForm.shopName);
    if (billReference) {
      billReference.collectionId = collection?._id; // Link to source collection
    }

    const newAllocation = { 
      ...bounceReceivedForm, 
      shopType, // Use the determined shopType
      cashAmount, 
      chequeAmount,
      totalAmount,
      status: 'Bounce',
      denominations: denominationsArray,
      coins: parseFloat(bounceReceivedForm.coins) || 0,
      billReference: billReference,
      id: Date.now() 
    };
    
    console.log('[Add] Bounce Received Allocation:', newAllocation);
    const updatedAllocations = [...bounceReceivedAllocations, newAllocation];
    console.log('[Add] Total Bounce Received Allocations after add:', updatedAllocations.length);
    setBounceReceivedAllocations(updatedAllocations);
    
    setBounceReceivedForm({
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
      denominations: { 2000: 0, 500: 0, 200: 0, 100: 0, 50: 0, 20: 0, 10: 0 },
      coins: 0
    });
    
    setShowAddBounceReceivedModal(false);
    setIsAddingNew(false);
    toast.success('Bounce received added! Press + or Insert to add another');
  };

  const handleDeleteBounceReceived = (id) => {
    setBounceReceivedAllocations(bounceReceivedAllocations.filter(item => item.id !== id));
  };

  // Handle saving edited denominations
  const handleSaveDenominations = async () => {
    try {
      // Build denominations array from edit form
      const denominationsArray = [2000, 500, 200, 100, 50, 20, 10]
        .filter(noteValue => editDenominations[noteValue] > 0)
        .map(noteValue => ({
          noteValue: noteValue,
          noteCount: editDenominations[noteValue] || 0,
          totalValue: noteValue * (editDenominations[noteValue] || 0)
        }));

      const newCoins = editDenominations.coins || 0;
      const totalCash = denominationsArray.reduce((sum, d) => sum + d.totalValue, 0) + newCoins;

      // Update collection using the service method
      await updateCashCollection(collection._id, {
        denominations: denominationsArray,
        coins: newCoins,
        totalCash: totalCash
      });

      // ✅ FULL LOCAL STATE UPDATE: Update all cash-related fields for UI consistency
      setCollection(prev => ({
        ...prev,
        denominations: denominationsArray,
        coins: newCoins,
        totalCash: totalCash,
        totalCashCollected: totalCash,
        // Update grandTotals for proper UI display
        grandTotals: {
          ...prev.grandTotals,
          totalCashCollected: totalCash,
          totalCollected: totalCash + 
            (prev.grandTotals?.totalChequeCollected || 0) + 
            (prev.grandTotals?.totalOnlineCollected || 0) + 
            (prev.grandTotals?.totalCreditReceived || 0) + 
            (prev.grandTotals?.totalBounceReceived || 0)
        },
        // Also update V2 structures if present
        picklistCollection: prev.picklistCollection ? {
          ...prev.picklistCollection,
          cashCollection: {
            ...prev.picklistCollection.cashCollection,
            denominations: denominationsArray,
            totalCash: totalCash
          }
        } : prev.picklistCollection
      }));

      setShowEditDenominationModal(false);
      toast.success('Cash denominations updated & synced to Cash Management');
    } catch (error) {
      console.error('Error updating denominations:', error);
      toast.error('Failed to update denominations');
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

      // Validate bill cancellation - must be fully allocated if there are any
      const remainingBillCancelled = getRemainingBillCancelled();
      const totalBillCancelledAvailable = getTotalBillCancelled();
      if (totalBillCancelledAvailable > 0 && remainingBillCancelled > 0 && billCancelledAllocations.length > 0) {
        // Only warn if they started allocating but didn't finish
        // Allow partial allocation since bill cancel may not be fully done yet
        console.log(`[Save] Bill Cancelled: ₹${remainingBillCancelled} remaining out of ₹${totalBillCancelledAvailable}`);
      }
      
      const data = {
        cashAllocations,
        chequeAllocations,
        creditAllocations,
        previousCredits,
        creditReceivedAllocations,
        bounceReceivedAllocations,
        billCancelledAllocations: billCancelledAllocations.map(item => ({
          counterSaleOrderId: item.counterSaleOrderId,
          orderNumber: item.orderNumber,
          customerName: item.customerName,
          customerPhone: item.customerPhone,
          originalAmount: item.originalAmount,
          cancelledAmount: item.cancelledAmount,
          remarks: item.remarks
        }))
      };
      
      console.log('[Save] Saving allocations:', data);
      console.log('[Save] Credit Received Count:', creditReceivedAllocations.length);
      console.log('[Save] Bounce Received Count:', bounceReceivedAllocations.length);
      console.log('[Save] Main Cheque Allocations Count:', chequeAllocations.length);
      console.log('[Save] Credit Received Data:', JSON.stringify(creditReceivedAllocations, null, 2));
      console.log('[Save] Bounce Received Data:', JSON.stringify(bounceReceivedAllocations, null, 2));
      console.log('[Save] Main Cheque Allocations Data:', JSON.stringify(chequeAllocations, null, 2));
      
      const response = await updateCollectionDetails(collectionId, data);
      
      if (response.success) {
        // Extract and create all cheques in Cheque Management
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
        
        // 3. Bounce Received Allocations (new cheques deposited as recovery - stored as regular cheques, NOT bounce cheques)
        bounceReceivedAllocations.forEach((allocation, index) => {
          console.log(`[Cheque] Bounce Allocation ${index}:`, {
            chequeAmount: allocation.chequeAmount,
            chequeNumber: allocation.chequeNumber,
            hasAmount: allocation.chequeAmount > 0,
            hasChequeNumber: !!allocation.chequeNumber,
            willCreate: allocation.chequeAmount > 0 && allocation.chequeNumber
          });
          
          if (allocation.chequeAmount > 0 && allocation.chequeNumber) {
            console.log(`[OK] Creating recovery cheque for: ${allocation.chequeNumber}`);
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
              status: 'Pending',
              remarks: `Recovery from bounce - ${allocation.remarks || ''}`,
              source: 'Direct Collection' // Store as regular cheque, NOT as bounce cheque
            });
          } else {
            console.log(`[Skip] Skipping bounce allocation ${index}:`, {
              reason: !allocation.chequeAmount ? 'No cheque amount' : 'No cheque number'
            });
          }
        });
        
        console.log('[Cheque] Total cheques to create:', allCheques.length);
        console.log('[Cheque] Breakdown:');
        console.log('  - Main Cheque Allocations:', chequeAllocations.length);
        console.log('  - Credit Received Cheques:', creditReceivedAllocations.filter(a => a.chequeAmount > 0 && a.chequeNumber).length);
        console.log('  - Bounce Received Cheques:', bounceReceivedAllocations.filter(a => a.chequeAmount > 0 && a.chequeNumber).length);
        console.log('[Cheque] All Cheques Details:', JSON.stringify(allCheques, null, 2));
        
        // Create all cheques in Cheque Management
        if (allCheques.length > 0) {
          try {
            console.log('[Cheque] Creating cheques in Cheque Management...');
            
            const chequeResults = [];
            for (const cheque of allCheques) {
              try {
                const result = await createCheque(cheque);
                chequeResults.push({ success: true, chequeNumber: cheque.chequeNumber, result });
                console.log(`[OK] Created cheque ${cheque.chequeNumber}`);
              } catch (chequeError) {
                chequeResults.push({ success: false, chequeNumber: cheque.chequeNumber, error: chequeError.message });
                console.error(`[ERR] Failed to create cheque ${cheque.chequeNumber}:`, chequeError.message);
              }
            }
            
            const successCount = chequeResults.filter(r => r.success).length;
            const failCount = chequeResults.filter(r => !r.success).length;
            
            console.log(`[Summary] Cheque Creation: ${successCount} succeeded, ${failCount} failed`);
            
            if (failCount > 0) {
              const failedCheques = chequeResults.filter(r => !r.success);
              console.error('[ERR] Failed cheques:', failedCheques);
              
              const duplicates = failedCheques.filter(f => f.error && (f.error.includes('duplicate') || f.error.includes('E11000')));
              if (duplicates.length > 0) {
                toast.warning(`Allocations saved! ${successCount} new cheques added. ${duplicates.length} cheque(s) already exist in system.`);
              } else {
                toast.warning(`Allocations saved! ${successCount} cheques added, ${failCount} failed. Check console for details.`);
              }
            } else {
              console.log('[OK] All cheques created in Cheque Management');
              toast.success(`All allocations saved successfully! ${successCount} cheques added to Cheque Management.`);
            }
          } catch (chequeError) {
            console.error('[ERR] Error creating cheques:', chequeError);
            toast.warning('Allocations saved but some cheques could not be added to Cheque Management');
          }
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

        // Calculate RGB (Bottle) data
        if (collection?.commonCollection?.emptyBottlesReceived || collection?.emptyBottlesReturned) {
          const bottlesReceived = collection.commonCollection?.emptyBottlesReceived || 0;
          const bottlesReturned = collection.emptyBottlesReturned || 0;
          const netBottles = bottlesReceived - bottlesReturned;
          
          setRgbData({
            emptyBottlesReceived: bottlesReceived,
            emptyBottlesReturned: bottlesReturned,
            netBottles: netBottles,
            calculated: true
          });
          
          console.log('[RGB] Bottle calculation completed:', {
            received: bottlesReceived,
            returned: bottlesReturned,
            net: netBottles
          });
        }

        navigate('/driver-collections');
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
        <div className="text-sm text-gray-600">Loading collection details...</div>
      </div>
    );
  }

  const isAlreadySegregated = collection.segregationStatus === 'Fully Segregated';

  // Excel-inspired tabs configuration with shortcuts
  const tabs = [
    { id: 'cheque', label: 'CHEQUE', icon: FaFileInvoiceDollar, color: 'blue', shortcut: '1' },
    { id: 'credit', label: 'CREDIT', icon: FaCreditCard, color: 'orange', shortcut: '2' },
    { id: 'creditReceived', label: 'CREDIT RECV', icon: FaCoins, color: 'teal', shortcut: '3' },
    { id: 'bounceReceived', label: 'BOUNCE RECV', icon: FaBan, color: 'purple', shortcut: '4' },
    { id: 'billCancelled', label: 'BILL CANCEL', icon: FaTimesCircle, color: 'red', shortcut: '5' },
    { id: 'expense', label: 'EXPENSE', icon: FaMoneyBill, color: 'pink', shortcut: '6' },
    { id: 'rgb', label: 'RGB', icon: FaWineBottle, color: 'green', shortcut: '7' }
  ];

  const formatCurrency = (amount) => {
    return `₹${(amount || 0).toLocaleString('en-IN')}`;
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
    <div className={`min-h-screen bg-white p-3 ${isAlreadySegregated ? 'pt-14' : ''}`}>
      {/* ✅ ALREADY SUBMITTED WARNING BANNER */}
      {isAlreadySegregated && (
        <div className="fixed top-0 left-0 right-0 bg-green-600 text-white text-center py-2 z-50 shadow-lg">
          <div className="flex items-center justify-center gap-2">
            <FaCheckCircle className="text-lg" />
            <span className="font-bold">This collection has already been submitted and cannot be modified.</span>
            <span className="text-green-200 text-sm ml-2">
              (Submitted on: {collection.segregatedAt ? new Date(collection.segregatedAt).toLocaleDateString('en-IN') : 'Unknown'})
            </span>
          </div>
        </div>
      )}
      
      {/* Keyboard Shortcuts Help Modal */}
      {showKeyboardHelp && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50" onClick={() => setShowKeyboardHelp(false)}>
          <div className="bg-white rounded-lg border-2 border-blue-500 max-w-md w-full mx-4 shadow-xl" onClick={e => e.stopPropagation()}>
            <div className="bg-blue-600 text-white px-4 py-3 flex items-center justify-between rounded-t-lg">
              <h3 className="text-sm font-bold flex items-center gap-2">
                <FaKeyboard /> Keyboard Shortcuts
              </h3>
              <span className="text-xs bg-blue-500 px-2 py-0.5 rounded">Press ESC to close</span>
            </div>
            <div className="p-4 space-y-3">
              <div className="grid grid-cols-2 gap-2 text-xs">
                <div className="flex items-center gap-2 p-2 bg-gray-50 rounded">
                  <kbd className="px-2 py-1 bg-gray-200 rounded font-mono text-xs">F1</kbd>
                  <span>Toggle this help</span>
                </div>
                <div className="flex items-center gap-2 p-2 bg-gray-50 rounded">
                  <kbd className="px-2 py-1 bg-gray-200 rounded font-mono text-xs">Insert</kbd> / <kbd className="px-2 py-1 bg-gray-200 rounded font-mono text-xs">+</kbd>
                  <span>Add new entry</span>
                </div>
                <div className="flex items-center gap-2 p-2 bg-gray-50 rounded">
                  <kbd className="px-2 py-1 bg-gray-200 rounded font-mono text-xs">Enter</kbd>
                  <span>Confirm entry</span>
                </div>
                <div className="flex items-center gap-2 p-2 bg-gray-50 rounded">
                  <kbd className="px-2 py-1 bg-gray-200 rounded font-mono text-xs">Esc</kbd>
                  <span>Cancel / Close</span>
                </div>
                <div className="flex items-center gap-2 p-2 bg-gray-50 rounded">
                  <kbd className="px-2 py-1 bg-gray-200 rounded font-mono text-xs">Tab</kbd>
                  <span>Next field</span>
                </div>
                <div className="flex items-center gap-2 p-2 bg-gray-50 rounded">
                  <kbd className="px-2 py-1 bg-gray-200 rounded font-mono text-xs">Shift+Tab</kbd>
                  <span>Previous field</span>
                </div>
                <div className="flex items-center gap-2 p-2 bg-gray-50 rounded">
                  <kbd className="px-2 py-1 bg-gray-200 rounded font-mono text-xs">↑↓</kbd>
                  <span>Navigate dropdown</span>
                </div>
                <div className="flex items-center gap-2 p-2 bg-gray-50 rounded">
                  <kbd className="px-2 py-1 bg-gray-200 rounded font-mono text-xs">Ctrl+S</kbd>
                  <span>Save & Submit</span>
                </div>
              </div>
              <div className="border-t pt-3">
                <p className="text-xs font-bold text-gray-700 mb-2">Tab Switching:</p>
                <div className="grid grid-cols-3 gap-1 text-xs">
                  <div className="p-1.5 bg-blue-50 rounded text-center"><kbd className="font-mono">Ctrl+1</kbd> Cheque</div>
                  <div className="p-1.5 bg-orange-50 rounded text-center"><kbd className="font-mono">Ctrl+2</kbd> Credit</div>
                  <div className="p-1.5 bg-teal-50 rounded text-center"><kbd className="font-mono">Ctrl+3</kbd> Credit Recv</div>
                  <div className="p-1.5 bg-purple-50 rounded text-center"><kbd className="font-mono">Ctrl+4</kbd> Bounce Recv</div>
                  <div className="p-1.5 bg-red-50 rounded text-center"><kbd className="font-mono">Ctrl+5</kbd> Expense</div>
                  <div className="p-1.5 bg-green-50 rounded text-center"><kbd className="font-mono">Ctrl+6</kbd> RGB</div>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Compact Header */}
      <div className="flex items-center justify-between mb-3 pb-2 border-b border-gray-400">
        <div className="flex items-center gap-2">
          <button
            onClick={() => navigate('/driver-collections')}
            className="p-1.5 text-gray-600 hover:text-gray-900 hover:bg-gray-100 rounded"
            tabIndex={-1}
          >
            <FaArrowLeft className="text-xs" />
          </button>
          <div>
            <h1 className="text-base font-bold text-gray-900 flex items-center gap-2">
              Collection Bifurcation
              <button
                onClick={() => setShowKeyboardHelp(true)}
                className="text-blue-600 hover:text-blue-800"
                title="Keyboard Shortcuts (F1)"
                tabIndex={-1}
              >
                <FaKeyboard className="text-sm" />
              </button>
            </h1>
            <div className="flex items-center gap-2 text-xs text-gray-600">
              <span className="flex items-center gap-1">
                <FaTruck className="text-gray-500" />
                {collection.driverId?.name || collection.driverName || 'N/A'}
              </span>
              <span className="text-gray-400">|</span>
              <span className="flex items-center gap-1">
                <FaCalendarAlt className="text-gray-500" />
                {new Date(collection.collectionDate || collection.date).toLocaleDateString()}
              </span>
              <span className="text-gray-400">|</span>
              <span className="text-blue-600 font-medium">Press F1 for shortcuts</span>
            </div>
          </div>
        </div>
        
        {isAlreadySegregated ? (
          <div className="flex items-center gap-1 px-2 py-1 bg-green-50 text-green-700 rounded border border-green-300">
            <FaCheckCircle className="text-xs" />
            <span className="text-xs font-bold">Submitted</span>
          </div>
        ) : (
          <div className="flex items-center gap-2">
            <div className="text-xs text-gray-500 mr-2">
              <kbd className="px-1.5 py-0.5 bg-gray-100 rounded text-xs font-mono">Ctrl+S</kbd> to save
            </div>
            <button
              onClick={handleSaveAllAllocations}
              disabled={loading || isAlreadySegregated}
              className={`flex items-center gap-1 px-3 py-1.5 rounded text-xs font-bold ${!isAlreadySegregated && !loading ? 'bg-blue-600 text-white hover:bg-blue-700' : 'bg-gray-300 text-gray-500 cursor-not-allowed'}`}
              tabIndex={-1}
            >
              <FaSave /> {loading ? 'Saving...' : 'Save & Submit'}
            </button>
          </div>
        )}
      </div>

      {/* Quick Stats */}
      <div className="grid grid-cols-6 gap-1.5 mb-3">
        <div className="bg-white border border-gray-400 rounded p-2.5">
          <div className="flex items-center justify-between">
            <div>
              <div className="text-xs text-gray-500 font-bold mb-0.5">TOTAL</div>
              <div className="text-sm font-bold text-gray-900">{formatCurrency((collection.grandTotals?.totalCollected || collection.totalCashCollected || 0) + (collection.grandTotals?.totalChequeCollected || collection.totalChequeReceived || 0) + (collection.grandTotals?.totalCreditGiven || collection.totalCreditGiven || 0))}</div>
            </div>
            <FaMoneyBillWave className="text-gray-500 text-sm" />
          </div>
        </div>
        
        <div className={`bg-white border border-gray-400 rounded p-2.5 ${getRemainingCash() === 0 ? 'text-green-700' : 'text-orange-700'}`}>
          <div className="flex items-center justify-between">
            <div>
              <div className="text-xs text-gray-500 font-bold mb-0.5">CASH</div>
              <div className="text-sm font-bold">{formatCurrency(collection.grandTotals?.totalCashCollected || collection.totalCashCollected || 0)}</div>
            </div>
            <FaMoneyBillWave className="text-sm" />
          </div>
        </div>
        
        <div className={`bg-white border border-gray-400 rounded p-2.5 ${getRemainingCheque() === 0 ? 'text-green-700' : 'text-orange-700'}`}>
          <div className="flex items-center justify-between">
            <div>
              <div className="text-xs text-gray-500 font-bold mb-0.5">CHEQUE</div>
              <div className="text-sm font-bold">{formatCurrency(collection.grandTotals?.totalChequeCollected || collection.totalChequeReceived || 0)}</div>
            </div>
            <FaFileInvoiceDollar className="text-sm" />
          </div>
        </div>
        
        <div className={`bg-white border border-gray-400 rounded p-2.5 ${getRemainingCredit() === 0 ? 'text-green-700' : 'text-orange-700'}`}>
          <div className="flex items-center justify-between">
            <div>
              <div className="text-xs text-gray-500 font-bold mb-0.5">CREDIT</div>
              <div className="text-sm font-bold">{formatCurrency(collection.grandTotals?.totalCreditGiven || collection.totalCreditGiven || 0)}</div>
            </div>
            <FaCreditCard className="text-sm" />
          </div>
        </div>
        
        <div className={`bg-white border border-gray-400 rounded p-2.5 ${getRemainingCreditReceived() === 0 ? 'text-green-700' : 'text-gray-700'}`}>
          <div className="flex items-center justify-between">
            <div>
              <div className="text-xs text-gray-500 font-bold mb-0.5">CREDIT RECV</div>
              <div className="text-sm font-bold">{formatCurrency((collection.creditReceivedCash || 0) + (collection.creditReceivedCheque || 0))}</div>
            </div>
            <FaCoins className="text-sm" />
          </div>
        </div>
        
        <div className={`bg-white border border-gray-400 rounded p-2.5 ${getRemainingBounceReceived() === 0 ? 'text-green-700' : 'text-gray-700'}`}>
          <div className="flex items-center justify-between">
            <div>
              <div className="text-xs text-gray-500 font-bold mb-0.5">BOUNCE RECV</div>
              <div className="text-sm font-bold">{formatCurrency((collection.bounceReceivedCash || 0) + (collection.bounceReceivedCheque || 0))}</div>
            </div>
            <FaBan className="text-sm" />
          </div>
        </div>
      </div>

      {/* Collection Breakdown - Compact View */}
      <div className="mb-3 bg-white border border-gray-300 rounded overflow-hidden">
        <div className="bg-gray-800 text-white px-3 py-1.5 text-xs font-bold">
          COLLECTION BREAKDOWN
        </div>
        <div className="p-2">
          {/* Picklist Collection */}
          {collection.picklistCollection && (
            <div className="mb-2 pb-2 border-b border-gray-200">
              <div className="flex justify-between items-center mb-1">
                <span className="text-xs font-bold text-blue-700">PICKLIST</span>
                <span className="text-xs text-gray-600">Expected: {formatCurrency(collection.picklistCollection.expectedAmount || 0)}</span>
              </div>
              <div className="grid grid-cols-4 gap-1 text-xs">
                <div className="text-gray-700">Cash: <span className="font-bold text-green-700">{formatCurrency(collection.picklistCollection.cashCollection?.totalCash || 0)}</span></div>
                <div className="text-gray-700">Cheque: <span className="font-bold text-purple-700">{formatCurrency(collection.picklistCollection.chequeAmount || 0)}</span></div>
                <div className="text-gray-700">Credit: <span className="font-bold text-orange-700">{formatCurrency(collection.picklistCollection.creditAmount || 0)}</span></div>
                <div className={`text-xs font-bold ${collection.picklistCollection.variance >= 0 ? 'text-green-700' : 'text-red-700'}`}>
                  Variance: {collection.picklistCollection.variance >= 0 ? '+' : ''}{formatCurrency(collection.picklistCollection.variance || 0)}
                </div>
              </div>
            </div>
          )}

          {/* Manual Products Collection */}
          {collection.manualProductsCollection && (
            <div className="mb-2 pb-2 border-b border-gray-200">
              <div className="flex justify-between items-center mb-1">
                <span className="text-xs font-bold text-orange-700">MANUAL PRODUCTS</span>
                <span className="text-xs text-gray-600">Expected: {formatCurrency(collection.manualProductsCollection.expectedAmount || 0)}</span>
              </div>
              <div className="grid grid-cols-4 gap-1 text-xs">
                <div className="text-gray-700">Cash: <span className="font-bold text-green-700">{formatCurrency(collection.manualProductsCollection.cashCollection?.totalCash || 0)}</span></div>
                <div className="text-gray-700">Cheque: <span className="font-bold text-purple-700">{formatCurrency(collection.manualProductsCollection.chequeAmount || 0)}</span></div>
                <div className="text-gray-700">Credit: <span className="font-bold text-orange-700">{formatCurrency(collection.manualProductsCollection.creditAmount || 0)}</span></div>
                <div className={`text-xs font-bold ${collection.manualProductsCollection.variance >= 0 ? 'text-green-700' : 'text-red-700'}`}>
                  Variance: {collection.manualProductsCollection.variance >= 0 ? '+' : ''}{formatCurrency(collection.manualProductsCollection.variance || 0)}
                </div>
              </div>
            </div>
          )}

          {/* Counter Sales Collection */}
          {collection.counterSalesCollection && (
            <div className="mb-2">
              <div className="flex justify-between items-center mb-1">
                <span className="text-xs font-bold text-purple-700">COUNTER SALES</span>
                <span className="text-xs text-gray-600">Expected: {formatCurrency(collection.counterSalesCollection.totalExpected || 0)}</span>
              </div>
              <div className="grid grid-cols-4 gap-1 text-xs">
                <div className="text-gray-700">Cash: <span className="font-bold text-green-700">{formatCurrency(collection.counterSalesCollection.totalCashCollected || 0)}</span></div>
                <div className="text-gray-700">Cheque: <span className="font-bold text-purple-700">{formatCurrency(collection.counterSalesCollection.totalChequeCollected || 0)}</span></div>
                <div className="text-gray-700">Credit: <span className="font-bold text-orange-700">{formatCurrency(collection.counterSalesCollection.totalCreditGiven || 0)}</span></div>
                <div className={`text-xs font-bold ${collection.counterSalesCollection.totalVariance >= 0 ? 'text-green-700' : 'text-red-700'}`}>
                  Variance: {collection.counterSalesCollection.totalVariance >= 0 ? '+' : ''}{formatCurrency(collection.counterSalesCollection.totalVariance || 0)}
                </div>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Denomination Summary with Edit Option */}
      {collection.denominations && collection.denominations.length > 0 && (
        <div className="mb-3 bg-gray-50 border border-gray-300 rounded p-2">
          <div className="flex justify-between items-center mb-1">
            <div className="text-xs font-bold text-gray-700">CASH DENOMINATIONS</div>
            {!isAlreadySegregated && (
              <button
                onClick={() => {
                  // Initialize edit form with current values
                  const denoms = { 2000: 0, 500: 0, 200: 0, 100: 0, 50: 0, 20: 0, 10: 0, coins: collection.coins || 0 };
                  collection.denominations.forEach(d => {
                    if (denoms.hasOwnProperty(d.noteValue)) {
                      denoms[d.noteValue] = d.noteCount || 0;
                    }
                  });
                  setEditDenominations(denoms);
                  setShowEditDenominationModal(true);
                }}
                className="flex items-center gap-1 px-2 py-0.5 bg-blue-600 text-white text-xs rounded hover:bg-blue-700"
              >
                <FaEdit className="text-xs" /> Edit
              </button>
            )}
          </div>
          <div className="flex flex-wrap gap-1.5">
            {[2000, 500, 200, 100, 50, 20, 10].map(noteValue => {
              const totalCount = collection.denominations
                .filter(d => d.noteValue === noteValue)
                .reduce((sum, d) => sum + (d.noteCount || 0), 0);
              if (totalCount === 0) return null;
              return (
                <span key={noteValue} className="text-xs bg-white border border-gray-300 px-2 py-0.5 rounded">
                  <span className="font-bold text-gray-900">₹{noteValue}</span>
                  <span className="text-gray-600 ml-1">×{totalCount}</span>
                </span>
              );
            })}
            {(collection.coins || 0) > 0 && (
              <span className="text-xs bg-white border border-amber-300 px-2 py-0.5 rounded">
                <span className="font-bold text-amber-700">Coins</span>
                <span className="text-gray-600 ml-1">₹{collection.coins}</span>
              </span>
            )}
          </div>
          {/* Show calculated total */}
          <div className="mt-1 text-xs text-gray-600">
            Total: ₹{(collection.denominations.reduce((sum, d) => sum + (d.noteValue * d.noteCount), 0) + (collection.coins || 0)).toLocaleString()}
          </div>
        </div>
      )}

      {/* Tab Navigation with Keyboard Shortcuts */}
      <div className="flex overflow-x-auto border-b border-gray-300 mb-3">
        {tabs.map((tab) => {
          const Icon = tab.icon;
          const isActive = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              onClick={() => { setActiveTab(tab.id); setIsAddingNew(false); }}
              className={`flex items-center gap-1.5 px-3 py-2 text-xs font-bold whitespace-nowrap border-b-2 -mb-px ${
                isActive
                  ? `text-${tab.color}-700 border-${tab.color}-600 bg-${tab.color}-50`
                  : 'text-gray-500 border-transparent hover:text-gray-700 hover:bg-gray-50'
              }`}
              tabIndex={-1}
              title={`Ctrl+${tab.shortcut}`}
            >
              <Icon className={isActive ? `text-${tab.color}-600` : 'text-gray-400'} />
              <span>{tab.label}</span>
              <kbd className="ml-1 px-1 bg-gray-200 rounded text-[10px] font-mono text-gray-600">{tab.shortcut}</kbd>
            </button>
          );
        })}
      </div>

      {/* Tab Content */}
      <div className="bg-white border border-gray-300 rounded" ref={tableContainerRef}>
        {/* Cheque Tab */}
        {activeTab === 'cheque' && (
          <div>
            <div className="flex justify-between items-center p-2 border-b border-gray-300">
              <div>
                <div className="text-sm font-bold text-gray-900">Cheque Allocations</div>
                <div className="text-xs text-gray-500">
                  Allocated: {formatCurrency(getTotalAllocatedCheque())} / {formatCurrency(collection?.totalChequeReceived || 0)}
                  <span className="ml-2 text-blue-600">Press <kbd className="px-1 bg-gray-100 rounded font-mono">+</kbd> or <kbd className="px-1 bg-gray-100 rounded font-mono">Insert</kbd> to add</span>
                </div>
              </div>
              {!isAlreadySegregated && !isAddingNew && (
                <button
                  onClick={startAddingNewEntry}
                  className="flex items-center gap-1 px-2 py-1 bg-blue-600 text-white text-xs font-bold rounded hover:bg-blue-700"
                  tabIndex={-1}
                >
                  <FaPlus /> Add (Insert)
                </button>
              )}
            </div>

            {/* Inline Add Row for Cheque */}
            {isAddingNew && activeTab === 'cheque' && (
              <div className="bg-green-50 border-b-2 border-green-400 p-2">
                <div className="flex items-center gap-2 mb-2">
                  <FaPlus className="text-green-600" />
                  <span className="text-xs font-bold text-green-800">Adding New Cheque</span>
                  <span className="text-xs text-gray-500 ml-2">Tab to move, Enter to save, Esc to cancel</span>
                </div>
                <div className="grid grid-cols-12 gap-2">
                  {/* Shop Name */}
                  <div className="col-span-3 relative">
                    <input
                      ref={firstInputRef}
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
                      className="w-full border border-green-400 rounded px-2 py-1.5 text-xs focus:ring-2 focus:ring-green-500 focus:border-green-500"
                      placeholder="Shop name (type to search)"
                    />
                    {showShopDropdown && filteredShops.length > 0 && (
                      <div className="absolute z-20 w-full bg-white border border-gray-400 rounded mt-1 max-h-32 overflow-y-auto shadow-lg">
                        {filteredShops.map((shop, idx) => (
                          <div
                            key={shop._id}
                            onClick={() => handleSelectShop(shop, 'cheque')}
                            className={`px-2 py-1.5 cursor-pointer text-xs border-b border-gray-200 ${idx === selectedShopIndex ? 'bg-blue-100' : 'hover:bg-gray-100'}`}
                          >
                            <div className="font-medium">{shop.shopName || shop.name}</div>
                            <div className="text-gray-500">{shop.phone} • {shop.type}</div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                  {/* Bill Type */}
                  <div className="col-span-1">
                    <select
                      value={chequeForm.billType}
                      onChange={(e) => setChequeForm({ ...chequeForm, billType: e.target.value })}
                      className="w-full border border-green-400 rounded px-1 py-1.5 text-xs focus:ring-2 focus:ring-green-500"
                    >
                      <option value="Picklist">Picklist</option>
                      <option value="Manual">Manual</option>
                      <option value="Counter">Counter</option>
                    </select>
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
                      className="w-full border border-green-400 rounded px-2 py-1.5 text-xs focus:ring-2 focus:ring-green-500"
                      placeholder="6-digit cheque #"
                      maxLength={6}
                    />
                  </div>
                  {/* Bank */}
                  <div className="col-span-2">
                    <input
                      type="text"
                      value={chequeForm.bankName}
                      onChange={(e) => setChequeForm({ ...chequeForm, bankName: e.target.value })}
                      onKeyDown={(e) => handleInlineFormKeyDown(e, handleAddCheque)}
                      className="w-full border border-green-400 rounded px-2 py-1.5 text-xs focus:ring-2 focus:ring-green-500"
                      placeholder="Bank name"
                    />
                  </div>
                  {/* Date */}
                  <div className="col-span-2">
                    <input
                      type="date"
                      value={chequeForm.chequeDate}
                      onChange={(e) => setChequeForm({ ...chequeForm, chequeDate: e.target.value })}
                      onKeyDown={(e) => handleInlineFormKeyDown(e, handleAddCheque)}
                      className="w-full border border-green-400 rounded px-2 py-1.5 text-xs focus:ring-2 focus:ring-green-500"
                    />
                  </div>
                  {/* Amount */}
                  <div className="col-span-1">
                    <input
                      type="number"
                      value={chequeForm.amount}
                      onChange={(e) => setChequeForm({ ...chequeForm, amount: e.target.value })}
                      onKeyDown={(e) => handleInlineFormKeyDown(e, handleAddCheque)}
                      className="w-full border border-green-400 rounded px-2 py-1.5 text-xs focus:ring-2 focus:ring-green-500"
                      placeholder="₹"
                    />
                  </div>
                  {/* Actions */}
                  <div className="col-span-1 flex items-center gap-1">
                    <button
                      onClick={handleAddCheque}
                      className="p-1.5 bg-green-600 text-white rounded hover:bg-green-700"
                      title="Add (Enter)"
                      tabIndex={-1}
                    >
                      <FaCheck className="text-xs" />
                    </button>
                    <button
                      onClick={cancelAddingNewEntry}
                      className="p-1.5 bg-gray-400 text-white rounded hover:bg-gray-500"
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
                <FaFileInvoiceDollar className="text-3xl mx-auto mb-2 text-gray-300" />
                <p className="text-sm text-gray-500">No cheque allocations</p>
                <p className="text-xs text-blue-600 mt-1">Press <kbd className="px-1.5 py-0.5 bg-gray-100 rounded">+</kbd> or <kbd className="px-1.5 py-0.5 bg-gray-100 rounded">Insert</kbd> to add</p>
              </div>
            ) : chequeAllocations.length > 0 && (
              <div className="overflow-x-auto">
                <div className="grid grid-cols-12 gap-1 px-2 py-2 bg-gray-100 border-b border-gray-400 font-bold text-xs text-gray-700">
                  <div className="col-span-3">SHOP</div>
                  <div className="col-span-1">SECTION</div>
                  <div className="col-span-2">CHEQUE NO</div>
                  <div className="col-span-2">BANK</div>
                  <div className="col-span-2">DATE</div>
                  <div className="col-span-1">AMOUNT</div>
                  <div className="col-span-1">ACTION</div>
                </div>
                {chequeAllocations.map((item) => (
                  <div key={item.id} className="grid grid-cols-12 gap-1 px-2 py-1.5 border-b border-gray-300 hover:bg-blue-50">
                    <div className="col-span-3 text-xs">
                      <div className="font-medium text-gray-900">{item.shopName}</div>
                      <div className="text-gray-500">{item.shopType || 'N/A'}</div>
                    </div>
                    <div className="col-span-1">
                      <span className={`text-xs px-1.5 py-0.5 rounded ${
                        item.billReference?.type === 'Picklist' ? 'bg-blue-100 text-blue-800' :
                        item.billReference?.type === 'Manual' ? 'bg-orange-100 text-orange-800' :
                        'bg-purple-100 text-purple-800'
                      }`}>
                        {item.billReference?.type?.charAt(0) || 'N'}
                      </span>
                    </div>
                    <div className="col-span-2 text-xs font-mono text-gray-900">{item.chequeNumber}</div>
                    <div className="col-span-2 text-xs text-gray-700">{item.bankName || '-'}</div>
                    <div className="col-span-2 text-xs text-gray-700">
                      {item.chequeDate ? new Date(item.chequeDate).toLocaleDateString('en-IN', { day: '2-digit', month: 'short' }) : '-'}
                    </div>
                    <div className="col-span-1 text-xs font-bold text-gray-900">{formatCurrency(item.amount)}</div>
                    <div className="col-span-1">
                      {!isAlreadySegregated && (
                        <button
                          onClick={() => handleDeleteCheque(item.id)}
                          className="text-red-600 hover:text-red-800 p-1"
                          title="Delete"
                          tabIndex={-1}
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

        {/* Credit Tab */}
        {activeTab === 'credit' && (
          <div>
            <div className="flex justify-between items-center p-2 border-b border-gray-300">
              <div>
                <div className="text-sm font-bold text-gray-900">Credit Allocations</div>
                <div className="text-xs text-gray-500">
                  Allocated: {formatCurrency(getTotalAllocatedCredit())} / {formatCurrency(collection?.totalCreditGiven || 0)}
                  <span className="ml-2 text-blue-600">Press <kbd className="px-1 bg-gray-100 rounded font-mono">+</kbd> or <kbd className="px-1 bg-gray-100 rounded font-mono">Insert</kbd> to add</span>
                </div>
              </div>
              {!isAlreadySegregated && !isAddingNew && (
                <button
                  onClick={startAddingNewEntry}
                  className="flex items-center gap-1 px-2 py-1 bg-orange-600 text-white text-xs font-bold rounded hover:bg-orange-700"
                  tabIndex={-1}
                >
                  <FaPlus /> Add (Insert)
                </button>
              )}
            </div>

            {/* Inline Add Row for Credit */}
            {isAddingNew && activeTab === 'credit' && (
              <div className="bg-orange-50 border-b-2 border-orange-400 p-3">
                <div className="flex items-center justify-between mb-3">
                  <div className="flex items-center gap-2">
                    <FaPlus className="text-orange-600" />
                    <span className="text-sm font-bold text-orange-800">Adding New Credit</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      onClick={handleAddCredit}
                      className="flex items-center gap-1 px-3 py-1.5 bg-orange-600 text-white rounded hover:bg-orange-700 text-xs font-bold"
                      title="Save (Enter)"
                    >
                      <FaCheck /> Save
                    </button>
                    <button
                      onClick={cancelAddingNewEntry}
                      className="flex items-center gap-1 px-3 py-1.5 bg-gray-400 text-white rounded hover:bg-gray-500 text-xs font-bold"
                      title="Cancel (Esc)"
                    >
                      <FaTimes /> Cancel
                    </button>
                  </div>
                </div>
                
                {/* Row 1: Shop, Bill Type, Driver, MGR */}
                <div className="grid grid-cols-12 gap-2 mb-2">
                  {/* Shop Name */}
                  <div className="col-span-4 relative">
                    <label className="block text-xs font-bold text-gray-600 mb-1">Shop Name *</label>
                    <input
                      ref={firstInputRef}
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
                      className="w-full border border-orange-400 rounded px-2 py-1.5 text-xs focus:ring-2 focus:ring-orange-500"
                      placeholder="Type to search shop..."
                    />
                    {showShopDropdown && filteredShops.length > 0 && (
                      <div className="absolute z-20 w-full bg-white border border-gray-400 rounded mt-1 max-h-32 overflow-y-auto shadow-lg">
                        {filteredShops.map((shop, idx) => (
                          <div
                            key={shop._id}
                            onClick={() => handleSelectShop(shop, 'credit')}
                            className={`px-2 py-1.5 cursor-pointer text-xs border-b border-gray-200 ${idx === selectedShopIndex ? 'bg-orange-100' : 'hover:bg-gray-100'}`}
                          >
                            <div className="font-medium">{shop.shopName || shop.name}</div>
                            <div className="text-gray-500">{shop.phone} • {shop.type}</div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                  {/* Bill Type - Counter Sales not allowed (credit already allocated at bill creation) */}
                  <div className="col-span-2">
                    <label className="block text-xs font-bold text-gray-600 mb-1">Bill Type</label>
                    <select
                      value={creditForm.billType}
                      onChange={(e) => setCreditForm({ ...creditForm, billType: e.target.value })}
                      className="w-full border border-orange-400 rounded px-2 py-1.5 text-xs focus:ring-2 focus:ring-orange-500"
                    >
                      <option value="Picklist">Picklist</option>
                      <option value="Manual">Manual</option>
                      {/* Counter Sales excluded - credit is already allocated when bill is created/approved */}
                    </select>
                    <div className="text-xs text-gray-400 mt-0.5">Counter Sales credit is auto-allocated</div>
                  </div>
                  {/* Driver/Salesman */}
                  <div className="col-span-3">
                    <label className="block text-xs font-bold text-gray-600 mb-1">Driver (Salesman)</label>
                    <input
                      type="text"
                      value={creditForm.driverName || collection?.driverLoadId?.salesMan || collection?.driverLoadId?.pickListId?.salesMan || collection?.picklistCollection?.salesMan || collection?.driverId?.name || ''}
                      onChange={(e) => setCreditForm({ ...creditForm, driverName: e.target.value })}
                      onKeyDown={(e) => handleInlineFormKeyDown(e, handleAddCredit)}
                      className="w-full border border-orange-400 rounded px-2 py-1.5 text-xs focus:ring-2 focus:ring-orange-500 bg-orange-50"
                      placeholder="Auto-fetch from picklist"
                    />
                  </div>
                  {/* MGR (Route) */}
                  <div className="col-span-3">
                    <label className="block text-xs font-bold text-gray-600 mb-1">MGR (Route)</label>
                    <input
                      type="text"
                      value={creditForm.mgr || collection?.driverLoadId?.route || collection?.driverLoadId?.pickListId?.route || collection?.picklistCollection?.route || collection?.dispatchId?.routeName || ''}
                      onChange={(e) => setCreditForm({ ...creditForm, mgr: e.target.value })}
                      onKeyDown={(e) => handleInlineFormKeyDown(e, handleAddCredit)}
                      className="w-full border border-orange-400 rounded px-2 py-1.5 text-xs focus:ring-2 focus:ring-orange-500 bg-orange-50"
                      placeholder="Auto-fetch from picklist"
                    />
                  </div>
                </div>

                {/* Row 2: Credit Amount, Received Amount, Invoice, Remarks */}
                <div className="grid grid-cols-12 gap-2">
                  {/* Credit Amount */}
                  <div className="col-span-3">
                    <label className="block text-xs font-bold text-gray-600 mb-1">Credit Amount *</label>
                    <input
                      type="number"
                      value={creditForm.creditAmount}
                      onChange={(e) => setCreditForm({ ...creditForm, creditAmount: e.target.value })}
                      onKeyDown={(e) => handleInlineFormKeyDown(e, handleAddCredit)}
                      className="w-full border border-orange-400 rounded px-2 py-1.5 text-xs focus:ring-2 focus:ring-orange-500"
                      placeholder="Credit ₹"
                    />
                  </div>
                  {/* Received Amount */}
                  <div className="col-span-3">
                    <label className="block text-xs font-bold text-gray-600 mb-1">Received Amount</label>
                    <input
                      type="number"
                      value={creditForm.receivedAmount}
                      onChange={(e) => setCreditForm({ ...creditForm, receivedAmount: e.target.value })}
                      onKeyDown={(e) => handleInlineFormKeyDown(e, handleAddCredit)}
                      className="w-full border border-orange-400 rounded px-2 py-1.5 text-xs focus:ring-2 focus:ring-orange-500"
                      placeholder="Received ₹ (optional)"
                    />
                  </div>
                  {/* Invoice Number */}
                  <div className="col-span-3">
                    <label className="block text-xs font-bold text-gray-600 mb-1">Invoice #</label>
                    <input
                      type="text"
                      value={creditForm.invoiceNumber}
                      onChange={(e) => setCreditForm({ ...creditForm, invoiceNumber: e.target.value })}
                      onKeyDown={(e) => handleInlineFormKeyDown(e, handleAddCredit)}
                      className="w-full border border-orange-400 rounded px-2 py-1.5 text-xs focus:ring-2 focus:ring-orange-500"
                      placeholder="Invoice number"
                    />
                  </div>
                  {/* Remarks */}
                  <div className="col-span-3">
                    <label className="block text-xs font-bold text-gray-600 mb-1">Remarks</label>
                    <input
                      type="text"
                      value={creditForm.remarks}
                      onChange={(e) => setCreditForm({ ...creditForm, remarks: e.target.value })}
                      onKeyDown={(e) => handleInlineFormKeyDown(e, handleAddCredit)}
                      className="w-full border border-orange-400 rounded px-2 py-1.5 text-xs focus:ring-2 focus:ring-orange-500"
                      placeholder="Optional notes"
                    />
                  </div>
                </div>
              </div>
            )}

            {creditAllocations.length === 0 && !isAddingNew ? (
              <div className="text-center py-8">
                <FaCreditCard className="text-3xl mx-auto mb-2 text-gray-300" />
                <p className="text-sm text-gray-500">No credit allocations</p>
                <p className="text-xs text-blue-600 mt-1">Press <kbd className="px-1.5 py-0.5 bg-gray-100 rounded">+</kbd> or <kbd className="px-1.5 py-0.5 bg-gray-100 rounded">Insert</kbd> to add</p>
              </div>
            ) : creditAllocations.length > 0 && (
              <div className="overflow-x-auto">
                <div className="grid grid-cols-12 gap-1 px-2 py-2 bg-gray-100 border-b border-gray-400 font-bold text-xs text-gray-700">
                  <div className="col-span-3">SHOP</div>
                  <div className="col-span-1">SECTION</div>
                  <div className="col-span-2">CREDIT GIVEN</div>
                  <div className="col-span-2">RECEIVED</div>
                  <div className="col-span-2">BALANCE</div>
                  <div className="col-span-1">REMARKS</div>
                  <div className="col-span-1">ACTION</div>
                </div>
                {creditAllocations.map((item) => {
                  const balance = parseFloat(item.creditAmount) - parseFloat(item.receivedAmount || 0);
                  return (
                    <div key={item.id} className="grid grid-cols-12 gap-1 px-2 py-1.5 border-b border-gray-300 hover:bg-blue-50">
                      <div className="col-span-3 text-xs">
                        <div className="font-medium text-gray-900">{item.shopName}</div>
                        <div className="text-gray-500">{item.shopType || 'N/A'}</div>
                      </div>
                      <div className="col-span-1">
                        <span className={`text-xs px-1.5 py-0.5 rounded ${
                          item.billReference?.type === 'Picklist' ? 'bg-blue-100 text-blue-800' :
                          item.billReference?.type === 'Manual' ? 'bg-orange-100 text-orange-800' :
                          'bg-purple-100 text-purple-800'
                        }`}>
                          {item.billReference?.type?.charAt(0) || 'N'}
                        </span>
                      </div>
                      <div className="col-span-2 text-xs font-bold text-orange-700">{formatCurrency(item.creditAmount)}</div>
                      <div className="col-span-2 text-xs font-bold text-green-700">{formatCurrency(item.receivedAmount || 0)}</div>
                      <div className="col-span-2 text-xs font-bold text-red-700">{formatCurrency(balance)}</div>
                      <div className="col-span-1 text-xs text-gray-600 truncate">{item.remarks || '-'}</div>
                      <div className="col-span-1">
                        {!isAlreadySegregated && (
                          <button
                            onClick={() => handleDeleteCredit(item.id)}
                            className="text-red-600 hover:text-red-800"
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
            <div className="flex justify-between items-center p-2 border-b border-gray-300">
              <div>
                <div className="text-sm font-bold text-gray-900">Credit Received</div>
                <div className="text-xs text-gray-500">
                  Allocated: {formatCurrency(getTotalAllocatedCreditReceived())} / {formatCurrency(collection?.commonCollection?.totalCreditReceived || 0)}
                  <span className="ml-2 text-blue-600">Press <kbd className="px-1 bg-gray-100 rounded font-mono">+</kbd> to add</span>
                </div>
              </div>
              {!isAlreadySegregated && (collection?.commonCollection?.totalCreditReceived || 0) > 0 && getRemainingCreditReceived() > 0 && !isAddingNew && (
                <button
                  onClick={startAddingNewEntry}
                  className="flex items-center gap-1 px-2 py-1 text-xs font-bold rounded bg-teal-600 text-white hover:bg-teal-700"
                  tabIndex={-1}
                >
                  <FaPlus /> Add (Insert)
                </button>
              )}
            </div>

            {/* Expanded Add Form for Credit Received */}
            {isAddingNew && activeTab === 'creditReceived' && (
              <div className="bg-teal-50 border-b-2 border-teal-400 p-4">
                <div className="flex items-center justify-between mb-4">
                  <div className="flex items-center gap-2">
                    <FaPlus className="text-teal-600" />
                    <span className="text-sm font-bold text-teal-800">Adding Credit Received</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      onClick={handleAddCreditReceived}
                      className="flex items-center gap-1 px-3 py-1.5 bg-teal-600 text-white rounded hover:bg-teal-700 text-xs font-bold"
                      title="Save (Enter)"
                    >
                      <FaCheck /> Save
                    </button>
                    <button
                      onClick={cancelAddingNewEntry}
                      className="flex items-center gap-1 px-3 py-1.5 bg-gray-400 text-white rounded hover:bg-gray-500 text-xs font-bold"
                      title="Cancel (Esc)"
                    >
                      <FaTimes /> Cancel
                    </button>
                  </div>
                </div>

                {/* Search Type Toggle */}
                <div className="mb-4">
                  <label className="block text-xs font-bold text-gray-700 mb-2">Search Type</label>
                  <div className="flex gap-4">
                    <label className="flex items-center gap-2 cursor-pointer">
                      <input
                        type="radio"
                        name="creditReceivedSearchType"
                        checked={!useCounterSaleBillSearch}
                        onChange={() => {
                          setUseCounterSaleBillSearch(false);
                          setSelectedCounterSaleBill(null);
                          setCounterSaleBillSearch('');
                        }}
                        className="text-teal-600"
                      />
                      <span className="text-sm">Retailer/Wholesaler</span>
                    </label>
                    <label className="flex items-center gap-2 cursor-pointer">
                      <input
                        type="radio"
                        name="creditReceivedSearchType"
                        checked={useCounterSaleBillSearch}
                        onChange={() => {
                          setUseCounterSaleBillSearch(true);
                          setShopSearchTerm('');
                        }}
                        className="text-orange-600"
                      />
                      <span className="text-sm text-orange-700 font-medium">Counter Sale Bill</span>
                    </label>
                  </div>
                </div>

                {/* Shop Selection - Regular */}
                {!useCounterSaleBillSearch && (
                <div className="mb-4">
                  <label className="block text-xs font-bold text-gray-700 mb-1">Shop Name *</label>
                  <div className="relative">
                    <input
                      ref={firstInputRef}
                      type="text"
                      value={shopSearchTerm || creditReceivedForm.shopName}
                      onChange={(e) => {
                        const value = e.target.value;
                        setShopSearchTerm(value);
                        setCreditReceivedForm({ ...creditReceivedForm, shopName: value });
                        setSelectedShopIndex(0);
                      }}
                      onFocus={() => shopSearchTerm && setShowShopDropdown(true)}
                      onKeyDown={(e) => handleShopSearchKeyDown(e, 'creditReceived')}
                      className="w-full md:w-1/2 border border-teal-400 rounded px-3 py-2 text-sm focus:ring-2 focus:ring-teal-500"
                      placeholder="Type to search shop..."
                    />
                    {showShopDropdown && filteredShops.length > 0 && (
                      <div className="absolute z-20 w-full md:w-1/2 bg-white border border-gray-400 rounded mt-1 max-h-40 overflow-y-auto shadow-lg">
                        {filteredShops.map((shop, idx) => (
                          <div
                            key={shop._id}
                            onClick={() => handleSelectShop(shop, 'creditReceived')}
                            className={`px-3 py-2 cursor-pointer text-sm border-b border-gray-200 ${idx === selectedShopIndex ? 'bg-teal-100' : 'hover:bg-gray-100'}`}
                          >
                            <div className="font-medium">{shop.shopName || shop.name}</div>
                            <div className="text-gray-500 text-xs">{shop.phone} • {shop.type}</div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
                )}

                {/* Counter Sale Bill Selection */}
                {useCounterSaleBillSearch && (
                <div className="mb-4">
                  <label className="block text-xs font-bold text-orange-700 mb-1">Counter Sale Bill *</label>
                  <div className="relative">
                    <input
                      ref={firstInputRef}
                      type="text"
                      value={counterSaleBillSearch}
                      onChange={(e) => {
                        setCounterSaleBillSearch(e.target.value);
                        handleCounterSaleBillSearch(e.target.value);
                      }}
                      className="w-full md:w-1/2 border border-orange-400 rounded px-3 py-2 text-sm focus:ring-2 focus:ring-orange-500"
                      placeholder="Search by bill number or customer name..."
                    />
                    {showCounterSaleBillDropdown && counterSaleBills.length > 0 && (
                      <div className="absolute z-20 w-full md:w-1/2 bg-white border border-orange-400 rounded mt-1 max-h-40 overflow-y-auto shadow-lg">
                        {counterSaleBills.map((bill) => (
                          <div
                            key={bill._id}
                            onClick={() => handleSelectCounterSaleBill(bill, 'creditReceived')}
                            className="px-3 py-2 cursor-pointer text-sm border-b border-gray-200 hover:bg-orange-100"
                          >
                            <div className="font-medium text-orange-800">{bill.orderNumber}</div>
                            <div className="text-gray-500 text-xs">{bill.customerName} • ₹{bill.totalAmount?.toLocaleString()}</div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                  {selectedCounterSaleBill && (
                    <div className="mt-2 p-2 bg-orange-100 rounded border border-orange-300">
                      <div className="text-sm font-medium text-orange-800">{selectedCounterSaleBill.orderNumber}</div>
                      <div className="text-xs text-gray-600">{selectedCounterSaleBill.customerName} • ₹{selectedCounterSaleBill.totalAmount?.toLocaleString()}</div>
                    </div>
                  )}
                </div>
                )}

                <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                  {/* CASH Section */}
                  <div className="bg-green-50 border border-green-300 rounded-lg p-4">
                    <h4 className="text-sm font-bold text-green-800 mb-3 flex items-center gap-2">
                      <FaMoneyBillWave className="text-green-600" /> Cash Details
                    </h4>
                    
                    {/* Cash Denominations */}
                    <div className="mb-3">
                      <label className="block text-xs font-bold text-gray-600 mb-2">Denominations</label>
                      <div className="grid grid-cols-4 gap-2">
                        {[2000, 500, 200, 100].map((denom) => (
                          <div key={denom} className="text-center">
                            <label className="block text-xs text-gray-500 mb-1">₹{denom}</label>
                            <input
                              type="number"
                              min="0"
                              value={creditReceivedForm.denominations[denom] || ''}
                              onChange={(e) => {
                                const newDenoms = { ...creditReceivedForm.denominations, [denom]: parseInt(e.target.value) || 0 };
                                const cashTotal = Object.entries(newDenoms).reduce((sum, [d, count]) => sum + (parseInt(d) * count), 0) + (creditReceivedForm.coins || 0);
                                setCreditReceivedForm({ ...creditReceivedForm, denominations: newDenoms, cashAmount: cashTotal });
                              }}
                              className="w-full border border-green-300 rounded px-2 py-1.5 text-xs text-center focus:ring-2 focus:ring-green-500"
                              placeholder="0"
                            />
                          </div>
                        ))}
                      </div>
                      <div className="grid grid-cols-4 gap-2 mt-2">
                        {[50, 20, 10].map((denom) => (
                          <div key={denom} className="text-center">
                            <label className="block text-xs text-gray-500 mb-1">₹{denom}</label>
                            <input
                              type="number"
                              min="0"
                              value={creditReceivedForm.denominations[denom] || ''}
                              onChange={(e) => {
                                const newDenoms = { ...creditReceivedForm.denominations, [denom]: parseInt(e.target.value) || 0 };
                                const cashTotal = Object.entries(newDenoms).reduce((sum, [d, count]) => sum + (parseInt(d) * count), 0) + (creditReceivedForm.coins || 0);
                                setCreditReceivedForm({ ...creditReceivedForm, denominations: newDenoms, cashAmount: cashTotal });
                              }}
                              className="w-full border border-green-300 rounded px-2 py-1.5 text-xs text-center focus:ring-2 focus:ring-green-500"
                              placeholder="0"
                            />
                          </div>
                        ))}
                        <div className="text-center">
                          <label className="block text-xs text-gray-500 mb-1">Coins</label>
                          <input
                            type="number"
                            min="0"
                            value={creditReceivedForm.coins || ''}
                            onChange={(e) => {
                              const coins = parseInt(e.target.value) || 0;
                              const cashTotal = Object.entries(creditReceivedForm.denominations).reduce((sum, [d, count]) => sum + (parseInt(d) * count), 0) + coins;
                              setCreditReceivedForm({ ...creditReceivedForm, coins, cashAmount: cashTotal });
                            }}
                            className="w-full border border-green-300 rounded px-2 py-1.5 text-xs text-center focus:ring-2 focus:ring-green-500"
                            placeholder="0"
                          />
                        </div>
                      </div>
                    </div>

                    {/* Cash Total */}
                    <div className="bg-green-100 rounded p-2 flex justify-between items-center">
                      <span className="text-xs font-bold text-green-800">Cash Total:</span>
                      <span className="text-lg font-bold text-green-700">₹{creditReceivedForm.cashAmount || 0}</span>
                    </div>
                  </div>

                  {/* CHEQUE Section */}
                  <div className="bg-blue-50 border border-blue-300 rounded-lg p-4">
                    <h4 className="text-sm font-bold text-blue-800 mb-3 flex items-center gap-2">
                      <FaFileInvoiceDollar className="text-blue-600" /> Cheque Details
                    </h4>
                    
                    <div className="space-y-3">
                      <div>
                        <label className="block text-xs font-bold text-gray-600 mb-1">Cheque Amount</label>
                        <input
                          type="number"
                          value={creditReceivedForm.chequeAmount}
                          onChange={(e) => setCreditReceivedForm({ ...creditReceivedForm, chequeAmount: e.target.value })}
                          className="w-full border border-blue-300 rounded px-3 py-2 text-sm focus:ring-2 focus:ring-blue-500"
                          placeholder="Enter cheque amount"
                        />
                      </div>
                      
                      <div className="grid grid-cols-2 gap-3">
                        <div>
                          <label className="block text-xs font-bold text-gray-600 mb-1">Cheque Number</label>
                          <input
                            type="text"
                            inputMode="numeric"
                            pattern="[0-9]*"
                            value={creditReceivedForm.chequeNumber}
                            onChange={(e) => setCreditReceivedForm({ ...creditReceivedForm, chequeNumber: e.target.value.replace(/\D/g, '').slice(0, 6) })}
                            className="w-full border border-blue-300 rounded px-3 py-2 text-sm focus:ring-2 focus:ring-blue-500"
                            placeholder="6-digit number"
                            maxLength={6}
                          />
                        </div>
                        <div>
                          <label className="block text-xs font-bold text-gray-600 mb-1">Cheque Date</label>
                          <input
                            type="date"
                            value={creditReceivedForm.chequeDate}
                            onChange={(e) => setCreditReceivedForm({ ...creditReceivedForm, chequeDate: e.target.value })}
                            className="w-full border border-blue-300 rounded px-3 py-2 text-sm focus:ring-2 focus:ring-blue-500"
                          />
                        </div>
                      </div>
                      
                      <div>
                        <label className="block text-xs font-bold text-gray-600 mb-1">Bank Name</label>
                        <input
                          type="text"
                          value={creditReceivedForm.bankName}
                          onChange={(e) => setCreditReceivedForm({ ...creditReceivedForm, bankName: e.target.value })}
                          className="w-full border border-blue-300 rounded px-3 py-2 text-sm focus:ring-2 focus:ring-blue-500"
                          placeholder="Enter bank name"
                        />
                      </div>
                    </div>

                    {/* Cheque Total */}
                    <div className="bg-blue-100 rounded p-2 flex justify-between items-center mt-3">
                      <span className="text-xs font-bold text-blue-800">Cheque Total:</span>
                      <span className="text-lg font-bold text-blue-700">₹{creditReceivedForm.chequeAmount || 0}</span>
                    </div>
                  </div>
                </div>

                {/* Grand Total */}
                <div className="mt-4 bg-teal-100 border border-teal-400 rounded-lg p-3 flex justify-between items-center">
                  <span className="text-sm font-bold text-teal-800">Grand Total (Cash + Cheque):</span>
                  <span className="text-xl font-bold text-teal-700">₹{(parseFloat(creditReceivedForm.cashAmount) || 0) + (parseFloat(creditReceivedForm.chequeAmount) || 0)}</span>
                </div>

                {/* Remarks */}
                <div className="mt-3">
                  <label className="block text-xs font-bold text-gray-600 mb-1">Remarks (Optional)</label>
                  <input
                    type="text"
                    value={creditReceivedForm.remarks}
                    onChange={(e) => setCreditReceivedForm({ ...creditReceivedForm, remarks: e.target.value })}
                    onKeyDown={(e) => handleInlineFormKeyDown(e, handleAddCreditReceived)}
                    className="w-full border border-gray-300 rounded px-3 py-2 text-sm focus:ring-2 focus:ring-teal-500"
                    placeholder="Any additional notes..."
                  />
                </div>
              </div>
            )}

            {creditReceivedAllocations.length === 0 && !isAddingNew ? (
              <div className="text-center py-8">
                <FaCoins className="text-3xl mx-auto mb-2 text-gray-300" />
                <p className="text-sm text-gray-500">No credit received allocations</p>
                <p className="text-xs text-blue-600 mt-1">Press <kbd className="px-1.5 py-0.5 bg-gray-100 rounded">+</kbd> to add</p>
              </div>
            ) : creditReceivedAllocations.length > 0 && (
              <div className="overflow-x-auto">
                <div className="grid grid-cols-12 gap-1 px-2 py-2 bg-gray-100 border-b border-gray-400 font-bold text-xs text-gray-700">
                  <div className="col-span-2">SHOP</div>
                  <div className="col-span-2">CASH</div>
                  <div className="col-span-2">CHEQUE</div>
                  <div className="col-span-2">CHEQUE NO</div>
                  <div className="col-span-2">BANK/DATE</div>
                  <div className="col-span-1">TOTAL</div>
                  <div className="col-span-1">ACTION</div>
                </div>
                {creditReceivedAllocations.map((item) => (
                  <div key={item.id} className="grid grid-cols-12 gap-1 px-2 py-1.5 border-b border-gray-300 hover:bg-blue-50">
                    <div className="col-span-2 text-xs">
                      <div className="font-medium text-gray-900 truncate">{item.shopName}</div>
                      <div className="text-gray-500">{item.shopType || 'N/A'}</div>
                    </div>
                    <div className="col-span-2 text-xs">
                      <div className="font-bold text-green-700">{item.cashAmount > 0 ? formatCurrency(item.cashAmount) : '-'}</div>
                      {item.denominations && Object.values(item.denominations).some(v => v > 0) && (
                        <div className="text-gray-400 text-[10px]">w/ denom</div>
                      )}
                    </div>
                    <div className="col-span-2 text-xs font-bold text-blue-700">
                      {item.chequeAmount > 0 ? formatCurrency(item.chequeAmount) : '-'}
                    </div>
                    <div className="col-span-2 text-xs font-mono text-gray-900">
                      {item.chequeNumber || '-'}
                    </div>
                    <div className="col-span-2 text-xs text-gray-600">
                      <div>{item.bankName || '-'}</div>
                      <div className="text-gray-400">{item.chequeDate ? new Date(item.chequeDate).toLocaleDateString('en-IN', { day: '2-digit', month: 'short' }) : ''}</div>
                    </div>
                    <div className="col-span-1 text-xs font-bold text-gray-900">
                      {formatCurrency(item.totalAmount || 0)}
                    </div>
                    <div className="col-span-1">
                      {!isAlreadySegregated && (
                        <button
                          onClick={() => handleDeleteCreditReceived(item.id)}
                          className="text-red-600 hover:text-red-800"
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

        {/* Bounce Received Tab */}
        {activeTab === 'bounceReceived' && (
          <div>
            <div className="flex justify-between items-center p-2 border-b border-gray-300">
              <div>
                <div className="text-sm font-bold text-gray-900">Bounce Received</div>
                <div className="text-xs text-gray-500">
                  Allocated: {formatCurrency(getTotalAllocatedBounceReceived())} / {formatCurrency(collection?.commonCollection?.totalBounceReceived || 0)}
                  <span className="ml-2 text-blue-600">Press <kbd className="px-1 bg-gray-100 rounded font-mono">+</kbd> to add</span>
                </div>
              </div>
              {!isAlreadySegregated && (collection?.commonCollection?.totalBounceReceived || 0) > 0 && getRemainingBounceReceived() > 0 && !isAddingNew && (
                <button
                  onClick={startAddingNewEntry}
                  className="flex items-center gap-1 px-2 py-1 text-xs font-bold rounded bg-purple-600 text-white hover:bg-purple-700"
                  tabIndex={-1}
                >
                  <FaPlus /> Add (Insert)
                </button>
              )}
            </div>

            {/* Expanded Add Form for Bounce Received */}
            {isAddingNew && activeTab === 'bounceReceived' && (
              <div className="bg-purple-50 border-b-2 border-purple-400 p-4">
                <div className="flex items-center justify-between mb-4">
                  <div className="flex items-center gap-2">
                    <FaPlus className="text-purple-600" />
                    <span className="text-sm font-bold text-purple-800">Adding Bounce Received</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      onClick={handleAddBounceReceived}
                      className="flex items-center gap-1 px-3 py-1.5 bg-purple-600 text-white rounded hover:bg-purple-700 text-xs font-bold"
                      title="Save (Enter)"
                    >
                      <FaCheck /> Save
                    </button>
                    <button
                      onClick={cancelAddingNewEntry}
                      className="flex items-center gap-1 px-3 py-1.5 bg-gray-400 text-white rounded hover:bg-gray-500 text-xs font-bold"
                      title="Cancel (Esc)"
                    >
                      <FaTimes /> Cancel
                    </button>
                  </div>
                </div>

                {/* Search Type Toggle */}
                <div className="mb-4">
                  <label className="block text-xs font-bold text-gray-700 mb-2">Search Type</label>
                  <div className="flex gap-4">
                    <label className="flex items-center gap-2 cursor-pointer">
                      <input
                        type="radio"
                        name="bounceReceivedSearchType"
                        checked={!useCounterSaleBillSearch}
                        onChange={() => {
                          setUseCounterSaleBillSearch(false);
                          setSelectedCounterSaleBill(null);
                          setCounterSaleBillSearch('');
                        }}
                        className="text-purple-600"
                      />
                      <span className="text-sm">Retailer/Wholesaler</span>
                    </label>
                    <label className="flex items-center gap-2 cursor-pointer">
                      <input
                        type="radio"
                        name="bounceReceivedSearchType"
                        checked={useCounterSaleBillSearch}
                        onChange={() => {
                          setUseCounterSaleBillSearch(true);
                          setShopSearchTerm('');
                        }}
                        className="text-orange-600"
                      />
                      <span className="text-sm text-orange-700 font-medium">Counter Sale Bill</span>
                    </label>
                  </div>
                </div>

                {/* Shop Selection - Regular */}
                {!useCounterSaleBillSearch && (
                <div className="mb-4">
                  <label className="block text-xs font-bold text-gray-700 mb-1">Shop Name *</label>
                  <div className="relative">
                    <input
                      ref={firstInputRef}
                      type="text"
                      value={shopSearchTerm || bounceReceivedForm.shopName}
                      onChange={(e) => {
                        const value = e.target.value;
                        setShopSearchTerm(value);
                        setBounceReceivedForm({ ...bounceReceivedForm, shopName: value });
                        setSelectedShopIndex(0);
                      }}
                      onFocus={() => shopSearchTerm && setShowShopDropdown(true)}
                      onKeyDown={(e) => handleShopSearchKeyDown(e, 'bounceReceived')}
                      className="w-full md:w-1/2 border border-purple-400 rounded px-3 py-2 text-sm focus:ring-2 focus:ring-purple-500"
                      placeholder="Type to search shop..."
                    />
                    {showShopDropdown && filteredShops.length > 0 && (
                      <div className="absolute z-20 w-full md:w-1/2 bg-white border border-gray-400 rounded mt-1 max-h-40 overflow-y-auto shadow-lg">
                        {filteredShops.map((shop, idx) => (
                          <div
                            key={shop._id}
                            onClick={() => handleSelectShop(shop, 'bounceReceived')}
                            className={`px-3 py-2 cursor-pointer text-sm border-b border-gray-200 ${idx === selectedShopIndex ? 'bg-purple-100' : 'hover:bg-gray-100'}`}
                          >
                            <div className="font-medium">{shop.shopName || shop.name}</div>
                            <div className="text-gray-500 text-xs">{shop.phone} • {shop.type}</div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
                )}

                {/* Counter Sale Bill Selection */}
                {useCounterSaleBillSearch && (
                <div className="mb-4">
                  <label className="block text-xs font-bold text-orange-700 mb-1">Counter Sale Bill *</label>
                  <div className="relative">
                    <input
                      ref={firstInputRef}
                      type="text"
                      value={counterSaleBillSearch}
                      onChange={(e) => {
                        setCounterSaleBillSearch(e.target.value);
                        handleCounterSaleBillSearch(e.target.value);
                      }}
                      className="w-full md:w-1/2 border border-orange-400 rounded px-3 py-2 text-sm focus:ring-2 focus:ring-orange-500"
                      placeholder="Search by bill number or customer name..."
                    />
                    {showCounterSaleBillDropdown && counterSaleBills.length > 0 && (
                      <div className="absolute z-20 w-full md:w-1/2 bg-white border border-orange-400 rounded mt-1 max-h-40 overflow-y-auto shadow-lg">
                        {counterSaleBills.map((bill) => (
                          <div
                            key={bill._id}
                            onClick={() => handleSelectCounterSaleBill(bill, 'bounceReceived')}
                            className="px-3 py-2 cursor-pointer text-sm border-b border-gray-200 hover:bg-orange-100"
                          >
                            <div className="font-medium text-orange-800">{bill.orderNumber}</div>
                            <div className="text-gray-500 text-xs">{bill.customerName} • ₹{bill.totalAmount?.toLocaleString()}</div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                  {selectedCounterSaleBill && (
                    <div className="mt-2 p-2 bg-orange-100 rounded border border-orange-300">
                      <div className="text-sm font-medium text-orange-800">{selectedCounterSaleBill.orderNumber}</div>
                      <div className="text-xs text-gray-600">{selectedCounterSaleBill.customerName} • ₹{selectedCounterSaleBill.totalAmount?.toLocaleString()}</div>
                    </div>
                  )}
                </div>
                )}

                <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                  {/* CASH Section */}
                  <div className="bg-green-50 border border-green-300 rounded-lg p-4">
                    <h4 className="text-sm font-bold text-green-800 mb-3 flex items-center gap-2">
                      <FaMoneyBillWave className="text-green-600" /> Cash Details
                    </h4>
                    
                    {/* Cash Denominations */}
                    <div className="mb-3">
                      <label className="block text-xs font-bold text-gray-600 mb-2">Denominations</label>
                      <div className="grid grid-cols-4 gap-2">
                        {[2000, 500, 200, 100].map((denom) => (
                          <div key={denom} className="text-center">
                            <label className="block text-xs text-gray-500 mb-1">₹{denom}</label>
                            <input
                              type="number"
                              min="0"
                              value={bounceReceivedForm.denominations[denom] || ''}
                              onChange={(e) => {
                                const newDenoms = { ...bounceReceivedForm.denominations, [denom]: parseInt(e.target.value) || 0 };
                                const cashTotal = Object.entries(newDenoms).reduce((sum, [d, count]) => sum + (parseInt(d) * count), 0) + (bounceReceivedForm.coins || 0);
                                setBounceReceivedForm({ ...bounceReceivedForm, denominations: newDenoms, cashAmount: cashTotal });
                              }}
                              className="w-full border border-green-300 rounded px-2 py-1.5 text-xs text-center focus:ring-2 focus:ring-green-500"
                              placeholder="0"
                            />
                          </div>
                        ))}
                      </div>
                      <div className="grid grid-cols-4 gap-2 mt-2">
                        {[50, 20, 10].map((denom) => (
                          <div key={denom} className="text-center">
                            <label className="block text-xs text-gray-500 mb-1">₹{denom}</label>
                            <input
                              type="number"
                              min="0"
                              value={bounceReceivedForm.denominations[denom] || ''}
                              onChange={(e) => {
                                const newDenoms = { ...bounceReceivedForm.denominations, [denom]: parseInt(e.target.value) || 0 };
                                const cashTotal = Object.entries(newDenoms).reduce((sum, [d, count]) => sum + (parseInt(d) * count), 0) + (bounceReceivedForm.coins || 0);
                                setBounceReceivedForm({ ...bounceReceivedForm, denominations: newDenoms, cashAmount: cashTotal });
                              }}
                              className="w-full border border-green-300 rounded px-2 py-1.5 text-xs text-center focus:ring-2 focus:ring-green-500"
                              placeholder="0"
                            />
                          </div>
                        ))}
                        <div className="text-center">
                          <label className="block text-xs text-gray-500 mb-1">Coins</label>
                          <input
                            type="number"
                            min="0"
                            value={bounceReceivedForm.coins || ''}
                            onChange={(e) => {
                              const coins = parseInt(e.target.value) || 0;
                              const cashTotal = Object.entries(bounceReceivedForm.denominations).reduce((sum, [d, count]) => sum + (parseInt(d) * count), 0) + coins;
                              setBounceReceivedForm({ ...bounceReceivedForm, coins, cashAmount: cashTotal });
                            }}
                            className="w-full border border-green-300 rounded px-2 py-1.5 text-xs text-center focus:ring-2 focus:ring-green-500"
                            placeholder="0"
                          />
                        </div>
                      </div>
                    </div>

                    {/* Cash Total */}
                    <div className="bg-green-100 rounded p-2 flex justify-between items-center">
                      <span className="text-xs font-bold text-green-800">Cash Total:</span>
                      <span className="text-lg font-bold text-green-700">₹{bounceReceivedForm.cashAmount || 0}</span>
                    </div>
                  </div>

                  {/* CHEQUE Section */}
                  <div className="bg-blue-50 border border-blue-300 rounded-lg p-4">
                    <h4 className="text-sm font-bold text-blue-800 mb-3 flex items-center gap-2">
                      <FaFileInvoiceDollar className="text-blue-600" /> Cheque Details
                    </h4>
                    
                    <div className="space-y-3">
                      <div>
                        <label className="block text-xs font-bold text-gray-600 mb-1">Cheque Amount</label>
                        <input
                          type="number"
                          value={bounceReceivedForm.chequeAmount}
                          onChange={(e) => setBounceReceivedForm({ ...bounceReceivedForm, chequeAmount: e.target.value })}
                          className="w-full border border-blue-300 rounded px-3 py-2 text-sm focus:ring-2 focus:ring-blue-500"
                          placeholder="Enter cheque amount"
                        />
                      </div>
                      
                      <div className="grid grid-cols-2 gap-3">
                        <div>
                          <label className="block text-xs font-bold text-gray-600 mb-1">Cheque Number</label>
                          <input
                            type="text"
                            inputMode="numeric"
                            pattern="[0-9]*"
                            value={bounceReceivedForm.chequeNumber}
                            onChange={(e) => setBounceReceivedForm({ ...bounceReceivedForm, chequeNumber: e.target.value.replace(/\D/g, '').slice(0, 6) })}
                            className="w-full border border-blue-300 rounded px-3 py-2 text-sm focus:ring-2 focus:ring-blue-500"
                            placeholder="6-digit number"
                            maxLength={6}
                          />
                        </div>
                        <div>
                          <label className="block text-xs font-bold text-gray-600 mb-1">Cheque Date</label>
                          <input
                            type="date"
                            value={bounceReceivedForm.chequeDate}
                            onChange={(e) => setBounceReceivedForm({ ...bounceReceivedForm, chequeDate: e.target.value })}
                            className="w-full border border-blue-300 rounded px-3 py-2 text-sm focus:ring-2 focus:ring-blue-500"
                          />
                        </div>
                      </div>
                      
                      <div>
                        <label className="block text-xs font-bold text-gray-600 mb-1">Bank Name</label>
                        <input
                          type="text"
                          value={bounceReceivedForm.bankName}
                          onChange={(e) => setBounceReceivedForm({ ...bounceReceivedForm, bankName: e.target.value })}
                          className="w-full border border-blue-300 rounded px-3 py-2 text-sm focus:ring-2 focus:ring-blue-500"
                          placeholder="Enter bank name"
                        />
                      </div>
                    </div>

                    {/* Cheque Total */}
                    <div className="bg-blue-100 rounded p-2 flex justify-between items-center mt-3">
                      <span className="text-xs font-bold text-blue-800">Cheque Total:</span>
                      <span className="text-lg font-bold text-blue-700">₹{bounceReceivedForm.chequeAmount || 0}</span>
                    </div>
                  </div>
                </div>

                {/* Grand Total */}
                <div className="mt-4 bg-purple-100 border border-purple-400 rounded-lg p-3 flex justify-between items-center">
                  <span className="text-sm font-bold text-purple-800">Grand Total (Cash + Cheque):</span>
                  <span className="text-xl font-bold text-purple-700">₹{(parseFloat(bounceReceivedForm.cashAmount) || 0) + (parseFloat(bounceReceivedForm.chequeAmount) || 0)}</span>
                </div>

                {/* Remarks */}
                <div className="mt-3">
                  <label className="block text-xs font-bold text-gray-600 mb-1">Remarks (Optional)</label>
                  <input
                    type="text"
                    value={bounceReceivedForm.remarks}
                    onChange={(e) => setBounceReceivedForm({ ...bounceReceivedForm, remarks: e.target.value })}
                    onKeyDown={(e) => handleInlineFormKeyDown(e, handleAddBounceReceived)}
                    className="w-full border border-gray-300 rounded px-3 py-2 text-sm focus:ring-2 focus:ring-purple-500"
                    placeholder="Any additional notes..."
                  />
                </div>
              </div>
            )}

            {bounceReceivedAllocations.length === 0 && !isAddingNew ? (
              <div className="text-center py-8">
                <FaBan className="text-3xl mx-auto mb-2 text-gray-300" />
                <p className="text-sm text-gray-500">No bounce received allocations</p>
                <p className="text-xs text-blue-600 mt-1">Press <kbd className="px-1.5 py-0.5 bg-gray-100 rounded">+</kbd> to add</p>
              </div>
            ) : bounceReceivedAllocations.length > 0 && (
              <div className="overflow-x-auto">
                <div className="grid grid-cols-12 gap-1 px-2 py-2 bg-gray-100 border-b border-gray-400 font-bold text-xs text-gray-700">
                  <div className="col-span-2">SHOP</div>
                  <div className="col-span-2">CASH</div>
                  <div className="col-span-2">CHEQUE</div>
                  <div className="col-span-2">CHEQUE NO</div>
                  <div className="col-span-2">BANK/DATE</div>
                  <div className="col-span-1">TOTAL</div>
                  <div className="col-span-1">ACTION</div>
                </div>
                {bounceReceivedAllocations.map((item) => (
                  <div key={item.id} className="grid grid-cols-12 gap-1 px-2 py-1.5 border-b border-gray-300 hover:bg-blue-50">
                    <div className="col-span-2 text-xs">
                      <div className="font-medium text-gray-900 truncate">{item.shopName}</div>
                      <div className="text-gray-500">{item.shopType || 'N/A'}</div>
                    </div>
                    <div className="col-span-2 text-xs">
                      <div className="font-bold text-green-700">{item.cashAmount > 0 ? formatCurrency(item.cashAmount) : '-'}</div>
                      {item.denominations && Object.values(item.denominations).some(v => v > 0) && (
                        <div className="text-gray-400 text-[10px]">w/ denom</div>
                      )}
                    </div>
                    <div className="col-span-2 text-xs font-bold text-blue-700">
                      {item.chequeAmount > 0 ? formatCurrency(item.chequeAmount) : '-'}
                    </div>
                    <div className="col-span-2 text-xs font-mono text-gray-900">
                      {item.chequeNumber || '-'}
                    </div>
                    <div className="col-span-2 text-xs text-gray-600">
                      <div>{item.bankName || '-'}</div>
                      <div className="text-gray-400">{item.chequeDate ? new Date(item.chequeDate).toLocaleDateString('en-IN', { day: '2-digit', month: 'short' }) : ''}</div>
                    </div>
                    <div className="col-span-1 text-xs font-bold text-gray-900">
                      {formatCurrency(item.totalAmount || 0)}
                    </div>
                    <div className="col-span-1">
                      {!isAlreadySegregated && (
                        <button
                          onClick={() => handleDeleteBounceReceived(item.id)}
                          className="text-red-600 hover:text-red-800"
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
            <div className="flex justify-between items-center p-2 border-b border-gray-300">
              <div>
                <div className="text-sm font-bold text-gray-900">Bill Cancelled (Counter Sales)</div>
                <div className="text-xs text-gray-500">
                  Total Cancelled: {formatCurrency(getTotalBillCancelled())} / Available: {formatCurrency(collection?.counterSalesCollection?.totalBillCancelAmount || 0)}
                  <span className="ml-2 text-blue-600">Press <kbd className="px-1 bg-gray-100 rounded font-mono">+</kbd> to add</span>
                </div>
              </div>
              {!isAlreadySegregated && (collection?.counterSalesCollection?.totalBillCancelAmount || 0) > 0 && getRemainingBillCancelled() > 0 && !isAddingNew && (
                <button
                  onClick={startAddingNewEntry}
                  className="flex items-center gap-1 px-2 py-1 text-xs font-bold rounded bg-red-600 text-white hover:bg-red-700"
                  tabIndex={-1}
                >
                  <FaPlus /> Add (Insert)
                </button>
              )}
            </div>

            {/* Inline Add Form for Bill Cancelled */}
            {isAddingNew && activeTab === 'billCancelled' && (
              <div className="bg-red-50 border-b-2 border-red-400 p-4">
                <div className="flex items-center justify-between mb-4">
                  <div className="flex items-center gap-2">
                    <FaPlus className="text-red-600" />
                    <span className="text-sm font-bold text-red-800">Allocate Bill Cancellation</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      onClick={handleAddBillCancelled}
                      className="flex items-center gap-1 px-3 py-1.5 bg-red-600 text-white rounded hover:bg-red-700 text-xs font-bold"
                      title="Save (Enter)"
                    >
                      <FaCheck /> Save
                    </button>
                    <button
                      onClick={cancelAddingNewEntry}
                      className="flex items-center gap-1 px-3 py-1.5 bg-gray-400 text-white rounded hover:bg-gray-500 text-xs font-bold"
                      title="Cancel (Esc)"
                    >
                      <FaTimes /> Cancel
                    </button>
                  </div>
                </div>

                {/* Counter Sales Bill Search */}
                <div className="mb-4">
                  <label className="block text-xs font-bold text-gray-700 mb-1">Search Counter Sales Bill *</label>
                  <div className="relative">
                    <input
                      ref={firstInputRef}
                      type="text"
                      value={counterSaleBillSearch}
                      onChange={(e) => {
                        setCounterSaleBillSearch(e.target.value);
                        handleCounterSaleBillSearch(e.target.value);
                      }}
                      onFocus={() => counterSaleBillSearch && setShowCounterSaleBillDropdown(true)}
                      className="w-full md:w-1/2 border border-red-400 rounded px-3 py-2 text-sm focus:ring-2 focus:ring-red-500"
                      placeholder="Search by Bill Number or Customer Name..."
                    />
                    {showCounterSaleBillDropdown && counterSaleBills.length > 0 && (
                      <div className="absolute z-20 w-full md:w-1/2 bg-white border border-gray-400 rounded mt-1 max-h-48 overflow-y-auto shadow-lg">
                        {counterSaleBills.map((bill) => (
                          <div
                            key={bill._id}
                            onClick={() => handleSelectCounterSaleBill(bill, 'billCancelled')}
                            className="px-3 py-2 cursor-pointer text-sm border-b border-gray-200 hover:bg-red-100"
                          >
                            <div className="flex justify-between items-center">
                              <span className="font-medium">{bill.orderNumber}</span>
                              <span className="text-xs text-green-600 font-bold">{formatCurrency(bill.totalAmount)}</span>
                            </div>
                            <div className="text-gray-500 text-xs">{bill.customerName} • {bill.customerPhone}</div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </div>

                {/* Selected Bill Info */}
                {selectedCounterSaleBill && (
                  <div className="mb-4 bg-white border border-red-300 rounded p-3">
                    <div className="flex justify-between items-start">
                      <div>
                        <div className="text-sm font-bold text-gray-900">{selectedCounterSaleBill.orderNumber}</div>
                        <div className="text-xs text-gray-600">{selectedCounterSaleBill.customerName} • {selectedCounterSaleBill.customerPhone}</div>
                      </div>
                      <div className="text-right">
                        <div className="text-xs text-gray-500">Bill Amount</div>
                        <div className="text-sm font-bold text-green-600">{formatCurrency(selectedCounterSaleBill.totalAmount)}</div>
                      </div>
                    </div>
                  </div>
                )}

                {/* Cancelled Amount Input */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-bold text-gray-600 mb-1">Cancelled Amount *</label>
                    <input
                      type="number"
                      value={billCancelledForm.cancelledAmount}
                      onChange={(e) => setBillCancelledForm({ ...billCancelledForm, cancelledAmount: e.target.value })}
                      onKeyDown={(e) => handleInlineFormKeyDown(e, handleAddBillCancelled)}
                      className="w-full border border-red-400 rounded px-3 py-2 text-sm focus:ring-2 focus:ring-red-500"
                      placeholder="Enter cancelled amount"
                      min="0"
                    />
                    <div className="text-xs text-gray-500 mt-1">
                      Only enter the amount to be cancelled (partial cancellation allowed)
                    </div>
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-gray-600 mb-1">Remarks</label>
                    <input
                      type="text"
                      value={billCancelledForm.remarks}
                      onChange={(e) => setBillCancelledForm({ ...billCancelledForm, remarks: e.target.value })}
                      onKeyDown={(e) => handleInlineFormKeyDown(e, handleAddBillCancelled)}
                      className="w-full border border-red-400 rounded px-3 py-2 text-sm focus:ring-2 focus:ring-red-500"
                      placeholder="Optional remarks"
                    />
                  </div>
                </div>
              </div>
            )}

            {/* Bill Cancelled List */}
            {billCancelledAllocations.length === 0 && !isAddingNew ? (
              <div className="p-4 text-center text-gray-500 text-sm">
                No bill cancellations allocated yet. Press <kbd className="px-1 bg-gray-200 rounded font-mono">+</kbd> to add.
              </div>
            ) : (
              <div className="divide-y divide-gray-200">
                {/* Header */}
                <div className="grid grid-cols-12 gap-2 p-2 bg-gray-100 text-xs font-bold text-gray-600 sticky top-0">
                  <div className="col-span-2">Bill Number</div>
                  <div className="col-span-3">Customer</div>
                  <div className="col-span-2">Bill Amount</div>
                  <div className="col-span-2">Cancelled Amt</div>
                  <div className="col-span-2">Remarks</div>
                  <div className="col-span-1">Actions</div>
                </div>
                {/* Rows */}
                {billCancelledAllocations.map((item, index) => (
                  <div key={item.id || index} className="grid grid-cols-12 gap-2 p-2 hover:bg-red-50 items-center">
                    <div className="col-span-2 text-xs font-mono text-gray-900">{item.orderNumber || '-'}</div>
                    <div className="col-span-3 text-xs">
                      <div className="font-medium text-gray-900">{item.customerName || '-'}</div>
                      <div className="text-gray-500">{item.customerPhone || ''}</div>
                    </div>
                    <div className="col-span-2 text-xs font-bold text-gray-700">
                      {formatCurrency(item.originalAmount || 0)}
                    </div>
                    <div className="col-span-2 text-xs font-bold text-red-600">
                      {formatCurrency(item.cancelledAmount || 0)}
                    </div>
                    <div className="col-span-2 text-xs text-gray-600 truncate" title={item.remarks || ''}>
                      {item.remarks || '-'}
                    </div>
                    <div className="col-span-1">
                      {!isAlreadySegregated && (
                        <button
                          onClick={() => handleDeleteBillCancelled(item.id)}
                          className="text-red-600 hover:text-red-800"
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
            <div className="text-sm font-bold text-gray-900 mb-2">Daily Expense</div>
            {expenseCreated && expenseData ? (
              <div className="bg-green-50 border border-green-300 rounded p-3">
                <div className="flex items-center gap-2 mb-2">
                  <FaCheckCircle className="text-green-600" />
                  <span className="text-xs font-bold text-green-800">Expense Created</span>
                </div>
                <div className="grid grid-cols-2 gap-2 text-xs">
                  <div>
                    <div className="text-gray-500">Amount</div>
                    <div className="font-bold text-green-700">{formatCurrency(expenseData.amount)}</div>
                  </div>
                  <div>
                    <div className="text-gray-500">Category</div>
                    <div className="font-bold text-gray-900">{expenseData.category}</div>
                  </div>
                </div>
              </div>
            ) : (
              <div className="bg-yellow-50 border border-yellow-300 rounded p-3">
                <div className="flex items-center gap-2 mb-2">
                  <FaMoneyBill className="text-yellow-600" />
                  <span className="text-xs font-bold text-yellow-800">Pending Expense</span>
                </div>
                <div className="text-xs">
                  <div className="font-bold text-gray-900 mb-1">{formatCurrency(collection?.commonCollection?.dailyExpenseAmount || 0)}</div>
                  <div className="text-gray-600">Will be created when saving bifurcation</div>
                </div>
              </div>
            )}
          </div>
        )}

        {/* RGB Tab */}
        {activeTab === 'rgb' && (
          <div className="p-3">
            <div className="text-sm font-bold text-gray-900 mb-2">RGB - Bottle Reconciliation</div>
            
            {/* Calculate RGB values with fallback from items if stored value is 0 */}
            {(() => {
              // Get stored values
              let sellQty = collection?.rgbCalculation?.sellQty || 0;
              let rgbLoaded = collection?.rgbCalculation?.totalRGBLoaded || 0;
              const actualReturn = collection?.rgbCalculation?.actualReturn || 0;
              
              // FALLBACK: If sellQty is 0 but we have pickListItems, calculate from RGB items
              if (sellQty === 0 && collection?.driverLoadId?.pickListItems?.length > 0) {
                const rgbItems = collection.driverLoadId.pickListItems.filter(item => {
                  const cat1 = (item.category1 || '').toUpperCase();
                  const cat2 = (item.category2 || '').toUpperCase();
                  return cat1.includes('RGB') || cat2.includes('RGB');
                });
                sellQty = rgbItems.reduce((sum, item) => sum + (item.sellQty || 0), 0);
                rgbLoaded = rgbItems.reduce((sum, item) => sum + (item.loQty || 0), 0);
                console.log('RGB Fallback calculation:', { sellQty, rgbLoaded, itemCount: rgbItems.length });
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
              
              // Recalculate day-wise short/more using corrected values
              const dayWiseShort = sellQty - actualReturn;
              const cumulativeShort = collection?.rgbCalculation?.cumulativeShort || dayWiseShort;
              
              return (
            <>
            {/* Show RGB Calculation from collection if available (after admin settles) */}
            {collection?.rgbCalculation && isAlreadySegregated ? (
              <div className="space-y-3">
                {/* RGB Summary Card */}
                <div className="bg-green-50 border border-green-300 rounded p-3">
                  <div className="flex items-center gap-2 mb-3">
                    <FaCheckCircle className="text-green-600" />
                    <span className="text-xs font-bold text-green-800">RGB Calculation Complete</span>
                    {sellQty !== (collection?.rgbCalculation?.sellQty || 0) && (
                      <span className="text-xs text-orange-600 ml-2">(Recalculated from items)</span>
                    )}
                  </div>
                  
                  {/* Main Metrics Grid */}
                  <div className="grid grid-cols-4 gap-2 text-xs mb-3">
                    <div className="text-center bg-white rounded p-2 border border-green-200">
                      <div className="text-gray-500">RGB Load</div>
                      <div className="font-bold text-blue-700 text-lg">{rgbLoaded}</div>
                    </div>
                    <div className="text-center bg-white rounded p-2 border border-green-200">
                      <div className="text-gray-500">Sell Qty</div>
                      <div className="font-bold text-purple-700 text-lg">{sellQty}</div>
                    </div>
                    <div className="text-center bg-white rounded p-2 border border-green-200">
                      <div className="text-gray-500">Actual Return</div>
                      <div className="font-bold text-orange-700 text-lg">{actualReturn}</div>
                    </div>
                    <div className="text-center bg-white rounded p-2 border border-green-200">
                      <div className="text-gray-500">Empty Field</div>
                      <div className="font-bold text-yellow-700 text-lg">{collection.rgbCalculation.emptyField || 0}</div>
                    </div>
                  </div>
                  
                  {/* Day-Wise and Cumulative */}
                  <div className="grid grid-cols-2 gap-3">
                    <div className={`text-center rounded p-3 border ${dayWiseShort > 0 ? 'bg-red-50 border-red-300' : 'bg-blue-50 border-blue-300'}`}>
                      <div className="text-gray-600 text-xs font-medium">Day-Wise Short/More</div>
                      <div className={`font-bold text-xl ${dayWiseShort > 0 ? 'text-red-700' : 'text-blue-700'}`}>
                        {dayWiseShort > 0 ? '+' : ''}{dayWiseShort}
                      </div>
                      <div className="text-xs text-gray-500 mt-1">
                        {dayWiseShort > 0 ? 'Short (Missing)' : dayWiseShort < 0 ? 'More (Excess)' : 'Balanced'}
                      </div>
                    </div>
                    <div className={`text-center rounded p-3 border ${cumulativeShort > 0 ? 'bg-red-50 border-red-300' : 'bg-green-50 border-green-300'}`}>
                      <div className="text-gray-600 text-xs font-medium">Cumulative Short/More</div>
                      <div className={`font-bold text-xl ${cumulativeShort > 0 ? 'text-red-700' : 'text-green-700'}`}>
                        {cumulativeShort > 0 ? '+' : ''}{cumulativeShort}
                      </div>
                      <div className="text-xs text-gray-500 mt-1">
                        {cumulativeShort > 0 ? 'Total Pending Recovery' : cumulativeShort < 0 ? 'Excess with Driver' : 'All Clear'}
                      </div>
                    </div>
                  </div>
                  
                  {/* Formula Display - NEW FORMULA */}
                  <div className="mt-3 pt-2 border-t border-green-200">
                    <div className="text-xs text-gray-600 font-medium">Calculation Formula (New):</div>
                    <div className="text-xs text-gray-500 mt-1">
                      Day Short/More = Sell Qty - Actual Return = {sellQty} - {actualReturn} = {dayWiseShort}
                    </div>
                    <div className="text-xs text-gray-400 italic">
                      Positive = Short (driver owes), Negative = More (excess returned)
                    </div>
                  </div>
                </div>
              </div>
            ) : rgbData.calculated ? (
              <div className="bg-green-50 border border-green-300 rounded p-3">
                <div className="flex items-center gap-2 mb-3">
                  <FaCheckCircle className="text-green-600" />
                  <span className="text-xs font-bold text-green-800">Bottles Calculated</span>
                </div>
                <div className="grid grid-cols-3 gap-2 text-xs">
                  <div className="text-center">
                    <div className="text-gray-500">Received</div>
                    <div className="font-bold text-blue-700 text-sm">{rgbData.emptyBottlesReceived}</div>
                  </div>
                  <div className="text-center">
                    <div className="text-gray-500">Returned</div>
                    <div className="font-bold text-yellow-700 text-sm">{rgbData.emptyBottlesReturned}</div>
                  </div>
                  <div className="text-center">
                    <div className="text-gray-500">Net</div>
                    <div className={`font-bold text-sm ${rgbData.netBottles >= 0 ? 'text-green-700' : 'text-red-700'}`}>
                      {rgbData.netBottles >= 0 ? '+' : ''}{rgbData.netBottles}
                    </div>
                  </div>
                </div>
              </div>
            ) : (
              <div className="bg-gray-50 border border-gray-300 rounded p-3">
                <div className="flex items-center gap-2 mb-3">
                  <FaWineBottle className="text-gray-500" />
                  <span className="text-xs font-bold text-gray-800">Pending Calculation</span>
                </div>
                <div className="text-xs text-gray-600">
                  Bottle reconciliation will be calculated when saving bifurcation
                </div>
              </div>
            )}
            </>
              );
            })()}
          </div>
        )}
      </div>

      {/* Add Cheque Modal - Compact */}
      {showAddChequeModal && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-3">
          <div className="bg-white rounded border border-gray-400 max-w-md w-full">
            <div className="bg-gray-800 text-white px-3 py-2 flex items-center justify-between">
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
                <label className="block text-xs font-bold text-gray-700 mb-1">Shop</label>
                <div className="relative" ref={shopDropdownRef}>
                  <FaSearch className="absolute left-2 top-2 text-gray-400 text-xs" />
                  <input
                    type="text"
                    value={shopSearchTerm || chequeForm.shopName}
                    onChange={(e) => {
                      const value = e.target.value;
                      setShopSearchTerm(value);
                      setChequeForm({ ...chequeForm, shopName: value });
                    }}
                    onFocus={() => shopSearchTerm && setShowShopDropdown(true)}
                    className="w-full border border-gray-400 rounded pl-8 pr-2 py-1.5 text-xs"
                    placeholder="Search or type customer name..."
                  />
                  {showShopDropdown && filteredShops.length > 0 && (
                    <div className="absolute z-10 w-full bg-white border border-gray-400 rounded mt-1 max-h-40 overflow-y-auto">
                      {filteredShops.map(shop => (
                        <div
                          key={shop._id}
                          onClick={() => handleSelectShop(shop, 'cheque')}
                          className="px-2 py-1.5 hover:bg-gray-100 cursor-pointer text-xs border-b border-gray-200"
                        >
                          <div className="font-medium">{shop.shopName || shop.name}</div>
                          <div className="text-gray-500">{shop.phone} • {shop.type}</div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
                <p className="text-xs text-gray-500 mt-0.5">If customer not found, it will be auto-created on save</p>
              </div>

              {/* Bill Type Selection */}
              <div>
                <label className="block text-xs font-bold text-gray-700 mb-1">Bill Type</label>
                <select
                  value={chequeForm.billType}
                  onChange={(e) => setChequeForm({ ...chequeForm, billType: e.target.value })}
                  className="w-full border border-gray-400 rounded px-2 py-1.5 text-xs"
                >
                  <option value="Picklist">Picklist</option>
                  <option value="Manual">Manual Products</option>
                  <option value="Counter">Counter Sales</option>
                </select>
              </div>

              {/* Cheque Details */}
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-xs font-bold text-gray-700 mb-1">Cheque # (6 digits)</label>
                  <input
                    type="text"
                    inputMode="numeric"
                    pattern="[0-9]*"
                    value={chequeForm.chequeNumber}
                    onChange={(e) => setChequeForm({ ...chequeForm, chequeNumber: e.target.value.replace(/\D/g, '').slice(0, 6) })}
                    className="w-full border border-gray-400 rounded px-2 py-1.5 text-xs"
                    placeholder="123456"
                    maxLength={6}
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-gray-700 mb-1">Amount</label>
                  <input
                    type="number"
                    value={chequeForm.amount}
                    onChange={(e) => setChequeForm({ ...chequeForm, amount: e.target.value })}
                    className="w-full border border-gray-400 rounded px-2 py-1.5 text-xs"
                    placeholder="0.00"
                  />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-xs font-bold text-gray-700 mb-1">Bank</label>
                  <input
                    type="text"
                    value={chequeForm.bankName}
                    onChange={(e) => setChequeForm({ ...chequeForm, bankName: e.target.value })}
                    className="w-full border border-gray-400 rounded px-2 py-1.5 text-xs"
                    placeholder="Bank name"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-gray-700 mb-1">Cheque Date</label>
                  <input
                    type="date"
                    value={chequeForm.chequeDate}
                    onChange={(e) => setChequeForm({ ...chequeForm, chequeDate: e.target.value })}
                    className="w-full border border-gray-400 rounded px-2 py-1.5 text-xs"
                  />
                </div>
              </div>

              {/* Remarks */}
              <div>
                <label className="block text-xs font-bold text-gray-700 mb-1">Remarks</label>
                <input
                  type="text"
                  value={chequeForm.remarks}
                  onChange={(e) => setChequeForm({ ...chequeForm, remarks: e.target.value })}
                  className="w-full border border-gray-400 rounded px-2 py-1.5 text-xs"
                  placeholder="Optional notes..."
                />
              </div>

              {/* Info Message */}
              <div className="bg-blue-50 border border-blue-200 rounded p-2">
                <p className="text-xs text-blue-800">
                  <span className="font-bold">Note:</span> Cheque will be stored in Cheque Management and Credit Ledger will be auto-updated for the selected party on save.
                </p>
              </div>

              {/* Action Buttons */}
              <div className="flex gap-2 pt-2">
                <button
                  onClick={() => {
                    setShowAddChequeModal(false);
                  }}
                  className="flex-1 px-3 py-1.5 border border-gray-400 rounded text-xs font-bold text-gray-700 hover:bg-gray-50"
                >
                  Cancel
                </button>
                <button
                  onClick={handleAddCheque}
                  className="flex-1 px-3 py-1.5 bg-blue-600 text-white rounded text-xs font-bold hover:bg-blue-700"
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
          <div className="bg-white rounded border border-gray-400 max-w-lg w-full max-h-[90vh] overflow-y-auto">
            <div className="bg-gray-800 text-white px-3 py-2 flex items-center justify-between sticky top-0 z-10">
              <h3 className="text-sm font-bold">Add Credit</h3>
              <button onClick={() => setShowAddCreditModal(false)} className="text-white/80 hover:text-white">
                <FaTimes className="text-xs" />
              </button>
            </div>
            <div className="p-3 space-y-2">
              {/* Date (Auto Today) */}
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-xs font-bold text-gray-700 mb-1">Date</label>
                  <input
                    type="date"
                    value={creditForm.creditDate || new Date().toISOString().split('T')[0]}
                    onChange={(e) => setCreditForm({ ...creditForm, creditDate: e.target.value })}
                    className="w-full border border-gray-400 rounded px-2 py-1.5 text-xs bg-gray-100"
                    readOnly
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-gray-700 mb-1">Invoice Number</label>
                  <input
                    type="text"
                    value={creditForm.invoiceNumber}
                    onChange={(e) => setCreditForm({ ...creditForm, invoiceNumber: e.target.value })}
                    className="w-full border border-gray-400 rounded px-2 py-1.5 text-xs"
                    placeholder="Enter invoice #"
                  />
                </div>
              </div>

              {/* Outlet Name */}
              <div>
                <label className="block text-xs font-bold text-gray-700 mb-1">Outlet Name</label>
                <div className="relative" ref={shopDropdownRef}>
                  <FaSearch className="absolute left-2 top-2 text-gray-400 text-xs" />
                  <input
                    type="text"
                    value={shopSearchTerm || creditForm.shopName}
                    onChange={(e) => {
                      const value = e.target.value;
                      setShopSearchTerm(value);
                      setCreditForm({ ...creditForm, shopName: value });
                    }}
                    onFocus={() => shopSearchTerm && setShowShopDropdown(true)}
                    className="w-full border border-gray-400 rounded pl-8 pr-2 py-1.5 text-xs"
                    placeholder="Search or type outlet name..."
                  />
                  {showShopDropdown && filteredShops.length > 0 && (
                    <div className="absolute z-10 w-full bg-white border border-gray-400 rounded mt-1 max-h-40 overflow-y-auto">
                      {filteredShops.map(shop => (
                        <div
                          key={shop._id}
                          onClick={() => handleSelectShop(shop, 'credit')}
                          className="px-2 py-1.5 hover:bg-gray-100 cursor-pointer text-xs border-b border-gray-200"
                        >
                          <div className="font-medium">{shop.shopName || shop.name}</div>
                          <div className="text-gray-500">{shop.phone} • {shop.type}</div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
                <p className="text-xs text-gray-500 mt-0.5">If outlet not found, it will be auto-created on save</p>
              </div>

              {/* Bill Type */}
              <div>
                <label className="block text-xs font-bold text-gray-700 mb-1">Bill Type</label>
                <select
                  value={creditForm.billType}
                  onChange={(e) => setCreditForm({ ...creditForm, billType: e.target.value })}
                  className="w-full border border-gray-400 rounded px-2 py-1.5 text-xs"
                >
                  <option value="Picklist">Picklist</option>
                  <option value="Manual">Manual Products</option>
                  <option value="Counter">Counter Sales</option>
                </select>
              </div>

              {/* Amount Fields */}
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-xs font-bold text-gray-700 mb-1">Credit Amount</label>
                  <input
                    type="number"
                    value={creditForm.creditAmount}
                    onChange={(e) => setCreditForm({ ...creditForm, creditAmount: e.target.value })}
                    className="w-full border border-gray-400 rounded px-2 py-1.5 text-xs"
                    placeholder="0.00"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-gray-700 mb-1">Received Amount</label>
                  <input
                    type="number"
                    value={creditForm.receivedAmount}
                    onChange={(e) => setCreditForm({ ...creditForm, receivedAmount: e.target.value })}
                    className="w-full border border-gray-400 rounded px-2 py-1.5 text-xs"
                    placeholder="0.00"
                  />
                </div>
              </div>

              {/* Driver and MGR */}
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-xs font-bold text-gray-700 mb-1">Driver (Salesman)</label>
                  <input
                    type="text"
                    value={creditForm.driverName || collection?.driverLoadId?.salesMan || collection?.driverLoadId?.pickListId?.salesMan || collection?.picklistCollection?.salesMan || collection?.driverId?.name || ''}
                    onChange={(e) => setCreditForm({ ...creditForm, driverName: e.target.value })}
                    className="w-full border border-gray-400 rounded px-2 py-1.5 text-xs bg-gray-50"
                    placeholder="Driver/Salesman name"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-gray-700 mb-1">MGR (Route)</label>
                  <input
                    type="text"
                    value={creditForm.mgr || collection?.driverLoadId?.route || collection?.driverLoadId?.pickListId?.route || collection?.picklistCollection?.route || collection?.dispatchId?.routeName || ''}
                    onChange={(e) => setCreditForm({ ...creditForm, mgr: e.target.value })}
                    className="w-full border border-gray-400 rounded px-2 py-1.5 text-xs bg-gray-50"
                    placeholder="MGR/Route"
                  />
                </div>
              </div>

              {/* Remarks */}
              <div>
                <label className="block text-xs font-bold text-gray-700 mb-1">Remarks</label>
                <input
                  type="text"
                  value={creditForm.remarks}
                  onChange={(e) => setCreditForm({ ...creditForm, remarks: e.target.value })}
                  className="w-full border border-gray-400 rounded px-2 py-1.5 text-xs"
                  placeholder="Optional notes..."
                />
              </div>

              <div className="flex gap-2 pt-2">
                <button
                  onClick={() => setShowAddCreditModal(false)}
                  className="flex-1 px-3 py-1.5 border border-gray-400 rounded text-xs font-bold text-gray-700 hover:bg-gray-50"
                >
                  Cancel
                </button>
                <button
                  onClick={handleAddCredit}
                  className="flex-1 px-3 py-1.5 bg-orange-600 text-white rounded text-xs font-bold hover:bg-orange-700"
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
          <div className="bg-white rounded border border-gray-400 max-w-lg w-full max-h-[90vh] overflow-y-auto">
            <div className="bg-teal-700 text-white px-3 py-2 flex items-center justify-between sticky top-0 z-10">
              <h3 className="text-sm font-bold">Add Credit Received</h3>
              <button onClick={() => setShowAddCreditReceivedModal(false)} className="text-white/80 hover:text-white">
                <FaTimes className="text-xs" />
              </button>
            </div>
            <div className="p-3 space-y-2">
              {/* Shop Selection */}
              <div>
                <label className="block text-xs font-bold text-gray-700 mb-1">Shop</label>
                <div className="relative" ref={shopDropdownRef}>
                  <FaSearch className="absolute left-2 top-2 text-gray-400 text-xs" />
                  <input
                    type="text"
                    value={shopSearchTerm || creditReceivedForm.shopName}
                    onChange={(e) => {
                      const value = e.target.value;
                      setShopSearchTerm(value);
                      setCreditReceivedForm({ ...creditReceivedForm, shopName: value });
                    }}
                    onFocus={() => shopSearchTerm && setShowShopDropdown(true)}
                    className="w-full border border-gray-400 rounded pl-8 pr-2 py-1.5 text-xs"
                    placeholder="Search shop..."
                  />
                  {showShopDropdown && filteredShops.length > 0 && (
                    <div className="absolute z-10 w-full bg-white border border-gray-400 rounded mt-1 max-h-40 overflow-y-auto">
                      {filteredShops.map(shop => (
                        <div
                          key={shop._id}
                          onClick={() => handleSelectShop(shop, 'creditReceived')}
                          className="px-2 py-1.5 hover:bg-gray-100 cursor-pointer text-xs border-b border-gray-200"
                        >
                          <div className="font-medium">{shop.shopName || shop.name}</div>
                          <div className="text-gray-500">{shop.phone} • {shop.type}</div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>

              {/* Amount Fields */}
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-xs font-bold text-gray-700 mb-1">Cash Amount</label>
                  <input
                    type="number"
                    value={creditReceivedForm.cashAmount}
                    onChange={(e) => setCreditReceivedForm({ ...creditReceivedForm, cashAmount: e.target.value })}
                    className="w-full border border-gray-400 rounded px-2 py-1.5 text-xs"
                    placeholder="0.00"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-gray-700 mb-1">Cheque Amount</label>
                  <input
                    type="number"
                    value={creditReceivedForm.chequeAmount}
                    onChange={(e) => setCreditReceivedForm({ ...creditReceivedForm, chequeAmount: e.target.value })}
                    className="w-full border border-gray-400 rounded px-2 py-1.5 text-xs"
                    placeholder="0.00"
                  />
                </div>
              </div>

              {/* Cheque Details (if cheque amount > 0) */}
              {parseFloat(creditReceivedForm.chequeAmount) > 0 && (
                <div className="border border-teal-200 rounded p-2 bg-teal-50/50">
                  <div className="grid grid-cols-3 gap-2">
                    <div>
                      <label className="block text-xs font-bold text-gray-700 mb-1">Cheque #</label>
                      <input
                        type="text"
                        inputMode="numeric"
                        pattern="[0-9]*"
                        value={creditReceivedForm.chequeNumber}
                        onChange={(e) => setCreditReceivedForm({ ...creditReceivedForm, chequeNumber: e.target.value.replace(/\D/g, '').slice(0, 6) })}
                        className="w-full border border-gray-400 rounded px-2 py-1.5 text-xs"
                        placeholder="123456"
                        maxLength={6}
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-bold text-gray-700 mb-1">Bank</label>
                      <input
                        type="text"
                        value={creditReceivedForm.bankName}
                        onChange={(e) => setCreditReceivedForm({ ...creditReceivedForm, bankName: e.target.value })}
                        className="w-full border border-gray-400 rounded px-2 py-1.5 text-xs"
                        placeholder="Bank name"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-bold text-gray-700 mb-1">Date</label>
                      <input
                        type="date"
                        value={creditReceivedForm.chequeDate}
                        onChange={(e) => setCreditReceivedForm({ ...creditReceivedForm, chequeDate: e.target.value })}
                        className="w-full border border-gray-400 rounded px-2 py-1.5 text-xs"
                      />
                    </div>
                  </div>
                </div>
              )}

              {/* Cash Denomination (if cash amount > 0) */}
              {parseFloat(creditReceivedForm.cashAmount) > 0 && (
                <div className="border border-green-200 rounded p-2 bg-green-50/50">
                  <h4 className="text-xs font-bold text-green-800 mb-2">Cash Denomination</h4>
                  <div className="grid grid-cols-4 gap-2">
                    {[2000, 500, 200, 100, 50, 20, 10].map(noteValue => (
                      <div key={noteValue} className="flex items-center gap-1">
                        <span className="text-xs font-medium text-gray-700">₹{noteValue}</span>
                        <input
                          type="number"
                          min="0"
                          value={creditReceivedForm.denominations[noteValue] || 0}
                          onChange={(e) => setCreditReceivedForm({
                            ...creditReceivedForm,
                            denominations: { ...creditReceivedForm.denominations, [noteValue]: parseInt(e.target.value) || 0 }
                          })}
                          className="w-12 border border-gray-300 rounded px-1 py-0.5 text-xs text-center"
                        />
                      </div>
                    ))}
                    <div className="flex items-center gap-1">
                      <span className="text-xs font-medium text-gray-700">Coins</span>
                      <input
                        type="number"
                        min="0"
                        value={creditReceivedForm.coins || 0}
                        onChange={(e) => setCreditReceivedForm({ ...creditReceivedForm, coins: parseInt(e.target.value) || 0 })}
                        className="w-12 border border-gray-300 rounded px-1 py-0.5 text-xs text-center"
                      />
                    </div>
                  </div>
                </div>
              )}

              {/* Date and Invoice Number */}
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-xs font-bold text-gray-700 mb-1">Date</label>
                  <input
                    type="date"
                    value={creditReceivedForm.creditDate || new Date().toISOString().split('T')[0]}
                    onChange={(e) => setCreditReceivedForm({ ...creditReceivedForm, creditDate: e.target.value })}
                    className="w-full border border-gray-400 rounded px-2 py-1.5 text-xs"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-gray-700 mb-1">Invoice Number</label>
                  <input
                    type="text"
                    value={creditReceivedForm.invoiceNumber || ''}
                    onChange={(e) => setCreditReceivedForm({ ...creditReceivedForm, invoiceNumber: e.target.value })}
                    className="w-full border border-gray-400 rounded px-2 py-1.5 text-xs"
                    placeholder="Invoice #"
                  />
                </div>
              </div>

              {/* Driver and MGR */}
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-xs font-bold text-gray-700 mb-1">Driver (Salesman)</label>
                  <input
                    type="text"
                    value={creditReceivedForm.driverName || collection?.driverLoadId?.salesMan || collection?.driverLoadId?.pickListId?.salesMan || collection?.picklistCollection?.salesMan || collection?.driverId?.name || ''}
                    onChange={(e) => setCreditReceivedForm({ ...creditReceivedForm, driverName: e.target.value })}
                    className="w-full border border-gray-400 rounded px-2 py-1.5 text-xs bg-gray-50"
                    placeholder="Driver/Salesman name"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-gray-700 mb-1">MGR (Route)</label>
                  <input
                    type="text"
                    value={creditReceivedForm.mgr || collection?.driverLoadId?.route || collection?.driverLoadId?.pickListId?.route || collection?.picklistCollection?.route || collection?.dispatchId?.routeName || ''}
                    onChange={(e) => setCreditReceivedForm({ ...creditReceivedForm, mgr: e.target.value })}
                    className="w-full border border-gray-400 rounded px-2 py-1.5 text-xs bg-gray-50"
                    placeholder="MGR/Route"
                  />
                </div>
              </div>

              {/* Remarks */}
              <div>
                <label className="block text-xs font-bold text-gray-700 mb-1">Remarks</label>
                <input
                  type="text"
                  value={creditReceivedForm.remarks}
                  onChange={(e) => setCreditReceivedForm({ ...creditReceivedForm, remarks: e.target.value })}
                  className="w-full border border-gray-400 rounded px-2 py-1.5 text-xs"
                  placeholder="Optional notes..."
                />
              </div>

              <div className="flex gap-2 pt-2">
                <button
                  onClick={() => setShowAddCreditReceivedModal(false)}
                  className="flex-1 px-3 py-1.5 border border-gray-400 rounded text-xs font-bold text-gray-700 hover:bg-gray-50"
                >
                  Cancel
                </button>
                <button
                  onClick={handleAddCreditReceived}
                  className="flex-1 px-3 py-1.5 bg-teal-600 text-white rounded text-xs font-bold hover:bg-teal-700"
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
          <div className="bg-white rounded border border-gray-400 max-w-lg w-full max-h-[90vh] overflow-y-auto">
            <div className="bg-purple-700 text-white px-3 py-2 flex items-center justify-between sticky top-0 z-10">
              <h3 className="text-sm font-bold">Add Bounce Received</h3>
              <button onClick={() => setShowAddBounceReceivedModal(false)} className="text-white/80 hover:text-white">
                <FaTimes className="text-xs" />
              </button>
            </div>
            <div className="p-3 space-y-2">
              {/* Shop Selection */}
              <div>
                <label className="block text-xs font-bold text-gray-700 mb-1">Shop</label>
                <div className="relative" ref={shopDropdownRef}>
                  <FaSearch className="absolute left-2 top-2 text-gray-400 text-xs" />
                  <input
                    type="text"
                    value={shopSearchTerm || bounceReceivedForm.shopName}
                    onChange={(e) => {
                      const value = e.target.value;
                      setShopSearchTerm(value);
                      setBounceReceivedForm({ ...bounceReceivedForm, shopName: value });
                    }}
                    onFocus={() => shopSearchTerm && setShowShopDropdown(true)}
                    className="w-full border border-gray-400 rounded pl-8 pr-2 py-1.5 text-xs"
                    placeholder="Search shop..."
                  />
                  {showShopDropdown && filteredShops.length > 0 && (
                    <div className="absolute z-10 w-full bg-white border border-gray-400 rounded mt-1 max-h-40 overflow-y-auto">
                      {filteredShops.map(shop => (
                        <div
                          key={shop._id}
                          onClick={() => handleSelectShop(shop, 'bounceReceived')}
                          className="px-2 py-1.5 hover:bg-gray-100 cursor-pointer text-xs border-b border-gray-200"
                        >
                          <div className="font-medium">{shop.shopName || shop.name}</div>
                          <div className="text-gray-500">{shop.phone} • {shop.type}</div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>

              {/* Amount Fields */}
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-xs font-bold text-gray-700 mb-1">Cash Amount</label>
                  <input
                    type="number"
                    value={bounceReceivedForm.cashAmount}
                    onChange={(e) => setBounceReceivedForm({ ...bounceReceivedForm, cashAmount: e.target.value })}
                    className="w-full border border-gray-400 rounded px-2 py-1.5 text-xs"
                    placeholder="0.00"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-gray-700 mb-1">Cheque Amount</label>
                  <input
                    type="number"
                    value={bounceReceivedForm.chequeAmount}
                    onChange={(e) => setBounceReceivedForm({ ...bounceReceivedForm, chequeAmount: e.target.value })}
                    className="w-full border border-gray-400 rounded px-2 py-1.5 text-xs"
                    placeholder="0.00"
                  />
                </div>
              </div>

              {/* Cheque Details (if cheque amount > 0) */}
              {parseFloat(bounceReceivedForm.chequeAmount) > 0 && (
                <div className="border border-purple-200 rounded p-2 bg-purple-50/50">
                  <div className="grid grid-cols-3 gap-2">
                    <div>
                      <label className="block text-xs font-bold text-gray-700 mb-1">Cheque #</label>
                      <input
                        type="text"
                        inputMode="numeric"
                        pattern="[0-9]*"
                        value={bounceReceivedForm.chequeNumber}
                        onChange={(e) => setBounceReceivedForm({ ...bounceReceivedForm, chequeNumber: e.target.value.replace(/\D/g, '').slice(0, 6) })}
                        className="w-full border border-gray-400 rounded px-2 py-1.5 text-xs"
                        placeholder="123456"
                        maxLength={6}
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-bold text-gray-700 mb-1">Bank</label>
                      <input
                        type="text"
                        value={bounceReceivedForm.bankName}
                        onChange={(e) => setBounceReceivedForm({ ...bounceReceivedForm, bankName: e.target.value })}
                        className="w-full border border-gray-400 rounded px-2 py-1.5 text-xs"
                        placeholder="Bank name"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-bold text-gray-700 mb-1">Date</label>
                      <input
                        type="date"
                        value={bounceReceivedForm.chequeDate}
                        onChange={(e) => setBounceReceivedForm({ ...bounceReceivedForm, chequeDate: e.target.value })}
                        className="w-full border border-gray-400 rounded px-2 py-1.5 text-xs"
                      />
                    </div>
                  </div>
                  <p className="text-xs text-purple-700 mt-1">
                    <span className="font-bold">Note:</span> This cheque will be stored as a regular cheque (not bounce cheque).
                  </p>
                </div>
              )}

              {/* Cash Denomination (if cash amount > 0) */}
              {parseFloat(bounceReceivedForm.cashAmount) > 0 && (
                <div className="border border-green-200 rounded p-2 bg-green-50/50">
                  <h4 className="text-xs font-bold text-green-800 mb-2">Cash Denomination</h4>
                  <div className="grid grid-cols-4 gap-2">
                    {[2000, 500, 200, 100, 50, 20, 10].map(noteValue => (
                      <div key={noteValue} className="flex items-center gap-1">
                        <span className="text-xs font-medium text-gray-700">₹{noteValue}</span>
                        <input
                          type="number"
                          min="0"
                          value={bounceReceivedForm.denominations[noteValue] || 0}
                          onChange={(e) => setBounceReceivedForm({
                            ...bounceReceivedForm,
                            denominations: { ...bounceReceivedForm.denominations, [noteValue]: parseInt(e.target.value) || 0 }
                          })}
                          className="w-12 border border-gray-300 rounded px-1 py-0.5 text-xs text-center"
                        />
                      </div>
                    ))}
                    <div className="flex items-center gap-1">
                      <span className="text-xs font-medium text-gray-700">Coins</span>
                      <input
                        type="number"
                        min="0"
                        value={bounceReceivedForm.coins || 0}
                        onChange={(e) => setBounceReceivedForm({ ...bounceReceivedForm, coins: parseInt(e.target.value) || 0 })}
                        className="w-12 border border-gray-300 rounded px-1 py-0.5 text-xs text-center"
                      />
                    </div>
                  </div>
                </div>
              )}

              {/* Remarks */}
              <div>
                <label className="block text-xs font-bold text-gray-700 mb-1">Remarks</label>
                <input
                  type="text"
                  value={bounceReceivedForm.remarks}
                  onChange={(e) => setBounceReceivedForm({ ...bounceReceivedForm, remarks: e.target.value })}
                  className="w-full border border-gray-400 rounded px-2 py-1.5 text-xs"
                  placeholder="Optional notes..."
                />
              </div>

              <div className="flex gap-2 pt-2">
                <button
                  onClick={() => setShowAddBounceReceivedModal(false)}
                  className="flex-1 px-3 py-1.5 border border-gray-400 rounded text-xs font-bold text-gray-700 hover:bg-gray-50"
                >
                  Cancel
                </button>
                <button
                  onClick={handleAddBounceReceived}
                  className="flex-1 px-3 py-1.5 bg-purple-600 text-white rounded text-xs font-bold hover:bg-purple-700"
                >
                  Add
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Edit Denomination Modal */}
      {showEditDenominationModal && (
        <div className="fixed inset-0 bg-black/60 flex items-center justify-center z-50">
          <div className="bg-white rounded-lg shadow-2xl w-[450px] max-h-[90vh] overflow-y-auto">
            <div className="bg-gray-900 text-white px-4 py-2.5 flex justify-between items-center sticky top-0">
              <h2 className="text-sm font-bold">Edit Cash Denominations</h2>
              <button 
                onClick={() => setShowEditDenominationModal(false)} 
                className="text-white hover:text-gray-300"
              >
                <FaTimes className="text-sm" />
              </button>
            </div>
            <div className="p-4 space-y-4">
              <div className="grid grid-cols-2 gap-3">
                {[2000, 500, 200, 100, 50, 20, 10].map(noteValue => (
                  <div key={noteValue} className="flex items-center justify-between border border-gray-300 rounded p-2 bg-gray-50">
                    <span className="text-sm font-bold text-gray-700">₹{noteValue}</span>
                    <div className="flex items-center gap-2">
                      <span className="text-xs text-gray-500">×</span>
                      <input
                        type="number"
                        min="0"
                        value={editDenominations[noteValue] || 0}
                        onChange={(e) => setEditDenominations({
                          ...editDenominations,
                          [noteValue]: parseInt(e.target.value) || 0
                        })}
                        className="w-16 border border-gray-400 rounded px-2 py-1 text-sm text-center font-medium"
                      />
                      <span className="text-xs text-green-700 font-medium w-16 text-right">
                        ₹{((editDenominations[noteValue] || 0) * noteValue).toLocaleString()}
                      </span>
                    </div>
                  </div>
                ))}
                <div className="flex items-center justify-between border border-amber-300 rounded p-2 bg-amber-50">
                  <span className="text-sm font-bold text-amber-700">Coins</span>
                  <div className="flex items-center gap-2">
                    <span className="text-xs text-gray-500">₹</span>
                    <input
                      type="number"
                      min="0"
                      value={editDenominations.coins || 0}
                      onChange={(e) => setEditDenominations({
                        ...editDenominations,
                        coins: parseInt(e.target.value) || 0
                      })}
                      className="w-16 border border-gray-400 rounded px-2 py-1 text-sm text-center font-medium"
                    />
                    <span className="text-xs text-amber-700 font-medium w-16 text-right">
                      ₹{(editDenominations.coins || 0).toLocaleString()}
                    </span>
                  </div>
                </div>
              </div>

              {/* Total Display */}
              <div className="bg-green-50 border border-green-300 rounded p-3">
                <div className="flex justify-between items-center">
                  <span className="text-sm font-bold text-green-800">TOTAL CASH</span>
                  <span className="text-lg font-bold text-green-700">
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
                  className="flex-1 px-3 py-2 border border-gray-400 rounded text-sm font-bold text-gray-700 hover:bg-gray-50"
                >
                  Cancel
                </button>
                <button
                  onClick={handleSaveDenominations}
                  className="flex-1 px-3 py-2 bg-green-600 text-white rounded text-sm font-bold hover:bg-green-700"
                >
                  <FaSave className="inline mr-1" /> Save Changes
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