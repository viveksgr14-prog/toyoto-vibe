import express from 'express';
import { User } from '../models/User.js';
import { authenticate, signToken } from '../middleware/auth.js';
import { recordAuditLog } from '../services/auditService.js';

const router = express.Router();

router.post('/login', async (req, res, next) => {
  try {
    const { email, password } = req.body || {};

    if (!email || !password) {
      return res.status(400).json({ message: 'Email and password are required.' });
    }

    const user = await User.findOne({ email: String(email).toLowerCase().trim() }).select(
      '+passwordHash'
    );

    if (!user || !user.isActive) {
      return res.status(401).json({ message: 'Invalid email or password.' });
    }

    const isMatch = await user.comparePassword(String(password));
    if (!isMatch) {
      return res.status(401).json({ message: 'Invalid email or password.' });
    }

    user.lastLoginAt = new Date();
    await user.save();

    const token = signToken(user);

    await recordAuditLog({
      actor: user,
      action: 'USER_LOGIN',
      targetType: 'User',
      targetId: user._id,
      summary: `${user.email} (${user.role}) signed in.`,
      ipAddress: req.ip,
    });

    return res.json({
      token,
      user: user.toJSON(),
    });
  } catch (err) {
    next(err);
  }
});

router.get('/me', authenticate, async (req, res) => {
  return res.json({ user: req.user.toJSON() });
});

router.post('/logout', authenticate, async (req, res) => {
  await recordAuditLog({
    actor: req.user,
    action: 'USER_LOGOUT',
    targetType: 'User',
    targetId: req.user._id,
    summary: `${req.user.email} signed out.`,
    ipAddress: req.ip,
  });
  return res.json({ message: 'Signed out successfully.' });
});

export default router;
