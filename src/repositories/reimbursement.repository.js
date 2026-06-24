const pool = require('../db/pool');

const getReimbursementById = async (id) => {
  const query = 'SELECT * FROM reimbursements WHERE id = $1';
  const result = await pool.query(query, [id]);
  return result.rows[0];
};

const getApprovals = async (reimbursementId) => {
  const query = 'SELECT * FROM reimbursement_approvals WHERE reimbursement_id = $1';
  const result = await pool.query(query, [reimbursementId]);
  return result.rows;
};

const insertApproval = async (reimbursementId, approverId, approverRole, decision) => {
  const query = `
    INSERT INTO reimbursement_approvals (reimbursement_id, approver_id, approver_role, decision)
    VALUES ($1, $2, $3, $4)
  `;
  await pool.query(query, [reimbursementId, approverId, approverRole, decision]);
};

const createReimbursement = async ({ employeeId, title, description, amount }) => {
  const query = `
    INSERT INTO reimbursements (employee_id, title, description, amount, status)
    VALUES ($1, $2, $3, $4, 'PENDING')
    RETURNING id as "reimbursementId", title, description, amount, status
  `;
  const result = await pool.query(query, [employeeId, title, description, amount]);
  return result.rows[0];
};

const getReimbursementsForEMP = async (employeeId) => {
  const query = `
    SELECT 
      r.id as "reimbursementId", 
      r.title, 
      r.description, 
      r.amount,
      CASE 
        WHEN EXISTS (
          SELECT 1 FROM reimbursement_approvals a 
          WHERE a.reimbursement_id = r.id AND a.decision = 'REJECTED'
        ) THEN 'REJECTED'
        WHEN EXISTS (
          SELECT 1 FROM reimbursement_approvals a 
          WHERE a.reimbursement_id = r.id AND a.approver_role = 'RM' AND a.decision = 'APPROVED'
        ) AND EXISTS (
          SELECT 1 FROM reimbursement_approvals a 
          WHERE a.reimbursement_id = r.id AND a.approver_role = 'APE' AND a.decision = 'APPROVED'
        ) THEN 'APPROVED'
        ELSE 'PENDING'
      END as status
    FROM reimbursements r
    WHERE r.employee_id = $1
  `;
  const result = await pool.query(query, [employeeId]);
  return result.rows;
};

const getReimbursementsForRM = async (rmUserId) => {
  const query = `
    SELECT r.id as "reimbursementId", r.title, r.description, r.amount, r.status
    FROM reimbursements r
    JOIN employee_manager em ON r.employee_id = em.employee_id
    WHERE em.manager_id = $1
    AND NOT EXISTS (
      SELECT 1 FROM reimbursement_approvals a 
      WHERE a.reimbursement_id = r.id AND a.approver_role = 'RM'
    )
    AND NOT EXISTS (
      SELECT 1 FROM reimbursement_approvals a 
      WHERE a.reimbursement_id = r.id AND a.approver_role = 'APE'
    )
    AND NOT EXISTS (
      SELECT 1 FROM reimbursement_approvals a 
      WHERE a.reimbursement_id = r.id AND a.decision = 'REJECTED'
    )
  `;
  const result = await pool.query(query, [rmUserId]);
  return result.rows;
};

const getReimbursementsForAPE = async () => {
  const query = `
    SELECT r.id as "reimbursementId", r.title, r.description, r.amount, r.status
    FROM reimbursements r
    WHERE EXISTS (
      SELECT 1 FROM reimbursement_approvals a 
      WHERE a.reimbursement_id = r.id AND a.approver_role = 'RM' AND a.decision = 'APPROVED'
    )
    AND NOT EXISTS (
      SELECT 1 FROM reimbursement_approvals a 
      WHERE a.reimbursement_id = r.id AND a.approver_role = 'APE'
    )
    AND NOT EXISTS (
      SELECT 1 FROM reimbursement_approvals a 
      WHERE a.reimbursement_id = r.id AND a.decision = 'REJECTED'
    )
  `;
  const result = await pool.query(query);
  return result.rows;
};

const getReimbursementsForCFO = async () => {
  const query = `
    SELECT r.id as "reimbursementId", r.title, r.description, r.amount, r.status
    FROM reimbursements r
    WHERE EXISTS (
      SELECT 1 FROM reimbursement_approvals a 
      WHERE a.reimbursement_id = r.id AND a.approver_role = 'APE' AND a.decision = 'APPROVED'
    )
    AND NOT EXISTS (
      SELECT 1 FROM reimbursement_approvals a 
      WHERE a.reimbursement_id = r.id AND a.decision = 'REJECTED'
    )
  `;
  const result = await pool.query(query);
  return result.rows;
};

module.exports = {
  getReimbursementById,
  getApprovals,
  insertApproval,
  createReimbursement,
  getReimbursementsForEMP,
  getReimbursementsForRM,
  getReimbursementsForAPE,
  getReimbursementsForCFO
};
