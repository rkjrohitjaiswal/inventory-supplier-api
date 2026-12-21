const { body, param, validationResult } = require('express-validator');
const AppError = require('../utils/AppError');

const validate = (rules) => [...rules, (req, res, next) => {
  const errors = validationResult(req);
  return errors.isEmpty() ? next() : next(new AppError(errors.array()[0].msg, 400));
}];

const create = validate([
  body('supplier').isMongoId().withMessage('Supplier must be a valid identifier'),
  body('location').isMongoId().withMessage('Location must be a valid identifier'),
  body('items').isArray({ min: 1 }).withMessage('At least one purchase order item is required'),
  body('items.*.product').isMongoId().withMessage('Each item product must be a valid identifier'),
  body('items.*.quantity').isFloat({ gt: 0 }).withMessage('Item quantity must be greater than zero'),
  body('items.*.unitPrice').isFloat({ min: 0 }).withMessage('Item unit price must be non-negative'),
  body('expectedDeliveryDate').optional().isISO8601().toDate().withMessage('Expected delivery date must be a valid date')
]);
const id = validate([param('id').isMongoId().withMessage('Invalid purchase order identifier')]);
const cancel = validate([
  param('id').isMongoId().withMessage('Invalid purchase order identifier'),
  body('reason').trim().isLength({ min: 3, max: 500 }).withMessage('Cancellation reason must be between 3 and 500 characters')
]);

module.exports = { create, id, cancel };
