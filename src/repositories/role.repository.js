const pool = require('../db/pool');

const updateUserRole = async (userId, newRole) => {
  const result = await pool.query(
    'UPDATE users SET role = $1 WHERE id = $2 RETURNING id, name, email, role',
    [newRole, userId]
  );
  return result.rows[0];
};

module.exports = {
  updateUserRole
};
