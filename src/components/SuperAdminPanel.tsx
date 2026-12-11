import React, { useState, useEffect, useCallback } from 'react';
import {
  Shield,
  Key,
  Building2,
  Trash2,
  Plus,
  LogOut,
  CheckCircle2,
  Mail,
  Lock,
  UserCheck,
  Users,
  CreditCard,
  Settings,
  RefreshCw,
  Edit3,
  Eye,
  Power,
  Calendar,
  Monitor,
  Printer,
  Search,
  AlertTriangle,
  X,
  ArrowLeft,
} from 'lucide-react';
import {
  CustomerRecord,
  PaymentGatewayConfig,
  PaymentMethod,
  PaymentRecord,
  SubscriptionPlanConfig,
  SubscriptionPlanId,
} from '../types';
import { db, auth, OperationType, handleFirestoreError } from '../firebase';
import { doc, setDoc, deleteDoc } from 'firebase/firestore';
import { GoogleAuthProvider, signInWithPopup } from 'firebase/auth';
import { PaymentReceiptModal } from './PaymentReceiptModal';

export interface BuyerAccount {
  id: string;
  email: string;
  password: string;
  companyName: string;
  plan: string;
  createdAt: string;
}

interface SuperAdminPanelProps {
  onLogout: () => void;
  onResetData: () => void;
  buyerAccounts: BuyerAccount[];
  setBuyerAccounts: React.Dispatch<React.SetStateAction<BuyerAccount[]>>;
  initialToken?: string | null;
}

type AdminSubTab = 'customers' | 'payments' | 'plans' | 'gateway';

interface AdminStats {
  totalCustomers: number;
  activeCustomers: number;
  expiredCustomers: number;
  monthlySubscribers: number;
  yearlySubscribers: number;
  lifetimeCustomers: number;
  totalRevenue: number;
  upcomingExpirations: number;
}

