/**
 * Attendance Routes
 */

import express from 'express';
import * as attendanceController from '../controllers/attendanceController.js';
import { authenticate, authorize } from '../middlewares/auth.js';
import { requireActionPassword } from '../middlewares/actionPassword.js';

const router = express.Router();

// All routes require authentication
router.use(authenticate);

// Mark attendance
router.post('/mark', attendanceController.markAttendance);

// Bulk mark attendance
router.post('/bulk-mark', attendanceController.bulkMarkAttendance);

// Get daily attendance
router.get('/daily', attendanceController.getDailyAttendance);

// Get employee attendance
router.get('/employee/:employeeId', attendanceController.getEmployeeAttendance);

// Get monthly report
router.get('/monthly', attendanceController.getMonthlyReport);

const manageMonthly = authorize('Admin', 'Supervisor');
router.get('/monthly-marking', manageMonthly, attendanceController.getMonthlyMarkingRoster);
router.post('/monthly-marking/preview', manageMonthly, attendanceController.previewMonthlyAttendance);
router.post('/monthly-marking', manageMonthly, requireActionPassword, attendanceController.saveMonthlyAttendance);
router.get('/monthly-marking/:month/employee/:employeeId', manageMonthly, attendanceController.getMonthlyEmployeeProfile);
router.post('/monthly-marking/:month/employee/:employeeId/remarks', manageMonthly, attendanceController.addMonthlyEmployeeRemark);
router.delete('/monthly-marking/:month/employee/:employeeId/remarks/:remarkId', manageMonthly, attendanceController.deleteMonthlyEmployeeRemark);

// Update attendance
router.put('/:id', attendanceController.updateAttendance);

// Delete attendance
router.delete('/:id', attendanceController.deleteAttendance);

export default router;
