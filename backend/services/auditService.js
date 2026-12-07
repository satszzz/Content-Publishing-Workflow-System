const AuditLog = require('../models/AuditLog');

async function recordAudit({ action, actor = null, entityType, entityId, details = {} }) {
  const actorPayload = actor
    ? {
        userId: actor._id || actor.userId || null,
        email: actor.email || 'SYSTEM',
        role: actor.role || 'SYSTEM',
      }
    : {
        userId: null,
        email: 'SYSTEM',
        role: 'SYSTEM',
      };

  return AuditLog.create({
    action,
    actor: actorPayload,
    entityType,
    entityId: String(entityId),
    details,
    at: new Date(),
  });
}

module.exports = { recordAudit };
