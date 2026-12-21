const jwt = require('jsonwebtoken');
const mongoose = require('mongoose');
const { MongoMemoryServer } = require('mongodb-memory-server');
const request = require('supertest');
const app = require('../src/app');
const User = require('../src/models/User');

let mongoServer;
const createUser = async (overrides = {}) => User.create({
  name: 'Auth Test User',
  email: `user-${new mongoose.Types.ObjectId()}@example.org`,
  password: 'secure-password',
  role: 'staff',
  ...overrides
});
const bearer = (token) => ({ Authorization: `Bearer ${token}` });

beforeAll(async () => {
  mongoServer = await MongoMemoryServer.create();
  await mongoose.connect(mongoServer.getUri());
  await User.syncIndexes();
});
afterEach(async () => { await User.deleteMany({}); });
afterAll(async () => { await mongoose.disconnect(); await mongoServer.stop(); });

describe('authentication endpoints', () => {
  it('registers a staff user, hashes the password, and ignores submitted privileged roles', async () => {
    const response = await request(app).post('/api/v1/auth/register').send({ name: 'Nora Volunteer', email: 'NORA@EXAMPLE.ORG', password: 'secure-password', role: 'admin' });
    expect(response.status).toBe(201);
    expect(response.body.data.user).toMatchObject({ email: 'nora@example.org', role: 'staff' });
    expect(response.body.data.user.password).toBeUndefined();
    const storedUser = await User.findOne({ email: 'nora@example.org' }).select('+password');
    expect(storedUser.password).not.toBe('secure-password');
    await expect(storedUser.comparePassword('secure-password')).resolves.toBe(true);
  });

  it('rejects duplicate registration and invalid registration data', async () => {
    await createUser({ email: 'duplicate@example.org' });
    const duplicate = await request(app).post('/api/v1/auth/register').send({ name: 'Another User', email: 'duplicate@example.org', password: 'secure-password' });
    const invalid = await request(app).post('/api/v1/auth/register').send({ name: 'A', email: 'invalid', password: 'short' });
    expect(duplicate.status).toBe(409);
    expect(invalid.status).toBe(400);
  });

  it('logs in active users and rejects incorrect passwords', async () => {
    await createUser({ email: 'login@example.org', password: 'correct-password' });
    const login = await request(app).post('/api/v1/auth/login').send({ email: 'login@example.org', password: 'correct-password' });
    const rejected = await request(app).post('/api/v1/auth/login').send({ email: 'login@example.org', password: 'wrong-password' });
    expect(login.status).toBe(200);
    expect(login.body.data.token).toEqual(expect.any(String));
    expect(login.body.data.user.password).toBeUndefined();
    expect(rejected.status).toBe(401);
  });

  it('returns the current user only for a valid active account token', async () => {
    const user = await createUser({ email: 'me@example.org' });
    const token = jwt.sign({ sub: user.id }, process.env.JWT_SECRET, { expiresIn: '1h' });
    const response = await request(app).get('/api/v1/auth/me').set(bearer(token));
    expect(response.status).toBe(200);
    expect(response.body.data.user).toMatchObject({ id: user.id, email: 'me@example.org' });
    expect(response.body.data.user.password).toBeUndefined();
  });

  it('rejects missing, invalid, expired, and inactive-user tokens', async () => {
    const user = await createUser({ email: 'inactive@example.org', isActive: false });
    const inactiveToken = jwt.sign({ sub: user.id }, process.env.JWT_SECRET, { expiresIn: '1h' });
    const expiredToken = jwt.sign({ sub: user.id }, process.env.JWT_SECRET, { expiresIn: '0s' });
    const results = await Promise.all([
      request(app).get('/api/v1/auth/me'),
      request(app).get('/api/v1/auth/me').set(bearer('not-a-token')),
      request(app).get('/api/v1/auth/me').set(bearer(expiredToken)),
      request(app).get('/api/v1/auth/me').set(bearer(inactiveToken))
    ]);
    expect(results.map((response) => response.status)).toEqual([401, 401, 401, 401]);
  });
});
