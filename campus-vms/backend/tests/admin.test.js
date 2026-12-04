const test = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');

process.env.USE_MEMORY_DB = 'true';
process.env.JWT_SECRET = 'test-jwt-secret-for-admin-suite';

const { connectDB, disconnectDB } = require('../config/db');
const { createApp } = require('../server');
const { seedUsers } = require('../utils/seedUsers');
const User = require('../models/User');
const Visitor = require('../models/Visitor');

let baseUrl;
let server;
let adminUser;
let staffUser;
let adminToken;
let staffToken;
let securityToken;

test.before(async () => {
  await connectDB();
  await seedUsers({ onlyIfEmpty: true });

  adminUser = await User.findOne({ email: 'admin@campus.edu' });
  staffUser = await User.findOne({ email: 'staff@campus.edu' });

  const app = createApp();
  server = http.createServer(app);
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  baseUrl = `http://127.0.0.1:${server.address().port}`;

  const login = async (email, password) => {
    const res = await fetch(`${baseUrl}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, password }),
    });
    const data = await res.json();
    return data.token;
  };

  adminToken = await login('admin@campus.edu', 'Admin@123');
  staffToken = await login('staff@campus.edu', 'Staff@123');
  securityToken = await login('security@campus.edu', 'Security@123');

  const now = new Date();
  await Visitor.create([
    {
      passId: 'VMS-2026-7001',
      name: 'Neha Kulkarni',
      phone: '9876590001',
      idProofType: 'AADHAAR',
      idProofNumber: '778899001122',
      visitorType: 'PARENT',
      purpose: 'Admission counseling',
      hostId: staffUser._id,
      department: 'Computer Science',
      status: 'CHECKED_IN',
      qrToken: 'VMS-2026-ADM1',
      checkInTime: now,
      validUntil: new Date(now.getTime() + 2 * 3600 * 1000),
    },
    {
      passId: 'VMS-2026-7002',
      name: 'Overstay Demo',
      phone: '9876590002',
      idProofType: 'DRIVING_LICENSE',
      idProofNumber: 'DL0120200011223',
      visitorType: 'VENDOR',
      purpose: '=CMD|calc!A0',
      hostId: staffUser._id,
      department: 'Administration',
      status: 'CHECKED_IN',
      qrToken: 'VMS-2026-ADM2',
      checkInTime: new Date(now.getTime() - 4 * 3600 * 1000),
      validUntil: new Date(now.getTime() - 30 * 60 * 1000),
    },
    {
      passId: 'VMS-2026-7003',
      name: 'Completed Guest',
      phone: '9876590003',
      idProofType: 'COLLEGE_ID',
      idProofNumber: 'CID9003',
      visitorType: 'ALUMNI',
      purpose: 'Alumni talk',
      hostId: staffUser._id,
      department: 'Computer Science',
      status: 'CHECKED_OUT',
      qrToken: 'VMS-2026-ADM3',
      checkInTime: new Date(now.getTime() - 5 * 3600 * 1000),
      checkOutTime: new Date(now.getTime() - 3 * 3600 * 1000),
      validUntil: new Date(now.getTime() + 3600 * 1000),
    },
  ]);
});

test.after(async () => {
  if (server) {
    await new Promise((resolve) => server.close(resolve));
  }
  await disconnectDB();
});

test('/api/admin routes restrict access to ADMIN role only', async () => {
  const unauth = await fetch(`${baseUrl}/api/admin/analytics`);
  assert.equal(unauth.status, 401);

  for (const token of [staffToken, securityToken]) {
    const res = await fetch(`${baseUrl}/api/admin/analytics`, {
      headers: { Authorization: `Bearer ${token}` },
    });
    assert.equal(res.status, 403);
  }
});

test('GET /api/admin/analytics returns KPI counts, 7-day trends, department breakdown, and peak hours', async () => {
  const res = await fetch(`${baseUrl}/api/admin/analytics`, {
    headers: { Authorization: `Bearer ${adminToken}` },
  });
  assert.equal(res.status, 200);
  const body = await res.json();

  assert.ok(body.summary.todayTotal >= 3);
  assert.equal(body.summary.currentlyCheckedIn, 2);
  assert.equal(body.summary.overstayCount, 1);
  assert.equal(body.dailyTrends.length, 7);
  assert.ok(body.departmentBreakdown.some((d) => d.department === 'Computer Science' && d.count >= 2));
  assert.ok(body.visitorTypeBreakdown.some((t) => t.visitorType === 'PARENT'));
  assert.ok(Array.isArray(body.peakHours));
  assert.ok(body.peakHours.length > 0);
});

test('GET /api/admin/logs supports pagination, search, filters, and safe CSV export', async () => {
  const pageRes = await fetch(`${baseUrl}/api/admin/logs?limit=2&page=1`, {
    headers: { Authorization: `Bearer ${adminToken}` },
  });
  assert.equal(pageRes.status, 200);
  const pageBody = await pageRes.json();
  assert.equal(pageBody.logs.length, 2);
  assert.equal(pageBody.pagination.total, 3);
  assert.equal(pageBody.pagination.totalPages, 2);

  const searchRes = await fetch(`${baseUrl}/api/admin/logs?search=Neha&department=Computer%20Science`, {
    headers: { Authorization: `Bearer ${adminToken}` },
  });
  assert.equal(searchRes.status, 200);
  const searchBody = await searchRes.json();
  assert.equal(searchBody.logs.length, 1);
  assert.equal(searchBody.logs[0].passId, 'VMS-2026-7001');

  const csvRes = await fetch(`${baseUrl}/api/admin/logs?format=csv`, {
    headers: { Authorization: `Bearer ${adminToken}` },
  });
  assert.equal(csvRes.status, 200);
  assert.ok(csvRes.headers.get('content-type').includes('text/csv'));
  const csvText = await csvRes.text();
  assert.ok(csvText.includes('Pass ID'));
  assert.ok(csvText.includes('VMS-2026-7001'));
  // Verify formula injection prefixing on '=CMD|calc!A0'
  assert.ok(csvText.includes(`"'=CMD|calc!A0"`));
});

test('Admin user management creates, lists, prevents self-delete, and removes users', async () => {
  const createRes = await fetch(`${baseUrl}/api/admin/users`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${adminToken}`,
    },
    body: JSON.stringify({
      name: 'Prof. Vikram Joshi',
      email: 'vikram.joshi@campus.edu',
      password: 'Password@123',
      role: 'STAFF',
      department: 'Mechanical',
      phone: '9876540000',
    }),
  });
  assert.equal(createRes.status, 201);
  const created = await createRes.json();
  assert.equal(created.user.role, 'STAFF');
  assert.equal('password' in created.user, false);

  const dupRes = await fetch(`${baseUrl}/api/admin/users`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${adminToken}`,
    },
    body: JSON.stringify({
      name: 'Duplicate',
      email: 'vikram.joshi@campus.edu',
      password: 'Password@123',
      role: 'STAFF',
    }),
  });
  assert.equal(dupRes.status, 409);

  const listRes = await fetch(`${baseUrl}/api/admin/users`, {
    headers: { Authorization: `Bearer ${adminToken}` },
  });
  assert.equal(listRes.status, 200);
  const listBody = await listRes.json();
  assert.ok(listBody.users.some((u) => u.email === 'vikram.joshi@campus.edu'));

  const selfDelRes = await fetch(`${baseUrl}/api/admin/users/${adminUser._id}`, {
    method: 'DELETE',
    headers: { Authorization: `Bearer ${adminToken}` },
  });
  assert.equal(selfDelRes.status, 400);

  const delRes = await fetch(`${baseUrl}/api/admin/users/${created.user._id}`, {
    method: 'DELETE',
    headers: { Authorization: `Bearer ${adminToken}` },
  });
  assert.equal(delRes.status, 200);
});

test('Admin blacklist management supports phone-only and id-only entries and enforces registration block', async () => {
  const addPhoneRes = await fetch(`${baseUrl}/api/admin/blacklist`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${adminToken}`,
    },
    body: JSON.stringify({
      phone: '9111122222',
      reason: 'Repeated gate disruption',
    }),
  });
  assert.equal(addPhoneRes.status, 201);
  const addedPhone = await addPhoneRes.json();

  const addIdOnlyRes = await fetch(`${baseUrl}/api/admin/blacklist`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${adminToken}`,
    },
    body: JSON.stringify({
      idProofNumber: 'IDBLOCK99',
      reason: 'Forged ID attempt',
    }),
  });
  assert.equal(addIdOnlyRes.status, 201);

  const addIdOnly2Res = await fetch(`${baseUrl}/api/admin/blacklist`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${adminToken}`,
    },
    body: JSON.stringify({
      idProofNumber: 'IDBLOCK100',
      reason: 'Second ID-only restriction',
    }),
  });
  assert.equal(addIdOnly2Res.status, 201);

  const blockedRegRes = await fetch(`${baseUrl}/api/visitors/register`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      name: 'Restricted Visitor',
      phone: '9111122222',
      idProofType: 'AADHAAR',
      idProofNumber: '555566667777',
      purpose: 'Meeting',
      hostId: staffUser._id.toString(),
    }),
  });
  assert.equal(blockedRegRes.status, 403);

  const delRes = await fetch(`${baseUrl}/api/admin/blacklist/${addedPhone.entry._id}`, {
    method: 'DELETE',
    headers: { Authorization: `Bearer ${adminToken}` },
  });
  assert.equal(delRes.status, 200);

  const allowedAfterUnblock = await fetch(`${baseUrl}/api/visitors/register`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      name: 'Unblocked Visitor',
      phone: '9111122222',
      idProofType: 'AADHAAR',
      idProofNumber: '555566667777',
      purpose: 'Scheduled review',
      hostId: staffUser._id.toString(),
    }),
  });
  assert.equal(allowedAfterUnblock.status, 201);
});
