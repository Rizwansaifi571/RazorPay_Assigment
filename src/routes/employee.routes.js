const express = require('express');
const router = express.Router();
const employeeController = require('../controllers/employee.controller');
const { verifyAuth } = require('../middleware/auth');
const { requireRole } = require('../middleware/rbac');

router.get('/', verifyAuth, requireRole('RM', 'APE', 'CFO'), employeeController.getEmployees);
router.post('/assign', verifyAuth, requireRole('CFO'), employeeController.assignRM);
router.delete('/assign', verifyAuth, requireRole('CFO'), employeeController.removeAssignment);

module.exports = router;
