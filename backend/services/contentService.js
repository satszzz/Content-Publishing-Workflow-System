const mongoose = require('mongoose');
const Content = require('../models/Content');
const Counter = require('../models/Counter');
const AuditLog = require('../models/AuditLog');
const WorkflowConfig = require('../models/WorkflowConfig');
const {
  ROLES,
  CONTENT_STATUS,
  EDITABLE_STATUSES,
  EDITOR_VISIBLE_STATUSES,
} = require('../utils/constants');
const AppError = require('../utils/AppError');
const { recordAudit } = require('./auditService');

function assertValidObjectId(id) {
  if (!mongoose.Types.ObjectId.isValid(id)) {
    throw new AppError('Invalid content ID format.', 400);
  }
}

function populateContentQuery(query) {
  return query
    .populate('author', 'name email role')
    .populate('publishedBy', 'name email role')
    .populate('rejectedBy', 'name email role');
}

function toPerformedBy(user) {
  return {
    userId: user._id,
    name: user.name,
    role: user.role,
  };
}

async function getAuthorCounts(authorId) {
  const grouped = await Content.aggregate([
    { $match: { author: new mongoose.Types.ObjectId(authorId) } },
    { $group: { _id: '$status', count: { $sum: 1 } } },
  ]);

  const counts = {
    total: 0,
    DRAFT: 0,
    SUBMITTED: 0,
    PUBLISHED: 0,
    REJECTED: 0,
  };

  for (const row of grouped) {
    if (counts[row._id] !== undefined) {
      counts[row._id] = row.count;
      counts.total += row.count;
    }
  }

  return counts;
}

async function getEditorCounts() {
  const grouped = await Content.aggregate([
    { $match: { status: { $in: EDITOR_VISIBLE_STATUSES } } },
    { $group: { _id: '$status', count: { $sum: 1 } } },
  ]);

  const counts = {
    totalSubmissions: 0,
    SUBMITTED: 0,
    PUBLISHED: 0,
    REJECTED: 0,
  };

  for (const row of grouped) {
    if (counts[row._id] !== undefined) {
      counts[row._id] = row.count;
      counts.totalSubmissions += row.count;
    }
  }

  return counts;
}

async function createAuthorContent(authorUser, { title, body }) {
  if (!title || !String(title).trim()) {
    throw new AppError('Title is required.', 400);
  }
  if (!body || !String(body).trim()) {
    throw new AppError('Content body is required.', 400);
  }

  const wfConfig = await WorkflowConfig.getConfig();
  const draftCount = await Content.countDocuments({
    author: authorUser._id,
    status: CONTENT_STATUS.DRAFT,
  });
  if (draftCount >= wfConfig.maxDraftsPerAuthor) {
    throw new AppError(
      `Draft limit reached (${wfConfig.maxDraftsPerAuthor}). Submit or delete an existing draft first.`,
      400
    );
  }

  const contentNo = await Counter.getNextContentNo();
  const now = new Date();

  const created = await Content.create({
    contentNo,
    title: String(title).trim(),
    body: String(body).trim(),
    author: authorUser._id,
    authorRef: {
      userId: authorUser._id,
      name: authorUser.name,
    },
    status: CONTENT_STATUS.DRAFT,
    history: [
      {
        action: 'CREATED',
        fromStatus: null,
        toStatus: CONTENT_STATUS.DRAFT,
        performedBy: toPerformedBy(authorUser),
        remarks: 'Initial draft created',
        at: now,
      },
    ],
  });

  await recordAudit({
    action: 'CONTENT_CREATED',
    actor: authorUser,
    entityType: 'CONTENT',
    entityId: created.contentNo || created._id.toString(),
    details: { title: created.title, status: created.status },
  });

  return populateContentQuery(Content.findById(created._id));
}

async function getMyContent(authorId, { status } = {}) {
  const filter = { author: authorId };

  if (status) {
    const normalizedStatus = String(status).trim().toUpperCase();
    if (!Object.values(CONTENT_STATUS).includes(normalizedStatus)) {
      throw new AppError('Invalid status filter.', 400);
    }
    filter.status = normalizedStatus;
  }

  const [items, counts] = await Promise.all([
    populateContentQuery(Content.find(filter).sort({ updatedAt: -1 })),
    getAuthorCounts(authorId),
  ]);

  return { items, counts };
}

