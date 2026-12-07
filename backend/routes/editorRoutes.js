const express = require('express');
const editorController = require('../controllers/editorController');
const { protect, authorizeRoles } = require('../middleware/authMiddleware');
const { ROLES } = require('../utils/constants');

const router = express.Router();

router.use(protect, authorizeRoles(ROLES.EDITOR));

router.get('/submissions', editorController.getSubmissions);
router.get('/content', editorController.getEditorContent);
router.patch('/content/:id/publish', editorController.publishContent);
router.patch('/content/:id/reject', editorController.rejectContent);
router.get('/audit-logs', editorController.getAuditLogs);
router.get('/config', editorController.getConfig);
router.put('/config', editorController.updateConfig);

module.exports = router;
