import {
  DOCUMENT_TYPE_METADATA,
  DOCUMENT_TYPES,
  DOCUMENT_VERIFICATION_STATUSES,
  RISK_LEVELS,
} from '../constants/domain.js';
import { Supplier } from '../models/Supplier.js';
import { SupplierDocument } from '../models/SupplierDocument.js';
import { SupplierAssessment } from '../models/SupplierAssessment.js';
import { RiskAssessment } from '../models/RiskAssessment.js';

const DOC_META_MAP = new Map(DOCUMENT_TYPE_METADATA.map((item) => [item.type, item]));

const DOC_WEIGHTS = {
  [DOCUMENT_TYPES.GST_CERTIFICATE]: { missing: 12, pending: 4, label: 'GST Registration Certificate' },
  [DOCUMENT_TYPES.BUSINESS_REGISTRATION]: { missing: 8, pending: 2, label: 'Business Registration Certificate' },
  [DOCUMENT_TYPES.BUSINESS_LICENCE]: { missing: 9, pending: 3, label: 'Business Licence' },
  [DOCUMENT_TYPES.CERTIFICATIONS]: { missing: 6, pending: 2, label: 'Required Certifications' },
};

const DOC_RECOMMENDATIONS = {
  [DOCUMENT_TYPES.GST_CERTIFICATE]: 'Submit and verify a valid GST Registration Certificate.',
  [DOCUMENT_TYPES.BUSINESS_REGISTRATION]: 'Submit and verify the Business Registration Certificate.',
  [DOCUMENT_TYPES.BUSINESS_LICENCE]: 'Upload and verify a current Business Licence.',
  [DOCUMENT_TYPES.CERTIFICATIONS]: 'Upload and verify required quality/compliance certifications.',
};

export function classifyRiskScore(score) {
  if (score <= 29) return RISK_LEVELS.LOW;
  if (score <= 59) return RISK_LEVELS.MEDIUM;
  return RISK_LEVELS.HIGH;
}

export async function refreshExpiredDocuments(supplierId) {
  const now = new Date();
  const docs = await SupplierDocument.find({ supplier: supplierId });
  const updates = [];

  for (const doc of docs) {
    if (
      doc.expiryDate &&
      new Date(doc.expiryDate) < now &&
      [DOCUMENT_VERIFICATION_STATUSES.VERIFIED, DOCUMENT_VERIFICATION_STATUSES.PENDING].includes(
        doc.verificationStatus
      )
    ) {
      doc.verificationStatus = DOCUMENT_VERIFICATION_STATUSES.EXPIRED;
      updates.push(doc.save());
    }
  }

  if (updates.length > 0) {
    await Promise.all(updates);
  }
  return SupplierDocument.find({ supplier: supplierId });
}

