const express = require('express');
const router = express.Router();
const reimbursementController = require('../controllers/reimbursement.controller');
const { verifyAuth } = require('../middleware/auth');
const { requireRole } = require('../middleware/rbac');

router.post('/', verifyAuth, requireRole('EMP'), reimbursementController.createReimbursement);
router.get('/', verifyAuth, reimbursementController.getReimbursements);

module.exports = router;
