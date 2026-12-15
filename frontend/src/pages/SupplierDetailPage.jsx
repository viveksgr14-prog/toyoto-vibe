import React, { useCallback, useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import {
  ArrowLeft,
  ShieldAlert,
  RefreshCw,
  FileCheck,
  Upload,
  Download,
  CheckCircle2,
  XCircle,
  Clock,
  ClipboardCheck,
  History,
  AlertTriangle,
  ThumbsUp,
  ThumbsDown,
  FilePlus2,
} from 'lucide-react';
import api from '../api/client';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import ConfirmDialog from '../components/ConfirmDialog';
import {
  ApprovalStatusBadge,
  DocStatusBadge,
  HighRiskFlagBadge,
  RiskBadge,
} from '../components/StatusBadges';

const TABS = [
  { id: 'risk', label: 'Risk Intelligence', icon: ShieldAlert },
  { id: 'documents', label: 'Document Verification', icon: FileCheck },
  { id: 'assessment', label: 'Supplier Assessment', icon: ClipboardCheck },
  { id: 'approval', label: 'Approval Workflow', icon: History },
];

export default function SupplierDetailPage() {
  const { id } = useParams();
  const { user } = useAuth();
  const { showToast } = useToast();

  const [activeTab, setActiveTab] = useState('risk');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [supplier, setSupplier] = useState(null);
  const [documents, setDocuments] = useState([]);
  const [latestRisk, setLatestRisk] = useState(null);
  const [riskHistory, setRiskHistory] = useState([]);
  const [approvalHistory, setApprovalHistory] = useState([]);

  // Document upload modal state
  const [uploadTarget, setUploadTarget] = useState(null);
  const [uploadFile, setUploadFile] = useState(null);
  const [uploadDocNumber, setUploadDocNumber] = useState('');
  const [uploadExpiryDate, setUploadExpiryDate] = useState('');
  const [uploadNotes, setUploadNotes] = useState('');
  const [uploading, setUploading] = useState(false);

  // Document reject modal state
  const [rejectDocTarget, setRejectDocTarget] = useState(null);
  const [docRejectionReason, setDocRejectionReason] = useState('');

  // Assessment form state
  const [assessmentForm, setAssessmentForm] = useState({
    delivery: { totalDeliveries: 0, onTimeDeliveries: 0, rating: 3 },
    quality: { rating: 3, totalComplaints: 0, repeatedComplaints: 0 },
    financial: { rating: 3, status: 'NOT_ASSESSED', notes: '' },
    compliance: { rating: 3, verificationStatus: 'PENDING', violationCount: 0, notes: '' },
  });
  const [savingAssessment, setSavingAssessment] = useState(false);

  // Supplemental risk factors form state
  const [riskFactorsForm, setRiskFactorsForm] = useState({
    singleSourceDependency: false,
    geopoliticalRisk: false,
    sanctionsWatchlist: false,
    notes: '',
  });
  const [savingFactors, setSavingFactors] = useState(false);

  // Approval workflow state
  const [approvalReason, setApprovalReason] = useState('');
  const [requestedDocsText, setRequestedDocsText] = useState('');
  const [exceptionMode, setExceptionMode] = useState(false);
  const [exceptionReason, setExceptionReason] = useState('');
  const [processingApproval, setProcessingApproval] = useState(false);

  // Reusable confirm dialog
  const [confirmDialog, setConfirmDialog] = useState({
    open: false,
    title: '',
    message: '',
    variant: 'primary',
    confirmLabel: 'Confirm',
    onConfirm: null,
  });
  const [confirmLoading, setConfirmLoading] = useState(false);

  const loadSupplierDetail = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await api.get(`/suppliers/${id}`);
      const data = res.data;
      setSupplier(data.supplier);
      setDocuments(data.documents || []);
      setLatestRisk(data.latestRiskAssessment);
      setRiskHistory(data.riskHistory || []);
      setApprovalHistory(data.approvalHistory || []);

      if (data.assessment) {
        setAssessmentForm({
          delivery: {
            totalDeliveries: data.assessment.delivery?.totalDeliveries ?? 0,
            onTimeDeliveries: data.assessment.delivery?.onTimeDeliveries ?? 0,
            rating: data.assessment.delivery?.rating ?? 3,
          },
          quality: {
            rating: data.assessment.quality?.rating ?? 3,
            totalComplaints: data.assessment.quality?.totalComplaints ?? 0,
            repeatedComplaints: data.assessment.quality?.repeatedComplaints ?? 0,
          },
          financial: {
            rating: data.assessment.financial?.rating ?? 3,
            status: data.assessment.financial?.status ?? 'NOT_ASSESSED',
            notes: data.assessment.financial?.notes ?? '',
          },
          compliance: {
            rating: data.assessment.compliance?.rating ?? 3,
            verificationStatus: data.assessment.compliance?.verificationStatus ?? 'PENDING',
            violationCount: data.assessment.compliance?.violationCount ?? 0,
            notes: data.assessment.compliance?.notes ?? '',
          },
        });
      }

      if (data.supplier?.existingRiskFactors) {
        setRiskFactorsForm({
          singleSourceDependency: Boolean(data.supplier.existingRiskFactors.singleSourceDependency),
          geopoliticalRisk: Boolean(data.supplier.existingRiskFactors.geopoliticalRisk),
          sanctionsWatchlist: Boolean(data.supplier.existingRiskFactors.sanctionsWatchlist),
          notes: data.supplier.existingRiskFactors.notes || '',
        });
      }
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to load supplier profile.');
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    loadSupplierDetail();
  }, [loadSupplierDetail]);

  async function handleRecalculateRisk() {
    try {
      await api.post(`/suppliers/${id}/risk/recalculate`);
      showToast('Risk assessment recalculated and logged to history.', 'success');
      await loadSupplierDetail();
    } catch (err) {
      showToast(err.response?.data?.message || 'Recalculation failed.', 'error');
    }
  }

  async function handleUploadSubmit(e) {
    e.preventDefault();
    if (!uploadTarget || !uploadFile) {
      showToast('Please select a PDF or image file to upload.', 'error');
      return;
    }

    const formData = new FormData();
    formData.append('document', uploadFile);
    if (uploadDocNumber.trim()) formData.append('documentNumber', uploadDocNumber.trim());
    if (uploadExpiryDate) formData.append('expiryDate', uploadExpiryDate);
    if (uploadNotes.trim()) formData.append('notes', uploadNotes.trim());

    setUploading(true);
    try {
      await api.post(`/suppliers/${id}/documents/${uploadTarget.documentType}/upload`, formData, {
        headers: { 'Content-Type': 'multipart/form-data' },
      });
      showToast(`${uploadTarget.label} uploaded and queued for verification.`, 'success');
      setUploadTarget(null);
      setUploadFile(null);
      setUploadDocNumber('');
      setUploadExpiryDate('');
      setUploadNotes('');
      await loadSupplierDetail();
    } catch (err) {
      showToast(err.response?.data?.message || 'Document upload failed.', 'error');
    } finally {
      setUploading(false);
    }
  }

  function promptVerifyDocument(doc) {
    setConfirmDialog({
      open: true,
      title: `Verify ${doc.label}`,
      message: `Confirm that you have reviewed the submitted ${doc.label} (${doc.originalName || 'uploaded file'}) and officially verify its authenticity?`,
      variant: 'primary',
      confirmLabel: 'Officially Verify',
      onConfirm: async () => {
        setConfirmLoading(true);
        try {
          await api.patch(`/suppliers/${id}/documents/${doc.documentType}/verify`, {
            status: 'VERIFIED',
          });
          showToast(`${doc.label} officially verified.`, 'success');
          await loadSupplierDetail();
        } catch (err) {
          showToast(err.response?.data?.message || 'Verification failed.', 'error');
        } finally {
          setConfirmLoading(false);
          setConfirmDialog((prev) => ({ ...prev, open: false }));
        }
      },
    });
  }

  function promptMarkExpired(doc) {
    setConfirmDialog({
      open: true,
      title: `Mark ${doc.label} Expired`,
      message: `Flag ${doc.label} as EXPIRED? This will immediately elevate the supplier's risk score.`,
      variant: 'warning',
      confirmLabel: 'Mark Expired',
      onConfirm: async () => {
        setConfirmLoading(true);
        try {
          await api.patch(`/suppliers/${id}/documents/${doc.documentType}/verify`, {
            status: 'EXPIRED',
          });
          showToast(`${doc.label} marked as expired.`, 'success');
          await loadSupplierDetail();
        } catch (err) {
          showToast(err.response?.data?.message || 'Action failed.', 'error');
        } finally {
          setConfirmLoading(false);
          setConfirmDialog((prev) => ({ ...prev, open: false }));
        }
      },
    });
  }

  async function handleRejectDocSubmit(e) {
    e.preventDefault();
    if (!docRejectionReason.trim()) {
      showToast('Please enter a rejection reason.', 'error');
      return;
    }
    try {
      await api.patch(`/suppliers/${id}/documents/${rejectDocTarget.documentType}/verify`, {
        status: 'REJECTED',
        rejectionReason: docRejectionReason.trim(),
      });
      showToast(`${rejectDocTarget.label} marked as rejected.`, 'success');
      setRejectDocTarget(null);
      setDocRejectionReason('');
      await loadSupplierDetail();
    } catch (err) {
      showToast(err.response?.data?.message || 'Failed to reject document.', 'error');
    }
  }

  async function handleDownloadDocument(doc) {
    try {
      const res = await api.get(`/suppliers/${id}/documents/${doc.documentType}/download`, {
        responseType: 'blob',
      });
      const url = window.URL.createObjectURL(res.data);
      window.open(url, '_blank', 'noopener,noreferrer');
      setTimeout(() => window.URL.revokeObjectURL(url), 60000);
    } catch (err) {
      showToast(
        err.response?.data?.message || 'Unable to access document file (no file uploaded on disk).',
        'error'
      );
    }
  }

  async function handleSaveAssessment(e) {
    e.preventDefault();
    const { delivery, quality } = assessmentForm;
    if (Number(delivery.onTimeDeliveries) > Number(delivery.totalDeliveries)) {
      showToast('On-time deliveries cannot exceed total deliveries.', 'error');
      return;
    }
    if (Number(quality.repeatedComplaints) > Number(quality.totalComplaints)) {
      showToast('Repeated quality complaints cannot exceed total complaints.', 'error');
      return;
    }

    setSavingAssessment(true);
    try {
      await api.put(`/suppliers/${id}/assessment`, {
        delivery: {
          totalDeliveries: Number(delivery.totalDeliveries),
          onTimeDeliveries: Number(delivery.onTimeDeliveries),
          rating: Number(delivery.rating),
        },
        quality: {
          rating: Number(quality.rating),
          totalComplaints: Number(quality.totalComplaints),
          repeatedComplaints: Number(quality.repeatedComplaints),
        },
        financial: {
          rating: Number(assessmentForm.financial.rating),
          status: assessmentForm.financial.status,
          notes: assessmentForm.financial.notes,
        },
        compliance: {
          rating: Number(assessmentForm.compliance.rating),
          verificationStatus: assessmentForm.compliance.verificationStatus,
          violationCount: Number(assessmentForm.compliance.violationCount),
          notes: assessmentForm.compliance.notes,
        },
      });
      showToast('Supplier assessment saved and risk score recalculated.', 'success');
      await loadSupplierDetail();
    } catch (err) {
      showToast(err.response?.data?.message || 'Failed to save assessment.', 'error');
    } finally {
      setSavingAssessment(false);
    }
  }

  async function handleSaveRiskFactors(e) {
    e.preventDefault();
    setSavingFactors(true);
    try {
      await api.patch(`/suppliers/${id}`, {
        existingRiskFactors: riskFactorsForm,
      });
      showToast('Supply chain risk factors updated and score recalculated.', 'success');
      await loadSupplierDetail();
    } catch (err) {
      showToast(err.response?.data?.message || 'Failed to update risk factors.', 'error');
    } finally {
      setSavingFactors(false);
    }
  }

  function triggerApprovalAction(actionType) {
    if (actionType === 'REJECT' && !approvalReason.trim()) {
      showToast('Provide a rejection reason before rejecting a supplier.', 'error');
      return;
    }
    if (
      actionType === 'REQUEST_DOCUMENTS' &&
      !approvalReason.trim() &&
      !requestedDocsText.trim()
    ) {
      showToast('Specify requested documents or notes before sending request.', 'error');
      return;
    }
    if (actionType === 'APPROVE' && exceptionMode && !exceptionReason.trim()) {
      showToast('Provide an exception justification to approve with incomplete requirements.', 'error');
      return;
    }

    const titles = {
      START_REVIEW: 'Move Supplier to Under Review',
      APPROVE: exceptionMode ? 'Grant Exception Approval' : 'Approve Supplier',
      REJECT: 'Reject Supplier',
      REQUEST_DOCUMENTS: 'Request Additional Documents',
    };
    const messages = {
      START_REVIEW: `Transition ${supplier.name} to UNDER_REVIEW status?`,
      APPROVE: exceptionMode
        ? `Grant an authorized Administrator exception to approve ${supplier.name} despite incomplete mandatory requirements?`
        : `Approve ${supplier.name} for active procurement engagement?`,
      REJECT: `Reject ${supplier.name}? Reason: "${approvalReason.trim()}"`,
      REQUEST_DOCUMENTS: `Change ${supplier.name} status to DOCUMENTS_REQUIRED and log the document request?`,
    };

    setConfirmDialog({
      open: true,
      title: titles[actionType],
      message: messages[actionType],
      variant: actionType === 'REJECT' ? 'danger' : actionType === 'APPROVE' ? 'primary' : 'warning',
      confirmLabel:
        actionType === 'APPROVE'
          ? 'Approve'
          : actionType === 'REJECT'
          ? 'Reject'
          : 'Confirm',
      onConfirm: async () => {
        setConfirmLoading(true);
        setProcessingApproval(true);
        try {
          await api.post(`/suppliers/${id}/approval`, {
            action: actionType,
            reason: approvalReason.trim(),
            additionalDocumentRequirements: requestedDocsText
              .split(',')
              .map((s) => s.trim())
              .filter(Boolean),
            exceptionGranted: actionType === 'APPROVE' && exceptionMode,
            exceptionReason: exceptionReason.trim(),
          });
          showToast('Supplier workflow status updated and logged.', 'success');
          setApprovalReason('');
          setRequestedDocsText('');
          setExceptionMode(false);
          setExceptionReason('');
          await loadSupplierDetail();
        } catch (err) {
          showToast(err.response?.data?.message || 'Workflow action failed.', 'error');
        } finally {
          setConfirmLoading(false);
          setProcessingApproval(false);
          setConfirmDialog((prev) => ({ ...prev, open: false }));
        }
      },
    });
  }

  if (loading) {
    return (
      <div className="py-20 flex items-center justify-center text-sm text-slate-500 gap-3">
        <span className="h-5 w-5 animate-spin rounded-full border-2 border-blue-600 border-t-transparent" />
        Loading supplier due diligence dossier...
      </div>
    );
  }

  if (error || !supplier) {
    return (
      <div className="rounded-2xl border border-rose-200 bg-rose-50 p-6 text-rose-900">
        <p className="font-semibold">Unable to open supplier profile</p>
        <p className="text-sm mt-1">{error || 'Supplier not found.'}</p>
        <Link
          to="/suppliers"
          className="mt-4 inline-block rounded-lg bg-rose-600 px-4 py-2 text-xs font-semibold text-white"
        >
          Back to Directory
        </Link>
      </div>
    );
  }

  const totalDel = Number(assessmentForm.delivery.totalDeliveries || 0);
  const onTimeDel = Number(assessmentForm.delivery.onTimeDeliveries || 0);
  const delayedDel = Math.max(0, totalDel - onTimeDel);
  const onTimePct = totalDel > 0 ? Math.round((onTimeDel / totalDel) * 1000) / 10 : 0;

  return (
    <div className="space-y-6">
      {/* Breadcrumb & Header Card */}
      <div>
        <Link
          to="/suppliers"
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-500 hover:text-slate-900 mb-3"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          Back to Suppliers Directory
        </Link>

        <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
          <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
            <div className="space-y-1.5">
              <div className="flex items-center gap-2.5 flex-wrap">
                <h2 className="text-2xl font-bold text-slate-900">{supplier.name}</h2>
                <ApprovalStatusBadge status={supplier.approvalStatus} />
                <RiskBadge level={supplier.currentRiskLevel} score={supplier.currentRiskScore} />
                {supplier.highRiskFlag && <HighRiskFlagBadge />}
              </div>
              <p className="text-xs text-slate-500">
                Reg No: <span className="font-semibold text-slate-700">{supplier.registrationNumber}</span> ·{' '}
                {supplier.category} · {supplier.location}
              </p>
              <p className="text-xs text-slate-500">
                Contact: {supplier.contactPerson} ({supplier.email} · {supplier.phone}) · Address: {supplier.address}
              </p>
            </div>

            <div className="flex items-center gap-2.5 shrink-0">
              <button
                type="button"
                onClick={handleRecalculateRisk}
                className="inline-flex items-center gap-2 rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
              >
                <RefreshCw className="h-3.5 w-3.5" />
                Recalculate Risk
              </button>
            </div>
          </div>

          {supplier.highRiskFlag && supplier.highRiskFlagReasons?.length > 0 && (
            <div className="mt-4 rounded-xl border border-rose-200 bg-rose-50 p-3.5 flex items-start gap-2.5">
              <AlertTriangle className="h-4 w-4 text-rose-600 shrink-0 mt-0.5" />
              <div className="text-xs text-rose-900">
                <span className="font-semibold">High-Risk Compliance Alert: </span>
                {supplier.highRiskFlagReasons.join(' ')}
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Section Tabs */}
      <div className="flex gap-2 overflow-x-auto border-b border-slate-200 pb-px">
        {TABS.map((tab) => {
          const Icon = tab.icon;
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={`inline-flex items-center gap-2 whitespace-nowrap border-b-2 px-4 py-2.5 text-xs font-semibold transition ${
                active
                  ? 'border-blue-600 text-blue-600'
                  : 'border-transparent text-slate-500 hover:text-slate-800'
              }`}
            >
              <Icon className="h-4 w-4" />
              {tab.label}
            </button>
          );
        })}
      </div>

      {/* TAB 1: RISK INTELLIGENCE */}
      {activeTab === 'risk' && latestRisk && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            {/* Score Summary */}
            <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm flex flex-col justify-between">
              <div>
                <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                  Intelligent Risk Score
                </p>
                <div className="mt-4 flex items-baseline gap-3">
                  <span
                    className={`text-5xl font-extrabold ${
                      latestRisk.classification === 'HIGH'
                        ? 'text-rose-600'
                        : latestRisk.classification === 'MEDIUM'
                        ? 'text-amber-600'
                        : 'text-emerald-600'
                    }`}
                  >
                    {latestRisk.score}
                  </span>
                  <span className="text-sm font-medium text-slate-400">/ 100</span>
                </div>
                <div className="mt-3">
                  <RiskBadge level={latestRisk.classification} />
                </div>
                <p className="mt-3 text-xs text-slate-500">
                  Scale: Low (0–29) · Medium (30–59) · High (60–100)
                </p>
              </div>
              <div className="mt-5 pt-4 border-t border-slate-100 text-xs text-slate-500">
                Last evaluated: {new Date(latestRisk.assessedAt).toLocaleString()}
                <br />
                Trigger: <span className="font-mono text-slate-700">{latestRisk.triggerEvent}</span>
              </div>
            </div>

            {/* Category Breakdown */}
            <div className="lg:col-span-2 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
              <h3 className="text-base font-semibold text-slate-900 mb-4">
                Individual Risk Categories
              </h3>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                {Object.entries(latestRisk.categories || {}).map(([key, cat]) => {
                  const pct = Math.min(100, Math.round((cat.score / cat.maxScore) * 100));
                  const barColor =
                    pct >= 60 ? 'bg-rose-500' : pct >= 30 ? 'bg-amber-500' : 'bg-emerald-500';
                  return (
                    <div key={key} className="rounded-xl border border-slate-100 bg-slate-50/70 p-3.5">
                      <div className="flex items-center justify-between text-xs font-semibold text-slate-800 capitalize">
                        <span>{key} Risk</span>
                        <span>
                          {cat.score} / {cat.maxScore}
                        </span>
                      </div>
                      <div className="mt-2 h-2 w-full rounded-full bg-slate-200 overflow-hidden">
                        <div className={`h-full rounded-full ${barColor}`} style={{ width: `${pct}%` }} />
                      </div>
                      <p className="mt-2 text-[11px] text-slate-600">{cat.summary}</p>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>

          {/* Explainable Reasons & Recommendations */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
              <h3 className="text-base font-semibold text-slate-900 mb-3">
                Reasons for Risk Classification
              </h3>
              <ul className="space-y-2.5">
                {(latestRisk.reasons || []).map((reason, idx) => (
                  <li key={idx} className="flex items-start gap-2.5 text-sm text-slate-700">
                    <span className="mt-1.5 h-2 w-2 rounded-full bg-rose-500 shrink-0" />
                    <span>{reason}</span>
                  </li>
                ))}
              </ul>
            </div>

            <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
              <h3 className="text-base font-semibold text-slate-900 mb-3">
                Actionable Recommendations to Reduce Risk
              </h3>
              <ul className="space-y-2.5">
                {(latestRisk.recommendations || []).map((rec, idx) => (
                  <li key={idx} className="flex items-start gap-2.5 text-sm text-slate-700">
                    <CheckCircle2 className="mt-0.5 h-4 w-4 text-blue-600 shrink-0" />
                    <span>{rec}</span>
                  </li>
                ))}
              </ul>
            </div>
          </div>

          {/* Existing Supplemental Risk Factors */}
          <form
            onSubmit={handleSaveRiskFactors}
            className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm space-y-4"
          >
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-base font-semibold text-slate-900">
                  Supplemental Supply Chain Risk Indicators
                </h3>
                <p className="text-xs text-slate-500">
                  Update structural risk flags; saving automatically recalculates risk score
                </p>
              </div>
              <button
                type="submit"
                disabled={savingFactors}
                className="rounded-xl bg-slate-900 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-600 disabled:opacity-50"
              >
                {savingFactors ? 'Updating...' : 'Save Risk Flags'}
              </button>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <label className="flex items-center gap-2 rounded-xl border border-slate-200 p-3 text-xs font-medium text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={riskFactorsForm.singleSourceDependency}
                  onChange={(e) =>
                    setRiskFactorsForm((p) => ({ ...p, singleSourceDependency: e.target.checked }))
                  }
                />
                Single-source dependency
              </label>
              <label className="flex items-center gap-2 rounded-xl border border-slate-200 p-3 text-xs font-medium text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={riskFactorsForm.geopoliticalRisk}
                  onChange={(e) =>
                    setRiskFactorsForm((p) => ({ ...p, geopoliticalRisk: e.target.checked }))
                  }
                />
                Geopolitical exposure
              </label>
              <label className="flex items-center gap-2 rounded-xl border border-slate-200 p-3 text-xs font-medium text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={riskFactorsForm.sanctionsWatchlist}
                  onChange={(e) =>
                    setRiskFactorsForm((p) => ({ ...p, sanctionsWatchlist: e.target.checked }))
                  }
                />
                Adverse watchlist match
              </label>
            </div>
          </form>

          {/* Risk History */}
          <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
            <h3 className="text-base font-semibold text-slate-900 mb-4">
              Risk Assessment History
            </h3>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead>
                  <tr className="border-b border-slate-200 text-xs uppercase text-slate-500">
                    <th className="py-2.5 pr-4 font-semibold">Date & Time</th>
                    <th className="py-2.5 pr-4 font-semibold">Score & Tier</th>
                    <th className="py-2.5 pr-4 font-semibold">Trigger Event</th>
                    <th className="py-2.5 font-semibold">Primary Reason</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {riskHistory.map((item) => (
                    <tr key={item._id}>
                      <td className="py-2.5 pr-4 text-xs text-slate-500 whitespace-nowrap">
                        {new Date(item.assessedAt).toLocaleString()}
                      </td>
                      <td className="py-2.5 pr-4">
                        <RiskBadge level={item.classification} score={item.score} />
                      </td>
                      <td className="py-2.5 pr-4 text-xs font-mono text-slate-700">
                        {item.triggerEvent}
                      </td>
                      <td className="py-2.5 text-xs text-slate-600">
                        {item.reasons?.[0] || '—'}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: DOCUMENT VERIFICATION */}
      {activeTab === 'documents' && (
        <div className="space-y-4">
          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 mb-4">
              <div>
                <h3 className="text-base font-semibold text-slate-900">
                  Mandatory Compliance Documents
                </h3>
                <p className="text-xs text-slate-500">
                  Uploaded documents enter PENDING state until officially verified by an authorized manager.
                </p>
              </div>
              <span
                className={`text-xs font-semibold px-3 py-1 rounded-full ${
                  supplier.mandatoryDocsCompleted
                    ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                    : 'bg-rose-50 text-rose-700 border border-rose-200'
                }`}
              >
                {supplier.mandatoryDocsCompleted
                  ? 'All Mandatory Documents Verified'
                  : 'Incomplete Mandatory Documents'}
              </span>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {documents.map((doc) => (
                <div
                  key={doc._id}
                  className="rounded-xl border border-slate-200 p-4 flex flex-col justify-between gap-4 bg-slate-50/40"
                >
                  <div>
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <h4 className="text-sm font-semibold text-slate-900">{doc.label}</h4>
                        <p className="text-[11px] text-slate-500 font-mono">{doc.documentType}</p>
                      </div>
                      <DocStatusBadge status={doc.verificationStatus} />
                    </div>

                    <dl className="mt-3 space-y-1 text-xs text-slate-600">
                      <div className="flex justify-between">
                        <dt className="text-slate-500">Submission Status:</dt>
                        <dd className="font-medium text-slate-800">{doc.submissionStatus}</dd>
                      </div>
                      {doc.documentNumber && (
                        <div className="flex justify-between">
                          <dt className="text-slate-500">Reference No:</dt>
                          <dd className="font-mono text-slate-800">{doc.documentNumber}</dd>
                        </div>
                      )}
                      {doc.originalName && (
                        <div className="flex justify-between">
                          <dt className="text-slate-500">File:</dt>
                          <dd className="font-medium text-slate-800 truncate max-w-[180px]">
                            {doc.originalName}
                          </dd>
                        </div>
                      )}
                      {doc.verifiedBy && (
                        <div className="flex justify-between">
                          <dt className="text-slate-500">Verified By:</dt>
                          <dd className="font-medium text-slate-800">{doc.verifiedBy.name}</dd>
                        </div>
                      )}
                      {doc.verificationDate && (
                        <div className="flex justify-between">
                          <dt className="text-slate-500">Verification Date:</dt>
                          <dd>{new Date(doc.verificationDate).toLocaleDateString()}</dd>
                        </div>
                      )}
                      {doc.expiryDate && (
                        <div className="flex justify-between">
                          <dt className="text-slate-500">Expiry Date:</dt>
                          <dd
                            className={
                              new Date(doc.expiryDate) < new Date()
                                ? 'text-rose-600 font-semibold'
                                : ''
                            }
                          >
                            {new Date(doc.expiryDate).toLocaleDateString()}
                          </dd>
                        </div>
                      )}
                    </dl>

                    {doc.rejectionReason && (
                      <div className="mt-3 rounded-lg bg-rose-50 border border-rose-200 p-2 text-xs text-rose-800">
                        <span className="font-semibold">Rejection Reason: </span>
                        {doc.rejectionReason}
                      </div>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-2 pt-3 border-t border-slate-200">
                    <button
                      type="button"
                      onClick={() => {
                        setUploadTarget(doc);
                        setUploadDocNumber(doc.documentNumber || '');
                        setUploadExpiryDate(
                          doc.expiryDate ? doc.expiryDate.slice(0, 10) : ''
                        );
                        setUploadNotes(doc.notes || '');
                      }}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-blue-700"
                    >
                      <Upload className="h-3.5 w-3.5" />
                      {doc.submissionStatus === 'SUBMITTED' ? 'Re-upload' : 'Upload'}
                    </button>

                    {doc.fileName && (
                      <button
                        type="button"
                        onClick={() => handleDownloadDocument(doc)}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                      >
                        <Download className="h-3.5 w-3.5" />
                        View File
                      </button>
                    )}

                    {doc.submissionStatus === 'SUBMITTED' &&
                      doc.verificationStatus !== 'VERIFIED' && (
                        <button
                          type="button"
                          onClick={() => promptVerifyDocument(doc)}
                          className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700"
                        >
                          <CheckCircle2 className="h-3.5 w-3.5" />
                          Verify
                        </button>
                      )}

                    {doc.submissionStatus === 'SUBMITTED' &&
                      doc.verificationStatus !== 'REJECTED' && (
                        <button
                          type="button"
                          onClick={() => {
                            setRejectDocTarget(doc);
                            setDocRejectionReason('');
                          }}
                          className="inline-flex items-center gap-1.5 rounded-lg border border-rose-200 bg-rose-50 px-3 py-1.5 text-xs font-semibold text-rose-700 hover:bg-rose-100"
                        >
                          <XCircle className="h-3.5 w-3.5" />
                          Reject
                        </button>
                      )}

                    {doc.verificationStatus === 'VERIFIED' && (
                      <button
                        type="button"
                        onClick={() => promptMarkExpired(doc)}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-orange-200 bg-orange-50 px-3 py-1.5 text-xs font-semibold text-orange-700 hover:bg-orange-100"
                      >
                        <Clock className="h-3.5 w-3.5" />
                        Mark Expired
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* TAB 3: SUPPLIER ASSESSMENT */}
      {activeTab === 'assessment' && (
        <form onSubmit={handleSaveAssessment} className="space-y-6">
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {/* 1. Delivery Capability */}
            <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm space-y-4">
              <h3 className="text-base font-semibold text-slate-900">1. Delivery Capability</h3>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Total Deliveries
                  </label>
                  <input
                    type="number"
                    min="0"
                    value={assessmentForm.delivery.totalDeliveries}
                    onChange={(e) =>
                      setAssessmentForm((p) => ({
                        ...p,
                        delivery: { ...p.delivery, totalDeliveries: e.target.value },
                      }))
                    }
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    On-Time Deliveries
                  </label>
                  <input
                    type="number"
                    min="0"
                    value={assessmentForm.delivery.onTimeDeliveries}
                    onChange={(e) =>
                      setAssessmentForm((p) => ({
                        ...p,
                        delivery: { ...p.delivery, onTimeDeliveries: e.target.value },
                      }))
                    }
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Delayed Deliveries (Auto)
                  </label>
                  <input
                    type="text"
                    readOnly
                    value={delayedDel}
                    className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-600"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    On-Time Percentage (Auto)
                  </label>
                  <input
                    type="text"
                    readOnly
                    value={`${onTimePct}%`}
                    className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-600"
                  />
                </div>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Delivery Performance Rating (1–5)
                </label>
                <select
                  value={assessmentForm.delivery.rating}
                  onChange={(e) =>
                    setAssessmentForm((p) => ({
                      ...p,
                      delivery: { ...p.delivery, rating: Number(e.target.value) },
                    }))
                  }
                  className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm"
                >
                  {[5, 4, 3, 2, 1].map((r) => (
                    <option key={r} value={r}>
                      {r} / 5
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {/* 2. Quality Assessment */}
            <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm space-y-4">
              <h3 className="text-base font-semibold text-slate-900">2. Quality Assessment</h3>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Quality Rating (1–5)
                </label>
                <select
                  value={assessmentForm.quality.rating}
                  onChange={(e) =>
                    setAssessmentForm((p) => ({
                      ...p,
                      quality: { ...p.quality, rating: Number(e.target.value) },
                    }))
                  }
                  className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm"
                >
                  {[5, 4, 3, 2, 1].map((r) => (
                    <option key={r} value={r}>
                      {r} / 5
                    </option>
                  ))}
                </select>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Total Quality Complaints
                  </label>
                  <input
                    type="number"
                    min="0"
                    value={assessmentForm.quality.totalComplaints}
                    onChange={(e) =>
                      setAssessmentForm((p) => ({
                        ...p,
                        quality: { ...p.quality, totalComplaints: e.target.value },
                      }))
                    }
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Repeated Quality Complaints
                  </label>
                  <input
                    type="number"
                    min="0"
                    value={assessmentForm.quality.repeatedComplaints}
                    onChange={(e) =>
                      setAssessmentForm((p) => ({
                        ...p,
                        quality: { ...p.quality, repeatedComplaints: e.target.value },
                      }))
                    }
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
              </div>
            </div>

            {/* 3. Financial Stability */}
            <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm space-y-4">
              <h3 className="text-base font-semibold text-slate-900">3. Financial Stability</h3>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Financial Rating (1–5)
                  </label>
                  <select
                    value={assessmentForm.financial.rating}
                    onChange={(e) =>
                      setAssessmentForm((p) => ({
                        ...p,
                        financial: { ...p.financial, rating: Number(e.target.value) },
                      }))
                    }
                    className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm"
                  >
                    {[5, 4, 3, 2, 1].map((r) => (
                      <option key={r} value={r}>
                        {r} / 5
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Financial Stability Status
                  </label>
                  <select
                    value={assessmentForm.financial.status}
                    onChange={(e) =>
                      setAssessmentForm((p) => ({
                        ...p,
                        financial: { ...p.financial, status: e.target.value },
                      }))
                    }
                    className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm"
                  >
                    <option value="NOT_ASSESSED">Not Assessed</option>
                    <option value="STRONG">Strong</option>
                    <option value="STABLE">Stable</option>
                    <option value="WATCH">Watch</option>
                    <option value="UNSTABLE">Unstable</option>
                    <option value="CRITICAL">Critical</option>
                  </select>
                </div>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Financial Review Notes
                </label>
                <textarea
                  rows={2}
                  value={assessmentForm.financial.notes}
                  onChange={(e) =>
                    setAssessmentForm((p) => ({
                      ...p,
                      financial: { ...p.financial, notes: e.target.value },
                    }))
                  }
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                  placeholder="Credit report observations, liquidity ratio..."
                />
              </div>
            </div>

            {/* 4. Compliance Status */}
            <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm space-y-4">
              <h3 className="text-base font-semibold text-slate-900">4. Compliance Status</h3>
              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Compliance Rating
                  </label>
                  <select
                    value={assessmentForm.compliance.rating}
                    onChange={(e) =>
                      setAssessmentForm((p) => ({
                        ...p,
                        compliance: { ...p.compliance, rating: Number(e.target.value) },
                      }))
                    }
                    className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm"
                  >
                    {[5, 4, 3, 2, 1].map((r) => (
                      <option key={r} value={r}>
                        {r} / 5
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Verification Status
                  </label>
                  <select
                    value={assessmentForm.compliance.verificationStatus}
                    onChange={(e) =>
                      setAssessmentForm((p) => ({
                        ...p,
                        compliance: { ...p.compliance, verificationStatus: e.target.value },
                      }))
                    }
                    className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm"
                  >
                    <option value="PENDING">Pending</option>
                    <option value="VERIFIED">Verified</option>
                    <option value="PARTIAL">Partial</option>
                    <option value="NON_COMPLIANT">Non-Compliant</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Violations Count
                  </label>
                  <input
                    type="number"
                    min="0"
                    value={assessmentForm.compliance.violationCount}
                    onChange={(e) =>
                      setAssessmentForm((p) => ({
                        ...p,
                        compliance: { ...p.compliance, violationCount: e.target.value },
                      }))
                    }
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
              </div>
              <div className="rounded-xl bg-slate-50 border border-slate-200 px-3 py-2 text-xs text-slate-700 flex items-center justify-between">
                <span>Mandatory Document Completion (System Enforced):</span>
                <span
                  className={`font-semibold ${
                    supplier.mandatoryDocsCompleted ? 'text-emerald-700' : 'text-rose-600'
                  }`}
                >
                  {supplier.mandatoryDocsCompleted ? 'Completed' : 'Incomplete'}
                </span>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Compliance Notes
                </label>
                <textarea
                  rows={2}
                  value={assessmentForm.compliance.notes}
                  onChange={(e) =>
                    setAssessmentForm((p) => ({
                      ...p,
                      compliance: { ...p.compliance, notes: e.target.value },
                    }))
                  }
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                  placeholder="Regulatory findings or audit observations..."
                />
              </div>
            </div>
          </div>

          <div className="flex justify-end">
            <button
              type="submit"
              disabled={savingAssessment}
              className="rounded-xl bg-blue-600 px-6 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-blue-700 disabled:opacity-60"
            >
              {savingAssessment
                ? 'Saving & Recalculating Risk...'
                : 'Save Assessment & Recalculate Risk'}
            </button>
          </div>
        </form>
      )}

      {/* TAB 4: APPROVAL WORKFLOW */}
      {activeTab === 'approval' && (
        <div className="space-y-6">
          <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm space-y-5">
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
              <div>
                <h3 className="text-base font-semibold text-slate-900">
                  Procurement Approval Decision
                </h3>
                <p className="text-xs text-slate-500">
                  Current Status: <span className="font-semibold">{supplier.approvalStatus}</span> ·
                  Mandatory Documents:{' '}
                  <span
                    className={
                      supplier.mandatoryDocsCompleted
                        ? 'text-emerald-700 font-semibold'
                        : 'text-rose-600 font-semibold'
                    }
                  >
                    {supplier.mandatoryDocsCompleted ? 'Verified' : 'Incomplete'}
                  </span>
                </p>
              </div>
              {supplier.approvalStatus === 'PENDING' && (
                <button
                  type="button"
                  onClick={() => triggerApprovalAction('START_REVIEW')}
                  className="rounded-xl border border-blue-200 bg-blue-50 px-3.5 py-2 text-xs font-semibold text-blue-700 hover:bg-blue-100"
                >
                  Mark Under Review
                </button>
              )}
            </div>

            {!supplier.mandatoryDocsCompleted && (
              <div className="rounded-xl border border-amber-200 bg-amber-50 p-3.5 text-xs text-amber-900">
                <span className="font-semibold">Approval Guardrail Active: </span>
                Mandatory documents are incomplete or unverified. Standard approval is blocked until
                all 4 mandatory documents are verified and assessments are completed
                {user?.role === 'ADMIN'
                  ? ' — or an Administrator authorizes an explicit exception below.'
                  : '.'}
              </div>
            )}

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Decision Reason / Reviewer Notes
                </label>
                <textarea
                  rows={3}
                  value={approvalReason}
                  onChange={(e) => setApprovalReason(e.target.value)}
                  placeholder="Required for rejection or document request; optional notes for approval..."
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Additional Document Requirements (Comma-separated)
                </label>
                <textarea
                  rows={3}
                  value={requestedDocsText}
                  onChange={(e) => setRequestedDocsText(e.target.value)}
                  placeholder="e.g. GST Certificate, ISO 9001 Certificate"
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
            </div>

            {user?.role === 'ADMIN' && !supplier.mandatoryDocsCompleted && (
              <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 space-y-3">
                <label className="flex items-center gap-2 text-xs font-semibold text-slate-800 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={exceptionMode}
                    onChange={(e) => setExceptionMode(e.target.checked)}
                  />
                  Authorize Administrator Exception Approval (Bypass incomplete requirements)
                </label>
                {exceptionMode && (
                  <input
                    type="text"
                    value={exceptionReason}
                    onChange={(e) => setExceptionReason(e.target.value)}
                    placeholder="Mandatory executive exception justification..."
                    className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm"
                  />
                )}
              </div>
            )}

            <div className="flex flex-wrap items-center gap-3 pt-2">
              <button
                type="button"
                disabled={processingApproval}
                onClick={() => triggerApprovalAction('APPROVE')}
                className="inline-flex items-center gap-2 rounded-xl bg-emerald-600 px-4 py-2.5 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-50"
              >
                <ThumbsUp className="h-4 w-4" />
                Approve Supplier
              </button>
              <button
                type="button"
                disabled={processingApproval}
                onClick={() => triggerApprovalAction('REQUEST_DOCUMENTS')}
                className="inline-flex items-center gap-2 rounded-xl bg-amber-600 px-4 py-2.5 text-xs font-semibold text-white hover:bg-amber-700 disabled:opacity-50"
              >
                <FilePlus2 className="h-4 w-4" />
                Request Additional Documents
              </button>
              <button
                type="button"
                disabled={processingApproval}
                onClick={() => triggerApprovalAction('REJECT')}
                className="inline-flex items-center gap-2 rounded-xl bg-rose-600 px-4 py-2.5 text-xs font-semibold text-white hover:bg-rose-700 disabled:opacity-50"
              >
                <ThumbsDown className="h-4 w-4" />
                Reject Supplier
              </button>
            </div>
          </div>

          {/* Approval History */}
          <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
            <h3 className="text-base font-semibold text-slate-900 mb-4">Approval History</h3>
            {approvalHistory.length === 0 ? (
              <p className="text-xs text-slate-500">No approval actions recorded yet.</p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead>
                    <tr className="border-b border-slate-200 text-xs uppercase text-slate-500">
                      <th className="py-2.5 pr-4 font-semibold">Timestamp</th>
                      <th className="py-2.5 pr-4 font-semibold">Action</th>
                      <th className="py-2.5 pr-4 font-semibold">Status Transition</th>
                      <th className="py-2.5 pr-4 font-semibold">Manager Responsible</th>
                      <th className="py-2.5 pr-4 font-semibold">Risk at Action</th>
                      <th className="py-2.5 font-semibold">Reason & Requirements</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {approvalHistory.map((h) => (
                      <tr key={h._id}>
                        <td className="py-3 pr-4 text-xs text-slate-500 whitespace-nowrap">
                          {new Date(h.timestamp).toLocaleString()}
                        </td>
                        <td className="py-3 pr-4 text-xs font-semibold text-slate-800">
                          {h.action}
                        </td>
                        <td className="py-3 pr-4">
                          <ApprovalStatusBadge status={h.newStatus} />
                        </td>
                        <td className="py-3 pr-4 text-xs text-slate-700">
                          {h.performedBy?.name || 'System'}
                        </td>
                        <td className="py-3 pr-4">
                          {h.riskLevelAtAction ? (
                            <RiskBadge
                              level={h.riskLevelAtAction}
                              score={h.riskScoreAtAction}
                            />
                          ) : (
                            '—'
                          )}
                        </td>
                        <td className="py-3 text-xs text-slate-600">
                          <div>{h.reason || '—'}</div>
                          {h.additionalDocumentRequirements?.length > 0 && (
                            <div className="mt-1 text-[11px] text-amber-800 font-medium">
                              Requested: {h.additionalDocumentRequirements.join(', ')}
                            </div>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Upload Document Modal */}
      {uploadTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 backdrop-blur-sm p-4">
          <form
            onSubmit={handleUploadSubmit}
            className="w-full max-w-md rounded-2xl bg-white border border-slate-200 shadow-2xl p-6 space-y-4"
          >
            <h3 className="text-base font-semibold text-slate-900">
              Upload {uploadTarget.label}
            </h3>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Document File (PDF, PNG, JPG, WEBP — max 5 MB) *
              </label>
              <input
                type="file"
                accept=".pdf,.png,.jpg,.jpeg,.webp"
                onChange={(e) => setUploadFile(e.target.files?.[0] || null)}
                className="w-full text-xs text-slate-600 file:mr-3 file:rounded-lg file:border-0 file:bg-blue-50 file:px-3 file:py-2 file:text-xs file:font-semibold file:text-blue-700 hover:file:bg-blue-100"
                required
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Certificate / Registration Number
              </label>
              <input
                type="text"
                value={uploadDocNumber}
                onChange={(e) => setUploadDocNumber(e.target.value)}
                placeholder="Optional official reference number"
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Expiry Date (where applicable)
              </label>
              <input
                type="date"
                value={uploadExpiryDate}
                onChange={(e) => setUploadExpiryDate(e.target.value)}
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Notes</label>
              <input
                type="text"
                value={uploadNotes}
                onChange={(e) => setUploadNotes(e.target.value)}
                placeholder="Optional submission remarks"
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setUploadTarget(null)}
                className="rounded-xl border border-slate-300 px-4 py-2 text-xs font-semibold text-slate-700"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={uploading}
                className="rounded-xl bg-blue-600 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-700 disabled:opacity-50"
              >
                {uploading ? 'Uploading...' : 'Upload Document'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Reject Document Modal */}
      {rejectDocTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 backdrop-blur-sm p-4">
          <form
            onSubmit={handleRejectDocSubmit}
            className="w-full max-w-md rounded-2xl bg-white border border-slate-200 shadow-2xl p-6 space-y-4"
          >
            <h3 className="text-base font-semibold text-slate-900">
              Reject {rejectDocTarget.label}
            </h3>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Rejection Reason *
              </label>
              <textarea
                rows={3}
                value={docRejectionReason}
                onChange={(e) => setDocRejectionReason(e.target.value)}
                placeholder="Explain why this document cannot be verified (e.g. illegible scan, mismatched entity name)..."
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                required
              />
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setRejectDocTarget(null)}
                className="rounded-xl border border-slate-300 px-4 py-2 text-xs font-semibold text-slate-700"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="rounded-xl bg-rose-600 px-4 py-2 text-xs font-semibold text-white hover:bg-rose-700"
              >
                Reject Document
              </button>
            </div>
          </form>
        </div>
      )}

      <ConfirmDialog
        open={confirmDialog.open}
        title={confirmDialog.title}
        message={confirmDialog.message}
        variant={confirmDialog.variant}
        confirmLabel={confirmDialog.confirmLabel}
        loading={confirmLoading}
        onConfirm={confirmDialog.onConfirm}
        onCancel={() => setConfirmDialog((prev) => ({ ...prev, open: false }))}
      />
    </div>
  );
}
