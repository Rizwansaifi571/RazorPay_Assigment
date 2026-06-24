const pool = require('../db/pool');

const getEmployeesForRM = async (managerId) => {
  const query = `
    SELECT u.id as "userId", u.name, u.email, u.role
    FROM users u
    JOIN employee_manager em ON u.id = em.employee_id
    WHERE em.manager_id = $1
    AND u.role = 'EMP'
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

const checkAssignment = async (empUserId) => {
  const result = await pool.query(
    'SELECT * FROM employee_manager WHERE employee_id = $1',
    [empUserId]
  );
  return result.rows[0];
};

const getAssignment = async (empUserId, rmUserId) => {
  const result = await pool.query(
    'SELECT * FROM employee_manager WHERE employee_id = $1 AND manager_id = $2',
    [empUserId, rmUserId]
  );
  return result.rows[0];
};

const createAssignment = async (empUserId, rmUserId) => {
  await pool.query(
    'INSERT INTO employee_manager (employee_id, manager_id) VALUES ($1, $2)',
    [empUserId, rmUserId]
  );
};

const deleteAssignment = async (empUserId, rmUserId) => {
  await pool.query(
    'DELETE FROM employee_manager WHERE employee_id = $1 AND manager_id = $2',
    [empUserId, rmUserId]
  );
};

module.exports = {
  getEmployeesForRM,
  getEmployeesForAPE,
  getAllUsers,
  checkAssignment,
  getAssignment,
  createAssignment,
  deleteAssignment
};
