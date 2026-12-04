const express = require('express');
const {
  getHosts,
  registerVisitor,
  getVisitorPass,
  getMyRequests,
  updateVisitorStatus,
} = require('../controllers/visitorController');
const { protect, authorize } = require('../middleware/authMiddleware');

const router = express.Router();

// Public visitor endpoints
router.get('/hosts', getHosts);
router.post('/register', registerVisitor);
router.get('/pass/:id', getVisitorPass);

// Protected staff endpoints
router.get('/my-requests', protect, authorize('STAFF', 'ADMIN'), getMyRequests);
router.patch('/:id/status', protect, authorize('STAFF', 'ADMIN'), updateVisitorStatus);

module.exports = router;
