/**
 * Cleanup Routes
 * Placeholder router for cleanup-related endpoints.
 * This route exists so the backend can start while cleanup APIs are not yet implemented.
 */

import express from 'express';
import mongoose from 'mongoose';
import cacheService from '../services/cacheService.js';

const router = express.Router();

router.get('/', (req, res) => {
  res.json({ 
    success: true, 
    message: 'Cleanup route is available',
    buildTime: '2026-06-20T11:27:00 IST',
    hasSalaryFix: true
  });
});

// Check + fix salary expense dates
router.post('/check-fix-july', async (req, res) => {
  try {
    const db = mongoose.connection.db;
    if (!db) return res.status(503).json({ success: false, message: 'DB not connected' });
    const descriptions = [
      "Salary paid to Jibrail for 7/2026","Salary paid to Vikram Driver for 7/2026",
      "Salary paid to Vakil for 7/2026","Salary paid to Sultan for 7/2026",
      "Salary paid to Sufiyan for 7/2026","Salary paid to Subhan Manager for 7/2026",
      "Salary paid to Sonu Punjab for 7/2026","Salary paid to Sonu Anwar Bhai for 7/2026",
      "Salary paid to Shri Ram Driver for 7/2026","Salary paid to Samim for 7/2026",
      "Salary paid to Sahil for 7/2026","Salary paid to Choudhary for 7/2026",
      "Salary paid to Nankau Driver for 7/2026","Salary paid to Monish for 7/2026",
      "Salary paid to Manoj for 7/2026","Salary paid to Imran for 7/2026",
      "Salary paid to Gulzar for 7/2026","Salary paid to Fajal for 7/2026",
      "Salary paid to Anwar for 7/2026","GULZAR JULY AVANCE SALARY"
    ];
    // First check current state
    const current = await db.collection('expenses').find({ description: { $in: descriptions } }, { projection: { description: 1, date: 1, amount: 1 } }).toArray();
    const wrongDates = current.filter(e => {
      const d = new Date(e.date);
      return !(d.getFullYear() === 2026 && d.getMonth() === 6 && d.getDate() === 1);
    });
    // Update any that aren't already on July 1
    let updateResult = null;
    if (wrongDates.length > 0) {
      updateResult = await db.collection('expenses').updateMany(
        { description: { $in: descriptions } },
        { $set: { date: new Date("2026-07-01T12:00:00.000Z") } }
      );
      await cacheService.flushAll();
    }
    res.json({ 
      success: true, 
      totalFound: current.length, 
      alreadyCorrect: current.length - wrongDates.length,
      updated: updateResult ? updateResult.modifiedCount : 0,
      sample: current.slice(0, 3).map(e => ({ desc: e.description, date: e.date }))
    });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

export default router;

