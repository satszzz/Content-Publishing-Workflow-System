const jwt = require('jsonwebtoken');
const User = require('../models/User');
const RevokedToken = require('../models/RevokedToken');
const { config } = require('../config/env');
const AppError = require('../utils/AppError');

async function protect(req, res, next) {
  try {
    const authHeader = req.headers.authorization;
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      return next(new AppError('Authentication required. Please provide a valid Bearer token.', 401));
    }

    const token = authHeader.split(' ')[1];
    if (!token) {
      return next(new AppError('Authentication token is missing.', 401));
    }

    let decoded;
    try {
      decoded = jwt.verify(token, config.jwtSecret);
    } catch (err) {
      return next(new AppError('Invalid or expired authentication token.', 401));
    }

    if (decoded.jti) {
      const revoked = await RevokedToken.exists({ jti: decoded.jti });
      if (revoked) {
        return next(new AppError('Session has been logged out. Please sign in again.', 401));
      }
    }

    const user = await User.findById(decoded.id);
    if (!user) {
      return next(new AppError('User associated with this token no longer exists.', 401));
    }

    if (user.active === false) {
      return next(new AppError('Account is deactivated.', 403));
    }

    req.user = user;
    req.auth = decoded;
    return next();
  } catch (err) {
    return next(err);
  }
}

function authorizeRoles(...allowedRoles) {
  return (req, res, next) => {
    if (!req.user) {
      return next(new AppError('Authentication required.', 401));
    }
    if (!allowedRoles.includes(req.user.role)) {
      return next(
        new AppError(`Access denied. This action requires one of the following roles: ${allowedRoles.join(', ')}.`, 403)
      );
    }
    return next();
  };
}

module.exports = { protect, authorizeRoles };
