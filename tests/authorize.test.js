const express = require('express');
const request = require('supertest');
const authorize = require('../src/middleware/authorize');
const errorHandler = require('../src/middleware/errorHandler');

const makeApp = (role) => {
  const app = express();
  app.use((req, res, next) => { req.user = { role }; next(); });
  app.get('/admin', authorize('admin'), (req, res) => res.json({ success: true }));
  app.get('/manage', authorize('admin', 'manager'), (req, res) => res.json({ success: true }));
  app.use(errorHandler);
  return app;
};

describe('role authorization middleware', () => {
  it.each([
    ['admin', '/admin', 200], ['admin', '/manage', 200], ['manager', '/admin', 403],
    ['manager', '/manage', 200], ['staff', '/admin', 403], ['staff', '/manage', 403]
  ])('applies role permissions for %s on %s', async (role, path, expectedStatus) => {
    expect((await request(makeApp(role)).get(path)).status).toBe(expectedStatus);
  });
});
