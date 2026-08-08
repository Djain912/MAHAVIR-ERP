import { useState, useEffect, useRef } from 'react';
import Card from '../components/Card';
import Button from '../components/Button';
import Input from '../components/Input';
import Modal from '../components/Modal';
import Loading from '../components/Loading';
import * as wholesalerService from '../services/wholesalerService';
import * as wholesalerBillService from '../services/wholesalerBillService';

const WholesalerManagement = () => {
  const [activeTab, setActiveTab] = useState('wholesalers'); // 'wholesalers' or 'billing'
  const [wholesalers, setWholesalers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [showModal, setShowModal] = useState(false);
  const [editingWholesaler, setEditingWholesaler] = useState(null);
  const [searchTerm, setSearchTerm] = useState('');
  const [filter, setFilter] = useState({ active: true });
  const [pagination, setPagination] = useState({ page: 1, limit: 20, total: 0 });

  const [formData, setFormData] = useState({
    name: '',
    businessName: '',
    phone: '',
    email: '',
    address: '',
    city: '',
    state: '',
    pincode: '',
    gstNumber: '',
    creditLimit: 0,
    outstandingBalance: 0,
    active: true,
    notes: ''
  });

  // Billing tab state
  const [billData, setBillData] = useState({
    dispatches: [],
    totalAmount: 0,
    itemCount: 0
  });
  const [billFilters, setBillFilters] = useState({
    startDate: new Date().toLocaleDateString('en-CA'),
    endDate: new Date().toLocaleDateString('en-CA')
  });
  const [billDate, setBillDate] = useState(new Date().toISOString().split('T')[0]);
  const [selectedDispatches, setSelectedDispatches] = useState([]);
  const [generatingPDF, setGeneratingPDF] = useState(false);
  const wholesalerRequestRef = useRef(0);
  const billRequestRef = useRef(0);

  useEffect(() => {
    if (activeTab !== 'wholesalers') {
      wholesalerRequestRef.current += 1;
      return undefined;
    }
    const timer = setTimeout(fetchWholesalers, 300);
    return () => clearTimeout(timer);
  }, [searchTerm, filter, pagination.page, activeTab]);

  useEffect(() => {
    if (activeTab !== 'billing') {
      billRequestRef.current += 1;
      return undefined;
    }
    const timer = setTimeout(fetchBillData, 250);
    return () => clearTimeout(timer);
  }, [activeTab, billFilters.startDate, billFilters.endDate]);

  const fetchWholesalers = async () => {
    const requestId = ++wholesalerRequestRef.current;
    try {
      setLoading(true);
      const response = await wholesalerService.getAllWholesalers({
        search: searchTerm,
        ...filter,
        page: pagination.page,
        limit: pagination.limit
      });

      // Response structure: response.data = { success, message, data: [...], pagination }
      // Extract the actual wholesalers array from response.data.data
      const wholesalersArray = response.data?.data || response.data || [];
      if (requestId !== wholesalerRequestRef.current) return;
      setWholesalers(Array.isArray(wholesalersArray) ? wholesalersArray : []);
      
      // Extract pagination from response.data.pagination
      if (response.data?.pagination) {
        setPagination(response.data.pagination);
      }
    } catch (error) {
      if (requestId !== wholesalerRequestRef.current) return;
      console.error('Error fetching wholesalers:', error);
      alert('Failed to fetch wholesalers');
      setWholesalers([]);
    } finally {
      if (requestId === wholesalerRequestRef.current) {
        setLoading(false);
      }
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    
    // Client-side validation
    if (formData.pincode && !/^[0-9]{6}$/.test(formData.pincode)) {
      alert('Please provide a valid 6-digit pincode');
      return;
    }
    
    if (formData.gstNumber && !/^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z]{1}[1-9A-Z]{1}Z[0-9A-Z]{1}$/.test(formData.gstNumber)) {
      alert('Please provide a valid GST number (Format: 22AAAAA0000A1Z5)');
      return;
    }
    
    try {
      if (editingWholesaler) {
        await wholesalerService.updateWholesaler(editingWholesaler._id, formData);
        alert('Wholesaler updated successfully');
      } else {
        await wholesalerService.createWholesaler(formData);
        alert('Wholesaler created successfully');
      }
      
      setShowModal(false);
      resetForm();
      fetchWholesalers();
    } catch (error) {
      console.error('Error saving wholesaler:', error);
      const errorMessage = error.message || error.error || 'Failed to save wholesaler';
      alert(errorMessage);
    }
  };

  const handleEdit = (wholesaler) => {
    setEditingWholesaler(wholesaler);
    setFormData({
      name: wholesaler.name,
      businessName: wholesaler.businessName,
      phone: wholesaler.phone,
      email: wholesaler.email || '',
      address: wholesaler.address || '',
      city: wholesaler.city || '',
      state: wholesaler.state || '',
      pincode: wholesaler.pincode || '',
      gstNumber: wholesaler.gstNumber || '',
      creditLimit: wholesaler.creditLimit,
      outstandingBalance: wholesaler.outstandingBalance,
      active: wholesaler.active,
      notes: wholesaler.notes || ''
    });
    setShowModal(true);
  };

  const handleDelete = async (id) => {
    if (!window.confirm('Are you sure you want to delete this wholesaler?')) {
      return;
    }

    try {
      await wholesalerService.deleteWholesaler(id);
      alert('Wholesaler deleted successfully');
      fetchWholesalers();
    } catch (error) {
      console.error('Error deleting wholesaler:', error);
      alert('Failed to delete wholesaler');
    }
  };

  const resetForm = () => {
    setFormData({
      name: '',
      businessName: '',
      phone: '',
      email: '',
      address: '',
      city: '',
      state: '',
      pincode: '',
      gstNumber: '',
      creditLimit: 0,
      outstandingBalance: 0,
      active: true,
      notes: ''
    });
    setEditingWholesaler(null);
  };

  const handleChange = (e) => {
    const { name, value, type, checked } = e.target;
    setFormData(prev => ({
      ...prev,
      [name]: type === 'checkbox' ? checked : value
    }));
  };

  // Billing functions
  const fetchBillData = async () => {
    const requestId = ++billRequestRef.current;
    try {
      setLoading(true);
      const response = await wholesalerBillService.getAllWholesaleBillData(billFilters);
      if (requestId !== billRequestRef.current) return;
      
      // Handle response structure - api.js interceptor returns response.data
      const data = response.data || response;
      
      // Ensure dispatches is always an array
      const normalizedData = {
        dispatches: Array.isArray(data?.dispatches) ? data.dispatches : [],
        totalAmount: data?.totalAmount || 0,
        itemCount: data?.itemCount || 0
      };
      
      setBillData(normalizedData);
    } catch (error) {
      if (requestId !== billRequestRef.current) return;
      console.error('Error fetching bill data:', error);
      let errorMessage = 'Failed to fetch bill data';
      if (typeof error === 'string') {
        errorMessage = error;
      } else if (error?.message) {
        errorMessage += `: ${error.message}`;
      } else if (error?.error) {
        errorMessage += `: ${error.error}`;
      }
      
      alert(errorMessage);
      setBillData({ dispatches: [], totalAmount: 0, itemCount: 0 });
    } finally {
      if (requestId === billRequestRef.current) {
        setLoading(false);
      }
    }
  };

  const handleGenerateBill = async () => {
    if (!billDate) {
      alert('Please enter a bill date');
      return;
    }

    if (selectedDispatches.length === 0 && !billFilters.startDate && !billFilters.endDate) {
      alert('Please select dispatches or specify a date range');
      return;
    }

    try {
      setGeneratingPDF(true);
      const response = await wholesalerBillService.generateAllWholesaleBill({
        billDate,
        startDate: billFilters.startDate,
        endDate: billFilters.endDate,
        dispatchIds: selectedDispatches
      });

      // Create blob and download
      const blob = new Blob([response], { type: 'application/pdf' });
      const url = window.URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.setAttribute('download', `wholesale-bill-${billDate}.pdf`);
      document.body.appendChild(link);
      link.click();
      link.parentNode.removeChild(link);
      window.URL.revokeObjectURL(url);

      alert('Bill generated successfully!');
    } catch (error) {
      console.error('Error generating bill:', error);
      alert('Failed to generate bill');
    } finally {
      setGeneratingPDF(false);
    }
  };

  const handleDispatchSelection = (dispatchId) => {
    setSelectedDispatches(prev => {
      if (prev.includes(dispatchId)) {
        return prev.filter(id => id !== dispatchId);
      } else {
        return [...prev, dispatchId];
      }
    });
  };

  if (loading && wholesalers.length === 0 && billData.dispatches.length === 0) {
    return <Loading />;
  }

  return (
    <div className="min-h-screen bg-slate-50 space-y-3 p-4">
        {/* Header */}
        <div className="flex justify-between items-center mb-3 pb-3 border-b border-slate-200">
          <h1 className="text-xl font-bold text-slate-800"><span className="text-indigo-600 mr-1.5">■</span>Wholesaler Management</h1>
          <div className="text-sm text-slate-500">{new Date().toLocaleDateString('en-IN')}</div>
        </div>
        
        {/* Tab Navigation */}
        {/* <div className="mb-3">
          <div className="border-b-2 border-gray-400">
            <nav className="flex gap-2">
              <button
                onClick={() => setActiveTab('wholesalers')}
                className={`px-3 py-1.5 text-xs font-bold uppercase border-t-2 border-l-2 border-r-2 border-gray-400 ${
                  activeTab === 'wholesalers'
                    ? 'bg-gray-200 text-gray-900 border-b-2 border-b-white -mb-0.5'
                    : 'bg-white text-gray-600 border-b-2 border-b-gray-400'
                }`}
              >
                WHOLESALERS
              </button>
              <button
                onClick={() => setActiveTab('billing')}
                className={`px-3 py-1.5 text-xs font-bold uppercase border-t-2 border-l-2 border-r-2 border-gray-400 ${
                  activeTab === 'billing'
                    ? 'bg-gray-200 text-gray-900 border-b-2 border-b-white -mb-0.5'
                    : 'bg-white text-gray-600 border-b-2 border-b-gray-400'
                }`}
              >
                BILL GENERATION
              </button>
            </nav>
          </div>
        </div> */}

        {/* Wholesalers Tab Content */}
        {activeTab === 'wholesalers' && (
          <>
            {/* Add Button */}
            <div className="mb-3">
              <button
                onClick={() => {
                  resetForm();
                  setShowModal(true);
                }}
                className="px-3 py-1.5 bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold uppercase rounded-lg shadow-sm"
              >
                ADD WHOLESALER
              </button>
            </div>

            {/* Filters */}
            <div className="mb-3">
              <div className="bg-white border border-slate-200 rounded-lg shadow-sm px-3 py-2">
                <div className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider mb-2">Filters</div>
                <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-500 uppercase tracking-wider mb-1">Search</label>
                    <input
                      type="text"
                      placeholder="Search..."
                      value={searchTerm}
                      onChange={(e) => setSearchTerm(e.target.value)}
                      className="w-full px-2 py-1 border border-slate-200 rounded-lg focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 text-xs"
                    />
                  </div>
                  
                  {/* <div>
                    <label className="block text-xs font-bold text-gray-700 mb-1 uppercase">Status</label>
                    <select
                      className="w-full px-2 py-1 border border-gray-400 text-xs bg-white"
                      value={filter.active === undefined ? 'all' : filter.active}
                      onChange={(e) => {
                        const value = e.target.value;
                        setFilter({ 
                          ...filter, 
                          active: value === 'all' ? undefined : value === 'true' 
                        });
                      }}
                    >
                      <option value="all">All</option>
                      <option value="true">Active</option>
                      <option value="false">Inactive</option>
                    </select>
                  </div> */}
                </div>
              </div>
            </div>

            {/* Wholesalers Table */}
            <div className="overflow-x-auto">
              <table className="min-w-full divide-y divide-slate-200">
              <thead className="bg-gradient-to-r from-slate-50 to-slate-100 border-b-2 border-slate-200">
                <tr>
                  <th className="px-6 py-3 text-left text-[11px] font-semibold text-slate-500 uppercase tracking-wider">
                    Business Name
                  </th>
                  <th className="px-6 py-3 text-left text-[11px] font-semibold text-slate-500 uppercase tracking-wider">
                    Contact Person
                  </th>
                  <th className="px-6 py-3 text-left text-[11px] font-semibold text-slate-500 uppercase tracking-wider">
                    Phone
                  </th>
                  <th className="px-6 py-3 text-left text-[11px] font-semibold text-slate-500 uppercase tracking-wider">
                    Location
                  </th>
                  {/* <th className="px-6 py-3 text-left text-xs font-medium text-slate-500 uppercase tracking-wider">
                    Credit Limit
                  </th>
                  <th className="px-6 py-3 text-left text-xs font-medium text-slate-500 uppercase tracking-wider">
                    Outstanding
                  </th>
                  <th className="px-6 py-3 text-left text-xs font-medium text-slate-500 uppercase tracking-wider">
                    Status
                  </th> */}
                  <th className="px-6 py-3 text-left text-[11px] font-semibold text-slate-500 uppercase tracking-wider">
                    Actions
                  </th>
                </tr>
              </thead>
              <tbody className="bg-white divide-y divide-slate-200">
                {wholesalers.map((wholesaler) => (
                  <tr key={wholesaler._id} className="hover:bg-indigo-50/40">
                    <td className="px-6 py-4 whitespace-nowrap">
                      <div className="text-sm font-medium text-slate-800">{wholesaler.businessName}</div>
                      {wholesaler.gstNumber && (
                        <div className="text-xs text-slate-500">GST: {wholesaler.gstNumber}</div>
                      )}
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap text-sm text-slate-800">
                      {wholesaler.name}
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap text-sm text-slate-800">
                      {wholesaler.phone}
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap text-sm text-slate-800">
                      {wholesaler.city ? `${wholesaler.city}, ${wholesaler.state}` : '-'}
                    </td>
                    {/* <td className="px-6 py-4 whitespace-nowrap text-sm text-slate-800">
                      ₹{wholesaler.creditLimit.toLocaleString()}
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap">
                      <span className={`text-sm font-medium ${
                        wholesaler.outstandingBalance > 0 ? 'text-rose-600' : 'text-emerald-600'
                      }`}>
                        ₹{wholesaler.outstandingBalance.toLocaleString()}
                      </span>
                    </td> */}
                    {/* <td className="px-6 py-4 whitespace-nowrap">
                      <span className={`px-2 inline-flex text-xs leading-5 font-semibold rounded-full ${
                        wholesaler.active 
                          ? 'bg-emerald-100 text-emerald-800' 
                          : 'bg-rose-100 text-rose-800'
                      }`}>
                        {wholesaler.active ? 'Active' : 'Inactive'}
                      </span>
                    </td> */}
                    <td className="px-6 py-4 whitespace-nowrap text-sm font-medium gap-2 flex">
                      <button
                        onClick={() => handleEdit(wholesaler)}
                        className="text-slate-600 hover:text-slate-900"
                      >
                        Edit
                      </button>
                      <button
                        onClick={() => handleDelete(wholesaler._id)}
                        className="text-rose-600 hover:text-rose-900"
                      >
                        Delete
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>

              {wholesalers.length === 0 && (
                <tr>
                  <td colSpan="8" className="px-6 py-8 text-center text-slate-500">
                    No wholesalers found
                  </td>
                </tr>
              )}
            </div>

            {/* Pagination */}
            {pagination.pages > 1 && (
              <div className="flex justify-between items-center mt-4 pt-4 border-t border-slate-200 px-6">
                <div className="text-sm text-slate-600">
                  Showing page {pagination.page} of {pagination.pages} ({pagination.total} total)
                </div>
                <div className="gap-2 flex">
                  <Button
                    variant="outline"
                    disabled={pagination.page === 1}
                    onClick={() => setPagination({ ...pagination, page: pagination.page - 1 })}
                  >
                    Previous
                  </Button>
                  <Button
                    variant="outline"
                    disabled={pagination.page === pagination.pages}
                    onClick={() => setPagination({ ...pagination, page: pagination.page + 1 })}
                  >
                    Next
                  </Button>
                </div>
              </div>
            )}
          </>
        )}

        {/* Billing Tab Content */}
        {activeTab === 'billing' && (
          <>
            {/* Bill Date and Filters */}
            <Card>
              <h2 className="text-lg font-semibold mb-4">Bill Generation</h2>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <Input
                  label="Bill Date *"
                  type="date"
                  value={billDate}
                  onChange={(e) => setBillDate(e.target.value)}
                  required
                />
                <Input
                  label="Start Date (Filter)"
                  type="date"
                  value={billFilters.startDate}
                  onChange={(e) => setBillFilters({ ...billFilters, startDate: e.target.value })}
                />
                <Input
                  label="End Date (Filter)"
                  type="date"
                  value={billFilters.endDate}
                  onChange={(e) => setBillFilters({ ...billFilters, endDate: e.target.value })}
                />
              </div>
              <div className="mt-4">
                <p className="text-sm text-slate-600">
                  * Bill Date: The date that will appear on the PDF bill (can be any date)
                </p>
                <p className="text-sm text-slate-600">
                  * Date Filters: Select date range to filter wholesale dispatches
                </p>
              </div>
            </Card>

            {/* Summary */}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <Card>
                <div className="text-sm text-slate-600">Total Dispatches</div>
                <div className="text-2xl font-bold text-slate-800">{billData.dispatches?.length || 0}</div>
              </Card>
              <Card>
                <div className="text-sm text-slate-600">Total Items</div>
                <div className="text-2xl font-bold text-slate-800">{billData.itemCount || 0}</div>
              </Card>
              <Card>
                <div className="text-sm text-slate-600">Total Amount</div>
                <div className="text-2xl font-bold text-emerald-600">
                  ₹{(billData.totalAmount || 0).toFixed(2)}
                </div>
              </Card>
            </div>

            {/* Dispatches Table */}
            <Card>
              <div className="flex justify-between items-center mb-4">
                <h3 className="text-lg font-semibold">Wholesale Dispatches</h3>
                <Button
                  onClick={handleGenerateBill}
                  disabled={generatingPDF || billData.dispatches?.length === 0}
                >
                  {generatingPDF ? 'Generating...' : '📄 Generate PDF Bill'}
                </Button>
              </div>

              {loading ? (
                <Loading />
              ) : billData.dispatches?.length === 0 ? (
                <div className="text-center py-8 text-slate-500">
                  No wholesale dispatches found for the selected criteria
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full">
                    <thead className="bg-gradient-to-r from-slate-50 to-slate-100 border-b-2 border-slate-200">
                      <tr>
                        <th className="px-4 py-3 text-left text-[11px] font-semibold text-slate-500 uppercase tracking-wider">
                          <input
                            type="checkbox"
                            onChange={(e) => {
                              if (e.target.checked) {
                                setSelectedDispatches(billData.dispatches.map(d => d._id));
                              } else {
                                setSelectedDispatches([]);
                              }
                            }}
                            checked={selectedDispatches.length === billData.dispatches?.length}
                          />
                        </th>
                        <th className="px-4 py-3 text-left text-[11px] font-semibold text-slate-500 uppercase tracking-wider">Date</th>
                        <th className="px-4 py-3 text-left text-[11px] font-semibold text-slate-500 uppercase tracking-wider">Driver</th>
                        <th className="px-4 py-3 text-left text-[11px] font-semibold text-slate-500 uppercase tracking-wider">Vehicle</th>
                        <th className="px-4 py-3 text-left text-[11px] font-semibold text-slate-500 uppercase tracking-wider">Items</th>
                        <th className="px-4 py-3 text-left text-[11px] font-semibold text-slate-500 uppercase tracking-wider">Amount</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200">
                      {billData.dispatches?.map((dispatch) => (
                        <tr key={dispatch._id} className="hover:bg-indigo-50/40">
                          <td className="px-4 py-3">
                            <input
                              type="checkbox"
                              checked={selectedDispatches.includes(dispatch._id)}
                              onChange={() => handleDispatchSelection(dispatch._id)}
                            />
                          </td>
                          <td className="px-4 py-3 text-sm">
                            {new Date(dispatch.date).toLocaleDateString('en-IN')}
                          </td>
                          <td className="px-4 py-3 text-sm">{dispatch.driverId?.name || 'N/A'}</td>
                          <td className="px-4 py-3 text-sm">{dispatch.driverId?.vehicleNumber || 'N/A'}</td>
                          <td className="px-4 py-3 text-sm">{dispatch.items?.length || 0}</td>
                          <td className="px-4 py-3 text-sm font-semibold text-emerald-600">
                            ₹{(dispatch.totalAmount || 0).toFixed(2)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </Card>
          </>
        )}

        {/* Add/Edit Modal */}
        <Modal
          isOpen={showModal}
          onClose={() => {
            setShowModal(false);
            resetForm();
          }}
          title={editingWholesaler ? 'Edit Wholesaler' : 'Add New Wholesaler'}
        >
          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <Input
                label="Contact Person Name *"
                name="name"
                value={formData.name}
                onChange={handleChange}
                required
              />

              <Input
                label="Business Name *"
                name="businessName"
                value={formData.businessName}
                onChange={handleChange}
                required
              />

              <Input
                label="Phone *"
                name="phone"
                value={formData.phone}
                onChange={handleChange}
                required
                maxLength={10}
              />

              <Input
                label="Email"
                name="email"
                type="email"
                value={formData.email}
                onChange={handleChange}
              />

              <Input
                label="Address"
                name="address"
                value={formData.address}
                onChange={handleChange}
              />

              <Input
                label="City"
                name="city"
                value={formData.city}
                onChange={handleChange}
              />

              <Input
                label="State"
                name="state"
                value={formData.state}
                onChange={handleChange}
              />

              <Input
                label="Pincode"
                name="pincode"
                value={formData.pincode}
                onChange={handleChange}
                maxLength={6}
                pattern="[0-9]{6}"
                placeholder="6 digits (e.g., 110001)"
              />

              <Input
                label="GST Number"
                name="gstNumber"
                value={formData.gstNumber}
                onChange={handleChange}
                maxLength={15}
                placeholder="22AAAAA0000A1Z5 (optional)"
              />

              <Input
                label="Credit Limit *"
                name="creditLimit"
                type="number"
                value={formData.creditLimit}
                onChange={handleChange}
                required
                min={0}
              />

              <Input
                label="Outstanding Balance"
                name="outstandingBalance"
                type="number"
                value={formData.outstandingBalance}
                onChange={handleChange}
                min={0}
              />
            </div>

            <div>
              <label className="block text-[11px] font-semibold text-slate-500 uppercase tracking-wider mb-1">Notes</label>
              <textarea
                name="notes"
                value={formData.notes}
                onChange={handleChange}
                rows={3}
                className="w-full px-3 py-2 border border-slate-200 rounded-lg focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
                maxLength={500}
              />
            </div>

            <div className="flex items-center">
              <input
                type="checkbox"
                name="active"
                checked={formData.active}
                onChange={handleChange}
                className="h-4 w-4 text-indigo-600 rounded focus:ring-indigo-500"
              />
              <label className="ml-2 text-sm text-slate-700">Active</label>
            </div>

            <div className="flex justify-end gap-3">
              <Button
                type="button"
                variant="outline"
                onClick={() => {
                  setShowModal(false);
                  resetForm();
                }}
              >
                Cancel
              </Button>
              <Button type="submit">
                {editingWholesaler ? 'Update' : 'Create'} Wholesaler
              </Button>
            </div>
          </form>
        </Modal>
      </div>
  );
};

export default WholesalerManagement;
