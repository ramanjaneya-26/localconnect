import React, { useState, useEffect } from 'react';
import { ShieldCheck, Clock, AlertTriangle, KeyRound, CheckCircle2, RefreshCw, X } from 'lucide-react';
import { api } from '../services/api';
import { useLanguage } from '../context/LanguageContext';

export function MeetingOtpModal({
  isOpen,
  onClose,
  contextType, // 'JOB' or 'SERVICE'
  contextId,
  holderUserId,
  verifierUserId,
  isHolder, // true if current user holds the OTP (Worker / Provider), false if Verifier (Employer / Customer)
  title,
  onVerificationSuccess
}) {
  const { t, currentLang } = useLanguage();
  const isKn = currentLang === 'kn';
  const [otpData, setOtpData] = useState(null);
  const [enteredOtp, setEnteredOtp] = useState('');
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [successMsg, setSuccessMsg] = useState('');

  useEffect(() => {
    if (isOpen) {
      setErrorMsg('');
      setSuccessMsg('');
      setEnteredOtp('');
      if (isHolder) {
        fetchHolderOtp();
      }
    }
  }, [isOpen, contextId, isHolder]);

  const fetchHolderOtp = async () => {
    try {
      setLoading(true);
      const res = await api.getMeetingOtpView(contextType, contextId, holderUserId);
      if (res && res.otp) {
        setOtpData(res);
      }
    } catch (err) {
      setErrorMsg(err.message || 'Failed to generate meeting OTP');
    } finally {
      setLoading(false);
    }
  };

  const handleVerifyOtp = async () => {
    if (!enteredOtp || enteredOtp.trim().length !== 4) {
      setErrorMsg(isKn ? 'ದಯವಿಟ್ಟು 4-ಅಂಕಿಯ ಸರಿಯಾದ OTP ನಮೂದಿಸಿ (Please enter 4-digit OTP)' : 'Please enter a valid 4-digit OTP');
      return;
    }

    try {
      setLoading(true);
      setErrorMsg('');
      const res = await api.verifyMeetingOtp({
        contextType,
        contextId,
        holderUserId,
        enteredOtp: enteredOtp.trim(),
        verifierUserId
      });

      if (res && res.success) {
        setSuccessMsg(res.message);
        setTimeout(() => {
          if (onVerificationSuccess) onVerificationSuccess(res.status);
          onClose();
        }, 1500);
      }
    } catch (err) {
      setErrorMsg(err.message || 'OTP Verification failed');
    } finally {
      setLoading(false);
    }
  };

  const handleResendOtp = async () => {
    try {
      setLoading(true);
      setErrorMsg('');
      const res = await api.resendMeetingOtp({
        contextType,
        contextId,
        holderUserId,
        verifierUserId
      });
      if (res && res.otp) {
        setOtpData(res);
        setSuccessMsg(isKn ? 'ಹೊಸ OTP ಯಶಸ್ವಿಯಾಗಿ ರಚಿಸಲಾಗಿದೆ (New OTP generated)' : 'New OTP generated successfully');
      }
    } catch (err) {
      setErrorMsg(err.message);
    } finally {
      setLoading(false);
    }
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 bg-black/70 flex items-center justify-center p-4 backdrop-blur-sm animate-fadeIn">
      <div className="bg-white rounded-3xl w-full max-w-sm overflow-hidden shadow-2xl border-4 border-amber-400">
        {/* Header */}
        <div className="bg-gradient-to-r from-amber-500 to-amber-600 px-5 py-4 text-white flex items-center justify-between">
          <div className="flex items-center gap-2">
            <KeyRound className="w-6 h-6 text-white animate-bounce" />
            <div>
              <h3 className="font-extrabold text-base leading-tight">
                {isKn ? 'ಭೌತಿಕ ಭೇಟಿ ದೃಢೀಕರಣ' : 'Physical Meeting Verification'}
              </h3>
              <p className="text-[11px] text-amber-100 font-medium">{isKn ? 'Physical Meeting Verification' : 'On-site OTP Check'}</p>
            </div>
          </div>
          <button onClick={onClose} className="p-1 hover:bg-amber-600/50 rounded-full transition-colors">
            <X size={20} />
          </button>
        </div>

        {/* Critical Notice Banner */}
        <div className="bg-amber-50 border-b border-amber-200 px-4 py-2 flex items-start gap-2 text-amber-900 text-[11px] font-semibold">
          <AlertTriangle size={16} className="text-amber-600 shrink-0 mt-0.5" />
          <span>
            {isKn
              ? 'ಮುಖ್ಯ ಸೂಚನೆ: ಈ ಪರಿಶೀಲನೆಯು ಕೆಲಸ ಮುಗಿದ ನಂತರ ಅಲ್ಲ, ಕೆಲಸ ಸ್ಥಳದಲ್ಲಿ ಇಬ್ಬರೂ ಭೇಟಿಯಾದ ತಕ್ಷಣ ಮಾಡಬೇಕು.'
              : 'Important: Complete this verification as soon as both parties meet at the workplace, not after work finishes.'}
          </span>
        </div>

        <div className="p-5">
          <h4 className="font-bold text-sm text-slate-800 text-center mb-1">
            {title || (contextType === 'JOB' ? (isKn ? 'ಕೆಲಸದ ಪರಿಶೀಲನೆ' : 'Job Verification') : (isKn ? 'ಸೇವಾ ಪರಿಶೀಲನೆ' : 'Service Verification'))}
          </h4>

          {/* VIEW 1: Current User is the HOLDER (Worker / Service Provider) */}
          {isHolder ? (
            <div className="flex flex-col items-center">
              <p className="text-xs text-slate-600 text-center mb-3">
                {isKn
                  ? 'ಕೆಲಸದ ಸ್ಥಳದಲ್ಲಿ ನಿಮ್ಮ ಮಾಲೀಕರು ಅಥವಾ ಗ್ರಾಹಕರನ್ನು ಭೇಟಿಯಾದಾಗ ಮಾತ್ರ ಈ 4-ಅಂಕಿಯ ಕೋಡ್ ಅನ್ನು ಅವರಿಗೆ ತಿಳಿಸಿ:'
                  : 'Share this 4-digit code only when you meet the employer or customer at the work location:'}
              </p>

              {loading ? (
                <div className="py-8 flex flex-col items-center gap-2">
                  <RefreshCw className="w-8 h-8 text-amber-600 animate-spin" />
                  <span className="text-xs font-semibold text-slate-500">{isKn ? 'OTP ಸಿದ್ಧವಾಗುತ್ತಿದೆ...' : 'Generating OTP...'}</span>
                </div>
              ) : otpData ? (
                <div className="w-full flex flex-col items-center">
                  {/* Big Readable OTP Card */}
                  <div className="bg-gradient-to-br from-amber-50 to-amber-100 border-2 border-amber-400 rounded-2xl py-4 px-6 my-2 text-center shadow-inner w-full">
                    <span className="text-xs font-bold text-amber-800 uppercase tracking-widest block mb-1">
                      {isKn ? 'ನಿಮ್ಮ ಭೇಟಿಯ OTP' : 'Your Meeting OTP'}
                    </span>
                    <span className="font-mono text-4xl font-extrabold tracking-[0.35em] text-amber-900 pl-3">
                      {otpData.otp}
                    </span>
                  </div>

                  <div className="flex items-center gap-1.5 text-xs text-slate-500 mt-2">
                    <Clock size={13} className="text-amber-600" />
                    <span>{isKn ? 'ಕೋಡ್ ಮಾನ್ಯತೆ ಅವಧಿ: 30 ನಿಮಿಷಗಳು (Single-Use)' : 'Code valid for 30 minutes (Single-Use)'}</span>
                  </div>

                  <button
                    onClick={handleResendOtp}
                    className="mt-4 text-xs font-bold text-amber-700 hover:text-amber-800 underline flex items-center gap-1"
                  >
                    <RefreshCw size={12} /> {isKn ? 'ಹೊಸ ಕೋಡ್ ಪಡೆಯಿರಿ (Regenerate)' : 'Regenerate Code'}
                  </button>
                </div>
              ) : (
                <p className="text-xs text-red-600 my-4">{errorMsg}</p>
              )}
            </div>
          ) : (
            /* VIEW 2: Current User is the VERIFIER (Employer / Customer) */
            <div className="flex flex-col items-center">
              <p className="text-xs text-slate-600 text-center mb-3">
                {isKn
                  ? 'ಕಾರ್ಮಿಕರು ಅಥವಾ ಸೇವಾ ಒದಗಿಸುವವರು ಸ್ಥಳದಲ್ಲಿ ನೀಡಿದ 4-ಅಂಕಿಯ OTP ಕೋಡ್ ಅನ್ನು ನಮೂದಿಸಿ:'
                  : 'Enter the 4-digit OTP code provided by the worker or service provider on site:'}
              </p>

              {/* Large Input Boxes */}
              <div className="my-2">
                <input
                  type="text"
                  maxLength={4}
                  value={enteredOtp}
                  onChange={(e) => setEnteredOtp(e.target.value.replace(/[^0-9]/g, ''))}
                  placeholder="••••"
                  className="font-mono text-3xl font-extrabold tracking-[0.4em] text-center w-48 py-2 border-2 border-amber-400 focus:border-green-600 focus:outline-none rounded-2xl bg-amber-50/50 shadow-inner"
                />
              </div>

              {errorMsg && (
                <div className="bg-red-50 text-red-700 border border-red-200 text-xs rounded-xl p-2.5 my-2 w-full text-center font-medium">
                  {errorMsg}
                </div>
              )}

              {successMsg && (
                <div className="bg-green-50 text-green-800 border border-green-300 text-xs rounded-xl p-2.5 my-2 w-full text-center font-bold flex items-center justify-center gap-1.5">
                  <CheckCircle2 size={16} className="text-green-600" />
                  {successMsg}
                </div>
              )}

              <button
                onClick={handleVerifyOtp}
                disabled={loading || enteredOtp.length !== 4}
                className="w-full mt-3 py-3 px-4 bg-green-600 hover:bg-green-700 disabled:bg-slate-300 text-white font-bold rounded-2xl text-sm shadow-md transition-all active:scale-95 flex items-center justify-center gap-2"
              >
                {loading ? (
                  <RefreshCw size={16} className="animate-spin" />
                ) : (
                  <ShieldCheck size={18} />
                )}
                {isKn ? 'ದೃಢೀಕರಿಸಿ & ಪ್ರಾರಂಭಿಸಿ (Verify & Start)' : 'Verify & Start'}
              </button>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="bg-slate-50 px-5 py-3 border-t border-slate-100 flex justify-end">
          <button
            onClick={onClose}
            className="text-xs font-bold text-slate-600 hover:text-slate-800 px-4 py-1.5 rounded-lg border border-slate-300"
          >
            {isKn ? 'ಮುಚ್ಚಿ (Close)' : 'Close'}
          </button>
        </div>
      </div>
    </div>
  );
}

