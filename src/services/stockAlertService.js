const Inventory = require('../models/Inventory');
const StockAlert = require('../models/StockAlert');

const activeAlertFilter = (product, location) => ({ product, location, status: 'active' });

const syncStockAlert = async (inventory) => {
  const rawProductId = inventory.product?._id || inventory.product;
  const rawLocationId = inventory.location?._id || inventory.location;
  const product = inventory.product?.minimumStockLevel === undefined
    ? await inventory.populate([{ path: 'product', select: 'minimumStockLevel isActive' }, { path: 'location', select: 'isActive' }])
    : inventory;
  const now = new Date();
  if (!product.product || !product.location || !product.product.isActive || !product.location.isActive) {
    if (rawProductId && rawLocationId) await StockAlert.updateMany(activeAlertFilter(rawProductId, rawLocationId), { $set: { status: 'resolved', resolvedAt: now, lastCheckedAt: now } });
    return null;
  }
  const minimumStockLevel = product.product.minimumStockLevel;
  if (inventory.quantity > minimumStockLevel) {
    await StockAlert.updateMany(activeAlertFilter(product.product._id, product.location._id), { $set: { status: 'resolved', resolvedAt: now, lastCheckedAt: now } });
    return null;
  }
  const update = {
    $set: { currentQuantity: inventory.quantity, minimumStockLevel, severity: inventory.quantity === 0 ? 'critical' : 'low', lastCheckedAt: now, resolvedAt: null },
    $setOnInsert: { product: product.product._id, location: product.location._id, status: 'active', triggeredAt: now }
  };
  try {
    await StockAlert.updateOne(activeAlertFilter(product.product._id, product.location._id), update, { upsert: true, runValidators: true });
  } catch (error) {
    // Another worker may win the partial-unique-index race; update that alert instead of duplicating it.
    if (error.code !== 11000) throw error;
    await StockAlert.updateOne(activeAlertFilter(product.product._id, product.location._id), update, { runValidators: true });
  }
  return StockAlert.findOne(activeAlertFilter(product.product._id, product.location._id));
};

const syncAlertForProductLocation = async (productId, locationId) => {
  const inventory = await Inventory.findOne({ product: productId, location: locationId }).populate([
    { path: 'product', select: 'minimumStockLevel isActive' }, { path: 'location', select: 'isActive' }
  ]);
  if (!inventory) {
    const now = new Date();
    await StockAlert.updateMany(activeAlertFilter(productId, locationId), { $set: { status: 'resolved', resolvedAt: now, lastCheckedAt: now } });
    return null;
  }
  return syncStockAlert(inventory);
};

const checkAllStockAlerts = async () => {
  const inventory = await Inventory.find({});
  await Promise.all(inventory.map(syncStockAlert));
  return { checked: inventory.length };
};

module.exports = { syncStockAlert, syncAlertForProductLocation, checkAllStockAlerts };