async function getContentById(contentId, currentUser) {
  assertValidObjectId(contentId);

  const content = await populateContentQuery(Content.findById(contentId));
  if (!content) {
    throw new AppError('Content not found.', 404);
  }

  if (currentUser.role === ROLES.AUTHOR) {
    if (content.author._id.toString() !== currentUser._id.toString()) {
      throw new AppError('Access denied. You can only view your own content.', 403);
    }
  } else if (currentUser.role === ROLES.EDITOR) {
    if (content.status === CONTENT_STATUS.DRAFT) {
      throw new AppError('Access denied. Editors cannot view unpublished author drafts.', 403);
    }
  }

  return content;
}

async function getOwnedContentDoc(contentId, authorId) {
  assertValidObjectId(contentId);

  const content = await Content.findById(contentId);
  if (!content) {
    throw new AppError('Content not found.', 404);
  }

  if (content.author.toString() !== authorId.toString()) {
    throw new AppError('Access denied. You do not own this content.', 403);
  }

  return content;
}

async function updateAuthorContent(contentId, authorUser, { title, body }) {
  const content = await getOwnedContentDoc(contentId, authorUser._id);

  if (content.status === CONTENT_STATUS.PUBLISHED) {
    await recordAudit({
      action: 'IMMUTABILITY_BLOCKED',
      actor: authorUser,
      entityType: 'CONTENT',
      entityId: content.contentNo || content._id.toString(),
      details: { attemptedOperation: 'EDIT' },
    });
    throw new AppError('Published content is immutable and cannot be edited.', 403);
  }

  if (!EDITABLE_STATUSES.includes(content.status)) {
    throw new AppError('Content cannot be edited while it is submitted for editorial review.', 400);
  }

  if (!title || !String(title).trim()) {
    throw new AppError('Title is required.', 400);
  }
  if (!body || !String(body).trim()) {
    throw new AppError('Content body is required.', 400);
  }

  const prevStatus = content.status;
  content.title = String(title).trim();
  content.body = String(body).trim();
  content.history.push({
    action: 'EDITED',
    fromStatus: prevStatus,
    toStatus: prevStatus,
    performedBy: toPerformedBy(authorUser),
    remarks: 'Content updated by author',
    at: new Date(),
  });
  await content.save();

  await recordAudit({
    action: 'CONTENT_UPDATED',
    actor: authorUser,
    entityType: 'CONTENT',
    entityId: content.contentNo || content._id.toString(),
    details: { title: content.title, status: content.status },
  });

  return populateContentQuery(Content.findById(content._id));
}

async function deleteAuthorContent(contentId, authorUser) {
  const content = await getOwnedContentDoc(contentId, authorUser._id);

  if (content.status === CONTENT_STATUS.PUBLISHED) {
    await recordAudit({
      action: 'IMMUTABILITY_BLOCKED',
      actor: authorUser,
      entityType: 'CONTENT',
      entityId: content.contentNo || content._id.toString(),
      details: { attemptedOperation: 'DELETE' },
    });
    throw new AppError('Published content is immutable and cannot be deleted.', 403);
  }

  if (content.status === CONTENT_STATUS.SUBMITTED) {
    throw new AppError('Submitted content cannot be deleted while under editorial review.', 400);
  }

  const entityRef = content.contentNo || content._id.toString();
  const titleSnapshot = content.title;
  await content.deleteOne();

  await recordAudit({
    action: 'CONTENT_DELETED',
    actor: authorUser,
    entityType: 'CONTENT',
    entityId: entityRef,
    details: { title: titleSnapshot },
  });

  return { deletedId: contentId };
}

