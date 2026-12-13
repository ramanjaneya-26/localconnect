import React, { useState, useEffect, useRef } from 'react';
import { ChevronRight, Check, CheckCircle2, RotateCcw, ArrowLeft } from 'lucide-react';
import { useLanguage } from '../context/LanguageContext';
import { extractFieldsFromSpeech } from '../utils/voiceNlu';

const KANNADA_GREETING = 'ನಮಸ್ಕಾರ, ಲೋಕಲ್‌ಕನೆಕ್ಟ್‌ಗೆ ಸುಸ್ವಾಗತ, ನಿಮಗೆ ಹೇಗೆ ಸಹಾಯ ಮಾಡಬಹುದು?';

const LANG_TO_LOCALE = {
  kn: 'kn-IN',
  te: 'te-IN',
  ta: 'ta-IN',
  hi: 'hi-IN',
  en: 'en-IN'
};

const SKILL_WORDS = new Set([
  'painting', 'paint', 'pentin', 'plumbing', 'plumber', 'electrician', 'electric',
  'wiring', 'mason', 'construction', 'carpenter', 'wood', 'cleaning', 'cleaner',
  'driver', 'cooking', 'cook', 'welding', 'welder', 'gardening', 'painter',
  'babysitting', 'tiffin', 'housework', 'intipani', 'domestic'
]);

const NAME_STOP_WORDS = new Set([
  'nange', 'nanage', 'beku', 'bekagide', 'kelasa', 'kooli', 'contract', 'daily', 'gig',
  'service', 'work', 'enu', 'hage', 'illa', 'madatini', 'madabahudu',
  'kavala', 'pani', 'inti', 'intipani', 'tiffin', 'independent', 'indepankavala',
  'happy', 'money', 'kamala', 'swatantra', 'agalla', 'oota', 'aduge', 'adige',
  'thota', 'maklu', 'ajji', 'doddavaru', 'kattada', 'swachha', 'safai', 'nale', 'pipe'
]);

const WORK_DICTIONARY = [
  { pattern: /\b(inti\s*pani|intipani|mane\s*kelasa|mane\s*pani|house\s*work|housework|domestic)\b/i, label: 'House Work / Inti Pani' },
  { pattern: /\b(tiffin(?:\s*kavala)?|aduge|cooking|adige|oota)\b/i, label: 'Cooking / Tiffin' },
  { pattern: /\b(painting|pentin|paint|painter|banna|rang)\b/i, label: 'Painting' },
  { pattern: /\b(plumbing|plumber|nale|pipe)\b/i, label: 'Plumbing' },
  { pattern: /\b(electrician|electric|current|wiring)\b/i, label: 'Electrician' },
  { pattern: /\b(mason|construction|kattada)\b/i, label: 'Mason' },
  { pattern: /\b(carpenter|wood|mara\s*kelasa)\b/i, label: 'Carpenter' },
  { pattern: /\b(cleaning|cleaner|swachha|safai)\b/i, label: 'Cleaning' },
  { pattern: /\b(driver|driving|car)\b/i, label: 'Driver' },
  { pattern: /\b(gardening|thota)\b/i, label: 'Gardening' },
  { pattern: /\b(babysitting|maklu)\b/i, label: 'Babysitting' },
  { pattern: /\b(elder\s*care|ajji|doddavaru)\b/i, label: 'Elder Care' }
];

function matchWorkFromDictionary(text) {
  const lower = String(text || '').toLowerCase();
  for (const item of WORK_DICTIONARY) {
    if (item.pattern.test(lower)) return item.label;
  }
  return '';
}

function isBlockedNameToken(candidate) {
  const rawLower = String(candidate || '').trim().toLowerCase();
  if (!rawLower || rawLower === 'intipani kavala') return true;
  const words = rawLower.split(/\s+/).filter(Boolean);
  if (words.length === 0 || words.length > 2) return true;
  if (words.some((w) => /\d/.test(w) || SKILL_WORDS.has(w) || NAME_STOP_WORDS.has(w))) return true;
  return false;
}

const GIG_ORDER = ['name', 'work', 'workMode', 'phone', 'area', 'experience', 'wage', 'availability', 'gender'];
const CONTRACT_ORDER = ['name', 'work', 'workMode', 'phone', 'area', 'experience', 'workDetails', 'wage', 'availability', 'gender', 'photoWanted'];
const ALL_FIELDS = ['name', 'work', 'skill', 'workMode', 'workType', 'phone', 'area', 'experience', 'workDetails', 'wage', 'availability', 'gender', 'photoWanted'];

const FIELD_LABELS = {
  name: 'Name',
  work: 'Work',
  skill: 'Skill',
  workMode: 'Work Mode',
  workType: 'Work Type',
  phone: 'Phone',
  area: 'Area',
  experience: 'Experience',
  workDetails: 'Work Details',
  wage: 'Wage / Budget',
  availability: 'Availability / Start',
  gender: 'Gender',
  photoWanted: 'Photo'
};

