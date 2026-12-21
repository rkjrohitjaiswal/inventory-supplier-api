const Location = require('../models/Location');
const Inventory = require('../models/Inventory');
const PurchaseOrder = require('../models/PurchaseOrder');
const AppError = require('../utils/AppError');
const { escapeRegex, getPagination, getActiveFilter, paginationResponse, pick } = require('../utils/query');

const locationFields = ['name', 'address', 'isActive'];

exports.create = async (req, res, next) => { try { const location = await Location.create(pick(req.body, locationFields)); return res.status(201).json({ success: true, data: { location } }); } catch (error) { return next(error); } };
exports.list = async (req, res, next) => {
  try { const { page, limit, skip } = getPagination(req.query); const filter = { ...getActiveFilter(req.query.isActive) }; if (req.query.search) { const search = new RegExp(escapeRegex(req.query.search), 'i'); filter.$or = [{ name: search }, { address: search }]; } const [items, total] = await Promise.all([Location.find(filter).sort({ createdAt: -1 }).skip(skip).limit(limit), Location.countDocuments(filter)]); return res.json({ success: true, data: { locations: paginationResponse(items, total, page, limit) } }); } catch (error) { return next(error); }
};
exports.getById = async (req, res, next) => { try { const location = await Location.findById(req.params.id); if (!location) throw new AppError('Location not found', 404); return res.json({ success: true, data: { location } }); } catch (error) { return next(error); } };
exports.update = async (req, res, next) => { try { const location = await Location.findByIdAndUpdate(req.params.id, pick(req.body, locationFields), { new: true, runValidators: true }); if (!location) throw new AppError('Location not found', 404); return res.json({ success: true, data: { location } }); } catch (error) { return next(error); } };
exports.remove = async (req, res, next) => { try { const [inventory, purchaseOrder] = await Promise.all([Inventory.exists({ location: req.params.id }), PurchaseOrder.exists({ location: req.params.id })]); if (inventory || purchaseOrder) throw new AppError('Location cannot be deleted because it is referenced by inventory or a purchase order', 409); const location = await Location.findByIdAndDelete(req.params.id); if (!location) throw new AppError('Location not found', 404); return res.status(204).send(); } catch (error) { return next(error); } };
