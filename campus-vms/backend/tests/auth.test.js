const test = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');
const express = require('express');

process.env.USE_MEMORY_DB = 'true';
process.env.JWT_SECRET = 'test-jwt-secret-for-auth-suite';

const { connectDB, disconnectDB } = require('../config/db');
const { createApp } = require('../server');
const { seedUsers } = require('../utils/seedUsers');
const { protect, authorize } = require('../middleware/authMiddleware');

let baseUrl;
let server;
let guardBaseUrl;
let guardServer;

test.before(async () => {
  await connectDB();
  await seedUsers({ onlyIfEmpty: true });

  const app = createApp();
  server = http.createServer(app);
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  baseUrl = `http://127.0.0.1:${server.address().port}`;

  const guardApp = express();
  guardApp.get('/admin-only', protect, authorize('ADMIN'), (req, res) => {
    res.status(200).json({ ok: true, role: req.user.role });
  });
  guardServer = http.createServer(guardApp);
  await new Promise((resolve) => guardServer.listen(0, '127.0.0.1', resolve));
  guardBaseUrl = `http://127.0.0.1:${guardServer.address().port}`;
});

test.after(async () => {
  if (server) {
    await new Promise((resolve) => server.close(resolve));
  }
  if (guardServer) {
    await new Promise((resolve) => guardServer.close(resolve));
  }
  await disconnectDB();
});

test('GET /api/health returns ok with memory database mode', async () => {
  const res = await fetch(`${baseUrl}/api/health`);
  assert.equal(res.status, 200);
  const body = await res.json();
  assert.equal(body.status, 'ok');
  assert.equal(body.database, 'memory');
});

test('POST /api/auth/login validates missing credentials', async () => {
  const res = await fetch(`${baseUrl}/api/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: '', password: '' }),
  });
  assert.equal(res.status, 400);
});

test('POST /api/auth/login rejects invalid credentials', async () => {
  const res = await fetch(`${baseUrl}/api/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: 'admin@campus.edu', password: 'WrongPassword!' }),
  });
  assert.equal(res.status, 401);
});

test('POST /api/auth/login returns JWT and user without password for seeded roles', async () => {
  const cases = [
    ['admin@campus.edu', 'Admin@123', 'ADMIN'],
    ['staff@campus.edu', 'Staff@123', 'STAFF'],
    ['security@campus.edu', 'Security@123', 'SECURITY'],
  ];

  for (const [email, password, expectedRole] of cases) {
    const res = await fetch(`${baseUrl}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, password }),
    });
    assert.equal(res.status, 200);
    const body = await res.json();
    assert.ok(body.token);
    assert.equal(body.user.role, expectedRole);
    assert.equal(body.user.email, email);
    assert.equal('password' in body.user, false);
  }
});

test('GET /api/auth/me requires valid bearer token and returns user profile', async () => {
  const unauthRes = await fetch(`${baseUrl}/api/auth/me`);
  assert.equal(unauthRes.status, 401);

  const badRes = await fetch(`${baseUrl}/api/auth/me`, {
    headers: { Authorization: 'Bearer invalid.jwt.token' },
  });
  assert.equal(badRes.status, 401);

  const loginRes = await fetch(`${baseUrl}/api/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: 'staff@campus.edu', password: 'Staff@123' }),
  });
  const { token } = await loginRes.json();

  const meRes = await fetch(`${baseUrl}/api/auth/me`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  assert.equal(meRes.status, 200);
  const meBody = await meRes.json();
  assert.equal(meBody.user.role, 'STAFF');
  assert.equal(meBody.user.email, 'staff@campus.edu');
});

test('authorize middleware enforces role permissions', async () => {
  const staffLogin = await fetch(`${baseUrl}/api/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: 'staff@campus.edu', password: 'Staff@123' }),
  });
  const { token: staffToken } = await staffLogin.json();

  const forbiddenRes = await fetch(`${guardBaseUrl}/admin-only`, {
    headers: { Authorization: `Bearer ${staffToken}` },
  });
  assert.equal(forbiddenRes.status, 403);

  const adminLogin = await fetch(`${baseUrl}/api/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: 'admin@campus.edu', password: 'Admin@123' }),
  });
  const { token: adminToken } = await adminLogin.json();

  const okRes = await fetch(`${guardBaseUrl}/admin-only`, {
    headers: { Authorization: `Bearer ${adminToken}` },
  });
  assert.equal(okRes.status, 200);
  const okBody = await okRes.json();
  assert.equal(okBody.role, 'ADMIN');
});
