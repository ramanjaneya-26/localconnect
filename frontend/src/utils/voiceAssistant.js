// Female-only Multilingual Voice Assistant (Kannada, Telugu, Hindi, English)

export const ASK_LANGUAGE_KN =
  'ನಮಸ್ಕಾರ, ಲೋಕಲ್ ಕನೆಕ್ಟ್ ಗೆ ಸ್ವಾಗತ. ನೀವು ಯಾವ ಭಾಷೆ ಮಾತಾಡ್ತೀರಾ? ಕನ್ನಡ, ತೆಲುಗು, ಹಿಂದಿ, ಇಂಗ್ಲಿಷ್?';

export const LANG_CHOICE_REPLIES = {
  kn: 'ಸರಿ, ಕನ್ನಡದಲ್ಲಿ ಮಾತಾಡೋಣ. ನಿಮ್ಮ ಹೆಸರು ಏನು? ನಿಮಗೆ ಕೆಲಸ ಬೇಕಾ, ಅಥವಾ ಕೆಲಸ ಮಾಡಿಸಲು ಜನ ಬೇಕಾ?',
  te: 'నమస్కారం, లోకల్ కనెక్ట్ కి స్వాగతం. మీ పేరు ఏంటి? మీకు పని కావాలా, లేదా పని చేయించడానికి మనిషి కావాలా?',
  hi: 'नमस्कार, लोकल कनेक्ट में स्वागत है। आपका नाम क्या है? क्या आपको काम चाहिए, या काम करवाने के लिए लोग चाहिए?',
  en: 'Namaskar, Welcome to Local Connect. What is your name? Do you want work, or do you need workers?'
};

const WELCOME_BY_LANG = {
  kn: ASK_LANGUAGE_KN,
  te: LANG_CHOICE_REPLIES.te,
  hi: LANG_CHOICE_REPLIES.hi,
  en: LANG_CHOICE_REPLIES.en
};

const BCP47_BY_LANG = {
  kn: 'kn-IN',
  te: 'te-IN',
  hi: 'hi-IN',
  en: 'en-IN'
};

const FEMALE_NAME_HINTS = [
  'female', 'google', 'sapna', 'sonal', 'sree', 'sravani',
  'swara', 'neerja', 'lekha', 'heera', 'kalpana', 'zira', 'samantha', 'veena'
];

const MALE_NAME_HINTS = [
  'male', 'rishi', 'prabhat', 'ravi', 'hemant', 'mohan', 'gagan', 'daniel', 'alex'
];

let warnedMissingFemaleForLang = new Set();
let activeSpeechToken = 0;
let pauseTimerId = null;

export function stopSpeaking() {
  activeSpeechToken += 1;
  if (pauseTimerId) {
    clearTimeout(pauseTimerId);
    pauseTimerId = null;
  }
  if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
    window.speechSynthesis.cancel();
  }
}

export function selectFemaleVoice(langCode = 'kn') {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
    return { voice: null, missingFemaleWarning: false };
  }
  const voices = window.speechSynthesis.getVoices() || [];
  const short = langCode === 'te' ? 'te' : langCode === 'hi' ? 'hi' : langCode === 'en' ? 'en' : 'kn';
  const targetBcp = BCP47_BY_LANG[short] || 'kn-IN';

  const langVoices = voices.filter((v) => {
    const vl = String(v.lang || '').toLowerCase();
    return vl === targetBcp.toLowerCase() || vl.startsWith(`${short}-`) || vl === short;
  });

  if (langVoices.length === 0) {
    return { voice: null, missingFemaleWarning: short === 'kn' || short === 'te' };
  }

  const isMaleName = (name) => {
    const n = String(name || '').toLowerCase();
    if (n.includes('female')) return false;
    return MALE_NAME_HINTS.some((m) => n.includes(m));
  };

  const femaleMatches = langVoices.filter((v) => {
    const n = String(v.name || '').toLowerCase();
    if (isMaleName(n)) return false;
    return FEMALE_NAME_HINTS.some((f) => n.includes(f));
  });

  if (short === 'kn') {
    const googleKn = femaleMatches.find((v) => /google/i.test(v.name));
    const msKn = femaleMatches.find((v) => /sapna|sonal|microsoft/i.test(v.name));
    if (googleKn || msKn || femaleMatches[0]) {
      return { voice: googleKn || msKn || femaleMatches[0], missingFemaleWarning: false };
    }
  } else if (short === 'te') {
    const googleTe = femaleMatches.find((v) => /google/i.test(v.name));
    const msTe = femaleMatches.find((v) => /sree|sravani|microsoft/i.test(v.name));
    if (googleTe || msTe || femaleMatches[0]) {
      return { voice: googleTe || msTe || femaleMatches[0], missingFemaleWarning: false };
    }
  } else if (femaleMatches[0]) {
    return { voice: femaleMatches[0], missingFemaleWarning: false };
  }

  const nonMale = langVoices.find((v) => !isMaleName(v.name));
  return {
    voice: nonMale || langVoices[0],
    missingFemaleWarning: short === 'kn' || short === 'te'
  };
}

