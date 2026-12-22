const express = require('express');
const controller = require('../controllers/userController');
const authenticate = require('../middleware/authenticate');
const authorize = require('../middleware/authorize');
const validator = require('../validators/userValidator');

const router = express.Router();

router.use(authenticate, authorize('admin'));
router.post('/', validator.createUser, controller.create);
router.get('/', controller.list);
router.patch('/:id', validator.updateUser, controller.update);

module.exports = router;
