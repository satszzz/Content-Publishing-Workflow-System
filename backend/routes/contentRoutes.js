const express = require('express');
const contentController = require('../controllers/contentController');
const { protect, authorizeRoles } = require('../middleware/authMiddleware');
const { ROLES } = require('../utils/constants');

const router = express.Router();

router.use(protect);

router.post('/', authorizeRoles(ROLES.AUTHOR), contentController.createContent);
router.get('/my', authorizeRoles(ROLES.AUTHOR), contentController.getMyContent);
router.get('/:id', contentController.getContentById);
router.put('/:id', authorizeRoles(ROLES.AUTHOR), contentController.updateContent);
router.delete('/:id', authorizeRoles(ROLES.AUTHOR), contentController.deleteContent);
router.patch('/:id/submit', authorizeRoles(ROLES.AUTHOR), contentController.submitContent);

module.exports = router;
