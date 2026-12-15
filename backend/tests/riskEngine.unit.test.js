import { describe, expect, it } from 'vitest';
import { classifyRiskScore, evaluateSupplierRiskData } from '../src/services/riskEngine.js';
import { DOCUMENT_TYPES, DOCUMENT_VERIFICATION_STATUSES } from '../src/constants/domain.js';
import { validateAssessmentPayload, validateSupplierPayload } from '../src/utils/validation.js';

describe('SentinelRisk Risk Engine & Validation Unit Tests', () => {
  it('classifies risk scores strictly according to thresholds (0-29 LOW, 30-59 MEDIUM, 60-100 HIGH)', () => {
    expect(classifyRiskScore(0)).toBe('LOW');
    expect(classifyRiskScore(29)).toBe('LOW');
    expect(classifyRiskScore(30)).toBe('MEDIUM');
    expect(classifyRiskScore(59)).toBe('MEDIUM');
    expect(classifyRiskScore(60)).toBe('HIGH');
    expect(classifyRiskScore(100)).toBe('HIGH');
  });

  it('produces LOW risk when all mandatory docs are verified and metrics are strong', () => {
    const docs = Object.values(DOCUMENT_TYPES).map((type) => ({
      documentType: type,
      verificationStatus: DOCUMENT_VERIFICATION_STATUSES.VERIFIED,
    }));

    const result = evaluateSupplierRiskData({
      supplier: { existingRiskFactors: {} },
      documents: docs,
      assessment: {
        delivery: { totalDeliveries: 100, onTimeDeliveries: 98, rating: 5, status: 'EXCELLENT' },
        quality: { rating: 5, totalComplaints: 0, repeatedComplaints: 0, status: 'EXCELLENT' },
        financial: { rating: 5, status: 'STRONG' },
        compliance: { rating: 5, verificationStatus: 'VERIFIED', violationCount: 0 },
      },
    });

    expect(result.score).toBe(0);
    expect(result.classification).toBe('LOW');
    expect(result.highRiskFlag).toBe(false);
    expect(result.mandatoryDocsCompleted).toBe(true);
  });

  it('flags missing mandatory documents with highRiskFlag and produces explainable reasons', () => {
    const docs = [
      { documentType: DOCUMENT_TYPES.GST_CERTIFICATE, verificationStatus: DOCUMENT_VERIFICATION_STATUSES.NOT_SUBMITTED },
      { documentType: DOCUMENT_TYPES.BUSINESS_REGISTRATION, verificationStatus: DOCUMENT_VERIFICATION_STATUSES.VERIFIED },
      { documentType: DOCUMENT_TYPES.BUSINESS_LICENCE, verificationStatus: DOCUMENT_VERIFICATION_STATUSES.VERIFIED },
      { documentType: DOCUMENT_TYPES.CERTIFICATIONS, verificationStatus: DOCUMENT_VERIFICATION_STATUSES.NOT_SUBMITTED },
    ];

    const result = evaluateSupplierRiskData({
      supplier: { existingRiskFactors: {} },
      documents: docs,
      assessment: {
        delivery: { totalDeliveries: 50, onTimeDeliveries: 32, rating: 2, status: 'POOR' },
        quality: { rating: 2, totalComplaints: 6, repeatedComplaints: 3, status: 'POOR' },
        financial: { rating: 3, status: 'WATCH' },
        compliance: { rating: 2, verificationStatus: 'PARTIAL', violationCount: 1 },
      },
    });

    expect(result.highRiskFlag).toBe(true);
    expect(result.classification).toBe('HIGH');
    expect(result.score).toBeGreaterThanOrEqual(60);
    expect(result.reasons.some((r) => r.includes('GST Registration Certificate'))).toBe(true);
    expect(result.recommendations.length).toBeGreaterThanOrEqual(3);
  });

  it('validates supplier and assessment payloads cleanly', () => {
    const supplierErrs = validateSupplierPayload({ name: 'X', email: 'bad' });
    expect(supplierErrs.length).toBeGreaterThan(0);

    const assessmentErrs = validateAssessmentPayload({
      delivery: { totalDeliveries: 10, onTimeDeliveries: 12, rating: 6 },
      quality: { totalComplaints: 2, repeatedComplaints: 4, rating: 3 },
    });
    expect(assessmentErrs).toContain('On-time deliveries cannot exceed total deliveries.');
    expect(assessmentErrs).toContain('Delivery performance rating must be between 1 and 5.');
    expect(assessmentErrs).toContain('Repeated quality complaints cannot exceed total quality complaints.');
  });
});
