const test = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');

process.env.USE_MEMORY_DB = 'true';
process.env.JWT_SECRET = 'test-jwt-secret-for-visitor-suite';

const { connectDB, disconnectDB } = require('../config/db');
const { createApp } = require('../server');
const { seedUsers } = require('../utils/seedUsers');
const User = require('../models/User');
const Blacklist = require('../models/Blacklist');

let baseUrl;
let server;
let staffUser;
let secondStaffUser;
let staffToken;
let secondStaffToken;
let securityToken;

test.before(async () => {
  await connectDB();
  await seedUsers({ onlyIfEmpty: true });

  staffUser = await User.findOne({ email: 'staff@campus.edu' });
  secondStaffUser = await User.create({
    name: 'Dr. Kavita Rao',
    email: 'staff2@campus.edu',
    password: 'Staff@123',
    role: 'STAFF',
    department: 'Electronics',
    phone: '9876543299',
  });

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
  secondStaffToken = await login('staff2@campus.edu', 'Staff@123');
  securityToken = await login('security@campus.edu', 'Security@123');
});

test.after(async () => {
  if (server) {
    await new Promise((resolve) => server.close(resolve));
  }
  await disconnectDB();
});

test('GET /api/visitors/hosts returns public host directory without secrets', async () => {
  const res = await fetch(`${baseUrl}/api/visitors/hosts`);
  assert.equal(res.status, 200);
  const body = await res.json();
  assert.ok(Array.isArray(body.hosts));
  assert.ok(body.hosts.length >= 2);
  const first = body.hosts[0];
  assert.ok(first._id);
  assert.ok(first.name);
  assert.equal('password' in first, false);
  assert.equal('email' in first, false);
});

test('POST /api/visitors/register validates required fields and blocks blacklisted visitors', async () => {
  const badRes = await fetch(`${baseUrl}/api/visitors/register`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ name: 'Incomplete' }),
  });
  assert.equal(badRes.status, 400);

  await Blacklist.create({
    phone: '9000000000',
    idProofNumber: 'BLOCKED999',
    reason: 'Restricted test visitor',
  });

  const blockedRes = await fetch(`${baseUrl}/api/visitors/register`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      name: 'Blocked Person',
      phone: '9000000000',
      idProofType: 'AADHAAR',
      idProofNumber: '123456789012',
      purpose: 'Meeting',
      hostId: staffUser._id.toString(),
    }),
  });
  assert.equal(blockedRes.status, 403);
});

test('POST /api/visitors/register creates PENDING visitor pass without QR until approval', async () => {
  const res = await fetch(`${baseUrl}/api/visitors/register`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      name: 'Ananya Sharma',
      phone: '9876500001',
      email: 'ananya@example.com',
      idProofType: 'AADHAAR',
      idProofNumber: '445566778899',
      visitorType: 'PARENT',
      purpose: 'Parent-faculty progress review',
      hostId: staffUser._id.toString(),
      expectedDurationHours: 2,
    }),
  });

  assert.equal(res.status, 201);
  const body = await res.json();
  assert.ok(body.passId.startsWith('VMS-'));
  assert.equal(body.qrToken, null);
  assert.equal(body.qrDataUrl, '');
  assert.equal(body.visitor.status, 'PENDING');
  assert.equal(body.visitor.qrToken, null);
  assert.equal(body.visitor.qrDataUrl, '');
  assert.equal(body.visitor.host.name, 'Prof. Arjun Mehta');
  assert.equal(body.visitor.idProofNumber, '********8899');
});

