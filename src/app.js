const express = require('express');
const cookieParser = require('cookie-parser');

const app = express();

app.use(express.json());
app.use(cookieParser());

const onboardingRoutes = require('./routes/onboarding.routes');
const roleRoutes = require('./routes/role.routes');

app.use('/rest/onboardings', onboardingRoutes);
app.use('/rest/roles', roleRoutes);

module.exports = app;
