const mongoose = require('mongoose');
const Visitor = require('../models/Visitor');
const User = require('../models/User');
const Blacklist = require('../models/Blacklist');
const { VALID_STATUSES } = require('../utils/visitorHelpers');

const VALID_ROLES = ['ADMIN', 'STAFF', 'SECURITY'];

function escapeRegex(value) {
  return String(value).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function toLocalDateKey(date) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function formatCsvCell(value) {
  let str = value === null || value === undefined ? '' : String(value);
  if (/^[=+\-@\t\r]/.test(str)) {
    str = `'${str}`;
  }
  return `"${str.replace(/"/g, '""')}"`;
}

function buildLogsFilter(query) {
  const filter = {};
  const { search, status, department, dateFrom, dateTo } = query || {};

  if (typeof search === 'string' && search.trim()) {
    const pattern = new RegExp(escapeRegex(search.trim()), 'i');
    filter.$or = [
      { name: pattern },
      { phone: pattern },
      { passId: pattern },
      { qrToken: pattern },
      { purpose: pattern },
    ];
  }

  if (typeof status === 'string' && status.trim() && status.toUpperCase() !== 'ALL') {
    const normalizedStatus = status.trim().toUpperCase();
    if (!VALID_STATUSES.includes(normalizedStatus)) {
      const err = new Error('Invalid status filter.');
      err.statusCode = 400;
      throw err;
    }
    filter.status = normalizedStatus;
  }

  if (typeof department === 'string' && department.trim() && department.toUpperCase() !== 'ALL') {
    filter.department = new RegExp(`^${escapeRegex(department.trim())}$`, 'i');
  }

  if (dateFrom || dateTo) {
    filter.createdAt = {};
    if (dateFrom) {
      const from = new Date(`${String(dateFrom).trim()}T00:00:00.000`);
      if (Number.isNaN(from.getTime())) {
        const err = new Error('Invalid dateFrom parameter.');
        err.statusCode = 400;
        throw err;
      }
      filter.createdAt.$gte = from;
    }
    if (dateTo) {
      const to = new Date(`${String(dateTo).trim()}T23:59:59.999`);
      if (Number.isNaN(to.getTime())) {
        const err = new Error('Invalid dateTo parameter.');
        err.statusCode = 400;
        throw err;
      }
      filter.createdAt.$lte = to;
    }
  }

  return filter;
}

async function getAnalytics(_req, res, next) {
  try {
    const now = new Date();
    const startOfToday = new Date(now);
    startOfToday.setHours(0, 0, 0, 0);

    const sevenDaysStart = new Date(startOfToday);
    sevenDaysStart.setDate(sevenDaysStart.getDate() - 6);

    const [
      todayTotal,
      currentlyCheckedIn,
      overstayCount,
      pendingCount,
      totalVisitors,
      blacklistCount,
      recentVisitors,
      departmentAgg,
      visitorTypeAgg,
      allTimestamps,
    ] = await Promise.all([
      Visitor.countDocuments({
        $or: [
          { createdAt: { $gte: startOfToday } },
          { checkInTime: { $gte: startOfToday } },
        ],
      }),
      Visitor.countDocuments({ status: 'CHECKED_IN' }),
      Visitor.countDocuments({ status: 'CHECKED_IN', validUntil: { $lt: now } }),
      Visitor.countDocuments({ status: 'PENDING' }),
      Visitor.countDocuments(),
      Blacklist.countDocuments(),
      Visitor.find({ createdAt: { $gte: sevenDaysStart } })
        .select('createdAt status')
        .lean(),
      Visitor.aggregate([
        {
          $group: {
            _id: {
              $cond: [
                { $gt: [{ $strLenCP: { $ifNull: ['$department', ''] } }, 0] },
                '$department',
                'General',
              ],
            },
            count: { $sum: 1 },
          },
        },
        { $sort: { count: -1, _id: 1 } },
      ]),
      Visitor.aggregate([
        { $group: { _id: { $ifNull: ['$visitorType', 'GUEST'] }, count: { $sum: 1 } } },
        { $sort: { count: -1, _id: 1 } },
      ]),
      Visitor.find({}).select('checkInTime createdAt').lean(),
    ]);

    const dayBuckets = new Map();
    const shortDateFormatter = new Intl.DateTimeFormat('en-US', {
      month: 'short',
      day: 'numeric',
    });

    for (let i = 0; i < 7; i += 1) {
      const d = new Date(sevenDaysStart);
      d.setDate(sevenDaysStart.getDate() + i);
      const key = toLocalDateKey(d);
      dayBuckets.set(key, {
        date: key,
        label: shortDateFormatter.format(d),
        count: 0,
      });
    }

    for (const v of recentVisitors) {
      if (!v.createdAt) continue;
      const key = toLocalDateKey(new Date(v.createdAt));
      const slot = dayBuckets.get(key);
      if (slot) slot.count += 1;
    }

    const hourCounts = Array.from({ length: 24 }, (_, hour) => ({
      hour,
      label: `${String(hour).padStart(2, '0')}:00`,
      count: 0,
    }));

    for (const entry of allTimestamps) {
      const ts = entry.checkInTime || entry.createdAt;
      if (!ts) continue;
      const h = new Date(ts).getHours();
      if (hourCounts[h]) hourCounts[h].count += 1;
    }

    const peakHour = hourCounts.reduce(
      (best, curr) => (curr.count > best.count ? curr : best),
      hourCounts[0]
    );

    return res.status(200).json({
      summary: {
        todayTotal,
        currentlyCheckedIn,
        overstayCount,
        pendingCount,
        totalVisitors,
        blacklistCount,
        peakHourLabel: peakHour && peakHour.count > 0 ? peakHour.label : '—',
      },
      dailyTrends: Array.from(dayBuckets.values()),
      departmentBreakdown: departmentAgg.map((d) => ({
        department: d._id,
        count: d.count,
      })),
      visitorTypeBreakdown: visitorTypeAgg.map((t) => ({
        visitorType: t._id,
        count: t.count,
      })),
      peakHours: hourCounts.filter((h) => h.hour >= 7 && h.hour <= 20),
      allHours: hourCounts,
    });
  } catch (err) {
    return next(err);
  }
}

async function getLogs(req, res, next) {
  try {
    const filter = buildLogsFilter(req.query);
    const isCsv = String(req.query.format || '').toLowerCase() === 'csv';

    if (isCsv) {
      const logs = await Visitor.find(filter)
        .populate('hostId', 'name department role')
        .sort({ createdAt: -1 })
        .lean();

      const header = [
        'Pass ID',
        'Visitor Name',
        'Phone',
        'Email',
        'Visitor Type',
        'ID Proof Type',
        'ID Proof Number',
        'Host Name',
        'Department',
        'Purpose',
        'Status',
        'Check-In Time',
        'Check-Out Time',
        'Valid Until',
        'Created At',
      ].map(formatCsvCell).join(',');

      const rows = logs.map((row) =>
        [
          row.passId,
          row.name,
          row.phone,
          row.email || '',
          row.visitorType || 'GUEST',
          row.idProofType,
          row.idProofNumber,
          row.hostId?.name || '',
          row.department || row.hostId?.department || '',
          row.purpose,
          row.status,
          row.checkInTime ? new Date(row.checkInTime).toISOString() : '',
          row.checkOutTime ? new Date(row.checkOutTime).toISOString() : '',
          row.validUntil ? new Date(row.validUntil).toISOString() : '',
          row.createdAt ? new Date(row.createdAt).toISOString() : '',
        ]
          .map(formatCsvCell)
          .join(',')
      );

      const csvContent = `\uFEFF${[header, ...rows].join('\r\n')}`;
      res.setHeader('Content-Type', 'text/csv; charset=utf-8');
      res.setHeader('Content-Disposition', 'attachment; filename="campus-visitor-logs.csv"');
      return res.status(200).send(csvContent);
    }

    const page = Math.max(1, Number.parseInt(req.query.page, 10) || 1);
    const limit = Math.min(100, Math.max(1, Number.parseInt(req.query.limit, 10) || 15));
    const skip = (page - 1) * limit;

    const [logs, total, visitorDepts, userDepts] = await Promise.all([
      Visitor.find(filter)
        .populate('hostId', 'name department role')
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(limit)
        .lean(),
      Visitor.countDocuments(filter),
      Visitor.distinct('department'),
      User.distinct('department'),
    ]);

    const departments = Array.from(
      new Set([...visitorDepts, ...userDepts].map((d) => String(d || '').trim()).filter(Boolean))
    ).sort((a, b) => a.localeCompare(b));

    return res.status(200).json({
      logs,
      departments,
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.max(1, Math.ceil(total / limit)),
      },
    });
  } catch (err) {
    return next(err);
  }
}

