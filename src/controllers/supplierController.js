const Supplier = require('../models/Supplier');
const PurchaseOrder = require('../models/PurchaseOrder');
const AppError = require('../utils/AppError');
const { escapeRegex, getPagination, getActiveFilter, paginationResponse, pick } = require('../utils/query');

const supplierFields = ['name', 'contactPerson', 'email', 'phone', 'address', 'isActive'];

exports.create = async (req, res, next) => { try { const supplier = await Supplier.create(pick(req.body, supplierFields)); return res.status(201).json({ success: true, data: { supplier } }); } catch (error) { return next(error); } };
exports.list = async (req, res, next) => {
  try {
    const { page, limit, skip } = getPagination(req.query); const filter = { ...getActiveFilter(req.query.isActive) };
    if (req.query.search) { const search = new RegExp(escapeRegex(req.query.search), 'i'); filter.$or = [{ name: search }, { email: search }, { contactPerson: search }]; }
    const [items, total] = await Promise.all([Supplier.find(filter).sort({ createdAt: -1 }).skip(skip).limit(limit), Supplier.countDocuments(filter)]);
    return res.json({ success: true, data: { suppliers: paginationResponse(items, total, page, limit) } });
  } catch (error) { return next(error); }
};
exports.getById = async (req, res, next) => { try { const supplier = await Supplier.findById(req.params.id); if (!supplier) throw new AppError('Supplier not found', 404); return res.json({ success: true, data: { supplier } }); } catch (error) { return next(error); } };
exports.update = async (req, res, next) => { try { const supplier = await Supplier.findByIdAndUpdate(req.params.id, pick(req.body, supplierFields), { new: true, runValidators: true }); if (!supplier) throw new AppError('Supplier not found', 404); return res.json({ success: true, data: { supplier } }); } catch (error) { return next(error); } };
exports.remove = async (req, res, next) => { try { if (await PurchaseOrder.exists({ supplier: req.params.id })) throw new AppError('Supplier cannot be deleted because it is referenced by a purchase order', 409); const supplier = await Supplier.findByIdAndDelete(req.params.id); if (!supplier) throw new AppError('Supplier not found', 404); return res.status(204).send(); } catch (error) { return next(error); } };
