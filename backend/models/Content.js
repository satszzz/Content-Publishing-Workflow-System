const mongoose = require('mongoose');
const { CONTENT_STATUS } = require('../utils/constants');
const AppError = require('../utils/AppError');

const contentSchema = new mongoose.Schema(
  {
    title: {
      type: String,
      required: [true, 'Title is required.'],
      trim: true,
      minlength: [3, 'Title must be at least 3 characters long.'],
      maxlength: [200, 'Title cannot exceed 200 characters.'],
    },
    body: {
      type: String,
      required: [true, 'Content body is required.'],
      trim: true,
      minlength: [10, 'Content body must be at least 10 characters long.'],
      maxlength: [50000, 'Content body cannot exceed 50,000 characters.'],
    },
    author: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: [true, 'Author reference is required.'],
      index: true,
      immutable: true,
    },
    status: {
      type: String,
      enum: {
        values: Object.values(CONTENT_STATUS),
        message: 'Invalid content status.',
      },
      default: CONTENT_STATUS.DRAFT,
      index: true,
    },
    rejectionReason: {
      type: String,
      trim: true,
      maxlength: [1000, 'Rejection reason cannot exceed 1000 characters.'],
      default: '',
    },
    submittedAt: {
      type: Date,
      default: null,
    },
    publishedAt: {
      type: Date,
      default: null,
    },
    publishedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
    rejectedAt: {
      type: Date,
      default: null,
    },
    rejectedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
  },
  {
    timestamps: true,
  }
);

contentSchema.index({ author: 1, status: 1, updatedAt: -1 });
contentSchema.index({ status: 1, submittedAt: -1 });

// Track whether document was already persisted in PUBLISHED state
contentSchema.post('init', function trackPublishedState(doc) {
  doc._wasPublished = doc.status === CONTENT_STATUS.PUBLISHED;
});

contentSchema.post('save', function updatePublishedState(doc) {
  if (doc.status === CONTENT_STATUS.PUBLISHED) {
    doc._wasPublished = true;
  }
});

// Database-level immutability guard on save()
contentSchema.pre('save', function enforceSaveImmutability(next) {
  if (!this.isNew && this._wasPublished) {
    return next(new AppError('Published content is immutable and cannot be modified.', 403));
  }
  return next();
});

// Database-level immutability guard on query updates
contentSchema.pre(['findOneAndUpdate', 'updateOne', 'updateMany'], async function enforceQueryUpdateImmutability() {
  const existing = await this.model.find(this.getFilter()).select('status').lean();
  if (existing.some((doc) => doc.status === CONTENT_STATUS.PUBLISHED)) {
    throw new AppError('Published content is immutable and cannot be modified.', 403);
  }
});

// Database-level immutability guard on query deletes
contentSchema.pre(
  ['findOneAndDelete', 'deleteOne', 'deleteMany'],
  { query: true, document: false },
  async function enforceQueryDeleteImmutability() {
    const existing = await this.model.find(this.getFilter()).select('status').lean();
    if (existing.some((doc) => doc.status === CONTENT_STATUS.PUBLISHED)) {
      throw new AppError('Published content is immutable and cannot be deleted.', 403);
    }
  }
);

// Database-level immutability guard on document.deleteOne()
contentSchema.pre('deleteOne', { document: true, query: false }, function enforceDocDeleteImmutability(next) {
  if (this._wasPublished || this.status === CONTENT_STATUS.PUBLISHED) {
    return next(new AppError('Published content is immutable and cannot be deleted.', 403));
  }
  return next();
});

const Content = mongoose.model('Content', contentSchema);

module.exports = Content;
