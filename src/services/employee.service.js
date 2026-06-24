const employeeRepository = require('../repositories/employee.repository');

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

module.exports = {
  getVisibleEmployees
};
