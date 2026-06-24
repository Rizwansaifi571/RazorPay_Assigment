const employeeService = require('../services/employee.service');
const { sendSuccess, sendError } = require('../utils/response');

const getEmployees = async (req, res) => {
  try {
    const users = await employeeService.getVisibleEmployees(req.user);
    return sendSuccess(res, { users }, 200);
  } catch (error) {
    return sendError(res, error.message || 'Internal Server Error', error.statusCode || 500);
  }
};

const assignRM = async (req, res) => {
  try {
    const { empUserId, rmUserId } = req.body;
    if (!empUserId || !rmUserId) {
      return sendError(res, 'Missing empUserId or rmUserId', 400);
    }
    if (String(empUserId) === String(rmUserId)) {
      return sendError(res, 'EMP and RM cannot be the same user', 400);
    }
    
    await employeeService.assignRM(empUserId, rmUserId);
    return sendSuccess(res, { empUserId, rmUserId }, 201);
  } catch (error) {
    return sendError(res, error.message || 'Internal Server Error', error.statusCode || 500);
  }
};

const removeAssignment = async (req, res) => {
  try {
    const { empUserId, rmUserId } = req.body;
    if (!empUserId || !rmUserId) {
      return sendError(res, 'Missing empUserId or rmUserId', 400);
    }
    
    await employeeService.removeAssignment(empUserId, rmUserId);
    return sendSuccess(res, { message: 'Assignment removed' }, 200);
  } catch (error) {
    return sendError(res, error.message || 'Internal Server Error', error.statusCode || 500);
  }
};

module.exports = {
  getEmployees,
  assignRM,
  removeAssignment
};
