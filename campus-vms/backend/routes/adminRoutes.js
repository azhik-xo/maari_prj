const express = require('express');
const {
  getAnalytics,
  getLogs,
  getUsers,
  createUser,
  deleteUser,
  getBlacklist,
  addToBlacklist,
  removeFromBlacklist,
} = require('../controllers/adminController');
const { protect, authorize } = require('../middleware/authMiddleware');

const router = express.Router();

router.use(protect, authorize('ADMIN'));

router.get('/analytics', getAnalytics);
router.get('/logs', getLogs);

router.get('/users', getUsers);
router.post('/users', createUser);
router.delete('/users/:id', deleteUser);

router.get('/blacklist', getBlacklist);
router.post('/blacklist', addToBlacklist);
router.delete('/blacklist/:id', removeFromBlacklist);

module.exports = router;
