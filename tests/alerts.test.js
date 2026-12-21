const jwt = require('jsonwebtoken');
const mongoose = require('mongoose');
const { MongoMemoryServer } = require('mongodb-memory-server');
const request = require('supertest');
const app = require('../src/app');
const User = require('../src/models/User');
const Product = require('../src/models/Product');
const Supplier = require('../src/models/Supplier');
const Location = require('../src/models/Location');
const Inventory = require('../src/models/Inventory');
const PurchaseOrder = require('../src/models/PurchaseOrder');
const StockAlert = require('../src/models/StockAlert');
const { syncAlertForProductLocation, checkAllStockAlerts } = require('../src/services/stockAlertService');
const { startStockAlertScheduler } = require('../src/services/stockAlertScheduler');

let mongoServer;
const auth = (token) => ({ Authorization: `Bearer ${token}` });
const tokenFor = async (role) => {
  const user = await User.create({ name: `${role} alert user`, email: `${role}-${new mongoose.Types.ObjectId()}@example.org`, password: 'secure-password', role });
  return jwt.sign({ sub: user.id }, process.env.JWT_SECRET, { expiresIn: '1h' });
};
const product = (suffix, minimumStockLevel = 5) => Product.create({ name: `Alert product ${suffix}`, SKU: `ALERT-${suffix}`, category: 'Food', unit: 'kg', minimumStockLevel });
const location = (suffix) => Location.create({ name: `Alert location ${suffix}`, address: `${suffix} Alert Street` });

beforeAll(async () => { mongoServer = await MongoMemoryServer.create(); await mongoose.connect(mongoServer.getUri()); await Promise.all([User.syncIndexes(), Product.syncIndexes(), Location.syncIndexes(), Inventory.syncIndexes(), StockAlert.syncIndexes()]); });
afterEach(async () => { await Promise.all([User.deleteMany({}), Product.deleteMany({}), Supplier.deleteMany({}), Location.deleteMany({}), Inventory.deleteMany({}), PurchaseOrder.deleteMany({}), StockAlert.deleteMany({})]); });
afterAll(async () => { await mongoose.disconnect(); await mongoServer.stop(); });

