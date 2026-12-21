const Product = require('../models/Product');
const AppError = require('../utils/AppError');
const { escapeRegex, getPagination, getActiveFilter, paginationResponse, pick } = require('../utils/query');

const productFields = ['name', 'SKU', 'description', 'category', 'unit', 'minimumStockLevel', 'isActive'];

exports.create = async (req, res, next) => {
  try { const product = await Product.create(pick(req.body, productFields)); return res.status(201).json({ success: true, data: { product } }); } catch (error) { return next(error); }
};
exports.list = async (req, res, next) => {
  try {
    const { page, limit, skip } = getPagination(req.query);
    const filter = { ...getActiveFilter(req.query.isActive) };
    if (req.query.category) filter.category = new RegExp(`^${escapeRegex(req.query.category)}$`, 'i');
    if (req.query.search) {
      const search = new RegExp(escapeRegex(req.query.search), 'i');
      filter.$or = [{ name: search }, { SKU: search }];
    }
    const [items, total] = await Promise.all([Product.find(filter).sort({ createdAt: -1 }).skip(skip).limit(limit), Product.countDocuments(filter)]);
    return res.status(200).json({ success: true, data: { products: paginationResponse(items, total, page, limit) } });
  } catch (error) { return next(error); }
};
exports.getById = async (req, res, next) => {
  try { const product = await Product.findById(req.params.id); if (!product) throw new AppError('Product not found', 404); return res.json({ success: true, data: { product } }); } catch (error) { return next(error); }
};
exports.update = async (req, res, next) => {
  try { const product = await Product.findByIdAndUpdate(req.params.id, pick(req.body, productFields), { new: true, runValidators: true }); if (!product) throw new AppError('Product not found', 404); return res.json({ success: true, data: { product } }); } catch (error) { return next(error); }
};
exports.deactivate = async (req, res, next) => {
  try { const product = await Product.findByIdAndUpdate(req.params.id, { isActive: false }, { new: true }); if (!product) throw new AppError('Product not found', 404); return res.json({ success: true, data: { product } }); } catch (error) { return next(error); }
};
