const crypto = require('crypto');
const jwt = require('jsonwebtoken');
const User = require('../models/User');
const RevokedToken = require('../models/RevokedToken');
const { config } = require('../config/env');
const { ROLES } = require('../utils/constants');
const AppError = require('../utils/AppError');
const { recordAudit } = require('./auditService');

function signToken(user) {
  const jti = crypto.randomUUID();
  return jwt.sign(
    {
      id: user._id.toString(),
      role: user.role,
      jti,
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

  await recordAudit({
    action: 'USER_REGISTERED',
    actor: user,
    entityType: 'USER',
    entityId: user._id.toString(),
    details: { role: user.role },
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
    await recordAudit({
      action: 'LOGIN_FAILED',
      actor: { email: normalizedEmail, role: 'SYSTEM' },
      entityType: 'AUTH',
      entityId: normalizedEmail,
      details: { reason: 'User not found' },
    });
    throw new AppError('Invalid email or password.', 401);
  }

  if (user.active === false) {
    throw new AppError('Account is deactivated. Contact an administrator.', 403);
  }

  const isPasswordValid = await user.comparePassword(String(password));
  if (!isPasswordValid) {
    await recordAudit({
      action: 'LOGIN_FAILED',
      actor: user,
      entityType: 'AUTH',
      entityId: user._id.toString(),
      details: { reason: 'Invalid password' },
    });
    throw new AppError('Invalid email or password.', 401);
  }

  user.lastLoginAt = new Date();
  await user.save();

  await recordAudit({
    action: 'LOGIN_SUCCESS',
    actor: user,
    entityType: 'AUTH',
    entityId: user._id.toString(),
    details: { role: user.role },
  });

  const token = signToken(user);
  return {
    token,
    user: user.toSafeJSON(),
  };
}

async function logoutUser({ user, auth }) {
  if (auth && auth.jti && auth.exp) {
    const expiresAt = new Date(auth.exp * 1000);
    await RevokedToken.findOneAndUpdate(
      { jti: auth.jti },
      {
        $setOnInsert: {
          jti: auth.jti,
          userId: user._id,
          revokedAt: new Date(),
          expiresAt,
        },
      },
      { upsert: true }
    );
  }

  await recordAudit({
    action: 'LOGOUT',
    actor: user,
    entityType: 'AUTH',
    entityId: user._id.toString(),
    details: { jti: auth?.jti || null },
  });

  return { loggedOut: true };
}

module.exports = {
  registerUser,
  loginUser,
  logoutUser,
};
