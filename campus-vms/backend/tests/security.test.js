const test = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');

process.env.USE_MEMORY_DB = 'true';
process.env.JWT_SECRET = 'test-jwt-secret-for-security-suite';

const { connectDB, disconnectDB } = require('../config/db');
const { createApp } = require('../server');
const { seedUsers } = require('../utils/seedUsers');
const User = require('../models/User');
const Visitor = require('../models/Visitor');
const Blacklist = require('../models/Blacklist');

let baseUrl;
let server;
let staffUser;
let staffToken;
let securityToken;
let adminToken;

test.before(async () => {
  await connectDB();
  await seedUsers({ onlyIfEmpty: true });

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

  staffToken = await login('staff@campus.edu', 'Staff@123');
  securityToken = await login('security@campus.edu', 'Security@123');
  adminToken = await login('admin@campus.edu', 'Admin@123');
});

test.after(async () => {
  if (server) {
    await new Promise((resolve) => server.close(resolve));
  }
  await disconnectDB();
});

test('/api/gate endpoints require SECURITY or ADMIN role', async () => {
  const unauthRes = await fetch(`${baseUrl}/api/gate/live`);
  assert.equal(unauthRes.status, 401);

  const staffRes = await fetch(`${baseUrl}/api/gate/live`, {
    headers: { Authorization: `Bearer ${staffToken}` },
  });
  assert.equal(staffRes.status, 403);

  const secRes = await fetch(`${baseUrl}/api/gate/live`, {
    headers: { Authorization: `Bearer ${securityToken}` },
  });
  assert.equal(secRes.status, 200);

  const adminRes = await fetch(`${baseUrl}/api/gate/live`, {
    headers: { Authorization: `Bearer ${adminToken}` },
  });
  assert.equal(adminRes.status, 200);
});

