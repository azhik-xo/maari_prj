const mongoose = require('mongoose');
const Visitor = require('../models/Visitor');
const User = require('../models/User');
const {
  VALID_ID_TYPES,
  VALID_VISITOR_TYPES,
  isSafePhotoUrl,
  generateUniquePassId,
  generateUniqueQrToken,
  generateQrDataUrl,
  findBlacklistMatch,
  parseExpectedDurationHours,
} = require('../utils/visitorHelpers');

const DENIED_STATUS_MESSAGES = {
  PENDING: 'Entry denied: visitor pass is still awaiting host approval.',
  REJECTED: 'Entry denied: visit request was rejected by the host.',
  EXPIRED: 'Entry denied: visitor pass has expired.',
  CHECKED_OUT: 'Invalid / expired pass: visitor has already checked out (single-use pass).',
};

function sanitizeGateVisitor(visitor) {
  return {
    _id: visitor._id,
    passId: visitor.passId,
    name: visitor.name,
    phone: visitor.phone,
    email: visitor.email || '',
    idProofType: visitor.idProofType,
    idProofNumber: visitor.idProofNumber,
    photoUrl: visitor.photoUrl || '',
    visitorType: visitor.visitorType,
    purpose: visitor.purpose,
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
    qrToken: visitor.qrToken || null,
    validUntil: visitor.validUntil,
    checkInTime: visitor.checkInTime,
    checkOutTime: visitor.checkOutTime,
    createdAt: visitor.createdAt,
  };
}

async function scanPass(req, res, next) {
  try {
    const rawCode = String(
      req.body?.qrToken ?? req.body?.passId ?? req.body?.code ?? ''
    ).trim();

    if (!rawCode) {
      return res.status(400).json({
        outcome: 'DENIED',
        reason: 'MISSING_CODE',
        message: 'Please scan a QR code or enter a Pass ID.',
      });
    }

    const lookupOr = [
      { qrToken: rawCode },
      { qrToken: rawCode.toUpperCase() },
      { passId: rawCode.toUpperCase() },
    ];
    if (mongoose.isValidObjectId(rawCode)) {
      lookupOr.unshift({ _id: rawCode });
    }

    const visitor = await Visitor.findOne({ $or: lookupOr }).populate(
      'hostId',
      'name department role'
    );

    if (!visitor) {
      return res.status(404).json({
        outcome: 'DENIED',
        reason: 'NOT_FOUND',
        message: 'Invalid pass: no matching visitor record found.',
      });
    }

    const blacklisted = await findBlacklistMatch(visitor.phone, visitor.idProofNumber);
    if (blacklisted) {
      return res.status(403).json({
        outcome: 'DENIED',
        reason: 'BLACKLISTED',
        message: 'Access denied: visitor matches campus restriction records.',
        visitor: sanitizeGateVisitor(visitor),
      });
    }

    const now = new Date();

    if (visitor.status === 'APPROVED') {
      if (visitor.validUntil && visitor.validUntil < now) {
        visitor.status = 'EXPIRED';
        await visitor.save();
        return res.status(400).json({
          outcome: 'DENIED',
          reason: 'EXPIRED',
          message: DENIED_STATUS_MESSAGES.EXPIRED,
          visitor: sanitizeGateVisitor(visitor),
        });
      }

      const durationHours = parseExpectedDurationHours(visitor.expectedDurationHours);
      const stayDeadline = new Date(now.getTime() + durationHours * 60 * 60 * 1000);
      if (!visitor.validUntil || stayDeadline < visitor.validUntil) {
        visitor.validUntil = stayDeadline;
      }
      visitor.status = 'CHECKED_IN';
      visitor.checkInTime = now;
      await visitor.save();

      return res.status(200).json({
        outcome: 'CHECKED_IN',
        message: `Check-in successful for ${visitor.name}. Welcome to campus.`,
        visitor: sanitizeGateVisitor(visitor),
      });
    }

    if (visitor.status === 'CHECKED_IN') {
      const wasOverstay = Boolean(visitor.validUntil && now > visitor.validUntil);
      visitor.status = 'CHECKED_OUT';
      visitor.checkOutTime = now;
      await visitor.save();

      return res.status(200).json({
        outcome: 'CHECKED_OUT',
        wasOverstay,
        message: wasOverstay
          ? `Check-out recorded for ${visitor.name} (exceeded pass valid-until time).`
          : `Check-out successful for ${visitor.name}. Visit completed.`,
        visitor: sanitizeGateVisitor(visitor),
      });
    }

    const deniedMessage =
      DENIED_STATUS_MESSAGES[visitor.status] ||
      `Entry denied: pass status is ${visitor.status}.`;

    return res.status(400).json({
      outcome: 'DENIED',
      reason: visitor.status,
      message: deniedMessage,
      visitor: sanitizeGateVisitor(visitor),
    });
  } catch (err) {
    return next(err);
  }
}

