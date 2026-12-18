import React, { useState, useEffect, useRef } from 'react';
import { Mic, Square, X, CheckCircle2, Volume2 } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { saveWorkerProfile } from '../services/firestoreService';
import { upsertLocalDemoUser } from '../services/api';
import { speakFemale, stopSpeaking, extractVoiceName } from '../utils/voiceAssistant';

const WORKER_FIELDS = [
  {
    key: 'name',
    label: 'Name',
    knPrompt: () => 'ನಿಮ್ಮ ಹೆಸರು ಏನು?',
    tePrompt: () => 'మీ పేరు ఏంటి?',
    knRetry: 'ದಯವಿಟ್ಟು ನಿಮ್ಮ ಹೆಸರು ಹೇಳಿ.',
    teRetry: 'దయచేసి మీ పేరు చెప్పండి.'
  },
  {
    key: 'jobType',
    label: 'Job Type',
    knPrompt: (f) => `${f.name || ''}${f.name ? ', ' : ''}ನಿಮಗೆ ಕೂಲಿ ಕೆಲಸ ಬೇಕಾ? ಅಥವಾ ಕಾಂಟ್ರಾಕ್ಟ್ ಕೆಲಸ ಬೇಕಾ?`,
    tePrompt: (f) => `${f.name || ''}${f.name ? ', ' : ''}మీకు కూలీ పని కావాలా? లేదా కాంట్రాక్ట్ పని కావాలా?`,
    knRetry: 'ಕೂಲಿ ಕೆಲಸ ಬೇಕಾ? ಅಥವಾ ಕಾಂಟ್ರಾಕ್ಟ್ ಕೆಲಸ ಬೇಕಾ?',
    teRetry: 'కూలీ పని కావాలా? లేదా కాంట్రాక్ట్ పని కావాలా?'
  },
  {
    key: 'phone',
    label: 'Phone',
    knPrompt: () => 'ನಿಮ್ಮ ಫೋನ್ ನಂಬರ್ ಏನು?',
    tePrompt: () => 'మీ ఫోన్ నంబర్ ఏంటి?',
    knRetry: 'ದಯವಿಟ್ಟು ಹತ್ತು ಅಂಕಿಯ ಫೋನ್ ನಂಬರ್ ಹೇಳಿ.',
    teRetry: 'దయచేసి 10 అంకెల ఫోన్ నంబర్ చెప్పండి.'
  },
  {
    key: 'gender',
    label: 'Gender',
    knPrompt: () => 'ನಿಮ್ಮ ಜೆಂಡರ್ ಏನು? ಗಂಡು / ಹೆಣ್ಣು?',
    tePrompt: () => 'మీ జెండర్ ఏంటి? మగవారు / ఆడవారు?',
    knRetry: 'ಗಂಡು ಅಥವಾ ಹೆಣ್ಣು ಹೇಳಿ.',
    teRetry: 'మగవారు లేదా ఆడవారు చెప్పండి.'
  },
  {
    key: 'education',
    label: 'Education',
    knPrompt: () => 'ನೀವು ಏನು ಓದಿದ್ದೀರಾ? ಏನು ಓದಿಲ್ಲವಾ?',
    tePrompt: () => 'మీరు ఏం చదివారు? ఏమీ చదవలేదా?',
    knRetry: 'ನಿಮ್ಮ ವಿದ್ಯಾಭ್ಯಾಸ ಹೇಳಿ.',
    teRetry: 'మీ చదువు చెప్పండి.'
  },
  {
    key: 'experience',
    label: 'Experience',
    knPrompt: () => 'ಕೆಲಸದ ಅನುಭವ ಎಷ್ಟು ವರ್ಷ?',
    tePrompt: () => 'పని అనుభవం ఎన్ని సంవత్సరాలు?',
    knRetry: 'ಎಷ್ಟು ವರ್ಷ ಅನುಭವ ಇದೆ ಹೇಳಿ.',
    teRetry: 'ఎన్ని సంవత్సరాల అనుభవం ఉందో చెప్పండి.'
  },
  {
    key: 'skills',
    label: 'Skills',
    knPrompt: () => 'ನಿಮಗೆ ಯಾವ ಕೆಲಸ ಬೇಕು?',
    tePrompt: () => 'మీకు ఏం పని కావాలి?',
    knRetry: 'ಯಾವ ಕೆಲಸ ಮಾಡ್ತೀರಾ ಹೇಳಿ.',
    teRetry: 'ఏ పని చేస్తారో చెప్పండి.'
  },
  {
    key: 'salary',
    label: 'Salary',
    knPrompt: () => 'ಎಷ್ಟು ಸಂಬಳ ಬೇಕು? ದಿನಕ್ಕೆ ಎಷ್ಟು ಬೇಕು?',
    tePrompt: () => 'ఎంత జీతం కావాలి? రోజుకి ఎంత కావాలి?',
    knRetry: 'ದಿನಕ್ಕೆ ಎಷ್ಟು ಸಂಬಳ ಬೇಕು ಹೇಳಿ.',
    teRetry: 'రోజుకి ఎంత జీతం కావాలో చెప్పండి.'
  },
  {
    key: 'workLocation',
    label: 'Work Location',
    knPrompt: () => 'ಯಾವ ಏರಿಯಾದಲ್ಲಿ ಕೆಲಸ ಬೇಕು?',
    tePrompt: () => 'ఏ ఏరియాలో పని కావాలి?',
    knRetry: 'ಯಾವ ಏರಿಯಾದಲ್ಲಿ ಕೆಲಸ ಬೇಕು ಹೇಳಿ.',
    teRetry: 'ఏ ఏరియాలో పని కావాలో చెప్పండి.'
  }
];

