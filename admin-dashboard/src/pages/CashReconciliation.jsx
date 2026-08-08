import { useState, useEffect, useRef } from 'react';
import Card from '../components/Card';
import Button from '../components/Button';
import Input from '../components/Input';
import Modal from '../components/Modal';
import Loading from '../components/Loading';
import * as cashCollectionService from '../services/cashCollectionService';
import * as driverService from '../services/driverService';

const CashReconciliation = () => {
  const [collections, setCollections] = useState([]);
  const [drivers, setDrivers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [showDetailsModal, setShowDetailsModal] = useState(false);
  const [selectedCollection, setSelectedCollection] = useState(null);
  const [filter, setFilter] = useState({ status: '', driverId: '' });
  const [pagination, setPagination] = useState({ page: 1, limit: 20, total: 0 });
  const collectionRequestRef = useRef(0);

  const DENOMINATION_VALUES = [2000, 500, 200, 100, 50, 20, 10, 5, 2, 1];

  useEffect(() => {
    loadDrivers();
  }, []);

  useEffect(() => {
    fetchCollections();
  }, [filter, pagination.page]);

  const loadDrivers = async () => {
    try {
      const driversData = await driverService.getAllDrivers({ active: true });
      setDrivers(Array.isArray(driversData) ? driversData : (driversData?.data || []));
    } catch (error) {
      console.error('Error fetching drivers:', error);
      setDrivers([]);
    }
  };

  const fetchCollections = async () => {
    const requestId = ++collectionRequestRef.current;
    try {
      setLoading(true);
      const collectionsData = await cashCollectionService.getAllCashCollections({
        ...filter,
        page: pagination.page,
        limit: pagination.limit
      });
      if (requestId !== collectionRequestRef.current) return;

      setCollections(collectionsData.data || []);
      if (collectionsData.pagination) {
        setPagination(collectionsData.pagination);
      }
    } catch (error) {
      if (requestId !== collectionRequestRef.current) return;
      console.error('Error fetching data:', error);
      alert('Failed to fetch cash collections');
    } finally {
      if (requestId === collectionRequestRef.current) setLoading(false);
    }
  };

  const handleViewDetails = (collection) => {
    setSelectedCollection(collection);
    setShowDetailsModal(true);
  };

  const handleVerify = async (collectionId, notes = '') => {
    if (!window.confirm('Are you sure you want to verify this cash collection?')) {
      return;
    }

    try {
      await cashCollectionService.verifyCashCollection(collectionId, notes);
      alert('Cash collection verified successfully');
      fetchCollections();
      setShowDetailsModal(false);
    } catch (error) {
      console.error('Error verifying collection:', error);
      alert('Failed to verify cash collection');
    }
  };

  const handleReconcile = async (collectionId, notes = '') => {
    if (!window.confirm('Are you sure you want to reconcile this cash collection?')) {
      return;
    }

    try {
      await cashCollectionService.reconcileCashCollection(collectionId, notes);
      alert('Cash collection reconciled successfully');
      fetchCollections();
      setShowDetailsModal(false);
    } catch (error) {
      console.error('Error reconciling collection:', error);
      alert('Failed to reconcile cash collection');
    }
  };

  const getStatusBadge = (status) => {
    const styles = {
      Submitted: 'bg-amber-100 text-amber-800',
      Verified: 'bg-slate-100 text-slate-800',
      Reconciled: 'bg-emerald-100 text-emerald-800'
    };

    return (
      <span className={`px-2 py-1 inline-flex text-xs leading-5 font-semibold rounded-full ${styles[status]}`}>
        {status}
      </span>
    );
  };

  const getVarianceColor = (variance) => {
    if (variance === 0) return 'text-emerald-600';
    if (Math.abs(variance) < 100) return 'text-amber-500';
    return 'text-rose-600';
  };

  if (loading && collections.length === 0) {
    return <Loading />;
  }

  return (
    <div className="space-y-6 bg-slate-50 min-h-screen">
        {/* Header */}
        <div className="flex justify-between items-center border-b border-slate-200 pb-4">
          <h1 className="text-2xl font-bold text-slate-800"><span className="text-indigo-600 mr-1.5">■</span>Cash Reconciliation</h1>
        </div>

        {/* Filters */}
        <div className="mb-6">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3 items-end">
            <div>
              <label className="block text-[11px] font-semibold text-slate-500 uppercase tracking-wider mb-1">Driver</label>
              <select
                className="w-full px-3 py-2 border border-slate-200 rounded-lg text-sm focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 bg-white"
                value={filter.driverId}
                onChange={(e) => {
                  setFilter({ ...filter, driverId: e.target.value });
                  setPagination(current => ({ ...current, page: 1 }));
                }}
              >
                <option value="">All Drivers</option>
                {drivers.map(driver => (
                  <option key={driver._id} value={driver._id}>{driver.name}</option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-[11px] font-semibold text-slate-500 uppercase tracking-wider mb-1">Status</label>
              <select
                className="w-full px-3 py-2 border border-slate-200 rounded-lg text-sm focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 bg-white"
                value={filter.status}
                onChange={(e) => {
                  setFilter({ ...filter, status: e.target.value });
                  setPagination(current => ({ ...current, page: 1 }));
                }}
              >
                <option value="">All Status</option>
                <option value="Submitted">Submitted</option>
                <option value="Verified">Verified</option>
                <option value="Reconciled">Reconciled</option>
              </select>
            </div>

            <div>
              <label className="block text-[11px] font-semibold text-slate-500 uppercase tracking-wider mb-1 invisible">Action</label>
              <button
                onClick={fetchData}
                className="w-full px-3 py-2 bg-indigo-600 text-white rounded-lg text-sm hover:bg-indigo-700 shadow-sm"
              >
                Refresh
              </button>
            </div>
          </div>
        </div>

        {/* Collections Table */}
        <Card>
          <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-slate-200">
              <thead className="bg-gradient-to-r from-slate-50 to-slate-100 border-b-2 border-slate-200">
                <tr>
                  <th className="px-6 py-3 text-left text-[11px] font-semibold text-slate-500 uppercase tracking-wider">
                    Date
                  </th>
                  <th className="px-6 py-3 text-left text-[11px] font-semibold text-slate-500 uppercase tracking-wider">
                    Driver
                  </th>
                  <th className="px-6 py-3 text-left text-[11px] font-semibold text-slate-500 uppercase tracking-wider">
                    Expected Cash
                  </th>
                  <th className="px-6 py-3 text-left text-[11px] font-semibold text-slate-500 uppercase tracking-wider">
                    Collected Cash
                  </th>
                  <th className="px-6 py-3 text-left text-[11px] font-semibold text-slate-500 uppercase tracking-wider">
                    Variance
                  </th>
                  <th className="px-6 py-3 text-left text-[11px] font-semibold text-slate-500 uppercase tracking-wider">
                    Status
                  </th>
                  <th className="px-6 py-3 text-left text-[11px] font-semibold text-slate-500 uppercase tracking-wider">
                    Actions
                  </th>
                </tr>
              </thead>
              <tbody className="bg-white divide-y divide-slate-200">
                {collections.map((collection) => (
                  <tr key={collection._id} className="hover:bg-indigo-50/40">
                    <td className="px-6 py-4 whitespace-nowrap text-sm text-slate-800">
                      {new Date(collection.collectionDate).toLocaleDateString()}
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap">
                      <div className="text-sm font-medium text-slate-800">
                        {collection.driverId?.name || 'N/A'}
                      </div>
                      <div className="text-xs text-slate-500">
                        {collection.driverId?.phone || 'N/A'}
                      </div>
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap text-sm text-slate-800">
                      ₹{collection.expectedCash.toLocaleString()}
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap text-sm font-medium text-slate-800">
                      ₹{collection.totalCashCollected.toLocaleString()}
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap">
                      <span className={`text-sm font-bold ${getVarianceColor(collection.variance)}`}>
                        {collection.variance >= 0 ? '+' : ''}₹{collection.variance.toLocaleString()}
                      </span>
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap">
                      {getStatusBadge(collection.status)}
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap text-sm flex gap-2">
                      <button
                        onClick={() => handleViewDetails(collection)}
                        className="text-indigo-600 hover:text-indigo-700 font-medium"
                      >
                        View
                      </button>
                      {collection.status === 'Submitted' && (
                        <button
                          onClick={() => handleVerify(collection._id)}
                          className="text-emerald-600 hover:text-emerald-900"
                        >
                          Verify
                        </button>
                      )}
                      {collection.status === 'Verified' && (
                        <button
                          onClick={() => handleReconcile(collection._id)}
                          className="text-purple-600 hover:text-purple-900"
                        >
                          Reconcile
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>

            {collections.length === 0 && (
              <div className="text-center py-8 text-slate-500">
                No cash collections found
              </div>
            )}
          </div>

          {/* Pagination */}
          {pagination.pages > 1 && (
            <div className="flex justify-between items-center mt-4 pt-4 border-t border-slate-200">
              <div className="text-sm text-slate-700">
                Page {pagination.page} of {pagination.pages} ({pagination.total} total)
              </div>
              <div className="flex gap-2">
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
        </Card>

        {/* Details Modal */}
        <Modal
          isOpen={showDetailsModal}
          onClose={() => setShowDetailsModal(false)}
          title="Cash Collection Details"
        >
          {selectedCollection && (
            <div className="space-y-6">
              {/* Driver and Date Info */}
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <p className="text-sm text-slate-500">Driver</p>
                  <p className="font-medium text-slate-800">{selectedCollection.driverId?.name}</p>
                  <p className="text-sm text-slate-500">{selectedCollection.driverId?.phone}</p>
                </div>
                <div>
                  <p className="text-sm text-slate-500">Collection Date</p>
                  <p className="font-medium text-slate-800">
                    {new Date(selectedCollection.collectionDate).toLocaleDateString()}
                  </p>
                </div>
              </div>

              {/* Cash Summary */}
              <div className="bg-slate-50 p-4 rounded-xl">
                <div className="grid grid-cols-3 gap-4 text-center">
                  <div>
                    <p className="text-sm text-slate-500">Expected</p>
                    <p className="text-lg font-bold text-slate-800">
                      ₹{selectedCollection.expectedCash.toLocaleString()}
                    </p>
                  </div>
                  <div>
                    <p className="text-sm text-slate-500">Collected</p>
                    <p className="text-lg font-bold text-slate-800">
                      ₹{selectedCollection.totalCashCollected.toLocaleString()}
                    </p>
                  </div>
                  <div>
                    <p className="text-sm text-slate-500">Variance</p>
                    <p className={`text-lg font-bold ${getVarianceColor(selectedCollection.variance)}`}>
                      {selectedCollection.variance >= 0 ? '+' : ''}₹{selectedCollection.variance.toLocaleString()}
                    </p>
                  </div>
                </div>
              </div>

              {/* Denominations Breakdown */}
              <div>
                <h3 className="font-semibold text-slate-800 mb-3">Cash Denominations</h3>
                <div className="overflow-x-auto">
                  <table className="min-w-full divide-y divide-slate-200">
                    <thead className="bg-gradient-to-r from-slate-50 to-slate-100 border-b-2 border-slate-200">
                      <tr>
                        <th className="px-4 py-2 text-left text-[11px] font-semibold text-slate-500 uppercase tracking-wider">
                          Denomination
                        </th>
                        <th className="px-4 py-2 text-center text-[11px] font-semibold text-slate-500 uppercase tracking-wider">
                          Count
                        </th>
                        <th className="px-4 py-2 text-right text-[11px] font-semibold text-slate-500 uppercase tracking-wider">
                          Total
                        </th>
                      </tr>
                    </thead>
                    <tbody className="bg-white divide-y divide-slate-200">
                      {selectedCollection.denominations
                        .filter(d => d.noteCount > 0)
                        .sort((a, b) => b.noteValue - a.noteValue)
                        .map((denom, idx) => (
                          <tr key={idx}>
                            <td className="px-4 py-2 text-sm text-slate-800">
                              ₹{denom.noteValue}
                            </td>
                            <td className="px-4 py-2 text-sm text-center text-slate-800">
                              {denom.noteCount}
                            </td>
                            <td className="px-4 py-2 text-sm text-right font-medium text-slate-800">
                              ₹{denom.totalValue.toLocaleString()}
                            </td>
                          </tr>
                        ))}
                    </tbody>
                    <tfoot className="bg-gradient-to-r from-slate-50 to-slate-100">
                      <tr>
                        <td colSpan="2" className="px-4 py-2 text-sm font-bold text-slate-800">
                          Total Cash Collected
                        </td>
                        <td className="px-4 py-2 text-sm font-bold text-right text-slate-800">
                          ₹{selectedCollection.totalCashCollected.toLocaleString()}
                        </td>
                      </tr>
                    </tfoot>
                  </table>
                </div>
              </div>

              {/* Notes */}
              {selectedCollection.notes && (
                <div>
                  <h3 className="font-semibold text-slate-800 mb-2">Notes</h3>
                  <p className="text-sm text-slate-700 whitespace-pre-line bg-slate-50 p-3 rounded-xl">
                    {selectedCollection.notes}
                  </p>
                </div>
              )}

              {/* Status and Actions */}
              <div className="flex justify-between items-center border-t border-slate-200 pt-4">
                <div>
                  <p className="text-sm text-slate-500">Status</p>
                  {getStatusBadge(selectedCollection.status)}
                </div>
                <div className="flex gap-3">
                  {selectedCollection.status === 'Submitted' && (
                    <Button onClick={() => handleVerify(selectedCollection._id)}>
                      Verify Collection
                    </Button>
                  )}
                  {selectedCollection.status === 'Verified' && (
                    <Button onClick={() => handleReconcile(selectedCollection._id)}>
                      Reconcile Collection
                    </Button>
                  )}
                  <Button variant="outline" onClick={() => setShowDetailsModal(false)}>
                    Close
                  </Button>
                </div>
              </div>
            </div>
          )}
        </Modal>
      </div>
  );
};

export default CashReconciliation;
