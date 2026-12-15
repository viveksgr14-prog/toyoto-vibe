import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Building2,
  CheckCircle2,
  Clock,
  AlertOctagon,
  ShieldAlert,
  FileWarning,
  ArrowRight,
  Plus,
  RefreshCw,
} from 'lucide-react';
import api from '../api/client';
import RiskDistributionChart from '../components/RiskDistributionChart';
import { ApprovalStatusBadge, HighRiskFlagBadge, RiskBadge } from '../components/StatusBadges';

export default function DashboardPage() {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  async function loadDashboard() {
    setLoading(true);
    setError('');
    try {
      const res = await api.get('/dashboard/summary');
      setData(res.data);
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to load dashboard metrics.');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadDashboard();
  }, []);

  if (loading) {
    return (
      <div className="flex items-center justify-center py-20">
        <div className="flex items-center gap-3 text-slate-600 text-sm font-medium">
          <span className="h-5 w-5 animate-spin rounded-full border-2 border-blue-600 border-t-transparent" />
          Loading live procurement risk telemetry...
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="rounded-2xl border border-rose-200 bg-rose-50 p-6 text-rose-900">
        <p className="font-semibold">Unable to load dashboard</p>
        <p className="text-sm text-rose-700 mt-1">{error}</p>
        <button
          type="button"
          onClick={loadDashboard}
          className="mt-4 rounded-lg bg-rose-600 px-4 py-2 text-xs font-semibold text-white hover:bg-rose-700"
        >
          Retry
        </button>
      </div>
    );
  }

  const {
    stats,
    riskDistribution,
    recentRegistrations,
    recentApprovalActivities,
    recentRiskAlerts,
    suppliersRequiringDocuments,
  } = data;

  const primaryCards = [
    {
      label: 'Total Suppliers',
      value: stats.totalSuppliers,
      sub: `${stats.rejectedSuppliers} rejected`,
      icon: Building2,
      accent: 'bg-blue-50 text-blue-600 border-blue-100',
    },
    {
      label: 'Approved Suppliers',
      value: stats.approvedSuppliers,
      sub: 'Cleared for procurement',
      icon: CheckCircle2,
      accent: 'bg-emerald-50 text-emerald-600 border-emerald-100',
    },
    {
      label: 'Pending Suppliers',
      value: stats.pendingSuppliers,
      sub: `${stats.breakdown.underReview} under review, ${stats.breakdown.documentsRequired} docs req.`,
      icon: Clock,
      accent: 'bg-amber-50 text-amber-600 border-amber-100',
    },
    {
      label: 'High-Risk Suppliers',
      value: stats.highRiskSuppliers,
      sub: `${stats.mediumRiskSuppliers} medium · ${stats.lowRiskSuppliers} low risk`,
      icon: AlertOctagon,
      accent: 'bg-rose-50 text-rose-600 border-rose-100',
    },
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h2 className="text-2xl font-bold text-slate-900">Executive Risk Dashboard</h2>
          <p className="text-sm text-slate-500">
            Real-time supplier compliance, risk posture, and approval workflow monitoring
          </p>
        </div>
        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={loadDashboard}
            className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 shadow-sm"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            Refresh
          </button>
          <Link
            to="/suppliers/new"
            className="inline-flex items-center gap-2 rounded-xl bg-blue-600 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-700 shadow-sm"
          >
            <Plus className="h-4 w-4" />
            Register Supplier
          </Link>
        </div>
      </div>

      {/* 4 Mandatory KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        {primaryCards.map((card) => {
          const Icon = card.icon;
          return (
            <div
              key={card.label}
              className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm"
            >
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                  {card.label}
                </span>
                <div className={`rounded-xl border p-2 ${card.accent}`}>
                  <Icon className="h-4 w-4" />
                </div>
              </div>
              <div className="mt-3 text-3xl font-bold text-slate-900">{card.value}</div>
              <p className="mt-1 text-xs text-slate-500">{card.sub}</p>
            </div>
          );
        })}
      </div>

      {/* Risk Distribution + Secondary Medium/Low Metrics */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
          <div className="flex items-center justify-between mb-5">
            <div>
              <h3 className="text-base font-semibold text-slate-900">Risk Distribution</h3>
              <p className="text-xs text-slate-500">
                Breakdown across Low (0–29), Medium (30–59), and High (60–100) risk tiers
              </p>
            </div>
            <div className="flex items-center gap-2 text-xs">
              <span className="rounded-lg bg-amber-50 border border-amber-200 px-2.5 py-1 font-semibold text-amber-800">
                Medium: {stats.mediumRiskSuppliers}
              </span>
              <span className="rounded-lg bg-emerald-50 border border-emerald-200 px-2.5 py-1 font-semibold text-emerald-800">
                Low: {stats.lowRiskSuppliers}
              </span>
            </div>
          </div>
          <RiskDistributionChart
            distribution={riskDistribution}
            total={stats.totalSuppliers}
          />
        </div>

        {/* Recent Risk Alerts */}
        <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm flex flex-col">
          <div className="flex items-center justify-between mb-4">
            <div className="flex items-center gap-2">
              <ShieldAlert className="h-5 w-5 text-rose-600" />
              <h3 className="text-base font-semibold text-slate-900">Recent Risk Alerts</h3>
            </div>
            <Link
              to="/suppliers?riskLevel=HIGH"
              className="text-xs font-semibold text-blue-600 hover:underline"
            >
              View all
            </Link>
          </div>
          {recentRiskAlerts.length === 0 ? (
            <div className="flex-1 flex items-center justify-center text-center py-8 text-xs text-slate-500">
              No active high-risk supplier alerts.
            </div>
          ) : (
            <div className="space-y-3 overflow-y-auto max-h-64 pr-1">
              {recentRiskAlerts.map((alert) => (
                <Link
                  key={alert._id}
                  to={`/suppliers/${alert._id}`}
                  className="block rounded-xl border border-rose-100 bg-rose-50/50 p-3 hover:bg-rose-50 transition"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-sm font-semibold text-slate-900 truncate">
                      {alert.name}
                    </span>
                    <RiskBadge level={alert.currentRiskLevel} score={alert.currentRiskScore} />
                  </div>
                  <p className="mt-1 text-xs text-slate-600 line-clamp-2">{alert.topReason}</p>
                </Link>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Suppliers Requiring Additional Documents & Recent Registrations */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
          <div className="flex items-center justify-between mb-4">
            <div className="flex items-center gap-2">
              <FileWarning className="h-5 w-5 text-amber-600" />
              <h3 className="text-base font-semibold text-slate-900">
                Suppliers Requiring Documents
              </h3>
            </div>
            <Link
              to="/suppliers?docStatus=INCOMPLETE"
              className="text-xs font-semibold text-blue-600 hover:underline"
            >
              Filter list
            </Link>
          </div>

          {suppliersRequiringDocuments.length === 0 ? (
            <p className="py-8 text-center text-xs text-slate-500">
              All suppliers have completed mandatory documentation.
            </p>
          ) : (
            <div className="divide-y divide-slate-100">
              {suppliersRequiringDocuments.map((s) => (
                <div key={s._id} className="py-3 flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <Link
                        to={`/suppliers/${s._id}`}
                        className="text-sm font-semibold text-slate-900 hover:text-blue-600 truncate"
                      >
                        {s.name}
                      </Link>
                      {s.highRiskFlag && <HighRiskFlagBadge />}
                    </div>
                    <p className="text-xs text-slate-500 truncate mt-0.5">
                      {s.requestedDocumentsNote || 'Mandatory documents incomplete or unverified.'}
                    </p>
                  </div>
                  <Link
                    to={`/suppliers/${s._id}`}
                    className="shrink-0 inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50"
                  >
                    Review <ArrowRight className="h-3 w-3" />
                  </Link>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
          <div className="flex items-center justify-between mb-4">
            <h3 className="text-base font-semibold text-slate-900">
              Recent Supplier Registrations
            </h3>
            <Link
              to="/suppliers"
              className="text-xs font-semibold text-blue-600 hover:underline"
            >
              All suppliers
            </Link>
          </div>
          {recentRegistrations.length === 0 ? (
            <p className="py-8 text-center text-xs text-slate-500">
              No suppliers registered yet.
            </p>
          ) : (
            <div className="divide-y divide-slate-100">
              {recentRegistrations.map((s) => (
                <div key={s._id} className="py-3 flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <Link
                      to={`/suppliers/${s._id}`}
                      className="text-sm font-semibold text-slate-900 hover:text-blue-600 truncate block"
                    >
                      {s.name}
                    </Link>
                    <p className="text-xs text-slate-500 truncate">
                      {s.registrationNumber} · {s.category} · {s.location}
                    </p>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <ApprovalStatusBadge status={s.approvalStatus} />
                    <RiskBadge level={s.currentRiskLevel} score={s.currentRiskScore} />
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Recent Approval Activities */}
      <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
        <h3 className="text-base font-semibold text-slate-900 mb-4">
          Recent Approval & Workflow Activities
        </h3>
        {recentApprovalActivities.length === 0 ? (
          <p className="py-6 text-center text-xs text-slate-500">No workflow activity recorded.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b border-slate-200 text-xs uppercase text-slate-500">
                  <th className="py-2.5 pr-4 font-semibold">Supplier</th>
                  <th className="py-2.5 pr-4 font-semibold">Action</th>
                  <th className="py-2.5 pr-4 font-semibold">Manager</th>
                  <th className="py-2.5 pr-4 font-semibold">Risk at Action</th>
                  <th className="py-2.5 pr-4 font-semibold">Reason / Notes</th>
                  <th className="py-2.5 font-semibold">Date & Time</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {recentApprovalActivities.map((act) => (
                  <tr key={act._id} className="hover:bg-slate-50/70">
                    <td className="py-3 pr-4 font-medium text-slate-900">
                      {act.supplier ? (
                        <Link
                          to={`/suppliers/${act.supplier._id}`}
                          className="hover:text-blue-600 hover:underline"
                        >
                          {act.supplier.name}
                        </Link>
                      ) : (
                        'Unknown'
                      )}
                    </td>
                    <td className="py-3 pr-4">
                      <ApprovalStatusBadge status={act.newStatus} />
                    </td>
                    <td className="py-3 pr-4 text-xs text-slate-600">
                      {act.performedBy?.name || 'System'}
                    </td>
                    <td className="py-3 pr-4">
                      {act.riskLevelAtAction ? (
                        <RiskBadge
                          level={act.riskLevelAtAction}
                          score={act.riskScoreAtAction}
                        />
                      ) : (
                        '—'
                      )}
                    </td>
                    <td className="py-3 pr-4 text-xs text-slate-600 max-w-xs truncate">
                      {act.reason || '—'}
                    </td>
                    <td className="py-3 text-xs text-slate-500 whitespace-nowrap">
                      {new Date(act.timestamp).toLocaleString()}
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
