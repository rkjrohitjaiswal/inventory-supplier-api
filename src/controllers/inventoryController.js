const mongoose = require('mongoose');
const Inventory = require('../models/Inventory');
const Product = require('../models/Product');
const Location = require('../models/Location');
const AppError = require('../utils/AppError');
const { escapeRegex, getPagination, paginationResponse } = require('../utils/query');
const { syncStockAlert } = require('../services/stockAlertService');

const inventoryPopulation = [
  { path: 'product', select: 'name SKU category unit minimumStockLevel isActive' },
  { path: 'location', select: 'name address isActive' },
  { path: 'lastUpdatedBy', select: 'name email role' }
];

const toObjectId = (value, name) => {
  if (!mongoose.isObjectIdOrHexString(value)) throw new AppError(`${name} must be a valid identifier`, 400);
  return new mongoose.Types.ObjectId(value);
};

const inventoryFilter = async (query) => {
  const filter = {};
  if (query.product) filter.product = toObjectId(query.product, 'product');
  if (query.location) filter.location = toObjectId(query.location, 'location');
  if (query.stockStatus !== undefined) {
    if (query.stockStatus === 'inStock') filter.quantity = { $gt: 0 };
    else if (query.stockStatus === 'outOfStock') filter.quantity = 0;
    else throw new AppError('stockStatus must be inStock or outOfStock', 400);
  }
  if (query.search) {
    const search = new RegExp(escapeRegex(query.search), 'i');
    const [products, locations] = await Promise.all([
      Product.find({ $or: [{ name: search }, { SKU: search }] }).select('_id'),
      Location.find({ $or: [{ name: search }, { address: search }] }).select('_id')
    ]);
    filter.$or = [{ product: { $in: products.map((item) => item._id) } }, { location: { $in: locations.map((item) => item._id) } }];
  }
  return filter;
};

exports.create = async (req, res, next) => {
  try {
    const [product, location] = await Promise.all([Product.findById(req.body.product), Location.findById(req.body.location)]);
    if (!product || !product.isActive) throw new AppError('Product not found or inactive', 400);
    if (!location || !location.isActive) throw new AppError('Location not found or inactive', 400);
    const inventory = await Inventory.create({
      product: req.body.product,
      location: req.body.location,
      quantity: req.body.quantity,
      lastUpdated: new Date(),
      lastUpdatedBy: req.user._id
    });
    await syncStockAlert(inventory);
    await inventory.populate(inventoryPopulation);
    return res.status(201).json({ success: true, data: { inventory } });
  } catch (error) { return next(error); }
};

exports.list = async (req, res, next) => {
  try {
    const { page, limit, skip } = getPagination(req.query);
    const filter = await inventoryFilter(req.query);
    const [items, total] = await Promise.all([
      Inventory.find(filter).populate(inventoryPopulation).sort({ updatedAt: -1 }).skip(skip).limit(limit),
      Inventory.countDocuments(filter)
    ]);
    return res.json({ success: true, data: { inventory: paginationResponse(items, total, page, limit) } });
  } catch (error) { return next(error); }
};

exports.getById = async (req, res, next) => {
  try {
    const inventory = await Inventory.findById(req.params.id).populate(inventoryPopulation);
    if (!inventory) throw new AppError('Inventory record not found', 404);
    return res.json({ success: true, data: { inventory } });
  } catch (error) { return next(error); }
};

exports.updateQuantity = async (req, res, next) => {
  try {
    const amount = Number(req.body.quantity);
    const delta = req.body.operation === 'add' ? amount : req.body.operation === 'remove' ? -amount : amount;
    const now = new Date();
    const inventory = await Inventory.findOneAndUpdate(
      { _id: req.params.id, $expr: { $gte: [{ $add: ['$quantity', delta] }, 0] } },
      { $inc: { quantity: delta }, $set: { lastUpdated: now, lastUpdatedBy: req.user._id } },
      { new: true, runValidators: true }
    ).populate(inventoryPopulation);

    if (!inventory) {
      const exists = await Inventory.exists({ _id: req.params.id });
      if (!exists) throw new AppError('Inventory record not found', 404);
      throw new AppError('Stock operation would result in a negative quantity', 409);
    }
    await syncStockAlert(inventory);
    return res.json({ success: true, data: { inventory, operation: req.body.operation, quantityChange: delta } });
  } catch (error) { return next(error); }
};

