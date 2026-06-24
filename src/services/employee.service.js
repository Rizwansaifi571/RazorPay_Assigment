const employeeRepository = require('../repositories/employee.repository');
const userRepository = require('../repositories/user.repository');

const getVisibleEmployees = async (user) => {
  if (user.role === 'CFO') {
    return await employeeRepository.getAllUsers();
  }
  
  if (user.role === 'APE') {
    return await employeeRepository.getEmployeesForAPE();
  }
  
  if (user.role === 'RM') {
    return await employeeRepository.getEmployeesForRM(user.userId);
  }
  
  // Fallback, shouldn't be reached due to RBAC guard
  return [];
};

const assignRM = async (empUserId, rmUserId) => {
  const empUser = await userRepository.findById(empUserId);
  if (!empUser) {
    const error = new Error('User not found');
    error.statusCode = 404;
    throw error;
  }
  if (empUser.role !== 'EMP') {
    const error = new Error('Target user is not an EMP');
    error.statusCode = 400;
    throw error;
  }

  const rmUser = await userRepository.findById(rmUserId);
  if (!rmUser) {
    const error = new Error('User not found');
    error.statusCode = 404;
    throw error;
  }
  if (rmUser.role !== 'RM') {
    const error = new Error('Target user is not an RM');
    error.statusCode = 400;
    throw error;
  }

  const existingAssignment = await employeeRepository.checkAssignment(empUserId);
  if (existingAssignment) {
    const error = new Error('EMP already has an RM assigned');
    error.statusCode = 409;
    throw error;
  }

  await employeeRepository.createAssignment(empUserId, rmUserId);
};

const removeAssignment = async (empUserId, rmUserId) => {
  const existingAssignment = await employeeRepository.getAssignment(empUserId, rmUserId);
  if (!existingAssignment) {
    const error = new Error('Assignment not found');
    error.statusCode = 404;
    throw error;
  }

  await employeeRepository.deleteAssignment(empUserId, rmUserId);
};

module.exports = {
  getVisibleEmployees,
  assignRM,
  removeAssignment
};
