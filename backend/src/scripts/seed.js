import dotenv from 'dotenv';
import path from 'path';
import { fileURLToPath } from 'url';
import mongoose from 'mongoose';

const __seedDir = path.dirname(fileURLToPath(import.meta.url));
dotenv.config({ path: path.resolve(__seedDir, '../../.env') });
import { connectDatabase } from '../config/db.js';
import { User } from '../models/User.js';
import { Supplier } from '../models/Supplier.js';
import { SupplierDocument } from '../models/SupplierDocument.js';
import { SupplierAssessment } from '../models/SupplierAssessment.js';
import { RiskAssessment } from '../models/RiskAssessment.js';
import { ApprovalHistory } from '../models/ApprovalHistory.js';
import {
  APPROVAL_STATUSES,
  DOCUMENT_SUBMISSION_STATUSES,
  DOCUMENT_TYPE_METADATA,
  DOCUMENT_TYPES,
  DOCUMENT_VERIFICATION_STATUSES,
  USER_ROLES,
} from '../constants/domain.js';
import { recalculateSupplierRisk } from '../services/riskEngine.js';

export async function seedDatabase({ reset = false } = {}) {
  if (reset) {
    await Promise.all([
      User.deleteMany({}),
      Supplier.deleteMany({}),
      SupplierDocument.deleteMany({}),
      SupplierAssessment.deleteMany({}),
      RiskAssessment.deleteMany({}),
      ApprovalHistory.deleteMany({}),
    ]);
  }

  let admin = await User.findOne({ email: 'admin@sentinelrisk.io' });
  if (!admin) {
    admin = await User.create({
      name: 'Elena Vance',
      email: 'admin@sentinelrisk.io',
      passwordHash: await User.hashPassword('Admin@123'),
      role: USER_ROLES.ADMIN,
      department: 'Risk & Governance',
    });
  }

  let manager = await User.findOne({ email: 'manager@sentinelrisk.io' });
  if (!manager) {
    manager = await User.create({
      name: 'Marcus Chen',
      email: 'manager@sentinelrisk.io',
      passwordHash: await User.hashPassword('Manager@123'),
      role: USER_ROLES.PROCUREMENT_MANAGER,
      department: 'Strategic Procurement',
    });
  }

  const existingSuppliersCount = await Supplier.countDocuments();
  if (existingSuppliersCount > 0 && !reset) {
    return { admin, manager, seededSuppliers: false };
  }

  const futureDate = new Date(Date.now() + 180 * 24 * 60 * 60 * 1000);

  const sampleSuppliers = [
    {
      profile: {
        name: 'Apex Precision Metals Pvt Ltd',
        contactPerson: 'Rajesh Kulkarni',
        email: 'compliance@apexmetals.in',
        phone: '+91-98201-44510',
        registrationNumber: 'REG-IND-2021-8841',
        category: 'Precision Components',
        location: 'Pune, Maharashtra',
        address: 'Plot B-42, Chakan Industrial Area Phase II, Pune 410501',
        approvalStatus: APPROVAL_STATUSES.APPROVED,
        createdBy: manager._id,
        approvedBy: manager._id,
        approvedAt: new Date(Date.now() - 5 * 24 * 60 * 60 * 1000),
        lastReviewedBy: manager._id,
        lastReviewedAt: new Date(Date.now() - 5 * 24 * 60 * 60 * 1000),
      },
      docs: {
        [DOCUMENT_TYPES.GST_CERTIFICATE]: {
          submissionStatus: DOCUMENT_SUBMISSION_STATUSES.SUBMITTED,
          verificationStatus: DOCUMENT_VERIFICATION_STATUSES.VERIFIED,
          documentNumber: '27AABCA8841D1Z5',
          originalName: 'apex-gst-cert.pdf',
          verifiedBy: manager._id,
          verificationDate: new Date(Date.now() - 6 * 24 * 60 * 60 * 1000),
        },
        [DOCUMENT_TYPES.BUSINESS_REGISTRATION]: {
          submissionStatus: DOCUMENT_SUBMISSION_STATUSES.SUBMITTED,
          verificationStatus: DOCUMENT_VERIFICATION_STATUSES.VERIFIED,
          documentNumber: 'CIN-U28910MH2018PTC309112',
          originalName: 'apex-incorporation.pdf',
          verifiedBy: manager._id,
          verificationDate: new Date(Date.now() - 6 * 24 * 60 * 60 * 1000),
        },
        [DOCUMENT_TYPES.BUSINESS_LICENCE]: {
          submissionStatus: DOCUMENT_SUBMISSION_STATUSES.SUBMITTED,
          verificationStatus: DOCUMENT_VERIFICATION_STATUSES.VERIFIED,
          documentNumber: 'MIDC-LIC-99104',
          originalName: 'apex-trade-licence.pdf',
          expiryDate: futureDate,
          verifiedBy: manager._id,
          verificationDate: new Date(Date.now() - 6 * 24 * 60 * 60 * 1000),
        },
        [DOCUMENT_TYPES.CERTIFICATIONS]: {
          submissionStatus: DOCUMENT_SUBMISSION_STATUSES.SUBMITTED,
          verificationStatus: DOCUMENT_VERIFICATION_STATUSES.VERIFIED,
          documentNumber: 'ISO-9001-2025-881',
          originalName: 'apex-iso9001.pdf',
          expiryDate: futureDate,
          verifiedBy: manager._id,
          verificationDate: new Date(Date.now() - 6 * 24 * 60 * 60 * 1000),
        },
      },
      assessment: {
        delivery: { totalDeliveries: 120, onTimeDeliveries: 116, delayedDeliveries: 4, onTimePercentage: 96.7, rating: 5, status: 'EXCELLENT' },
        quality: { rating: 5, totalComplaints: 1, repeatedComplaints: 0, status: 'EXCELLENT' },
        financial: { rating: 5, status: 'STRONG', notes: 'Audited FY25 balance sheet shows healthy liquidity.' },
        compliance: { rating: 5, verificationStatus: 'VERIFIED', mandatoryDocsCompleted: true, violationCount: 0 },
      },
    },
    {
      profile: {
        name: 'ABC Components Corp',
        contactPerson: 'Vikram Mehta',
        email: 'ops@abccomponents.com',
        phone: '+91-98112-77301',
        registrationNumber: 'REG-IND-2023-4410',
        category: 'Electronics & Semiconductors',
        location: 'Bengaluru, Karnataka',
        address: '45 Electronic City Phase 1, Hosur Road, Bengaluru 560100',
        approvalStatus: APPROVAL_STATUSES.DOCUMENTS_REQUIRED,
        requestedDocumentsNote: 'Submit valid GST Registration Certificate and ISO certification.',
        createdBy: manager._id,
        lastReviewedBy: manager._id,
        lastReviewedAt: new Date(Date.now() - 2 * 24 * 60 * 60 * 1000),
      },
      docs: {
        [DOCUMENT_TYPES.GST_CERTIFICATE]: {
          submissionStatus: DOCUMENT_SUBMISSION_STATUSES.NOT_SUBMITTED,
          verificationStatus: DOCUMENT_VERIFICATION_STATUSES.NOT_SUBMITTED,
        },
        [DOCUMENT_TYPES.BUSINESS_REGISTRATION]: {
          submissionStatus: DOCUMENT_SUBMISSION_STATUSES.SUBMITTED,
          verificationStatus: DOCUMENT_VERIFICATION_STATUSES.VERIFIED,
          documentNumber: 'CIN-U31900KA2020PTC138221',
          originalName: 'abc-registration.pdf',
          verifiedBy: manager._id,
          verificationDate: new Date(Date.now() - 3 * 24 * 60 * 60 * 1000),
        },
        [DOCUMENT_TYPES.BUSINESS_LICENCE]: {
          submissionStatus: DOCUMENT_SUBMISSION_STATUSES.SUBMITTED,
          verificationStatus: DOCUMENT_VERIFICATION_STATUSES.VERIFIED,
          documentNumber: 'BBMP-TRD-44120',
          originalName: 'abc-licence.pdf',
          expiryDate: futureDate,
          verifiedBy: manager._id,
          verificationDate: new Date(Date.now() - 3 * 24 * 60 * 60 * 1000),
        },
        [DOCUMENT_TYPES.CERTIFICATIONS]: {
          submissionStatus: DOCUMENT_SUBMISSION_STATUSES.NOT_SUBMITTED,
          verificationStatus: DOCUMENT_VERIFICATION_STATUSES.NOT_SUBMITTED,
        },
      },
      assessment: {
        delivery: { totalDeliveries: 50, onTimeDeliveries: 32, delayedDeliveries: 18, onTimePercentage: 64.0, rating: 2, status: 'POOR' },
        quality: { rating: 2, totalComplaints: 6, repeatedComplaints: 3, status: 'POOR' },
        financial: { rating: 3, status: 'WATCH', notes: 'Working capital ratio tightened in Q3.' },
        compliance: { rating: 2, verificationStatus: 'PARTIAL', mandatoryDocsCompleted: false, violationCount: 1 },
      },
    },
    {
      profile: {
        name: 'Veridian Packaging Solutions',
        contactPerson: 'Ananya Rao',
        email: 'supply@veridianpack.com',
        phone: '+91-97450-11289',
        registrationNumber: 'REG-IND-2022-6192',
        category: 'Packaging & Logistics',
        location: 'Chennai, Tamil Nadu',
        address: 'Plot 19, Sriperumbudur SIPCOT Park, Chennai 602105',
        approvalStatus: APPROVAL_STATUSES.UNDER_REVIEW,
        createdBy: manager._id,
        lastReviewedBy: manager._id,
        lastReviewedAt: new Date(Date.now() - 1 * 24 * 60 * 60 * 1000),
      },
      docs: {
        [DOCUMENT_TYPES.GST_CERTIFICATE]: {
          submissionStatus: DOCUMENT_SUBMISSION_STATUSES.SUBMITTED,
          verificationStatus: DOCUMENT_VERIFICATION_STATUSES.VERIFIED,
          documentNumber: '33AAACV6192K1Z2',
          originalName: 'veridian-gst.pdf',
          verifiedBy: manager._id,
          verificationDate: new Date(Date.now() - 2 * 24 * 60 * 60 * 1000),
        },
        [DOCUMENT_TYPES.BUSINESS_REGISTRATION]: {
          submissionStatus: DOCUMENT_SUBMISSION_STATUSES.SUBMITTED,
          verificationStatus: DOCUMENT_VERIFICATION_STATUSES.VERIFIED,
          documentNumber: 'CIN-U21090TN2019PTC127811',
          originalName: 'veridian-reg.pdf',
          verifiedBy: manager._id,
          verificationDate: new Date(Date.now() - 2 * 24 * 60 * 60 * 1000),
        },
        [DOCUMENT_TYPES.BUSINESS_LICENCE]: {
          submissionStatus: DOCUMENT_SUBMISSION_STATUSES.SUBMITTED,
          verificationStatus: DOCUMENT_VERIFICATION_STATUSES.PENDING,
          documentNumber: 'TN-IND-2026-102',
          originalName: 'veridian-licence.pdf',
          expiryDate: futureDate,
        },
        [DOCUMENT_TYPES.CERTIFICATIONS]: {
          submissionStatus: DOCUMENT_SUBMISSION_STATUSES.SUBMITTED,
          verificationStatus: DOCUMENT_VERIFICATION_STATUSES.VERIFIED,
          documentNumber: 'ISO-14001-2024-311',
          originalName: 'veridian-iso14001.pdf',
          expiryDate: futureDate,
          verifiedBy: manager._id,
          verificationDate: new Date(Date.now() - 2 * 24 * 60 * 60 * 1000),
        },
      },
      assessment: {
        delivery: { totalDeliveries: 80, onTimeDeliveries: 66, delayedDeliveries: 14, onTimePercentage: 82.5, rating: 3, status: 'FAIR' },
        quality: { rating: 3, totalComplaints: 3, repeatedComplaints: 1, status: 'FAIR' },
        financial: { rating: 4, status: 'STABLE', notes: 'Steady revenue growth over 3 years.' },
        compliance: { rating: 4, verificationStatus: 'PARTIAL', mandatoryDocsCompleted: false, violationCount: 0 },
      },
    },
    {
      profile: {
        name: 'Nordic Alloys & Polymers',
        contactPerson: 'Soren Lindqvist',
        email: 'procurement@nordicalloys.eu',
        phone: '+46-8-5012-4490',
        registrationNumber: 'REG-SWE-2020-3309',
        category: 'Raw Materials',
        location: 'Gothenburg, Sweden',
        address: 'Lindholmspiren 14, 417 56 Gothenburg, Sweden',
        approvalStatus: APPROVAL_STATUSES.PENDING,
        createdBy: manager._id,
        existingRiskFactors: {
          singleSourceDependency: true,
          geopoliticalRisk: false,
          sanctionsWatchlist: false,
          notes: 'Primary supplier for specialty alloy grade.',
        },
      },
      docs: {
        [DOCUMENT_TYPES.GST_CERTIFICATE]: {
          submissionStatus: DOCUMENT_SUBMISSION_STATUSES.NOT_SUBMITTED,
          verificationStatus: DOCUMENT_VERIFICATION_STATUSES.NOT_SUBMITTED,
        },
        [DOCUMENT_TYPES.BUSINESS_REGISTRATION]: {
          submissionStatus: DOCUMENT_SUBMISSION_STATUSES.SUBMITTED,
          verificationStatus: DOCUMENT_VERIFICATION_STATUSES.PENDING,
          documentNumber: 'SE556812-3309',
          originalName: 'nordic-corp-reg.pdf',
        },
        [DOCUMENT_TYPES.BUSINESS_LICENCE]: {
          submissionStatus: DOCUMENT_SUBMISSION_STATUSES.NOT_SUBMITTED,
          verificationStatus: DOCUMENT_VERIFICATION_STATUSES.NOT_SUBMITTED,
        },
        [DOCUMENT_TYPES.CERTIFICATIONS]: {
          submissionStatus: DOCUMENT_SUBMISSION_STATUSES.SUBMITTED,
          verificationStatus: DOCUMENT_VERIFICATION_STATUSES.PENDING,
          documentNumber: 'ISO-9001-EU-772',
          originalName: 'nordic-iso.pdf',
          expiryDate: futureDate,
        },
      },
      assessment: {
        delivery: { totalDeliveries: 0, onTimeDeliveries: 0, delayedDeliveries: 0, onTimePercentage: 0, rating: 3, status: 'NOT_ASSESSED' },
        quality: { rating: 3, totalComplaints: 0, repeatedComplaints: 0, status: 'NOT_ASSESSED' },
        financial: { rating: 4, status: 'STABLE', notes: 'Preliminary credit check passed.' },
        compliance: { rating: 3, verificationStatus: 'PENDING', mandatoryDocsCompleted: false, violationCount: 0 },
      },
    },
  ];

  for (const item of sampleSuppliers) {
    const supplier = await Supplier.create(item.profile);

    await SupplierDocument.insertMany(
      DOCUMENT_TYPE_METADATA.map((meta) => ({
        supplier: supplier._id,
        documentType: meta.type,
        label: meta.label,
        isMandatory: meta.isMandatory,
        ...(item.docs[meta.type] || {}),
      }))
    );

    await SupplierAssessment.create({
      supplier: supplier._id,
      assessedBy: manager._id,
      ...item.assessment,
    });

    const { riskRecord } = await recalculateSupplierRisk(
      supplier._id,
      'INITIAL_SEED_ASSESSMENT',
      manager._id
    );

    await ApprovalHistory.create({
      supplier: supplier._id,
      action: 'REGISTERED',
      previousStatus: '',
      newStatus: APPROVAL_STATUSES.PENDING,
      performedBy: manager._id,
      reason: 'Initial supplier registration.',
      riskScoreAtAction: riskRecord.score,
      riskLevelAtAction: riskRecord.classification,
      timestamp: new Date(Date.now() - 7 * 24 * 60 * 60 * 1000),
    });

    if (supplier.approvalStatus !== APPROVAL_STATUSES.PENDING) {
      await ApprovalHistory.create({
        supplier: supplier._id,
        action: supplier.approvalStatus,
        previousStatus: APPROVAL_STATUSES.PENDING,
        newStatus: supplier.approvalStatus,
        performedBy: manager._id,
        reason:
          supplier.requestedDocumentsNote ||
          'Due diligence review progressed based on submitted documentation and assessment.',
        riskScoreAtAction: riskRecord.score,
        riskLevelAtAction: riskRecord.classification,
        timestamp: new Date(Date.now() - 2 * 24 * 60 * 60 * 1000),
      });
    }
  }

  return { admin, manager, seededSuppliers: true };
}

const isDirectRun =
  process.argv[1] && process.argv[1].replace(/\\/g, '/').endsWith('/src/scripts/seed.js');

if (isDirectRun) {
  connectDatabase(process.env.MONGODB_URI)
    .then(() => seedDatabase({ reset: process.argv.includes('--reset') }))
    .then((res) => {
      console.log('Seed completed:', {
        admin: res.admin.email,
        manager: res.manager.email,
        seededSuppliers: res.seededSuppliers,
      });
      return mongoose.disconnect();
    })
    .catch((err) => {
      console.error('Seed failed:', err);
      process.exit(1);
    });
}
