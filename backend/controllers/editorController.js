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
      req.user._id,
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
      req.user._id,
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

module.exports = {
  getSubmissions,
  getEditorContent,
  publishContent,
  rejectContent,
};
