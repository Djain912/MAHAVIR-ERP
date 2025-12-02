/**
 * Driver Load Builder Page v1.0
 * Unified interface for complete driver load management:
 * 1. Extract & Approve Picklist
 * 2. Assign Driver
 * 3. Add Manual Products with Party details
 * 4. Assign Counter Sale Orders
 * All in one seamless workflow
 */

import { useState, useEffect, useMemo } from 'react';
import Card from '../components/Card';
import Button from '../components/Button';
import Input from '../components/Input';
import Loading from '../components/Loading';
import Modal from '../components/Modal';
import * as pickListService from '../services/pickListExtractedService';
import * as driverLoadService from '../services/driverLoadService';

const STORAGE_KEY = 'driverLoadBuilder_state';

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
  const [scheduledDate, setScheduledDate] = useState(new Date().toISOString().split('T')[0]);
  const [showCreateWithoutPicklist, setShowCreateWithoutPicklist] = useState(false);

  // Assigned Loads View (consolidated from DriverLoadManagement)
  const [assignedLoads, setAssignedLoads] = useState([]);
  const [loadingAssignedLoads, setLoadingAssignedLoads] = useState(false);
  const [assignedLoadsFilter, setAssignedLoadsFilter] = useState('today'); // 'today', 'active', 'completed', 'all'
  const [assignedLoadsSearch, setAssignedLoadsSearch] = useState('');
  const [showLoadDetails, setShowLoadDetails] = useState(false);
  const [selectedViewLoad, setSelectedViewLoad] = useState(null);

  // Restore state from localStorage on mount
  useEffect(() => {
    const restoreState = async () => {
      try {
        const savedState = localStorage.getItem(STORAGE_KEY);
        if (savedState) {
          const { driverLoadId, step } = JSON.parse(savedState);
          
          if (driverLoadId && step === 'build') {
            // Fetch the driver load from backend
            const response = await driverLoadService.getDriverLoadById(driverLoadId);
            if (response.load && response.load.status !== 'Completed') {
              setCurrentDriverLoad(response.load);
              setActiveStep('build');
              // Fetch counter sales
              await fetchAvailableCounterSales();
              console.log('Restored driver load:', driverLoadId);
            } else {
              // Load is completed or not found, clear storage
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
    fetchAssignedLoads();
  }, []);

  // Fetch assigned loads when filter changes
  useEffect(() => {
    fetchAssignedLoads();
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
      const response = await driverLoadService.getDriversForAssignment();
      setDrivers(response.drivers || []);
    } catch (error) {
      console.error('Error fetching drivers:', error);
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
  const fetchAssignedLoads = async () => {
    try {
      setLoadingAssignedLoads(true);
      const params = { search: assignedLoadsSearch };
      
      if (assignedLoadsFilter === 'today') {
        // Today's loads - default (based on scheduledDate)
        const today = new Date().toISOString().split('T')[0];
        params.scheduledDate = today;
      } else if (assignedLoadsFilter === 'scheduled') {
        // Future scheduled loads only
        params.scheduledFuture = true;
      } else if (assignedLoadsFilter !== 'all') {
        params.status = assignedLoadsFilter;
      }
      
      const response = await driverLoadService.getDriverLoads(params);
      setAssignedLoads(response.loads || []);
    } catch (error) {
      console.error('Error fetching assigned loads:', error);
      setAssignedLoads([]);
    } finally {
      setLoadingAssignedLoads(false);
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

  // Complete load
  const handleCompleteLoad = async (load) => {
    if (!confirm('Mark this load as completed? Driver will no longer see it.')) return;
    
    try {
      await driverLoadService.completeDriverLoad(load._id);
      alert('✅ Load marked as completed!');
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
      const response = await pickListService.uploadAndExtractPickList(selectedFile);
      const pickList = response.data?.pickList || response.data;
      
      // Auto-approve for this workflow
      await pickListService.approvePickList(pickList._id, { notes: 'Auto-approved via Driver Load Builder' });
      
      alert(`✅ Picklist extracted and approved!\nPick List #: ${pickList.pickListNumber}\nItems: ${pickList.items?.length || 0}`);
      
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
      
      alert(`✅ Driver "${driverName}" assigned!\n\nNow you can add manual products and counter sales.`);
      
      setActiveStep('build');
    } catch (error) {
      console.error('Driver assignment error:', error);
      alert(error.response?.data?.message || 'Failed to assign driver');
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
        weekday: 'short', day: '2-digit', month: 'short', year: 'numeric' 
      });
      
      alert(`✅ Load created for ${driverName}!\n\nScheduled for: ${schedDateDisplay}\n\nNow add manual products and/or counter sales.`);
      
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
      const response = await driverLoadService.getDriverLoadById(currentDriverLoad._id);
      setCurrentDriverLoad(response.load);
      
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
      const response = await driverLoadService.getDriverLoadById(currentDriverLoad._id);
      setCurrentDriverLoad(response.load);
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
    
    try {
      setLoading(true);
      await driverLoadService.addCounterSaleOrders(currentDriverLoad._id, selectedCounterSales);
      
      alert(`✅ ${selectedCounterSales.length} order(s) assigned!`);
      
      // Refresh
      const response = await driverLoadService.getDriverLoadById(currentDriverLoad._id);
      setCurrentDriverLoad(response.load);
      
      // Remove assigned orders from available list
      setAvailableCounterSales(prev => prev.filter(o => !selectedCounterSales.includes(o._id)));
      setSelectedCounterSales([]);
    } catch (error) {
      console.error('Error assigning counter sales:', error);
      alert(error.response?.data?.message || 'Failed to assign orders');
    } finally {
      setLoading(false);
    }
  };

  // Finalize load
  const handleFinalizeLoad = async () => {
    try {
      await driverLoadService.finalizeDriverLoad(currentDriverLoad._id);
      alert('✅ Driver Load finalized!\n\nThe driver can now see the complete load in their app.');
      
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
      day: '2-digit',
      month: 'short',
      year: 'numeric'
    });
  };

  const formatCurrency = (amount) => {
    return `₹${(amount || 0).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
  };

  // Calculate totals
  const loadTotals = useMemo(() => {
    if (!currentDriverLoad) return null;
    
    const picklistItems = currentDriverLoad.pickListItems || [];
    const manualItems = currentDriverLoad.manualProducts || [];
    const counterSales = currentDriverLoad.counterSaleOrders || [];
    
    return {
      picklistCount: picklistItems.length,
      picklistQty: picklistItems.reduce((sum, i) => sum + (i.sellQty || 0), 0),
      picklistValue: picklistItems.reduce((sum, i) => sum + ((i.mrp || 0) * (i.sellQty || 0)), 0),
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
    <div className="space-y-6">
      {/* Header - Clean ERP Style */}
      <div className="flex justify-between items-center">
        <div>
          <h1 className="text-2xl font-bold text-slate-800">Driver Load Builder</h1>
          <p className="text-sm text-slate-500 mt-1">Build complete driver loads: Picklist + Manual Products + Counter Sales</p>
        </div>
        {activeStep !== 'picklist' && (
          <button
            onClick={handleStartNew}
            className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-lg text-sm font-medium transition-colors"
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
      <div className="bg-white rounded-lg border border-slate-200 p-4">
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
                  <div className={`w-10 h-10 rounded-full flex items-center justify-center text-sm font-bold transition-all ${
                    status === 'active' 
                      ? 'bg-slate-800 text-white shadow-lg' 
                      : status === 'completed'
                        ? 'bg-emerald-500 text-white'
                        : 'bg-slate-100 text-slate-400'
                  }`}>
                    {status === 'completed' ? '✓' : step.num}
                  </div>
                  <span className={`text-xs mt-2 font-medium ${
                    status === 'active' ? 'text-slate-800' : 
                    status === 'completed' ? 'text-emerald-600' : 'text-slate-400'
                  }`}>
                    {step.label}
                  </span>
                </div>
                {idx < 2 && (
                  <div className={`flex-1 h-0.5 mx-4 ${
                    status === 'completed' ? 'bg-emerald-500' : 'bg-slate-200'
                  }`} />
                )}
              </div>
            );
          })}
        </div>
      </div>

      {/* Step 1: Select Source */}
      {activeStep === 'picklist' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {/* Left Column - Upload or Select Picklist */}
          <Card>
            <div className="p-1">
              <h2 className="text-lg font-semibold text-slate-800 mb-4">Option 1: Use Picklist</h2>
              
              {/* Upload Section */}
              <div className="border-2 border-dashed border-slate-200 rounded-lg p-6 text-center hover:border-slate-400 transition-colors">
                <div className="text-4xl mb-3">📄</div>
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
                  className="inline-block px-4 py-2 bg-slate-800 text-white text-sm font-medium rounded-lg cursor-pointer hover:bg-slate-700 transition-colors"
                >
                  Choose File
                </label>
                {selectedFile && (
                  <div className="mt-3 flex items-center justify-center gap-2">
                    <span className="text-sm text-slate-600">{selectedFile.name}</span>
                    <button
                      onClick={handleUploadAndExtract}
                      disabled={uploading}
                      className="px-3 py-1.5 bg-emerald-600 text-white text-sm font-medium rounded-lg hover:bg-emerald-700 disabled:opacity-50"
                    >
                      {uploading ? 'Processing...' : 'Extract & Continue →'}
                    </button>
                  </div>
                )}
              </div>

              {/* Divider */}
              <div className="flex items-center gap-4 my-6">
                <div className="flex-1 h-px bg-slate-200"></div>
                <span className="text-xs text-slate-400 font-medium">OR SELECT EXISTING</span>
                <div className="flex-1 h-px bg-slate-200"></div>
              </div>

              {/* Existing Picklists */}
              <div>
                <div className="flex items-center justify-between mb-3">
                  <span className="text-sm font-medium text-slate-700">Approved Picklists</span>
                  <div className="flex gap-2">
                    <button
                      onClick={() => { fetchApprovedPickLists(); fetchDrivers(); }}
                      className="px-2 py-1 text-xs bg-slate-100 hover:bg-slate-200 rounded transition-colors"
                    >
                      ↻ Refresh
                    </button>
                    <input
                      type="text"
                      placeholder="Search..."
                      value={picklistSearch}
                      onChange={(e) => setPicklistSearch(e.target.value)}
                      className="px-3 py-1 text-xs border border-slate-200 rounded-lg w-32 focus:ring-1 focus:ring-slate-400"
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
                        onClick={() => handleSelectPickList(pickList)}
                        className="flex items-center justify-between p-3 border border-slate-200 rounded-lg hover:border-slate-400 hover:bg-slate-50 cursor-pointer transition-all"
                      >
                        <div>
                          <div className="font-medium text-sm text-slate-800">{pickList.pickListNumber}</div>
                          <div className="text-xs text-slate-500">{pickList.vehicleNumber} • {formatDate(pickList.loadOutDate)}</div>
                        </div>
                        <div className="text-right">
                          <div className="text-sm font-semibold text-slate-800">{pickList.items?.length || 0} items</div>
                          <div className="text-xs text-emerald-600">{formatCurrency(pickList.expectedCollection || 0)}</div>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </Card>

          {/* Right Column - Create Without Picklist */}
          <Card>
            <div className="p-1">
              <h2 className="text-lg font-semibold text-slate-800 mb-4">Option 2: Manual Load</h2>
              <p className="text-sm text-slate-500 mb-6">
                Create a load without picklist for Counter Sales or Manual Products only.
                Perfect for scheduled deliveries decided a day before.
              </p>

              <div className="space-y-4">
                {/* Driver Selection */}
                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1.5">Select Driver *</label>
                  <select
                    value={selectedDriverId}
                    onChange={(e) => setSelectedDriverId(e.target.value)}
                    className="w-full px-3 py-2.5 border border-slate-200 rounded-lg text-sm focus:ring-2 focus:ring-slate-500 focus:border-slate-500 bg-white"
                  >
                    <option value="">-- Choose Driver --</option>
                    {drivers.map(driver => (
                      <option key={driver._id} value={driver._id}>
                        {driver.name} ({driver.phone})
                      </option>
                    ))}
                  </select>
                </div>

                {/* Scheduled Date */}
                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1.5">
                    Scheduled Delivery Date *
                  </label>
                  <input
                    type="date"
                    value={scheduledDate}
                    onChange={(e) => setScheduledDate(e.target.value)}
                    min={new Date().toISOString().split('T')[0]}
                    className="w-full px-3 py-2.5 border border-slate-200 rounded-lg text-sm focus:ring-2 focus:ring-slate-500 focus:border-slate-500"
                  />
                  <p className="text-xs text-slate-400 mt-1">Driver will see this load on the selected date</p>
                </div>

                {/* Create Button */}
                <button
                  onClick={handleCreateLoadWithoutPicklist}
                  disabled={!selectedDriverId || assigningDriver}
                  className="w-full mt-4 px-4 py-3 bg-slate-800 text-white font-medium rounded-lg hover:bg-slate-700 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
                >
                  {assigningDriver ? 'Creating...' : 'Create Manual Load →'}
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
            <div className="bg-slate-50 rounded-lg p-4 mb-6">
              <div className="grid grid-cols-2 md:grid-cols-4 gap-4 text-sm">
                <div>
                  <span className="text-slate-500 text-xs">Picklist</span>
                  <p className="font-semibold text-slate-800">{selectedPickList.pickListNumber}</p>
                </div>
                <div>
                  <span className="text-slate-500 text-xs">Vehicle</span>
                  <p className="font-medium">{selectedPickList.vehicleNumber}</p>
                </div>
                <div>
                  <span className="text-slate-500 text-xs">Items</span>
                  <p className="font-medium">{selectedPickList.items?.length || 0}</p>
                </div>
                <div>
                  <span className="text-slate-500 text-xs">Expected</span>
                  <p className="font-semibold text-emerald-600">{formatCurrency(selectedPickList.expectedCollection || 0)}</p>
                </div>
              </div>
            </div>

            {/* Driver Selection */}
            <div className="max-w-md">
              <label className="block text-xs font-medium text-slate-600 mb-1.5">Select Driver *</label>
              <select
                value={selectedDriverId}
                onChange={(e) => setSelectedDriverId(e.target.value)}
                className="w-full px-3 py-2.5 border border-slate-200 rounded-lg text-sm focus:ring-2 focus:ring-slate-500 focus:border-slate-500 bg-white"
              >
                <option value="">-- Choose Driver --</option>
                {drivers.map(driver => (
                  <option 
                    key={driver._id} 
                    value={driver._id}
                    disabled={driver.hasLoadToday}
                  >
                    {driver.name} ({driver.phone}) {driver.hasLoadToday ? '⚠️ Has Load' : ''}
                  </option>
                ))}
              </select>
            </div>

            {/* Action Buttons */}
            <div className="flex gap-3 mt-6">
              <button
                onClick={() => {
                  setActiveStep('picklist');
                  setSelectedPickList(null);
                }}
                className="px-4 py-2 border border-slate-300 text-slate-700 rounded-lg text-sm font-medium hover:bg-slate-50 transition-colors"
              >
                ← Back
              </button>
              <button
                onClick={handleAssignDriver}
                disabled={!selectedDriverId || assigningDriver}
                className="px-6 py-2 bg-slate-800 text-white rounded-lg text-sm font-medium hover:bg-slate-700 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
              >
                {assigningDriver ? 'Assigning...' : 'Assign & Continue →'}
              </button>
            </div>
          </div>
        </Card>
      )}

      {/* Rest of Step 2 content removed - consolidated above */}
                  disabled={!selectedFile || uploading}
                  className="bg-blue-600 hover:bg-blue-700 text-white"
                >
                  {uploading ? 'Processing...' : '📤 Extract & Approve'}
                </Button>
              </div>
            </div>

            {/* Or select existing */}
            <div className="border-t pt-4">
              <div className="flex items-center justify-between mb-3">
                <h3 className="font-medium text-slate-800">Or Select Approved Picklist (Unassigned)</h3>
                <div className="flex gap-2">
                  <Button
                    onClick={() => { fetchApprovedPickLists(); fetchDrivers(); }}
                    variant="secondary"
                    className="text-sm px-3 py-1"
                  >
                    🔄 Refresh
                  </Button>
                  <Input
                    type="text"
                    placeholder="Search picklist..."
                    value={picklistSearch}
                    onChange={(e) => setPicklistSearch(e.target.value)}
                    className="w-48"
                  />
                </div>
              </div>
              
              {loading ? (
                <Loading />
              ) : filteredPickLists.length === 0 ? (
                <div className="text-center py-8 text-slate-500">
                  <div className="text-4xl mb-2">📭</div>
                  <p>No approved picklists available for assignment</p>
                  <p className="text-xs mt-1">Upload a new PDF or approve pending picklists</p>
                  <Button
                    onClick={() => fetchApprovedPickLists()}
                    variant="secondary"
                    className="mt-3"
                  >
                    🔄 Refresh List
                  </Button>
                </div>
              ) : (
                <div className="grid gap-3 max-h-96 overflow-y-auto">
                  {filteredPickLists.map(pickList => (
                    <div
                      key={pickList._id}
                      onClick={() => handleSelectPickList(pickList)}
                      className="flex items-center justify-between p-4 border rounded-lg hover:bg-blue-50 hover:border-blue-300 cursor-pointer transition-colors"
                    >
                      <div>
                        <div className="font-semibold text-blue-600">{pickList.pickListNumber}</div>
                        <div className="text-sm text-slate-500">
                          Vehicle: {pickList.vehicleNumber} | Sales Man: {pickList.salesMan || '-'}
                        </div>
                        <div className="text-xs text-slate-400">
                          Date: {formatDate(pickList.loadOutDate)} | Items: {pickList.items?.length || 0}
                        </div>
                      </div>
                      <div className="text-right">
                        <div className="font-medium">{pickList.totalSellQty || 0} units</div>
                        <div className="text-sm text-slate-500">{formatCurrency(pickList.expectedCollection || 0)}</div>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Create Without Picklist Option */}
            <div className="border-t pt-4 mt-4">
              <div className="bg-amber-50 border border-amber-200 rounded-lg p-4">
                <h3 className="font-medium text-amber-800 mb-3 flex items-center gap-2">
                  <span>📦</span> Create Load Without Picklist (Manual Only)
                </h3>
                <p className="text-sm text-amber-700 mb-4">
                  For Counter Sales / Manual Products scheduled for future delivery. 
                  Skip picklist upload and directly assign a driver with scheduled date.
                </p>
                
                {!showCreateWithoutPicklist ? (
                  <Button
                    onClick={() => setShowCreateWithoutPicklist(true)}
                    variant="secondary"
                    className="border-amber-300 text-amber-700 hover:bg-amber-100"
                  >
                    📋 Create Manual Load
                  </Button>
                ) : (
                  <div className="space-y-4 bg-white p-4 rounded-lg border border-amber-200">
                    {/* Driver Selection */}
                    <div>
                      <label className="block text-sm font-medium text-slate-700 mb-2">
                        Select Driver <span className="text-red-500">*</span>
                      </label>
                      <select
                        value={selectedDriverId}
                        onChange={(e) => setSelectedDriverId(e.target.value)}
                        className="w-full md:w-80 px-4 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-amber-500"
                      >
                        <option value="">-- Select Driver --</option>
                        {drivers.map(driver => (
                          <option key={driver._id} value={driver._id}>
                            {driver.name} ({driver.phone})
                          </option>
                        ))}
                      </select>
                    </div>
                    
                    {/* Scheduled Date */}
                    <div>
                      <label className="block text-sm font-medium text-slate-700 mb-2">
                        Scheduled Date <span className="text-red-500">*</span>
                        <span className="text-xs text-slate-500 ml-2">(When driver should deliver)</span>
                      </label>
                      <input
                        type="date"
                        value={scheduledDate}
                        onChange={(e) => setScheduledDate(e.target.value)}
                        min={new Date().toISOString().split('T')[0]}
                        className="w-full md:w-80 px-4 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-amber-500"
                      />
                    </div>
                    
                    <div className="flex gap-3 pt-2">
                      <Button
                        onClick={handleCreateLoadWithoutPicklist}
                        disabled={!selectedDriverId || assigningDriver}
                        className="bg-amber-600 hover:bg-amber-700 text-white"
                      >
                        {assigningDriver ? 'Creating...' : '✅ Create Load & Proceed'}
                      </Button>
                      <Button
                        onClick={() => {
                          setShowCreateWithoutPicklist(false);
                          setSelectedDriverId('');
                        }}
                        variant="secondary"
                      >
                        Cancel
                      </Button>
                    </div>
                  </div>
                )}
              </div>
            </div>
          </div>
        </Card>
      )}

      {/* Step 2: Assign Driver */}
      {activeStep === 'assign' && selectedPickList && (
        <Card>
          <div className="space-y-4">
            <h2 className="text-lg font-semibold text-slate-800">🚗 Assign Driver</h2>
            
            {/* Selected Picklist Info */}
            <div className="bg-slate-50 rounded-lg p-4">
              <div className="grid grid-cols-2 md:grid-cols-4 gap-4 text-sm">
                <div>
                  <span className="text-slate-500">Picklist:</span>
                  <span className="ml-2 font-medium text-blue-600">{selectedPickList.pickListNumber}</span>
                </div>
                <div>
                  <span className="text-slate-500">Vehicle:</span>
                  <span className="ml-2">{selectedPickList.vehicleNumber}</span>
                </div>
                <div>
                  <span className="text-slate-500">Items:</span>
                  <span className="ml-2 font-medium">{selectedPickList.items?.length || 0}</span>
                </div>
                <div>
                  <span className="text-slate-500">Sell Qty:</span>
                  <span className="ml-2 font-medium">{selectedPickList.totalSellQty || 0}</span>
                </div>
              </div>
            </div>

            {/* Driver Selection */}
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-2">
                Select Driver <span className="text-red-500">*</span>
              </label>
              <select
                value={selectedDriverId}
                onChange={(e) => setSelectedDriverId(e.target.value)}
                className="w-full md:w-96 px-4 py-3 border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500 text-lg"
              >
                <option value="">-- Select Driver --</option>
                {drivers.map(driver => (
                  <option 
                    key={driver._id} 
                    value={driver._id}
                    disabled={driver.hasLoadToday}
                    className={driver.hasLoadToday ? 'text-slate-400' : ''}
                  >
                    {driver.name} {driver.phone ? `(${driver.phone})` : ''} {driver.hasLoadToday ? `⚠️ Has load: ${driver.todayPicklist}` : '✅ Available'}
                  </option>
                ))}
              </select>
              <p className="mt-2 text-xs text-slate-500">
                ✅ = Available | ⚠️ = Already has a load assigned today
              </p>
            </div>

            <div className="flex gap-3 pt-4">
              <Button variant="secondary" onClick={() => setActiveStep('picklist')}>
                ← Back
              </Button>
              <Button
                onClick={handleAssignDriver}
                disabled={!selectedDriverId || assigningDriver}
                className="bg-green-600 hover:bg-green-700 text-white"
              >
                {assigningDriver ? 'Assigning...' : '✅ Assign Driver & Continue'}
              </Button>
            </div>
          </div>
        </Card>
      )}

      {/* Step 3: Build Load */}
      {activeStep === 'build' && currentDriverLoad && (
        <div className="space-y-6">
          {/* Load Summary Header */}
          <Card className="bg-gradient-to-r from-blue-50 to-indigo-50 border-blue-200">
            <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
              <div>
                <h2 className="text-xl font-bold text-slate-800">
                  📦 Building Load: {currentDriverLoad.loadNumber}
                </h2>
                <p className="text-slate-600">
                  Driver: <span className="font-semibold">{currentDriverLoad.driverName}</span> | 
                  Picklist: <span className="font-semibold">{currentDriverLoad.pickListNumber}</span>
                </p>
              </div>
              <Button
                onClick={handleFinalizeLoad}
                className="bg-green-600 hover:bg-green-700 text-white"
              >
                ✅ Finalize Load
              </Button>
            </div>
          </Card>

          {/* Summary Cards */}
          {loadTotals && (
            <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
              <Card className="bg-slate-50 border-slate-200">
                <div className="text-center">
                  <div className="text-2xl font-bold text-slate-700">{loadTotals.picklistCount}</div>
                  <div className="text-sm text-slate-500">Picklist Items</div>
                  <div className="text-xs text-slate-400">{loadTotals.picklistQty} units</div>
                </div>
              </Card>
              <Card className="bg-amber-50 border-amber-200">
                <div className="text-center">
                  <div className="text-2xl font-bold text-amber-700">{loadTotals.manualCount}</div>
                  <div className="text-sm text-amber-600">Manual Products</div>
                  <div className="text-xs text-amber-500">{loadTotals.manualQty} units</div>
                </div>
              </Card>
              <Card className="bg-purple-50 border-purple-200">
                <div className="text-center">
                  <div className="text-2xl font-bold text-purple-700">{loadTotals.counterSaleCount}</div>
                  <div className="text-sm text-purple-600">Counter Sales</div>
                  <div className="text-xs text-purple-500">{formatCurrency(loadTotals.counterSaleValue)}</div>
                </div>
              </Card>
              <Card className="bg-green-50 border-green-200">
                <div className="text-center">
                  <div className="text-2xl font-bold text-green-700">
                    {formatCurrency(loadTotals.picklistValue + loadTotals.manualValue + loadTotals.counterSaleValue)}
                  </div>
                  <div className="text-sm text-green-600">Total Value</div>
                </div>
              </Card>
            </div>
          )}

          {/* Two Column Layout */}
          <div className="grid md:grid-cols-2 gap-6">
            {/* Left: Manual Products */}
            <Card>
              <h3 className="text-lg font-semibold text-amber-700 mb-4">➕ Add Manual Products</h3>
              
              {/* Add Product Form */}
              <div className="bg-amber-50 rounded-lg p-4 mb-4 space-y-3">
                {/* Party Search with Dropdown */}
                <div className="relative">
                  <label className="block text-xs font-medium text-slate-600 mb-1">
                    Party (Wholesaler/Retailer) *
                  </label>
                  <input
                    type="text"
                    value={partySearch}
                    onChange={(e) => {
                      setPartySearch(e.target.value);
                      setNewProduct({...newProduct, partyId: '', partyName: '', partyType: ''});
                    }}
                    onFocus={() => {
                      fetchParties(partySearch);
                      setShowPartyDropdown(true);
                    }}
                    placeholder="Search wholesaler or retailer..."
                    className="w-full px-3 py-2 border rounded-lg text-sm"
                  />
                  {newProduct.partyType && (
                    <span className={`absolute right-3 top-7 text-xs font-medium px-2 py-0.5 rounded ${
                      newProduct.partyType === 'Wholesaler' 
                        ? 'bg-blue-100 text-blue-700' 
                        : 'bg-green-100 text-green-700'
                    }`}>
                      {newProduct.partyType}
                    </span>
                  )}
                  
                  {/* Party Dropdown */}
                  {showPartyDropdown && (
                    <div className="absolute z-20 w-full mt-1 bg-white border border-slate-200 rounded-lg shadow-lg max-h-60 overflow-y-auto">
                      {loadingParties ? (
                        <div className="p-3 text-center text-slate-500 text-sm">Loading...</div>
                      ) : parties.length === 0 ? (
                        <div className="p-3 text-center text-slate-400 text-sm">No parties found</div>
                      ) : (
                        <>
                          {/* Group by Wholesaler */}
                          {parties.filter(p => p.partyType === 'Wholesaler').length > 0 && (
                            <>
                              <div className="px-3 py-1.5 bg-blue-50 text-blue-700 text-xs font-semibold sticky top-0">
                                🏢 WHOLESALERS
                              </div>
                              {parties.filter(p => p.partyType === 'Wholesaler').map(party => (
                                <div
                                  key={party._id}
                                  onClick={() => handleSelectParty(party)}
                                  className="px-3 py-2 hover:bg-blue-50 cursor-pointer border-b border-slate-100"
                                >
                                  <div className="font-medium text-sm text-slate-800">{party.name}</div>
                                  <div className="text-xs text-slate-500">{party.phone || ''} {party.address ? `• ${party.address}` : ''}</div>
                                </div>
                              ))}
                            </>
                          )}
                          
                          {/* Group by Retailer */}
                          {parties.filter(p => p.partyType === 'Retailer').length > 0 && (
                            <>
                              <div className="px-3 py-1.5 bg-green-50 text-green-700 text-xs font-semibold sticky top-0">
                                🏪 RETAILERS
                              </div>
                              {parties.filter(p => p.partyType === 'Retailer').map(party => (
                                <div
                                  key={party._id}
                                  onClick={() => handleSelectParty(party)}
                                  className="px-3 py-2 hover:bg-green-50 cursor-pointer border-b border-slate-100"
                                >
                                  <div className="font-medium text-sm text-slate-800">{party.name}</div>
                                  <div className="text-xs text-slate-500">{party.phone || ''} {party.address ? `• ${party.address}` : ''}</div>
                                </div>
                              ))}
                            </>
                          )}
                        </>
                      )}
                      <div 
                        className="px-3 py-2 text-center text-xs text-slate-400 border-t cursor-pointer hover:bg-slate-50"
                        onClick={() => setShowPartyDropdown(false)}
                      >
                        Close ✕
                      </div>
                    </div>
                  )}
                </div>

                {/* Product Search with Dropdown */}
                <div className="relative">
                  <label className="block text-xs font-medium text-slate-600 mb-1">Product *</label>
                  <input
                    type="text"
                    value={productSearch}
                    onChange={(e) => {
                      setProductSearch(e.target.value);
                      setNewProduct({...newProduct, productName: '', productCode: '', mrp: 0});
                    }}
                    onFocus={() => {
                      fetchProducts(productSearch);
                      setShowProductDropdown(true);
                    }}
                    placeholder="Search product..."
                    className="w-full px-3 py-2 border rounded-lg text-sm"
                  />
                  
                  {/* Product Dropdown */}
                  {showProductDropdown && (
                    <div className="absolute z-20 w-full mt-1 bg-white border border-slate-200 rounded-lg shadow-lg max-h-60 overflow-y-auto">
                      {loadingProducts ? (
                        <div className="p-3 text-center text-slate-500 text-sm">Loading...</div>
                      ) : products.length === 0 ? (
                        <div className="p-3 text-center text-slate-400 text-sm">No products found</div>
                      ) : (
                        products.map(product => (
                          <div
                            key={product._id}
                            onClick={() => handleSelectProduct(product)}
                            className="px-3 py-2 hover:bg-amber-50 cursor-pointer border-b border-slate-100"
                          >
                            <div className="flex justify-between">
                              <span className="font-medium text-sm text-slate-800">
                                {product.name || product.brandFullName || product.brandName}
                              </span>
                              <span className="text-sm text-amber-600 font-medium">
                                ₹{product.mrp || product.pricePerUnit || 0}
                              </span>
                            </div>
                            <div className="text-xs text-slate-500">
                              {product.code && `Code: ${product.code}`}
                            </div>
                          </div>
                        ))
                      )}
                      <div 
                        className="px-3 py-2 text-center text-xs text-slate-400 border-t cursor-pointer hover:bg-slate-50"
                        onClick={() => setShowProductDropdown(false)}
                      >
                        Close ✕
                      </div>
                    </div>
                  )}
                </div>

                {/* Quantity and MRP */}
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-medium text-slate-600 mb-1">Quantity *</label>
                    <input
                      type="number"
                      value={newProduct.quantity}
                      onChange={(e) => setNewProduct({...newProduct, quantity: parseInt(e.target.value) || 0})}
                      min="1"
                      className="w-full px-3 py-2 border rounded-lg text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-600 mb-1">MRP</label>
                    <input
                      type="number"
                      value={newProduct.mrp}
                      onChange={(e) => setNewProduct({...newProduct, mrp: parseFloat(e.target.value) || 0})}
                      step="0.01"
                      className="w-full px-3 py-2 border rounded-lg text-sm"
                    />
                  </div>
                </div>
                
                <Button
                  onClick={handleAddManualProduct}
                  disabled={addingProduct || !newProduct.partyName || !newProduct.productName || !newProduct.quantity}
                  className="w-full bg-amber-500 hover:bg-amber-600 text-white"
                >
                  {addingProduct ? 'Adding...' : '+ Add Product'}
                </Button>
              </div>

              {/* Manual Products List */}
              <div className="max-h-64 overflow-y-auto">
                {(currentDriverLoad.manualProducts || []).length === 0 ? (
                  <div className="text-center py-6 text-slate-400">
                    <div className="text-3xl mb-2">📦</div>
                    <p className="text-sm">No manual products added yet</p>
                  </div>
                ) : (
                  <div className="space-y-2">
                    {currentDriverLoad.manualProducts.map((product, idx) => (
                      <div key={idx} className="flex items-center justify-between p-3 bg-white border rounded-lg">
                        <div>
                          <div className="font-medium text-sm">{product.productName}</div>
                          <div className="text-xs text-slate-500">
                            <span className={`inline-block px-1.5 py-0.5 rounded mr-1 ${
                              product.partyType === 'Wholesaler' 
                                ? 'bg-blue-100 text-blue-700' 
                                : 'bg-green-100 text-green-700'
                            }`}>
                              {product.partyType || 'Party'}
                            </span>
                            {product.partyName} | Qty: {product.quantity} | {formatCurrency(product.mrp)}
                          </div>
                        </div>
                        <button
                          onClick={() => handleRemoveManualProduct(idx)}
                          className="text-red-500 hover:text-red-700 p-1"
                        >
                          ✕
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </Card>

            {/* Right: Counter Sales */}
            <Card>
              <h3 className="text-lg font-semibold text-purple-700 mb-4">🛒 Assign Counter Sales</h3>
              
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
                    ✅ Assigned Orders ({currentDriverLoad.counterSaleOrders.length})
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
            </Card>
          </div>

          {/* Picklist Items (Collapsed by default) */}
          <Card>
            <details>
              <summary className="cursor-pointer font-semibold text-slate-700">
                📋 Picklist Items ({currentDriverLoad.pickListItems?.length || 0}) - Click to expand
              </summary>
              <div className="mt-4 max-h-64 overflow-y-auto">
                <table className="w-full text-sm">
                  <thead className="bg-slate-100 sticky top-0">
                    <tr>
                      <th className="text-left py-2 px-3">#</th>
                      <th className="text-left py-2 px-3">Item Name</th>
                      <th className="text-right py-2 px-3">Sell Qty</th>
                      <th className="text-right py-2 px-3">MRP</th>
                    </tr>
                  </thead>
                  <tbody>
                    {(currentDriverLoad.pickListItems || []).map((item, idx) => (
                      <tr key={idx} className="border-b">
                        <td className="py-2 px-3 text-slate-400">{idx + 1}</td>
                        <td className="py-2 px-3">{item.itemName}</td>
                        <td className="py-2 px-3 text-right font-medium">{item.sellQty || 0}</td>
                        <td className="py-2 px-3 text-right">{formatCurrency(item.mrp)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </details>
          </Card>
        </div>
      )}
      </>
      )}

      {/* ═══════════════════════════════════════════════════════════════════════════ */}
      {/* ASSIGNED LOADS SECTION - Shows all driver loads below the builder */}
      {/* ═══════════════════════════════════════════════════════════════════════════ */}
      <div className="mt-8 pt-8 border-t-4 border-slate-200">
        <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4 mb-6">
          <div>
            <h2 className="text-xl font-bold text-slate-800">📋 Assigned Driver Loads</h2>
            <p className="text-sm text-slate-500">View and manage all assigned loads</p>
          </div>
          <button 
            onClick={fetchAssignedLoads}
            className="px-3 py-1.5 text-sm bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors"
          >
            🔄 Refresh
          </button>
        </div>

        {/* Filter Tabs & Search */}
        <div className="flex flex-col md:flex-row md:items-center gap-4 mb-4">
          <div className="flex gap-2 flex-wrap">
            {[
              { key: 'today', label: '📅 Today' },
              { key: 'scheduled', label: '🗓️ Scheduled' },
              { key: 'Assigned', label: '🟢 Active' },
              { key: 'Completed', label: '✅ Completed' },
              { key: 'all', label: '📊 All' }
            ].map(tab => (
              <button
                key={tab.key}
                onClick={() => setAssignedLoadsFilter(tab.key)}
                className={`px-3 py-1.5 text-sm font-medium rounded-lg transition-colors ${
                  assignedLoadsFilter === tab.key
                    ? 'bg-blue-600 text-white'
                    : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
          <div className="flex-1 max-w-xs">
            <input
              type="text"
              placeholder="Search driver or load..."
              value={assignedLoadsSearch}
              onChange={(e) => {
                setAssignedLoadsSearch(e.target.value);
                // Debounced search would be better, but simple for now
              }}
              onKeyDown={(e) => e.key === 'Enter' && fetchAssignedLoads()}
              className="w-full px-3 py-2 border rounded-lg text-sm"
            />
          </div>
        </div>

        {/* Loads Table */}
        <Card>
          {loadingAssignedLoads ? (
            <Loading />
          ) : assignedLoads.length === 0 ? (
            <div className="text-center py-12 text-slate-400">
              <div className="text-5xl mb-4">📦</div>
              <p>No loads found for selected filter</p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="bg-slate-50 border-b">
                    <th className="text-left py-3 px-4 font-semibold text-slate-600">Load #</th>
                    <th className="text-left py-3 px-4 font-semibold text-slate-600">Driver</th>
                    <th className="text-left py-3 px-4 font-semibold text-slate-600">Scheduled For</th>
                    <th className="text-center py-3 px-4 font-semibold text-slate-600">Picklist</th>
                    <th className="text-center py-3 px-4 font-semibold text-slate-600">Manual</th>
                    <th className="text-center py-3 px-4 font-semibold text-slate-600">Counter Sales</th>
                    <th className="text-right py-3 px-4 font-semibold text-slate-600">Total Value</th>
                    <th className="text-center py-3 px-4 font-semibold text-slate-600">Status</th>
                    <th className="text-center py-3 px-4 font-semibold text-slate-600">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {assignedLoads.map((load) => (
                    <tr key={load._id} className="border-b hover:bg-slate-50">
                      <td className="py-3 px-4 font-medium text-blue-600">{load.loadNumber || 'N/A'}</td>
                      <td className="py-3 px-4">
                        {load.driverId?.name || load.driverName || '-'}
                        {load.driverId?.phone && (
                          <div className="text-xs text-slate-400">{load.driverId.phone}</div>
                        )}
                      </td>
                      <td className="py-3 px-4">
                        {formatDate(load.scheduledDate || load.loadDate)}
                        {load.scheduledDate && new Date(load.scheduledDate).toDateString() !== new Date().toDateString() && (
                          <div className="text-xs text-amber-600 font-medium">Future</div>
                        )}
                      </td>
                      <td className="py-3 px-4 text-center">
                        <span className="px-2 py-1 bg-slate-100 rounded text-xs font-medium">
                          {load.pickListItems?.length || 0}
                        </span>
                      </td>
                      <td className="py-3 px-4 text-center">
                        <span className="px-2 py-1 bg-amber-100 text-amber-700 rounded text-xs font-medium">
                          {load.manualProducts?.length || 0}
                        </span>
                      </td>
                      <td className="py-3 px-4 text-center">
                        <span className="px-2 py-1 bg-purple-100 text-purple-700 rounded text-xs font-medium">
                          {load.counterSaleOrders?.length || 0}
                        </span>
                      </td>
                      <td className="py-3 px-4 text-right font-medium">
                        {formatCurrency(load.totalValue || 0)}
                      </td>
                      <td className="py-3 px-4 text-center">
                        <span className={`px-2 py-1 text-xs font-medium rounded-full ${
                          load.status === 'Completed' 
                            ? 'bg-blue-100 text-blue-700'
                            : load.status === 'InProgress'
                            ? 'bg-yellow-100 text-yellow-700'
                            : 'bg-green-100 text-green-700'
                        }`}>
                          {load.status === 'InProgress' ? '🚗 In Progress' : 
                           load.status === 'Completed' ? '✅ Completed' : '🟢 Assigned'}
                        </span>
                      </td>
                      <td className="py-3 px-4">
                        <div className="flex items-center justify-center gap-1">
                          <button
                            onClick={() => handleViewLoadDetails(load)}
                            className="p-1.5 text-blue-600 hover:bg-blue-50 rounded transition-colors"
                            title="View Details"
                          >
                            👁️
                          </button>
                          {load.status !== 'Completed' && (
                            <>
                              <button
                                onClick={() => handleEditLoad(load)}
                                className="p-1.5 text-amber-600 hover:bg-amber-50 rounded transition-colors"
                                title="Edit / Continue Building"
                              >
                                ✏️
                              </button>
                              <button
                                onClick={() => handleCompleteLoad(load)}
                                className="p-1.5 text-green-600 hover:bg-green-50 rounded transition-colors"
                                title="Mark Complete"
                              >
                                ✅
                              </button>
                            </>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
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
                <h4 className="font-semibold text-blue-700 mb-2">📋 Picklist Info</h4>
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
                  📦 Picklist Items ({selectedViewLoad.pickListItems.length})
                </summary>
                <div className="p-3 max-h-48 overflow-y-auto">
                  <table className="w-full text-sm">
                    <thead className="bg-slate-100">
                      <tr>
                        <th className="text-left py-2 px-2">Item</th>
                        <th className="text-right py-2 px-2">Qty</th>
                        <th className="text-right py-2 px-2">MRP</th>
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
                  📦 Manual Products ({selectedViewLoad.manualProducts.length})
                </summary>
                <div className="p-3 max-h-48 overflow-y-auto">
                  <table className="w-full text-sm">
                    <thead className="bg-amber-50">
                      <tr>
                        <th className="text-left py-2 px-2">Party</th>
                        <th className="text-left py-2 px-2">Product</th>
                        <th className="text-right py-2 px-2">Qty</th>
                        <th className="text-right py-2 px-2">MRP</th>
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
                  🛒 Counter Sale Orders ({selectedViewLoad.counterSaleOrders.length})
                </summary>
                <div className="p-3 max-h-48 overflow-y-auto">
                  <table className="w-full text-sm">
                    <thead className="bg-purple-50">
                      <tr>
                        <th className="text-left py-2 px-2">Order #</th>
                        <th className="text-left py-2 px-2">Customer</th>
                        <th className="text-right py-2 px-2">Amount</th>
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
    </div>
  );
}
