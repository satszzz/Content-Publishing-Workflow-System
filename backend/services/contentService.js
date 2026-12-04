const mongoose = require('mongoose');
const Content = require('../models/Content');
const {
  ROLES,
  CONTENT_STATUS,
  EDITABLE_STATUSES,
  EDITOR_VISIBLE_STATUSES,
} = require('../utils/constants');
const AppError = require('../utils/AppError');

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

async function createAuthorContent(authorId, { title, body }) {
  if (!title || !String(title).trim()) {
    throw new AppError('Title is required.', 400);
  }
  if (!body || !String(body).trim()) {
    throw new AppError('Content body is required.', 400);
  }

  const created = await Content.create({
    title: String(title).trim(),
    body: String(body).trim(),
    author: authorId,
    status: CONTENT_STATUS.DRAFT,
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

async function updateAuthorContent(contentId, authorId, { title, body }) {
  const content = await getOwnedContentDoc(contentId, authorId);

  if (content.status === CONTENT_STATUS.PUBLISHED) {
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

  content.title = String(title).trim();
  content.body = String(body).trim();
  await content.save();

  return populateContentQuery(Content.findById(content._id));
}

async function deleteAuthorContent(contentId, authorId) {
  const content = await getOwnedContentDoc(contentId, authorId);

  if (content.status === CONTENT_STATUS.PUBLISHED) {
    throw new AppError('Published content is immutable and cannot be deleted.', 403);
  }

  if (content.status === CONTENT_STATUS.SUBMITTED) {
    throw new AppError('Submitted content cannot be deleted while under editorial review.', 400);
  }

  await content.deleteOne();
  return { deletedId: contentId };
}

async function submitAuthorContent(contentId, authorId) {
  const content = await getOwnedContentDoc(contentId, authorId);

  if (content.status === CONTENT_STATUS.PUBLISHED) {
    throw new AppError('Published content is immutable and cannot be submitted again.', 403);
  }

  if (content.status === CONTENT_STATUS.SUBMITTED) {
    throw new AppError('Content has already been submitted for review.', 400);
  }

  content.status = CONTENT_STATUS.SUBMITTED;
  content.submittedAt = new Date();
  content.rejectionReason = '';
  content.rejectedAt = null;
  content.rejectedBy = null;
  await content.save();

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

async function publishEditorContent(contentId, editorId, payload = {}) {
  assertValidObjectId(contentId);

  const content = await Content.findById(contentId);
  if (!content) {
    throw new AppError('Content not found.', 404);
  }

  if (content.status === CONTENT_STATUS.PUBLISHED) {
    throw new AppError('Published content is immutable and cannot be modified or republished.', 403);
  }

  if (payload && (payload.title !== undefined || payload.body !== undefined)) {
    throw new AppError('Editors cannot modify content title or body.', 403);
  }

  if (content.status !== CONTENT_STATUS.SUBMITTED) {
    throw new AppError('Only submitted content can be published.', 400);
  }

  content.status = CONTENT_STATUS.PUBLISHED;
  content.publishedAt = new Date();
  content.publishedBy = editorId;
  content.rejectionReason = '';
  content.rejectedAt = null;
  content.rejectedBy = null;
  await content.save();

  return populateContentQuery(Content.findById(content._id));
}

async function rejectEditorContent(contentId, editorId, { rejectionReason, title, body } = {}) {
  assertValidObjectId(contentId);

  const content = await Content.findById(contentId);
  if (!content) {
    throw new AppError('Content not found.', 404);
  }

  if (content.status === CONTENT_STATUS.PUBLISHED) {
    throw new AppError('Published content is immutable and cannot be rejected or modified.', 403);
  }

  if (title !== undefined || body !== undefined) {
    throw new AppError('Editors cannot modify content title or body.', 403);
  }

  if (content.status !== CONTENT_STATUS.SUBMITTED) {
    throw new AppError('Only submitted content can be rejected.', 400);
  }

  const reason = rejectionReason ? String(rejectionReason).trim() : '';
  if (reason.length < 3) {
    throw new AppError('A rejection reason of at least 3 characters is required.', 400);
  }

  content.status = CONTENT_STATUS.REJECTED;
  content.rejectionReason = reason;
  content.rejectedAt = new Date();
  content.rejectedBy = editorId;
  await content.save();

  return populateContentQuery(Content.findById(content._id));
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
};
