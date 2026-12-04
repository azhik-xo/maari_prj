const dns = require('node:dns');
const mongoose = require('mongoose');

let memoryServer = null;
let dbMode = 'disconnected';

function getDbMode() {
  return dbMode;
}

async function connectMemoryServer() {
  const { MongoMemoryServer } = require('mongodb-memory-server');
  memoryServer = await MongoMemoryServer.create();
  const uri = memoryServer.getUri();
  await mongoose.connect(uri);
  dbMode = 'memory';
  return mongoose.connection;
}

async function connectDB() {
  const useMemoryOnly = process.env.USE_MEMORY_DB === 'true';
  const allowMemoryFallback =
    process.env.NODE_ENV !== 'production' &&
    process.env.ALLOW_MEMORY_DB_FALLBACK !== 'false';
  const mongoUri = process.env.MONGO_URI;

  if (useMemoryOnly) {
    const conn = await connectMemoryServer();
    console.log('Connected to in-memory MongoDB (USE_MEMORY_DB=true)');
    return conn;
  }

  if (!mongoUri) {
    if (!allowMemoryFallback) {
      throw new Error('MONGO_URI is not configured.');
    }
    console.warn('MONGO_URI is unset; starting ephemeral in-memory MongoDB for development.');
    return connectMemoryServer();
  }

  try {
    const isSrv = mongoUri.startsWith('mongodb+srv://');
    if (isSrv) {
      const dnsServers = dns.getServers();
      if (dnsServers.length === 0 || dnsServers.every((s) => s === '127.0.0.1' || s === '::1')) {
        dns.setServers(['8.8.8.8', '1.1.1.1']);
      }
    }
    await mongoose.connect(mongoUri, {
      serverSelectionTimeoutMS: allowMemoryFallback ? (isSrv ? 8000 : 3000) : 10000,
    });
    dbMode = 'uri';
    console.log(`MongoDB connected: ${mongoose.connection.host}`);
    return mongoose.connection;
  } catch (err) {
    if (!allowMemoryFallback) {
      throw err;
    }
    console.warn(
      `Could not reach MongoDB at MONGO_URI (${err.message}). Falling back to ephemeral in-memory MongoDB for local development.`
    );
    return connectMemoryServer();
  }
}

async function disconnectDB() {
  await mongoose.disconnect();
  if (memoryServer) {
    await memoryServer.stop();
    memoryServer = null;
  }
  dbMode = 'disconnected';
}

module.exports = {
  connectDB,
  disconnectDB,
  getDbMode,
};
