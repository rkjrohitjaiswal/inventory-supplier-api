const { body, param, validationResult } = require('express-validator');
const AppError = require('../utils/AppError');

const validate = (rules) => [...rules, (req, res, next) => {
  const errors = validationResult(req);
  return errors.isEmpty() ? next() : next(new AppError(errors.array()[0].msg, 400));
}];

const inventoryCreate = validate([
  body('product').isMongoId().withMessage('Product must be a valid identifier'),
  body('location').isMongoId().withMessage('Location must be a valid identifier'),
  body('quantity').isFloat({ min: 0 }).withMessage('Quantity must be non-negative')
]);

const inventoryId = validate([param('id').isMongoId().withMessage('Invalid inventory identifier')]);

const quantityUpdate = validate([
  param('id').isMongoId().withMessage('Invalid inventory identifier'),
  body('operation').isIn(['add', 'remove', 'adjust']).withMessage('Operation must be add, remove, or adjust'),
  body('quantity').isFloat().withMessage('Quantity must be a number'),
  body().custom((value) => {
    if ((value.operation === 'add' || value.operation === 'remove') && Number(value.quantity) <= 0) {
      throw new Error('Quantity must be greater than zero for add or remove');
    }
    if (value.operation === 'adjust' && Number(value.quantity) === 0) {
      throw new Error('Adjustment quantity cannot be zero');
    }
    return true;
  })
]);

module.exports = { inventoryCreate, inventoryId, quantityUpdate };
