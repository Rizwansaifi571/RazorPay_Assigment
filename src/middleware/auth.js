const jwt = require('jsonwebtoken');
const { jwtSecret } = require('../config/env');
const { sendError } = require('../utils/response');

const generateToken = (payload) => {
  return jwt.sign(payload, jwtSecret, { expiresIn: '24h' });
};

const setAuthCookie = (res, token) => {
  res.cookie('auth_token', token, {
    httpOnly: true,
    maxAge: 24 * 60 * 60 * 1000 // 24 hours
  });
};

const verifyAuth = (req, res, next) => {
  const token = req.cookies.auth_token;

  if (!token) {
    return sendError(res, 'Unauthorized', 401);
  }

  try {
    const decoded = jwt.verify(token, jwtSecret);
    // JWT payload should contain: { userId, email, role }
    req.user = decoded;
    next();
  } catch (error) {
    return sendError(res, 'Unauthorized', 401);
  }
};

module.exports = {
  generateToken,
  setAuthCookie,
  verifyAuth
};
