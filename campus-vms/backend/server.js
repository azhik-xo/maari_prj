require('dotenv').config();

const express = require('express');
const cors = require('cors');
const { connectDB, disconnectDB, getDbMode } = require('./config/db');
const { getJwtSecret } = require('./middleware/authMiddleware');
const authRoutes = require('./routes/authRoutes');
const visitorRoutes = require('./routes/visitorRoutes');
const securityRoutes = require('./routes/securityRoutes');
const adminRoutes = require('./routes/adminRoutes');
const { seedUsers } = require('./utils/seedUsers');

function createApp() {
  // Validate required JWT configuration early.
  getJwtSecret();

  const app = express();
  const allowedOrigins = process.env.CLIENT_URL
    ? process.env.CLIENT_URL.split(',').map((origin) => origin.trim()).filter(Boolean)
    : true;

  app.use(
    cors({
      origin: allowedOrigins,
      credentials: true,
    })
  );
  app.use(express.json({ limit: '2mb' }));

  app.get('/api/health', (_req, res) => {
    res.status(200).json({
      status: 'ok',
      database: getDbMode(),
    });
  });

  app.use('/api/auth', authRoutes);
  app.use('/api/visitors', visitorRoutes);
  app.use('/api/gate', securityRoutes);
  app.use('/api/admin', adminRoutes);

  app.use((_req, res) => {
    res.status(404).json({ message: 'Route not found.' });
  });

  app.use((err, _req, res, _next) => {
    const statusCode = err.statusCode || 500;
    const message = statusCode >= 500 && process.env.NODE_ENV === 'production'
      ? 'Internal server error.'
      : err.message || 'Internal server error.';
    res.status(statusCode).json({ message });
  });

  return app;
}

async function startServer() {
  await connectDB();
  const seedResult = await seedUsers({ onlyIfEmpty: true });
  if (seedResult.seeded.length > 0) {
    console.log(
      'Seeded initial users:',
      seedResult.seeded.map((u) => `${u.role}:${u.email}`).join(', ')
    );
  }

  const app = createApp();
  const port = Number(process.env.PORT) || 5000;
  const server = app.listen(port, () => {
    console.log(`Campus VMS API listening on http://localhost:${port}`);
  });

  const shutdown = async () => {
    server.close(async () => {
      await disconnectDB();
      process.exit(0);
    });
  };

  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);

  return { app, server };
}

if (require.main === module) {
  startServer().catch((err) => {
    console.error('Failed to start backend server:', err);
    process.exit(1);
  });
}

module.exports = {
  createApp,
  startServer,
};
