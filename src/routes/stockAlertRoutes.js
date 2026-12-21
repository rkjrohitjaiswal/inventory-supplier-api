const express = require('express');
const controller = require('../controllers/stockAlertController');
const authenticate = require('../middleware/authenticate');
const authorize = require('../middleware/authorize');

const router = express.Router();
router.use(authenticate, authorize('admin', 'manager', 'staff'));
router.get('/', controller.list);
router.get('/summary', controller.summary);
router.get('/:id', controller.getById);
module.exports = router;
