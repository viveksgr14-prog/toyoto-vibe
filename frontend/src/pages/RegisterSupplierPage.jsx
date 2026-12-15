import React, { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ArrowLeft, AlertCircle, Building2, ShieldAlert } from 'lucide-react';
import api from '../api/client';
import { useToast } from '../context/ToastContext';

const DEFAULT_CATEGORIES = [
  'Precision Components',
  'Raw Materials',
  'Electronics & Semiconductors',
  'Packaging & Logistics',
  'Industrial Machinery',
  'Chemical & Polymers',
  'IT & Cloud Services',
  'Facility & Maintenance',
];

export default function RegisterSupplierPage() {
  const navigate = useNavigate();
  const { showToast } = useToast();

  const [categories, setCategories] = useState(DEFAULT_CATEGORIES);
  const [form, setForm] = useState({
    name: '',
    contactPerson: '',
    email: '',
    phone: '',
    registrationNumber: '',
    category: DEFAULT_CATEGORIES[0],
    location: '',
    address: '',
    singleSourceDependency: false,
    geopoliticalRisk: false,
    sanctionsWatchlist: false,
    riskNotes: '',
  });

  const [fieldErrors, setFieldErrors] = useState({});
  const [serverError, setServerError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    api
      .get('/suppliers/meta')
      .then((res) => {
        if (res.data?.categories?.length) {
          setCategories(res.data.categories);
        }
      })
      .catch(() => {});
  }, []);

  function updateField(key, value) {
    setForm((prev) => ({ ...prev, [key]: value }));
    if (fieldErrors[key]) {
      setFieldErrors((prev) => ({ ...prev, [key]: '' }));
    }
    if (serverError) setServerError('');
  }

  function validate() {
    const errs = {};
    if (!form.name.trim() || form.name.trim().length < 2) {
      errs.name = 'Supplier name is required (min 2 characters).';
    }
    if (!form.contactPerson.trim() || form.contactPerson.trim().length < 2) {
      errs.contactPerson = 'Contact person name is required.';
    }
    if (!/^\S+@\S+\.\S+$/.test(form.email.trim())) {
      errs.email = 'Enter a valid email address.';
    }
    if (!/^[+\d\s()-]{7,25}$/.test(form.phone.trim())) {
      errs.phone = 'Enter a valid phone number (7-25 characters).';
    }
    if (!form.registrationNumber.trim() || form.registrationNumber.trim().length < 3) {
      errs.registrationNumber = 'Business registration number is required (min 3 chars).';
    }
    if (!form.category.trim()) {
      errs.category = 'Business category is required.';
    }
    if (!form.location.trim()) {
      errs.location = 'Business location (city/region) is required.';
    }
    if (!form.address.trim()) {
      errs.address = 'Full business address is required.';
    }
    setFieldErrors(errs);
    return Object.keys(errs).length === 0;
  }

  async function handleSubmit(e) {
    e.preventDefault();
    setServerError('');
    if (!validate()) return;

    setSubmitting(true);
    try {
      const payload = {
        name: form.name.trim(),
        contactPerson: form.contactPerson.trim(),
        email: form.email.trim(),
        phone: form.phone.trim(),
        registrationNumber: form.registrationNumber.trim().toUpperCase(),
        category: form.category.trim(),
        location: form.location.trim(),
        address: form.address.trim(),
        existingRiskFactors: {
          singleSourceDependency: form.singleSourceDependency,
          geopoliticalRisk: form.geopoliticalRisk,
          sanctionsWatchlist: form.sanctionsWatchlist,
          notes: form.riskNotes.trim(),
        },
      };

      const res = await api.post('/suppliers', payload);
      showToast('Supplier registered and initial risk assessment generated.', 'success');
      navigate(`/suppliers/${res.data.supplier._id}`);
    } catch (err) {
      const msg =
        err.response?.data?.message || 'Unable to register supplier. Please verify inputs.';
      setServerError(msg);
      showToast(msg, 'error');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="max-w-3xl mx-auto space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <Link
            to="/suppliers"
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-500 hover:text-slate-900 mb-2"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Back to Suppliers Directory
          </Link>
          <h2 className="text-2xl font-bold text-slate-900">Register New Supplier</h2>
          <p className="text-sm text-slate-500">
            Onboard a supplier for document verification, capability assessment, and risk scoring
          </p>
        </div>
      </div>

      <form
        onSubmit={handleSubmit}
        noValidate
        className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm space-y-6"
      >
        {serverError && (
          <div className="flex items-start gap-2.5 rounded-xl border border-rose-200 bg-rose-50 p-3.5 text-sm text-rose-800">
            <AlertCircle className="h-5 w-5 shrink-0 mt-0.5" />
            <span>{serverError}</span>
          </div>
        )}

        <div className="flex items-center gap-2 border-b border-slate-100 pb-3">
          <Building2 className="h-4 w-4 text-blue-600" />
          <h3 className="text-sm font-semibold text-slate-900">Company & Contact Details</h3>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Supplier Name *
            </label>
            <input
              type="text"
              value={form.name}
              onChange={(e) => updateField('name', e.target.value)}
              placeholder="e.g. ABC Components Corp"
              className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm focus:border-blue-600 focus:outline-none"
            />
            {fieldErrors.name && (
              <p className="mt-1 text-xs text-rose-600">{fieldErrors.name}</p>
            )}
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Business Registration Number *
            </label>
            <input
              type="text"
              value={form.registrationNumber}
              onChange={(e) => updateField('registrationNumber', e.target.value)}
              placeholder="e.g. REG-IND-2026-1001"
              className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm uppercase focus:border-blue-600 focus:outline-none"
            />
            {fieldErrors.registrationNumber && (
              <p className="mt-1 text-xs text-rose-600">{fieldErrors.registrationNumber}</p>
            )}
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Contact Person *
            </label>
            <input
              type="text"
              value={form.contactPerson}
              onChange={(e) => updateField('contactPerson', e.target.value)}
              placeholder="Primary account representative"
              className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm focus:border-blue-600 focus:outline-none"
            />
            {fieldErrors.contactPerson && (
              <p className="mt-1 text-xs text-rose-600">{fieldErrors.contactPerson}</p>
            )}
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Email Address *
            </label>
            <input
              type="email"
              value={form.email}
              onChange={(e) => updateField('email', e.target.value)}
              placeholder="compliance@supplier.com"
              className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm focus:border-blue-600 focus:outline-none"
            />
            {fieldErrors.email && (
              <p className="mt-1 text-xs text-rose-600">{fieldErrors.email}</p>
            )}
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Phone Number *
            </label>
            <input
              type="tel"
              value={form.phone}
              onChange={(e) => updateField('phone', e.target.value)}
              placeholder="+91-98765-43210"
              className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm focus:border-blue-600 focus:outline-none"
            />
            {fieldErrors.phone && (
              <p className="mt-1 text-xs text-rose-600">{fieldErrors.phone}</p>
            )}
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Business Category *
            </label>
            <select
              value={form.category}
              onChange={(e) => updateField('category', e.target.value)}
              className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm focus:border-blue-600 focus:outline-none"
            >
              {categories.map((cat) => (
                <option key={cat} value={cat}>
                  {cat}
                </option>
              ))}
            </select>
            {fieldErrors.category && (
              <p className="mt-1 text-xs text-rose-600">{fieldErrors.category}</p>
            )}
          </div>

          <div className="sm:col-span-2">
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Business Location (City, State/Country) *
            </label>
            <input
              type="text"
              value={form.location}
              onChange={(e) => updateField('location', e.target.value)}
              placeholder="e.g. Pune, Maharashtra"
              className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm focus:border-blue-600 focus:outline-none"
            />
            {fieldErrors.location && (
              <p className="mt-1 text-xs text-rose-600">{fieldErrors.location}</p>
            )}
          </div>

          <div className="sm:col-span-2">
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Registered Business Address *
            </label>
            <textarea
              rows={2}
              value={form.address}
              onChange={(e) => updateField('address', e.target.value)}
              placeholder="Street, industrial zone, postal code"
              className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm focus:border-blue-600 focus:outline-none"
            />
            {fieldErrors.address && (
              <p className="mt-1 text-xs text-rose-600">{fieldErrors.address}</p>
            )}
          </div>
        </div>

        {/* Supplemental Supply Chain Risk Factors */}
        <div className="border-t border-slate-100 pt-5 space-y-3">
          <div className="flex items-center gap-2">
            <ShieldAlert className="h-4 w-4 text-amber-600" />
            <h3 className="text-sm font-semibold text-slate-900">
              Supplemental Supply Chain Risk Factors (Optional)
            </h3>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <label className="flex items-center gap-2 rounded-xl border border-slate-200 p-3 text-xs font-medium text-slate-700 cursor-pointer hover:bg-slate-50">
              <input
                type="checkbox"
                checked={form.singleSourceDependency}
                onChange={(e) => updateField('singleSourceDependency', e.target.checked)}
                className="rounded border-slate-300 text-blue-600"
              />
              Single-source dependency
            </label>
            <label className="flex items-center gap-2 rounded-xl border border-slate-200 p-3 text-xs font-medium text-slate-700 cursor-pointer hover:bg-slate-50">
              <input
                type="checkbox"
                checked={form.geopoliticalRisk}
                onChange={(e) => updateField('geopoliticalRisk', e.target.checked)}
                className="rounded border-slate-300 text-blue-600"
              />
              Geopolitical / regional risk
            </label>
            <label className="flex items-center gap-2 rounded-xl border border-slate-200 p-3 text-xs font-medium text-slate-700 cursor-pointer hover:bg-slate-50">
              <input
                type="checkbox"
                checked={form.sanctionsWatchlist}
                onChange={(e) => updateField('sanctionsWatchlist', e.target.checked)}
                className="rounded border-slate-300 text-blue-600"
              />
              Adverse watchlist match
            </label>
          </div>
        </div>

        <div className="flex items-center justify-end gap-3 pt-2 border-t border-slate-100">
          <Link
            to="/suppliers"
            className="rounded-xl border border-slate-300 px-4 py-2.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
          >
            Cancel
          </Link>
          <button
            type="submit"
            disabled={submitting}
            className="rounded-xl bg-blue-600 px-5 py-2.5 text-xs font-semibold text-white shadow-sm hover:bg-blue-700 disabled:opacity-60"
          >
            {submitting ? 'Registering Supplier...' : 'Register Supplier'}
          </button>
        </div>
      </form>
    </div>
  );
}
