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

module.exports = {
  getEmployees
};
