import React, { useState, useEffect } from 'react';
import { Volume2, Lock, PhoneCall, RefreshCw, MessageSquare, MessageCircle } from 'lucide-react';
import {
  deliverWorkDayOtp,
  formatOtpMessageKannada,
  sendOtpWhatsApp,
  sendOtpSms,
  sendOtpVoiceCall,
  speakKannadaOtpTwice,
  speakEnglishOtp
} from '../services/otpService';

export function WorkOtpChatCard({
  otp,
  jobTitle = 'Job',
  workerPhone = '',
  initialHasWhatsApp = true,
  onChangeHasWhatsApp
}) {
  const [hasWhatsApp, setHasWhatsApp] = useState(Boolean(initialHasWhatsApp));
  const [speakingLang, setSpeakingLang] = useState(null);
  const [callCount, setCallCount] = useState(0);
  const [simStatus, setSimStatus] = useState('');

  useEffect(() => {
    setHasWhatsApp(Boolean(initialHasWhatsApp));
  }, [initialHasWhatsApp]);

  const digits = String(otp || '').replace(/\D/g, '').slice(0, 4).split('');
  if (digits.length !== 4) return null;

  const otpStr = digits.join('');
  const spacedDigits = digits.join(' ');
  const smsPlainText = formatOtpMessageKannada({ otp: otpStr, jobTitle });
  const remainingCalls = Math.max(0, 3 - callCount);

  const handleToggleWhatsApp = (nextVal) => {
    setHasWhatsApp(nextVal);
    setSimStatus(nextVal ? 'OTP sent on WhatsApp + Call' : 'OTP sent on SMS + Call');
    if (onChangeHasWhatsApp) {
      onChangeHasWhatsApp(nextVal);
    }
  };

  const handleSpeakKannada = () => {
    setSpeakingLang('kn');
    speakKannadaOtpTwice(otpStr);
    setTimeout(() => setSpeakingLang(null), 4000);
  };

  const handleSpeakEnglish = () => {
    setSpeakingLang('en');
    speakEnglishOtp(otpStr);
    setTimeout(() => setSpeakingLang(null), 3000);
  };

  const handleCallMe = async () => {
    if (callCount >= 3) {
      setSimStatus('Maximum 3 voice calls reached. Use Resend OTP or read the code above.');
      return;
    }
    const nextCalls = callCount + 1;
    setCallCount(nextCalls);
    await sendOtpVoiceCall({ phone: workerPhone, otp: otpStr, playAudio: true });
    setSimStatus(`📞 Calling ${workerPhone || 'your number'}... Playing Kannada Voice (${nextCalls}/3)`);
  };

  const handleResendOtp = async () => {
    const res = await deliverWorkDayOtp({
      phone: workerPhone,
      otp: otpStr,
      jobTitle,
      hasWhatsApp,
      playAudio: false
    });
    setSimStatus(`Resent SAME OTP (${otpStr}): ${res.label}`);
  };

  const handleSimWhatsApp = async () => {
    const res = await sendOtpWhatsApp({ phone: workerPhone, otp: otpStr, jobTitle });
    setSimStatus(`WHATSAPP_SENT_TO: ${res.phone || 'worker'}, OTP: ${res.otp} — "${res.previewText}"`);
  };

  const handleSimSms = async () => {
    const res = await sendOtpSms({ phone: workerPhone, otp: otpStr, jobTitle });
    setSimStatus(`SMS_SENT_TO: ${res.phone || 'worker'}, OTP: ${res.otp} — "${res.previewText}"`);
  };

  return (
    <div className="bg-gradient-to-br from-emerald-50 via-white to-green-50 border-2 border-emerald-400 rounded-2xl p-4 shadow-md space-y-3">
      <div className="flex items-center justify-between gap-2 flex-wrap">
        <span className="inline-flex items-center gap-1.5 text-xs font-black uppercase tracking-wider text-emerald-900 bg-emerald-100 px-2.5 py-1 rounded-full border border-emerald-300">
          <Lock size={13} className="text-emerald-700" /> YOUR WORK OTP
        </span>
        <span className="text-[11px] font-black px-2.5 py-0.5 rounded-full bg-blue-100 text-blue-800 border border-blue-200">
          {hasWhatsApp ? 'OTP sent on WhatsApp + Call' : 'OTP sent on SMS + Call'}
        </span>
      </div>

      {/* Big 4-digit OTP */}
      <div className="bg-white border-2 border-emerald-200 rounded-2xl py-3 px-4 text-center shadow-inner">
        <div className="text-3xl sm:text-4xl font-black tracking-[0.45em] text-slate-900 pl-3 select-all">
          {spacedDigits}
        </div>
      </div>

      {/* Kannada + English Instructions */}
      <div className="text-center space-y-0.5">
        <p className="text-xs font-extrabold text-emerald-900">
          Nimma OTP {otpStr} - Idu nimma employerge heli
        </p>
        <p className="text-[11px] font-bold text-slate-600">
          Tell this OTP to your employer
        </p>
      </div>

      {/* Big Pulsing Kannada Listen Button */}
      <button
        type="button"
        onClick={handleSpeakKannada}
        className={`w-full py-3.5 px-4 rounded-xl bg-amber-500 hover:bg-amber-600 text-white font-black text-sm shadow-md flex items-center justify-center gap-2 transition-all active:scale-95 ${
          speakingLang === 'kn' ? 'ring-4 ring-amber-300' : 'animate-pulse'
        }`}
      >
        <Volume2 size={20} />
        <span>🔊 Tap to Hear OTP / ಕೇಳಿ (KELI)</span>
      </button>

      {/* Call Me & Tell OTP + Resend SAME OTP + Speak English */}
      <div className="grid grid-cols-2 gap-2">
        <button
          type="button"
          onClick={handleCallMe}
          disabled={callCount >= 3}
          className="py-2.5 px-3 rounded-xl bg-green-600 hover:bg-green-700 disabled:bg-slate-300 text-white font-black text-xs flex items-center justify-center gap-1.5 shadow-sm"
        >
          <PhoneCall size={14} />
          <span>{callCount === 0 ? 'Call Me & Tell OTP' : `Call Me Again (${remainingCalls}/3)`}</span>
        </button>

        <button
          type="button"
          onClick={handleResendOtp}
          className="py-2.5 px-3 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-black text-xs flex items-center justify-center gap-1.5 shadow-sm"
        >
          <RefreshCw size={14} />
          <span>Resend OTP</span>
        </button>
      </div>

      <button
        type="button"
        onClick={handleSpeakEnglish}
        className="w-full py-2 px-3 rounded-xl bg-white hover:bg-slate-50 text-slate-800 border border-slate-300 font-bold text-xs flex items-center justify-center gap-1.5"
      >
        <Volume2 size={14} className="text-blue-600" />
        <span>Speak in English</span>
      </button>

      {/* Demo Toggle & 2-Channel Simulator */}
      <div className="pt-2 border-t border-emerald-200 space-y-2">
        <div className="flex items-center justify-between gap-2 text-[11px]">
          <span className="font-black text-slate-700">Your WhatsApp:</span>
          <div className="flex gap-1.5">
            <button
              type="button"
              onClick={() => handleToggleWhatsApp(true)}
              className={`px-2.5 py-1 rounded-lg font-black border ${
                hasWhatsApp ? 'bg-emerald-600 text-white border-emerald-600' : 'bg-white text-slate-600 border-slate-300'
              }`}
            >
              Yes
            </button>
            <button
              type="button"
              onClick={() => handleToggleWhatsApp(false)}
              className={`px-2.5 py-1 rounded-lg font-black border ${
                !hasWhatsApp ? 'bg-emerald-600 text-white border-emerald-600' : 'bg-white text-slate-600 border-slate-300'
              }`}
            >
              No
            </button>
          </div>
        </div>

        <p className="text-[11px] font-bold text-slate-600">
          {hasWhatsApp
            ? 'If Yes, you will get: WhatsApp + Call'
            : 'If No, you will get: SMS + Call'}
        </p>

        {/* SMS Preview Box for Non-WhatsApp / Keypad Users */}
        {!hasWhatsApp && (
          <div className="p-2.5 bg-slate-900 text-emerald-300 rounded-xl text-[11px] font-mono space-y-1">
            <span className="block font-bold text-white">📩 SMS Preview - How it looks on keypad phone:</span>
            <p className="text-emerald-200">{smsPlainText}</p>
          </div>
        )}

        {/* Strictly ONLY 2 relevant simulator buttons */}
        <div className="grid grid-cols-2 gap-2">
          {hasWhatsApp ? (
            <button
              type="button"
              onClick={handleSimWhatsApp}
              className="py-2 px-2.5 rounded-xl bg-emerald-50 hover:bg-emerald-100 text-emerald-900 border border-emerald-300 font-bold text-[11px] flex items-center justify-center gap-1"
            >
              <MessageCircle size={13} /> Simulate WhatsApp Sent
            </button>
          ) : (
            <button
              type="button"
              onClick={handleSimSms}
              className="py-2 px-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-900 border border-slate-300 font-bold text-[11px] flex items-center justify-center gap-1"
            >
              <MessageSquare size={13} /> Simulate SMS Sent
            </button>
          )}

          <button
            type="button"
            onClick={handleCallMe}
            disabled={callCount >= 3}
            className="py-2 px-2.5 rounded-xl bg-amber-50 hover:bg-amber-100 disabled:opacity-50 text-amber-900 border border-amber-300 font-bold text-[11px] flex items-center justify-center gap-1"
          >
            <Volume2 size={13} /> Simulate Voice Call 🔊
          </button>
        </div>

        {simStatus && (
          <div className="p-2 rounded-lg bg-blue-50 border border-blue-200 text-blue-900 text-[10px] font-bold">
            {simStatus}
          </div>
        )}
      </div>
    </div>
  );
}
