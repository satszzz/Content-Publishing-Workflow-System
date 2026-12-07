const express = require('express');
const cors = require('cors');
const mongoose = require('mongoose');
const { config } = require('./config/env');
const authRoutes = require('./routes/authRoutes');
const contentRoutes = require('./routes/contentRoutes');
const editorRoutes = require('./routes/editorRoutes');
const { notFound, errorHandler } = require('./middleware/errorMiddleware');
const AppError = require('./utils/AppError');

const app = express();

const allowedOrigins = (config.frontendUrl || '')
  .split(',')
  .map((origin) => origin.trim().replace(/\/+$/, ''))
  .filter(Boolean);

if (config.nodeEnv !== 'production') {
  allowedOrigins.push('http://localhost:5173', 'http://127.0.0.1:5173');
}

app.use(
  cors({
    origin(origin, callback) {
      if (!origin || allowedOrigins.includes(origin)) {
        return callback(null, true);
      }
      return callback(new AppError('CORS policy: Origin not allowed.', 403));
    },
    credentials: true,
  })
);

app.use(express.json({ limit: '1mb' }));

app.get('/api/health', (req, res) => {
  res.status(200).json({
    success: true,
    status: 'ok',
    service: 'fsd28-content-publishing-backend',
    database: mongoose.connection.readyState === 1 ? 'connected' : 'disconnected',
    timestamp: new Date().toISOString(),
  });
});

app.use('/api/auth', authRoutes);
app.use('/api/content', contentRoutes);
app.use('/api/editor', editorRoutes);

app.use(notFound);
app.use(errorHandler);

module.exports = app;
