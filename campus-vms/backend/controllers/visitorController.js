const mongoose = require('mongoose');
const Visitor = require('../models/Visitor');
const User = require('../models/User');
const {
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
} = require('../utils/visitorHelpers');

async function getHosts(_req, res, next) {
  try {
    const hosts = await User.find({ role: { $in: ['STAFF', 'ADMIN'] } })
      .select('name department role')
      .sort({ role: -1, name: 1 })
      .lean();

    return res.status(200).json({ hosts });
  } catch (err) {
    return next(err);
  }
}

async function registerVisitor(req, res, next) {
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

    const safeDuration = parseExpectedDurationHours(expectedDurationHours);
    const cleanPhone = phone.trim();
    const cleanIdNumber = idProofNumber.trim();

    const blacklisted = await findBlacklistMatch(cleanPhone, cleanIdNumber);
    if (blacklisted) {
      return res.status(403).json({
        message: 'Registration blocked: visitor matches campus restriction records.',
      });
    }

    const host = await User.findOne({
      _id: hostId,
      role: { $in: ['STAFF', 'ADMIN'] },
    }).select('name department role');

    if (!host) {
      return res.status(404).json({ message: 'Selected host faculty or staff member was not found.' });
    }

    const passId = await generateUniquePassId();
    const validUntil = new Date(Date.now() + 24 * 60 * 60 * 1000);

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
      status: 'PENDING',
      qrToken: null,
      qrDataUrl: '',
      validUntil,
    });

    await visitor.populate('hostId', 'name department role');

    return res.status(201).json({
      message: 'Visitor registration submitted and pending host approval.',
      passId: visitor.passId,
      qrToken: null,
      qrDataUrl: '',
      visitor: formatPublicPass(visitor, ''),
    });
  } catch (err) {
    return next(err);
  }
}

async function getVisitorPass(req, res, next) {
  try {
    const rawId = String(req.params.id || '').trim();
    if (!rawId) {
      return res.status(400).json({ message: 'Pass identifier is required.' });
    }

    const lookupOr = [{ passId: rawId.toUpperCase() }, { qrToken: rawId }, { qrToken: rawId.toUpperCase() }];
    if (mongoose.isValidObjectId(rawId)) {
      lookupOr.unshift({ _id: rawId });
    }

    const visitor = await Visitor.findOne({ $or: lookupOr }).populate(
      'hostId',
      'name department role'
    );

    if (!visitor) {
      return res.status(404).json({ message: 'Visitor pass not found.' });
    }

    if (
      ['PENDING', 'APPROVED'].includes(visitor.status) &&
      visitor.validUntil &&
      visitor.validUntil < new Date()
    ) {
      visitor.status = 'EXPIRED';
      await visitor.save();
    }

    let qrDataUrl = '';
    if (hasActiveQrPass(visitor.status) && visitor.qrToken) {
      qrDataUrl = visitor.qrDataUrl || (await generateQrDataUrl(visitor.qrToken));
    }

    return res.status(200).json({
      qrDataUrl,
      visitor: formatPublicPass(visitor, qrDataUrl),
    });
  } catch (err) {
    return next(err);
  }
}

async function getMyRequests(req, res, next) {
  try {
    const filter = { hostId: req.user._id };
    const statusParam = typeof req.query.status === 'string' ? req.query.status.toUpperCase() : '';
    if (statusParam && statusParam !== 'ALL') {
      if (!VALID_STATUSES.includes(statusParam)) {
        return res.status(400).json({ message: 'Invalid status filter.' });
      }
      filter.status = statusParam;
    }

    const [requests, groupedCounts] = await Promise.all([
      Visitor.find(filter)
        .populate('hostId', 'name department role')
        .sort({ createdAt: -1 })
        .lean(),
      Visitor.aggregate([
        { $match: { hostId: req.user._id } },
        { $group: { _id: '$status', count: { $sum: 1 } } },
      ]),
    ]);

    const counts = {
      ALL: 0,
      PENDING: 0,
      APPROVED: 0,
      REJECTED: 0,
      CHECKED_IN: 0,
      CHECKED_OUT: 0,
      EXPIRED: 0,
    };

    for (const row of groupedCounts) {
      counts[row._id] = row.count;
      counts.ALL += row.count;
    }

    return res.status(200).json({
      requests,
      counts,
    });
  } catch (err) {
    return next(err);
  }
}

async function updateVisitorStatus(req, res, next) {
  try {
    const { id } = req.params;
    const { status, rejectionReason = '' } = req.body || {};

    if (!mongoose.isValidObjectId(id)) {
      return res.status(400).json({ message: 'Invalid visitor request ID.' });
    }

    if (!['APPROVED', 'REJECTED'].includes(status)) {
      return res.status(400).json({ message: 'Status must be APPROVED or REJECTED.' });
    }

    const visitor = await Visitor.findById(id).populate('hostId', 'name department role');
    if (!visitor) {
      return res.status(404).json({ message: 'Visitor request not found.' });
    }

    const assignedHostId = visitor.hostId?._id
      ? visitor.hostId._id.toString()
      : visitor.hostId.toString();

    if (req.user.role !== 'ADMIN' && assignedHostId !== req.user._id.toString()) {
      return res.status(403).json({
        message: 'Forbidden: you can only approve or reject your own visitor requests.',
      });
    }

    if (visitor.status !== 'PENDING') {
      return res.status(400).json({
        message: `Request cannot be updated because its current status is ${visitor.status}.`,
      });
    }

    if (visitor.validUntil && visitor.validUntil < new Date()) {
      visitor.status = 'EXPIRED';
      await visitor.save();
      return res.status(400).json({
        message: 'This visitor pass has expired and can no longer be approved.',
      });
    }

    if (status === 'APPROVED') {
      const qrToken = await generateUniqueQrToken();
      const qrDataUrl = await generateQrDataUrl(qrToken);
      visitor.qrToken = qrToken;
      visitor.qrDataUrl = qrDataUrl;
      visitor.rejectionReason = '';
    } else {
      visitor.qrToken = null;
      visitor.qrDataUrl = '';
      visitor.rejectionReason = typeof rejectionReason === 'string'
        ? rejectionReason.trim()
        : '';
    }

    visitor.status = status;
    await visitor.save();

    return res.status(200).json({
      message: status === 'APPROVED'
        ? 'Visitor request approved and QR pass generated.'
        : 'Visitor request rejected.',
      qrToken: visitor.qrToken,
      qrDataUrl: visitor.qrDataUrl,
      visitor,
    });
  } catch (err) {
    return next(err);
  }
}

module.exports = {
  getHosts,
  registerVisitor,
  getVisitorPass,
  getMyRequests,
  updateVisitorStatus,
};
