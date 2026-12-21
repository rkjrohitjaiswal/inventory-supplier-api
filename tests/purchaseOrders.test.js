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

let mongoServer;
const auth = (token) => ({ Authorization: `Bearer ${token}` });
const userToken = async (role) => {
  const user = await User.create({ name: `${role} user`, email: `${role}-${new mongoose.Types.ObjectId()}@example.org`, password: 'secure-password', role });
  return { user, token: jwt.sign({ sub: user.id }, process.env.JWT_SECRET, { expiresIn: '1h' }) };
};
const fixture = async () => {
  const supplier = await Supplier.create({ name: 'Supply Co', email: 'supply@example.org', phone: '+1 555 0100', address: '1 Supply Road' });
  const location = await Location.create({ name: 'Central Store', address: '1 Aid Avenue' });
  const productA = await Product.create({ name: 'Rice', SKU: 'RICE-PO', category: 'Food', unit: 'kg', minimumStockLevel: 5 });
  const productB = await Product.create({ name: 'Beans', SKU: 'BEANS-PO', category: 'Food', unit: 'kg', minimumStockLevel: 5 });
  return { supplier, location, productA, productB };
};
const orderBody = (data) => ({ supplier: data.supplier.id, location: data.location.id, totalAmount: 0.01, items: [{ product: data.productA.id, quantity: 2, unitPrice: 4.5 }, { product: data.productB.id, quantity: 3, unitPrice: 2 }] });

beforeAll(async () => {
  mongoServer = await MongoMemoryServer.create(); await mongoose.connect(mongoServer.getUri());
  await Promise.all([User.syncIndexes(), Product.syncIndexes(), Supplier.syncIndexes(), Location.syncIndexes(), Inventory.syncIndexes(), PurchaseOrder.syncIndexes()]);
});
afterEach(async () => { await Promise.all([User.deleteMany({}), Product.deleteMany({}), Supplier.deleteMany({}), Location.deleteMany({}), Inventory.deleteMany({}), PurchaseOrder.deleteMany({})]); });
afterAll(async () => { await mongoose.disconnect(); await mongoServer.stop(); });

