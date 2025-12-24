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
} from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { getStoredUser } from '../services/authService';
import { submitCashCollection } from '../services/cashCollectionService';

const DENOMINATIONS = [
  { value: 2000, label: '₹2000' },
  { value: 500, label: '₹500' },
  { value: 200, label: '₹200' },
  { value: 100, label: '₹100' },
  { value: 50, label: '₹50' },
  { value: 20, label: '₹20' },
  { value: 10, label: '₹10' },
];

const DISPATCH_TABS = [
  { key: 'Picklist', label: 'Picklist', color: '#3B82F6' },
  { key: 'ManualProducts', label: 'Manual', color: '#8B5CF6' },
  { key: 'CounterSales', label: 'Counter', color: '#10B981' },
  { key: 'Common', label: 'Common', color: '#F59E0B' },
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
  
  // Products for bill cancel
  const [products, setProducts] = useState([]);
  const [showProductSearch, setShowProductSearch] = useState(false);
  const [productSearch, setProductSearch] = useState('');

  // Collection sections for each dispatch type
  const [picklistCollection, setPicklistCollection] = useState(getDefaultSection());
  const [manualProductsCollection, setManualProductsCollection] = useState(getDefaultSection());
  const [counterSalesCollection, setCounterSalesCollection] = useState(getDefaultSection());
  
  // Common tab - for common fields only (not counted in grand totals)
  const [commonCollection, setCommonCollection] = useState(getDefaultSection());

  // ========== COMMON FIELDS (shared across all dispatch types) ==========
  const [dailyExpenseAmount, setDailyExpenseAmount] = useState('');
  const [expenseNotes, setExpenseNotes] = useState('');
  const [emptyBottlesReceived, setEmptyBottlesReceived] = useState('');
  const [creditReceivedAmount, setCreditReceivedAmount] = useState('');
  const [bounceReceivedAmount, setBounceReceivedAmount] = useState('');
  const [notes, setNotes] = useState('');

  // Wrapped setters with logging for debugging
  const handleSetCreditReceivedAmount = (value) => {
    console.log('[State Update] Credit Received Amount:', value);
    setCreditReceivedAmount(value);
  };
  const handleSetBounceReceivedAmount = (value) => {
    console.log('[State Update] Bounce Received Amount:', value);
    setBounceReceivedAmount(value);
  };
  const handleSetDailyExpenseAmount = (value) => {
    console.log('[State Update] Daily Expense Amount:', value);
    setDailyExpenseAmount(value);
  };
  const handleSetEmptyBottlesReceived = (value) => {
    console.log('[State Update] Empty Bottles Received:', value);
    setEmptyBottlesReceived(value);
  };

  useEffect(() => {
    loadUser();
    initializeFromDriverLoad();
    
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

    // Initialize Manual Products section
    if (driverLoad.manualProductsTotals) {
      setManualProductsCollection(prev => ({
        ...prev,
        expectedAmount: driverLoad.manualProductsTotals?.totalValue || 0,
        billDetails: driverLoad.manualProducts?.map((mp, idx) => ({
          billNumber: `MP-${idx + 1}`,
          billAmount: (mp.quantity || 0) * (mp.mrp || mp.price || 0),
          referenceId: mp.productId,
          referenceType: 'ManualProduct',
        })) || [],
      }));
    }

    // Initialize Counter Sales section with full order details
    if (driverLoad.counterSalesTotals) {
      setCounterSalesCollection(prev => ({
        ...prev,
        expectedAmount: driverLoad.counterSalesTotals?.totalAmount || 0,
        billDetails: driverLoad.counterSaleOrders?.map(order => ({
          billNumber: order.orderNumber || order._id,
          billAmount: order.totalAmount || 0,
          referenceId: order.orderId || order._id,
          referenceType: 'CounterSale',
        })) || [],
        // Store full counter sale order details for credit report
        orders: driverLoad.counterSaleOrders?.map(order => ({
          counterSaleOrderId: order.orderId || order._id,
          orderNumber: order.orderNumber,
          customerName: order.customerName || 'Counter Sale Customer',
          customerPhone: order.customerPhone || '',
          customerType: order.customerType || 'Retailer',
          expectedAmount: order.totalAmount || 0,
          items: order.items || [],
        })) || [],
      }));
    }
  };

  const loadProducts = async () => {
    try {
      const apiUrl = process.env.EXPO_PUBLIC_API_URL;
      if (!apiUrl) {
        Alert.alert('Configuration Error', 'API URL is not configured.');
        return;
      }
      
      const token = await AsyncStorage.getItem('authToken');
      if (!token) {
        Alert.alert('Authentication Error', 'Please login again.');
        return;
      }
      
      const response = await fetch(`${apiUrl}/products?limit=1000`, {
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
      case 'ManualProducts': return manualProductsCollection;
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
      case 'ManualProducts':
        setManualProductsCollection(typeof updater === 'function' ? updater : () => updater);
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
    const cancelTotal = section.billCancelItems.reduce((sum, item) => sum + ((parseFloat(item.quantity) || 0) * (parseFloat(item.price) || 0)), 0);
    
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
    const countValue = parseInt(count) || 0;
    newDenominations[index] = {
      ...newDenominations[index],
      count: countValue,
      total: parseFloat(newDenominations[index].denomination) * parseFloat(countValue),
    };
    setCurrentSection(prev => ({ ...prev, denominations: newDenominations }));
  };

  // Update coins
  const updateCoins = (value) => {
    setCurrentSection(prev => ({ ...prev, coins: parseFloat(value) || 0 }));
  };

  // Update cheque amount (only amount)
  const updateChequeAmount = (value) => {
    setCurrentSection(prev => ({ ...prev, chequeAmount: parseFloat(value) || 0 }));
  };

  // Update credit amount (only amount)
  const updateCreditAmount = (value) => {
    setCurrentSection(prev => ({ ...prev, creditAmount: parseFloat(value) || 0 }));
  };

  // Add Bill Cancel Item
  const addBillCancelItem = (product) => {
    const newItem = {
      id: Date.now(),
      productId: product._id,
      productName: product.brandFullName || product.brand || product.name,
      quantity: '',
      price: product.purchaseRate || product.mrp || '',
    };
    setCurrentSection(prev => ({
      ...prev,
      billCancelItems: [...prev.billCancelItems, newItem],
    }));
    setShowProductSearch(false);
    setProductSearch('');
  };

  // Update Bill Cancel Item
  const updateBillCancelItem = (id, field, value) => {
    const section = getCurrentSection();
    const updated = section.billCancelItems.map(item => {
      if (item.id === id) {
        return { ...item, [field]: value };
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

  // Calculate grand totals (from all 3 sections)
  const getGrandTotals = () => {
    const picklistTotals = calculateSectionTotals(picklistCollection);
    const manualTotals = calculateSectionTotals(manualProductsCollection);
    const counterTotals = calculateSectionTotals(counterSalesCollection);

    return {
      totalExpected: parseFloat(picklistCollection.expectedAmount || 0) + parseFloat(manualProductsCollection.expectedAmount || 0) + parseFloat(counterSalesCollection.expectedAmount || 0),
      totalCash: parseFloat(picklistTotals.cashTotal || 0) + parseFloat(manualTotals.cashTotal || 0) + parseFloat(counterTotals.cashTotal || 0),
      totalCheque: parseFloat(picklistTotals.chequeTotal || 0) + parseFloat(manualTotals.chequeTotal || 0) + parseFloat(counterTotals.chequeTotal || 0),
      totalCredit: parseFloat(picklistTotals.creditTotal || 0) + parseFloat(manualTotals.creditTotal || 0) + parseFloat(counterTotals.creditTotal || 0),
      totalCancelled: parseFloat(picklistTotals.cancelTotal || 0) + parseFloat(manualTotals.cancelTotal || 0) + parseFloat(counterTotals.cancelTotal || 0),
      totalCollected: parseFloat(picklistTotals.totalCollected || 0) + parseFloat(manualTotals.totalCollected || 0) + parseFloat(counterTotals.totalCollected || 0) + (parseFloat(dailyExpenseAmount) || 0),
    };
  };

  const handleSubmit = async () => {
    const grandTotals = getGrandTotals();

    // Totals from 3 sections only (no separate common section)
    const finalTotalCollected = grandTotals.totalCollected;
    const finalTotalCredit = grandTotals.totalCredit;

    if (finalTotalCollected === 0 && finalTotalCredit === 0) {
      Alert.alert('Error', 'Please enter at least some collection amount');
      return;
    }

    const variance = grandTotals.totalExpected - (grandTotals.totalCancelled + finalTotalCollected + finalTotalCredit);

    Alert.alert(
      'Confirm Submission',
      `Picklist: ₹${formatCurrency(calculateSectionTotals(picklistCollection).totalCollected)}\n` +
      `Manual: ₹${formatCurrency(calculateSectionTotals(manualProductsCollection).totalCollected)}\n` +
      `Counter: ₹${formatCurrency(calculateSectionTotals(counterSalesCollection).totalCollected)}\n\n` +
      `Total Cash: ₹${formatCurrency(grandTotals.totalCash)}\n` +
      `Total Cheque: ₹${formatCurrency(grandTotals.totalCheque)}\n` +
      `Total Credit: ₹${formatCurrency(finalTotalCredit)}\n` +
      `Total Cancelled: ₹${formatCurrency(grandTotals.totalCancelled)}\n\n` +
      `Credit Received: ₹${formatCurrency(creditReceivedAmount || 0)}\n` +
      `Bounce Received: ₹${formatCurrency(bounceReceivedAmount || 0)}\n` +
      `Daily Expense: ₹${formatCurrency(dailyExpenseAmount || 0)}\n` +
      `Empty Bottles: ${emptyBottlesReceived || 0}\n\n` +
      `Variance: ₹${formatCurrency(variance)}\n\n` +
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
          
          // Bill Cancelled Items
          billCancelItems: section.billCancelItems.filter(item => item.productId && item.quantity).map(item => ({
            productId: item.productId,
            productCode: item.productCode || '',
            productName: item.productName,
            quantity: parseFloat(item.quantity) || 0,
            price: parseFloat(item.price) || 0,
            total: (parseFloat(item.quantity) || 0) * (parseFloat(item.price) || 0),
          })),
          totalBillCancelAmount: sectionTotals.cancelTotal,
          
          // ✅ FIXED: Cash Collection Structure - matches schema expectation
          cashCollection: {
            denominations: section.denominations.filter(d => d.count > 0).map(d => ({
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
                denominations: section.denominations.filter(d => d.count > 0).map(d => ({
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
              billCancelItems: order.billCancelItems || [],
              productsAdded: order.productsAdded || [],
              totalBillCancelAmount: 0,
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
        manualProductsCollection: formatSection(manualProductsCollection),
        counterSalesCollection: formatSection(counterSalesCollection, true), // Include orders with customer details
        
        // ========== COMMON COLLECTION (aggregated from common fields) ==========
        commonCollection: {
          dailyExpenseAmount: parseFloat(dailyExpenseAmount) || 0,
          expenseNotes: expenseNotes.trim(),
          emptyBottlesReceived: parseInt(emptyBottlesReceived) || 0,
          fullCratesReturned: 0,
          emptyCratesReturned: 0,
          // Credit/Bounce Received - Store as TOTAL only, admin will bifurcate cash/cheque later
          creditReceivedCash: 0,
          creditReceivedCheque: 0,
          totalCreditReceived: parseFloat(creditReceivedAmount) || 0,
          bounceReceivedCash: 0,
          bounceReceivedCheque: 0,
          totalBounceReceived: parseFloat(bounceReceivedAmount) || 0,
          creditReceivedAt: new Date().toISOString(),
          bounceReceivedAt: new Date().toISOString(),
          expenseAddedAt: new Date().toISOString(),
          bottlesAddedAt: new Date().toISOString(),
          submittedAt: new Date().toISOString(),
        },
        
        // Grand totals (from 3 sections: Picklist, Manual, Counter)
        grandTotals: {
          totalExpected: grandTotals.totalExpected,
          totalCollected: grandTotals.totalCollected,
          totalCash: grandTotals.totalCash,
          totalCheque: grandTotals.totalCheque,
          totalCredit: grandTotals.totalCredit,
          totalCancelled: grandTotals.totalCancelled,
          totalCreditReceived: parseFloat(creditReceivedAmount) || 0,
          totalBounceReceived: parseFloat(bounceReceivedAmount) || 0,
          variance: grandTotals.totalExpected - (grandTotals.totalCancelled + grandTotals.totalCollected + grandTotals.totalCredit),
        },

        // ========== LEGACY FIELDS (backward compatibility) ==========
        // Format legacy denominations with correct field names
        denominations: [
          ...picklistCollection.denominations,
          ...manualProductsCollection.denominations,
          ...counterSalesCollection.denominations,
        ].filter(d => d.count > 0).map(d => ({
          noteValue: d.denomination,    // Schema expects noteValue
          noteCount: parseInt(d.count) || 0,  // Schema expects noteCount
          totalValue: d.total || (d.denomination * (parseInt(d.count) || 0)),  // Schema expects totalValue
        })),
        coins: (parseFloat(picklistCollection.coins) || 0) + 
               (parseFloat(manualProductsCollection.coins) || 0) + 
               (parseFloat(counterSalesCollection.coins) || 0),
        totalCashCollected: grandTotals.totalCash,
        totalChequeReceived: grandTotals.totalCheque,
        totalOnlineReceived: 0,
        totalCreditGiven: grandTotals.totalCredit,
        // Credit/Bounce Received - Store as TOTAL only, admin bifurcates later
        creditReceivedCash: 0,
        creditReceivedCheque: 0,
        bounceReceivedCash: 0,
        bounceReceivedCheque: 0,
        billCancelItems: [
          ...picklistCollection.billCancelItems,
          ...manualProductsCollection.billCancelItems,
          ...counterSalesCollection.billCancelItems,
        ].filter(item => item.productId && item.quantity).map(item => ({
          productId: item.productId,
          productName: item.productName,
          quantity: parseFloat(item.quantity) || 0,
          price: parseFloat(item.price) || 0,
          total: (parseFloat(item.quantity) || 0) * (parseFloat(item.price) || 0),
        })),
        totalBillCancelAmount: grandTotals.totalCancelled,
        dailyExpenseAmount: parseFloat(dailyExpenseAmount) || 0,
        expenseNotes: expenseNotes.trim(),
        emptyBottlesReceived: parseInt(emptyBottlesReceived) || 0,
        expectedCash: grandTotals.totalExpected,
        notes: notes.trim(),
      };

      console.log('[Submit] Collection V2:', JSON.stringify(collectionData, null, 2));
      console.log('[Submit] Common Fields State:', {
        creditReceivedAmount,
        bounceReceivedAmount,
        dailyExpenseAmount,
        emptyBottlesReceived,
        expenseNotes,
      });
      console.log('[Submit] Common Collection Object:', JSON.stringify(collectionData.commonCollection, null, 2));

      await submitCashCollection(collectionData);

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
    return tab?.color || '#3B82F6';
  };

  // Check if current tab is Common
  const isCommonTab = activeTab === 'Common';

  return (
    <Animated.View style={[styles.container, { opacity: fadeAnim, transform: [{ translateY: slideAnim }] }]}>
      {/* Tab Bar */}
      <View style={styles.tabBar}>
        {DISPATCH_TABS.map(tab => {
          const isActive = activeTab === tab.key;
          let tabTotals;
          switch(tab.key) {
            case 'Picklist': tabTotals = calculateSectionTotals(picklistCollection); break;
            case 'ManualProducts': tabTotals = calculateSectionTotals(manualProductsCollection); break;
            case 'CounterSales': tabTotals = calculateSectionTotals(counterSalesCollection); break;
            case 'Common': tabTotals = { cashTotal: 0, chequeTotal: 0, creditTotal: 0, totalCollected: 0 }; break;
            default: tabTotals = { totalCollected: 0 };
          }

          return (
            <TouchableOpacity
              key={tab.key}
              style={[
                styles.tab,
                isActive && { backgroundColor: tab.color, borderBottomColor: tab.color }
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

      <ScrollView style={styles.scrollView}>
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

        {/* Cash Breakdown Display */}
        {sectionTotals.cashTotal > 0 && (
          <View style={[styles.card, { backgroundColor: '#E0F2FE', borderColor: '#0EA5E9', borderWidth: 1 }]}>
            <Text style={styles.cardTitle}>💰 Cash Breakdown</Text>
            <View style={styles.breakdownChipsContainer}>
              {section.denominations.map((denom, index) => {
                if (denom.count > 0) {
                  return (
                    <View key={denom.denomination} style={styles.breakdownChip}>
                      <Text style={styles.breakdownChipText}>₹{denom.denomination} ×{denom.count}</Text>
                      <Text style={styles.breakdownChipAmount}>(₹{formatCurrency(denom.total)})</Text>
                    </View>
                  );
                }
                return null;
              })}
              {parseFloat(section.coins) > 0 && (
                <View style={styles.breakdownChip}>
                  <Text style={styles.breakdownChipText}>Coins</Text>
                  <Text style={styles.breakdownChipAmount}>(₹{formatCurrency(section.coins)})</Text>
                </View>
              )}
            </View>
            <View style={styles.totalRow}>
              <Text style={styles.totalLabel}>Total Cash:</Text>
              <Text style={styles.totalValue}>₹{formatCurrency(sectionTotals.cashTotal)}</Text>
            </View>
          </View>
        )}

        {/* Common Tab Header */}
        {isCommonTab && (
          <View style={[styles.card, { borderLeftColor: '#F59E0B', borderLeftWidth: 4 }]}>
            <Text style={styles.cardTitle}>Common/Mixed Collection</Text>
            <Text style={styles.subtitle}>Use this for mixed collections that don't belong to a specific dispatch type</Text>
          </View>
        )}

        {/* Bill Cancel Items */}
        {!isCommonTab && (
        <View style={styles.card}>
          <Text style={styles.cardTitle}>Bill Cancelled Items</Text>
          <Text style={styles.subtitle}>Products returned/cancelled for {activeTab}</Text>
          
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
                  <Text style={styles.inputLabel}>Qty</Text>
                  <TextInput
                    style={styles.smallInput}
                    placeholder="0"
                    keyboardType="numeric"
                    value={item.quantity?.toString() || ''}
                    onChangeText={(val) => updateBillCancelItem(item.id, 'quantity', val)}
                  />
                </View>
                <View style={styles.inputGroup}>
                  <Text style={styles.inputLabel}>Price</Text>
                  <TextInput
                    style={styles.smallInput}
                    placeholder="₹0"
                    keyboardType="numeric"
                    value={item.price?.toString() || ''}
                    onChangeText={(val) => updateBillCancelItem(item.id, 'price', val)}
                  />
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

          {sectionTotals.cancelTotal > 0 && (
            <View style={styles.totalRow}>
              <Text style={styles.totalLabel}>Total Cancelled:</Text>
              <Text style={[styles.totalValue, { color: '#DC2626' }]}>₹{formatCurrency(sectionTotals.cancelTotal)}</Text>
            </View>
          )}
        </View>
        )}

        {/* Cash Denominations */}
        {!isCommonTab && (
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
                  style={styles.denominationInput}
                  placeholder="0"
                  keyboardType="number-pad"
                  value={denominationData?.count > 0 ? denominationData.count.toString() : ''}
                  onChangeText={(text) => updateDenomination(index, text)}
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
              style={styles.coinsInput}
              placeholder="Enter total coins amount"
              keyboardType="numeric"
              value={section.coins?.toString() || ''}
              onChangeText={updateCoins}
            />
          </View>
          
          <View style={styles.totalRow}>
            <Text style={styles.totalLabel}>Total Cash:</Text>
            <Text style={styles.totalValue}>₹{formatCurrency(sectionTotals.cashTotal)}</Text>
          </View>
        </View>
        )}

        {/* Cheque Amount (SIMPLIFIED - only amount) */}
        {!isCommonTab && (
        <View style={styles.card}>
          <Text style={styles.cardTitle}>Cheque Received</Text>
          <Text style={styles.subtitle}>Enter total cheque amount received</Text>
          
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

        {/* Credit Amount (SIMPLIFIED - only amount) */}
        {!isCommonTab && (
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

        {/* Section Summary */}
        <View style={[styles.card, { backgroundColor: '#F0F9FF', borderColor: getTabColor(activeTab), borderWidth: 2 }]}>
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
              <View style={styles.summaryRow}>
                <Text style={styles.summaryLabel}>Net Expected:</Text>
                <Text style={styles.summaryValue}>₹{formatCurrency(sectionTotals.netExpected)}</Text>
              </View>
              <View style={[styles.summaryRow, styles.summaryDivider]} />
            </>
          )}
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
          {!isCommonTab && (
            <View style={[styles.summaryRow, styles.varianceRow]}>
              <Text style={styles.varianceLabel}>Variance:</Text>
              <Text style={[styles.varianceValue, { 
                color: (section.expectedAmount - (sectionTotals.cancelTotal + sectionTotals.totalCollected + sectionTotals.creditTotal)) <= 0 ? '#16A34A' : '#DC2626' 
              }]}>
                {(section.expectedAmount - (sectionTotals.cancelTotal + sectionTotals.totalCollected + sectionTotals.creditTotal)) <= 0 ? '' : '+'}
                ₹{formatCurrency(Math.abs(section.expectedAmount - (sectionTotals.cancelTotal + sectionTotals.totalCollected + sectionTotals.creditTotal)))}
              </Text>
            </View>
          )}
        </View>

        {/* ========== COMMON FIELDS SECTION (only on Common tab) ========== */}
        {activeTab === 'Common' && (
        <View style={[styles.card, { backgroundColor: '#FFFBEB', borderColor: '#F59E0B', borderWidth: 2 }]}>
          <Text style={styles.cardTitle}>Common Fields (Shared Across All Sections)</Text>
          <Text style={styles.subtitle}>Credit/Bounce Received, Expenses, Bottles</Text>

          {/* Credit Received */}
          <View style={styles.commonFieldGroup}>
            <Text style={styles.commonFieldLabel}>Credit Received (Previous Credit Collection)</Text>
            <TextInput
              style={styles.input}
              placeholder="₹0"
              keyboardType="numeric"
              value={creditReceivedAmount}
              onChangeText={handleSetCreditReceivedAmount}
            />
          </View>

          {/* Bounce Received */}
          <View style={styles.commonFieldGroup}>
            <Text style={styles.commonFieldLabel}>Bounce Received (Bounced Cheque Recovery)</Text>
            <TextInput
              style={styles.input}
              placeholder="₹0"
              keyboardType="numeric"
              value={bounceReceivedAmount}
              onChangeText={handleSetBounceReceivedAmount}
            />
          </View>

          {/* Daily Expense */}
          <View style={styles.commonFieldGroup}>
            <Text style={styles.commonFieldLabel}>Daily Expense</Text>
            <TextInput
              style={styles.input}
              placeholder="₹0"
              keyboardType="numeric"
              value={dailyExpenseAmount}
              onChangeText={handleSetDailyExpenseAmount}
            />
            <TextInput
              style={[styles.input, { marginTop: 8 }]}
              placeholder="Expense notes (optional)"
              value={expenseNotes}
              onChangeText={setExpenseNotes}
            />
          </View>

          {/* Empty Bottles */}
          <View style={styles.commonFieldGroup}>
            <Text style={styles.commonFieldLabel}>Empty Bottles Received</Text>
            <TextInput
              style={styles.input}
              placeholder="0 bottles"
              keyboardType="numeric"
              value={emptyBottlesReceived}
              onChangeText={handleSetEmptyBottlesReceived}
            />
          </View>
        </View>
        )}

        {/* Grand Total Card */}
        <View style={[styles.card, { backgroundColor: '#000' }]}>
          <Text style={[styles.cardTitle, { color: '#fff' }]}>Grand Total</Text>
          
          <View style={styles.grandTotalRow}>
            <Text style={styles.grandLabel}>Total Expected:</Text>
            <Text style={styles.grandValue}>₹{formatCurrency(grandTotals.totalExpected)}</Text>
          </View>
          <View style={styles.grandTotalRow}>
            <Text style={styles.grandLabel}>Total Cancelled:</Text>
            <Text style={[styles.grandValue, { color: '#86EFAC' }]}>+₹{formatCurrency(grandTotals.totalCancelled)}</Text>
          </View>
          <View style={[styles.grandTotalRow, { borderTopWidth: 1, borderTopColor: '#374151', paddingTop: 8, marginTop: 8 }]}>
            <Text style={styles.grandLabel}>Total Cash:</Text>
            <Text style={styles.grandValue}>₹{formatCurrency(grandTotals.totalCash)}</Text>
          </View>
          <View style={styles.grandTotalRow}>
            <Text style={styles.grandLabel}>Total Cheque:</Text>
            <Text style={styles.grandValue}>₹{formatCurrency(grandTotals.totalCheque)}</Text>
          </View>
          <View style={styles.grandTotalRow}>
            <Text style={styles.grandLabel}>Total Credit:</Text>
            <Text style={[styles.grandValue, { color: '#FCD34D' }]}>₹{formatCurrency(grandTotals.totalCredit)}</Text>
          </View>
          <View style={styles.grandTotalRow}>
            <Text style={styles.grandLabel}>Credit Received:</Text>
            <Text style={[styles.grandValue, { color: '#86EFAC' }]}>₹{formatCurrency(creditReceivedAmount || 0)}</Text>
          </View>
          <View style={styles.grandTotalRow}>
            <Text style={styles.grandLabel}>Bounce Received:</Text>
            <Text style={[styles.grandValue, { color: '#86EFAC' }]}>₹{formatCurrency(bounceReceivedAmount || 0)}</Text>
          </View>
          <View style={styles.grandTotalRow}>
            <Text style={styles.grandLabel}>Daily Expense:</Text>
            <Text style={[styles.grandValue, { color: '#FCA5A5' }]}>₹{formatCurrency(dailyExpenseAmount || 0)}</Text>
          </View>
          <View style={[styles.grandTotalRow, { backgroundColor: '#16A34A', padding: 12, borderRadius: 8, marginTop: 8 }]}>
            <Text style={[styles.grandLabel, { fontWeight: 'bold', fontSize: 16 }]}>Total Collected:</Text>
            <Text style={[styles.grandValue, { fontSize: 20, fontWeight: 'bold' }]}>
              ₹{formatCurrency(grandTotals.totalCollected)}
            </Text>
          </View>
        </View>

        {/* Notes */}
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

        {/* Submit Button */}
        <TouchableOpacity
          style={[styles.submitButton, loading && styles.submitButtonDisabled]}
          onPress={handleSubmit}
          disabled={loading}
        >
          {loading ? (
            <ActivityIndicator color="#fff" />
          ) : (
            <Text style={styles.submitButtonText}>Submit Cash Collection</Text>
          )}
        </TouchableOpacity>

        <View style={{ height: 50 }} />
      </ScrollView>

      {/* Product Search Modal */}
      <Modal visible={showProductSearch} animationType="slide" transparent>
        <View style={styles.modalOverlay}>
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
            <ScrollView style={styles.productList}>
              {getFilteredProducts().map((product, index) => (
                <TouchableOpacity
                  key={product._id || index}
                  style={styles.productItem}
                  onPress={() => addBillCancelItem(product)}
                >
                  <Text style={styles.productName}>{product.brandFullName || product.brand || product.name}</Text>
                  {product.code && <Text style={styles.productCode}>Code: {product.code}</Text>}
                  {product.purchaseRate && <Text style={styles.productPrice}>₹{product.purchaseRate}</Text>}
                </TouchableOpacity>
              ))}
            </ScrollView>
          </View>
        </View>
      </Modal>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#F3F4F6',
  },
  tabBar: {
    flexDirection: 'row',
    backgroundColor: '#fff',
    elevation: 4,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 4,
  },
  tab: {
    flex: 1,
    paddingVertical: 10,
    alignItems: 'center',
    borderBottomWidth: 3,
    borderBottomColor: 'transparent',
  },
  tabLabel: {
    fontSize: 10,
    fontWeight: '600',
    color: '#6B7280',
  },
  tabLabelActive: {
    color: '#fff',
  },
  tabAmount: {
    fontSize: 9,
    color: '#9CA3AF',
    marginTop: 2,
  },
  tabAmountActive: {
    color: '#fff',
  },
  scrollView: {
    flex: 1,
  },
  card: {
    backgroundColor: '#fff',
    margin: 12,
    marginBottom: 8,
    borderRadius: 12,
    padding: 16,
    elevation: 2,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.1,
    shadowRadius: 2,
  },
  cardTitle: {
    fontSize: 16,
    fontWeight: 'bold',
    color: '#111827',
    marginBottom: 12,
  },
  subtitle: {
    fontSize: 13,
    color: '#6B7280',
    marginBottom: 12,
  },
  expectedRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: 8,
  },
  expectedLabel: {
    fontSize: 14,
    color: '#374151',
  },
  expectedValue: {
    fontSize: 18,
    fontWeight: 'bold',
    color: '#16A34A',
  },
  billsList: {
    marginTop: 8,
    padding: 8,
    backgroundColor: '#F9FAFB',
    borderRadius: 8,
  },
  billItem: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingVertical: 4,
  },
  billNumber: {
    fontSize: 13,
    color: '#6B7280',
  },
  billAmount: {
    fontSize: 13,
    fontWeight: '600',
    color: '#374151',
  },
  addBtn: {
    backgroundColor: '#DC2626',
    padding: 12,
    borderRadius: 8,
    alignItems: 'center',
    marginBottom: 12,
  },
  addBtnText: {
    color: '#fff',
    fontWeight: 'bold',
    fontSize: 14,
  },
  cancelItemCard: {
    backgroundColor: '#FEF2F2',
    padding: 12,
    borderRadius: 8,
    marginBottom: 8,
    borderWidth: 1,
    borderColor: '#FCA5A5',
  },
  itemHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 8,
  },
  itemName: {
    fontSize: 14,
    fontWeight: '600',
    color: '#111827',
    flex: 1,
  },
  removeBtn: {
    fontSize: 18,
    color: '#DC2626',
    fontWeight: 'bold',
    paddingHorizontal: 8,
  },
  itemInputs: {
    flexDirection: 'row',
    gap: 8,
  },
  inputGroup: {
    flex: 1,
  },
  inputLabel: {
    fontSize: 11,
    color: '#6B7280',
    marginBottom: 4,
  },
  smallInput: {
    backgroundColor: '#fff',
    padding: 8,
    borderRadius: 6,
    borderWidth: 1,
    borderColor: '#D1D5DB',
    fontSize: 14,
  },
  itemTotal: {
    fontSize: 16,
    fontWeight: 'bold',
    color: '#DC2626',
    paddingTop: 8,
  },
  denominationRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 8,
    backgroundColor: '#F9FAFB',
    padding: 10,
    borderRadius: 8,
  },
  denominationLabel: {
    flex: 1,
  },
  denominationText: {
    fontSize: 15,
    fontWeight: '600',
    color: '#111827',
  },
  denominationInput: {
    width: 70,
    borderWidth: 1,
    borderColor: '#D1D5DB',
    borderRadius: 6,
    padding: 8,
    fontSize: 14,
    textAlign: 'center',
    backgroundColor: '#fff',
    marginRight: 10,
  },
  denominationTotal: {
    fontSize: 14,
    fontWeight: '600',
    color: '#16A34A',
    minWidth: 70,
    textAlign: 'right',
  },
  coinsSection: {
    marginTop: 12,
    padding: 12,
    backgroundColor: '#FEF3C7',
    borderRadius: 8,
  },
  coinsLabel: {
    fontSize: 13,
    fontWeight: '600',
    color: '#92400E',
    marginBottom: 8,
  },
  coinsInput: {
    backgroundColor: '#fff',
    borderWidth: 1,
    borderColor: '#D1D5DB',
    borderRadius: 6,
    padding: 10,
    fontSize: 14,
  },
  totalRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginTop: 12,
    paddingTop: 12,
    borderTopWidth: 2,
    borderTopColor: '#E5E7EB',
  },
  totalLabel: {
    fontSize: 16,
    fontWeight: 'bold',
    color: '#111827',
  },
  totalValue: {
    fontSize: 18,
    fontWeight: 'bold',
    color: '#16A34A',
  },
  input: {
    borderWidth: 1,
    borderColor: '#D1D5DB',
    borderRadius: 8,
    padding: 12,
    fontSize: 16,
    backgroundColor: '#fff',
  },
  summaryRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: 6,
  },
  summaryDivider: {
    paddingTop: 8,
    marginTop: 4,
    borderTopWidth: 1,
    borderTopColor: '#D1D5DB',
  },
  summaryLabel: {
    fontSize: 14,
    color: '#374151',
  },
  summaryValue: {
    fontSize: 14,
    fontWeight: '600',
    color: '#111827',
  },
  varianceRow: {
    backgroundColor: '#F0F9FF',
    padding: 10,
    borderRadius: 6,
    marginTop: 8,
  },
  varianceLabel: {
    fontSize: 15,
    fontWeight: 'bold',
    color: '#111827',
  },
  varianceValue: {
    fontSize: 16,
    fontWeight: 'bold',
  },
  commonFieldGroup: {
    marginBottom: 16,
  },
  commonFieldLabel: {
    fontSize: 14,
    fontWeight: '600',
    color: '#92400E',
    marginBottom: 8,
  },
  grandTotalRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: 6,
  },
  grandLabel: {
    fontSize: 14,
    color: '#D1D5DB',
  },
  grandValue: {
    fontSize: 15,
    fontWeight: '600',
    color: '#fff',
  },
  submitButton: {
    backgroundColor: '#000',
    margin: 12,
    padding: 16,
    borderRadius: 12,
    alignItems: 'center',
  },
  submitButtonDisabled: {
    backgroundColor: '#9CA3AF',
  },
  submitButtonText: {
    color: '#fff',
    fontSize: 16,
    fontWeight: 'bold',
  },
  // Modal styles
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.5)',
    justifyContent: 'flex-end',
  },
  modalContent: {
    backgroundColor: '#fff',
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    padding: 16,
    maxHeight: '80%',
  },
  modalHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 12,
  },
  modalTitle: {
    fontSize: 18,
    fontWeight: 'bold',
    color: '#111827',
  },
  modalClose: {
    fontSize: 24,
    color: '#6B7280',
    padding: 4,
  },
  searchInput: {
    borderWidth: 1,
    borderColor: '#D1D5DB',
    borderRadius: 8,
    padding: 12,
    fontSize: 16,
    marginBottom: 12,
  },
  productList: {
    maxHeight: 400,
  },
  productItem: {
    padding: 14,
    borderBottomWidth: 1,
    borderBottomColor: '#E5E7EB',
  },
  productName: {
    fontSize: 15,
    fontWeight: '600',
    color: '#111827',
  },
  productCode: {
    fontSize: 12,
    color: '#6B7280',
    marginTop: 2,
  },
  productPrice: {
    fontSize: 13,
    color: '#16A34A',
    fontWeight: '600',
    marginTop: 2,
  },
  breakdownChipsContainer: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginBottom: 12,
  },
  breakdownChip: {
    backgroundColor: '#fff',
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderWidth: 1,
    borderColor: '#0EA5E9',
  },
  breakdownChipText: {
    fontSize: 14,
    fontWeight: 'bold',
    color: '#0369A1',
  },
  breakdownChipAmount: {
    fontSize: 12,
    color: '#0EA5E9',
    marginTop: 2,
  },
});
