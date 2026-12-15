import express from 'express';
import fs from 'fs';
import path from 'path';
import {
  APPROVAL_STATUSES,
  DOCUMENT_SUBMISSION_STATUSES,
  DOCUMENT_TYPE_METADATA,
  DOCUMENT_TYPES,
  DOCUMENT_VERIFICATION_STATUSES,
  RISK_LEVELS,
  SUPPLIER_CATEGORIES,
  USER_ROLES,
} from '../constants/domain.js';
import { authenticate, authorizeRoles } from '../middleware/auth.js';
import { uploadDocumentMiddleware } from '../middleware/upload.js';
import { Supplier } from '../models/Supplier.js';
import { SupplierDocument } from '../models/SupplierDocument.js';
import { SupplierAssessment } from '../models/SupplierAssessment.js';
import { RiskAssessment } from '../models/RiskAssessment.js';
import { ApprovalHistory } from '../models/ApprovalHistory.js';
import { recalculateSupplierRisk, refreshExpiredDocuments } from '../services/riskEngine.js';
import { recordAuditLog } from '../services/auditService.js';
import { validateAssessmentPayload, validateSupplierPayload } from '../utils/validation.js';

const router = express.Router();

router.use(authenticate);

function escapeRegex(value) {
  return String(value).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function deriveDeliveryStatus(onTimePct, rating, totalDeliveries) {
  if (totalDeliveries === 0) return 'NOT_ASSESSED';
  if (onTimePct >= 95 && rating >= 4) return 'EXCELLENT';
  if (onTimePct >= 88 && rating >= 3) return 'GOOD';
  if (onTimePct >= 75 && rating >= 3) return 'FAIR';
  if (onTimePct >= 60) return 'POOR';
  return 'CRITICAL';
}

function deriveQualityStatus(rating, repeatedComplaints, totalComplaints) {
  if (rating === 5 && repeatedComplaints === 0 && totalComplaints <= 1) return 'EXCELLENT';
  if (rating >= 4 && repeatedComplaints === 0) return 'GOOD';
  if (rating >= 3 && repeatedComplaints <= 1) return 'FAIR';
  if (rating >= 2 || repeatedComplaints <= 2) return 'POOR';
  return 'CRITICAL';
}

router.get('/meta', (_req, res) => {
  return res.json({
    categories: SUPPLIER_CATEGORIES,
    documentTypes: DOCUMENT_TYPE_METADATA,
    approvalStatuses: Object.values(APPROVAL_STATUSES),
    riskLevels: Object.values(RISK_LEVELS),
    documentVerificationStatuses: Object.values(DOCUMENT_VERIFICATION_STATUSES),
  });
});

router.get('/', async (req, res, next) => {
  try {
    const {
      q = '',
      category = '',
      riskLevel = '',
      approvalStatus = '',
      docStatus = '',
      page = 1,
      limit = 20,
      sortBy = 'createdAt',
      sortOrder = 'desc',
    } = req.query;

    const filter = {};

    if (q && String(q).trim()) {
      const regex = new RegExp(escapeRegex(String(q).trim()), 'i');
      filter.$or = [
        { name: regex },
        { registrationNumber: regex },
        { category: regex },
        { location: regex },
      ];
    }

    if (category && category !== 'ALL') {
      filter.category = String(category);
    }

    if (riskLevel && riskLevel !== 'ALL' && Object.values(RISK_LEVELS).includes(riskLevel)) {
      filter.currentRiskLevel = riskLevel;
    }

    if (
      approvalStatus &&
      approvalStatus !== 'ALL' &&
      Object.values(APPROVAL_STATUSES).includes(approvalStatus)
    ) {
      filter.approvalStatus = approvalStatus;
    }

    if (docStatus && docStatus !== 'ALL') {
      if (docStatus === 'ALL_VERIFIED') {
        filter.mandatoryDocsCompleted = true;
      } else if (docStatus === 'INCOMPLETE') {
        filter.mandatoryDocsCompleted = false;
      } else if (Object.values(DOCUMENT_VERIFICATION_STATUSES).includes(docStatus)) {
        const matchingSupplierIds = await SupplierDocument.distinct('supplier', {
          verificationStatus: docStatus,
        });
        filter._id = { $in: matchingSupplierIds };
      }
    }

    const allowedSortFields = new Set(['createdAt', 'name', 'currentRiskScore', 'approvalStatus']);
    const safeSortBy = allowedSortFields.has(sortBy) ? sortBy : 'createdAt';
    const safeSortOrder = sortOrder === 'asc' ? 1 : -1;

    const pageNum = Math.max(1, Number(page) || 1);
    const limitNum = Math.min(100, Math.max(1, Number(limit) || 20));
    const skip = (pageNum - 1) * limitNum;

    const [suppliers, total] = await Promise.all([
      Supplier.find(filter)
        .sort({ [safeSortBy]: safeSortOrder })
        .skip(skip)
        .limit(limitNum)
        .populate('createdBy', 'name email role')
        .populate('lastReviewedBy', 'name email role')
        .lean(),
      Supplier.countDocuments(filter),
    ]);

    const supplierIds = suppliers.map((s) => s._id);
    const docs = await SupplierDocument.find({ supplier: { $in: supplierIds } }).lean();
    const docsBySupplier = new Map();
    for (const d of docs) {
      const key = String(d.supplier);
      if (!docsBySupplier.has(key)) docsBySupplier.set(key, []);
      docsBySupplier.get(key).push(d);
    }

    const enriched = suppliers.map((s) => {
      const sDocs = docsBySupplier.get(String(s._id)) || [];
      const docSummary = {
        total: DOCUMENT_TYPE_METADATA.length,
        verified: sDocs.filter((d) => d.verificationStatus === DOCUMENT_VERIFICATION_STATUSES.VERIFIED)
          .length,
        pending: sDocs.filter((d) => d.verificationStatus === DOCUMENT_VERIFICATION_STATUSES.PENDING)
          .length,
        rejected: sDocs.filter((d) => d.verificationStatus === DOCUMENT_VERIFICATION_STATUSES.REJECTED)
          .length,
        expired: sDocs.filter((d) => d.verificationStatus === DOCUMENT_VERIFICATION_STATUSES.EXPIRED)
          .length,
        notSubmitted: sDocs.filter(
          (d) => d.verificationStatus === DOCUMENT_VERIFICATION_STATUSES.NOT_SUBMITTED
        ).length,
      };
      return { ...s, docSummary };
    });

    return res.json({
      suppliers: enriched,
      pagination: {
        page: pageNum,
        limit: limitNum,
        total,
        totalPages: Math.max(1, Math.ceil(total / limitNum)),
      },
    });
  } catch (err) {
    next(err);
  }
});

router.post(
  '/',
  authorizeRoles(USER_ROLES.PROCUREMENT_MANAGER, USER_ROLES.ADMIN),
  async (req, res, next) => {
    try {
      const errors = validateSupplierPayload(req.body || {});
      if (errors.length > 0) {
        return res.status(400).json({ message: errors[0], errors });
      }

      const normalizedEmail = req.body.email.toLowerCase().trim();
      const normalizedReg = req.body.registrationNumber.toUpperCase().trim();

      const existingDuplicate = await Supplier.findOne({
        $or: [{ email: normalizedEmail }, { registrationNumber: normalizedReg }],
      });

      if (existingDuplicate) {
        const duplicateField =
          existingDuplicate.registrationNumber === normalizedReg
            ? `Business registration number (${normalizedReg})`
            : `Email (${normalizedEmail})`;
        return res.status(409).json({
          message: `Duplicate supplier registration prevented: ${duplicateField} is already registered.`,
        });
      }

      const supplier = await Supplier.create({
        name: req.body.name.trim(),
        contactPerson: req.body.contactPerson.trim(),
        email: normalizedEmail,
        phone: req.body.phone.trim(),
        registrationNumber: normalizedReg,
        category: req.body.category.trim(),
        location: req.body.location.trim(),
        address: req.body.address.trim(),
        approvalStatus: APPROVAL_STATUSES.PENDING,
        createdBy: req.user._id,
        existingRiskFactors: {
          singleSourceDependency: Boolean(req.body.existingRiskFactors?.singleSourceDependency),
          geopoliticalRisk: Boolean(req.body.existingRiskFactors?.geopoliticalRisk),
          sanctionsWatchlist: Boolean(req.body.existingRiskFactors?.sanctionsWatchlist),
          notes: String(req.body.existingRiskFactors?.notes || '').trim(),
        },
      });

      await SupplierDocument.insertMany(
        DOCUMENT_TYPE_METADATA.map((meta) => ({
          supplier: supplier._id,
          documentType: meta.type,
          label: meta.label,
          isMandatory: meta.isMandatory,
          submissionStatus: DOCUMENT_SUBMISSION_STATUSES.NOT_SUBMITTED,
          verificationStatus: DOCUMENT_VERIFICATION_STATUSES.NOT_SUBMITTED,
        }))
      );

      await SupplierAssessment.create({
        supplier: supplier._id,
        assessedBy: req.user._id,
      });

      const { supplier: updatedSupplier, riskRecord } = await recalculateSupplierRisk(
        supplier._id,
        'SUPPLIER_REGISTERED',
        req.user._id
      );

      await ApprovalHistory.create({
        supplier: supplier._id,
        action: 'REGISTERED',
        previousStatus: '',
        newStatus: APPROVAL_STATUSES.PENDING,
        performedBy: req.user._id,
        reason: 'Supplier registered for due diligence onboarding.',
        riskScoreAtAction: riskRecord.score,
        riskLevelAtAction: riskRecord.classification,
      });

      await recordAuditLog({
        actor: req.user,
        action: 'SUPPLIER_REGISTERED',
        targetType: 'Supplier',
        targetId: supplier._id,
        summary: `Registered supplier ${supplier.name} (${supplier.registrationNumber}).`,
        ipAddress: req.ip,
      });

      return res.status(201).json({
        supplier: updatedSupplier,
        latestRiskAssessment: riskRecord,
      });
    } catch (err) {
      if (err?.code === 11000) {
        return res.status(409).json({
          message: 'Duplicate supplier registration prevented: Email or registration number already exists.',
        });
      }
      next(err);
    }
  }
);

router.get('/:id', async (req, res, next) => {
  try {
    const supplier = await Supplier.findById(req.params.id)
      .populate('createdBy', 'name email role')
      .populate('lastReviewedBy', 'name email role')
      .populate('approvedBy', 'name email role');

    if (!supplier) {
      return res.status(404).json({ message: 'Supplier not found.' });
    }

    await refreshExpiredDocuments(supplier._id);

    const [documents, assessment, riskHistory, approvalHistory] = await Promise.all([
      SupplierDocument.find({ supplier: supplier._id })
        .populate('uploadedBy', 'name email role')
        .populate('verifiedBy', 'name email role')
        .sort({ documentType: 1 }),
      SupplierAssessment.findOne({ supplier: supplier._id }).populate(
        'assessedBy',
        'name email role'
      ),
      RiskAssessment.find({ supplier: supplier._id })
        .populate('calculatedBy', 'name email role')
        .sort({ assessedAt: -1 })
        .limit(20),
      ApprovalHistory.find({ supplier: supplier._id })
        .populate('performedBy', 'name email role')
        .sort({ timestamp: -1 }),
    ]);

    return res.json({
      supplier,
      documents,
      assessment,
      latestRiskAssessment: riskHistory[0] || null,
      riskHistory,
      approvalHistory,
    });
  } catch (err) {
    next(err);
  }
});

router.patch(
  '/:id',
  authorizeRoles(USER_ROLES.PROCUREMENT_MANAGER, USER_ROLES.ADMIN),
  async (req, res, next) => {
    try {
      const errors = validateSupplierPayload(req.body || {}, true);
      if (errors.length > 0) {
        return res.status(400).json({ message: errors[0], errors });
      }

      const supplier = await Supplier.findById(req.params.id);
      if (!supplier) {
        return res.status(404).json({ message: 'Supplier not found.' });
      }

      const updatableFields = [
        'name',
        'contactPerson',
        'phone',
        'category',
        'location',
        'address',
      ];
      for (const field of updatableFields) {
        if (req.body[field] !== undefined) {
          supplier[field] = String(req.body[field]).trim();
        }
      }

      if (req.body.email !== undefined) {
        const normalizedEmail = String(req.body.email).toLowerCase().trim();
        const duplicate = await Supplier.findOne({
          email: normalizedEmail,
          _id: { $ne: supplier._id },
        });
        if (duplicate) {
          return res.status(409).json({ message: 'Another supplier already uses this email.' });
        }
        supplier.email = normalizedEmail;
      }

      if (req.body.registrationNumber !== undefined) {
        const normalizedReg = String(req.body.registrationNumber).toUpperCase().trim();
        const duplicate = await Supplier.findOne({
          registrationNumber: normalizedReg,
          _id: { $ne: supplier._id },
        });
        if (duplicate) {
          return res
            .status(409)
            .json({ message: 'Another supplier already uses this registration number.' });
        }
        supplier.registrationNumber = normalizedReg;
      }

      let riskFactorsChanged = false;
      if (req.body.existingRiskFactors) {
        supplier.existingRiskFactors = {
          singleSourceDependency: Boolean(req.body.existingRiskFactors.singleSourceDependency),
          geopoliticalRisk: Boolean(req.body.existingRiskFactors.geopoliticalRisk),
          sanctionsWatchlist: Boolean(req.body.existingRiskFactors.sanctionsWatchlist),
          notes: String(req.body.existingRiskFactors.notes || '').trim(),
        };
        riskFactorsChanged = true;
      }

      await supplier.save();

      let riskRecord = null;
      if (riskFactorsChanged) {
        const result = await recalculateSupplierRisk(
          supplier._id,
          'RISK_FACTORS_UPDATED',
          req.user._id
        );
        riskRecord = result.riskRecord;
      }

      await recordAuditLog({
        actor: req.user,
        action: 'SUPPLIER_UPDATED',
        targetType: 'Supplier',
        targetId: supplier._id,
        summary: `Updated supplier profile for ${supplier.name}.`,
        ipAddress: req.ip,
      });

      const refreshed = await Supplier.findById(supplier._id);
      return res.json({ supplier: refreshed, latestRiskAssessment: riskRecord });
    } catch (err) {
      next(err);
    }
  }
);

router.post(
  '/:id/documents/:docType/upload',
  authorizeRoles(USER_ROLES.PROCUREMENT_MANAGER, USER_ROLES.ADMIN),
  uploadDocumentMiddleware.single('document'),
  async (req, res, next) => {
    try {
      const { docType } = req.params;
      if (!Object.values(DOCUMENT_TYPES).includes(docType)) {
        return res.status(400).json({ message: 'Invalid document type specified.' });
      }

      const supplier = await Supplier.findById(req.params.id);
      if (!supplier) {
        return res.status(404).json({ message: 'Supplier not found.' });
      }

      if (!req.file) {
        return res.status(400).json({ message: 'Please select a document file to upload.' });
      }

      let parsedExpiry = null;
      if (req.body.expiryDate) {
        parsedExpiry = new Date(req.body.expiryDate);
        if (Number.isNaN(parsedExpiry.getTime())) {
          return res.status(400).json({ message: 'Invalid expiry date format.' });
        }
      }

      const meta = DOCUMENT_TYPE_METADATA.find((m) => m.type === docType);
      let doc = await SupplierDocument.findOne({ supplier: supplier._id, documentType: docType });
      if (!doc) {
        doc = new SupplierDocument({
          supplier: supplier._id,
          documentType: docType,
          label: meta.label,
          isMandatory: meta.isMandatory,
        });
      }

      // Clean up old file if replacing
      if (doc.filePath && fs.existsSync(doc.filePath) && doc.filePath !== req.file.path) {
        try {
          fs.unlinkSync(doc.filePath);
        } catch {
          // ignore cleanup failure
        }
      }

      doc.submissionStatus = DOCUMENT_SUBMISSION_STATUSES.SUBMITTED;
      // Never mark as VERIFIED on upload: requires explicit authorized verification
      doc.verificationStatus =
        parsedExpiry && parsedExpiry < new Date()
          ? DOCUMENT_VERIFICATION_STATUSES.EXPIRED
          : DOCUMENT_VERIFICATION_STATUSES.PENDING;
      doc.documentNumber = String(req.body.documentNumber || '').trim();
      doc.fileName = req.file.filename;
      doc.originalName = req.file.originalname;
      doc.mimeType = req.file.mimetype;
      doc.fileSize = req.file.size;
      doc.filePath = req.file.path;
      doc.uploadedBy = req.user._id;
      doc.uploadedAt = new Date();
      doc.verifiedBy = null;
      doc.verificationDate = null;
      doc.expiryDate = parsedExpiry;
      doc.rejectionReason = '';
      doc.notes = String(req.body.notes || '').trim();

      await doc.save();

      const { riskRecord } = await recalculateSupplierRisk(
        supplier._id,
        `DOCUMENT_UPLOADED_${docType}`,
        req.user._id
      );

      await recordAuditLog({
        actor: req.user,
        action: 'DOCUMENT_UPLOADED',
        targetType: 'SupplierDocument',
        targetId: doc._id,
        summary: `Uploaded ${meta.label} for supplier ${supplier.name} (status: ${doc.verificationStatus}).`,
        ipAddress: req.ip,
      });

      const populatedDoc = await SupplierDocument.findById(doc._id)
        .populate('uploadedBy', 'name email role')
        .populate('verifiedBy', 'name email role');

      return res.json({
        document: populatedDoc,
        latestRiskAssessment: riskRecord,
      });
    } catch (err) {
      next(err);
    }
  }
);

router.patch(
  '/:id/documents/:docType/verify',
  authorizeRoles(USER_ROLES.PROCUREMENT_MANAGER, USER_ROLES.ADMIN),
  async (req, res, next) => {
    try {
      const { docType } = req.params;
      if (!Object.values(DOCUMENT_TYPES).includes(docType)) {
        return res.status(400).json({ message: 'Invalid document type.' });
      }

      const { status, rejectionReason = '', expiryDate, notes = '' } = req.body || {};
      const allowedVerificationActions = [
        DOCUMENT_VERIFICATION_STATUSES.VERIFIED,
        DOCUMENT_VERIFICATION_STATUSES.REJECTED,
        DOCUMENT_VERIFICATION_STATUSES.EXPIRED,
      ];

      if (!allowedVerificationActions.includes(status)) {
        return res.status(400).json({
          message: 'Verification status must be VERIFIED, REJECTED, or EXPIRED.',
        });
      }

      const doc = await SupplierDocument.findOne({
        supplier: req.params.id,
        documentType: docType,
      });
      if (!doc) {
        return res.status(404).json({ message: 'Document record not found.' });
      }

      if (
        status === DOCUMENT_VERIFICATION_STATUSES.VERIFIED &&
        doc.submissionStatus !== DOCUMENT_SUBMISSION_STATUSES.SUBMITTED
      ) {
        return res.status(400).json({
          message: 'Cannot officially verify a document that has not been submitted.',
        });
      }

      if (status === DOCUMENT_VERIFICATION_STATUSES.REJECTED && !String(rejectionReason).trim()) {
        return res.status(400).json({
          message: 'A rejection reason is required when rejecting a document.',
        });
      }

      let effectiveExpiry = doc.expiryDate;
      if (expiryDate !== undefined) {
        if (expiryDate === '' || expiryDate === null) {
          effectiveExpiry = null;
        } else {
          const parsed = new Date(expiryDate);
          if (Number.isNaN(parsed.getTime())) {
            return res.status(400).json({ message: 'Invalid expiry date format.' });
          }
          effectiveExpiry = parsed;
        }
      }

      if (
        status === DOCUMENT_VERIFICATION_STATUSES.VERIFIED &&
        effectiveExpiry &&
        effectiveExpiry < new Date()
      ) {
        return res.status(400).json({
          message: 'Cannot mark a document as VERIFIED when its expiry date is in the past.',
        });
      }

      doc.verificationStatus = status;
      doc.verifiedBy = req.user._id;
      doc.verificationDate = new Date();
      doc.expiryDate = effectiveExpiry;
      doc.rejectionReason =
        status === DOCUMENT_VERIFICATION_STATUSES.REJECTED ? String(rejectionReason).trim() : '';
      if (notes) doc.notes = String(notes).trim();

      await doc.save();

      const { riskRecord } = await recalculateSupplierRisk(
        req.params.id,
        `DOCUMENT_${status}_${docType}`,
        req.user._id
      );

      await recordAuditLog({
        actor: req.user,
        action: 'DOCUMENT_VERIFIED',
        targetType: 'SupplierDocument',
        targetId: doc._id,
        summary: `Marked ${doc.label} as ${status} for supplier ${req.params.id}.`,
        metadata: { status, rejectionReason: doc.rejectionReason },
        ipAddress: req.ip,
      });

      const populatedDoc = await SupplierDocument.findById(doc._id)
        .populate('uploadedBy', 'name email role')
        .populate('verifiedBy', 'name email role');

      return res.json({
        document: populatedDoc,
        latestRiskAssessment: riskRecord,
      });
    } catch (err) {
      next(err);
    }
  }
);

router.get('/:id/documents/:docType/download', async (req, res, next) => {
  try {
    const doc = await SupplierDocument.findOne({
      supplier: req.params.id,
      documentType: req.params.docType,
    });

    if (!doc || !doc.filePath || !fs.existsSync(doc.filePath)) {
      return res.status(404).json({ message: 'Uploaded document file not found.' });
    }

    const resolvedPath = path.resolve(doc.filePath);
    res.setHeader(
      'Content-Disposition',
      `inline; filename="${encodeURIComponent(doc.originalName || doc.fileName)}"`
    );
    return res.sendFile(resolvedPath);
  } catch (err) {
    next(err);
  }
});

router.put(
  '/:id/assessment',
  authorizeRoles(USER_ROLES.PROCUREMENT_MANAGER, USER_ROLES.ADMIN),
  async (req, res, next) => {
    try {
      const errors = validateAssessmentPayload(req.body || {});
      if (errors.length > 0) {
        return res.status(400).json({ message: errors[0], errors });
      }

      const supplier = await Supplier.findById(req.params.id);
      if (!supplier) {
        return res.status(404).json({ message: 'Supplier not found.' });
      }

      let assessment = await SupplierAssessment.findOne({ supplier: supplier._id });
      if (!assessment) {
        assessment = new SupplierAssessment({ supplier: supplier._id });
      }

      if (req.body.delivery) {
        const total = Number(req.body.delivery.totalDeliveries ?? 0);
        const onTime = Number(req.body.delivery.onTimeDeliveries ?? 0);
        const delayed = total - onTime;
        const onTimePct = total > 0 ? Math.round((onTime / total) * 1000) / 10 : 0;
        const rating = Number(req.body.delivery.rating ?? 3);

        assessment.delivery = {
          totalDeliveries: total,
          onTimeDeliveries: onTime,
          delayedDeliveries: delayed,
          onTimePercentage: onTimePct,
          rating,
          status: deriveDeliveryStatus(onTimePct, rating, total),
        };
      }

      if (req.body.quality) {
        const rating = Number(req.body.quality.rating ?? 3);
        const totalComplaints = Number(req.body.quality.totalComplaints ?? 0);
        const repeatedComplaints = Number(req.body.quality.repeatedComplaints ?? 0);

        assessment.quality = {
          rating,
          totalComplaints,
          repeatedComplaints,
          status: deriveQualityStatus(rating, repeatedComplaints, totalComplaints),
        };
      }

      if (req.body.financial) {
        assessment.financial = {
          rating: Number(req.body.financial.rating ?? 3),
          status: req.body.financial.status || 'STABLE',
          notes: String(req.body.financial.notes || '').trim(),
        };
      }

      const docs = await refreshExpiredDocuments(supplier._id);
      const mandatoryDocsCompleted = DOCUMENT_TYPE_METADATA.filter((m) => m.isMandatory).every(
        (m) => {
          const found = docs.find((d) => d.documentType === m.type);
          return found?.verificationStatus === DOCUMENT_VERIFICATION_STATUSES.VERIFIED;
        }
      );

      if (req.body.compliance) {
        assessment.compliance = {
          rating: Number(req.body.compliance.rating ?? 3),
          verificationStatus: req.body.compliance.verificationStatus || 'PENDING',
          mandatoryDocsCompleted,
          violationCount: Number(req.body.compliance.violationCount ?? 0),
          notes: String(req.body.compliance.notes || '').trim(),
        };
      } else {
        assessment.compliance.mandatoryDocsCompleted = mandatoryDocsCompleted;
      }

      assessment.assessedBy = req.user._id;
      assessment.assessedAt = new Date();
      await assessment.save();

      const { supplier: updatedSupplier, riskRecord } = await recalculateSupplierRisk(
        supplier._id,
        'SUPPLIER_ASSESSMENT_UPDATED',
        req.user._id
      );

      await recordAuditLog({
        actor: req.user,
        action: 'SUPPLIER_ASSESSMENT_UPDATED',
        targetType: 'SupplierAssessment',
        targetId: assessment._id,
        summary: `Updated due diligence assessment for ${supplier.name}. Risk score: ${riskRecord.score} (${riskRecord.classification}).`,
        ipAddress: req.ip,
      });

      const populatedAssessment = await SupplierAssessment.findById(assessment._id).populate(
        'assessedBy',
        'name email role'
      );

      return res.json({
        supplier: updatedSupplier,
        assessment: populatedAssessment,
        latestRiskAssessment: riskRecord,
      });
    } catch (err) {
      next(err);
    }
  }
);

router.post(
  '/:id/risk/recalculate',
  authorizeRoles(USER_ROLES.PROCUREMENT_MANAGER, USER_ROLES.ADMIN),
  async (req, res, next) => {
    try {
      const { supplier, riskRecord } = await recalculateSupplierRisk(
        req.params.id,
        'MANUAL_RECALCULATION',
        req.user._id
      );

      await recordAuditLog({
        actor: req.user,
        action: 'RISK_RECALCULATED',
        targetType: 'RiskAssessment',
        targetId: riskRecord._id,
        summary: `Recalculated risk for ${supplier.name}: ${riskRecord.score} (${riskRecord.classification}).`,
        ipAddress: req.ip,
      });

      return res.json({ supplier, latestRiskAssessment: riskRecord });
    } catch (err) {
      next(err);
    }
  }
);

router.get('/:id/risk/history', async (req, res, next) => {
  try {
    const history = await RiskAssessment.find({ supplier: req.params.id })
      .populate('calculatedBy', 'name email role')
      .sort({ assessedAt: -1 });
    return res.json({ riskHistory: history });
  } catch (err) {
    next(err);
  }
});

router.post(
  '/:id/approval',
  authorizeRoles(USER_ROLES.PROCUREMENT_MANAGER, USER_ROLES.ADMIN),
  async (req, res, next) => {
    try {
      const {
        action,
        reason = '',
        additionalDocumentRequirements = [],
        exceptionGranted = false,
        exceptionReason = '',
      } = req.body || {};

      const supplier = await Supplier.findById(req.params.id);
      if (!supplier) {
        return res.status(404).json({ message: 'Supplier not found.' });
      }

      // Ensure risk and document expiry state is up to date before any approval decision
      const { supplier: freshSupplier, riskRecord } = await recalculateSupplierRisk(
        supplier._id,
        'PRE_APPROVAL_CHECK',
        req.user._id
      );

      const previousStatus = freshSupplier.approvalStatus;
      let newStatus = previousStatus;
      let historyAction = 'UNDER_REVIEW';

      const cleanDocsList = Array.isArray(additionalDocumentRequirements)
        ? additionalDocumentRequirements.map((d) => String(d).trim()).filter(Boolean)
        : String(additionalDocumentRequirements || '')
            .split(',')
            .map((d) => d.trim())
            .filter(Boolean);

      if (action === 'START_REVIEW') {
        newStatus = APPROVAL_STATUSES.UNDER_REVIEW;
        historyAction = 'UNDER_REVIEW';
      } else if (action === 'REQUEST_DOCUMENTS') {
        if (!String(reason).trim() && cleanDocsList.length === 0) {
          return res.status(400).json({
            message: 'Specify a reason or required documents when requesting additional documents.',
          });
        }
        newStatus = APPROVAL_STATUSES.DOCUMENTS_REQUIRED;
        historyAction = 'DOCUMENTS_REQUIRED';
        freshSupplier.requestedDocumentsNote =
          String(reason).trim() || `Requested: ${cleanDocsList.join(', ')}`;
      } else if (action === 'REJECT') {
        if (!String(reason).trim()) {
          return res.status(400).json({ message: 'A reason is required to reject a supplier.' });
        }
        newStatus = APPROVAL_STATUSES.REJECTED;
        historyAction = 'REJECTED';
        freshSupplier.rejectionReason = String(reason).trim();
      } else if (action === 'APPROVE') {
        const assessment = await SupplierAssessment.findOne({ supplier: freshSupplier._id });
        const assessmentIncomplete =
          !assessment ||
          assessment.delivery.status === 'NOT_ASSESSED' ||
          assessment.quality.status === 'NOT_ASSESSED' ||
          assessment.financial.status === 'NOT_ASSESSED';

        const missingRequirements = [];
        if (!freshSupplier.mandatoryDocsCompleted) {
          missingRequirements.push('all mandatory documents must be submitted and officially verified');
        }
        if (assessmentIncomplete) {
          missingRequirements.push('delivery, quality, and financial assessments must be completed');
        }
        if (freshSupplier.existingRiskFactors?.sanctionsWatchlist) {
          missingRequirements.push('supplier is flagged on an adverse watchlist');
        }

        if (missingRequirements.length > 0) {
          if (!exceptionGranted) {
            return res.status(400).json({
              message: `Approval blocked: ${missingRequirements.join('; ')}. Complete mandatory requirements or obtain an authorized Administrator exception.`,
            });
          }

          if (req.user.role !== USER_ROLES.ADMIN) {
            return res.status(403).json({
              message:
                'Only an Administrator can authorize an exception to approve a supplier with incomplete mandatory requirements.',
            });
          }

          if (!String(exceptionReason).trim()) {
            return res.status(400).json({
              message: 'An explicit exception justification is required for exception approval.',
            });
          }

          freshSupplier.exceptionApproved = true;
          freshSupplier.exceptionReason = String(exceptionReason).trim();
          historyAction = 'EXCEPTION_APPROVED';
        } else {
          historyAction = 'APPROVED';
        }

        newStatus = APPROVAL_STATUSES.APPROVED;
        freshSupplier.approvedBy = req.user._id;
        freshSupplier.approvedAt = new Date();
        freshSupplier.rejectionReason = '';
      } else {
        return res.status(400).json({
          message: 'Invalid approval action. Use APPROVE, REJECT, REQUEST_DOCUMENTS, or START_REVIEW.',
        });
      }

      freshSupplier.approvalStatus = newStatus;
      freshSupplier.lastReviewedBy = req.user._id;
      freshSupplier.lastReviewedAt = new Date();
      await freshSupplier.save();

      const historyEntry = await ApprovalHistory.create({
        supplier: freshSupplier._id,
        action: historyAction,
        previousStatus,
        newStatus,
        performedBy: req.user._id,
        reason:
          historyAction === 'EXCEPTION_APPROVED'
            ? String(exceptionReason).trim()
            : String(reason).trim(),
        additionalDocumentRequirements: cleanDocsList,
        exceptionGranted: historyAction === 'EXCEPTION_APPROVED',
        riskScoreAtAction: riskRecord.score,
        riskLevelAtAction: riskRecord.classification,
      });

      await recordAuditLog({
        actor: req.user,
        action: `SUPPLIER_${historyAction}`,
        targetType: 'Supplier',
        targetId: freshSupplier._id,
        summary: `${freshSupplier.name} status changed from ${previousStatus} to ${newStatus} (${historyAction}).`,
        metadata: {
          reason: historyEntry.reason,
          riskScore: riskRecord.score,
          additionalDocumentRequirements: cleanDocsList,
        },
        ipAddress: req.ip,
      });

      const populatedHistory = await ApprovalHistory.findById(historyEntry._id).populate(
        'performedBy',
        'name email role'
      );

      return res.json({
        supplier: freshSupplier,
        approvalEntry: populatedHistory,
        latestRiskAssessment: riskRecord,
      });
    } catch (err) {
      next(err);
    }
  }
);

export default router;
