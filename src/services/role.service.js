const roleRepository = require('../repositories/role.repository');
const userRepository = require('../repositories/user.repository');

const assignRole = async (targetUserId, newRole) => {
  const validRoles = ['EMP', 'RM', 'APE', 'CFO'];
  if (!validRoles.includes(newRole)) {
    const error = new Error('Invalid role');
    error.statusCode = 400;
    throw error;
  }

  const targetUser = await userRepository.findById(targetUserId);
  if (!targetUser) {
    const error = new Error('User not found');
    error.statusCode = 404;
    throw error;
  }

  const updatedUser = await roleRepository.updateUserRole(targetUserId, newRole);
  return updatedUser;
};

module.exports = {
  assignRole
};
