const mongoose = require('mongoose');
const { connectDatabase, redactConnectionString } = require('../src/config/database');
const User = require('../src/models/User');
const Product = require('../src/models/Product');
const Supplier = require('../src/models/Supplier');
const Location = require('../src/models/Location');
const Inventory = require('../src/models/Inventory');
const PurchaseOrder = require('../src/models/PurchaseOrder');

const id = () => new mongoose.Types.ObjectId();

const validProduct = () => ({ name: 'Rice', SKU: 'rice-001', category: 'Food', unit: 'kg', minimumStockLevel: 10 });

describe('database configuration', () => {
  it('rejects a connection attempt without a connection string', async () => {
    await expect(connectDatabase('')).rejects.toThrow('MONGODB_URI is required');
  });

  it('redacts passwords in logged MongoDB connection strings', () => {
    expect(redactConnectionString('mongodb+srv://user:secret@cluster.example/db')).toBe('mongodb+srv://user:***@cluster.example/db');
  });
});

describe('Mongoose models', () => {
  it('validates User fields, normalizes email, and restricts roles', async () => {
    const user = new User({ name: 'Amina Noor', email: 'AMINA@EXAMPLE.ORG', password: 'safe-password', role: 'manager' });
    await expect(user.validate()).resolves.toBeUndefined();
    expect(user.email).toBe('amina@example.org');
    await expect(new User({ name: 'A', email: 'invalid', password: 'short', role: 'owner' }).validate()).rejects.toThrow();
    expect(User.schema.path('email').options.unique).toBe(true);
  });

  it('validates Product fields and category index', async () => {
    const product = new Product(validProduct());
    await expect(product.validate()).resolves.toBeUndefined();
    expect(product.SKU).toBe('RICE-001');
    await expect(new Product({ ...validProduct(), minimumStockLevel: -1 }).validate()).rejects.toThrow();
    expect(Product.schema.indexes()).toContainEqual([{ category: 1 }, { background: true }]);
  });

  it('validates Supplier fields and email index', async () => {
    const supplier = new Supplier({ name: 'Harvest Partners', email: 'SUPPLIER@EXAMPLE.ORG', phone: '+1 555 0100', address: '1 Community Way' });
    await expect(supplier.validate()).resolves.toBeUndefined();
    expect(supplier.email).toBe('supplier@example.org');
    await expect(new Supplier({ name: 'X', email: 'bad', phone: '1', address: 'x' }).validate()).rejects.toThrow();
    expect(Supplier.schema.path('email').options.index).toBe(true);
  });

  it('validates Location required fields', async () => {
    await expect(new Location({ name: 'Main Pantry', address: '10 Relief Road' }).validate()).resolves.toBeUndefined();
    await expect(new Location({ name: 'A' }).validate()).rejects.toThrow();
  });

  it('uses Product and Location references and a unique compound Inventory index', async () => {
    const inventory = new Inventory({ product: id(), location: id(), quantity: 0 });
    await expect(inventory.validate()).resolves.toBeUndefined();
    await expect(new Inventory({ product: id(), location: id(), quantity: -1 }).validate()).rejects.toThrow();
    expect(Inventory.schema.path('product').options.ref).toBe('Product');
    expect(Inventory.schema.path('location').options.ref).toBe('Location');
    expect(Inventory.schema.indexes()).toContainEqual([{ product: 1, location: 1 }, { unique: true, background: true }]);
  });

  it('validates PurchaseOrder items, status, dates, and references', async () => {
    const order = new PurchaseOrder({
      orderNumber: 'po-1001', supplier: id(), location: id(), createdBy: id(),
      items: [{ product: id(), quantity: 2, unitPrice: 4.5 }], totalAmount: 9,
      orderDate: new Date('2026-12-21T00:00:00.000Z'),
      expectedDeliveryDate: new Date('2026-12-22T00:00:00.000Z')
    });
    await expect(order.validate()).resolves.toBeUndefined();
    expect(order.orderNumber).toBe('PO-1001');
    expect(PurchaseOrder.schema.path('supplier').options.ref).toBe('Supplier');
    expect(PurchaseOrder.schema.path('createdBy').options.ref).toBe('User');
    expect(PurchaseOrder.schema.indexes()).toContainEqual([{ status: 1 }, { background: true }]);
    await expect(new PurchaseOrder({ ...order.toObject(), status: 'complete', items: [] }).validate()).rejects.toThrow();
  });
});
