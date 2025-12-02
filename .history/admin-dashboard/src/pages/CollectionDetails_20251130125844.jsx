/**
 * Collection Details Page v2.0
 * Modernized UI matching ERP design system
 * Manage cash, cheque, and credit bifurcation for driver collections
 */

import React, { useState, useEffect, useRef } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { toast } from 'react-toastify';
import { 
  FaArrowLeft, FaMoneyBillWave, FaFileInvoiceDollar, 
  FaCreditCard, FaStore, FaPlus, FaEdit, FaTrash,
  FaCheckCircle, FaTimesCircle, FaSave, FaTimes, FaSearch,
  FaHandHoldingUsd, FaExclamationTriangle, FaHistory,
  FaUserTie, FaReceipt, FaBan, FaUndo, FaCoins,
  FaMoneyCheck, FaShoppingCart, FaClipboardList, FaWineBottle,
  FaTruck, FaCalendarAlt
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
    amount: '',
    remarks: ''
  });
  
  // Cheque allocations
  const [chequeAllocations, setChequeAllocations] = useState([]);
  const [showAddChequeModal, setShowAddChequeModal] = useState(false);
  const [chequeForm, setChequeForm] = useState({
    shopId: '',
    shopName: '',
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
    remarks: ''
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
    remarks: ''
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

  useEffect(() => {
    // Filter shops based on search term
    if (shopSearchTerm.trim()) {
      const filtered = shops.filter(shop => 
        shop.name.toLowerCase().includes(shopSearchTerm.toLowerCase()) ||
        shop.phone?.toLowerCase().includes(shopSearchTerm.toLowerCase()) ||
        shop.shopName?.toLowerCase().includes(shopSearchTerm.toLowerCase())
      );
      setFilteredShops(filtered);
      setShowShopDropdown(true);
    } else {
      setFilteredShops([]);
      setShowShopDropdown(false);
    }
  }, [shopSearchTerm, shops]);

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
          console.log('✅ Loading Credit Received Allocations:', collectionData.creditReceivedAllocations);
          setCreditReceivedAllocations(collectionData.creditReceivedAllocations.map((item, idx) => ({ ...item, id: Date.now() + idx })));
        } else {
          console.log('❌ No Credit Received Allocations found');
        }
        if (collectionData.bounceReceivedAllocations) {
          console.log('✅ Loading Bounce Received Allocations:', collectionData.bounceReceivedAllocations);
          setBounceReceivedAllocations(collectionData.bounceReceivedAllocations.map((item, idx) => ({ ...item, id: Date.now() + idx })));
        } else {
          console.log('❌ No Bounce Received Allocations found');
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
    return cashAllocations.reduce((sum, item) => sum + parseFloat(item.amount || 0), 0);
  };

  const getTotalAllocatedCheque = () => {
    return chequeAllocations.reduce((sum, item) => sum + parseFloat(item.amount || 0), 0);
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

  // Check if all amounts are fully bifurcated
  const isFullyBifurcated = () => {
    const creditReceivedTotal = (collection?.creditReceivedCash || 0) + (collection?.creditReceivedCheque || 0);
    const bounceReceivedTotal = (collection?.bounceReceivedCash || 0) + (collection?.bounceReceivedCheque || 0);
    
    return getRemainingCash() === 0 && 
           getRemainingCheque() === 0 && 
           getRemainingCredit() === 0 &&
           (creditReceivedTotal === 0 || getRemainingCreditReceived() === 0) &&
           (bounceReceivedTotal === 0 || getRemainingBounceReceived() === 0);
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

    const remaining = getRemainingCash();
    if (amount > remaining) {
      toast.error(`Amount exceeds remaining cash (₹${remaining})`);
      return;
    }

    setCashAllocations([...cashAllocations, { ...cashForm, amount, id: Date.now() }]);
    setCashForm({ shopId: '', shopName: '', shopType: '', shopPhone: '', amount: '', remarks: '' });
    setShowAddCashModal(false);
    toast.success('Cash allocation added');
  };

  const handleDeleteCash = (id) => {
    setCashAllocations(cashAllocations.filter(item => item.id !== id));
    toast.success('Cash allocation removed');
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

    const remaining = getRemainingCheque();
    if (amount > remaining) {
      toast.error(`Amount exceeds remaining cheque (₹${remaining})`);
      return;
    }

    setChequeAllocations([...chequeAllocations, { ...chequeForm, amount, id: Date.now() }]);
    setChequeForm({
      shopId: '',
      shopName: '',
      shopType: '',
      shopPhone: '',
      chequeNumber: '',
      chequeDate: '',
      bankName: '',
      amount: '',
      status: 'Pending',
      remarks: ''
    });
    setShowAddChequeModal(false);
    toast.success('Cheque allocation added');
  };

  const handleDeleteCheque = (id) => {
    setChequeAllocations(chequeAllocations.filter(item => item.id !== id));
    toast.success('Cheque allocation removed');
  };

  const handleUpdateChequeStatus = (id, newStatus) => {
    setChequeAllocations(
      chequeAllocations.map(item =>
        item.id === id ? { ...item, status: newStatus } : item
      )
    );
    toast.success(`Cheque status updated to ${newStatus}`);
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

    const remaining = getRemainingCredit();
    if (creditAmount > remaining) {
      toast.error(`Amount exceeds remaining credit (₹${remaining})`);
      return;
    }

    setCreditAllocations([...creditAllocations, { ...creditForm, creditAmount, receivedAmount, id: Date.now() }]);
    setCreditForm({ shopId: '', shopName: '', shopType: '', shopPhone: '', creditAmount: '', receivedAmount: '', remarks: '' });
    setShowAddCreditModal(false);
    toast.success('Credit allocation added');
  };

  const handleDeleteCredit = (id) => {
    setCreditAllocations(creditAllocations.filter(item => item.id !== id));
    toast.success('Credit allocation removed');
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

    setPreviousCredits([...previousCredits, { ...previousCreditForm, creditAmount, id: Date.now() }]);
    setPreviousCreditForm({ shopId: '', shopName: '', shopType: '', shopPhone: '', creditAmount: '', dateGiven: '', remarks: '' });
    setShowPreviousCreditModal(false);
    toast.success('Previous credit added');
  };

  const handleDeletePreviousCredit = (id) => {
    setPreviousCredits(previousCredits.filter(item => item.id !== id));
    toast.success('Previous credit removed');
  };

  // Credit Received calculation functions
  const getTotalAllocatedCreditReceived = () => {
    return creditReceivedAllocations.reduce((sum, item) => 
      sum + parseFloat(item.cashAmount || 0) + parseFloat(item.chequeAmount || 0), 0
    );
  };

  const getRemainingCreditReceived = () => {
    const total = (collection?.creditReceivedCash || 0) + (collection?.creditReceivedCheque || 0);
    return total - getTotalAllocatedCreditReceived();
  };

  // Bounce Received calculation functions
  const getTotalAllocatedBounceReceived = () => {
    return bounceReceivedAllocations.reduce((sum, item) => 
      sum + parseFloat(item.cashAmount || 0) + parseFloat(item.chequeAmount || 0), 0
    );
  };

  const getRemainingBounceReceived = () => {
    const total = (collection?.bounceReceivedCash || 0) + (collection?.bounceReceivedCheque || 0);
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

    if (chequeAmount > 0 && !creditReceivedForm.chequeNumber) {
      toast.error('Please enter cheque number');
      return;
    }

    const remaining = getRemainingCreditReceived();
    if (totalAmount > remaining) {
      toast.error(`Amount exceeds remaining credit received (₹${remaining})`);
      return;
    }

    const newAllocation = { 
      ...creditReceivedForm, 
      cashAmount, 
      chequeAmount,
      totalAmount,
      status: 'Pending',
      id: Date.now() 
    };
    
    console.log('➕ Adding Credit Received Allocation:', newAllocation);
    const updatedAllocations = [...creditReceivedAllocations, newAllocation];
    console.log('📊 Total Credit Received Allocations after add:', updatedAllocations.length);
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
      remarks: ''
    });
    
    setShowAddCreditReceivedModal(false);
    toast.success('Credit received allocation added');
  };

  const handleDeleteCreditReceived = (id) => {
    setCreditReceivedAllocations(creditReceivedAllocations.filter(item => item.id !== id));
    toast.success('Credit received allocation removed');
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

    if (chequeAmount > 0 && !bounceReceivedForm.chequeNumber) {
      toast.error('Please enter cheque number');
      return;
    }

    const remaining = getRemainingBounceReceived();
    if (totalAmount > remaining) {
      toast.error(`Amount exceeds remaining bounce received (₹${remaining})`);
      return;
    }

    const newAllocation = { 
      ...bounceReceivedForm, 
      cashAmount, 
      chequeAmount,
      totalAmount,
      status: 'Bounce',
      id: Date.now() 
    };
    
    console.log('➕ Adding Bounce Received Allocation:', newAllocation);
    const updatedAllocations = [...bounceReceivedAllocations, newAllocation];
    console.log('📊 Total Bounce Received Allocations after add:', updatedAllocations.length);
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
      remarks: ''
    });
    
    setShowAddBounceReceivedModal(false);
    toast.success('Bounce received allocation added');
  };

  const handleDeleteBounceReceived = (id) => {
    setBounceReceivedAllocations(bounceReceivedAllocations.filter(item => item.id !== id));
    toast.success('Bounce received allocation removed');
  };

  const handleSaveAllAllocations = async () => {
    try {
      setLoading(true);
      
      console.log('🔍 Current State Before Save:');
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
      
      console.log('💾 Saving allocations:', data);
      console.log('💵 Credit Received Count:', creditReceivedAllocations.length);
      console.log('⚠️ Bounce Received Count:', bounceReceivedAllocations.length);
      console.log('💰 Main Cheque Allocations Count:', chequeAllocations.length);
      console.log('💵 Credit Received Data:', JSON.stringify(creditReceivedAllocations, null, 2));
      console.log('⚠️ Bounce Received Data:', JSON.stringify(bounceReceivedAllocations, null, 2));
      console.log('💰 Main Cheque Allocations Data:', JSON.stringify(chequeAllocations, null, 2));
      
      const response = await updateCollectionDetails(collectionId, data);
      
      if (response.success) {
        // Extract and create all cheques in Cheque Management
        const allCheques = [];
        
        // 1. Cheque Allocations (from main cheque collection)
        console.log(`🔍 Processing ${chequeAllocations.length} main cheque allocations`);
        chequeAllocations.forEach((cheque, index) => {
          console.log(`🔍 Main Cheque Allocation ${index}:`, {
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
          console.log(`✅ Added main cheque ${cheque.chequeNumber} to creation queue`);
        });
        
        // 2. Credit Received Allocations (cheques from credit recovery)
        creditReceivedAllocations.forEach((allocation, index) => {
          console.log(`🔍 Credit Allocation ${index}:`, {
            chequeAmount: allocation.chequeAmount,
            chequeNumber: allocation.chequeNumber,
            hasAmount: allocation.chequeAmount > 0,
            hasChequeNumber: !!allocation.chequeNumber,
            willCreate: allocation.chequeAmount > 0 && allocation.chequeNumber
          });
          
          if (allocation.chequeAmount > 0 && allocation.chequeNumber) {
            console.log(`✅ Creating credit cheque for: ${allocation.chequeNumber}`);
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
            console.log(`❌ Skipping credit allocation ${index}:`, {
              reason: !allocation.chequeAmount ? 'No cheque amount' : 'No cheque number'
            });
          }
        });
        
        // 3. Bounce Received Allocations (cheques from bounce recovery)
        bounceReceivedAllocations.forEach((allocation, index) => {
          console.log(`🔍 Bounce Allocation ${index}:`, {
            chequeAmount: allocation.chequeAmount,
            chequeNumber: allocation.chequeNumber,
            hasAmount: allocation.chequeAmount > 0,
            hasChequeNumber: !!allocation.chequeNumber,
            willCreate: allocation.chequeAmount > 0 && allocation.chequeNumber
          });
          
          if (allocation.chequeAmount > 0 && allocation.chequeNumber) {
            console.log(`✅ Creating bounce cheque for: ${allocation.chequeNumber}`);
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
              status: allocation.status || 'Bounce',
              remarks: `Bounce Received - ${allocation.remarks || ''}`,
              source: 'Bounce Recovery',
              bounceHistory: allocation.bounceHistory || []
            });
          } else {
            console.log(`❌ Skipping bounce allocation ${index}:`, {
              reason: !allocation.chequeAmount ? 'No cheque amount' : 'No cheque number'
            });
          }
        });
        
        console.log('📝 Total cheques to create:', allCheques.length);
        console.log('📝 Breakdown:');
        console.log('  - Main Cheque Allocations:', chequeAllocations.length);
        console.log('  - Credit Received Cheques:', creditReceivedAllocations.filter(a => a.chequeAmount > 0 && a.chequeNumber).length);
        console.log('  - Bounce Received Cheques:', bounceReceivedAllocations.filter(a => a.chequeAmount > 0 && a.chequeNumber).length);
        console.log('📝 All Cheques Details:', JSON.stringify(allCheques, null, 2));
        
        // Create all cheques in Cheque Management
        if (allCheques.length > 0) {
          try {
            console.log('🚀 Creating cheques in Cheque Management...');
            
            const chequeResults = [];
            for (const cheque of allCheques) {
              try {
                const result = await createCheque(cheque);
                chequeResults.push({ success: true, chequeNumber: cheque.chequeNumber, result });
                console.log(`✅ Created cheque ${cheque.chequeNumber}`);
              } catch (chequeError) {
                chequeResults.push({ success: false, chequeNumber: cheque.chequeNumber, error: chequeError.message });
                console.error(`❌ Failed to create cheque ${cheque.chequeNumber}:`, chequeError.message);
              }
            }
            
            const successCount = chequeResults.filter(r => r.success).length;
            const failCount = chequeResults.filter(r => !r.success).length;
            
            console.log(`📊 Cheque Creation Summary: ${successCount} succeeded, ${failCount} failed`);
            
            if (failCount > 0) {
              const failedCheques = chequeResults.filter(r => !r.success);
              console.error('❌ Failed cheques:', failedCheques);
              
              const duplicates = failedCheques.filter(f => f.error && (f.error.includes('duplicate') || f.error.includes('E11000')));
              if (duplicates.length > 0) {
                toast.warning(`Allocations saved! ${successCount} new cheques added. ${duplicates.length} cheque(s) already exist in system.`);
              } else {
                toast.warning(`Allocations saved! ${successCount} cheques added, ${failCount} failed. Check console for details.`);
              }
            } else {
              console.log('✅ All cheques created in Cheque Management');
              toast.success(`All allocations saved successfully! ${successCount} cheques added to Cheque Management.`);
            }
          } catch (chequeError) {
            console.error('❌ Error creating cheques:', chequeError);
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
        {/* Status Notice */}
        {isAlreadySegregated && (
          <div className="mb-6 p-4 bg-emerald-50 border border-emerald-200 rounded-lg">
            <div className="flex items-center gap-3">
              <FaCheckCircle className="text-xl text-emerald-600" />
              <div>
                <p className="font-semibold text-emerald-800">Collection Already Submitted</p>
                <p className="text-sm text-emerald-600">This collection has been fully bifurcated and saved. View-only mode.</p>
              </div>
            </div>
          </div>
        )}

        {/* Quick Stats Row */}
        <div className="grid grid-cols-2 md:grid-cols-4 lg:grid-cols-6 gap-4 mb-6">
          {/* Total Collection */}
          <div className="bg-white rounded-lg border border-slate-200 p-4">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 bg-indigo-100 rounded-lg flex items-center justify-center">
                <FaReceipt className="text-indigo-600" />
              </div>
              <div>
                <p className="text-xs text-slate-500 uppercase tracking-wide">Total</p>
                <p className="text-lg font-bold text-slate-800">
                  ₹{((collection.totalCashCollected || 0) + (collection.totalChequeReceived || 0) + (collection.totalCreditGiven || 0)).toLocaleString()}
                </p>
              </div>
            </div>
          </div>

          {/* Cash */}
          <div className="bg-white rounded-lg border border-slate-200 p-4">
            <div className="flex items-center gap-3">
              <div className={`w-10 h-10 rounded-lg flex items-center justify-center ${getRemainingCash() === 0 ? 'bg-emerald-100' : 'bg-amber-100'}`}>
                <FaMoneyBillWave className={getRemainingCash() === 0 ? 'text-emerald-600' : 'text-amber-600'} />
              </div>
              <div>
                <p className="text-xs text-slate-500 uppercase tracking-wide">Cash</p>
                <p className="text-lg font-bold text-slate-800">₹{(collection.totalCashCollected || 0).toLocaleString()}</p>
                {getRemainingCash() > 0 && (
                  <p className="text-xs text-amber-600">-₹{getRemainingCash().toLocaleString()} pending</p>
                )}
              </div>
            </div>
          </div>

          {/* Cheque */}
          <div className="bg-white rounded-lg border border-slate-200 p-4">
            <div className="flex items-center gap-3">
              <div className={`w-10 h-10 rounded-lg flex items-center justify-center ${getRemainingCheque() === 0 ? 'bg-emerald-100' : 'bg-amber-100'}`}>
                <FaFileInvoiceDollar className={getRemainingCheque() === 0 ? 'text-emerald-600' : 'text-amber-600'} />
              </div>
              <div>
                <p className="text-xs text-slate-500 uppercase tracking-wide">Cheque</p>
                <p className="text-lg font-bold text-slate-800">₹{(collection.totalChequeReceived || 0).toLocaleString()}</p>
                {getRemainingCheque() > 0 && (
                  <p className="text-xs text-amber-600">-₹{getRemainingCheque().toLocaleString()} pending</p>
                )}
              </div>
            </div>
          </div>

          {/* Credit */}
          <div className="bg-white rounded-lg border border-slate-200 p-4">
            <div className="flex items-center gap-3">
              <div className={`w-10 h-10 rounded-lg flex items-center justify-center ${getRemainingCredit() === 0 ? 'bg-emerald-100' : 'bg-amber-100'}`}>
                <FaCreditCard className={getRemainingCredit() === 0 ? 'text-emerald-600' : 'text-amber-600'} />
              </div>
              <div>
                <p className="text-xs text-slate-500 uppercase tracking-wide">Credit</p>
                <p className="text-lg font-bold text-slate-800">₹{(collection.totalCreditGiven || 0).toLocaleString()}</p>
                {getRemainingCredit() > 0 && (
                  <p className="text-xs text-amber-600">-₹{getRemainingCredit().toLocaleString()} pending</p>
                )}
              </div>
            </div>
          </div>

          {/* Credit Received (if applicable) */}
          {((collection.creditReceivedCash || 0) + (collection.creditReceivedCheque || 0)) > 0 && (
            <div className="bg-white rounded-lg border border-slate-200 p-4">
              <div className="flex items-center gap-3">
                <div className={`w-10 h-10 rounded-lg flex items-center justify-center ${getRemainingCreditReceived() === 0 ? 'bg-emerald-100' : 'bg-teal-100'}`}>
                  <FaCoins className={getRemainingCreditReceived() === 0 ? 'text-emerald-600' : 'text-teal-600'} />
                </div>
                <div>
                  <p className="text-xs text-slate-500 uppercase tracking-wide">Credit Recv</p>
                  <p className="text-lg font-bold text-slate-800">₹{((collection.creditReceivedCash || 0) + (collection.creditReceivedCheque || 0)).toLocaleString()}</p>
                </div>
              </div>
            </div>
          )}

          {/* Bounce Received (if applicable) */}
          {((collection.bounceReceivedCash || 0) + (collection.bounceReceivedCheque || 0)) > 0 && (
            <div className="bg-white rounded-lg border border-slate-200 p-4">
              <div className="flex items-center gap-3">
                <div className={`w-10 h-10 rounded-lg flex items-center justify-center ${getRemainingBounceReceived() === 0 ? 'bg-emerald-100' : 'bg-purple-100'}`}>
                  <FaBan className={getRemainingBounceReceived() === 0 ? 'text-emerald-600' : 'text-purple-600'} />
                </div>
                <div>
                  <p className="text-xs text-slate-500 uppercase tracking-wide">Bounce Recv</p>
                  <p className="text-lg font-bold text-slate-800">₹{((collection.bounceReceivedCash || 0) + (collection.bounceReceivedCheque || 0)).toLocaleString()}</p>
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Additional Info Row - Bill Cancel, Empty Bottles */}
        {((collection.billCancelItems?.length > 0) || (collection.emptyBottlesReturned > 0)) && (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mb-6">
            {collection.billCancelItems?.length > 0 && (
              <div className="bg-rose-50 border border-rose-200 rounded-lg p-4">
                <div className="flex items-center gap-2 mb-2">
                  <FaReceipt className="text-rose-600" />
                  <span className="font-semibold text-rose-800">Bill Cancelled ({collection.billCancelItems.length})</span>
                </div>
                <div className="space-y-1">
                  {collection.billCancelItems.map((item, idx) => (
                    <div key={idx} className="flex justify-between text-sm">
                      <span className="text-rose-700">{item.shopName || 'Unknown Shop'}</span>
                      <span className="font-medium text-rose-800">₹{(item.amount || 0).toLocaleString()}</span>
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
                <p className="text-sm opacity-90">Cheque Collected</p>
                <p className="text-2xl font-bold mt-1">₹{(collection.totalChequeReceived || 0).toLocaleString()}</p>
                <p className={`text-xs mt-1 font-semibold flex items-center gap-1 ${getRemainingCheque() === 0 ? 'text-blue-200' : 'text-yellow-200'}`}>
                  {getRemainingCheque() === 0 ? (
                    <>
                      <FaCheckCircle className="text-xs" />
                      Fully Bifurcated
                    </>
                  ) : (
                    `Remaining: ₹${getRemainingCheque().toLocaleString()}`
                  )}
                </p>
              </div>
              <FaFileInvoiceDollar className="text-4xl opacity-50" />
            </div>
          </Card>

          <Card className="bg-gradient-to-br from-orange-500 to-orange-600 text-white">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm opacity-90">Credit Given</p>
                <p className="text-2xl font-bold mt-1">₹{(collection.totalCreditGiven || 0).toLocaleString()}</p>
                <p className={`text-xs mt-1 font-semibold flex items-center gap-1 ${getRemainingCredit() === 0 ? 'text-orange-200' : 'text-yellow-200'}`}>
                  {getRemainingCredit() === 0 ? (
                    <>
                      <FaCheckCircle className="text-xs" />
                      Fully Bifurcated
                    </>
                  ) : (
                    `Remaining: ₹${getRemainingCredit().toLocaleString()}`
                  )}
                </p>
              </div>
              <FaHandHoldingUsd className="text-4xl opacity-50" />
            </div>
          </Card>
        </div>

        {/* Summary Cards - Row 2: Credit & Bounce Received */}
        {(((collection.creditReceivedCash || 0) + (collection.creditReceivedCheque || 0)) > 0 || 
          ((collection.bounceReceivedCash || 0) + (collection.bounceReceivedCheque || 0)) > 0) && (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mb-6">
            {((collection.creditReceivedCash || 0) + (collection.creditReceivedCheque || 0)) > 0 && (
              <Card className="bg-gradient-to-br from-purple-500 to-purple-600 text-white">
                <div className="flex items-center justify-between">
                  <div className="flex-1">
                    <div className="flex items-center gap-2 mb-2">
                      <FaCoins className="text-lg" />
                      <p className="text-sm opacity-90 font-semibold">Credit Received (Old Credits Cleared)</p>
                    </div>
                    <p className="text-2xl font-bold mt-1">
                      ₹{((collection.creditReceivedCash || 0) + (collection.creditReceivedCheque || 0)).toLocaleString()}
                    </p>
                    <div className="flex gap-4 mt-2 text-xs">
                      <span>Cash: ₹{(collection.creditReceivedCash || 0).toLocaleString()}</span>
                      <span>Cheque: ₹{(collection.creditReceivedCheque || 0).toLocaleString()}</span>
                    </div>
                    <p className={`text-xs mt-1 font-semibold flex items-center gap-1 ${getRemainingCreditReceived() === 0 ? 'text-purple-200' : 'text-yellow-200'}`}>
                      {getRemainingCreditReceived() === 0 ? (
                        <>
                          <FaCheckCircle className="text-xs" />
                          Fully Bifurcated
                        </>
                      ) : (
                        `Remaining: ₹${getRemainingCreditReceived().toLocaleString()}`
                      )}
                    </p>
                  </div>
                  <FaCheckCircle className="text-4xl opacity-50" />
                </div>
              </Card>
            )}

            {((collection.bounceReceivedCash || 0) + (collection.bounceReceivedCheque || 0)) > 0 && (
              <Card className="bg-gradient-to-br from-red-500 to-red-600 text-white">
                <div className="flex items-center justify-between">
                  <div className="flex-1">
                    <div className="flex items-center gap-2 mb-2">
                      <FaBan className="text-lg" />
                      <p className="text-sm opacity-90 font-semibold">Bounce Received (Bounce Recovery)</p>
                    </div>
                    <p className="text-2xl font-bold mt-1">
                      ₹{((collection.bounceReceivedCash || 0) + (collection.bounceReceivedCheque || 0)).toLocaleString()}
                    </p>
                    <div className="flex gap-4 mt-2 text-xs">
                      <span>Cash: ₹{(collection.bounceReceivedCash || 0).toLocaleString()}</span>
                      <span>Cheque: ₹{(collection.bounceReceivedCheque || 0).toLocaleString()}</span>
                    </div>
                    <p className={`text-xs mt-1 font-semibold flex items-center gap-1 ${getRemainingBounceReceived() === 0 ? 'text-red-200' : 'text-yellow-200'}`}>
                      {getRemainingBounceReceived() === 0 ? (
                        <>
                          <FaCheckCircle className="text-xs" />
                          Fully Bifurcated
                        </>
                      ) : (
                        `Remaining: ₹${getRemainingBounceReceived().toLocaleString()}`
                      )}
                    </p>
                  </div>
                  <FaExclamationTriangle className="text-4xl opacity-50" />
                </div>
              </Card>
            )}
          </div>
        )}

        {/* Additional Collection Details Cards */}
        <div className="grid grid-cols-1 md:grid-cols-4 gap-4 mb-6">
          {((collection.totalBillCancelAmount || 0) > 0 || (collection.billCancelItems?.length || 0) > 0) && (
            <Card className="bg-gradient-to-br from-red-500 to-red-600 text-white">
              <div>
                <div className="flex items-center gap-2 mb-1">
                  <FaBan className="text-sm" />
                  <p className="text-sm opacity-90">Bill Cancel</p>
                </div>
                <p className="text-xl font-bold mt-1">₹{(collection.totalBillCancelAmount || 0).toLocaleString()}</p>
                <p className="text-xs mt-1 opacity-75">{(collection.billCancelItems?.length || 0)} items</p>
              </div>
            </Card>
          )}

          <Card className="bg-gradient-to-br from-yellow-500 to-yellow-600 text-white">
            <div>
              <div className="flex items-center gap-2 mb-1">
                <FaWineBottle className="text-sm" />
                <p className="text-sm opacity-90">Empty Bottles</p>
              </div>
              <p className="text-xl font-bold mt-1">{(collection.emptyBottlesReceived || 0)} bottles</p>
              <p className="text-xs mt-1 opacity-75">{collection.bottlesNotes || 'No notes'}</p>
            </div>
          </Card>
        </div>

        {/* Collection Details & Breakdown */}
        <div className="bg-white rounded-xl shadow-sm border border-slate-200 p-6 mb-6">
          <h2 className="text-lg font-bold text-slate-800 mb-4">Collection Breakdown</h2>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            {/* Left Column - Collection Info */}
            <div className="space-y-3">
              <div className="flex justify-between py-2 border-b border-slate-100">
                <span className="text-slate-600 font-medium">Driver:</span>
                <span className="text-slate-800 font-semibold">{collection.driverId?.name || 'N/A'}</span>
              </div>
              <div className="flex justify-between py-2 border-b border-slate-100">
                <span className="text-slate-600 font-medium">Phone:</span>
                <span className="text-slate-800 font-semibold">{collection.driverId?.phone || 'N/A'}</span>
              </div>
              <div className="flex justify-between py-2 border-b border-slate-100">
                <span className="text-slate-600 font-medium">Collection Date:</span>
                <span className="text-slate-800 font-semibold">
                  {new Date(collection.collectionDate || collection.date).toLocaleString()}
                </span>
              </div>
              <div className="flex justify-between py-2 border-b border-slate-100">
                <span className="text-slate-600 font-medium">Status:</span>
                <span className={`px-3 py-1 rounded-full text-xs font-bold ${
                  collection.status === 'Verified' ? 'bg-emerald-100 text-emerald-800' : 
                  collection.status === 'Reconciled' ? 'bg-slate-100 text-slate-800' : 
                  'bg-amber-100 text-amber-800'
                }`}>
                  {collection.status || 'Submitted'}
                </span>
              </div>

              {/* Credit Received Details */}
              {((collection.creditReceivedCash || 0) > 0 || (collection.creditReceivedCheque || 0) > 0) && (
                <div className="mt-4 p-3 bg-teal-50 rounded-lg border border-teal-200">
                  <div className="flex items-center gap-2 mb-2">
                    <FaCoins className="text-teal-600" />
                    <h4 className="text-sm font-semibold text-teal-800">Credit Received</h4>
                  </div>
                  <div className="space-y-1 text-sm">
                    <div className="flex justify-between">
                      <span className="text-teal-700">Cash:</span>
                      <span className="font-bold text-teal-900">₹{(collection.creditReceivedCash || 0).toLocaleString()}</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-teal-700">Cheque:</span>
                      <span className="font-bold text-teal-900">₹{(collection.creditReceivedCheque || 0).toLocaleString()}</span>
                    </div>
                    <div className="flex justify-between pt-1 border-t border-teal-300">
                      <span className="text-teal-800 font-semibold">Total:</span>
                      <span className="font-bold text-teal-900">₹{((collection.creditReceivedCash || 0) + (collection.creditReceivedCheque || 0)).toLocaleString()}</span>
                    </div>
                  </div>
                </div>
              )}

              {/* Bounce Received Details */}
              {((collection.bounceReceivedCash || 0) > 0 || (collection.bounceReceivedCheque || 0) > 0) && (
                <div className="mt-4 p-3 bg-purple-50 rounded-lg border border-purple-200">
                  <div className="flex items-center gap-2 mb-2">
                    <FaBan className="text-purple-600" />
                    <h4 className="text-sm font-semibold text-purple-800">Bounce Received</h4>
                  </div>
                  <div className="space-y-1 text-sm">
                    <div className="flex justify-between">
                      <span className="text-purple-700">Cash:</span>
                      <span className="font-bold text-purple-900">₹{(collection.bounceReceivedCash || 0).toLocaleString()}</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-purple-700">Cheque:</span>
                      <span className="font-bold text-purple-900">₹{(collection.bounceReceivedCheque || 0).toLocaleString()}</span>
                    </div>
                    <div className="flex justify-between pt-1 border-t border-purple-300">
                      <span className="text-purple-800 font-semibold">Total:</span>
                      <span className="font-bold text-purple-900">₹{((collection.bounceReceivedCash || 0) + (collection.bounceReceivedCheque || 0)).toLocaleString()}</span>
                    </div>
                  </div>
                </div>
              )}

              {/* Empty Bottles */}
              {(collection.emptyBottlesReceived || 0) > 0 && (
                <div className="mt-4 p-3 bg-amber-50 rounded-xl border border-amber-200">
                  <div className="flex items-center gap-2 mb-2">
                    <FaWineBottle className="text-amber-600" />
                    <h4 className="text-sm font-semibold text-amber-800">Empty Bottles</h4>
                  </div>
                  <div className="text-sm">
                    <div className="flex justify-between">
                      <span className="text-amber-700">Quantity:</span>
                      <span className="font-bold text-amber-900">{collection.emptyBottlesReceived} bottles</span>
                    </div>
                    {collection.bottlesNotes && (
                      <div className="mt-2 text-xs text-amber-700">
                        <span className="font-semibold">Notes:</span> {collection.bottlesNotes}
                      </div>
                    )}
                  </div>
                </div>
              )}

              {/* Bill Cancel Items Details */}
              {(collection.billCancelItems?.length || 0) > 0 && (
                <div className="mt-4 p-3 bg-rose-50 rounded-xl border border-rose-200">
                  <div className="flex items-center gap-2 mb-3">
                    <FaBan className="text-rose-600" />
                    <h4 className="text-sm font-semibold text-rose-800">Bill Cancel Items</h4>
                  </div>
                  <div className="space-y-2">
                    {collection.billCancelItems.map((item, index) => (
                      <div key={index} className="flex justify-between items-center py-2 border-b border-rose-100 last:border-0">
                        <div className="flex-1">
                          <p className="text-sm font-semibold text-rose-900">{item.productName}</p>
                          <p className="text-xs text-rose-600">Qty: {item.quantity} × ₹{item.price}</p>
                        </div>
                        <div className="text-right">
                          <p className="text-sm font-bold text-rose-900">₹{(item.total || 0).toLocaleString()}</p>
                        </div>
                      </div>
                    ))}
                    <div className="flex justify-between pt-2 border-t-2 border-rose-300 mt-2">
                      <span className="text-sm font-bold text-rose-800">Total Cancel Amount:</span>
                      <span className="text-sm font-bold text-rose-900">₹{(collection.totalBillCancelAmount || 0).toLocaleString()}</span>
                    </div>
                  </div>
                </div>
              )}
            </div>

            {/* Right Column - Amount Breakdown */}
            <div className="space-y-3">
              <div className="bg-slate-50 p-4 rounded-xl border border-slate-200">
                <h3 className="text-sm font-semibold text-slate-700 mb-3">Amount to Bifurcate:</h3>
                <div className="space-y-2">
                  <div className="flex justify-between items-center">
                    <div className="flex items-center gap-2">
                      <FaMoneyBillWave className="text-emerald-600" />
                      <span className="text-sm text-slate-600">Cash:</span>
                    </div>
                    <div className="text-right">
                      <span className="text-lg font-bold text-emerald-600">
                        ₹{(collection.totalCashCollected || 0).toLocaleString()}
                      </span>
                      <span className="text-xs text-slate-500 ml-2">
                        (Allocated: ₹{getTotalAllocatedCash().toLocaleString()})
                      </span>
                    </div>
                  </div>
                  <div className="flex justify-between items-center">
                    <span className="text-sm text-slate-600">📄 Cheque:</span>
                    <div className="text-right">
                      <span className="text-lg font-bold text-slate-700">
                        ₹{(collection.totalChequeReceived || 0).toLocaleString()}
                      </span>
                      <span className="text-xs text-slate-500 ml-2">
                        (Allocated: ₹{getTotalAllocatedCheque().toLocaleString()})
                      </span>
                    </div>
                  </div>
                  <div className="flex justify-between items-center">
                    <div className="flex items-center gap-2">
                      <FaCreditCard className="text-orange-600" />
                      <span className="text-sm text-slate-600">Credit:</span>
                    </div>
                    <div className="text-right">
                      <span className="text-lg font-bold text-orange-600">
                        ₹{(collection.totalCreditGiven || 0).toLocaleString()}
                      </span>
                      <span className="text-xs text-slate-500 ml-2">
                        (Allocated: ₹{getTotalAllocatedCredit().toLocaleString()})
                      </span>
                    </div>
                  </div>
                  <div className="pt-2 mt-2 border-t-2 border-slate-300">
                    <div className="flex justify-between items-center">
                      <span className="text-sm font-bold text-slate-800">Total Collection:</span>
                      <span className="text-xl font-bold text-slate-800">
                        ₹{((collection.totalCashCollected || 0) + (collection.totalChequeReceived || 0) + (collection.totalCreditGiven || 0)).toLocaleString()}
                      </span>
                    </div>
                  </div>
                </div>
              </div>

              {/* Bill Cancel Details */}
              {collection.billCancelItems && collection.billCancelItems.length > 0 && (
                <div className="bg-rose-50 p-4 rounded-xl border border-rose-200">
                  <div className="flex items-center gap-2 mb-3">
                    <FaBan className="text-rose-600" />
                    <h3 className="text-sm font-semibold text-rose-800">Bill Cancel Items</h3>
                  </div>
                  <div className="space-y-2 max-h-64 overflow-y-auto">
                    {collection.billCancelItems.map((item, index) => (
                      <div key={index} className="bg-white p-2 rounded-lg border border-rose-100">
                        <div className="flex justify-between items-start">
                          <div className="flex-1">
                            <div className="text-sm font-semibold text-slate-800">{item.productName}</div>
                            <div className="text-xs text-slate-600 mt-1">
                              ₹{item.price} × {item.quantity} qty
                            </div>
                          </div>
                          <div className="text-sm font-bold text-rose-600">
                            ₹{(item.total || 0).toLocaleString()}
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                  <div className="mt-3 pt-3 border-t-2 border-rose-300 flex justify-between items-center">
                    <span className="text-sm font-bold text-rose-900">Total Bill Cancel:</span>
                    <span className="text-lg font-bold text-rose-900">₹{(collection.totalBillCancelAmount || 0).toLocaleString()}</span>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Tabs */}
        <div className="bg-white rounded-xl shadow-sm border border-slate-200">
          <div className="flex border-b border-slate-200">
            <button
              onClick={() => setActiveTab('cash')}
              className={`flex-1 px-6 py-4 font-semibold transition-colors ${
                activeTab === 'cash'
                  ? 'text-slate-800 border-b-2 border-slate-800 bg-slate-50'
                  : 'text-slate-500 hover:text-slate-700 hover:bg-slate-50'
              }`}
            >
              <FaMoneyBillWave className="inline mr-2" />
              Cash Allocations
            </button>
            <button
              onClick={() => setActiveTab('cheque')}
              className={`flex-1 px-6 py-4 font-semibold transition-colors ${
                activeTab === 'cheque'
                  ? 'text-slate-800 border-b-2 border-slate-800 bg-slate-50'
                  : 'text-slate-500 hover:text-slate-700 hover:bg-slate-50'
              }`}
            >
              <FaFileInvoiceDollar className="inline mr-2" />
              Cheque Details
            </button>
            <button
              onClick={() => setActiveTab('credit')}
              className={`flex-1 px-6 py-4 font-semibold transition-colors ${
                activeTab === 'credit'
                  ? 'text-slate-800 border-b-2 border-slate-800 bg-slate-50'
                  : 'text-slate-500 hover:text-slate-700 hover:bg-slate-50'
              }`}
            >
              <FaCreditCard className="inline mr-2" />
              Credit Management
            </button>
            <button
              onClick={() => setActiveTab('creditReceived')}
              className={`flex-1 px-6 py-4 font-semibold transition-colors ${
                activeTab === 'creditReceived'
                  ? 'text-teal-900 border-b-2 border-teal-900 bg-teal-50'
                  : 'text-slate-500 hover:text-slate-700 hover:bg-slate-50'
              }`}
            >
              💵 Credit Received
            </button>
            <button
              onClick={() => setActiveTab('bounceReceived')}
              className={`flex-1 px-6 py-4 font-semibold transition-colors ${
                activeTab === 'bounceReceived'
                  ? 'text-purple-900 border-b-2 border-purple-900 bg-purple-50'
                  : 'text-slate-500 hover:text-slate-700 hover:bg-slate-50'
              }`}
            >
              ⚠️ Bounce Received
            </button>
          </div>

          <div className="p-6">
            {/* Segregation Status Notice */}
            {isAlreadySegregated && (
              <div className="mb-6 p-4 bg-emerald-50 border-2 border-emerald-200 rounded-xl">
                <div className="flex items-center gap-3">
                  <FaCheckCircle className="text-2xl text-emerald-600" />
                  <div>
                    <h4 className="font-bold text-emerald-900">Collection Already Submitted</h4>
                    <p className="text-sm text-emerald-700">All allocations have been saved and segregated. This is a read-only view.</p>
                  </div>
                </div>
              </div>
            )}

            {/* Cash Tab */}
            {activeTab === 'cash' && (
              <div>
                <div className="flex justify-between items-center mb-4">
                  <h3 className="text-lg font-semibold text-slate-800">Cash Allocations by Shop</h3>
                  {!isAlreadySegregated && (
                    <button
                      onClick={() => setShowAddCashModal(true)}
                      className="flex items-center gap-2 bg-emerald-600 text-white px-4 py-2 rounded-xl hover:bg-emerald-700"
                    >
                      <FaPlus /> Add Cash Allocation
                    </button>
                  )}
                </div>

                {cashAllocations.length === 0 ? (
                  <div className="text-center py-12 text-slate-500">
                    <FaMoneyBillWave className="text-6xl mx-auto mb-4 opacity-30" />
                    <p className="text-lg font-semibold mb-2">No cash allocations yet</p>
                    <p className="text-sm mb-4">
                      Bifurcate the cash amount of <span className="font-bold text-emerald-600">₹{(collection?.totalCashCollected || 0).toLocaleString()}</span> to different shops
                    </p>
                    <p className="text-xs text-slate-400">Click "Add Cash Allocation" to start allocating cash to shops</p>
                  </div>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="min-w-full divide-y divide-slate-200">
                      <thead className="bg-slate-50">
                        <tr>
                          <th className="px-4 py-3 text-left text-xs font-semibold text-slate-700 uppercase">Shop Details</th>
                          <th className="px-4 py-3 text-left text-xs font-semibold text-slate-700 uppercase">Type</th>
                          <th className="px-4 py-3 text-left text-xs font-semibold text-slate-700 uppercase">Amount</th>
                          <th className="px-4 py-3 text-left text-xs font-semibold text-slate-700 uppercase">Remarks</th>
                          <th className="px-4 py-3 text-left text-xs font-semibold text-slate-700 uppercase">Actions</th>
                        </tr>
                      </thead>
                      <tbody className="bg-white divide-y divide-slate-200">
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
                                item.shopType === 'Retailer' ? 'bg-slate-100 text-slate-800' : 'bg-purple-100 text-purple-800'
                              }`}>
                                {item.shopType || 'N/A'}
                              </span>
                            </td>
                            <td className="px-4 py-3 text-sm font-semibold text-emerald-600">
                              ₹{parseFloat(item.amount).toLocaleString()}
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
                          <td className="px-4 py-3 text-sm font-bold text-slate-800">Total Allocated</td>
                          <td className="px-4 py-3 text-sm font-bold text-emerald-600">
                            ₹{getTotalAllocatedCash().toLocaleString()}
                          </td>
                          <td colSpan="2"></td>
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
                  <h3 className="text-lg font-semibold text-slate-800">Cheque Details by Shop</h3>
                  {!isAlreadySegregated && (
                    <button
                      onClick={() => setShowAddChequeModal(true)}
                      className="flex items-center gap-2 bg-slate-800 text-white px-4 py-2 rounded-xl hover:bg-slate-900"
                    >
                      <FaPlus /> Add Cheque Details
                    </button>
                  )}
                </div>

                {chequeAllocations.length === 0 ? (
                  <div className="text-center py-12 text-slate-500">
                    <FaFileInvoiceDollar className="text-6xl mx-auto mb-4 opacity-30" />
                    <p className="text-lg font-semibold mb-2">No cheque details yet</p>
                    <p className="text-sm mb-4">
                      Record cheque details for the total amount of <span className="font-bold text-slate-700">₹{(collection?.totalChequeReceived || 0).toLocaleString()}</span>
                    </p>
                    <p className="text-xs text-slate-400">Click "Add Cheque Details" to record cheque information from different shops</p>
                  </div>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="min-w-full divide-y divide-slate-200">
                      <thead className="bg-slate-50">
                        <tr>
                          <th className="px-4 py-3 text-left text-xs font-semibold text-slate-700 uppercase">Shop Details</th>
                          <th className="px-4 py-3 text-left text-xs font-semibold text-slate-700 uppercase">Type</th>
                          <th className="px-4 py-3 text-left text-xs font-semibold text-slate-700 uppercase">Cheque No.</th>
                          <th className="px-4 py-3 text-left text-xs font-semibold text-slate-700 uppercase">Bank</th>
                          <th className="px-4 py-3 text-left text-xs font-semibold text-slate-700 uppercase">Date</th>
                          <th className="px-4 py-3 text-left text-xs font-semibold text-slate-700 uppercase">Amount</th>
                          <th className="px-4 py-3 text-left text-xs font-semibold text-slate-700 uppercase">Status</th>
                          <th className="px-4 py-3 text-left text-xs font-semibold text-slate-700 uppercase">Actions</th>
                        </tr>
                      </thead>
                      <tbody className="bg-white divide-y divide-slate-200">
                        {chequeAllocations.map((item) => (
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
                                item.shopType === 'Retailer' ? 'bg-slate-100 text-slate-800' : 'bg-purple-100 text-purple-800'
                              }`}>
                                {item.shopType || 'N/A'}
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
                          <td colSpan="4" className="px-4 py-3 text-sm font-bold text-slate-800">Total Allocated</td>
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
                    <h3 className="text-lg font-semibold text-slate-800">Current Collection Credits</h3>
                    {!isAlreadySegregated && (
                      <button
                        onClick={() => setShowAddCreditModal(true)}
                        className="flex items-center gap-2 bg-orange-600 text-white px-4 py-2 rounded-xl hover:bg-orange-700"
                      >
                        <FaPlus /> Add Credit Entry
                      </button>
                    )}
                  </div>

                  {creditAllocations.length === 0 ? (
                    <div className="text-center py-12 text-slate-500 bg-slate-50 rounded-xl">
                      <FaCreditCard className="text-6xl mx-auto mb-4 opacity-30" />
                      <p className="text-lg font-semibold mb-2">No credit entries yet</p>
                      <p className="text-sm mb-4">
                        Allocate credit amount of <span className="font-bold text-orange-600">₹{(collection?.totalCreditGiven || 0).toLocaleString()}</span> to shops
                      </p>
                      <p className="text-xs text-slate-400">Click "Add Credit Entry" to record credit given to different shops</p>
                    </div>
                  ) : (
                    <div className="overflow-x-auto">
                      <table className="min-w-full divide-y divide-slate-200 border border-slate-200 rounded-xl">
                        <thead className="bg-slate-50">
                          <tr>
                            <th className="px-4 py-3 text-left text-xs font-semibold text-slate-700 uppercase">Shop Details</th>
                            <th className="px-4 py-3 text-left text-xs font-semibold text-slate-700 uppercase">Type</th>
                            <th className="px-4 py-3 text-left text-xs font-semibold text-slate-700 uppercase">Credit Given</th>
                            <th className="px-4 py-3 text-left text-xs font-semibold text-slate-700 uppercase">Amount Received</th>
                            <th className="px-4 py-3 text-left text-xs font-semibold text-slate-700 uppercase">Balance</th>
                            <th className="px-4 py-3 text-left text-xs font-semibold text-slate-700 uppercase">Remarks</th>
                            <th className="px-4 py-3 text-left text-xs font-semibold text-slate-700 uppercase">Actions</th>
                          </tr>
                        </thead>
                        <tbody className="bg-white divide-y divide-slate-200">
                          {creditAllocations.map((item) => {
                            const balance = parseFloat(item.creditAmount) - parseFloat(item.receivedAmount || 0);
                            return (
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
                                    item.shopType === 'Retailer' ? 'bg-slate-100 text-slate-800' : 'bg-purple-100 text-purple-800'
                                  }`}>
                                    {item.shopType || 'N/A'}
                                  </span>
                                </td>
                                <td className="px-4 py-3 text-sm font-semibold text-orange-600">
                                  ₹{parseFloat(item.creditAmount).toLocaleString()}
                                </td>
                                <td className="px-4 py-3 text-sm font-semibold text-emerald-600">
                                  ₹{parseFloat(item.receivedAmount || 0).toLocaleString()}
                                </td>
                                <td className="px-4 py-3 text-sm font-semibold text-rose-600">
                                  ₹{balance.toLocaleString()}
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
                        className="flex items-center gap-2 bg-rose-600 text-white px-4 py-2 rounded-xl hover:bg-rose-700"
                      >
                        <FaPlus /> Add Previous Credit
                      </button>
                    )}
                  </div>

                  {previousCredits.length === 0 ? (
                    <div className="text-center py-12 text-slate-500 bg-slate-50 rounded-xl">
                      <FaCreditCard className="text-6xl mx-auto mb-4 opacity-30" />
                      <p>No previous credits recorded.</p>
                    </div>
                  ) : (
                    <div className="overflow-x-auto">
                      <table className="min-w-full divide-y divide-slate-200 border border-slate-200 rounded-xl">
                        <thead className="bg-rose-50">
                          <tr>
                            <th className="px-4 py-3 text-left text-xs font-semibold text-slate-700 uppercase">Shop Details</th>
                            <th className="px-4 py-3 text-left text-xs font-semibold text-slate-700 uppercase">Type</th>
                            <th className="px-4 py-3 text-left text-xs font-semibold text-slate-700 uppercase">Credit Amount</th>
                            <th className="px-4 py-3 text-left text-xs font-semibold text-slate-700 uppercase">Date Given</th>
                            <th className="px-4 py-3 text-left text-xs font-semibold text-slate-700 uppercase">Status</th>
                            <th className="px-4 py-3 text-left text-xs font-semibold text-slate-700 uppercase">Remarks</th>
                            <th className="px-4 py-3 text-left text-xs font-semibold text-slate-700 uppercase">Actions</th>
                          </tr>
                        </thead>
                        <tbody className="bg-white divide-y divide-slate-200">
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
                                  item.shopType === 'Retailer' ? 'bg-slate-100 text-slate-800' : 'bg-purple-100 text-purple-800'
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
                    <div className="flex items-center gap-2">
                      <FaCoins className="text-teal-700" />
                      <h3 className="text-lg font-semibold text-teal-900">Credit Received Allocations</h3>
                    </div>
                    <p className="text-sm text-teal-600">
                      Total to bifurcate: <span className="font-bold">₹{((collection?.creditReceivedCash || 0) + (collection?.creditReceivedCheque || 0)).toLocaleString()}</span>
                      {' • '}
                      Remaining: <span className="font-bold">₹{getRemainingCreditReceived().toLocaleString()}</span>
                    </p>
                  </div>
                  {!isAlreadySegregated && getRemainingCreditReceived() > 0 && (
                    <button
                      onClick={() => setShowAddCreditReceivedModal(true)}
                      className="flex items-center gap-2 bg-teal-600 text-white px-4 py-2 rounded-lg hover:bg-teal-700"
                    >
                      <FaPlus /> Add Allocation
                    </button>
                  )}
                </div>

                {creditReceivedAllocations.length === 0 ? (
                  <div className="text-center py-12 text-slate-500 bg-teal-50 rounded-xl">
                    <FaCreditCard className="text-6xl mx-auto mb-4 opacity-30 text-teal-400" />
                    <p className="text-lg font-semibold mb-2">No credit received allocations yet</p>
                    <p className="text-sm mb-4">
                      Bifurcate the credit received amount of <span className="font-bold text-teal-600">₹{((collection?.creditReceivedCash || 0) + (collection?.creditReceivedCheque || 0)).toLocaleString()}</span> to shops
                    </p>
                    <p className="text-xs text-slate-400">Click "Add Allocation" to record credit received from different shops</p>
                  </div>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="min-w-full divide-y divide-slate-200 border border-teal-200 rounded-xl">
                      <thead className="bg-teal-50">
                        <tr>
                          <th className="px-4 py-3 text-left text-xs font-semibold text-teal-800 uppercase">Shop Details</th>
                          <th className="px-4 py-3 text-left text-xs font-semibold text-teal-800 uppercase">Type</th>
                          <th className="px-4 py-3 text-left text-xs font-semibold text-teal-800 uppercase">Cash</th>
                          <th className="px-4 py-3 text-left text-xs font-semibold text-teal-800 uppercase">Cheque</th>
                          <th className="px-4 py-3 text-left text-xs font-semibold text-teal-800 uppercase">Cheque No.</th>
                          <th className="px-4 py-3 text-left text-xs font-semibold text-teal-800 uppercase">Status</th>
                          <th className="px-4 py-3 text-left text-xs font-semibold text-teal-800 uppercase">Total</th>
                          <th className="px-4 py-3 text-left text-xs font-semibold text-teal-800 uppercase">Remarks</th>
                          <th className="px-4 py-3 text-left text-xs font-semibold text-teal-800 uppercase">Actions</th>
                        </tr>
                      </thead>
                      <tbody className="bg-white divide-y divide-slate-200">
                        {creditReceivedAllocations.map((item) => (
                          <tr key={item.id} className="hover:bg-teal-50">
                            <td className="px-4 py-3 text-sm text-slate-800">
                              <div className="flex items-center">
                                <FaStore className="text-teal-400 mr-2" />
                                <div>
                                  <div className="font-semibold">{item.shopName}</div>
                                  {item.shopPhone && <div className="text-xs text-slate-500">{item.shopPhone}</div>}
                                </div>
                              </div>
                            </td>
                            <td className="px-4 py-3 text-sm">
                              <span className={`px-2 py-1 rounded text-xs font-semibold ${
                                item.shopType === 'Retailer' ? 'bg-slate-100 text-slate-800' : 'bg-purple-100 text-purple-800'
                              }`}>
                                {item.shopType || 'N/A'}
                              </span>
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
                            <td className="px-4 py-3 text-sm">
                              <span className="px-2 py-1 bg-amber-100 text-amber-800 rounded text-xs font-semibold">
                                {item.status || 'Pending'}
                              </span>
                            </td>
                            <td className="px-4 py-3 text-sm font-semibold text-teal-600">
                              ₹{parseFloat(item.totalAmount || 0).toLocaleString()}
                            </td>
                            <td className="px-4 py-3 text-sm text-slate-600 max-w-xs truncate" title={item.remarks}>
                              {item.remarks || '-'}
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
                      <tfoot className="bg-teal-50">
                        <tr>
                          <td colSpan="2" className="px-4 py-3 text-sm font-bold text-teal-900">Total Allocated</td>
                          <td className="px-4 py-3 text-sm font-bold text-emerald-600">
                            ₹{creditReceivedAllocations.reduce((sum, item) => sum + parseFloat(item.cashAmount || 0), 0).toLocaleString()}
                          </td>
                          <td className="px-4 py-3 text-sm font-bold text-slate-700">
                            ₹{creditReceivedAllocations.reduce((sum, item) => sum + parseFloat(item.chequeAmount || 0), 0).toLocaleString()}
                          </td>
                          <td colSpan="2"></td>
                          <td className="px-4 py-3 text-sm font-bold text-teal-600">
                            ₹{getTotalAllocatedCreditReceived().toLocaleString()}
                          </td>
                          <td colSpan="2"></td>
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
                    <div className="flex items-center gap-2">
                      <FaBan className="text-purple-700" />
                      <h3 className="text-lg font-semibold text-purple-900">Bounce Received Allocations</h3>
                    </div>
                    <p className="text-sm text-purple-600">
                      Total to bifurcate: <span className="font-bold">₹{((collection?.bounceReceivedCash || 0) + (collection?.bounceReceivedCheque || 0)).toLocaleString()}</span>
                      {' • '}
                      Remaining: <span className="font-bold">₹{getRemainingBounceReceived().toLocaleString()}</span>
                    </p>
                  </div>
                  {!isAlreadySegregated && getRemainingBounceReceived() > 0 && (
                    <button
                      onClick={() => setShowAddBounceReceivedModal(true)}
                      className="flex items-center gap-2 bg-purple-600 text-white px-4 py-2 rounded-lg hover:bg-purple-700"
                    >
                      <FaPlus /> Add Allocation
                    </button>
                  )}
                </div>

                {bounceReceivedAllocations.length === 0 ? (
                  <div className="text-center py-12 text-slate-500 bg-purple-50 rounded-xl">
                    <FaCreditCard className="text-6xl mx-auto mb-4 opacity-30 text-purple-400" />
                    <p className="text-lg font-semibold mb-2">No bounce received allocations yet</p>
                    <p className="text-sm mb-4">
                      Bifurcate the bounce received amount of <span className="font-bold text-purple-600">₹{((collection?.bounceReceivedCash || 0) + (collection?.bounceReceivedCheque || 0)).toLocaleString()}</span> to shops
                    </p>
                    <p className="text-xs text-slate-400">Click "Add Allocation" to record bounce recovery from different shops</p>
                    <p className="text-xs text-orange-600 mt-2 flex items-center justify-center gap-1">
                      <FaExclamationTriangle />
                      Cheques will be automatically marked with "Bounce" status
                    </p>
                  </div>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="min-w-full divide-y divide-slate-200 border border-purple-200 rounded-xl">
                      <thead className="bg-purple-50">
                        <tr>
                          <th className="px-4 py-3 text-left text-xs font-semibold text-purple-800 uppercase">Shop Details</th>
                          <th className="px-4 py-3 text-left text-xs font-semibold text-purple-800 uppercase">Type</th>
                          <th className="px-4 py-3 text-left text-xs font-semibold text-purple-800 uppercase">Cash</th>
                          <th className="px-4 py-3 text-left text-xs font-semibold text-purple-800 uppercase">Cheque</th>
                          <th className="px-4 py-3 text-left text-xs font-semibold text-purple-800 uppercase">Cheque No.</th>
                          <th className="px-4 py-3 text-left text-xs font-semibold text-purple-800 uppercase">Status</th>
                          <th className="px-4 py-3 text-left text-xs font-semibold text-purple-800 uppercase">Total</th>
                          <th className="px-4 py-3 text-left text-xs font-semibold text-purple-800 uppercase">Remarks</th>
                          <th className="px-4 py-3 text-left text-xs font-semibold text-purple-800 uppercase">Actions</th>
                        </tr>
                      </thead>
                      <tbody className="bg-white divide-y divide-slate-200">
                        {bounceReceivedAllocations.map((item) => (
                          <tr key={item.id} className="hover:bg-purple-50">
                            <td className="px-4 py-3 text-sm text-slate-800">
                              <div className="flex items-center">
                                <FaStore className="text-purple-400 mr-2" />
                                <div>
                                  <div className="font-semibold">{item.shopName}</div>
                                  {item.shopPhone && <div className="text-xs text-slate-500">{item.shopPhone}</div>}
                                </div>
                              </div>
                            </td>
                            <td className="px-4 py-3 text-sm">
                              <span className={`px-2 py-1 rounded text-xs font-semibold ${
                                item.shopType === 'Retailer' ? 'bg-slate-100 text-slate-800' : 'bg-purple-100 text-purple-800'
                              }`}>
                                {item.shopType || 'N/A'}
                              </span>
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
                            <td className="px-4 py-3 text-sm">
                              <span className="px-2 py-1 bg-rose-100 text-rose-800 rounded text-xs font-semibold">
                                {item.status || 'Bounce'}
                              </span>
                            </td>
                            <td className="px-4 py-3 text-sm font-semibold text-purple-600">
                              ₹{parseFloat(item.totalAmount || 0).toLocaleString()}
                            </td>
                            <td className="px-4 py-3 text-sm text-slate-600 max-w-xs truncate" title={item.remarks}>
                              {item.remarks || '-'}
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
                      <tfoot className="bg-purple-50">
                        <tr>
                          <td colSpan="2" className="px-4 py-3 text-sm font-bold text-purple-900">Total Allocated</td>
                          <td className="px-4 py-3 text-sm font-bold text-emerald-600">
                            ₹{bounceReceivedAllocations.reduce((sum, item) => sum + parseFloat(item.cashAmount || 0), 0).toLocaleString()}
                          </td>
                          <td className="px-4 py-3 text-sm font-bold text-slate-700">
                            ₹{bounceReceivedAllocations.reduce((sum, item) => sum + parseFloat(item.chequeAmount || 0), 0).toLocaleString()}
                          </td>
                          <td colSpan="2"></td>
                          <td className="px-4 py-3 text-sm font-bold text-purple-600">
                            ₹{getTotalAllocatedBounceReceived().toLocaleString()}
                          </td>
                          <td colSpan="2"></td>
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

      {/* Add Cash Modal */}
      {showAddCashModal && (
        <div className="fixed inset-0 bg-black bg-opacity-60 flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-xl shadow-2xl max-w-2xl w-full">
            <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between bg-gradient-to-r from-emerald-600 to-emerald-700">
              <h3 className="text-xl font-bold text-white">Add Cash Allocation</h3>
              <button
                onClick={() => setShowAddCashModal(false)}
                className="text-white hover:text-slate-200"
              >
                <FaTimes />
              </button>
            </div>
            <div className="p-6">
              {/* Shop Search - Full Width */}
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
                    className="w-full border border-slate-300 rounded-xl pl-10 pr-4 py-2 focus:ring-2 focus:ring-slate-500 focus:border-slate-500"
                    placeholder="Search by shop name or phone..."
                  />
                </div>
                {showShopDropdown && filteredShops.length > 0 && (
                  <div className="absolute z-10 w-full mt-1 bg-white border border-slate-300 rounded-xl shadow-lg max-h-60 overflow-y-auto">
                    {filteredShops.map((shop) => (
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
              
              {/* Two Column Grid for Amount and Remarks */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm font-semibold text-slate-700 mb-2">
                    Amount <span className="text-rose-500">*</span>
                  </label>
                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    value={cashForm.amount}
                    onChange={(e) => setCashForm({ ...cashForm, amount: e.target.value })}
                    className="w-full border border-slate-300 rounded-xl px-4 py-2 focus:ring-2 focus:ring-slate-500 focus:border-slate-500"
                    placeholder="0.00"
                  />
                  <p className="text-xs text-slate-500 mt-1">
                    Remaining: ₹{getRemainingCash().toLocaleString()}
                  </p>
                </div>
                <div>
                  <label className="block text-sm font-semibold text-slate-700 mb-2">Remarks</label>
                  <textarea
                    value={cashForm.remarks}
                    onChange={(e) => setCashForm({ ...cashForm, remarks: e.target.value })}
                    className="w-full border border-slate-300 rounded-xl px-4 py-2 focus:ring-2 focus:ring-slate-500 focus:border-slate-500"
                    rows="2"
                    placeholder="Optional remarks"
                  />
                </div>
              </div>
              <div className="flex gap-3 mt-6">
                <button
                  onClick={() => setShowAddCashModal(false)}
                  className="flex-1 px-4 py-2 border border-slate-300 rounded-xl text-slate-700 hover:bg-slate-50"
                >
                  Cancel
                </button>
                <button
                  onClick={handleAddCash}
                  className="flex-1 px-4 py-2 bg-emerald-600 text-white rounded-xl hover:bg-emerald-700"
                >
                  Add Allocation
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Add Cheque Modal */}
      {showAddChequeModal && (
        <div className="fixed inset-0 bg-black bg-opacity-60 flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-xl shadow-2xl max-w-3xl w-full">
            <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between bg-gradient-to-r from-slate-700 to-slate-800">
              <h3 className="text-xl font-bold text-white">Add Cheque Details</h3>
              <button
                onClick={() => setShowAddChequeModal(false)}
                className="text-white hover:text-slate-200"
              >
                <FaTimes />
              </button>
            </div>
            <div className="p-6">
              {/* Shop Search - Full Width */}
              <div className="relative mb-4" ref={shopDropdownRef}>
                <label className="block text-sm font-semibold text-slate-700 mb-2">
                  Search Shop <span className="text-rose-500">*</span>
                </label>
                <div className="relative">
                  <FaSearch className="absolute left-3 top-3 text-slate-400" />
                  <input
                    type="text"
                    value={shopSearchTerm || chequeForm.shopName}
                    onChange={(e) => setShopSearchTerm(e.target.value)}
                    onFocus={() => shopSearchTerm && setShowShopDropdown(true)}
                    className="w-full border border-slate-300 rounded-xl pl-10 pr-4 py-2 focus:ring-2 focus:ring-slate-500 focus:border-slate-500"
                    placeholder="Search by shop name or phone..."
                  />
                </div>
                
                {/* Dropdown with filtered results */}
                {showShopDropdown && filteredShops.length > 0 && (
                  <div className="absolute z-10 w-full mt-1 bg-white border border-slate-300 rounded-xl shadow-lg max-h-60 overflow-y-auto">
                    {filteredShops.map(shop => (
                      <div
                        key={shop._id}
                        onClick={() => handleSelectShop(shop, 'cheque')}
                        className="px-4 py-3 hover:bg-slate-50 cursor-pointer border-b last:border-b-0"
                      >
                        <div className="font-semibold text-slate-800">
                          {shop.shopName || shop.name}
                        </div>
                        <div className="text-xs text-slate-500">
                          {shop.phone} • {shop.type}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
                
                {/* Selected shop confirmation display */}
                {chequeForm.shopName && (
                  <div className="mt-2 p-2 bg-emerald-50 rounded-xl border border-emerald-200">
                    <div className="text-sm font-semibold text-emerald-900">
                      {chequeForm.shopName}
                    </div>
                    <div className="text-xs text-emerald-600">
                      {chequeForm.shopPhone} • {chequeForm.shopType}
                    </div>
                  </div>
                )}
              </div>
              
              {/* Two Column Grid for Cheque Details */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm font-semibold text-slate-700 mb-2">
                    Cheque Number <span className="text-rose-500">*</span> <span className="text-xs text-slate-500">(6 digits)</span>
                  </label>
                  <input
                    type="text"
                    value={chequeForm.chequeNumber}
                    onChange={(e) => {
                      const value = e.target.value.replace(/\D/g, '').slice(0, 6);
                      setChequeForm({ ...chequeForm, chequeNumber: value });
                    }}
                    className="w-full border border-slate-300 rounded-xl px-4 py-2 focus:ring-2 focus:ring-slate-500 focus:border-slate-500"
                    placeholder="Enter 6-digit cheque number"
                    maxLength={6}
                    pattern="\d{6}"
                  />
                </div>
                <div>
                  <label className="block text-sm font-semibold text-slate-700 mb-2">Bank Name</label>
                  <input
                    type="text"
                    value={chequeForm.bankName}
                    onChange={(e) => setChequeForm({ ...chequeForm, bankName: e.target.value })}
                    className="w-full border border-slate-300 rounded-xl px-4 py-2 focus:ring-2 focus:ring-slate-500 focus:border-slate-500"
                    placeholder="Enter bank name"
                  />
                </div>
                <div>
                  <label className="block text-sm font-semibold text-slate-700 mb-2">Cheque Date</label>
                  <input
                    type="date"
                    value={chequeForm.chequeDate}
                    onChange={(e) => setChequeForm({ ...chequeForm, chequeDate: e.target.value })}
                    className="w-full border border-slate-300 rounded-xl px-4 py-2 focus:ring-2 focus:ring-slate-500 focus:border-slate-500"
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
                    className="w-full border border-slate-300 rounded-xl px-4 py-2 focus:ring-2 focus:ring-slate-500 focus:border-slate-500"
                    placeholder="0.00"
                  />
                  <p className="text-xs text-slate-500 mt-1">
                    Remaining: ₹{getRemainingCheque().toLocaleString()}
                  </p>
                </div>
              </div>
              
              {/* Remarks - Full Width */}
              <div className="mt-4">
                <label className="block text-sm font-semibold text-slate-700 mb-2">Remarks</label>
                <textarea
                  value={chequeForm.remarks}
                  onChange={(e) => setChequeForm({ ...chequeForm, remarks: e.target.value })}
                  className="w-full border border-slate-300 rounded-xl px-4 py-2 focus:ring-2 focus:ring-slate-500 focus:border-slate-500"
                  rows="2"
                  placeholder="Optional remarks"
                />
              </div>
              
              <div className="flex gap-3 mt-6">
                <button
                  onClick={() => setShowAddChequeModal(false)}
                  className="flex-1 px-4 py-2 border border-slate-300 rounded-xl text-slate-700 hover:bg-slate-50"
                >
                  Cancel
                </button>
                <button
                  onClick={handleAddCheque}
                  className="flex-1 px-4 py-2 bg-slate-700 text-white rounded-xl hover:bg-slate-800"
                >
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
            <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between bg-gradient-to-r from-orange-600 to-orange-700">
              <h3 className="text-xl font-bold text-white">Add Credit Entry</h3>
              <button
                onClick={() => setShowAddCreditModal(false)}
                className="text-white hover:text-slate-200"
              >
                <FaTimes />
              </button>
            </div>
            <div className="p-6">
              {/* Shop Search - Full Width */}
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
                    className="w-full border border-slate-300 rounded-xl pl-10 pr-4 py-2 focus:ring-2 focus:ring-slate-500 focus:border-slate-500"
                    placeholder="Search by shop name or phone..."
                  />
                </div>
                
                {/* Dropdown with filtered results */}
                {showShopDropdown && filteredShops.length > 0 && (
                  <div className="absolute z-10 w-full mt-1 bg-white border border-slate-300 rounded-xl shadow-lg max-h-60 overflow-y-auto">
                    {filteredShops.map(shop => (
                      <div
                        key={shop._id}
                        onClick={() => handleSelectShop(shop, 'credit')}
                        className="px-4 py-3 hover:bg-slate-50 cursor-pointer border-b last:border-b-0"
                      >
                        <div className="font-semibold text-slate-800">
                          {shop.shopName || shop.name}
                        </div>
                        <div className="text-xs text-slate-500">
                          {shop.phone} • {shop.type}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
                
                {/* Selected shop confirmation display */}
                {creditForm.shopName && (
                  <div className="mt-2 p-2 bg-emerald-50 rounded-xl border border-emerald-200">
                    <div className="text-sm font-semibold text-emerald-900">
                      {creditForm.shopName}
                    </div>
                    <div className="text-xs text-emerald-600">
                      {creditForm.shopPhone} • {creditForm.shopType}
                    </div>
                  </div>
                )}
              </div>
              
              {/* Two Column Grid for Credit Details */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm font-semibold text-slate-700 mb-2">
                    Credit Amount <span className="text-rose-500">*</span>
                  </label>
                  <input
                    type="number"
                    value={creditForm.creditAmount}
                    onChange={(e) => setCreditForm({ ...creditForm, creditAmount: e.target.value })}
                    className="w-full border border-slate-300 rounded-xl px-4 py-2 focus:ring-2 focus:ring-slate-500 focus:border-slate-500"
                    placeholder="0.00"
                  />
                  <p className="text-xs text-slate-500 mt-1">
                    Remaining: ₹{getRemainingCredit().toLocaleString()}
                  </p>
                </div>
                <div>
                  <label className="block text-sm font-semibold text-slate-700 mb-2">
                    Amount Received (if any)
                  </label>
                  <input
                    type="number"
                    value={creditForm.receivedAmount}
                    onChange={(e) => setCreditForm({ ...creditForm, receivedAmount: e.target.value })}
                    className="w-full border border-slate-300 rounded-xl px-4 py-2 focus:ring-2 focus:ring-slate-500 focus:border-slate-500"
                    placeholder="0.00"
                  />
                </div>
              </div>
              
              {/* Remarks - Full Width */}
              <div className="mt-4">
                <label className="block text-sm font-semibold text-slate-700 mb-2">Remarks</label>
                <textarea
                  value={creditForm.remarks}
                  onChange={(e) => setCreditForm({ ...creditForm, remarks: e.target.value })}
                  className="w-full border border-slate-300 rounded-xl px-4 py-2 focus:ring-2 focus:ring-slate-500 focus:border-slate-500"
                  rows="2"
                  placeholder="Optional remarks"
                />
              </div>
              
              <div className="flex gap-3 mt-6">
                <button
                  onClick={() => setShowAddCreditModal(false)}
                  className="flex-1 px-4 py-2 border border-slate-300 rounded-xl text-slate-700 hover:bg-slate-50"
                >
                  Cancel
                </button>
                <button
                  onClick={handleAddCredit}
                  className="flex-1 px-4 py-2 bg-orange-600 text-white rounded-xl hover:bg-orange-700"
                >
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
            <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between bg-gradient-to-r from-rose-600 to-rose-700">
              <h3 className="text-xl font-bold text-white">Add Previous Credit</h3>
              <button
                onClick={() => setShowPreviousCreditModal(false)}
                className="text-white hover:text-slate-200"
              >
                <FaTimes />
              </button>
            </div>
            <div className="p-6">
              {/* Shop Search - Full Width */}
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
                    className="w-full border border-slate-300 rounded-xl pl-10 pr-4 py-2 focus:ring-2 focus:ring-slate-500 focus:border-slate-500"
                    placeholder="Search by shop name or phone..."
                  />
                </div>
                
                {/* Dropdown with filtered results */}
                {showShopDropdown && filteredShops.length > 0 && (
                  <div className="absolute z-10 w-full mt-1 bg-white border border-slate-300 rounded-xl shadow-lg max-h-60 overflow-y-auto">
                    {filteredShops.map(shop => (
                      <div
                        key={shop._id}
                        onClick={() => handleSelectShop(shop, 'previousCredit')}
                        className="px-4 py-3 hover:bg-slate-50 cursor-pointer border-b last:border-b-0"
                      >
                        <div className="font-semibold text-slate-800">
                          {shop.shopName || shop.name}
                        </div>
                        <div className="text-xs text-slate-500">
                          {shop.phone} • {shop.type}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
                
                {/* Selected shop confirmation display */}
                {previousCreditForm.shopName && (
                  <div className="mt-2 p-2 bg-emerald-50 rounded-xl border border-emerald-200">
                    <div className="text-sm font-semibold text-emerald-900">
                      {previousCreditForm.shopName}
                    </div>
                    <div className="text-xs text-emerald-600">
                      {previousCreditForm.shopPhone} • {previousCreditForm.shopType}
                    </div>
                  </div>
                )}
              </div>
              
              {/* Two Column Grid for Credit Details */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm font-semibold text-slate-700 mb-2">
                    Credit Amount <span className="text-rose-500">*</span>
                  </label>
                  <input
                    type="number"
                    value={previousCreditForm.creditAmount}
                    onChange={(e) => setPreviousCreditForm({ ...previousCreditForm, creditAmount: e.target.value })}
                    className="w-full border border-slate-300 rounded-xl px-4 py-2 focus:ring-2 focus:ring-slate-500 focus:border-slate-500"
                    placeholder="0.00"
                  />
                </div>
                <div>
                  <label className="block text-sm font-semibold text-slate-700 mb-2">Date Given</label>
                  <input
                    type="date"
                    value={previousCreditForm.dateGiven}
                    onChange={(e) => setPreviousCreditForm({ ...previousCreditForm, dateGiven: e.target.value })}
                    className="w-full border border-slate-300 rounded-xl px-4 py-2 focus:ring-2 focus:ring-slate-500 focus:border-slate-500"
                  />
                </div>
              </div>
              
              {/* Remarks - Full Width */}
              <div className="mt-4">
                <label className="block text-sm font-semibold text-slate-700 mb-2">Remarks</label>
                <textarea
                  value={previousCreditForm.remarks}
                  onChange={(e) => setPreviousCreditForm({ ...previousCreditForm, remarks: e.target.value })}
                  className="w-full border border-slate-300 rounded-xl px-4 py-2 focus:ring-2 focus:ring-slate-500 focus:border-slate-500"
                  rows="2"
                  placeholder="Optional remarks"
                />
              </div>
              
              <div className="flex gap-3 mt-6">
                <button
                  onClick={() => setShowPreviousCreditModal(false)}
                  className="flex-1 px-4 py-2 border border-slate-300 rounded-xl text-slate-700 hover:bg-slate-50"
                >
                  Cancel
                </button>
                <button
                  onClick={handleAddPreviousCredit}
                  className="flex-1 px-4 py-2 bg-rose-600 text-white rounded-xl hover:bg-rose-700"
                >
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
            <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between bg-gradient-to-r from-teal-600 to-teal-700">
              <div className="flex items-center gap-2">
                <FaCoins className="text-xl text-white" />
                <h3 className="text-xl font-bold text-white">Bifurcate Credit Received</h3>
              </div>
              <button
                onClick={() => setShowAddCreditReceivedModal(false)}
                className="text-white hover:text-slate-200"
              >
                <FaTimes />
              </button>
            </div>
            <div className="p-6">
              {/* Summary Info */}
              <div className="mb-4 p-3 bg-teal-50 rounded-xl border border-teal-200">
                <div className="grid grid-cols-2 gap-4">
                  <p className="text-sm text-teal-800">
                    <span className="font-bold">Total Credit Received:</span> ₹{((collection?.creditReceivedCash || 0) + (collection?.creditReceivedCheque || 0)).toLocaleString()}
                  </p>
                  <p className="text-sm text-teal-800">
                    <span className="font-bold">Remaining to Bifurcate:</span> ₹{getRemainingCreditReceived().toLocaleString()}
                  </p>
                </div>
              </div>
              
              {/* Shop Search - Full Width */}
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
                    className="w-full border border-slate-300 rounded-xl pl-10 pr-4 py-2 focus:ring-2 focus:ring-slate-500 focus:border-slate-500"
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
              
              {/* Two Column Grid for Cash & Cheque Amounts */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm font-semibold text-slate-700 mb-2">Cash Amount</label>
                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    value={creditReceivedForm.cashAmount}
                    onChange={(e) => setCreditReceivedForm({ ...creditReceivedForm, cashAmount: e.target.value })}
                    className="w-full border border-slate-300 rounded-xl px-4 py-2 focus:ring-2 focus:ring-slate-500 focus:border-slate-500"
                    placeholder="0.00"
                  />
                </div>
                <div>
                  <label className="block text-sm font-semibold text-slate-700 mb-2">Cheque Amount</label>
                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    value={creditReceivedForm.chequeAmount}
                    onChange={(e) => setCreditReceivedForm({ ...creditReceivedForm, chequeAmount: e.target.value })}
                    className="w-full border border-slate-300 rounded-xl px-4 py-2 focus:ring-2 focus:ring-slate-500 focus:border-slate-500"
                    placeholder="0.00"
                  />
                </div>
              </div>
              
              {/* Cheque Details - Two Column Grid (shown only when cheque amount > 0) */}
              {parseFloat(creditReceivedForm.chequeAmount || 0) > 0 && (
                <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mt-4">
                  <div>
                    <label className="block text-sm font-semibold text-slate-700 mb-2">
                      Cheque Number <span className="text-rose-500">*</span>
                    </label>
                    <input
                      type="text"
                      value={creditReceivedForm.chequeNumber}
                      onChange={(e) => setCreditReceivedForm({ ...creditReceivedForm, chequeNumber: e.target.value })}
                      className="w-full border border-slate-300 rounded-xl px-4 py-2 focus:ring-2 focus:ring-slate-500 focus:border-slate-500"
                      placeholder="Enter cheque number"
                    />
                  </div>
                  <div>
                    <label className="block text-sm font-semibold text-slate-700 mb-2">Cheque Date</label>
                    <input
                      type="date"
                      value={creditReceivedForm.chequeDate}
                      onChange={(e) => setCreditReceivedForm({ ...creditReceivedForm, chequeDate: e.target.value })}
                      className="w-full border border-slate-300 rounded-xl px-4 py-2 focus:ring-2 focus:ring-slate-500 focus:border-slate-500"
                    />
                  </div>
                  <div>
                    <label className="block text-sm font-semibold text-slate-700 mb-2">Bank Name</label>
                    <input
                      type="text"
                      value={creditReceivedForm.bankName}
                      onChange={(e) => setCreditReceivedForm({ ...creditReceivedForm, bankName: e.target.value })}
                      className="w-full border border-slate-300 rounded-xl px-4 py-2 focus:ring-2 focus:ring-slate-500 focus:border-slate-500"
                      placeholder="Enter bank name"
                    />
                  </div>
                </div>
              )}
              
              {/* Remarks - Full Width */}
              <div className="mt-4">
                <label className="block text-sm font-semibold text-slate-700 mb-2">Remarks</label>
                <textarea
                  value={creditReceivedForm.remarks}
                  onChange={(e) => setCreditReceivedForm({ ...creditReceivedForm, remarks: e.target.value })}
                  className="w-full border border-slate-300 rounded-xl px-4 py-2 focus:ring-2 focus:ring-slate-500 focus:border-slate-500"
                  rows="2"
                  placeholder="Optional remarks"
                />
              </div>
              
              <div className="flex gap-3 mt-6">
                <button
                  onClick={() => setShowAddCreditReceivedModal(false)}
                  className="flex-1 px-4 py-2 border border-slate-300 rounded-xl text-slate-700 hover:bg-slate-50"
                >
                  Cancel
                </button>
                <button
                  onClick={handleAddCreditReceived}
                  className="flex-1 px-4 py-2 bg-teal-600 text-white rounded-xl hover:bg-teal-700"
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
            <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between bg-gradient-to-r from-purple-600 to-purple-700">
              <div className="flex items-center gap-2">
                <FaBan className="text-xl text-white" />
                <h3 className="text-xl font-bold text-white">Bifurcate Bounce Received</h3>
              </div>
              <button
                onClick={() => setShowAddBounceReceivedModal(false)}
                className="text-white hover:text-slate-200"
              >
                <FaTimes />
              </button>
            </div>
            <div className="p-6">
              {/* Summary Info */}
              <div className="mb-4 p-3 bg-purple-50 rounded-xl border border-purple-200">
                <div className="grid grid-cols-1 md:grid-cols-3 gap-2">
                  <p className="text-sm text-purple-800">
                    <span className="font-bold">Total Bounce Received:</span> ₹{((collection?.bounceReceivedCash || 0) + (collection?.bounceReceivedCheque || 0)).toLocaleString()}
                  </p>
                  <p className="text-sm text-purple-800">
                    <span className="font-bold">Remaining to Bifurcate:</span> ₹{getRemainingBounceReceived().toLocaleString()}
                  </p>
                  <p className="text-xs text-purple-600">
                    ⚠️ Cheques will be marked as "Bounce"
                  </p>
                </div>
              </div>
              
              {/* Shop Search - Full Width */}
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
                    className="w-full border border-slate-300 rounded-xl pl-10 pr-4 py-2 focus:ring-2 focus:ring-slate-500 focus:border-slate-500"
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
              
              {/* Two Column Grid for Cash & Cheque Amounts */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm font-semibold text-slate-700 mb-2">Cash Amount</label>
                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    value={bounceReceivedForm.cashAmount}
                    onChange={(e) => setBounceReceivedForm({ ...bounceReceivedForm, cashAmount: e.target.value })}
                    className="w-full border border-slate-300 rounded-xl px-4 py-2 focus:ring-2 focus:ring-slate-500 focus:border-slate-500"
                    placeholder="0.00"
                  />
                </div>
                <div>
                  <label className="block text-sm font-semibold text-slate-700 mb-2">Cheque Amount</label>
                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    value={bounceReceivedForm.chequeAmount}
                    onChange={(e) => setBounceReceivedForm({ ...bounceReceivedForm, chequeAmount: e.target.value })}
                    className="w-full border border-slate-300 rounded-xl px-4 py-2 focus:ring-2 focus:ring-slate-500 focus:border-slate-500"
                    placeholder="0.00"
                  />
                </div>
              </div>
              
              {/* Cheque Details - Three Column Grid (shown only when cheque amount > 0) */}
              {parseFloat(bounceReceivedForm.chequeAmount || 0) > 0 && (
                <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mt-4">
                  <div>
                    <label className="block text-sm font-semibold text-slate-700 mb-2">
                      Cheque Number <span className="text-rose-500">*</span>
                    </label>
                    <input
                      type="text"
                      value={bounceReceivedForm.chequeNumber}
                      onChange={(e) => setBounceReceivedForm({ ...bounceReceivedForm, chequeNumber: e.target.value })}
                      className="w-full border border-slate-300 rounded-xl px-4 py-2 focus:ring-2 focus:ring-slate-500 focus:border-slate-500"
                      placeholder="Enter cheque number"
                    />
                  </div>
                  <div>
                    <label className="block text-sm font-semibold text-slate-700 mb-2">Cheque Date</label>
                    <input
                      type="date"
                      value={bounceReceivedForm.chequeDate}
                      onChange={(e) => setBounceReceivedForm({ ...bounceReceivedForm, chequeDate: e.target.value })}
                      className="w-full border border-slate-300 rounded-xl px-4 py-2 focus:ring-2 focus:ring-slate-500 focus:border-slate-500"
                    />
                  </div>
                  <div>
                    <label className="block text-sm font-semibold text-slate-700 mb-2">Bank Name</label>
                    <input
                      type="text"
                      value={bounceReceivedForm.bankName}
                      onChange={(e) => setBounceReceivedForm({ ...bounceReceivedForm, bankName: e.target.value })}
                      className="w-full border border-slate-300 rounded-xl px-4 py-2 focus:ring-2 focus:ring-slate-500 focus:border-slate-500"
                      placeholder="Enter bank name"
                    />
                  </div>
                </div>
              )}
              
              {/* Remarks - Full Width */}
              <div className="mt-4">
                <label className="block text-sm font-semibold text-slate-700 mb-2">Remarks</label>
                <textarea
                  value={bounceReceivedForm.remarks}
                  onChange={(e) => setBounceReceivedForm({ ...bounceReceivedForm, remarks: e.target.value })}
                  className="w-full border border-slate-300 rounded-xl px-4 py-2 focus:ring-2 focus:ring-slate-500 focus:border-slate-500"
                  rows="2"
                  placeholder="Optional remarks"
                />
              </div>
              
              <div className="flex gap-3 mt-6">
                <button
                  onClick={() => setShowAddBounceReceivedModal(false)}
                  className="flex-1 px-4 py-2 border border-slate-300 rounded-xl text-slate-700 hover:bg-slate-50"
                >
                  Cancel
                </button>
                <button
                  onClick={handleAddBounceReceived}
                  className="flex-1 px-4 py-2 bg-purple-600 text-white rounded-xl hover:bg-purple-700"
                >
                  Add Allocation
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
