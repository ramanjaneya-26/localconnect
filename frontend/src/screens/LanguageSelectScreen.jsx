import React, { useState, useEffect, useRef } from 'react';
import { ChevronRight, Check, CheckCircle2, RotateCcw, ArrowLeft } from 'lucide-react';
import { useLanguage } from '../context/LanguageContext';
import { extractFieldsFromSpeech } from '../utils/voiceNlu';
import {
  ASK_LANGUAGE_KN,
  LANG_CHOICE_REPLIES,
  speakFemale,
  stopSpeaking,
  detectExplicitLanguageChoice,
  detectSpokenLanguage,
  detectRoleIntent,
  extractVoiceName
} from '../utils/voiceAssistant';
import { VoiceTestingModal } from '../components/VoiceTestingModal';

const INITIAL_GREETING = ASK_LANGUAGE_KN;

const LANG_TO_LOCALE = {
  kn: 'kn-IN',
  te: 'te-IN',
  ta: 'ta-IN',
  hi: 'hi-IN',
  en: 'en-IN'
};

const LANG_DISPLAY_NAMES = {
  kn: 'Kannada',
  te: 'Telugu',
  ta: 'Tamil',
  hi: 'Hindi',
  en: 'English'
};

const TAP_LANG_BUTTONS = [
  { code: 'kn', label: 'ಕನ್ನಡ' },
  { code: 'te', label: 'తెలుగు' },
  { code: 'ta', label: 'தமிழ்' },
  { code: 'hi', label: 'हिंदी' },
  { code: 'en', label: 'English' }
];

const QUESTIONS = {
  need: {
    kn: 'Nimage enu beku?',
    te: 'Meeku emi kavali?',
    ta: 'Ungaluku enna venum?',
    hi: 'Aapko kya chahiye?',
    en: 'What do you want?'
  },
  name: {
    kn: 'Nimma hesaru enu?',
    te: 'Mee peru enti?',
    ta: 'Ungal peru enna?',
    hi: 'Aapka naam kya hai?',
    en: 'What is your name?'
  },
  area: {
    kn: 'Neevu yelli irthira?',
    te: 'Mee area enti?',
    ta: 'Neenga enga irukeenga?',
    hi: 'Aap kahan rehte ho?',
    en: 'Where do you live?'
  },
  phone: {
    kn: 'Nimma phone number enu?',
    te: 'Mee phone number enti?',
    ta: 'Ungal phone number enna?',
    hi: 'Aapka phone number kya hai?',
    en: 'What is your phone number?'
  },
  done: {
    kn: 'Super! Nimma profile ready aytu.',
    te: 'Super! Mee profile ready ayyindi.',
    ta: 'Super! Ungal profile ready aayiduchu.',
    hi: 'Super! Aapka profile ready ho gaya.',
    en: 'Great! Your profile is ready.'
  }
};

const WORK_DICTIONARY = [
  { pattern: /\b(illu\s*pani|inti\s*pani|intipani|mane\s*kelasa|mane\s*pani|ghar\s*ka\s*kaam|veetu\s*velai|house\s*work|housework|domestic)\b/i, label: 'House Work' },
  { pattern: /\b(tiffin|aduge|cooking|adige|oota|khana|samayal)\b/i, label: 'Cooking / Tiffin' },
  { pattern: /\b(painting|pentin|paint|painter|banna|rang)\b/i, label: 'Painting' },
  { pattern: /\b(plumbing|plumber|nale|pipe)\b/i, label: 'Plumbing' },
  { pattern: /\b(electrician|electric|current|wiring)\b/i, label: 'Electrician' },
  { pattern: /\b(mason|construction|kattada)\b/i, label: 'Mason' },
  { pattern: /\b(carpenter|wood|mara\s*kelasa)\b/i, label: 'Carpenter' },
  { pattern: /\b(cleaning|cleaner|swachha|safai)\b/i, label: 'Cleaning' },
  { pattern: /\b(driver|driving|car|auto)\b/i, label: 'Driving' },
  { pattern: /\b(gardening|thota)\b/i, label: 'Gardening' }
];