export function evaluateSupplierRiskData({ supplier, documents = [], assessment = null }) {
  const reasons = [];
  const recommendations = [];
  const factorBreakdown = [];
  const highRiskFlagReasons = [];
  let highRiskFlag = false;

  // 1. Documentation Risk (Max 35)
  const docByType = new Map(documents.map((d) => [d.documentType, d]));
  let documentationScore = 0;
  let verifiedMandatoryCount = 0;
  let mandatoryTotal = 0;

  for (const meta of DOCUMENT_TYPE_METADATA) {
    if (meta.isMandatory) mandatoryTotal += 1;
    const doc = docByType.get(meta.type);
    const weight = DOC_WEIGHTS[meta.type];
    const status = doc?.verificationStatus || DOCUMENT_VERIFICATION_STATUSES.NOT_SUBMITTED;

    if (status === DOCUMENT_VERIFICATION_STATUSES.VERIFIED) {
      if (meta.isMandatory) verifiedMandatoryCount += 1;
      continue;
    }

    if (status === DOCUMENT_VERIFICATION_STATUSES.PENDING) {
      documentationScore += weight.pending;
      reasons.push(`${weight.label} is submitted and pending verification.`);
      recommendations.push(`Complete authorized verification for ${weight.label}.`);
      factorBreakdown.push({
        code: `DOC_PENDING_${meta.type}`,
        category: 'documentation',
        label: `${weight.label} pending verification`,
        points: weight.pending,
        severity: 'MEDIUM',
        detail: 'Submitted document has not yet been verified by a procurement manager.',
      });
      if (meta.isMandatory) {
        highRiskFlag = true;
        highRiskFlagReasons.push(`${weight.label} is not yet verified.`);
      }
    } else if (status === DOCUMENT_VERIFICATION_STATUSES.REJECTED) {
      documentationScore += weight.missing;
      const reasonDetail = doc?.rejectionReason ? ` (${doc.rejectionReason})` : '';
      reasons.push(`${weight.label} was rejected${reasonDetail}.`);
      recommendations.push(`Re-submit a valid ${weight.label}.`);
      factorBreakdown.push({
        code: `DOC_REJECTED_${meta.type}`,
        category: 'documentation',
        label: `${weight.label} rejected`,
        points: weight.missing,
        severity: 'HIGH',
        detail: doc?.rejectionReason || 'Rejected during verification review.',
      });
      if (meta.isMandatory) {
        highRiskFlag = true;
        highRiskFlagReasons.push(`${weight.label} was rejected.`);
      }
    } else if (status === DOCUMENT_VERIFICATION_STATUSES.EXPIRED) {
      documentationScore += weight.missing;
      reasons.push(`${weight.label} has expired.`);
      recommendations.push(`Renew and upload an updated ${weight.label}.`);
      factorBreakdown.push({
        code: `DOC_EXPIRED_${meta.type}`,
        category: 'documentation',
        label: `${weight.label} expired`,
        points: weight.missing,
        severity: 'HIGH',
        detail: 'Document expiry date has passed.',
      });
      if (meta.isMandatory) {
        highRiskFlag = true;
        highRiskFlagReasons.push(`${weight.label} is expired.`);
      }
    } else {
      // NOT_SUBMITTED
      documentationScore += weight.missing;
      reasons.push(`${weight.label} is missing.`);
      recommendations.push(DOC_RECOMMENDATIONS[meta.type]);
      factorBreakdown.push({
        code: `DOC_MISSING_${meta.type}`,
        category: 'documentation',
        label: `${weight.label} missing`,
        points: weight.missing,
        severity: 'HIGH',
        detail: 'Mandatory compliance document has not been uploaded.',
      });
      if (meta.isMandatory) {
        highRiskFlag = true;
        highRiskFlagReasons.push(`Missing mandatory ${weight.label}.`);
      }
    }
  }

  documentationScore = Math.min(35, documentationScore);
  const mandatoryDocsCompleted = verifiedMandatoryCount === mandatoryTotal;

  // 2. Delivery Capability Risk (Max 20)
  let deliveryScore = 0;
  let deliverySummary = 'Delivery performance meets target SLA.';
  const delivery = assessment?.delivery;

  if (!delivery || (delivery.status === 'NOT_ASSESSED' && delivery.totalDeliveries === 0)) {
    deliveryScore = 6;
    deliverySummary = 'Delivery capability has not been assessed yet.';
    reasons.push('Delivery capability assessment is incomplete.');
    recommendations.push('Record historical delivery data and assign a delivery capability rating.');
    factorBreakdown.push({
      code: 'DELIVERY_NOT_ASSESSED',
      category: 'delivery',
      label: 'Delivery capability unassessed',
      points: 6,
      severity: 'MEDIUM',
      detail: 'No delivery metrics recorded yet.',
    });
  } else {
    const onTimePct =
      delivery.totalDeliveries > 0
        ? Math.round((delivery.onTimeDeliveries / delivery.totalDeliveries) * 1000) / 10
        : Number(delivery.onTimePercentage || 0);

    let onTimePts = 0;
    if (delivery.totalDeliveries > 0) {
      if (onTimePct < 70) {
        onTimePts = 14;
        reasons.push(`Poor delivery performance (${onTimePct}% on-time delivery rate).`);
        recommendations.push('Establish a delivery recovery plan to raise on-time delivery above 90%.');
      } else if (onTimePct < 85) {
        onTimePts = 9;
        reasons.push(`Below-target delivery performance (${onTimePct}% on-time delivery rate).`);
        recommendations.push('Monitor lead times and address recurring shipment delays.');
      } else if (onTimePct < 95) {
        onTimePts = 4;
        reasons.push(`Moderate delivery delays observed (${onTimePct}% on-time delivery rate).`);
        recommendations.push('Optimize dispatch scheduling to achieve >= 95% on-time delivery.');
      }
    }

    let ratingPts = 0;
    if (delivery.rating <= 2) {
      ratingPts = 6;
      reasons.push(`Low delivery capability rating (${delivery.rating}/5).`);
      if (!recommendations.some((r) => r.includes('delivery'))) {
        recommendations.push('Improve delivery reliability and logistics SLAs.');
      }
    } else if (delivery.rating === 3) {
      ratingPts = 3;
    }

    deliveryScore = Math.min(20, onTimePts + ratingPts);
    deliverySummary =
      deliveryScore === 0
        ? `Strong delivery performance (${onTimePct}% on-time, ${delivery.rating}/5 rating).`
        : `Delivery risk driven by ${onTimePct}% on-time rate and ${delivery.rating}/5 rating.`;

    if (deliveryScore > 0) {
      factorBreakdown.push({
        code: 'DELIVERY_PERFORMANCE',
        category: 'delivery',
        label: 'Delivery SLA & rating impact',
        points: deliveryScore,
        severity: deliveryScore >= 12 ? 'HIGH' : 'MEDIUM',
        detail: `On-time: ${onTimePct}%, Rating: ${delivery.rating}/5.`,
      });
    }
  }

  // 3. Quality Assessment Risk (Max 20)
  let qualityScore = 0;
  let qualitySummary = 'Quality standards verified with minimal complaints.';
  const quality = assessment?.quality;

  if (!quality || quality.status === 'NOT_ASSESSED') {
    qualityScore = 4;
    qualitySummary = 'Quality performance has not been evaluated yet.';
    reasons.push('Supplier quality assessment is pending.');
    recommendations.push('Complete supplier quality audit and defect complaint review.');
    factorBreakdown.push({
      code: 'QUALITY_NOT_ASSESSED',
      category: 'quality',
      label: 'Quality assessment unassessed',
      points: 4,
      severity: 'MEDIUM',
      detail: 'No quality evaluation recorded.',
    });
  } else {
    let qRatingPts = 0;
    if (quality.rating === 1) qRatingPts = 9;
    else if (quality.rating === 2) qRatingPts = 7;
    else if (quality.rating === 3) qRatingPts = 4;

    if (quality.rating <= 2) {
      reasons.push(`Low quality assessment rating (${quality.rating}/5).`);
      recommendations.push('Implement corrective and preventive action (CAPA) for product quality.');
    }

    let repeatedPts = 0;
    if (quality.repeatedComplaints >= 3) {
      repeatedPts = 8;
      reasons.push(`High volume of repeated quality complaints (${quality.repeatedComplaints} repeated).`);
      recommendations.push('Resolve repeated quality complaints and enforce incoming batch inspection.');
    } else if (quality.repeatedComplaints >= 1) {
      repeatedPts = 5;
      reasons.push(`Repeated quality complaints reported (${quality.repeatedComplaints} repeated).`);
      recommendations.push('Resolve repeated quality complaints with root-cause analysis.');
    }

    let totalComplaintPts = 0;
    if (quality.totalComplaints >= 5) {
      totalComplaintPts = 3;
      reasons.push(`Elevated total quality complaints (${quality.totalComplaints} recorded).`);
    } else if (quality.totalComplaints >= 2) {
      totalComplaintPts = 1;
    }

    qualityScore = Math.min(20, qRatingPts + repeatedPts + totalComplaintPts);
    qualitySummary =
      qualityScore === 0
        ? `Strong quality record (${quality.rating}/5 rating, ${quality.totalComplaints} complaints).`
        : `Quality rating ${quality.rating}/5 with ${quality.repeatedComplaints} repeated and ${quality.totalComplaints} total complaints.`;

    if (qualityScore > 0) {
      factorBreakdown.push({
        code: 'QUALITY_PERFORMANCE',
        category: 'quality',
        label: 'Quality rating & complaints',
        points: qualityScore,
        severity: qualityScore >= 12 ? 'HIGH' : 'MEDIUM',
        detail: qualitySummary,
      });
    }
  }

  // 4. Financial Stability Risk (Max 15)
  let financialScore = 0;
  let financialSummary = 'Financial profile indicates strong stability.';
  const financial = assessment?.financial;

  if (!financial || financial.status === 'NOT_ASSESSED') {
    financialScore = 5;
    financialSummary = 'Financial stability has not been assessed yet.';
    reasons.push('Financial stability review is incomplete.');
    recommendations.push('Evaluate supplier financial stability and credit standing.');
    factorBreakdown.push({
      code: 'FINANCIAL_NOT_ASSESSED',
      category: 'financial',
      label: 'Financial stability unassessed',
      points: 5,
      severity: 'MEDIUM',
      detail: 'No financial rating recorded.',
    });
  } else {
    const statusMap = {
      CRITICAL: 15,
      UNSTABLE: 12,
      WATCH: 7,
      STABLE: 2,
      STRONG: 0,
    };
    financialScore = statusMap[financial.status] ?? 4;
    if (financial.rating <= 2 && financialScore < 10) {
      financialScore = 10;
    }
    financialScore = Math.min(15, financialScore);

    if (financial.status === 'CRITICAL' || financial.status === 'UNSTABLE') {
      reasons.push(`Financial instability detected (status: ${financial.status}, rating: ${financial.rating}/5).`);
      recommendations.push('Require financial guarantees, audited statements, or dual-sourcing mitigation.');
    } else if (financial.status === 'WATCH' || financial.rating <= 2) {
      reasons.push(`Financial watch condition (status: ${financial.status}, rating: ${financial.rating}/5).`);
      recommendations.push('Monitor supplier liquidity and credit health quarterly.');
    }

    financialSummary =
      financialScore === 0
        ? `Financially strong (${financial.rating}/5 rating).`
        : `Financial status ${financial.status} (${financial.rating}/5 rating).`;

    if (financialScore > 0) {
      factorBreakdown.push({
        code: 'FINANCIAL_STABILITY',
        category: 'financial',
        label: 'Financial stability assessment',
        points: financialScore,
        severity: financialScore >= 10 ? 'HIGH' : 'MEDIUM',
        detail: financialSummary,
      });
    }
  }

  // 5. Compliance Risk (Max 10)
  let complianceScore = 0;
  let complianceSummary = 'Compliance verification completed with no violations.';
  const compliance = assessment?.compliance;

  if (!compliance) {
    complianceScore = 4;
    complianceSummary = 'Compliance status is pending verification.';
    reasons.push('Incomplete compliance verification.');
    recommendations.push('Complete compliance verification checklist and document checks.');
    factorBreakdown.push({
      code: 'COMPLIANCE_PENDING',
      category: 'compliance',
      label: 'Compliance pending',
      points: 4,
      severity: 'MEDIUM',
      detail: 'Compliance assessment record not yet completed.',
    });
  } else {
    const statusPts = {
      NON_COMPLIANT: 10,
      PARTIAL: 6,
      PENDING: 4,
      VERIFIED: 0,
    };
    complianceScore = statusPts[compliance.verificationStatus] ?? 4;

    if (compliance.violationCount > 0) {
      complianceScore = Math.min(10, complianceScore + compliance.violationCount * 3);
      reasons.push(`Compliance violations recorded (${compliance.violationCount} violation(s)).`);
      recommendations.push('Resolve all open compliance violations before approval.');
    }

    if (compliance.verificationStatus === 'NON_COMPLIANT') {
      reasons.push('Supplier marked as non-compliant in compliance review.');
      recommendations.push('Remediate regulatory and policy compliance gaps.');
    } else if (compliance.verificationStatus === 'PARTIAL' || !mandatoryDocsCompleted) {
      if (!reasons.some((r) => r.includes('compliance'))) {
        reasons.push('Incomplete compliance documentation or partial verification.');
      }
      if (!recommendations.some((r) => r.includes('compliance'))) {
        recommendations.push('Complete all mandatory compliance documentation.');
      }
      if (complianceScore < 4 && !mandatoryDocsCompleted) {
        complianceScore = Math.min(10, complianceScore + 4);
      }
    }

    if (compliance.rating <= 2 && complianceScore < 6) {
      complianceScore = 6;
      reasons.push(`Low compliance rating (${compliance.rating}/5).`);
    }

    complianceSummary =
      complianceScore === 0
        ? `Compliance verified (${compliance.rating}/5 rating).`
        : `Compliance status ${compliance.verificationStatus} (${compliance.rating}/5 rating, ${compliance.violationCount || 0} violations).`;

    if (complianceScore > 0) {
      factorBreakdown.push({
        code: 'COMPLIANCE_STATUS',
        category: 'compliance',
        label: 'Compliance & documentation status',
        points: complianceScore,
        severity: complianceScore >= 7 ? 'HIGH' : 'MEDIUM',
        detail: complianceSummary,
      });
    }
  }

  // 6. Existing / Contextual Risk Factors (Max 10, contributes to total capped at 100)
  let contextualScore = 0;
  const ctxFactors = supplier?.existingRiskFactors || {};
  const ctxDetails = [];

  if (ctxFactors.sanctionsWatchlist) {
    contextualScore += 10;
    highRiskFlag = true;
    highRiskFlagReasons.push('Supplier flagged on sanctions/adverse watchlist.');
    reasons.push('Supplier matched an adverse sanctions or regulatory watchlist flag.');
    recommendations.push('Escalate immediately to legal and compliance before any procurement engagement.');
    ctxDetails.push('Sanctions/watchlist flag');
  }
  if (ctxFactors.singleSourceDependency) {
    contextualScore += 4;
    reasons.push('Single-source dependency risk identified.');
    recommendations.push('Qualify a secondary backup supplier to mitigate supply concentration.');
    ctxDetails.push('Single-source dependency');
  }
  if (ctxFactors.geopoliticalRisk) {
    contextualScore += 3;
    reasons.push('Regional/geopolitical supply chain exposure noted.');
    recommendations.push('Increase safety stock or diversify regional sourcing.');
    ctxDetails.push('Geopolitical exposure');
  }
  contextualScore = Math.min(10, contextualScore);
  const contextualSummary =
    ctxDetails.length > 0 ? `Active risk flags: ${ctxDetails.join(', ')}.` : 'No supplemental supply chain risk flags.';

  if (contextualScore > 0) {
    factorBreakdown.push({
      code: 'CONTEXTUAL_FACTORS',
      category: 'contextual',
      label: 'Supply chain risk factors',
      points: contextualScore,
      severity: contextualScore >= 7 ? 'HIGH' : 'MEDIUM',
      detail: contextualSummary,
    });
  }

  const rawTotal =
    documentationScore +
    deliveryScore +
    qualityScore +
    financialScore +
    complianceScore +
    contextualScore;

  const score = Math.max(0, Math.min(100, Math.round(rawTotal)));
  const classification = classifyRiskScore(score);

  if (reasons.length === 0) {
    reasons.push('All mandatory documents are verified and operational metrics are within low-risk thresholds.');
  }
  if (recommendations.length === 0) {
    recommendations.push('Maintain periodic annual document renewal and quarterly SLA reviews.');
  }

  // Deduplicate reasons & recommendations preserving order
  const uniqueReasons = [...new Set(reasons)];
  const uniqueRecommendations = [...new Set(recommendations)];
  const uniqueHighRiskFlagReasons = [...new Set(highRiskFlagReasons)];

  return {
    score,
    classification,
    highRiskFlag,
    highRiskFlagReasons: uniqueHighRiskFlagReasons,
    mandatoryDocsCompleted,
    categories: {
      documentation: {
        score: documentationScore,
        maxScore: 35,
        status: documentationScore === 0 ? 'VERIFIED' : documentationScore >= 15 ? 'HIGH_RISK' : 'ATTENTION',
        summary: `${verifiedMandatoryCount}/${mandatoryTotal} mandatory documents verified.`,
      },
      delivery: {
        score: deliveryScore,
        maxScore: 20,
        status: deliveryScore >= 12 ? 'HIGH_RISK' : deliveryScore >= 6 ? 'ATTENTION' : 'GOOD',
        summary: deliverySummary,
      },
      quality: {
        score: qualityScore,
        maxScore: 20,
        status: qualityScore >= 12 ? 'HIGH_RISK' : qualityScore >= 5 ? 'ATTENTION' : 'GOOD',
        summary: qualitySummary,
      },
      financial: {
        score: financialScore,
        maxScore: 15,
        status: financialScore >= 10 ? 'HIGH_RISK' : financialScore >= 5 ? 'ATTENTION' : 'GOOD',
        summary: financialSummary,
      },
      compliance: {
        score: complianceScore,
        maxScore: 10,
        status: complianceScore >= 7 ? 'HIGH_RISK' : complianceScore >= 4 ? 'ATTENTION' : 'GOOD',
        summary: complianceSummary,
      },
      contextual: {
        score: contextualScore,
        maxScore: 10,
        status: contextualScore >= 7 ? 'HIGH_RISK' : contextualScore > 0 ? 'ATTENTION' : 'CLEAR',
        summary: contextualSummary,
      },
    },
    reasons: uniqueReasons,
    recommendations: uniqueRecommendations,
    factorBreakdown,
  };
}

