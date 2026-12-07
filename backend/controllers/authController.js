const authService = require('../services/authService');

async function register(req, res, next) {
  try {
    const result = await authService.registerUser(req.body || {});
    res.status(201).json({
      success: true,
      message: 'Account registered successfully.',
      ...result,
    });
  } catch (err) {
    next(err);
  }
}

async function login(req, res, next) {
  try {
    const result = await authService.loginUser(req.body || {});
    res.status(200).json({
      success: true,
      message: 'Logged in successfully.',
      ...result,
    });
  } catch (err) {
    next(err);
  }
}

async function logout(req, res, next) {
  try {
    await authService.logoutUser({ user: req.user, auth: req.auth });
    res.status(200).json({
      success: true,
      message: 'Logged out and session token revoked.',
    });
  } catch (err) {
    next(err);
  }
}

async function getMe(req, res, next) {
  try {
    res.status(200).json({
      success: true,
      user: req.user.toSafeJSON(),
    });
  } catch (err) {
    next(err);
  }
}

module.exports = {
  register,
  login,
  logout,
  getMe,
};