const FIELD_ALIASES = [
  { key: 'name', patterns: /\b(name|hesru|hesaru|peru)\b/i },
  { key: 'jobType', patterns: /\b(job\s*type|coolie|contract)\b/i },
  { key: 'phone', patterns: /\b(phone|number|mobile|ph)\b/i },
  { key: 'gender', patterns: /\b(gender|gandu|hennu|mogavaru|aadavaru|male|female)\b/i },
  { key: 'education', patterns: /\b(education|vidyabhyasa|chaduvu|odhidhira|chadivaru)\b/i },
  { key: 'experience', patterns: /\b(experience|anubhava|anubhavam|varsha|samvatsara)\b/i },
  { key: 'skills', patterns: /\b(skills?|kelsa|pani)\b/i },
  { key: 'salary', patterns: /\b(salary|sambala|jeetam|pay|wage)\b/i },
  { key: 'workLocation', patterns: /\b(work\s*location|location|area|ooru)\b/i }
];

const SKILL_MATCHERS = [
  { re: /\b(coolie|kooli|helper|labour)\b/i, label: 'Coolie' },
  { re: /\b(loading|unloading|shifting|moving)\b/i, label: 'Loading' },
  { re: /\b(deliver(?:y)?|parcel|courier)\b/i, label: 'Delivery' },
  { re: /\b(paint(?:ing|er)?|banna)\b/i, label: 'Painting' },
  { re: /\b(clean(?:ing)?|swachh)\b/i, label: 'Cleaning' },
  { re: /\b(driv(?:er|ing)|auto|car)\b/i, label: 'Driving' },
  { re: /\b(plumb(?:ing|er)?)\b/i, label: 'Plumbing' },
  { re: /\b(electric(?:al|ian)?)\b/i, label: 'Electrical' },
  { re: /\b(construct(?:ion)?|mason|goundi)\b/i, label: 'Construction' },
  { re: /\b(cook(?:ing)?|catering)\b/i, label: 'Cooking' },
  { re: /\b(security|guard)\b/i, label: 'Security' },
  { re: /\b(packing|warehouse)\b/i, label: 'Packing' }
];