export function speakFemale(text, langCode = 'kn', { onStart, onEnd, onToast } = {}) {
  if (typeof window === 'undefined' || !('speechSynthesis' in window) || !text) {
    if (onEnd) onEnd();
    return;
  }
  const short = langCode === 'te' ? 'te' : langCode === 'hi' ? 'hi' : langCode === 'en' ? 'en' : 'kn';
  activeSpeechToken += 1;
  const myToken = activeSpeechToken;
  if (pauseTimerId) {
    clearTimeout(pauseTimerId);
    pauseTimerId = null;
  }
  window.speechSynthesis.cancel();

  const { voice, missingFemaleWarning } = selectFemaleVoice(short);
  if (missingFemaleWarning && !warnedMissingFemaleForLang.has(short)) {
    warnedMissingFemaleForLang.add(short);
    if (onToast) {
      const langLabel = short === 'te' ? 'Telugu' : 'Kannada';
      onToast(`${langLabel} female voice not found — please install Google TTS ${langLabel} voice`);
    }
  }

  const sentences = String(text)
    .split(/(?<=[.?!।])\s+/)
    .map((s) => s.trim())
    .filter(Boolean);
  const chunks = sentences.length > 0 ? sentences : [String(text).trim()];

  if (onStart) onStart();

  const speakChunk = (idx) => {
    if (myToken !== activeSpeechToken) return;
    if (idx >= chunks.length) {
      if (onEnd) onEnd();
      return;
    }

    const utterance = new SpeechSynthesisUtterance(chunks[idx]);
    utterance.lang = BCP47_BY_LANG[short] || 'kn-IN';
    utterance.rate = 0.85;
    utterance.pitch = 1.0;
    utterance.volume = 1.0;

    // Only assign voice if it matches the target language (never use English voice for kn/te)
    if (voice && String(voice.lang || '').toLowerCase().startsWith(short)) {
      utterance.voice = voice;
    }

    const handleNext = () => {
      if (myToken !== activeSpeechToken) return;
      if (idx + 1 < chunks.length) {
        pauseTimerId = setTimeout(() => {
          pauseTimerId = null;
          speakChunk(idx + 1);
        }, 500);
      } else {
        if (onEnd) onEnd();
      }
    };

    utterance.onend = handleNext;
    utterance.onerror = handleNext;
    window.speechSynthesis.speak(utterance);
  };

  speakChunk(0);
}

export function detectExplicitLanguageChoice(text) {
  const raw = String(text || '').trim();
  const lower = raw.toLowerCase();
  if (!lower) return null;
  if (/\b(telugu|telegu)\b/i.test(lower) || /తెలుగు/.test(raw)) return 'te';
  if (/\b(kannada|kanada)\b/i.test(lower) || /ಕನ್ನಡ/.test(raw)) return 'kn';
  if (/\b(hindi)\b/i.test(lower) || /हिन्दी|हिंदी/.test(raw)) return 'hi';
  if (/\b(english)\b/i.test(lower)) return 'en';
  return null;
}

export function speakWelcome(langCode = 'kn', callbacks = {}) {
  const short = langCode === 'te' ? 'te' : langCode === 'hi' ? 'hi' : langCode === 'en' ? 'en' : 'kn';
  const msg = WELCOME_BY_LANG[short] || WELCOME_BY_LANG.kn;
  speakFemale(msg, short, callbacks);
  return msg;
}

export function detectSpokenLanguage(text, fallback = 'kn') {
  const raw = String(text || '');
  const lower = raw.toLowerCase();
  if (!lower.trim()) return fallback || 'kn';

  if (/[\u0C80-\u0CFF]/.test(raw)) return 'kn';
  if (/[\u0C00-\u0C7F]/.test(raw)) return 'te';
  if (/[\u0900-\u097F]/.test(raw)) return 'hi';

  const knHints = ['nan', 'nanna', 'hesru', 'hesaru', 'nange', 'nimmage', 'kelsa', 'kelasa', 'beku', 'beka', 'madisalu', 'madavru', 'jana', 'janarannu', 'sari', 'athava'];
  const teHints = ['na', 'naa', 'peru', 'naku', 'meeku', 'pani', 'kavali', 'kavala', 'cheyinchadaniki', 'manishi', 'manushulanu', 'sare', 'leda'];
  const hiHints = ['mera', 'naam', 'mujhe', 'aapko', 'kaam', 'chahiye', 'karwana', 'log', 'theek'];

  const words = lower.split(/[^a-z0-9]+/).filter(Boolean);
  let knScore = 0;
  let teScore = 0;
  let hiScore = 0;
  for (const w of words) {
    if (knHints.includes(w)) knScore += 1;
    if (teHints.includes(w)) teScore += 1;
    if (hiHints.includes(w)) hiScore += 1;
  }

  if (teScore > knScore && teScore > hiScore && teScore > 0) return 'te';
  if (knScore > 0 && knScore >= teScore && knScore >= hiScore) return 'kn';
  if (hiScore > 0) return 'hi';
  if (/\b(want|need|job|work|hire|workers|my name)\b/i.test(lower)) return 'en';

  return fallback || 'kn';
}

