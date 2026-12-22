const mongoose = require('mongoose');
const { MongoMemoryServer } = require('mongodb-memory-server');
const request = require('supertest');
const app = require('../src/app');
const User = require('../src/models/User');
const { signAccessToken } = require('../src/utils/jwt');

let mongoServer;
const bearer = (user) => ({ Authorization: `Bearer ${signAccessToken(user._id)}` });

const createAccount = (role, overrides = {}) => User.create({
  name: `${role} User`,
  email: `${role}-${new mongoose.Types.ObjectId()}@example.org`,
  password: 'secure-password',
  role,
  ...overrides
});

beforeAll(async () => {
  mongoServer = await MongoMemoryServer.create();
  await mongoose.connect(mongoServer.getUri());
  await User.syncIndexes();
});

afterEach(async () => {
  await User.deleteMany({});
});

afterAll(async () => {
  await mongoose.disconnect();
  await mongoServer.stop();
});

describe('admin user management endpoints', () => {
  it('allows an admin to create admin, manager, and staff users with hashed passwords', async () => {
    const admin = await createAccount('admin');

    for (const role of ['admin', 'manager', 'staff']) {
      const response = await request(app)
        .post('/api/v1/users')
        .set(bearer(admin))
        .send({
          name: `New ${role}`,
          email: `new-${role}@example.org`,
          password: 'strong-password',
          role
        });

      expect(response.status).toBe(201);
      expect(response.body.data.user).toMatchObject({
        email: `new-${role}@example.org`,
        role,
        isActive: true
      });
      expect(response.body.data.user.password).toBeUndefined();

      const stored = await User.findOne({ email: `new-${role}@example.org` }).select('+password');
      expect(stored.password).not.toBe('strong-password');
      await expect(stored.comparePassword('strong-password')).resolves.toBe(true);
    }
  });

  it('rejects non-admin and unauthenticated requests to user management endpoints', async () => {
    const manager = await createAccount('manager');
    const staff = await createAccount('staff');

    const [unauth, asManager, asStaff, listAsManager, patchAsStaff] = await Promise.all([
      request(app).post('/api/v1/users').send({ name: 'Test', email: 't1@example.org', password: 'strong-password', role: 'staff' }),
      request(app).post('/api/v1/users').set(bearer(manager)).send({ name: 'Test', email: 't2@example.org', password: 'strong-password', role: 'manager' }),
      request(app).post('/api/v1/users').set(bearer(staff)).send({ name: 'Test', email: 't3@example.org', password: 'strong-password', role: 'admin' }),
      request(app).get('/api/v1/users').set(bearer(manager)),
      request(app).patch(`/api/v1/users/${manager.id}`).set(bearer(staff)).send({ role: 'admin' })
    ]);

    expect(unauth.status).toBe(401);
    expect([asManager.status, asStaff.status, listAsManager.status, patchAsStaff.status]).toEqual([403, 403, 403, 403]);
  });

  it('validates role values, duplicate emails, and allows admin listing and role updates', async () => {
    const admin = await createAccount('admin');
    const staff = await createAccount('staff');

    const invalidRole = await request(app)
      .post('/api/v1/users')
      .set(bearer(admin))
      .send({ name: 'Bad Role', email: 'badrole@example.org', password: 'strong-password', role: 'superadmin' });
    expect(invalidRole.status).toBe(400);

    const duplicate = await request(app)
      .post('/api/v1/users')
      .set(bearer(admin))
      .send({ name: 'Dup User', email: staff.email, password: 'strong-password', role: 'manager' });
    expect(duplicate.status).toBe(409);

    const listRes = await request(app).get('/api/v1/users?role=staff').set(bearer(admin));
    expect(listRes.status).toBe(200);
    expect(listRes.body.data.users.items).toHaveLength(1);
    expect(listRes.body.data.users.items[0].email).toBe(staff.email);

    const promoted = await request(app)
      .patch(`/api/v1/users/${staff.id}`)
      .set(bearer(admin))
      .send({ role: 'manager' });
    expect(promoted.status).toBe(200);
    expect(promoted.body.data.user.role).toBe('manager');

    const selfDeactivate = await request(app)
      .patch(`/api/v1/users/${admin.id}`)
      .set(bearer(admin))
      .send({ isActive: false });
    expect(selfDeactivate.status).toBe(400);
  });

  it('prevents public registration from assigning privileged roles', async () => {
    const response = await request(app)
      .post('/api/v1/auth/register')
      .send({
        name: 'Public User',
        email: 'public-role-test@example.org',
        password: 'strong-password',
        role: 'manager'
      });

    expect(response.status).toBe(201);
    expect(response.body.data.user.role).toBe('staff');
  });
});
