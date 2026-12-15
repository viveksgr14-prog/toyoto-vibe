import { AuditLog } from '../models/AuditLog.js';

export async function recordAuditLog({
  actor = null,
  action,
  targetType,
  targetId = '',
  summary,
  metadata = {},
  ipAddress = '',
}) {
  try {
    await AuditLog.create({
      actor: actor?._id || actor?.id || null,
      actorEmail: actor?.email || '',
      actorRole: actor?.role || '',
      action,
      targetType,
      targetId: targetId ? String(targetId) : '',
      summary,
      metadata,
      ipAddress,
    });
  } catch (err) {
    console.error('AuditLog write failed:', err.message);
  }
}