async function getUsers(_req, res, next) {
  try {
    const users = await User.find({})
      .select('name email role department phone createdAt')
      .sort({ role: 1, name: 1 })
      .lean();

    return res.status(200).json({ users });
  } catch (err) {
    return next(err);
  }
}

async function createUser(req, res, next) {
  try {
    const {
      name,
      email,
      password,
      role = 'STAFF',
      department = '',
      phone = '',
    } = req.body || {};

    if (
      typeof name !== 'string' ||
      !name.trim() ||
      typeof email !== 'string' ||
      !email.trim() ||
      typeof password !== 'string' ||
      password.length < 6
    ) {
      return res.status(400).json({
        message: 'Name, valid email, and password (at least 6 characters) are required.',
      });
    }

    const normalizedRole = String(role || '').toUpperCase();
    if (!VALID_ROLES.includes(normalizedRole)) {
      return res.status(400).json({ message: 'Role must be ADMIN, STAFF, or SECURITY.' });
    }

    const normalizedEmail = email.trim().toLowerCase();
    const existing = await User.findOne({ email: normalizedEmail }).select('_id');
    if (existing) {
      return res.status(409).json({ message: 'An account with this email already exists.' });
    }

    const user = await User.create({
      name: name.trim(),
      email: normalizedEmail,
      password,
      role: normalizedRole,
      department: typeof department === 'string' ? department.trim() : '',
      phone: typeof phone === 'string' ? phone.trim() : '',
    });

    return res.status(201).json({
      message: `${normalizedRole} account created for ${user.name}.`,
      user: {
        _id: user._id,
        name: user.name,
        email: user.email,
        role: user.role,
        department: user.department,
        phone: user.phone,
        createdAt: user.createdAt,
      },
    });
  } catch (err) {
    return next(err);
  }
}

