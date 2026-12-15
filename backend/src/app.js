import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import morgan from 'morgan';
import rateLimit from 'express-rate-limit';
import multer from 'multer';
import authRoutes from './routes/authRoutes.js';
import userRoutes from './routes/userRoutes.js';
import supplierRoutes from './routes/supplierRoutes.js';
import dashboardRoutes from './routes/dashboardRoutes.js';

export function createApp() {
  const app = express();

  app.use(helmet());
  app.use(
    cors({
      origin: process.env.CLIENT_ORIGIN || 'http://localhost:5173',
      credentials: true,
    })
  );
  app.use(express.json({ limit: '2mb' }));
  app.use(express.urlencoded({ extended: true }));

  if (process.env.NODE_ENV !== 'test') {
    app.use(morgan('dev'));
  }

  const authLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    max: 100,
    standardHeaders: true,
    legacyHeaders: false,
    message: { message: 'Too many authentication attempts. Please try again shortly.' },
  });

  app.get('/api/health', (_req, res) => {
    res.json({ status: 'ok', service: 'SentinelRisk API', timestamp: new Date().toISOString() });
  });

  app.use('/api/auth', authLimiter, authRoutes);
  app.use('/api/users', userRoutes);
  app.use('/api/suppliers', supplierRoutes);
  app.use('/api/dashboard', dashboardRoutes);

  app.use((req, res) => {
    res.status(404).json({ message: `Route not found: ${req.method} ${req.originalUrl}` });
  });

  app.use((err, _req, res, _next) => {
    if (err instanceof multer.MulterError) {
      if (err.code === 'LIMIT_FILE_SIZE') {
        return res.status(400).json({
          message: `File exceeds maximum allowed size (${process.env.MAX_FILE_SIZE_MB || 5} MB).`,
        });
      }
      return res.status(400).json({ message: err.message });
    }

    if (err?.name === 'CastError') {
      return res.status(400).json({ message: 'Invalid resource identifier format.' });
    }

    if (err?.name === 'ValidationError') {
      const firstMsg = Object.values(err.errors || {})[0]?.message || 'Validation failed.';
      return res.status(400).json({ message: firstMsg });
    }

    const status = err.statusCode || 500;
    const message = status >= 500 ? 'Internal server error.' : err.message;
    if (status >= 500 && process.env.NODE_ENV !== 'test') {
      console.error(err);
    }
    return res.status(status).json({ message });
  });

  return app;
}