function extractAdaptiveFields(text, expectedKey = null) {
  const raw = String(text || '').trim();
  const extracted = {};
  if (!raw) return extracted;

  const name = extractVoiceName(raw);
  if (name) extracted.name = name;

  if (/\b(contract|monthly|full\s*time|part\s*time)\b/i.test(raw)) {
    extracted.jobType = 'CONTRACT';
  } else if (/\b(coolie|kooli|daily|gig)\b/i.test(raw)) {
    extracted.jobType = 'COOLIE';
  }

  const phoneMatch = raw.replace(/\s+/g, '').match(/([6-9]\d{9})/);
  if (phoneMatch) {
    extracted.phone = phoneMatch[1];
  } else if (expectedKey === 'phone') {
    const digits = raw.replace(/\D/g, '');
    if (digits.length >= 10) extracted.phone = digits.slice(-10);
  }

  if (/\b(gandu|mogavaru|purush|male|boy|man)\b/i.test(raw)) {
    extracted.gender = 'Male';
  } else if (/\b(hennu|aadavaru|mahila|female|girl|woman)\b/i.test(raw)) {
    extracted.gender = 'Female';
  }

  if (/\b(sslc|10th|puc|12th|diploma|degree|graduate|b\.?com|b\.?a|b\.?sc|iti|odhilla|chadavaledu|illiterate)\b/i.test(raw)) {
    const eduMatch = raw.match(/\b(sslc|10th|puc|12th|diploma|degree|graduate|b\.?com|b\.?a|b\.?sc|iti|odhilla|chadavaledu|illiterate)\b/i);
    if (eduMatch) extracted.education = eduMatch[1].toUpperCase();
  }

  const expMatch = raw.match(/(\d+)\s*(?:varsha|years?|yrs?|samvatsara(?:lu)?|months?|tingalu)\b/i);
  if (expMatch) {
    extracted.experience = expMatch[0];
  } else if (/\b(fresher|no\s*experience|anubhava\s*illa)\b/i.test(raw)) {
    extracted.experience = 'Fresher';
  }

  const foundSkills = SKILL_MATCHERS.filter((m) => m.re.test(raw)).map((m) => m.label);
  if (foundSkills.length > 0) {
    extracted.skills = foundSkills.join(', ');
  }

  const salMatch = raw.match(/(?:rs\.?|₹)?\s*(\d{3,6})\s*(?:rupayi|rs|rupees|day\s*ge|per\s*day|roju\s*ki|month)?/i);
  if (salMatch && !(phoneMatch && raw.includes(phoneMatch[1]) && salMatch[1] === phoneMatch[1].slice(0, salMatch[1].length))) {
    const num = Number(salMatch[1]);
    if (num >= 100 && num <= 200000) {
      extracted.salary = String(num);
    }
  }

  const locMatch = raw.match(/\b([A-Za-z\s]{2,25}?)\s*(?:dalli|lo|area|nalli|alli)\b/i);
  if (locMatch && locMatch[1]) {
    const candidate = locMatch[1].trim();
    if (!/^(yava|ye|e|nange|naku|kelsa|pani)$/i.test(candidate)) {
      extracted.workLocation = candidate.charAt(0).toUpperCase() + candidate.slice(1);
    }
  }

  // Direct answer fallback for currently asked field
  if (expectedKey && !extracted[expectedKey]) {
    if (expectedKey === 'name') {
      const cleaned = raw.replace(/\b(my name is|nan hesru|na peru)\b/gi, '').trim();
      if (cleaned) extracted.name = cleaned.charAt(0).toUpperCase() + cleaned.slice(1);
    } else if (expectedKey === 'education' || expectedKey === 'experience' || expectedKey === 'skills' || expectedKey === 'workLocation' || expectedKey === 'gender') {
      extracted[expectedKey] = raw;
    } else if (expectedKey === 'salary') {
      const nums = raw.match(/\d+/);
      if (nums) extracted.salary = nums[0];
    }
  }

  return extracted;
}

