const express = require('express');
const controller = require('../controllers/purchaseOrderController');
const authenticate = require('../middleware/authenticate');
const authorize = require('../middleware/authorize');
const validator = require('../validators/purchaseOrderValidator');

const router = express.Router();
router.use(authenticate);
router.post('/', authorize('admin', 'manager'), validator.create, controller.create);
router.get('/', authorize('admin', 'manager', 'staff'), controller.list);
router.get('/:id', authorize('admin', 'manager', 'staff'), validator.id, controller.getById);
router.patch('/:id/submit', authorize('admin', 'manager'), validator.id, controller.submit);
router.patch('/:id/approve', authorize('admin'), validator.id, controller.approve);
router.patch('/:id/ship', authorize('admin', 'manager'), validator.id, controller.ship);
router.patch('/:id/receive', authorize('admin', 'manager'), validator.id, controller.receive);
router.patch('/:id/cancel', authorize('admin', 'manager'), validator.cancel, controller.cancel);
module.exports = router;
