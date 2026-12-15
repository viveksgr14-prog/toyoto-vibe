import express from 'express';
import { User } from '../models/User.js';
import { USER_ROLES } from '../constants/domain.js';
import { authenticate, authorizeRoles } from '../middleware/auth.js';
import { isValidEmail } from '../utils/validation.js';
import { recordAuditLog } from '../services/auditService.js';

const router = express.Router();

router.use(authenticate, authorizeRoles(USER_ROLES.ADMIN));

router.get('/', async (_req, res, next) => {
  try {
    const users = await User.find().sort({ createdAt: -1 });
    return res.json({ users });
  } catch (err) {
    next(err);
  }
});

router.post('/', async (req, res, next) => {
  try {
    const { name, email, password, role, department } = req.body || {};

    if (!name || typeof name !== 'string' || name.trim().length < 2) {
      return res.status(400).json({ message: 'Name must be at least 2 characters.' });
    }
    if (!isValidEmail(email)) {
      return res.status(400).json({ message: 'Valid email is required.' });
    }
    if (!password || typeof password !== 'string' || password.length < 8) {
      return res.status(400).json({ message: 'Password must be at least 8 characters.' });
    }
    if (!Object.values(USER_ROLES).includes(role)) {
      return res.status(400).json({ message: 'Role must be ADMIN or PROCUREMENT_MANAGER.' });
    }

    const normalizedEmail = email.toLowerCase().trim();
    const existing = await User.findOne({ email: normalizedEmail });
    if (existing) {
      return res.status(409).json({ message: 'A user with this email already exists.' });
    }

    const passwordHash = await User.hashPassword(password);
    const created = await User.create({
      name: name.trim(),
      email: normalizedEmail,
      passwordHash,
      role,
      department: department?.trim() || (role === USER_ROLES.ADMIN ? 'Administration' : 'Procurement'),
    });

    await recordAuditLog({
      actor: req.user,
      action: 'USER_CREATED',
      targetType: 'User',
      targetId: created._id,
      summary: `Created user ${created.email} with role ${created.role}.`,
      ipAddress: req.ip,
    });

    return res.status(201).json({ user: created.toJSON() });
  } catch (err) {
    next(err);
  }
});

router.patch('/:id/role', async (req, res, next) => {
  try {
    const { role } = req.body || {};
    if (!Object.values(USER_ROLES).includes(role)) {
      return res.status(400).json({ message: 'Invalid user role.' });
    }

    const target = await User.findById(req.params.id);
    if (!target) {
      return res.status(404).json({ message: 'User not found.' });
    }

    if (String(target._id) === String(req.user._id) && role !== USER_ROLES.ADMIN) {
      const adminCount = await User.countDocuments({ role: USER_ROLES.ADMIN, isActive: true });
      if (adminCount <= 1) {
        return res.status(400).json({
          message: 'Cannot remove ADMIN role from the last active administrator.',
        });
      }
    }

    const previousRole = target.role;
    target.role = role;
    await target.save();

    await recordAuditLog({
      actor: req.user,
      action: 'USER_ROLE_UPDATED',
      targetType: 'User',
      targetId: target._id,
      summary: `Changed role of ${target.email} from ${previousRole} to ${role}.`,
      metadata: { previousRole, newRole: role },
      ipAddress: req.ip,
    });

    return res.json({ user: target.toJSON() });
  } catch (err) {
    next(err);
  }
});

router.patch('/:id/status', async (req, res, next) => {
  try {
    const { isActive } = req.body || {};
    if (typeof isActive !== 'boolean') {
      return res.status(400).json({ message: 'isActive boolean value is required.' });
    }

    const target = await User.findById(req.params.id);
    if (!target) {
      return res.status(404).json({ message: 'User not found.' });
    }

    if (String(target._id) === String(req.user._id) && !isActive) {
      return res.status(400).json({ message: 'You cannot deactivate your own active session.' });
    }

    target.isActive = isActive;
    await target.save();

    await recordAuditLog({
      actor: req.user,
      action: 'USER_STATUS_UPDATED',
      targetType: 'User',
      targetId: target._id,
      summary: `${isActive ? 'Activated' : 'Deactivated'} user account ${target.email}.`,
      ipAddress: req.ip,
    });

    return res.json({ user: target.toJSON() });
  } catch (err) {
    next(err);
  }
});

export default router;
