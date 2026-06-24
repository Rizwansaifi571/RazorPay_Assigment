const reimbursementRepository = require('../repositories/reimbursement.repository');
const employeeRepository = require('../repositories/employee.repository');
const userRepository = require('../repositories/user.repository');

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

const processApproval = async (user, { reimbursementId, status }) => {
  if (!['APPROVED', 'REJECTED'].includes(status)) {
    const error = new Error('Invalid status value');
    error.statusCode = 400;
    throw error;
  }

  const reimbursement = await reimbursementRepository.getReimbursementById(reimbursementId);
  if (!reimbursement) {
    const error = new Error('Reimbursement not found');
    error.statusCode = 404;
    throw error;
  }

  const approvals = await reimbursementRepository.getApprovals(reimbursementId);

  if (approvals.some(a => a.decision === 'REJECTED')) {
    const error = new Error('Reimbursement already rejected');
    error.statusCode = 422;
    throw error;
  }

  const roleApprovals = {};
  approvals.forEach(a => {
    roleApprovals[a.approver_role] = a;
  });

  if (user.role === 'RM') {
    if (approvals.length > 0) {
      const error = new Error('Already reviewed');
      error.statusCode = 409;
      throw error;
    }
    
    const assignment = await employeeRepository.getAssignment(reimbursement.employee_id, user.userId);
    if (!assignment) {
      const error = new Error('Forbidden');
      error.statusCode = 403;
      throw error;
    }
  } else if (user.role === 'APE') {
    if (roleApprovals['APE']) {
      const error = new Error('Already reviewed');
      error.statusCode = 409;
      throw error;
    }
    if (!roleApprovals['RM'] || roleApprovals['RM'].decision !== 'APPROVED') {
      const error = new Error('RM approval required first');
      error.statusCode = 422;
      throw error;
    }
  } else if (user.role === 'CFO') {
    if (roleApprovals['CFO']) {
      const error = new Error('Already reviewed');
      error.statusCode = 409;
      throw error;
    }
    if (!roleApprovals['APE'] || roleApprovals['APE'].decision !== 'APPROVED') {
      const error = new Error('APE approval required first');
      error.statusCode = 422;
      throw error;
    }
  }

  await reimbursementRepository.insertApproval(reimbursementId, user.userId, user.role, status);

  return {
    reimbursementId,
    decision: status,
    approverRole: user.role
  };
};

const getSubordinateReimbursements = async (user, targetUserId) => {
  const uuidRegex = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
  if (!targetUserId || !uuidRegex.test(targetUserId)) {
    const error = new Error('Target user is not an EMP');
    error.statusCode = 400;
    throw error;
  }

  const targetUser = await userRepository.findById(targetUserId);
  if (!targetUser || targetUser.role !== 'EMP') {
    const error = new Error('Target user is not an EMP');
    error.statusCode = 400;
    throw error;
  }

  if (user.role === 'EMP') {
    const error = new Error('Access denied');
    error.statusCode = 403;
    throw error;
  }

  if (user.role === 'RM') {
    const assignment = await employeeRepository.getAssignment(targetUserId, user.userId);
    if (!assignment) {
      const error = new Error('Access denied');
      error.statusCode = 403;
      throw error;
    }
  }

  const reimbursements = await reimbursementRepository.getReimbursementsForEMP(targetUserId);

  return reimbursements.map(r => ({
    title: r.title,
    description: r.description,
    amount: Number(r.amount),
    status: r.status
  }));
};

module.exports = {
  createReimbursement,
  getReimbursements,
  processApproval,
  getSubordinateReimbursements
};
