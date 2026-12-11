import React, { useState, useEffect } from 'react';
import {
  ShieldCheck,
  Key,
  Monitor,
  CreditCard,
  Calendar,
  Copy,
  Check,
  RefreshCw,
  Trash2,
  Printer,
  Lock,
  CheckCircle2,
  AlertTriangle,
} from 'lucide-react';
import {
  CustomerRecord,
  LicenseSession,
  PaymentGatewayConfig,
  PaymentMethod,
  PaymentRecord,
  SubscriptionPlanConfig,
  SubscriptionPlanId,
} from '../types';
import { PaymentReceiptModal } from './PaymentReceiptModal';

interface CustomerDashboardTabProps {
  licenseSession: LicenseSession;
  onUpdateCustomer: (customer: CustomerRecord) => void;
  onSwitchLicenseScreen: () => void;
}

export const CustomerDashboardTab: React.FC<CustomerDashboardTabProps> = ({
  licenseSession,
  onUpdateCustomer,
  onSwitchLicenseScreen,
}) => {
  const customer = licenseSession.customer;
  const [payments, setPayments] = useState<PaymentRecord[]>([]);
  const [plans, setPlans] = useState<SubscriptionPlanConfig[]>([]);
  const [gateway, setGateway] = useState<PaymentGatewayConfig | null>(null);
  const [copiedKey, setCopiedKey] = useState(false);
  const [selectedReceipt, setSelectedReceipt] = useState<PaymentRecord | null>(null);

  // Renew Modal
  const [showRenewModal, setShowRenewModal] = useState(false);
  const [renewPlan, setRenewPlan] = useState<SubscriptionPlanId>(customer?.plan || 'Yearly');
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('UPI');
  const [transactionRef, setTransactionRef] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [statusMessage, setStatusMessage] = useState('');
  const [error, setError] = useState('');
  const [onlineChallenge, setOnlineChallenge] = useState<{
    orderId: string;
    challengeToken: string;
    paymentId: string;
    totalAmount: number;
    currency: string;
  } | null>(null);
  const [gatewayOtp, setGatewayOtp] = useState('');

  const loadAccountData = async () => {
    try {
      const [pRes, gRes] = await Promise.all([
        fetch('/api/plans').then(r => r.json()),
        fetch('/api/gateway-config').then(r => r.json()),
      ]);
      if (Array.isArray(pRes.plans)) setPlans(pRes.plans);
      if (gRes.config) setGateway(gRes.config);

      if (customer?.customerId && customer?.licenseKey) {
        const payRes = await fetch(
          `/api/customer/payments?customerId=${encodeURIComponent(customer.customerId)}&licenseKey=${encodeURIComponent(
            customer.licenseKey
          )}`
        ).then(r => r.json());
        if (Array.isArray(payRes.payments)) {
          setPayments(payRes.payments);
        }
      }
    } catch {
      // Ignore silent load failures
    }
  };

  useEffect(() => {
    loadAccountData();
  }, [customer?.customerId, customer?.licenseKey]);

  if (licenseSession.mode === 'demo' || !customer) {
    return (
      <div className="max-w-4xl mx-auto space-y-6">
        <div className="bg-white border border-slate-200 rounded-xl p-8 text-center space-y-4">
          <div className="w-14 h-14 rounded-xl bg-amber-50 border border-amber-200 text-amber-700 flex items-center justify-center mx-auto">
            <Key className="w-7 h-7" />
          </div>
          <h2 className="text-xl font-extrabold text-slate-900">Currently Running in Demo Mode</h2>
          <p className="text-sm text-slate-600 max-w-lg mx-auto">
            Activate a commercial Monthly, Yearly, or Lifetime license from Global Software to unlock full payroll, advanced reports, AI HR advisor, custom branding, and cloud multi-device licensing.
          </p>
          <div className="pt-2">
            <button
              onClick={onSwitchLicenseScreen}
              className="bg-[#0B2545] hover:bg-slate-800 text-white px-6 py-2.5 rounded-lg text-xs font-bold cursor-pointer"
            >
              Open License Activation Window
            </button>
          </div>
        </div>
      </div>
    );
  }

  const remainingDays = licenseSession.remainingDays;
  const planObj = plans.find(p => p.id === renewPlan);
  const baseAmt = planObj?.price || 0;
  const taxPct = gateway?.taxPercentage ?? 0;
  const taxAmt = Math.round((baseAmt * taxPct) / 100);
  const totalAmt = baseAmt + taxAmt;

  const handleCopyKey = () => {
    navigator.clipboard.writeText(customer.licenseKey);
    setCopiedKey(true);
    setTimeout(() => setCopiedKey(false), 2000);
  };

  const handleRevokeDevice = async (targetDeviceId: string) => {
    if (targetDeviceId === licenseSession.deviceId) {
      if (!confirm('Removing the current device will require reactivation. Continue?')) return;
    }
    try {
      const res = await fetch('/api/license/remove-device', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          customerId: customer.customerId,
          licenseKey: customer.licenseKey,
          targetDeviceId,
        }),
      });
      const data = await res.json();
      if (res.ok && data.customer) {
        onUpdateCustomer(data.customer);
        setStatusMessage('Device removed from authorized workstations.');
      }
    } catch {
      setError('Failed to remove device.');
    }
  };

  const handleSubmitRenew = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setStatusMessage('');
    setSubmitting(true);
    try {
      const res = await fetch('/api/payments/submit', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          customerId: customer.customerId,
          licenseKey: customer.licenseKey,
          plan: renewPlan,
          paymentMethod,
          transactionRef,
          notes: `Customer Dashboard renewal/upgrade (${renewPlan})`,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || 'Failed to submit renewal payment.');
        return;
      }
      if (data.onlineChallenge) {
        setOnlineChallenge({
          orderId: data.onlineChallenge.orderId,
          challengeToken: data.onlineChallenge.challengeToken,
          paymentId: data.payment.id,
          totalAmount: data.payment.totalAmount ?? data.payment.amount,
          currency: data.payment.currency,
        });
      } else {
        setStatusMessage(
          `Payment submitted (Receipt ${data.payment.receiptNumber}). Status: Pending Confirmation by Super Admin.`
        );
        setShowRenewModal(false);
        await loadAccountData();
      }
    } catch {
      setError('Network error submitting renewal.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleVerifyOnline = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!onlineChallenge) return;
    setError('');
    setSubmitting(true);
    try {
      const res = await fetch('/api/payments/verify-online', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          orderId: onlineChallenge.orderId,
          challengeToken: onlineChallenge.challengeToken,
          paymentId: onlineChallenge.paymentId,
          gatewayOtp,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || 'Online payment confirmation failed.');
        return;
      }
      onUpdateCustomer(data.customer);
      setOnlineChallenge(null);
      setShowRenewModal(false);
      setGatewayOtp('');
      setStatusMessage('Payment verified and subscription renewed successfully!');
      await loadAccountData();
    } catch {
      setError('Failed to verify online payment.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-6 max-w-6xl mx-auto pb-12">
      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-2xl font-extrabold text-slate-900 tracking-tight">
            Customer Account & Commercial License
          </h2>
          <p className="text-xs text-slate-500 mt-1">
            Global Software Licensing • {customer.businessName} ({customer.customerId})
          </p>
        </div>
        <div className="flex items-center gap-3">
          <button
            onClick={loadAccountData}
            className="flex items-center gap-1.5 border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 px-3.5 py-2 rounded-lg text-xs font-semibold cursor-pointer"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            <span>Refresh Status</span>
          </button>
          <button
            onClick={() => {
              setError('');
              setOnlineChallenge(null);
              setShowRenewModal(true);
            }}
            className="flex items-center gap-2 bg-[#0B2545] hover:bg-slate-800 text-white px-4 py-2 rounded-lg text-xs font-bold cursor-pointer"
          >
            <CreditCard className="w-4 h-4" />
            <span>Renew / Upgrade License</span>
          </button>
        </div>
      </div>

      {statusMessage && (
        <div className="p-3.5 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-semibold flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{statusMessage}</span>
        </div>
      )}

      {error && (
        <div className="p-3.5 rounded-lg bg-rose-50 border border-rose-200 text-rose-800 text-xs font-semibold flex items-center gap-2">
          <AlertTriangle className="w-4 h-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {/* License Summary Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <div className="text-[11px] font-semibold text-slate-500 uppercase">Office / Company Name</div>
          <div className="text-base font-extrabold text-slate-900 mt-1 truncate">{customer.businessName}</div>
          <div className="text-xs text-slate-500 mt-1">Owner: {customer.ownerName}</div>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <div className="text-[11px] font-semibold text-slate-500 uppercase">Customer ID</div>
          <div className="text-base font-mono font-extrabold text-[#0B2545] mt-1 tabular-nums">
            {customer.customerId}
          </div>
          <div className="text-xs text-slate-500 mt-1 font-mono">License ID: {customer.licenseId}</div>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <div className="text-[11px] font-semibold text-slate-500 uppercase">Current Subscription Plan</div>
          <div className="text-base font-extrabold text-slate-900 mt-1">{customer.plan} Plan</div>
          <div className="text-xs font-semibold mt-1 text-emerald-700">
            Status: {customer.licenseStatus}
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <div className="text-[11px] font-semibold text-slate-500 uppercase">Remaining Days</div>
          <div className="text-2xl font-mono font-extrabold text-[#0B2545] mt-1 tabular-nums">
            {customer.plan === 'Lifetime' || remainingDays == null ? 'Unlimited' : `${Math.max(0, remainingDays)} Days`}
          </div>
          <div className="text-xs text-slate-500 mt-1 tabular-nums">
            Expiry:{' '}
            {customer.plan === 'Lifetime' || !customer.expiryDate
              ? 'No Expiry (Lifetime)'
              : new Date(customer.expiryDate).toLocaleDateString()}
          </div>
        </div>
      </div>

      {/* Detailed License Information + Authorized Devices */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
          <div className="flex items-center justify-between pb-3 border-b border-slate-200">
            <h3 className="font-bold text-slate-900 text-sm flex items-center gap-2">
              <ShieldCheck className="w-4 h-4 text-[#0B2545]" />
              <span>License Registration & Validity Details</span>
            </h3>
            <button
              onClick={onSwitchLicenseScreen}
              className="text-xs font-semibold text-[#0B2545] hover:underline cursor-pointer"
            >
              Switch / Reactivate
            </button>
          </div>

          <div className="space-y-3 text-xs">
            <div className="flex items-center justify-between py-1.5 border-b border-slate-100">
              <span className="text-slate-500">License Key</span>
              <div className="flex items-center gap-2">
                <code className="font-mono font-bold text-[#0B2545] tabular-nums">{customer.licenseKey}</code>
                <button onClick={handleCopyKey} className="text-slate-500 hover:text-slate-900 cursor-pointer">
                  {copiedKey ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
                </button>
              </div>
            </div>
            <div className="flex items-center justify-between py-1.5 border-b border-slate-100">
              <span className="text-slate-500">Purchase Date</span>
              <span className="font-semibold text-slate-800 tabular-nums">
                {new Date(customer.purchaseDate).toLocaleDateString()}
              </span>
            </div>
            <div className="flex items-center justify-between py-1.5 border-b border-slate-100">
              <span className="text-slate-500">Activation Date</span>
              <span className="font-semibold text-slate-800 tabular-nums">
                {customer.activationDate ? new Date(customer.activationDate).toLocaleDateString() : 'Not Activated'}
              </span>
            </div>
            <div className="flex items-center justify-between py-1.5 border-b border-slate-100">
              <span className="text-slate-500">Expiry Date</span>
              <span className="font-semibold text-slate-800 tabular-nums">
                {customer.plan === 'Lifetime' || !customer.expiryDate
                  ? 'Lifetime (No Expiry)'
                  : new Date(customer.expiryDate).toLocaleDateString()}
              </span>
            </div>
            <div className="flex items-center justify-between py-1.5 border-b border-slate-100">
              <span className="text-slate-500">Registered Email</span>
              <span className="font-semibold text-slate-800">{customer.email}</span>
            </div>
            <div className="flex items-center justify-between py-1.5">
              <span className="text-slate-500">GST / Tax Number</span>
              <span className="font-mono font-semibold text-slate-800">{customer.gstNumber || 'N/A'}</span>
            </div>
          </div>
        </div>

        {/* Authorized Devices */}
        <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
          <div className="flex items-center justify-between pb-3 border-b border-slate-200">
            <h3 className="font-bold text-slate-900 text-sm flex items-center gap-2">
              <Monitor className="w-4 h-4 text-[#0B2545]" />
              <span>
                Allowed Devices ({customer.authorizedDevices.length} / {customer.maxDevices})
              </span>
            </h3>
            <span className="text-xs text-slate-500">
              LAN Sharing: {customer.networkServerEnabled ? 'Enabled' : 'Disabled'}
            </span>
          </div>

          {customer.authorizedDevices.length === 0 ? (
            <div className="py-8 text-center text-xs text-slate-500">
              No devices currently authorized.
            </div>
          ) : (
            <div className="space-y-2.5 max-h-60 overflow-y-auto">
              {customer.authorizedDevices.map(dev => {
                const isCurrent = dev.deviceId === licenseSession.deviceId;
                return (
                  <div
                    key={dev.deviceId}
                    className="flex items-center justify-between p-3 rounded-lg border border-slate-200 bg-slate-50/70 text-xs"
                  >
                    <div className="min-w-0">
                      <div className="font-bold text-slate-900 truncate">
                        {dev.deviceName} {isCurrent && <span className="text-emerald-700 font-semibold">(This Device)</span>}
                      </div>
                      <div className="font-mono text-[11px] text-slate-500 tabular-nums">
                        {dev.deviceId} · Activated {new Date(dev.activatedAt).toLocaleDateString()}
                      </div>
                    </div>
                    <button
                      onClick={() => handleRevokeDevice(dev.deviceId)}
                      className="text-rose-600 hover:text-rose-800 p-1.5 rounded hover:bg-rose-50 cursor-pointer shrink-0"
                      title="Deauthorize Device"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {/* Payment History */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
          <h3 className="font-bold text-slate-900 text-sm flex items-center gap-2">
            <Calendar className="w-4 h-4 text-[#0B2545]" />
            <span>Payment & Receipt History</span>
          </h3>
          <span className="text-xs text-slate-500 tabular-nums">{payments.length} Transactions</span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 border-b border-slate-200 text-slate-600 font-semibold">
              <tr>
                <th className="py-3 px-6">Receipt No</th>
                <th className="py-3 px-4">Date</th>
                <th className="py-3 px-4">Plan</th>
                <th className="py-3 px-4">Method & Reference</th>
                <th className="py-3 px-4 text-right">Amount</th>
                <th className="py-3 px-4">Status</th>
                <th className="py-3 px-6 text-right">Receipt</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {payments.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-8 text-center text-slate-500">
                    No payment records found yet.
                  </td>
                </tr>
              ) : (
                payments.map(pay => (
                  <tr key={pay.id} className="hover:bg-slate-50/70">
                    <td className="py-3 px-6 font-mono font-bold text-[#0B2545] tabular-nums">
                      {pay.receiptNumber}
                    </td>
                    <td className="py-3 px-4 text-slate-700 tabular-nums">
                      {new Date(pay.paymentDate).toLocaleDateString()}
                    </td>
                    <td className="py-3 px-4 font-semibold text-slate-900">{pay.plan}</td>
                    <td className="py-3 px-4 text-slate-600">
                      {pay.paymentMethod} · <span className="font-mono">{pay.transactionRef}</span>
                    </td>
                    <td className="py-3 px-4 text-right font-mono font-bold text-slate-900 tabular-nums">
                      {pay.currency} {(pay.totalAmount ?? pay.amount).toLocaleString()}
                    </td>
                    <td className="py-3 px-4">
                      <span
                        className={`font-bold ${
                          pay.status === 'Confirmed'
                            ? 'text-emerald-700'
                            : pay.status === 'Pending Confirmation'
                            ? 'text-amber-700'
                            : 'text-rose-700'
                        }`}
                      >
                        {pay.status}
                      </span>
                    </td>
                    <td className="py-3 px-6 text-right">
                      <button
                        onClick={() => setSelectedReceipt(pay)}
                        className="inline-flex items-center gap-1 text-[#0B2545] hover:underline font-bold cursor-pointer"
                      >
                        <Printer className="w-3.5 h-3.5" />
                        <span>View</span>
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Renew / Upgrade License Modal */}
      {showRenewModal && (
        <div className="fixed inset-0 bg-slate-950/70 backdrop-blur-xs flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-xl border border-slate-300 shadow-2xl w-full max-w-lg overflow-hidden">
            <div className="bg-[#0B2545] text-white px-6 py-4 flex items-center justify-between">
              <span className="text-sm font-bold">Renew or Upgrade Subscription</span>
              <button
                onClick={() => setShowRenewModal(false)}
                className="text-slate-300 hover:text-white cursor-pointer font-bold"
              >
                ✕
              </button>
            </div>

            <div className="p-6 space-y-4">
              {onlineChallenge ? (
                <form onSubmit={handleVerifyOnline} className="space-y-4">
                  <div className="bg-blue-50 border border-blue-200 rounded-lg p-4 text-xs space-y-2">
                    <div className="font-bold text-[#0B2545] flex items-center gap-2">
                      <Lock className="w-4 h-4" />
                      <span>Verify Online Payment (Order {onlineChallenge.orderId})</span>
                    </div>
                    <p className="text-slate-700">
                      Amount: <strong className="font-mono tabular-nums">{onlineChallenge.currency} {onlineChallenge.totalAmount.toLocaleString()}</strong>. Enter your 4+ digit gateway verification OTP to complete confirmation.
                    </p>
                  </div>
                  <input
                    type="text"
                    required
                    minLength={4}
                    placeholder="Enter Gateway Verification OTP"
                    value={gatewayOtp}
                    onChange={e => setGatewayOtp(e.target.value)}
                    className="w-full border border-slate-300 rounded-lg px-3.5 py-2 text-sm font-mono"
                  />
                  <div className="flex justify-end gap-2">
                    <button
                      type="button"
                      onClick={() => setOnlineChallenge(null)}
                      className="px-4 py-2 border border-slate-300 rounded-lg text-xs font-semibold cursor-pointer"
                    >
                      Cancel
                    </button>
                    <button
                      type="submit"
                      disabled={submitting}
                      className="bg-[#0B2545] text-white px-5 py-2 rounded-lg text-xs font-bold cursor-pointer"
                    >
                      {submitting ? 'Verifying...' : 'Confirm & Renew License'}
                    </button>
                  </div>
                </form>
              ) : (
                <form onSubmit={handleSubmitRenew} className="space-y-4">
                  <div className="grid grid-cols-3 gap-3">
                    {plans.map(p => (
                      <button
                        type="button"
                        key={p.id}
                        onClick={() => setRenewPlan(p.id)}
                        className={`p-3 rounded-lg border text-left cursor-pointer ${
                          renewPlan === p.id
                            ? 'border-[#0B2545] bg-slate-50 ring-2 ring-[#0B2545]/15'
                            : 'border-slate-200'
                        }`}
                      >
                        <div className="text-xs font-bold text-slate-900">{p.id}</div>
                        <div className="text-sm font-mono font-extrabold text-[#0B2545] mt-1 tabular-nums">
                          {p.currency} {p.price.toLocaleString()}
                        </div>
                        <div className="text-[10px] text-slate-500 mt-0.5">
                          {p.durationDays ? `${p.durationDays} Days` : 'Offline Versions Only'}
                        </div>
                      </button>
                    ))}
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">Payment Method</label>
                    <select
                      value={paymentMethod}
                      onChange={e => setPaymentMethod(e.target.value as PaymentMethod)}
                      className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm bg-white"
                    >
                      <option value="UPI">UPI ({gateway?.upiId || 'globalsoftware@upi'})</option>
                      <option value="Bank Transfer">Bank Transfer</option>
                      <option value="Cash">Cash</option>
                      {gateway?.onlineCheckoutEnabled && (
                        <option value="Online Payment">Online Payment</option>
                      )}
                    </select>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">Transaction / UTR Reference</label>
                    <input
                      type="text"
                      value={transactionRef}
                      onChange={e => setTransactionRef(e.target.value)}
                      placeholder="UTR / Reference ID"
                      className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm font-mono"
                    />
                  </div>

                  <div className="text-xs text-slate-600 font-mono tabular-nums pt-1">
                    Total incl. {taxPct}% GST: <strong>{planObj?.currency || 'INR'} {totalAmt.toLocaleString()}</strong>
                  </div>

                  <div className="flex justify-end gap-3 pt-2">
                    <button
                      type="button"
                      onClick={() => setShowRenewModal(false)}
                      className="px-4 py-2 border border-slate-300 rounded-lg text-xs font-semibold cursor-pointer"
                    >
                      Cancel
                    </button>
                    <button
                      type="submit"
                      disabled={submitting}
                      className="bg-[#0B2545] hover:bg-slate-800 text-white px-5 py-2 rounded-lg text-xs font-bold cursor-pointer"
                    >
                      {submitting ? 'Submitting...' : 'Submit Renewal Payment'}
                    </button>
                  </div>
                </form>
              )}
            </div>
          </div>
        </div>
      )}

      {selectedReceipt && (
        <PaymentReceiptModal payment={selectedReceipt} onClose={() => setSelectedReceipt(null)} />
      )}
    </div>
  );
};
