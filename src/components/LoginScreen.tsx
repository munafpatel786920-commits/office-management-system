import React, { useState } from 'react';
import {
  Key,
  Shield,
  ArrowRight,
  Lock,
  Mail,
  CheckCircle2,
  Users,
  Receipt,
  Sparkles,
  Database,
  Briefcase,
  ArrowLeft,
  UserCheck,
} from 'lucide-react';
import { UserRole, AccessKey } from '../types';
import { BuyerAccount } from './SuperAdminPanel';

interface LoginScreenProps {
  onLogin: (role: UserRole, keyUsed: string) => void;
  onBackToActivation: () => void;
  companyName: string;
  companyLogo: string;
  buyerAccounts: BuyerAccount[];
  accessKeys: AccessKey[];
}

export const LoginScreen: React.FC<LoginScreenProps> = ({
  onLogin,
  onBackToActivation,
  companyName,
  companyLogo,
  buyerAccounts,
  accessKeys,
}) => {
  const [loginMode, setLoginMode] = useState<'email' | 'pin'>('email');
  const [accessKey, setAccessKey] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const handleEmailPasswordLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanEmail = email.trim().toLowerCase();
    const cleanPass = password.trim();
    setError('');

    // 1. Check local buyerAccounts (synced from Firestore)
    const matchedBuyer = buyerAccounts.find(
      (b) => b.email.toLowerCase() === cleanEmail && b.password === cleanPass
    );
    if (matchedBuyer) {
      localStorage.setItem('workpulse_comp_name', matchedBuyer.companyName);
      onLogin('Admin', cleanEmail);
      return;
    }

    // 2. Query backend API to verify customer credentials in Firestore
    setLoading(true);
    try {
      const res = await fetch('/api/auth/customer-login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: cleanEmail, password: cleanPass }),
      });
      const data = await res.json();
      if (res.ok && data.ok) {
        if (data.companyName) {
          localStorage.setItem('workpulse_comp_name', data.companyName);
        }
        if (data.session) {
          localStorage.setItem('gs_oms_license_session', JSON.stringify(data.session));
        }
        onLogin('Admin', cleanEmail);
        return;
      }
      setError(data.error || 'Invalid Email ID or Password.');
    } catch {
      setError('Invalid Email ID or Password.');
    } finally {
      setLoading(false);
    }
  };

  const handlePinLogin = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanKey = accessKey.trim();

    const matched = accessKeys.find((k) => k.key === cleanKey);
    if (matched) {
      onLogin(matched.role, cleanKey);
    } else {
      setError('Invalid 4-digit Access Key PIN.');
    }
  };

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-950 via-indigo-950 to-blue-950 flex flex-col lg:flex-row items-center justify-center p-4 lg:p-12 selection:bg-blue-500 selection:text-white">
      {/* Left Column: App Advertising & Feature Showcase */}
      <div className="w-full lg:w-1/2 max-w-2xl text-white space-y-8 p-6 lg:p-12">
        <div className="space-y-4">
          <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-blue-500/10 border border-blue-500/30 text-blue-400 text-xs font-bold uppercase tracking-wider">
            <Sparkles className="w-4 h-4 text-blue-400" />
            <span>Global Software • Enterprise HRMS</span>
          </div>
          <h1 className="text-4xl lg:text-6xl font-black tracking-tight text-white">
            Office Management{' '}
            <span className="text-transparent bg-clip-text bg-gradient-to-r from-blue-400 via-indigo-300 to-purple-400">
              System
            </span>
          </h1>
          <p className="text-slate-300 text-base leading-relaxed">
            The complete commercial HR, payroll, attendance, asset, and corporate task management platform for{' '}
            <strong className="text-white">{companyName}</strong>. Backed by Google Firebase & Global Software Licensing.
          </p>
        </div>

        {/* Feature Highlights */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div className="bg-slate-900/80 border border-slate-800 p-4 rounded-2xl flex items-start gap-3.5 shadow-lg">
            <div className="w-10 h-10 rounded-xl bg-blue-600/20 border border-blue-500/30 flex items-center justify-center text-blue-400 shrink-0">
              <Users className="w-5 h-5" />
            </div>
            <div>
              <h3 className="font-bold text-white text-sm">Employee Directory</h3>
              <p className="text-xs text-slate-400 mt-0.5">Complete staff profiles, roles & departments.</p>
            </div>
          </div>

          <div className="bg-slate-900/80 border border-slate-800 p-4 rounded-2xl flex items-start gap-3.5 shadow-lg">
            <div className="w-10 h-10 rounded-xl bg-purple-600/20 border border-purple-500/30 flex items-center justify-center text-purple-400 shrink-0">
              <Receipt className="w-5 h-5" />
            </div>
            <div>
              <h3 className="font-bold text-white text-sm">Global Payroll</h3>
              <p className="text-xs text-slate-400 mt-0.5">Multi-currency salary & allowance automation.</p>
            </div>
          </div>

          <div className="bg-slate-900/80 border border-slate-800 p-4 rounded-2xl flex items-start gap-3.5 shadow-lg">
            <div className="w-10 h-10 rounded-xl bg-emerald-600/20 border border-emerald-500/30 flex items-center justify-center text-emerald-400 shrink-0">
              <CheckCircle2 className="w-5 h-5" />
            </div>
            <div>
              <h3 className="font-bold text-white text-sm">Task & Leave Flow</h3>
              <p className="text-xs text-slate-400 mt-0.5">Real-time task boards & leave approvals.</p>
            </div>
          </div>

          <div className="bg-slate-900/80 border border-slate-800 p-4 rounded-2xl flex items-start gap-3.5 shadow-lg">
            <div className="w-10 h-10 rounded-xl bg-amber-600/20 border border-amber-500/30 flex items-center justify-center text-amber-400 shrink-0">
              <Database className="w-5 h-5" />
            </div>
            <div>
              <h3 className="font-bold text-white text-sm">Firebase Cloud</h3>
              <p className="text-xs text-slate-400 mt-0.5">Isolated customer workspaces & secure Firestore storage.</p>
            </div>
          </div>
        </div>

        <div className="pt-2 flex items-center gap-4 text-xs text-slate-400">
          <div className="flex items-center gap-1.5">
            <CheckCircle2 className="w-4 h-4 text-emerald-400" />
            <span>Enterprise Grade Security</span>
          </div>
          <div className="flex items-center gap-1.5">
            <CheckCircle2 className="w-4 h-4 text-emerald-400" />
            <span>99.9% Uptime SLA</span>
          </div>
        </div>
      </div>

      {/* Right Column: Portal Login Card */}
      <div className="w-full lg:w-1/2 max-w-md flex items-center justify-center p-4">
        <div className="w-full bg-white/95 backdrop-blur-xl rounded-3xl shadow-2xl border border-white/20 p-8 space-y-6">
          <div>
            <button
              onClick={onBackToActivation}
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-600 hover:text-slate-900 cursor-pointer"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>License Screen</span>
            </button>
          </div>

          {/* Header Branding */}
          <div className="text-center">
            {companyLogo ? (
              <img
                src={companyLogo}
                alt={companyName}
                className="h-14 w-auto max-w-[180px] object-contain mx-auto mb-3 drop-shadow-md"
              />
            ) : (
              <div className="w-16 h-16 rounded-2xl bg-gradient-to-tr from-blue-600 via-indigo-600 to-purple-600 text-white flex items-center justify-center mx-auto mb-3 shadow-xl border border-white/20">
                <Briefcase className="w-8 h-8" />
              </div>
            )}
            <h2 className="text-2xl font-black text-slate-900 tracking-tight">Office Portal Login</h2>
            <p className="text-xs font-semibold text-slate-500 mt-1">
              Sign in with your Registered License ID &amp; Password or Staff PIN
            </p>
          </div>

          {/* Login Mode Toggle Tabs */}
          <div className="flex p-1 bg-slate-100 rounded-xl text-xs font-bold">
            <button
              type="button"
              onClick={() => {
                setLoginMode('email');
                setError('');
              }}
              className={`flex-1 py-2 rounded-lg transition-all cursor-pointer flex items-center justify-center gap-1.5 ${
                loginMode === 'email'
                  ? 'bg-white text-[#0B2545] shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Mail className="w-3.5 h-3.5" />
              <span>Email &amp; Password</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setLoginMode('pin');
                setError('');
              }}
              className={`flex-1 py-2 rounded-lg transition-all cursor-pointer flex items-center justify-center gap-1.5 ${
                loginMode === 'pin'
                  ? 'bg-white text-[#0B2545] shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Key className="w-3.5 h-3.5" />
              <span>Staff PIN</span>
            </button>
          </div>

          {error && (
            <div className="p-3.5 rounded-2xl bg-rose-50 border border-rose-200 text-rose-700 text-xs font-semibold flex items-center gap-2.5">
              <span className="w-2 h-2 rounded-full bg-rose-600 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          {/* Mode 1: Email & Password Login */}
          {loginMode === 'email' ? (
            <form onSubmit={handleEmailPasswordLogin} className="space-y-4">
              <div>
                <label className="block text-[11px] font-bold text-slate-700 uppercase tracking-wider mb-1">
                  Registered Email (Login ID) *
                </label>
                <div className="relative">
                  <Mail className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
                  <input
                    type="email"
                    required
                    placeholder="Enter registered email"
                    value={email}
                    onChange={(e) => {
                      setEmail(e.target.value);
                      setError('');
                    }}
                    className="w-full bg-white border border-slate-300 rounded-xl pl-10 pr-4 py-2.5 text-sm text-slate-900 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 font-medium"
                  />
                </div>
              </div>

              <div>
                <label className="block text-[11px] font-bold text-slate-700 uppercase tracking-wider mb-1">
                  Password *
                </label>
                <div className="relative">
                  <Lock className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
                  <input
                    type="password"
                    required
                    placeholder="Enter password"
                    value={password}
                    onChange={(e) => {
                      setPassword(e.target.value);
                      setError('');
                    }}
                    className="w-full bg-white border border-slate-300 rounded-xl pl-10 pr-4 py-2.5 text-sm text-slate-900 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 font-medium"
                  />
                </div>
              </div>

              <button
                type="submit"
                disabled={loading}
                className="w-full bg-blue-600 hover:bg-blue-700 text-white font-bold py-3 rounded-xl shadow-md shadow-blue-600/30 transition-all flex items-center justify-center gap-2 text-xs cursor-pointer disabled:opacity-60"
              >
                <span>{loading ? 'Verifying...' : 'Sign In with Email & Password'}</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </form>
          ) : (
            /* Mode 2: Staff 4-Digit Access Key PIN */
            <div className="bg-slate-50 border border-slate-200 rounded-2xl p-5 space-y-4">
              <div className="flex items-center gap-2 text-slate-900 font-bold text-xs uppercase tracking-wider">
                <Key className="w-4 h-4 text-blue-600" />
                <span>Staff Access Key PIN</span>
              </div>
              <form onSubmit={handlePinLogin} className="space-y-3">
                <div className="relative">
                  <Lock className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
                  <input
                    type="text"
                    maxLength={4}
                    inputMode="numeric"
                    required
                    placeholder="Enter 4-digit PIN"
                    value={accessKey}
                    onChange={(e) => {
                      const val = e.target.value.replace(/\D/g, '').slice(0, 4);
                      setAccessKey(val);
                      setError('');
                    }}
                    className="w-full bg-white border border-slate-200 rounded-xl pl-10 pr-4 py-3 text-lg tracking-widest text-slate-900 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 transition-all font-mono font-bold text-center tabular-nums"
                  />
                </div>
                <button
                  type="submit"
                  className="w-full bg-blue-600 hover:bg-blue-700 text-white font-bold py-3 rounded-xl shadow-md shadow-blue-600/30 transition-all flex items-center justify-center gap-2 text-xs cursor-pointer"
                >
                  <span>Authenticate with PIN</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              </form>
            </div>
          )}

          <div className="text-center pt-2 space-y-1 border-t border-slate-100">
            <p className="text-[11px] text-slate-600 font-medium">
              Copyright Global software contact for support{' '}
              <a
                href="mailto:patelmunaf90@gmail.com"
                className="text-purple-600 underline hover:text-purple-800 font-bold"
              >
                patelmunaf90@gmail.com
              </a>
            </p>
            <span className="text-[10px] text-slate-400 block">
              Office Management System • Enterprise Security
            </span>
          </div>
        </div>
      </div>
    </div>
  );
};
