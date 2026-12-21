const { body, param, validationResult } = require('express-validator');
const AppError = require('../utils/AppError');

const validate = (rules) => [...rules, (req, res, next) => {
  const errors = validationResult(req);
  return errors.isEmpty() ? next() : next(new AppError(errors.array()[0].msg, 400));
}];
const objectId = validate([param('id').isMongoId().withMessage('Invalid resource identifier')]);
const active = body('isActive').optional().isBoolean().withMessage('isActive must be a boolean').toBoolean();
const productFields = [
  body('name').trim().isLength({ min: 2, max: 150 }).withMessage('Name must be between 2 and 150 characters'),
  body('SKU').trim().isLength({ min: 2, max: 64 }).withMessage('SKU must be between 2 and 64 characters'),
  body('category').trim().isLength({ min: 1, max: 100 }).withMessage('Category is required'),
  body('unit').trim().isLength({ min: 1, max: 30 }).withMessage('Unit is required'),
  body('minimumStockLevel').isFloat({ min: 0 }).withMessage('Minimum stock level must be non-negative'),
  body('description').optional().trim().isLength({ max: 2000 }).withMessage('Description is too long'), active
];
const supplierFields = [
  body('name').trim().isLength({ min: 2, max: 150 }).withMessage('Name must be between 2 and 150 characters'),
  body('email').trim().isEmail().withMessage('Please provide a valid email address').normalizeEmail(),
  body('phone').trim().matches(/^[+0-9().\-\s]{5,30}$/).withMessage('Please provide a valid phone number'),
  body('address').trim().isLength({ min: 5, max: 500 }).withMessage('Address must be between 5 and 500 characters'),
  body('contactPerson').optional().trim().isLength({ max: 100 }).withMessage('Contact person is too long'), active
];
const locationFields = [
  body('name').trim().isLength({ min: 2, max: 100 }).withMessage('Name must be between 2 and 100 characters'),
  body('address').trim().isLength({ min: 5, max: 500 }).withMessage('Address must be between 5 and 500 characters'), active
];

const optionalize = (fields) => fields.map((rule) => rule.optional({ values: 'undefined' }));
module.exports = {
  productCreate: validate(productFields), productUpdate: validate(optionalize(productFields)),
  supplierCreate: validate(supplierFields), supplierUpdate: validate(optionalize(supplierFields)),
  locationCreate: validate(locationFields), locationUpdate: validate(optionalize(locationFields)), objectId
};