test('GET /api/visitors/pass/:id resolves PENDING by _id/passId without QR, then by qrToken after approval', async () => {
  const regRes = await fetch(`${baseUrl}/api/visitors/register`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      name: 'Vikram Patel',
      phone: '9876500002',
      idProofType: 'DRIVING_LICENSE',
      idProofNumber: 'KA0120200012345',
      purpose: 'Vendor equipment delivery',
      hostId: staffUser._id.toString(),
    }),
  });
  assert.equal(regRes.status, 201);
  const created = await regRes.json();
  assert.equal(created.qrToken, null);

  for (const identifier of [created.visitor._id, created.passId]) {
    const pendingPassRes = await fetch(`${baseUrl}/api/visitors/pass/${identifier}`);
    assert.equal(pendingPassRes.status, 200);
    const pendingBody = await pendingPassRes.json();
    assert.equal(pendingBody.visitor.name, 'Vikram Patel');
    assert.equal(pendingBody.visitor.status, 'PENDING');
    assert.equal(pendingBody.qrDataUrl, '');
    assert.equal(pendingBody.visitor.qrToken, null);
  }

  const approveRes = await fetch(`${baseUrl}/api/visitors/${created.visitor._id}/status`, {
    method: 'PATCH',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${staffToken}`,
    },
    body: JSON.stringify({ status: 'APPROVED' }),
  });
  assert.equal(approveRes.status, 200);
  const approved = await approveRes.json();
  assert.ok(approved.qrToken.startsWith('VMS-'));
  assert.ok(approved.qrDataUrl.startsWith('data:image/png;base64,'));

  for (const identifier of [created.visitor._id, created.passId, approved.qrToken]) {
    const passRes = await fetch(`${baseUrl}/api/visitors/pass/${identifier}`);
    assert.equal(passRes.status, 200);
    const passBody = await passRes.json();
    assert.equal(passBody.visitor.status, 'APPROVED');
    assert.equal(passBody.visitor.qrToken, approved.qrToken);
    assert.ok(passBody.qrDataUrl.startsWith('data:image/png;base64,'));
  }

  const missingRes = await fetch(`${baseUrl}/api/visitors/pass/VMS-9999-NOPE`);
  assert.equal(missingRes.status, 404);
});

test('Staff endpoints enforce auth, ownership, and approve/reject transitions', async () => {
  const unauthRes = await fetch(`${baseUrl}/api/visitors/my-requests`);
  assert.equal(unauthRes.status, 401);

  const securityForbiddenRes = await fetch(`${baseUrl}/api/visitors/my-requests`, {
    headers: { Authorization: `Bearer ${securityToken}` },
  });
  assert.equal(securityForbiddenRes.status, 403);

  const regRes = await fetch(`${baseUrl}/api/visitors/register`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      name: 'Meera Iyer',
      phone: '9876500003',
      idProofType: 'COLLEGE_ID',
      idProofNumber: 'ALUM2021004',
      purpose: 'Alumni talk coordination',
      hostId: staffUser._id.toString(),
    }),
  });
  const { visitor } = await regRes.json();

  const myRes = await fetch(`${baseUrl}/api/visitors/my-requests?status=PENDING`, {
    headers: { Authorization: `Bearer ${staffToken}` },
  });
  assert.equal(myRes.status, 200);
  const myBody = await myRes.json();
  assert.ok(myBody.requests.some((item) => item._id === visitor._id));
  assert.ok(myBody.counts.PENDING >= 1);

  // Another staff member cannot approve/reject someone else's visitor
  const otherStaffPatch = await fetch(`${baseUrl}/api/visitors/${visitor._id}/status`, {
    method: 'PATCH',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${secondStaffToken}`,
    },
    body: JSON.stringify({ status: 'APPROVED' }),
  });
  assert.equal(otherStaffPatch.status, 403);

  // Assigned staff approves and QR pass is generated
  const approveRes = await fetch(`${baseUrl}/api/visitors/${visitor._id}/status`, {
    method: 'PATCH',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${staffToken}`,
    },
    body: JSON.stringify({ status: 'APPROVED' }),
  });
  assert.equal(approveRes.status, 200);
  const approveBody = await approveRes.json();
  assert.equal(approveBody.visitor.status, 'APPROVED');
  assert.ok(approveBody.qrToken.startsWith('VMS-'));
  assert.ok(approveBody.qrDataUrl.startsWith('data:image/png;base64,'));

  // Cannot re-update once no longer PENDING
  const secondUpdateRes = await fetch(`${baseUrl}/api/visitors/${visitor._id}/status`, {
    method: 'PATCH',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${staffToken}`,
    },
    body: JSON.stringify({ status: 'REJECTED' }),
  });
  assert.equal(secondUpdateRes.status, 400);

  // Public pass reflects live APPROVED status and active QR
  const passRes = await fetch(`${baseUrl}/api/visitors/pass/${visitor.passId}`);
  const passBody = await passRes.json();
  assert.equal(passBody.visitor.status, 'APPROVED');
  assert.equal(passBody.visitor.qrToken, approveBody.qrToken);
  assert.ok(passBody.qrDataUrl.startsWith('data:image/png;base64,'));

  // Create another request for second staff and test REJECTED with reason (no QR generated)
  const reg2Res = await fetch(`${baseUrl}/api/visitors/register`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      name: 'Rohan Das',
      phone: '9876500004',
      idProofType: 'OTHER',
      idProofNumber: 'EMP8821',
      purpose: 'Unscheduled sales visit',
      hostId: secondStaffUser._id.toString(),
    }),
  });
  const reg2Body = await reg2Res.json();

  const rejectRes = await fetch(`${baseUrl}/api/visitors/${reg2Body.visitor._id}/status`, {
    method: 'PATCH',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${secondStaffToken}`,
    },
    body: JSON.stringify({
      status: 'REJECTED',
      rejectionReason: 'Please schedule an appointment first.',
    }),
  });
  assert.equal(rejectRes.status, 200);
  const rejectBody = await rejectRes.json();
  assert.equal(rejectBody.visitor.status, 'REJECTED');
  assert.equal(rejectBody.visitor.rejectionReason, 'Please schedule an appointment first.');
  assert.equal(rejectBody.qrToken, null);
  assert.equal(rejectBody.qrDataUrl, '');
});
