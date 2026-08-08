/**
 * Driver Load Builder Page v1.0
 * Unified interface for complete driver load management:
 * 1. Extract & Approve Picklist
 * 2. Assign Driver
 * 3. Add Manual Products with Party details
 * 4. Assign Counter Sale Orders
 * All in one seamless workflow
 */

import { useState, useEffect, useMemo, useRef } from 'react';
import { toast } from 'react-toastify';
import Card from '../components/Card';
import Button from '../components/Button';
import Input from '../components/Input';
import Loading from '../components/Loading';
import Modal from '../components/Modal';
import * as pickListService from '../services/pickListExtractedService';
import * as driverLoadService from '../services/driverLoadService';

const STORAGE_KEY = 'driverLoadBuilder_state';

const getISTDateInputValue = (date = new Date()) => {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Kolkata',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit'
  }).format(date);
};

export default function DriverLoadBuilder() {
  // Main state
  const [activeStep, setActiveStep] = useState('picklist'); // 'picklist', 'assign', 'build', 'summary'
  const [loading, setLoading] = useState(false);
  const [isRestoring, setIsRestoring] = useState(true);
  
  // Picklist states
  const [pickLists, setPickLists] = useState([]);
  const [selectedPickList, setSelectedPickList] = useState(null);
  const [selectedFile, setSelectedFile] = useState(null);
  const [uploading, setUploading] = useState(false);
  const [extractionPhase, setExtractionPhase] = useState(null); // null | 'uploading' | 'extracting' | 'approving' | 'done'
  
  // Driver states
  const [drivers, setDrivers] = useState([]);
  const [selectedDriverId, setSelectedDriverId] = useState('');
  const [assigningDriver, setAssigningDriver] = useState(false);
  
  // Current Driver Load being built
  const [currentDriverLoad, setCurrentDriverLoad] = useState(null);
  
  // Manual Products
  const [manualProducts, setManualProducts] = useState([]);
  const [newProduct, setNewProduct] = useState({
    partyId: '',
    partyName: '',
    partyType: '',
    productName: '',
    productCode: '',
    quantity: 1,
    mrp: 0
  });
  const [addingProduct, setAddingProduct] = useState(false);
  
  // Party Search
  const [parties, setParties] = useState([]);
  const [partySearch, setPartySearch] = useState('');
  const [showPartyDropdown, setShowPartyDropdown] = useState(false);
  const [loadingParties, setLoadingParties] = useState(false);
  
  // Products Search
  const [products, setProducts] = useState([]);
  const [productSearch, setProductSearch] = useState('');
  const [showProductDropdown, setShowProductDropdown] = useState(false);
  const [loadingProducts, setLoadingProducts] = useState(false);
  
  // Counter Sales
  const [availableCounterSales, setAvailableCounterSales] = useState([]);
  const [selectedCounterSales, setSelectedCounterSales] = useState([]);
  const [loadingCounterSales, setLoadingCounterSales] = useState(false);
  
  // Search
  const [picklistSearch, setPicklistSearch] = useState('');
  const [counterSaleSearch, setCounterSaleSearch] = useState('');

  // Scheduled Date - for creating loads for future dates
  const [scheduledDate, setScheduledDate] = useState(getISTDateInputValue());
  const [showCreateWithoutPicklist, setShowCreateWithoutPicklist] = useState(false);

  // Assigned Loads View (consolidated from DriverLoadManagement)
  const [assignedLoads, setAssignedLoads] = useState([]);
  const [loadingAssignedLoads, setLoadingAssignedLoads] = useState(false);
  const [assignedLoadsFilter, setAssignedLoadsFilter] = useState('today'); // 'today', 'active', 'completed', 'all'
  const [assignedLoadsSearch, setAssignedLoadsSearch] = useState('');
  const [assignedLoadsPage, setAssignedLoadsPage] = useState(1);
  const [assignedLoadsPagination, setAssignedLoadsPagination] = useState({
    page: 1,
    pages: 1,
    total: 0,
    limit: 50
  });
  const assignedLoadsRequestRef = useRef(0);
  const [showLoadDetails, setShowLoadDetails] = useState(false);
  const [selectedViewLoad, setSelectedViewLoad] = useState(null);
  
  // Transaction Management
  const [showCancelConfirm, setShowCancelConfirm] = useState(false);
  const [cancellingDraft, setCancellingDraft] = useState(false);
  const [showNavigationWarning, setShowNavigationWarning] = useState(false);
  const [pendingNavigation, setPendingNavigation] = useState(null);

  // Restore state from localStorage on mount
  useEffect(() => {
    const restoreState = async () => {
      try {
        const savedState = localStorage.getItem(STORAGE_KEY);
        if (savedState) {
          const { driverLoadId, step } = JSON.parse(savedState);
          
          if (driverLoadId && step === 'build') {
            // Fetch the driver load from backend
            try {
              const response = await driverLoadService.getDriverLoadById(driverLoadId);
              if (response.load && response.load.status !== 'Completed') {
                setCurrentDriverLoad(response.load);
                setActiveStep('build');
                // Fetch counter sales
                await fetchAvailableCounterSales();
                console.log('✅ Restored draft load:', driverLoadId);
              } else {
                // Load is completed, clear storage
                localStorage.removeItem(STORAGE_KEY);
              }
            } catch (fetchError) {
              // 404 or other error - load was deleted/cancelled, clear storage silently
              if (fetchError.response?.status === 404) {
                console.log('ℹ️ Draft load was cancelled or deleted, clearing saved state');
              } else {
                console.error('Error fetching saved load:', fetchError);
              }
              localStorage.removeItem(STORAGE_KEY);
            }
          }
        }
      } catch (error) {
        console.error('Error restoring state:', error);
        localStorage.removeItem(STORAGE_KEY);
      } finally {
        setIsRestoring(false);
      }
    };
    
    restoreState();
    fetchApprovedPickLists();
    fetchDrivers();
    fetchAvailableCounterSales();
  }, []);

  // Fetch assigned loads when filter changes
  useEffect(() => {
    setAssignedLoadsPage(1);
    fetchAssignedLoads(1);
  }, [assignedLoadsFilter]);

  // Save state to localStorage when driver load changes
  useEffect(() => {
    if (currentDriverLoad && activeStep === 'build') {
      localStorage.setItem(STORAGE_KEY, JSON.stringify({
        driverLoadId: currentDriverLoad._id,
        step: activeStep
      }));
    }
  }, [currentDriverLoad, activeStep]);

  // Navigation guard - warn before leaving page if draft exists
  useEffect(() => {
    const handleBeforeUnload = (e) => {
      if (currentDriverLoad && currentDriverLoad.isDraft && activeStep === 'build') {
        e.preventDefault();
        e.returnValue = 'You have an unsaved DRAFT load. Changes will be lost unless finalized!';
        return e.returnValue;
      }
    };

    window.addEventListener('beforeunload', handleBeforeUnload);
    return () => window.removeEventListener('beforeunload', handleBeforeUnload);
  }, [currentDriverLoad, activeStep]);

  // Clear saved state when starting new or completing
  const clearSavedState = () => {
    localStorage.removeItem(STORAGE_KEY);
  };

  // Fetch approved picklists that don't have drivers assigned yet
  const fetchApprovedPickLists = async () => {
    try {
      setLoading(true);
      const response = await pickListService.getAllPickLists({ 
        approvalStatus: 'approved',
        limit: 100 
      });
      const lists = Array.isArray(response.data) ? response.data : [];
      // Filter to show only unassigned ones (no assignedDriver field or null/undefined)
      const unassigned = lists.filter(p => !p.assignedDriver && !p.assignedDriverName);
      console.log('Approved picklists:', lists.length, 'Unassigned:', unassigned.length);
      setPickLists(unassigned);
    } catch (error) {
      console.error('Error fetching picklists:', error);
    } finally {
      setLoading(false);
    }
  };

  const fetchDrivers = async () => {
    try {
      console.log('Fetching drivers...');
      const response = await driverLoadService.getDriversForAssignment();
      console.log('Drivers response:', response);
      const driverList = response.drivers || response.data || [];
      console.log('Drivers fetched:', driverList.length);
      setDrivers(driverList);
      
      // If no drivers found, retry once after 1 second
      if (driverList.length === 0) {
        console.log('No drivers found, retrying in 1 second...');
        setTimeout(async () => {
          try {
            const retryResponse = await driverLoadService.getDriversForAssignment();
            const retryList = retryResponse.drivers || retryResponse.data || [];
            console.log('Retry drivers fetched:', retryList.length);
            setDrivers(retryList);
          } catch (retryError) {
            console.error('Retry fetch drivers error:', retryError);
          }
        }, 1000);
      }
    } catch (error) {
      console.error('Error fetching drivers:', error);
      // Retry on error after 2 seconds
      setTimeout(fetchDrivers, 2000);
    }
  };

  const fetchAvailableCounterSales = async () => {
    try {
      setLoadingCounterSales(true);
      const response = await driverLoadService.getAvailableCounterSales();
      setAvailableCounterSales(response.orders || []);
    } catch (error) {
      console.error('Error fetching counter sales:', error);
    } finally {
      setLoadingCounterSales(false);
    }
  };

  // Fetch assigned driver loads
  const fetchAssignedLoads = async (requestedPage = assignedLoadsPage) => {
    const requestId = ++assignedLoadsRequestRef.current;
    try {
      setLoadingAssignedLoads(true);
      const params = {
        search: assignedLoadsSearch.trim(),
        page: requestedPage,
        limit: 50
      };
      
      if (assignedLoadsFilter === 'today') {
        // Today's loads - default (based on scheduledDate)
        const today = getISTDateInputValue();
        params.scheduledDate = today;
      } else if (assignedLoadsFilter === 'scheduled') {
        // Future scheduled loads only
        params.scheduledFuture = true;
      } else if (assignedLoadsFilter !== 'all') {
        params.status = assignedLoadsFilter;
      }
      
      const response = await driverLoadService.getDriverLoads(params);
      if (requestId !== assignedLoadsRequestRef.current) return;

      setAssignedLoads(response.loads || []);
      setAssignedLoadsPage(response.pagination?.page || requestedPage);
      setAssignedLoadsPagination(response.pagination || {
        page: requestedPage,
        pages: 1,
        total: response.loads?.length || 0,
        limit: 50
      });
    } catch (error) {
      if (requestId !== assignedLoadsRequestRef.current) return;
      console.error('Error fetching assigned loads:', error);
      setAssignedLoads([]);
    } finally {
      if (requestId === assignedLoadsRequestRef.current) {
        setLoadingAssignedLoads(false);
      }
    }
  };

  // View load details
  const handleViewLoadDetails = async (load) => {
    try {
      const response = await driverLoadService.getDriverLoadById(load._id);
      setSelectedViewLoad(response.load);
      setShowLoadDetails(true);
    } catch (error) {
      console.error('Error fetching load details:', error);
      alert('Failed to load details');
    }
  };

  // Edit load (continue building)
  const handleEditLoad = async (load) => {
    try {
      const response = await driverLoadService.getDriverLoadById(load._id);
      if (response.load) {
        setCurrentDriverLoad(response.load);
        setActiveStep('build');
        await fetchAvailableCounterSales();
      }
    } catch (error) {
      console.error('Error loading for edit:', error);
      alert('Failed to load for editing');
    }
  };

  // Delete load with full rollback (restores stock, releases counter sales, etc.)
  const handleDeleteLoad = async (load) => {
    const loadInfo = `${load.loadNumber} (${load.driverName || 'No driver'})`;
    const wasFinalized = !load.isDraft;
    
    let confirmMsg = `⚠️ DELETE Load ${loadInfo}?\n\n`;
    
    if (wasFinalized) {
      confirmMsg += `This load was FINALIZED. Deleting will:\n`;
      confirmMsg += `• Restore stock for ${load.pickListItems?.length || 0} picklist items\n`;
      confirmMsg += `• Restore stock for ${load.counterSaleOrders?.length || 0} counter sale orders\n`;
      confirmMsg += `• Restore stock for ${load.manualProducts?.length || 0} manual products\n`;
      confirmMsg += `• Release counter sales back to "Not Assigned"\n`;
      confirmMsg += `• Free up the picklist for re-assignment\n\n`;
    } else {
      confirmMsg += `This is a DRAFT load. Deleting will:\n`;
      confirmMsg += `• Release any assigned counter sales\n`;
      confirmMsg += `• Free up the picklist for re-assignment\n`;
      confirmMsg += `• No stock changes (draft loads don't deduct stock)\n\n`;
    }
    
    confirmMsg += `This action CANNOT be undone. Continue?`;
    
    if (!confirm(confirmMsg)) return;
    
    try {
      setLoading(true);
      const response = await driverLoadService.deleteDriverLoad(load._id);
      
      if (response.success) {
        let successMsg = `✅ Load ${loadInfo} deleted successfully!\n\n`;
        
        if (response.rollbackSummary) {
          const summary = response.rollbackSummary;
          if (summary.picklistStockRestored) {
            successMsg += `📦 Picklist stock restored: ${summary.picklistItemsRestored || 0} items\n`;
          }
          if (summary.counterSalesStockRestored > 0) {
            successMsg += `📦 Counter sale stock restored: ${summary.counterSalesStockRestored} items\n`;
          }
          if (summary.manualProductsStockRestored > 0) {
            successMsg += `📦 Manual products stock restored: ${summary.manualProductsStockRestored} items\n`;
          }
          if (summary.counterSalesReleased > 0) {
            successMsg += `🔓 Counter sales released: ${summary.counterSalesReleased} orders\n`;
          }
          if (summary.picklistRestored) {
            successMsg += `📋 Picklist freed for re-assignment\n`;
          }
        }
        
        alert(successMsg);
        
        // Refresh data
        fetchAssignedLoads();
        fetchApprovedPickLists();
        fetchAvailableCounterSales();
        
        // Clear current load if it was the one deleted
        if (currentDriverLoad?._id === load._id) {
          setCurrentDriverLoad(null);
          setActiveStep('picklist');
        }
      }
    } catch (error) {
      console.error('Error deleting load:', error);
      alert(error.response?.data?.message || 'Failed to delete load');
    } finally {
      setLoading(false);
    }
  };

  // Complete load
  const handleCompleteLoad = async (load) => {
    if (!confirm('Mark this load as completed? Driver will no longer see it.')) return;
    
    try {
      await driverLoadService.completeDriverLoad(load._id);
      alert('Load marked as completed!');
      fetchAssignedLoads();
    } catch (error) {
      console.error('Error completing load:', error);
      alert(error.response?.data?.message || 'Failed to complete load');
    }
  };

  // Fetch parties (retailers + wholesalers)
  const fetchParties = async (search = '') => {
    try {
      setLoadingParties(true);
      const response = await driverLoadService.getPartiesForAssignment(search);
      setParties(response.parties || []);
    } catch (error) {
      console.error('Error fetching parties:', error);
    } finally {
      setLoadingParties(false);
    }
  };

  // Fetch products
  const fetchProducts = async (search = '') => {
    try {
      setLoadingProducts(true);
      const response = await driverLoadService.getProducts(search);
      setProducts(response.products || []);
    } catch (error) {
      console.error('Error fetching products:', error);
    } finally {
      setLoadingProducts(false);
    }
  };

  // Debounced party search
  useEffect(() => {
    const timer = setTimeout(() => {
      if (partySearch.length >= 1) {
        fetchParties(partySearch);
        setShowPartyDropdown(true);
      } else {
        fetchParties('');
      }
    }, 300);
    return () => clearTimeout(timer);
  }, [partySearch]);

  // Debounced product search
  useEffect(() => {
    const timer = setTimeout(() => {
      if (productSearch.length >= 1) {
        fetchProducts(productSearch);
        setShowProductDropdown(true);
      } else {
        fetchProducts('');
      }
    }, 300);
    return () => clearTimeout(timer);
  }, [productSearch]);

  // Initial load of parties and products
  useEffect(() => {
    if (activeStep === 'build') {
      fetchParties('');
      fetchProducts('');
    }
  }, [activeStep]);

  // Handle party selection
  const handleSelectParty = (party) => {
    setNewProduct({
      ...newProduct,
      partyId: party._id,
      partyName: party.name,
      partyType: party.partyType
    });
    setPartySearch(party.name);
    setShowPartyDropdown(false);
  };

  // Handle product selection
  const handleSelectProduct = (product) => {
    setNewProduct({
      ...newProduct,
      productName: product.name || product.brandFullName || product.brandName,
      productCode: product.code || '',
      mrp: product.mrp || product.pricePerUnit || 0
    });
    setProductSearch(product.name || product.brandFullName || product.brandName);
    setShowProductDropdown(false);
  };

  // Handle picklist selection
  const handleSelectPickList = (pickList) => {
    setSelectedPickList(pickList);
    setActiveStep('assign');
  };

  // Handle delete approved picklist
  const handleDeletePickList = async (pickList) => {
    const confirmed = window.confirm(
      `Delete picklist ${pickList.pickListNumber}?\n\n` +
      `Vehicle: ${pickList.vehicleNumber}\n` +
      `Items: ${pickList.items?.length || 0}\n` +
      `Amount: ₹${(pickList.expectedCollection || 0).toLocaleString()}\n\n` +
      `This will reverse any stock deductions and remove the picklist permanently.`
    );
    if (!confirmed) return;

    try {
      await pickListService.deletePickList(pickList._id);
      toast.success(`Picklist ${pickList.pickListNumber} deleted`);
      fetchApprovedPickLists();
    } catch (error) {
      const msg = error.response?.data?.message || error.message;
      toast.error(`Failed to delete: ${msg}`);
      console.error('Delete picklist error:', error);
    }
  };

  // Handle file upload for new picklist
  const handleFileSelect = (e) => {
    const file = e.target.files[0];
    if (file && file.type === 'application/pdf') {
      setSelectedFile(file);
    } else {
      alert('Please select a PDF file');
      e.target.value = '';
    }
  };

  const handleUploadAndExtract = async () => {
    if (!selectedFile) return;
    
    try {
      setUploading(true);
      setExtractionPhase('uploading');

      const response = await pickListService.uploadAndExtractPickList(selectedFile);
      setExtractionPhase('extracting');
      const pickList = response.data?.pickList || response.data;
      
      // Auto-approve for this workflow
      setExtractionPhase('approving');
      await pickListService.approvePickList(pickList._id, { notes: 'Auto-approved via Driver Load Builder' });
      
      setExtractionPhase('done');
      // Brief pause so user sees 100%
      await new Promise(r => setTimeout(r, 700));

      setSelectedFile(null);
      document.querySelector('input[type="file"]')?.value && (document.querySelector('input[type="file"]').value = '');
      
      // Refresh and select the new picklist
      await fetchApprovedPickLists();
      
      // Find and select the newly created picklist
      const refreshedResponse = await pickListService.getPickListById(pickList._id);
      setSelectedPickList(refreshedResponse.data || refreshedResponse);
      setActiveStep('assign');
    } catch (error) {
      console.error('Upload error:', error);
      alert(error.response?.data?.message || 'Failed to extract pick list');
    } finally {
      setUploading(false);
      setExtractionPhase(null);
    }
  };

  // Assign driver and create load
  const handleAssignDriver = async () => {
    if (!selectedPickList || !selectedDriverId) {
      alert('Please select a driver');
      return;
    }
    
    try {
      setAssigningDriver(true);
      const response = await driverLoadService.assignDriverToPicklist(selectedPickList._id, selectedDriverId);
      
      const driverName = drivers.find(d => d._id === selectedDriverId)?.name || 'Driver';
      
      // Set the current driver load
      setCurrentDriverLoad(response.driverLoad);
      
      // Fetch counter sales for assignment
      await fetchAvailableCounterSales();
      
      alert(`Driver "${driverName}" assigned!\n\nNow you can add manual products and counter sales.`);
      
      setActiveStep('build');
    } catch (error) {
      console.error('Driver assignment error:', error);
      alert(error.response?.data?.message || 'Failed to assign driver');
    } finally {
      setAssigningDriver(false);
    }
  };

  // Assign counter sales only
  const handleAssignCounterSalesOnly = async () => {
    if (!selectedDriverId) {
      alert('Please select a driver');
      return;
    }
    
    if (selectedCounterSales.length === 0) {
      alert('Please select at least one counter sale order');
      return;
    }
    
    try {
      setAssigningDriver(true);
      
      const response = await driverLoadService.assignCounterSalesOnly(
        selectedDriverId,
        selectedCounterSales,
        scheduledDate
      );
      
      const driverName = drivers.find(d => d._id === selectedDriverId)?.name || 'Driver';
      
      alert(`✅ ${selectedCounterSales.length} counter sale(s) assigned to ${driverName}!\n\nDRAFT mode - Remember to finalize the load.`);
      
      setSelectedCounterSales([]);
      await fetchAvailableCounterSales();
    } catch (error) {
      console.error('Assign counter sales error:', error);
      alert(error.response?.data?.message || 'Failed to assign counter sales');
    } finally {
      setAssigningDriver(false);
    }
  };

  // Create load without picklist (manual products / counter sales only)
  const handleCreateLoadWithoutPicklist = async () => {
    if (!selectedDriverId) {
      alert('Please select a driver');
      return;
    }
    
    try {
      setAssigningDriver(true);
      
      // Create a new driver load without picklist
      const response = await driverLoadService.createDriverLoad({
        driverId: selectedDriverId,
        scheduledDate: scheduledDate,
        notes: 'Created without picklist - Manual/Counter sales only'
      });
      
      const driverName = drivers.find(d => d._id === selectedDriverId)?.name || 'Driver';
      
      // Set the current driver load
      setCurrentDriverLoad(response.driverLoad);
      
      // Fetch counter sales for assignment
      await fetchAvailableCounterSales();
      
      const schedDateDisplay = new Date(scheduledDate).toLocaleDateString('en-IN', { 
        timeZone: 'Asia/Kolkata',
        weekday: 'short', day: '2-digit', month: 'short', year: 'numeric' 
      });
      
      alert(`Load created for ${driverName}!\n\nScheduled for: ${schedDateDisplay}\n\nNow add manual products and/or counter sales.`);
      
      setShowCreateWithoutPicklist(false);
      setActiveStep('build');
    } catch (error) {
      console.error('Create load error:', error);
      alert(error.response?.data?.message || 'Failed to create load');
    } finally {
      setAssigningDriver(false);
    }
  };

  // Add manual product
  const handleAddManualProduct = async () => {
    if (!newProduct.partyName || !newProduct.productName || !newProduct.quantity) {
      alert('Please fill Party Name, Product Name, and Quantity');
      return;
    }
    
    try {
      setAddingProduct(true);
      
      // Add to backend
      await driverLoadService.addManualProducts(currentDriverLoad._id, [newProduct]);
      
      // Add to local state
      setManualProducts([...manualProducts, { ...newProduct, id: Date.now() }]);
      
      // Reset form
      setNewProduct({
        partyId: '',
        partyName: '',
        partyType: '',
        productName: '',
        productCode: '',
        quantity: 1,
        mrp: 0
      });
      setPartySearch('');
      setProductSearch('');
      
      // Refresh driver load
      try {
        const response = await driverLoadService.getDriverLoadById(currentDriverLoad._id);
        if (response?.load) {
          setCurrentDriverLoad(response.load);
        }
      } catch (refreshError) {
        console.error('Error refreshing load (non-critical):', refreshError);
      }
      
    } catch (error) {
      console.error('Error adding product:', error);
      alert(error.response?.data?.message || 'Failed to add product');
    } finally {
      setAddingProduct(false);
    }
  };

  // Remove manual product
  const handleRemoveManualProduct = async (index) => {
    try {
      // Remove from backend
      await driverLoadService.removeManualProduct(currentDriverLoad._id, index);
      
      // Refresh driver load
      try {
        const response = await driverLoadService.getDriverLoadById(currentDriverLoad._id);
        if (response?.load) {
          setCurrentDriverLoad(response.load);
        }
      } catch (refreshError) {
        console.error('Error refreshing load (non-critical):', refreshError);
      }
    } catch (error) {
      console.error('Error removing product:', error);
      alert('Failed to remove product');
    }
  };

  // Toggle counter sale selection
  const toggleCounterSale = (orderId) => {
    setSelectedCounterSales(prev => 
      prev.includes(orderId) 
        ? prev.filter(id => id !== orderId)
        : [...prev, orderId]
    );
  };

  // Assign selected counter sales
  const handleAssignCounterSales = async () => {
    if (selectedCounterSales.length === 0) {
      alert('Please select at least one order');
      return;
    }
    
    // Store current load ID before any changes
    const loadId = currentDriverLoad._id;
    
    try {
      setLoading(true);
      await driverLoadService.addCounterSaleOrders(loadId, selectedCounterSales);
      
      // Refresh the load - but don't set to null if it fails
      try {
        const response = await driverLoadService.getDriverLoadById(loadId);
        if (response?.load) {
          setCurrentDriverLoad(response.load);
        }
      } catch (refreshError) {
        console.error('Error refreshing load (non-critical):', refreshError);
        // Don't reset currentDriverLoad - keep the existing data
      }
      
      // Remove assigned orders from available list
      setAvailableCounterSales(prev => prev.filter(o => !selectedCounterSales.includes(o._id)));
      setSelectedCounterSales([]);
      
      alert(`${selectedCounterSales.length} order(s) assigned!`);
    } catch (error) {
      console.error('Error assigning counter sales:', error);
      alert(error.response?.data?.message || 'Failed to assign orders');
    } finally {
      setLoading(false);
    }
  };

  // Cancel Draft Load - ROLLBACK ALL CHANGES
  const handleCancelDraft = async () => {
    try {
      setCancellingDraft(true);
      
      await driverLoadService.cancelDriverLoad(currentDriverLoad._id);
      
      alert('✅ Draft Load Cancelled!\n\nAll changes rolled back. No data was committed to the database.');
      
      // Reset all state
      setCurrentDriverLoad(null);
      setManualProducts([]);
      setSelectedCounterSales([]);
      setActiveStep('picklist');
      clearSavedState();
      
      // Refresh lists
      await fetchApprovedPickLists();
      await fetchAvailableCounterSales();
      await fetchAssignedLoads();
      
      setShowCancelConfirm(false);
    } catch (error) {
      console.error('Cancel draft error:', error);
      alert(error.response?.data?.message || 'Failed to cancel draft');
    } finally {
      setCancellingDraft(false);
    }
  };

  // Finalize load
  const handleFinalizeLoad = async () => {
    try {
      await driverLoadService.finalizeDriverLoad(currentDriverLoad._id);
      alert('Driver Load finalized!\n\nThe driver can now see the complete load in their app.');
      
      // Clear saved state
      clearSavedState();
      
      // Reset everything for new load
      setActiveStep('picklist');
      setSelectedPickList(null);
      setSelectedDriverId('');
      setCurrentDriverLoad(null);
      setManualProducts([]);
      setSelectedCounterSales([]);
      
      // Refresh picklists
      fetchApprovedPickLists();
    } catch (error) {
      console.error('Error finalizing load:', error);
      alert(error.response?.data?.message || 'Failed to finalize load');
    }
  };

  // Start new load
  const handleStartNew = () => {
    // Clear saved state
    clearSavedState();
    
    setActiveStep('picklist');
    setSelectedPickList(null);
    setSelectedDriverId('');
    setCurrentDriverLoad(null);
    setManualProducts([]);
    setSelectedCounterSales([]);
    fetchApprovedPickLists();
  };

  const formatDate = (dateStr) => {
    if (!dateStr) return '-';
    return new Date(dateStr).toLocaleDateString('en-IN', {
      timeZone: 'Asia/Kolkata',
      day: '2-digit',
      month: 'short',
      year: 'numeric'
    });
  };

  const formatCurrency = (amount) => {
    return `₹${(amount || 0).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
  };

  // Calculate totals - USE PDF EXTRACTED VALUES FROM STORED TOTALS
  const loadTotals = useMemo(() => {
    if (!currentDriverLoad) return null;
    
    const picklistItems = currentDriverLoad.pickListItems || [];
    const manualItems = currentDriverLoad.manualProducts || [];
    const counterSales = currentDriverLoad.counterSaleOrders || [];
    
    // Use stored pickListTotals from backend (which uses PDF extracted values)
    const pickListTotals = currentDriverLoad.pickListTotals || {};
    
    return {
      picklistCount: pickListTotals.totalItems || picklistItems.length,
      picklistQty: pickListTotals.totalSellQty || picklistItems.reduce((sum, i) => sum + (i.sellQty || 0), 0),
      picklistValue: pickListTotals.totalMrpValue || picklistItems.reduce((sum, i) => sum + ((i.mrp || 0) * (i.sellQty || 0)), 0),
      manualCount: manualItems.length,
      manualQty: manualItems.reduce((sum, i) => sum + (i.quantity || 0), 0),
      manualValue: manualItems.reduce((sum, i) => sum + ((i.mrp || 0) * (i.quantity || 0)), 0),
      counterSaleCount: counterSales.length,
      counterSaleValue: counterSales.reduce((sum, o) => sum + (o.totalAmount || 0), 0),
      totalValue: 0
    };
  }, [currentDriverLoad]);

  // Filter picklists
  const filteredPickLists = useMemo(() => {
    if (!picklistSearch) return pickLists;
    const search = picklistSearch.toLowerCase();
    return pickLists.filter(p => 
      p.pickListNumber?.toLowerCase().includes(search) ||
      p.vehicleNumber?.toLowerCase().includes(search) ||
      p.salesMan?.toLowerCase().includes(search)
    );
  }, [pickLists, picklistSearch]);

  // Filter counter sales
  const filteredCounterSales = useMemo(() => {
    if (!counterSaleSearch) return availableCounterSales;
    const search = counterSaleSearch.toLowerCase();
    return availableCounterSales.filter(o => 
      o.orderNumber?.toLowerCase().includes(search) ||
      o.customerName?.toLowerCase().includes(search)
    );
  }, [availableCounterSales, counterSaleSearch]);

  // Helper function to get step status
  const getStepStatus = (stepKey) => {
    const steps = ['picklist', 'assign', 'build'];
    const currentIndex = steps.indexOf(activeStep);
    const stepIndex = steps.indexOf(stepKey);
    if (stepIndex < currentIndex) return 'completed';
    if (stepIndex === currentIndex) return 'active';
    return 'pending';
  };

  return (
    <div className="space-y-4">
      {/* Header - Clean ERP Style */}
      <div className="bg-white border-b border-slate-200 p-4 flex justify-between items-center">
        <div>
          <h1 className="text-lg font-bold text-slate-800"><span className="text-indigo-600 mr-1.5">■</span>Driver Load Builder</h1>
          <p className="text-[11px] text-slate-500 mt-0.5">Build complete driver loads: Picklist + Manual Products + Counter Sales</p>
        </div>
        {activeStep !== 'picklist' && (
          <button
            onClick={handleStartNew}
            className="px-3 py-1.5 bg-indigo-600 text-white text-[11px] font-bold border border-indigo-600 rounded-lg shadow-sm hover:bg-indigo-700 transition-colors"
          >
            ← Start New Load
          </button>
        )}
      </div>

      {/* Show loading while restoring state */}
      {isRestoring ? (
        <Card className="text-center py-12">
          <Loading />
          <p className="mt-4 text-slate-500">Checking for saved progress...</p>
        </Card>
      ) : (
        <>
      {/* Progress Steps - Clean Horizontal Stepper */}
      <div className="bg-white border border-slate-200 rounded-lg shadow-sm p-3">
        <div className="flex items-center justify-between max-w-2xl mx-auto">
          {[
            { key: 'picklist', num: '1', label: 'Select Source' },
            { key: 'assign', num: '2', label: 'Assign Driver' },
            { key: 'build', num: '3', label: 'Build Load' },
          ].map((step, idx) => {
            const status = getStepStatus(step.key);
            return (
              <div key={step.key} className="flex items-center flex-1">
                <div className="flex flex-col items-center">
                  <div className={`w-8 h-8 flex items-center justify-center text-[11px] font-bold transition-all rounded-lg ${
                    status === 'active' 
                      ? 'bg-indigo-600 text-white' 
                      : status === 'completed'
                        ? 'bg-indigo-100 text-indigo-700 border border-indigo-200 rounded-lg'
                        : 'bg-slate-100 text-slate-400 border border-slate-300'
                  }`}>
                    {status === 'completed' ? '✓' : step.num}
                  </div>
                  <span className={`text-[10px] mt-1 font-bold ${
                    status === 'active' ? 'text-slate-800' : 
                    status === 'completed' ? 'text-slate-600' : 'text-slate-400'
                  }`}>
                    {step.label}
                  </span>
                </div>
                {idx < 2 && (
                  <div className={`flex-1 h-0.5 mx-3 ${
                    status === 'completed' ? 'bg-indigo-600' : 'bg-slate-200'
                  }`} />
                )}
              </div>
            );
          })}
        </div>
      </div>

      {/* Step 1: Select Source */}
      {activeStep === 'picklist' && (
        <div className="grid grid-cols-1 gap-6">
          {/* Option 1 - Upload or Select Picklist */}
          <Card>
            <div className="p-1">
              <h2 className="text-lg font-semibold text-slate-800 mb-4">Option 1: Use Picklist</h2>
              
              {/* Upload Section */}
              {uploading ? (
                /* ── Extraction Progress UI ── */
                (() => {
                  const phases = [
                    { key: 'uploading',  pct: 25,  label: 'Sending PDF to server',   icon: '📤' },
                    { key: 'extracting', pct: 62,  label: 'Extracting items from PDF', icon: '🔍' },
                    { key: 'approving',  pct: 88,  label: 'Auto-approving picklist',  icon: '✅' },
                    { key: 'done',       pct: 100, label: 'Extraction complete!',      icon: '🎉' },
                  ];
                  const currentIdx = phases.findIndex(p => p.key === extractionPhase);
                  const pct = phases[currentIdx]?.pct ?? 0;
                  return (
                    <div className="border-2 border-indigo-200 bg-indigo-50/60 rounded-lg p-6">
                      {/* File name */}
                      <p className="text-[11px] font-semibold text-indigo-700 text-center mb-4 truncate">
                        📄 {selectedFile?.name}
                      </p>

                      {/* Progress bar */}
                      <div className="w-full bg-slate-200 rounded-full h-3 mb-5 overflow-hidden">
                        <div
                          className="h-3 rounded-full transition-all duration-700 ease-in-out"
                          style={{
                            width: `${pct}%`,
                            background: pct === 100
                              ? 'linear-gradient(90deg, #10b981, #059669)'
                              : 'linear-gradient(90deg, #6366f1, #4f46e5, #818cf8)',
                          }}
                        />
                      </div>

                      {/* Step checklist */}
                      <div className="space-y-2.5">
                        {phases.map((ph, i) => {
                          const done = i < currentIdx;
                          const active = i === currentIdx;
                          return (
                            <div key={ph.key} className={`flex items-center gap-3 px-3 py-2 rounded-lg transition-all duration-300 ${
                              active  ? 'bg-white border border-indigo-300 shadow-sm' :
                              done    ? 'opacity-60' : 'opacity-30'
                            }`}>
                              <span className="text-base w-6 text-center">
                                {done ? '✓' : active ? (
                                  <span className="inline-block animate-spin">⟳</span>
                                ) : ph.icon}
                              </span>
                              <span className={`text-xs font-semibold ${
                                active ? 'text-indigo-700' : done ? 'text-emerald-700' : 'text-slate-400'
                              }`}>
                                {ph.label}
                              </span>
                              {active && (
                                <span className="ml-auto text-[10px] text-indigo-500 font-bold animate-pulse">
                                  {pct}%
                                </span>
                              )}
                              {done && (
                                <span className="ml-auto text-[10px] text-emerald-600 font-bold">done</span>
                              )}
                            </div>
                          );
                        })}
                      </div>

                      {extractionPhase === 'done' && (
                        <p className="text-center text-xs font-bold text-emerald-700 mt-4 animate-pulse">
                          🚀 Redirecting to driver assignment...
                        </p>
                      )}
                    </div>
                  );
                })()
              ) : (
                <div className="border-2 border-dashed border-slate-200 rounded-lg p-6 text-center hover:border-indigo-300 transition-colors">
                  <div className="text-4xl mb-3 text-slate-400">PDF</div>
                  <p className="text-sm text-slate-600 mb-3">Upload Picklist PDF</p>
                  <input
                    type="file"
                    accept=".pdf"
                    onChange={handleFileSelect}
                    className="hidden"
                    id="picklist-upload"
                  />
                  <label
                    htmlFor="picklist-upload"
                    className="inline-block px-4 py-2 bg-indigo-600 text-white text-sm font-medium cursor-pointer rounded-lg shadow-sm hover:bg-indigo-700 transition-colors"
                  >
                    Choose File
                  </label>
                  {selectedFile && (
                    <div className="mt-3 flex items-center justify-center gap-2">
                      <span className="text-sm text-slate-600">{selectedFile.name}</span>
                      <button
                        onClick={handleUploadAndExtract}
                        className="px-3 py-1.5 bg-indigo-600 text-white text-sm font-medium rounded-lg shadow-sm hover:bg-indigo-700"
                      >
                        Extract & Continue →
                      </button>
                    </div>
                  )}
                </div>
              )}

              {/* Divider */}
              <div className="flex items-center gap-4 my-6">
                <div className="flex-1 h-px bg-slate-200"></div>
                <span className="text-[11px] text-slate-400 font-semibold uppercase tracking-wider">OR SELECT EXISTING</span>
                <div className="flex-1 h-px bg-slate-200"></div>
              </div>

              {/* Existing Picklists */}
              <div>
                <div className="flex items-center justify-between mb-3">
                  <span className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider">Approved Picklists</span>
                  <div className="flex gap-2">
                    <button
                      onClick={() => { fetchApprovedPickLists(); fetchDrivers(); }}
                      className="px-2 py-1 text-xs bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors"
                    >
                      ↻ Refresh
                    </button>
                    <input
                      type="text"
                      placeholder="Search..."
                      value={picklistSearch}
                      onChange={(e) => setPicklistSearch(e.target.value)}
                      className="px-3 py-1 text-xs border border-slate-200 rounded-lg w-32 focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
                    />
                  </div>
                </div>
                
                {loading ? (
                  <Loading />
                ) : filteredPickLists.length === 0 ? (
                  <div className="text-center py-8 border border-slate-200 rounded-lg">
                    <div className="text-3xl mb-2 opacity-50">📭</div>
                    <p className="text-sm text-slate-500">No approved picklists available</p>
                  </div>
                ) : (
                  <div className="space-y-2 max-h-64 overflow-y-auto">
                    {filteredPickLists.map(pickList => (
                      <div
                        key={pickList._id}
                        className="flex items-center justify-between p-3 border border-slate-200 rounded-lg hover:border-indigo-300 hover:bg-indigo-50/40 cursor-pointer transition-all group"
                      >
                        <div className="flex-1" onClick={() => handleSelectPickList(pickList)}>
                          <div className="font-medium text-sm text-slate-800">{pickList.pickListNumber}</div>
                          <div className="text-xs text-slate-500">{pickList.vehicleNumber} • {formatDate(pickList.loadOutDate)}</div>
                        </div>
                        <div className="flex items-center gap-2">
                          <div className="text-right" onClick={() => handleSelectPickList(pickList)}>
                            <div className="text-sm font-semibold text-slate-800">{pickList.items?.length || 0} items</div>
                            <div className="text-xs text-slate-800 font-bold">{formatCurrency(pickList.expectedCollection || 0)}</div>
                          </div>
                          <button
                            onClick={(e) => { e.stopPropagation(); handleDeletePickList(pickList); }}
                            className="opacity-0 group-hover:opacity-100 ml-1 p-1.5 text-red-400 hover:text-red-600 hover:bg-red-50 rounded-lg transition-all"
                            title="Delete picklist"
                          >
                            <svg xmlns="http://www.w3.org/2000/svg" className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                              <path strokeLinecap="round" strokeLinejoin="round" d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
                            </svg>
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </Card>

          {/* Option 2 - Counter Sales Only */}
          <Card>
            <div className="p-1">
              <h2 className="text-lg font-semibold text-slate-800 mb-4">Option 2: Counter Sales Only</h2>
              <p className="text-sm text-slate-500 mb-6">
                Assign counter sale orders directly to a driver without picklist.
                Quick assignment for counter sales deliveries.
              </p>

              <div className="space-y-4">
                {/* Driver Selection */}
                <div>
                  <label className="block text-[11px] font-semibold text-slate-500 uppercase tracking-wider mb-1.5">
                    Select Driver *
                    {drivers.length === 0 && (
                      <button 
                        onClick={fetchDrivers}
                        className="ml-2 text-indigo-600 hover:text-indigo-800 text-xs underline"
                      >
                        (Refresh)
                      </button>
                    )}
                  </label>
                  <div className="flex gap-2">
                    <select
                      value={selectedDriverId}
                      onChange={(e) => setSelectedDriverId(e.target.value)}
                      className="flex-1 px-3 py-2.5 border border-slate-200 rounded-lg text-sm focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 bg-white"
                    >
                      <option value="">{drivers.length === 0 ? '-- Loading... --' : '-- Choose Driver --'}</option>
                      {drivers.map(driver => (
                        <option key={driver._id} value={driver._id}>
                          {driver.name} ({driver.phone})
                        </option>
                      ))}
                    </select>
                    <button
                      onClick={fetchDrivers}
                      className="px-3 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 text-sm rounded-lg transition-colors"
                      title="Refresh drivers"
                    >
                      🔄
                    </button>
                  </div>
                </div>

                {/* Scheduled Date */}
                <div>
                  <label className="block text-[11px] font-semibold text-slate-500 uppercase tracking-wider mb-1.5">
                    Scheduled Delivery Date *
                  </label>
                  <input
                    type="date"
                    value={scheduledDate}
                    onChange={(e) => setScheduledDate(e.target.value)}
                    min={getISTDateInputValue()}
                    className="w-full px-3 py-2.5 border border-slate-200 rounded-lg text-sm focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
                  />
                </div>

                {/* Counter Sales Selection */}
                <div>
                  <label className="block text-[11px] font-semibold text-slate-500 uppercase tracking-wider mb-2">Select Counter Sales *</label>
                  {loadingCounterSales ? (
                    <div className="text-center py-4 text-slate-400 text-sm">Loading...</div>
                  ) : availableCounterSales.length === 0 ? (
                    <div className="text-center py-4 text-slate-400 text-sm">No available counter sales</div>
                  ) : (
                    <div className="max-h-[200px] overflow-y-auto border border-slate-200 rounded-lg">
                      {availableCounterSales.map(order => (
                        <label
                          key={order._id}
                          className="flex items-center p-2 hover:bg-indigo-50/40 cursor-pointer border-b border-slate-100 last:border-b-0"
                        >
                          <input
                            type="checkbox"
                            checked={selectedCounterSales.includes(order._id)}
                            onChange={(e) => {
                              if (e.target.checked) {
                                setSelectedCounterSales([...selectedCounterSales, order._id]);
                              } else {
                                setSelectedCounterSales(selectedCounterSales.filter(id => id !== order._id));
                              }
                            }}
                            className="w-4 h-4 text-indigo-600"
                          />
                          <div className="ml-2 flex-1 text-xs">
                            <div className="font-medium text-slate-800">{order.orderNumber}</div>
                            <div className="text-slate-500">
                              {order.customerName} • {order.items?.length || 0} items • ₹{order.totalAmount}
                            </div>
                          </div>
                        </label>
                      ))}
                    </div>
                  )}
                </div>

                {/* Assign Button */}
                <button
                  onClick={handleAssignCounterSalesOnly}
                  disabled={!selectedDriverId || selectedCounterSales.length === 0 || assigningDriver}
                  className="w-full mt-4 px-4 py-3 bg-indigo-600 text-white font-medium rounded-lg shadow-sm hover:bg-indigo-700 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
                >
                  {assigningDriver ? 'Assigning...' : `Assign ${selectedCounterSales.length} Counter Sale(s) →`}
                </button>
              </div>
            </div>
          </Card>
        </div>
      )}

      {/* Step 2: Assign Driver - Keep but update styling later */}
      {activeStep === 'assign' && selectedPickList && (
        <Card>
          <div className="p-1">
            <h2 className="text-lg font-semibold text-slate-800 mb-4">Assign Driver to Picklist</h2>
            
            {/* Selected Picklist Summary */}
            <div className="bg-slate-50 p-4 mb-6 rounded-lg">
              <div className="grid grid-cols-2 md:grid-cols-5 gap-4 text-sm">
                <div>
                  <span className="text-slate-500 text-xs">Picklist</span>
                  <p className="font-semibold text-slate-800">{selectedPickList.pickListNumber}</p>
                </div>
                <div>
                  <span className="text-slate-500 text-xs">Vehicle</span>
                  <p className="font-medium">{selectedPickList.vehicleNumber}</p>
                </div>
                <div>
                  <span className="text-slate-500 text-xs">Total Items</span>
                  <p className="font-medium">{selectedPickList.totalItems || selectedPickList.items?.length || 0}</p>
                </div>
                <div>
                  <span className="text-slate-500 text-xs">Expected (PDF)</span>
                  <p className="font-semibold text-slate-800">{formatCurrency(selectedPickList.expectedCollection || 0)}</p>
                </div>
                <div>
                  <span className="text-slate-500 text-xs">Collected (PDF)</span>
                  <p className="font-semibold text-slate-800">{formatCurrency(selectedPickList.totalCollected || 0)}</p>
                </div>
              </div>
              {/* Additional PDF Summary Info */}
              {selectedPickList.totalSellQty > 0 && (
                <div className="grid grid-cols-3 gap-4 mt-3 pt-3 border-t border-slate-200 text-xs">
                  <div>
                    <span className="text-slate-500">LO Qty</span>
                    <span className="ml-2 font-medium">{selectedPickList.totalLoQty || 0}</span>
                  </div>
                  <div>
                    <span className="text-slate-500">Sell Qty</span>
                    <span className="ml-2 font-medium text-slate-800">{selectedPickList.totalSellQty || 0}</span>
                  </div>
                  <div>
                    <span className="text-slate-500">Load In Qty</span>
                    <span className="ml-2 font-medium">{selectedPickList.totalLoadInQty || 0}</span>
                  </div>
                </div>
              )}
            </div>

            {/* Driver Selection */}
            <div className="max-w-md">
              <label className="block text-[11px] font-semibold text-slate-500 uppercase tracking-wider mb-1.5">
                Select Driver * 
                {drivers.length === 0 && (
                  <button 
                    onClick={fetchDrivers}
                    className="ml-2 text-indigo-600 hover:text-indigo-800 text-xs underline"
                  >
                    (Refresh drivers)
                  </button>
                )}
              </label>
              <div className="flex gap-2">
                <select
                  value={selectedDriverId}
                  onChange={(e) => setSelectedDriverId(e.target.value)}
                  className="flex-1 px-3 py-2.5 border border-slate-200 rounded-lg text-sm focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 bg-white"
                >
                  <option value="">{drivers.length === 0 ? '-- Loading drivers... --' : '-- Choose Driver --'}</option>
                  {drivers.map(driver => (
                    <option 
                      key={driver._id} 
                      value={driver._id}
                    >
                      {driver.name} ({driver.phone}) {driver.todayLoadsCount > 0 ? `(${driver.todayLoadsCount} load${driver.todayLoadsCount > 1 ? 's' : ''} today)` : ''}
                    </option>
                  ))}
                </select>
                <button
                  onClick={fetchDrivers}
                  className="px-3 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 text-sm rounded-lg transition-colors"
                  title="Refresh drivers list"
                >
                  🔄
                </button>
              </div>
              {selectedDriverId && drivers.find(d => d._id === selectedDriverId)?.todayLoadsCount > 0 && (
                <p className="mt-1 text-xs text-slate-600">
                  ⚠️ This driver already has {drivers.find(d => d._id === selectedDriverId)?.todayLoadsCount} active load(s) today
                </p>
              )}
            </div>

            {/* Action Buttons */}
            <div className="flex gap-3 mt-6">
              <button
                onClick={() => {
                  setActiveStep('picklist');
                  setSelectedPickList(null);
                }}
                className="px-4 py-2 border border-slate-200 rounded-lg text-slate-800 text-sm font-medium hover:bg-slate-50 transition-colors"
              >
                ← Back
              </button>
              <button
                onClick={handleAssignDriver}
                disabled={!selectedDriverId || assigningDriver}
                className="px-6 py-2 bg-indigo-600 text-white text-sm font-medium rounded-lg shadow-sm hover:bg-indigo-700 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
              >
                {assigningDriver ? 'Assigning...' : 'Assign & Continue →'}
              </button>
            </div>
          </div>
        </Card>
      )}

      {/* Rest of Step 2 content removed - consolidated above */}

      {/* Step 3: Build Load */}
      {activeStep === 'build' && currentDriverLoad && (
        <div className="space-y-6">
          {/* Load Summary Header */}
          <div className="bg-white border border-slate-200 rounded-lg shadow-sm p-4">
            <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
              <div>
                <div className="flex items-center gap-3">
                  <h2 className="text-lg font-bold text-slate-800">
                    Load: {currentDriverLoad.loadNumber}
                  </h2>
                  {currentDriverLoad.isDraft ? (
                    <span className="px-2 py-1 bg-amber-100 text-amber-800 text-xs font-semibold flex items-center gap-1 rounded-lg">
                      <span className="w-2 h-2 bg-amber-600 rounded-full animate-pulse"></span>
                      DRAFT MODE
                    </span>
                  ) : (
                    <span className="px-2 py-1 bg-indigo-600 text-white text-xs font-semibold rounded-lg">
                      Building
                    </span>
                  )}
                </div>
                <div className="text-sm text-slate-500 mt-1">
                  Driver: <span className="font-medium text-slate-800">{currentDriverLoad.driverName}</span>
                  {currentDriverLoad.pickListNumber && (
                    <> • Picklist: <span className="font-medium text-slate-800">{currentDriverLoad.pickListNumber}</span></>
                  )}
                </div>
                {currentDriverLoad.isDraft && (
                  <div className="mt-2 text-xs text-slate-600 bg-slate-100 px-3 py-1.5 rounded-lg inline-flex items-center gap-2">
                    <svg className="w-4 h-4" fill="currentColor" viewBox="0 0 20 20">
                      <path fillRule="evenodd" d="M8.257 3.099c.765-1.36 2.722-1.36 3.486 0l5.58 9.92c.75 1.334-.213 2.98-1.742 2.98H4.42c-1.53 0-2.493-1.646-1.743-2.98l5.58-9.92zM11 13a1 1 0 11-2 0 1 1 0 012 0zm-1-8a1 1 0 00-1 1v3a1 1 0 002 0V6a1 1 0 00-1-1z" clipRule="evenodd"/>
                    </svg>
                    No database changes yet. Finalize to commit or Cancel to rollback.
                  </div>
                )}
              </div>
              <div className="flex gap-3">
                {currentDriverLoad.isDraft && (
                  <button
                    onClick={() => setShowCancelConfirm(true)}
                    className="px-5 py-2.5 bg-white hover:bg-slate-50 text-slate-800 font-medium border border-slate-200 rounded-lg hover:border-slate-400 transition-colors"
                  >
                    ✕ Cancel Draft
                  </button>
                )}
                <button
                  onClick={handleFinalizeLoad}
                  className="px-6 py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white font-medium rounded-lg transition-colors shadow-lg shadow-emerald-200"
                >
                  ✓ Finalize Load
                </button>
              </div>
            </div>
          </div>

          {/* Picklist Details Panel - same style as Step 2 */}
          {currentDriverLoad.pickListNumber && (
            <div className="bg-slate-50 p-4 rounded-lg border border-slate-200">
              <div className="flex items-center gap-2 mb-3">
                <span className="text-xs font-semibold text-slate-500 uppercase tracking-wider">📋 Picklist Details</span>
                <span className="px-2 py-0.5 bg-indigo-100 text-indigo-700 text-xs font-semibold rounded">{currentDriverLoad.pickListNumber}</span>
              </div>
              <div className="grid grid-cols-2 md:grid-cols-5 gap-4 text-sm">
                <div>
                  <span className="text-slate-500 text-xs">Picklist</span>
                  <p className="font-semibold text-slate-800">{currentDriverLoad.pickListNumber}</p>
                </div>
                <div>
                  <span className="text-slate-500 text-xs">Vehicle</span>
                  <p className="font-medium">{currentDriverLoad.vehicleNumber || '-'}</p>
                </div>
                <div>
                  <span className="text-slate-500 text-xs">Total Items</span>
                  <p className="font-medium">{currentDriverLoad.pickListItems?.length || 0}</p>
                </div>
                <div>
                  <span className="text-slate-500 text-xs">Expected (PDF)</span>
                  <p className="font-semibold text-slate-800">
                    {formatCurrency(currentDriverLoad.pickListTotals?.totalMrpValue || 0)}
                  </p>
                </div>
                <div>
                  <span className="text-slate-500 text-xs">Collected (PDF)</span>
                  <p className="font-semibold text-slate-800">
                    {formatCurrency(currentDriverLoad.pickListTotals?.totalCollected || 0)}
                  </p>
                </div>
              </div>
              {(currentDriverLoad.pickListItems || []).length > 0 && (
                <div className="grid grid-cols-3 gap-4 mt-3 pt-3 border-t border-slate-200 text-xs">
                  <div>
                    <span className="text-slate-500">LO Qty</span>
                    <span className="ml-2 font-medium">
                      {(currentDriverLoad.pickListItems || []).reduce((s, i) => s + (i.loQty || 0), 0)}
                    </span>
                  </div>
                  <div>
                    <span className="text-slate-500">Sell Qty</span>
                    <span className="ml-2 font-medium text-slate-800">
                      {(currentDriverLoad.pickListItems || []).reduce((s, i) => s + (i.sellQty || 0), 0)}
                    </span>
                  </div>
                  <div>
                    <span className="text-slate-500">Load In Qty</span>
                    <span className="ml-2 font-medium">
                      {(currentDriverLoad.pickListItems || []).reduce((s, i) => s + (i.loadInQty || 0), 0)}
                    </span>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Summary Stats */}
          {loadTotals && (
            <div className="grid grid-cols-3 gap-4">
              <div className="bg-white rounded-lg border border-slate-200 p-4 text-center">
                <div className="text-2xl font-bold text-slate-800">{loadTotals.picklistCount}</div>
                <div className="text-xs text-slate-500 font-medium">PICKLIST ITEMS</div>
                <div className="text-xs text-slate-400 mt-1">{loadTotals.picklistQty} units</div>
              </div>
              <div className="bg-white rounded-lg border border-purple-200 p-4 text-center">
                <div className="text-2xl font-bold text-purple-600">{loadTotals.counterSaleCount}</div>
                <div className="text-xs text-purple-600 font-medium">COUNTER SALES</div>
                <div className="text-xs text-purple-500 mt-1">{formatCurrency(loadTotals.counterSaleValue)}</div>
              </div>
              <div className="bg-emerald-50 rounded-lg border border-emerald-200 p-4 text-center">
                <div className="text-2xl font-bold text-emerald-700">
                  {formatCurrency(loadTotals.picklistValue)}
                </div>
                <div className="text-xs text-emerald-600 font-medium">EXPECTED COLLECTION</div>
              </div>
            </div>
          )}

          {/* Counter Sales Section */}
          <div className="grid md:grid-cols-1 gap-6">
            {/* Counter Sales */}
            <Card>
              <div className="p-1">
                <h3 className="text-base font-semibold text-slate-800 mb-4">Assign Counter Sales</h3>
              
              {/* Search */}
              <div className="mb-4">
                <Input
                  type="text"
                  placeholder="Search orders..."
                  value={counterSaleSearch}
                  onChange={(e) => setCounterSaleSearch(e.target.value)}
                  className="w-full"
                />
              </div>

              {/* Available Counter Sales */}
              {loadingCounterSales ? (
                <Loading />
              ) : filteredCounterSales.length === 0 ? (
                <div className="text-center py-6 text-slate-400">
                  <div className="text-3xl mb-2">📭</div>
                  <p className="text-sm">No available counter sales</p>
                </div>
              ) : (
                <>
                  <div className="max-h-48 overflow-y-auto space-y-2 mb-4">
                    {filteredCounterSales.map(order => (
                      <div
                        key={order._id}
                        onClick={() => toggleCounterSale(order._id)}
                        className={`flex items-center justify-between p-3 border rounded-lg cursor-pointer transition-colors ${
                          selectedCounterSales.includes(order._id)
                            ? 'bg-purple-50 border-purple-300'
                            : 'bg-white hover:bg-slate-50'
                        }`}
                      >
                        <div className="flex items-center gap-3">
                          <input
                            type="checkbox"
                            checked={selectedCounterSales.includes(order._id)}
                            onChange={() => toggleCounterSale(order._id)}
                            className="rounded"
                          />
                          <div>
                            <div className="font-medium text-sm">{order.orderNumber}</div>
                            <div className="text-xs text-slate-500">{order.customerName}</div>
                          </div>
                        </div>
                        <div className="text-right">
                          <div className="font-medium text-sm">{formatCurrency(order.totalAmount)}</div>
                          <div className="text-xs text-slate-400">{order.items?.length || 0} items</div>
                        </div>
                      </div>
                    ))}
                  </div>
                  
                  {selectedCounterSales.length > 0 && (
                    <Button
                      onClick={handleAssignCounterSales}
                      disabled={loading}
                      className="w-full bg-purple-500 hover:bg-purple-600 text-white"
                    >
                      {loading ? 'Assigning...' : `Assign ${selectedCounterSales.length} Order(s)`}
                    </Button>
                  )}
                </>
              )}

              {/* Assigned Counter Sales */}
              {(currentDriverLoad.counterSaleOrders || []).length > 0 && (
                <div className="mt-4 pt-4 border-t">
                  <h4 className="text-sm font-medium text-slate-600 mb-2">
                    Assigned Orders ({currentDriverLoad.counterSaleOrders.length})
                  </h4>
                  <div className="space-y-2 max-h-32 overflow-y-auto">
                    {currentDriverLoad.counterSaleOrders.map((order, idx) => (
                      <div key={idx} className="flex items-center justify-between p-2 bg-green-50 rounded text-sm">
                        <span>{order.orderNumber} - {order.customerName}</span>
                        <span className="font-medium">{formatCurrency(order.totalAmount)}</span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
              </div>
            </Card>
          </div>

          {/* Picklist Items - Full expanded table, same style as Step 2 */}
          <Card>
            <div className="p-1">
              <div className="flex items-center justify-between mb-4">
                <h3 className="text-base font-semibold text-slate-800">
                  Picklist Items
                  <span className="ml-2 px-2 py-0.5 bg-slate-100 text-slate-600 text-xs font-medium rounded-full">
                    {currentDriverLoad.pickListItems?.length || 0}
                  </span>
                </h3>
                {currentDriverLoad.pickListItems?.length > 0 && (
                  <span className="text-xs text-slate-500">
                    Total Sell: <span className="font-semibold text-slate-700">{(currentDriverLoad.pickListItems || []).reduce((s, i) => s + (i.sellQty || 0), 0)} units</span>
                  </span>
                )}
              </div>
              <div className="max-h-72 overflow-y-auto rounded-lg border border-slate-200">
                <table className="w-full text-sm">
                  <thead className="bg-gradient-to-r from-slate-50 to-slate-100 border-b-2 border-slate-200 sticky top-0">
                    <tr>
                      <th className="text-left py-2 px-3 text-[11px] font-semibold text-slate-500 uppercase tracking-wider">#</th>
                      <th className="text-left py-2 px-3 text-[11px] font-semibold text-slate-500 uppercase tracking-wider">Code</th>
                      <th className="text-left py-2 px-3 text-[11px] font-semibold text-slate-500 uppercase tracking-wider">Item Name</th>
                      <th className="text-right py-2 px-3 text-[11px] font-semibold text-slate-500 uppercase tracking-wider">LO Qty</th>
                      <th className="text-right py-2 px-3 text-[11px] font-semibold text-slate-500 uppercase tracking-wider">Sell Qty</th>
                      <th className="text-right py-2 px-3 text-[11px] font-semibold text-slate-500 uppercase tracking-wider">Load In</th>
                      <th className="text-right py-2 px-3 text-[11px] font-semibold text-slate-500 uppercase tracking-wider">MRP</th>
                    </tr>
                  </thead>
                  <tbody>
                    {(currentDriverLoad.pickListItems || []).map((item, idx) => (
                      <tr
                        key={idx}
                        className={`border-b border-slate-100 hover:bg-indigo-50/40 ${idx % 2 === 0 ? 'bg-white' : 'bg-slate-50/50'}`}
                      >
                        <td className="py-2 px-3 text-slate-400 text-xs">{idx + 1}</td>
                        <td className="py-2 px-3 text-xs font-mono text-slate-500">{item.itemCode || '-'}</td>
                        <td className="py-2 px-3 font-medium text-slate-800">{item.itemName}</td>
                        <td className="py-2 px-3 text-right text-slate-600">{item.loQty || 0}</td>
                        <td className="py-2 px-3 text-right font-semibold text-slate-800">{item.sellQty || 0}</td>
                        <td className="py-2 px-3 text-right text-slate-600">{item.loadInQty || 0}</td>
                        <td className="py-2 px-3 text-right text-emerald-700 font-medium">{formatCurrency(item.mrp)}</td>
                      </tr>
                    ))}
                    {!(currentDriverLoad.pickListItems?.length) && (
                      <tr>
                        <td colSpan={7} className="py-8 text-center text-slate-400 text-sm">No picklist items</td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </Card>
        </div>
      )}
      </>
      )}

      {/* ═══════════════════════════════════════════════════════════════════════════ */}
      {/* ASSIGNED LOADS SECTION - Shows all driver loads below the builder */}
      {/* ═══════════════════════════════════════════════════════════════════════════ */}
      {/* ═══════════════════════════════════════════════════════════════════════════ */}
      {/* ASSIGNED LOADS SECTION */}
      {/* ═══════════════════════════════════════════════════════════════════════════ */}
      <div className="mt-10 pt-6 border-t border-slate-200">
        <div className="flex justify-between items-center mb-6">
          <div>
            <h2 className="text-xl font-bold text-slate-800"><span className="text-indigo-600 mr-1.5">■</span>Assigned Loads</h2>
            <p className="text-sm text-slate-500 mt-1">View and manage all driver loads</p>
          </div>
          <button 
            onClick={() => fetchAssignedLoads(assignedLoadsPage)}
            className="px-3 py-2 text-sm bg-indigo-600 hover:bg-indigo-700 text-white rounded-lg shadow-sm transition-colors"
          >
            Refresh
          </button>
        </div>

        {/* Filter Tabs & Search */}
        <div className="mb-6">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 items-end">
            {/* Filter Buttons */}
            <div className="flex gap-2 flex-wrap">
              {[
                { key: 'today', label: 'Today' },
                // { key: 'scheduled', label: 'Scheduled' },
                // { key: 'Assigned', label: 'Active' },
                // { key: 'Completed', label: 'Completed' },
                { key: 'all', label: 'All' }
              ].map(tab => (
                <button
                  key={tab.key}
                  onClick={() => setAssignedLoadsFilter(tab.key)}
                  className={`px-3 py-2 text-sm font-medium rounded-lg transition-colors ${
                    assignedLoadsFilter === tab.key
                      ? 'bg-indigo-600 text-white'
                      : 'bg-slate-100 text-slate-600 hover:bg-slate-50'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>
            
            {/* Search */}
            <div className="flex justify-end">
              <input
                type="text"
                placeholder="Search driver or load..."
                value={assignedLoadsSearch}
                onChange={(e) => setAssignedLoadsSearch(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    setAssignedLoadsPage(1);
                    fetchAssignedLoads(1);
                  }
                }}
                className="w-full md:w-64 px-3 py-2 border border-slate-200 rounded-lg text-sm focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
              />
            </div>
          </div>
        </div>

        {/* Loads Table */}
        <Card>
          {loadingAssignedLoads ? (
            <Loading />
          ) : assignedLoads.length === 0 ? (
            <div className="text-center py-12 text-slate-400">
              <div className="text-4xl mb-3 opacity-50 text-slate-400">-</div>
              <p className="text-sm">No loads found for selected filter</p>
            </div>
          ) : (
            <>
              <div className="overflow-x-auto">
                <table className="min-w-full divide-y divide-slate-200">
                <thead className="bg-gradient-to-r from-slate-50 to-slate-100 border-b-2 border-slate-200">
                  <tr>
                    <th className="px-4 py-3 text-left text-[11px] font-semibold text-slate-500 uppercase tracking-wider">Load #</th>
                    <th className="px-4 py-3 text-left text-[11px] font-semibold text-slate-500 uppercase tracking-wider">Driver</th>
                    <th className="px-4 py-3 text-left text-[11px] font-semibold text-slate-500 uppercase tracking-wider">Scheduled</th>
                    <th className="px-4 py-3 text-center text-[11px] font-semibold text-slate-500 uppercase tracking-wider">Items</th>
                    <th className="px-4 py-3 text-right text-[11px] font-semibold text-slate-500 uppercase tracking-wider">Value</th>
                    <th className="px-4 py-3 text-center text-[11px] font-semibold text-slate-500 uppercase tracking-wider">Status</th>
                    <th className="px-4 py-3 text-center text-[11px] font-semibold text-slate-500 uppercase tracking-wider">Actions</th>
                  </tr>
                </thead>
                <tbody className="bg-white divide-y divide-slate-200">
                  {assignedLoads.map((load) => (
                    <tr key={load._id} className="hover:bg-indigo-50/40">
                      <td className="px-4 py-4 whitespace-nowrap">
                        <span className="font-medium text-slate-800">{load.loadoutNumber || load.loadNumber || 'N/A'}</span>
                      </td>
                      <td className="px-4 py-4 whitespace-nowrap">
                        <div className="text-sm font-medium text-slate-800">
                          {load.driverId?.name || load.driverName || '-'}
                        </div>
                        {load.driverId?.phone && (
                          <div className="text-xs text-slate-500">{load.driverId.phone}</div>
                        )}
                      </td>
                      <td className="px-4 py-4 whitespace-nowrap text-sm text-slate-800">
                        {formatDate(load.scheduledDate || load.loadDate)}
                        {load.scheduledDate && getISTDateInputValue(new Date(load.scheduledDate)) !== getISTDateInputValue() && (
                          <span className="ml-2 px-1.5 py-0.5 bg-amber-100 text-amber-700 text-xs rounded">Future</span>
                        )}
                      </td>
                      <td className="px-4 py-4 whitespace-nowrap text-center">
                        <div className="flex items-center justify-center gap-1">
                          <span className="px-2 py-1 bg-slate-100 text-slate-700 rounded text-xs">
                            {load.pickListItems?.length || 0}
                          </span>
                          <span className="px-2 py-1 bg-amber-100 text-amber-700 rounded text-xs">
                            {load.manualProducts?.length || 0}
                          </span>
                          <span className="px-2 py-1 bg-purple-100 text-purple-700 rounded text-xs">
                            {load.counterSaleOrders?.length || 0}
                          </span>
                        </div>
                      </td>
                      <td className="px-4 py-4 whitespace-nowrap text-right">
                        <span className="font-medium text-slate-800">{formatCurrency(load.totalValue || 0)}</span>
                      </td>
                      <td className="px-4 py-4 whitespace-nowrap text-center">
                        <span className={`px-2 py-1 inline-flex text-xs leading-5 font-semibold rounded-full ${
                          load.status === 'Completed' 
                            ? 'bg-emerald-100 text-emerald-800'
                            : load.status === 'InProgress'
                            ? 'bg-amber-100 text-amber-800'
                            : 'bg-slate-100 text-slate-800'
                        }`}>
                          {load.status}
                        </span>
                      </td>
                      <td className="px-4 py-4 whitespace-nowrap text-center">
                        <div className="flex items-center justify-center gap-2">
                          <button
                            onClick={() => handleViewLoadDetails(load)}
                            className="px-2 py-1 text-xs bg-slate-100 hover:bg-slate-200 text-slate-700 rounded transition-colors"
                            title="View Details"
                          >
                            View
                          </button>
                          {load.status !== 'Completed' && !load.collectionId && (
                            <>
                              <button
                                onClick={() => handleEditLoad(load)}
                                className="px-2 py-1 text-xs bg-amber-100 hover:bg-amber-200 text-amber-700 rounded transition-colors"
                                title="Edit / Continue Building"
                              >
                                Edit
                              </button>
                              <button
                                onClick={() => handleDeleteLoad(load)}
                                className="px-2 py-1 text-xs bg-red-100 hover:bg-red-200 text-red-700 rounded transition-colors"
                                title={load.isDraft ? "Delete Draft (no stock changes)" : "Delete & Restore Stock"}
                              >
                                🗑️ Delete
                              </button>
                            </>
                          )}
                          {load.collectionId && (
                            <span className="px-2 py-1 text-xs bg-emerald-100 text-emerald-700 rounded" title="Settlement saved - cannot delete">
                              ✓ Settled
                            </span>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
                </table>
              </div>
              {assignedLoadsPagination.pages > 1 && (
                <div className="flex flex-col sm:flex-row items-center justify-between gap-3 border-t border-slate-200 px-4 py-3 text-sm">
                  <span className="text-slate-500">
                    Page {assignedLoadsPagination.page} of {assignedLoadsPagination.pages} · {assignedLoadsPagination.total} loads
                  </span>
                  <div className="flex gap-2">
                    <button
                      type="button"
                      disabled={assignedLoadsPage <= 1 || loadingAssignedLoads}
                      onClick={() => fetchAssignedLoads(assignedLoadsPage - 1)}
                      className="rounded-lg border border-slate-200 px-3 py-1.5 text-slate-700 disabled:cursor-not-allowed disabled:opacity-40 hover:bg-slate-50"
                    >
                      Previous
                    </button>
                    <button
                      type="button"
                      disabled={assignedLoadsPage >= assignedLoadsPagination.pages || loadingAssignedLoads}
                      onClick={() => fetchAssignedLoads(assignedLoadsPage + 1)}
                      className="rounded-lg border border-slate-200 px-3 py-1.5 text-slate-700 disabled:cursor-not-allowed disabled:opacity-40 hover:bg-slate-50"
                    >
                      Next
                    </button>
                  </div>
                </div>
              )}
            </>
          )}
        </Card>
      </div>

      {/* Load Details Modal */}
      <Modal
        isOpen={showLoadDetails}
        onClose={() => setShowLoadDetails(false)}
        title={`Load Details: ${selectedViewLoad?.loadNumber || ''}`}
        size="xl"
      >
        {selectedViewLoad && (
          <div className="space-y-4 max-h-[70vh] overflow-y-auto">
            {/* Basic Info */}
            <div className="grid grid-cols-2 md:grid-cols-4 gap-4 text-sm bg-slate-50 p-4 rounded-lg">
              <div>
                <span className="text-slate-500">Driver:</span>
                <div className="font-medium">{selectedViewLoad.driverId?.name || '-'}</div>
              </div>
              <div>
                <span className="text-slate-500">Date:</span>
                <div className="font-medium">{formatDate(selectedViewLoad.loadDate)}</div>
              </div>
              <div>
                <span className="text-slate-500">Status:</span>
                <div className={`font-medium ${
                  selectedViewLoad.status === 'Completed' ? 'text-blue-600' : 'text-green-600'
                }`}>
                  {selectedViewLoad.status}
                </div>
              </div>
              <div>
                <span className="text-slate-500">Total Value:</span>
                <div className="font-bold text-green-600">{formatCurrency(selectedViewLoad.totalValue)}</div>
              </div>
            </div>

            {/* Picklist Info */}
            {selectedViewLoad.pickListId && (
              <div className="bg-blue-50 p-4 rounded-lg">
                <h4 className="font-semibold text-blue-700 mb-2">Picklist Info</h4>
                <div className="grid grid-cols-3 gap-4 text-sm">
                  <div>Number: <span className="font-medium">{selectedViewLoad.pickListId.pickListNumber}</span></div>
                  <div>Vehicle: <span className="font-medium">{selectedViewLoad.pickListId.vehicleNumber || '-'}</span></div>
                  <div>Route: <span className="font-medium">{selectedViewLoad.pickListId.route || '-'}</span></div>
                </div>
              </div>
            )}

            {/* Picklist Items */}
            {(selectedViewLoad.pickListItems || []).length > 0 && (
              <details className="border rounded-lg">
                <summary className="cursor-pointer p-3 bg-slate-50 font-medium">
                  Picklist Items ({selectedViewLoad.pickListItems.length})
                </summary>
                <div className="p-3 max-h-48 overflow-y-auto">
                  <table className="w-full text-sm">
                    <thead className="bg-gradient-to-r from-slate-50 to-slate-100 border-b-2 border-slate-200">
                      <tr>
                        <th className="text-left py-2 px-2 text-[11px] font-semibold text-slate-500 uppercase tracking-wider">Item</th>
                        <th className="text-right py-2 px-2 text-[11px] font-semibold text-slate-500 uppercase tracking-wider">Qty</th>
                        <th className="text-right py-2 px-2 text-[11px] font-semibold text-slate-500 uppercase tracking-wider">MRP</th>
                      </tr>
                    </thead>
                    <tbody>
                      {selectedViewLoad.pickListItems.map((item, idx) => (
                        <tr key={idx} className="border-b">
                          <td className="py-1 px-2">{item.itemName}</td>
                          <td className="py-1 px-2 text-right">{item.sellQty}</td>
                          <td className="py-1 px-2 text-right">{formatCurrency(item.mrp)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </details>
            )}

            {/* Manual Products */}
            {(selectedViewLoad.manualProducts || []).length > 0 && (
              <details className="border rounded-lg border-amber-200">
                <summary className="cursor-pointer p-3 bg-amber-50 font-medium text-amber-700">
                  Manual Products ({selectedViewLoad.manualProducts.length})
                </summary>
                <div className="p-3 max-h-48 overflow-y-auto">
                  <table className="w-full text-sm">
                    <thead className="bg-amber-50">
                      <tr>
                        <th className="text-left py-2 px-2 text-[11px] font-semibold text-amber-600 uppercase tracking-wider">Party</th>
                        <th className="text-left py-2 px-2 text-[11px] font-semibold text-amber-600 uppercase tracking-wider">Product</th>
                        <th className="text-right py-2 px-2 text-[11px] font-semibold text-amber-600 uppercase tracking-wider">Qty</th>
                        <th className="text-right py-2 px-2 text-[11px] font-semibold text-amber-600 uppercase tracking-wider">MRP</th>
                      </tr>
                    </thead>
                    <tbody>
                      {selectedViewLoad.manualProducts.map((item, idx) => (
                        <tr key={idx} className="border-b">
                          <td className="py-1 px-2">
                            <span className={`text-xs px-1 rounded ${
                              item.partyType === 'Wholesaler' ? 'bg-blue-100 text-blue-700' : 'bg-green-100 text-green-700'
                            }`}>
                              {item.partyType}
                            </span>
                            <span className="ml-1">{item.partyName}</span>
                          </td>
                          <td className="py-1 px-2">{item.productName}</td>
                          <td className="py-1 px-2 text-right">{item.quantity}</td>
                          <td className="py-1 px-2 text-right">{formatCurrency(item.mrp)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </details>
            )}

            {/* Counter Sales */}
            {(selectedViewLoad.counterSaleOrders || []).length > 0 && (
              <details className="border rounded-lg border-purple-200">
                <summary className="cursor-pointer p-3 bg-purple-50 font-medium text-purple-700">
                  Counter Sale Orders ({selectedViewLoad.counterSaleOrders.length})
                </summary>
                <div className="p-3 max-h-48 overflow-y-auto">
                  <table className="w-full text-sm">
                    <thead className="bg-purple-50">
                      <tr>
                        <th className="text-left py-2 px-2 text-[11px] font-semibold text-purple-600 uppercase tracking-wider">Order #</th>
                        <th className="text-left py-2 px-2 text-[11px] font-semibold text-purple-600 uppercase tracking-wider">Customer</th>
                        <th className="text-right py-2 px-2 text-[11px] font-semibold text-purple-600 uppercase tracking-wider">Amount</th>
                      </tr>
                    </thead>
                    <tbody>
                      {selectedViewLoad.counterSaleOrders.map((order, idx) => (
                        <tr key={idx} className="border-b">
                          <td className="py-1 px-2">{order.orderNumber || order.orderId?.orderNumber}</td>
                          <td className="py-1 px-2">{order.customerName || order.orderId?.customerName}</td>
                          <td className="py-1 px-2 text-right font-medium">{formatCurrency(order.totalAmount || order.orderId?.totalAmount)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </details>
            )}

            {/* Assigned Parties */}
            {(selectedViewLoad.assignedParties || []).length > 0 && (
              <details className="border rounded-lg border-green-200">
                <summary className="cursor-pointer p-3 bg-green-50 font-medium text-green-700">
                  👥 Assigned Parties ({selectedViewLoad.assignedParties.length})
                </summary>
                <div className="p-3 max-h-32 overflow-y-auto">
                  <div className="flex flex-wrap gap-2">
                    {selectedViewLoad.assignedParties.map((party, idx) => (
                      <span key={idx} className="px-2 py-1 bg-green-100 text-green-700 rounded text-sm">
                        {party.partyName || party.partyId?.name}
                      </span>
                    ))}
                  </div>
                </div>
              </details>
            )}
          </div>
        )}
      </Modal>

      {/* Cancel Draft Confirmation Modal */}
      <Modal
        isOpen={showCancelConfirm}
        onClose={() => !cancellingDraft && setShowCancelConfirm(false)}
        title="⚠️ Cancel Draft Load?"
      >
        <div className="space-y-4">
          <div className="bg-red-50 border border-red-200 rounded-lg p-4">
            <p className="text-red-800 font-medium mb-2">
              This will ROLLBACK all changes:
            </p>
            <ul className="text-sm text-red-700 space-y-1 ml-4 list-disc">
              <li>Picklist assignment will be removed</li>
              <li>Manual products will be deleted</li>
              <li>Counter sale assignments will be cleared</li>
              <li>No stock will be deducted</li>
              <li>Driver load will be completely deleted</li>
            </ul>
          </div>

          <div className="bg-amber-50 border border-amber-200 rounded-lg p-4">
            <p className="text-sm text-amber-800">
              <strong>⚡ ACID Transaction Guarantee:</strong> All database changes will be rolled back atomically. 
              This load is still in DRAFT mode, so no data has been committed yet.
            </p>
          </div>

          <div className="flex gap-3 justify-end pt-2">
            <button
              onClick={() => setShowCancelConfirm(false)}
              disabled={cancellingDraft}
              className="px-5 py-2.5 bg-slate-100 hover:bg-slate-200 text-slate-700 font-medium rounded-lg transition-colors disabled:opacity-50"
            >
              Keep Building
            </button>
            <button
              onClick={handleCancelDraft}
              disabled={cancellingDraft}
              className="px-5 py-2.5 bg-red-600 hover:bg-red-700 text-white font-medium rounded-lg transition-colors disabled:opacity-50 flex items-center gap-2"
            >
              {cancellingDraft ? (
                <>
                  <svg className="animate-spin h-4 w-4" fill="none" viewBox="0 0 24 24">
                    <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"/>
                    <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"/>
                  </svg>
                  Rolling Back...
                </>
              ) : (
                '✕ Yes, Cancel & Rollback'
              )}
            </button>
          </div>
        </div>
      </Modal>
    </div>
  );
}
