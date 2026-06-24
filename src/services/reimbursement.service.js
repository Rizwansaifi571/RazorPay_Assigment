const reimbursementRepository = require('../repositories/reimbursement.repository');

const createReimbursement = async (user, { title, description, amount }) => {
  if (!title || typeof title !== 'string' || title.trim() === '') {
    const error = new Error('Title is required');
    error.statusCode = 400;
    throw error;
  }

  const numericAmount = Number(amount);
  if (isNaN(numericAmount) || numericAmount <= 0) {
    const error = new Error('Amount must be positive');
    error.statusCode = 400;
    throw error;
  }

  const reimbursement = await reimbursementRepository.createReimbursement({
    employeeId: user.userId,
    title: title.trim(),
    description: description || null,
    amount: numericAmount
  });

  return reimbursement;
};

const getReimbursements = async (user) => {
  let reimbursements = [];

  if (user.role === 'EMP') {
    reimbursements = await reimbursementRepository.getReimbursementsForEMP(user.userId);
  } else if (user.role === 'RM') {
    reimbursements = await reimbursementRepository.getReimbursementsForRM(user.userId);
  } else if (user.role === 'APE') {
    reimbursements = await reimbursementRepository.getReimbursementsForAPE();
  } else if (user.role === 'CFO') {
    reimbursements = await reimbursementRepository.getReimbursementsForCFO();
  }

  return reimbursements.map(r => ({
    reimbursementId: r.reimbursementId,
    title: r.title,
    description: r.description,
    amount: Number(r.amount),
    status: r.status
  }));
};

module.exports = {
  createReimbursement,
  getReimbursements
};