describe('stock alert service and APIs', () => {
  it('creates critical and low alerts per location, but none for sufficient stock', async () => {
    const manager = await tokenFor('manager'); const item = await product('critical'); const second = await product('sufficient'); const north = await location('north'); const south = await location('south');
    await request(app).post('/api/v1/inventory').set(auth(manager)).send({ product: item.id, location: north.id, quantity: 0 });
    await request(app).post('/api/v1/inventory').set(auth(manager)).send({ product: item.id, location: south.id, quantity: 2 });
    await request(app).post('/api/v1/inventory').set(auth(manager)).send({ product: second.id, location: north.id, quantity: 6 });
    const alerts = await StockAlert.find({ status: 'active' }).sort({ severity: 1 });
    expect(alerts).toHaveLength(2);
    expect(alerts.map((alert) => alert.severity).sort()).toEqual(['critical', 'low']);
    expect(new Set(alerts.map((alert) => alert.location.toString())).size).toBe(2);
  });

  it('updates an existing alert without duplication and resolves after restocking', async () => {
    const manager = await tokenFor('manager'); const item = await product('resolve'); const place = await location('resolve');
    const created = await request(app).post('/api/v1/inventory').set(auth(manager)).send({ product: item.id, location: place.id, quantity: 0 });
    const inventoryId = created.body.data.inventory._id;
    await Promise.all(Array.from({ length: 4 }, () => syncAlertForProductLocation(item.id, place.id)));
    expect(await StockAlert.countDocuments({ status: 'active' })).toBe(1);
    let alert = await StockAlert.findOne({ status: 'active' }); expect(alert.severity).toBe('critical');
    await request(app).patch(`/api/v1/inventory/${inventoryId}/quantity`).set(auth(manager)).send({ operation: 'add', quantity: 3 });
    alert = await StockAlert.findOne({ status: 'active' }); expect(alert.severity).toBe('low'); expect(alert.currentQuantity).toBe(3);
    await request(app).patch(`/api/v1/inventory/${inventoryId}/quantity`).set(auth(manager)).send({ operation: 'add', quantity: 3 });
    alert = await StockAlert.findOne({ status: 'resolved' }); expect(alert).not.toBeNull(); expect(alert.resolvedAt).not.toBeNull();
  });

  it('filters, paginates, summarizes, and protects alert views', async () => {
    const admin = await tokenFor('admin'); const staff = await tokenFor('staff'); const item = await product('filter'); const place = await location('filter');
    const inventory = await Inventory.create({ product: item._id, location: place._id, quantity: 0 }); await checkAllStockAlerts();
    const list = await request(app).get(`/api/v1/alerts?status=active&severity=critical&product=${item.id}&location=${place.id}&limit=1`).set(auth(staff));
    expect(list.status).toBe(200); expect(list.body.data.alerts.pagination.total).toBe(1);
    const alertId = list.body.data.alerts.items[0]._id;
    expect((await request(app).get(`/api/v1/alerts/${alertId}`).set(auth(staff))).status).toBe(200);
    expect((await request(app).get('/api/v1/alerts/invalid').set(auth(admin))).status).toBe(400);
    const summary = await request(app).get('/api/v1/alerts/summary').set(auth(admin));
    expect(summary.body.data).toMatchObject({ total: 1, active: 1, criticalActive: 1 });
    expect((await request(app).get('/api/v1/alerts')).status).toBe(401);
    expect(inventory.quantity).toBe(0);
  });

  it('does not initialize the scheduler during Jest tests', () => {
    expect(startStockAlertScheduler()).toBeUndefined();
  });

  it('triggers alerts on removal/adjustment, resolves on PO receipt, and handles deleted references', async () => {
    const admin = await tokenFor('admin');
    const manager = await tokenFor('manager');
    const item = await product('po-resolve', 5);
    const place = await location('po-resolve');
    const vendor = await Supplier.create({ name: 'Alert Supplier', email: 'alerts@supplier.org', phone: '1234567890', address: '123 Alert Supply Way' });

    const created = await request(app).post('/api/v1/inventory').set(auth(manager)).send({ product: item.id, location: place.id, quantity: 8 });
    const inventoryId = created.body.data.inventory._id;
    expect(await StockAlert.countDocuments({ status: 'active' })).toBe(0);

    await request(app).patch(`/api/v1/inventory/${inventoryId}/quantity`).set(auth(manager)).send({ operation: 'remove', quantity: 5 });
    let alert = await StockAlert.findOne({ status: 'active' });
    expect(alert.severity).toBe('low');
    expect(alert.currentQuantity).toBe(3);

    await request(app).patch(`/api/v1/inventory/${inventoryId}/quantity`).set(auth(manager)).send({ operation: 'adjust', quantity: -3 });
    alert = await StockAlert.findOne({ status: 'active' });
    expect(alert.severity).toBe('critical');
    expect(alert.currentQuantity).toBe(0);

    const po = await request(app).post('/api/v1/purchase-orders').set(auth(manager)).send({
      supplier: vendor.id,
      location: place.id,
      items: [{ product: item.id, quantity: 10, unitPrice: 2.5 }]
    });
    const poId = po.body.data.purchaseOrder._id;
    await request(app).patch(`/api/v1/purchase-orders/${poId}/submit`).set(auth(manager));
    await request(app).patch(`/api/v1/purchase-orders/${poId}/approve`).set(auth(admin));
    await request(app).patch(`/api/v1/purchase-orders/${poId}/ship`).set(auth(manager));
    const received = await request(app).patch(`/api/v1/purchase-orders/${poId}/receive`).set(auth(manager));
    expect(received.status).toBe(200);

    expect(await StockAlert.countDocuments({ status: 'active' })).toBe(0);
    const resolved = await StockAlert.findOne({ status: 'resolved' });
    expect(resolved).not.toBeNull();

    // Deleted product reference should safely resolve any active alert without crashing
    await request(app).patch(`/api/v1/inventory/${inventoryId}/quantity`).set(auth(manager)).send({ operation: 'remove', quantity: 10 });
    expect(await StockAlert.countDocuments({ status: 'active' })).toBe(1);
    await Product.deleteOne({ _id: item._id });
    await checkAllStockAlerts();
    expect(await StockAlert.countDocuments({ status: 'active' })).toBe(0);
  });
});
