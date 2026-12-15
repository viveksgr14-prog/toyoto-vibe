import dotenv from 'dotenv';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import mongoose from 'mongoose';
import { connectDatabase } from './config/db.js';
import { createApp } from './app.js';
import { User } from './models/User.js';
import { seedDatabase } from './scripts/seed.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
dotenv.config({ path: path.resolve(__dirname, '../.env') });

const PORT = Number(process.env.PORT || 5050);

let embeddedMongo = null;

async function connectWithFallback() {
  const configuredUri = process.env.MONGODB_URI || 'mongodb://127.0.0.1:27017/sentinelrisk';

  try {
    await connectDatabase(configuredUri);
    console.log(`Connected to MongoDB (${configuredUri})`);
  } catch (err) {
    const isLocalUri =
      configuredUri.includes('127.0.0.1') || configuredUri.includes('localhost');
    if (!isLocalUri || process.env.DISABLE_EMBEDDED_MONGO === 'true') {
      throw err;
    }

    console.warn(
      `Local MongoDB not reachable (${err.message}). Starting persistent embedded MongoDB...`
    );
    const { MongoMemoryServer } = await import('mongodb-memory-server');
    const dbPath = path.resolve(__dirname, '../data/db');
    fs.mkdirSync(dbPath, { recursive: true });

    embeddedMongo = await MongoMemoryServer.create({
      binary: { arch: 'x64' },
      instance: {
        dbPath,
        storageEngine: 'wiredTiger',
      },
    });
    const uri = embeddedMongo.getUri('sentinelrisk');
    await connectDatabase(uri);
    console.log(`Connected to persistent embedded MongoDB (data dir: ${dbPath})`);
  }
}

async function start() {
  try {
    await connectWithFallback();

    const userCount = await User.countDocuments();
    if (userCount === 0) {
      await seedDatabase({ reset: false });
      console.log('Seeded initial SentinelRisk users and sample suppliers.');
    }

    const app = createApp();
    const server = app.listen(PORT, () => {
      console.log(`SentinelRisk API listening on http://localhost:${PORT}`);
    });

    const shutdown = async () => {
      server.close();
      await mongoose.disconnect();
      if (embeddedMongo) {
        await embeddedMongo.stop();
      }
      process.exit(0);
    };

    process.on('SIGINT', shutdown);
    process.on('SIGTERM', shutdown);
  } catch (err) {
    console.error('Failed to start SentinelRisk server:', err.message);
    process.exit(1);
  }
}

start();
