import React from 'react';
import { AlertTriangle } from 'lucide-react';

export function RiskBadge({ level, score }) {
  const config = {
    LOW: 'bg-emerald-50 text-emerald-700 border-emerald-200',
    MEDIUM: 'bg-amber-50 text-amber-700 border-amber-200',
    HIGH: 'bg-rose-50 text-rose-700 border-rose-200',
  };
  const cls = config[level] || config.MEDIUM;

  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-semibold ${cls}`}
    >
      <span
        className={`h-1.5 w-1.5 rounded-full ${
          level === 'LOW' ? 'bg-emerald-500' : level === 'MEDIUM' ? 'bg-amber-500' : 'bg-rose-500'
        }`}
      />
      {level} RISK{score !== undefined && score !== null ? ` (${score})` : ''}
    </span>
  );
}

export function HighRiskFlagBadge() {
  return (
    <span className="inline-flex items-center gap-1 rounded-md bg-rose-600 px-2 py-0.5 text-[11px] font-semibold text-white">
      <AlertTriangle className="h-3 w-3" />
      HIGH-RISK FLAG
    </span>
  );
}

export function ApprovalStatusBadge({ status }) {
  const map = {
    APPROVED: 'bg-emerald-50 text-emerald-700 border-emerald-200',
    PENDING: 'bg-slate-100 text-slate-700 border-slate-200',
    UNDER_REVIEW: 'bg-blue-50 text-blue-700 border-blue-200',
    DOCUMENTS_REQUIRED: 'bg-amber-50 text-amber-800 border-amber-200',
    REJECTED: 'bg-rose-50 text-rose-700 border-rose-200',
  };
  const labels = {
    APPROVED: 'Approved',
    PENDING: 'Pending',
    UNDER_REVIEW: 'Under Review',
    DOCUMENTS_REQUIRED: 'Docs Required',
    REJECTED: 'Rejected',
  };

  return (
    <span
      className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-medium ${
        map[status] || map.PENDING
      }`}
    >
      {labels[status] || status}
    </span>
  );
}

export function DocStatusBadge({ status }) {
  const map = {
    VERIFIED: 'bg-emerald-50 text-emerald-700 border-emerald-200',
    PENDING: 'bg-blue-50 text-blue-700 border-blue-200',
    NOT_SUBMITTED: 'bg-slate-100 text-slate-600 border-slate-200',
    REJECTED: 'bg-rose-50 text-rose-700 border-rose-200',
    EXPIRED: 'bg-orange-50 text-orange-700 border-orange-200',
  };
  const labels = {
    VERIFIED: 'Verified',
    PENDING: 'Pending Review',
    NOT_SUBMITTED: 'Not Submitted',
    REJECTED: 'Rejected',
    EXPIRED: 'Expired',
  };

  return (
    <span
      className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-medium ${
        map[status] || map.NOT_SUBMITTED
      }`}
    >
      {labels[status] || status}
    </span>
  );
}
