const express = require('express');
const controller = require('../controllers/productController');
const authenticate = require('../middleware/authenticate');
const authorize = require('../middleware/authorize');
const validator = require('../validators/resourceValidators');

const router = express.Router();
router.use(authenticate);
router.route('/').post(authorize('admin', 'manager'), validator.productCreate, controller.create).get(authorize('admin', 'manager', 'staff'), controller.list);
router.route('/:id').get(authorize('admin', 'manager', 'staff'), validator.objectId, controller.getById).put(authorize('admin', 'manager'), validator.objectId, validator.productUpdate, controller.update).delete(authorize('admin'), validator.objectId, controller.deactivate);
module.exports = router;
