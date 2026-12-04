const dotenv = require('dotenv');
const path = require('path');

if (process.env.NODE_ENV !== 'test') {
  dotenv.config({ path: path.resolve(__dirname, '..', '.env') });
}

const config = {
  get port() {
    return parseInt(process.env.PORT, 10) || 5000;
  },
  get nodeEnv() {
    return process.env.NODE_ENV || 'development';
  },
  get mongoUri() {
    return process.env.MONGO_URI || '';
  },
  get jwtSecret() {
    return (
      process.env.JWT_SECRET ||
      (this.nodeEnv === 'test' ? 'test-jwt-secret-key-for-fsd28-only' : '')
    );
  },
  get jwtExpiresIn() {
    return process.env.JWT_EXPIRES_IN || '7d';
  },
  get editorInviteCode() {
    return (
      process.env.EDITOR_INVITE_CODE ||
      (this.nodeEnv === 'test' ? 'TEST-EDITOR-2026' : '')
    );
  },
  get frontendUrl() {
    return process.env.FRONTEND_URL || 'http://localhost:5173';
  },
};

function validateEnv() {
  const missing = [];
  if (config.nodeEnv !== 'test') {
    if (!config.mongoUri) missing.push('MONGO_URI');
    if (!config.jwtSecret) missing.push('JWT_SECRET');
    if (!config.editorInviteCode) missing.push('EDITOR_INVITE_CODE');
  }
  if (missing.length > 0) {
    throw new Error(`Missing required environment variables: ${missing.join(', ')}`);
  }
}

module.exports = { config, validateEnv };