function getActiveOrder(p) {
  const workKey = p.skill ? 'skill' : 'work';
  if (p.workMode === 'CONTRACT / Service') {
    return ['name', workKey, 'workMode', 'phone', 'area', 'experience', 'workDetails', 'wage', 'availability', 'gender', 'photoWanted'];
  }
  if (p.workMode === 'GIG / Kooli') {
    return ['name', workKey, 'workMode', 'phone', 'area', 'experience', 'wage', 'availability', 'gender'];
  }
  return ['name', workKey, 'workMode'];
}

function getQuestion(field, lang = 'kn', p = {}) {
  const workName = p.work || 'ಕೆಲಸ';
  const isContract = p.workMode === 'CONTRACT / Service';

  if (lang === 'en') {
    const enMap = {
      name: { speak: 'What is your name?', display: 'What is your name?' },
      work: { speak: 'What work do you need?', display: 'What work do you need?' },
      workMode: {
        speak: `How do you want ${p.work || 'this'} work? Daily Kooli or Contract?`,
        display: `How do you want ${p.work || 'this'} work? Daily Kooli or Contract?`
      },
      phone: { speak: 'What is your phone number?', display: 'What is your phone number?' },
      area: {
        speak: isContract ? 'Which area or house is the work in?' : 'Which area are you from?',
        display: isContract ? 'Which area or house is the work in?' : 'Which area are you from?'
      },
      experience: { speak: 'How many years experience?', display: 'How many years experience?' },
      workDetails: {
        speak: 'What work is needed? Full house painting? One room?',
        display: 'What work is needed? Full house painting? One room?'
      },
      wage: {
        speak: isContract ? 'How much for the full work? Give an estimate.' : 'How much daily wage do you want?',
        display: isContract ? 'How much for the full work? Give an estimate.' : 'How much daily wage do you want?'
      },
      availability: {
        speak: isContract ? 'When should the work start?' : 'When can you work? Tomorrow? Now?',
        display: isContract ? 'When should the work start?' : 'When can you work? Tomorrow? Now?'
      },
      gender: { speak: 'Are you male or female?', display: 'Are you male or female?' },
      photoWanted: { speak: 'Do you want to add a photo?', display: 'Do you want to add a photo?' },
      summary: {
        speak: 'Now I will repeat everything once, if any mistake tell me.',
        display: 'Now I will repeat everything once, if any mistake tell me.'
      },
      confirm: {
        speak: 'Is everything correct? Say Yes to post, or say correction.',
        display: 'Is everything correct? Say Yes to post, or say correction.'
      }
    };
    return enMap[field] || { speak: '', display: '' };
  }

  // Default: Kannada native script for EVERY question, summary, and confirmation
  const knMap = {
    name: { speak: 'ನಿಮ್ಮ ಹೆಸರು ಏನು?', display: 'ನಿಮ್ಮ ಹೆಸರು ಏನು? (Nimma hesaru enu?)' },
    work: { speak: 'ನಿಮಗೆ ಯಾವ ಕೆಲಸ ಬೇಕು?', display: 'ನಿಮಗೆ ಯಾವ ಕೆಲಸ ಬೇಕು? (Nimage yava kelasa beku?)' },
    workMode: {
      speak: `${workName} ಕೆಲಸ ಕೂಲಿ ಬೇಕಾ, ಇಲ್ಲಾ ಕಾಂಟ್ರಾಕ್ಟ್ ಬೇಕಾ?`,
      display: `${workName} ಕೆಲಸ ಕೂಲಿ ಬೇಕಾ, ಇಲ್ಲಾ ಕಾಂಟ್ರಾಕ್ಟ್ ಬೇಕಾ?`
    },
    phone: { speak: 'ನಿಮ್ಮ ಫೋನ್ ನಂಬರ್ ಏನು?', display: 'ನಿಮ್ಮ ಫೋನ್ ನಂಬರ್ ಏನು?' },
    area: isContract
      ? { speak: 'ಕೆಲಸ ಯಾವ ಏರಿಯಾ ಅಥವಾ ಮನೆಯಲ್ಲಿ?', display: 'ಕೆಲಸ ಯಾವ ಏರಿಯಾ ಅಥವಾ ಮನೆಯಲ್ಲಿ?' }
      : { speak: 'ನೀವು ಯಾವ ಏರಿಯಾದಿಂದ?', display: 'ನೀವು ಯಾವ ಏರಿಯಾದಿಂದ?' },
    experience: { speak: 'ಎಷ್ಟು ವರ್ಷ ಅನುಭವ ಇದೆ?', display: 'ಎಷ್ಟು ವರ್ಷ ಅನುಭವ ಇದೆ?' },
    workDetails: {
      speak: 'ಏನು ಕೆಲಸ ಮಾಡಬೇಕು? ಫುಲ್ ಮನೆ ಪೇಂಟಿಂಗ್? ಒಂದು ರೂಮ್?',
      display: 'ಏನು ಕೆಲಸ ಮಾಡಬೇಕು? ಫುಲ್ ಮನೆ ಪೇಂಟಿಂಗ್? ಒಂದು ರೂಮ್?'
    },
    wage: isContract
      ? { speak: 'ಫುಲ್ ಕೆಲಸಕ್ಕೆ ಎಷ್ಟು ಬೇಕು? ಅಂದಾಜು ಹೇಳಿ?', display: 'ಫುಲ್ ಕೆಲಸಕ್ಕೆ ಎಷ್ಟು ಬೇಕು? ಅಂದಾಜು ಹೇಳಿ?' }
      : { speak: 'ಒಂದು ದಿನಕ್ಕೆ ಎಷ್ಟು ಕೂಲಿ ಬೇಕು?', display: 'ಒಂದು ದಿನಕ್ಕೆ ಎಷ್ಟು ಕೂಲಿ ಬೇಕು?' },
    availability: isContract
      ? { speak: 'ಯಾವಾಗ ಶುರು ಮಾಡಬೇಕು?', display: 'ಯಾವಾಗ ಶುರು ಮಾಡಬೇಕು?' }
      : { speak: 'ಯಾವಾಗ ಕೆಲಸ ಮಾಡಬಹುದು? ನಾಳೆ? ಈಗ?', display: 'ಯಾವಾಗ ಕೆಲಸ ಮಾಡಬಹುದು? ನಾಳೆ? ಈಗ?' },
    gender: { speak: 'ನೀವು ಗಂಡಾ ಅಥವಾ ಹೆಣ್ಣಾ?', display: 'ನೀವು ಗಂಡಾ ಅಥವಾ ಹೆಣ್ಣಾ?' },
    photoWanted: { speak: 'ಫೋಟೋ ಬೇಕಾ? ಕ್ಯಾಮೆರಾ ಓಪನ್ ಮಾಡಲಾ?', display: 'ಫೋಟೋ ಬೇಕಾ? ಕ್ಯಾಮೆರಾ ಓಪನ್ ಮಾಡಲಾ?' },
    summary: {
      speak: 'ಈಗ ನಾನು ಎಲ್ಲವನ್ನೂ ಒಮ್ಮೆ ಹೇಳುತ್ತೇನೆ, ತಪ್ಪಿದ್ದರೆ ಹೇಳಿ.',
      display: 'ಈಗ ನಾನು ಎಲ್ಲವನ್ನೂ ಒಮ್ಮೆ ಹೇಳುತ್ತೇನೆ, ತಪ್ಪಿದ್ದರೆ ಹೇಳಿ.'
    },
    confirm: {
      speak: 'ಎಲ್ಲವೂ ಸರಿಯಾಗಿದೆಯೇ? ಪೋಸ್ಟ್ ಮಾಡಬಹುದೇ?',
      display: 'ಎಲ್ಲವೂ ಸರಿಯಾಗಿದೆಯೇ? ಪೋಸ್ಟ್ ಮಾಡಬಹುದೇ?'
    }
  };

  return knMap[field] || { speak: '', display: '' };
}

