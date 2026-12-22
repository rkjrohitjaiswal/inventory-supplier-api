const { body, param, validationResult } = require('express-validator');
const AppError = require('../utils/AppError');

const validate = (rules) => [...rules, (req, res, next) => {
  const errors = validationResult(req);
  return errors.isEmpty() ? next() : next(new AppError(errors.array()[0].msg, 400));
}];

const ROLES = ['admin', 'manager', 'staff'];

const createUser = validate([
  body('name').trim().isLength({ min: 2, max: 100 }).withMessage('Name must be between 2 and 100 characters'),
  body('email').trim().isEmail().withMessage('Please provide a valid email address').normalizeEmail(),
  body('password').isString().isLength({ min: 8, max: 128 }).withMessage('Password must be between 8 and 128 characters'),
  body('role').optional().isIn(ROLES).withMessage('Role must be admin, manager, or staff')
]);

const updateUser = validate([
  param('id').isMongoId().withMessage('Invalid user identifier'),
  body('role').optional().isIn(ROLES).withMessage('Role must be admin, manager, or staff'),
  body('isActive').optional().isBoolean().withMessage('isActive must be a boolean')
]);

module.exports = { createUser, updateUser };
