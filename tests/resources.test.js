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
const tokenFor = async (role) => {
  const user = await User.create({ name: `${role} user`, email: `${role}-${new mongoose.Types.ObjectId()}@example.org`, password: 'secure-password', role });
  return jwt.sign({ sub: user.id }, process.env.JWT_SECRET, { expiresIn: '1h' });
};
const auth = (token) => ({ Authorization: `Bearer ${token}` });
const product = (suffix = '001') => ({ name: `Rice ${suffix}`, SKU: `RICE-${suffix}`, category: 'Food', unit: 'kg', minimumStockLevel: 10 });
const supplier = (suffix = '001') => ({ name: `Harvest ${suffix}`, contactPerson: 'Jules', email: `supplier-${suffix}@example.org`, phone: '+1 555 0100', address: '1 Community Way' });
const location = (suffix = '001') => ({ name: `Pantry ${suffix}`, address: '10 Relief Road' });

beforeAll(async () => {
  mongoServer = await MongoMemoryServer.create();
  await mongoose.connect(mongoServer.getUri());
  await Promise.all([User.syncIndexes(), Product.syncIndexes(), Supplier.syncIndexes(), Location.syncIndexes(), Inventory.syncIndexes(), PurchaseOrder.syncIndexes()]);
});
afterEach(async () => { await Promise.all([User.deleteMany({}), Product.deleteMany({}), Supplier.deleteMany({}), Location.deleteMany({}), Inventory.deleteMany({}), PurchaseOrder.deleteMany({})]); });
afterAll(async () => { await mongoose.disconnect(); await mongoServer.stop(); });

describe('products API', () => {
  it('supports protected product create, list/search/filter, update, and safe deactivation', async () => {
    const admin = await tokenFor('admin');
    const created = await request(app).post('/api/v1/products').set(auth(admin)).send(product());
    expect(created.status).toBe(201);
    const id = created.body.data.product._id;
    await Product.create({ ...product('002'), category: 'Medical' });
    const listed = await request(app).get('/api/v1/products?search=rice&category=Food&page=1&limit=1').set(auth(admin));
    expect(listed.status).toBe(200);
    expect(listed.body.data.products).toMatchObject({ pagination: { page: 1, limit: 1, total: 1 } });
    const updated = await request(app).put(`/api/v1/products/${id}`).set(auth(admin)).send({ minimumStockLevel: 12, description: 'Staple grain' });
    expect(updated.body.data.product.minimumStockLevel).toBe(12);
    const deleted = await request(app).delete(`/api/v1/products/${id}`).set(auth(admin));
    expect(deleted.status).toBe(200);
    expect(deleted.body.data.product.isActive).toBe(false);
  });

  it('enforces validation, duplicate SKU, authentication, and role permissions', async () => {
    const admin = await tokenFor('admin'); const manager = await tokenFor('manager'); const staff = await tokenFor('staff');
    await expect(request(app).post('/api/v1/products').send(product())).resolves.toMatchObject({ status: 401 });
    expect((await request(app).post('/api/v1/products').set(auth(staff)).send(product())).status).toBe(403);
    expect((await request(app).post('/api/v1/products').set(auth(manager)).send({ ...product(), minimumStockLevel: -1 })).status).toBe(400);
    expect((await request(app).post('/api/v1/products').set(auth(admin)).send(product())).status).toBe(201);
    expect((await request(app).post('/api/v1/products').set(auth(admin)).send(product())).status).toBe(409);
    expect((await request(app).get('/api/v1/products/not-an-id').set(auth(staff))).status).toBe(400);
    expect((await request(app).delete('/api/v1/products/507f1f77bcf86cd799439011').set(auth(manager))).status).toBe(403);
  });
});

describe('suppliers API', () => {
  it('supports manager CRUD except delete and searches suppliers', async () => {
    const admin = await tokenFor('admin'); const manager = await tokenFor('manager');
    const created = await request(app).post('/api/v1/suppliers').set(auth(manager)).send(supplier());
    expect(created.status).toBe(201); const id = created.body.data.supplier._id;
    const search = await request(app).get('/api/v1/suppliers?search=jules&limit=1').set(auth(manager));
    expect(search.body.data.suppliers.pagination.total).toBe(1);
    const updated = await request(app).put(`/api/v1/suppliers/${id}`).set(auth(manager)).send({ phone: '+1 555 9999', isActive: false });
    expect(updated.body.data.supplier.isActive).toBe(false);
    expect((await request(app).delete(`/api/v1/suppliers/${id}`).set(auth(manager))).status).toBe(403);
    expect((await request(app).delete(`/api/v1/suppliers/${id}`).set(auth(admin))).status).toBe(204);
  });

  it('rejects invalid suppliers and prevents deletion when purchase orders reference them', async () => {
    const admin = await tokenFor('admin');
    expect((await request(app).post('/api/v1/suppliers').set(auth(admin)).send({ ...supplier(), email: 'invalid', phone: 'x' })).status).toBe(400);
    const created = await Supplier.create(supplier()); const productDoc = await Product.create(product()); const locationDoc = await Location.create(location()); const user = await User.findOne();
    await PurchaseOrder.create({ orderNumber: 'PO-4001', supplier: created._id, location: locationDoc._id, items: [{ product: productDoc._id, quantity: 1, unitPrice: 3 }], totalAmount: 3, createdBy: user._id });
    expect((await request(app).delete(`/api/v1/suppliers/${created.id}`).set(auth(admin))).status).toBe(409);
  });
});

describe('locations API', () => {
  it('allows all authenticated roles to read but only admins to manage locations', async () => {
    const admin = await tokenFor('admin'); const manager = await tokenFor('manager'); const staff = await tokenFor('staff');
    const created = await request(app).post('/api/v1/locations').set(auth(admin)).send(location());
    expect(created.status).toBe(201); const id = created.body.data.location._id;
    expect((await request(app).get('/api/v1/locations?search=pantry').set(auth(manager))).status).toBe(200);
    expect((await request(app).get(`/api/v1/locations/${id}`).set(auth(staff))).status).toBe(200);
    expect((await request(app).put(`/api/v1/locations/${id}`).set(auth(manager)).send({ address: '20 Relief Road' })).status).toBe(403);
    const updated = await request(app).put(`/api/v1/locations/${id}`).set(auth(admin)).send({ address: '20 Relief Road' });
    expect(updated.body.data.location.address).toBe('20 Relief Road');
    expect((await request(app).delete(`/api/v1/locations/${id}`).set(auth(admin))).status).toBe(204);
  });

  it('validates locations and prevents deletion when inventory or purchase orders reference them', async () => {
    const admin = await tokenFor('admin');
    expect((await request(app).post('/api/v1/locations').set(auth(admin)).send({ name: 'A', address: 'x' })).status).toBe(400);
    const locationDoc = await Location.create(location()); const productDoc = await Product.create(product());
    await Inventory.create({ product: productDoc._id, location: locationDoc._id, quantity: 1 });
    expect((await request(app).delete(`/api/v1/locations/${locationDoc.id}`).set(auth(admin))).status).toBe(409);
  });
});
