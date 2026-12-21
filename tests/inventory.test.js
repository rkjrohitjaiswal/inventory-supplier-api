const jwt = require('jsonwebtoken');
const mongoose = require('mongoose');
const { MongoMemoryServer } = require('mongodb-memory-server');
const request = require('supertest');
const app = require('../src/app');
const User = require('../src/models/User');
const Product = require('../src/models/Product');
const Location = require('../src/models/Location');
const Inventory = require('../src/models/Inventory');

let mongoServer;
const auth = (token) => ({ Authorization: `Bearer ${token}` });
const makeToken = async (role) => {
  const user = await User.create({ name: `${role} user`, email: `${role}-${new mongoose.Types.ObjectId()}@example.org`, password: 'secure-password', role });
  return jwt.sign({ sub: user.id }, process.env.JWT_SECRET, { expiresIn: '1h' });
};
const createProduct = (suffix = '1', minimumStockLevel = 5) => Product.create({ name: `Product ${suffix}`, SKU: `SKU-${suffix}`, category: 'Food', unit: 'kg', minimumStockLevel });
const createLocation = (suffix = '1') => Location.create({ name: `Location ${suffix}`, address: `${suffix} Relief Road` });
const createInventory = (product, location, quantity) => Inventory.create({ product: product._id, location: location._id, quantity });

beforeAll(async () => {
  mongoServer = await MongoMemoryServer.create();
  await mongoose.connect(mongoServer.getUri());
  await Promise.all([User.syncIndexes(), Product.syncIndexes(), Location.syncIndexes(), Inventory.syncIndexes()]);
});
afterEach(async () => { await Promise.all([User.deleteMany({}), Product.deleteMany({}), Location.deleteMany({}), Inventory.deleteMany({})]); });
afterAll(async () => { await mongoose.disconnect(); await mongoServer.stop(); });

describe('inventory APIs', () => {
  it('creates inventory only for active references and blocks duplicate product-location records', async () => {
    const manager = await makeToken('manager'); const product = await createProduct(); const location = await createLocation();
    const created = await request(app).post('/api/v1/inventory').set(auth(manager)).send({ product: product.id, location: location.id, quantity: 8 });
    expect(created.status).toBe(201);
    expect(created.body.data.inventory.lastUpdatedBy.email).toContain('manager-');
    expect((await request(app).post('/api/v1/inventory').set(auth(manager)).send({ product: product.id, location: location.id, quantity: 1 })).status).toBe(409);
    const inactive = await createProduct('inactive'); inactive.isActive = false; await inactive.save();
    expect((await request(app).post('/api/v1/inventory').set(auth(manager)).send({ product: inactive.id, location: location.id, quantity: 1 })).status).toBe(400);
  });

  it('lists and retrieves inventory with pagination and reference filters', async () => {
    const staff = await makeToken('staff'); const productA = await createProduct('a'); const productB = await createProduct('b'); const location = await createLocation();
    await createInventory(productA, location, 0); await createInventory(productB, location, 4);
    const list = await request(app).get(`/api/v1/inventory?product=${productA.id}&search=Product%20a&stockStatus=outOfStock&page=1&limit=1`).set(auth(staff));
    expect(list.status).toBe(200); expect(list.body.data.inventory.pagination).toMatchObject({ total: 1, limit: 1 });
    const record = list.body.data.inventory.items[0];
    expect((await request(app).get(`/api/v1/inventory/${record._id}`).set(auth(staff))).status).toBe(200);
    expect((await request(app).get('/api/v1/inventory/not-an-id').set(auth(staff))).status).toBe(400);
  });

  it('uses atomic add, remove, and adjustment operations and never permits negative stock', async () => {
    const manager = await makeToken('manager'); const product = await createProduct(); const location = await createLocation(); const record = await createInventory(product, location, 5);
    const add = await request(app).patch(`/api/v1/inventory/${record.id}/quantity`).set(auth(manager)).send({ operation: 'add', quantity: 3 });
    expect(add.body.data.inventory.quantity).toBe(8);
    const remove = await request(app).patch(`/api/v1/inventory/${record.id}/quantity`).set(auth(manager)).send({ operation: 'remove', quantity: 2 });
    expect(remove.body.data.inventory.quantity).toBe(6);
    const adjust = await request(app).patch(`/api/v1/inventory/${record.id}/quantity`).set(auth(manager)).send({ operation: 'adjust', quantity: -1 });
    expect(adjust.body.data.inventory.quantity).toBe(5);
    const rejected = await request(app).patch(`/api/v1/inventory/${record.id}/quantity`).set(auth(manager)).send({ operation: 'remove', quantity: 6 });
    expect(rejected.status).toBe(409);
    expect((await Inventory.findById(record.id)).quantity).toBe(5);
  });

  it('serializes concurrent reductions without allowing a negative balance', async () => {
    const manager = await makeToken('manager'); const product = await createProduct(); const location = await createLocation(); const record = await createInventory(product, location, 5);
    const results = await Promise.all(Array.from({ length: 5 }, () => request(app).patch(`/api/v1/inventory/${record.id}/quantity`).set(auth(manager)).send({ operation: 'remove', quantity: 1 })));
    expect(results.every((result) => result.status === 200)).toBe(true);
    expect((await Inventory.findById(record.id)).quantity).toBe(0);
  });

  it('enforces inventory modification roles and reference validation', async () => {
    const staff = await makeToken('staff'); const manager = await makeToken('manager'); const product = await createProduct(); const location = await createLocation(); const record = await createInventory(product, location, 1);
    expect((await request(app).post('/api/v1/inventory').send({ product: product.id, location: location.id, quantity: 1 })).status).toBe(401);
    expect((await request(app).patch(`/api/v1/inventory/${record.id}/quantity`).set(auth(staff)).send({ operation: 'add', quantity: 1 })).status).toBe(403);
    expect((await request(app).get('/api/v1/inventory/summary').set(auth(staff))).status).toBe(200);
    expect((await request(app).get('/api/v1/inventory/low-stock').set(auth(staff))).status).toBe(200);
    expect((await request(app).post('/api/v1/inventory').set(auth(manager)).send({ product: 'not-an-id', location: location.id, quantity: 1 })).status).toBe(400);
  });

  it('returns location/product summary aggregates and per-location low-stock alerts', async () => {
    const manager = await makeToken('manager'); const rice = await createProduct('rice', 5); const masks = await createProduct('masks', 2); const north = await createLocation('north'); const south = await createLocation('south');
    await createInventory(rice, north, 3); await createInventory(rice, south, 10); await createInventory(masks, north, 2);
    const summary = await request(app).get('/api/v1/inventory/summary').set(auth(manager));
    expect(summary.status).toBe(200);
    expect(summary.body.data).toMatchObject({ totalQuantity: 15, totalRecords: 3, totalProducts: 2, lowStockProductCount: 2 });
    expect(summary.body.data.byLocation).toHaveLength(2); expect(summary.body.data.byProduct).toHaveLength(2);
    const lowStock = await request(app).get(`/api/v1/inventory/low-stock?location=${north.id}&limit=1`).set(auth(manager));
    expect(lowStock.status).toBe(200); expect(lowStock.body.data.lowStock.pagination.total).toBe(2);
    expect(lowStock.body.data.lowStock.items[0]).toHaveProperty('product.SKU');
    expect(lowStock.body.data.lowStock.items[0]).toHaveProperty('location.address');
  });
});
