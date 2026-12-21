const express = require('express');
const controller = require('../controllers/inventoryController');
const authenticate = require('../middleware/authenticate');
const authorize = require('../middleware/authorize');
const validator = require('../validators/inventoryValidator');

const router = express.Router();
router.use(authenticate);
router.post('/', authorize('admin', 'manager'), validator.inventoryCreate, controller.create);
router.get('/', authorize('admin', 'manager', 'staff'), controller.list);
router.get('/summary', authorize('admin', 'manager', 'staff'), controller.summary);
router.get('/low-stock', authorize('admin', 'manager', 'staff'), controller.lowStock);
router.get('/:id', authorize('admin', 'manager', 'staff'), validator.inventoryId, controller.getById);
router.patch('/:id/quantity', authorize('admin', 'manager'), validator.quantityUpdate, controller.updateQuantity);
module.exports = router;
