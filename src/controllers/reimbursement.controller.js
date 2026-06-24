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

module.exports = {
  createReimbursement
};
