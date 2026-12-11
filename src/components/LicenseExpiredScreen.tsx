import React, { useState, useEffect } from 'react';
import { AlertTriangle, CreditCard, RefreshCw, ShieldAlert, Key, LogOut, CheckCircle2, Lock } from 'lucide-react';
import {
  CustomerRecord,
  SubscriptionPlanConfig,
  SubscriptionPlanId,
  PaymentMethod,
  PaymentGatewayConfig,
  PaymentRecord,
} from '../types';
import { PaymentReceiptModal } from './PaymentReceiptModal';

interface LicenseExpiredScreenProps {
  customer: CustomerRecord;
  onLicenseRestored: (updatedCustomer: CustomerRecord) => void;
  onSwitchToDemo: () => void;
  onBackToActivation: () => void;
}

export const LicenseExpiredScreen: React.FC<LicenseExpiredScreenProps> = ({
  customer,
  onLicenseRestored,
  onSwitchToDemo,
  onBackToActivation,
}) => {
  const [plans, setPlans] = useState<SubscriptionPlanConfig[]>([]);
  const [gateway, setGateway] = useState<PaymentGatewayConfig | null>(null);
  const [selectedPlan, setSelectedPlan] = useState<SubscriptionPlanId>(customer.plan || 'Yearly');
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('Online Payment');
  const [transactionRef, setTransactionRef] = useState('');
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [pendingPayment, setPendingPayment] = useState<PaymentRecord | null>(null);
  const [onlineChallenge, setOnlineChallenge] = useState<{ orderId: string; challengeToken: string } | null>(null);
  const [gatewayOtp, setGatewayOtp] = useState('');
  const [showReceipt, setShowReceipt] = useState(false);

  useEffect(() => {
    Promise.all([
      fetch('/api/plans').then(r => r.json()),
      fetch('/api/gateway-config').then(r => r.json()),
    ])
      .then(([pData, gData]) => {
        if (Array.isArray(pData.plans)) setPlans(pData.plans);
        if (gData.config) setGateway(gData.config);
      })
      .catch(() => {});
  }, []);

  const planObj = plans.find(p => p.id === selectedPlan);
  const baseAmt = planObj?.price || 0;
  const taxPct = gateway?.taxPercentage ?? 0;
  const totalAmt = baseAmt + Math.round((baseAmt * taxPct) / 100);

  const handleRenewSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setMessage('');
    setLoading(true);
    try {
      const res = await fetch('/api/payments/submit', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          customerId: customer.customerId,
          licenseKey: customer.licenseKey,
          plan: selectedPlan,
          paymentMethod,
          transactionRef,
          notes: `Renewal after expiry (${customer.customerId})`,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || 'Renewal submission failed.');
        return;
      }
      setPendingPayment(data.payment);
      if (data.onlineChallenge) {
        setOnlineChallenge(data.onlineChallenge);
      } else {
        setMessage(
          `Renewal payment submitted (Receipt ${data.payment.receiptNumber}). Once verified by Global Software Super Admin, click "Check Renewal Status" to restore access immediately.`
        );
      }
    } catch {
      setError('Failed to connect to licensing server.');
    } finally {
      setLoading(false);
    }
  };

  const handleConfirmOnline = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!onlineChallenge || !pendingPayment) return;
    setError('');
    setLoading(true);
    try {
      const res = await fetch('/api/payments/verify-online', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          orderId: onlineChallenge.orderId,
          challengeToken: onlineChallenge.challengeToken,
          paymentId: pendingPayment.id,
          gatewayOtp,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || 'Verification failed.');
        return;
      }
      onLicenseRestored(data.customer);
    } catch {
      setError('Online payment verification error.');
    } finally {
      setLoading(false);
    }
  };

  const handleCheckStatus = async () => {
    setError('');
    setLoading(true);
    try {
      const res = await fetch('/api/license/verify', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          customerId: customer.customerId,
          licenseKey: customer.licenseKey,
        }),
      });
      const data = await res.json();
      if (data.valid && data.customer) {
        onLicenseRestored(data.customer);
      } else {
        setError('Subscription is still expired or pending payment confirmation.');
      }
    } catch {
      setError('Unable to check license status.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#ECEEF2] flex flex-col">
      {/* Navy Title Bar */}
      <header className="bg-[#0B2545] text-white px-6 py-3.5 flex items-center justify-between border-b border-slate-800">
        <div>
          <div className="text-sm font-extrabold tracking-wide">GLOBAL SOFTWARE</div>
          <div className="text-[11px] text-slate-300">OFFICE MANAGEMENT SYSTEM — LICENSE EXPIRED</div>
        </div>
        <button
          onClick={onBackToActivation}
          className="flex items-center gap-1.5 text-xs font-semibold text-slate-200 hover:text-white border border-white/20 px-3 py-1.5 rounded-md cursor-pointer"
        >
          <LogOut className="w-3.5 h-3.5" />
          <span>Activation Menu</span>
        </button>
      </header>

      <main className="flex-1 flex items-center justify-center p-4 sm:p-8">
        <div className="w-full max-w-2xl bg-white border border-slate-300 rounded-xl shadow-xl overflow-hidden">
          <div className="bg-rose-50 border-b border-rose-200 px-6 py-5 flex items-start gap-4">
            <div className="w-11 h-11 rounded-lg bg-rose-100 text-rose-700 flex items-center justify-center shrink-0">
              <ShieldAlert className="w-6 h-6" />
            </div>
            <div>
              <h1 className="text-lg font-extrabold text-slate-900">
                Commercial License Expired — Paid Features Locked
              </h1>
              <p className="text-xs text-slate-700 mt-1">
                Your <strong>{customer.plan}</strong> subscription for <strong>{customer.businessName}</strong> ({customer.customerId}) expired
                {customer.expiryDate ? ` on ${new Date(customer.expiryDate).toLocaleDateString()}` : ''}. All your existing office records are safely preserved in Firebase. Renew now to restore full access.
              </p>
            </div>
          </div>

          <div className="p-6 space-y-6">
            {error && (
              <div className="p-3.5 rounded-lg bg-rose-50 border border-rose-200 text-rose-800 text-xs font-semibold flex items-center gap-2">
                <AlertTriangle className="w-4 h-4 shrink-0" />
                <span>{error}</span>
              </div>
            )}
            {message && (
              <div className="p-3.5 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-semibold flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 shrink-0" />
                <span>{message}</span>
              </div>
            )}

            {onlineChallenge && pendingPayment ? (
              <form onSubmit={handleConfirmOnline} className="bg-slate-50 border border-slate-200 rounded-xl p-5 space-y-4">
                <div className="flex items-center gap-2 text-sm font-bold text-[#0B2545]">
                  <Lock className="w-4 h-4" />
                  <span>Verify Online Renewal Payment (Order {onlineChallenge.orderId})</span>
                </div>
                <p className="text-xs text-slate-600">
                  Total Payable: <strong className="font-mono tabular-nums">{pendingPayment.currency} {totalAmt.toLocaleString()}</strong>. Enter your 4+ digit gateway verification code to immediately restore your license.
                </p>
                <div className="flex flex-col sm:flex-row gap-3">
                  <input
                    type="text"
                    required
                    minLength={4}
                    placeholder="Enter Gateway OTP / Verification Code"
                    value={gatewayOtp}
                    onChange={e => setGatewayOtp(e.target.value)}
                    className="flex-1 border border-slate-300 rounded-lg px-3.5 py-2 text-sm font-mono bg-white"
                  />
                  <button
                    type="submit"
                    disabled={loading}
                    className="bg-[#0B2545] hover:bg-slate-800 text-white px-5 py-2 rounded-lg text-xs font-bold cursor-pointer"
                  >
                    {loading ? 'Verifying...' : 'Confirm & Restore Access'}
                  </button>
                </div>
              </form>
            ) : (
              <form onSubmit={handleRenewSubmit} className="space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  {plans.map(plan => (
                    <button
                      type="button"
                      key={plan.id}
                      onClick={() => setSelectedPlan(plan.id)}
                      className={`text-left p-3.5 rounded-lg border cursor-pointer transition-all ${
                        selectedPlan === plan.id
                          ? 'border-[#0B2545] bg-slate-50 ring-2 ring-[#0B2545]/15'
                          : 'border-slate-200 hover:border-slate-300'
                      }`}
                    >
                      <div className="text-xs font-bold text-slate-900">{plan.name}</div>
                      <div className="text-lg font-extrabold font-mono text-[#0B2545] tabular-nums mt-1">
                        {plan.currency} {plan.price.toLocaleString()}
                      </div>
                      <div className="text-[11px] text-slate-500 mt-0.5">
                        {plan.durationDays ? `${plan.durationDays} Days` : 'Only for Offline Versions'}
                      </div>
                    </button>
                  ))}
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">Renewal Payment Method</label>
                    <select
                      value={paymentMethod}
                      onChange={e => setPaymentMethod(e.target.value as PaymentMethod)}
                      className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm bg-white"
                    >
                      <option value="Online Payment">Online Payment</option>
                      <option value="UPI">UPI ({gateway?.upiId || 'globalsoftware@upi'})</option>
                      <option value="Bank Transfer">Bank Transfer</option>
                      <option value="Cash">Cash</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">Transaction / UTR Reference</label>
                    <input
                      type="text"
                      value={transactionRef}
                      onChange={e => setTransactionRef(e.target.value)}
                      placeholder="UTR / Txn Reference"
                      className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm font-mono"
                    />
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
                  <div className="text-xs text-slate-600 font-mono tabular-nums">
                    Total incl. {taxPct}% GST: <strong>{planObj?.currency || 'INR'} {totalAmt.toLocaleString()}</strong>
                  </div>
                  <button
                    type="submit"
                    disabled={loading}
                    className="flex items-center gap-2 bg-[#0B2545] hover:bg-slate-800 text-white px-5 py-2.5 rounded-lg text-xs font-bold cursor-pointer"
                  >
                    <CreditCard className="w-4 h-4" />
                    <span>{loading ? 'Processing...' : 'Renew Now'}</span>
                  </button>
                </div>
              </form>
            )}

            <div className="pt-4 border-t border-slate-200 flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <button
                  type="button"
                  onClick={handleCheckStatus}
                  disabled={loading}
                  className="flex items-center gap-1.5 border border-slate-300 hover:bg-slate-50 text-slate-700 px-3.5 py-2 rounded-lg text-xs font-semibold cursor-pointer"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  <span>Check Renewal Status</span>
                </button>
                {pendingPayment && (
                  <button
                    type="button"
                    onClick={() => setShowReceipt(true)}
                    className="text-xs font-bold text-[#0B2545] underline cursor-pointer"
                  >
                    View Receipt
                  </button>
                )}
              </div>

              <button
                type="button"
                onClick={onSwitchToDemo}
                className="flex items-center gap-1.5 text-xs font-semibold text-slate-600 hover:text-slate-900 cursor-pointer"
              >
                <Key className="w-3.5 h-3.5" />
                <span>Explore in Restricted Demo Mode</span>
              </button>
            </div>
          </div>
        </div>
      </main>

      {showReceipt && pendingPayment && (
        <PaymentReceiptModal payment={pendingPayment} onClose={() => setShowReceipt(false)} />
      )}
    </div>
  );
};
