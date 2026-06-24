const bcrypt = require('bcrypt');
const userRepository = require('../repositories/user.repository');

const register = async ({ name, email, password }) => {
  if (!email.endsWith('@org.com')) {
    const error = new Error('Invalid email domain');
    error.statusCode = 400;
    throw error;
  }

  const existingUser = await userRepository.findByEmail(email);
  if (existingUser) {
    const error = new Error('Email already registered');
    error.statusCode = 409;
    throw error;
  }

  const saltRounds = 10;
  const passwordHash = await bcrypt.hash(password, saltRounds);

  const newUser = await userRepository.createUser({
    name,
    email,
    passwordHash,
    role: 'EMP'
  });

  return newUser;
};

const login = async ({ email, password }) => {
  if (!email.endsWith('@org.com')) {
    const error = new Error('Invalid email domain');
    error.statusCode = 400;
    throw error;
  }

  const user = await userRepository.findByEmail(email);
  if (!user) {
    const error = new Error('Invalid credentials');
    error.statusCode = 401;
    throw error;
  }

  const isMatch = await bcrypt.compare(password, user.password_hash);
  if (!isMatch) {
    const error = new Error('Invalid credentials');
    error.statusCode = 401;
    throw error;
  }

  return {
    userId: user.id,
    name: user.name,
    email: user.email,
    role: user.role
  };
};

module.exports = {
  register,
  login
};