test('POST /api/gate/scan enforces state machine: PENDING rejected, APPROVED -> CHECKED_IN -> CHECKED_OUT -> DENIED', async () => {
  const regRes = await fetch(`${baseUrl}/api/visitors/register`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      name: 'Kiran Nair',
      phone: '9876511111',
      idProofType: 'AADHAAR',
      idProofNumber: '112233445566',
      purpose: 'Lab demo review',
      hostId: staffUser._id.toString(),
    }),
  });
  const created = await regRes.json();

  // Scanning PENDING pass is denied
  const pendingScan = await fetch(`${baseUrl}/api/gate/scan`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${securityToken}`,
    },
    body: JSON.stringify({ passId: created.passId }),
  });
  assert.equal(pendingScan.status, 400);
  const pendingBody = await pendingScan.json();
  assert.equal(pendingBody.outcome, 'DENIED');
  assert.equal(pendingBody.reason, 'PENDING');

  // Staff approves -> generates qrToken
  const approveRes = await fetch(`${baseUrl}/api/visitors/${created.visitor._id}/status`, {
    method: 'PATCH',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${staffToken}`,
    },
    body: JSON.stringify({ status: 'APPROVED' }),
  });
  const approved = await approveRes.json();

  // First scan checks visitor IN
  const checkInRes = await fetch(`${baseUrl}/api/gate/scan`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${securityToken}`,
    },
    body: JSON.stringify({ qrToken: approved.qrToken }),
  });
  assert.equal(checkInRes.status, 200);
  const checkInBody = await checkInRes.json();
  assert.equal(checkInBody.outcome, 'CHECKED_IN');
  assert.equal(checkInBody.visitor.status, 'CHECKED_IN');
  assert.ok(checkInBody.visitor.checkInTime);

  // Second scan checks visitor OUT
  const checkOutRes = await fetch(`${baseUrl}/api/gate/scan`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${securityToken}`,
    },
    body: JSON.stringify({ qrToken: approved.qrToken }),
  });
  assert.equal(checkOutRes.status, 200);
  const checkOutBody = await checkOutRes.json();
  assert.equal(checkOutBody.outcome, 'CHECKED_OUT');
  assert.equal(checkOutBody.visitor.status, 'CHECKED_OUT');
  assert.ok(checkOutBody.visitor.checkOutTime);

  // Third scan of single-use pass is denied
  const reuseRes = await fetch(`${baseUrl}/api/gate/scan`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${securityToken}`,
    },
    body: JSON.stringify({ qrToken: approved.qrToken }),
  });
  assert.equal(reuseRes.status, 400);
  const reuseBody = await reuseRes.json();
  assert.equal(reuseBody.outcome, 'DENIED');
  assert.equal(reuseBody.reason, 'CHECKED_OUT');
});

test('POST /api/gate/scan denies expired and blacklisted passes', async () => {
  const expiredDoc = await Visitor.create({
    passId: 'VMS-2026-8881',
    name: 'Expired Visitor',
    phone: '9876522222',
    idProofType: 'OTHER',
    idProofNumber: 'EXP101',
    purpose: 'Past visit',
    hostId: staffUser._id,
    status: 'APPROVED',
    qrToken: 'VMS-2026-EXPIREDTOKEN1',
    validUntil: new Date(Date.now() - 60_000),
  });

  const expiredRes = await fetch(`${baseUrl}/api/gate/scan`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${securityToken}`,
    },
    body: JSON.stringify({ qrToken: expiredDoc.qrToken }),
  });
  assert.equal(expiredRes.status, 400);
  const expiredBody = await expiredRes.json();
  assert.equal(expiredBody.reason, 'EXPIRED');

  await Blacklist.create({
    phone: '9999900001',
    idProofNumber: 'BAN001',
    reason: 'Restricted visitor',
  });

  const walkInBlocked = await fetch(`${baseUrl}/api/gate/walk-in`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${securityToken}`,
    },
    body: JSON.stringify({
      name: 'Blocked Walk-In',
      phone: '9999900001',
      idProofType: 'OTHER',
      idProofNumber: 'BAN001',
      purpose: 'Attempted entry',
      hostId: staffUser._id.toString(),
    }),
  });
  assert.equal(walkInBlocked.status, 403);
});

test('POST /api/gate/walk-in creates CHECKED_IN pass and GET /api/gate/live flags overstay alerts', async () => {
  const walkInRes = await fetch(`${baseUrl}/api/gate/walk-in`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${securityToken}`,
    },
    body: JSON.stringify({
      name: 'Suresh Menon',
      phone: '9876533333',
      idProofType: 'DRIVING_LICENSE',
      idProofNumber: 'KL0720190009988',
      visitorType: 'VENDOR',
      purpose: 'Campus printer maintenance',
      hostId: staffUser._id.toString(),
      expectedDurationHours: 2,
    }),
  });

  assert.equal(walkInRes.status, 201);
  const walkInBody = await walkInRes.json();
  assert.equal(walkInBody.visitor.status, 'CHECKED_IN');
  assert.ok(walkInBody.qrToken.startsWith('VMS-'));
  assert.ok(walkInBody.qrDataUrl.startsWith('data:image/png;base64,'));

  // Insert an overstaying active visitor whose validUntil is in the past
  await Visitor.create({
    passId: 'VMS-2026-9992',
    name: 'Overstay Guest',
    phone: '9876544444',
    idProofType: 'COLLEGE_ID',
    idProofNumber: 'CID4455',
    purpose: 'Extended workshop',
    hostId: staffUser._id,
    status: 'CHECKED_IN',
    qrToken: 'VMS-2026-OVERSTAY001',
    checkInTime: new Date(Date.now() - 4 * 3600 * 1000),
    validUntil: new Date(Date.now() - 15 * 60 * 1000),
  });

  const liveRes = await fetch(`${baseUrl}/api/gate/live`, {
    headers: { Authorization: `Bearer ${securityToken}` },
  });
  assert.equal(liveRes.status, 200);
  const liveBody = await liveRes.json();

  assert.ok(liveBody.counts.checkedInNow >= 2);
  assert.ok(liveBody.counts.overstayCount >= 1);
  assert.ok(liveBody.counts.todayEntries >= 2);

  const overstayRow = liveBody.activeVisitors.find((v) => v.passId === 'VMS-2026-9992');
  assert.ok(overstayRow);
  assert.equal(overstayRow.isOverstay, true);
  assert.ok(overstayRow.overstayMinutes >= 15);

  const normalRow = liveBody.activeVisitors.find((v) => v.passId === walkInBody.passId);
  assert.ok(normalRow);
  assert.equal(normalRow.isOverstay, false);
});
