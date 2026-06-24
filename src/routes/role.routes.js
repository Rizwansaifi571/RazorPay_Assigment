const express = require('express');
const router = express.Router();
const roleController = require('../controllers/role.controller');
const { verifyAuth } = require('../middleware/auth');
const { requireRole } = require('../middleware/rbac');

// Only CFO can assign roles
router.post('/assign', verifyAuth, requireRole('CFO'), roleController.assignRole);

module.exports = router;
