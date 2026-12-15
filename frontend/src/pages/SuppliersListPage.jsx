import React, { useCallback, useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import {
  Search,
  FilterX,
  Plus,
  Building2,
  ArrowRight,
  FileCheck2,
} from 'lucide-react';
import api from '../api/client';
import {
  ApprovalStatusBadge,
  HighRiskFlagBadge,
  RiskBadge,
} from '../components/StatusBadges';

export default function SuppliersListPage() {
  const [searchParams, setSearchParams] = useSearchParams();

  const [q, setQ] = useState(searchParams.get('q') || '');
  const [category, setCategory] = useState(searchParams.get('category') || 'ALL');
  const [riskLevel, setRiskLevel] = useState(searchParams.get('riskLevel') || 'ALL');
  const [approvalStatus, setApprovalStatus] = useState(
    searchParams.get('approvalStatus') || 'ALL'
  );
  const [docStatus, setDocStatus] = useState(searchParams.get('docStatus') || 'ALL');

  const [meta, setMeta] = useState({ categories: [] });
  const [suppliers, setSuppliers] = useState([]);
  const [pagination, setPagination] = useState({ page: 1, totalPages: 1, total: 0 });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    api
      .get('/suppliers/meta')
      .then((res) => setMeta(res.data))
      .catch(() => {});
  }, []);

  const fetchSuppliers = useCallback(
    async (page = 1) => {
      setLoading(true);
      setError('');
      try {
        const params = { page, limit: 20 };
        if (q.trim()) params.q = q.trim();
        if (category !== 'ALL') params.category = category;
        if (riskLevel !== 'ALL') params.riskLevel = riskLevel;
        if (approvalStatus !== 'ALL') params.approvalStatus = approvalStatus;
        if (docStatus !== 'ALL') params.docStatus = docStatus;

        const res = await api.get('/suppliers', { params });
        setSuppliers(res.data.suppliers || []);
        setPagination(res.data.pagination || { page: 1, totalPages: 1, total: 0 });
      } catch (err) {
        setError(err.response?.data?.message || 'Failed to load suppliers.');
      } finally {
        setLoading(false);
      }
    },
    [q, category, riskLevel, approvalStatus, docStatus]
  );

  useEffect(() => {
    const nextParams = new URLSearchParams();
    if (q.trim()) nextParams.set('q', q.trim());
    if (category !== 'ALL') nextParams.set('category', category);
    if (riskLevel !== 'ALL') nextParams.set('riskLevel', riskLevel);
    if (approvalStatus !== 'ALL') nextParams.set('approvalStatus', approvalStatus);
    if (docStatus !== 'ALL') nextParams.set('docStatus', docStatus);
    setSearchParams(nextParams, { replace: true });

    const timer = setTimeout(() => {
      fetchSuppliers(1);
    }, 220);
    return () => clearTimeout(timer);
  }, [q, category, riskLevel, approvalStatus, docStatus, fetchSuppliers, setSearchParams]);

  function clearAllFilters() {
    setQ('');
    setCategory('ALL');
    setRiskLevel('ALL');
    setApprovalStatus('ALL');
    setDocStatus('ALL');
  }

  const hasActiveFilters =
    Boolean(q.trim()) ||
    category !== 'ALL' ||
    riskLevel !== 'ALL' ||
    approvalStatus !== 'ALL' ||
    docStatus !== 'ALL';

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h2 className="text-2xl font-bold text-slate-900">Suppliers Directory</h2>
          <p className="text-sm text-slate-500">
            Search, filter, and review due diligence profiles ({pagination.total} matching)
          </p>
        </div>
        <Link
          to="/suppliers/new"
          className="inline-flex items-center justify-center gap-2 rounded-xl bg-blue-600 px-4 py-2.5 text-xs font-semibold text-white hover:bg-blue-700 shadow-sm"
        >
          <Plus className="h-4 w-4" />
          Register Supplier
        </Link>
      </div>

      {/* Search & Multi-filter Bar */}
      <div className="rounded-2xl border border-slate-200 bg-white p-4 sm:p-5 shadow-sm space-y-4">
        <div className="flex flex-col md:flex-row gap-3">
          <div className="relative flex-1">
            <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
            <input
              type="text"
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="Search by supplier name, registration number, category, or location..."
              className="w-full rounded-xl border border-slate-300 pl-10 pr-4 py-2.5 text-sm text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
            />
          </div>
          {hasActiveFilters && (
            <button
              type="button"
              onClick={clearAllFilters}
              className="inline-flex items-center justify-center gap-2 rounded-xl border border-slate-300 bg-slate-50 px-4 py-2.5 text-xs font-semibold text-slate-700 hover:bg-slate-100"
            >
              <FilterX className="h-4 w-4" />
              Clear Filters
            </button>
          )}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          <div>
            <label className="block text-[11px] font-semibold uppercase tracking-wider text-slate-500 mb-1">
              Business Category
            </label>
            <select
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-800 focus:border-blue-600 focus:outline-none"
            >
              <option value="ALL">All Categories</option>
              {meta.categories.map((cat) => (
                <option key={cat} value={cat}>
                  {cat}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-[11px] font-semibold uppercase tracking-wider text-slate-500 mb-1">
              Risk Classification
            </label>
            <select
              value={riskLevel}
              onChange={(e) => setRiskLevel(e.target.value)}
              className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-800 focus:border-blue-600 focus:outline-none"
            >
              <option value="ALL">All Risk Levels</option>
              <option value="LOW">Low Risk (0–29)</option>
              <option value="MEDIUM">Medium Risk (30–59)</option>
              <option value="HIGH">High Risk (60–100)</option>
            </select>
          </div>

          <div>
            <label className="block text-[11px] font-semibold uppercase tracking-wider text-slate-500 mb-1">
              Approval Status
            </label>
            <select
              value={approvalStatus}
              onChange={(e) => setApprovalStatus(e.target.value)}
              className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-800 focus:border-blue-600 focus:outline-none"
            >
              <option value="ALL">All Approval Statuses</option>
              <option value="PENDING">Pending</option>
              <option value="UNDER_REVIEW">Under Review</option>
              <option value="DOCUMENTS_REQUIRED">Documents Required</option>
              <option value="APPROVED">Approved</option>
              <option value="REJECTED">Rejected</option>
            </select>
          </div>

          <div>
            <label className="block text-[11px] font-semibold uppercase tracking-wider text-slate-500 mb-1">
              Document Verification
            </label>
            <select
              value={docStatus}
              onChange={(e) => setDocStatus(e.target.value)}
              className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-800 focus:border-blue-600 focus:outline-none"
            >
              <option value="ALL">All Document States</option>
              <option value="ALL_VERIFIED">All Mandatory Verified</option>
              <option value="INCOMPLETE">Incomplete / Unverified</option>
              <option value="PENDING">Has Pending Verification</option>
              <option value="NOT_SUBMITTED">Has Missing Document</option>
              <option value="REJECTED">Has Rejected Document</option>
              <option value="EXPIRED">Has Expired Document</option>
            </select>
          </div>
        </div>
      </div>

      {/* Results Table */}
      <div className="rounded-2xl border border-slate-200 bg-white shadow-sm overflow-hidden">
        {loading ? (
          <div className="flex items-center justify-center py-16 text-sm text-slate-500 gap-2">
            <span className="h-4 w-4 animate-spin rounded-full border-2 border-blue-600 border-t-transparent" />
            Searching suppliers...
          </div>
        ) : error ? (
          <div className="p-6 text-sm text-rose-700 bg-rose-50">{error}</div>
        ) : suppliers.length === 0 ? (
          <div className="py-16 px-4 text-center">
            <Building2 className="mx-auto h-10 w-10 text-slate-300" />
            <h3 className="mt-3 text-base font-semibold text-slate-900">
              No matching suppliers found
            </h3>
            <p className="mt-1 text-xs text-slate-500">
              {hasActiveFilters
                ? 'Try clearing or adjusting your active search and filter criteria.'
                : 'Register your first supplier to begin due diligence assessment.'}
            </p>
            {hasActiveFilters ? (
              <button
                type="button"
                onClick={clearAllFilters}
                className="mt-4 inline-flex items-center gap-2 rounded-xl border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
              >
                <FilterX className="h-3.5 w-3.5" />
                Clear Filters
              </button>
            ) : (
              <Link
                to="/suppliers/new"
                className="mt-4 inline-flex items-center gap-2 rounded-xl bg-blue-600 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-700"
              >
                <Plus className="h-4 w-4" />
                Register Supplier
              </Link>
            )}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-xs uppercase text-slate-500">
                  <th className="py-3 px-4 font-semibold">Supplier</th>
                  <th className="py-3 px-4 font-semibold">Category & Location</th>
                  <th className="py-3 px-4 font-semibold">Documents</th>
                  <th className="py-3 px-4 font-semibold">Risk Score</th>
                  <th className="py-3 px-4 font-semibold">Approval Status</th>
                  <th className="py-3 px-4 font-semibold text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {suppliers.map((s) => (
                  <tr key={s._id} className="hover:bg-slate-50/70 transition">
                    <td className="py-3.5 px-4">
                      <div className="flex items-center gap-2 flex-wrap">
                        <Link
                          to={`/suppliers/${s._id}`}
                          className="font-semibold text-slate-900 hover:text-blue-600"
                        >
                          {s.name}
                        </Link>
                        {s.highRiskFlag && <HighRiskFlagBadge />}
                      </div>
                      <div className="text-xs text-slate-500 mt-0.5">
                        {s.registrationNumber} · {s.contactPerson}
                      </div>
                    </td>
                    <td className="py-3.5 px-4">
                      <div className="text-xs font-medium text-slate-800">{s.category}</div>
                      <div className="text-xs text-slate-500">{s.location}</div>
                    </td>
                    <td className="py-3.5 px-4">
                      <div className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-700">
                        <FileCheck2 className="h-4 w-4 text-slate-400" />
                        <span>
                          {s.docSummary?.verified || 0}/{s.docSummary?.total || 4} Verified
                        </span>
                      </div>
                      {(s.docSummary?.rejected > 0 || s.docSummary?.expired > 0) && (
                        <div className="text-[11px] text-rose-600 font-medium">
                          {s.docSummary.rejected > 0 ? `${s.docSummary.rejected} rejected ` : ''}
                          {s.docSummary.expired > 0 ? `${s.docSummary.expired} expired` : ''}
                        </div>
                      )}
                    </td>
                    <td className="py-3.5 px-4">
                      <RiskBadge level={s.currentRiskLevel} score={s.currentRiskScore} />
                    </td>
                    <td className="py-3.5 px-4">
                      <ApprovalStatusBadge status={s.approvalStatus} />
                    </td>
                    <td className="py-3.5 px-4 text-right">
                      <Link
                        to={`/suppliers/${s._id}`}
                        className="inline-flex items-center gap-1 rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-semibold text-white hover:bg-blue-600 transition"
                      >
                        Inspect <ArrowRight className="h-3.5 w-3.5" />
                      </Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
