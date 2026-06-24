const express = require('express');
const cookieParser = require('cookie-parser');

const app = express();

app.use(express.json());
app.use(cookieParser());

const onboardingRoutes = require('./routes/onboarding.routes');
const roleRoutes = require('./routes/role.routes');
const employeeRoutes = require('./routes/employee.routes');
const reimbursementRoutes = require('./routes/reimbursement.routes');

app.use('/rest/onboardings', onboardingRoutes);
app.use('/rest/roles', roleRoutes);
app.use('/rest/employees', employeeRoutes);
app.use('/rest/reimbursements', reimbursementRoutes);

app.use((err, req, res, next) => {
  return res.status(500).json({
    status: 'error',
    message: 'Internal server error'
  });
});

module.exports = app;
