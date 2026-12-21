const crypto = require('crypto');
const mongoose = require('mongoose');
const PurchaseOrder = require('../models/PurchaseOrder');
const Supplier = require('../models/Supplier');
const Location = require('../models/Location');
const Product = require('../models/Product');
const Inventory = require('../models/Inventory');
const AppError = require('../utils/AppError');
const { escapeRegex, getPagination, paginationResponse } = require('../utils/query');
const { syncAlertForProductLocation } = require('../services/stockAlertService');

const population = [
  { path: 'supplier', select: 'name email phone' }, { path: 'location', select: 'name address' },
  { path: 'items.product', select: 'name SKU unit' }, { path: 'createdBy', select: 'name email role' },
  { path: 'approvedBy shippedBy receivedBy cancelledBy', select: 'name email role' },
  { path: 'statusHistory.changedBy', select: 'name email role' }
];
const newOrderNumber = () => `PO-${Date.now()}-${crypto.randomBytes(4).toString('hex').toUpperCase()}`;
const isAdmin = (user) => user.role === 'admin';

const getOrder = async (id) => {
  const order = await PurchaseOrder.findById(id).populate(population);
  if (!order) throw new AppError('Purchase order not found', 404);
  return order;
};
const ensureManagerOwns = (order, user) => {
  if (!isAdmin(user) && order.createdBy._id.toString() !== user._id.toString()) {
    throw new AppError('Managers can only modify purchase orders they created', 403);
  }
};
const transition = async (id, from, to, user, fields = {}, note = null) => {
  const now = new Date();
  const order = await PurchaseOrder.findOneAndUpdate(
    { _id: id, status: from },
    { $set: { status: to, ...fields }, $push: { statusHistory: { status: to, changedBy: user._id, changedAt: now, note } } },
    { new: true, runValidators: true }
  ).populate(population);
  if (!order) {
    const exists = await PurchaseOrder.exists({ _id: id });
    if (!exists) throw new AppError('Purchase order not found', 404);
    throw new AppError(`Purchase order cannot transition from its current status to ${to}`, 409);
  }
  return order;
};

exports.create = async (req, res, next) => {
  try {
    const [supplier, location] = await Promise.all([Supplier.findById(req.body.supplier), Location.findById(req.body.location)]);
    if (!supplier || !supplier.isActive) throw new AppError('Supplier not found or inactive', 400);
    if (!location || !location.isActive) throw new AppError('Location not found or inactive', 400);
    const productIds = req.body.items.map((item) => item.product);
    if (new Set(productIds).size !== productIds.length) throw new AppError('A product may appear only once in an order', 400);
    const products = await Product.find({ _id: { $in: productIds }, isActive: true }).select('_id');
    if (products.length !== productIds.length) throw new AppError('One or more products are invalid or inactive', 400);
    const totalAmount = req.body.items.reduce((total, item) => total + (Number(item.quantity) * Number(item.unitPrice)), 0);
    let order;
    for (let attempt = 0; attempt < 3; attempt += 1) {
      try {
        order = await PurchaseOrder.create({
          orderNumber: newOrderNumber(), supplier: supplier._id, location: location._id, items: req.body.items,
          totalAmount, createdBy: req.user._id, expectedDeliveryDate: req.body.expectedDeliveryDate,
          statusHistory: [{ status: 'draft', changedBy: req.user._id, changedAt: new Date(), note: 'Purchase order created' }]
        });
        break;
      } catch (error) {
        if (error.code !== 11000 || attempt === 2) throw error;
      }
    }
    await order.populate(population);
    return res.status(201).json({ success: true, data: { purchaseOrder: order } });
  } catch (error) { return next(error); }
};

exports.list = async (req, res, next) => {
  try {
    const { page, limit, skip } = getPagination(req.query); const filter = {};
    if (req.query.status) {
      const statuses = ['draft', 'pending_approval', 'approved', 'shipped', 'received', 'cancelled'];
      if (!statuses.includes(req.query.status)) throw new AppError('Invalid purchase order status', 400);
      filter.status = req.query.status;
    }
    if (req.query.supplier) { if (!mongoose.isObjectIdOrHexString(req.query.supplier)) throw new AppError('supplier must be a valid identifier', 400); filter.supplier = req.query.supplier; }
    if (req.query.location) { if (!mongoose.isObjectIdOrHexString(req.query.location)) throw new AppError('location must be a valid identifier', 400); filter.location = req.query.location; }
    if (req.query.search) filter.orderNumber = new RegExp(escapeRegex(req.query.search), 'i');
    const [items, total] = await Promise.all([PurchaseOrder.find(filter).populate(population).sort({ createdAt: -1 }).skip(skip).limit(limit), PurchaseOrder.countDocuments(filter)]);
    return res.json({ success: true, data: { purchaseOrders: paginationResponse(items, total, page, limit) } });
  } catch (error) { return next(error); }
};
exports.getById = async (req, res, next) => { try { return res.json({ success: true, data: { purchaseOrder: await getOrder(req.params.id) } }); } catch (error) { return next(error); } };
exports.submit = async (req, res, next) => { try { const current = await getOrder(req.params.id); ensureManagerOwns(current, req.user); const order = await transition(req.params.id, 'draft', 'pending_approval', req.user, { submittedDate: new Date() }, 'Submitted for approval'); return res.json({ success: true, data: { purchaseOrder: order } }); } catch (error) { return next(error); } };
exports.approve = async (req, res, next) => { try { const order = await transition(req.params.id, 'pending_approval', 'approved', req.user, { approvedBy: req.user._id, approvedDate: new Date() }, 'Approved'); return res.json({ success: true, data: { purchaseOrder: order } }); } catch (error) { return next(error); } };
exports.ship = async (req, res, next) => { try { const current = await getOrder(req.params.id); ensureManagerOwns(current, req.user); const order = await transition(req.params.id, 'approved', 'shipped', req.user, { shippedBy: req.user._id, shippedDate: new Date() }, 'Shipped'); return res.json({ success: true, data: { purchaseOrder: order } }); } catch (error) { return next(error); } };

