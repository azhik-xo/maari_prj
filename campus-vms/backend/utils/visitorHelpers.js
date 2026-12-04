const crypto = require('node:crypto');
const QRCode = require('qrcode');
const Visitor = require('../models/Visitor');
const Blacklist = require('../models/Blacklist');

const VALID_ID_TYPES = ['AADHAAR', 'DRIVING_LICENSE', 'COLLEGE_ID', 'PASSPORT', 'OTHER'];
const VALID_VISITOR_TYPES = ['PARENT', 'VENDOR', 'GUEST', 'ALUMNI', 'INTERVIEW', 'OTHER'];
const VALID_STATUSES = ['PENDING', 'APPROVED', 'REJECTED', 'CHECKED_IN', 'CHECKED_OUT', 'EXPIRED'];

function generatePassCode() {
  const year = new Date().getFullYear();
  const suffix = crypto.randomInt(1000, 10000);
  return `VMS-${year}-${suffix}`;
}

function generateQrToken() {
  const year = new Date().getFullYear();
  const tokenPart = crypto.randomBytes(6).toString('hex').toUpperCase();
  return `VMS-${year}-${tokenPart}`;
}

function isSafePhotoUrl(value) {
  if (!value) return true;
  if (typeof value !== 'string') return false;
  if (value.length > 1_500_000) return false;
  return (
    /^data:image\/(jpeg|jpg|png|webp);base64,[A-Za-z0-9+/=]+$/i.test(value) ||
    /^https?:\/\/\S+$/i.test(value)
  );
}

function maskIdProofNumber(value) {
  const clean = String(value || '').trim();
  if (clean.length <= 4) return clean ? '****' : '';
  return `${'*'.repeat(Math.max(4, clean.length - 4))}${clean.slice(-4)}`;
}

async function generateUniquePassId() {
  for (let attempt = 0; attempt < 5; attempt += 1) {
    const passId = generatePassCode();
    const existing = await Visitor.findOne({ passId }).select('_id');
    if (!existing) {
      return passId;
    }
  }
  return `VMS-${new Date().getFullYear()}-${crypto.randomBytes(3).toString('hex').toUpperCase()}`;
}

async function generateUniqueQrToken() {
  for (let attempt = 0; attempt < 5; attempt += 1) {
    const qrToken = generateQrToken();
    const existing = await Visitor.findOne({ qrToken }).select('_id');
    if (!existing) {
      return qrToken;
    }
  }
  return `VMS-${new Date().getFullYear()}-${crypto.randomBytes(8).toString('hex').toUpperCase()}`;
}

async function generateQrDataUrl(qrToken) {
  return QRCode.toDataURL(qrToken, {
    width: 300,
    margin: 2,
    errorCorrectionLevel: 'M',
  });
}

async function findBlacklistMatch(phone, idProofNumber) {
  const cleanPhone = String(phone || '').trim();
  const cleanId = String(idProofNumber || '').trim();
  const clauses = [];
  if (cleanPhone) clauses.push({ phone: cleanPhone });
  if (cleanId) clauses.push({ idProofNumber: cleanId });
  if (clauses.length === 0) return null;
  return Blacklist.findOne({ $or: clauses }).lean();
}

function hasActiveQrPass(status) {
  return status === 'APPROVED' || status === 'CHECKED_IN';
}

function parseExpectedDurationHours(value) {
  const parsed = Number(value);
  return Number.isFinite(parsed) && parsed >= 0.5 && parsed <= 24 ? parsed : 2;
}

function formatPublicPass(visitor, qrDataUrl) {
  const activeQr = hasActiveQrPass(visitor.status) && Boolean(visitor.qrToken);
  return {
    _id: visitor._id,
    passId: visitor.passId,
    name: visitor.name,
    visitorType: visitor.visitorType,
    purpose: visitor.purpose,
    idProofType: visitor.idProofType,
    idProofNumber: maskIdProofNumber(visitor.idProofNumber),
    photoUrl: visitor.photoUrl,
    host: visitor.hostId && typeof visitor.hostId === 'object'
      ? {
          _id: visitor.hostId._id,
          name: visitor.hostId.name,
          department: visitor.hostId.department || '',
          role: visitor.hostId.role,
        }
      : null,
    department: visitor.department || '',
    expectedDurationHours: visitor.expectedDurationHours,
    status: visitor.status,
    qrToken: activeQr ? visitor.qrToken : null,
    qrDataUrl: activeQr ? qrDataUrl : '',
    validUntil: visitor.validUntil,
    rejectionReason: visitor.rejectionReason || '',
    checkInTime: visitor.checkInTime,
    checkOutTime: visitor.checkOutTime,
    createdAt: visitor.createdAt,
  };
}

module.exports = {
  VALID_ID_TYPES,
  VALID_VISITOR_TYPES,
  VALID_STATUSES,
  isSafePhotoUrl,
  generateUniquePassId,
  generateUniqueQrToken,
  generateQrDataUrl,
  findBlacklistMatch,
  hasActiveQrPass,
  parseExpectedDurationHours,
  formatPublicPass,
};
