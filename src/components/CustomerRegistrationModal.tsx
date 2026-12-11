import React, { useState, useEffect } from 'react';
import { X, Building2, CheckCircle2, CreditCard, ShieldCheck, Copy, Check, Printer, Lock } from 'lucide-react';
import {
  SubscriptionPlanConfig,
  SubscriptionPlanId,
  PaymentMethod,
  PaymentGatewayConfig,
  CustomerRecord,
  PaymentRecord,
} from '../types';
import { PaymentReceiptModal } from './PaymentReceiptModal';

interface CustomerRegistrationModalProps {
  onClose: () => void;
  onRegisteredActivate?: (customer: CustomerRecord) => void;
}

export const CustomerRegistrationModal: React.FC<CustomerRegistrationModalProps> = ({
  onClose,
  onRegisteredActivate,
}) => {
  const [plans, setPlans] = useState<SubscriptionPlanConfig[]>([]);
  const [gateway, setGateway] = useState<PaymentGatewayConfig | null>(null);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  // Form fields
  const [businessName, setBusinessName] = useState('');
  const [ownerName, setOwnerName] = useState('');
  const [mobile, setMobile] = useState('');
  const [email, setEmail] = useState('');
  const [country, setCountry] = useState('India');
  const [state, setState] = useState('');
  const [city, setCity] = useState('');
  const [address, setAddress] = useState('');
  const [gstNumber, setGstNumber] = useState('');
  const [selectedPlan, setSelectedPlan] = useState<SubscriptionPlanId>('Yearly');
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('UPI');
  const [transactionRef, setTransactionRef] = useState('');

  // Registration outcome
  const [createdCustomer, setCreatedCustomer] = useState<CustomerRecord | null>(null);
  const [createdPayment, setCreatedPayment] = useState<PaymentRecord | null>(null);
  const [onlineChallenge, setOnlineChallenge] = useState<{ orderId: string; challengeToken: string } | null>(null);
  const [gatewayOtp, setGatewayOtp] = useState('');
  const [verifyingOnline, setVerifyingOnline] = useState(false);
  const [showReceipt, setShowReceipt] = useState(false);
  const [copiedField, setCopiedField] = useState<string | null>(null);

  useEffect(() => {
    Promise.all([
      fetch('/api/plans').then(r => r.json()),
      fetch('/api/gateway-config').then(r => r.json()),
    ])
      .then(([pData, gData]) => {
        if (Array.isArray(pData.plans)) setPlans(pData.plans);
        if (gData.config) setGateway(gData.config);
      })
      .catch(() => setError('Unable to load subscription plans from server.'))
      .finally(() => setLoading(false));
  }, []);

  const currentPlan = plans.find(p => p.id === selectedPlan);
  const basePrice = currentPlan?.price || 0;
  const taxPct = gateway?.taxPercentage ?? 0;
  const taxAmount = Math.round((basePrice * taxPct) / 100);
  const totalAmount = basePrice + taxAmount;

  const handleCopy = (val: string, label: string) => {
    navigator.clipboard.writeText(val);
    setCopiedField(label);
    setTimeout(() => setCopiedField(null), 2000);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setSubmitting(true);

    try {
      const res = await fetch('/api/customers/register', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          businessName,
          ownerName,
          mobile,
          email,
          country,
          state,
          city,
          address,
          gstNumber,
          plan: selectedPlan,
          paymentMethod,
          transactionRef,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || 'Registration failed.');
        return;
      }
      setCreatedCustomer(data.customer);
      setCreatedPayment(data.payment);
      if (data.onlineChallenge) {
        setOnlineChallenge(data.onlineChallenge);
      }
    } catch {
      setError('Network error while connecting to Global Software licensing server.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleVerifyOnlinePayment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!onlineChallenge || !createdPayment) return;
    setError('');
    setVerifyingOnline(true);

    try {
      const res = await fetch('/api/payments/verify-online', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          orderId: onlineChallenge.orderId,
          challengeToken: onlineChallenge.challengeToken,
          paymentId: createdPayment.id,
          gatewayOtp,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || 'Online payment verification failed.');
        return;
      }
      setCreatedCustomer(data.customer);
      setCreatedPayment(data.payment);
      setOnlineChallenge(null);
    } catch {
      setError('Failed to verify online payment.');
    } finally {
      setVerifyingOnline(false);
    }
  };

  return (
    <div className="fixed inset-0 bg-slate-950/75 backdrop-blur-xs flex items-center justify-center z-50 p-4 overflow-y-auto">
      <div className="bg-white rounded-xl border border-slate-300 shadow-2xl w-full max-w-4xl overflow-hidden my-6">
        {/* Tally-style Navy Title Bar */}
        <div className="bg-[#0B2545] text-white px-6 py-4 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <Building2 className="w-5 h-5 text-amber-300" />
            <div>
              <h2 className="text-sm font-bold tracking-wide uppercase">
                Global Software — Customer Registration & License Purchase
              </h2>
              <p className="text-[11px] text-slate-300">
                Register your office to generate Customer ID, License ID & Commercial License Key
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="text-slate-300 hover:text-white p-1.5 rounded-md cursor-pointer"
            aria-label="Close registration"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-6 max-h-[82vh] overflow-y-auto">
          {error && (
            <div className="mb-4 p-3.5 rounded-lg bg-rose-50 border border-rose-200 text-rose-800 text-xs font-semibold">
              {error}
            </div>
          )}

          {loading ? (
            <div className="py-12 text-center text-sm text-slate-500">
              Loading commercial subscription plans...
            </div>
          ) : createdCustomer && createdPayment ? (
            <div className="space-y-6">
              <div className="bg-slate-50 border border-slate-200 rounded-xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div className="flex items-start gap-3">
                  <CheckCircle2 className="w-6 h-6 text-emerald-600 shrink-0 mt-0.5" />
                  <div>
                    <h3 className="text-base font-bold text-slate-900">
                      Registration Recorded — {createdCustomer.businessName}
                    </h3>
                    <p className="text-xs text-slate-600 mt-0.5">
                      {createdCustomer.paymentStatus === 'Paid'
                        ? 'Payment verified and commercial license is active. Use the credentials below to activate on your workstation.'
                        : 'Customer ID and License Key generated. Payment is currently Pending Confirmation until verified.'}
                    </p>
                  </div>
                </div>
                <div className="text-xs font-bold shrink-0">
                  Status:{' '}
                  <span className={createdCustomer.licenseStatus === 'Active' ? 'text-emerald-700' : 'text-amber-700'}>
                    {createdCustomer.licenseStatus} ({createdCustomer.paymentStatus})
                  </span>
                </div>
              </div>

              {/* Generated License Credentials */}
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <div className="border border-slate-200 rounded-lg p-4 bg-white">
                  <div className="text-[11px] font-semibold text-slate-500 uppercase">Customer ID</div>
                  <div className="mt-1 flex items-center justify-between gap-2">
                    <span className="font-mono font-bold text-sm text-[#0B2545] tabular-nums">
                      {createdCustomer.customerId}
                    </span>
                    <button
                      type="button"
                      onClick={() => handleCopy(createdCustomer.customerId, 'cid')}
                      className="text-slate-500 hover:text-slate-900 cursor-pointer"
                      title="Copy Customer ID"
                    >
                      {copiedField === 'cid' ? <Check className="w-4 h-4 text-emerald-600" /> : <Copy className="w-4 h-4" />}
                    </button>
                  </div>
                </div>

                <div className="border border-slate-200 rounded-lg p-4 bg-white">
                  <div className="text-[11px] font-semibold text-slate-500 uppercase">License ID</div>
                  <div className="mt-1 flex items-center justify-between gap-2">
                    <span className="font-mono font-bold text-sm text-slate-900 tabular-nums">
                      {createdCustomer.licenseId}
                    </span>
                    <button
                      type="button"
                      onClick={() => handleCopy(createdCustomer.licenseId, 'lid')}
                      className="text-slate-500 hover:text-slate-900 cursor-pointer"
                      title="Copy License ID"
                    >
                      {copiedField === 'lid' ? <Check className="w-4 h-4 text-emerald-600" /> : <Copy className="w-4 h-4" />}
                    </button>
                  </div>
                </div>

                <div className="border border-slate-200 rounded-lg p-4 bg-white">
                  <div className="text-[11px] font-semibold text-slate-500 uppercase">License Key</div>
                  <div className="mt-1 flex items-center justify-between gap-2">
                    <span className="font-mono font-bold text-sm text-emerald-700 tabular-nums">
                      {createdCustomer.licenseKey}
                    </span>
                    <button
                      type="button"
                      onClick={() => handleCopy(createdCustomer.licenseKey, 'lkey')}
                      className="text-slate-500 hover:text-slate-900 cursor-pointer"
                      title="Copy License Key"
                    >
                      {copiedField === 'lkey' ? <Check className="w-4 h-4 text-emerald-600" /> : <Copy className="w-4 h-4" />}
                    </button>
                  </div>
                </div>
              </div>

              {/* Online Payment Verification Challenge if Online Payment selected */}
              {onlineChallenge && createdPayment.status === 'Pending Confirmation' && (
                <form
                  onSubmit={handleVerifyOnlinePayment}
                  className="bg-blue-50 border border-blue-200 rounded-xl p-5 space-y-3"
                >
                  <div className="flex items-center gap-2 text-sm font-bold text-[#0B2545]">
                    <Lock className="w-4 h-4 text-blue-700" />
                    <span>Complete Online Payment Verification ({gateway?.onlineProvider})</span>
                  </div>
                  <p className="text-xs text-slate-700">
                    Order ID: <code className="font-mono font-bold">{onlineChallenge.orderId}</code> · Payable:{' '}
                    <strong className="font-mono tabular-nums">
                      {createdPayment.currency} {totalAmount.toLocaleString()}
                    </strong>
                    . Enter your gateway authorization / OTP code (4+ digits) to confirm payment and activate your license immediately.
                  </p>
                  <div className="flex flex-col sm:flex-row gap-3">
                    <input
                      type="text"
                      required
                      minLength={4}
                      placeholder="Enter Gateway OTP / Auth Code (e.g. 482910)"
                      value={gatewayOtp}
                      onChange={e => setGatewayOtp(e.target.value)}
                      className="flex-1 bg-white border border-blue-300 rounded-lg px-3.5 py-2 text-sm font-mono focus:outline-none focus:border-[#0B2545]"
                    />
                    <button
                      type="submit"
                      disabled={verifyingOnline}
                      className="bg-[#0B2545] hover:bg-slate-800 text-white px-5 py-2 rounded-lg text-xs font-bold cursor-pointer disabled:opacity-60"
                    >
                      {verifyingOnline ? 'Verifying Payment...' : 'Confirm & Verify Payment'}
                    </button>
                  </div>
                </form>
              )}

              {/* Actions */}
              <div className="flex flex-wrap items-center justify-between gap-3 pt-4 border-t border-slate-200">
                <button
                  type="button"
                  onClick={() => setShowReceipt(true)}
                  className="flex items-center gap-2 border border-slate-300 hover:bg-slate-50 text-slate-800 px-4 py-2 rounded-lg text-xs font-bold cursor-pointer"
                >
                  <Printer className="w-4 h-4" />
                  <span>View / Print Payment Receipt ({createdPayment.receiptNumber})</span>
                </button>

                <div className="flex items-center gap-3">
                  {createdCustomer.licenseStatus === 'Active' && onRegisteredActivate && (
                    <button
                      type="button"
                      onClick={() => onRegisteredActivate(createdCustomer)}
                      className="bg-emerald-600 hover:bg-emerald-700 text-white px-5 py-2 rounded-lg text-xs font-bold cursor-pointer"
                    >
                      Proceed to Activate This Device
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={onClose}
                    className="bg-[#0B2545] hover:bg-slate-800 text-white px-5 py-2 rounded-lg text-xs font-bold cursor-pointer"
                  >
                    Done
                  </button>
                </div>
              </div>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="space-y-6">
              {/* Step 1: Select Commercial Plan */}
              <div className="space-y-3">
                <h3 className="text-xs font-bold text-slate-700 uppercase tracking-wider">
                  01. Select Commercial Subscription Plan
                </h3>
                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                  {plans.map(plan => {
                    const isSelected = selectedPlan === plan.id;
                    return (
                      <button
                        type="button"
                        key={plan.id}
                        onClick={() => setSelectedPlan(plan.id)}
                        className={`text-left p-4 rounded-xl border transition-all cursor-pointer ${
                          isSelected
                            ? 'border-[#0B2545] bg-slate-50 ring-2 ring-[#0B2545]/15'
                            : 'border-slate-200 bg-white hover:border-slate-300'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-bold text-sm text-slate-900">{plan.name}</span>
                          <span className="text-[11px] font-semibold text-slate-500 shrink-0">
                            {plan.durationDays ? `${plan.durationDays} Days` : 'Offline Only'}
                          </span>
                        </div>
                        <div className="mt-2 text-2xl font-extrabold text-[#0B2545] font-mono tabular-nums">
                          {plan.currency} {plan.price.toLocaleString()}
                        </div>
                        <p className="mt-1 text-xs text-slate-600">{plan.description}</p>
                        <div className="mt-3 pt-2 border-t border-slate-200 text-[11px] font-semibold text-slate-700">
                          {plan.id === 'Lifetime'
                            ? `Only for Offline Versions • Up to ${plan.maxDevices} Devices`
                            : `Up to ${plan.maxDevices} Authorized Devices`}
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Step 2: Business & Owner Details */}
              <div className="space-y-3">
                <h3 className="text-xs font-bold text-slate-700 uppercase tracking-wider">
                  02. Business & Customer Information
                </h3>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">Business / Office Name *</label>
                    <input
                      type="text"
                      required
                      value={businessName}
                      onChange={e => setBusinessName(e.target.value)}
                      placeholder="e.g. Apex Enterprises Pvt Ltd"
                      className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:border-[#0B2545]"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">Owner Name *</label>
                    <input
                      type="text"
                      required
                      value={ownerName}
                      onChange={e => setOwnerName(e.target.value)}
                      placeholder="Full Name"
                      className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:border-[#0B2545]"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">Mobile Number *</label>
                    <input
                      type="text"
                      required
                      value={mobile}
                      onChange={e => setMobile(e.target.value)}
                      placeholder="+91 98765 43210"
                      className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:border-[#0B2545]"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">Email Address *</label>
                    <input
                      type="email"
                      required
                      value={email}
                      onChange={e => setEmail(e.target.value)}
                      placeholder="owner@company.com"
                      className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:border-[#0B2545]"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">GST / Tax Number</label>
                    <input
                      type="text"
                      value={gstNumber}
                      onChange={e => setGstNumber(e.target.value)}
                      placeholder="Optional GSTIN / VAT ID"
                      className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:border-[#0B2545]"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">Country *</label>
                    <input
                      type="text"
                      required
                      value={country}
                      onChange={e => setCountry(e.target.value)}
                      className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:border-[#0B2545]"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">State *</label>
                    <input
                      type="text"
                      required
                      value={state}
                      onChange={e => setState(e.target.value)}
                      placeholder="State / Province"
                      className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:border-[#0B2545]"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">City *</label>
                    <input
                      type="text"
                      required
                      value={city}
                      onChange={e => setCity(e.target.value)}
                      placeholder="City"
                      className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:border-[#0B2545]"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">Office Address *</label>
                    <input
                      type="text"
                      required
                      value={address}
                      onChange={e => setAddress(e.target.value)}
                      placeholder="Street, Suite, Building"
                      className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:border-[#0B2545]"
                    />
                  </div>
                </div>
              </div>

              {/* Step 3: Payment Details */}
              <div className="space-y-3 bg-slate-50 border border-slate-200 rounded-xl p-5">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <h3 className="text-xs font-bold text-slate-700 uppercase tracking-wider flex items-center gap-2">
                    <CreditCard className="w-4 h-4 text-[#0B2545]" />
                    <span>03. Payment Method & Confirmation Details</span>
                  </h3>
                  <div className="text-xs font-mono font-bold text-[#0B2545] tabular-nums">
                    Base: {currentPlan?.currency} {basePrice.toLocaleString()} + Tax ({taxPct}%): {taxAmount.toLocaleString()} = Total: {currentPlan?.currency} {totalAmount.toLocaleString()}
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">Payment Method</label>
                    <select
                      value={paymentMethod}
                      onChange={e => setPaymentMethod(e.target.value as PaymentMethod)}
                      className="w-full bg-white border border-slate-300 rounded-lg px-3 py-2 text-sm font-semibold focus:outline-none focus:border-[#0B2545] cursor-pointer"
                    >
                      <option value="UPI">UPI Transfer</option>
                      <option value="Bank Transfer">Bank Transfer (NEFT / IMPS / Wire)</option>
                      <option value="Cash">Cash Payment</option>
                      {gateway?.onlineCheckoutEnabled && (
                        <option value="Online Payment">Online Payment ({gateway.onlineProvider})</option>
                      )}
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Transaction / UTR / Receipt Reference
                    </label>
                    <input
                      type="text"
                      value={transactionRef}
                      onChange={e => setTransactionRef(e.target.value)}
                      placeholder={
                        paymentMethod === 'UPI'
                          ? 'Enter 12-digit UPI UTR Number'
                          : paymentMethod === 'Bank Transfer'
                          ? 'Enter Bank Reference Number'
                          : paymentMethod === 'Cash'
                          ? 'Cash Voucher / Representative Name'
                          : 'Auto-generated upon checkout'
                      }
                      className="w-full bg-white border border-slate-300 rounded-lg px-3 py-2 text-sm font-mono focus:outline-none focus:border-[#0B2545]"
                    />
                  </div>
                </div>

                {gateway && paymentMethod === 'UPI' && (
                  <div className="text-xs text-slate-700 bg-white border border-slate-200 rounded-lg p-3">
                    Pay via UPI to <strong className="font-mono">{gateway.upiId}</strong> ({gateway.upiMerchantName}) and enter your UTR number above. License activates once payment is verified.
                  </div>
                )}
                {gateway && paymentMethod === 'Bank Transfer' && (
                  <div className="text-xs text-slate-700 bg-white border border-slate-200 rounded-lg p-3">
                    Bank: <strong>{gateway.bankName}</strong> · A/C Name: <strong>{gateway.accountName}</strong> · A/C No:{' '}
                    <strong className="font-mono">{gateway.accountNumber}</strong> · IFSC/SWIFT: <strong className="font-mono">{gateway.ifscSwift}</strong>
                  </div>
                )}
              </div>

              <div className="flex items-center justify-end gap-3 pt-2">
                <button
                  type="button"
                  onClick={onClose}
                  className="px-5 py-2.5 rounded-lg border border-slate-300 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="flex items-center gap-2 bg-[#0B2545] hover:bg-slate-800 text-white px-6 py-2.5 rounded-lg text-xs font-bold cursor-pointer disabled:opacity-60"
                >
                  <ShieldCheck className="w-4 h-4" />
                  <span>{submitting ? 'Generating License...' : 'Register & Generate License Key'}</span>
                </button>
              </div>
            </form>
          )}
        </div>
      </div>

      {showReceipt && createdPayment && (
        <PaymentReceiptModal payment={createdPayment} onClose={() => setShowReceipt(false)} />
      )}
    </div>
  );
};
