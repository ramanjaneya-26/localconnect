import React, { useState, useEffect } from 'react';
import { CreditCard, CheckCircle2, ShieldAlert, FileText, X, RefreshCw } from 'lucide-react';
import { api } from '../services/api';
import { useAuth } from '../context/AuthContext';
import { useLanguage } from '../context/LanguageContext';

export function PaymentModal({
  isOpen,
  onClose,
  amount,
  purpose, // 'JOB_PAYMENT' | 'SERVICE_PAYMENT' | 'JOB_POSTING_FEE'
  contextType,
  contextId,
  payeeUserId,
  payeeName,
  title,
  onPaymentSuccess
}) {
  const { currentUser } = useAuth();
  const { currentLang } = useLanguage();
  const isKn = currentLang === 'kn';
  const [loading, setLoading] = useState(false);
  const [breakdown, setBreakdown] = useState(null);
  const [orderData, setOrderData] = useState(null);
  const [paymentSuccess, setPaymentSuccess] = useState(null);
  const [errorMsg, setErrorMsg] = useState('');
  const [selectedMethod, setSelectedMethod] = useState('UPI');

  useEffect(() => {
    if (isOpen && amount > 0) {
      setErrorMsg('');
      setPaymentSuccess(null);
      initOrder();
    }
  }, [isOpen, amount]);

  const initOrder = async () => {
    try {
      setLoading(true);
      const res = await api.createPaymentOrder({
        amount: parseFloat(amount),
        purpose,
        metadata: {
          contextType,
          contextId,
          payerUserId: currentUser?.id,
          payeeUserId
        }
      });
      if (res && res.order) {
        setOrderData(res.order);
        setBreakdown(res.breakdown);
      }
    } catch (err) {
      setErrorMsg(err.message || 'Failed to initialize payment gateway order');
    } finally {
      setLoading(false);
    }
  };

  const handlePay = async () => {
    try {
      setLoading(true);
      setErrorMsg('');

      // If Razorpay live gateway is active on window.Razorpay
      if (window.Razorpay && orderData?.isLiveGateway) {
        const options = {
          key: orderData.keyId,
          amount: orderData.amountPaisa,
          currency: 'INR',
          name: 'LocalConnect Bengaluru',
          description: title || purpose,
          order_id: orderData.orderId,
          handler: async function (response) {
            await verifyOnServer(response.razorpay_order_id, response.razorpay_payment_id, response.razorpay_signature);
          },
          prefill: {
            name: currentUser?.fullName,
            contact: currentUser?.mobileNumber
          },
          theme: { color: '#16a34a' }
        };
        const rzp = new window.Razorpay(options);
        rzp.open();
        setLoading(false);
        return;
      }

      // Safe Indian Sandbox / Test Gateway Mode
      // Simulates real backend signature validation
      const mockPaymentId = `pay_test_${Date.now()}_${Math.floor(1000 + Math.random() * 9000)}`;
      const mockSignature = `sig_test_${Date.now()}`;

      await verifyOnServer(orderData.orderId, mockPaymentId, mockSignature);
    } catch (err) {
      setErrorMsg(err.message || 'Payment execution failed');
      setLoading(false);
    }
  };

  const verifyOnServer = async (orderId, paymentId, signature) => {
    try {
      const res = await api.verifyPayment({
        orderId,
        paymentId,
        signature,
        payerUserId: currentUser?.id,
        payeeUserId,
        contextType,
        contextId,
        purpose,
        amount,
        method: selectedMethod
      });

      if (res && res.transaction) {
        setPaymentSuccess(res.transaction);
        if (onPaymentSuccess) onPaymentSuccess(res.transaction);
      }
    } catch (err) {
      setErrorMsg(err.message || 'Server verification failed');
    } finally {
      setLoading(false);
    }
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 bg-black/70 flex items-center justify-center p-4 backdrop-blur-sm animate-fadeIn">
      <div className="bg-white rounded-3xl w-full max-w-sm overflow-hidden shadow-2xl border-2 border-slate-200">
        {/* Header */}
        <div className="bg-slate-900 px-5 py-4 text-white flex items-center justify-between">
          <div className="flex items-center gap-2">
            <CreditCard className="w-5 h-5 text-green-400" />
            <div>
              <h3 className="font-extrabold text-sm">{isKn ? 'ಸುರಕ್ಷಿತ ಪಾವತಿ (Razorpay)' : 'Secure Payment (Razorpay)'}</h3>
              <p className="text-[10px] text-slate-400">100% Encrypted Payment Gateway</p>
            </div>
          </div>
          <button onClick={onClose} className="p-1 hover:bg-slate-800 rounded-full">
            <X size={18} />
          </button>
        </div>

        <div className="p-5">
          {paymentSuccess ? (
            /* SUCCESS STATE */
            <div className="flex flex-col items-center py-4">
              <div className="w-16 h-16 bg-green-100 text-green-600 rounded-full flex items-center justify-center mb-3">
                <CheckCircle2 size={36} />
              </div>
              <h4 className="font-extrabold text-base text-slate-800">{isKn ? 'ಪಾವತಿ ಯಶಸ್ವಿಯಾಗಿದೆ!' : 'Payment Successful!'}</h4>
              <p className="text-xs text-slate-500 font-medium">Payment Completed Successfully</p>

              {/* Receipt Summary */}
              <div className="bg-slate-50 border border-slate-200 rounded-2xl p-4 my-4 w-full text-xs space-y-1.5">
                <div className="flex justify-between">
                  <span className="text-slate-500">{isKn ? 'ವಹಿವಾಟು ಸಂಖ್ಯೆ:' : 'Transaction ID:'}</span>
                  <span className="font-mono font-bold text-slate-800">{paymentSuccess.id}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500">{isKn ? 'ಒಟ್ಟು ಮೊತ್ತ:' : 'Total Amount:'}</span>
                  <span className="font-bold text-slate-800">₹{paymentSuccess.amount}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500">{isKn ? 'ಪ್ಲಾಟ್‌ಫಾರ್ಮ್ ಶುಲ್ಕ (5%):' : 'Platform Fee (5%):'}</span>
                  <span className="font-medium text-slate-600">₹{paymentSuccess.breakdown?.platformFee}</span>
                </div>
                <div className="flex justify-between border-t border-slate-200 pt-1.5">
                  <span className="font-bold text-green-700">{isKn ? 'ಕಾರ್ಮಿಕರಿಗೆ ಜಮೆ:' : 'Net Worker Payout:'}</span>
                  <span className="font-bold text-green-700">₹{paymentSuccess.breakdown?.netPayeeAmount}</span>
                </div>
              </div>

              <button
                onClick={onClose}
                className="w-full py-3 bg-green-600 hover:bg-green-700 text-white font-bold rounded-xl text-xs shadow-md transition-all"
              >
                {isKn ? 'ಮುಕ್ತಾಯ (Done)' : 'Done'}
              </button>
            </div>
          ) : (
            /* PAYMENT CHECKOUT */
            <div className="flex flex-col">
              <div className="text-center mb-3">
                <span className="text-xs text-slate-500 font-semibold">{title || (isKn ? 'ಸ್ಥಳೀಯ ಸೇವಾ ಪಾವತಿ' : 'Local Service Payment')}</span>
                <div className="font-extrabold text-3xl text-slate-900 mt-1">
                  ₹{amount}
                </div>
                {payeeName && (
                  <span className="text-xs text-slate-600 block mt-0.5">
                    {isKn ? 'ಸ್ವೀಕರಿಸುವವರು:' : 'Recipient:'} <strong className="text-slate-800">{payeeName}</strong>
                  </span>
                )}
              </div>

              {/* Fee Transparency Breakdown */}
              {breakdown && (
                <div className="bg-slate-50 border border-slate-200 rounded-xl p-3 text-xs mb-3 space-y-1">
                  <div className="flex justify-between text-slate-600">
                    <span>{isKn ? 'ಮೂಲ ಮೊತ್ತ (Base Wage):' : 'Base Wage:'}</span>
                    <span>₹{breakdown.totalAmount}</span>
                  </div>
                  <div className="flex justify-between text-slate-500">
                    <span>{isKn ? `ವೇದಿಕೆ ಶುಲ್ಕ (${breakdown.commissionPercent}%):` : `Platform Fee (${breakdown.commissionPercent}%):`}</span>
                    <span>₹{breakdown.platformFee}</span>
                  </div>
                  <div className="flex justify-between font-bold text-slate-800 border-t border-slate-200 pt-1">
                    <span>{isKn ? 'ಕಾರ್ಮಿಕರಿಗೆ ಜಮೆಯಾಗುವ ಮೊತ್ತ:' : 'Worker Payout:'}</span>
                    <span className="text-green-700">₹{breakdown.netPayeeAmount}</span>
                  </div>
                </div>
              )}

              {/* Payment Methods */}
              <div className="mb-4">
                <label className="text-[11px] font-bold text-slate-600 uppercase tracking-wider block mb-1.5">
                  {isKn ? 'ಪಾವತಿ ವಿಧಾನ ಆಯ್ಕೆಮಾಡಿ (Payment Method)' : 'Select Payment Method'}
                </label>
                <div className="grid grid-cols-3 gap-2 text-xs font-semibold">
                  {['UPI', 'Card', 'NetBanking'].map((method) => (
                    <button
                      key={method}
                      type="button"
                      onClick={() => setSelectedMethod(method)}
                      className={`py-2 px-1 rounded-xl border text-center transition-all ${
                        selectedMethod === method
                          ? 'border-green-600 bg-green-50 text-green-800 font-bold shadow-sm'
                          : 'border-slate-200 text-slate-600 hover:bg-slate-50'
                      }`}
                    >
                      {method === 'UPI' ? 'UPI (GPay/PhonePe)' : method}
                    </button>
                  ))}
                </div>
              </div>

              {errorMsg && (
                <div className="bg-red-50 text-red-700 border border-red-200 text-xs rounded-xl p-2.5 mb-3 text-center">
                  {errorMsg}
                </div>
              )}

              {/* Pay Now Button */}
              <button
                onClick={handlePay}
                disabled={loading || !orderData}
                className="w-full py-3.5 bg-green-600 hover:bg-green-700 disabled:bg-slate-300 text-white font-bold rounded-2xl text-sm shadow-md transition-all active:scale-95 flex items-center justify-center gap-2"
              >
                {loading ? (
                  <RefreshCw size={18} className="animate-spin" />
                ) : (
                  <CreditCard size={18} />
                )}
                {isKn ? `ಈಗಲೇ ಪಾವತಿಸಿ ₹${amount} (Pay Now)` : `Pay Now ₹${amount}`}
              </button>

              <div className="mt-2 text-center text-[10px] text-slate-400">
                🔒 Verified by Razorpay India. No card details stored.
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

