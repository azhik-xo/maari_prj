const express = require('express');
const {
  scanPass,
  createWalkIn,
  getLiveCampusStatus,
} = require('../controllers/securityController');
const { protect, authorize } = require('../middleware/authMiddleware');

const router = express.Router();

router.use(protect, authorize('SECURITY', 'ADMIN'));

router.post('/scan', scanPass);
router.post('/walk-in', createWalkIn);
router.get('/live', getLiveCampusStatus);

module.exports = router;
