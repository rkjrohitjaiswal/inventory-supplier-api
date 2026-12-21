const mongoose = require('mongoose');
const StockAlert = require('../models/StockAlert');
const AppError = require('../utils/AppError');
const { getPagination, paginationResponse } = require('../utils/query');

const populate = [{ path: 'product', select: 'name SKU minimumStockLevel isActive' }, { path: 'location', select: 'name address isActive' }];
const valid = (value, allowed, name) => { if (value !== undefined && !allowed.includes(value)) throw new AppError(`Invalid ${name}`, 400); };
const filters = (query) => {
  const filter = {};
  if (query.product) { if (!mongoose.isObjectIdOrHexString(query.product)) throw new AppError('product must be a valid identifier', 400); filter.product = query.product; }
  if (query.location) { if (!mongoose.isObjectIdOrHexString(query.location)) throw new AppError('location must be a valid identifier', 400); filter.location = query.location; }
  valid(query.severity, ['low', 'critical'], 'severity'); valid(query.status, ['active', 'resolved'], 'status');
  if (query.severity) filter.severity = query.severity; if (query.status) filter.status = query.status;
  return filter;
};

exports.list = async (req, res, next) => {
  try { const { page, limit, skip } = getPagination(req.query); const filter = filters(req.query); const [items, total] = await Promise.all([StockAlert.find(filter).populate(populate).sort({ triggeredAt: -1 }).skip(skip).limit(limit), StockAlert.countDocuments(filter)]); return res.json({ success: true, data: { alerts: paginationResponse(items, total, page, limit) } }); } catch (error) { return next(error); }
};
exports.getById = async (req, res, next) => { try { if (!mongoose.isObjectIdOrHexString(req.params.id)) throw new AppError('Invalid alert identifier', 400); const alert = await StockAlert.findById(req.params.id).populate(populate); if (!alert) throw new AppError('Stock alert not found', 404); return res.json({ success: true, data: { alert } }); } catch (error) { return next(error); } };
exports.summary = async (req, res, next) => {
  try {
    const [summary] = await StockAlert.aggregate([
      {
        $group: {
          _id: null,
          total: { $sum: 1 },
          active: { $sum: { $cond: [{ $eq: ['$status', 'active'] }, 1, 0] } },
          resolved: { $sum: { $cond: [{ $eq: ['$status', 'resolved'] }, 1, 0] } },
          criticalActive: { $sum: { $cond: [{ $and: [{ $eq: ['$status', 'active'] }, { $eq: ['$severity', 'critical'] }] }, 1, 0] } },
          lowActive: { $sum: { $cond: [{ $and: [{ $eq: ['$status', 'active'] }, { $eq: ['$severity', 'low'] }] }, 1, 0] } }
        }
      },
      { $project: { _id: 0, total: 1, active: 1, resolved: 1, criticalActive: 1, lowActive: 1 } }
    ]);
    return res.json({ success: true, data: summary || { total: 0, active: 0, resolved: 0, criticalActive: 0, lowActive: 0 } });
  } catch (error) { return next(error); }
};
