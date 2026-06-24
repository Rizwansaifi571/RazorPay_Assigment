const reimbursementService = require('../services/reimbursement.service');
const { sendSuccess, sendError } = require('../utils/response');

const createReimbursement = async (req, res) => {
  try {
    const { title, description, amount } = req.body;
    
    const reimbursement = await reimbursementService.createReimbursement(req.user, {
      title,
      description,
      amount
    });
    
    return sendSuccess(res, {
      reimbursementId: reimbursement.reimbursementId,
      title: reimbursement.title,
      description: reimbursement.description,
      amount: Number(reimbursement.amount),
      status: reimbursement.status
    }, 201);
  } catch (error) {
    return sendError(res, error.message || 'Internal Server Error', error.statusCode || 500);
  }
};

const getReimbursements = async (req, res) => {
  try {
    const reimbursements = await reimbursementService.getReimbursements(req.user);
    
    // Format exactly as the prompt requested
    const exactShape = reimbursements.map(r => ({
      title: r.title,
      description: r.description,
      amount: r.amount,
      status: r.status
    }));

    return sendSuccess(res, { reimbursements: exactShape }, 200);
  } catch (error) {
    return sendError(res, error.message || 'Internal Server Error', error.statusCode || 500);
  }
};

const approveReimbursement = async (req, res) => {
  try {
    const { reimbursementId, status } = req.body;
    
    if (!reimbursementId || !status) {
      return sendError(res, 'reimbursementId and status are required', 400);
    }
    
    const result = await reimbursementService.processApproval(req.user, {
      reimbursementId,
      status
    });

    return sendSuccess(res, result, 200);
  } catch (error) {
    return sendError(res, error.message || 'Internal Server Error', error.statusCode || 500);
  }
};

const getSubordinateReimbursements = async (req, res) => {
  try {
    const { userId } = req.params;
    
    const reimbursements = await reimbursementService.getSubordinateReimbursements(req.user, userId);

    return sendSuccess(res, { reimbursements }, 200);
  } catch (error) {
    return sendError(res, error.message || 'Internal Server Error', error.statusCode || 500);
  }
};

module.exports = {
  createReimbursement,
  getReimbursements,
  approveReimbursement,
  getSubordinateReimbursements
};
