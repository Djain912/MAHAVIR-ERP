/**
 * Loader Controller
 * CRUD operations for loaders
 */

import Loader from '../models/Loader.js';

/**
 * Get all loaders
 * GET /api/loaders
 */
export const getAllLoaders = async (req, res) => {
  try {
    const { active } = req.query;
    const query = {};
    if (active !== undefined) {
      query.active = active === 'true';
    }
    
    const loaders = await Loader.find(query).sort({ name: 1 }).lean();
    
    res.json({
      success: true,
      data: loaders,
      count: loaders.length
    });
  } catch (error) {
    console.error('Error fetching loaders:', error);
    res.status(500).json({ success: false, error: error.message });
  }
};

/**
 * Get single loader
 * GET /api/loaders/:id
 */
export const getLoaderById = async (req, res) => {
  try {
    const loader = await Loader.findById(req.params.id).lean();
    if (!loader) {
      return res.status(404).json({ success: false, error: 'Loader not found' });
    }
    res.json({ success: true, data: loader });
  } catch (error) {
    console.error('Error fetching loader:', error);
    res.status(500).json({ success: false, error: error.message });
  }
};

/**
 * Create new loader
 * POST /api/loaders
 */
export const createLoader = async (req, res) => {
  try {
    const { name, phone, shiftCount, salary, salaryType, monthlySalary, dailyWage, address, emergencyContact, remarks } = req.body;
    
    // Check if phone already exists
    const existing = await Loader.findOne({ phone });
    if (existing) {
      return res.status(400).json({ success: false, error: 'Phone number already registered' });
    }
    
    const loader = new Loader({
      name,
      phone,
      shiftCount: shiftCount || 2,
      salaryType: salaryType || 'monthly',
      monthlySalary: monthlySalary || salary || 8000,
      salary: monthlySalary || salary || 8000,
      dailyWage: dailyWage || 0,
      address,
      emergencyContact,
      remarks
    });
    
    await loader.save();
    
    res.status(201).json({ success: true, data: loader });
  } catch (error) {
    console.error('Error creating loader:', error);
    res.status(400).json({ success: false, error: error.message });
  }
};

/**
 * Update loader
 * PUT /api/loaders/:id
 */
export const updateLoader = async (req, res) => {
  try {
    const { name, phone, shiftCount, salary, salaryType, monthlySalary, dailyWage, sundayWorking, active, address, emergencyContact, remarks } = req.body;
    
    const updateData = { name, phone, shiftCount, active, address, emergencyContact, remarks };
    if (sundayWorking !== undefined) updateData.sundayWorking = sundayWorking;
    if (salaryType) updateData.salaryType = salaryType;
    if (monthlySalary !== undefined) {
      updateData.monthlySalary = monthlySalary;
      updateData.salary = monthlySalary;
    } else if (salary !== undefined) {
      updateData.salary = salary;
      updateData.monthlySalary = salary;
    }
    if (dailyWage !== undefined) updateData.dailyWage = dailyWage;
    
    const loader = await Loader.findByIdAndUpdate(
      req.params.id,
      updateData,
      { new: true, runValidators: true }
    );
    
    if (!loader) {
      return res.status(404).json({ success: false, error: 'Loader not found' });
    }
    
    res.json({ success: true, data: loader });
  } catch (error) {
    console.error('Error updating loader:', error);
    res.status(400).json({ success: false, error: error.message });
  }
};

/**
 * Delete loader (soft delete - set active to false)
 * DELETE /api/loaders/:id
 */
export const deleteLoader = async (req, res) => {
  try {
    const loader = await Loader.findByIdAndUpdate(
      req.params.id,
      { active: false },
      { new: true }
    );
    
    if (!loader) {
      return res.status(404).json({ success: false, error: 'Loader not found' });
    }
    
    res.json({ success: true, message: 'Loader deactivated successfully', data: loader });
  } catch (error) {
    console.error('Error deleting loader:', error);
    res.status(500).json({ success: false, error: error.message });
  }
};

export default {
  getAllLoaders,
  getLoaderById,
  createLoader,
  updateLoader,
  deleteLoader
};