async function submitAuthorContent(contentId, authorUser) {
  const content = await getOwnedContentDoc(contentId, authorUser._id);

  if (content.status === CONTENT_STATUS.PUBLISHED) {
    await recordAudit({
      action: 'IMMUTABILITY_BLOCKED',
      actor: authorUser,
      entityType: 'CONTENT',
      entityId: content.contentNo || content._id.toString(),
      details: { attemptedOperation: 'RESUBMIT' },
    });
    throw new AppError('Published content is immutable and cannot be submitted again.', 403);
  }

  if (content.status === CONTENT_STATUS.SUBMITTED) {
    throw new AppError('Content has already been submitted for review.', 400);
  }

  const prevStatus = content.status;
  const isResubmit = prevStatus === CONTENT_STATUS.REJECTED;
  const now = new Date();

  content.status = CONTENT_STATUS.SUBMITTED;
  content.submittedAt = now;
  content.rejectionReason = '';
  content.rejectedAt = null;
  content.rejectedBy = null;
  content.decision = null;
  content.history.push({
    action: isResubmit ? 'RESUBMITTED' : 'SUBMITTED',
    fromStatus: prevStatus,
    toStatus: CONTENT_STATUS.SUBMITTED,
    performedBy: toPerformedBy(authorUser),
    remarks: isResubmit ? 'Resubmitted after revision' : 'Submitted for editorial review',
    at: now,
  });
  await content.save();

  await recordAudit({
    action: 'CONTENT_SUBMITTED',
    actor: authorUser,
    entityType: 'CONTENT',
    entityId: content.contentNo || content._id.toString(),
    details: { fromStatus: prevStatus, toStatus: CONTENT_STATUS.SUBMITTED },
  });

  return populateContentQuery(Content.findById(content._id));
}

async function getEditorSubmissions() {
  const [items, counts] = await Promise.all([
    populateContentQuery(
      Content.find({ status: CONTENT_STATUS.SUBMITTED }).sort({ submittedAt: -1, updatedAt: -1 })
    ),
    getEditorCounts(),
  ]);

  return { items, counts };
}

async function getEditorContent({ status } = {}) {
  const filter = { status: { $in: EDITOR_VISIBLE_STATUSES } };

  if (status) {
    const normalizedStatus = String(status).trim().toUpperCase();
    if (normalizedStatus === CONTENT_STATUS.DRAFT) {
      throw new AppError('Editors cannot access unpublished author drafts.', 403);
    }
    if (!EDITOR_VISIBLE_STATUSES.includes(normalizedStatus)) {
      throw new AppError('Invalid status filter for editor content.', 400);
    }
    filter.status = normalizedStatus;
  }

  const [items, counts] = await Promise.all([
    populateContentQuery(Content.find(filter).sort({ updatedAt: -1 })),
    getEditorCounts(),
  ]);

  return { items, counts };
}

async function publishEditorContent(contentId, editorUser, payload = {}) {
  assertValidObjectId(contentId);

  const content = await Content.findById(contentId);
  if (!content) {
    throw new AppError('Content not found.', 404);
  }

  if (content.status === CONTENT_STATUS.PUBLISHED) {
    await recordAudit({
      action: 'IMMUTABILITY_BLOCKED',
      actor: editorUser,
      entityType: 'CONTENT',
      entityId: content.contentNo || content._id.toString(),
      details: { attemptedOperation: 'EDITOR_REPUBLISH' },
    });
    throw new AppError('Published content is immutable and cannot be modified or republished.', 403);
  }

  if (payload && (payload.title !== undefined || payload.body !== undefined)) {
    throw new AppError('Editors cannot modify content title or body.', 403);
  }

  if (content.status !== CONTENT_STATUS.SUBMITTED) {
    throw new AppError('Only submitted content can be published.', 400);
  }

  const now = new Date();
  content.status = CONTENT_STATUS.PUBLISHED;
  content.publishedAt = now;
  content.publishedBy = editorUser._id;
  content.rejectionReason = '';
  content.rejectedAt = null;
  content.rejectedBy = null;
  content.decision = {
    outcome: CONTENT_STATUS.PUBLISHED,
    by: toPerformedBy(editorUser),
    reason: '',
    at: now,
  };
  content.history.push({
    action: 'PUBLISHED',
    fromStatus: CONTENT_STATUS.SUBMITTED,
    toStatus: CONTENT_STATUS.PUBLISHED,
    performedBy: toPerformedBy(editorUser),
    remarks: 'Approved and locked as immutable',
    at: now,
  });
  await content.save();

  await recordAudit({
    action: 'CONTENT_PUBLISHED',
    actor: editorUser,
    entityType: 'CONTENT',
    entityId: content.contentNo || content._id.toString(),
    details: { title: content.title },
  });

  return populateContentQuery(Content.findById(content._id));
}