describe('purchase-order API', () => {
  it('creates multi-item orders with generated unique numbers and server-calculated totals', async () => {
    const manager = await userToken('manager'); const data = await fixture();
    const first = await request(app).post('/api/v1/purchase-orders').set(auth(manager.token)).send(orderBody(data));
    const second = await request(app).post('/api/v1/purchase-orders').set(auth(manager.token)).send(orderBody(data));
    expect(first.status).toBe(201); expect(first.body.data.purchaseOrder.totalAmount).toBe(15);
    expect(first.body.data.purchaseOrder.orderNumber).toMatch(/^PO-/);
    expect(second.body.data.purchaseOrder.orderNumber).not.toBe(first.body.data.purchaseOrder.orderNumber);
    expect(first.body.data.purchaseOrder.statusHistory).toHaveLength(1);
  });

  it('rejects invalid supplier, inactive products, invalid line values, and unauthenticated creation', async () => {
    const manager = await userToken('manager'); const data = await fixture();
    expect((await request(app).post('/api/v1/purchase-orders').send(orderBody(data))).status).toBe(401);
    expect((await request(app).post('/api/v1/purchase-orders').set(auth(manager.token)).send({ ...orderBody(data), supplier: new mongoose.Types.ObjectId().toString() })).status).toBe(400);
    expect((await request(app).post('/api/v1/purchase-orders').set(auth(manager.token)).send({ ...orderBody(data), items: [{ product: data.productA.id, quantity: 0, unitPrice: -1 }] })).status).toBe(400);
    data.productA.isActive = false; await data.productA.save();
    expect((await request(app).post('/api/v1/purchase-orders').set(auth(manager.token)).send(orderBody(data))).status).toBe(400);
  });

  it('lists and filters orders, while allowing Staff only read access', async () => {
    const manager = await userToken('manager'); const staff = await userToken('staff'); const data = await fixture();
    const created = await request(app).post('/api/v1/purchase-orders').set(auth(manager.token)).send(orderBody(data));
    const list = await request(app).get('/api/v1/purchase-orders?status=draft&search=PO-&limit=1').set(auth(staff.token));
    expect(list.status).toBe(200); expect(list.body.data.purchaseOrders.pagination.total).toBe(1);
    expect((await request(app).get(`/api/v1/purchase-orders/${created.body.data.purchaseOrder._id}`).set(auth(staff.token))).status).toBe(200);
    expect((await request(app).patch(`/api/v1/purchase-orders/${created.body.data.purchaseOrder._id}/submit`).set(auth(staff.token))).status).toBe(403);
  });

  it('enforces the lifecycle and administrator-only approval', async () => {
    const manager = await userToken('manager'); const admin = await userToken('admin'); const data = await fixture();
    const created = await request(app).post('/api/v1/purchase-orders').set(auth(manager.token)).send(orderBody(data)); const id = created.body.data.purchaseOrder._id;
    expect((await request(app).patch(`/api/v1/purchase-orders/${id}/approve`).set(auth(admin.token))).status).toBe(409);
    expect((await request(app).patch(`/api/v1/purchase-orders/${id}/submit`).set(auth(manager.token))).status).toBe(200);
    expect((await request(app).patch(`/api/v1/purchase-orders/${id}/approve`).set(auth(manager.token))).status).toBe(403);
    const approved = await request(app).patch(`/api/v1/purchase-orders/${id}/approve`).set(auth(admin.token));
    expect(approved.body.data.purchaseOrder.approvedBy.email).toContain('admin-');
    expect((await request(app).patch(`/api/v1/purchase-orders/${id}/submit`).set(auth(manager.token))).status).toBe(409);
    expect((await request(app).patch(`/api/v1/purchase-orders/${id}/ship`).set(auth(manager.token))).status).toBe(200);
  });

  it('receives shipped orders once, updates inventory, and records receipt audit information', async () => {
    const manager = await userToken('manager'); const admin = await userToken('admin'); const data = await fixture();
    const created = await request(app).post('/api/v1/purchase-orders').set(auth(manager.token)).send(orderBody(data)); const id = created.body.data.purchaseOrder._id;
    await request(app).patch(`/api/v1/purchase-orders/${id}/submit`).set(auth(manager.token));
    await request(app).patch(`/api/v1/purchase-orders/${id}/approve`).set(auth(admin.token));
    await request(app).patch(`/api/v1/purchase-orders/${id}/ship`).set(auth(manager.token));
    const received = await request(app).patch(`/api/v1/purchase-orders/${id}/receive`).set(auth(manager.token));
    expect(received.status).toBe(200); expect(received.body.data.purchaseOrder.status).toBe('received');
    expect(received.body.data.purchaseOrder.receivedBy.email).toContain('manager-');
    expect(await Inventory.findOne({ product: data.productA._id, location: data.location._id }).then((doc) => doc.quantity)).toBe(2);
    expect(await Inventory.findOne({ product: data.productB._id, location: data.location._id }).then((doc) => doc.quantity)).toBe(3);
    expect((await request(app).patch(`/api/v1/purchase-orders/${id}/receive`).set(auth(manager.token))).status).toBe(409);
    expect(await Inventory.findOne({ product: data.productA._id, location: data.location._id }).then((doc) => doc.quantity)).toBe(2);
  });

  it('requires a cancellation reason and permits cancellation only before shipment', async () => {
    const manager = await userToken('manager'); const data = await fixture();
    const created = await request(app).post('/api/v1/purchase-orders').set(auth(manager.token)).send(orderBody(data)); const id = created.body.data.purchaseOrder._id;
    expect((await request(app).patch(`/api/v1/purchase-orders/${id}/cancel`).set(auth(manager.token)).send({ reason: 'x' })).status).toBe(400);
    const cancelled = await request(app).patch(`/api/v1/purchase-orders/${id}/cancel`).set(auth(manager.token)).send({ reason: 'Supplier closed for the month' });
    expect(cancelled.status).toBe(200); expect(cancelled.body.data.purchaseOrder.status).toBe('cancelled');
    expect(cancelled.body.data.purchaseOrder.cancellationReason).toContain('Supplier');
    expect((await request(app).patch(`/api/v1/purchase-orders/${id}/submit`).set(auth(manager.token))).status).toBe(409);
  });
});
