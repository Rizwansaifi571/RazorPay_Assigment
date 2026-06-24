const express = require('express');
const cookieParser = require('cookie-parser');

const app = express();

app.use(express.json());
app.use(cookieParser());

const onboardingRoutes = require('./routes/onboarding.routes');

app.use('/rest/onboardings', onboardingRoutes);

module.exports = app;
