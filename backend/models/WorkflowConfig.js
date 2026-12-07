const mongoose = require('mongoose');

const workflowConfigSchema = new mongoose.Schema(
  {
    _id: {
      type: String,
      default: 'PUBLISHING_WORKFLOW',
    },
    maxDraftsPerAuthor: {
      type: Number,
      default: 50,
      min: 1,
      max: 1000,
    },
    minRejectionReasonLength: {
      type: Number,
      default: 3,
      min: 3,
      max: 500,
    },
    updatedBy: {
      userId: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'User',
        default: null,
      },
      name: {
        type: String,
        default: 'System',
      },
    },
    updatedAt: {
      type: Date,
      default: Date.now,
    },
  },
  {
    collection: 'workflow_config',
    versionKey: 'version',
  }
);

workflowConfigSchema.statics.getConfig = async function getConfig() {
  let cfg = await this.findById('PUBLISHING_WORKFLOW');
  if (!cfg) {
    cfg = await this.create({ _id: 'PUBLISHING_WORKFLOW' });
  }
  return cfg;
};

const WorkflowConfig = mongoose.model('WorkflowConfig', workflowConfigSchema);

module.exports = WorkflowConfig;
