const contentService = require('../services/contentService');

async function getSubmissions(req, res, next) {
  try {
    const data = await contentService.getEditorSubmissions();
    res.status(200).json({
      success: true,
      items: data.items,
      counts: data.counts,
    });
  } catch (err) {
    next(err);
  }
}

async function getEditorContent(req, res, next) {
  try {
    const data = await contentService.getEditorContent({
      status: req.query.status,
    });
    res.status(200).json({
      success: true,
      items: data.items,
      counts: data.counts,
    });
  } catch (err) {
    next(err);
  }
}

async function publishContent(req, res, next) {
  try {
    const content = await contentService.publishEditorContent(
      req.params.id,
      req.user,
      req.body || {}
    );
    res.status(200).json({
      success: true,
      message: 'Content published successfully and locked as read-only.',
      content,
    });
  } catch (err) {
    next(err);
  }
}

async function rejectContent(req, res, next) {
  try {
    const content = await contentService.rejectEditorContent(
      req.params.id,
      req.user,
      req.body || {}
    );
    res.status(200).json({
      success: true,
      message: 'Content rejected and returned to author with feedback.',
      content,
    });
  } catch (err) {
    next(err);
  }
}

async function getAuditLogs(req, res, next) {
  try {
    const logs = await contentService.getAuditLogs({
      entityType: req.query.entityType,
      action: req.query.action,
      limit: req.query.limit,
    });
    res.status(200).json({
      success: true,
      items: logs,
    });
  } catch (err) {
    next(err);
  }
}

async function getConfig(req, res, next) {
  try {
    const config = await contentService.getWorkflowConfig();
    res.status(200).json({
      success: true,
      config,
    });
  } catch (err) {
    next(err);
  }
}

async function updateConfig(req, res, next) {
  try {
    const config = await contentService.updateWorkflowConfig(req.user, req.body || {});
    res.status(200).json({
      success: true,
      message: 'Workflow settings updated.',
      config,
    });
  } catch (err) {
    next(err);
  }
}

module.exports = {
  getSubmissions,
  getEditorContent,
  publishContent,
  rejectContent,
  getAuditLogs,
  getConfig,
  updateConfig,
};
