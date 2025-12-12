/**
 * Collection Details Page v2.0
 * Modernized UI matching ERP design system
 * Manage cash, cheque, and credit bifurcation for driver collections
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
  FaTruck, FaCalendarAlt, FaCashRegister
} from 'react-icons/fa';
import Card from '../components/Card';
import { getCashCollectionById, updateCollectionDetails } from '../services/cashCollectionService';
import { getAllRetailers } from '../services/retailerService';
import { getAllWholesalers } from '../services/wholesalerService';
import { createCheque } from '../services/chequeService';

const CollectionDetails = () => {
  const { collectionId } = useParams();
  const navigate = useNavigate();
  
  const [loading, setLoading] = useState(false);
  const [activeTab, setActiveTab] = useState('cash'); // cash, cheque, credit, creditReceived, bounceReceived
  const [collection, setCollection] = useState(null);
  
  // Shop search
  const [shops, setShops] = useState([]);
  const [shopSearchTerm, setShopSearchTerm] = useState('');
  const [showShopDropdown, setShowShopDropdown] = useState(false);
  const [filteredShops, setFilteredShops] = useState([]);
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
    // Denomination breakdown for cash allocation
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
    creditAmount: '',
    receivedAmount: '',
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
    const shopData = {
      shopId: shop._id,
      shopName: shop.shopName || shop.name,
      shopType: shop.type,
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
    return (collection?.totalCashCollected || 0) - getTotalAllocatedCash();
  };

  const getRemainingCheque = () => {
    return (collection?.totalChequeReceived || 0) - getTotalAllocatedCheque();
  };

  const getRemainingCredit = () => {
    return (collection?.totalCreditGiven || 0) - getTotalAllocatedCredit();
  };

  // Check if all amounts are fully bifurcated (section-wise validation)
  const isFullyBifurcated = () => {
    const remaining = getSectionRemaining;
    const totals = getSectionTotals;
    
    // Only check sections that have amounts
    const picklistHasAmount = (totals.picklist?.expectedCash || 0) > 0 || (totals.picklist?.expectedCheque || 0) > 0 || (totals.picklist?.expectedCredit || 0) > 0;
    const picklistComplete = !picklistHasAmount || ((remaining.picklist?.cash || 0) === 0 && (remaining.picklist?.cheque || 0) === 0 && (remaining.picklist?.credit || 0) === 0);
    
    const manualHasAmount = (totals.manualProducts?.expectedCash || 0) > 0 || (totals.manualProducts?.expectedCheque || 0) > 0 || (totals.manualProducts?.expectedCredit || 0) > 0;
    const manualComplete = !manualHasAmount || ((remaining.manualProducts?.cash || 0) === 0 && (remaining.manualProducts?.cheque || 0) === 0 && (remaining.manualProducts?.credit || 0) === 0);
    
    const counterHasAmount = (totals.counterSales?.expectedCash || 0) > 0 || (totals.counterSales?.expectedCheque || 0) > 0 || (totals.counterSales?.expectedCredit || 0) > 0;
    const counterComplete = !counterHasAmount || ((remaining.counterSales?.cash || 0) === 0 && (remaining.counterSales?.cheque || 0) === 0 && (remaining.counterSales?.credit || 0) === 0);
    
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
      creditAmount, 
      receivedAmount, 
      id: Date.now(),
      billReference: billReference
    }]);
    setCreditForm({ shopId: '', shopName: '', shopType: '', shopPhone: '', billType: 'Picklist', creditAmount: '', receivedAmount: '', remarks: '' });
    setShowAddCreditModal(false);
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

    // Validate denomination breakdown if cash is entered
    if (cashAmount > 0) {
      const denominationTotal = getCreditReceivedDenominationTotal();
      if (denominationTotal !== cashAmount) {
        toast.error(`Denomination total (₹${denominationTotal.toLocaleString()}) must match cash amount (₹${cashAmount.toLocaleString()})`);
        return;
      }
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
      denominations: { 2000: 0, 500: 0, 200: 0, 100: 0, 50: 0, 20: 0, 10: 0 },
      coins: 0
    });
    
    setShowAddCreditReceivedModal(false);
    toast.success('Credit received allocation added');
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

    // Validate denomination breakdown if cash is entered
    if (cashAmount > 0) {
      const denominationTotal = getBounceReceivedDenominationTotal();
      if (denominationTotal !== cashAmount) {
        toast.error(`Denomination total (₹${denominationTotal.toLocaleString()}) must match cash amount (₹${cashAmount.toLocaleString()})`);
        return;
      }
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
    toast.success('Bounce received allocation added');
  };

  const handleDeleteBounceReceived = (id) => {
    setBounceReceivedAllocations(bounceReceivedAllocations.filter(item => item.id !== id));
  };

  const handleSaveAllAllocations = async () => {
    try {
      setLoading(true);
      
      console.log('[Save] Current State Before Save:');
      console.log('  Cash Allocations:', cashAllocations.length);
      console.log('  Cheque Allocations:', chequeAllocations.length);
      console.log('  Credit Allocations:', creditAllocations.length);
      console.log('  Previous Credits:', previousCredits.length);
      console.log('  Credit Received Allocations:', creditReceivedAllocations.length, creditReceivedAllocations);
      console.log('  Bounce Received Allocations:', bounceReceivedAllocations.length, bounceReceivedAllocations);
      
      // VALIDATION: Check if all amounts are fully bifurcated
      const remainingCash = getRemainingCash();
      const remainingCheque = getRemainingCheque();
      const remainingCredit = getRemainingCredit();
      
      if (remainingCash > 0) {
        toast.error(`Please bifurcate all cash amount. ₹${remainingCash.toLocaleString()} remaining`);
        setLoading(false);
        return;
      }
      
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
      
      // Validation: Check if at least one allocation exists
      if (cashAllocations.length === 0 && chequeAllocations.length === 0 && creditAllocations.length === 0) {
        toast.error('Please add at least one allocation before saving');
        setLoading(false);
        return;
      }
      
      const data = {
        cashAllocations,
        chequeAllocations,
        creditAllocations,
        previousCredits,
        creditReceivedAllocations,
        bounceReceivedAllocations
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
        
        // 3. Bounce Received Allocations (cheques from bounce recovery)
        bounceReceivedAllocations.forEach((allocation, index) => {
          console.log(`[Cheque] Bounce Allocation ${index}:`, {
            chequeAmount: allocation.chequeAmount,
            chequeNumber: allocation.chequeNumber,
            hasAmount: allocation.chequeAmount > 0,
            hasChequeNumber: !!allocation.chequeNumber,
            willCreate: allocation.chequeAmount > 0 && allocation.chequeNumber
          });
          
          if (allocation.chequeAmount > 0 && allocation.chequeNumber) {
            console.log(`[OK] Creating bounce recovery cheque for: ${allocation.chequeNumber}`);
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
              remarks: `Bounce Received - ${allocation.remarks || ''}`,
              source: 'Bounce Recovery',
              bounceHistory: allocation.bounceHistory || []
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
        <div className="text-xl text-slate-600">Loading collection details...</div>
      </div>
    );
  }

  const isAlreadySegregated = collection.segregationStatus === 'Fully Segregated';

  // Tab configuration for cleaner rendering
  const tabs = [
    { id: 'cash', label: 'Cash', icon: FaMoneyBillWave, color: 'emerald' },
    { id: 'cheque', label: 'Cheque', icon: FaFileInvoiceDollar, color: 'slate' },
    { id: 'credit', label: 'Credit', icon: FaCreditCard, color: 'orange' },
    { id: 'creditReceived', label: 'Credit Received', icon: FaCoins, color: 'teal' },
    { id: 'bounceReceived', label: 'Bounce Received', icon: FaBan, color: 'purple' }
  ];

  return (
    <>
      <div className="min-h-screen bg-slate-100">
        {/* Clean Header */}
        <div className="bg-white border-b border-slate-200">
          <div className="max-w-7xl mx-auto px-6 py-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-4">
                <button
                  onClick={() => navigate('/driver-collections')}
                  className="p-2 text-slate-500 hover:text-slate-700 hover:bg-slate-100 rounded-lg transition-colors"
                >
                  <FaArrowLeft className="text-lg" />
                </button>
                <div>
                  <h1 className="text-xl font-bold text-slate-800">Collection Bifurcation</h1>
                  <div className="flex items-center gap-4 text-sm text-slate-500 mt-1">
                    <span className="flex items-center gap-1">
                      <FaTruck className="text-slate-400" />
                      {collection.driverId?.name || collection.driverName || 'N/A'}
                    </span>
                    <span className="flex items-center gap-1">
                      <FaCalendarAlt className="text-slate-400" />
                      {new Date(collection.collectionDate || collection.date).toLocaleDateString()}
                    </span>
                  </div>
                </div>
              </div>
              
              {isAlreadySegregated ? (
                <div className="flex items-center gap-2 px-4 py-2 bg-emerald-50 text-emerald-700 rounded-lg border border-emerald-200">
                  <FaCheckCircle />
                  <span className="font-semibold">Submitted</span>
                </div>
              ) : (
                <div className="flex items-center gap-3">
                  {!isFullyBifurcated() && (
                    <span className="text-xs text-amber-600 bg-amber-50 px-3 py-1 rounded-full">
                      Pending bifurcation
                    </span>
                  )}
                  <button
                    onClick={handleSaveAllAllocations}
                    disabled={loading || !isFullyBifurcated()}
                    className={`flex items-center gap-2 px-5 py-2.5 rounded-lg font-medium transition-colors ${
                      isFullyBifurcated()
                        ? 'bg-slate-800 text-white hover:bg-slate-900'
                        : 'bg-slate-200 text-slate-400 cursor-not-allowed'
                    }`}
                  >
                    <FaSave /> {loading ? 'Saving...' : 'Save & Submit'}
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>

        <div className="max-w-7xl mx-auto px-6 py-6">
          {/* Expected Collection Breakdown - Compact Inline */}
          {collection.driverLoadId && (
            <div className="mb-4 bg-slate-50 border border-slate-200 rounded-lg px-4 py-2">
              <div className="flex items-center flex-wrap gap-x-6 gap-y-1 text-sm">
                <span className="flex items-center gap-1.5 text-slate-700 font-medium">
                  <FaTruck className="text-slate-500" /> Load: {collection.driverLoadId.loadNumber}
                </span>
                <span className="text-slate-400">|</span>
                <span className="text-slate-600">Picklist: <b className="text-slate-800">₹{(collection.driverLoadId.pickListId?.expectedCollection || collection.driverLoadId.pickListTotals?.totalMrpValue || 0).toLocaleString()}</b></span>
                <span className="text-amber-600">Manual: <b className="text-amber-700">₹{(collection.driverLoadId.manualProductsTotals?.totalValue || 0).toLocaleString()}</b></span>
                <span className="text-purple-600">Counter: <b className="text-purple-700">₹{(collection.driverLoadId.counterSalesTotals?.totalAmount || 0).toLocaleString()}</b></span>
                <span className="text-green-600">Expected: <b className="text-green-700">₹{(collection.driverLoadId.grandTotals?.totalExpectedCollection || 0).toLocaleString()}</b></span>
                {(() => {
                  const expected = collection.driverLoadId.grandTotals?.totalExpectedCollection || 0;
                  const collected = (collection.totalCashCollected || 0) + (collection.totalChequeReceived || 0) + (collection.totalCreditGiven || 0);
                  const variance = collected - expected;
                  return (
                    <span className={variance >= 0 ? 'text-green-600' : 'text-red-600'}>
                      Variance: <b>{variance >= 0 ? '+' : ''}₹{variance.toLocaleString()}</b> <span className="text-xs">({variance >= 0 ? 'Over' : 'Short'} {Math.abs((variance / expected) * 100).toFixed(1)}%)</span>
                    </span>
                  );
                })()}
              </div>
            </div>
          )}

          {/* Status Notice - Compact */}
          {isAlreadySegregated && (
            <div className="mb-4 px-4 py-2 bg-emerald-50 border border-emerald-200 rounded-lg flex items-center gap-2">
              <FaCheckCircle className="text-emerald-600" />
              <span className="text-sm text-emerald-700"><b>Collection Submitted</b> - View-only mode</span>
            </div>
          )}

          {/* DETAILED SECTION BREAKDOWN - Picklist, Manual Products, Counter Sales */}
          <div className="mb-6 space-y-4">
            <h3 className="text-[15px] font-bold text-[#000] flex items-center gap-2">
              <FaClipboardList className="text-[#0078d4]" />
              Collection Breakdown by Section
            </h3>

            {/* PICKLIST COLLECTION */}
            {collection.picklistCollection && (
              <div className="excel-container">
                <div className="flex items-center justify-between mb-3 pb-2 border-b border-[#d4d4d4]">
                  <h4 className="text-[14px] font-bold text-[#0078d4] flex items-center gap-2">
                    <FaClipboardList />
                    Picklist Collection
                  </h4>
                  <span className="text-[13px] text-[#000] font-bold">
                    Expected: ₹{(collection.picklistCollection.expectedAmount || 0).toLocaleString()}
                  </span>
                </div>
                
                <div className="grid grid-cols-1 md:grid-cols-4 gap-3 mb-3">
                  {/* Cash */}
                  <div className="bg-[#dff6dd] border border-[#107c10] p-3">
                    <div className="text-[11px] text-[#000] font-medium mb-1">Cash Collected</div>
                    <div className="text-[16px] font-bold text-[#107c10]">
                      ₹{(collection.picklistCollection.cashCollection?.totalCash || 0).toLocaleString()}
                    </div>
                    {collection.picklistCollection.cashCollection?.denominations && collection.picklistCollection.cashCollection.denominations.length > 0 && (
                      <div className="mt-2 text-[11px]">
                        {collection.picklistCollection.cashCollection.denominations.map((d, idx) => (
                          <div key={idx} className="flex justify-between text-[#000]">
                            <span>₹{d.noteValue} × {d.noteCount}</span>
                            <span className="font-bold">₹{d.totalValue}</span>
                          </div>
                        ))}
                        {collection.picklistCollection.cashCollection.coins > 0 && (
                          <div className="flex justify-between text-[#000] pt-1 border-t border-[#107c10]">
                            <span>Coins</span>
                            <span className="font-bold">₹{collection.picklistCollection.cashCollection.coins}</span>
                          </div>
                        )}
                      </div>
                    )}
                  </div>

                  {/* Cheque */}
                  <div className="bg-[#f3e5f5] border border-[#8764b8] p-3">
                    <div className="text-[11px] text-[#000] font-medium mb-1">Cheque Received</div>
                    <div className="text-[16px] font-bold text-[#8764b8]">
                      ₹{(collection.picklistCollection.chequeAmount || 0).toLocaleString()}
                    </div>
                  </div>

                  {/* Credit */}
                  <div className="bg-[#fff4ce] border border-[#ca5010] p-3">
                    <div className="text-[11px] text-[#000] font-medium mb-1">Credit Given</div>
                    <div className="text-[16px] font-bold text-[#d83b01]">
                      ₹{(collection.picklistCollection.creditAmount || 0).toLocaleString()}
                    </div>
                  </div>

                  {/* Bill Cancelled */}
                  <div className="bg-[#fde7e9] border border-[#c50f1f] p-3">
                    <div className="text-[11px] text-[#000] font-medium mb-1">Bill Cancelled</div>
                    <div className="text-[16px] font-bold text-[#c50f1f]">
                      ₹{(collection.picklistCollection.totalBillCancelAmount || 0).toLocaleString()}
                    </div>
                    {collection.picklistCollection.billCancelItems && collection.picklistCollection.billCancelItems.length > 0 && (
                      <div className="text-[10px] text-[#000] mt-1">
                        {collection.picklistCollection.billCancelItems.length} item(s)
                      </div>
                    )}
                  </div>
                </div>

                {/* Variance */}
                <div className={`text-right text-[13px] font-bold ${collection.picklistCollection.variance >= 0 ? 'text-[#107c10]' : 'text-[#c50f1f]'}`}>
                  Variance: {collection.picklistCollection.variance >= 0 ? '+' : ''}₹{(collection.picklistCollection.variance || 0).toLocaleString()}
                </div>

                {/* Bifurcation Progress */}
                {!isAlreadySegregated && (() => {
                  const sectionAlloc = getSectionAllocations.picklist;
                  const sectionTotals = getSectionTotals.picklist;
                  const totalAllocated = sectionAlloc.cash + sectionAlloc.cheque + sectionAlloc.credit;
                  const totalExpected = sectionTotals.expectedCash + sectionTotals.expectedCheque + sectionTotals.expectedCredit;
                  const progress = totalExpected > 0 ? (totalAllocated / totalExpected) * 100 : 0;
                  
                  return totalExpected > 0 ? (
                    <div className="mt-3 pt-3 border-t border-[#d4d4d4]">
                      <div className="flex items-center justify-between mb-2">
                        <span className="text-[11px] font-bold text-[#000]">Bifurcation Progress</span>
                        <span className={`text-[11px] font-bold ${progress === 100 ? 'text-[#107c10]' : 'text-[#ca5010]'}`}>
                          {progress.toFixed(1)}% Complete
                        </span>
                      </div>
                      <div className="w-full bg-[#e0e0e0] rounded-full h-2 mb-2">
                        <div 
                          className={`h-2 rounded-full transition-all ${progress === 100 ? 'bg-[#107c10]' : 'bg-[#0078d4]'}`}
                          style={{ width: `${Math.min(progress, 100)}%` }}
                        ></div>
                      </div>
                      <div className="grid grid-cols-3 gap-2 text-[10px]">
                        <div className="flex justify-between">
                          <span className="text-[#666]">Cash:</span>
                          <span className="font-bold text-[#000]">₹{sectionAlloc.cash.toLocaleString()}/₹{sectionTotals.expectedCash.toLocaleString()}</span>
                        </div>
                        <div className="flex justify-between">
                          <span className="text-[#666]">Cheque:</span>
                          <span className="font-bold text-[#000]">₹{sectionAlloc.cheque.toLocaleString()}/₹{sectionTotals.expectedCheque.toLocaleString()}</span>
                        </div>
                        <div className="flex justify-between">
                          <span className="text-[#666]">Credit:</span>
                          <span className="font-bold text-[#000]">₹{sectionAlloc.credit.toLocaleString()}/₹{sectionTotals.expectedCredit.toLocaleString()}</span>
                        </div>
                      </div>
                    </div>
                  ) : null;
                })()}
              </div>
            )}

            {/* MANUAL PRODUCTS COLLECTION */}
            {collection.manualProductsCollection && (
              <div className="excel-container">
                <div className="flex items-center justify-between mb-3 pb-2 border-b border-[#d4d4d4]">
                  <h4 className="text-[14px] font-bold text-[#ca5010] flex items-center gap-2">
                    <FaShoppingCart />
                    Manual Products Collection
                  </h4>
                  <span className="text-[13px] text-[#000] font-bold">
                    Expected: ₹{(collection.manualProductsCollection.expectedAmount || 0).toLocaleString()}
                  </span>
                </div>
                
                <div className="grid grid-cols-1 md:grid-cols-4 gap-3 mb-3">
                  {/* Cash */}
                  <div className="bg-[#dff6dd] border border-[#107c10] p-3">
                    <div className="text-[11px] text-[#000] font-medium mb-1">Cash Collected</div>
                    <div className="text-[16px] font-bold text-[#107c10]">
                      ₹{(collection.manualProductsCollection.cashCollection?.totalCash || 0).toLocaleString()}
                    </div>
                    {collection.manualProductsCollection.cashCollection?.denominations && collection.manualProductsCollection.cashCollection.denominations.length > 0 && (
                      <div className="mt-2 text-[11px]">
                        {collection.manualProductsCollection.cashCollection.denominations.map((d, idx) => (
                          <div key={idx} className="flex justify-between text-[#000]">
                            <span>₹{d.noteValue} × {d.noteCount}</span>
                            <span className="font-bold">₹{d.totalValue}</span>
                          </div>
                        ))}
                        {collection.manualProductsCollection.cashCollection.coins > 0 && (
                          <div className="flex justify-between text-[#000] pt-1 border-t border-[#107c10]">
                            <span>Coins</span>
                            <span className="font-bold">₹{collection.manualProductsCollection.cashCollection.coins}</span>
                          </div>
                        )}
                      </div>
                    )}
                  </div>

                  {/* Cheque */}
                  <div className="bg-[#f3e5f5] border border-[#8764b8] p-3">
                    <div className="text-[11px] text-[#000] font-medium mb-1">Cheque Received</div>
                    <div className="text-[16px] font-bold text-[#8764b8]">
                      ₹{(collection.manualProductsCollection.chequeAmount || 0).toLocaleString()}
                    </div>
                  </div>

                  {/* Credit */}
                  <div className="bg-[#fff4ce] border border-[#ca5010] p-3">
                    <div className="text-[11px] text-[#000] font-medium mb-1">Credit Given</div>
                    <div className="text-[16px] font-bold text-[#d83b01]">
                      ₹{(collection.manualProductsCollection.creditAmount || 0).toLocaleString()}
                    </div>
                  </div>

                  {/* Bill Cancelled */}
                  <div className="bg-[#fde7e9] border border-[#c50f1f] p-3">
                    <div className="text-[11px] text-[#000] font-medium mb-1">Bill Cancelled</div>
                    <div className="text-[16px] font-bold text-[#c50f1f]">
                      ₹{(collection.manualProductsCollection.totalBillCancelAmount || 0).toLocaleString()}
                    </div>
                    {collection.manualProductsCollection.billCancelItems && collection.manualProductsCollection.billCancelItems.length > 0 && (
                      <div className="text-[10px] text-[#000] mt-1">
                        {collection.manualProductsCollection.billCancelItems.length} item(s)
                      </div>
                    )}
                  </div>
                </div>

                {/* Variance */}
                <div className={`text-right text-[13px] font-bold ${collection.manualProductsCollection.variance >= 0 ? 'text-[#107c10]' : 'text-[#c50f1f]'}`}>
                  Variance: {collection.manualProductsCollection.variance >= 0 ? '+' : ''}₹{(collection.manualProductsCollection.variance || 0).toLocaleString()}
                </div>

                {/* Bifurcation Progress */}
                {!isAlreadySegregated && (() => {
                  const sectionAlloc = getSectionAllocations.manualProducts;
                  const sectionTotals = getSectionTotals.manualProducts;
                  const totalAllocated = sectionAlloc.cash + sectionAlloc.cheque + sectionAlloc.credit;
                  const totalExpected = sectionTotals.expectedCash + sectionTotals.expectedCheque + sectionTotals.expectedCredit;
                  const progress = totalExpected > 0 ? (totalAllocated / totalExpected) * 100 : 0;
                  
                  return totalExpected > 0 ? (
                    <div className="mt-3 pt-3 border-t border-[#d4d4d4]">
                      <div className="flex items-center justify-between mb-2">
                        <span className="text-[11px] font-bold text-[#000]">Bifurcation Progress</span>
                        <span className={`text-[11px] font-bold ${progress === 100 ? 'text-[#107c10]' : 'text-[#ca5010]'}`}>
                          {progress.toFixed(1)}% Complete
                        </span>
                      </div>
                      <div className="w-full bg-[#e0e0e0] rounded-full h-2 mb-2">
                        <div 
                          className={`h-2 rounded-full transition-all ${progress === 100 ? 'bg-[#107c10]' : 'bg-[#ca5010]'}`}
                          style={{ width: `${Math.min(progress, 100)}%` }}
                        ></div>
                      </div>
                      <div className="grid grid-cols-3 gap-2 text-[10px]">
                        <div className="flex justify-between">
                          <span className="text-[#666]">Cash:</span>
                          <span className="font-bold text-[#000]">₹{sectionAlloc.cash.toLocaleString()}/₹{sectionTotals.expectedCash.toLocaleString()}</span>
                        </div>
                        <div className="flex justify-between">
                          <span className="text-[#666]">Cheque:</span>
                          <span className="font-bold text-[#000]">₹{sectionAlloc.cheque.toLocaleString()}/₹{sectionTotals.expectedCheque.toLocaleString()}</span>
                        </div>
                        <div className="flex justify-between">
                          <span className="text-[#666]">Credit:</span>
                          <span className="font-bold text-[#000]">₹{sectionAlloc.credit.toLocaleString()}/₹{sectionTotals.expectedCredit.toLocaleString()}</span>
                        </div>
                      </div>
                    </div>
                  ) : null;
                })()}
              </div>
            )}

            {/* COUNTER SALES COLLECTION */}
            {collection.counterSalesCollection && collection.counterSalesCollection.orders && collection.counterSalesCollection.orders.length > 0 && (
              <div className="excel-container">
                <div className="flex items-center justify-between mb-3 pb-2 border-b border-[#d4d4d4]">
                  <h4 className="text-[14px] font-bold text-[#8764b8] flex items-center gap-2">
                    <FaCashRegister />
                    Counter Sales Collection
                  </h4>
                  <span className="text-[13px] text-[#000] font-bold">
                    Expected: ₹{(collection.counterSalesCollection.totalExpected || 0).toLocaleString()}
                  </span>
                </div>
                
                <div className="grid grid-cols-1 md:grid-cols-4 gap-3 mb-3">
                  {/* Cash */}
                  <div className="bg-[#dff6dd] border border-[#107c10] p-3">
                    <div className="text-[11px] text-[#000] font-medium mb-1">Cash Collected</div>
                    <div className="text-[16px] font-bold text-[#107c10]">
                      ₹{(collection.counterSalesCollection.totalCashCollected || 0).toLocaleString()}
                    </div>
                  </div>

                  {/* Cheque */}
                  <div className="bg-[#f3e5f5] border border-[#8764b8] p-3">
                    <div className="text-[11px] text-[#000] font-medium mb-1">Cheque Received</div>
                    <div className="text-[16px] font-bold text-[#8764b8]">
                      ₹{(collection.counterSalesCollection.totalChequeCollected || 0).toLocaleString()}
                    </div>
                  </div>

                  {/* Credit */}
                  <div className="bg-[#fff4ce] border border-[#ca5010] p-3">
                    <div className="text-[11px] text-[#000] font-medium mb-1">Credit Given</div>
                    <div className="text-[16px] font-bold text-[#d83b01]">
                      ₹{(collection.counterSalesCollection.totalCreditGiven || 0).toLocaleString()}
                    </div>
                  </div>

                  {/* Bill Cancelled */}
                  <div className="bg-[#fde7e9] border border-[#c50f1f] p-3">
                    <div className="text-[11px] text-[#000] font-medium mb-1">Bill Cancelled</div>
                    <div className="text-[16px] font-bold text-[#c50f1f]">
                      ₹{(collection.counterSalesCollection.totalBillCancelAmount || 0).toLocaleString()}
                    </div>
                  </div>
                </div>

                {/* Orders List */}
                {collection.counterSalesCollection.orders.length > 0 && (
                  <div className="mt-3 pt-3 border-t border-[#d4d4d4]">
                    <div className="text-[12px] font-bold text-[#000] mb-2">Orders ({collection.counterSalesCollection.orders.length}):</div>
                    <div className="space-y-2">
                      {collection.counterSalesCollection.orders.map((order, idx) => (
                        <div key={idx} className="flex items-center justify-between text-[11px] bg-white border border-[#d4d4d4] p-2">
                          <div>
                            <span className="font-bold text-[#000]">{order.orderNumber}</span>
                            <span className="text-[#666] ml-2">{order.customerName}</span>
                          </div>
                          <div className="font-bold text-[#8764b8]">₹{(order.expectedAmount || 0).toLocaleString()}</div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {/* Variance */}
                <div className={`text-right text-[13px] font-bold ${collection.counterSalesCollection.totalVariance >= 0 ? 'text-[#107c10]' : 'text-[#c50f1f]'}`}>
                  Variance: {collection.counterSalesCollection.totalVariance >= 0 ? '+' : ''}₹{(collection.counterSalesCollection.totalVariance || 0).toLocaleString()}
                </div>

                {/* Bifurcation Progress */}
                {!isAlreadySegregated && (() => {
                  const sectionAlloc = getSectionAllocations.counterSales;
                  const sectionTotals = getSectionTotals.counterSales;
                  const totalAllocated = sectionAlloc.cash + sectionAlloc.cheque + sectionAlloc.credit;
                  const totalExpected = sectionTotals.expectedCash + sectionTotals.expectedCheque + sectionTotals.expectedCredit;
                  const progress = totalExpected > 0 ? (totalAllocated / totalExpected) * 100 : 0;
                  
                  return totalExpected > 0 ? (
                    <div className="mt-3 pt-3 border-t border-[#d4d4d4]">
                      <div className="flex items-center justify-between mb-2">
                        <span className="text-[11px] font-bold text-[#000]">Bifurcation Progress</span>
                        <span className={`text-[11px] font-bold ${progress === 100 ? 'text-[#107c10]' : 'text-[#8764b8]'}`}>
                          {progress.toFixed(1)}% Complete
                        </span>
                      </div>
                      <div className="w-full bg-[#e0e0e0] rounded-full h-2 mb-2">
                        <div 
                          className={`h-2 rounded-full transition-all ${progress === 100 ? 'bg-[#107c10]' : 'bg-[#8764b8]'}`}
                          style={{ width: `${Math.min(progress, 100)}%` }}
                        ></div>
                      </div>
                      <div className="grid grid-cols-3 gap-2 text-[10px]">
                        <div className="flex justify-between">
                          <span className="text-[#666]">Cash:</span>
                          <span className="font-bold text-[#000]">₹{sectionAlloc.cash.toLocaleString()}/₹{sectionTotals.expectedCash.toLocaleString()}</span>
                        </div>
                        <div className="flex justify-between">
                          <span className="text-[#666]">Cheque:</span>
                          <span className="font-bold text-[#000]">₹{sectionAlloc.cheque.toLocaleString()}/₹{sectionTotals.expectedCheque.toLocaleString()}</span>
                        </div>
                        <div className="flex justify-between">
                          <span className="text-[#666]">Credit:</span>
                          <span className="font-bold text-[#000]">₹{sectionAlloc.credit.toLocaleString()}/₹{sectionTotals.expectedCredit.toLocaleString()}</span>
                        </div>
                      </div>
                    </div>
                  ) : null;
                })()}
              </div>
            )}

            {/* COMMON COLLECTION - Credit/Bounce Received, Bottles, Expenses */}
            {collection.commonCollection && (
              <div className="excel-container">
                <h4 className="text-[14px] font-bold text-[#0078d4] mb-3 flex items-center gap-2">
                  <FaCoins />
                  Common Collection (Credit/Bounce Received, Bottles, Expenses)
                </h4>
                
                <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
                  {/* Credit Received */}
                  <div className="bg-[#e1f5fe] border border-[#0078d4] p-3">
                    <div className="text-[11px] text-[#000] font-medium mb-1">Credit Received</div>
                    <div className="text-[13px] font-bold text-[#0078d4]">
                      Cash: ₹{(collection.commonCollection.creditReceivedCash || 0).toLocaleString()}
                    </div>
                    <div className="text-[13px] font-bold text-[#8764b8]">
                      Cheque: ₹{(collection.commonCollection.creditReceivedCheque || 0).toLocaleString()}
                    </div>
                    <div className="text-[11px] text-[#000] font-bold mt-1 pt-1 border-t border-[#0078d4]">
                      Total: ₹{(collection.commonCollection.totalCreditReceived || 0).toLocaleString()}
                    </div>
                  </div>

                  {/* Bounce Received */}
                  <div className="bg-[#fff3cd] border border-[#ca5010] p-3">
                    <div className="text-[11px] text-[#000] font-medium mb-1">Bounce Received</div>
                    <div className="text-[13px] font-bold text-[#0078d4]">
                      Cash: ₹{(collection.commonCollection.bounceReceivedCash || 0).toLocaleString()}
                    </div>
                    <div className="text-[13px] font-bold text-[#8764b8]">
                      Cheque: ₹{(collection.commonCollection.bounceReceivedCheque || 0).toLocaleString()}
                    </div>
                    <div className="text-[11px] text-[#000] font-bold mt-1 pt-1 border-t border-[#ca5010]">
                      Total: ₹{(collection.commonCollection.totalBounceReceived || 0).toLocaleString()}
                    </div>
                  </div>

                  {/* Bottles & Crates */}
                  <div className="bg-[#f0f0f0] border border-[#666] p-3">
                    <div className="text-[11px] text-[#000] font-medium mb-1">Bottles & Crates</div>
                    <div className="text-[13px] text-[#000]">
                      Empty Bottles: <b>{collection.commonCollection.emptyBottlesReceived || 0}</b>
                    </div>
                    <div className="text-[13px] text-[#000]">
                      Full Crates: <b>{collection.commonCollection.fullCratesReturned || 0}</b>
                    </div>
                    <div className="text-[13px] text-[#000]">
                      Empty Crates: <b>{collection.commonCollection.emptyCratesReturned || 0}</b>
                    </div>
                  </div>

                  {/* Daily Expense */}
                  <div className="bg-[#fde7e9] border border-[#c50f1f] p-3">
                    <div className="text-[11px] text-[#000] font-medium mb-1">Daily Expense</div>
                    <div className="text-[16px] font-bold text-[#c50f1f]">
                      ₹{(collection.commonCollection.dailyExpenseAmount || 0).toLocaleString()}
                    </div>
                  </div>
                </div>
              </div>
            )}

            {/* GRAND TOTALS */}
            <div className="excel-container bg-[#f9f9f9]">
              <h4 className="text-[15px] font-bold text-[#000] mb-3">Grand Totals (All Sections Combined)</h4>
              <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
                <div>
                  <div className="text-[11px] text-[#000]">Total Expected</div>
                  <div className="text-[16px] font-bold text-[#000]">₹{(collection.grandTotals?.totalExpected || collection.expectedCash || 0).toLocaleString()}</div>
                </div>
                <div>
                  <div className="text-[11px] text-[#000]">Total Cash</div>
                  <div className="text-[16px] font-bold text-[#107c10]">₹{(collection.grandTotals?.totalCashCollected || collection.totalCashCollected || 0).toLocaleString()}</div>
                </div>
                <div>
                  <div className="text-[11px] text-[#000]">Total Cheque</div>
                  <div className="text-[16px] font-bold text-[#8764b8]">₹{(collection.grandTotals?.totalChequeCollected || collection.totalChequeReceived || 0).toLocaleString()}</div>
                </div>
                <div>
                  <div className="text-[11px] text-[#000]">Total Credit</div>
                  <div className="text-[16px] font-bold text-[#d83b01]">₹{(collection.grandTotals?.totalCreditGiven || collection.totalCreditGiven || 0).toLocaleString()}</div>
                </div>
                <div>
                  <div className="text-[11px] text-[#000]">Bill Cancelled</div>
                  <div className="text-[16px] font-bold text-[#c50f1f]">₹{(collection.grandTotals?.totalBillCancelled || collection.totalBillCancelAmount || 0).toLocaleString()}</div>
                </div>
                <div>
                  <div className="text-[11px] text-[#000]">Credit Received</div>
                  <div className="text-[16px] font-bold text-[#0078d4]">₹{(collection.grandTotals?.totalCreditReceived || 0).toLocaleString()}</div>
                </div>
                <div>
                  <div className="text-[11px] text-[#000]">Bounce Received</div>
                  <div className="text-[16px] font-bold text-[#ca5010]">₹{(collection.grandTotals?.totalBounceReceived || 0).toLocaleString()}</div>
                </div>
                <div>
                  <div className="text-[11px] text-[#000]">Total Variance</div>
                  <div className={`text-[16px] font-bold ${(collection.grandTotals?.variance || collection.variance || 0) >= 0 ? 'text-[#107c10]' : 'text-[#c50f1f]'}`}>
                    {(collection.grandTotals?.variance || collection.variance || 0) >= 0 ? '+' : ''}₹{(collection.grandTotals?.variance || collection.variance || 0).toLocaleString()}
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* Quick Stats Row - Compact Single Line */}
          <div className="flex items-center flex-wrap gap-3 mb-4 p-3 bg-white border border-slate-200 rounded-lg">
            {/* Total */}
            <div className="flex items-center gap-2 px-3 py-1.5 bg-indigo-50 rounded-lg">
              <FaReceipt className="text-indigo-600" />
              <span className="text-xs text-slate-500">TOTAL</span>
              <span className="font-bold text-slate-800">₹{((collection.totalCashCollected || 0) + (collection.totalChequeReceived || 0) + (collection.totalCreditGiven || 0)).toLocaleString()}</span>
            </div>

            {/* Cash */}
            <div className={`flex items-center gap-2 px-3 py-1.5 rounded-lg ${getRemainingCash() === 0 ? 'bg-emerald-50' : 'bg-amber-50'}`}>
              <FaMoneyBillWave className={getRemainingCash() === 0 ? 'text-emerald-600' : 'text-amber-600'} />
              <span className="text-xs text-slate-500">CASH</span>
              <span className="font-bold text-slate-800">₹{(collection.totalCashCollected || 0).toLocaleString()}</span>
              {getRemainingCash() > 0 && <span className="text-xs text-amber-600">(-₹{getRemainingCash().toLocaleString()})</span>}
            </div>

            {/* Cheque */}
            <div className={`flex items-center gap-2 px-3 py-1.5 rounded-lg ${getRemainingCheque() === 0 ? 'bg-emerald-50' : 'bg-amber-50'}`}>
              <FaFileInvoiceDollar className={getRemainingCheque() === 0 ? 'text-emerald-600' : 'text-amber-600'} />
              <span className="text-xs text-slate-500">CHEQUE</span>
              <span className="font-bold text-slate-800">₹{(collection.totalChequeReceived || 0).toLocaleString()}</span>
              {getRemainingCheque() > 0 && <span className="text-xs text-amber-600">(-₹{getRemainingCheque().toLocaleString()})</span>}
            </div>

            {/* Credit */}
            <div className={`flex items-center gap-2 px-3 py-1.5 rounded-lg ${getRemainingCredit() === 0 ? 'bg-emerald-50' : 'bg-amber-50'}`}>
              <FaCreditCard className={getRemainingCredit() === 0 ? 'text-emerald-600' : 'text-amber-600'} />
              <span className="text-xs text-slate-500">CREDIT</span>
              <span className="font-bold text-slate-800">₹{(collection.totalCreditGiven || 0).toLocaleString()}</span>
              {getRemainingCredit() > 0 && <span className="text-xs text-amber-600">(-₹{getRemainingCredit().toLocaleString()})</span>}
            </div>

            {/* Credit Received */}
            {((collection.creditReceivedCash || 0) + (collection.creditReceivedCheque || 0)) > 0 && (
              <div className={`flex items-center gap-2 px-3 py-1.5 rounded-lg ${getRemainingCreditReceived() === 0 ? 'bg-emerald-50' : 'bg-slate-100'}`}>
                <FaCoins className={getRemainingCreditReceived() === 0 ? 'text-emerald-600' : 'text-slate-600'} />
                <span className="text-xs text-slate-500">CR RECV</span>
                <span className="font-bold text-slate-800">₹{((collection.creditReceivedCash || 0) + (collection.creditReceivedCheque || 0)).toLocaleString()}</span>
              </div>
            )}

            {/* Bounce Received */}
            {((collection.bounceReceivedCash || 0) + (collection.bounceReceivedCheque || 0)) > 0 && (
              <div className={`flex items-center gap-2 px-3 py-1.5 rounded-lg ${getRemainingBounceReceived() === 0 ? 'bg-emerald-50' : 'bg-slate-100'}`}>
                <FaBan className={getRemainingBounceReceived() === 0 ? 'text-emerald-600' : 'text-slate-600'} />
                <span className="text-xs text-slate-500">BOUNCE</span>
                <span className="font-bold text-slate-800">₹{((collection.bounceReceivedCash || 0) + (collection.bounceReceivedCheque || 0)).toLocaleString()}</span>
              </div>
            )}
          </div>

          {/* Cash Denomination Breakdown Section - Compact Inline Design - AGGREGATED */}
          {collection.denominations && collection.denominations.length > 0 && (
            <div className="mb-6 bg-gradient-to-r from-emerald-50 to-green-50 border border-emerald-200 rounded-xl px-4 py-3">
              <div className="flex items-center flex-wrap gap-x-4 gap-y-2">
                <div className="flex items-center gap-2">
                  <FaMoneyBillWave className="text-emerald-600" />
                  <span className="text-[13px] font-bold text-[#000]">Total Cash Denominations (All Sections Combined):</span>
                </div>
                <div className="flex items-center flex-wrap gap-2">
                  {[2000, 500, 200, 100, 50, 20, 10].map(noteValue => {
                    // Aggregate all denominations with same noteValue
                    const totalCount = collection.denominations
                      .filter(d => d.noteValue === noteValue)
                      .reduce((sum, d) => sum + (d.noteCount || 0), 0);
                    const totalValue = collection.denominations
                      .filter(d => d.noteValue === noteValue)
                      .reduce((sum, d) => sum + (d.totalValue || 0), 0);
                    
                    if (totalCount === 0) return null;
                    return (
                      <span key={noteValue} className="inline-flex items-center gap-1 bg-white border border-emerald-300 px-2.5 py-1 text-[13px] shadow-sm">
                        <span className="font-bold text-[#107c10]">₹{noteValue}</span>
                        <span className="text-[#000]">×{totalCount}</span>
                        <span className="text-[11px] text-[#000]">(₹{totalValue.toLocaleString()})</span>
                      </span>
                    );
                  })}
                  {(collection.coins || 0) > 0 && (
                    <span className="inline-flex items-center gap-1 bg-white border border-amber-300 px-2.5 py-1 text-[13px] shadow-sm">
                      <span className="font-bold text-[#ca5010]">Coins</span>
                      <span className="text-[#000]">₹{collection.coins}</span>
                    </span>
                  )}
                </div>
                <span className="ml-auto text-[14px] font-bold text-[#000] bg-emerald-100 px-3 py-1">
                  Total Cash: ₹{(collection.totalCashCollected || 0).toLocaleString()}
                </span>
              </div>
            </div>
          )}

          {/* Additional Info Row - Bill Cancel, Empty Bottles */}
          {((collection.billCancelItems?.length > 0) || (collection.emptyBottlesReturned > 0)) && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mb-6">
              {collection.billCancelItems?.length > 0 && (
                <div className="bg-rose-50 border border-rose-200 rounded-lg p-4">
                  <div className="flex items-center justify-between gap-2 mb-3">
                    <div className="flex items-center gap-2">
                      <FaReceipt className="text-rose-600" />
                      <span className="font-semibold text-rose-800">Bill Cancelled Items ({collection.billCancelItems.length})</span>
                    </div>
                    <span className="text-sm font-bold text-rose-700 bg-rose-100 px-2 py-1 rounded">
                      Total: ₹{(collection.totalBillCancelAmount || 0).toLocaleString()}
                    </span>
                  </div>
                  <div className="space-y-2">
                    {collection.billCancelItems.map((item, idx) => (
                      <div key={idx} className="bg-white border border-rose-100 rounded-lg p-2">
                        <div className="flex justify-between items-start">
                          <div>
                            <span className="font-medium text-rose-800">{item.productName || 'Unknown Product'}</span>
                            <div className="text-xs text-rose-600 mt-1">
                              Qty: {item.quantity || 0} × ₹{(item.price || 0).toLocaleString()}
                            </div>
                          </div>
                          <span className="font-bold text-rose-700">₹{(item.total || 0).toLocaleString()}</span>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}
              {collection.emptyBottlesReturned > 0 && (
                <div className="bg-amber-50 border border-amber-200 rounded-lg p-4">
                  <div className="flex items-center gap-2">
                    <FaWineBottle className="text-amber-600" />
                    <span className="font-semibold text-amber-800">Empty Bottles Returned</span>
                  </div>
                  <p className="text-2xl font-bold text-amber-700 mt-2">{collection.emptyBottlesReturned}</p>
                </div>
              )}
            </div>
          )}

          {/* Tabs Section */}
          <div className="bg-white rounded-lg border border-slate-200">
            {/* Tab Navigation */}
            <div className="flex border-b border-slate-200 overflow-x-auto">
              {tabs.map((tab) => {
                const Icon = tab.icon;
                const isActive = activeTab === tab.id;
                return (
                  <button
                    key={tab.id}
                    onClick={() => setActiveTab(tab.id)}
                    className={`flex items-center gap-2 px-5 py-3 text-sm font-medium whitespace-nowrap transition-colors border-b-2 -mb-px ${
                      isActive
                        ? `text-${tab.color}-700 border-${tab.color}-600 bg-${tab.color}-50`
                        : 'text-slate-500 border-transparent hover:text-slate-700 hover:bg-slate-50'
                    }`}
                  >
                    <Icon className={isActive ? `text-${tab.color}-600` : ''} />
                    {tab.label}
                  </button>
                );
              })}
            </div>

            <div className="p-6">
              {/* Cash Tab */}
              {activeTab === 'cash' && (
                <div>
                  <div className="flex justify-between items-center mb-4">
                    <div>
                      <h3 className="text-lg font-semibold text-slate-800">Cash Allocations</h3>
                      <p className="text-sm text-slate-500">
                        Allocated: ₹{getTotalAllocatedCash().toLocaleString()} / ₹{(collection?.totalCashCollected || 0).toLocaleString()}
                      </p>
                    </div>
                    {!isAlreadySegregated && (
                      <button
                        onClick={() => setShowAddCashModal(true)}
                        className="flex items-center gap-2 bg-emerald-600 text-white px-4 py-2 rounded-lg hover:bg-emerald-700 text-sm font-medium"
                      >
                        <FaPlus /> Add Cash
                      </button>
                    )}
                  </div>

                  {cashAllocations.length === 0 ? (
                    <div className="text-center py-12 bg-slate-50 rounded-lg">
                      <FaMoneyBillWave className="text-5xl mx-auto mb-4 text-slate-300" />
                      <p className="text-slate-600 font-medium">No cash allocations yet</p>
                      <p className="text-sm text-slate-400 mt-1">Click "Add Cash" to start bifurcating</p>
                    </div>
                  ) : (
                    <div className="overflow-x-auto">
                      <table className="min-w-full">
                        <thead>
                          <tr className="bg-slate-50">
                            <th className="px-4 py-3 text-left text-xs font-semibold text-slate-600 uppercase tracking-wider">Shop</th>
                            <th className="px-4 py-3 text-left text-xs font-semibold text-slate-600 uppercase tracking-wider">Type</th>
                            <th className="px-4 py-3 text-left text-xs font-semibold text-slate-600 uppercase tracking-wider">Bill Section</th>
                            <th className="px-4 py-3 text-left text-xs font-semibold text-slate-600 uppercase tracking-wider">Amount</th>
                            <th className="px-4 py-3 text-left text-xs font-semibold text-slate-600 uppercase tracking-wider">Denomination</th>
                            <th className="px-4 py-3 text-left text-xs font-semibold text-slate-600 uppercase tracking-wider">Remarks</th>
                            <th className="px-4 py-3 text-left text-xs font-semibold text-slate-600 uppercase tracking-wider">Action</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                          {cashAllocations.map((item) => (
                            <tr key={item.id} className="hover:bg-slate-50">
                              <td className="px-4 py-3 text-sm text-slate-800">
                                <div className="flex items-center">
                                  <FaStore className="text-slate-400 mr-2" />
                                  <div>
                                    <div className="font-semibold">{item.shopName}</div>
                                    {item.shopPhone && <div className="text-xs text-slate-500">{item.shopPhone}</div>}
                                  </div>
                                </div>
                              </td>
                              <td className="px-4 py-3 text-sm">
                                <span className={`px-2 py-1 rounded text-xs font-semibold ${
                                  item.shopType === 'Retailer' ? 'bg-slate-100 text-slate-800' : 'bg-slate-700 text-white'
                                }`}>
                                  {item.shopType || 'N/A'}
                                </span>
                              </td>
                              <td className="px-4 py-3 text-sm">
                                <span className={`px-2 py-1 rounded text-xs font-semibold ${
                                  item.billReference?.type === 'Picklist' ? 'bg-blue-100 text-blue-800' :
                                  item.billReference?.type === 'Manual' ? 'bg-orange-100 text-orange-800' :
                                  'bg-purple-100 text-purple-800'
                                }`}>
                                  {item.billReference?.type || item.billType || 'N/A'}
                                </span>
                              </td>
                              <td className="px-4 py-3 text-sm font-semibold text-emerald-600">
                                ₹{parseFloat(item.amount).toLocaleString()}
                              </td>
                              <td className="px-4 py-3 text-sm">
                                {item.denominations && item.denominations.length > 0 ? (
                                  <div className="group relative">
                                    <span className="text-emerald-600 cursor-help underline decoration-dotted">
                                      View Breakdown
                                    </span>
                                    <div className="hidden group-hover:block absolute z-10 bg-white border border-emerald-200 rounded-lg p-3 shadow-lg left-0 top-full mt-1 min-w-[200px]">
                                      <div className="text-xs font-semibold text-emerald-800 mb-2">Cash Denominations:</div>
                                      {item.denominations.map((d, idx) => (
                                        <div key={idx} className="flex justify-between text-xs text-emerald-700 mb-1">
                                          <span>₹{d.noteValue} × {d.noteCount}</span>
                                          <span className="font-semibold">₹{d.totalValue.toLocaleString()}</span>
                                        </div>
                                      ))}
                                      {item.coins > 0 && (
                                        <div className="flex justify-between text-xs text-amber-700 mb-1 pt-1 border-t border-slate-200">
                                          <span>Coins</span>
                                          <span className="font-semibold">₹{item.coins}</span>
                                        </div>
                                      )}
                                    </div>
                                  </div>
                                ) : (
                                  <span className="text-slate-400">-</span>
                                )}
                              </td>
                              <td className="px-4 py-3 text-sm text-slate-600">{item.remarks || '-'}</td>
                              <td className="px-4 py-3 text-sm">
                                {!isAlreadySegregated && (
                                  <button
                                    onClick={() => handleDeleteCash(item.id)}
                                    className="text-rose-600 hover:text-rose-800"
                                  >
                                    <FaTrash />
                                  </button>
                                )}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                        <tfoot className="bg-slate-50">
                          <tr>
                            <td colSpan="3" className="px-4 py-3 text-sm font-bold text-slate-800">Total Allocated</td>
                            <td className="px-4 py-3 text-sm font-bold text-emerald-600">
                              ₹{getTotalAllocatedCash().toLocaleString()}
                            </td>
                            <td colSpan="3"></td>
                          </tr>
                        </tfoot>
                      </table>
                    </div>
                  )}
                </div>
              )}

              {/* Cheque Tab */}
              {activeTab === 'cheque' && (
                <div>
                  <div className="flex justify-between items-center mb-4">
                    <div>
                      <h3 className="text-lg font-semibold text-slate-800">Cheque Allocations</h3>
                      <p className="text-sm text-slate-500">
                        Allocated: ₹{getTotalAllocatedCheque().toLocaleString()} / ₹{(collection?.totalChequeReceived || 0).toLocaleString()}
                      </p>
                    </div>
                    {!isAlreadySegregated && (
                      <button
                        onClick={() => setShowAddChequeModal(true)}
                        className="flex items-center gap-2 bg-slate-700 text-white px-4 py-2 rounded-lg hover:bg-slate-800 text-sm font-medium"
                      >
                        <FaPlus /> Add Cheque
                      </button>
                    )}
                  </div>

                  {chequeAllocations.length === 0 ? (
                    <div className="text-center py-12 bg-slate-50 rounded-lg">
                      <FaFileInvoiceDollar className="text-5xl mx-auto mb-4 text-slate-300" />
                      <p className="text-slate-600 font-medium">No cheque allocations yet</p>
                      <p className="text-sm text-slate-400 mt-1">Click "Add Cheque" to start bifurcating</p>
                    </div>
                  ) : (
                    <div className="overflow-x-auto">
                      <table className="min-w-full">
                        <thead>
                          <tr className="bg-slate-50">
                            <th className="px-4 py-3 text-left text-xs font-semibold text-slate-600 uppercase tracking-wider">Shop</th>
                            <th className="px-4 py-3 text-left text-xs font-semibold text-slate-600 uppercase tracking-wider">Bill Section</th>
                            <th className="px-4 py-3 text-left text-xs font-semibold text-slate-600 uppercase tracking-wider">Cheque No.</th>
                            <th className="px-4 py-3 text-left text-xs font-semibold text-slate-600 uppercase tracking-wider">Bank</th>
                            <th className="px-4 py-3 text-left text-xs font-semibold text-slate-600 uppercase tracking-wider">Date</th>
                            <th className="px-4 py-3 text-left text-xs font-semibold text-slate-600 uppercase tracking-wider">Amount</th>
                            <th className="px-4 py-3 text-left text-xs font-semibold text-slate-600 uppercase tracking-wider">Status</th>
                            <th className="px-4 py-3 text-left text-xs font-semibold text-slate-600 uppercase tracking-wider">Action</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                          {chequeAllocations.map((item) => (
                            <tr key={item.id} className="hover:bg-slate-50">
                              <td className="px-4 py-3 text-sm text-slate-800">
                                <div className="font-semibold">{item.shopName}</div>
                                <div className="text-xs text-slate-500">{item.shopType || 'N/A'}</div>
                              </td>
                              <td className="px-4 py-3 text-sm">
                                <span className={`px-2 py-1 rounded text-xs font-semibold ${
                                  item.billReference?.type === 'Picklist' ? 'bg-blue-100 text-blue-800' :
                                  item.billReference?.type === 'Manual' ? 'bg-orange-100 text-orange-800' :
                                  'bg-purple-100 text-purple-800'
                                }`}>
                                  {item.billReference?.type || item.billType || 'N/A'}
                                </span>
                              </td>
                              <td className="px-4 py-3 text-sm text-slate-800 font-mono">{item.chequeNumber}</td>
                              <td className="px-4 py-3 text-sm text-slate-600">{item.bankName || '-'}</td>
                              <td className="px-4 py-3 text-sm text-slate-600">
                                {item.chequeDate ? new Date(item.chequeDate).toLocaleDateString() : '-'}
                              </td>
                              <td className="px-4 py-3 text-sm font-semibold text-slate-700">
                                ₹{parseFloat(item.amount).toLocaleString()}
                              </td>
                              <td className="px-4 py-3 text-sm">
                                <select
                                  value={item.status}
                                  onChange={(e) => handleUpdateChequeStatus(item.id, e.target.value)}
                                  className={`px-2 py-1 rounded text-xs font-semibold ${
                                    item.status === 'Cleared'
                                      ? 'bg-emerald-100 text-emerald-800'
                                      : item.status === 'Bounced'
                                      ? 'bg-rose-100 text-rose-800'
                                      : 'bg-amber-100 text-amber-800'
                                  }`}
                                >
                                  <option value="Pending">Pending</option>
                                  <option value="Cleared">Cleared</option>
                                  <option value="Bounced">Bounced</option>
                                </select>
                              </td>
                              <td className="px-4 py-3 text-sm">
                                {!isAlreadySegregated && (
                                  <button
                                    onClick={() => handleDeleteCheque(item.id)}
                                    className="text-rose-600 hover:text-rose-800"
                                  >
                                    <FaTrash />
                                  </button>
                                )}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                        <tfoot className="bg-slate-50">
                          <tr>
                            <td colSpan="5" className="px-4 py-3 text-sm font-bold text-slate-800">Total Allocated</td>
                            <td className="px-4 py-3 text-sm font-bold text-slate-700">
                              ₹{getTotalAllocatedCheque().toLocaleString()}
                            </td>
                            <td colSpan="2"></td>
                          </tr>
                        </tfoot>
                      </table>
                    </div>
                  )}
                </div>
              )}

              {/* Credit Tab */}
            {activeTab === 'credit' && (
              <div>
                {/* Current Collection Credits */}
                <div className="mb-8">
                  <div className="flex justify-between items-center mb-4">
                    <div>
                      <h3 className="text-lg font-semibold text-slate-800">Credit Allocations</h3>
                      <p className="text-sm text-slate-500">
                        Allocated: ₹{getTotalAllocatedCredit().toLocaleString()} / ₹{(collection?.totalCreditGiven || 0).toLocaleString()}
                      </p>
                    </div>
                    {!isAlreadySegregated && (
                      <button
                        onClick={() => setShowAddCreditModal(true)}
                        className="flex items-center gap-2 bg-orange-600 text-white px-4 py-2 rounded-lg hover:bg-orange-700 text-sm font-medium"
                      >
                        <FaPlus /> Add Credit
                      </button>
                    )}
                  </div>

                  {creditAllocations.length === 0 ? (
                    <div className="text-center py-12 bg-slate-50 rounded-lg">
                      <FaCreditCard className="text-5xl mx-auto mb-4 text-slate-300" />
                      <p className="text-slate-600 font-medium">No credit allocations yet</p>
                      <p className="text-sm text-slate-400 mt-1">Click "Add Credit" to start bifurcating</p>
                    </div>
                  ) : (
                    <div className="overflow-x-auto">
                      <table className="min-w-full">
                        <thead>
                          <tr className="bg-slate-50">
                            <th className="px-4 py-3 text-left text-xs font-semibold text-slate-600 uppercase tracking-wider">Shop</th>
                            <th className="px-4 py-3 text-left text-xs font-semibold text-slate-600 uppercase tracking-wider">Bill Section</th>
                            <th className="px-4 py-3 text-left text-xs font-semibold text-slate-600 uppercase tracking-wider">Credit Given</th>
                            <th className="px-4 py-3 text-left text-xs font-semibold text-slate-600 uppercase tracking-wider">Received</th>
                            <th className="px-4 py-3 text-left text-xs font-semibold text-slate-600 uppercase tracking-wider">Balance</th>
                            <th className="px-4 py-3 text-left text-xs font-semibold text-slate-600 uppercase tracking-wider">Remarks</th>
                            <th className="px-4 py-3 text-left text-xs font-semibold text-slate-600 uppercase tracking-wider">Action</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                          {creditAllocations.map((item) => {
                            const balance = parseFloat(item.creditAmount) - parseFloat(item.receivedAmount || 0);
                            return (
                              <tr key={item.id} className="hover:bg-slate-50">
                                <td className="px-4 py-3 text-sm text-slate-800">
                                  <div className="font-semibold">{item.shopName}</div>
                                  <div className="text-xs text-slate-500">{item.shopType || 'N/A'}</div>
                                </td>
                                <td className="px-4 py-3 text-sm">
                                  <span className={`px-2 py-1 rounded text-xs font-semibold ${
                                    item.billReference?.type === 'Picklist' ? 'bg-blue-100 text-blue-800' :
                                    item.billReference?.type === 'Manual' ? 'bg-orange-100 text-orange-800' :
                                    'bg-purple-100 text-purple-800'
                                  }`}>
                                    {item.billReference?.type || item.billType || 'N/A'}
                                  </span>
                                </td>
                                <td className="px-4 py-3 text-sm font-semibold text-orange-600">
                                  ₹{parseFloat(item.creditAmount).toLocaleString()}
                                </td>
                                <td className="px-4 py-3 text-sm font-semibold text-emerald-600">
                                  ₹{parseFloat(item.receivedAmount || 0).toLocaleString()}
                                </td>
                                <td className="px-4 py-3 text-sm font-semibold text-rose-600">
                                  ₹{(parseFloat(item.creditAmount) - parseFloat(item.receivedAmount || 0)).toLocaleString()}
                                </td>
                                <td className="px-4 py-3 text-sm text-slate-600">{item.remarks || '-'}</td>
                                <td className="px-4 py-3 text-sm">
                                  {!isAlreadySegregated && (
                                    <button
                                      onClick={() => handleDeleteCredit(item.id)}
                                      className="text-rose-600 hover:text-rose-800"
                                    >
                                      <FaTrash />
                                    </button>
                                  )}
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                        <tfoot className="bg-slate-50">
                          <tr>
                            <td colSpan="2" className="px-4 py-3 text-sm font-bold text-slate-800">Total</td>
                            <td className="px-4 py-3 text-sm font-bold text-orange-600">
                              ₹{getTotalAllocatedCredit().toLocaleString()}
                            </td>
                            <td className="px-4 py-3 text-sm font-bold text-emerald-600">
                              ₹{creditAllocations.reduce((sum, item) => sum + parseFloat(item.receivedAmount || 0), 0).toLocaleString()}
                            </td>
                            <td className="px-4 py-3 text-sm font-bold text-rose-600">
                              ₹{creditAllocations.reduce((sum, item) => sum + (parseFloat(item.creditAmount) - parseFloat(item.receivedAmount || 0)), 0).toLocaleString()}
                            </td>
                            <td colSpan="2"></td>
                          </tr>
                        </tfoot>
                      </table>
                    </div>
                  )}
                </div>

                {/* Previous Credits */}
                <div>
                  <div className="flex justify-between items-center mb-4">
                    <div>
                      <h3 className="text-lg font-semibold text-slate-800">Previous Credits History</h3>
                      <p className="text-sm text-slate-600">Track outstanding credits from previous transactions</p>
                    </div>
                    {!isAlreadySegregated && (
                      <button
                        onClick={() => setShowPreviousCreditModal(true)}
                        className="flex items-center gap-2 bg-slate-800 text-white px-4 py-2 rounded-lg hover:bg-slate-700 text-sm font-medium"
                      >
                        <FaPlus /> Add Previous Credit
                      </button>
                    )}
                  </div>

                  {previousCredits.length === 0 ? (
                    <div className="text-center py-12 text-slate-500 bg-slate-50 rounded-lg">
                      <FaCreditCard className="text-5xl mx-auto mb-4 text-slate-300" />
                      <p className="text-slate-600 font-medium">No previous credits recorded.</p>
                      <p className="text-sm text-slate-400 mt-1">Click "Add Previous Credit" to record outstanding credits</p>
                    </div>
                  ) : (
                    <div className="overflow-x-auto">
                      <table className="min-w-full">
                        <thead>
                          <tr className="bg-slate-50">
                            <th className="px-4 py-3 text-left text-xs font-semibold text-slate-600 uppercase tracking-wider">Shop Details</th>
                            <th className="px-4 py-3 text-left text-xs font-semibold text-slate-600 uppercase tracking-wider">Type</th>
                            <th className="px-4 py-3 text-left text-xs font-semibold text-slate-600 uppercase tracking-wider">Credit Amount</th>
                            <th className="px-4 py-3 text-left text-xs font-semibold text-slate-600 uppercase tracking-wider">Date Given</th>
                            <th className="px-4 py-3 text-left text-xs font-semibold text-slate-600 uppercase tracking-wider">Status</th>
                            <th className="px-4 py-3 text-left text-xs font-semibold text-slate-600 uppercase tracking-wider">Remarks</th>
                            <th className="px-4 py-3 text-left text-xs font-semibold text-slate-600 uppercase tracking-wider">Actions</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                          {previousCredits.map((item) => (
                            <tr key={item.id} className="hover:bg-slate-50">
                              <td className="px-4 py-3 text-sm text-slate-800">
                                <div className="flex items-center">
                                  <FaStore className="text-slate-400 mr-2" />
                                  <div>
                                    <div className="font-semibold">{item.shopName}</div>
                                    {item.shopPhone && <div className="text-xs text-slate-500">{item.shopPhone}</div>}
                                  </div>
                                </div>
                              </td>
                              <td className="px-4 py-3 text-sm">
                                <span className={`px-2 py-1 rounded text-xs font-semibold ${
                                  item.shopType === 'Retailer' ? 'bg-slate-100 text-slate-800' : 'bg-slate-700 text-white'
                                }`}>
                                  {item.shopType || 'N/A'}
                                </span>
                              </td>
                              <td className="px-4 py-3 text-sm font-semibold text-rose-600">
                                ₹{parseFloat(item.creditAmount).toLocaleString()}
                              </td>
                              <td className="px-4 py-3 text-sm text-slate-600">
                                {item.dateGiven ? new Date(item.dateGiven).toLocaleDateString() : '-'}
                              </td>
                              <td className="px-4 py-3 text-sm">
                                <span className="px-2 py-1 bg-rose-100 text-rose-800 rounded text-xs font-semibold">
                                  Outstanding
                                </span>
                              </td>
                              <td className="px-4 py-3 text-sm text-slate-600">{item.remarks || '-'}</td>
                              <td className="px-4 py-3 text-sm">
                                {!isAlreadySegregated && (
                                  <button
                                    onClick={() => handleDeletePreviousCredit(item.id)}
                                    className="text-rose-600 hover:text-rose-800"
                                  >
                                    <FaTrash />
                                  </button>
                                )}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                        <tfoot className="bg-rose-50">
                          <tr>
                            <td colSpan="2" className="px-4 py-3 text-sm font-bold text-slate-800">Total Outstanding</td>
                            <td className="px-4 py-3 text-sm font-bold text-rose-600">
                              ₹{previousCredits.reduce((sum, item) => sum + parseFloat(item.creditAmount), 0).toLocaleString()}
                            </td>
                            <td colSpan="4"></td>
                          </tr>
                        </tfoot>
                      </table>
                    </div>
                  )}
                </div>
              </div>
            )}

            {/* Credit Received Tab */}
            {activeTab === 'creditReceived' && (
              <div>
                <div className="flex justify-between items-center mb-4">
                  <div>
                    <h3 className="text-lg font-semibold text-slate-800">Credit Received Allocations</h3>
                    <p className="text-sm text-slate-500">
                      Allocated: ₹{getTotalAllocatedCreditReceived().toLocaleString()} / ₹{(collection?.commonCollection?.totalCreditReceived || 0).toLocaleString()}
                    </p>
                  </div>
                  {!isAlreadySegregated && (collection?.commonCollection?.totalCreditReceived || 0) > 0 && (
                    <button
                      onClick={() => setShowAddCreditReceivedModal(true)}
                      disabled={getRemainingCreditReceived() <= 0}
                      className={`flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-medium ${
                        getRemainingCreditReceived() > 0 
                          ? 'bg-slate-800 text-white hover:bg-slate-700' 
                          : 'bg-slate-200 text-slate-400 cursor-not-allowed'
                      }`}
                    >
                      <FaPlus /> Add Allocation {getRemainingCreditReceived() > 0 ? '' : '(Fully Allocated)'}
                    </button>
                  )}
                </div>

                {creditReceivedAllocations.length === 0 ? (
                  <div className="text-center py-12 bg-slate-50 rounded-lg">
                    <FaCoins className="text-5xl mx-auto mb-4 text-slate-300" />
                    <p className="text-slate-600 font-medium">No credit received allocations yet</p>
                    <p className="text-sm text-slate-400 mt-1">Click "Add Allocation" to start bifurcating</p>
                  </div>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="min-w-full">
                      <thead>
                        <tr className="bg-slate-50">
                          <th className="px-4 py-3 text-left text-xs font-semibold text-slate-600 uppercase tracking-wider">Shop</th>
                          <th className="px-4 py-3 text-left text-xs font-semibold text-slate-600 uppercase tracking-wider">Cash</th>
                          <th className="px-4 py-3 text-left text-xs font-semibold text-slate-600 uppercase tracking-wider">Cheque</th>
                          <th className="px-4 py-3 text-left text-xs font-semibold text-slate-600 uppercase tracking-wider">Cheque No.</th>
                          <th className="px-4 py-3 text-left text-xs font-semibold text-slate-600 uppercase tracking-wider">Total</th>
                          <th className="px-4 py-3 text-left text-xs font-semibold text-slate-600 uppercase tracking-wider">Action</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {creditReceivedAllocations.map((item) => (
                          <tr key={item.id} className="hover:bg-slate-50">
                            <td className="px-4 py-3 text-sm text-slate-800">
                              <div className="font-semibold">{item.shopName}</div>
                              <div className="text-xs text-slate-500">{item.shopType || 'N/A'}</div>
                            </td>
                            <td className="px-4 py-3 text-sm font-semibold text-emerald-600">
                              {item.cashAmount > 0 ? `₹${parseFloat(item.cashAmount).toLocaleString()}` : '-'}
                            </td>
                            <td className="px-4 py-3 text-sm font-semibold text-slate-700">
                              {item.chequeAmount > 0 ? `₹${parseFloat(item.chequeAmount).toLocaleString()}` : '-'}
                            </td>
                            <td className="px-4 py-3 text-sm text-slate-600 font-mono">
                              {item.chequeNumber || '-'}
                            </td>
                            <td className="px-4 py-3 text-sm font-semibold text-slate-700">
                              ₹{parseFloat(item.totalAmount || 0).toLocaleString()}
                            </td>
                            <td className="px-4 py-3 text-sm">
                              {!isAlreadySegregated && (
                                <button
                                  onClick={() => handleDeleteCreditReceived(item.id)}
                                  className="text-rose-600 hover:text-rose-800"
                                  title="Delete allocation"
                                >
                                  <FaTrash />
                                </button>
                              )}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                      <tfoot className="bg-slate-100">
                        <tr>
                          <td className="px-4 py-3 text-sm font-bold text-slate-800">Total</td>
                          <td className="px-4 py-3 text-sm font-bold text-emerald-600">
                            ₹{creditReceivedAllocations.reduce((sum, item) => sum + parseFloat(item.cashAmount || 0), 0).toLocaleString()}
                          </td>
                          <td className="px-4 py-3 text-sm font-bold text-slate-700">
                            ₹{creditReceivedAllocations.reduce((sum, item) => sum + parseFloat(item.chequeAmount || 0), 0).toLocaleString()}
                          </td>
                          <td></td>
                          <td className="px-4 py-3 text-sm font-bold text-slate-800">
                            ₹{getTotalAllocatedCreditReceived().toLocaleString()}
                          </td>
                          <td></td>
                        </tr>
                      </tfoot>
                    </table>
                  </div>
                )}
              </div>
            )}

            {/* Bounce Received Tab */}
            {activeTab === 'bounceReceived' && (
              <div>
                <div className="flex justify-between items-center mb-4">
                  <div>
                    <h3 className="text-lg font-semibold text-slate-800">Bounce Received Allocations</h3>
                    <p className="text-sm text-slate-500">
                      Allocated: ₹{getTotalAllocatedBounceReceived().toLocaleString()} / ₹{(collection?.commonCollection?.totalBounceReceived || 0).toLocaleString()}
                    </p>
                  </div>
                  {!isAlreadySegregated && (collection?.commonCollection?.totalBounceReceived || 0) > 0 && (
                    <button
                      onClick={() => setShowAddBounceReceivedModal(true)}
                      disabled={getRemainingBounceReceived() <= 0}
                      className={`flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-medium ${
                        getRemainingBounceReceived() > 0 
                          ? 'bg-slate-800 text-white hover:bg-slate-700' 
                          : 'bg-slate-200 text-slate-400 cursor-not-allowed'
                      }`}
                    >
                      <FaPlus /> Add Allocation {getRemainingBounceReceived() > 0 ? '' : '(Fully Allocated)'}
                    </button>
                  )}
                </div>

                {bounceReceivedAllocations.length === 0 ? (
                  <div className="text-center py-12 bg-slate-50 rounded-lg">
                    <FaBan className="text-5xl mx-auto mb-4 text-slate-300" />
                    <p className="text-slate-600 font-medium">No bounce received allocations yet</p>
                    <p className="text-sm text-slate-400 mt-1">Click "Add Allocation" to start bifurcating</p>
                  </div>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="min-w-full">
                      <thead>
                        <tr className="bg-slate-50">
                          <th className="px-4 py-3 text-left text-xs font-semibold text-slate-600 uppercase tracking-wider">Shop</th>
                          <th className="px-4 py-3 text-left text-xs font-semibold text-slate-600 uppercase tracking-wider">Cash</th>
                          <th className="px-4 py-3 text-left text-xs font-semibold text-slate-600 uppercase tracking-wider">Cheque</th>
                          <th className="px-4 py-3 text-left text-xs font-semibold text-slate-600 uppercase tracking-wider">Cheque No.</th>
                          <th className="px-4 py-3 text-left text-xs font-semibold text-slate-600 uppercase tracking-wider">Total</th>
                          <th className="px-4 py-3 text-left text-xs font-semibold text-slate-600 uppercase tracking-wider">Action</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {bounceReceivedAllocations.map((item) => (
                          <tr key={item.id} className="hover:bg-slate-50">
                            <td className="px-4 py-3 text-sm text-slate-800">
                              <div className="font-semibold">{item.shopName}</div>
                              <div className="text-xs text-slate-500">{item.shopType || 'N/A'}</div>
                            </td>
                            <td className="px-4 py-3 text-sm font-semibold text-emerald-600">
                              {item.cashAmount > 0 ? `₹${parseFloat(item.cashAmount).toLocaleString()}` : '-'}
                            </td>
                            <td className="px-4 py-3 text-sm font-semibold text-slate-700">
                              {item.chequeAmount > 0 ? `₹${parseFloat(item.chequeAmount).toLocaleString()}` : '-'}
                            </td>
                            <td className="px-4 py-3 text-sm text-slate-600 font-mono">
                              {item.chequeNumber || '-'}
                            </td>
                            <td className="px-4 py-3 text-sm font-semibold text-slate-700">
                              ₹{parseFloat(item.totalAmount || 0).toLocaleString()}
                            </td>
                            <td className="px-4 py-3 text-sm">
                              {!isAlreadySegregated && (
                                <button
                                  onClick={() => handleDeleteBounceReceived(item.id)}
                                  className="text-rose-600 hover:text-rose-800"
                                  title="Delete allocation"
                                >
                                  <FaTrash />
                                </button>
                              )}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                      <tfoot className="bg-slate-100">
                        <tr>
                          <td className="px-4 py-3 text-sm font-bold text-slate-800">Total</td>
                          <td className="px-4 py-3 text-sm font-bold text-emerald-600">
                            ₹{bounceReceivedAllocations.reduce((sum, item) => sum + parseFloat(item.cashAmount || 0), 0).toLocaleString()}
                          </td>
                          <td className="px-4 py-3 text-sm font-bold text-slate-700">
                            ₹{bounceReceivedAllocations.reduce((sum, item) => sum + parseFloat(item.chequeAmount || 0), 0).toLocaleString()}
                          </td>
                          <td></td>
                          <td className="px-4 py-3 text-sm font-bold text-slate-800">
                            ₹{getTotalAllocatedBounceReceived().toLocaleString()}
                          </td>
                          <td></td>
                        </tr>
                      </tfoot>
                    </table>
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>

    {/* Add Cash Modal */}
    {showAddCashModal && (
      <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
        <div className="bg-white rounded-lg shadow-xl max-w-lg w-full max-h-[90vh] overflow-y-auto">
          <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
            <h3 className="text-lg font-semibold text-slate-800">Add Cash Allocation</h3>
            <button onClick={() => setShowAddCashModal(false)} className="text-slate-400 hover:text-slate-600">
              <FaTimes />
            </button>
          </div>
          <div className="p-6">
            <div className="mb-4">
              <label className="block text-sm font-semibold text-slate-700 mb-2">
                Bill Type / Section <span className="text-rose-500">*</span>
              </label>
              <select
                value={cashForm.billType}
                onChange={(e) => setCashForm({ ...cashForm, billType: e.target.value })}
                className="w-full border border-slate-300 rounded-xl px-4 py-2 focus:ring-2 focus:ring-slate-500 bg-white"
              >
                <option value="Picklist">Picklist Collection</option>
                <option value="Manual">Manual Products Collection</option>
                <option value="Counter">Counter Sales Collection</option>
              </select>
            </div>
            
            <div className="relative mb-4" ref={shopDropdownRef}>
              <label className="block text-sm font-semibold text-slate-700 mb-2">
                Search Shop <span className="text-rose-500">*</span>
              </label>
              <div className="relative">
                <FaSearch className="absolute left-3 top-3 text-slate-400" />
                <input
                  type="text"
                  value={shopSearchTerm || cashForm.shopName}
                  onChange={(e) => setShopSearchTerm(e.target.value)}
                  onFocus={() => shopSearchTerm && setShowShopDropdown(true)}
                  className="w-full border border-slate-300 rounded-xl pl-10 pr-4 py-2 focus:ring-2 focus:ring-slate-500"
                  placeholder="Search by shop name or phone..."
                />
              </div>
              {showShopDropdown && filteredShops.length > 0 && (
                <div className="absolute z-10 w-full mt-1 bg-white border border-slate-300 rounded-xl shadow-lg max-h-60 overflow-y-auto">
                  {filteredShops.map(shop => (
                    <div
                      key={shop._id}
                      onClick={() => handleSelectShop(shop, 'cash')}
                      className="px-4 py-3 hover:bg-slate-50 cursor-pointer border-b border-slate-100 last:border-b-0"
                    >
                      <div className="font-semibold text-slate-800">{shop.shopName || shop.name}</div>
                      <div className="text-xs text-slate-500">{shop.phone} • {shop.type}</div>
                    </div>
                  ))}
                </div>
              )}
              {cashForm.shopName && (
                <div className="mt-2 p-2 bg-emerald-50 rounded-xl border border-emerald-200">
                  <div className="text-sm font-semibold text-emerald-900">{cashForm.shopName}</div>
                  <div className="text-xs text-emerald-600">{cashForm.shopPhone} • {cashForm.shopType}</div>
                </div>
              )}
            </div>
            <div className="mb-4">
              <label className="block text-sm font-semibold text-slate-700 mb-2">
                Amount <span className="text-rose-500">*</span>
              </label>
              <input
                type="number"
                value={cashForm.amount}
                onChange={(e) => setCashForm({ ...cashForm, amount: e.target.value })}
                className="w-full border border-slate-300 rounded-xl px-4 py-2 focus:ring-2 focus:ring-slate-500"
                placeholder="0.00"
              />
              <p className="text-xs text-slate-500 mt-1">
                {cashForm.billType} Section Remaining: ₹{(() => {
                  const sectionMap = { 'Picklist': 'picklist', 'Manual': 'manualProducts', 'Counter': 'counterSales' };
                  return (getSectionRemaining[sectionMap[cashForm.billType]]?.cash || 0).toLocaleString();
                })()}
              </p>
            </div>

            {/* Denomination Breakdown Section */}
            <div className="mb-4 p-4 bg-slate-50 rounded-xl border border-slate-200">
              <label className="block text-sm font-semibold text-slate-700 mb-3">
                Denomination Breakdown <span className="text-rose-500">*</span>
                <span className="text-xs font-normal text-slate-500 ml-2">(Use only notes driver brought)</span>
              </label>
              <div className="grid grid-cols-4 gap-3">
                {[2000, 500, 200, 100, 50, 20, 10].map((note) => {
                  const remaining = getRemainingDenominations();
                  const available = remaining[note] || 0;
                  const currentCount = cashForm.denominations[note] || 0;
                  const isExceeded = currentCount > available;
                  const hasNotes = available > 0 || currentCount > 0;
                  
                  return (
                    <div key={note} className={`flex flex-col ${!hasNotes ? 'opacity-50' : ''}`}>
                      <div className="flex items-center justify-between mb-1">
                        <label className="text-xs font-medium text-slate-600">₹{note}</label>
                        <span className={`text-xs ${isExceeded ? 'text-rose-600 font-bold' : 'text-emerald-600'}`}>
                          Avl: {available}
                        </span>
                      </div>
                      <input
                        type="number"
                        min="0"
                        max={available}
                        value={cashForm.denominations[note] || ''}
                        onChange={(e) => {
                          const val = parseInt(e.target.value) || 0;
                          setCashForm({
                            ...cashForm,
                            denominations: {
                              ...cashForm.denominations,
                              [note]: Math.min(val, available) // Cap at available
                            }
                          });
                        }}
                        disabled={!hasNotes}
                        className={`w-full border rounded-lg px-2 py-1.5 text-center text-sm focus:ring-2 ${isExceeded ? 'border-rose-400 bg-rose-50 focus:ring-rose-500' : hasNotes ? 'border-slate-300 focus:ring-emerald-500' : 'border-slate-200 bg-slate-100 cursor-not-allowed'}`}
                        placeholder="0"
                      />
                      <span className={`text-xs text-center mt-0.5 ${isExceeded ? 'text-rose-500' : 'text-slate-400'}`}>
                        ₹{((cashForm.denominations[note] || 0) * note).toLocaleString()}
                      </span>
                    </div>
                  );
                })}
                <div className="flex flex-col">
                  <div className="flex items-center justify-between mb-1">
                    <label className="text-xs font-medium text-slate-600">Coins</label>
                    <span className="text-xs text-emerald-600">
                      Avl: ₹{getRemainingDenominations().coins || 0}
                    </span>
                  </div>
                  <input
                    type="number"
                    min="0"
                    max={getRemainingDenominations().coins || 0}
                    step="0.5"
                    value={cashForm.coins || ''}
                    onChange={(e) => {
                      const val = parseFloat(e.target.value) || 0;
                      const maxCoins = getRemainingDenominations().coins || 0;
                      setCashForm({ ...cashForm, coins: Math.min(val, maxCoins) });
                    }}
                    disabled={(getRemainingDenominations().coins || 0) <= 0 && !cashForm.coins}
                    className="w-full border border-slate-300 rounded-lg px-2 py-1.5 text-center text-sm focus:ring-2 focus:ring-emerald-500"
                    placeholder="0"
                  />
                  <span className="text-xs text-slate-400 text-center mt-0.5">
                    ₹{(cashForm.coins || 0).toLocaleString()}
                  </span>
                </div>
              </div>
              {/* Denomination Total */}
              <div className={`mt-3 p-2 rounded-lg flex items-center justify-between ${getDenominationTotal() === parseFloat(cashForm.amount || 0) ? 'bg-emerald-100 border border-emerald-300' : 'bg-rose-100 border border-rose-300'}`}>
                <span className="text-sm font-medium text-slate-700">Denomination Total:</span>
                <span className={`text-sm font-bold ${getDenominationTotal() === parseFloat(cashForm.amount || 0) ? 'text-emerald-700' : 'text-rose-700'}`}>
                  ₹{getDenominationTotal().toLocaleString()}
                  {getDenominationTotal() !== parseFloat(cashForm.amount || 0) && (
                    <span className="ml-2 text-xs">
                      (Diff: ₹{Math.abs(getDenominationTotal() - parseFloat(cashForm.amount || 0)).toLocaleString()})
                    </span>
                  )}
                </span>
              </div>
            </div>

            <div className="mb-4">
              <label className="block text-sm font-semibold text-slate-700 mb-2">Remarks</label>
              <textarea
                value={cashForm.remarks}
                onChange={(e) => setCashForm({ ...cashForm, remarks: e.target.value })}
                className="w-full border border-slate-300 rounded-xl px-4 py-2 focus:ring-2 focus:ring-slate-500"
                rows="2"
                placeholder="Optional remarks"
              />
            </div>
            <div className="flex gap-3">
              <button
                onClick={() => setShowAddCashModal(false)}
                className="flex-1 px-4 py-2 border border-slate-200 rounded-lg text-slate-600 hover:bg-slate-50"
              >
                Cancel
              </button>
              <button
                onClick={handleAddCash}
                disabled={getDenominationTotal() !== parseFloat(cashForm.amount || 0) || !cashForm.amount}
                className={`flex-1 px-4 py-2 rounded-lg ${getDenominationTotal() === parseFloat(cashForm.amount || 0) && cashForm.amount ? 'bg-emerald-600 text-white hover:bg-emerald-700' : 'bg-slate-300 text-slate-500 cursor-not-allowed'}`}
              >
                Add
              </button>
            </div>
          </div>
        </div>
      </div>
    )}

    {/* Add Cheque Modal */}
    {showAddChequeModal && (
      <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
        <div className="bg-white rounded-lg shadow-xl max-w-lg w-full">
          <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
            <h3 className="text-lg font-semibold text-slate-800">Add Cheque Allocation</h3>
            <button onClick={() => setShowAddChequeModal(false)} className="text-slate-400 hover:text-slate-600">
              <FaTimes />
            </button>
          </div>
          <div className="p-6">
            <div className="mb-4">
              <label className="block text-sm font-semibold text-slate-700 mb-2">
                Bill Type / Section <span className="text-rose-500">*</span>
              </label>
              <select
                value={chequeForm.billType}
                onChange={(e) => setChequeForm({ ...chequeForm, billType: e.target.value })}
                className="w-full border border-slate-300 rounded-xl px-4 py-2 focus:ring-2 focus:ring-slate-500 bg-white"
              >
                <option value="Picklist">Picklist Collection</option>
                <option value="Manual">Manual Products Collection</option>
                <option value="Counter">Counter Sales Collection</option>
              </select>
            </div>
            
            <div className="relative mb-4" ref={shopDropdownRef}>
              <label className="block text-sm font-medium text-slate-700 mb-1">
                Search Shop <span className="text-rose-500">*</span>
              </label>
              <div className="relative">
                <FaSearch className="absolute left-3 top-3 text-slate-400" />
                <input
                  type="text"
                  value={shopSearchTerm || chequeForm.shopName}
                  onChange={(e) => setShopSearchTerm(e.target.value)}
                  onFocus={() => shopSearchTerm && setShowShopDropdown(true)}
                  className="w-full border border-slate-200 rounded-lg pl-10 pr-4 py-2.5 focus:ring-2 focus:ring-slate-500"
                  placeholder="Search by shop name or phone..."
                />
              </div>
              {showShopDropdown && filteredShops.length > 0 && (
                <div className="absolute z-10 w-full mt-1 bg-white border border-slate-200 rounded-lg shadow-lg max-h-60 overflow-y-auto">
                  {filteredShops.map(shop => (
                    <div
                      key={shop._id}
                      onClick={() => handleSelectShop(shop, 'cheque')}
                      className="px-4 py-3 hover:bg-slate-50 cursor-pointer border-b last:border-b-0"
                    >
                      <div className="font-semibold text-slate-800">{shop.shopName || shop.name}</div>
                      <div className="text-xs text-slate-500">{shop.phone} • {shop.type}</div>
                    </div>
                  ))}
                </div>
              )}
              {chequeForm.shopName && (
                <div className="mt-2 p-2 bg-emerald-50 rounded-xl border border-emerald-200">
                  <div className="text-sm font-semibold text-emerald-900">{chequeForm.shopName}</div>
                  <div className="text-xs text-emerald-600">{chequeForm.shopPhone} • {chequeForm.shopType}</div>
                </div>
              )}
            </div>
            <div className="grid grid-cols-2 gap-4">
              <div>
                <label className="block text-sm font-semibold text-slate-700 mb-2">
                  Cheque Number <span className="text-rose-500">*</span>
                </label>
                <input
                  type="text"
                  value={chequeForm.chequeNumber}
                  onChange={(e) => setChequeForm({ ...chequeForm, chequeNumber: e.target.value.replace(/\D/g, '').slice(0, 6) })}
                  className="w-full border border-slate-300 rounded-xl px-4 py-2"
                  placeholder="6 digits"
                  maxLength={6}
                />
              </div>
              <div>
                <label className="block text-sm font-semibold text-slate-700 mb-2">Bank Name</label>
                <input
                  type="text"
                  value={chequeForm.bankName}
                  onChange={(e) => setChequeForm({ ...chequeForm, bankName: e.target.value })}
                  className="w-full border border-slate-300 rounded-xl px-4 py-2"
                  placeholder="Enter bank name"
                />
              </div>
              <div>
                <label className="block text-sm font-semibold text-slate-700 mb-2">Cheque Date</label>
                <input
                  type="date"
                  value={chequeForm.chequeDate}
                  onChange={(e) => setChequeForm({ ...chequeForm, chequeDate: e.target.value })}
                  className="w-full border border-slate-300 rounded-xl px-4 py-2"
                />
              </div>
              <div>
                <label className="block text-sm font-semibold text-slate-700 mb-2">
                  Amount <span className="text-rose-500">*</span>
                </label>
                <input
                  type="number"
                  value={chequeForm.amount}
                  onChange={(e) => setChequeForm({ ...chequeForm, amount: e.target.value })}
                  className="w-full border border-slate-300 rounded-xl px-4 py-2"
                  placeholder="0.00"
                />
                <p className="text-xs text-slate-500 mt-1">
                  {chequeForm.billType} Section Remaining: ₹{(() => {
                    const sectionMap = { 'Picklist': 'picklist', 'Manual': 'manualProducts', 'Counter': 'counterSales' };
                    return (getSectionRemaining[sectionMap[chequeForm.billType]]?.cheque || 0).toLocaleString();
                  })()}
                </p>
              </div>
            </div>
            <div className="mt-4">
              <label className="block text-sm font-semibold text-slate-700 mb-2">Remarks</label>
              <textarea
                value={chequeForm.remarks}
                onChange={(e) => setChequeForm({ ...chequeForm, remarks: e.target.value })}
                className="w-full border border-slate-300 rounded-xl px-4 py-2"
                rows="2"
                placeholder="Optional remarks"
              />
            </div>
            <div className="flex gap-3 mt-6">
              <button onClick={() => setShowAddChequeModal(false)} className="flex-1 px-4 py-2 border border-slate-300 rounded-xl text-slate-700 hover:bg-slate-50">
                Cancel
              </button>
              <button onClick={handleAddCheque} className="flex-1 px-4 py-2 bg-slate-700 text-white rounded-xl hover:bg-slate-800">
                Add Cheque
              </button>
            </div>
          </div>
        </div>
      </div>
    )}

    {/* Add Credit Modal */}
    {showAddCreditModal && (
      <div className="fixed inset-0 bg-black bg-opacity-60 flex items-center justify-center z-50 p-4">
        <div className="bg-white rounded-xl shadow-2xl max-w-2xl w-full">
          <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between bg-slate-800">
            <h3 className="text-lg font-semibold text-white">Add Credit Entry</h3>
            <button onClick={() => setShowAddCreditModal(false)} className="text-white hover:text-slate-200">
              <FaTimes />
            </button>
          </div>
          <div className="p-6">
            <div className="mb-4">
              <label className="block text-sm font-semibold text-slate-700 mb-2">
                Bill Type / Section <span className="text-rose-500">*</span>
              </label>
              <select
                value={creditForm.billType}
                onChange={(e) => setCreditForm({ ...creditForm, billType: e.target.value })}
                className="w-full border border-slate-300 rounded-xl px-4 py-2 focus:ring-2 focus:ring-slate-500 bg-white"
              >
                <option value="Picklist">Picklist Collection</option>
                <option value="Manual">Manual Products Collection</option>
                <option value="Counter">Counter Sales Collection</option>
              </select>
            </div>
            
            <div className="relative mb-4" ref={shopDropdownRef}>
              <label className="block text-sm font-semibold text-slate-700 mb-2">
                Search Shop <span className="text-rose-500">*</span>
              </label>
              <div className="relative">
                <FaSearch className="absolute left-3 top-3 text-slate-400" />
                <input
                  type="text"
                  value={shopSearchTerm || creditForm.shopName}
                  onChange={(e) => setShopSearchTerm(e.target.value)}
                  onFocus={() => shopSearchTerm && setShowShopDropdown(true)}
                  className="w-full border border-slate-300 rounded-xl pl-10 pr-4 py-2"
                  placeholder="Search by shop name or phone..."
                />
              </div>
              {showShopDropdown && filteredShops.length > 0 && (
                <div className="absolute z-10 w-full mt-1 bg-white border border-slate-300 rounded-xl shadow-lg max-h-60 overflow-y-auto">
                  {filteredShops.map(shop => (
                    <div
                      key={shop._id}
                      onClick={() => handleSelectShop(shop, 'credit')}
                      className="px-4 py-3 hover:bg-slate-50 cursor-pointer border-b last:border-b-0"
                    >
                      <div className="font-semibold text-slate-800">{shop.shopName || shop.name}</div>
                      <div className="text-xs text-slate-500">{shop.phone} • {shop.type}</div>
                    </div>
                  ))}
                </div>
              )}
              {creditForm.shopName && (
                <div className="mt-2 p-2 bg-emerald-50 rounded-xl border border-emerald-200">
                  <div className="text-sm font-semibold text-emerald-900">{creditForm.shopName}</div>
                  <div className="text-xs text-emerald-600">{creditForm.shopPhone} • {creditForm.shopType}</div>
                </div>
              )}
            </div>
            <div className="grid grid-cols-2 gap-4">
              <div>
                <label className="block text-sm font-semibold text-slate-700 mb-2">
                  Credit Amount <span className="text-rose-500">*</span>
                </label>
                <input
                  type="number"
                  value={creditForm.creditAmount}
                  onChange={(e) => setCreditForm({ ...creditForm, creditAmount: e.target.value })}
                  className="w-full border border-slate-300 rounded-xl px-4 py-2"
                  placeholder="0.00"
                />
                <p className="text-xs text-slate-500 mt-1">
                  {creditForm.billType} Section Remaining: ₹{(() => {
                    const sectionMap = { 'Picklist': 'picklist', 'Manual': 'manualProducts', 'Counter': 'counterSales' };
                    return (getSectionRemaining[sectionMap[creditForm.billType]]?.credit || 0).toLocaleString();
                  })()}
                </p>
              </div>
              <div>
                <label className="block text-sm font-semibold text-slate-700 mb-2">Amount Received (if any)</label>
                <input
                  type="number"
                  value={creditForm.receivedAmount}
                  onChange={(e) => setCreditForm({ ...creditForm, receivedAmount: e.target.value })}
                  className="w-full border border-slate-300 rounded-xl px-4 py-2"
                  placeholder="0.00"
                />
              </div>
            </div>
            <div className="mt-4">
              <label className="block text-sm font-semibold text-slate-700 mb-2">Remarks</label>
              <textarea
                value={creditForm.remarks}
                onChange={(e) => setCreditForm({ ...creditForm, remarks: e.target.value })}
                className="w-full border border-slate-300 rounded-xl px-4 py-2"
                rows="2"
                placeholder="Optional remarks"
              />
            </div>
            <div className="flex gap-3 mt-6">
              <button onClick={() => setShowAddCreditModal(false)} className="flex-1 px-4 py-2 border border-slate-300 rounded-lg text-slate-700 hover:bg-slate-50">
                Cancel
              </button>
              <button onClick={handleAddCredit} className="flex-1 px-4 py-2 bg-orange-600 text-white rounded-lg hover:bg-orange-700">
                Add Credit
              </button>
            </div>
          </div>
        </div>
      </div>
    )}

    {/* Add Previous Credit Modal */}
    {showPreviousCreditModal && (
      <div className="fixed inset-0 bg-black bg-opacity-60 flex items-center justify-center z-50 p-4">
        <div className="bg-white rounded-xl shadow-2xl max-w-2xl w-full">
          <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between bg-slate-800">
            <h3 className="text-lg font-semibold text-white">Add Previous Credit</h3>
            <button onClick={() => setShowPreviousCreditModal(false)} className="text-white hover:text-slate-200">
              <FaTimes />
            </button>
          </div>
          <div className="p-6">
            <div className="relative mb-4" ref={shopDropdownRef}>
              <label className="block text-sm font-semibold text-slate-700 mb-2">
                Search Shop <span className="text-rose-500">*</span>
              </label>
              <div className="relative">
                <FaSearch className="absolute left-3 top-3 text-slate-400" />
                <input
                  type="text"
                  value={shopSearchTerm || previousCreditForm.shopName}
                  onChange={(e) => setShopSearchTerm(e.target.value)}
                  onFocus={() => shopSearchTerm && setShowShopDropdown(true)}
                  className="w-full border border-slate-300 rounded-xl pl-10 pr-4 py-2"
                  placeholder="Search by shop name or phone..."
                />
              </div>
              {showShopDropdown && filteredShops.length > 0 && (
                <div className="absolute z-10 w-full mt-1 bg-white border border-slate-300 rounded-xl shadow-lg max-h-60 overflow-y-auto">
                  {filteredShops.map(shop => (
                    <div
                      key={shop._id}
                      onClick={() => handleSelectShop(shop, 'previousCredit')}
                      className="px-4 py-3 hover:bg-slate-50 cursor-pointer border-b last:border-b-0"
                    >
                      <div className="font-semibold text-slate-800">{shop.shopName || shop.name}</div>
                      <div className="text-xs text-slate-500">{shop.phone} • {shop.type}</div>
                    </div>
                  ))}
                </div>
              )}
              {previousCreditForm.shopName && (
                <div className="mt-2 p-2 bg-emerald-50 rounded-xl border border-emerald-200">
                  <div className="text-sm font-semibold text-emerald-900">{previousCreditForm.shopName}</div>
                  <div className="text-xs text-emerald-600">{previousCreditForm.shopPhone} • {previousCreditForm.shopType}</div>
                </div>
              )}
            </div>
            <div className="grid grid-cols-2 gap-4">
              <div>
                <label className="block text-sm font-semibold text-slate-700 mb-2">
                  Credit Amount <span className="text-rose-500">*</span>
                </label>
                <input
                  type="number"
                  value={previousCreditForm.creditAmount}
                  onChange={(e) => setPreviousCreditForm({ ...previousCreditForm, creditAmount: e.target.value })}
                  className="w-full border border-slate-300 rounded-xl px-4 py-2"
                  placeholder="0.00"
                />
              </div>
              <div>
                <label className="block text-sm font-semibold text-slate-700 mb-2">Date Given</label>
                <input
                  type="date"
                  value={previousCreditForm.dateGiven}
                  onChange={(e) => setPreviousCreditForm({ ...previousCreditForm, dateGiven: e.target.value })}
                  className="w-full border border-slate-300 rounded-xl px-4 py-2"
                />
              </div>
            </div>
            <div className="mt-4">
              <label className="block text-sm font-semibold text-slate-700 mb-2">Remarks</label>
              <textarea
                value={previousCreditForm.remarks}
                onChange={(e) => setPreviousCreditForm({ ...previousCreditForm, remarks: e.target.value })}
                className="w-full border border-slate-300 rounded-xl px-4 py-2"
                rows="2"
                placeholder="Optional remarks"
              />
            </div>
            <div className="flex gap-3 mt-6">
              <button onClick={() => setShowPreviousCreditModal(false)} className="flex-1 px-4 py-2 border border-slate-300 rounded-lg text-slate-700 hover:bg-slate-50">
                Cancel
              </button>
              <button onClick={handleAddPreviousCredit} className="flex-1 px-4 py-2 bg-rose-600 text-white rounded-lg hover:bg-rose-700">
                Add Previous Credit
              </button>
            </div>
          </div>
        </div>
      </div>
    )}

    {/* Add Credit Received Modal */}
    {showAddCreditReceivedModal && (
      <div className="fixed inset-0 bg-black bg-opacity-60 flex items-center justify-center z-50 p-4">
        <div className="bg-white rounded-xl shadow-2xl max-w-3xl w-full">
          <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between bg-slate-800">
            <h3 className="text-lg font-semibold text-white">Bifurcate Credit Received</h3>
            <button onClick={() => setShowAddCreditReceivedModal(false)} className="text-white hover:text-slate-200">
              <FaTimes />
            </button>
          </div>
          <div className="p-6">
            <div className="mb-4 p-3 bg-slate-50 rounded-lg border border-slate-200">
              <div className="grid grid-cols-2 gap-4">
                <p className="text-sm text-slate-700">
                  <span className="font-medium">Total Credit Received:</span> ₹{((collection?.creditReceivedCash || 0) + (collection?.creditReceivedCheque || 0)).toLocaleString()}
                </p>
                <p className="text-sm text-slate-700">
                  <span className="font-medium">Remaining to Bifurcate:</span> ₹{getRemainingCreditReceived().toLocaleString()}
                </p>
              </div>
            </div>
            <div className="relative mb-4" ref={shopDropdownRef}>
              <label className="block text-sm font-semibold text-slate-700 mb-2">
                Search Shop <span className="text-rose-500">*</span>
              </label>
              <div className="relative">
                <FaSearch className="absolute left-3 top-3 text-slate-400" />
                <input
                  type="text"
                  value={shopSearchTerm || creditReceivedForm.shopName}
                  onChange={(e) => setShopSearchTerm(e.target.value)}
                  onFocus={() => shopSearchTerm && setShowShopDropdown(true)}
                  className="w-full border border-slate-300 rounded-xl pl-10 pr-4 py-2"
                  placeholder="Search by shop name or phone..."
                />
              </div>
              {showShopDropdown && filteredShops.length > 0 && (
                <div className="absolute z-10 w-full mt-1 bg-white border border-slate-300 rounded-xl shadow-lg max-h-60 overflow-y-auto">
                  {filteredShops.map((shop) => (
                    <div
                      key={shop._id}
                      onClick={() => handleSelectShop(shop, 'creditReceived')}
                      className="px-4 py-3 hover:bg-slate-50 cursor-pointer border-b border-slate-100 last:border-b-0"
                    >
                      <div className="font-semibold text-slate-800">{shop.shopName || shop.name}</div>
                      <div className="text-xs text-slate-500">{shop.phone} • {shop.type}</div>
                    </div>
                  ))}
                </div>
              )}
              {creditReceivedForm.shopName && (
                <div className="mt-2 p-2 bg-emerald-50 rounded-xl border border-emerald-200">
                  <div className="text-sm font-semibold text-emerald-900">{creditReceivedForm.shopName}</div>
                  <div className="text-xs text-emerald-600">{creditReceivedForm.shopPhone} • {creditReceivedForm.shopType}</div>
                </div>
              )}
            </div>
            <div className="grid grid-cols-2 gap-4">
              <div>
                <label className="block text-sm font-semibold text-slate-700 mb-2">Cash Amount</label>
                <input
                  type="number"
                  min="0"
                  value={creditReceivedForm.cashAmount}
                  onChange={(e) => setCreditReceivedForm({ ...creditReceivedForm, cashAmount: e.target.value })}
                  className="w-full border border-slate-300 rounded-xl px-4 py-2"
                  placeholder="0.00"
                />
              </div>
              <div>
                <label className="block text-sm font-semibold text-slate-700 mb-2">Cheque Amount</label>
                <input
                  type="number"
                  min="0"
                  value={creditReceivedForm.chequeAmount}
                  onChange={(e) => setCreditReceivedForm({ ...creditReceivedForm, chequeAmount: e.target.value })}
                  className="w-full border border-slate-300 rounded-xl px-4 py-2"
                  placeholder="0.00"
                />
              </div>
            </div>

            {/* Denomination Breakdown for Cash (shown when cash amount is entered) */}
            {parseFloat(creditReceivedForm.cashAmount || 0) > 0 && (
              <div className="mt-4 p-4 bg-slate-50 rounded-xl border border-slate-200">
                <label className="block text-sm font-semibold text-slate-700 mb-3">
                  Cash Denomination Breakdown <span className="text-rose-500">*</span>
                  <span className="text-xs font-normal text-slate-500 ml-2">(Use only notes driver brought)</span>
                </label>
                <div className="grid grid-cols-4 gap-3">
                  {[2000, 500, 200, 100, 50, 20, 10].map((note) => {
                    const remaining = getRemainingDenominations();
                    const available = remaining[note] || 0;
                    const currentCount = creditReceivedForm.denominations[note] || 0;
                    const isExceeded = currentCount > available;
                    const hasNotes = available > 0 || currentCount > 0;
                    
                    return (
                      <div key={note} className={`flex flex-col ${!hasNotes ? 'opacity-50' : ''}`}>
                        <div className="flex items-center justify-between mb-1">
                          <label className="text-xs font-medium text-slate-600">₹{note}</label>
                          <span className={`text-xs ${isExceeded ? 'text-rose-600 font-bold' : 'text-emerald-600'}`}>
                            Avl: {available}
                          </span>
                        </div>
                        <input
                          type="number"
                          min="0"
                          max={available}
                          value={creditReceivedForm.denominations[note] || ''}
                          onChange={(e) => {
                            const val = parseInt(e.target.value) || 0;
                            setCreditReceivedForm({
                              ...creditReceivedForm,
                              denominations: {
                                ...creditReceivedForm.denominations,
                                [note]: Math.min(val, available)
                              }
                            });
                          }}
                          disabled={!hasNotes}
                          className={`w-full border rounded-lg px-2 py-1.5 text-center text-sm focus:ring-2 ${isExceeded ? 'border-rose-400 bg-rose-50 focus:ring-rose-500' : hasNotes ? 'border-slate-300 focus:ring-slate-500' : 'border-slate-200 bg-slate-100 cursor-not-allowed'}`}
                          placeholder="0"
                        />
                        <span className={`text-xs text-center mt-0.5 ${isExceeded ? 'text-rose-500' : 'text-slate-400'}`}>
                          ₹{((creditReceivedForm.denominations[note] || 0) * note).toLocaleString()}
                        </span>
                      </div>
                    );
                  })}
                  <div className="flex flex-col">
                    <div className="flex items-center justify-between mb-1">
                      <label className="text-xs font-medium text-slate-600">Coins</label>
                      <span className="text-xs text-emerald-600">
                        Avl: ₹{getRemainingDenominations().coins || 0}
                      </span>
                    </div>
                    <input
                      type="number"
                      min="0"
                      max={getRemainingDenominations().coins || 0}
                      step="0.5"
                      value={creditReceivedForm.coins || ''}
                      onChange={(e) => {
                        const val = parseFloat(e.target.value) || 0;
                        const maxCoins = getRemainingDenominations().coins || 0;
                        setCreditReceivedForm({ ...creditReceivedForm, coins: Math.min(val, maxCoins) });
                      }}
                      disabled={(getRemainingDenominations().coins || 0) <= 0 && !creditReceivedForm.coins}
                      className="w-full border border-slate-300 rounded-lg px-2 py-1.5 text-center text-sm focus:ring-2 focus:ring-slate-500"
                      placeholder="0"
                    />
                    <span className="text-xs text-slate-400 text-center mt-0.5">
                      ₹{(creditReceivedForm.coins || 0).toLocaleString()}
                    </span>
                  </div>
                </div>
                {/* Denomination Total */}
                <div className={`mt-3 p-2 rounded-lg flex items-center justify-between ${getCreditReceivedDenominationTotal() === parseFloat(creditReceivedForm.cashAmount || 0) ? 'bg-emerald-100 border border-emerald-300' : 'bg-rose-100 border border-rose-300'}`}>
                  <span className="text-sm font-medium text-slate-700">Denomination Total:</span>
                  <span className={`text-sm font-bold ${getCreditReceivedDenominationTotal() === parseFloat(creditReceivedForm.cashAmount || 0) ? 'text-emerald-700' : 'text-rose-700'}`}>
                    ₹{getCreditReceivedDenominationTotal().toLocaleString()}
                    {getCreditReceivedDenominationTotal() !== parseFloat(creditReceivedForm.cashAmount || 0) && (
                      <span className="ml-2 text-xs">
                        (Diff: ₹{Math.abs(getCreditReceivedDenominationTotal() - parseFloat(creditReceivedForm.cashAmount || 0)).toLocaleString()})
                      </span>
                    )}
                  </span>
                </div>
              </div>
            )}

            {parseFloat(creditReceivedForm.chequeAmount || 0) > 0 && (
              <div className="grid grid-cols-3 gap-4 mt-4">
                <div>
                  <label className="block text-sm font-semibold text-slate-700 mb-2">
                    Cheque Number <span className="text-rose-500">*</span>
                  </label>
                  <input
                    type="text"
                    value={creditReceivedForm.chequeNumber}
                    onChange={(e) => setCreditReceivedForm({ ...creditReceivedForm, chequeNumber: e.target.value })}
                    className="w-full border border-slate-300 rounded-xl px-4 py-2"
                    placeholder="Enter cheque number"
                  />
                </div>
                <div>
                  <label className="block text-sm font-semibold text-slate-700 mb-2">Cheque Date</label>
                  <input
                    type="date"
                    value={creditReceivedForm.chequeDate}
                    onChange={(e) => setCreditReceivedForm({ ...creditReceivedForm, chequeDate: e.target.value })}
                    className="w-full border border-slate-300 rounded-xl px-4 py-2"
                  />
                </div>
                <div>
                  <label className="block text-sm font-semibold text-slate-700 mb-2">Bank Name</label>
                  <input
                    type="text"
                    value={creditReceivedForm.bankName}
                    onChange={(e) => setCreditReceivedForm({ ...creditReceivedForm, bankName: e.target.value })}
                    className="w-full border border-slate-300 rounded-xl px-4 py-2"
                    placeholder="Enter bank name"
                  />
                </div>
              </div>
            )}
            <div className="mt-4">
              <label className="block text-sm font-semibold text-slate-700 mb-2">Remarks</label>
              <textarea
                value={creditReceivedForm.remarks}
                onChange={(e) => setCreditReceivedForm({ ...creditReceivedForm, remarks: e.target.value })}
                className="w-full border border-slate-300 rounded-xl px-4 py-2"
                rows="2"
                placeholder="Optional remarks"
              />
            </div>
            <div className="flex gap-3 mt-6">
              <button onClick={() => setShowAddCreditReceivedModal(false)} className="flex-1 px-4 py-2 border border-slate-300 rounded-lg text-slate-700 hover:bg-slate-50">
                Cancel
              </button>
              <button 
                onClick={handleAddCreditReceived} 
                disabled={parseFloat(creditReceivedForm.cashAmount || 0) > 0 && getCreditReceivedDenominationTotal() !== parseFloat(creditReceivedForm.cashAmount || 0)}
                className={`flex-1 px-4 py-2 rounded-lg ${parseFloat(creditReceivedForm.cashAmount || 0) > 0 && getCreditReceivedDenominationTotal() !== parseFloat(creditReceivedForm.cashAmount || 0) ? 'bg-slate-300 text-slate-500 cursor-not-allowed' : 'bg-slate-800 text-white hover:bg-slate-700'}`}
              >
                Add Allocation
              </button>
            </div>
          </div>
        </div>
      </div>
    )}

    {/* Add Bounce Received Modal */}
    {showAddBounceReceivedModal && (
      <div className="fixed inset-0 bg-black bg-opacity-60 flex items-center justify-center z-50 p-4">
        <div className="bg-white rounded-xl shadow-2xl max-w-3xl w-full">
          <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between bg-slate-800">
            <h3 className="text-lg font-semibold text-white">Bifurcate Bounce Received</h3>
            <button onClick={() => setShowAddBounceReceivedModal(false)} className="text-white hover:text-slate-200">
              <FaTimes />
            </button>
          </div>
          <div className="p-6">
            <div className="mb-4 p-3 bg-slate-50 rounded-lg border border-slate-200">
              <div className="grid grid-cols-3 gap-2">
                <p className="text-sm text-slate-700">
                  <span className="font-medium">Total Bounce Received:</span> ₹{((collection?.bounceReceivedCash || 0) + (collection?.bounceReceivedCheque || 0)).toLocaleString()}
                </p>
                <p className="text-sm text-slate-700">
                  <span className="font-medium">Remaining to Bifurcate:</span> ₹{getRemainingBounceReceived().toLocaleString()}
                </p>
                <p className="text-xs text-slate-500">Note: Cheques will be marked as "Bounce"</p>
              </div>
            </div>
            <div className="relative mb-4" ref={shopDropdownRef}>
              <label className="block text-sm font-semibold text-slate-700 mb-2">
                Search Shop <span className="text-rose-500">*</span>
              </label>
              <div className="relative">
                <FaSearch className="absolute left-3 top-3 text-slate-400" />
                <input
                  type="text"
                  value={shopSearchTerm || bounceReceivedForm.shopName}
                  onChange={(e) => setShopSearchTerm(e.target.value)}
                  onFocus={() => shopSearchTerm && setShowShopDropdown(true)}
                  className="w-full border border-slate-300 rounded-xl pl-10 pr-4 py-2"
                  placeholder="Search by shop name or phone..."
                />
              </div>
              {showShopDropdown && filteredShops.length > 0 && (
                <div className="absolute z-10 w-full mt-1 bg-white border border-slate-300 rounded-xl shadow-lg max-h-60 overflow-y-auto">
                  {filteredShops.map((shop) => (
                    <div
                      key={shop._id}
                      onClick={() => handleSelectShop(shop, 'bounceReceived')}
                      className="px-4 py-3 hover:bg-slate-50 cursor-pointer border-b border-slate-100 last:border-b-0"
                    >
                      <div className="font-semibold text-slate-800">{shop.shopName || shop.name}</div>
                      <div className="text-xs text-slate-500">{shop.phone} • {shop.type}</div>
                    </div>
                  ))}
                </div>
              )}
              {bounceReceivedForm.shopName && (
                <div className="mt-2 p-2 bg-emerald-50 rounded-xl border border-emerald-200">
                  <div className="text-sm font-semibold text-emerald-900">{bounceReceivedForm.shopName}</div>
                  <div className="text-xs text-emerald-600">{bounceReceivedForm.shopPhone} • {bounceReceivedForm.shopType}</div>
                </div>
              )}
            </div>
            <div className="grid grid-cols-2 gap-4">
              <div>
                <label className="block text-sm font-semibold text-slate-700 mb-2">Cash Amount</label>
                <input
                  type="number"
                  min="0"
                  value={bounceReceivedForm.cashAmount}
                  onChange={(e) => setBounceReceivedForm({ ...bounceReceivedForm, cashAmount: e.target.value })}
                  className="w-full border border-slate-300 rounded-xl px-4 py-2"
                  placeholder="0.00"
                />
              </div>
              <div>
                <label className="block text-sm font-semibold text-slate-700 mb-2">Cheque Amount</label>
                <input
                  type="number"
                  min="0"
                  value={bounceReceivedForm.chequeAmount}
                  onChange={(e) => setBounceReceivedForm({ ...bounceReceivedForm, chequeAmount: e.target.value })}
                  className="w-full border border-slate-300 rounded-xl px-4 py-2"
                  placeholder="0.00"
                />
              </div>
            </div>

            {/* Denomination Breakdown for Cash (shown when cash amount is entered) */}
            {parseFloat(bounceReceivedForm.cashAmount || 0) > 0 && (
              <div className="mt-4 p-4 bg-slate-50 rounded-xl border border-slate-200">
                <label className="block text-sm font-semibold text-slate-700 mb-3">
                  Cash Denomination Breakdown <span className="text-rose-500">*</span>
                  <span className="text-xs font-normal text-slate-500 ml-2">(Use only notes driver brought)</span>
                </label>
                <div className="grid grid-cols-4 gap-3">
                  {[2000, 500, 200, 100, 50, 20, 10].map((note) => {
                    const remaining = getRemainingDenominations();
                    const available = remaining[note] || 0;
                    const currentCount = bounceReceivedForm.denominations[note] || 0;
                    const isExceeded = currentCount > available;
                    const hasNotes = available > 0 || currentCount > 0;
                    
                    return (
                      <div key={note} className={`flex flex-col ${!hasNotes ? 'opacity-50' : ''}`}>
                        <div className="flex items-center justify-between mb-1">
                          <label className="text-xs font-medium text-slate-600">₹{note}</label>
                          <span className={`text-xs ${isExceeded ? 'text-rose-600 font-bold' : 'text-emerald-600'}`}>
                            Avl: {available}
                          </span>
                        </div>
                        <input
                          type="number"
                          min="0"
                          max={available}
                          value={bounceReceivedForm.denominations[note] || ''}
                          onChange={(e) => {
                            const val = parseInt(e.target.value) || 0;
                            setBounceReceivedForm({
                              ...bounceReceivedForm,
                              denominations: {
                                ...bounceReceivedForm.denominations,
                                [note]: Math.min(val, available)
                              }
                            });
                          }}
                          disabled={!hasNotes}
                          className={`w-full border rounded-lg px-2 py-1.5 text-center text-sm focus:ring-2 ${isExceeded ? 'border-rose-400 bg-rose-50 focus:ring-rose-500' : hasNotes ? 'border-slate-300 focus:ring-slate-500' : 'border-slate-200 bg-slate-100 cursor-not-allowed'}`}
                          placeholder="0"
                        />
                        <span className={`text-xs text-center mt-0.5 ${isExceeded ? 'text-rose-500' : 'text-slate-400'}`}>
                          ₹{((bounceReceivedForm.denominations[note] || 0) * note).toLocaleString()}
                        </span>
                      </div>
                    );
                  })}
                  <div className="flex flex-col">
                    <div className="flex items-center justify-between mb-1">
                      <label className="text-xs font-medium text-slate-600">Coins</label>
                      <span className="text-xs text-emerald-600">
                        Avl: ₹{getRemainingDenominations().coins || 0}
                      </span>
                    </div>
                    <input
                      type="number"
                      min="0"
                      max={getRemainingDenominations().coins || 0}
                      step="0.5"
                      value={bounceReceivedForm.coins || ''}
                      onChange={(e) => {
                        const val = parseFloat(e.target.value) || 0;
                        const maxCoins = getRemainingDenominations().coins || 0;
                        setBounceReceivedForm({ ...bounceReceivedForm, coins: Math.min(val, maxCoins) });
                      }}
                      disabled={(getRemainingDenominations().coins || 0) <= 0 && !bounceReceivedForm.coins}
                      className="w-full border border-slate-300 rounded-lg px-2 py-1.5 text-center text-sm focus:ring-2 focus:ring-slate-500"
                      placeholder="0"
                    />
                    <span className="text-xs text-slate-400 text-center mt-0.5">
                      ₹{(bounceReceivedForm.coins || 0).toLocaleString()}
                    </span>
                  </div>
                </div>
                {/* Denomination Total */}
                <div className={`mt-3 p-2 rounded-lg flex items-center justify-between ${getBounceReceivedDenominationTotal() === parseFloat(bounceReceivedForm.cashAmount || 0) ? 'bg-emerald-100 border border-emerald-300' : 'bg-rose-100 border border-rose-300'}`}>
                  <span className="text-sm font-medium text-slate-700">Denomination Total:</span>
                  <span className={`text-sm font-bold ${getBounceReceivedDenominationTotal() === parseFloat(bounceReceivedForm.cashAmount || 0) ? 'text-emerald-700' : 'text-rose-700'}`}>
                    ₹{getBounceReceivedDenominationTotal().toLocaleString()}
                    {getBounceReceivedDenominationTotal() !== parseFloat(bounceReceivedForm.cashAmount || 0) && (
                      <span className="ml-2 text-xs">
                        (Diff: ₹{Math.abs(getBounceReceivedDenominationTotal() - parseFloat(bounceReceivedForm.cashAmount || 0)).toLocaleString()})
                      </span>
                    )}
                  </span>
                </div>
              </div>
            )}

            {parseFloat(bounceReceivedForm.chequeAmount || 0) > 0 && (
              <div className="grid grid-cols-3 gap-4 mt-4">
                <div>
                  <label className="block text-sm font-semibold text-slate-700 mb-2">
                    Cheque Number <span className="text-rose-500">*</span>
                  </label>
                  <input
                    type="text"
                    value={bounceReceivedForm.chequeNumber}
                    onChange={(e) => setBounceReceivedForm({ ...bounceReceivedForm, chequeNumber: e.target.value })}
                    className="w-full border border-slate-300 rounded-xl px-4 py-2"
                    placeholder="Enter cheque number"
                  />
                </div>
                <div>
                  <label className="block text-sm font-semibold text-slate-700 mb-2">Cheque Date</label>
                  <input
                    type="date"
                    value={bounceReceivedForm.chequeDate}
                    onChange={(e) => setBounceReceivedForm({ ...bounceReceivedForm, chequeDate: e.target.value })}
                    className="w-full border border-slate-300 rounded-xl px-4 py-2"
                  />
                </div>
                <div>
                  <label className="block text-sm font-semibold text-slate-700 mb-2">Bank Name</label>
                  <input
                    type="text"
                    value={bounceReceivedForm.bankName}
                    onChange={(e) => setBounceReceivedForm({ ...bounceReceivedForm, bankName: e.target.value })}
                    className="w-full border border-slate-300 rounded-xl px-4 py-2"
                    placeholder="Enter bank name"
                  />
                </div>
              </div>
            )}
            <div className="mt-4">
              <label className="block text-sm font-semibold text-slate-700 mb-2">Remarks</label>
              <textarea
                value={bounceReceivedForm.remarks}
                onChange={(e) => setBounceReceivedForm({ ...bounceReceivedForm, remarks: e.target.value })}
                className="w-full border border-slate-300 rounded-xl px-4 py-2"
                rows="2"
                placeholder="Optional remarks"
              />
            </div>
            <div className="flex gap-3 mt-6">
              <button onClick={() => setShowAddBounceReceivedModal(false)} className="flex-1 px-4 py-2 border border-slate-300 rounded-lg text-slate-700 hover:bg-slate-50">
                Cancel
              </button>
              <button 
                onClick={handleAddBounceReceived} 
                disabled={parseFloat(bounceReceivedForm.cashAmount || 0) > 0 && getBounceReceivedDenominationTotal() !== parseFloat(bounceReceivedForm.cashAmount || 0)}
                className={`flex-1 px-4 py-2 rounded-lg ${parseFloat(bounceReceivedForm.cashAmount || 0) > 0 && getBounceReceivedDenominationTotal() !== parseFloat(bounceReceivedForm.cashAmount || 0) ? 'bg-slate-300 text-slate-500 cursor-not-allowed' : 'bg-slate-800 text-white hover:bg-slate-700'}`}
              >
                Add Allocation
              </button>
            </div>
          </div>
        </div>
      </div>
    )}
    </>
  );
};

export default CollectionDetails;