export function extractVoiceName(text) {
  const raw = String(text || '').trim();
  if (!raw) return '';
  const m = raw.match(
    /(?:nan\s*hesru|nanna\s*hesaru|naa?\s*peru|mera\s*naam|my\s*name\s*is)\s+([a-zA-Z\u0C80-\u0CFF\u0C00-\u0C7F\u0900-\u097F]+)/i
  );
  if (m && m[1]) {
    const word = m[1].trim();
    return word.charAt(0).toUpperCase() + word.slice(1);
  }
  return '';
}

export function detectRoleIntent(text) {
  const lower = String(text || '').toLowerCase();
  const isHiring =
    /(madavru\s*beku|madisalu|jana\s*beku|janarannu|cheyinchadaniki|manishi\s*kavali|manushulanu|hire|workers?\s*needed|karwane|log\s*chahiye)/i.test(
      lower
    ) || /ಮಾಡವ್ರು\s*ಬೇಕು|ಮಾಡಿಸಲು|ಜನ\s*ಬೇಕು|చేయించడానికి|మనిషి\s*కావాలి/.test(text);

  if (isHiring) return 'EMPLOYER';

  const wantsJob =
    /(kelsa\s*beku|coolie|contract|pani\s*kavali|kaam\s*chahiye|want\s*work|want\s*job|need\s*work|need\s*job|find\s*work)/i.test(
      lower
    ) || /ಕೆಲಸ\s*ಬೇಕು|పని\s*కావాలి/.test(text);

  if (wantsJob) return 'WORKER';
  return 'UNCLEAR';
}

export const VOICE_PROMPTS = {
  kn: {
    listening: 'ಕೇಳುತ್ತಿದ್ದೇನೆ... 🎙️',
    askRole: 'ನಿಮಗೆ ಕೆಲಸ ಬೇಕಾ, ಅಥವಾ ಕೆಲಸ ಮಾಡಿಸಲು ಜನ ಬೇಕಾ?',
    confirmWorker: 'ಸರಿ, ನಿಮಗೆ ಕೆಲಸ ತೋರಿಸುತ್ತೇನೆ.',
    confirmEmployer: 'ಸರಿ, ಕೆಲಸ ಪೋಸ್ಟ್ ಮಾಡಿ, ಜನರನ್ನು ಹುಡುಕುತ್ತೇನೆ.',
    unclear: 'ದಯವಿಟ್ಟು ಮತ್ತೆ ಹೇಳಿ, ನಿಮಗೆ ಕೆಲಸ ಬೇಕಾ, ಅಥವಾ ಜನ ಬೇಕಾ?'
  },
  te: {
    listening: 'వింటున్నాను... 🎙️',
    askRole: 'మీకు పని కావాలా, లేదా పని చేయించడానికి మనిషి కావాలా?',
    confirmWorker: 'సరే, మీకు పని చూపిస్తున్నాను.',
    confirmEmployer: 'సరే, పని పోస్ట్ చేయండి, మనుషులను వెతుకుతున్నాను.',
    unclear: 'దయచేసి మళ్ళీ చెప్పండి, మీకు పని కావాలా, లేదా మనిషి కావాలా?'
  },
  hi: {
    listening: 'सुन रही हूँ... 🎙️',
    askRole: 'क्या आपको काम चाहिए, या काम करवाने के लिए लोग चाहिए?',
    confirmWorker: 'ठीक है, मैं आपको काम दिखाती हूँ।',
    confirmEmployer: 'ठीक है, काम पोस्ट कीजिए, मैं लोग ढूँढती हूँ।',
    unclear: 'कृपया फिर से बताएं, आपको काम चाहिए या लोग चाहिए?'
  },
  en: {
    listening: 'Listening... 🎙️',
    askRole: 'Do you want work, or do you need workers?',
    confirmWorker: 'Okay, showing you available jobs.',
    confirmEmployer: 'Okay, please post your job and I will find workers.',
    unclear: 'Please say again, do you want work or do you need workers?'
  }
};
