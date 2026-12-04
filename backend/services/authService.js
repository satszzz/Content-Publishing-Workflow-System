const crypto = require('crypto');
const jwt = require('jsonwebtoken');
const User = require('../models/User');
const { config } = require('../config/env');
const { ROLES } = require('../utils/constants');
const AppError = require('../utils/AppError');

function signToken(user) {
  return jwt.sign(
    {
      id: user._id.toString(),
      role: user.role,
    },
    config.jwtSecret,
    {
      expiresIn: config.jwtExpiresIn,
    }
  );
}

function safeEqual(a, b) {
  const bufA = Buffer.from(String(a || ''), 'utf8');
  const bufB = Buffer.from(String(b || ''), 'utf8');
  if (bufA.length === 0 || bufA.length !== bufB.length) {
    return false;
  }
  return crypto.timingSafeEqual(bufA, bufB);
}

async function registerUser({ name, email, password, role, editorInviteCode }) {
  if (!name || !String(name).trim()) {
    throw new AppError('Name is required.', 400);
  }
  if (!email || !String(email).trim()) {
    throw new AppError('Email is required.', 400);
  }
  if (!password || String(password).length < 6) {
    throw new AppError('Password must be at least 6 characters long.', 400);
  }

  const normalizedEmail = String(email).trim().toLowerCase();
  const requestedRole = role ? String(role).trim().toUpperCase() : ROLES.AUTHOR;

  if (![ROLES.AUTHOR, ROLES.EDITOR].includes(requestedRole)) {
    throw new AppError('Invalid role specified. Role manipulation is not permitted.', 403);
  }

  if (requestedRole === ROLES.EDITOR) {
    if (!config.editorInviteCode || !safeEqual(editorInviteCode, config.editorInviteCode)) {
      throw new AppError('Invalid or missing editor invitation code. Cannot assign EDITOR role.', 403);
    }
  }

  const existingUser = await User.findOne({ email: normalizedEmail });
  if (existingUser) {
    throw new AppError('An account with this email already exists.', 409);
  }

  const user = await User.create({
    name: String(name).trim(),
    email: normalizedEmail,
    password: String(password),
    role: requestedRole,
  });

  const token = signToken(user);
  return {
    token,
    user: user.toSafeJSON(),
  };
}

async function loginUser({ email, password }) {
  if (!email || !String(email).trim() || !password) {
    throw new AppError('Email and password are required.', 400);
  }

  const normalizedEmail = String(email).trim().toLowerCase();
  const user = await User.findOne({ email: normalizedEmail }).select('+password');

  if (!user) {
    throw new AppError('Invalid email or password.', 401);
  }

  const isPasswordValid = await user.comparePassword(String(password));
  if (!isPasswordValid) {
    throw new AppError('Invalid email or password.', 401);
  }

  const token = signToken(user);
  return {
    token,
    user: user.toSafeJSON(),
  };
}

module.exports = {
  registerUser,
  loginUser,
};