exports.summary = async (req, res, next) => {
  try {
    const match = await inventoryFilter(req.query);
    const [summary] = await Inventory.aggregate([
      { $match: match },
      { $facet: {
        overview: [
          { $group: { _id: null, totalQuantity: { $sum: '$quantity' }, totalRecords: { $sum: 1 }, products: { $addToSet: '$product' } } },
          { $project: { _id: 0, totalQuantity: 1, totalRecords: 1, totalProducts: { $size: '$products' } } }
        ],
        byLocation: [
          { $lookup: { from: 'locations', localField: 'location', foreignField: '_id', as: 'location' } }, { $unwind: '$location' },
          { $group: { _id: '$location._id', locationName: { $first: '$location.name' }, address: { $first: '$location.address' }, totalQuantity: { $sum: '$quantity' }, inventoryRecords: { $sum: 1 }, products: { $addToSet: '$product' } } },
          { $project: { _id: 0, locationId: '$_id', locationName: 1, address: 1, totalQuantity: 1, inventoryRecords: 1, totalProducts: { $size: '$products' } } }, { $sort: { locationName: 1 } }
        ],
        byProduct: [
          { $lookup: { from: 'products', localField: 'product', foreignField: '_id', as: 'product' } }, { $unwind: '$product' },
          { $group: { _id: '$product._id', productName: { $first: '$product.name' }, SKU: { $first: '$product.SKU' }, unit: { $first: '$product.unit' }, totalQuantity: { $sum: '$quantity' }, locations: { $addToSet: '$location' } } },
          { $project: { _id: 0, productId: '$_id', productName: 1, SKU: 1, unit: 1, totalQuantity: 1, locationCount: { $size: '$locations' } } }, { $sort: { productName: 1 } }
        ],
        lowStock: [
          { $lookup: { from: 'products', localField: 'product', foreignField: '_id', as: 'product' } }, { $unwind: '$product' },
          { $match: { $expr: { $lte: ['$quantity', '$product.minimumStockLevel'] } } }, { $count: 'count' }
        ]
      } }
    ]);
    const overview = summary?.overview[0] || { totalQuantity: 0, totalRecords: 0, totalProducts: 0 };
    return res.json({ success: true, data: { ...overview, lowStockProductCount: summary?.lowStock[0]?.count || 0, byLocation: summary?.byLocation || [], byProduct: summary?.byProduct || [] } });
  } catch (error) { return next(error); }
};

exports.lowStock = async (req, res, next) => {
  try {
    const { page, limit, skip } = getPagination(req.query);
    const match = await inventoryFilter(req.query);
    const [result] = await Inventory.aggregate([
      { $match: match },
      { $lookup: { from: 'products', localField: 'product', foreignField: '_id', as: 'product' } }, { $unwind: '$product' },
      { $match: { 'product.isActive': true, $expr: { $lte: ['$quantity', '$product.minimumStockLevel'] } } },
      { $lookup: { from: 'locations', localField: 'location', foreignField: '_id', as: 'location' } }, { $unwind: '$location' }, { $match: { 'location.isActive': true } },
      { $project: { _id: 0, inventoryId: '$_id', availableQuantity: '$quantity', lastUpdated: 1, product: { id: '$product._id', name: '$product.name', SKU: '$product.SKU', minimumStockLevel: '$product.minimumStockLevel', unit: '$product.unit' }, location: { id: '$location._id', name: '$location.name', address: '$location.address' } } },
      { $facet: { items: [{ $sort: { 'product.name': 1, 'location.name': 1 } }, { $skip: skip }, { $limit: limit }], metadata: [{ $count: 'total' }] } }
    ]);
    const total = result?.metadata[0]?.total || 0;
    return res.json({ success: true, data: { lowStock: paginationResponse(result?.items || [], total, page, limit) } });
  } catch (error) { return next(error); }
};