async function createWalkIn(req, res, next) {
  try {
    const {
      name,
      phone,
      email = '',
      idProofType,
      idProofNumber,
      photoUrl = '',
      visitorType = 'GUEST',
      purpose,
      hostId,
      expectedDurationHours = 2,
    } = req.body || {};

    if (
      typeof name !== 'string' ||
      !name.trim() ||
      typeof phone !== 'string' ||
      !phone.trim() ||
      typeof idProofNumber !== 'string' ||
      !idProofNumber.trim() ||
      typeof purpose !== 'string' ||
      !purpose.trim() ||
      typeof hostId !== 'string' ||
      !hostId.trim()
    ) {
      return res.status(400).json({
        message: 'Name, phone, ID proof number, purpose, and host are required.',
      });
    }

    if (!VALID_ID_TYPES.includes(idProofType)) {
      return res.status(400).json({ message: 'Please select a valid ID proof type.' });
    }

    if (visitorType && !VALID_VISITOR_TYPES.includes(visitorType)) {
      return res.status(400).json({ message: 'Invalid visitor type.' });
    }

    if (!mongoose.isValidObjectId(hostId)) {
      return res.status(400).json({ message: 'Invalid host selection.' });
    }

    if (!isSafePhotoUrl(photoUrl)) {
      return res.status(400).json({
        message: 'Photo must be a valid JPEG, PNG, or WebP image under 1.5 MB.',
      });
    }

    const cleanPhone = phone.trim();
    const cleanIdNumber = idProofNumber.trim();

    const blacklisted = await findBlacklistMatch(cleanPhone, cleanIdNumber);
    if (blacklisted) {
      return res.status(403).json({
        message: 'Walk-in blocked: visitor matches campus restriction records.',
      });
    }

    const host = await User.findOne({
      _id: hostId,
      role: { $in: ['STAFF', 'ADMIN'] },
    }).select('name department role');

    if (!host) {
      return res.status(404).json({ message: 'Selected host faculty or staff member was not found.' });
    }

    const safeDuration = parseExpectedDurationHours(expectedDurationHours);
    const [passId, qrToken] = await Promise.all([
      generateUniquePassId(),
      generateUniqueQrToken(),
    ]);
    const qrDataUrl = await generateQrDataUrl(qrToken);

    const checkInTime = new Date();
    const validUntil = new Date(checkInTime.getTime() + safeDuration * 60 * 60 * 1000);

    const visitor = await Visitor.create({
      passId,
      name: name.trim(),
      phone: cleanPhone,
      email: typeof email === 'string' ? email.trim().toLowerCase() : '',
      idProofType,
      idProofNumber: cleanIdNumber,
      photoUrl: typeof photoUrl === 'string' ? photoUrl : '',
      visitorType: visitorType || 'GUEST',
      purpose: purpose.trim(),
      hostId: host._id,
      department: host.department || '',
      expectedDurationHours: safeDuration,
      status: 'CHECKED_IN',
      qrToken,
      qrDataUrl,
      validUntil,
      checkInTime,
    });

    await visitor.populate('hostId', 'name department role');

    return res.status(201).json({
      message: `Walk-in visitor ${visitor.name} checked in at gate.`,
      passId: visitor.passId,
      qrToken: visitor.qrToken,
      qrDataUrl,
      visitor: sanitizeGateVisitor(visitor),
    });
  } catch (err) {
    return next(err);
  }
}

async function getLiveCampusStatus(_req, res, next) {
  try {
    const now = new Date();
    const startOfToday = new Date(now);
    startOfToday.setHours(0, 0, 0, 0);

    const [activeDocs, todayEntries, todayExits] = await Promise.all([
      Visitor.find({ status: 'CHECKED_IN' })
        .populate('hostId', 'name department role')
        .sort({ checkInTime: -1 })
        .lean(),
      Visitor.countDocuments({ checkInTime: { $gte: startOfToday } }),
      Visitor.countDocuments({ checkOutTime: { $gte: startOfToday } }),
    ]);

    const activeVisitors = activeDocs.map((doc) => {
      const validUntilTime = doc.validUntil ? new Date(doc.validUntil).getTime() : null;
      const isOverstay = Boolean(validUntilTime && now.getTime() > validUntilTime);
      const overstayMinutes = isOverstay
        ? Math.max(1, Math.round((now.getTime() - validUntilTime) / 60000))
        : 0;

      return {
        ...sanitizeGateVisitor(doc),
        isOverstay,
        overstayMinutes,
      };
    });

    const overstayAlerts = activeVisitors.filter((v) => v.isOverstay);

    return res.status(200).json({
      counts: {
        checkedInNow: activeVisitors.length,
        overstayCount: overstayAlerts.length,
        todayEntries,
        todayExits,
      },
      activeVisitors,
      overstayAlerts,
      serverTime: now,
    });
  } catch (err) {
    return next(err);
  }
}

module.exports = {
  scanPass,
  createWalkIn,
  getLiveCampusStatus,
};
