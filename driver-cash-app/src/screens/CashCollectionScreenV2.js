import React, { useState, useEffect, useRef } from 'react';
import {
  View,
  Text,
  TextInput,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  Alert,
  ActivityIndicator,
  Modal,
  Animated,
  PanResponder,
  Dimensions,
  StatusBar,
  Platform,
  KeyboardAvoidingView,
  Keyboard,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { 
  Banknote, 
  Coins, 
  CreditCard, 
  FileText, 
  Check, 
  X, 
  Plus, 
  Minus, 
  Send, 
  ClipboardList,
  ChevronLeft,
  ChevronRight,
  Search,
  Trash2,
  CheckCircle,
  AlertTriangle
} from 'lucide-react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { getStoredUser } from '../services/authService';
import { submitCashCollection } from '../services/cashCollectionService';
import { API_URL } from '../services/api';

const { width: SCREEN_WIDTH } = Dimensions.get('window');

// ✅ Storage key for auto-save form data
const FORM_DRAFT_KEY = 'CASH_COLLECTION_FORM_DRAFT';

const DENOMINATIONS = [
  // { value: 2000, label: '₹2000' },
  { value: 500, label: '₹500' },
  { value: 200, label: '₹200' },
  { value: 100, label: '₹100' },
  { value: 50, label: '₹50' },
  { value: 20, label: '₹20' },
  { value: 10, label: '₹10' },
];

const DISPATCH_TABS = [
  { key: 'Picklist', label: 'Picklist', color: '#000000' },
  { key: 'Common', label: 'Common', color: '#000000' },
  { key: 'CounterSales', label: 'Counter', color: '#000000' },
];

// Expense Categories (same as admin dashboard)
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

// Default collection section state - SIMPLIFIED (only amounts for cheque/credit)
const getDefaultSection = () => ({
  expectedAmount: 0,
  billDetails: [],
  billCancelItems: [],
  denominations: DENOMINATIONS.map(d => ({ denomination: d.value, count: 0, total: 0 })),
  coins: 0,
  chequeAmount: 0,  // Only amount, no details
  creditAmount: 0,  // Only amount, no details
});

// ✅ SAFE FORMATTER - prevents "NaN" and ")" issues
const formatCurrency = (value) => {
  try {
    const num = parseFloat(value) || 0;
    if (isNaN(num)) return '0';
    return Math.round(num).toLocaleString();
  } catch (error) {
    console.warn('[Format Error]', error, 'Value:', value);
    return '0';
  }
};

export default function CashCollectionScreenV2({ route, navigation }) {
  const { dispatch, driverLoad } = route.params || {};
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(false);
  const [activeTab, setActiveTab] = useState('Picklist');
  
  // Animation
  const fadeAnim = useRef(new Animated.Value(0)).current;
  const slideAnim = useRef(new Animated.Value(20)).current;
  const swipeAnim = useRef(new Animated.Value(0)).current;
  
  // Products for bill cancel
  const [products, setProducts] = useState([]);
  const [showProductSearch, setShowProductSearch] = useState(false);
  const [productSearch, setProductSearch] = useState('');
  
  // Counter Sale Bill Cancel - New states for bill-based cancellation
  const [selectedBillForCancel, setSelectedBillForCancel] = useState(null);
  const [showBillSelectModal, setShowBillSelectModal] = useState(false);

  // Collection sections for each dispatch type (ManualProducts removed)
  const [picklistCollection, setPicklistCollection] = useState(getDefaultSection());
  const [counterSalesCollection, setCounterSalesCollection] = useState(getDefaultSection());
  
  // Common tab - for common fields only (not counted in grand totals)
  const [commonCollection, setCommonCollection] = useState(getDefaultSection());

  // ========== COMMON FIELDS (shared across all dispatch types) ==========
  // Multiple expenses with categories (NEW)
  const [expenses, setExpenses] = useState([]);
  const [showAddExpenseModal, setShowAddExpenseModal] = useState(false);
  const [newExpenseCategory, setNewExpenseCategory] = useState('Coins');
  const [newExpenseAmount, setNewExpenseAmount] = useState('');
  const [newExpenseDescription, setNewExpenseDescription] = useState('');
  
  // Legacy single expense (kept for backward compatibility)
  const [dailyExpenseAmount, setDailyExpenseAmount] = useState('');
  const [expenseNotes, setExpenseNotes] = useState('');
  const [emptyBottlesReceived, setEmptyBottlesReceived] = useState('');
  // Credit Received - Cash and Cheque separately (amounts only - user enters these first)
  const [creditReceivedCash, setCreditReceivedCash] = useState('');
  const [creditReceivedCheque, setCreditReceivedCheque] = useState('');
  // Bounce Received - Cash and Cheque separately (amounts only - user enters these first)
  const [bounceReceivedCash, setBounceReceivedCash] = useState('');
  const [bounceReceivedCheque, setBounceReceivedCheque] = useState('');
  // Counter Sales Collection - Cash and Cheque (common section)
  const [counterSalesCollCash, setCounterSalesCollCash] = useState('');
  const [counterSalesCollCheque, setCounterSalesCollCheque] = useState('');
  
  // ========== COMBINED CASH DENOMINATIONS (for Credit Cash + Bounce Cash) ==========
  // Single denomination form for combined cash amount (entered after amounts)
  const [combinedCashDenominations, setCombinedCashDenominations] = useState(
    DENOMINATIONS.map(d => ({ denomination: d.value, count: 0, total: 0 }))
  );
  const [combinedCashCoins, setCombinedCashCoins] = useState(0);
  
  // Legacy states kept for backward compatibility with saved drafts and API
  const [creditReceivedCashDenominations, setCreditReceivedCashDenominations] = useState(
    DENOMINATIONS.map(d => ({ denomination: d.value, count: 0, total: 0 }))
  );
  const [creditReceivedCashCoins, setCreditReceivedCashCoins] = useState(0);
  const [bounceReceivedCashDenominations, setBounceReceivedCashDenominations] = useState(
    DENOMINATIONS.map(d => ({ denomination: d.value, count: 0, total: 0 }))
  );
  const [bounceReceivedCashCoins, setBounceReceivedCashCoins] = useState(0);
  const [notes, setNotes] = useState('');
  
  // Track if form has been restored from storage
  const [formRestored, setFormRestored] = useState(false);
  
  // ========== AUTO-SAVE FUNCTIONS ==========
  // Save form data to AsyncStorage
  const saveFormDraft = async () => {
    try {
      const draftData = {
        driverLoadId: driverLoad?._id || null,
        savedAt: new Date().toISOString(),
        picklistCollection,
        counterSalesCollection,
        commonCollection,
        expenses,
        dailyExpenseAmount,
        expenseNotes,
        emptyBottlesReceived,
        creditReceivedCash,
        creditReceivedCheque,
        bounceReceivedCash,
        bounceReceivedCheque,
        counterSalesCollCash,
        counterSalesCollCheque,
        // Combined cash denominations (new approach)
        combinedCashDenominations,
        combinedCashCoins,
        // Legacy states for backward compatibility
        creditReceivedCashDenominations,
        creditReceivedCashCoins,
        bounceReceivedCashDenominations,
        bounceReceivedCashCoins,
        notes,
        activeTab,
      };
      await AsyncStorage.setItem(FORM_DRAFT_KEY, JSON.stringify(draftData));
      console.log('[AutoSave] Form draft saved');
    } catch (error) {
      console.error('[AutoSave] Error saving draft:', error);
    }
  };
  
  // Restore form data from AsyncStorage
  const restoreFormDraft = async () => {
    try {
      const savedDraft = await AsyncStorage.getItem(FORM_DRAFT_KEY);
      if (!savedDraft) {
        console.log('[AutoSave] No saved draft found');
        return false;
      }
      
      const draftData = JSON.parse(savedDraft);
      
      // Only restore if draft is for the same driver load
      if (draftData.driverLoadId !== driverLoad?._id) {
        console.log('[AutoSave] Draft is for different driver load, skipping restore');
        await clearFormDraft();
        return false;
      }
      
      // Check if draft is older than 24 hours
      const savedAt = new Date(draftData.savedAt);
      const now = new Date();
      const hoursDiff = (now - savedAt) / (1000 * 60 * 60);
      if (hoursDiff > 24) {
        console.log('[AutoSave] Draft is older than 24 hours, clearing');
        await clearFormDraft();
        return false;
      }
      
      console.log('[AutoSave] Restoring draft saved at:', draftData.savedAt);
      
      // Restore all form states
      if (draftData.picklistCollection) {
        setPicklistCollection(prev => ({
          ...prev,
          ...draftData.picklistCollection,
        }));
      }
      if (draftData.counterSalesCollection) {
        setCounterSalesCollection(prev => ({
          ...prev,
          ...draftData.counterSalesCollection,
        }));
      }
      if (draftData.commonCollection) {
        setCommonCollection(draftData.commonCollection);
      }
      if (draftData.expenses) setExpenses(draftData.expenses);
      if (draftData.dailyExpenseAmount) setDailyExpenseAmount(draftData.dailyExpenseAmount);
      if (draftData.expenseNotes) setExpenseNotes(draftData.expenseNotes);
      if (draftData.emptyBottlesReceived) setEmptyBottlesReceived(draftData.emptyBottlesReceived);
      if (draftData.creditReceivedCash) setCreditReceivedCash(draftData.creditReceivedCash);
      if (draftData.creditReceivedCheque) setCreditReceivedCheque(draftData.creditReceivedCheque);
      if (draftData.bounceReceivedCash) setBounceReceivedCash(draftData.bounceReceivedCash);
      if (draftData.bounceReceivedCheque) setBounceReceivedCheque(draftData.bounceReceivedCheque);
      if (draftData.counterSalesCollCash) setCounterSalesCollCash(draftData.counterSalesCollCash);
      if (draftData.counterSalesCollCheque) setCounterSalesCollCheque(draftData.counterSalesCollCheque);
      // Restore combined cash denominations (new approach)
      if (draftData.combinedCashDenominations) setCombinedCashDenominations(draftData.combinedCashDenominations);
      if (draftData.combinedCashCoins !== undefined) setCombinedCashCoins(draftData.combinedCashCoins);
      // Legacy states for backward compatibility
      if (draftData.creditReceivedCashDenominations) setCreditReceivedCashDenominations(draftData.creditReceivedCashDenominations);
      if (draftData.creditReceivedCashCoins !== undefined) setCreditReceivedCashCoins(draftData.creditReceivedCashCoins);
      if (draftData.bounceReceivedCashDenominations) setBounceReceivedCashDenominations(draftData.bounceReceivedCashDenominations);
      if (draftData.bounceReceivedCashCoins !== undefined) setBounceReceivedCashCoins(draftData.bounceReceivedCashCoins);
      if (draftData.notes) setNotes(draftData.notes);
      if (draftData.activeTab) setActiveTab(draftData.activeTab);
      
      return true;
    } catch (error) {
      console.error('[AutoSave] Error restoring draft:', error);
      return false;
    }
  };
  
  // Clear saved form draft
  const clearFormDraft = async () => {
    try {
      await AsyncStorage.removeItem(FORM_DRAFT_KEY);
      console.log('[AutoSave] Form draft cleared');
    } catch (error) {
      console.error('[AutoSave] Error clearing draft:', error);
    }
  };
  
  // Calculate total from multiple expenses
  const getTotalExpenseAmount = () => {
    return expenses.reduce((sum, exp) => sum + (parseFloat(exp.amount) || 0), 0);
  };
  // Swipe handler for tab navigation
  const switchToTab = (direction) => {
    const currentIndex = DISPATCH_TABS.findIndex(t => t.key === activeTab);
    let newIndex = currentIndex;
    
    if (direction === 'left' && currentIndex < DISPATCH_TABS.length - 1) {
      newIndex = currentIndex + 1;
    } else if (direction === 'right' && currentIndex > 0) {
      newIndex = currentIndex - 1;
    }
    
    if (newIndex !== currentIndex) {
      setActiveTab(DISPATCH_TABS[newIndex].key);
    }
  };

  const panResponder = useRef(
    PanResponder.create({
      onStartShouldSetPanResponder: () => false,
      onMoveShouldSetPanResponder: (_, gestureState) => {
        // Only respond to horizontal swipes
        return Math.abs(gestureState.dx) > Math.abs(gestureState.dy) && Math.abs(gestureState.dx) > 20;
      },
      onPanResponderMove: (_, gestureState) => {
        swipeAnim.setValue(gestureState.dx);
      },
      onPanResponderRelease: (_, gestureState) => {
        if (gestureState.dx > 50) {
          switchToTab('right');
        } else if (gestureState.dx < -50) {
          switchToTab('left');
        }
        Animated.spring(swipeAnim, {
          toValue: 0,
          useNativeDriver: true,
        }).start();
      },
    })
  ).current;

  // Wrapped setters with logging for debugging
  const handleSetCreditReceivedCash = (value) => {
    console.log('[State Update] Credit Received Cash:', value);
    setCreditReceivedCash(value);
  };
  const handleSetCreditReceivedCheque = (value) => {
    console.log('[State Update] Credit Received Cheque:', value);
    setCreditReceivedCheque(value);
  };
  const handleSetBounceReceivedCash = (value) => {
    console.log('[State Update] Bounce Received Cash:', value);
    setBounceReceivedCash(value);
  };
  const handleSetBounceReceivedCheque = (value) => {
    console.log('[State Update] Bounce Received Cheque:', value);
    setBounceReceivedCheque(value);
  };
  const handleSetDailyExpenseAmount = (value) => {
    console.log('[State Update] Daily Expense Amount:', value);
    setDailyExpenseAmount(value);
  };
  const handleSetEmptyBottlesReceived = (value) => {
    console.log('[State Update] Empty Bottles Received:', value);
    setEmptyBottlesReceived(value);
  };

  // ========== CREDIT/BOUNCE RECEIVED CASH DENOMINATION FUNCTIONS ==========
  // Calculate total from denominations
  const calculateDenominationTotal = (denominations, coins) => {
    const denomTotal = denominations.reduce((sum, d) => sum + d.total, 0);
    return denomTotal + (parseFloat(coins) || 0);
  };

  // Update Credit Received Cash denomination
  const updateCreditReceivedCashDenomination = (index, count) => {
    const newDenominations = [...creditReceivedCashDenominations];
    const countValue = parseInt(count) || 0;
    newDenominations[index] = {
      ...newDenominations[index],
      count: countValue,
      total: parseFloat(newDenominations[index].denomination) * parseFloat(countValue),
    };
    setCreditReceivedCashDenominations(newDenominations);
    // Auto-update the total creditReceivedCash
    const newTotal = calculateDenominationTotal(newDenominations, creditReceivedCashCoins);
    setCreditReceivedCash(newTotal.toString());
  };

  // Update Credit Received Cash coins
  const updateCreditReceivedCashCoins = (value) => {
    const coinsValue = parseFloat(value) || 0;
    setCreditReceivedCashCoins(coinsValue);
    // Auto-update the total creditReceivedCash
    const newTotal = calculateDenominationTotal(creditReceivedCashDenominations, coinsValue);
    setCreditReceivedCash(newTotal.toString());
  };

  // Update Bounce Received Cash denomination
  const updateBounceReceivedCashDenomination = (index, count) => {
    const newDenominations = [...bounceReceivedCashDenominations];
    const countValue = parseInt(count) || 0;
    newDenominations[index] = {
      ...newDenominations[index],
      count: countValue,
      total: parseFloat(newDenominations[index].denomination) * parseFloat(countValue),
    };
    setBounceReceivedCashDenominations(newDenominations);
    // Auto-update the total bounceReceivedCash
    const newTotal = calculateDenominationTotal(newDenominations, bounceReceivedCashCoins);
    setBounceReceivedCash(newTotal.toString());
  };

  // Update Bounce Received Cash coins
  const updateBounceReceivedCashCoins = (value) => {
    const coinsValue = parseFloat(value) || 0;
    setBounceReceivedCashCoins(coinsValue);
    // Auto-update the total bounceReceivedCash
    const newTotal = calculateDenominationTotal(bounceReceivedCashDenominations, coinsValue);
    setBounceReceivedCash(newTotal.toString());
  };

  // ========== NEW: Combined Cash Denomination Functions ==========
  // Update Combined Cash denomination (for Credit Cash + Bounce Cash)
  const updateCombinedCashDenomination = (index, count) => {
    const newDenominations = [...combinedCashDenominations];
    const countValue = (count === '' || count === '-') ? 0 : parseInt(count) || 0;
    newDenominations[index] = {
      ...newDenominations[index],
      count: countValue,
      countText: count, // preserve raw input for minus sign
      total: parseFloat(newDenominations[index].denomination) * parseFloat(countValue),
    };
    setCombinedCashDenominations(newDenominations);
    // Note: We don't auto-update amounts here - user enters amounts first, then denominations must match
  };

  // Update Combined Cash coins
  const updateCombinedCashCoins = (value) => {
    // Allow minus sign while typing
    if (value === '' || value === '-') {
      setCombinedCashCoins(value);
      return;
    }
    const coinsValue = parseFloat(value);
    setCombinedCashCoins(isNaN(coinsValue) ? 0 : coinsValue);
  };

  // Calculate combined cash denomination total
  const getCombinedCashDenominationTotal = () => {
    return calculateDenominationTotal(combinedCashDenominations, combinedCashCoins);
  };

  // Get expected combined cash total (Credit Cash + Bounce Cash + Counter Sales Cash)
  const getExpectedCombinedCashTotal = () => {
    return (parseFloat(creditReceivedCash) || 0) + (parseFloat(bounceReceivedCash) || 0) + (parseFloat(counterSalesCollCash) || 0);
  };

  // Check if combined denominations match the expected total
  const isCombinedDenominationValid = () => {
    const denominationTotal = getCombinedCashDenominationTotal();
    const expectedTotal = getExpectedCombinedCashTotal();
    // If no cash amounts entered, denomination can be 0
    if (expectedTotal === 0) return true;
    return denominationTotal === expectedTotal;
  };
  
  // ========== EXPENSE MANAGEMENT FUNCTIONS ==========
  const handleAddExpense = () => {
    const amount = parseFloat(newExpenseAmount) || 0;
    if (amount <= 0) {
      Alert.alert('Error', 'Please enter a valid expense amount');
      return;
    }
    
    const newExpense = {
      id: Date.now().toString(),
      category: newExpenseCategory,
      amount: amount,
      description: newExpenseDescription.trim(),
      addedAt: new Date().toISOString()
    };
    
    setExpenses([...expenses, newExpense]);
    setNewExpenseCategory('Coins');
    setNewExpenseAmount('');
    setNewExpenseDescription('');
    setShowAddExpenseModal(false);
    
    // Also update legacy field for backward compatibility
    const newTotal = getTotalExpenseAmount() + amount;
    setDailyExpenseAmount(newTotal.toString());
  };
  
  const handleRemoveExpense = (expenseId) => {
    Alert.alert(
      'Remove Expense',
      'Are you sure you want to remove this expense?',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Remove',
          style: 'destructive',
          onPress: () => {
            const updatedExpenses = expenses.filter(exp => exp.id !== expenseId);
            setExpenses(updatedExpenses);
            // Update legacy field
            const newTotal = updatedExpenses.reduce((sum, exp) => sum + (parseFloat(exp.amount) || 0), 0);
            setDailyExpenseAmount(newTotal.toString());
          }
        }
      ]
    );
  };

  useEffect(() => {
    const initializeForm = async () => {
      await loadUser();
      initializeFromDriverLoad();
      
      // Try to restore saved draft
      const restored = await restoreFormDraft();
      if (restored) {
        Alert.alert(
          'Draft Restored',
          'Your previous unsaved form data has been restored. Continue where you left off.',
          [{ text: 'OK' }]
        );
      }
      setFormRestored(true);
    };
    
    initializeForm();
    
    // Start animations
    Animated.parallel([
      Animated.timing(fadeAnim, {
        toValue: 1,
        duration: 400,
        useNativeDriver: true,
      }),
      Animated.timing(slideAnim, {
        toValue: 0,
        duration: 400,
        useNativeDriver: true,
      }),
    ]).start();
  }, []);
  
  // ✅ Auto-save form data when any field changes
  useEffect(() => {
    // Don't save until form has been restored/initialized
    if (!formRestored) return;
    
    // Debounce auto-save to avoid too many writes
    const saveTimeout = setTimeout(() => {
      saveFormDraft();
    }, 1000); // Save after 1 second of inactivity
    
    return () => clearTimeout(saveTimeout);
  }, [
    picklistCollection, 
    counterSalesCollection, 
    commonCollection, 
    expenses, 
    dailyExpenseAmount, 
    expenseNotes, 
    emptyBottlesReceived,
    creditReceivedCash,
    creditReceivedCheque,
    creditReceivedCashDenominations,
    creditReceivedCashCoins,
    bounceReceivedCash,
    bounceReceivedCheque,
    bounceReceivedCashDenominations,
    bounceReceivedCashCoins,
    notes,
    activeTab,
    formRestored
  ]);

  const loadUser = async () => {
    const userData = await getStoredUser();
    setUser(userData);
  };

  const initializeFromDriverLoad = () => {
    if (!driverLoad) return;

    // Initialize Picklist section
    if (driverLoad.pickListTotals) {
      setPicklistCollection(prev => ({
        ...prev,
        expectedAmount: driverLoad.pickListId?.totalCollected || driverLoad.pickListTotals?.totalCollected || driverLoad.pickListTotals?.totalMrpValue || 0,
        billDetails: [{
          billNumber: driverLoad.pickListId?.pickListNumber || 'PDF-EXTRACT',
          billAmount: driverLoad.pickListId?.totalCollected || driverLoad.pickListTotals?.totalCollected || driverLoad.pickListTotals?.totalMrpValue || 0,
          referenceId: driverLoad.pickListId?._id,
          referenceType: 'PickList',
        }],
      }));
    }

    // Initialize Manual Products section - REMOVED: Manual Products feature disabled
    // manualProductsTotals is no longer used

    // Initialize Counter Sales section with full order details
    if (driverLoad.counterSalesTotals) {
      // Helper to extract ObjectId string from populated object or direct value
      const extractOrderId = (orderId) => {
        if (!orderId) return null;
        // If it's a populated object with _id, use _id
        if (typeof orderId === 'object' && orderId._id) {
          return orderId._id.toString ? orderId._id.toString() : String(orderId._id);
        }
        // If it's already a string, return as is
        if (typeof orderId === 'string') return orderId;
        // Otherwise try to stringify
        return orderId.toString ? orderId.toString() : String(orderId);
      };

      setCounterSalesCollection(prev => ({
        ...prev,
        expectedAmount: driverLoad.counterSalesTotals?.totalAmount || 0,
        billDetails: driverLoad.counterSaleOrders?.map(order => {
          // orderId might be populated to full order object
          const populatedOrder = order.orderId && typeof order.orderId === 'object' ? order.orderId : null;
          return {
            billNumber: populatedOrder?.orderNumber || order.orderNumber || order._id,
            billAmount: populatedOrder?.totalAmount || order.totalAmount || 0,
            referenceId: extractOrderId(order.orderId) || order._id,
            referenceType: 'CounterSale',
          };
        }) || [],
        // Store full counter sale order details for credit report
        orders: driverLoad.counterSaleOrders?.map(order => {
          // orderId might be populated to full order object with all details
          const populatedOrder = order.orderId && typeof order.orderId === 'object' ? order.orderId : null;
          return {
            counterSaleOrderId: extractOrderId(order.orderId) || order._id,
            orderNumber: populatedOrder?.orderNumber || order.orderNumber || '',
            customerName: populatedOrder?.customerName || order.customerName || 'Counter Sale Customer',
            customerPhone: populatedOrder?.customerPhone || order.customerPhone || '',
            customerType: populatedOrder?.customerType || order.customerType || 'Retailer',
            expectedAmount: populatedOrder?.totalAmount || order.totalAmount || 0,
            items: populatedOrder?.items || order.items || [],
          };
        }) || [],
      }));
    }
  };

  const loadProducts = async () => {
    try {
      const token = await AsyncStorage.getItem('authToken');
      if (!token) {
        Alert.alert('Authentication Error', 'Please login again.');
        return;
      }
      
      const response = await fetch(`${API_URL}/products?limit=1000`, {
        method: 'GET',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${token}`,
        },
      });
      
      if (!response.ok) throw new Error(`HTTP error! status: ${response.status}`);
      
      const data = await response.json();
      if (data.success) {
        const productsList = data.data?.products || data.data || [];
        setProducts(productsList);
      }
    } catch (error) {
      console.error('Error loading products:', error);
      Alert.alert('Error', 'Unable to load products.');
    }
  };

  const getCurrentSection = () => {
    switch (activeTab) {
      case 'Picklist': return picklistCollection;
      case 'CounterSales': return counterSalesCollection;
      case 'Common': return commonCollection;
      default: return picklistCollection;
    }
  };

  const setCurrentSection = (updater) => {
    switch (activeTab) {
      case 'Picklist':
        setPicklistCollection(typeof updater === 'function' ? updater : () => updater);
        break;
      case 'CounterSales':
        setCounterSalesCollection(typeof updater === 'function' ? updater : () => updater);
        break;
      case 'Common':
        setCommonCollection(typeof updater === 'function' ? updater : () => updater);
        break;
    }
  };

  // Calculate totals for a section
  const calculateSectionTotals = (section) => {
    const cashTotal = section.denominations.reduce((sum, d) => sum + d.total, 0) + (parseFloat(section.coins) || 0);
    const chequeTotal = parseFloat(section.chequeAmount) || 0;
    const creditTotal = parseFloat(section.creditAmount) || 0;
    const cancelTotal = section.billCancelItems.reduce((sum, item) => {
      // Use driver-entered total if present; fallback to qty × price (e.g. when total auto-fills after price is pre-populated)
      const hasEnteredTotal = item.total !== undefined && item.total !== '' && parseFloat(item.total) !== 0;
      if (hasEnteredTotal) {
        return sum + parseFloat(item.total);
      }
      return sum + ((parseFloat(item.quantity) || 0) * (parseFloat(item.price) || 0));
    }, 0);
    
    return {
      cashTotal,
      chequeTotal,
      creditTotal,
      cancelTotal,
      totalCollected: cashTotal + chequeTotal,
      netExpected: section.expectedAmount + cancelTotal,
    };
  };

  // Update denomination count
  const updateDenomination = (index, count) => {
    const section = getCurrentSection();
    const newDenominations = [...section.denominations];
    const countValue = (count === '' || count === '-') ? 0 : parseInt(count) || 0;
    newDenominations[index] = {
      ...newDenominations[index],
      count: countValue,
      countText: count, // preserve raw input for minus sign
      total: parseFloat(newDenominations[index].denomination) * parseFloat(countValue),
    };
    setCurrentSection(prev => ({ ...prev, denominations: newDenominations }));
  };

  // Update coins
  const updateCoins = (value) => {
    // Allow minus sign while typing (e.g., "-1" for change given back)
    if (value === '' || value === '-') {
      setCurrentSection(prev => ({ ...prev, coins: value }));
      return;
    }
    const parsed = parseFloat(value);
    setCurrentSection(prev => ({ ...prev, coins: isNaN(parsed) ? 0 : parsed }));
  };

  // Update cheque amount (only amount)
  const updateChequeAmount = (value) => {
    setCurrentSection(prev => ({ ...prev, chequeAmount: parseFloat(value) || 0 }));
  };

  // Update credit amount (only amount)
  const updateCreditAmount = (value) => {
    setCurrentSection(prev => ({ ...prev, creditAmount: parseFloat(value) || 0 }));
  };

  // Add Bill Cancel Item (for Picklist - generic product search)
  const addBillCancelItem = (product) => {
    const newItem = {
      id: Date.now(),
      productId: product._id,
      productName: product.brandFullName || product.brand || product.name,
      price: product.purchaseRate || 0,  // Pre-populate price so total auto-calculates from qty × price
      quantity: '',
      total: '',
    };
    setCurrentSection(prev => ({
      ...prev,
      billCancelItems: [...prev.billCancelItems, newItem],
    }));
    setShowProductSearch(false);
    setProductSearch('');
  };

  // ========== COUNTER SALE BILL CANCEL FUNCTIONS ==========
  // Add product from selected counter sale bill for cancellation
  const addBillCancelItemFromBill = (product, order) => {
    // Check if this product from this bill is already added
    const orderId = order.counterSaleOrderId?.toString() || order.counterSaleOrderId;
    const productId = product.productId?.toString() || product.productId;
    
    const existingItem = counterSalesCollection.billCancelItems.find(
      item => item.productId === productId && item.orderId === orderId
    );
    
    if (existingItem) {
      Alert.alert('Already Added', 'This product from this bill is already in the cancel list.');
      return;
    }
    
    const newItem = {
      id: Date.now(),
      productId: productId,
      productCode: product.productCode || '',
      productName: product.productName,
      quantity: '', // Driver will enter this
      maxQuantity: product.quantity, // Max qty from bill
      price: product.pricePerUnit || 0, // Price from bill (READ ONLY)
      orderId: orderId,
      orderNumber: order.orderNumber,
      customerName: order.customerName,
    };
    
    setCounterSalesCollection(prev => ({
      ...prev,
      billCancelItems: [...prev.billCancelItems, newItem],
    }));
  };
  
  // Update Counter Sale Bill Cancel Item (only qty, price is read-only)
  const updateCounterSaleBillCancelQty = (id, value) => {
    // Allow raw decimal input while typing (e.g. "5.", "5.0", "5.12" for boxes.pcs format)
    // Allow negative values for bill returns/cancellations (e.g. "-2.5")
    // Only validate/clamp when the value is a complete number
    const updated = counterSalesCollection.billCancelItems.map(item => {
      if (item.id === id) {
        // If still typing decimal (ends with '.' or is empty), store raw string
        if (value === '' || value === '.' || value.endsWith('.') || value === '-') {
          return { ...item, quantity: value };
        }
        const qty = parseFloat(value) || 0;
        // For positive quantities, enforce max limit; negative quantities allowed for returns
        if (qty > 0) {
          const maxQty = item.maxQuantity || qty;
          if (qty > maxQty) {
            Alert.alert('Invalid Quantity', `Maximum quantity for this product is ${item.maxQuantity}`);
            return { ...item, quantity: maxQty.toString() };
          }
        }
        return { ...item, quantity: value }; // Keep raw string so "5.06" stays as-is
      }
      return item;
    });
    setCounterSalesCollection(prev => ({ ...prev, billCancelItems: updated }));
  };
  
  // Remove Counter Sale Bill Cancel Item
  const removeCounterSaleBillCancelItem = (id) => {
    setCounterSalesCollection(prev => ({
      ...prev,
      billCancelItems: prev.billCancelItems.filter(item => item.id !== id),
    }));
  };
  
  // Get products from selected bill for cancellation
  const getProductsFromSelectedBill = () => {
    if (!selectedBillForCancel) return [];
    return selectedBillForCancel.items || [];
  };

  // Update Bill Cancel Item
  const updateBillCancelItem = (id, field, value) => {
    const section = getCurrentSection();
    const updated = section.billCancelItems.map(item => {
      if (item.id === id) {
        const updatedItem = { ...item, [field]: value };
        // Auto-calculate total when quantity changes and price is set
        if (field === 'quantity') {
          const qty = parseFloat(value) || 0;
          const price = parseFloat(updatedItem.price) || 0;
          if (price > 0) {
            updatedItem.total = (qty * price).toString();
          }
        }
        // When total is changed directly, recalculate effective price
        if (field === 'total') {
          const qty = parseFloat(updatedItem.quantity) || 0;
          const total = parseFloat(value) || 0;
          if (qty !== 0) {
            updatedItem.price = (total / qty);
          }
        }
        return updatedItem;
      }
      return item;
    });
    setCurrentSection(prev => ({ ...prev, billCancelItems: updated }));
  };

  // Remove Bill Cancel Item
  const removeBillCancelItem = (id) => {
    setCurrentSection(prev => ({
      ...prev,
      billCancelItems: prev.billCancelItems.filter(item => item.id !== id),
    }));
  };

  // Get filtered products for search
  const getFilteredProducts = () => {
    if (!products || products.length === 0) return [];
    if (!productSearch || productSearch.trim() === '') return products.slice(0, 20);
    
    const searchTerm = productSearch.toLowerCase();
    return products.filter(p => {
      const name = (p?.brandFullName || p?.brand || p?.name || '').toLowerCase();
      const code = (p?.code || '').toLowerCase();
      return name.includes(searchTerm) || code.includes(searchTerm);
    }).slice(0, 20);
  };

  // Calculate grand totals (from 2 sections: Picklist and Counter - ManualProducts removed)
  const getGrandTotals = () => {
    const picklistTotals = calculateSectionTotals(picklistCollection);
    const counterTotals = calculateSectionTotals(counterSalesCollection);

    return {
      totalExpected: parseFloat(picklistCollection.expectedAmount || 0) + parseFloat(counterSalesCollection.expectedAmount || 0),
      totalCash: parseFloat(picklistTotals.cashTotal || 0) + parseFloat(counterTotals.cashTotal || 0),
      totalCheque: parseFloat(picklistTotals.chequeTotal || 0) + parseFloat(counterTotals.chequeTotal || 0),
      totalCredit: parseFloat(picklistTotals.creditTotal || 0) + parseFloat(counterTotals.creditTotal || 0),
      totalCancelled: parseFloat(picklistTotals.cancelTotal || 0) + parseFloat(counterTotals.cancelTotal || 0),
      totalCollected: parseFloat(picklistTotals.totalCollected || 0) + parseFloat(counterTotals.totalCollected || 0) + (parseFloat(dailyExpenseAmount) || 0),
    };
  };

  const handleSubmit = async () => {
    const grandTotals = getGrandTotals();

    // Totals from 2 sections only (Picklist + Counter, ManualProducts removed)
    const finalTotalCollected = grandTotals.totalCollected;
    const finalTotalCredit = grandTotals.totalCredit;

    if (finalTotalCollected === 0 && finalTotalCredit === 0) {
      Alert.alert('Error', 'Please enter at least some collection amount');
      return;
    }

    // ========== VALIDATE COMBINED CASH DENOMINATIONS ==========
    const expectedCombinedCash = getExpectedCombinedCashTotal();
    const actualCombinedDenomination = getCombinedCashDenominationTotal();
    
    if (expectedCombinedCash > 0 && !isCombinedDenominationValid()) {
      Alert.alert(
        'Denomination Mismatch',
        `Combined cash denominations (₹${formatCurrency(actualCombinedDenomination)}) must equal the total cash amount (₹${formatCurrency(expectedCombinedCash)}).\n\nDifference: ₹${formatCurrency(Math.abs(actualCombinedDenomination - expectedCombinedCash))}\n\nPlease go to Common tab and correct the denominations.`,
        [{ text: 'OK' }]
      );
      return;
    }

    // Calculate total credit/bounce received
    const totalCreditReceived = (parseFloat(creditReceivedCash) || 0) + (parseFloat(creditReceivedCheque) || 0);
    const totalBounceReceived = (parseFloat(bounceReceivedCash) || 0) + (parseFloat(bounceReceivedCheque) || 0);

    const picklistTotals = calculateSectionTotals(picklistCollection);
    const picklistExpected = picklistCollection.expectedAmount || 0;
    const picklistVariance = picklistExpected - (picklistTotals.cancelTotal + picklistTotals.totalCollected + picklistTotals.creditTotal + (parseFloat(dailyExpenseAmount) || 0));

    Alert.alert(
      'Confirm Submission',
      `Picklist Expected: ₹${formatCurrency(picklistExpected)}\n` +
      `Counter: ₹${formatCurrency(calculateSectionTotals(counterSalesCollection).totalCollected)}\n\n` +
      `Total Cash: ₹${formatCurrency(grandTotals.totalCash)}\n` +
      `Total Cheque: ₹${formatCurrency(grandTotals.totalCheque)}\n` +
      `Total Credit: ₹${formatCurrency(finalTotalCredit)}\n` +
      `Total Cancelled: ₹${formatCurrency(grandTotals.totalCancelled)}\n\n` +
      `Credit Received: ₹${formatCurrency(totalCreditReceived)} (Cash: ₹${formatCurrency(creditReceivedCash)}, Cheque: ₹${formatCurrency(creditReceivedCheque)})\n` +
      `Bounce Received: ₹${formatCurrency(totalBounceReceived)} (Cash: ₹${formatCurrency(bounceReceivedCash)}, Cheque: ₹${formatCurrency(bounceReceivedCheque)})\n` +
      `Counter Sales: ₹${formatCurrency((parseFloat(counterSalesCollCash) || 0) + (parseFloat(counterSalesCollCheque) || 0))} (Cash: ₹${formatCurrency(counterSalesCollCash || 0)}, Cheque: ₹${formatCurrency(counterSalesCollCheque || 0)})\n` +
      `Daily Expense: ₹${formatCurrency(dailyExpenseAmount || 0)}\n` +
      `Empty Bottles: ${emptyBottlesReceived || 0}\n\n` +
      `Variance: ₹${formatCurrency(picklistVariance)}\n\n` +
      `Do you want to submit?`,
      [
        { text: 'Cancel', style: 'cancel' },
        { text: 'Submit', onPress: submitCollection },
      ]
    );
  };

  const submitCollection = async () => {
    setLoading(true);
    try {
      const grandTotals = getGrandTotals();

      // Helper to format section for API (simplified - only amounts for cheque/credit)
      const formatSection = (section, includeOrders = false) => {
        const sectionTotals = calculateSectionTotals(section);
        
        const formatted = {
          expectedAmount: section.expectedAmount,
          billDetails: section.billDetails,
          
          // Bill Cancelled Items - Include new fields for counter sale bill tracking
          // ✅ FIX: For picklist items, driver enters total directly (no price field).
          // Use item.total if available, otherwise compute from qty × price.
          // Derive price from total/qty when price is missing.
          // NOTE: total can be negative (e.g. crate returns) – use !== 0, not > 0.
          billCancelItems: section.billCancelItems.filter(item => item.productId && item.quantity).map(item => {
            const qty = parseFloat(item.quantity) || 0;
            const hasDirectTotal = item.total !== undefined && item.total !== '' && parseFloat(item.total) !== 0;
            const hasPrice = item.price !== undefined && item.price !== '' && parseFloat(item.price) > 0;
            const itemTotal = hasDirectTotal
              ? parseFloat(item.total)
              : qty * (parseFloat(item.price) || 0);
            const itemPrice = hasPrice
              ? parseFloat(item.price)
              : (qty > 0 && itemTotal > 0 ? itemTotal / qty : 0);
            return {
              productId: item.productId,
              productCode: item.productCode || '',
              productName: item.productName,
              quantity: qty,
              maxQuantity: parseFloat(item.maxQuantity) || 0,
              price: itemPrice,
              total: itemTotal,
              // Counter sale bill reference (for bill-based cancellation)
              orderId: item.orderId || null,
              orderNumber: item.orderNumber || '',
              customerName: item.customerName || '',
            };
          }),
          totalBillCancelAmount: sectionTotals.cancelTotal,
          
          // ✅ FIXED: Cash Collection Structure - matches schema expectation
          cashCollection: {
            denominations: section.denominations.filter(d => d.count !== 0).map(d => ({
              noteValue: d.denomination,    // Schema expects noteValue
              noteCount: parseInt(d.count) || 0,  // Schema expects noteCount
              totalValue: d.total || (d.denomination * (parseInt(d.count) || 0)),  // Schema expects totalValue
            })),
            coins: parseFloat(section.coins) || 0,
            totalCash: sectionTotals.cashTotal,  // ✅ Backend hook reads: cashCollection.totalCash
            collectedAt: new Date().toISOString(),
          },
          
          // Cheque Amount (simplified)
          chequeAmount: parseFloat(section.chequeAmount) || 0,
          
          // Credit Amount (simplified)
          creditAmount: parseFloat(section.creditAmount) || 0,
          
          // Variance calculation: Expected - (Cash + Cheque + Credit + BillCancel + Expense for picklist)
          // For picklist, include daily expense in variance calculation
          variance: section.expectedAmount - (
            sectionTotals.cashTotal + 
            sectionTotals.chequeTotal + 
            sectionTotals.creditTotal + 
            sectionTotals.cancelTotal +
            (section === picklistCollection ? (getTotalExpenseAmount() || parseFloat(dailyExpenseAmount) || 0) : 0)
          ),
        };
        
        // Include orders array for counter sales (with customer details)
        if (includeOrders && section.orders) {
          // ✅ FIX: Populate counter sale orders with their collection details
          // If section has collections but orders don't, distribute the section's collections
          // across orders proportionally based on their expected amounts
          const hasOrderCollections = section.orders.some(o => 
            (o.cashCollection && o.cashCollection.totalCash > 0) || 
            (o.chequeAmount > 0) || 
            (o.creditAmount > 0)
          );
          
          if (!hasOrderCollections && sectionTotals.totalCollected > 0) {
            // Section has collections but orders don't - copy section collections to first order or distribute
            formatted.orders = section.orders.map((order, index) => ({
              ...order,
              // For simplicity, if driver filled counter sales section-level,
              // copy cash collection to the order's cashCollection
              cashCollection: index === 0 ? {
                denominations: section.denominations.filter(d => d.count !== 0).map(d => ({
                  noteValue: d.denomination,
                  noteCount: parseInt(d.count) || 0,
                  totalValue: d.total || (d.denomination * (parseInt(d.count) || 0)),
                })),
                coins: parseFloat(section.coins) || 0,
                totalCash: index === 0 ? sectionTotals.cashTotal : 0,
                collectedAt: new Date().toISOString(),
              } : undefined,
              chequeAmount: index === 0 ? (parseFloat(section.chequeAmount) || 0) : 0,
              creditAmount: index === 0 ? (parseFloat(section.creditAmount) || 0) : 0,
              chequeAddedAt: new Date().toISOString(),
              creditAddedAt: new Date().toISOString(),
              onlineCollection: {
                amount: 0,
                collectedAt: new Date().toISOString(),
              },
              deliveryStatus: 'Pending',
              totalCollected: index === 0 ? sectionTotals.totalCollected : 0,
              variance: index === 0 ? (sectionTotals.totalCollected + sectionTotals.creditTotal - order.expectedAmount) : (0 - order.expectedAmount),
              // Bill Cancel Items - use order's own billCancelItems if present, otherwise section's for first order
              billCancelItems: (order.billCancelItems && order.billCancelItems.length > 0) 
                ? order.billCancelItems.filter(item => item.productId && item.quantity).map(item => ({
                    productId: item.productId,
                    productCode: item.productCode || '',
                    productName: item.productName,
                    quantity: parseFloat(item.quantity) || 0,
                    maxQuantity: parseFloat(item.maxQuantity) || 0,
                    price: parseFloat(item.price) || 0,
                    total: (parseFloat(item.quantity) || 0) * (parseFloat(item.price) || 0),
                    orderId: item.orderId || null,
                    orderNumber: item.orderNumber || '',
                    customerName: item.customerName || '',
                  }))
                : (index === 0 ? section.billCancelItems.filter(item => item.productId && item.quantity).map(item => ({
                    productId: item.productId,
                    productCode: item.productCode || '',
                    productName: item.productName,
                    quantity: parseFloat(item.quantity) || 0,
                    maxQuantity: parseFloat(item.maxQuantity) || 0,
                    price: parseFloat(item.price) || 0,
                    total: (parseFloat(item.quantity) || 0) * (parseFloat(item.price) || 0),
                    orderId: item.orderId || null,
                    orderNumber: item.orderNumber || '',
                    customerName: item.customerName || '',
                  })) : []),
              productsAdded: order.productsAdded || [],
              // Calculate totalBillCancelAmount from billCancelItems
              totalBillCancelAmount: (() => {
                const items = (order.billCancelItems && order.billCancelItems.length > 0) 
                  ? order.billCancelItems 
                  : (index === 0 ? section.billCancelItems : []);
                return items.reduce((sum, item) => sum + ((parseFloat(item.quantity) || 0) * (parseFloat(item.price) || 0)), 0);
              })(),
              totalProductsAddedAmount: 0,
              submittedAt: new Date().toISOString(),
            }));
          } else {
            // Orders already have collections, use them as-is
            formatted.orders = section.orders;
          }
        }
        
        return formatted;
      };

      const collectionData = {
        driverId: user._id,
        dispatchId: dispatch?._id || null,
        driverLoadId: driverLoad?._id || null,
        collectionDate: new Date().toISOString(),
        
        // Dispatch Type
        dispatchType: 'Combined',
        
        // ========== SEPARATE SECTIONS ==========
        picklistCollection: formatSection(picklistCollection),
        manualProductsCollection: formatSection({ denominations: [], coins: 0, chequeDetails: [], billCancelItems: [], productsAdded: [] }), // Empty for backward compatibility
        counterSalesCollection: formatSection(counterSalesCollection, true), // Include orders with customer details
        
        // ========== COMMON COLLECTION (aggregated from common fields) ==========
        commonCollection: {
          // Multiple expenses with categories (NEW)
          expenses: expenses.map(exp => ({
            category: exp.category,
            amount: parseFloat(exp.amount) || 0,
            description: exp.description || '',
            addedAt: exp.addedAt || new Date().toISOString()
          })),
          totalExpenseAmount: getTotalExpenseAmount(),
          
          // Legacy single expense (for backward compatibility)
          dailyExpenseAmount: getTotalExpenseAmount() || parseFloat(dailyExpenseAmount) || 0,
          expenseNotes: expenses.map(exp => `${exp.category}: ₹${exp.amount}${exp.description ? ` (${exp.description})` : ''}`).join('; ') || expenseNotes.trim(),
          
          emptyBottlesReceived: parseFloat(emptyBottlesReceived) || 0,
          fullCratesReturned: 0,
          emptyCratesReturned: 0,
          // Credit/Bounce Received - Now with Cash and Cheque breakdown AND Denominations
          creditReceivedCash: parseFloat(creditReceivedCash) || 0,
          creditReceivedCheque: parseFloat(creditReceivedCheque) || 0,
          totalCreditReceived: (parseFloat(creditReceivedCash) || 0) + (parseFloat(creditReceivedCheque) || 0),
          
          // ========== COMBINED CASH DENOMINATIONS ==========
          // Store the combined denominations as entered by driver (Credit Cash + Bounce Cash)
          // This is the ONLY denomination breakdown stored - no splitting to avoid rounding errors
          combinedCashDenominations: combinedCashDenominations.filter(d => d.count !== 0).map(d => ({
            noteValue: d.denomination,
            noteCount: parseInt(d.count) || 0,
            totalValue: d.total || (d.denomination * (parseInt(d.count) || 0)),
          })),
          combinedCashCoins: parseFloat(combinedCashCoins) || 0,
          combinedCashTotal: getCombinedCashDenominationTotal(),
          
          // Legacy fields - keep empty to avoid double counting
          // The amounts (creditReceivedCash, bounceReceivedCash) are already stored separately for bifurcation
          creditReceivedCashDenominations: [],
          creditReceivedCashCoins: 0,
          bounceReceivedCash: parseFloat(bounceReceivedCash) || 0,
          bounceReceivedCheque: parseFloat(bounceReceivedCheque) || 0,
          totalBounceReceived: (parseFloat(bounceReceivedCash) || 0) + (parseFloat(bounceReceivedCheque) || 0),
          bounceReceivedCashDenominations: [],
          bounceReceivedCashCoins: 0,
          // Counter Sales Collection
          counterSalesCash: parseFloat(counterSalesCollCash) || 0,
          counterSalesCheque: parseFloat(counterSalesCollCheque) || 0,
          totalCounterSales: (parseFloat(counterSalesCollCash) || 0) + (parseFloat(counterSalesCollCheque) || 0),
          creditReceivedAt: new Date().toISOString(),
          bounceReceivedAt: new Date().toISOString(),
          expenseAddedAt: new Date().toISOString(),
          bottlesAddedAt: new Date().toISOString(),
          submittedAt: new Date().toISOString(),
        },
        
        // Grand totals (from 2 sections: Picklist, Counter)
        grandTotals: {
          totalExpected: grandTotals.totalExpected,
          totalCollected: grandTotals.totalCollected,
          totalCash: grandTotals.totalCash,
          totalCheque: grandTotals.totalCheque,
          totalCredit: grandTotals.totalCredit,
          totalCancelled: grandTotals.totalCancelled,
          totalCreditReceived: (parseFloat(creditReceivedCash) || 0) + (parseFloat(creditReceivedCheque) || 0),
          totalBounceReceived: (parseFloat(bounceReceivedCash) || 0) + (parseFloat(bounceReceivedCheque) || 0),
          creditReceivedCash: parseFloat(creditReceivedCash) || 0,
          creditReceivedCheque: parseFloat(creditReceivedCheque) || 0,
          bounceReceivedCash: parseFloat(bounceReceivedCash) || 0,
          bounceReceivedCheque: parseFloat(bounceReceivedCheque) || 0,
          variance: grandTotals.totalExpected - (grandTotals.totalCancelled + grandTotals.totalCollected + grandTotals.totalCredit),
        },

        // ========== LEGACY FIELDS (backward compatibility) ==========
        // Format legacy denominations with correct field names
        denominations: [
          ...picklistCollection.denominations,
          ...counterSalesCollection.denominations,
        ].filter(d => d.count !== 0).map(d => ({
          noteValue: d.denomination,    // Schema expects noteValue
          noteCount: parseInt(d.count) || 0,  // Schema expects noteCount
          totalValue: d.total || (d.denomination * (parseInt(d.count) || 0)),  // Schema expects totalValue
        })),
        coins: (parseFloat(picklistCollection.coins) || 0) + 
               (parseFloat(counterSalesCollection.coins) || 0),
        totalCashCollected: grandTotals.totalCash,
        totalChequeReceived: grandTotals.totalCheque,
        totalOnlineReceived: 0,
        totalCreditGiven: grandTotals.totalCredit,
        // Credit/Bounce Received - Now with Cash and Cheque breakdown
        creditReceivedCash: parseFloat(creditReceivedCash) || 0,
        creditReceivedCheque: parseFloat(creditReceivedCheque) || 0,
        bounceReceivedCash: parseFloat(bounceReceivedCash) || 0,
        bounceReceivedCheque: parseFloat(bounceReceivedCheque) || 0,
        counterSalesCash: parseFloat(counterSalesCollCash) || 0,
        counterSalesCheque: parseFloat(counterSalesCollCheque) || 0,
        // ✅ FIX: Same logic as formatSection - use driver-entered total for picklist items
        // NOTE: total can be negative (e.g. crate returns) – use !== 0, not > 0.
        billCancelItems: [
          ...picklistCollection.billCancelItems,
          ...counterSalesCollection.billCancelItems,
        ].filter(item => item.productId && item.quantity).map(item => {
          const qty = parseFloat(item.quantity) || 0;
          const hasDirectTotal = item.total !== undefined && item.total !== '' && parseFloat(item.total) !== 0;
          const hasPrice = item.price !== undefined && item.price !== '' && parseFloat(item.price) > 0;
          const itemTotal = hasDirectTotal
            ? parseFloat(item.total)
            : qty * (parseFloat(item.price) || 0);
          const itemPrice = hasPrice
            ? parseFloat(item.price)
            : (qty > 0 && itemTotal > 0 ? itemTotal / qty : 0);
          return {
            productId: item.productId,
            productName: item.productName,
            quantity: qty,
            price: itemPrice,
            total: itemTotal,
            orderId: item.orderId || null,
            orderNumber: item.orderNumber || '',
            customerName: item.customerName || '',
          };
        }),
        totalBillCancelAmount: grandTotals.totalCancelled,
        dailyExpenseAmount: getTotalExpenseAmount() || parseFloat(dailyExpenseAmount) || 0,
        expenseNotes: expenses.map(exp => `${exp.category}: ₹${exp.amount}${exp.description ? ` (${exp.description})` : ''}`).join('; ') || expenseNotes.trim(),
        emptyBottlesReceived: parseFloat(emptyBottlesReceived) || 0,
        expectedCash: grandTotals.totalExpected,
        notes: notes.trim(),
      };

      console.log('[Submit] Collection V2:', JSON.stringify(collectionData, null, 2));
      console.log('[Submit] Common Fields State:', {
        creditReceivedCash,
        creditReceivedCheque,
        bounceReceivedCash,
        bounceReceivedCheque,
        dailyExpenseAmount,
        emptyBottlesReceived,
        expenseNotes,
      });
      console.log('[Submit] Common Collection Object:', JSON.stringify(collectionData.commonCollection, null, 2));

      await submitCashCollection(collectionData);
      
      // ✅ Clear saved draft on successful submission
      await clearFormDraft();
      console.log('[Submit] Draft cleared after successful submission');

      Alert.alert(
        'Success',
        'Cash collection submitted successfully!',
        [{ text: 'OK', onPress: () => navigation.goBack() }]
      );
    } catch (error) {
      console.error('Submission error:', error);
      Alert.alert(
        'Error',
        error.response?.data?.message || 'Failed to submit. Please try again.'
      );
    } finally {
      setLoading(false);
    }
  };

  const section = getCurrentSection();
  const sectionTotals = calculateSectionTotals(section);
  const grandTotals = getGrandTotals();

  const getTabColor = (tabKey) => {
    const tab = DISPATCH_TABS.find(t => t.key === tabKey);
    return tab?.color || '#000000';
  };

  // Check if current tab is Common
  const isCommonTab = activeTab === 'Common';
  
  // Get current tab index for indicator
  const currentTabIndex = DISPATCH_TABS.findIndex(t => t.key === activeTab);

  // Render Tab Bar (used both top and bottom)
  const renderTabBar = () => (
    <View style={styles.tabBar}>
      {DISPATCH_TABS.map((tab, index) => {
        const isActive = activeTab === tab.key;
        let tabTotals;
        switch(tab.key) {
          case 'Picklist': tabTotals = calculateSectionTotals(picklistCollection); break;
          case 'CounterSales': tabTotals = calculateSectionTotals(counterSalesCollection); break;
          case 'Common': tabTotals = { cashTotal: 0, chequeTotal: 0, creditTotal: 0, totalCollected: 0 }; break;
          default: tabTotals = { totalCollected: 0 };
        }

        return (
          <TouchableOpacity
            key={tab.key}
            style={[
              styles.tab,
              isActive && styles.tabActive
            ]}
            onPress={() => setActiveTab(tab.key)}
          >
            <Text style={[styles.tabLabel, isActive && styles.tabLabelActive]}>
              {tab.label}
            </Text>
            <Text style={[styles.tabAmount, isActive && styles.tabAmountActive]}>
              ₹{formatCurrency(tabTotals.totalCollected)}
            </Text>
          </TouchableOpacity>
        );
      })}
    </View>
  );

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: '#FFFFFF' }} edges={['top', 'bottom']}>
    <Animated.View style={[styles.container, { opacity: fadeAnim, transform: [{ translateY: slideAnim }] }]}>
      {/* Top Tab Bar */}
      {renderTabBar()}
      <Animated.View 
        style={[styles.swipeContainer, { transform: [{ translateX: swipeAnim }] }]}
        {...panResponder.panHandlers}
      >
        <ScrollView style={styles.scrollView} showsVerticalScrollIndicator={false}>
          {/* Expected Amount Card (not for Common tab) */}
          {!isCommonTab && (
            <View style={[styles.card, { borderLeftColor: getTabColor(activeTab), borderLeftWidth: 4 }]}>
            <Text style={styles.cardTitle}>{activeTab} Expected</Text>
            <View style={styles.expectedRow}>
              <Text style={styles.expectedLabel}>Expected Amount:</Text>
              <Text style={styles.expectedValue}>₹{formatCurrency(section.expectedAmount)}</Text>
            </View>
            {section.billDetails && section.billDetails.length > 0 && (
              <View style={styles.billsList}>
                {section.billDetails.map((bill, idx) => (
                  <View key={idx} style={styles.billItem}>
                    <Text style={styles.billNumber}>{bill.billNumber}</Text>
                    <Text style={styles.billAmount}>₹{formatCurrency(bill.billAmount || 0)}</Text>
                  </View>
                ))}
              </View>
            )}
          </View>
        )}

        {/* Cash Breakdown Display - REMOVED to prevent auto-scroll on denomination entry */}

        {/* Common Tab Header */}
        {isCommonTab && (
          <View style={[styles.card, { borderLeftColor: '#F59E0B', borderLeftWidth: 4 }]}>
            <Text style={styles.cardTitle}>Common/Mixed Collection</Text>
            <Text style={styles.subtitle}>Use this for mixed collections that don't belong to a specific dispatch type</Text>
          </View>
        )}

        {/* Cash Denominations - Hidden for Counter tab (only bill cancel matters) */}
        {!isCommonTab && activeTab !== 'CounterSales' && (
        <View style={styles.card}>
          <Text style={styles.cardTitle}>Cash Denominations</Text>
          
          {DENOMINATIONS.map((denom, index) => {
            const denominationData = section.denominations[index];
            return (
              <View key={denom.value} style={styles.denominationRow}>
                <View style={styles.denominationLabel}>
                  <Text style={styles.denominationText}>{denom.label}</Text>
                </View>
                <TextInput
                  style={[styles.denominationInput, denominationData?.count < 0 && { color: '#ef4444', borderColor: '#ef4444' }]}
                  placeholder="0"
                  keyboardType="numeric"
                  value={denominationData?.countText != null ? denominationData.countText : (denominationData?.count !== 0 && denominationData?.count != null ? denominationData.count.toString() : '')}
                  onChangeText={(text) => {
                    if (text === '' || text === '-' || /^-?\d+$/.test(text)) {
                      updateDenomination(index, text);
                    }
                  }}
                />
                <Text style={styles.denominationTotal}>
                  ₹{formatCurrency(denominationData?.total || 0)}
                </Text>
              </View>
            );
          })}
          
          {/* Coins */}
          <View style={styles.coinsSection}>
            <Text style={styles.coinsLabel}>Coins (₹1 + ₹2 + ₹5)</Text>
            <TextInput
              style={[styles.coinsInput, parseFloat(section.coins) < 0 && { color: '#ef4444', borderColor: '#ef4444' }]}
              placeholder="Enter total coins amount (use - for change)"
              keyboardType="numeric"
              value={section.coins?.toString() || ''}
              onChangeText={(text) => {
                if (text === '' || text === '-' || /^-?\d*\.?\d*$/.test(text)) {
                  updateCoins(text);
                }
              }}
            />
          </View>
          
          <View style={styles.totalRow}>
            <Text style={styles.totalLabel}>Total Cash:</Text>
            <Text style={styles.totalValue}>₹{formatCurrency(sectionTotals.cashTotal)}</Text>
          </View>
        </View>
        )}

        {/* Daily Expenses - Picklist tab */}
        {activeTab === 'Picklist' && (
        <View style={[styles.card, { borderLeftColor: '#DC2626', borderLeftWidth: 4 }]}>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
            <Text style={styles.cardTitle}>Daily Expenses</Text>
            <TouchableOpacity
              onPress={() => setShowAddExpenseModal(true)}
              style={{ backgroundColor: '#DC2626', paddingHorizontal: 24, paddingVertical: 14, borderRadius: 8 }}
            >
              <Text style={{ color: '#fff', fontSize: 16, fontWeight: '800' }}>+ Add Expense</Text>
            </TouchableOpacity>
          </View>
          {expenses.length > 0 ? (
            <View>
              {expenses.map((expense) => (
                <View
                  key={expense.id}
                  style={{
                    flexDirection: 'row',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    backgroundColor: '#FEF2F2',
                    padding: 10,
                    marginBottom: 6,
                    borderRadius: 6,
                    borderLeftWidth: 3,
                    borderLeftColor: '#DC2626'
                  }}
                >
                  <View style={{ flex: 1 }}>
                    <Text style={{ fontSize: 13, fontWeight: '600', color: '#000' }}>{expense.category}</Text>
                    {expense.description ? (
                      <Text style={{ fontSize: 11, color: '#666', marginTop: 2 }}>{expense.description}</Text>
                    ) : null}
                  </View>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                    <Text style={{ fontSize: 14, fontWeight: '700', color: '#DC2626' }}>₹{formatCurrency(expense.amount)}</Text>
                    <TouchableOpacity onPress={() => handleRemoveExpense(expense.id)} style={{ padding: 4 }}>
                      <Text style={{ color: '#EF4444', fontSize: 16, fontWeight: '700' }}>✕</Text>
                    </TouchableOpacity>
                  </View>
                </View>
              ))}
              <View style={styles.totalRow}>
                <Text style={styles.totalLabel}>Total Expenses:</Text>
                <Text style={[styles.totalValue, { color: '#DC2626' }]}>₹{formatCurrency(getTotalExpenseAmount())}</Text>
              </View>
            </View>
          ) : (
            <View style={{ backgroundColor: '#FEF2F2', padding: 16, borderRadius: 8, alignItems: 'center', borderWidth: 1, borderColor: '#FECACA' }}>
              <Text style={{ color: '#DC2626', fontSize: 13 }}>No expenses added yet</Text>
              <Text style={{ color: '#9CA3AF', fontSize: 11, marginTop: 4 }}>Tap "+ Add Expense" above to record daily expenses</Text>
            </View>
          )}
        </View>
        )}

        {/* Cheque Amount (SIMPLIFIED - only amount) - Hidden for Counter tab */}
        {!isCommonTab && activeTab !== 'CounterSales' && (
        <View style={styles.card}>
          <Text style={styles.cardTitle}>Settlement Cheque</Text>
          <Text style={styles.subtitle}>Enter total settlement cheque amount</Text>
          
          <TextInput
            style={styles.input}
            placeholder="₹0"
            keyboardType="numeric"
            value={section.chequeAmount > 0 ? section.chequeAmount.toString() : ''}
            onChangeText={updateChequeAmount}
          />
          
          {sectionTotals.chequeTotal > 0 && (
            <View style={styles.totalRow}>
              <Text style={styles.totalLabel}>Cheque Total:</Text>
              <Text style={[styles.totalValue, { color: '#3B82F6' }]}>₹{formatCurrency(sectionTotals.chequeTotal)}</Text>
            </View>
          )}
        </View>
        )}

        {/* Credit Amount (SIMPLIFIED - only amount) - Only for Picklist tab */}
        {activeTab === 'Picklist' && (
        <View style={styles.card}>
          <Text style={styles.cardTitle}>Credit Given</Text>
          <Text style={styles.subtitle}>Enter total credit amount given</Text>
          
          <TextInput
            style={styles.input}
            placeholder="₹0"
            keyboardType="numeric"
            value={section.creditAmount > 0 ? section.creditAmount.toString() : ''}
            onChangeText={updateCreditAmount}
          />
          
          {sectionTotals.creditTotal > 0 && (
            <View style={styles.totalRow}>
              <Text style={styles.totalLabel}>Credit Total:</Text>
              <Text style={[styles.totalValue, { color: '#F59E0B' }]}>₹{formatCurrency(sectionTotals.creditTotal)}</Text>
            </View>
          )}
        </View>
        )}

        {/* Bill Cancel Items - DIFFERENT UI FOR PICKLIST vs COUNTER SALES */}
        {!isCommonTab && activeTab === 'Picklist' && (
        <View style={styles.card}>
          <Text style={styles.cardTitle}>Bill Cancelled Items</Text>
          <Text style={styles.subtitle}>Products returned/cancelled for Picklist</Text>
          
          <TouchableOpacity 
            style={styles.addBtn}
            onPress={async () => {
              setShowProductSearch(true);
              if (products.length === 0) await loadProducts();
            }}
          >
            <Text style={styles.addBtnText}>+ Add Cancelled Product</Text>
          </TouchableOpacity>

          {section.billCancelItems.map(item => (
            <View key={item.id} style={styles.cancelItemCard}>
              <View style={styles.itemHeader}>
                <Text style={styles.itemName}>{item.productName}</Text>
                <TouchableOpacity onPress={() => removeBillCancelItem(item.id)}>
                  <Text style={styles.removeBtn}>✕</Text>
                </TouchableOpacity>
              </View>
              <View style={styles.itemInputs}>
                <View style={styles.inputGroup}>
                   <Text style={styles.inputLabel}>Qty (Boxes.Pcs, use - for returns)</Text>
                  <TextInput
                    style={styles.smallInput}
                     placeholder="-5 or 5.00"
                    keyboardType="decimal-pad"
                    value={item.quantity?.toString() || ''}
                    onChangeText={(val) => updateBillCancelItem(item.id, 'quantity', val)}
                  />
                </View>
                <View style={styles.inputGroup}>
                  <Text style={styles.inputLabel}>Total Amt</Text>
                  <TextInput
                    style={styles.smallInput}
                    placeholder="₹0"
                    keyboardType="decimal-pad"
                    value={item.total?.toString() || ''}
                    onChangeText={(val) => updateBillCancelItem(item.id, 'total', val)}
                  />
                </View>
              </View>
            </View>
          ))}

          {sectionTotals.cancelTotal > 0 && (
            <View style={styles.totalRow}>
              <Text style={styles.totalLabel}>Total Cancelled:</Text>
              <Text style={[styles.totalValue, { color: '#DC2626' }]}>₹{formatCurrency(sectionTotals.cancelTotal)}</Text>
            </View>
          )}
        </View>
        )}
        
        {/* Counter Sales Bill Cancel - Bill-based selection */}
        {!isCommonTab && activeTab === 'CounterSales' && (
        <View style={styles.card}>
          <Text style={styles.cardTitle}>Bill Cancelled Items</Text>
          <Text style={styles.subtitle}>Select a bill and choose products to cancel</Text>
          
          {/* Bill Selection Button */}
          <TouchableOpacity 
            style={[styles.addBtn, { backgroundColor: '#3B82F6' }]}
            onPress={() => setShowBillSelectModal(true)}
          >
            <Text style={styles.addBtnText}>
              {selectedBillForCancel 
                ? `📋 ${selectedBillForCancel.orderNumber} - ${selectedBillForCancel.customerName}` 
                : '+ Select Bill to Cancel Items'}
            </Text>
          </TouchableOpacity>
          
          {/* Show products from selected bill */}
          {selectedBillForCancel && (
            <View style={{ marginTop: 12 }}>
              <Text style={{ fontSize: 13, fontWeight: '600', color: '#374151', marginBottom: 8 }}>
                Products in {selectedBillForCancel.orderNumber}:
              </Text>
              {getProductsFromSelectedBill().map((product, idx) => {
                // Check if already added to cancel list (convert to strings for comparison)
                const productIdStr = product.productId?.toString() || product.productId;
                const orderIdStr = selectedBillForCancel.counterSaleOrderId?.toString() || selectedBillForCancel.counterSaleOrderId;
                const alreadyAdded = counterSalesCollection.billCancelItems.find(
                  item => item.productId === productIdStr && item.orderId === orderIdStr
                );
                return (
                  <View key={`product-${idx}`} style={{ 
                    flexDirection: 'row', 
                    alignItems: 'center', 
                    justifyContent: 'space-between',
                    paddingVertical: 10,
                    paddingHorizontal: 12,
                    backgroundColor: alreadyAdded ? '#FEF3C7' : '#F9FAFB',
                    borderRadius: 8,
                    marginBottom: 6,
                    borderWidth: 1,
                    borderColor: alreadyAdded ? '#F59E0B' : '#E5E7EB'
                  }}>
                    <View style={{ flex: 1 }}>
                      <Text style={{ fontSize: 14, fontWeight: '500', color: '#111827' }}>
                        {product.productName}
                      </Text>
                      <Text style={{ fontSize: 12, color: '#6B7280' }}>
                        Qty: {product.quantity} | ₹{product.pricePerUnit || 0}/unit
                      </Text>
                    </View>
                    {alreadyAdded ? (
                      <Text style={{ fontSize: 12, color: '#F59E0B', fontWeight: '600' }}>Added ✓</Text>
                    ) : (
                      <TouchableOpacity
                        style={{ 
                          backgroundColor: '#DC2626', 
                          paddingHorizontal: 12, 
                          paddingVertical: 6, 
                          borderRadius: 6 
                        }}
                        onPress={() => addBillCancelItemFromBill(product, selectedBillForCancel)}
                      >
                        <Text style={{ color: '#fff', fontSize: 12, fontWeight: '600' }}>+ Cancel</Text>
                      </TouchableOpacity>
                    )}
                  </View>
                );
              })}
            </View>
          )}
          
          {/* List of items being cancelled */}
          {counterSalesCollection.billCancelItems.length > 0 && (
            <View style={{ marginTop: 16 }}>
              <Text style={{ fontSize: 14, fontWeight: '600', color: '#DC2626', marginBottom: 8 }}>
                🗑️ Items to Cancel:
              </Text>
              {counterSalesCollection.billCancelItems.map(item => (
                <View key={item.id} style={[styles.cancelItemCard, { borderLeftColor: '#DC2626', borderLeftWidth: 3 }]}>
                  <View style={styles.itemHeader}>
                    <View>
                      <Text style={styles.itemName}>{item.productName}</Text>
                      <Text style={{ fontSize: 11, color: '#6B7280' }}>
                        Bill: {item.orderNumber} | {item.customerName}
                      </Text>
                    </View>
                    <TouchableOpacity onPress={() => removeCounterSaleBillCancelItem(item.id)}>
                      <Text style={styles.removeBtn}>✕</Text>
                    </TouchableOpacity>
                  </View>
                  <View style={styles.itemInputs}>
                    <View style={styles.inputGroup}>
                       <Text style={styles.inputLabel}>Qty (Max: {item.maxQuantity}, or -qty for return)</Text>
                      <TextInput
                        style={styles.smallInput}
                         placeholder="-5 or 5"
                        keyboardType="decimal-pad"
                        value={item.quantity?.toString() || ''}
                        onChangeText={(val) => updateCounterSaleBillCancelQty(item.id, val)}
                      />
                    </View>
                    <View style={styles.inputGroup}>
                      <Text style={styles.inputLabel}>Price</Text>
                      <Text style={[styles.smallInput, { backgroundColor: '#F3F4F6', textAlign: 'center', paddingTop: 10 }]}>
                        ₹{item.price || 0}
                      </Text>
                    </View>
                    <View style={styles.inputGroup}>
                      <Text style={styles.inputLabel}>Total</Text>
                      <Text style={styles.itemTotal}>
                        ₹{formatCurrency((parseFloat(item.quantity) || 0) * (parseFloat(item.price) || 0))}
                      </Text>
                    </View>
                  </View>
                </View>
              ))}
            </View>
          )}

          {sectionTotals.cancelTotal > 0 && (
            <View style={styles.totalRow}>
              <Text style={styles.totalLabel}>Total Cancelled:</Text>
              <Text style={[styles.totalValue, { color: '#DC2626' }]}>₹{formatCurrency(sectionTotals.cancelTotal)}</Text>
            </View>
          )}
        </View>
        )}

        {/* Section Summary */}
        <View style={[styles.card, { backgroundColor: '#F9FAFB', borderColor: '#000000', borderWidth: 2 }]}>
          <Text style={styles.cardTitle}>{activeTab} Summary</Text>
          {!isCommonTab && (
            <>
              <View style={styles.summaryRow}>
                <Text style={styles.summaryLabel}>Expected:</Text>
                <Text style={styles.summaryValue}>₹{formatCurrency(section.expectedAmount)}</Text>
              </View>
              <View style={styles.summaryRow}>
                <Text style={styles.summaryLabel}>Cancelled:</Text>
                <Text style={[styles.summaryValue, { color: '#16A34A' }]}>+₹{formatCurrency(sectionTotals.cancelTotal)}</Text>
              </View>
      
              {/* {activeTab !== 'CounterSales' && (
                <View style={styles.summaryRow}>
                  <Text style={styles.summaryLabel}>Net Expected:</Text>
                  <Text style={styles.summaryValue}>₹{formatCurrency(sectionTotals.netExpected)}</Text>
                </View>
              )} */}
              <View style={[styles.summaryRow, styles.summaryDivider]} />
            </>
          )}
          {activeTab !== 'CounterSales' && (
          <>
          <View style={styles.summaryRow}>
            <Text style={styles.summaryLabel}>Cash:</Text>
            <Text style={styles.summaryValue}>₹{formatCurrency(sectionTotals.cashTotal)}</Text>
          </View>
          <View style={styles.summaryRow}>
            <Text style={styles.summaryLabel}>Cheque:</Text>
            <Text style={styles.summaryValue}>₹{formatCurrency(sectionTotals.chequeTotal)}</Text>
          </View>
          <View style={styles.summaryRow}>
            <Text style={styles.summaryLabel}>Credit:</Text>
            <Text style={[styles.summaryValue, { color: '#F59E0B' }]}>₹{formatCurrency(sectionTotals.creditTotal)}</Text>
          </View>
          </>
          )}
          {/* Show Daily Expense in Picklist section summary */}
          {activeTab === 'Picklist' && (parseFloat(dailyExpenseAmount) || 0) > 0 && (
            <View style={styles.summaryRow}>
              <Text style={styles.summaryLabel}>Expense:</Text>
              <Text style={[styles.summaryValue, { color: '#DC2626' }]}>₹{formatCurrency(dailyExpenseAmount)}</Text>
            </View>
          )}
          {!isCommonTab && (
            <View style={[styles.summaryRow, styles.varianceRow]}>
              <Text style={styles.varianceLabel}>{activeTab === 'CounterSales' ? 'Counter Sales Total:' : 'Variance:'}</Text>
              {/* Variance = Expected - (Cancelled + Cash + Cheque + Credit + Expense) */}
              {/* Expense is only added for Picklist section since that's where expected collection comes from */}
              <Text style={[styles.varianceValue, { 
                color: activeTab === 'CounterSales'
                  ? '#16A34A'
                  : ((section.expectedAmount - (sectionTotals.cancelTotal + sectionTotals.totalCollected + sectionTotals.creditTotal + (activeTab === 'Picklist' ? (parseFloat(dailyExpenseAmount) || 0) : 0))) <= 0 ? '#16A34A' : '#DC2626') 
              }]}>
                {(section.expectedAmount - (sectionTotals.cancelTotal + sectionTotals.totalCollected + sectionTotals.creditTotal + (activeTab === 'Picklist' ? (parseFloat(dailyExpenseAmount) || 0) : 0))) > 0 && '+'}
                ₹{formatCurrency(Math.abs(section.expectedAmount - (sectionTotals.cancelTotal + sectionTotals.totalCollected + sectionTotals.creditTotal + (activeTab === 'Picklist' ? (parseFloat(dailyExpenseAmount) || 0) : 0))))}
              </Text>
            </View>
          )}
        </View>

        {/* ========== COMMON FIELDS SECTION (only on Common tab) ========== */}
        {activeTab === 'Common' && (
        <View style={[styles.card, { backgroundColor: '#FFFFFF', borderColor: '#000000', borderWidth: 2 }]}>
          <Text style={styles.cardTitle}>Common Fields (Shared Across All Sections)</Text>
          <Text style={styles.subtitle}>Credit/Bounce Received, Expenses, Bottles</Text>

          {/* ========== STEP 1: Enter Amount Inputs ========== */}
          {/* Counter Sales Collection */}
          <View style={[styles.commonFieldGroup, { backgroundColor: '#F9FAFB', borderRadius: 8, padding: 12, marginBottom: 16, borderWidth: 1, borderColor: '#D1D5DB' }]}>
            <Text style={[styles.commonFieldLabel, { color: '#000000', marginBottom: 12 }]}>
              🏪 Counter Sales Collection
            </Text>
            
            {/* Counter Sales Cash */}
            <View style={{ marginBottom: 12 }}>
              <Text style={{ fontSize: 13, fontWeight: '600', color: '#374151', marginBottom: 6 }}>Cash Amount</Text>
              <TextInput
                style={[styles.input, { borderColor: '#D1D5DB', backgroundColor: '#fff' }]}
                placeholder="₹0"
                keyboardType="numeric"
                value={counterSalesCollCash}
                onChangeText={setCounterSalesCollCash}
              />
            </View>
            
            {/* Counter Sales Cheque */}
            <View>
              <Text style={{ fontSize: 13, fontWeight: '600', color: '#374151', marginBottom: 6 }}>Cheque Amount</Text>
              <TextInput
                style={[styles.input, { borderColor: '#D1D5DB', backgroundColor: '#fff' }]}
                placeholder="₹0"
                keyboardType="numeric"
                value={counterSalesCollCheque}
                onChangeText={setCounterSalesCollCheque}
              />
            </View>
            
            <View style={[styles.totalRow, { backgroundColor: '#000000', padding: 10, borderRadius: 6, borderTopWidth: 0, marginTop: 12 }]}>
              <Text style={[styles.totalLabel, { color: '#FFFFFF', fontSize: 13 }]}>Total Counter Sales:</Text>
              <Text style={[styles.totalValue, { color: '#FFFFFF', fontSize: 15 }]}>₹{formatCurrency((parseFloat(counterSalesCollCash) || 0) + (parseFloat(counterSalesCollCheque) || 0))}</Text>
            </View>
          </View>

          {/* Credit Received - Amount Inputs Only */}
          <View style={[styles.commonFieldGroup, { backgroundColor: '#F9FAFB', borderRadius: 8, padding: 12, marginBottom: 16, borderWidth: 1, borderColor: '#D1D5DB' }]}>
            <Text style={[styles.commonFieldLabel, { color: '#000000', marginBottom: 12 }]}>
              💰 Credit Received (Previous Credit Collection)
            </Text>
            
            {/* Credit Cash Amount */}
            <View style={{ marginBottom: 12 }}>
              <Text style={{ fontSize: 13, fontWeight: '600', color: '#374151', marginBottom: 6 }}>Cash Amount</Text>
              <TextInput
                style={[styles.input, { borderColor: '#D1D5DB', backgroundColor: '#fff' }]}
                placeholder="₹0"
                keyboardType="numeric"
                value={creditReceivedCash}
                onChangeText={setCreditReceivedCash}
              />
            </View>
            
            {/* Credit Cheque Amount */}
            <View>
              <Text style={{ fontSize: 13, fontWeight: '600', color: '#374151', marginBottom: 6 }}>Cheque Amount</Text>
              <TextInput
                style={[styles.input, { borderColor: '#D1D5DB', backgroundColor: '#fff' }]}
                placeholder="₹0"
                keyboardType="numeric"
                value={creditReceivedCheque}
                onChangeText={handleSetCreditReceivedCheque}
              />
            </View>
            
            <View style={[styles.totalRow, { backgroundColor: '#000000', padding: 10, borderRadius: 6, borderTopWidth: 0, marginTop: 12 }]}>
              <Text style={[styles.totalLabel, { color: '#FFFFFF', fontSize: 13 }]}>Total Credit Received:</Text>
              <Text style={[styles.totalValue, { color: '#FFFFFF', fontSize: 15 }]}>₹{formatCurrency((parseFloat(creditReceivedCash) || 0) + (parseFloat(creditReceivedCheque) || 0))}</Text>
            </View>
          </View>

          {/* Bounce Received - Amount Inputs Only */}
          <View style={[styles.commonFieldGroup, { backgroundColor: '#F9FAFB', borderRadius: 8, padding: 12, marginBottom: 16, borderWidth: 1, borderColor: '#D1D5DB' }]}>
            <Text style={[styles.commonFieldLabel, { color: '#000000', marginBottom: 12 }]}>
              🔄 Bounce Received (Bounced Cheque Recovery)
            </Text>
            
            {/* Bounce Cash Amount */}
            <View style={{ marginBottom: 12 }}>
              <Text style={{ fontSize: 13, fontWeight: '600', color: '#374151', marginBottom: 6 }}>Cash Amount</Text>
              <TextInput
                style={[styles.input, { borderColor: '#D1D5DB', backgroundColor: '#fff' }]}
                placeholder="₹0"
                keyboardType="numeric"
                value={bounceReceivedCash}
                onChangeText={setBounceReceivedCash}
              />
            </View>
            
            {/* Bounce Cheque Amount */}
            <View>
              <Text style={{ fontSize: 13, fontWeight: '600', color: '#374151', marginBottom: 6 }}>Cheque Amount</Text>
              <TextInput
                style={[styles.input, { borderColor: '#D1D5DB', backgroundColor: '#fff' }]}
                placeholder="₹0"
                keyboardType="numeric"
                value={bounceReceivedCheque}
                onChangeText={handleSetBounceReceivedCheque}
              />
            </View>
            
            <View style={[styles.totalRow, { backgroundColor: '#000000', padding: 10, borderRadius: 6, borderTopWidth: 0, marginTop: 12 }]}>
              <Text style={[styles.totalLabel, { color: '#FFFFFF', fontSize: 13 }]}>Total Bounce Received:</Text>
              <Text style={[styles.totalValue, { color: '#FFFFFF', fontSize: 15 }]}>₹{formatCurrency((parseFloat(bounceReceivedCash) || 0) + (parseFloat(bounceReceivedCheque) || 0))}</Text>
            </View>
          </View>

          {/* ========== STEP 2: Combined Cash Denominations ========== */}
          {/* Only show if any cash amount is entered */}
          {(parseFloat(creditReceivedCash) > 0 || parseFloat(bounceReceivedCash) > 0 || parseFloat(counterSalesCollCash) > 0) && (
          <View style={[styles.commonFieldGroup, { backgroundColor: '#F9FAFB', borderRadius: 8, padding: 12, marginBottom: 16, borderWidth: 2, borderColor: '#000000' }]}>
            <Text style={[styles.commonFieldLabel, { color: '#000000', marginBottom: 8 }]}>
              💵 Cash Denominations (Combined)
            </Text>
            <Text style={{ fontSize: 12, color: '#374151', marginBottom: 12 }}>
              Total cash from Credit + Bounce + Counter Sales = ₹{formatCurrency(getExpectedCombinedCashTotal())}
            </Text>
            
            {/* Denomination Inputs */}
            {combinedCashDenominations.map((denom, index) => (
              <View key={denom.denomination} style={[styles.denominationRow, { borderLeftWidth: 3, borderLeftColor: '#000000' }]}>
                <View style={styles.denominationLabel}>
                  <Text style={[styles.denominationText, { color: '#000000' }]}>₹{denom.denomination}</Text>
                </View>
                <TextInput
                  style={[styles.denominationInput, denom.count < 0 && { color: '#ef4444', borderColor: '#ef4444' }]}
                  placeholder="0"
                  keyboardType="numeric"
                  value={denom.countText != null ? denom.countText : (denom.count !== 0 ? denom.count.toString() : '')}
                  onChangeText={(val) => {
                    if (val === '' || val === '-' || /^-?\d+$/.test(val)) {
                      updateCombinedCashDenomination(index, val);
                    }
                  }}
                />
                <Text style={[styles.denominationTotal, { color: '#000000' }]}>
                  ₹{formatCurrency(denom.total)}
                </Text>
              </View>
            ))}
            
            {/* Coins */}
            <View style={[styles.coinsSection, { borderColor: '#000000' }]}>
              <Text style={[styles.coinsLabel, { color: '#000000' }]}>Coins (₹1 + ₹2 + ₹5)</Text>
              <TextInput
                style={[styles.coinsInput, parseFloat(combinedCashCoins) < 0 && { color: '#ef4444', borderColor: '#ef4444' }]}
                placeholder="Enter total coins amount (use - for change)"
                keyboardType="numeric"
                value={combinedCashCoins !== 0 && combinedCashCoins !== '' ? combinedCashCoins.toString() : ''}
                onChangeText={(val) => {
                  if (val === '' || val === '-' || /^-?\d*\.?\d*$/.test(val)) {
                    updateCombinedCashCoins(val);
                  }
                }}
              />
            </View>
            
            {/* Denomination Total with Validation */}
            <View style={[styles.totalRow, { 
              backgroundColor: isCombinedDenominationValid() ? '#000000' : '#EF4444', 
              padding: 10, 
              borderRadius: 6, 
              borderTopWidth: 0, 
              marginTop: 8 
            }]}>
              <Text style={[styles.totalLabel, { color: '#FFFFFF', fontSize: 13 }]}>Denomination Total:</Text>
              <Text style={[styles.totalValue, { color: '#FFFFFF', fontSize: 15 }]}>₹{formatCurrency(getCombinedCashDenominationTotal())}</Text>
            </View>
            
            {/* Validation Message */}
            {!isCombinedDenominationValid() && (
              <View style={{ backgroundColor: '#FEE2E2', padding: 10, borderRadius: 6, marginTop: 8 }}>
                <Text style={{ color: '#DC2626', fontSize: 12, fontWeight: '600', textAlign: 'center' }}>
                  ⚠️ Denominations (₹{formatCurrency(getCombinedCashDenominationTotal())}) must equal Cash Total (₹{formatCurrency(getExpectedCombinedCashTotal())})
                </Text>
                <Text style={{ color: '#DC2626', fontSize: 11, textAlign: 'center', marginTop: 4 }}>
                  Difference: ₹{formatCurrency(Math.abs(getCombinedCashDenominationTotal() - getExpectedCombinedCashTotal()))}
                </Text>
              </View>
            )}
            
            {isCombinedDenominationValid() && getExpectedCombinedCashTotal() > 0 && (
              <View style={{ backgroundColor: '#DCFCE7', padding: 10, borderRadius: 6, marginTop: 8 }}>
                <Text style={{ color: '#16A34A', fontSize: 12, fontWeight: '600', textAlign: 'center' }}>
                  ✅ Denominations match the total cash amount!
                </Text>
              </View>
            )}
          </View>
          )}


        </View>
        )}

        {/* Grand Total Card - REMOVED per requirement */}

        {/* Notes - Only on Common Tab */}
        {activeTab === 'Common' && (
        <View style={styles.card}>
          <Text style={styles.cardTitle}>Additional Notes</Text>
          <TextInput
            style={[styles.input, { minHeight: 80 }]}
            placeholder="Any additional notes..."
            multiline
            value={notes}
            onChangeText={setNotes}
          />
        </View>
        )}

        {/* Submit Button - Only on Counter Sales Tab */}
        {activeTab === 'CounterSales' && (
        <>
          {/* Check if collection already submitted */}
          {(driverLoad?.collectionId || driverLoad?.collectionStatus === 'Complete' || driverLoad?.status === 'Completed') ? (
            <View style={[styles.submitButton, styles.submitButtonDisabled]}>
              <CheckCircle size={20} color="#FFFFFF" strokeWidth={2} style={{ marginRight: 8 }} />
              <Text style={styles.submitButtonText}>Collection Already Submitted</Text>
            </View>
          ) : (
            <TouchableOpacity
              style={[styles.submitButton, loading && styles.submitButtonDisabled]}
              onPress={handleSubmit}
              disabled={loading}
            >
              {loading ? (
                <ActivityIndicator color="#fff" />
              ) : (
                <>
                  <Send size={20} color="#FFFFFF" strokeWidth={2} style={{ marginRight: 8 }} />
                  <Text style={styles.submitButtonText}>Submit Collection</Text>
                </>
              )}
            </TouchableOpacity>
          )}
        </>
        )}

        {/* Next Button - Only on Picklist and Common tabs */}
        {activeTab !== 'CounterSales' && (
        <TouchableOpacity
          style={styles.nextButton}
          onPress={() => {
            const currentIndex = DISPATCH_TABS.findIndex(t => t.key === activeTab);
            if (currentIndex < DISPATCH_TABS.length - 1) {
              setActiveTab(DISPATCH_TABS[currentIndex + 1].key);
            }
          }}
        >
          <Text style={styles.nextButtonText}>
            Next: {activeTab === 'Picklist' ? 'Common' : 'Counter'}
          </Text>
          <ChevronRight size={20} color="#FFFFFF" strokeWidth={2} />
        </TouchableOpacity>
        )}

        <View style={{ height: 100 }} />
      </ScrollView>
      </Animated.View>

      {/* Product Search Modal */}
      <Modal visible={showProductSearch} animationType="slide" transparent>
        <KeyboardAvoidingView 
          behavior={Platform.OS === 'ios' ? 'padding' : 'height'} 
          style={{ flex: 1 }}
        >
        <TouchableOpacity 
          style={styles.modalOverlay} 
          activeOpacity={1} 
          onPress={() => Keyboard.dismiss()}
        >
          <View style={styles.modalContent}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>Select Product</Text>
              <TouchableOpacity onPress={() => setShowProductSearch(false)}>
                <Text style={styles.modalClose}>✕</Text>
              </TouchableOpacity>
            </View>
            <TextInput
              style={styles.searchInput}
              placeholder="Search products..."
              value={productSearch}
              onChangeText={setProductSearch}
              autoFocus
            />
            <ScrollView 
              style={styles.productList} 
              keyboardShouldPersistTaps="handled"
              showsVerticalScrollIndicator={true}
            >
              {getFilteredProducts().map((product, index) => (
                <TouchableOpacity
                  key={product._id || index}
                  style={styles.productItem}
                  onPress={() => addBillCancelItem(product)}
                >
                  <Text style={styles.productName}>{product.brandFullName || product.brand || product.name || ''}</Text>
                  {!!product.code && <Text style={styles.productCode}>Code: {product.code}</Text>}
                  {product.purchaseRate != null && <Text style={styles.productPrice}>₹{product.purchaseRate}</Text>}
                </TouchableOpacity>
              ))}
            </ScrollView>
          </View>
        </TouchableOpacity>
        </KeyboardAvoidingView>
      </Modal>
      
      {/* Bill Select Modal - For Counter Sales Bill Cancel */}
      <Modal visible={showBillSelectModal} animationType="slide" transparent>
        <View style={styles.modalOverlay}>
          <View style={styles.modalContent}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>Select Bill to Cancel Items</Text>
              <TouchableOpacity onPress={() => setShowBillSelectModal(false)}>
                <Text style={styles.modalClose}>✕</Text>
              </TouchableOpacity>
            </View>
            <Text style={{ fontSize: 13, color: '#6B7280', marginBottom: 12 }}>
              Select a counter sale bill to choose products for cancellation
            </Text>
            <ScrollView style={styles.productList}>
              {counterSalesCollection.orders?.length > 0 ? (
                counterSalesCollection.orders.map((order, index) => (
                  <TouchableOpacity
                    key={order.counterSaleOrderId?.toString() || `order-${index}`}
                    style={[
                      styles.productItem, 
                      { 
                        borderLeftWidth: 4, 
                        borderLeftColor: selectedBillForCancel?.counterSaleOrderId?.toString() === order.counterSaleOrderId?.toString() ? '#3B82F6' : '#E5E7EB',
                        backgroundColor: selectedBillForCancel?.counterSaleOrderId?.toString() === order.counterSaleOrderId?.toString() ? '#EFF6FF' : '#FFFFFF'
                      }
                    ]}
                    onPress={() => {
                      setSelectedBillForCancel(order);
                      setShowBillSelectModal(false);
                    }}
                  >
                    <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                      <View>
                        <Text style={[styles.productName, { fontSize: 15, fontWeight: '600' }]}>
                          📋 {order.orderNumber}
                        </Text>
                        <Text style={{ fontSize: 13, color: '#374151', marginTop: 2 }}>
                          {order.customerName}
                        </Text>
                        <Text style={{ fontSize: 12, color: '#6B7280', marginTop: 2 }}>
                          {order.items?.length || 0} items | ₹{order.expectedAmount || 0}
                        </Text>
                      </View>
                      <Text style={{ fontSize: 16, fontWeight: 'bold', color: '#3B82F6' }}>
                        ₹{formatCurrency(order.expectedAmount || 0)}
                      </Text>
                    </View>
                  </TouchableOpacity>
                ))
              ) : (
                <View style={{ padding: 20, alignItems: 'center' }}>
                  <Text style={{ color: '#6B7280', fontSize: 14 }}>No counter sale bills assigned</Text>
                </View>
              )}
            </ScrollView>
          </View>
        </View>
      </Modal>
      
      {/* Add Expense Modal */}
      <Modal visible={showAddExpenseModal} animationType="slide" transparent>
        <KeyboardAvoidingView 
          behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
          style={{ flex: 1 }}
        >
          <View style={[styles.modalOverlay, { justifyContent: 'flex-end' }]}>
            <View style={[styles.modalContent, { maxHeight: '85%', marginBottom: 0, borderBottomLeftRadius: 0, borderBottomRightRadius: 0 }]}>
              <View style={styles.modalHeader}>
                <Text style={styles.modalTitle}>Add Expense</Text>
                <TouchableOpacity onPress={() => {
                  setShowAddExpenseModal(false);
                  setNewExpenseCategory('Coins');
                  setNewExpenseAmount('');
                  setNewExpenseDescription('');
                }}>
                  <Text style={styles.modalClose}>✕</Text>
                </TouchableOpacity>
              </View>
            
            {/* Category Selection */}
            <Text style={{ fontSize: 13, fontWeight: '600', color: '#000', marginBottom: 8 }}>Category</Text>
            <ScrollView 
              horizontal 
              showsHorizontalScrollIndicator={false} 
              style={{ marginBottom: 16, maxHeight: 45 }}
              contentContainerStyle={{ gap: 8 }}
            >
              {EXPENSE_CATEGORIES.map((cat) => (
                <TouchableOpacity
                  key={cat}
                  onPress={() => setNewExpenseCategory(cat)}
                  style={{
                    paddingHorizontal: 12,
                    paddingVertical: 8,
                    backgroundColor: newExpenseCategory === cat ? '#000' : '#F3F4F6',
                    borderRadius: 6,
                    borderWidth: 1,
                    borderColor: newExpenseCategory === cat ? '#000' : '#E5E7EB'
                  }}
                >
                  <Text style={{ 
                    fontSize: 12, 
                    fontWeight: '600',
                    color: newExpenseCategory === cat ? '#fff' : '#374151'
                  }}>{cat}</Text>
                </TouchableOpacity>
              ))}
            </ScrollView>
            
            {/* Amount Input */}
            <Text style={{ fontSize: 13, fontWeight: '600', color: '#000', marginBottom: 8 }}>Amount (₹)</Text>
            <TextInput
              style={[styles.input, { marginBottom: 16 }]}
              placeholder="Enter amount"
              keyboardType="numeric"
              value={newExpenseAmount}
              onChangeText={setNewExpenseAmount}
              autoFocus
            />
            
            {/* Description Input */}
            <Text style={{ fontSize: 13, fontWeight: '600', color: '#000', marginBottom: 8 }}>Description (Optional)</Text>
            <TextInput
              style={[styles.input, { marginBottom: 20 }]}
              placeholder="e.g., Fuel for delivery"
              value={newExpenseDescription}
              onChangeText={setNewExpenseDescription}
            />
            
            {/* Add Button */}
            <TouchableOpacity
              onPress={handleAddExpense}
              style={{
                backgroundColor: '#000',
                paddingVertical: 14,
                borderRadius: 8,
                alignItems: 'center',
                marginBottom: Platform.OS === 'ios' ? 20 : 10
              }}
            >
              <Text style={{ color: '#fff', fontSize: 15, fontWeight: '700' }}>Add Expense</Text>
            </TouchableOpacity>
            </View>
          </View>
        </KeyboardAvoidingView>
      </Modal>
    </Animated.View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#FFFFFF',
  },
  swipeContainer: {
    flex: 1,
  },
  tabBar: {
    flexDirection: 'row',
    backgroundColor: '#FFFFFF',
    paddingHorizontal: 8,
    paddingVertical: 8,
    gap: 6,
    borderTopWidth: 2,
    borderTopColor: '#000000',
  },
  tab: {
    flex: 1,
    paddingVertical: 10,
    paddingHorizontal: 6,
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E0E0E0',
  },
  tabActive: {
    backgroundColor: '#000000',
    borderColor: '#000000',
  },
  tabLabel: {
    fontSize: 11,
    fontWeight: '700',
    color: '#666666',
    textTransform: 'uppercase',
  },
  tabLabelActive: {
    color: '#FFFFFF',
  },
  tabAmount: {
    fontSize: 10,
    color: '#999999',
    marginTop: 3,
    fontWeight: '600',
  },
  tabAmountActive: {
    color: 'rgba(255,255,255,0.8)',
  },
  scrollView: {
    flex: 1,
  },
  card: {
    backgroundColor: '#FFFFFF',
    marginHorizontal: 16,
    marginTop: 12,
    padding: 18,
    borderWidth: 1,
    borderColor: '#E5E7EB',
    borderRadius: 16,
  },
  cardTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginBottom: 12,
  },
  cardTitle: {
    fontSize: 15,
    fontWeight: '700',
    color: '#374151',
    marginBottom: 10,
  },
  subtitle: {
    fontSize: 13,
    color: '#6B7280',
    marginBottom: 14,
    lineHeight: 20,
    fontWeight: '500',
  },
  expectedRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    backgroundColor: '#F9FAFB',
    padding: 16,
    marginBottom: 12,
    borderWidth: 1,
    borderRadius: 12,
    borderColor: '#E0E0E0',
  },
  expectedLabel: {
    fontSize: 14,
    color: '#000000',
    fontWeight: '600',
  },
  expectedValue: {
    fontSize: 20,
    fontWeight: '700',
    color: '#000000',
  },
  billsList: {
    marginTop: 8,
    paddingVertical: 10,
    paddingHorizontal: 12,
    backgroundColor: '#F5F5F5',
    borderWidth: 1,
    borderColor: '#E0E0E0',
  },
  billItem: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingVertical: 6,
  },
  billNumber: {
    fontSize: 13,
    color: '#666666',
  },
  billAmount: {
    fontSize: 13,
    fontWeight: '700',
    color: '#000000',
  },
  addBtn: {
    backgroundColor: '#FFFFFF',
    padding: 14,
    alignItems: 'center',
    marginBottom: 14,
    borderWidth: 1,
    borderColor: '#000000',
    borderStyle: 'dashed',
  },
  addBtnText: {
    color: '#000000',
    fontWeight: '700',
    fontSize: 14,
  },
  cancelItemCard: {
    backgroundColor: '#F5F5F5',
    padding: 14,
    marginBottom: 10,
    borderWidth: 1,
    borderColor: '#000000',
  },
  itemHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 10,
  },
  itemName: {
    fontSize: 14,
    fontWeight: '700',
    color: '#000000',
    flex: 1,
  },
  removeBtn: {
    fontSize: 20,
    color: '#000000',
    fontWeight: 'bold',
    paddingHorizontal: 10,
  },
  itemInputs: {
    flexDirection: 'row',
    gap: 10,
  },
  inputGroup: {
    flex: 1,
  },
  inputLabel: {
    fontSize: 11,
    color: '#666666',
    marginBottom: 5,
    fontWeight: '600',
    textTransform: 'uppercase',
  },
  smallInput: {
    backgroundColor: '#FFFFFF',
    padding: 10,
    borderWidth: 1,
    borderColor: '#000000',
    fontSize: 15,
    fontWeight: '600',
    textAlign: 'center',
  },
  itemTotal: {
    fontSize: 17,
    fontWeight: '700',
    color: '#000000',
    paddingTop: 10,
  },
  denominationRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 10,
    backgroundColor: '#F5F5F5',
    padding: 12,
    borderWidth: 1,
    borderColor: '#E0E0E0',
  },
  denominationLabel: {
    flex: 1,
  },
  denominationText: {
    fontSize: 16,
    fontWeight: '700',
    color: '#000000',
  },
  denominationInput: {
    width: 72,
    borderWidth: 1,
    borderColor: '#000000',
    padding: 10,
    fontSize: 16,
    textAlign: 'center',
    backgroundColor: '#FFFFFF',
    marginRight: 12,
    fontWeight: '600',
  },
  denominationTotal: {
    fontSize: 15,
    fontWeight: '700',
    color: '#000000',
    minWidth: 75,
    textAlign: 'right',
  },
  coinsSection: {
    marginTop: 14,
    padding: 14,
    backgroundColor: '#F5F5F5',
    borderWidth: 1,
    borderColor: '#000000',
  },
  coinsLabel: {
    fontSize: 13,
    fontWeight: '700',
    color: '#000000',
    marginBottom: 10,
  },
  coinsInput: {
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#000000',
    padding: 12,
    fontSize: 16,
    fontWeight: '600',
  },
  totalRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: 14,
    paddingTop: 14,
    borderTopWidth: 2,
    borderTopColor: '#000000',
  },
  totalLabel: {
    fontSize: 16,
    fontWeight: '700',
    color: '#000000',
  },
  totalValue: {
    fontSize: 20,
    fontWeight: '700',
    color: '#000000',
  },
  input: {
    borderWidth: 1,
    borderColor: '#000000',
    padding: 14,
    fontSize: 16,
    backgroundColor: '#FFFFFF',
    fontWeight: '500',
  },
  summaryRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: 8,
  },
  summaryDivider: {
    paddingTop: 10,
    marginTop: 6,
    borderTopWidth: 1,
    borderTopColor: '#E0E0E0',
  },
  summaryLabel: {
    fontSize: 14,
    color: '#666666',
  },
  summaryValue: {
    fontSize: 15,
    fontWeight: '700',
    color: '#000000',
  },
  varianceRow: {
    backgroundColor: '#F5F5F5',
    padding: 12,
    marginTop: 10,
    borderWidth: 1,
    borderColor: '#000000',
  },
  varianceLabel: {
    fontSize: 15,
    fontWeight: '700',
    color: '#000000',
  },
  varianceValue: {
    fontSize: 17,
    fontWeight: '700',
  },
  commonFieldGroup: {
    marginBottom: 18,
  },
  commonFieldLabel: {
    fontSize: 14,
    fontWeight: '700',
    color: '#000000',
    marginBottom: 10,
  },
  grandTotalRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: 8,
  },
  grandLabel: {
    fontSize: 14,
    color: 'rgba(255,255,255,0.75)',
  },
  grandValue: {
    fontSize: 16,
    fontWeight: '700',
    color: '#FFFFFF',
  },
  submitButton: {
    backgroundColor: '#000000',
    marginHorizontal: 16,
    marginTop: 16,
    padding: 18,
    borderRadius: 12,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
  },
  submitButtonDisabled: {
    backgroundColor: '#CCCCCC',
  },
  submitButtonText: {
    color: '#FFFFFF',
    fontSize: 16,
    fontWeight: '700',
  },
  nextButton: {
    backgroundColor: '#374151',
    marginHorizontal: 16,
    marginTop: 16,
    padding: 18,
    borderRadius: 12,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
  },
  nextButtonText: {
    color: '#FFFFFF',
    fontSize: 16,
    fontWeight: '600',
    marginRight: 4,
  },
  // Modal styles
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.5)',
    justifyContent: 'flex-end',
  },
  modalContent: {
    backgroundColor: '#FFFFFF',
    padding: 20,
    maxHeight: '80%',
    borderTopWidth: 2,
    borderTopColor: '#000000',
    borderTopLeftRadius: 16,
    borderTopRightRadius: 16,
  },
  modalHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 16,
  },
  modalTitle: {
    fontSize: 18,
    fontWeight: '700',
    color: '#000000',
  },
  modalClose: {
    fontSize: 28,
    color: '#666666',
    padding: 4,
  },
  searchInput: {
    borderWidth: 1,
    borderColor: '#000000',
    padding: 14,
    fontSize: 16,
    marginBottom: 14,
    backgroundColor: '#FFFFFF',
  },
  productList: {
    flexShrink: 1,
  },
  productItem: {
    padding: 16,
    borderBottomWidth: 1,
    borderBottomColor: '#E0E0E0',
  },
  productName: {
    fontSize: 15,
    fontWeight: '700',
    color: '#000000',
  },
  productCode: {
    fontSize: 12,
    color: '#666666',
    marginTop: 3,
  },
  productPrice: {
    fontSize: 14,
    color: '#000000',
    fontWeight: '700',
    marginTop: 3,
  },
  breakdownChipsContainer: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
    marginBottom: 14,
  },
  breakdownChip: {
    backgroundColor: '#FFFFFF',
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderWidth: 1,
    borderColor: '#000000',
  },
  breakdownChipText: {
    fontSize: 14,
    fontWeight: '700',
    color: '#000000',
  },
  breakdownChipAmount: {
    fontSize: 12,
    color: '#666666',
    marginTop: 3,
    fontWeight: '600',
  },
});