async function deleteUser(req, res, next) {
  try {
    const { id } = req.params;
    if (!mongoose.isValidObjectId(id)) {
      return res.status(400).json({ message: 'Invalid user ID.' });
    }

    if (id === req.user._id.toString()) {
      return res.status(400).json({
        message: 'You cannot delete your own active admin account.',
      });
    }

    const deleted = await User.findByIdAndDelete(id);
    if (!deleted) {
      return res.status(404).json({ message: 'User account not found.' });
    }

    return res.status(200).json({
      message: `Removed account for ${deleted.name}.`,
    });
  } catch (err) {
    return next(err);
  }
}

async function getBlacklist(_req, res, next) {
  try {
    const entries = await Blacklist.find({})
      .populate('addedBy', 'name email')
      .sort({ createdAt: -1 })
      .lean();

    return res.status(200).json({ entries });
  } catch (err) {
    return next(err);
  }
}

async function addToBlacklist(req, res, next) {
  try {
    const { phone = '', idProofNumber = '', reason = '' } = req.body || {};

    const cleanPhone = typeof phone === 'string' ? phone.trim() : '';
    const cleanId = typeof idProofNumber === 'string' ? idProofNumber.trim() : '';
    const cleanReason = typeof reason === 'string' ? reason.trim() : '';

    if (!cleanPhone && !cleanId) {
      return res.status(400).json({
        message: 'Provide at least a phone number or ID proof number to blacklist.',
      });
    }

    if (!cleanReason) {
      return res.status(400).json({ message: 'A blacklist reason is required.' });
    }

    const duplicateClauses = [];
    if (cleanPhone) duplicateClauses.push({ phone: cleanPhone });
    if (cleanId) duplicateClauses.push({ idProofNumber: cleanId });

    const existing = await Blacklist.findOne({ $or: duplicateClauses }).lean();
    if (existing) {
      return res.status(409).json({
        message: 'This phone number or ID proof number is already blacklisted.',
      });
    }

    const entry = await Blacklist.create({
      phone: cleanPhone || null,
      idProofNumber: cleanId || null,
      reason: cleanReason,
      addedBy: req.user._id,
    });

    await entry.populate('addedBy', 'name email');

    return res.status(201).json({
      message: 'Visitor restriction added to blacklist.',
      entry,
    });
  } catch (err) {
    return next(err);
  }
}

async function removeFromBlacklist(req, res, next) {
  try {
    const { id } = req.params;
    if (!mongoose.isValidObjectId(id)) {
      return res.status(400).json({ message: 'Invalid blacklist entry ID.' });
    }

    const deleted = await Blacklist.findByIdAndDelete(id);
    if (!deleted) {
      return res.status(404).json({ message: 'Blacklist entry not found.' });
    }

    return res.status(200).json({
      message: 'Visitor restriction removed from blacklist.',
    });
  } catch (err) {
    return next(err);
  }
}

module.exports = {
  getAnalytics,
  getLogs,
  getUsers,
  createUser,
  deleteUser,
  getBlacklist,
  addToBlacklist,
  removeFromBlacklist,
};
