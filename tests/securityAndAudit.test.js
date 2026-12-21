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
const tokenFor = async (role) => {
  const user = await User.create({ name: `${role} sec user`, email: `${role}-${new mongoose.Types.ObjectId()}@example.org`, password: 'secure-password', role });
  return jwt.sign({ sub: user.id }, process.env.JWT_SECRET, { expiresIn: '1h' });
};

beforeAll(async () => {
  mongoServer = await MongoMemoryServer.create();
  await mongoose.connect(mongoServer.getUri());
  await Promise.all([User.syncIndexes(), Product.syncIndexes(), Location.syncIndexes(), Inventory.syncIndexes()]);
});

afterEach(async () => {
  await Promise.all([User.deleteMany({}), Product.deleteMany({}), Location.deleteMany({}), Inventory.deleteMany({})]);
});

afterAll(async () => {
  await mongoose.disconnect();
  await mongoServer.stop();
});

describe('security, sanitization, and negative scenarios', () => {
  it('sanitizes NoSQL injection operators from request body and query without crashing Express 5', async () => {
    const admin = await tokenFor('admin');
    const loginAttempt = await request(app).post('/api/v1/auth/login').send({ email: { $ne: '' }, password: { $ne: '' } });
    expect(loginAttempt.status).toBe(400);

    const queryAttempt = await request(app).get('/api/v1/products?category[$ne]=Food').set(auth(admin));
    expect(queryAttempt.status).toBe(200);
  });

  it('prevents mass assignment of internal fields on inventory creation', async () => {
    const manager = await tokenFor('manager');
    const product = await Product.create({ name: 'Sec Product', SKU: 'SEC-001', category: 'Food', unit: 'kg', minimumStockLevel: 5 });
    const location = await Location.create({ name: 'Sec Location', address: '100 Security Way' });
    const fakePoId = new mongoose.Types.ObjectId().toString();

    const created = await request(app).post('/api/v1/inventory').set(auth(manager)).send({
      product: product.id,
      location: location.id,
      quantity: 10,
      receivedPurchaseOrders: [fakePoId]
    });
    expect(created.status).toBe(201);
    const saved = await Inventory.findById(created.body.data.inventory._id).select('+receivedPurchaseOrders');
    expect(saved.receivedPurchaseOrders).toHaveLength(0);
  });

  it('rejects invalid pagination, oversized payloads, and unknown routes safely', async () => {
    const staff = await tokenFor('staff');
    expect((await request(app).get('/api/v1/products?limit=101').set(auth(staff))).status).toBe(400);
    expect((await request(app).get('/api/v1/products?page=0').set(auth(staff))).status).toBe(400);
    expect((await request(app).get('/api/v1/nonexistent-route').set(auth(staff))).status).toBe(404);

    const largePayload = { name: 'a'.repeat(15000), email: 'big@example.org', password: 'secure-password' };
    const oversized = await request(app).post('/api/v1/auth/register').send(largePayload);
    expect(oversized.status).toBe(413);
  });
});