const EMPTY_PROFILE = {
  name: '',
  work: '',
  skill: '',
  workMode: '',
  workType: '',
  phone: '',
  area: '',
  experience: '',
  workDetails: '',
  wage: '',
  availability: '',
  gender: '',
  photoWanted: ''
};

function pickVoiceForLocale(speechLocale) {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) return null;
  const voices = window.speechSynthesis.getVoices() || [];
  if (!voices.length) return null;

  const target = speechLocale.toLowerCase();
  const prefix = target.split('-')[0];
  const isRobot = (v) => {
    const n = String(v?.name || '').toLowerCase();
    return n.includes('microsoft') && (n.includes('david') || n.includes('zira') || n.includes('mark'));
  };

  return (
    voices.find((v) => String(v.lang).toLowerCase() === target && String(v.name).toLowerCase().includes('google')) ||
    voices.find((v) => String(v.lang).toLowerCase() === target && v.localService === false && !isRobot(v)) ||
    voices.find((v) => String(v.lang).toLowerCase() === target && !isRobot(v)) ||
    voices.find((v) => String(v.lang).toLowerCase().startsWith(prefix) && !isRobot(v)) ||
    null
  );
}

function waitForVoicesLoaded() {
  return new Promise((resolve) => {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
      resolve([]);
      return;
    }
    const existing = window.speechSynthesis.getVoices() || [];
    if (existing.length > 0) {
      resolve(existing);
      return;
    }
    let done = false;
    const finish = () => {
      if (done) return;
      done = true;
      window.speechSynthesis.removeEventListener?.('voiceschanged', finish);
      resolve(window.speechSynthesis.getVoices() || []);
    };
    window.speechSynthesis.addEventListener?.('voiceschanged', finish);
    setTimeout(finish, 1200);
  });
}

function formatSummarySpeech(p) {
  const order = getActiveOrder(p);
  return order
    .filter((f) => p[f])
    .map((f) => `${FIELD_LABELS[f]} is ${p[f]}`)
    .join(', ') + '.';
}

function normalizeFieldValue(field, rawValue) {
  const val = String(rawValue || '').trim();
  if (!val) return '';
  if (field === 'name') {
    return val
      .split(/\s+/)
      .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
      .join(' ');
  }
  if (field === 'wage') {
    const digits = val.replace(/[^\d]/g, '');
    return digits ? `₹${digits}` : val;
  }
  if (field === 'phone') {
    const digits = val.replace(/\D/g, '');
    const m = digits.match(/([6-9]\d{9})$/);
    return m ? m[1] : val;
  }
  return val;
}

