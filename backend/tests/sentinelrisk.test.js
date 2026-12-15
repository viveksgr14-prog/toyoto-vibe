import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import request from 'supertest';
import mongoose from 'mongoose';
import { MongoMemoryServer } from 'mongodb-memory-server';
import fs from 'fs';
import path from 'path';
import { createApp } from '../src/app.js';
import { seedDatabase } from '../src/scripts/seed.js';
import { uploadsRoot } from '../src/middleware/upload.js';
import { Supplier } from '../src/models/Supplier.js';
import { RiskAssessment } from '../src/models/RiskAssessment.js';
import { ApprovalHistory } from '../src/models/ApprovalHistory.js';
import { AuditLog } from '../src/models/AuditLog.js';

process.env.NODE_ENV = 'test';
process.env.JWT_SECRET = 'test_sentinelrisk_secret_key_2026';

let mongod;
let app;
let adminToken;
let managerToken;
let createdSupplierId;

const tempSampleFile = path.join(uploadsRoot, 'test-sample-cert.pdf');

describe('SentinelRisk End-to-End Integration Suite', () => {
  beforeAll(async () => {
    const uri = process.env.TEST_MONGODB_URI
      ? process.env.TEST_MONGODB_URI
      : await (async () => {
          mongod = await MongoMemoryServer.create({
            binary: { arch: 'x64' },
          });
          return mongod.getUri();
        })();
    await mongoose.connect(uri);
    await seedDatabase({ reset: true });
    app = createApp();

    if (!fs.existsSync(uploadsRoot)) {
      fs.mkdirSync(uploadsRoot, { recursive: true });
    }
    fs.writeFileSync(tempSampleFile, '%PDF-1.4\n%SentinelRisk Test Document\n');
  });

  afterAll(async () => {
    if (fs.existsSync(tempSampleFile)) {
      fs.unlinkSync(tempSampleFile);
    }
    await mongoose.disconnect();
    if (mongod) await mongod.stop();
  });

  it('1. Administrator login succeeds and returns JWT', async () => {
    const res = await request(app)
      .post('/api/auth/login')
      .send({ email: 'admin@sentinelrisk.io', password: 'Admin@123' });

    expect(res.status).toBe(200);
    expect(res.body.token).toBeTruthy();
    expect(res.body.user.role).toBe('ADMIN');
    expect(res.body.user.passwordHash).toBeUndefined();
    adminToken = res.body.token;
  });

  it('2. Procurement Manager login succeeds and returns JWT', async () => {
    const res = await request(app)
      .post('/api/auth/login')
      .send({ email: 'manager@sentinelrisk.io', password: 'Manager@123' });

    expect(res.status).toBe(200);
    expect(res.body.token).toBeTruthy();
    expect(res.body.user.role).toBe('PROCUREMENT_MANAGER');
    managerToken = res.body.token;
  });

  it('19a. Unauthorized access is blocked (401 without token, 403 for Manager on Admin routes)', async () => {
    const unauth = await request(app).get('/api/suppliers');
    expect(unauth.status).toBe(401);

    const managerOnAdmin = await request(app)
      .get('/api/users')
      .set('Authorization', `Bearer ${managerToken}`);
    expect(managerOnAdmin.status).toBe(403);

    const adminOnAdmin = await request(app)
      .get('/api/users')
      .set('Authorization', `Bearer ${adminToken}`);
    expect(adminOnAdmin.status).toBe(200);
    expect(adminOnAdmin.body.users.length).toBeGreaterThanOrEqual(2);
  });

  it('3 & 7. Supplier registration initializes missing docs & triggers high-risk flag', async () => {
    const res = await request(app)
      .post('/api/suppliers')
      .set('Authorization', `Bearer ${managerToken}`)
      .send({
        name: 'Titan Robotics & Sensors',
        contactPerson: 'Priya Nair',
        email: 'hello@titanrobotics.io',
        phone: '+91-98450-11223',
        registrationNumber: 'REG-IND-2026-9001',
        category: 'Industrial Machinery',
        location: 'Hyderabad, Telangana',
        address: 'Plot 88, HITEC Industrial Corridor, Hyderabad 500081',
      });

    expect(res.status).toBe(201);
    expect(res.body.supplier.registrationNumber).toBe('REG-IND-2026-9001');
    expect(res.body.supplier.highRiskFlag).toBe(true);
    expect(res.body.supplier.mandatoryDocsCompleted).toBe(false);
    expect(res.body.latestRiskAssessment.score).toBeGreaterThanOrEqual(50);
    expect(res.body.latestRiskAssessment.reasons.some((r) => r.includes('GST'))).toBe(true);

    createdSupplierId = res.body.supplier._id;
  });

  it('4. Duplicate supplier registration is prevented (email & registrationNumber)', async () => {
    const dupReg = await request(app)
      .post('/api/suppliers')
      .set('Authorization', `Bearer ${managerToken}`)
      .send({
        name: 'Titan Copy',
        contactPerson: 'Someone',
        email: 'different@titanrobotics.io',
        phone: '+91-90000-00001',
        registrationNumber: 'REG-IND-2026-9001',
        category: 'Industrial Machinery',
        location: 'Hyderabad, Telangana',
        address: 'Plot 1',
      });
    expect(dupReg.status).toBe(409);

    const dupEmail = await request(app)
      .post('/api/suppliers')
      .set('Authorization', `Bearer ${managerToken}`)
      .send({
        name: 'Titan Copy 2',
        contactPerson: 'Someone',
        email: 'hello@titanrobotics.io',
        phone: '+91-90000-00002',
        registrationNumber: 'REG-IND-2026-9999',
        category: 'Industrial Machinery',
        location: 'Hyderabad, Telangana',
        address: 'Plot 2',
      });
    expect(dupEmail.status).toBe(409);
  });

  it('5 & 19b. Document upload sets PENDING (never auto-verified) & protects download', async () => {
    // Cannot verify unsubmitted doc
    const prematureVerify = await request(app)
      .patch(`/api/suppliers/${createdSupplierId}/documents/GST_CERTIFICATE/verify`)
      .set('Authorization', `Bearer ${managerToken}`)
      .send({ status: 'VERIFIED' });
    expect(prematureVerify.status).toBe(400);

    const uploadRes = await request(app)
      .post(`/api/suppliers/${createdSupplierId}/documents/GST_CERTIFICATE/upload`)
      .set('Authorization', `Bearer ${managerToken}`)
      .field('documentNumber', '36AABCT9001M1Z1')
      .attach('document', tempSampleFile);

    expect(uploadRes.status).toBe(200);
    expect(uploadRes.body.document.submissionStatus).toBe('SUBMITTED');
    expect(uploadRes.body.document.verificationStatus).toBe('PENDING');

    // Unauthenticated download blocked
    const unauthDownload = await request(app).get(
      `/api/suppliers/${createdSupplierId}/documents/GST_CERTIFICATE/download`
    );
    expect(unauthDownload.status).toBe(401);

    // Authenticated download works
    const authDownload = await request(app)
      .get(`/api/suppliers/${createdSupplierId}/documents/GST_CERTIFICATE/download`)
      .set('Authorization', `Bearer ${managerToken}`);
    expect(authDownload.status).toBe(200);
  });

  it('6. Document verification (verify & reject with reason) works and updates risk', async () => {
    const verifyRes = await request(app)
      .patch(`/api/suppliers/${createdSupplierId}/documents/GST_CERTIFICATE/verify`)
      .set('Authorization', `Bearer ${managerToken}`)
      .send({ status: 'VERIFIED' });

    expect(verifyRes.status).toBe(200);
    expect(verifyRes.body.document.verificationStatus).toBe('VERIFIED');
    expect(verifyRes.body.document.verifiedBy).toBeTruthy();
    expect(verifyRes.body.document.verificationDate).toBeTruthy();

    // Upload remaining 3 docs
    const futureExpiry = new Date(Date.now() + 90 * 24 * 60 * 60 * 1000).toISOString();
    for (const docType of ['BUSINESS_REGISTRATION', 'BUSINESS_LICENCE', 'CERTIFICATIONS']) {
      const up = await request(app)
        .post(`/api/suppliers/${createdSupplierId}/documents/${docType}/upload`)
        .set('Authorization', `Bearer ${managerToken}`)
        .field('expiryDate', futureExpiry)
        .attach('document', tempSampleFile);
      expect(up.status).toBe(200);
    }

    // Reject without reason should fail
    const badReject = await request(app)
      .patch(`/api/suppliers/${createdSupplierId}/documents/CERTIFICATIONS/verify`)
      .set('Authorization', `Bearer ${managerToken}`)
      .send({ status: 'REJECTED' });
    expect(badReject.status).toBe(400);

    // Verify all remaining 3 docs
    for (const docType of ['BUSINESS_REGISTRATION', 'BUSINESS_LICENCE', 'CERTIFICATIONS']) {
      const ver = await request(app)
        .patch(`/api/suppliers/${createdSupplierId}/documents/${docType}/verify`)
        .set('Authorization', `Bearer ${managerToken}`)
        .send({ status: 'VERIFIED' });
      expect(ver.status).toBe(200);
    }

    const detail = await request(app)
      .get(`/api/suppliers/${createdSupplierId}`)
      .set('Authorization', `Bearer ${managerToken}`);
    expect(detail.body.supplier.mandatoryDocsCompleted).toBe(true);
    expect(detail.body.supplier.highRiskFlag).toBe(false);
  });

  it('8, 9, 10, 11, 12. Assessments validate inputs, recalculate risk & provide explanations', async () => {
    // Invalid delivery numbers (onTime > total)
    const invalidDel = await request(app)
      .put(`/api/suppliers/${createdSupplierId}/assessment`)
      .set('Authorization', `Bearer ${managerToken}`)
      .send({
        delivery: { totalDeliveries: 10, onTimeDeliveries: 15, rating: 4 },
      });
    expect(invalidDel.status).toBe(400);

    // Poor delivery + repeated complaints + unstable financial -> HIGH risk
    const highRiskUpdate = await request(app)
      .put(`/api/suppliers/${createdSupplierId}/assessment`)
      .set('Authorization', `Bearer ${managerToken}`)
      .send({
        delivery: { totalDeliveries: 40, onTimeDeliveries: 24, rating: 2 },
        quality: { rating: 2, totalComplaints: 6, repeatedComplaints: 3 },
        financial: { rating: 2, status: 'UNSTABLE', notes: 'Cashflow deficit' },
        compliance: { rating: 2, verificationStatus: 'NON_COMPLIANT', violationCount: 2 },
      });

    expect(highRiskUpdate.status).toBe(200);
    expect(highRiskUpdate.body.assessment.delivery.delayedDeliveries).toBe(16);
    expect(highRiskUpdate.body.assessment.delivery.onTimePercentage).toBe(60);
    expect(highRiskUpdate.body.latestRiskAssessment.score).toBeGreaterThanOrEqual(60);
    expect(highRiskUpdate.body.latestRiskAssessment.classification).toBe('HIGH');
    expect(highRiskUpdate.body.latestRiskAssessment.reasons.length).toBeGreaterThanOrEqual(4);
    expect(highRiskUpdate.body.latestRiskAssessment.recommendations.length).toBeGreaterThanOrEqual(3);

    // Improve all assessments -> LOW risk (0-29)
    const lowRiskUpdate = await request(app)
      .put(`/api/suppliers/${createdSupplierId}/assessment`)
      .set('Authorization', `Bearer ${managerToken}`)
      .send({
        delivery: { totalDeliveries: 100, onTimeDeliveries: 97, rating: 5 },
        quality: { rating: 5, totalComplaints: 0, repeatedComplaints: 0 },
        financial: { rating: 5, status: 'STRONG', notes: 'Healthy reserves' },
        compliance: { rating: 5, verificationStatus: 'VERIFIED', violationCount: 0 },
      });

    expect(lowRiskUpdate.status).toBe(200);
    expect(lowRiskUpdate.body.latestRiskAssessment.score).toBeLessThanOrEqual(29);
    expect(lowRiskUpdate.body.latestRiskAssessment.classification).toBe('LOW');
  });

  it('13, 14, 15. Approval workflow handles request docs, rejection, guardrail block & approval', async () => {
    // Request additional documents
    const reqDocs = await request(app)
      .post(`/api/suppliers/${createdSupplierId}/approval`)
      .set('Authorization', `Bearer ${managerToken}`)
      .send({
        action: 'REQUEST_DOCUMENTS',
        reason: 'Need updated ISO annexure',
        additionalDocumentRequirements: ['ISO 9001 Annexure'],
      });
    expect(reqDocs.status).toBe(200);
    expect(reqDocs.body.supplier.approvalStatus).toBe('DOCUMENTS_REQUIRED');

    // Approve now that all mandatory docs & assessments are complete
    const approveRes = await request(app)
      .post(`/api/suppliers/${createdSupplierId}/approval`)
      .set('Authorization', `Bearer ${managerToken}`)
      .send({
        action: 'APPROVE',
        reason: 'All due diligence checks passed with low risk.',
      });
    expect(approveRes.status).toBe(200);
    expect(approveRes.body.supplier.approvalStatus).toBe('APPROVED');

    // Register incomplete supplier and confirm approval is blocked for Manager without exception
    const incompleteReg = await request(app)
      .post('/api/suppliers')
      .set('Authorization', `Bearer ${managerToken}`)
      .send({
        name: 'Incomplete Vendor Ltd',
        contactPerson: 'A. Roy',
        email: 'roy@incompletevendor.com',
        phone: '+91-98111-22334',
        registrationNumber: 'REG-IND-2026-0002',
        category: 'Raw Materials',
        location: 'Mumbai, Maharashtra',
        address: 'Andheri East, Mumbai 400069',
      });
    const incId = incompleteReg.body.supplier._id;

    const blockedApprove = await request(app)
      .post(`/api/suppliers/${incId}/approval`)
      .set('Authorization', `Bearer ${managerToken}`)
      .send({ action: 'APPROVE' });
    expect(blockedApprove.status).toBe(400);

    // Reject incomplete supplier
    const rejectRes = await request(app)
      .post(`/api/suppliers/${incId}/approval`)
      .set('Authorization', `Bearer ${managerToken}`)
      .send({ action: 'REJECT', reason: 'Failed to supply mandatory GST & licence documents.' });
    expect(rejectRes.status).toBe(200);
    expect(rejectRes.body.supplier.approvalStatus).toBe('REJECTED');
  });

  it('16, 17, 18, 20. Dashboard stats, search, multi-filtering & DB persistence match actual records', async () => {
    const dashRes = await request(app)
      .get('/api/dashboard/summary')
      .set('Authorization', `Bearer ${managerToken}`);

    expect(dashRes.status).toBe(200);
    const totalInDb = await Supplier.countDocuments();
    expect(dashRes.body.stats.totalSuppliers).toBe(totalInDb);
    expect(dashRes.body.stats.approvedSuppliers).toBeGreaterThanOrEqual(2);
    expect(dashRes.body.recentRiskAlerts.length).toBeGreaterThanOrEqual(1);

    // Search by registration number
    const searchByReg = await request(app)
      .get('/api/suppliers?q=REG-IND-2026-9001')
      .set('Authorization', `Bearer ${managerToken}`);
    expect(searchByReg.status).toBe(200);
    expect(searchByReg.body.suppliers.length).toBe(1);
    expect(searchByReg.body.suppliers[0].name).toBe('Titan Robotics & Sensors');

    // Multi-filter: category + riskLevel + approvalStatus
    const multiFilter = await request(app)
      .get(
        '/api/suppliers?category=Industrial%20Machinery&riskLevel=LOW&approvalStatus=APPROVED&docStatus=ALL_VERIFIED'
      )
      .set('Authorization', `Bearer ${managerToken}`);
    expect(multiFilter.status).toBe(200);
    expect(multiFilter.body.suppliers.length).toBe(1);

    // Persistence verification
    const riskHistoryCount = await RiskAssessment.countDocuments({ supplier: createdSupplierId });
    const approvalHistoryCount = await ApprovalHistory.countDocuments({ supplier: createdSupplierId });
    const auditLogCount = await AuditLog.countDocuments();
    expect(riskHistoryCount).toBeGreaterThanOrEqual(6);
    expect(approvalHistoryCount).toBeGreaterThanOrEqual(3);
    expect(auditLogCount).toBeGreaterThanOrEqual(5);
  });
});