async function rejectEditorContent(contentId, editorUser, { rejectionReason, title, body } = {}) {
  assertValidObjectId(contentId);

  const content = await Content.findById(contentId);
  if (!content) {
    throw new AppError('Content not found.', 404);
  }

  if (content.status === CONTENT_STATUS.PUBLISHED) {
    await recordAudit({
      action: 'IMMUTABILITY_BLOCKED',
      actor: editorUser,
      entityType: 'CONTENT',
      entityId: content.contentNo || content._id.toString(),
      details: { attemptedOperation: 'EDITOR_REJECT' },
    });
    throw new AppError('Published content is immutable and cannot be rejected or modified.', 403);
  }

  if (title !== undefined || body !== undefined) {
    throw new AppError('Editors cannot modify content title or body.', 403);
  }

  if (content.status !== CONTENT_STATUS.SUBMITTED) {
    throw new AppError('Only submitted content can be rejected.', 400);
  }

  const wfConfig = await WorkflowConfig.getConfig();
  const minLen = wfConfig.minRejectionReasonLength || 3;
  const reason = rejectionReason ? String(rejectionReason).trim() : '';
  if (reason.length < minLen) {
    throw new AppError(`A rejection reason of at least ${minLen} characters is required.`, 400);
  }

  const now = new Date();
  content.status = CONTENT_STATUS.REJECTED;
  content.rejectionReason = reason;
  content.rejectedAt = now;
  content.rejectedBy = editorUser._id;
  content.decision = {
    outcome: CONTENT_STATUS.REJECTED,
    by: toPerformedBy(editorUser),
    reason,
    at: now,
  };
  content.history.push({
    action: 'REJECTED',
    fromStatus: CONTENT_STATUS.SUBMITTED,
    toStatus: CONTENT_STATUS.REJECTED,
    performedBy: toPerformedBy(editorUser),
    remarks: reason,
    at: now,
  });
  await content.save();

  await recordAudit({
    action: 'CONTENT_REJECTED',
    actor: editorUser,
    entityType: 'CONTENT',
    entityId: content.contentNo || content._id.toString(),
    details: { title: content.title, reason },
  });

  return populateContentQuery(Content.findById(content._id));
}

async function getAuditLogs({ entityType, action, limit = 100 } = {}) {
  const filter = {};
  if (entityType) {
    filter.entityType = String(entityType).trim().toUpperCase();
  }
  if (action) {
    filter.action = String(action).trim().toUpperCase();
  }
  const safeLimit = Math.min(Math.max(parseInt(limit, 10) || 100, 1), 500);
  return AuditLog.find(filter).sort({ at: -1 }).limit(safeLimit);
}

async function getWorkflowConfig() {
  return WorkflowConfig.getConfig();
}

async function updateWorkflowConfig(editorUser, payload = {}) {
  const cfg = await WorkflowConfig.getConfig();
  if (payload.maxDraftsPerAuthor !== undefined) {
    const val = Number(payload.maxDraftsPerAuthor);
    if (!Number.isInteger(val) || val < 1 || val > 1000) {
      throw new AppError('maxDraftsPerAuthor must be an integer between 1 and 1000.', 400);
    }
    cfg.maxDraftsPerAuthor = val;
  }
  if (payload.minRejectionReasonLength !== undefined) {
    const val = Number(payload.minRejectionReasonLength);
    if (!Number.isInteger(val) || val < 3 || val > 500) {
      throw new AppError('minRejectionReasonLength must be an integer between 3 and 500.', 400);
    }
    cfg.minRejectionReasonLength = val;
  }

  cfg.updatedBy = {
    userId: editorUser._id,
    name: editorUser.name,
  };
  cfg.updatedAt = new Date();
  await cfg.save();

  await recordAudit({
    action: 'CONFIG_UPDATED',
    actor: editorUser,
    entityType: 'CONFIG',
    entityId: cfg._id,
    details: {
      maxDraftsPerAuthor: cfg.maxDraftsPerAuthor,
      minRejectionReasonLength: cfg.minRejectionReasonLength,
    },
  });

  return cfg;
}

module.exports = {
  createAuthorContent,
  getMyContent,
  getContentById,
  updateAuthorContent,
  deleteAuthorContent,
  submitAuthorContent,
  getEditorSubmissions,
  getEditorContent,
  publishEditorContent,
  rejectEditorContent,
  getAuditLogs,
  getWorkflowConfig,
  updateWorkflowConfig,
};
