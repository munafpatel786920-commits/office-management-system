import React, { useState, useEffect, useCallback } from 'react';
import {
  Key,
  ShieldCheck,
  RefreshCw,
  PlayCircle,
  ArrowLeft,
  CheckCircle2,
  AlertTriangle,
  Monitor,
  Trash2,
  Lock,
} from 'lucide-react';
import { CustomerRecord, LicenseSession } from '../types';
import { getDeviceIdentity } from '../utils/device';

interface LicenseActivationScreenProps {
  onActivateDemo: () => void;
  onActivateLicensed: (session: LicenseSession) => void;
  onOpenStaffLogin: () => void;
  onOpenSuperAdmin?: () => void;
}

type ActivePanel = 'menu' | 'activate' | 'reactivate' | 'activated_summary';

export const LicenseActivationScreen: React.FC<LicenseActivationScreenProps> = ({
  onActivateDemo,
  onActivateLicensed,
  onOpenStaffLogin,
  onOpenSuperAdmin,
}) => {
  const [panel, setPanel] = useState<ActivePanel>('menu');

  // Activate / Reactivate fields
  const [licenseKey, setLicenseKey] = useState('');
  const [email, setEmail] = useState('');
  const [customerId, setCustomerId] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [replaceDeviceId, setReplaceDeviceId] = useState('');
  const [conflictCustomer, setConflictCustomer] = useState<CustomerRecord | null>(null);

  // Shared UI states
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [activatedSummary, setActivatedSummary] = useState<{
    session: LicenseSession;
    customer: CustomerRecord;
    modeLabel: string;
  } | null>(null);

  const device = getDeviceIdentity();

  const handleEnterDemo = useCallback(() => {
    onActivateDemo();
  }, [onActivateDemo]);

  // Tally-style keyboard shortcuts (D, A, R, Escape)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') {
        if (e.key === 'Escape') {
          setPanel('menu');
          setError('');
        }
        return;
      }
      const k = e.key.toLowerCase();
      if (panel === 'menu') {
        if (k === 'd') {
          e.preventDefault();
          handleEnterDemo();
        } else if (k === 'a') {
          e.preventDefault();
          setError('');
          setConflictCustomer(null);
          setPanel('activate');
        } else if (k === 'r') {
          e.preventDefault();
          setError('');
          setConflictCustomer(null);
          setPanel('reactivate');
        }
      } else if (e.key === 'Escape') {
        e.preventDefault();
        setPanel('menu');
        setError('');
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [panel, handleEnterDemo]);

  const handleActivateSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setConflictCustomer(null);

    if (!password || password.length < 6) {
      setError('Create Password must be at least 6 characters.');
      return;
    }
    if (password !== confirmPassword) {
      setError('Create Password and Retype Password do not match.');
      return;
    }

    setLoading(true);
    try {
      const res = await fetch('/api/license/activate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          licenseKey,
          email,
          customerId,
          password,
          deviceId: device.deviceId,
          deviceName: device.deviceName,
          platform: device.platform,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        if (data.code === 'DEVICE_LIMIT_REACHED' && data.customer) {
          setConflictCustomer(data.customer);
        }
        setError(data.error || 'License activation failed.');
        return;
      }
      const session: LicenseSession = {
        mode: 'licensed',
        customerId: data.customer.customerId,
        licenseKey: data.customer.licenseKey,
        deviceId: device.deviceId,
        deviceName: device.deviceName,
        customer: data.customer,
        remainingDays: data.remainingDays,
        verifiedAt: data.verifiedAt,
      };
      setActivatedSummary({
        session,
        customer: data.customer,
        modeLabel: 'Single-User / Multi-Device Commercial License',
      });
      setPanel('activated_summary');
    } catch {
      setError('Unable to reach Global Software license verification server.');
    } finally {
      setLoading(false);
    }
  };

  const handleReactivateSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const res = await fetch('/api/license/reactivate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          licenseKey,
          email,
          customerId,
          deviceId: device.deviceId,
          deviceName: device.deviceName,
          platform: device.platform,
          replaceDeviceId: replaceDeviceId || undefined,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        if (data.code === 'DEVICE_LIMIT_REACHED' && data.customer) {
          setConflictCustomer(data.customer);
        }
        setError(data.error || 'License reactivation failed.');
        return;
      }
      const session: LicenseSession = {
        mode: 'licensed',
        customerId: data.customer.customerId,
        licenseKey: data.customer.licenseKey,
        deviceId: device.deviceId,
        deviceName: device.deviceName,
        customer: data.customer,
        remainingDays: data.remainingDays,
        verifiedAt: data.verifiedAt,
      };
      setActivatedSummary({
        session,
        customer: data.customer,
        modeLabel: 'Reactivated Commercial License',
      });
      setPanel('activated_summary');
    } catch {
      setError('Unable to reach Global Software license verification server.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-100 via-blue-50/80 to-teal-50/70 flex flex-col justify-between select-none">
      {/* Global Software Sapphire Title Bar */}
      <header className="bg-gradient-to-r from-[#0B2545] via-[#133A6B] to-[#0F4C81] text-white px-4 sm:px-8 py-3.5 border-b-2 border-blue-500/70 flex flex-wrap items-center justify-between gap-4 shadow-md">
        <div className="flex items-center gap-3">
          <img
            src="/assets/aistudio/global_software_icon_transparent.png"
            alt="Global Software Emblem"
            className="h-9 w-9 object-contain shrink-0 drop-shadow-md"
          />
          <div>
            <div className="text-sm font-extrabold tracking-wider leading-tight text-white flex items-center gap-2 whitespace-nowrap">
              <span>GLOBAL SOFTWARE</span>
              <span className="text-blue-300 font-normal">|</span>
              <span className="text-amber-300 font-bold">Office Management System</span>
            </div>
            <div className="text-[11px] text-blue-200 font-medium tracking-wide">
              Commercial License &amp; Activation Portal
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2 sm:gap-3">
          <button
            type="button"
            onClick={onOpenStaffLogin}
            className="text-xs font-bold text-white bg-blue-600 hover:bg-blue-500 border border-blue-400/50 px-4 py-2 rounded-lg transition-colors cursor-pointer whitespace-nowrap shadow-sm"
          >
            Staff 4-Digit PIN Login
          </button>
        </div>
      </header>

      {/* Main Centered Commercial Launcher Dialog */}
      <main className="flex-1 flex items-center justify-center p-4 sm:p-8">
        <div className="w-full max-w-3xl bg-white border border-slate-200 rounded-xl shadow-2xl shadow-blue-950/10 overflow-hidden">
          {/* Vibrant Top Accent Ribbon */}
          <div className="h-1.5 w-full bg-gradient-to-r from-[#0B2545] via-blue-600 via-teal-500 to-amber-500" />

          {/* Global Software Brand Banner with Transparent Logo & Office Management System */}
          <div className="bg-gradient-to-r from-white via-blue-50/40 to-teal-50/40 border-b border-slate-200 px-6 py-5 flex flex-col sm:flex-row items-center justify-center gap-4 sm:gap-6">
            <img
              src="/assets/aistudio/global_software_logo_transparent.png"
              alt="Global Software Logo"
              className="h-14 sm:h-16 w-auto object-contain max-w-full shrink-0"
            />
            <div className="hidden sm:block h-10 w-[1.5px] bg-slate-200 shrink-0" />
            <div className="text-center sm:text-left">
              <h2 className="text-lg sm:text-2xl font-black text-[#0B2545] tracking-tight leading-tight">
                Office Management System
              </h2>
              <p className="text-xs font-semibold text-blue-700 tracking-wide mt-0.5">
                Commercial Enterprise Edition
              </p>
            </div>
          </div>

          {/* Dialog Header Bar */}
          <div className="bg-slate-50/80 border-b border-slate-200 px-6 py-4 flex items-center justify-between">
            <div>
              <h1 className="text-base sm:text-lg font-extrabold text-[#0B2545]">
                {panel === 'menu' && 'Startup & License Activation'}
                {panel === 'activate' && 'Activate New License'}
                {panel === 'reactivate' && 'Reactivate Existing License'}
                {panel === 'activated_summary' && 'License Information Verified'}
              </h1>
              <p className="text-xs text-slate-600 mt-0.5">
                {panel === 'menu'
                  ? 'Select a startup option or press its keyboard shortcut key (D, A, R).'
                  : `Workstation Device ID: ${device.deviceId} (${device.deviceName})`}
              </p>
            </div>
            {panel !== 'menu' && panel !== 'activated_summary' && (
              <button
                type="button"
                onClick={() => {
                  setPanel('menu');
                  setError('');
                  setConflictCustomer(null);
                }}
                className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white border border-slate-200 text-xs font-bold text-[#0B2545] hover:bg-slate-100 transition-colors cursor-pointer"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                <span>Back (Esc)</span>
              </button>
            )}
          </div>

          {/* Dialog Content */}
          <div className="p-6 sm:p-8">
            {error && (
              <div className="mb-5 p-3.5 rounded-lg bg-rose-50 border border-rose-300 text-rose-800 text-xs font-semibold flex items-start gap-2.5">
                <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-rose-600" />
                <span>{error}</span>
              </div>
            )}

            {/* MENU: Three Colour-Coded Rectangular Activation Buttons */}
            {panel === 'menu' && (
              <div className="space-y-6">
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                  {/* A. Continue in Demo Mode */}
                  <button
                    type="button"
                    onClick={handleEnterDemo}
                    className="group text-left border border-slate-200 hover:border-teal-500 hover:bg-teal-50/40 bg-white p-5 rounded-xl transition-all cursor-pointer flex flex-col justify-between min-h-[164px] shadow-xs hover:shadow-md focus-visible:outline-2 focus-visible:outline-teal-600"
                  >
                    <div className="space-y-3">
                      <div className="flex items-start justify-between gap-2">
                        <div className="w-10 h-10 rounded-lg bg-teal-50 border border-teal-200 text-teal-700 flex items-center justify-center group-hover:bg-teal-600 group-hover:text-white transition-colors">
                          <PlayCircle className="w-5 h-5" />
                        </div>
                        <kbd className="px-2 py-0.5 text-[11px] font-mono font-bold bg-teal-50 border border-teal-200 rounded text-teal-800">
                          D
                        </kbd>
                      </div>
                      <span className="font-bold text-sm text-slate-900 block">
                        A. Continue in Demo Mode
                      </span>
                    </div>
                    <p className="text-xs text-slate-600 mt-3 leading-relaxed">
                      Explore Office Management System with sample data. Selected premium features remain restricted.
                    </p>
                  </button>

                  {/* B. Activate New License */}
                  <button
                    type="button"
                    onClick={() => {
                      setError('');
                      setConflictCustomer(null);
                      setPanel('activate');
                    }}
                    className="group text-left border border-blue-200 hover:border-blue-600 hover:bg-blue-50/40 bg-blue-50/15 p-5 rounded-xl transition-all cursor-pointer flex flex-col justify-between min-h-[164px] shadow-xs hover:shadow-md focus-visible:outline-2 focus-visible:outline-blue-600"
                  >
                    <div className="space-y-3">
                      <div className="flex items-start justify-between gap-2">
                        <div className="w-10 h-10 rounded-lg bg-blue-600 text-white flex items-center justify-center shadow-sm">
                          <Key className="w-5 h-5" />
                        </div>
                        <kbd className="px-2 py-0.5 text-[11px] font-mono font-bold bg-blue-100 border border-blue-200 rounded text-blue-800">
                          A
                        </kbd>
                      </div>
                      <span className="font-bold text-sm text-[#0B2545] block">
                        B. Activate New License
                      </span>
                    </div>
                    <p className="text-xs text-slate-600 mt-3 leading-relaxed">
                      Enter your License Key, Registered Email, and Customer ID. For activation key visit :{' '}
                      <a
                        href="https://global-software-solutions-website.ai.studio"
                        target="_blank"
                        rel="noopener noreferrer"
                        className="text-blue-700 font-bold underline hover:text-blue-900 break-all"
                        onClick={(e) => e.stopPropagation()}
                      >
                        https://global-software-solutions-website.ai.studio
                      </a>
                    </p>
                  </button>

                  {/* C. Reactivate Existing License */}
                  <button
                    type="button"
                    onClick={() => {
                      setError('');
                      setConflictCustomer(null);
                      setPanel('reactivate');
                    }}
                    className="group text-left border border-slate-200 hover:border-amber-500 hover:bg-amber-50/40 bg-white p-5 rounded-xl transition-all cursor-pointer flex flex-col justify-between min-h-[164px] shadow-xs hover:shadow-md focus-visible:outline-2 focus-visible:outline-amber-600"
                  >
                    <div className="space-y-3">
                      <div className="flex items-start justify-between gap-2">
                        <div className="w-10 h-10 rounded-lg bg-amber-50 border border-amber-200 text-amber-700 flex items-center justify-center group-hover:bg-amber-600 group-hover:text-white transition-colors">
                          <RefreshCw className="w-5 h-5" />
                        </div>
                        <kbd className="px-2 py-0.5 text-[11px] font-mono font-bold bg-amber-50 border border-amber-200 rounded text-amber-800">
                          R
                        </kbd>
                      </div>
                      <span className="font-bold text-sm text-slate-900 block">
                        C. Reactivate Existing License
                      </span>
                    </div>
                    <p className="text-xs text-slate-600 mt-3 leading-relaxed">
                      Verify subscription status and authorize this device or replace an existing workstation slot.
                    </p>
                  </button>
                </div>
              </div>
            )}

            {/* PANEL B: Activate New License */}
            {panel === 'activate' && (
              <form onSubmit={handleActivateSubmit} className="space-y-4">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">License Key *</label>
                  <input
                    type="text"
                    required
                    value={licenseKey}
                    onChange={e => setLicenseKey(e.target.value.toUpperCase())}
                    placeholder="GSOM-XXXX-XXXX-XXXX"
                    className="w-full border border-slate-300 rounded-lg px-3.5 py-2.5 text-sm font-mono font-semibold focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-600"
                  />
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">Registered Email (Login ID) *</label>
                    <input
                      type="email"
                      required
                      value={email}
                      onChange={e => setEmail(e.target.value)}
                      placeholder="owner@company.com"
                      className="w-full border border-slate-300 rounded-lg px-3.5 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-600"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">Customer ID *</label>
                    <input
                      type="text"
                      required
                      value={customerId}
                      onChange={e => setCustomerId(e.target.value.toUpperCase())}
                      placeholder="GS-CUST-XXXXXX"
                      className="w-full border border-slate-300 rounded-lg px-3.5 py-2.5 text-sm font-mono focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-600"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">Create Password *</label>
                    <input
                      type="password"
                      required
                      minLength={6}
                      value={password}
                      onChange={e => {
                        setPassword(e.target.value);
                        setError('');
                      }}
                      placeholder="Create login password (min 6 chars)"
                      className="w-full border border-slate-300 rounded-lg px-3.5 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-600"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">Retype Password *</label>
                    <input
                      type="password"
                      required
                      minLength={6}
                      value={confirmPassword}
                      onChange={e => {
                        setConfirmPassword(e.target.value);
                        setError('');
                      }}
                      placeholder="Retype password to confirm"
                      className="w-full border border-slate-300 rounded-lg px-3.5 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-600"
                    />
                  </div>
                </div>

                {conflictCustomer && (
                  <div className="p-4 rounded-lg bg-amber-50 border border-amber-300 space-y-3">
                    <div className="flex items-start gap-2">
                      <AlertTriangle className="w-5 h-5 text-amber-700 shrink-0 mt-0.5" />
                      <div>
                        <h4 className="font-bold text-amber-900 text-xs uppercase tracking-wider">
                          Device Limit Reached
                        </h4>
                        <p className="text-xs text-amber-800 mt-0.5 leading-relaxed">
                          This license is authorized for up to {conflictCustomer.maxDevices} devices, and all slots are currently active. You can replace an existing device slot below:
                        </p>
                      </div>
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-amber-900 mb-1">
                        Select Device Slot to Replace *
                      </label>
                      <select
                        required
                        value={replaceDeviceId}
                        onChange={e => setReplaceDeviceId(e.target.value)}
                        className="w-full bg-white border border-amber-300 rounded-lg px-3 py-2 text-xs font-mono text-slate-800"
                      >
                        <option value="">-- Choose active device to deactivate --</option>
                        {conflictCustomer.authorizedDevices.map(dev => (
                          <option key={dev.deviceId} value={dev.deviceId}>
                            {dev.deviceName} ({dev.deviceId.slice(0, 8)}...) — Active since {dev.activatedAt?.slice(0, 10)}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>
                )}

                <div className="pt-2 flex items-center justify-end gap-3">
                  <button
                    type="button"
                    onClick={() => {
                      setPanel('menu');
                      setError('');
                      setConflictCustomer(null);
                    }}
                    className="px-4 py-2 border border-slate-300 rounded-lg text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={loading}
                    className="flex items-center gap-2 bg-gradient-to-r from-[#0B2545] to-blue-700 hover:from-[#133A6B] hover:to-blue-600 text-white px-5 py-2.5 rounded-lg text-xs font-bold cursor-pointer disabled:opacity-60 shadow-sm"
                  >
                    <Key className="w-4 h-4" />
                    <span>{loading ? 'Verifying & Activating...' : 'Activate License'}</span>
                  </button>
                </div>
              </form>
            )}

            {/* PANEL C: Reactivate Existing License */}
            {panel === 'reactivate' && (
              <form onSubmit={handleReactivateSubmit} className="space-y-4">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">License Key *</label>
                  <input
                    type="text"
                    required
                    value={licenseKey}
                    onChange={e => setLicenseKey(e.target.value.toUpperCase())}
                    placeholder="GSOM-XXXX-XXXX-XXXX"
                    className="w-full border border-slate-300 rounded-lg px-3.5 py-2.5 text-sm font-mono font-semibold focus:outline-none focus:ring-2 focus:ring-amber-500/20 focus:border-amber-600"
                  />
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">Registered Email *</label>
                    <input
                      type="email"
                      required
                      value={email}
                      onChange={e => setEmail(e.target.value)}
                      placeholder="owner@company.com"
                      className="w-full border border-slate-300 rounded-lg px-3.5 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-amber-500/20 focus:border-amber-600"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">Customer ID *</label>
                    <input
                      type="text"
                      required
                      value={customerId}
                      onChange={e => setCustomerId(e.target.value.toUpperCase())}
                      placeholder="GS-CUST-XXXXXX"
                      className="w-full border border-slate-300 rounded-lg px-3.5 py-2.5 text-sm font-mono focus:outline-none focus:ring-2 focus:ring-amber-500/20 focus:border-amber-600"
                    />
                  </div>
                </div>

                <div className="pt-2 flex items-center justify-end gap-3">
                  <button
                    type="button"
                    onClick={() => {
                      setPanel('menu');
                      setError('');
                    }}
                    className="px-4 py-2 border border-slate-300 rounded-lg text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={loading}
                    className="flex items-center gap-2 bg-gradient-to-r from-amber-600 to-orange-600 hover:from-amber-700 hover:to-orange-700 text-white px-5 py-2.5 rounded-lg text-xs font-bold cursor-pointer disabled:opacity-60 shadow-sm"
                  >
                    <RefreshCw className="w-4 h-4" />
                    <span>{loading ? 'Reactivating...' : 'Reactivate License'}</span>
                  </button>
                </div>
              </form>
            )}

            {/* PANEL: Activated License Information Summary */}
            {panel === 'activated_summary' && activatedSummary && (
              <div className="space-y-6">
                <div className="bg-emerald-50 border border-emerald-200 rounded-lg p-4 flex items-center gap-3">
                  <CheckCircle2 className="w-6 h-6 text-emerald-700 shrink-0" />
                  <div>
                    <h3 className="font-bold text-emerald-900 text-sm">License Successfully Verified &amp; Activated</h3>
                    <p className="text-xs text-emerald-800 mt-0.5">
                      {activatedSummary.modeLabel} • All features unlocked.
                    </p>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs bg-slate-50 border border-slate-200 rounded-lg p-4">
                  <div>
                    <span className="text-slate-500 block">Customer Name</span>
                    <span className="font-bold text-slate-900">{activatedSummary.customer.ownerName}</span>
                  </div>
                  <div>
                    <span className="text-slate-500 block">Business / Office Name</span>
                    <span className="font-bold text-slate-900">{activatedSummary.customer.businessName}</span>
                  </div>
                  <div>
                    <span className="text-slate-500 block">Customer ID</span>
                    <span className="font-mono font-bold text-slate-900">{activatedSummary.customer.customerId}</span>
                  </div>
                  <div>
                    <span className="text-slate-500 block">Registered Login Email</span>
                    <span className="font-bold text-slate-900">{activatedSummary.customer.email}</span>
                  </div>
                  <div>
                    <span className="text-slate-500 block">Login Password</span>
                    <span className="font-mono font-bold text-emerald-700">•••••••• (Saved for Sign In)</span>
                  </div>
                  <div>
                    <span className="text-slate-500 block">License Key</span>
                    <span className="font-mono font-bold text-slate-900">{activatedSummary.customer.licenseKey}</span>
                  </div>
                  <div>
                    <span className="text-slate-500 block">Subscription Plan</span>
                    <span className="font-bold text-blue-700">{activatedSummary.customer.plan} Plan</span>
                  </div>
                  <div>
                    <span className="text-slate-500 block">Activation Date</span>
                    <span className="font-semibold text-slate-800 tabular-nums">
                      {activatedSummary.customer.activationDate
                        ? new Date(activatedSummary.customer.activationDate).toLocaleDateString()
                        : 'Today'}
                    </span>
                  </div>
                  <div>
                    <span className="text-slate-500 block">Expiry Date</span>
                    <span className="font-semibold text-slate-800 tabular-nums">
                      {activatedSummary.customer.plan === 'Lifetime' || !activatedSummary.customer.expiryDate
                        ? 'Lifetime (No Expiry)'
                        : new Date(activatedSummary.customer.expiryDate).toLocaleDateString()}
                    </span>
                  </div>
                  <div>
                    <span className="text-slate-500 block">Allowed Devices</span>
                    <span className="font-mono font-bold text-slate-900 tabular-nums">
                      {activatedSummary.customer.authorizedDevices.length} / {activatedSummary.customer.maxDevices} Devices
                    </span>
                  </div>
                </div>

                <div className="flex justify-end">
                  <button
                    type="button"
                    onClick={() => onActivateLicensed(activatedSummary.session)}
                    className="bg-gradient-to-r from-[#0B2545] to-blue-700 hover:from-[#133A6B] hover:to-blue-600 text-white px-6 py-2.5 rounded-lg text-xs font-bold cursor-pointer shadow-sm"
                  >
                    Launch Office Management System →
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      </main>

      {/* Clean Footer */}
      <footer className="bg-white/90 border-t border-slate-200 px-6 py-3 flex flex-col sm:flex-row items-center justify-between gap-2 text-xs text-slate-600">
        <span>Copyright © Global Software — Office Management System</span>
        <span>
          Support:{' '}
          <a
            href="mailto:patelmunaf90@gmail.com"
            className="text-blue-700 font-bold underline hover:text-blue-900"
          >
            patelmunaf90@gmail.com
          </a>
        </span>
      </footer>
    </div>
  );
};
