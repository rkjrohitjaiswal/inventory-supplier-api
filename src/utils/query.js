const AppError = require('./AppError');

const escapeRegex = (value) => value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

const getPagination = (query) => {
  const page = query.page !== undefined ? Number.parseInt(query.page, 10) : 1;
  const limit = query.limit !== undefined ? Number.parseInt(query.limit, 10) : 20;
  if (Number.isNaN(page) || Number.isNaN(limit) || page < 1 || limit < 1 || limit > 100) {
    throw new AppError('page must be positive and limit must be between 1 and 100', 400);
  }
  return { page, limit, skip: (page - 1) * limit };
};

const getActiveFilter = (value) => {
  if (value === undefined) return {};
  if (value !== 'true' && value !== 'false') throw new AppError('isActive must be true or false', 400);
  return { isActive: value === 'true' };
};

const paginationResponse = (items, total, page, limit) => ({
  items,
  pagination: { page, limit, total, totalPages: Math.ceil(total / limit) }
});

const pick = (source, keys) => keys.reduce((result, key) => {
  if (source[key] !== undefined) result[key] = source[key];
  return result;
}, {});

module.exports = { escapeRegex, getPagination, getActiveFilter, paginationResponse, pick };
