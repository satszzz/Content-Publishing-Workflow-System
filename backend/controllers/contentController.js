const contentService = require('../services/contentService');

async function createContent(req, res, next) {
  try {
    const content = await contentService.createAuthorContent(req.user._id, req.body || {});
    res.status(201).json({
      success: true,
      message: 'Content draft created successfully.',
      content,
    });
  } catch (err) {
    next(err);
  }
}

async function getMyContent(req, res, next) {
  try {
    const data = await contentService.getMyContent(req.user._id, {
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

async function getContentById(req, res, next) {
  try {
    const content = await contentService.getContentById(req.params.id, req.user);
    res.status(200).json({
      success: true,
      content,
    });
  } catch (err) {
    next(err);
  }
}

async function updateContent(req, res, next) {
  try {
    const content = await contentService.updateAuthorContent(
      req.params.id,
      req.user._id,
      req.body || {}
    );
    res.status(200).json({
      success: true,
      message: 'Content updated successfully.',
      content,
    });
  } catch (err) {
    next(err);
  }
}

async function deleteContent(req, res, next) {
  try {
    const result = await contentService.deleteAuthorContent(req.params.id, req.user._id);
    res.status(200).json({
      success: true,
      message: 'Content deleted successfully.',
      ...result,
    });
  } catch (err) {
    next(err);
  }
}

async function submitContent(req, res, next) {
  try {
    const content = await contentService.submitAuthorContent(req.params.id, req.user._id);
    res.status(200).json({
      success: true,
      message: 'Content submitted for editorial review.',
      content,
    });
  } catch (err) {
    next(err);
  }
}

module.exports = {
  createContent,
  getMyContent,
  getContentById,
  updateContent,
  deleteContent,
  submitContent,
};