export async function recalculateSupplierRisk(supplierId, triggerEvent, userId = null) {
  const supplier = await Supplier.findById(supplierId);
  if (!supplier) {
    const err = new Error('Supplier not found');
    err.statusCode = 404;
    throw err;
  }

  const documents = await refreshExpiredDocuments(supplierId);
  let assessment = await SupplierAssessment.findOne({ supplier: supplierId });

  const evaluation = evaluateSupplierRiskData({ supplier, documents, assessment });

  if (assessment && assessment.compliance.mandatoryDocsCompleted !== evaluation.mandatoryDocsCompleted) {
    assessment.compliance.mandatoryDocsCompleted = evaluation.mandatoryDocsCompleted;
    await assessment.save();
  }

  supplier.currentRiskScore = evaluation.score;
  supplier.currentRiskLevel = evaluation.classification;
  supplier.highRiskFlag = evaluation.highRiskFlag;
  supplier.highRiskFlagReasons = evaluation.highRiskFlagReasons;
  supplier.mandatoryDocsCompleted = evaluation.mandatoryDocsCompleted;
  supplier.lastRiskAssessedAt = new Date();
  await supplier.save();

  const riskRecord = await RiskAssessment.create({
    supplier: supplier._id,
    score: evaluation.score,
    classification: evaluation.classification,
    highRiskFlag: evaluation.highRiskFlag,
    highRiskFlagReasons: evaluation.highRiskFlagReasons,
    triggerEvent,
    calculatedBy: userId,
    categories: evaluation.categories,
    reasons: evaluation.reasons,
    recommendations: evaluation.recommendations,
    factorBreakdown: evaluation.factorBreakdown,
    assessedAt: new Date(),
  });

  return { supplier, riskRecord, evaluation, docMetaMap: DOC_META_MAP };
}
