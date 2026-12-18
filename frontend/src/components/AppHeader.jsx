import React, { useState, useEffect, useRef } from 'react';
import { MapPin, Globe, Bell, Mic, Volume2, Square, ArrowLeft, X } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useLanguage } from '../context/LanguageContext';
import { subscribeNotifications, getWorkerStats, isChatMessageNotification } from '../services/firestoreService';
import { NewUserBadge } from './NewUserBadge';
import {
  ASK_LANGUAGE_KN,
  LANG_CHOICE_REPLIES,
  speakFemale,
  stopSpeaking,
  detectExplicitLanguageChoice,
  detectSpokenLanguage,
  detectRoleIntent,
  extractVoiceName,
  VOICE_PROMPTS
} from '../utils/voiceAssistant';
import { VoiceWorkerRegistrationModal } from './VoiceWorkerRegistrationModal';
import { VoiceTestingModal } from './VoiceTestingModal';

export function AppHeader({
  onOpenLocationModal,
  onOpenLanguageModal,
  onOpenNotifications,
  onOpenProfile,
  onVoiceAction,
  showBack = false,
  onBack
}) {
  const { currentUser, activeRole, switchRole, currentGps } = useAuth();
  const { currentLang, setLanguage, t } = useLanguage();
  const [unreadCount, setUnreadCount] = useState(0);
  const [avatarLoadError, setAvatarLoadError] = useState(false);
  const [completedCount, setCompletedCount] = useState(0);
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [isListening, setIsListening] = useState(false);
  const [voiceStep, setVoiceStep] = useState('idle'); // 'idle' | 'awaiting_role'
  const [voiceBubble, setVoiceBubble] = useState(null); // { userText, replyText, lang }
  const [voiceToast, setVoiceToast] = useState('');
  const [voiceRegModal, setVoiceRegModal] = useState({ open: false, transcript: '', name: '', lang: 'kn' });
  const [showVoiceTestingModal, setShowVoiceTestingModal] = useState(false);
  const recognitionRef = useRef(null);
  const voiceStepRef = useRef('idle');

  useEffect(() => {
    voiceStepRef.current = voiceStep;
  }, [voiceStep]);

  useEffect(() => {
    return () => {
      stopSpeaking();
      if (recognitionRef.current) {
        try {
          recognitionRef.current.stop();
        } catch {}
      }
    };
  }, []);

  const showToastOnce = (msg) => {
    setVoiceToast(msg);
    setTimeout(() => setVoiceToast(''), 4000);
  };

  const handleStopAllVoice = () => {
    stopSpeaking();
    if (recognitionRef.current) {
      try {
        recognitionRef.current.abort();
      } catch {}
    }
    setIsSpeaking(false);
    setIsListening(false);
    setVoiceStep('idle');
  };

  const handleSpeakClick = () => {
    if (isSpeaking || isListening) {
      handleStopAllVoice();
      return;
    }
    setShowVoiceTestingModal(true);
  };

  const startHeaderVoiceBeta = () => {
    setShowVoiceTestingModal(false);
    setVoiceBubble({ userText: '', replyText: ASK_LANGUAGE_KN, lang: 'kn' });
    speakFemale(ASK_LANGUAGE_KN, 'kn', {
      onStart: () => setIsSpeaking(true),
      onEnd: () => {
        setIsSpeaking(false);
        startListening('awaiting_language', 'kn');
      },
      onToast: showToastOnce
    });
  };

  const stopListening = () => {
    if (recognitionRef.current) {
      try {
        recognitionRef.current.stop();
      } catch {}
    }
    setIsListening(false);
  };

  const startListening = (nextStep = 'idle', langHint = null) => {
    const SpeechRec =
      typeof window !== 'undefined' && (window.SpeechRecognition || window.webkitSpeechRecognition);
    if (!SpeechRec) {
      showToastOnce('Voice recognition is not supported on this browser.');
      return;
    }
    stopSpeaking();
    setIsSpeaking(false);
    if (recognitionRef.current) {
      try {
        recognitionRef.current.abort();
      } catch {}
    }

    const rec = new SpeechRec();
    const recLang =
      langHint === 'te' ? 'te-IN' : langHint === 'hi' ? 'hi-IN' : langHint === 'en' ? 'en-IN' : 'kn-IN';
    rec.lang = recLang;
    rec.interimResults = false;
    rec.maxAlternatives = 3;

    rec.onstart = () => {
      setIsListening(true);
    };

    rec.onresult = (event) => {
      const transcript = event?.results?.[0]?.[0]?.transcript || '';
      setIsListening(false);
      const explicitLang = detectExplicitLanguageChoice(transcript);
      const detectedLang = explicitLang || detectSpokenLanguage(transcript, langHint || currentLang || 'kn');
      const prompts = VOICE_PROMPTS[detectedLang] || VOICE_PROMPTS.kn;
      const intent = detectRoleIntent(transcript);

      if (intent === 'WORKER') {
        const spokenName = extractVoiceName(transcript);
        setVoiceBubble(null);
        setVoiceStep('idle');
        if (setLanguage && (detectedLang === 'kn' || detectedLang === 'te' || detectedLang === 'hi' || detectedLang === 'en')) {
          setLanguage(detectedLang);
        }
        setVoiceRegModal({ open: true, transcript, name: spokenName, lang: detectedLang });
        return;
      }

      if (intent === 'EMPLOYER') {
        setVoiceStep('idle');
        if (setLanguage && (detectedLang === 'kn' || detectedLang === 'te' || detectedLang === 'hi' || detectedLang === 'en')) {
          setLanguage(detectedLang);
        }
        const empMsg =
          detectedLang === 'te'
            ? 'Sare, ye pani ki manishi kavali? Mee peru enti?'
            : 'Sari, yava kelsa ge jana beku? Nimma hesru enu?';
        setVoiceBubble({ userText: transcript, replyText: empMsg, lang: detectedLang });
        speakFemale(empMsg, detectedLang, {
          onStart: () => setIsSpeaking(true),
          onEnd: () => setIsSpeaking(false),
          onToast: showToastOnce
        });
        if (onVoiceAction) onVoiceAction('EMPLOYER');
        return;
      }

      if (voiceStepRef.current === 'awaiting_language' || explicitLang) {
        const chosen = explicitLang || detectedLang || 'kn';
        if (setLanguage) setLanguage(chosen);
        const reply = LANG_CHOICE_REPLIES[chosen] || LANG_CHOICE_REPLIES.kn;
        setVoiceStep('awaiting_role');
        setVoiceBubble({ userText: transcript, replyText: reply, lang: chosen });
        speakFemale(reply, chosen, {
          onStart: () => setIsSpeaking(true),
          onEnd: () => {
            setIsSpeaking(false);
            startListening('awaiting_role', chosen);
          },
          onToast: showToastOnce
        });
        return;
      }

      if (voiceStepRef.current === 'idle') {
        setVoiceStep('awaiting_role');
        setVoiceBubble({ userText: transcript, replyText: prompts.askRole, lang: detectedLang });
        speakFemale(prompts.askRole, detectedLang, {
          onStart: () => setIsSpeaking(true),
          onEnd: () => {
            setIsSpeaking(false);
            startListening('awaiting_role', detectedLang);
          },
          onToast: showToastOnce
        });
        return;
      }

      setVoiceBubble({ userText: transcript, replyText: prompts.unclear, lang: detectedLang });
      speakFemale(prompts.unclear, detectedLang, {
        onStart: () => setIsSpeaking(true),
        onEnd: () => {
          setIsSpeaking(false);
          startListening('awaiting_role', detectedLang);
        },
        onToast: showToastOnce
      });
    };

    rec.onerror = () => {
      setIsListening(false);
    };
    rec.onend = () => {
      setIsListening(false);
    };

    setVoiceStep(nextStep);
    recognitionRef.current = rec;
    try {
      rec.start();
    } catch {
      setIsListening(false);
    }
  };

  const avatarPhoto = currentUser?.profilePhoto || currentUser?.photoUrl || '';
  const avatarInitial = (currentUser?.fullName || currentUser?.name || 'U').trim().charAt(0).toUpperCase();
  const unifiedCompletedCount = Math.max(0, Number(currentUser?.completedCount || 0), completedCount);

  useEffect(() => {
    setAvatarLoadError(false);
  }, [avatarPhoto]);

  const userId = currentUser?.uid || currentUser?.firebaseUid || currentUser?.id;

  useEffect(() => {
    if (!userId) {
      setUnreadCount(0);
      setCompletedCount(0);
      return;
    }
    getWorkerStats(userId)
      .then((st) => setCompletedCount(Number(st?.totalCompleted || 0)))
      .catch(() => setCompletedCount(0));
    const unsub = subscribeNotifications(userId, (list) => {
      setUnreadCount(list.filter((n) => !n.read && !n.isRead && !isChatMessageNotification(n)).length);
    });
    return () => unsub();
  }, [userId]);

  const getRoleBadge = (role) => {
    switch (role) {
      case 'WORKER':
        return { label: t('header.roles.WORKER'), bg: 'bg-emerald-100 text-emerald-800 border-emerald-300' };
      case 'EMPLOYER':
        return { label: t('header.roles.EMPLOYER'), bg: 'bg-blue-100 text-blue-800 border-blue-300' };
      case 'CUSTOMER':
        return { label: t('header.roles.CUSTOMER'), bg: 'bg-amber-100 text-amber-800 border-amber-300' };
      case 'SERVICE_PROVIDER':
        return { label: t('header.roles.SERVICE_PROVIDER'), bg: 'bg-purple-100 text-purple-800 border-purple-300' };
      case 'ADMIN':
        return { label: t('header.roles.ADMIN'), bg: 'bg-rose-100 text-rose-800 border-rose-300' };
      default:
        return { label: role || t('header.roles.WORKER'), bg: 'bg-emerald-100 text-emerald-800 border-emerald-300' };
    }
  };

  const badge = getRoleBadge(activeRole);

  return (
    <header className="bg-white border-b border-slate-200 sticky top-0 z-40 px-3 py-2.5 shadow-sm">
      <div className="flex items-center justify-between gap-2">
        {/* Back Button (all inner pages) + Brand & GPS Location */}
        <div className="flex items-center gap-2 min-w-0">
          {showBack && onBack && (
            <button
              type="button"
              onClick={onBack}
              className="min-w-[44px] min-h-[44px] rounded-xl bg-slate-100 hover:bg-slate-200 active:scale-95 text-slate-800 flex items-center justify-center border border-slate-200 shrink-0"
              title="Back"
            >
              <ArrowLeft size={20} />
            </button>
          )}
          <div className="flex flex-col min-w-0">
          <div className="flex items-center gap-1.5">
            <span className="font-extrabold text-green-700 text-lg tracking-tight">LocalConnect</span>
            <span className="text-[11px] font-bold text-amber-600 bg-amber-50 px-1.5 py-0.5 rounded border border-amber-200">
              {t('header.brandCity')}
            </span>
          </div>

          <button
            onClick={onOpenLocationModal}
            className="flex items-center gap-1 text-[11px] text-slate-600 hover:text-green-700 font-medium text-left truncate max-w-[190px] mt-0.5"
            title="Click to change GPS location"
          >
            <MapPin size={12} className="text-red-500 shrink-0" />
            <span className="truncate">{currentGps?.address || 'Bangalore, Karnataka'}</span>
            <span className="text-[10px] text-green-600 font-bold underline">{t('header.change')}</span>
          </button>
          </div>
        </div>

        {/* Right Actions */}
        <div className="flex items-center gap-1.5">
          {/* Top Header Speak (🔊) & Mic (🎙️) Buttons */}
          <button
            type="button"
            onClick={handleSpeakClick}
            className={`flex items-center gap-1 px-2 py-1 rounded-lg text-[11px] font-black border transition-all ${
              isSpeaking
                ? 'bg-emerald-500 text-white border-emerald-600 shadow-xs'
                : 'bg-slate-100 hover:bg-slate-200 text-slate-700 border-slate-200'
            }`}
            title={isSpeaking ? 'Stop Speaking' : 'Speak Welcome'}
          >
            {isSpeaking ? <Square size={12} /> : <Volume2 size={14} />}
            <span>{isSpeaking ? 'Stop' : 'Speak'}</span>
          </button>

          <button
            type="button"
            onClick={() => (isListening ? stopListening() : startListening('idle'))}
            className={`flex items-center gap-1 px-2 py-1 rounded-lg text-[11px] font-black border transition-all ${
              isListening
                ? 'bg-red-500 text-white border-red-600 shadow-xs'
                : 'bg-slate-100 hover:bg-slate-200 text-slate-700 border-slate-200'
            }`}
            title={isListening ? 'Stop Listening' : 'Voice Assistant Mic'}
          >
            <Mic size={13} className={isListening ? 'animate-pulse' : 'text-slate-600'} />
            <span>{isListening ? 'Stop' : 'Mic'}</span>
          </button>

          {/* Notifications Bell */}
          <button
            onClick={onOpenNotifications}
            className="relative p-1.5 bg-slate-100 hover:bg-slate-200 text-slate-800 rounded-lg border border-slate-200"
            title="Notifications"
          >
            <Bell size={15} className="text-slate-700" />
            {unreadCount > 0 && (
              <span className="absolute -top-1 -right-1 min-w-[16px] h-4 px-1 bg-red-600 text-white text-[9px] font-black rounded-full flex items-center justify-center">
                {unreadCount > 9 ? '9+' : unreadCount}
              </span>
            )}
          </button>

          {/* Language Selector Button */}
          <button
            onClick={onOpenLanguageModal}
            className="flex items-center gap-1 px-2 py-1 bg-slate-100 hover:bg-slate-200 text-slate-800 rounded-lg text-xs font-bold transition-all border border-slate-200"
            title="Change Language"
          >
            <Globe size={13} className="text-green-600" />
            <span>{currentLang.toUpperCase()}</span>
          </button>

          {/* Profile Button (replaces Role button) - Clickable to open My Profile */}
          <button
            type="button"
            onClick={onOpenProfile}
            title="View My Profile"
            className="flex flex-col items-center justify-center px-1.5 py-0.5 rounded-xl hover:bg-slate-100 focus:outline-none focus:ring-2 focus:ring-green-500 cursor-pointer shrink-0"
          >
            {avatarPhoto && !avatarLoadError ? (
              <img
                src={avatarPhoto}
                alt={currentUser?.fullName || 'Profile'}
                onError={() => setAvatarLoadError(true)}
                className="w-7 h-7 rounded-full object-cover border-2 border-green-600"
              />
            ) : (
              <div className="w-7 h-7 rounded-full bg-slate-200 text-slate-700 font-black text-xs flex items-center justify-center border-2 border-green-600">
                {avatarInitial}
              </div>
            )}
            <span className="text-[9px] font-bold text-slate-700 leading-tight mt-0.5">Profile</span>
          </button>
        </div>
      </div>

      {/* Role Pill Banner + Multi-Role Switcher */}
      <div className="mt-2 flex items-center justify-between gap-2 text-xs pt-1.5 border-t border-slate-100">
        <div className="flex items-center gap-1.5 min-w-0">
          <span className="text-[11px] text-slate-500 shrink-0">{t('header.activeUser')}</span>
          <button
            type="button"
            onClick={onOpenProfile}
            title="View My Profile"
            className="font-bold text-slate-800 hover:text-green-700 truncate cursor-pointer text-left"
          >
            {currentUser?.fullName || 'User'}
          </button>
          <NewUserBadge completedCount={unifiedCompletedCount} compact showTrusted={false} />
        </div>
        {Array.isArray(currentUser?.roles) && currentUser.roles.length > 1 ? (
          <div className="flex items-center gap-1 flex-wrap justify-end">
            {currentUser.roles.map((r) => {
              const isAct = r === activeRole;
              return (
                <button
                  key={r}
                  type="button"
                  onClick={() => switchRole(r)}
                  className={`text-[10px] font-extrabold px-2 py-0.5 rounded-full border transition-all ${
                    isAct
                      ? 'bg-slate-900 text-white border-slate-900'
                      : 'bg-slate-100 text-slate-600 border-slate-200 hover:bg-slate-200'
                  }`}
                >
                  {r === 'SERVICE_PROVIDER' ? 'Service Provider' : r}
                </button>
              );
            })}
          </div>
        ) : (
          <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full border ${badge.bg}`}>
            {badge.label}
          </span>
        )}
      </div>

      {/* Listening Indicator / Voice Bubble / Missing Voice Toast */}
      {(isListening || voiceBubble || voiceToast) && (
        <div className="mt-2 space-y-1.5">
          {voiceToast && (
            <div className="px-2.5 py-1.5 bg-amber-50 border border-amber-200 text-amber-900 rounded-xl text-[11px] font-bold">
              {voiceToast}
            </div>
          )}
          {isListening && (
            <div className="px-3 py-2 bg-red-50 border border-red-200 rounded-xl flex items-center justify-between text-xs font-black text-red-700">
              <span className="flex items-center gap-1.5">
                <Mic size={14} className="animate-pulse text-red-600" />
                {(VOICE_PROMPTS[currentLang] || VOICE_PROMPTS.kn).listening}
              </span>
              <button
                type="button"
                onClick={stopListening}
                className="px-2 py-0.5 bg-red-600 text-white rounded-lg text-[10px] font-black"
              >
                Stop
              </button>
            </div>
          )}
          {voiceBubble && (
            <div className="px-3 py-2 bg-emerald-50 border border-emerald-200 rounded-xl text-xs space-y-1 relative">
              <button
                type="button"
                onClick={() => {
                  stopSpeaking();
                  setVoiceBubble(null);
                  setVoiceStep('idle');
                }}
                className="absolute right-2 top-2 text-slate-400 hover:text-slate-700"
                title="Close"
              >
                <X size={13} />
              </button>
              {voiceBubble.userText && (
                <p className="text-[11px] text-slate-600 pr-5">
                  <strong className="text-slate-800">You:</strong> "{voiceBubble.userText}"
                </p>
              )}
              <p className="font-bold text-emerald-900 pr-5">
                {voiceBubble.replyText}
              </p>
            </div>
          )}
        </div>
      )}

      <VoiceTestingModal
        isOpen={showVoiceTestingModal}
        onManualTyping={() => {
          setShowVoiceTestingModal(false);
          if (onOpenProfile) onOpenProfile();
        }}
        onTryVoiceBeta={startHeaderVoiceBeta}
        onClose={() => setShowVoiceTestingModal(false)}
      />

      <VoiceWorkerRegistrationModal
        isOpen={voiceRegModal.open}
        initialTranscript={voiceRegModal.transcript}
        initialName={voiceRegModal.name}
        lang={voiceRegModal.lang}
        onClose={() => setVoiceRegModal({ open: false, transcript: '', name: '', lang: 'kn' })}
        onComplete={() => {
          setVoiceRegModal({ open: false, transcript: '', name: '', lang: 'kn' });
          if (onVoiceAction) onVoiceAction('WORKER');
        }}
      />
    </header>
  );
}

