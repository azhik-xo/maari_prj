const path = require('path');
require('dotenv').config({ path: path.resolve(__dirname, '../.env') });

const User = require('../models/User');
const { connectDB, disconnectDB, getDbMode } = require('../config/db');

const INITIAL_USERS = [
  {
    name: 'Dr. Priya Nair',
    email: process.env.SEED_ADMIN_EMAIL || 'admin@campus.edu',
    password: process.env.SEED_ADMIN_PASSWORD || 'Admin@123',
    role: 'ADMIN',
    department: 'Administration',
    phone: '9876543210',
  },
  {
    name: 'Prof. Arjun Mehta',
    email: process.env.SEED_STAFF_EMAIL || 'staff@campus.edu',
    password: process.env.SEED_STAFF_PASSWORD || 'Staff@123',
    role: 'STAFF',
    department: 'Computer Science',
    phone: '9876543211',
  },
  {
    name: 'Ramesh Verma',
    email: process.env.SEED_SECURITY_EMAIL || 'security@campus.edu',
    password: process.env.SEED_SECURITY_PASSWORD || 'Security@123',
    role: 'SECURITY',
    department: 'Main Gate',
    phone: '9876543212',
  },
];

async function seedUsers({ onlyIfEmpty = false } = {}) {
  if (onlyIfEmpty) {
    const existingCount = await User.countDocuments();
    if (existingCount > 0) {
      return { seeded: [], skipped: true };
    }
  }

  const seeded = [];
  for (const userData of INITIAL_USERS) {
    const existing = await User.findOne({ email: userData.email.toLowerCase() });
    if (!existing) {
      await User.create(userData);
      seeded.push({ email: userData.email, role: userData.role });
    }
  }

  return { seeded, skipped: false };
}

if (require.main === module) {
  (async () => {
    try {
      await connectDB();
      if (getDbMode() === 'memory') {
        console.warn(
          'Warning: Running seed against an ephemeral in-memory database; changes will not persist after this process exits.'
        );
      }
      const result = await seedUsers({ onlyIfEmpty: false });
      console.log('Seed complete:', result.seeded.length ? result.seeded : 'All seed users already exist.');
      await disconnectDB();
      process.exit(0);
    } catch (err) {
      console.error('Seed failed:', err);
      await disconnectDB().catch(() => {});
      process.exit(1);
    }
  })();
}

module.exports = {
  INITIAL_USERS,
  seedUsers,
};