export function LanguageSelectScreen({ onSelectLanguage, onPost }) {
  const { currentLang, setLanguage } = useLanguage();

  const [view, setView] = useState('choose'); // 'choose' | 'type_lang'
  const [stage, setStage] = useState('idle'); // 'idle' | 'collecting' | 'confirm' | 'posted'
  const [profile, setProfile] = useState(EMPTY_PROFILE);
  const [isListening, setIsListening] = useState(false);
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [aiMessage, setAiMessage] = useState('');
  const [transcript, setTranscript] = useState('');
  const [micBlocked, setMicBlocked] = useState(false);
  const [pendingNameCandidate, setPendingNameCandidate] = useState('');
  const [expectedField, setExpectedField] = useState(null);

  const recognitionRef = useRef(null);
  const keepListeningRef = useRef(false);
  const hasGreetedRef = useRef(false);
  const isSpeakingRef = useRef(false);
  const stageRef = useRef(stage);
  const profileRef = useRef(profile);
  const currentLangRef = useRef(currentLang);
  const convLangRef = useRef('kn'); // Lock conversation language to Kannada by default
  const pendingNameRef = useRef('');
  const expectedFieldRef = useRef(null);
  const viewRef = useRef(view);

  useEffect(() => {
    stageRef.current = stage;
  }, [stage]);

  useEffect(() => {
    profileRef.current = profile;
  }, [profile]);

  useEffect(() => {
    currentLangRef.current = currentLang;
  }, [currentLang]);

  useEffect(() => {
    viewRef.current = view;
  }, [view]);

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
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.getVoices();
    }
    return () => {
      keepListeningRef.current = false;
      if (recognitionRef.current) {
        try {
          recognitionRef.current.onend = null;
          recognitionRef.current.stop();
        } catch {
          // ignore
        }
      }
      if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
        window.speechSynthesis.cancel();
      }
    };
  }, []);

  const persistProfile = (nextProfile) => {
    try {
      localStorage.setItem(
        'localconnect_voice_filled',
        JSON.stringify({
          role: 'WORKER',
          data: {
            name: nextProfile.name,
            skill: nextProfile.work,
            phone: nextProfile.phone,
            experience: nextProfile.experience,
            address: nextProfile.address,
            wage: nextProfile.wage
          }
        })
      );
      if (nextProfile.name) localStorage.setItem('reg_name', nextProfile.name);
      if (nextProfile.phone) localStorage.setItem('reg_mobile', nextProfile.phone);
      if (nextProfile.work) localStorage.setItem('preferred_skill', nextProfile.work);
    } catch {
      // ignore
    }
  };

  const pauseRecognitionForSpeech = () => {
    setIsListening(false);
    if (recognitionRef.current) {
      try {
        recognitionRef.current.onend = null;
        recognitionRef.current.stop();
      } catch {
        // ignore
      }
      recognitionRef.current = null;
    }
  };

  const stopVoice = () => {
    keepListeningRef.current = false;
    isSpeakingRef.current = false;
    setIsListening(false);
    setIsSpeaking(false);
    pauseRecognitionForSpeech();
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel();
    }
  };

  const speakAndThenListen = async (speakText, { displayText = speakText, locale = 'kn-IN', listenAfter = true } = {}) => {
    setAiMessage(displayText);

    if (viewRef.current !== 'choose') {
      return;
    }

    pauseRecognitionForSpeech();

    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      await waitForVoicesLoaded();
      const chosenVoice = pickVoiceForLocale(locale);
      window.speechSynthesis.cancel();

      const utterance = new SpeechSynthesisUtterance(speakText);
      utterance.lang = locale;
      utterance.rate = 1.05;
      utterance.pitch = 1.0;
      if (chosenVoice) {
        utterance.voice = chosenVoice;
      }

      let finished = false;
      const handleDone = () => {
        if (finished) return;
        finished = true;
        isSpeakingRef.current = false;
        setIsSpeaking(false);
        if (listenAfter && keepListeningRef.current && stageRef.current !== 'posted' && viewRef.current === 'choose') {
          startListening();
        }
      };

      utterance.onstart = () => {
        isSpeakingRef.current = true;
        setIsSpeaking(true);
      };
      utterance.onend = handleDone;
      utterance.onerror = handleDone;

      isSpeakingRef.current = true;
      setIsSpeaking(true);
      window.speechSynthesis.speak(utterance);

      const approxMs = Math.max(4000, Math.min(20000, speakText.length * 95));
      setTimeout(() => {
        if (!finished && !window.speechSynthesis.speaking) {
          handleDone();
        }
      }, approxMs);
    } else if (listenAfter && keepListeningRef.current && stageRef.current !== 'posted') {
      startListening();
    }
  };

  const parseSpeechToProfile = (text, targetField = null) => {
    const raw = String(text || '').trim().replace(/\s+/g, ' ');
    const lower = raw.toLowerCase();
    const updates = {};
    if (!raw) return updates;

    const nlu = extractFieldsFromSpeech(raw, {
      role: 'WORKER',
      expectedField: targetField === 'work' || targetField === 'skill' ? 'skill' : targetField === 'wage' ? 'payment' : targetField
    });

    // Helper: extract ONLY name
    const extractNameOnly = () => {
      const nameMatch = raw.match(
        /(?:nanna\s+hesa?ru|nan\s+hesa?ru|hesa?ru|naa\s+peru|mera\s+naam|my\s+name\s+is|nanu)\s+(?:is\s+)?([^,]+?)(?=,|\s+(?:nange|nanage|kelasa|beku|bekagide|kavala|i\s+need|need|want|work|madatini|kodabahudu)\b|$)/i
      );
      if (nameMatch) {
        const candidateRaw = nameMatch[1].trim().split(/\s+/).slice(0, 2).join(' ');
        const cleanedCandidate = candidateRaw.replace(/[^A-Za-z\s\u0900-\u0CFF]/g, '').trim();
        const candWords = cleanedCandidate.toLowerCase().split(/\s+/).filter(Boolean);
        const matchedSkillWord = candWords.find((w) => SKILL_WORDS.has(w) || NAME_STOP_WORDS.has(w));

        if (matchedSkillWord) {
          updates._rejectedSkillAsName = matchedSkillWord.charAt(0).toUpperCase() + matchedSkillWord.slice(1);
        } else if (cleanedCandidate.length >= 2 && !isBlockedNameToken(cleanedCandidate)) {
          if (/^(lalitpur|chayan|jayan|jayant)$/i.test(cleanedCandidate)) {
            updates._nameCandidate = 'Jayanth';
          } else {
            updates.name = normalizeFieldValue('name', cleanedCandidate);
          }
        }
        return;
      }

      if (targetField === 'name') {
        const clean = raw.replace(/[^A-Za-z\s\u0900-\u0CFF]/g, '').trim();
        const words = clean.toLowerCase().split(/\s+/).filter(Boolean);
        const badHit = words.find((w) => SKILL_WORDS.has(w) || NAME_STOP_WORDS.has(w));
        if (badHit) {
          updates._rejectedSkillAsName = badHit.charAt(0).toUpperCase() + badHit.slice(1);
        } else if (clean.length >= 2 && !/\d/.test(raw) && !isBlockedNameToken(clean)) {
          updates.name = normalizeFieldValue('name', clean);
        }
      } else if (nlu.name && !isBlockedNameToken(nlu.name)) {
        updates.name = nlu.name;
      }
    };

    // Helper: extract ONLY work / skill (never touches name)
    const extractWorkOnly = () => {
      const dictLabel = matchWorkFromDictionary(lower) || nlu.skill || '';
      const isOfferServiceContext =
        /\b(kelasa\s+madatini|i\s+can\s+do|service\s+kodabahudu|offer|nanu\s+(?:painter|plumber|electrician|carpenter|driver|cleaner|cook|welder|mason))\b/i.test(
          lower
        );
      const isGigWorkContext = /\b(nange\s+kelasa\s+beku|i\s+need\s+work|kelasa\s+beku|kavala|bekagide)\b/i.test(lower);

      if (dictLabel) {
        if (isOfferServiceContext && !isGigWorkContext) {
          updates.skill = dictLabel;
          updates.workType = 'Service';
        } else {
          updates.work = dictLabel;
          if (isGigWorkContext) updates.workType = 'Gig / Kooli';
        }
      } else if (targetField === 'work' || targetField === 'skill') {
        const cleaned = raw
          .replace(/\b(kavala|beku|bekagide|kelasa|nange|nanage|independent|swatantra)\b/gi, '')
          .trim();
        if (cleaned.length >= 2 && cleaned.length <= 40) {
          const val = cleaned.charAt(0).toUpperCase() + cleaned.slice(1);
          if (targetField === 'skill') updates.skill = val;
          else updates.work = val;
        }
      }
    };

    // Helper: extract ONLY workMode
    const extractWorkModeOnly = () => {
      if (/\b(?:independent|swatantra)\s+(?:agalla|illa|beda|not)\b/i.test(lower)) {
        updates.workMode = 'GIG / Kooli';
        updates.workType = 'Gig / Kooli';
      } else if (/\b(kooli|kuli|coolie|cooli|koli|kooly|daily|dinakke|dina|gig)\b/i.test(lower)) {
        updates.workMode = 'GIG / Kooli';
        updates.workType = 'Gig / Kooli';
      } else if (/\b(contract|kantract|full|pura|service)\b/i.test(lower)) {
        updates.workMode = 'CONTRACT / Service';
        updates.workType = 'Service';
      }
    };

    // Helper: extract ONLY phone
    const extractPhoneOnly = () => {
      if (nlu.phone) {
        updates.phone = nlu.phone;
        return;
      }
      const digits = raw.replace(/\D/g, '');
      const m = digits.match(/([6-9]\d{9})$/);
      if (m) updates.phone = m[1];
    };

    // Context-aware strict dispatch: when AI asked for a specific field, parse ONLY that field!
    if (targetField === 'name') {
      extractNameOnly();
      return updates;
    }
    if (targetField === 'work' || targetField === 'skill') {
      extractWorkOnly();
      return updates;
    }
    if (targetField === 'phone') {
      extractPhoneOnly();
      return updates;
    }
    if (targetField === 'workMode') {
      extractWorkModeOnly();
      return updates;
    }
    if (targetField === 'experience') {
      if (nlu.experience) updates.experience = nlu.experience;
      else {
        const numMatch = raw.match(/\b(\d{1,2})\b/);
        if (numMatch) updates.experience = `${numMatch[1]} years`;
      }
      return updates;
    }
    if (targetField === 'area') {
      if (nlu.address) updates.area = nlu.address;
      else {
        const cleaned = raw.replace(/^(nanna\s+ooru|from|in|at|ooru)\s+/i, '').trim();
        if (cleaned.length >= 2) updates.area = cleaned;
      }
      return updates;
    }
    if (targetField === 'workDetails') {
      if (raw.length >= 2) updates.workDetails = raw;
      return updates;
    }
    if (targetField === 'wage') {
      if (nlu.payment) updates.wage = nlu.payment;
      else {
        const rupMatch = raw.match(/(?:rs\.?|₹|rupai|rupees?)\s*(\d{2,6})|(\d{2,6})\s*(?:rs\.?|₹|rupai|rupees?)/i);
        const numMatch = rupMatch || raw.match(/\b(\d{2,6})\b/);
        if (numMatch) {
          const amt = numMatch[1] || numMatch[2];
          updates.wage = `₹${amt}`;
        }
      }
      return updates;
    }
    if (targetField === 'availability') {
      if (raw.length >= 2) updates.availability = raw;
      return updates;
    }
    if (targetField === 'gender') {
      if (/\b(ganda|male|man|boy|purusha)\b/i.test(lower)) updates.gender = 'Male';
      else if (/\b(hennu|female|woman|girl|mahile)\b/i.test(lower)) updates.gender = 'Female';
      return updates;
    }
    if (targetField === 'photoWanted') {
      if (/\b(yes|beku|open|haudu|ok|okay|haan)\b/i.test(lower)) updates.photoWanted = 'Yes';
      else if (/\b(no|beda|illa|skip|nahi)\b/i.test(lower)) updates.photoWanted = 'No';
      else updates.photoWanted = raw;
      return updates;
    }

    // Initial greeting turn (targetField === null): extract multiple fields safely
    extractNameOnly();
    extractWorkOnly();
    extractWorkModeOnly();
    extractPhoneOnly();
    if (nlu.experience) updates.experience = nlu.experience;
    if (nlu.address) updates.area = nlu.address;
    if (nlu.payment) updates.wage = nlu.payment;
    if (/\b(ganda|male|man|boy|purusha)\b/i.test(lower)) updates.gender = 'Male';
    else if (/\b(hennu|female|woman|girl|mahile)\b/i.test(lower)) updates.gender = 'Female';

    return updates;
  };

  const detectCorrection = (text, currentProfile) => {
    const raw = String(text || '').trim();
    if (!raw) return null;

    // "Not Jaswant, Jayanth" / "Alla, Jayanth"
    const notAllaMatch = raw.match(
      /\b(?:not|alla)\s+(?:([A-Za-z0-9₹\s.-]+?)\s*[,;]\s*)?([A-Za-z0-9₹\s.-]+)/i
    );
    if (notAllaMatch) {
      const oldVal = (notAllaMatch[1] || '').trim().toLowerCase();
      const newValRaw = (notAllaMatch[2] || '').trim();

      if (oldVal) {
        const matchedField = ALL_FIELDS.find((f) => {
          const cur = String(currentProfile[f] || '').toLowerCase();
          return cur && (cur.includes(oldVal) || oldVal.includes(cur));
        });
        if (matchedField) {
          return { field: matchedField, value: normalizeFieldValue(matchedField, newValRaw) };
        }
      }

      const inferred = parseSpeechToProfile(newValRaw);
      const inferredKey = Object.keys(inferred)[0] || 'name';
      return {
        field: inferredKey,
        value: inferred[inferredKey] || normalizeFieldValue(inferredKey, newValRaw)
      };
    }

    // "My name is Jayanth not Jaswant"
    const myFieldNot = raw.match(
      /(?:my\s+)?(name|work|phone|area|address|experience|wage|gender)\s+is\s+([A-Za-z0-9₹\s.,-]+?)\s+not\s+([A-Za-z0-9₹\s.,-]+)/i
    );
    if (myFieldNot) {
      const rawKey = myFieldNot[1].toLowerCase();
      const field = rawKey === 'address' ? 'area' : rawKey;
      return { field, value: normalizeFieldValue(field, myFieldNot[2]) };
    }

    // Direct field update
    const direct = parseSpeechToProfile(raw);
    const keys = Object.keys(direct);
    if (keys.length > 0) {
      return { field: keys[0], value: direct[keys[0]] };
    }
    return null;
  };

  const handleUserSaid = (text) => {
    const clean = String(text || '').trim().replace(/\s+/g, ' ');
    if (!clean) return;
    setTranscript(clean);

    const activeLang = convLangRef.current || 'kn';
    const activeLocale = LANG_TO_LOCALE[activeLang] || 'kn-IN';
    const currentStage = stageRef.current;
    const currentProfile = { ...profileRef.current };

    // Handle pending misheard name confirmation ("Nimma hesaru Jayanth alva?")
    if (pendingNameRef.current) {
      const candidate = pendingNameRef.current;
      const isConfirmName = /\b(yes|haudu|howdu|alva|sari|ok|okay|correct|haan)\b/i.test(clean);
      pendingNameRef.current = '';
      setPendingNameCandidate('');
      if (isConfirmName) {
        currentProfile.name = candidate;
      } else {
        const reparsed = parseSpeechToProfile(clean, 'name');
        if (reparsed.name) currentProfile.name = reparsed.name;
      }
      setProfile(currentProfile);
      profileRef.current = currentProfile;
      persistProfile(currentProfile);

      const nextAfterName = getActiveOrder(currentProfile).find((f) => !currentProfile[f]);
      if (nextAfterName) {
        const q = getQuestion(nextAfterName, activeLang, currentProfile);
        speakAndThenListen(q.speak, { displayText: q.display, locale: activeLocale, listenAfter: true });
        return;
      }
    }

    if (currentStage === 'confirm') {
      const isYes =
        /\b(yes|yeah|correct|post|post it|haudu|howdu|sari|ok|okay|confirm|haan|ji)\b/i.test(clean) &&
        !/\b(not|no|alla|change|wrong|mistake)\b/i.test(clean);

      if (isYes) {
        setStage('posted');
        stageRef.current = 'posted';
        keepListeningRef.current = false;
        persistProfile(currentProfile);
        try {
          localStorage.setItem('localconnect_posted_profile', JSON.stringify(currentProfile));
        } catch {
          // ignore
        }
        const postSpeak = activeLang === 'kn' ? 'ಈಗ ಪೋಸ್ಟ್ ಮಾಡುತ್ತಿದ್ದೇನೆ' : 'Posting now';
        speakAndThenListen(postSpeak, { displayText: 'Posting now...', locale: activeLocale, listenAfter: false });
        if (onPost) onPost(currentProfile);
        return;
      }

      const correction = detectCorrection(clean, currentProfile);
      if (correction) {
        const updated = { ...currentProfile, [correction.field]: correction.value };
        setProfile(updated);
        profileRef.current = updated;
        persistProfile(updated);

        const summary = formatSummarySpeech(updated);
        const confirmQ = getQuestion('confirm', activeLang, updated);
        const msg =
          activeLang === 'kn'
            ? `ಸರಿ, ${FIELD_LABELS[correction.field]} ಈಗ ${correction.value}. ${summary} ${confirmQ.speak}`
            : `Okay corrected, ${correction.field} is now ${correction.value}. ${summary} ${confirmQ.speak}`;
        speakAndThenListen(msg, { displayText: msg, locale: activeLocale, listenAfter: true });
        return;
      }

      const confirmQ = getQuestion('confirm', activeLang, currentProfile);
      speakAndThenListen(confirmQ.speak, {
        displayText: confirmQ.display,
        locale: activeLocale,
        listenAfter: true
      });
      return;
    }

    // Step 1: Collect missing fields one by one using strict expectedField context
    const currentExpected = expectedFieldRef.current;
    const extracted = parseSpeechToProfile(clean, currentExpected);

    const updated = { ...currentProfile };
    for (const field of ALL_FIELDS) {
      if (!updated[field] && extracted[field]) {
        updated[field] = extracted[field];
      }
    }

    setProfile(updated);
    profileRef.current = updated;
    persistProfile(updated);

    if (!updated.name && extracted._rejectedSkillAsName) {
      const badWord = extracted._rejectedSkillAsName;
      expectedFieldRef.current = 'name';
      setExpectedField('name');
      const rejectMsg = `ನಿಮ್ಮ ಹೆಸರು ಏನು? ${badWord} ಅಲ್ಲ, ನಿಮ್ಮ ಹೆಸರು ಹೇಳಿ.`;
      speakAndThenListen(rejectMsg, {
        displayText: `${rejectMsg} (Nimma hesaru enu? ${badWord} alla, hesaru heli)`,
        locale: activeLocale,
        listenAfter: true
      });
      return;
    }

    if (!updated.name && extracted._nameCandidate) {
      pendingNameRef.current = extracted._nameCandidate;
      setPendingNameCandidate(extracted._nameCandidate);
      const askNameConfirm = `ನಿಮ್ಮ ಹೆಸರು ${extracted._nameCandidate} ಅಲ್ವಾ?`;
      speakAndThenListen(askNameConfirm, {
        displayText: `${askNameConfirm} (Nimma hesaru ${extracted._nameCandidate} alva?)`,
        locale: activeLocale,
        listenAfter: true
      });
      return;
    }

    const activeOrder = getActiveOrder(updated);
    const nextMissing = activeOrder.find((f) => !updated[f]);
    if (nextMissing) {
      setStage('collecting');
      stageRef.current = 'collecting';
      expectedFieldRef.current = nextMissing;
      setExpectedField(nextMissing);

      const q = getQuestion(nextMissing, activeLang, updated);
      const justCapturedWork = extracted.work || extracted.skill;
      const confirmPrefix = justCapturedWork
        ? `ಸರಿ, ನಿಮ್ಮ ಕೆಲಸ ${justCapturedWork}, ಅಲ್ವಾ? `
        : '';

      speakAndThenListen(`${confirmPrefix}${q.speak}`, {
        displayText: `${confirmPrefix}${q.display}`,
        locale: activeLocale,
        listenAfter: true
      });
    } else {
      expectedFieldRef.current = null;
      setExpectedField(null);
      setStage('confirm');
      stageRef.current = 'confirm';
      const summaryIntro = getQuestion('summary', activeLang, updated);
      const confirmQ = getQuestion('confirm', activeLang, updated);
      const summary = formatSummarySpeech(updated);
      const confirmMsg = `${summaryIntro.speak} ${summary} ${confirmQ.speak}`;
      speakAndThenListen(confirmMsg, { displayText: confirmMsg, locale: activeLocale, listenAfter: true });
    }
  };

  const startListening = () => {
    if (typeof window === 'undefined') return;
    const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SpeechRecognition) {
      setMicBlocked(true);
      setIsListening(false);
      keepListeningRef.current = false;
      return;
    }

    if (recognitionRef.current) {
      try {
        recognitionRef.current.onend = null;
        recognitionRef.current.stop();
      } catch {
        // ignore
      }
    }

    const recognition = new SpeechRecognition();
    recognition.continuous = true;
    recognition.interimResults = true;
    recognition.lang = LANG_TO_LOCALE[currentLangRef.current] || 'kn-IN';

    recognition.onstart = () => {
      setMicBlocked(false);
      setIsListening(true);
    };

    recognition.onresult = (event) => {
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
        setTranscript(interim.trim());
      }
      if (finalChunk.trim()) {
        handleUserSaid(finalChunk.trim());
      }
    };

    recognition.onerror = (event) => {
      const err = event?.error || '';
      if (err === 'not-allowed' || err === 'service-not-allowed' || err === 'permission-denied') {
        keepListeningRef.current = false;
        setIsListening(false);
        setMicBlocked(true);
      }
    };

    recognition.onend = () => {
      if (keepListeningRef.current && !isSpeakingRef.current && stageRef.current !== 'posted' && viewRef.current === 'choose') {
        setTimeout(() => {
          if (!keepListeningRef.current || isSpeakingRef.current) return;
          try {
            recognition.start();
          } catch {
            // ignore
          }
        }, 300);
      } else {
        setIsListening(false);
      }
    };

    recognitionRef.current = recognition;
    keepListeningRef.current = true;
    try {
      recognition.start();
    } catch {
      // ignore
    }
  };

  const handleSpeakTap = () => {
    if (isListening || isSpeaking || isSpeakingRef.current) {
      stopVoice();
      return;
    }

    setMicBlocked(false);
    keepListeningRef.current = true;

    if (stageRef.current === 'idle' || stageRef.current === 'posted') {
      if (stageRef.current === 'posted') {
        setProfile(EMPTY_PROFILE);
        profileRef.current = EMPTY_PROFILE;
        hasGreetedRef.current = false;
      }
      setStage('collecting');
      stageRef.current = 'collecting';
    }

    if (!hasGreetedRef.current) {
      hasGreetedRef.current = true;
      speakAndThenListen(KANNADA_GREETING, {
        displayText: KANNADA_GREETING,
        locale: 'kn-IN',
        listenAfter: true
      });
    } else {
      startListening();
    }
  };

  const handleTypeTap = () => {
    stopVoice();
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
    stopVoice();
    hasGreetedRef.current = false;
    pendingNameRef.current = '';
    setPendingNameCandidate('');
    setProfile(EMPTY_PROFILE);
    profileRef.current = EMPTY_PROFILE;
    setStage('idle');
    stageRef.current = 'idle';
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
              <span>{isListening || isSpeaking ? 'STOP' : 'SPEAK - Matadi'}</span>
            </button>

            <button
              type="button"
              onClick={handleTypeTap}
              className="w-full py-5 px-6 rounded-3xl border-2 border-slate-300 bg-white hover:bg-slate-100 text-slate-900 font-black text-lg sm:text-xl shadow-md transition-all active:scale-[0.98] flex items-center justify-center gap-3"
            >
              <span>⌨️</span>
              <span>TYPE - Bareyiri</span>
            </button>
          </div>

          <p className="text-xs font-bold text-slate-500 text-center">
            No need to read - just speak
          </p>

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
          {ALL_FIELDS.some((f) => profile[f]) && stage !== 'posted' && (
            <div className="w-full bg-emerald-50 border border-emerald-200 rounded-2xl p-3 flex flex-wrap gap-1.5">
              {ALL_FIELDS.map((f) =>
                profile[f] ? (
                  <span key={f} className="px-2 py-1 rounded-lg bg-white border border-emerald-200 text-[11px] font-bold text-slate-800">
                    {FIELD_LABELS[f]}: <strong className="text-emerald-700">{profile[f]}</strong>
                  </span>
                ) : null
              )}
            </div>
          )}

          {stage === 'posted' && (
            <div className="w-full bg-emerald-600 text-white rounded-2xl p-3.5 flex items-center justify-between shadow-sm">
              <span className="inline-flex items-center gap-1.5 font-black text-xs">
                <CheckCircle2 size={16} /> Posted Successfully!
              </span>
              <button
                type="button"
                onClick={handleReset}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-700 text-[11px] font-bold"
              >
                <RotateCcw size={12} /> New
              </button>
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
        /* TYPE FLOW: 5 Language Buttons + Type Box */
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
    </div>
  );
}
