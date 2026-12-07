const mongoose = require('mongoose');
const AppError = require('../utils/AppError');

const auditLogSchema = new mongoose.Schema(
  {
    action: {
      type: String,
      required: true,
      index: true,
    },
    actor: {
      userId: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'User',
        default: null,
      },
      email: {
        type: String,
        default: 'SYSTEM',
      },
      role: {
        type: String,
        default: 'SYSTEM',
      },
    },
    entityType: {
      type: String,
      enum: ['USER', 'CONTENT', 'AUTH', 'CONFIG'],
      required: true,
      index: true,
    },
    entityId: {
      type: String,
      required: true,
      index: true,
    },
    details: {
      type: mongoose.Schema.Types.Mixed,
      default: {},
    },
    at: {
      type: Date,
      default: Date.now,
      index: true,
    },
  },
  {
    collection: 'audit_logs',
    versionKey: false,
  }
);

auditLogSchema.index({ entityType: 1, entityId: 1, at: -1 });

// Append-only enforcement: audit logs must never be updated or deleted
auditLogSchema.pre(['findOneAndUpdate', 'updateOne', 'updateMany'], function blockUpdate() {
  throw new AppError('Audit logs are append-only and cannot be modified.', 403);
});

auditLogSchema.pre(
  ['findOneAndDelete', 'deleteOne', 'deleteMany'],
  { query: true, document: false },
  function blockDelete() {
    throw new AppError('Audit logs are append-only and cannot be deleted.', 403);
  }
);

const AuditLog = mongoose.model('AuditLog', auditLogSchema);

module.exports = AuditLog;
