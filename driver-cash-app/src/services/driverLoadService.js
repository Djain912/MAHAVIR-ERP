import api from './api';

/**
 * Get driver's loads for TODAY (based on scheduledDate)
 * This is what driver sees when they open the app
 */
export const getDriverTodayLoads = async (driverId) => {
  try {
    // Get today's date in IST (local time for India)
    const now = new Date();
    const istOffset = 5.5 * 60; // IST is UTC+5:30
    const istNow = new Date(now.getTime() + (istOffset * 60 * 1000));
    const year = istNow.getUTCFullYear();
    const month = String(istNow.getUTCMonth() + 1).padStart(2, '0');
    const day = String(istNow.getUTCDate()).padStart(2, '0');
    const today = `${year}-${month}-${day}`; // YYYY-MM-DD in IST
    
    console.log('[DriverLoadService] Fetching loads for date:', today);
    
    const response = await api.get(`/driver-loads/driver/${driverId}/today`, {
      params: { date: today }
    });
    return response.data;
  } catch (error) {
    console.error('Error fetching today\'s loads:', error);
    throw error;
  }
};

/**
 * Get driver's current active load (legacy - still useful)
 */
export const getDriverCurrentLoad = async (driverId) => {
  try {
    const response = await api.get(`/driver-loads/driver/${driverId}/current`);
    return response.data;
  } catch (error) {
    console.error('Error fetching driver load:', error);
    throw error;
  }
};

/**
 * Get driver load by ID
 */
export const getDriverLoadById = async (loadId) => {
  try {
    const response = await api.get(`/driver-loads/${loadId}`);
    return response.data;
  } catch (error) {
    console.error('Error fetching driver load by ID:', error);
    throw error;
  }
};

/**
 * Start driver load (mark as InProgress)
 */
export const startDriverLoad = async (loadId) => {
  try {
    const response = await api.post(`/driver-loads/${loadId}/start`);
    return response.data;
  } catch (error) {
    console.error('Error starting driver load:', error);
    throw error;
  }
};

/**
 * Complete driver load
 */
export const completeDriverLoad = async (loadId) => {
  try {
    const response = await api.post(`/driver-loads/${loadId}/complete`);
    return response.data;
  } catch (error) {
    console.error('Error completing driver load:', error);
    throw error;
  }
};

/**
 * Update delivery status for manual product
 */
export const updateManualProductStatus = async (loadId, productIndex, status) => {
  try {
    const response = await api.patch(`/driver-loads/${loadId}/manual-products/${productIndex}/status`, { status });
    return response.data;
  } catch (error) {
    console.error('Error updating manual product status:', error);
    throw error;
  }
};

export default {
  getDriverTodayLoads,
  getDriverCurrentLoad,
  getDriverLoadById,
  startDriverLoad,
  completeDriverLoad,
  updateManualProductStatus,
};
