const { body, validationResult } = require('express-validator');
const AppError = require('../utils/AppError');

const validate = (rules) => [...rules, (req, res, next) => {
  const errors = validationResult(req);
  return errors.isEmpty() ? next() : next(new AppError(errors.array()[0].msg, 400));
}];

const register = validate([
  body('name').trim().isLength({ min: 2, max: 100 }).withMessage('Name must be between 2 and 100 characters'),
  body('email').trim().isEmail().withMessage('Please provide a valid email address').normalizeEmail(),
  body('password').isString().isLength({ min: 8, max: 128 }).withMessage('Password must be between 8 and 128 characters')
]);
const login = validate([
  body('email').trim().isEmail().withMessage('Please provide a valid email address').normalizeEmail(),
  body('password').isString().notEmpty().withMessage('Password is required')
]);

module.exports = { register, login };