const STRIP_WORDS = new Set([
  'kavala', 'kavali', 'kavval', 'kaval', 'beku', 'bekagide',
  'venum', 'chahiye', 'kaaval', 'need', 'want', 'peru', 'hesaru', 'hesru', 'naam'
]);

const EMPTY_PROFILE = {
  language: '',
  need: '',
  name: '',
  area: '',
  phone: ''
};

function findFemaleVoice(voicesInput = null) {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) return null;
  const voices = voicesInput || window.speechSynthesis.getVoices() || [];
  if (!voices.length) return null;

  const isBlockedMale = (v) => /\b(male|ravi|david|mark|hemant|george|daniel)\b/i.test(String(v?.name || ''));
  const isPreferredFemale = (v) =>
    /\b(female|zira|aria|neerja|kavya|google)\b/i.test(String(v?.name || ''));

  return (
    voices.find((v) => !isBlockedMale(v) && isPreferredFemale(v)) ||
    voices.find((v) => !isBlockedMale(v)) ||
    voices[0]
  );
}

function extractNeed(text) {
  const lower = String(text || '').toLowerCase();
  for (const item of WORK_DICTIONARY) {
    if (item.pattern.test(lower)) return item.label;
  }
  const nlu = extractFieldsFromSpeech(text, { role: 'WORKER', expectedField: 'skill' });
  if (nlu.skill) return nlu.skill;

  const cleaned = String(text || '')
    .replace(/\b(kavali|kavala|kavval|beku|venum|chahiye|need|want|pani|kelasa|kaam|velai|work)\b/gi, '')
    .replace(/\s+/g, ' ')
    .trim();
  return cleaned ? cleaned.charAt(0).toUpperCase() + cleaned.slice(1) : '';
}

function extractName(text) {
  const raw = String(text || '').trim();
  const patternMatch = raw.match(
    /(?:naa\s+peru|nanna\s+hesa?ru|mera\s+naam|en\s+peru|my\s+name\s+is|i\s+am)\s+([^,]+)/i
  );
  const candidate = patternMatch ? patternMatch[1] : raw;
  const words = candidate
    .replace(/[^A-Za-z\s\u0900-\u0CFF]/g, ' ')
    .trim()
    .split(/\s+/)
    .filter((w) => w && !STRIP_WORDS.has(w.toLowerCase()))
    .slice(0, 2);

  if (!words.length) return '';
  return words.map((w) => w.charAt(0).toUpperCase() + w.slice(1)).join(' ');
}

function extractArea(text) {
  const nlu = extractFieldsFromSpeech(text, { role: 'WORKER', expectedField: 'address' });
  if (nlu.address) return nlu.address;
  return String(text || '')
    .replace(/^(i\s+live\s+in|from|at|in|area\s+is|nanna\s+ooru|naa\s+area)\s+/i, '')
    .trim();
}

function extractPhone(text) {
  const digits = String(text || '').replace(/\D/g, '');
  const m = digits.match(/([6-9]\d{9})$/);
  if (m) return m[1];
  const any10 = digits.match(/(\d{10})$/);
  return any10 ? any10[1] : '';
}