export const SuperAdminPanel: React.FC<SuperAdminPanelProps> = ({
  onLogout,
  onResetData,
  buyerAccounts,
  initialToken = null,
}) => {
  // Server-signed Super Admin Bearer token held only in React memory
  const [token, setToken] = useState<string | null>(initialToken);
  const [authStatus, setAuthStatus] = useState<'loading' | 'unclaimed' | 'configured'>('loading');
  const [loginEmail, setLoginEmail] = useState('patelmunaf90@gmail.com');
  const [loginPassword, setLoginPassword] = useState('');
  const [authError, setAuthError] = useState('');
  const [authBusy, setAuthBusy] = useState(false);

  // Dashboard Data
  const [activeSubTab, setActiveSubTab] = useState<AdminSubTab>('customers');
  const [customers, setCustomers] = useState<(CustomerRecord & { remainingDays?: number | null })[]>([]);
  const [payments, setPayments] = useState<PaymentRecord[]>([]);
  const [plans, setPlans] = useState<SubscriptionPlanConfig[]>([]);
  const [gatewayConfig, setGatewayConfig] = useState<PaymentGatewayConfig | null>(null);
  const [stats, setStats] = useState<AdminStats>({
    totalCustomers: 0,
    activeCustomers: 0,
    expiredCustomers: 0,
    monthlySubscribers: 0,
    yearlySubscribers: 0,
    lifetimeCustomers: 0,
    totalRevenue: 0,
    upcomingExpirations: 0,
  });

  const [loadingData, setLoadingData] = useState(false);
  const [successMsg, setSuccessMsg] = useState('');
  const [errorMsg, setErrorMsg] = useState('');

  // Filters
  const [searchQuery, setSearchQuery] = useState('');
  const [filterPlan, setFilterPlan] = useState<string>('All');
  const [filterStatus, setFilterStatus] = useState<string>('All');
  const [paymentFilter, setPaymentFilter] = useState<string>('All');

  // Modals
  const [showAddCustomer, setShowAddCustomer] = useState(false);
  const [viewingCustomer, setViewingCustomer] = useState<(CustomerRecord & { remainingDays?: number | null }) | null>(null);
  const [editingCustomer, setEditingCustomer] = useState<(CustomerRecord & { remainingDays?: number | null }) | null>(null);
  const [selectedReceipt, setSelectedReceipt] = useState<PaymentRecord | null>(null);

  // Add Customer Form State
  const [newCust, setNewCust] = useState({
    businessName: '',
    ownerName: '',
    mobile: '',
    email: '',
    country: 'India',
    state: '',
    city: '',
    address: '',
    gstNumber: '',
    plan: 'Yearly' as SubscriptionPlanId,
    paymentStatus: 'Paid' as 'Paid' | 'Pending',
    paymentMethod: 'Cash' as PaymentMethod,
    transactionRef: '',
    maxDevices: 5,
  });

  // Edit / Manage Customer Form State
  const [editForm, setEditForm] = useState({
    businessName: '',
    ownerName: '',
    mobile: '',
    email: '',
    country: '',
    state: '',
    city: '',
    address: '',
    gstNumber: '',
    plan: 'Monthly' as SubscriptionPlanId,
    licenseStatus: 'Active' as CustomerRecord['licenseStatus'],
    maxDevices: 2,
    extendDays: 0,
    expiryDate: '',
    networkServerEnabled: true,
    recalculateExpiryOnPlanChange: false,
  });

  // Legacy Buyer Account Form State (Preserved)
  const [buyerEmail, setBuyerEmail] = useState('');
  const [buyerPassword, setBuyerPassword] = useState('');
  const [buyerCompanyName, setBuyerCompanyName] = useState('');
  const [buyerPlan, setBuyerPlan] = useState('Enterprise Plan');

  const notifySuccess = (msg: string) => {
    setSuccessMsg(msg);
    setErrorMsg('');
    setTimeout(() => setSuccessMsg(''), 4000);
  };

  const notifyError = (msg: string) => {
    setErrorMsg(msg);
    setSuccessMsg('');
  };

  useEffect(() => {
    if (token) return;
    fetch('/api/auth/super-admin/status')
      .then(r => r.json())
      .then(data => {
        setAuthStatus(data.configured ? 'configured' : 'unclaimed');
        if (data.email) setLoginEmail(data.email);
      })
      .catch(() => setAuthStatus('configured'));
  }, [token]);

  const loadOverview = useCallback(async () => {
    if (!token) return;
    setLoadingData(true);
    try {
      const res = await fetch('/api/admin/overview', {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (res.status === 401) {
        setToken(null);
        setAuthError('Session expired. Please authenticate again.');
        return;
      }
      const data = await res.json();
      if (!res.ok) {
        notifyError(data.error || 'Failed to load admin overview.');
        return;
      }
      setCustomers(data.customers || []);
      setPayments(data.payments || []);
      setPlans(data.plans || []);
      setGatewayConfig(data.gatewayConfig || null);
      if (data.stats) setStats(data.stats);
    } catch {
      notifyError('Unable to reach server for Super Admin overview.');
    } finally {
      setLoadingData(false);
    }
  }, [token]);

  useEffect(() => {
    loadOverview();
  }, [loadOverview]);

  // Auth Handlers
  const handleSuperAdminLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError('');
    setAuthBusy(true);
    try {
      const endpoint = authStatus === 'unclaimed' ? '/api/auth/super-admin/claim' : '/api/auth/super-admin/login';
      const res = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: loginEmail, password: loginPassword }),
      });
      const data = await res.json();
      if (!res.ok) {
        if (data.needsClaim) setAuthStatus('unclaimed');
        setAuthError(data.error || 'Authentication failed.');
        return;
      }
      setToken(data.token);
      setLoginPassword('');
    } catch {
      setAuthError('Unable to reach authentication server.');
    } finally {
      setAuthBusy(false);
    }
  };

  const handleGoogleSignIn = async () => {
    setAuthError('');
    setAuthBusy(true);
    try {
      const provider = new GoogleAuthProvider();
      const cred = await signInWithPopup(auth, provider);
      const idToken = await cred.user.getIdToken();
      const res = await fetch('/api/auth/super-admin/google-verify', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ idToken }),
      });
      const data = await res.json();
      if (!res.ok) {
        setAuthError(data.error || 'Google authentication is not authorized for Super Admin.');
        return;
      }
      setToken(data.token);
    } catch (err: any) {
      setAuthError(err?.message || 'Google Sign-In failed or cancelled.');
    } finally {
      setAuthBusy(false);
    }
  };

  // Customer Management Handlers
  const handleCreateCustomer = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!token) return;
    try {
      const res = await fetch('/api/admin/customers', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify(newCust),
      });
      const data = await res.json();
      if (!res.ok) {
        notifyError(data.error || 'Failed to add customer.');
        return;
      }
      setShowAddCustomer(false);
      setNewCust({
        businessName: '',
        ownerName: '',
        mobile: '',
        email: '',
        country: 'India',
        state: '',
        city: '',
        address: '',
        gstNumber: '',
        plan: 'Yearly',
        paymentStatus: 'Paid',
        paymentMethod: 'Cash',
        transactionRef: '',
        maxDevices: 5,
      });
      notifySuccess(`Customer ${data.customer.businessName} added with License Key ${data.customer.licenseKey}`);
      await loadOverview();
    } catch {
      notifyError('Error adding customer.');
    }
  };

  const openEditModal = (c: CustomerRecord & { remainingDays?: number | null }) => {
    setEditingCustomer(c);
    setEditForm({
      businessName: c.businessName,
      ownerName: c.ownerName,
      mobile: c.mobile,
      email: c.email,
      country: c.country,
      state: c.state,
      city: c.city,
      address: c.address,
      gstNumber: c.gstNumber,
      plan: c.plan,
      licenseStatus: c.licenseStatus,
      maxDevices: c.maxDevices,
      extendDays: 0,
      expiryDate: c.expiryDate ? c.expiryDate.split('T')[0] : '',
      networkServerEnabled: Boolean(c.networkServerEnabled),
      recalculateExpiryOnPlanChange: false,
    });
  };

  const handleSaveEditCustomer = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!token || !editingCustomer) return;
    try {
      const payload: Record<string, any> = {
        businessName: editForm.businessName,
        ownerName: editForm.ownerName,
        mobile: editForm.mobile,
        email: editForm.email,
        country: editForm.country,
        state: editForm.state,
        city: editForm.city,
        address: editForm.address,
        gstNumber: editForm.gstNumber,
        plan: editForm.plan,
        licenseStatus: editForm.licenseStatus,
        maxDevices: Number(editForm.maxDevices),
        networkServerEnabled: editForm.networkServerEnabled,
        recalculateExpiryOnPlanChange: editForm.recalculateExpiryOnPlanChange,
      };
      if (Number(editForm.extendDays) > 0) {
        payload.extendDays = Number(editForm.extendDays);
      } else if (editForm.plan !== 'Lifetime' && editForm.expiryDate) {
        payload.expiryDate = new Date(editForm.expiryDate + 'T23:59:59.000Z').toISOString();
      }

      const res = await fetch(`/api/admin/customers/${editingCustomer.customerId}`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) {
        notifyError(data.error || 'Failed to update customer.');
        return;
      }
      setEditingCustomer(null);
      notifySuccess(`Updated customer ${data.customer.businessName}.`);
      await loadOverview();
    } catch {
      notifyError('Error saving customer changes.');
    }
  };

  const handleQuickCustomerAction = async (customerId: string, body: Record<string, any>, successMessage: string) => {
    if (!token) return;
    try {
      const res = await fetch(`/api/admin/customers/${customerId}`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify(body),
      });
      const data = await res.json();
      if (!res.ok) {
        notifyError(data.error || 'Action failed.');
        return;
      }
      notifySuccess(successMessage);
      if (viewingCustomer && viewingCustomer.customerId === customerId) {
        setViewingCustomer(data.customer);
      }
      await loadOverview();
    } catch {
      notifyError('Failed to execute customer action.');
    }
  };

  const handleDeleteCustomer = async (customerId: string, businessName: string) => {
    if (!token) return;
    if (!confirm(`Delete customer "${businessName}" (${customerId})? This removes their license record.`)) return;
    try {
      const res = await fetch(`/api/admin/customers/${customerId}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${token}` },
      });
      if (!res.ok) {
        notifyError('Failed to delete customer.');
        return;
      }
      notifySuccess(`Customer ${businessName} deleted.`);
      await loadOverview();
    } catch {
      notifyError('Error deleting customer.');
    }
  };

  const handleConfirmPayment = async (paymentId: string) => {
    if (!token) return;
    try {
      const res = await fetch(`/api/admin/payments/${paymentId}/confirm`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` },
      });
      const data = await res.json();
      if (!res.ok) {
        notifyError(data.error || 'Failed to confirm payment.');
        return;
      }
      notifySuccess(`Payment ${data.payment.receiptNumber} confirmed & license activated!`);
      await loadOverview();
    } catch {
      notifyError('Error confirming payment.');
    }
  };

  const handleRejectPayment = async (paymentId: string) => {
    if (!token) return;
    try {
      const res = await fetch(`/api/admin/payments/${paymentId}/reject`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` },
      });
      if (!res.ok) {
        notifyError('Failed to reject payment.');
        return;
      }
      notifySuccess('Payment marked as Rejected.');
      await loadOverview();
    } catch {
      notifyError('Error rejecting payment.');
    }
  };

  const handleSavePlans = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!token) return;
    try {
      const res = await fetch('/api/admin/plans', {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ plans }),
      });
      if (!res.ok) {
        notifyError('Failed to update subscription plans.');
        return;
      }
      notifySuccess('Subscription plan prices & device limits updated across Global Software!');
      await loadOverview();
    } catch {
      notifyError('Error saving plans.');
    }
  };

  const handleSaveGateway = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!token || !gatewayConfig) return;
    try {
      const res = await fetch('/api/admin/gateway', {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify(gatewayConfig),
      });
      if (!res.ok) {
        notifyError('Failed to update payment gateway configuration.');
        return;
      }
      notifySuccess('Payment gateway configuration saved.');
      await loadOverview();
    } catch {
      notifyError('Error saving gateway configuration.');
    }
  };

  // Legacy Buyer Account Handlers (Preserved for existing records)
  const handleAddLegacyBuyer = (e: React.FormEvent) => {
    e.preventDefault();
    const email = buyerEmail.trim().toLowerCase();
    const pass = buyerPassword.trim();
    const comp = buyerCompanyName.trim();
    if (!email || !pass || !comp) return;
    if (buyerAccounts.some(b => b.email.toLowerCase() === email)) {
      notifyError('A legacy buyer account with this email already exists.');
      return;
    }
    const newBuyer: BuyerAccount = {
      id: Date.now().toString(),
      email,
      password: pass,
      companyName: comp,
      plan: buyerPlan,
      createdAt: new Date().toISOString().split('T')[0],
    };
    setDoc(doc(db, 'buyerAccounts', newBuyer.id), newBuyer)
      .then(() => {
        setBuyerEmail('');
        setBuyerPassword('');
        setBuyerCompanyName('');
        notifySuccess(`Legacy buyer account created for ${comp}`);
      })
      .catch(err => handleFirestoreError(err, OperationType.CREATE, `buyerAccounts/${newBuyer.id}`));
  };

  const handleDeleteLegacyBuyer = (id: string) => {
    if (confirm('Revoke this legacy buyer account?')) {
      deleteDoc(doc(db, 'buyerAccounts', id))
        .then(() => notifySuccess('Legacy buyer account revoked.'))
        .catch(err => handleFirestoreError(err, OperationType.DELETE, `buyerAccounts/${id}`));
    }
  };

  // ============================================================
  // RENDER: Super Admin Secure Login Gate (if unauthenticated)
  // ============================================================
  if (!token) {
    return (
      <div className="min-h-screen bg-[#0B2545] flex flex-col justify-between p-4 sm:p-8">
        <div className="max-w-md w-full mx-auto my-auto bg-white rounded-xl border border-slate-300 shadow-2xl overflow-hidden">
          <div className="bg-slate-900 text-white px-6 py-4 flex items-center justify-between">
            <div className="flex items-center gap-2.5">
              <Shield className="w-5 h-5 text-amber-400" />
              <div>
                <div className="text-sm font-extrabold tracking-wide">GLOBAL SOFTWARE</div>
                <div className="text-[11px] text-slate-300">Super Admin License Control</div>
              </div>
            </div>
            <button
              onClick={onLogout}
              className="flex items-center gap-1 text-xs font-semibold text-slate-300 hover:text-white cursor-pointer"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>Back</span>
            </button>
          </div>

          <div className="p-6 space-y-5">
            {authStatus === 'unclaimed' ? (
              <div className="bg-amber-50 border border-amber-200 rounded-lg p-3.5 text-xs text-amber-900">
                <strong>First-Run Super Admin Setup:</strong> Set a secure password for{' '}
                <code className="font-mono font-bold">{loginEmail}</code> (stored encrypted via scrypt on the server).
              </div>
            ) : (
              <p className="text-xs text-slate-600">
                Sign in with your authorized Super Admin credentials or Google account to manage commercial licenses, plans, and payments.
              </p>
            )}

            {authError && (
              <div className="p-3 rounded-lg bg-rose-50 border border-rose-200 text-rose-800 text-xs font-semibold">
                {authError}
              </div>
            )}

            <form onSubmit={handleSuperAdminLogin} className="space-y-4">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Super Admin Email</label>
                <div className="relative">
                  <Mail className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="email"
                    required
                    value={loginEmail}
                    onChange={e => setLoginEmail(e.target.value)}
                    className="w-full border border-slate-300 rounded-lg pl-9 pr-3 py-2 text-sm focus:outline-none focus:border-[#0B2545]"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  {authStatus === 'unclaimed' ? 'Create Super Admin Password (min 6 chars)' : 'Super Admin Password'}
                </label>
                <div className="relative">
                  <Lock className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="password"
                    required
                    minLength={authStatus === 'unclaimed' ? 6 : 1}
                    value={loginPassword}
                    onChange={e => setLoginPassword(e.target.value)}
                    placeholder="••••••••"
                    className="w-full border border-slate-300 rounded-lg pl-9 pr-3 py-2 text-sm focus:outline-none focus:border-[#0B2545]"
                  />
                </div>
              </div>

              <button
                type="submit"
                disabled={authBusy || authStatus === 'loading'}
                className="w-full bg-[#0B2545] hover:bg-slate-800 text-white font-bold py-2.5 rounded-lg text-xs cursor-pointer disabled:opacity-60"
              >
                {authBusy
                  ? 'Verifying...'
                  : authStatus === 'unclaimed'
                  ? 'Claim & Enter Super Admin Dashboard'
                  : 'Sign In to Super Admin Dashboard'}
              </button>
            </form>

            <div className="relative flex items-center py-1">
              <div className="flex-grow border-t border-slate-200" />
              <span className="mx-3 text-[11px] font-semibold text-slate-400 uppercase">or</span>
              <div className="flex-grow border-t border-slate-200" />
            </div>

            <button
              type="button"
              onClick={handleGoogleSignIn}
              disabled={authBusy}
              className="w-full border border-slate-300 hover:bg-slate-50 text-slate-800 font-bold py-2.5 rounded-lg text-xs cursor-pointer flex items-center justify-center gap-2"
            >
              <Shield className="w-4 h-4 text-[#0B2545]" />
              <span>Verify via Firebase Google Sign-In</span>
            </button>
          </div>
        </div>
      </div>
    );
  }

  const filteredCustomers = customers.filter(c => {
    const q = searchQuery.toLowerCase();
    const matchesSearch =
      !q ||
      c.businessName.toLowerCase().includes(q) ||
      c.ownerName.toLowerCase().includes(q) ||
      c.email.toLowerCase().includes(q) ||
      c.customerId.toLowerCase().includes(q) ||
      c.licenseKey.toLowerCase().includes(q);
    const matchesPlan = filterPlan === 'All' || c.plan === filterPlan;
    const matchesStatus = filterStatus === 'All' || c.licenseStatus === filterStatus;
    return matchesSearch && matchesPlan && matchesStatus;
  });

  const filteredPayments = payments.filter(p => paymentFilter === 'All' || p.status === paymentFilter);
  const currency = plans[0]?.currency || 'INR';

  // ============================================================
  // RENDER: Full Commercial Super Admin Dashboard
  // ============================================================
  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 flex flex-col">
      {/* Top Bar */}
      <header className="bg-[#0B2545] border-b border-slate-800 px-6 py-3.5 flex flex-wrap items-center justify-between gap-4 sticky top-0 z-40">
        <div className="flex items-center gap-3">
          <div className="w-9 h-9 rounded bg-amber-400 text-[#0B2545] flex items-center justify-center font-extrabold text-sm">
            GS
          </div>
          <div>
            <h1 className="text-sm sm:text-base font-extrabold tracking-wide text-white">
              GLOBAL SOFTWARE — SUPER ADMIN LICENSE PORTAL
            </h1>
            <p className="text-[11px] text-slate-300">
              Authorized Administrator: {loginEmail} · Commercial Subscription & Revenue Control
            </p>
          </div>
        </div>

        <div className="flex items-center gap-3">
          <button
            onClick={loadOverview}
            disabled={loadingData}
            className="flex items-center gap-1.5 bg-white/10 hover:bg-white/20 text-white px-3 py-2 rounded-lg text-xs font-semibold cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loadingData ? 'animate-spin' : ''}`} />
            <span>Refresh</span>
          </button>
          <button
            onClick={() => {
              setToken(null);
              onLogout();
            }}
            className="flex items-center gap-1.5 bg-rose-600 hover:bg-rose-700 text-white px-3.5 py-2 rounded-lg text-xs font-bold cursor-pointer"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span>Logout</span>
          </button>
        </div>
      </header>

      <main className="flex-1 max-w-7xl w-full mx-auto p-6 space-y-6">
        {successMsg && (
          <div className="p-3.5 rounded-lg bg-emerald-950/60 border border-emerald-700 text-emerald-200 text-xs font-semibold flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
            <span>{successMsg}</span>
          </div>
        )}
        {errorMsg && (
          <div className="p-3.5 rounded-lg bg-rose-950/60 border border-rose-700 text-rose-200 text-xs font-semibold flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 text-rose-400 shrink-0" />
            <span>{errorMsg}</span>
          </div>
        )}

        {/* 8 KPI Dashboard Statistics */}
        <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-8 gap-3">
          <div className="bg-slate-900 border border-slate-800 rounded-lg p-4">
            <div className="text-[11px] font-semibold text-slate-400">Total Customers</div>
            <div className="text-2xl font-extrabold text-white mt-1 tabular-nums">{stats.totalCustomers}</div>
          </div>
          <div className="bg-slate-900 border border-slate-800 rounded-lg p-4">
            <div className="text-[11px] font-semibold text-slate-400">Active</div>
            <div className="text-2xl font-extrabold text-emerald-400 mt-1 tabular-nums">{stats.activeCustomers}</div>
          </div>
          <div className="bg-slate-900 border border-slate-800 rounded-lg p-4">
            <div className="text-[11px] font-semibold text-slate-400">Expired</div>
            <div className="text-2xl font-extrabold text-rose-400 mt-1 tabular-nums">{stats.expiredCustomers}</div>
          </div>
          <div className="bg-slate-900 border border-slate-800 rounded-lg p-4">
            <div className="text-[11px] font-semibold text-slate-400">Monthly</div>
            <div className="text-2xl font-extrabold text-blue-400 mt-1 tabular-nums">{stats.monthlySubscribers}</div>
          </div>
          <div className="bg-slate-900 border border-slate-800 rounded-lg p-4">
            <div className="text-[11px] font-semibold text-slate-400">Yearly</div>
            <div className="text-2xl font-extrabold text-indigo-400 mt-1 tabular-nums">{stats.yearlySubscribers}</div>
          </div>
          <div className="bg-slate-900 border border-slate-800 rounded-lg p-4">
            <div className="text-[11px] font-semibold text-slate-400">Lifetime</div>
            <div className="text-2xl font-extrabold text-amber-400 mt-1 tabular-nums">{stats.lifetimeCustomers}</div>
          </div>
          <div className="bg-slate-900 border border-slate-800 rounded-lg p-4">
            <div className="text-[11px] font-semibold text-slate-400">Expiring (7d)</div>
            <div className="text-2xl font-extrabold text-amber-300 mt-1 tabular-nums">{stats.upcomingExpirations}</div>
          </div>
          <div className="bg-slate-900 border border-slate-800 rounded-lg p-4">
            <div className="text-[11px] font-semibold text-slate-400">Total Revenue</div>
            <div className="text-lg font-mono font-extrabold text-emerald-400 mt-1 tabular-nums truncate">
              {currency} {stats.totalRevenue.toLocaleString()}
            </div>
          </div>
        </div>

        {/* Navigation Tabs */}
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-800 pb-3">
          <div className="flex flex-wrap items-center gap-2">
            {[
              { id: 'customers', label: 'Customers & Licenses', icon: Users },
              { id: 'payments', label: 'Payment History & Confirmations', icon: CreditCard },
              { id: 'plans', label: 'Subscription Plans', icon: Key },
              { id: 'gateway', label: 'Gateway & Legacy Accounts', icon: Settings },
            ].map(tab => {
              const Icon = tab.icon;
              const isActive = activeSubTab === tab.id;
              return (
                <button
                  key={tab.id}
                  onClick={() => setActiveSubTab(tab.id as AdminSubTab)}
                  className={`flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-bold transition-colors cursor-pointer whitespace-nowrap ${
                    isActive
                      ? 'bg-amber-400 text-[#0B2545]'
                      : 'bg-slate-900 text-slate-300 hover:bg-slate-800 border border-slate-800'
                  }`}
                >
                  <Icon className="w-4 h-4" />
                  <span>{tab.label}</span>
                </button>
              );
            })}
          </div>

          {activeSubTab === 'customers' && (
            <button
              onClick={() => setShowAddCustomer(true)}
              className="flex items-center gap-2 bg-emerald-600 hover:bg-emerald-700 text-white px-4 py-2 rounded-lg text-xs font-bold cursor-pointer whitespace-nowrap"
            >
              <Plus className="w-4 h-4" />
              <span>Add New Customer</span>
            </button>
          )}
        </div>

        {/* TAB 1: Customers & Licenses */}
        {activeSubTab === 'customers' && (
          <div className="space-y-4">
            <div className="flex flex-col md:flex-row items-stretch md:items-center justify-between gap-3 bg-slate-900 border border-slate-800 p-4 rounded-lg">
              <div className="relative flex-1 max-w-md">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={e => setSearchQuery(e.target.value)}
                  placeholder="Search office, owner, email, Customer ID or License Key..."
                  className="w-full bg-slate-950 border border-slate-700 rounded-lg pl-9 pr-3 py-2 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-amber-400"
                />
              </div>
              <div className="flex items-center gap-3">
                <select
                  value={filterPlan}
                  onChange={e => setFilterPlan(e.target.value)}
                  className="bg-slate-950 border border-slate-700 rounded-lg px-3 py-2 text-xs text-white"
                >
                  <option value="All">All Plans</option>
                  <option value="Monthly">Monthly</option>
                  <option value="Yearly">Yearly</option>
                  <option value="Lifetime">Lifetime</option>
                </select>
                <select
                  value={filterStatus}
                  onChange={e => setFilterStatus(e.target.value)}
                  className="bg-slate-950 border border-slate-700 rounded-lg px-3 py-2 text-xs text-white"
                >
                  <option value="All">All Statuses</option>
                  <option value="Active">Active</option>
                  <option value="Pending">Pending</option>
                  <option value="Expired">Expired</option>
                  <option value="Deactivated">Deactivated</option>
                </select>
              </div>
            </div>

            <div className="bg-slate-900 border border-slate-800 rounded-lg overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-950 text-slate-400 font-semibold border-b border-slate-800">
                    <tr>
                      <th className="py-3.5 px-4">Customer & Office</th>
                      <th className="py-3.5 px-4">Customer ID & Key</th>
                      <th className="py-3.5 px-4">Plan & Expiry</th>
                      <th className="py-3.5 px-4">Devices</th>
                      <th className="py-3.5 px-4">Status</th>
                      <th className="py-3.5 px-4 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-800">
                    {filteredCustomers.length === 0 ? (
                      <tr>
                        <td colSpan={6} className="py-10 text-center text-slate-400">
                          No commercial customers registered matching filter. Click "Add New Customer" to issue a license.
                        </td>
                      </tr>
                    ) : (
                      filteredCustomers.map(c => (
                        <tr key={c.customerId} className="hover:bg-slate-800/40">
                          <td className="py-3.5 px-4">
                            <div className="font-bold text-white">{c.businessName}</div>
                            <div className="text-slate-400">
                              {c.ownerName} · {c.email}
                            </div>
                          </td>
                          <td className="py-3.5 px-4 font-mono tabular-nums">
                            <div className="text-amber-300 font-bold">{c.customerId}</div>
                            <div className="text-slate-300">{c.licenseKey}</div>
                          </td>
                          <td className="py-3.5 px-4 tabular-nums">
                            <div className="font-bold text-white">{c.plan}</div>
                            <div className="text-slate-400">
                              {c.plan === 'Lifetime' || !c.expiryDate
                                ? 'No Expiry'
                                : `${new Date(c.expiryDate).toLocaleDateString()} (${
                                    c.remainingDays !== undefined && c.remainingDays !== null
                                      ? `${c.remainingDays}d left`
                                      : ''
                                  })`}
                            </div>
                          </td>
                          <td className="py-3.5 px-4 font-mono tabular-nums text-slate-300">
                            {c.authorizedDevices?.length || 0} / {c.maxDevices}
                          </td>
                          <td className="py-3.5 px-4">
                            <span
                              className={`font-bold ${
                                c.licenseStatus === 'Active'
                                  ? 'text-emerald-400'
                                  : c.licenseStatus === 'Pending'
                                  ? 'text-amber-400'
                                  : 'text-rose-400'
                              }`}
                            >
                              {c.licenseStatus}
                            </span>
                            <div className="text-[11px] text-slate-400">Pay: {c.paymentStatus}</div>
                          </td>
                          <td className="py-3.5 px-4 text-right">
                            <div className="inline-flex items-center gap-1.5">
                              <button
                                onClick={() => setViewingCustomer(c)}
                                className="p-1.5 rounded bg-slate-800 hover:bg-slate-700 text-slate-200 cursor-pointer"
                                title="View Customer Details"
                              >
                                <Eye className="w-3.5 h-3.5" />
                              </button>
                              <button
                                onClick={() => openEditModal(c)}
                                className="p-1.5 rounded bg-slate-800 hover:bg-slate-700 text-blue-300 cursor-pointer"
                                title="Edit Customer / Plan / Expiry / Device Limits"
                              >
                                <Edit3 className="w-3.5 h-3.5" />
                              </button>
                              <button
                                onClick={() =>
                                  handleQuickCustomerAction(
                                    c.customerId,
                                    {
                                      licenseStatus: c.licenseStatus === 'Active' ? 'Deactivated' : 'Active',
                                    },
                                    `License ${c.licenseStatus === 'Active' ? 'deactivated' : 'activated'} for ${c.businessName}.`
                                  )
                                }
                                className={`p-1.5 rounded cursor-pointer ${
                                  c.licenseStatus === 'Active'
                                    ? 'bg-amber-900/50 hover:bg-amber-800 text-amber-300'
                                    : 'bg-emerald-900/50 hover:bg-emerald-800 text-emerald-300'
                                }`}
                                title={c.licenseStatus === 'Active' ? 'Deactivate License' : 'Activate License'}
                              >
                                <Power className="w-3.5 h-3.5" />
                              </button>
                              <button
                                onClick={() => {
                                  if (confirm(`Regenerate new License Key for ${c.businessName}?`)) {
                                    handleQuickCustomerAction(
                                      c.customerId,
                                      { regenerateKey: true },
                                      `New License Key generated for ${c.businessName}.`
                                    );
                                  }
                                }}
                                className="p-1.5 rounded bg-slate-800 hover:bg-slate-700 text-purple-300 cursor-pointer"
                                title="Generate New License Key"
                              >
                                <Key className="w-3.5 h-3.5" />
                              </button>
                              <button
                                onClick={() => {
                                  if (confirm(`Renew ${c.plan} subscription for ${c.businessName}?`)) {
                                    handleQuickCustomerAction(
                                      c.customerId,
                                      { renewPlan: c.plan, paymentMethod: 'Cash' },
                                      `Renewed ${c.plan} license for ${c.businessName}.`
                                    );
                                  }
                                }}
                                className="p-1.5 rounded bg-emerald-900/50 hover:bg-emerald-800 text-emerald-300 cursor-pointer"
                                title="Renew License"
                              >
                                <RefreshCw className="w-3.5 h-3.5" />
                              </button>
                              <button
                                onClick={() => handleDeleteCustomer(c.customerId, c.businessName)}
                                className="p-1.5 rounded bg-rose-900/50 hover:bg-rose-800 text-rose-300 cursor-pointer"
                                title="Delete Customer"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}

        {/* TAB 2: Payment History & Confirmations */}
        {activeSubTab === 'payments' && (
          <div className="space-y-4">
            <div className="flex items-center justify-between bg-slate-900 border border-slate-800 p-4 rounded-lg">
              <div className="text-xs font-bold text-slate-300">
                Verify & Confirm Customer Payments (Cash / UPI / Bank Transfer / Online)
              </div>
              <select
                value={paymentFilter}
                onChange={e => setPaymentFilter(e.target.value)}
                className="bg-slate-950 border border-slate-700 rounded-lg px-3 py-2 text-xs text-white"
              >
                <option value="All">All Payments</option>
                <option value="Pending Confirmation">Pending Confirmation</option>
                <option value="Confirmed">Confirmed</option>
                <option value="Rejected">Rejected</option>
              </select>
            </div>

            <div className="bg-slate-900 border border-slate-800 rounded-lg overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-950 text-slate-400 font-semibold border-b border-slate-800">
                    <tr>
                      <th className="py-3.5 px-4">Receipt No</th>
                      <th className="py-3.5 px-4">Customer & Office</th>
                      <th className="py-3.5 px-4">Plan</th>
                      <th className="py-3.5 px-4">Method & Ref</th>
                      <th className="py-3.5 px-4 text-right">Total Amount</th>
                      <th className="py-3.5 px-4">Status</th>
                      <th className="py-3.5 px-4 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-800">
                    {filteredPayments.length === 0 ? (
                      <tr>
                        <td colSpan={7} className="py-10 text-center text-slate-400">
                          No payments recorded.
                        </td>
                      </tr>
                    ) : (
                      filteredPayments.map(p => (
                        <tr key={p.id} className="hover:bg-slate-800/40">
                          <td className="py-3.5 px-4 font-mono font-bold text-amber-300 tabular-nums">
                            {p.receiptNumber}
                          </td>
                          <td className="py-3.5 px-4">
                            <div className="font-bold text-white">{p.businessName}</div>
                            <div className="text-slate-400">
                              {p.customerName} · {p.customerId}
                            </div>
                          </td>
                          <td className="py-3.5 px-4 font-semibold text-white">{p.plan}</td>
                          <td className="py-3.5 px-4 text-slate-300">
                            {p.paymentMethod} · <span className="font-mono">{p.transactionRef}</span>
                          </td>
                          <td className="py-3.5 px-4 text-right font-mono font-bold text-white tabular-nums">
                            {p.currency} {(p.totalAmount ?? p.amount).toLocaleString()}
                          </td>
                          <td className="py-3.5 px-4">
                            <span
                              className={`font-bold ${
                                p.status === 'Confirmed'
                                  ? 'text-emerald-400'
                                  : p.status === 'Pending Confirmation'
                                  ? 'text-amber-400'
                                  : 'text-rose-400'
                              }`}
                            >
                              {p.status}
                            </span>
                          </td>
                          <td className="py-3.5 px-4 text-right">
                            <div className="inline-flex items-center gap-2">
                              {p.status === 'Pending Confirmation' && (
                                <>
                                  <button
                                    onClick={() => handleConfirmPayment(p.id)}
                                    className="bg-emerald-600 hover:bg-emerald-700 text-white px-2.5 py-1 rounded text-[11px] font-bold cursor-pointer"
                                  >
                                    Confirm
                                  </button>
                                  <button
                                    onClick={() => handleRejectPayment(p.id)}
                                    className="bg-rose-700 hover:bg-rose-800 text-white px-2.5 py-1 rounded text-[11px] font-bold cursor-pointer"
                                  >
                                    Reject
                                  </button>
                                </>
                              )}
                              <button
                                onClick={() => setSelectedReceipt(p)}
                                className="inline-flex items-center gap-1 bg-slate-800 hover:bg-slate-700 text-slate-200 px-2.5 py-1 rounded text-[11px] font-semibold cursor-pointer"
                              >
                                <Printer className="w-3 h-3" />
                                <span>Receipt</span>
                              </button>
                            </div>
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}

        {/* TAB 3: Subscription Plans Pricing Editor */}
        {activeSubTab === 'plans' && (
          <form onSubmit={handleSavePlans} className="space-y-6">
            <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
              {plans.map((plan, idx) => (
                <div key={plan.id} className="bg-slate-900 border border-slate-800 rounded-xl p-6 space-y-4">
                  <div className="flex items-center justify-between border-b border-slate-800 pb-3">
                    <h3 className="text-base font-extrabold text-white">{plan.name}</h3>
                    <span className="text-xs font-mono text-amber-300">
                      {plan.durationDays ? `${plan.durationDays} Days` : 'No Expiry'}
                    </span>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-400 mb-1">Price ({plan.currency})</label>
                    <input
                      type="number"
                      min={0}
                      value={plan.price}
                      onChange={e => {
                        const updated = [...plans];
                        updated[idx] = { ...plan, price: Number(e.target.value) };
                        setPlans(updated);
                      }}
                      className="w-full bg-slate-950 border border-slate-700 rounded-lg px-3 py-2 text-sm font-mono font-bold text-white"
                    />
                  </div>

                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-semibold text-slate-400 mb-1">Currency</label>
                      <input
                        type="text"
                        value={plan.currency}
                        onChange={e => {
                          const updated = [...plans];
                          updated[idx] = { ...plan, currency: e.target.value };
                          setPlans(updated);
                        }}
                        className="w-full bg-slate-950 border border-slate-700 rounded-lg px-3 py-2 text-xs font-mono text-white"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-slate-400 mb-1">Allowed Devices</label>
                      <input
                        type="number"
                        min={1}
                        max={500}
                        value={plan.maxDevices}
                        onChange={e => {
                          const updated = [...plans];
                          updated[idx] = { ...plan, maxDevices: Number(e.target.value) };
                          setPlans(updated);
                        }}
                        className="w-full bg-slate-950 border border-slate-700 rounded-lg px-3 py-2 text-xs font-mono text-white"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-400 mb-1">Description</label>
                    <textarea
                      rows={2}
                      value={plan.description}
                      onChange={e => {
                        const updated = [...plans];
                        updated[idx] = { ...plan, description: e.target.value };
                        setPlans(updated);
                      }}
                      className="w-full bg-slate-950 border border-slate-700 rounded-lg px-3 py-2 text-xs text-white"
                    />
                  </div>
                </div>
              ))}
            </div>

            <div className="flex justify-end">
              <button
                type="submit"
                className="bg-amber-400 hover:bg-amber-300 text-[#0B2545] px-6 py-2.5 rounded-lg text-xs font-extrabold cursor-pointer"
              >
                Save Subscription Plan Pricing
              </button>
            </div>
          </form>
        )}

        {/* TAB 4: Payment Gateway & Preserved Legacy Accounts */}
        {activeSubTab === 'gateway' && (
          <div className="space-y-8">
            {gatewayConfig && (
              <form
                onSubmit={handleSaveGateway}
                className="bg-slate-900 border border-slate-800 rounded-xl p-6 space-y-5"
              >
                <h3 className="text-base font-extrabold text-white border-b border-slate-800 pb-3">
                  Configurable Payment Gateway & Tax Settings
                </h3>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                  <div>
                    <label className="block text-xs font-semibold text-slate-400 mb-1">UPI ID</label>
                    <input
                      type="text"
                      value={gatewayConfig.upiId}
                      onChange={e => setGatewayConfig({ ...gatewayConfig, upiId: e.target.value })}
                      className="w-full bg-slate-950 border border-slate-700 rounded-lg px-3 py-2 text-xs font-mono text-white"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-400 mb-1">UPI Merchant Name</label>
                    <input
                      type="text"
                      value={gatewayConfig.upiMerchantName}
                      onChange={e => setGatewayConfig({ ...gatewayConfig, upiMerchantName: e.target.value })}
                      className="w-full bg-slate-950 border border-slate-700 rounded-lg px-3 py-2 text-xs text-white"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-400 mb-1">GST / Tax Percentage (%)</label>
                    <input
                      type="number"
                      min={0}
                      max={50}
                      value={gatewayConfig.taxPercentage}
                      onChange={e => setGatewayConfig({ ...gatewayConfig, taxPercentage: Number(e.target.value) })}
                      className="w-full bg-slate-950 border border-slate-700 rounded-lg px-3 py-2 text-xs font-mono text-white"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-400 mb-1">Bank Name</label>
                    <input
                      type="text"
                      value={gatewayConfig.bankName}
                      onChange={e => setGatewayConfig({ ...gatewayConfig, bankName: e.target.value })}
                      className="w-full bg-slate-950 border border-slate-700 rounded-lg px-3 py-2 text-xs text-white"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-400 mb-1">Account Name</label>
                    <input
                      type="text"
                      value={gatewayConfig.accountName}
                      onChange={e => setGatewayConfig({ ...gatewayConfig, accountName: e.target.value })}
                      className="w-full bg-slate-950 border border-slate-700 rounded-lg px-3 py-2 text-xs text-white"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-400 mb-1">Account Number</label>
                    <input
                      type="text"
                      value={gatewayConfig.accountNumber}
                      onChange={e => setGatewayConfig({ ...gatewayConfig, accountNumber: e.target.value })}
                      className="w-full bg-slate-950 border border-slate-700 rounded-lg px-3 py-2 text-xs font-mono text-white"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-400 mb-1">IFSC / SWIFT Code</label>
                    <input
                      type="text"
                      value={gatewayConfig.ifscSwift}
                      onChange={e => setGatewayConfig({ ...gatewayConfig, ifscSwift: e.target.value })}
                      className="w-full bg-slate-950 border border-slate-700 rounded-lg px-3 py-2 text-xs font-mono text-white"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-400 mb-1">Online Gateway Provider</label>
                    <input
                      type="text"
                      value={gatewayConfig.onlineProvider}
                      onChange={e => setGatewayConfig({ ...gatewayConfig, onlineProvider: e.target.value })}
                      className="w-full bg-slate-950 border border-slate-700 rounded-lg px-3 py-2 text-xs text-white"
                    />
                  </div>
                  <div className="flex items-end pb-1">
                    <label className="flex items-center gap-2 text-xs font-semibold text-slate-300 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={gatewayConfig.onlineCheckoutEnabled}
                        onChange={e =>
                          setGatewayConfig({ ...gatewayConfig, onlineCheckoutEnabled: e.target.checked })
                        }
                      />
                      <span>Enable Online Payment Checkout</span>
                    </label>
                  </div>
                </div>

                <div className="flex justify-end">
                  <button
                    type="submit"
                    className="bg-amber-400 hover:bg-amber-300 text-[#0B2545] px-5 py-2 rounded-lg text-xs font-extrabold cursor-pointer"
                  >
                    Save Gateway Config
                  </button>
                </div>
              </form>
            )}

            {/* Preserved Legacy Buyer Accounts Section */}
            <div className="bg-slate-900 border border-slate-800 rounded-xl p-6 space-y-5">
              <div className="flex items-center justify-between border-b border-slate-800 pb-3">
                <div>
                  <h3 className="text-base font-extrabold text-white">Legacy Buyer Accounts (Preserved)</h3>
                  <p className="text-xs text-slate-400">
                    Existing email/password buyer accounts stored in Firestore buyerAccounts collection.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={onResetData}
                  className="text-xs font-semibold text-slate-400 hover:text-white border border-slate-700 px-3 py-1.5 rounded-lg cursor-pointer"
                >
                  Reset Demo Workspace Data
                </button>
              </div>

              <form onSubmit={handleAddLegacyBuyer} className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
                <input
                  type="text"
                  required
                  placeholder="Company Name"
                  value={buyerCompanyName}
                  onChange={e => setBuyerCompanyName(e.target.value)}
                  className="bg-slate-950 border border-slate-700 rounded-lg px-3 py-2 text-xs text-white"
                />
                <input
                  type="email"
                  required
                  placeholder="Email ID"
                  value={buyerEmail}
                  onChange={e => setBuyerEmail(e.target.value)}
                  className="bg-slate-950 border border-slate-700 rounded-lg px-3 py-2 text-xs text-white"
                />
                <input
                  type="text"
                  required
                  placeholder="Password"
                  value={buyerPassword}
                  onChange={e => setBuyerPassword(e.target.value)}
                  className="bg-slate-950 border border-slate-700 rounded-lg px-3 py-2 text-xs text-white"
                />
                <select
                  value={buyerPlan}
                  onChange={e => setBuyerPlan(e.target.value)}
                  className="bg-slate-950 border border-slate-700 rounded-lg px-3 py-2 text-xs text-white"
                >
                  <option value="Enterprise Plan">Enterprise Plan</option>
                  <option value="Yearly Plan">Yearly Plan</option>
                  <option value="Monthly Plan">Monthly Plan</option>
                </select>
                <button
                  type="submit"
                  className="bg-slate-700 hover:bg-slate-600 text-white font-bold py-2 px-4 rounded-lg text-xs cursor-pointer"
                >
                  Add Legacy Buyer
                </button>
              </form>

              <div className="overflow-x-auto border border-slate-800 rounded-lg">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-950 text-slate-400 border-b border-slate-800">
                    <tr>
                      <th className="p-3">Company</th>
                      <th className="p-3">Email</th>
                      <th className="p-3">Plan</th>
                      <th className="p-3">Created</th>
                      <th className="p-3 text-right">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-800 text-slate-300">
                    {buyerAccounts.map(b => (
                      <tr key={b.id}>
                        <td className="p-3 font-semibold text-white">{b.companyName}</td>
                        <td className="p-3">{b.email}</td>
                        <td className="p-3">{b.plan}</td>
                        <td className="p-3">{b.createdAt}</td>
                        <td className="p-3 text-right">
                          <button
                            onClick={() => handleDeleteLegacyBuyer(b.id)}
                            className="text-rose-400 hover:text-rose-300 cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5 inline" />
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}
      </main>

      {/* ADD NEW CUSTOMER MODAL */}
      {showAddCustomer && (
        <div className="fixed inset-0 bg-slate-950/80 backdrop-blur-xs flex items-center justify-center z-50 p-4 overflow-y-auto">
          <div className="bg-slate-900 border border-slate-700 rounded-xl w-full max-w-3xl overflow-hidden my-6">
            <div className="bg-[#0B2545] px-6 py-4 flex items-center justify-between border-b border-slate-700">
              <span className="text-sm font-bold text-white">Add New Commercial Customer & Generate License</span>
              <button onClick={() => setShowAddCustomer(false)} className="text-slate-300 hover:text-white cursor-pointer">
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={handleCreateCustomer} className="p-6 space-y-4 max-h-[80vh] overflow-y-auto text-xs">
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                <div>
                  <label className="block font-semibold text-slate-300 mb-1">Business / Office Name *</label>
                  <input
                    type="text"
                    required
                    value={newCust.businessName}
                    onChange={e => setNewCust({ ...newCust, businessName: e.target.value })}
                    className="w-full bg-slate-950 border border-slate-700 rounded-lg px-3 py-2 text-white"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-300 mb-1">Owner Name *</label>
                  <input
                    type="text"
                    required
                    value={newCust.ownerName}
                    onChange={e => setNewCust({ ...newCust, ownerName: e.target.value })}
                    className="w-full bg-slate-950 border border-slate-700 rounded-lg px-3 py-2 text-white"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-300 mb-1">Mobile Number *</label>
                  <input
                    type="text"
                    required
                    value={newCust.mobile}
                    onChange={e => setNewCust({ ...newCust, mobile: e.target.value })}
                    className="w-full bg-slate-950 border border-slate-700 rounded-lg px-3 py-2 text-white"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-300 mb-1">Email Address *</label>
                  <input
                    type="email"
                    required
                    value={newCust.email}
                    onChange={e => setNewCust({ ...newCust, email: e.target.value })}
                    className="w-full bg-slate-950 border border-slate-700 rounded-lg px-3 py-2 text-white"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-300 mb-1">GST / Tax Number</label>
                  <input
                    type="text"
                    value={newCust.gstNumber}
                    onChange={e => setNewCust({ ...newCust, gstNumber: e.target.value })}
                    className="w-full bg-slate-950 border border-slate-700 rounded-lg px-3 py-2 text-white"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-300 mb-1">Country</label>
                  <input
                    type="text"
                    value={newCust.country}
                    onChange={e => setNewCust({ ...newCust, country: e.target.value })}
                    className="w-full bg-slate-950 border border-slate-700 rounded-lg px-3 py-2 text-white"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-300 mb-1">State</label>
                  <input
                    type="text"
                    value={newCust.state}
                    onChange={e => setNewCust({ ...newCust, state: e.target.value })}
                    className="w-full bg-slate-950 border border-slate-700 rounded-lg px-3 py-2 text-white"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-300 mb-1">City</label>
                  <input
                    type="text"
                    value={newCust.city}
                    onChange={e => setNewCust({ ...newCust, city: e.target.value })}
                    className="w-full bg-slate-950 border border-slate-700 rounded-lg px-3 py-2 text-white"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-300 mb-1">Address</label>
                  <input
                    type="text"
                    value={newCust.address}
                    onChange={e => setNewCust({ ...newCust, address: e.target.value })}
                    className="w-full bg-slate-950 border border-slate-700 rounded-lg px-3 py-2 text-white"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-300 mb-1">Subscription Plan</label>
                  <select
                    value={newCust.plan}
                    onChange={e => setNewCust({ ...newCust, plan: e.target.value as SubscriptionPlanId })}
                    className="w-full bg-slate-950 border border-slate-700 rounded-lg px-3 py-2 text-white"
                  >
                    <option value="Monthly">Monthly (30 Days)</option>
                    <option value="Yearly">Yearly (365 Days)</option>
                    <option value="Lifetime">Lifetime (Offline Versions Only)</option>
                  </select>
                </div>
                <div>
                  <label className="block font-semibold text-slate-300 mb-1">Payment Status</label>
                  <select
                    value={newCust.paymentStatus}
                    onChange={e => setNewCust({ ...newCust, paymentStatus: e.target.value as 'Paid' | 'Pending' })}
                    className="w-full bg-slate-950 border border-slate-700 rounded-lg px-3 py-2 text-white"
                  >
                    <option value="Paid">Paid (Activate Immediately)</option>
                    <option value="Pending">Pending Verification</option>
                  </select>
                </div>
                <div>
                  <label className="block font-semibold text-slate-300 mb-1">Payment Method</label>
                  <select
                    value={newCust.paymentMethod}
                    onChange={e => setNewCust({ ...newCust, paymentMethod: e.target.value as PaymentMethod })}
                    className="w-full bg-slate-950 border border-slate-700 rounded-lg px-3 py-2 text-white"
                  >
                    <option value="Cash">Cash</option>
                    <option value="UPI">UPI</option>
                    <option value="Bank Transfer">Bank Transfer</option>
                    <option value="Online Payment">Online Payment</option>
                  </select>
                </div>
              </div>
              <div className="flex justify-end gap-3 pt-4 border-t border-slate-800">
                <button
                  type="button"
                  onClick={() => setShowAddCustomer(false)}
                  className="px-4 py-2 border border-slate-700 rounded-lg text-slate-300 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="bg-emerald-600 hover:bg-emerald-700 text-white px-5 py-2 rounded-lg font-bold cursor-pointer"
                >
                  Create Customer & Issue License
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* VIEW CUSTOMER DETAILS MODAL */}
      {viewingCustomer && (
        <div className="fixed inset-0 bg-slate-950/80 backdrop-blur-xs flex items-center justify-center z-50 p-4 overflow-y-auto">
          <div className="bg-slate-900 border border-slate-700 rounded-xl w-full max-w-2xl overflow-hidden my-6">
            <div className="bg-[#0B2545] px-6 py-4 flex items-center justify-between border-b border-slate-700">
              <div>
                <h3 className="text-sm font-bold text-white">{viewingCustomer.businessName}</h3>
                <p className="text-[11px] text-slate-300 font-mono">
                  {viewingCustomer.customerId} · {viewingCustomer.licenseKey}
                </p>
              </div>
              <button onClick={() => setViewingCustomer(null)} className="text-slate-300 hover:text-white cursor-pointer">
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="p-6 space-y-5 text-xs max-h-[80vh] overflow-y-auto">
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-4 bg-slate-950 border border-slate-800 p-4 rounded-lg">
                <div>
                  <span className="text-slate-400 block">Owner Name</span>
                  <span className="font-bold text-white">{viewingCustomer.ownerName}</span>
                </div>
                <div>
                  <span className="text-slate-400 block">Email</span>
                  <span className="font-bold text-white">{viewingCustomer.email}</span>
                </div>
                <div>
                  <span className="text-slate-400 block">Mobile</span>
                  <span className="font-bold text-white">{viewingCustomer.mobile}</span>
                </div>
                <div>
                  <span className="text-slate-400 block">Location</span>
                  <span className="font-semibold text-slate-200">
                    {viewingCustomer.city}, {viewingCustomer.state}, {viewingCustomer.country}
                  </span>
                </div>
                <div>
                  <span className="text-slate-400 block">GST / Tax No</span>
                  <span className="font-mono font-semibold text-slate-200">{viewingCustomer.gstNumber}</span>
                </div>
                <div>
                  <span className="text-slate-400 block">Plan / Status</span>
                  <span className="font-bold text-emerald-400">
                    {viewingCustomer.plan} · {viewingCustomer.licenseStatus}
                  </span>
                </div>
              </div>

              <div>
                <div className="font-bold text-slate-300 mb-2 flex items-center gap-2">
                  <Monitor className="w-4 h-4 text-amber-400" />
                  <span>
                    Authorized Devices ({viewingCustomer.authorizedDevices?.length || 0} / {viewingCustomer.maxDevices})
                  </span>
                </div>
                {(!viewingCustomer.authorizedDevices || viewingCustomer.authorizedDevices.length === 0) ? (
                  <div className="text-slate-500 italic">No workstations authorized yet.</div>
                ) : (
                  <div className="space-y-2">
                    {viewingCustomer.authorizedDevices.map(d => (
                      <div
                        key={d.deviceId}
                        className="flex items-center justify-between bg-slate-950 border border-slate-800 p-3 rounded-lg"
                      >
                        <div>
                          <div className="font-bold text-white">{d.deviceName}</div>
                          <div className="font-mono text-[11px] text-slate-400">
                            {d.deviceId} · Last seen {new Date(d.lastSeenAt).toLocaleString()}
                          </div>
                        </div>
                        <button
                          onClick={() =>
                            handleQuickCustomerAction(
                              viewingCustomer.customerId,
                              { revokeDeviceId: d.deviceId },
                              'Device slot revoked.'
                            )
                          }
                          className="text-rose-400 hover:text-rose-300 font-bold cursor-pointer"
                        >
                          Revoke
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* EDIT CUSTOMER / LICENSE CONTROLS MODAL */}
      {editingCustomer && (
        <div className="fixed inset-0 bg-slate-950/80 backdrop-blur-xs flex items-center justify-center z-50 p-4 overflow-y-auto">
          <div className="bg-slate-900 border border-slate-700 rounded-xl w-full max-w-2xl overflow-hidden my-6">
            <div className="bg-[#0B2545] px-6 py-4 flex items-center justify-between border-b border-slate-700">
              <span className="text-sm font-bold text-white">
                Manage Customer & License — {editingCustomer.customerId}
              </span>
              <button onClick={() => setEditingCustomer(null)} className="text-slate-300 hover:text-white cursor-pointer">
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={handleSaveEditCustomer} className="p-6 space-y-4 max-h-[80vh] overflow-y-auto text-xs">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block font-semibold text-slate-300 mb-1">Business Name</label>
                  <input
                    type="text"
                    required
                    value={editForm.businessName}
                    onChange={e => setEditForm({ ...editForm, businessName: e.target.value })}
                    className="w-full bg-slate-950 border border-slate-700 rounded-lg px-3 py-2 text-white"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-300 mb-1">Owner Name</label>
                  <input
                    type="text"
                    required
                    value={editForm.ownerName}
                    onChange={e => setEditForm({ ...editForm, ownerName: e.target.value })}
                    className="w-full bg-slate-950 border border-slate-700 rounded-lg px-3 py-2 text-white"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-300 mb-1">Email</label>
                  <input
                    type="email"
                    required
                    value={editForm.email}
                    onChange={e => setEditForm({ ...editForm, email: e.target.value })}
                    className="w-full bg-slate-950 border border-slate-700 rounded-lg px-3 py-2 text-white"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-300 mb-1">Mobile</label>
                  <input
                    type="text"
                    value={editForm.mobile}
                    onChange={e => setEditForm({ ...editForm, mobile: e.target.value })}
                    className="w-full bg-slate-950 border border-slate-700 rounded-lg px-3 py-2 text-white"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-300 mb-1">Subscription Plan</label>
                  <select
                    value={editForm.plan}
                    onChange={e =>
                      setEditForm({ ...editForm, plan: e.target.value as SubscriptionPlanId })
                    }
                    className="w-full bg-slate-950 border border-slate-700 rounded-lg px-3 py-2 text-white"
                  >
                    <option value="Monthly">Monthly (30 Days)</option>
                    <option value="Yearly">Yearly (365 Days)</option>
                    <option value="Lifetime">Lifetime (Offline Versions Only)</option>
                  </select>
                </div>
                <div>
                  <label className="block font-semibold text-slate-300 mb-1">License Status</label>
                  <select
                    value={editForm.licenseStatus}
                    onChange={e =>
                      setEditForm({
                        ...editForm,
                        licenseStatus: e.target.value as CustomerRecord['licenseStatus'],
                      })
                    }
                    className="w-full bg-slate-950 border border-slate-700 rounded-lg px-3 py-2 text-white"
                  >
                    <option value="Active">Active</option>
                    <option value="Pending">Pending</option>
                    <option value="Expired">Expired</option>
                    <option value="Deactivated">Deactivated</option>
                  </select>
                </div>
                <div>
                  <label className="block font-semibold text-slate-300 mb-1">Device Limit (Max Devices)</label>
                  <input
                    type="number"
                    min={1}
                    max={500}
                    value={editForm.maxDevices}
                    onChange={e => setEditForm({ ...editForm, maxDevices: Number(e.target.value) })}
                    className="w-full bg-slate-950 border border-slate-700 rounded-lg px-3 py-2 text-white font-mono"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-300 mb-1">Extend Expiry By (Days)</label>
                  <input
                    type="number"
                    min={0}
                    value={editForm.extendDays}
                    onChange={e => setEditForm({ ...editForm, extendDays: Number(e.target.value) })}
                    placeholder="e.g. 30"
                    className="w-full bg-slate-950 border border-slate-700 rounded-lg px-3 py-2 text-white font-mono"
                  />
                </div>
                {editForm.plan !== 'Lifetime' && (
                  <div>
                    <label className="block font-semibold text-slate-300 mb-1">Explicit Expiry Date</label>
                    <input
                      type="date"
                      value={editForm.expiryDate}
                      onChange={e => setEditForm({ ...editForm, expiryDate: e.target.value })}
                      className="w-full bg-slate-950 border border-slate-700 rounded-lg px-3 py-2 text-white"
                    />
                  </div>
                )}
                <div className="flex flex-col justify-end gap-2">
                  <label className="flex items-center gap-2 text-slate-300 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={editForm.networkServerEnabled}
                      onChange={e =>
                        setEditForm({ ...editForm, networkServerEnabled: e.target.checked })
                      }
                    />
                    <span>Enable Network License Server</span>
                  </label>
                  <label className="flex items-center gap-2 text-slate-300 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={editForm.recalculateExpiryOnPlanChange}
                      onChange={e =>
                        setEditForm({
                          ...editForm,
                          recalculateExpiryOnPlanChange: e.target.checked,
                        })
                      }
                    />
                    <span>Reset Expiry Duration on Plan Change</span>
                  </label>
                </div>
              </div>

              <div className="flex justify-end gap-3 pt-4 border-t border-slate-800">
                <button
                  type="button"
                  onClick={() => setEditingCustomer(null)}
                  className="px-4 py-2 border border-slate-700 rounded-lg text-slate-300 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="bg-amber-400 hover:bg-amber-300 text-[#0B2545] px-5 py-2 rounded-lg font-extrabold cursor-pointer"
                >
                  Save Customer & License Changes
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {selectedReceipt && (
        <PaymentReceiptModal payment={selectedReceipt} onClose={() => setSelectedReceipt(null)} />
      )}
    </div>
  );
};
