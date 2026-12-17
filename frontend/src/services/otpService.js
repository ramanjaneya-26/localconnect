// Work-Day OTP Delivery & Simulator Service
// Enforces STRICT 2-channel delivery:
//   Case A (hasWhatsApp === true):  WhatsApp + Voice Call (NO SMS)
//   Case B (hasWhatsApp === false): SMS + Voice Call (NO WhatsApp)

const KANNADA_DIGITS = {
  '0': 'sonne',
  '1': 'ondu',
  '2': 'eradu',
  '3': 'mooru',
  '4': 'naalku',
  '5': 'aidu',
  '6': 'aaru',
  '7': 'yelu',
  '8': 'entu',
  '9': 'ombattu'
};

// TODO: Connect WhatsApp Business API later
export async function checkWhatsAppRegistered(phone) {
  const clean = String(phone || '').replace(/\D/g, '');
  if (clean.length < 10) return false;
  return true;
}

export function formatOtpMessageKannada({ otp, jobTitle = 'Job' }) {
  const cleanOtp = String(otp || '').replace(/\D/g, '').slice(0, 4);
  return `Nimma OTP ${cleanOtp}. Idu ${jobTitle} employerge heli.`;
}

export function formatSmsReminderKannada({ key, jobTitle = 'Job', startLabel = '9 AM', location = '' }) {
  const cleanTitle = String(jobTitle || 'Job');
  if (key === '3d') {
    return `LocalConnect: ${cleanTitle} kelasakke innu 3 dina ide. Tayari aagi.`;
  }
  if (key === '1d') {
    return `LocalConnect: Nale ${cleanTitle} kelasa (${startLabel}). Sthala: ${location || 'workplace'}.`;
  }
  return `LocalConnect: Ivattu nimma kelasa dina! Samayakke banni. Nimma OTP SMS/Call moolaka barutte.`;
}

export function speakKannadaOtpTwice(otp) {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
  const digits = String(otp || '').replace(/\D/g, '').slice(0, 4).split('');
  if (digits.length !== 4) return;
  const joined = digits.join('');
  const kannadaWords = digits.map((d) => KANNADA_DIGITS[d] || d).join(', ');
  const singlePass = `Nimma OTP, ${kannadaWords}. Nimma OTP ${joined}. Idu nimma employerge heli.`;
  const fullScript = `${singlePass} ... ${singlePass}`;

  try {
    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(fullScript);
    const voices = window.speechSynthesis.getVoices ? window.speechSynthesis.getVoices() : [];
    const knVoice = voices.find((v) => String(v.lang || '').toLowerCase().startsWith('kn'));
    if (knVoice) {
      utterance.voice = knVoice;
      utterance.lang = knVoice.lang || 'kn-IN';
    } else {
      utterance.lang = 'en-IN';
    }
    utterance.rate = 0.85;
    utterance.volume = 1;
    window.speechSynthesis.speak(utterance);
  } catch (err) {
    console.warn('SpeechSynthesis error:', err);
  }
}

export function speakEnglishOtp(otp) {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
  const digits = String(otp || '').replace(/\D/g, '').slice(0, 4).split('');
  if (digits.length !== 4) return;
  try {
    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(`Your OTP is ${digits.join(', ')}. Tell this OTP to your employer.`);
    const voices = window.speechSynthesis.getVoices ? window.speechSynthesis.getVoices() : [];
    const enInVoice = voices.find((v) => String(v.lang || '').toLowerCase().includes('en-in'));
    if (enInVoice) utterance.voice = enInVoice;
    utterance.lang = 'en-IN';
    utterance.rate = 0.85;
    utterance.volume = 1;
    window.speechSynthesis.speak(utterance);
  } catch (err) {
    console.warn('SpeechSynthesis error:', err);
  }
}

// TODO: Connect Twilio / MSG91 / Exotel / WhatsApp API here in production
export async function sendOtpWhatsApp({ phone, otp, jobTitle = 'Job' }) {
  const previewText = formatOtpMessageKannada({ otp, jobTitle });
  console.log(`WHATSAPP_SENT_TO: ${phone || 'unknown'}, OTP: ${otp}`);
  return {
    success: true,
    channel: 'whatsapp',
    phone: phone || '',
    otp: String(otp || ''),
    previewText
  };
}

// TODO: Connect Twilio / MSG91 / Exotel / WhatsApp API here in production
export async function sendOtpSms({ phone, otp, jobTitle = 'Job' }) {
  // Plain text only, NO link (for keypad phones)
  const previewText = formatOtpMessageKannada({ otp, jobTitle });
  console.log(`SMS_SENT_TO: ${phone || 'unknown'}, OTP: ${otp}`);
  return {
    success: true,
    channel: 'sms',
    phone: phone || '',
    otp: String(otp || ''),
    previewText
  };
}

// TODO: Connect Twilio / MSG91 / Exotel / WhatsApp API here in production
export async function sendOtpVoiceCall({ phone, otp, playAudio = true }) {
  console.log(`VOICE_CALL_TO: ${phone || 'unknown'}, OTP: ${otp}`);
  if (playAudio) {
    speakKannadaOtpTwice(otp);
  }
  return {
    success: true,
    channel: 'voice_call',
    phone: phone || '',
    otp: String(otp || '')
  };
}

// Strictly delivers on ONLY 2 channels based on worker.hasWhatsApp
export async function deliverWorkDayOtp({ phone, otp, jobTitle = 'Job', hasWhatsApp = true, playAudio = false }) {
  if (hasWhatsApp) {
    const [waRes, callRes] = await Promise.all([
      sendOtpWhatsApp({ phone, otp, jobTitle }),
      sendOtpVoiceCall({ phone, otp, playAudio })
    ]);
    return {
      channels: ['whatsapp', 'voice_call'],
      label: 'OTP sent on WhatsApp + Call',
      results: [waRes, callRes]
    };
  }

  const [smsRes, callRes] = await Promise.all([
    sendOtpSms({ phone, otp, jobTitle }),
    sendOtpVoiceCall({ phone, otp, playAudio })
  ]);
  return {
    channels: ['sms', 'voice_call'],
    label: 'OTP sent on SMS + Call',
    results: [smsRes, callRes]
  };
}
