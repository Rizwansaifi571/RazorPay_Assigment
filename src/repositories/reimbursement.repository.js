const pool = require('../db/pool');

const createReimbursement = async ({ employeeId, title, description, amount }) => {
  const query = `
    INSERT INTO reimbursements (employee_id, title, description, amount, status)
    VALUES ($1, $2, $3, $4, 'PENDING')
    RETURNING id as "reimbursementId", title, description, amount, status
  `;
  const result = await pool.query(query, [employeeId, title, description, amount]);
  return result.rows[0];
};

module.exports = {
  createReimbursement
};