export function LanguageSelectScreen({ onSelectLanguage, onPost }) {
  const { currentLang, setLanguage } = useLanguage();

  const [view, setView] = useState('choose'); // 'choose' | 'type_lang'
  // step: 'idle' | 'lang_tap' | 'need' | 'name' | 'area' | 'phone' | 'done'
  const [step, setStep] = useState('idle');
  const [selectedLang, setSelectedLang] = useState('');
  const [profile, setProfile] = useState(EMPTY_PROFILE);
  const [isListening, setIsListening] = useState(false);
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [showVoiceTestingModal, setShowVoiceTestingModal] = useState(false);
  const [aiMessage, setAiMessage] = useState('');
  const [transcript, setTranscript] = useState('');
  const [micBlocked, setMicBlocked] = useState(false);

  const selectedFemaleVoiceRef = useRef(null);
  const isGreetingPlayedRef = useRef(false);
  const recognitionRef = useRef(null);
  const speechTokenRef = useRef(0);
  const listenTimeoutRef = useRef(null);
  const silenceTimerRef = useRef(null);
  const interimTextRef = useRef('');
  const stepRef = useRef(step);
  const langRef = useRef(selectedLang);
  const profileRef = useRef(profile);
  const isSpeakingRef = useRef(false);
  const isActiveRef = useRef(false);
  const viewRef = useRef(view);

  useEffect(() => {
    stepRef.current = step;
  }, [step]);

  useEffect(() => {
    langRef.current = selectedLang;
  }, [selectedLang]);

  useEffect(() => {
    profileRef.current = profile;
  }, [profile]);

  useEffect(() => {
    viewRef.current = view;
  }, [view]);

  // Lock ONE female voice on load
  useEffect(() => {
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      const loadAndLockFemaleVoice = () => {
        const voices = window.speechSynthesis.getVoices() || [];
        if (voices.length > 0 && !selectedFemaleVoiceRef.current) {
          selectedFemaleVoiceRef.current = findFemaleVoice(voices);
        }
      };
      loadAndLockFemaleVoice();
      window.speechSynthesis.addEventListener?.('voiceschanged', loadAndLockFemaleVoice);
      return () => {
        window.speechSynthesis.removeEventListener?.('voiceschanged', loadAndLockFemaleVoice);
      };
    }
  }, []);

  useEffect(() => {
    const handleAndroidBack = (e) => {
      if (viewRef.current === 'type_lang') {
        e.preventDefault();
        setView('choose');
      }
    };
    window.addEventListener('localconnect:android-back', handleAndroidBack);
    return () => window.removeEventListener('localconnect:android-back', handleAndroidBack);
  }, []);

  useEffect(() => {
    return () => {
      stopVoiceSession();
    };
  }, []);

  const clearListenTimeout = () => {
    if (listenTimeoutRef.current) {
      clearTimeout(listenTimeoutRef.current);
      listenTimeoutRef.current = null;
    }
    if (silenceTimerRef.current) {
      clearTimeout(silenceTimerRef.current);
      silenceTimerRef.current = null;
    }
  };

  const stopRecognitionOnly = () => {
    clearListenTimeout();
    setIsListening(false);
    if (recognitionRef.current) {
      try {
        recognitionRef.current.onend = null;
        recognitionRef.current.onerror = null;
        recognitionRef.current.onresult = null;
        recognitionRef.current.abort();
      } catch {
        // ignore
      }
      recognitionRef.current = null;
    }
  };

  const stopVoiceSession = () => {
    speechTokenRef.current += 1;
    isActiveRef.current = false;
    isSpeakingRef.current = false;
    stopRecognitionOnly();
    stopSpeaking();
    setIsSpeaking(false);
  };

  const persistProfile = (nextProfile) => {
    try {
      localStorage.setItem(
        'localconnect_voice_filled',
        JSON.stringify({
          role: 'WORKER',
          data: {
            language: nextProfile.language,
            skill: nextProfile.need,
            work: nextProfile.need,
            name: nextProfile.name,
            address: nextProfile.area,
            phone: nextProfile.phone
          }
        })
      );
      if (nextProfile.name) localStorage.setItem('reg_name', nextProfile.name);
      if (nextProfile.phone) localStorage.setItem('reg_mobile', nextProfile.phone);
      if (nextProfile.need) localStorage.setItem('preferred_skill', nextProfile.need);
    } catch {
      // ignore
    }
  };

  // Speak immediately using native female voice (rate 0.85, 0.5s pause between sentences)
  const speakImmediate = (text, locale, { listenAfter = false } = {}) => {
    setAiMessage(text);
    stopRecognitionOnly();

    speechTokenRef.current += 1;
    const myToken = speechTokenRef.current;
    const shortLang = String(locale || 'kn-IN').slice(0, 2).toLowerCase();

    speakFemale(text, shortLang, {
      onStart: () => {
        if (myToken !== speechTokenRef.current) return;
        isSpeakingRef.current = true;
        setIsSpeaking(true);
      },
      onEnd: () => {
        if (myToken !== speechTokenRef.current) return;
        isSpeakingRef.current = false;
        setIsSpeaking(false);
        if (listenAfter && isActiveRef.current && stepRef.current !== 'done' && viewRef.current === 'choose') {
          startListening10s();
        }
      }
    });
  };

  const handleUserReply = (rawText) => {
    const clean = String(rawText || '').trim();
    if (!clean) return;

    stopRecognitionOnly();
    setTranscript(clean);

    const currentStep = stepRef.current;
    const currentProfile = { ...profileRef.current };
    const activeLang = langRef.current || 'kn';
    const activeLocale = LANG_TO_LOCALE[activeLang] || 'kn-IN';

    if (currentStep === 'lang_tap') {
      const explicit = detectExplicitLanguageChoice(clean);
      const intent = detectRoleIntent(clean);
      const detected = explicit || detectSpokenLanguage(clean, 'kn');

      if (intent === 'WORKER' || intent === 'EMPLOYER') {
        const spokenName = extractVoiceName(clean);
        langRef.current = detected;
        setSelectedLang(detected);
        localStorage.setItem('appLanguage', detected);
        localStorage.setItem('localconnect_lang', detected);
        if (setLanguage) setLanguage(detected);

        const updated = { ...currentProfile, language: detected, ...(spokenName ? { name: spokenName } : {}) };
        profileRef.current = updated;
        setProfile(updated);
        persistProfile(updated);

        stepRef.current = 'need';
        setStep('need');
        const nextReply =
          detected === 'te'
            ? 'Meeku Coolie pani kavala? Leda Contract pani kavala?'
            : 'Nimmage Coolie kelsa beka? Athava Contract kelsa beka?';
        speakImmediate(nextReply, LANG_TO_LOCALE[detected] || 'kn-IN', { listenAfter: true });
        return;
      }

      if (explicit) {
        langRef.current = explicit;
        setSelectedLang(explicit);
        localStorage.setItem('appLanguage', explicit);
        localStorage.setItem('localconnect_lang', explicit);
        if (setLanguage) setLanguage(explicit);

        const updated = { ...currentProfile, language: explicit };
        profileRef.current = updated;
        setProfile(updated);
        persistProfile(updated);

        stepRef.current = 'need';
        setStep('need');
        const reply = LANG_CHOICE_REPLIES[explicit] || LANG_CHOICE_REPLIES.kn;
        speakImmediate(reply, LANG_TO_LOCALE[explicit] || 'kn-IN', { listenAfter: true });
        return;
      }

      speakImmediate(INITIAL_GREETING, 'kn-IN', { listenAfter: true });
      return;
    }

    if (currentStep === 'need') {
      const needVal = extractNeed(clean);
      const updated = { ...currentProfile, need: needVal || clean };
      profileRef.current = updated;
      setProfile(updated);
      persistProfile(updated);

      stepRef.current = 'name';
      setStep('name');
      speakImmediate(QUESTIONS.name[activeLang], activeLocale, { listenAfter: true });
      return;
    }

    if (currentStep === 'name') {
      const nameVal = extractName(clean);
      if (!nameVal) {
        speakImmediate(QUESTIONS.name[activeLang], activeLocale, { listenAfter: true });
        return;
      }
      const updated = { ...currentProfile, name: nameVal };
      profileRef.current = updated;
      setProfile(updated);
      persistProfile(updated);

      stepRef.current = 'area';
      setStep('area');
      speakImmediate(QUESTIONS.area[activeLang], activeLocale, { listenAfter: true });
      return;
    }

    if (currentStep === 'area') {
      const areaVal = extractArea(clean) || clean;
      const updated = { ...currentProfile, area: areaVal };
      profileRef.current = updated;
      setProfile(updated);
      persistProfile(updated);

      stepRef.current = 'phone';
      setStep('phone');
      speakImmediate(QUESTIONS.phone[activeLang], activeLocale, { listenAfter: true });
      return;
    }

    if (currentStep === 'phone') {
      const phoneVal = extractPhone(clean);
      if (!phoneVal) {
        speakImmediate(QUESTIONS.phone[activeLang], activeLocale, { listenAfter: true });
        return;
      }
      const updated = { ...currentProfile, phone: phoneVal };
      profileRef.current = updated;
      setProfile(updated);
      persistProfile(updated);

      stepRef.current = 'done';
      setStep('done');
      isActiveRef.current = false;
      speakImmediate(QUESTIONS.done[activeLang], activeLocale, { listenAfter: false });
      if (onPost) {
        onPost(updated);
      }
    }
  };

  const startListening10s = () => {
    if (typeof window === 'undefined') return;
    const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SpeechRecognition) {
      setMicBlocked(true);
      setIsListening(false);
      return;
    }

    stopRecognitionOnly();
    interimTextRef.current = '';

    const recognition = new SpeechRecognition();
    recognition.continuous = true;
    recognition.interimResults = true;
    recognition.lang = LANG_TO_LOCALE[langRef.current] || 'en-IN';

    let handledThisTurn = false;

    recognition.onstart = () => {
      setMicBlocked(false);
      setIsListening(true);
    };

    recognition.onresult = (event) => {
      if (handledThisTurn) return;
      let interim = '';
      let finalChunk = '';
      for (let i = event.resultIndex; i < event.results.length; i += 1) {
        const part = event.results[i][0]?.transcript || '';
        if (event.results[i].isFinal) {
          finalChunk += `${part} `;
        } else {
          interim += `${part} `;
        }
      }

      if (interim.trim()) {
        interimTextRef.current = interim.trim();
        setTranscript(interim.trim());
        if (silenceTimerRef.current) clearTimeout(silenceTimerRef.current);
        silenceTimerRef.current = setTimeout(() => {
          if (!handledThisTurn && interimTextRef.current && isActiveRef.current) {
            handledThisTurn = true;
            handleUserReply(interimTextRef.current);
          }
        }, 1400);
      }

      if (finalChunk.trim()) {
        handledThisTurn = true;
        handleUserReply(finalChunk.trim());
      }
    };

    recognition.onerror = (event) => {
      const err = event?.error || '';
      if (err === 'not-allowed' || err === 'service-not-allowed' || err === 'permission-denied') {
        stopVoiceSession();
        setMicBlocked(true);
      }
    };

    recognition.onend = () => {
      if (!handledThisTurn && isActiveRef.current && !isSpeakingRef.current && stepRef.current !== 'done') {
        if (interimTextRef.current) {
          handledThisTurn = true;
          handleUserReply(interimTextRef.current);
        } else {
          setIsListening(false);
        }
      } else {
        setIsListening(false);
      }
    };

    recognitionRef.current = recognition;
    try {
      recognition.start();
    } catch {
      setIsListening(false);
      return;
    }

    listenTimeoutRef.current = setTimeout(() => {
      listenTimeoutRef.current = null;
      if (handledThisTurn) return;
      if (interimTextRef.current) {
        handledThisTurn = true;
        handleUserReply(interimTextRef.current);
      } else {
        stopRecognitionOnly();
      }
    }, 10000);
  };

  // SPEAK - ಮಾತಾಡಿ click: show Judges Under Testing popup first (do NOT start listening directly)
  const handleSpeakTap = () => {
    if (isSpeaking || isListening) {
      stopVoiceSession();
      return;
    }
    setShowVoiceTestingModal(true);
  };

  const startVoiceBeta = () => {
    setShowVoiceTestingModal(false);
    setMicBlocked(false);
    setTranscript('');
    isActiveRef.current = true;
    langRef.current = 'kn';
    stepRef.current = 'lang_tap';
    setStep('lang_tap');

    speakImmediate(INITIAL_GREETING, 'kn-IN', { listenAfter: true });
  };

  // Language TAP inside Speak flow: NO voice detection, speak ONLY ONE question in SAME female voice
  const handleVoiceLanguageTap = (langCode) => {
    langRef.current = langCode;
    setSelectedLang(langCode);

    localStorage.setItem('appLanguage', langCode);
    localStorage.setItem('localconnect_lang', langCode);
    if (setLanguage) setLanguage(langCode);

    const updated = { ...profileRef.current, language: langCode };
    profileRef.current = updated;
    setProfile(updated);
    persistProfile(updated);

    isActiveRef.current = true;
    stepRef.current = 'need';
    setStep('need');

    speakImmediate(QUESTIONS.need[langCode], LANG_TO_LOCALE[langCode], { listenAfter: true });
  };

  const handleTypeTap = () => {
    stopVoiceSession();
    setView('type_lang');
  };

  const languageOptions = [
    {
      number: '1',
      code: 'kn',
      native: 'ಕನ್ನಡ',
      english: 'Kannada',
      bgClass: 'bg-yellow-400 hover:bg-yellow-300 active:bg-yellow-500 border-yellow-500 text-slate-950',
      arrowColor: 'text-slate-950'
    },
    {
      number: '2',
      code: 'te',
      native: 'తెలుగు',
      english: 'Telugu',
      bgClass: 'bg-blue-600 hover:bg-blue-500 active:bg-blue-700 border-blue-700 text-white',
      arrowColor: 'text-white'
    },
    {
      number: '3',
      code: 'ta',
      native: 'தமிழ்',
      english: 'Tamil',
      bgClass: 'bg-orange-500 hover:bg-orange-400 active:bg-orange-600 border-orange-600 text-white',
      arrowColor: 'text-white'
    },
    {
      number: '4',
      code: 'hi',
      native: 'हिन्दी',
      english: 'Hindi',
      bgClass: 'bg-purple-600 hover:bg-purple-500 active:bg-purple-700 border-purple-700 text-white',
      arrowColor: 'text-white'
    },
    {
      number: '5',
      code: 'en',
      native: 'English',
      english: 'English',
      bgClass: 'bg-green-600 hover:bg-green-500 active:bg-green-700 border-green-700 text-white',
      arrowColor: 'text-white'
    }
  ];

  const handleLanguageTap = (langCode) => {
    localStorage.setItem('appLanguage', langCode);
    localStorage.setItem('localconnect_lang', langCode);
    if (setLanguage) {
      setLanguage(langCode);
    }
    if (onSelectLanguage) {
      onSelectLanguage(langCode);
    }
  };

  const handleReset = () => {
    stopVoiceSession();
    isGreetingPlayedRef.current = false;
    stepRef.current = 'idle';
    setStep('idle');
    setSelectedLang('');
    langRef.current = '';
    setProfile(EMPTY_PROFILE);
    profileRef.current = EMPTY_PROFILE;
    setTranscript('');
    setAiMessage('');
  };

  return (
    <div className="flex-1 flex flex-col bg-slate-50 min-h-full select-none">
      {/* Header: LocalConnect (with [← Back] ONLY on Language page, NO Back on Page 1) */}
      <header className="bg-blue-600 px-4 py-3.5 sm:px-5 sm:py-4 shadow-md flex items-center gap-3 text-white border-b-2 border-blue-700">
        {view === 'type_lang' && (
          <button
            type="button"
            onClick={() => setView('choose')}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-blue-700 hover:bg-blue-800 text-white font-black text-sm shrink-0"
          >
            <ArrowLeft size={18} />
            <span>Back</span>
          </button>
        )}
        <div>
          <h1 className="text-xl sm:text-2xl font-black tracking-tight leading-tight">
            LocalConnect
          </h1>
          <p className="text-xs sm:text-sm text-blue-100 font-semibold tracking-wide mt-0.5">
            Work Near You • Earn Today
          </p>
        </div>
      </header>

      {view === 'choose' ? (
        /* PAGE 1: Welcome + Speak / Type Choice */
        <div className="flex-1 flex flex-col items-center justify-center px-5 py-6 max-w-md mx-auto w-full space-y-5">
          <div className="text-center space-y-1.5">
            <p className="text-xs font-bold text-blue-700">
              LocalConnect • Work Near You • Earn Today
            </p>
            <h2 className="text-2xl sm:text-3xl font-black text-slate-900 tracking-tight">
              Welcome to LocalConnect!
            </h2>
            <p className="text-xs sm:text-sm font-semibold text-slate-600">
              Choose one option to continue to create your profile
            </p>
          </div>

          <div className="w-full space-y-3.5">
            <button
              type="button"
              onClick={handleSpeakTap}
              className={`w-full py-5 px-6 rounded-3xl border-2 font-black text-lg sm:text-xl shadow-lg transition-all active:scale-[0.98] flex items-center justify-center gap-3 ${
                isListening || isSpeaking
                  ? 'bg-red-600 border-red-700 text-white'
                  : 'bg-blue-600 hover:bg-blue-700 border-blue-700 text-white'
              }`}
            >
              <span>🎤</span>
              <span>{isListening || isSpeaking ? 'STOP' : 'SPEAK - ಮಾತಾಡಿ'}</span>
            </button>
            <p className="text-[11px] font-medium text-slate-500 text-center">
              AI Voice Assistant is currently undergoing testing and improvements.
            </p>

            <button
              type="button"
              onClick={handleTypeTap}
              className="w-full py-5 px-6 rounded-3xl border-2 border-slate-300 bg-white hover:bg-slate-100 text-slate-900 font-black text-lg sm:text-xl shadow-md transition-all active:scale-[0.98] flex items-center justify-center gap-3"
            >
              <span>⌨️</span>
              <span>TYPE - ಟೈಪ್ ಮಾಡಿ</span>
            </button>
          </div>

          <p className="text-xs font-bold text-slate-500 text-center">
            No need to read - just speak
          </p>

          {/* Language TAP buttons shown after SPEAK click (no voice detection for language) */}
          {step === 'lang_tap' && (
            <div className="w-full bg-white border-2 border-blue-200 rounded-2xl p-3 space-y-2 shadow-sm">
              <p className="text-[11px] font-black text-slate-600 text-center uppercase tracking-wide">
                Tap your language
              </p>
              <div className="flex flex-wrap justify-center gap-2">
                {TAP_LANG_BUTTONS.map((btn) => (
                  <button
                    key={btn.code}
                    type="button"
                    onClick={() => handleVoiceLanguageTap(btn.code)}
                    className="px-3.5 py-2 rounded-xl bg-blue-50 hover:bg-blue-600 hover:text-white border border-blue-200 text-blue-900 font-black text-xs transition-all"
                  >
                    {btn.label}
                  </button>
                ))}
              </div>
            </div>
          )}

          {selectedLang && (
            <span className="px-3 py-1 rounded-full bg-blue-50 border border-blue-200 text-blue-800 text-[11px] font-black">
              Language: {LANG_DISPLAY_NAMES[selectedLang] || selectedLang} ✓
            </span>
          )}

          {/* Inline AI Question */}
          {aiMessage && (
            <div className="w-full bg-blue-50 border border-blue-200 rounded-2xl px-3.5 py-2.5 text-xs font-bold text-blue-950">
              {aiMessage}
            </div>
          )}

          {/* Inline Listening + Transcript */}
          {isListening && (
            <div className="w-full bg-white border border-slate-200 rounded-2xl p-3.5 space-y-1.5 shadow-sm">
              <div className="text-xs font-black text-emerald-700 flex items-center gap-1.5">
                <span className="text-emerald-600">●</span>
                <span>Listening...</span>
              </div>
              {transcript && (
                <p className="text-xs font-semibold text-slate-800">
                  “{transcript}”
                </p>
              )}
            </div>
          )}

          {!isListening && transcript && (
            <div className="w-full bg-white border border-slate-200 rounded-2xl p-3 text-xs font-semibold text-slate-800 shadow-sm">
              “{transcript}”
            </div>
          )}

          {/* Inline Collected Profile Progress */}
          {(profile.need || profile.name || profile.area || profile.phone) && step !== 'done' && (
            <div className="w-full bg-emerald-50 border border-emerald-200 rounded-2xl p-3 flex flex-wrap gap-1.5">
              {profile.need && (
                <span className="px-2 py-1 rounded-lg bg-white border border-emerald-200 text-[11px] font-bold text-slate-800">
                  Need: <strong className="text-emerald-700">{profile.need}</strong>
                </span>
              )}
              {profile.name && (
                <span className="px-2 py-1 rounded-lg bg-white border border-emerald-200 text-[11px] font-bold text-slate-800">
                  Name: <strong className="text-emerald-700">{profile.name}</strong>
                </span>
              )}
              {profile.area && (
                <span className="px-2 py-1 rounded-lg bg-white border border-emerald-200 text-[11px] font-bold text-slate-800">
                  Area: <strong className="text-emerald-700">{profile.area}</strong>
                </span>
              )}
              {profile.phone && (
                <span className="px-2 py-1 rounded-lg bg-white border border-emerald-200 text-[11px] font-bold text-slate-800">
                  Phone: <strong className="text-emerald-700">{profile.phone}</strong>
                </span>
              )}
            </div>
          )}

          {step === 'done' && (
            <div className="w-full bg-emerald-600 text-white rounded-2xl p-3.5 space-y-2 shadow-sm">
              <div className="flex items-center justify-between">
                <span className="inline-flex items-center gap-1.5 font-black text-xs">
                  <CheckCircle2 size={16} /> Profile Ready!
                </span>
                <button
                  type="button"
                  onClick={handleReset}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-700 text-[11px] font-bold"
                >
                  <RotateCcw size={12} /> New
                </button>
              </div>
              <p className="text-xs font-semibold text-emerald-50">
                {profile.name} • {profile.need} • {profile.area} • {profile.phone}
              </p>
            </div>
          )}

          {/* Inline Mic Blocked One-Liner */}
          {micBlocked && (
            <p className="text-xs font-bold text-red-600 text-center">
              Mic blocked - Tap Type to type instead
            </p>
          )}
        </div>
      ) : (
        /* TYPE FLOW: 5 Language Buttons */
        <div className="flex-1 flex flex-col">
          <div className="text-center pt-4 pb-2 px-4 space-y-1">
            <h2 className="text-base sm:text-lg font-black text-slate-900 tracking-tight leading-snug">
              ಭಾಷೆ ಆರಿಸಿ • భాష ఎంచుకోండి
            </h2>
            <h2 className="text-base sm:text-lg font-black text-slate-900 tracking-tight leading-snug">
              மொழி தேர்வு • भाषा चुनें
            </h2>
            <p className="text-sm sm:text-base font-extrabold text-slate-600 tracking-wide pt-0.5">
              Select language
            </p>
          </div>

          <div className="flex-1 px-4 py-3 sm:px-5 space-y-3 flex flex-col justify-center max-w-lg mx-auto w-full">
            {languageOptions.map((item) => {
              const isSelected = currentLang === item.code;
              return (
                <button
                  key={item.code}
                  onClick={() => handleLanguageTap(item.code)}
                  className={`relative w-full py-3.5 px-4 sm:py-4 sm:px-5 rounded-2xl sm:rounded-3xl border-2 flex items-center justify-between shadow-md hover:shadow-lg transition-all duration-150 active:scale-[0.98] ${
                    item.bgClass
                  } ${
                    isSelected
                      ? 'ring-4 ring-slate-900 ring-offset-2 scale-[1.02] shadow-xl'
                      : 'opacity-95 hover:opacity-100'
                  }`}
                >
                  {isSelected && (
                    <div className="absolute -top-2.5 -right-2 bg-slate-950 text-white rounded-full p-1 shadow-lg border-2 border-white flex items-center justify-center z-10">
                      <Check size={16} strokeWidth={3.5} />
                    </div>
                  )}

                  <div className="w-11 h-11 sm:w-12 sm:h-12 rounded-full bg-black text-white flex items-center justify-center font-black text-xl sm:text-2xl shrink-0 shadow-sm">
                    {item.number}
                  </div>

                  <div className="flex-1 text-center px-2">
                    <span className="text-xl sm:text-2xl font-black block leading-tight tracking-tight">
                      {item.native}
                    </span>
                    {item.native !== item.english && (
                      <span className="text-xs sm:text-sm font-extrabold block opacity-90 tracking-wide mt-0.5">
                        {item.english}
                      </span>
                    )}
                  </div>

                  <div className={`shrink-0 ${item.arrowColor} pr-1`}>
                    <ChevronRight size={30} strokeWidth={3.5} />
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      )}

      <div className="pb-3 text-center text-[11px] font-bold text-slate-400">
        LocalConnect • Bengaluru, Karnataka
      </div>

      <VoiceTestingModal
        isOpen={showVoiceTestingModal}
        onManualTyping={() => {
          setShowVoiceTestingModal(false);
          handleTypeTap();
        }}
        onTryVoiceBeta={startVoiceBeta}
        onClose={() => setShowVoiceTestingModal(false)}
      />
    </div>
  );
}
