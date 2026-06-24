const roleService = require('../services/role.service');
const { sendSuccess, sendError } = require('../utils/response');

const assignRole = async (req, res) => {
  try {
    const { userId, role } = req.body;
    if (!userId || !role) {
      return sendError(res, 'Missing userId or role', 400);
    }

    const updatedUser = await roleService.assignRole(userId, role);
    return sendSuccess(res, { userId: updatedUser.id, role: updatedUser.role }, 200);
  } catch (error) {
    return sendError(res, error.message || 'Internal Server Error', error.statusCode || 500);
  }
};

module.exports = {
  assignRole
};
