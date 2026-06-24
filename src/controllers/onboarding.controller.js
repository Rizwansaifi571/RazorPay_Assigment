const authService = require('../services/auth.service');
const { sendSuccess, sendError } = require('../utils/response');
const { generateToken, setAuthCookie } = require('../middleware/auth');

const register = async (req, res) => {
  try {
    const { name, email, password } = req.body;
    if (!name || !email || !password) {
      return sendError(res, 'Name, email and password are required', 400);
    }

    const user = await authService.register({ name, email, password });
    
    return sendSuccess(res, {
      userId: user.id,
      name: user.name,
      email: user.email,
      role: user.role
    }, 201);
  } catch (error) {
    return sendError(res, error.message || 'Internal Server Error', error.statusCode || 500);
  }
};

const login = async (req, res) => {
  try {
    const { email, password } = req.body;
    if (!email || !password) {
      return sendError(res, 'Email and password are required', 400);
    }

    const user = await authService.login({ email, password });
    
    const token = generateToken(user);
    setAuthCookie(res, token);

    return sendSuccess(res, user, 200);
  } catch (error) {
    return sendError(res, error.message || 'Internal Server Error', error.statusCode || 500);
  }
};

const logout = async (req, res) => {
  res.clearCookie('auth_token', { httpOnly: true });
  return sendSuccess(res, { message: 'Logged out' }, 200);
};

module.exports = {
  register,
  login,
  logout
};