const inventoryUpdate = async (order, item, user, session) => {
  const filter = { product: item.product, location: order.location, receivedPurchaseOrders: { $ne: order._id } };
  const update = { $inc: { quantity: item.quantity }, $set: { lastUpdated: new Date(), lastUpdatedBy: user._id }, $setOnInsert: { product: item.product, location: order.location }, $addToSet: { receivedPurchaseOrders: order._id } };
  try {
    return await Inventory.findOneAndUpdate(filter, update, { new: true, upsert: true, session, runValidators: true });
  } catch (error) {
    // A simultaneous upsert may lose the unique product/location race. Rechecking without upsert is idempotent.
    if (error.code === 11000) return Inventory.findOneAndUpdate(filter, update, { new: true, session, runValidators: true });
    throw error;
  }
};

const receiveWithTransaction = async (id, user) => {
  const session = await mongoose.startSession(); let received;
  try {
    await session.withTransaction(async () => {
      const order = await PurchaseOrder.findOneAndUpdate(
        { _id: id, status: 'shipped' },
        { $set: { status: 'received', receivedBy: user._id, receivedDate: new Date() }, $push: { statusHistory: { status: 'received', changedBy: user._id, changedAt: new Date(), note: 'Received into inventory' } } },
        { new: true, session, runValidators: true }
      );
      if (!order) throw new AppError('Purchase order cannot be received before it is shipped, or has already been received', 409);
      for (const item of order.items) await inventoryUpdate(order, item, user, session);
      received = order;
    });
  } finally { await session.endSession(); }
  return received;
};

const receiveIdempotently = async (id, user) => {
  const order = await PurchaseOrder.findOne({ _id: id, status: 'shipped' });
  if (!order) throw new AppError('Purchase order cannot be received before it is shipped, or has already been received', 409);
  for (const item of order.items) await inventoryUpdate(order, item, user);
  const received = await PurchaseOrder.findOneAndUpdate(
    { _id: id, status: 'shipped' },
    { $set: { status: 'received', receivedBy: user._id, receivedDate: new Date() }, $push: { statusHistory: { status: 'received', changedBy: user._id, changedAt: new Date(), note: 'Received into inventory (idempotent fallback)' } } },
    { new: true, runValidators: true }
  ).populate(population);
  if (!received) return getOrder(id);
  return received;
};

exports.receive = async (req, res, next) => {
  try {
    const current = await getOrder(req.params.id); ensureManagerOwns(current, req.user);
    let order;
    try { order = await receiveWithTransaction(req.params.id, req.user); await order.populate(population); }
    catch (error) {
      const transactionsUnsupported = /Transaction numbers are only allowed|replica set|mongos/i.test(error.message);
      if (!transactionsUnsupported) throw error;
      order = await receiveIdempotently(req.params.id, req.user);
    }
    await Promise.all(order.items.map((item) => syncAlertForProductLocation(item.product._id || item.product, order.location._id || order.location)));
    return res.json({ success: true, data: { purchaseOrder: order } });
  } catch (error) { return next(error); }
};
exports.cancel = async (req, res, next) => {
  try {
    const current = await getOrder(req.params.id); ensureManagerOwns(current, req.user);
    if (!['draft', 'pending_approval', 'approved'].includes(current.status)) throw new AppError('Purchase order cannot be cancelled in its current status', 409);
    const order = await PurchaseOrder.findOneAndUpdate(
      { _id: req.params.id, status: current.status },
      { $set: { status: 'cancelled', cancelledBy: req.user._id, cancellationReason: req.body.reason }, $push: { statusHistory: { status: 'cancelled', changedBy: req.user._id, changedAt: new Date(), note: req.body.reason } } },
      { new: true, runValidators: true }
    ).populate(population);
    if (!order) throw new AppError('Purchase order status changed before cancellation could be applied', 409);
    return res.json({ success: true, data: { purchaseOrder: order } });
  } catch (error) { return next(error); }
};