export function VoiceWorkerRegistrationModal({
  isOpen,
  initialTranscript = '',
  initialName = '',
  lang = 'kn',
  onClose,
  onComplete
}) {
  const { currentUser, registerRole, switchRole } = useAuth();
  const isTe = lang === 'te';

  // phase: 'questions' | 'summary' | 'awaiting_field' | 'awaiting_value' | 'submitting'
  const [phase, setPhase] = useState('questions');
  const [currentFieldKey, setCurrentFieldKey] = useState('name');
  const [correctionKey, setCorrectionKey] = useState(null);
  const [isListening, setIsListening] = useState(false);
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [assistantText, setAssistantText] = useState('');
  const [lastHeard, setLastHeard] = useState('');
  const [saving, setSaving] = useState(false);

  const [form, setForm] = useState({
    name: '',
    jobType: '',
    phone: '',
    gender: '',
    education: '',
    experience: '',
    skills: '',
    salary: '',
    workLocation: ''
  });

  const recRef = useRef(null);
  const stateRef = useRef({ phase: 'questions', currentFieldKey: 'name', correctionKey: null, form });
  stateRef.current = { phase, currentFieldKey, correctionKey, form };

  const speakAndListen = (text, shouldListenAfter = true) => {
    setAssistantText(text);
    speakFemale(text, isTe ? 'te' : 'kn', {
      onStart: () => setIsSpeaking(true),
      onEnd: () => {
        setIsSpeaking(false);
        if (shouldListenAfter) startListening();
      }
    });
  };

  const getNextMissingField = (f) => WORKER_FIELDS.find((fld) => !String(f[fld.key] || '').trim()) || null;

  const buildSummarySpeech = (f) => {
    if (isTe) {
      return `సరే ${f.name}, మీ వివరాలు వినండి: పేరు ${f.name}. జాబ్ టైప్ ${f.jobType}. ఫోన్ ${f.phone}. జెండర్ ${f.gender}. చదువు ${f.education}. అనుభవం ${f.experience}. పని ${f.skills}. జీతం ${f.salary}. ఏరియా ${f.workLocation}. ఇందులో ఏదైనా తప్పు ఉందా?`;
    }
    return `ಸರಿ ${f.name}, ನಿಮ್ಮ ವಿವರಗಳು ಕೇಳಿ: ಹೆಸರು ${f.name}. ಕೆಲಸದ ವಿಧ ${f.jobType}. ಫೋನ್ ${f.phone}. ಜೆಂಡರ್ ${f.gender}. ವಿದ್ಯಾಭ್ಯಾಸ ${f.education}. ಅನುಭವ ${f.experience}. ಕೆಲಸ ${f.skills}. ಸಂಬಳ ${f.salary}. ಏರಿಯಾ ${f.workLocation}. ಇದರಲ್ಲಿ ಯಾವುದಾದರೂ ತಪ್ಪು ಇದೆಯಾ?`;
  };

  useEffect(() => {
    if (!isOpen) return;
    const prefilled = {
      name: initialName || '',
      jobType: '',
      phone: '',
      gender: '',
      education: '',
      experience: '',
      skills: '',
      salary: '',
      workLocation: '',
      ...extractAdaptiveFields(initialTranscript)
    };
    setForm(prefilled);
    setCorrectionKey(null);
    setLastHeard(initialTranscript || '');

    const nextMissing = getNextMissingField(prefilled);
    if (!nextMissing) {
      setPhase('summary');
      speakAndListen(buildSummarySpeech(prefilled), true);
    } else {
      setPhase('questions');
      setCurrentFieldKey(nextMissing.key);
      const qPrompt = isTe ? nextMissing.tePrompt(prefilled) : nextMissing.knPrompt(prefilled);
      const nameAck = prefilled.name
        ? isTe
          ? `Sare ${prefilled.name}, meeku pani kavali ani telisindi. `
          : `Sari ${prefilled.name}, nimage kelsa beku antha gottaytu. `
        : isTe
        ? 'Sare, meeku pani kavali ani telisindi. '
        : 'Sari, nimage kelsa beku antha gottaytu. ';
      speakAndListen(`${nameAck}${qPrompt}`, true);
    }

    return () => {
      stopSpeaking();
      if (recRef.current) {
        try {
          recRef.current.abort();
        } catch {}
      }
    };
  }, [isOpen, initialTranscript, initialName, lang]);

  const stopListening = () => {
    if (recRef.current) {
      try {
        recRef.current.stop();
      } catch {}
    }
    setIsListening(false);
  };

  const submitRegistration = async (finalForm) => {
    try {
      setSaving(true);
      setPhase('submitting');
      const thankMsg = isTe
        ? `Dhanyavadalu ${finalForm.name}, registration submit chestunnanu.`
        : `Dhanyavadagalu ${finalForm.name}, registration submit maduttiddini.`;
      setAssistantText(thankMsg);
      speakFemale(thankMsg, isTe ? 'te' : 'kn');

      const skillsArr = String(finalForm.skills || '')
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean);
      const userId = currentUser?.uid || currentUser?.firebaseUid || currentUser?.id;
      const prefWorkType = finalForm.jobType === 'CONTRACT' ? 'part_full_time' : 'gig';

      const profilePayload = {
        fullName: finalForm.name,
        name: finalForm.name,
        mobile: finalForm.phone,
        phone: finalForm.phone,
        gender: finalForm.gender,
        education: finalForm.education,
        experience: finalForm.experience,
        skills: skillsArr,
        preferredJobType: prefWorkType,
        preferred_work_type: prefWorkType,
        expectedSalary: finalForm.salary,
        preferredLocation: finalForm.workLocation,
        location: finalForm.workLocation,
        workerType: prefWorkType
      };

      if (userId) {
        await saveWorkerProfile(userId, profilePayload).catch(() => {});
        upsertLocalDemoUser({
          ...currentUser,
          ...profilePayload,
          activeRole: 'WORKER'
        });
      }
      if (registerRole) await registerRole('WORKER', profilePayload).catch(() => {});
      if (switchRole) switchRole('WORKER');
      if (onComplete) onComplete();
    } finally {
      setSaving(false);
    }
  };

  const handleVoiceTranscript = (transcript) => {
    const clean = String(transcript || '').trim();
    if (!clean) return;
    setLastHeard(clean);

    const { phase: curPhase, currentFieldKey: curFieldKey, correctionKey: curKey, form: curForm } = stateRef.current;

    if (curPhase === 'questions') {
      const newlyExtracted = extractAdaptiveFields(clean, curFieldKey);
      const keysFound = Object.keys(newlyExtracted).filter((k) => newlyExtracted[k]);
      if (keysFound.length === 0) {
        const fld = WORKER_FIELDS.find((f) => f.key === curFieldKey);
        speakAndListen(isTe ? fld?.teRetry || 'Malli cheppandi.' : fld?.knRetry || 'Mattle heli.', true);
        return;
      }

      const updated = { ...curForm, ...newlyExtracted };
      setForm(updated);

      const confirmParts = keysFound
        .map((k) => {
          const fld = WORKER_FIELDS.find((f) => f.key === k);
          return `${fld ? fld.label : k} ${newlyExtracted[k]}`;
        })
        .join(', ');

      const nextMissing = getNextMissingField(updated);
      if (nextMissing) {
        setCurrentFieldKey(nextMissing.key);
        const nextPrompt = isTe ? nextMissing.tePrompt(updated) : nextMissing.knPrompt(updated);
        const msg = isTe
          ? `Sare ${updated.name || ''}, ${confirmParts}. Taruvata prashna: ${nextPrompt}`
          : `Sari ${updated.name || ''}, ${confirmParts}. Mundina prashne: ${nextPrompt}`;
        speakAndListen(msg, true);
      } else {
        setPhase('summary');
        speakAndListen(buildSummarySpeech(updated), true);
      }
      return;
    }

    if (curPhase === 'summary') {
      const isConfirmed =
        /(ella\s*sari|sari\s*ide|correct|ok|anni\s*sari|sari\s*undi|illa)/i.test(clean) &&
        !/(tappu|wrong|change|badal)/i.test(clean);
      if (isConfirmed) {
        submitRegistration(curForm);
        return;
      }

      const matchedAlias = FIELD_ALIASES.find((a) => a.patterns.test(clean));
      if (matchedAlias) {
        const cleanedVal = clean
          .replace(matchedAlias.patterns, '')
          .replace(/\b(tappu|ide|undi|madu|cheyyi|change|to|is)\b/gi, '')
          .replace(/[,:]/g, '')
          .trim();
        const extracted = extractAdaptiveFields(cleanedVal || clean, matchedAlias.key);
        const parsedVal = extracted[matchedAlias.key] || cleanedVal;
        if (parsedVal) {
          const updated = { ...curForm, [matchedAlias.key]: parsedVal };
          setForm(updated);
          const ack = isTe
            ? `Sare, ${matchedAlias.key} ${parsedVal} ani marchanu. `
            : `Sari, ${matchedAlias.key} ${parsedVal} antha update madidini. `;
          speakAndListen(`${ack}${buildSummarySpeech(updated)}`, true);
          return;
        }
        setCorrectionKey(matchedAlias.key);
        setPhase('awaiting_value');
        speakAndListen(
          isTe ? `Sare, ${matchedAlias.key} kotha value cheppandi.` : `Sari, ${matchedAlias.key} hosa value heli.`,
          true
        );
        return;
      }

      setPhase('awaiting_field');
      speakAndListen(isTe ? 'Edi tappu? Cheppandi.' : 'Yavudu tappu? Heli.', true);
      return;
    }

    if (curPhase === 'awaiting_field') {
      const matchedAlias = FIELD_ALIASES.find((a) => a.patterns.test(clean));
      if (!matchedAlias) {
        speakAndListen(
          isTe ? 'Field peru cheppandi, uda Phone leda Salary.' : 'Field hesru heli, uda Phone athava Salary.',
          true
        );
        return;
      }
      setCorrectionKey(matchedAlias.key);
      setPhase('awaiting_value');
      speakAndListen(
        isTe ? `Sare, ${matchedAlias.key} kotha value cheppandi.` : `Sari, ${matchedAlias.key} hosa value heli.`,
        true
      );
      return;
    }

    if (curPhase === 'awaiting_value' && curKey) {
      const extracted = extractAdaptiveFields(clean, curKey);
      const parsedVal = extracted[curKey] || clean;
      const updated = { ...curForm, [curKey]: parsedVal };
      setForm(updated);
      setCorrectionKey(null);
      setPhase('summary');
      const ack = isTe
        ? `Sare, ${curKey} ${parsedVal} ani marchanu. `
        : `Sari, ${curKey} ${parsedVal} antha update madidini. `;
      speakAndListen(`${ack}${buildSummarySpeech(updated)}`, true);
    }
  };

  const startListening = () => {
    const SpeechRec =
      typeof window !== 'undefined' && (window.SpeechRecognition || window.webkitSpeechRecognition);
    if (!SpeechRec) return;
    stopSpeaking();
    setIsSpeaking(false);
    if (recRef.current) {
      try {
        recRef.current.abort();
      } catch {}
    }
    const rec = new SpeechRec();
    rec.lang = isTe ? 'te-IN' : 'kn-IN';
    rec.interimResults = false;
    rec.maxAlternatives = 3;
    rec.onstart = () => setIsListening(true);
    rec.onresult = (e) => {
      const t = e?.results?.[0]?.[0]?.transcript || '';
      setIsListening(false);
      handleVoiceTranscript(t);
    };
    rec.onerror = () => setIsListening(false);
    rec.onend = () => setIsListening(false);
    recRef.current = rec;
    try {
      rec.start();
    } catch {
      setIsListening(false);
    }
  };

  if (!isOpen) return null;

  const filledCount = WORKER_FIELDS.filter((f) => String(form[f.key] || '').trim()).length;

  return (
    <div className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-3">
      <div className="bg-white rounded-3xl w-full max-w-md max-h-[90vh] flex flex-col shadow-2xl border border-slate-200 overflow-hidden">
        <div className="px-4 py-3 bg-emerald-700 text-white flex items-center justify-between">
          <div>
            <h3 className="font-black text-sm">Adaptive Voice Registration</h3>
            <p className="text-[11px] text-emerald-100 font-bold">
              {filledCount}/{WORKER_FIELDS.length} filled
            </p>
          </div>
          <button
            type="button"
            onClick={() => {
              stopSpeaking();
              stopListening();
              onClose();
            }}
            className="p-1.5 rounded-xl bg-white/15 hover:bg-white/25"
          >
            <X size={16} />
          </button>
        </div>

        <div className="p-4 overflow-y-auto space-y-3 text-xs flex-1">
          <div className="p-3 bg-emerald-50 border border-emerald-200 rounded-2xl space-y-1.5">
            <div className="flex items-center justify-between">
              <span className="text-[10px] font-black uppercase text-emerald-700">
                {isTe ? 'Telugu Female Assistant' : 'Kannada Female Assistant'}
              </span>
              <button
                type="button"
                onClick={() => speakAndListen(assistantText, false)}
                className="text-emerald-700 hover:text-emerald-900 flex items-center gap-1 text-[10px] font-black"
              >
                <Volume2 size={13} /> {isSpeaking ? 'Speaking...' : 'Repeat'}
              </button>
            </div>
            <p className="font-bold text-slate-900">{assistantText}</p>
            {lastHeard && (
              <p className="text-[11px] text-slate-600">
                <strong>You said:</strong> "{lastHeard}"
              </p>
            )}
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => (isListening ? stopListening() : startListening())}
              className={`flex-1 py-2.5 px-3 rounded-xl font-black text-xs flex items-center justify-center gap-1.5 ${
                isListening ? 'bg-red-600 text-white' : 'bg-blue-600 hover:bg-blue-700 text-white'
              }`}
            >
              {isListening ? (
                <>
                  <Square size={13} /> {isTe ? 'Vintunnanu... Stop' : 'Keluttiddini... Stop'}
                </>
              ) : (
                <>
                  <Mic size={14} /> Tap to Speak Answer
                </>
              )}
            </button>
            {phase === 'summary' && (
              <button
                type="button"
                disabled={saving}
                onClick={() => submitRegistration(form)}
                className="py-2.5 px-4 bg-emerald-600 hover:bg-emerald-700 text-white font-black rounded-xl text-xs flex items-center gap-1"
              >
                <CheckCircle2 size={14} /> {saving ? 'Saving...' : 'Submit'}
              </button>
            )}
          </div>

          <div className="bg-slate-50 border border-slate-200 rounded-2xl p-3 space-y-2">
            <p className="text-[10px] font-black uppercase text-slate-500">Live Registration Details (9 Fields)</p>
            <div className="grid grid-cols-2 gap-2">
              {WORKER_FIELDS.map((f) => (
                <div key={f.key} className={f.key === 'skills' || f.key === 'workLocation' ? 'col-span-2' : ''}>
                  <label className="text-[10px] font-bold text-slate-500 block">{f.label}</label>
                  <input
                    type="text"
                    value={form[f.key] || ''}
                    onChange={(e) => setForm({ ...form, [f.key]: e.target.value })}
                    className="w-full px-2.5 py-1.5 bg-white border border-slate-200 rounded-lg text-xs font-semibold text-slate-900 outline-none focus:border-emerald-500"
                  />
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
