const pool = require('../db/pool');

const getEmployeesForRM = async (managerId) => {
  const query = `
    SELECT u.id as "userId", u.name, u.email, u.role
    FROM users u
    JOIN employee_manager em ON u.id = em.employee_id
    WHERE em.manager_id = $1
  `;
  const result = await pool.query(query, [managerId]);
  return result.rows;
};

const getEmployeesForAPE = async () => {
  const query = `
    SELECT id as "userId", name, email, role
    FROM users
    WHERE role IN ('EMP', 'RM')
  `;
  const result = await pool.query(query);
  return result.rows;
};

const getAllUsers = async () => {
  const query = `
    SELECT id as "userId", name, email, role
    FROM users
  `;
  const result = await pool.query(query);
  return result.rows;
};

module.exports = {
  getEmployeesForRM,
  getEmployeesForAPE,
  getAllUsers
};
