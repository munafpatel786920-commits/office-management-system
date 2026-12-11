import React from 'react';
import { Printer, X, CheckCircle2, Clock, XCircle, Building2 } from 'lucide-react';
import { PaymentRecord } from '../types';

interface PaymentReceiptModalProps {
  payment: PaymentRecord;
  onClose: () => void;
}

export const PaymentReceiptModal: React.FC<PaymentReceiptModalProps> = ({ payment, onClose }) => {
  const handlePrint = () => {
    window.print();
  };

  const total = payment.totalAmount ?? payment.amount;
  const tax = payment.taxAmount ?? 0;

  return (
    <div className="fixed inset-0 bg-slate-950/70 backdrop-blur-xs flex items-center justify-center z-50 p-4 overflow-y-auto">
      <div className="bg-white rounded-xl border border-slate-300 shadow-2xl w-full max-w-xl overflow-hidden my-8">
        {/* Top Navy Bar (No-Print Controls) */}
        <div className="bg-[#0B2545] text-white px-6 py-3.5 flex items-center justify-between no-print">
          <div className="flex items-center gap-2.5">
            <Building2 className="w-4 h-4 text-amber-300" />
            <span className="text-xs font-bold tracking-wider uppercase">Official Payment Receipt</span>
          </div>
          <div className="flex items-center gap-2">
            <button
              onClick={handlePrint}
              className="flex items-center gap-1.5 bg-white text-[#0B2545] hover:bg-slate-100 px-3 py-1.5 rounded-md text-xs font-bold cursor-pointer transition-colors"
            >
              <Printer className="w-3.5 h-3.5" />
              <span>Print Receipt</span>
            </button>
            <button
              onClick={onClose}
              className="p-1.5 text-slate-300 hover:text-white rounded-md cursor-pointer"
              aria-label="Close receipt"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Printable Receipt Body */}
        <div className="p-8 space-y-6 text-slate-900">
          {/* Header */}
          <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4 pb-6 border-b border-slate-200">
            <div>
              <div className="text-lg font-extrabold tracking-tight text-[#0B2545]">GLOBAL SOFTWARE</div>
              <div className="text-xs font-semibold text-slate-600">Office Management System • Commercial Licensing Division</div>
              <div className="text-xs text-slate-500 mt-1">Support: patelmunaf90@gmail.com</div>
            </div>
            <div className="sm:text-right">
              <div className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider">Receipt Number</div>
              <div className="text-base font-mono font-bold text-slate-900 tabular-nums">{payment.receiptNumber}</div>
              <div className="mt-1 inline-flex items-center gap-1.5 text-xs font-bold">
                {payment.status === 'Confirmed' && (
                  <span className="text-emerald-700 flex items-center gap-1">
                    <CheckCircle2 className="w-3.5 h-3.5" /> Verified & Confirmed
                  </span>
                )}
                {payment.status === 'Pending Confirmation' && (
                  <span className="text-amber-700 flex items-center gap-1">
                    <Clock className="w-3.5 h-3.5" /> Pending Verification
                  </span>
                )}
                {payment.status === 'Rejected' && (
                  <span className="text-rose-700 flex items-center gap-1">
                    <XCircle className="w-3.5 h-3.5" /> Rejected
                  </span>
                )}
              </div>
            </div>
          </div>

          {/* Customer & Transaction Metadata */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-6 text-xs">
            <div className="space-y-1.5">
              <div className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider">Billed To</div>
              <div className="font-bold text-sm text-slate-900">{payment.customerName}</div>
              <div className="text-slate-700 font-medium">{payment.businessName}</div>
              <div className="text-slate-500 font-mono">Customer ID: {payment.customerId}</div>
            </div>
            <div className="space-y-1.5 sm:text-right">
              <div className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider">Payment Details</div>
              <div className="text-slate-700">
                <span className="text-slate-500">Payment Date: </span>
                <span className="font-semibold tabular-nums">{new Date(payment.paymentDate).toLocaleDateString()}</span>
              </div>
              <div className="text-slate-700">
                <span className="text-slate-500">Method: </span>
                <span className="font-semibold">{payment.paymentMethod}</span>
              </div>
              <div className="text-slate-700">
                <span className="text-slate-500">Reference: </span>
                <span className="font-mono font-semibold">{payment.transactionRef}</span>
              </div>
            </div>
          </div>

          {/* Line Items Table */}
          <div className="border border-slate-200 rounded-lg overflow-hidden">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 border-b border-slate-200 text-slate-600 font-semibold">
                <tr>
                  <th className="py-3 px-4">Subscription Plan & Description</th>
                  <th className="py-3 px-4 text-right">Amount</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                <tr>
                  <td className="py-3.5 px-4">
                    <div className="font-bold text-slate-900">{payment.plan} License Plan</div>
                    <div className="text-slate-500 mt-0.5">
                      {payment.plan === 'Monthly'
                        ? '30-Day Commercial Subscription — Office Management System'
                        : payment.plan === 'Yearly'
                        ? '365-Day Annual Subscription — Office Management System'
                        : 'Lifetime License (Only for Offline Versions) — Office Management System'}
                    </div>
                  </td>
                  <td className="py-3.5 px-4 text-right font-mono font-semibold tabular-nums">
                    {payment.currency} {payment.amount.toLocaleString()}
                  </td>
                </tr>
                {tax > 0 && (
                  <tr>
                    <td className="py-2.5 px-4 text-slate-600">Applicable GST / Tax</td>
                    <td className="py-2.5 px-4 text-right font-mono tabular-nums text-slate-700">
                      {payment.currency} {tax.toLocaleString()}
                    </td>
                  </tr>
                )}
              </tbody>
              <tfoot className="bg-slate-50 border-t border-slate-200">
                <tr>
                  <td className="py-3 px-4 font-bold text-slate-900">Total Paid Amount</td>
                  <td className="py-3 px-4 text-right font-mono font-extrabold text-base text-[#0B2545] tabular-nums">
                    {payment.currency} {total.toLocaleString()}
                  </td>
                </tr>
              </tfoot>
            </table>
          </div>

          {payment.notes && (
            <div className="text-xs text-slate-600 bg-slate-50 border border-slate-200 rounded-lg p-3">
              <span className="font-semibold text-slate-800">Notes: </span>
              {payment.notes}
            </div>
          )}

          {/* Footer */}
          <div className="pt-4 border-t border-slate-200 flex flex-col sm:flex-row items-center justify-between gap-2 text-[11px] text-slate-500">
            <span>Global Software • Official Computer-Generated Receipt</span>
            {payment.confirmedAt && (
              <span className="tabular-nums">Verified on {new Date(payment.confirmedAt).toLocaleString()}</span>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
