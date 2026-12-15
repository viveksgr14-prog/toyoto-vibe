import express from 'express';
import { APPROVAL_STATUSES, RISK_LEVELS, USER_ROLES } from '../constants/domain.js';
import { authenticate, authorizeRoles } from '../middleware/auth.js';
import { Supplier } from '../models/Supplier.js';
import { ApprovalHistory } from '../models/ApprovalHistory.js';
import { RiskAssessment } from '../models/RiskAssessment.js';
import { AuditLog } from '../models/AuditLog.js';

const router = express.Router();

router.use(authenticate);

router.get('/summary', async (_req, res, next) => {
  try {
    const [
      totalSuppliers,
      approvedSuppliers,
      pendingStatusCount,
      underReviewCount,
      docsRequiredCount,
      rejectedSuppliers,
      highRiskSuppliers,
      mediumRiskSuppliers,
      lowRiskSuppliers,
      recentRegistrations,
      recentApprovalActivities,
      highRiskAlerts,
      suppliersRequiringDocuments,
    ] = await Promise.all([
      Supplier.countDocuments(),
      Supplier.countDocuments({ approvalStatus: APPROVAL_STATUSES.APPROVED }),
      Supplier.countDocuments({ approvalStatus: APPROVAL_STATUSES.PENDING }),
      Supplier.countDocuments({ approvalStatus: APPROVAL_STATUSES.UNDER_REVIEW }),
      Supplier.countDocuments({ approvalStatus: APPROVAL_STATUSES.DOCUMENTS_REQUIRED }),
      Supplier.countDocuments({ approvalStatus: APPROVAL_STATUSES.REJECTED }),
      Supplier.countDocuments({ currentRiskLevel: RISK_LEVELS.HIGH }),
      Supplier.countDocuments({ currentRiskLevel: RISK_LEVELS.MEDIUM }),
      Supplier.countDocuments({ currentRiskLevel: RISK_LEVELS.LOW }),
      Supplier.find()
        .sort({ createdAt: -1 })
        .limit(5)
        .populate('createdBy', 'name email')
        .lean(),
      ApprovalHistory.find()
        .sort({ timestamp: -1 })
        .limit(8)
        .populate('supplier', 'name registrationNumber currentRiskLevel approvalStatus')
        .populate('performedBy', 'name email role')
        .lean(),
      Supplier.find({
        $or: [{ currentRiskLevel: RISK_LEVELS.HIGH }, { highRiskFlag: true }],
      })
        .sort({ currentRiskScore: -1, updatedAt: -1 })
        .limit(6)
        .lean(),
      Supplier.find({
        $or: [
          { approvalStatus: APPROVAL_STATUSES.DOCUMENTS_REQUIRED },
          { mandatoryDocsCompleted: false },
        ],
      })
        .sort({ updatedAt: -1 })
        .limit(6)
        .lean(),
    ]);

    const pendingSuppliers = pendingStatusCount + underReviewCount + docsRequiredCount;

    const alertSupplierIds = highRiskAlerts.map((s) => s._id);
    const latestAlertsBySupplier = await RiskAssessment.aggregate([
      { $match: { supplier: { $in: alertSupplierIds } } },
      { $sort: { assessedAt: -1 } },
      {
        $group: {
          _id: '$supplier',
          latestReason: { $first: { $arrayElemAt: ['$reasons', 0] } },
          score: { $first: '$score' },
          classification: { $first: '$classification' },
          assessedAt: { $first: '$assessedAt' },
        },
      },
    ]);

    const reasonMap = new Map(latestAlertsBySupplier.map((a) => [String(a._id), a]));
    const enrichedAlerts = highRiskAlerts.map((s) => ({
      ...s,
      topReason:
        reasonMap.get(String(s._id))?.latestReason ||
        s.highRiskFlagReasons?.[0] ||
        'High risk score threshold exceeded.',
    }));

    return res.json({
      stats: {
        totalSuppliers,
        approvedSuppliers,
        pendingSuppliers,
        highRiskSuppliers,
        mediumRiskSuppliers,
        lowRiskSuppliers,
        rejectedSuppliers,
        breakdown: {
          pending: pendingStatusCount,
          underReview: underReviewCount,
          documentsRequired: docsRequiredCount,
          approved: approvedSuppliers,
          rejected: rejectedSuppliers,
        },
      },
      riskDistribution: [
        { level: 'LOW', label: 'Low Risk (0-29)', count: lowRiskSuppliers },
        { level: 'MEDIUM', label: 'Medium Risk (30-59)', count: mediumRiskSuppliers },
        { level: 'HIGH', label: 'High Risk (60-100)', count: highRiskSuppliers },
      ],
      recentRegistrations,
      recentApprovalActivities,
      recentRiskAlerts: enrichedAlerts,
      suppliersRequiringDocuments,
    });
  } catch (err) {
    next(err);
  }
});

router.get('/audit-logs', authorizeRoles(USER_ROLES.ADMIN), async (req, res, next) => {
  try {
    const limit = Math.min(100, Math.max(1, Number(req.query.limit) || 40));
    const logs = await AuditLog.find().sort({ createdAt: -1 }).limit(limit).lean();
    return res.json({ logs });
  } catch (err) {
    next(err);
  }
});

export default router;
