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
    <div className="min-h-screen bg-gradient-to-br from-[#071931] via-[#0B2545] to-[#0D4A6B] flex flex-col lg:flex-row items-center justify-center p-4 lg:p-12 selection:bg-blue-500 selection:text-white">
      {/* Left Column: Software Brand & Feature Showcase */}
      <div className="w-full lg:w-1/2 max-w-2xl text-white space-y-8 p-6 lg:p-12">
        <div className="space-y-4">
          <div className="flex items-center gap-3">
            <img
              src="/assets/aistudio/global_software_icon_transparent.png"
              alt="Global Software"
              className="h-10 w-10 object-contain drop-shadow-md"
            />
            <span className="text-xs font-bold tracking-wider uppercase text-amber-300">
              Global Software · Commercial Enterprise Suite
            </span>
          </div>
          <h1 className="text-4xl lg:text-5xl font-black tracking-tight text-white leading-tight [text-wrap:balance]">
            Office Management{' '}
            <span className="text-transparent bg-clip-text bg-gradient-to-r from-sky-300 via-teal-300 to-amber-300">
              System
            </span>
          </h1>
          <p className="text-slate-200 text-base leading-relaxed max-w-xl">
            The unified commercial HR, payroll, attendance, asset, and corporate workflow platform for{' '}
            <strong className="text-white">{companyName}</strong>.
          </p>
        </div>

        {/* Colour-Coded Module Highlights */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div className="bg-white/8 border border-white/15 p-4 rounded-xl flex items-start gap-3.5 shadow-md">
            <div className="w-10 h-10 rounded-lg bg-blue-500/25 border border-blue-400/40 flex items-center justify-center text-sky-300 shrink-0">
              <Users className="w-5 h-5" />
            </div>
            <div>
              <h3 className="font-bold text-white text-sm">Employee Directory</h3>
              <p className="text-xs text-slate-300 mt-0.5">Staff profiles, roles &amp; department controls.</p>
            </div>
          </div>

          <div className="bg-white/8 border border-white/15 p-4 rounded-xl flex items-start gap-3.5 shadow-md">
            <div className="w-10 h-10 rounded-lg bg-teal-500/25 border border-teal-400/40 flex items-center justify-center text-teal-300 shrink-0">
              <Receipt className="w-5 h-5" />
            </div>
            <div>
              <h3 className="font-bold text-white text-sm">Payroll &amp; Payslips</h3>
              <p className="text-xs text-slate-300 mt-0.5">Automated salary, deductions &amp; printable slips.</p>
            </div>
          </div>

          <div className="bg-white/8 border border-white/15 p-4 rounded-xl flex items-start gap-3.5 shadow-md">
            <div className="w-10 h-10 rounded-lg bg-emerald-500/25 border border-emerald-400/40 flex items-center justify-center text-emerald-300 shrink-0">
              <CheckCircle2 className="w-5 h-5" />
            </div>
            <div>
              <h3 className="font-bold text-white text-sm">Task &amp; Leave Flow</h3>
              <p className="text-xs text-slate-300 mt-0.5">Real-time task tracking &amp; leave approvals.</p>
            </div>
          </div>

          <div className="bg-white/8 border border-white/15 p-4 rounded-xl flex items-start gap-3.5 shadow-md">
            <div className="w-10 h-10 rounded-lg bg-amber-500/25 border border-amber-400/40 flex items-center justify-center text-amber-300 shrink-0">
              <Database className="w-5 h-5" />
            </div>
            <div>
              <h3 className="font-bold text-white text-sm">Secure Cloud Sync</h3>
              <p className="text-xs text-slate-300 mt-0.5">Isolated company workspace &amp; backup safety.</p>
            </div>
          </div>
        </div>

        <div className="pt-2 flex flex-wrap items-center gap-5 text-xs text-slate-300">
          <div className="flex items-center gap-1.5">
            <CheckCircle2 className="w-4 h-4 text-emerald-400" />
            <span>Licensed Enterprise Security</span>
          </div>
          <div className="flex items-center gap-1.5">
            <Shield className="w-4 h-4 text-sky-400" />
            <span>Role-Based Access Control</span>
          </div>
        </div>
      </div>

      {/* Right Column: Portal Login Card */}
      <div className="w-full lg:w-1/2 max-w-md flex items-center justify-center p-4">
        <div className="w-full bg-white rounded-2xl shadow-2xl border border-slate-200 overflow-hidden">
          <div className="h-1.5 w-full bg-gradient-to-r from-[#0B2545] via-blue-600 via-teal-500 to-amber-500" />
          <div className="p-8 space-y-6">
            <div>
              <button
                onClick={onBackToActivation}
                className="inline-flex items-center gap-1.5 text-xs font-bold text-[#0B2545] hover:text-blue-700 cursor-pointer"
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
                  className="h-14 w-auto max-w-[180px] object-contain mx-auto mb-3 drop-shadow-sm"
                />
              ) : (
                <div className="w-16 h-16 rounded-xl bg-gradient-to-tr from-[#0B2545] via-blue-600 to-teal-500 text-white flex items-center justify-center mx-auto mb-3 shadow-lg">
                  <Briefcase className="w-8 h-8" />
                </div>
              )}
              <h2 className="text-2xl font-black text-[#0B2545] tracking-tight">Office Portal Login</h2>
              <p className="text-xs font-semibold text-slate-500 mt-1">
                Sign in with your Registered License ID &amp; Password or Staff PIN
              </p>
            </div>

            {/* Login Mode Toggle Tabs */}
            <div className="flex p-1 bg-slate-100 rounded-xl text-xs font-bold border border-slate-200">
              <button
                type="button"
                onClick={() => {
                  setLoginMode('email');
                  setError('');
                }}
                className={`flex-1 py-2 rounded-lg transition-all cursor-pointer flex items-center justify-center gap-1.5 whitespace-nowrap ${
                  loginMode === 'email'
                    ? 'bg-gradient-to-r from-[#0B2545] to-blue-700 text-white shadow-sm'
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
                className={`flex-1 py-2 rounded-lg transition-all cursor-pointer flex items-center justify-center gap-1.5 whitespace-nowrap ${
                  loginMode === 'pin'
                    ? 'bg-gradient-to-r from-[#0B2545] to-teal-600 text-white shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <Key className="w-3.5 h-3.5" />
                <span>Staff PIN</span>
              </button>
            </div>

            {error && (
              <div className="p-3.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs font-semibold flex items-center gap-2.5">
                <Shield className="w-4 h-4 text-rose-600 shrink-0" />
                <span>{error}</span>
              </div>
            )}

            {/* Mode 1: Email & Password Login */}
            {loginMode === 'email' ? (
              <form onSubmit={handleEmailPasswordLogin} className="space-y-4">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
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
                      className="w-full bg-white border border-slate-300 rounded-xl pl-10 pr-4 py-2.5 text-sm text-slate-900 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-600 font-medium"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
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
                      className="w-full bg-white border border-slate-300 rounded-xl pl-10 pr-4 py-2.5 text-sm text-slate-900 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-600 font-medium"
                    />
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={loading}
                  className="w-full bg-gradient-to-r from-[#0B2545] via-blue-700 to-blue-600 hover:from-[#133A6B] hover:to-blue-500 text-white font-bold py-3 rounded-xl shadow-md shadow-blue-900/20 transition-all flex items-center justify-center gap-2 text-xs cursor-pointer disabled:opacity-60"
                >
                  <span>{loading ? 'Verifying...' : 'Sign In with Email & Password'}</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              </form>
            ) : (
              /* Mode 2: Staff 4-Digit Access Key PIN */
              <div className="bg-slate-50 border border-slate-200 rounded-xl p-5 space-y-4">
                <div className="flex items-center gap-2 text-[#0B2545] font-bold text-xs">
                  <Key className="w-4 h-4 text-teal-600" />
                  <span>Staff 4-Digit Access Key PIN</span>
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
                      className="w-full bg-white border border-slate-300 rounded-xl pl-10 pr-4 py-3 text-lg tracking-widest text-slate-900 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-teal-500/20 focus:border-teal-600 transition-all font-mono font-bold text-center tabular-nums"
                    />
                  </div>
                  <button
                    type="submit"
                    className="w-full bg-gradient-to-r from-teal-700 to-emerald-600 hover:from-teal-600 hover:to-emerald-500 text-white font-bold py-3 rounded-xl shadow-md shadow-teal-900/20 transition-all flex items-center justify-center gap-2 text-xs cursor-pointer"
                  >
                    <span>Authenticate with PIN</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                </form>
              </div>
            )}

            <div className="text-center pt-3 space-y-1 border-t border-slate-100">
              <p className="text-[11px] text-slate-600 font-medium">
                Copyright Global Software · Contact support:{' '}
                <a
                  href="mailto:patelmunaf90@gmail.com"
                  className="text-blue-700 underline hover:text-blue-900 font-bold"
                >
                  patelmunaf90@gmail.com
                </a>
              </p>
              <span className="text-[10px] text-slate-400 block">
                Office Management System · Enterprise Security
              </span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
