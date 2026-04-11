import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  TextInput,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  Alert,
  ActivityIndicator,
} from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { getStoredUser } from '../services/authService';
import { submitCashCollection } from '../services/cashCollectionService';
import { API_URL } from '../services/api';

const DENOMINATIONS = [
  { value: 2000, label: '₹2000' },
  { value: 500, label: '₹500' },
  { value: 200, label: '₹200' },
  { value: 100, label: '₹100' },
  { value: 50, label: '₹50' },
  { value: 20, label: '₹20' },
  { value: 10, label: '₹10' },
];

export default function CashCollectionScreen({ route, navigation }) {
  const { dispatch, driverLoad } = route.params || {};
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(false);

  // Cash denominations
  const [denominations, setDenominations] = useState(
    DENOMINATIONS.map(d => ({ noteValue: d.value, noteCount: 0, totalValue: 0 }))
  );

  // Payment details
  const [totalCashReceived, setTotalCashReceived] = useState(0);
  const [totalChequeReceived, setTotalChequeReceived] = useState(0);
  const [totalOnlineReceived, setTotalOnlineReceived] = useState(0);
  const [totalCreditGiven, setTotalCreditGiven] = useState(0);
  
  // NEW FIELDS
  const [creditReceivedCash, setCreditReceivedCash] = useState('');
  const [creditReceivedCheque, setCreditReceivedCheque] = useState('');
  const [bounceReceivedCash, setBounceReceivedCash] = useState('');
  const [bounceReceivedCheque, setBounceReceivedCheque] = useState('');
  const [counterSalesCash, setCounterSalesCash] = useState('');
  const [counterSalesCheque, setCounterSalesCheque] = useState('');
  const [emptyBottlesReceived, setEmptyBottlesReceived] = useState('');
  const [coins, setCoins] = useState(''); // Single field for all coins (₹1, ₹2, ₹5)
  
  // NEW FIELDS - Daily Expense
  const [dailyExpenseAmount, setDailyExpenseAmount] = useState('');
  const [expenseNotes, setExpenseNotes] = useState('');
  
  // Bill Cancel Items with Product Search
  const [billCancelItems, setBillCancelItems] = useState([]);
  const [totalBillCancelAmount, setTotalBillCancelAmount] = useState(0);
  const [productSearch, setProductSearch] = useState('');
  const [showProductSearch, setShowProductSearch] = useState(false);
  const [products, setProducts] = useState([]);
  
  const [expectedCash, setExpectedCash] = useState('');
  const [notes, setNotes] = useState('');

  // Calculated values
  const [totalCashFromDenominations, setTotalCashFromDenominations] = useState(0);
  const [totalReceived, setTotalReceived] = useState(0);
  const [variance, setVariance] = useState(0);

  useEffect(() => {
    loadUser();
    // Don't load products on mount - load when user opens product search
    // This prevents errors if API is not reachable on app start
    // Set expected cash from driver load grand totals or dispatch stock value
    if (driverLoad?.grandTotals?.totalExpectedCollection) {
      setExpectedCash(driverLoad.grandTotals.totalExpectedCollection.toString());
    } else if (driverLoad?.totalValue) {
      setExpectedCash(driverLoad.totalValue.toString());
    } else if (dispatch?.totalStockValue) {
      setExpectedCash(dispatch.totalStockValue.toString());
    }
  }, []);

  useEffect(() => {
    calculateTotals();
  }, [denominations, coins, totalChequeReceived, totalOnlineReceived, totalCreditGiven, expectedCash]);

  const loadUser = async () => {
    const userData = await getStoredUser();
    setUser(userData);
  };

  const loadProducts = async () => {
    try {
      // Get auth token
      const token = await AsyncStorage.getItem('authToken');
      if (!token) {
        Alert.alert('Authentication Error', 'Please login again to load products.');
        return;
      }
      
      // Load products from products endpoint with authentication
      const response = await fetch(`${API_URL}/products?limit=1000`, {
        method: 'GET',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${token}`,
        },
      });
      
      if (!response.ok) {
        throw new Error(`HTTP error! status: ${response.status}`);
      }
      
      const data = await response.json();
      if (data.success) {
        // Handle both paginated and non-paginated responses
        const productsList = data.data?.products || data.data || [];
        console.log('Raw API response:', JSON.stringify(data).substring(0, 500));
        console.log('First product:', productsList[0]);
        setProducts(productsList);
        console.log('Products loaded:', productsList.length);
      } else {
        Alert.alert('Error', 'Failed to load products. Please try again.');
      }
    } catch (error) {
      console.error('Error loading products:', error);
      Alert.alert(
        'Network Error',
        'Unable to load products. Please check:\n\n1. Backend server is running\n2. .env file has correct API URL (no spaces)\n3. Your device is on the same network\n\nYou can still submit collection without products.',
        [{ text: 'OK' }]
      );
    }
  };

  const addCancelledItem = (product) => {
    const name = (product.brandFullName || product.brand || '').toLowerCase();
    const isCrate = name.includes('crate');
    const newItem = {
      id: Date.now(),
      productId: product._id,
      productName: product.brandFullName || product.brand,
      isCrate,
      quantity: '',
      price: product.purchaseRate || '',
      total: 0
    };
    setBillCancelItems([...billCancelItems, newItem]);
    setShowProductSearch(false);
    setProductSearch('');
  };

  const updateCancelledItem = (id, field, value) => {
    const updated = billCancelItems.map(item => {
      if (item.id === id) {
        const updatedItem = { ...item, [field]: value };
        if (field === 'quantity' || field === 'price') {
          const qty = parseFloat(field === 'quantity' ? value : item.quantity) || 0;
          // For crates, price can be negative (e.g. '-20')
          const rawPrice = field === 'price' ? value : item.price;
          const price = item.isCrate ? (parseFloat(rawPrice) || 0) : (Math.abs(parseFloat(rawPrice) || 0));
          updatedItem.total = qty * price;
        }
        return updatedItem;
      }
      return item;
    });
    setBillCancelItems(updated);
    
    const total = updated.reduce((sum, item) => sum + (item.total || 0), 0);
    setTotalBillCancelAmount(total);
  };

  const removeCancelledItem = (id) => {
    const updated = billCancelItems.filter(item => item.id !== id);
    setBillCancelItems(updated);
    const total = updated.reduce((sum, item) => sum + (item.total || 0), 0);
    setTotalBillCancelAmount(total);
  };

  const getFilteredProducts = () => {
    if (!products || products.length === 0) return [];
    if (!productSearch || productSearch.trim() === '') return products;
    
    const searchTerm = productSearch.toLowerCase();
    return products.filter(p => {
      const name = (p?.brandFullName || p?.brand || '').toLowerCase();
      const code = (p?.code || '').toLowerCase();
      return name.includes(searchTerm) || code.includes(searchTerm);
    });
  };

  const calculateTotals = () => {
    // Calculate total cash from denominations + coins
    const cashTotal = denominations.reduce((sum, d) => sum + d.totalValue, 0) + parseFloat(coins || 0);
    setTotalCashFromDenominations(cashTotal);

    // Calculate total received (cash + cheque + online)
    const total = cashTotal + parseFloat(totalChequeReceived || 0) + parseFloat(totalOnlineReceived || 0);
    setTotalReceived(total);
    setTotalCashReceived(cashTotal);

    // Calculate DIFF (Variance)
    const expected = parseFloat(expectedCash || 0);
    const creditGiven = parseFloat(totalCreditGiven || 0);
    const actualReceived = total;
    const dailyExpense = parseFloat(dailyExpenseAmount || 0);
    
    // DIFF FORMULA: Expected - (Cash + Cheque + Credit + DailyExpense)
    // Bill Cancel is NOT included in variance calculation
    const totalAccountedFor = actualReceived + creditGiven + dailyExpense;
    const diff = expected - totalAccountedFor;
    setVariance(diff);
  };

  const updateDenominationCount = (index, count) => {
    const newDenominations = [...denominations];
    // Allow negative values for change/return (e.g., -1 coin given back)
    const countValue = count === '' || count === '-' ? 0 : parseInt(count) || 0;
    newDenominations[index].noteCount = countValue;
    newDenominations[index].noteCountText = count; // preserve raw input for minus sign
    newDenominations[index].totalValue = newDenominations[index].noteValue * countValue;
    setDenominations(newDenominations);
  };

  const handleSubmit = async () => {
    // expectedCash is now optional - will be calculated later by admin
    // if (!expectedCash) {
    //   Alert.alert('Error', 'Please enter expected cash amount');
    //   return;
    // }

    if (totalCashFromDenominations === 0 && totalChequeReceived === 0 && totalOnlineReceived === 0) {
      Alert.alert('Error', 'Please enter at least one payment method');
      return;
    }

    // Confirmation alert with summary
    const creditRecTotal = parseFloat(creditReceivedCash || 0) + parseFloat(creditReceivedCheque || 0);
    const bounceRecTotal = parseFloat(bounceReceivedCash || 0) + parseFloat(bounceReceivedCheque || 0);
    const counterSalesTotal = parseFloat(counterSalesCash || 0) + parseFloat(counterSalesCheque || 0);
    const expCash = parseFloat(expectedCash || 0);
    
    Alert.alert(
      'Confirm Submission',
      `Cash from Denominations: ₹${totalCashFromDenominations.toLocaleString()}\n` +
      `Cheque Received: ₹${totalChequeReceived.toLocaleString()}\n` +
      `Online Received: ₹${totalOnlineReceived.toLocaleString()}\n` +
      `Credit Given: ₹${totalCreditGiven.toLocaleString()}\n\n` +
      `Credit Received: ₹${creditRecTotal.toLocaleString()}\n` +
      `Bounce Received: ₹${bounceRecTotal.toLocaleString()}\n` +
      `Counter Sales: ₹${counterSalesTotal.toLocaleString()}\n` +
      `Empty Bottles: ${emptyBottlesReceived || 0} bottles\n\n` +
      `Total Received: ₹${totalReceived.toLocaleString()}\n` +
      (expCash > 0 ? `Expected: ₹${expCash.toLocaleString()}\nVariance: ₹${variance.toLocaleString()}\n\n` : '') +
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
      console.log('🔍 User data:', user);
      console.log('🔍 Dispatch data:', dispatch);
      console.log('🔍 Driver Load data:', driverLoad);
      
      // Auto-calculate credit from remaining amount
      const totalReceived = totalCashFromDenominations + 
                           parseFloat(totalChequeReceived || 0) + 
                           parseFloat(totalOnlineReceived || 0);
      const remainingAmount = parseFloat(expectedCash) - totalReceived;
      const autoCredit = remainingAmount > 0 ? remainingAmount : 0;
      
      const collectionData = {
        driverId: user._id,
        dispatchId: dispatch?._id || null,
        driverLoadId: driverLoad?._id || null,
        collectionDate: new Date().toISOString(),
        denominations: denominations.filter(d => d.noteCount !== 0).map(d => ({
          noteValue: d.noteValue,
          noteCount: d.noteCount,
          totalValue: d.totalValue
        })),
        coins: parseFloat(coins || 0), // Single field for all coins
        totalCashCollected: totalCashFromDenominations,
        totalChequeReceived: parseFloat(totalChequeReceived || 0),
        totalOnlineReceived: parseFloat(totalOnlineReceived || 0),
        totalCreditGiven: parseFloat(totalCreditGiven || autoCredit),
        // NEW FIELDS - Credit/Bounce Received
        creditReceivedCash: parseFloat(creditReceivedCash || 0),
        creditReceivedCheque: parseFloat(creditReceivedCheque || 0),
        bounceReceivedCash: parseFloat(bounceReceivedCash || 0),
        bounceReceivedCheque: parseFloat(bounceReceivedCheque || 0),
        counterSalesCash: parseFloat(counterSalesCash || 0),
        counterSalesCheque: parseFloat(counterSalesCheque || 0),
        emptyBottlesReceived: parseFloat(emptyBottlesReceived || 0),
        // NEW FIELDS - Daily Expense
        dailyExpenseAmount: parseFloat(dailyExpenseAmount || 0),
        expenseNotes: expenseNotes.trim(),
        // Bill Cancel Items
        billCancelItems: billCancelItems.filter(item => item.productId && item.quantity && item.price).map(item => ({
          productId: item.productId,
          productName: item.productName,
          quantity: parseFloat(item.quantity),
          price: parseFloat(item.price),
          total: item.total
        })),
        totalBillCancelAmount: totalBillCancelAmount,
        expectedCash: parseFloat(expectedCash),
        notes: notes.trim(),
      };

      console.log('📤 Raw billCancelItems before filter:', billCancelItems);
      console.log('📤 Filtered billCancelItems:', collectionData.billCancelItems);
      console.log('📤 Total Bill Cancel Amount:', collectionData.totalBillCancelAmount);
      console.log('📤 Submitting collection:', JSON.stringify(collectionData, null, 2));

      await submitCashCollection(collectionData);

      Alert.alert(
        'Success',
        'Cash collection submitted successfully!',
        [
          {
            text: 'OK',
            onPress: () => navigation.goBack(),
          },
        ]
      );
    } catch (error) {
      console.error('Submission error:', error);
      Alert.alert(
        'Error',
        error.response?.data?.message || 'Failed to submit cash collection. Please try again.'
      );
    } finally {
      setLoading(false);
    }
  };

  const getVarianceColor = () => {
    if (variance === 0) return '#16A34A'; // Green
    if (Math.abs(variance) < 100) return '#F59E0B'; // Yellow
    return variance > 0 ? '#DC2626' : '#16A34A'; // positive (short) = red, negative (more) = green
  };

  return (
    <ScrollView style={styles.container}>
      {/* Load/Dispatch Info */}
      <View style={styles.card}>
        <Text style={styles.cardTitle}>{driverLoad ? '📦 Load Information' : 'Dispatch Information'}</Text>
        <View style={styles.infoRow}>
          <Text style={styles.infoLabel}>Date:</Text>
          <Text style={styles.infoValue}>
            {new Date(driverLoad?.loadDate || dispatch?.date || new Date()).toLocaleDateString()}
          </Text>
        </View>
        {driverLoad ? (
          <>
            <View style={styles.infoRow}>
              <Text style={styles.infoLabel}>Load #:</Text>
              <Text style={styles.infoValue}>{driverLoad.loadNumber || 'N/A'}</Text>
            </View>
            <View style={styles.infoRow}>
              <Text style={styles.infoLabel}>Total Value (Expected):</Text>
              <Text style={[styles.infoValue, styles.highlightValue]}>₹{(driverLoad.totalValue || 0).toLocaleString()}</Text>
            </View>
            <View style={styles.infoRow}>
              <Text style={styles.infoLabel}>Picklist Items:</Text>
              <Text style={styles.infoValue}>{driverLoad.pickListItems?.length || 0}</Text>
            </View>
            <View style={styles.infoRow}>
              <Text style={styles.infoLabel}>Manual Products:</Text>
              <Text style={styles.infoValue}>{driverLoad.manualProducts?.length || 0}</Text>
            </View>
            <View style={styles.infoRow}>
              <Text style={styles.infoLabel}>Counter Sales:</Text>
              <Text style={styles.infoValue}>{driverLoad.counterSaleOrders?.length || 0}</Text>
            </View>
          </>
        ) : dispatch ? (
          <>
            <View style={styles.infoRow}>
              <Text style={styles.infoLabel}>Stock Value (Expected):</Text>
              <Text style={[styles.infoValue, styles.highlightValue]}>₹{dispatch.totalStockValue?.toLocaleString() || '0'}</Text>
            </View>
            <View style={styles.infoRow}>
              <Text style={styles.infoLabel}>Cash Given:</Text>
              <Text style={styles.infoValue}>₹{dispatch.totalCashValue?.toLocaleString() || '0'}</Text>
            </View>
          </>
        ) : (
          <View style={styles.infoRow}>
            <Text style={styles.infoLabel}>No load data available</Text>
          </View>
        )}
      </View>

      {/* Bill Cancelled Items Section */}
      <View style={styles.card}>
        <Text style={styles.cardTitle}>❌ Bill Cancelled Items</Text>
        <Text style={styles.subtitle}>Products returned/cancelled during delivery</Text>
        
        {/* Add Product Button */}
        {!showProductSearch && (
          <TouchableOpacity 
            style={styles.addCancelBtn}
            onPress={async () => {
              setShowProductSearch(true);
              if (products.length === 0) {
                await loadProducts();
              }
            }}
          >
            <Text style={styles.addCancelBtnText}>+ Add Cancelled Product</Text>
          </TouchableOpacity>
        )}

        {/* Product Search */}
        {showProductSearch && (
          <View style={styles.productSearchContainer}>
            <TextInput
              style={styles.searchInput}
              placeholder="Search products..."
              value={productSearch}
              onChangeText={setProductSearch}
              autoFocus
            />
            <TouchableOpacity 
              style={styles.cancelSearchBtn}
              onPress={() => {
                setShowProductSearch(false);
                setProductSearch('');
              }}
            >
              <Text style={styles.cancelSearchText}>Cancel</Text>
            </TouchableOpacity>
            
            <ScrollView style={styles.productList} nestedScrollEnabled>
              {getFilteredProducts().length === 0 ? (
                <View style={styles.noProductsContainer}>
                  <Text style={styles.noProductsText}>
                    {products.length === 0 ? 'Loading products...' : `No products found. Total products: ${products.length}`}
                  </Text>
                </View>
              ) : (
                <>
                  {console.log('Rendering products:', getFilteredProducts().length)}
                  {console.log('Sample product for render:', getFilteredProducts()[0])}
                  {getFilteredProducts().slice(0, 10).map((product, index) => (
                    <TouchableOpacity
                      key={product._id || index}
                      style={styles.productItem}
                      onPress={() => addCancelledItem(product)}
                    >
                      <Text style={styles.productName}>{product.brandFullName || product.brand}</Text>
                      {product.code && <Text style={styles.productSku}>Code: {product.code}</Text>}
                      {product.purchaseRate && <Text style={styles.productSku}>Price: ₹{product.purchaseRate}</Text>}
                    </TouchableOpacity>
                  ))}
                </>
              )}
            </ScrollView>
          </View>
        )}
        
        {billCancelItems.map(item => (
          <View key={item.id} style={styles.cancelItemCard}>
            <View style={styles.billItemHeader}>
              <Text style={styles.billItemName}>{item.productName}</Text>
              <TouchableOpacity onPress={() => removeCancelledItem(item.id)}>
                <Text style={styles.removeBtn}>✕</Text>
              </TouchableOpacity>
            </View>
            <View style={styles.billItemInputs}>
              <View style={styles.billItemInputGroup}>
                 <Text style={styles.billItemLabel}>Qty (use - for returns)</Text>
                <TextInput
                  style={styles.billItemInput}
                   placeholder="-5 or 5"
                  keyboardType="numeric"
                  value={item.quantity}
                  onChangeText={(val) => updateCancelledItem(item.id, 'quantity', val)}
                />
              </View>
              <View style={styles.billItemInputGroup}>
                <Text style={styles.billItemLabel}>Price{item.isCrate ? ' (±)' : ''}</Text>
                <TextInput
                  style={styles.billItemInput}
                  placeholder={item.isCrate ? '-0' : '₹0'}
                  keyboardType={item.isCrate ? 'default' : 'numeric'}
                  value={item.price}
                  onChangeText={(val) => updateCancelledItem(item.id, 'price', val)}
                />
              </View>
              <View style={styles.billItemInputGroup}>
                <Text style={styles.billItemLabel}>Total</Text>
                <Text style={[styles.billItemTotal, item.total < 0 && { color: '#ef4444' }]}>
                  ₹{item.total.toLocaleString()}
                </Text>
              </View>
            </View>
          </View>
        ))}

        {totalBillCancelAmount > 0 && (
          <View style={styles.cancelTotalRow}>
            <Text style={styles.cancelTotalLabel}>Total Cancelled Amount:</Text>
            <Text style={styles.cancelTotalValue}>₹{totalBillCancelAmount.toLocaleString()}</Text>
          </View>
        )}
      </View>

      {/* Daily Expense Section - NEW */}
      <View style={styles.card}>
        <Text style={styles.cardTitle}>💸 Daily Expense</Text>
        <Text style={styles.subtitle}>Enter total expenses for the day (fuel, food, etc.)</Text>
        
        <View style={styles.inputGroup}>
          <Text style={styles.inputLabel}>Total Expense Amount</Text>
          <TextInput
            style={styles.input}
            placeholder="₹0"
            keyboardType="numeric"
            value={dailyExpenseAmount}
            onChangeText={setDailyExpenseAmount}
          />
        </View>

        <View style={styles.inputGroup}>
          <Text style={styles.inputLabel}>Expense Notes (Optional)</Text>
          <TextInput
            style={styles.textArea}
            placeholder="Add expense details (e.g., Fuel ₹500, Food ₹200)"
            multiline
            numberOfLines={3}
            value={expenseNotes}
            onChangeText={setExpenseNotes}
            maxLength={500}
          />
          <Text style={styles.charCount}>{expenseNotes.length}/500</Text>
        </View>

        {parseFloat(dailyExpenseAmount || 0) > 0 && (
          <View style={styles.expenseHighlight}>
            <Text style={styles.expenseHighlightText}>
              Total Daily Expense: ₹{parseFloat(dailyExpenseAmount || 0).toLocaleString()}
            </Text>
          </View>
        )}
      </View>

      {/* Cash Denominations */}
      <View style={styles.card}>
        <Text style={styles.cardTitle}>💵 Cash Denominations</Text>
        <Text style={styles.subtitle}>Enter count for each denomination</Text>
        
        {DENOMINATIONS.map((denom, index) => {
          const denominationData = denominations[index];
          return (
            <View key={denom.value} style={styles.denominationRow}>
              <View style={styles.denominationLabel}>
                <Text style={styles.denominationText}>{denom.label}</Text>
                <Text style={[styles.denominationCount, denominationData.noteCount < 0 && { color: '#ef4444' }]}>
                  {denominationData.noteCount !== 0 ? `× ${denominationData.noteCount}` : ''}
                </Text>
              </View>
              <TextInput
                style={[styles.denominationInput, denominationData.noteCount < 0 && { color: '#ef4444', borderColor: '#ef4444' }]}
                placeholder="0"
                keyboardType="numeric"
                value={denominationData.noteCountText != null ? denominationData.noteCountText : (denominationData.noteCount !== 0 ? denominationData.noteCount.toString() : '')}
                onChangeText={(text) => {
                  // Allow minus sign and numbers
                  if (text === '' || text === '-' || /^-?\d+$/.test(text)) {
                    updateDenominationCount(index, text);
                  }
                }}
              />
              <Text style={styles.denominationTotal}>
                ₹{denominationData.totalValue.toLocaleString()}
              </Text>
            </View>
          );
        })}
        
        {/* Coins Input - Single field for ₹1, ₹2, ₹5 */}
        <View style={styles.coinsSection}>
          <Text style={styles.coinsLabel}>🪙 Coins (₹1 + ₹2 + ₹5)</Text>
          <TextInput
            style={styles.coinsInput}
            placeholder="Enter total coins amount"
            keyboardType="numeric"
            value={coins}
            onChangeText={setCoins}
          />
        </View>
        
        <View style={styles.totalRow}>
          <Text style={styles.totalLabel}>Total Cash:</Text>
          <Text style={styles.totalValue}>₹{totalCashFromDenominations.toLocaleString()}</Text>
        </View>
      </View>

      {/* Other Payment Methods */}
      <View style={styles.card}>
        <Text style={styles.cardTitle}>💳 Other Payment Methods</Text>
        
        <View style={styles.inputGroup}>
          <Text style={styles.inputLabel}>Cheque Received</Text>
          <TextInput
            style={styles.input}
            placeholder="₹0"
            keyboardType="numeric"
            value={totalChequeReceived > 0 ? totalChequeReceived.toString() : ''}
            onChangeText={setTotalChequeReceived}
          />
        </View>

        <View style={styles.inputGroup}>
          <Text style={styles.inputLabel}>Online Payment Received (UPI/Card)</Text>
          <TextInput
            style={styles.input}
            placeholder="₹0"
            keyboardType="numeric"
            value={totalOnlineReceived > 0 ? totalOnlineReceived.toString() : ''}
            onChangeText={setTotalOnlineReceived}
          />
        </View>

        <View style={styles.inputGroup}>
          <Text style={styles.inputLabel}>Credit Given to Retailers</Text>
          <TextInput
            style={styles.input}
            placeholder="₹0"
            keyboardType="numeric"
            value={totalCreditGiven > 0 ? totalCreditGiven.toString() : ''}
            onChangeText={setTotalCreditGiven}
          />
        </View>
      </View>

      {/* Credit Received Section */}
      <View style={styles.card}>
        <Text style={styles.cardTitle}>💰 Credit Received (Previous Credit Collection)</Text>
        <Text style={styles.subtitle}>Amount received from previous credit sales</Text>
        
        <View style={styles.inputGroup}>
          <Text style={styles.inputLabel}>Credit Received by Cash</Text>
          <TextInput
            style={styles.input}
            placeholder="₹0"
            keyboardType="numeric"
            value={creditReceivedCash}
            onChangeText={setCreditReceivedCash}
          />
        </View>

        <View style={styles.inputGroup}>
          <Text style={styles.inputLabel}>Credit Received by Cheque</Text>
          <TextInput
            style={styles.input}
            placeholder="₹0"
            keyboardType="numeric"
            value={creditReceivedCheque}
            onChangeText={setCreditReceivedCheque}
          />
        </View>

        {(parseFloat(creditReceivedCash || 0) + parseFloat(creditReceivedCheque || 0)) > 0 && (
          <View style={styles.totalRow}>
            <Text style={styles.totalLabel}>Total Credit Received:</Text>
            <Text style={styles.totalValue}>
              ₹{(parseFloat(creditReceivedCash || 0) + parseFloat(creditReceivedCheque || 0)).toLocaleString()}
            </Text>
          </View>
        )}
      </View>

      {/* Bounce Received Section */}
      <View style={styles.card}>
        <Text style={styles.cardTitle}>🔄 Bounce Received (Returned Cheque Amount)</Text>
        <Text style={styles.subtitle}>Amount received for previously bounced cheques</Text>
        
        <View style={styles.inputGroup}>
          <Text style={styles.inputLabel}>Bounce Received by Cash</Text>
          <TextInput
            style={styles.input}
            placeholder="₹0"
            keyboardType="numeric"
            value={bounceReceivedCash}
            onChangeText={setBounceReceivedCash}
          />
        </View>

        <View style={styles.inputGroup}>
          <Text style={styles.inputLabel}>Bounce Received by Cheque</Text>
          <TextInput
            style={styles.input}
            placeholder="₹0"
            keyboardType="numeric"
            value={bounceReceivedCheque}
            onChangeText={setBounceReceivedCheque}
          />
        </View>

        {(parseFloat(bounceReceivedCash || 0) + parseFloat(bounceReceivedCheque || 0)) > 0 && (
          <View style={styles.totalRow}>
            <Text style={styles.totalLabel}>Total Bounce Received:</Text>
            <Text style={styles.totalValue}>
              ₹{(parseFloat(bounceReceivedCash || 0) + parseFloat(bounceReceivedCheque || 0)).toLocaleString()}
            </Text>
          </View>
        )}
      </View>

      {/* Counter Sales Collection Section */}
      <View style={styles.card}>
        <Text style={styles.cardTitle}>🏪 Counter Sales Collection</Text>
        <Text style={styles.subtitle}>Amount collected from counter sales</Text>
        
        <View style={styles.inputGroup}>
          <Text style={styles.inputLabel}>Counter Sales Cash</Text>
          <TextInput
            style={styles.input}
            placeholder="₹0"
            keyboardType="numeric"
            value={counterSalesCash}
            onChangeText={setCounterSalesCash}
          />
        </View>

        <View style={styles.inputGroup}>
          <Text style={styles.inputLabel}>Counter Sales Cheque</Text>
          <TextInput
            style={styles.input}
            placeholder="₹0"
            keyboardType="numeric"
            value={counterSalesCheque}
            onChangeText={setCounterSalesCheque}
          />
        </View>

        {(parseFloat(counterSalesCash || 0) + parseFloat(counterSalesCheque || 0)) > 0 && (
          <View style={styles.totalRow}>
            <Text style={styles.totalLabel}>Total Counter Sales:</Text>
            <Text style={styles.totalValue}>
              ₹{(parseFloat(counterSalesCash || 0) + parseFloat(counterSalesCheque || 0)).toLocaleString()}
            </Text>
          </View>
        )}
      </View>

      {/* Empty Bottles Section */}
      <View style={styles.card}>
        <Text style={styles.cardTitle}>🍾 Empty Bottles Received</Text>
        <Text style={styles.subtitle}>Enter positive to ADD bottles received. Enter negative (use ± button) if driver returned EXCESS crates.</Text>
        
        <View style={styles.inputGroup}>
          <Text style={styles.inputLabel}>Empty Bottles Count</Text>
          <View style={styles.inputWithToggle}>
            <TextInput
              style={[styles.input, { flex: 1 }]}
              placeholder="0 bottles"
              keyboardType="decimal-pad"
              value={emptyBottlesReceived}
              onChangeText={setEmptyBottlesReceived}
            />
            <TouchableOpacity
              style={styles.signToggleBtn}
              onPress={() => {
                const val = parseFloat(emptyBottlesReceived || 0);
                if (val !== 0) setEmptyBottlesReceived(String(val * -1));
              }}
            >
              <Text style={styles.signToggleBtnText}>±</Text>
            </TouchableOpacity>
          </View>
        </View>

        {parseFloat(emptyBottlesReceived || 0) !== 0 && (
          <View style={styles.infoRow}>
            <Text style={styles.infoLabel}>Total Bottles:</Text>
            <Text style={[styles.infoValue, {
              color: parseFloat(emptyBottlesReceived || 0) > 0 ? '#16A34A' : '#DC2626',
              fontSize: 18,
              fontWeight: 'bold'
            }]}>
              {parseFloat(emptyBottlesReceived || 0)} bottles
              {parseFloat(emptyBottlesReceived || 0) < 0 ? ' (excess / negative)' : ''}
            </Text>
          </View>
        )}
      </View>

      {/* Expected Collection Breakdown - NEW */}
      {driverLoad && (
        <View style={styles.card}>
          <Text style={styles.cardTitle}>📋 Expected Collection Breakdown</Text>
          <Text style={styles.subtitle}>Load #{driverLoad.loadNumber}</Text>
          
          <View style={styles.breakdownContainer}>
            {/* Picklist Section */}
            <View style={styles.breakdownRow}>
              <View style={styles.breakdownLeft}>
                <Text style={styles.breakdownIcon}>📄</Text>
                <View>
                  <Text style={styles.breakdownLabel}>Picklist (PDF)</Text>
                  <Text style={styles.breakdownSub}>
                    {driverLoad.pickListTotals?.totalItems || 0} items
                  </Text>
                </View>
              </View>
              <Text style={styles.breakdownValue}>
                ₹{(driverLoad.pickListId?.totalCollected || driverLoad.pickListTotals?.totalCollected || driverLoad.pickListTotals?.totalMrpValue || 0).toLocaleString()}
              </Text>
            </View>
            
            {/* Manual Products */}
            <View style={styles.breakdownRow}>
              <View style={styles.breakdownLeft}>
                <Text style={styles.breakdownIcon}>🛍️</Text>
                <View>
                  <Text style={styles.breakdownLabel}>Manual Products</Text>
                  <Text style={styles.breakdownSub}>
                    {driverLoad.manualProductsTotals?.totalItems || 0} items
                  </Text>
                </View>
              </View>
              <Text style={styles.breakdownValue}>
                ₹{(driverLoad.manualProductsTotals?.totalValue || 0).toLocaleString()}
              </Text>
            </View>
            
            {/* Counter Sales */}
            <View style={styles.breakdownRow}>
              <View style={styles.breakdownLeft}>
                <Text style={styles.breakdownIcon}>🏪</Text>
                <View>
                  <Text style={styles.breakdownLabel}>Counter Sales</Text>
                  <Text style={styles.breakdownSub}>
                    {driverLoad.counterSalesTotals?.totalOrders || 0} orders
                  </Text>
                </View>
              </View>
              <Text style={styles.breakdownValue}>
                ₹{(driverLoad.counterSalesTotals?.totalAmount || 0).toLocaleString()}
              </Text>
            </View>
            
            {/* Total Expected */}
            <View style={[styles.breakdownRow, styles.breakdownTotalRow]}>
              <View style={styles.breakdownLeft}>
                <Text style={styles.breakdownIcon}>💰</Text>
                <Text style={styles.breakdownTotalLabel}>Total Expected</Text>
              </View>
              <Text style={styles.breakdownTotalValue}>
                ₹{(driverLoad.grandTotals?.totalExpectedCollection || parseFloat(expectedCash || 0)).toLocaleString()}
              </Text>
            </View>
          </View>
        </View>
      )}

      {/* Picklist Summary - SEPARATE */}
      {driverLoad?.pickListTotals && (
        <View style={styles.card}>
          <Text style={styles.cardTitle}>📄 Picklist Summary</Text>
          <View style={styles.summaryBox}>
            <View style={styles.summaryRow}>
              <Text style={styles.summaryLabel}>Expected:</Text>
              <Text style={styles.summaryValue}>
                ₹{(driverLoad.pickListId?.totalCollected || driverLoad.pickListTotals?.totalCollected || 0).toLocaleString()}
              </Text>
            </View>
            <View style={styles.summaryRow}>
              <Text style={styles.summaryLabel}>Cancelled:</Text>
              <Text style={[styles.summaryValue, {color: '#EF4444'}]}>-₹{totalBillCancelAmount.toLocaleString()}</Text>
            </View>
            <View style={styles.summaryDivider} />
            <View style={styles.summaryRow}>
              <Text style={styles.summaryLabel}>Cash:</Text>
              <Text style={styles.summaryValue}>₹{totalCashFromDenominations.toLocaleString()}</Text>
            </View>
            <View style={styles.summaryRow}>
              <Text style={styles.summaryLabel}>Cheque:</Text>
              <Text style={styles.summaryValue}>₹{parseFloat(totalChequeReceived || 0).toLocaleString()}</Text>
            </View>
            <View style={styles.summaryRow}>
              <Text style={styles.summaryLabel}>Credit:</Text>
              <Text style={styles.summaryValue}>₹{parseFloat(totalCreditGiven || 0).toLocaleString()}</Text>
            </View>
            <View style={[styles.summaryRow, styles.varianceRow]}>
              <Text style={styles.varianceLabel}>Variance:</Text>
              <Text style={[styles.varianceValue, { color: getVarianceColor() }]}>
                {variance > 0 ? '-' : variance < 0 ? '+' : ''}₹{Math.abs(variance).toLocaleString()}
              </Text>
            </View>
          </View>
        </View>
      )}

      {/* Grand Total - ALL TABS COMBINED */}
      <View style={styles.card}>
        <Text style={styles.cardTitle}>💰 Grand Total</Text>
        <View style={styles.summaryBox}>
          <View style={styles.summaryRow}>
            <Text style={styles.summaryLabel}>Total Expected:</Text>
            <Text style={styles.summaryValue}>
              ₹{(driverLoad?.grandTotals?.totalExpectedCollection || parseFloat(expectedCash || 0)).toLocaleString()}
            </Text>
          </View>
          <View style={styles.summaryRow}>
            <Text style={styles.summaryLabel}>Total Cancelled:</Text>
            <Text style={[styles.summaryValue, {color: '#EF4444'}]}>-₹{totalBillCancelAmount.toLocaleString()}</Text>
          </View>
          <View style={styles.summaryDivider} />
          <View style={styles.summaryRow}>
            <Text style={styles.summaryLabel}>Total Cash:</Text>
            <Text style={styles.summaryValue}>₹{totalCashFromDenominations.toLocaleString()}</Text>
          </View>
          <View style={styles.summaryRow}>
            <Text style={styles.summaryLabel}>Total Cheque:</Text>
            <Text style={styles.summaryValue}>₹{parseFloat(totalChequeReceived || 0).toLocaleString()}</Text>
          </View>
          <View style={styles.summaryRow}>
            <Text style={styles.summaryLabel}>Total Credit:</Text>
            <Text style={styles.summaryValue}>₹{parseFloat(totalCreditGiven || 0).toLocaleString()}</Text>
          </View>
          <View style={styles.summaryRow}>
            <Text style={styles.summaryLabel}>Credit Received:</Text>
            <Text style={[styles.summaryValue, {color: '#10B981'}]}>₹{parseFloat(creditReceived || 0).toLocaleString()}</Text>
          </View>
          <View style={styles.summaryRow}>
            <Text style={styles.summaryLabel}>Bounce Received:</Text>
            <Text style={[styles.summaryValue, {color: '#10B981'}]}>₹{parseFloat(bounceReceived || 0).toLocaleString()}</Text>
          </View>
          <View style={styles.summaryRow}>
            <Text style={styles.summaryLabel}>Counter Sales:</Text>
            <Text style={[styles.summaryValue, {color: '#6366F1'}]}>₹{(parseFloat(counterSalesCash || 0) + parseFloat(counterSalesCheque || 0)).toLocaleString()}</Text>
          </View>
          <View style={[styles.summaryRow, styles.summaryDivider]}>
            <Text style={styles.summaryTotalLabel}>Total Collected:</Text>
            <Text style={[styles.summaryTotalValue, {color: '#10B981'}]}>
              ₹{(totalReceived + parseFloat(totalCreditGiven || 0)).toLocaleString()}
            </Text>
          </View>
        </View>
      </View>

      {/* Notes */}
      <View style={styles.card}>
        <Text style={styles.cardTitle}>📝 Notes (Optional)</Text>
        <TextInput
          style={styles.textArea}
          placeholder="Add any notes or comments about the collection..."
          multiline
          numberOfLines={4}
          value={notes}
          onChangeText={setNotes}
          maxLength={500}
        />
        <Text style={styles.charCount}>{notes.length}/500</Text>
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

      <View style={{ height: 30 }} />
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#F3F4F6',
  },
  card: {
    backgroundColor: '#fff',
    margin: 16,
    marginBottom: 8,
    borderRadius: 12,
    padding: 16,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 3.84,
    elevation: 3,
  },
  cardTitle: {
    fontSize: 18,
    fontWeight: 'bold',
    color: '#111827',
    marginBottom: 12,
  },
  subtitle: {
    fontSize: 14,
    color: '#6B7280',
    marginBottom: 16,
  },
  infoRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: 8,
  },
  infoLabel: {
    fontSize: 14,
    color: '#6B7280',
  },
  infoValue: {
    fontSize: 14,
    fontWeight: '600',
    color: '#111827',
  },
  highlightValue: {
    fontSize: 16,
    color: '#16A34A',
    fontWeight: 'bold',
  },
  denominationRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 12,
    backgroundColor: '#F9FAFB',
    padding: 12,
    borderRadius: 8,
  },
  denominationLabel: {
    flex: 1,
  },
  denominationText: {
    fontSize: 16,
    fontWeight: '600',
    color: '#111827',
  },
  denominationCount: {
    fontSize: 12,
    color: '#6B7280',
    marginTop: 2,
  },
  denominationInput: {
    width: 80,
    borderWidth: 1,
    borderColor: '#D1D5DB',
    borderRadius: 6,
    padding: 8,
    fontSize: 16,
    textAlign: 'center',
    backgroundColor: '#fff',
    marginRight: 12,
  },
  denominationTotal: {
    fontSize: 16,
    fontWeight: '600',
    color: '#16A34A',
    minWidth: 80,
    textAlign: 'right',
  },
  coinsSection: {
    marginTop: 16,
    padding: 12,
    backgroundColor: '#FEF3C7',
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#FCD34D',
  },
  coinsLabel: {
    fontSize: 14,
    fontWeight: '600',
    color: '#92400E',
    marginBottom: 8,
  },
  coinsInput: {
    backgroundColor: '#fff',
    borderWidth: 1,
    borderColor: '#D1D5DB',
    borderRadius: 6,
    padding: 12,
    fontSize: 16,
    color: '#111827',
  },
  totalRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginTop: 16,
    paddingTop: 16,
    borderTopWidth: 2,
    borderTopColor: '#E5E7EB',
  },
  totalLabel: {
    fontSize: 18,
    fontWeight: 'bold',
    color: '#111827',
  },
  totalValue: {
    fontSize: 18,
    fontWeight: 'bold',
    color: '#16A34A',
  },
  inputGroup: {
    marginBottom: 16,
  },
  inputWithToggle: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  signToggleBtn: {
    backgroundColor: '#6366F1',
    borderRadius: 8,
    padding: 12,
    justifyContent: 'center',
    alignItems: 'center',
    minWidth: 48,
  },
  signToggleBtnText: {
    color: '#FFFFFF',
    fontSize: 20,
    fontWeight: 'bold',
  },
  inputLabel: {
    fontSize: 14,
    fontWeight: '600',
    color: '#374151',
    marginBottom: 8,
  },
  input: {
    borderWidth: 1,
    borderColor: '#D1D5DB',
    borderRadius: 8,
    padding: 12,
    fontSize: 16,
    backgroundColor: '#F9FAFB',
  },
  disabledInput: {
    backgroundColor: '#E5E7EB',
    color: '#6B7280',
  },
  summaryBox: {
    backgroundColor: '#F9FAFB',
    padding: 16,
    borderRadius: 8,
    marginTop: 12,
  },
  summaryRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: 8,
  },
  summaryLabel: {
    fontSize: 14,
    color: '#6B7280',
  },
  summaryValue: {
    fontSize: 14,
    fontWeight: '600',
    color: '#111827',
  },
  summaryDivider: {
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: '#D1D5DB',
    marginTop: 4,
  },
  summaryTotalLabel: {
    fontSize: 16,
    fontWeight: 'bold',
    color: '#111827',
  },
  summaryTotalValue: {
    fontSize: 16,
    fontWeight: 'bold',
    color: '#16A34A',
  },
  varianceRow: {
    backgroundColor: '#FEF2F2',
    padding: 12,
    borderRadius: 6,
    marginTop: 8,
  },
  varianceLabel: {
    fontSize: 16,
    fontWeight: 'bold',
    color: '#111827',
  },
  varianceValue: {
    fontSize: 18,
    fontWeight: 'bold',
  },
  textArea: {
    borderWidth: 1,
    borderColor: '#D1D5DB',
    borderRadius: 8,
    padding: 12,
    fontSize: 16,
    backgroundColor: '#F9FAFB',
    minHeight: 100,
    textAlignVertical: 'top',
  },
  charCount: {
    textAlign: 'right',
    fontSize: 12,
    color: '#9CA3AF',
    marginTop: 4,
  },
  submitButton: {
    backgroundColor: '#000000',
    margin: 16,
    marginTop: 8,
    padding: 14,
    borderRadius: 14,
    alignItems: 'center',
  },
  submitButtonDisabled: {
    backgroundColor: '#9CA3AF',
  },
  submitButtonText: {
    color: '#fff',
    fontSize: 16,
    fontWeight: '700',
    fontFamily: 'Inter',
  },
  helperText: {
    fontSize: 12,
    color: '#6B7280',
    marginTop: 4,
    fontStyle: 'italic',
  },
  expenseHighlight: {
    backgroundColor: '#FEF3C7',
    padding: 12,
    borderRadius: 8,
    borderLeftWidth: 4,
    borderLeftColor: '#F59E0B',
    marginTop: 12,
  },
  expenseHighlightText: {
    fontSize: 16,
    fontWeight: '600',
    color: '#92400E',
  },
  // RGB Tracking Styles
  rgbCalculation: {
    backgroundColor: '#F0F9FF',
    padding: 16,
    borderRadius: 8,
    marginTop: 16,
    borderWidth: 1,
    borderColor: '#3B82F6',
  },
  rgbTitle: {
    fontSize: 16,
    fontWeight: 'bold',
    color: '#1E40AF',
    marginBottom: 12,
  },
  rgbRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: 8,
  },
  rgbLabel: {
    fontSize: 14,
    color: '#374151',
  },
  rgbValue: {
    fontSize: 14,
    fontWeight: '600',
    color: '#111827',
  },
  warningBox: {
    backgroundColor: '#FEF2F2',
    padding: 12,
    borderRadius: 8,
    marginTop: 12,
    borderLeftWidth: 4,
    borderLeftColor: '#DC2626',
  },
  warningText: {
    fontSize: 13,
    color: '#991B1B',
    fontWeight: '500',
  },
  helpText: {
    fontSize: 12,
    color: '#6B7280',
    marginTop: 4,
    fontStyle: 'italic',
  },
  // Product Selection Styles
  productsSection: {
    marginTop: 16,
  },
  addProductBtn: {
    backgroundColor: '#000',
    padding: 12,
    borderRadius: 8,
    alignItems: 'center',
    marginTop: 8,
  },
  addProductBtnText: {
    color: '#FFF',
    fontWeight: 'bold',
    fontSize: 15,
  },
  productSearchContainer: {
    backgroundColor: '#F3F4F6',
    padding: 12,
    borderRadius: 8,
    marginTop: 8,
  },
  searchInput: {
    backgroundColor: '#FFF',
    padding: 10,
    borderRadius: 6,
    marginBottom: 8,
    borderWidth: 1,
    borderColor: '#D1D5DB',
    fontSize: 15,
  },
  cancelSearchBtn: {
    alignSelf: 'flex-end',
    padding: 8,
    marginBottom: 8,
  },
  cancelSearchText: {
    color: '#DC2626',
    fontWeight: '600',
    fontSize: 14,
  },
  productList: {
    flex: 1,
  },
  productItem: {
    padding: 12,
    borderBottomWidth: 1,
    borderBottomColor: '#E5E7EB',
    backgroundColor: '#FFF',
    borderRadius: 6,
    marginBottom: 4,
  },
  productName: {
    fontWeight: '600',
    fontSize: 15,
    color: '#111827',
  },
  productSku: {
    fontSize: 12,
    color: '#6B7280',
    marginTop: 4,
  },
  // Bill Item Styles
  billItemCard: {
    backgroundColor: '#F9FAFB',
    padding: 12,
    borderRadius: 8,
    marginBottom: 8,
    borderWidth: 1,
    borderColor: '#E5E7EB',
  },
  billItemHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: 8,
    alignItems: 'center',
  },
  billItemName: {
    fontWeight: '600',
    fontSize: 15,
    flex: 1,
    color: '#111827',
  },
  removeBtn: {
    color: '#DC2626',
    fontSize: 20,
    fontWeight: 'bold',
    paddingHorizontal: 8,
  },
  billItemInputs: {
    flexDirection: 'row',
    gap: 8,
  },
  billItemInputGroup: {
    flex: 1,
  },
  billItemLabel: {
    fontSize: 12,
    color: '#6B7280',
    marginBottom: 4,
  },
  billItemInput: {
    backgroundColor: '#FFF',
    padding: 8,
    borderRadius: 6,
    borderWidth: 1,
    borderColor: '#D1D5DB',
    fontSize: 14,
  },
  billItemTotal: {
    fontWeight: 'bold',
    fontSize: 16,
    color: '#16A34A',
    paddingTop: 8,
    textAlign: 'right',
  },
  billTotalRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginTop: 12,
    paddingTop: 12,
    borderTopWidth: 2,
    borderTopColor: '#000',
  },
  billTotalLabel: {
    fontWeight: 'bold',
    fontSize: 16,
    color: '#111827',
  },
  billTotalValue: {
    fontWeight: 'bold',
    fontSize: 18,
    color: '#16A34A',
  },
  // Cancel Item Styles
  cancelItemCard: {
    backgroundColor: '#FEF2F2',
    padding: 12,
    borderRadius: 8,
    marginBottom: 8,
    borderWidth: 1,
    borderColor: '#FCA5A5',
  },
  cancelItemHeader: {
    flexDirection: 'row',
    marginBottom: 8,
    alignItems: 'center',
    gap: 8,
  },
  cancelItemNameInput: {
    flex: 1,
    backgroundColor: '#FFF',
    padding: 8,
    borderRadius: 6,
    borderWidth: 1,
    borderColor: '#D1D5DB',
    fontSize: 14,
  },
  addCancelBtn: {
    backgroundColor: '#DC2626',
    padding: 12,
    borderRadius: 8,
    alignItems: 'center',
    marginTop: 8,
  },
  addCancelBtnText: {
    color: '#FFF',
    fontWeight: 'bold',
    fontSize: 15,
  },
  cancelTotalRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginTop: 12,
    paddingTop: 12,
    borderTopWidth: 2,
    borderTopColor: '#DC2626',
  },
  cancelTotalLabel: {
    fontWeight: 'bold',
    fontSize: 16,
    color: '#DC2626',
  },
  cancelTotalValue: {
    fontWeight: 'bold',
    fontSize: 18,
    color: '#DC2626',
  },
  noProductsContainer: {
    padding: 20,
    alignItems: 'center',
    justifyContent: 'center',
  },
  noProductsText: {
    fontSize: 14,
    color: '#6B7280',
    textAlign: 'center',
  },
  // Expected Collection Breakdown Styles
  breakdownContainer: {
    backgroundColor: '#F9FAFB',
    borderRadius: 12,
    padding: 12,
    marginTop: 8,
  },
  breakdownRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: '#E5E7EB',
  },
  breakdownLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    flex: 1,
  },
  breakdownIcon: {
    fontSize: 20,
    marginRight: 12,
  },
  breakdownLabel: {
    fontSize: 14,
    fontWeight: '600',
    color: '#111827',
  },
  breakdownSub: {
    fontSize: 12,
    color: '#6B7280',
    marginTop: 2,
  },
  breakdownValue: {
    fontSize: 16,
    fontWeight: '600',
    color: '#374151',
  },
  breakdownTotalRow: {
    borderBottomWidth: 0,
    backgroundColor: '#ECFDF5',
    marginTop: 8,
    marginHorizontal: -12,
    marginBottom: -12,
    paddingHorizontal: 12,
    borderBottomLeftRadius: 12,
    borderBottomRightRadius: 12,
  },
  breakdownTotalLabel: {
    fontSize: 16,
    fontWeight: 'bold',
    color: '#059669',
  },
  breakdownTotalValue: {
    fontSize: 18,
    fontWeight: 'bold',
    color: '#059669',
  },
});
