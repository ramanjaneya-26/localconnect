// Mixed-Language NLU, Address & Multi-Field Parser for LocalConnect AI Voice Assistant

export const ROLE_FIELD_ORDER = {
  WORKER: ['name', 'skill', 'address', 'experience', 'phone', 'workType'],
  EMPLOYER: ['work', 'workers', 'date', 'time', 'payment', 'location', 'address'],
  SERVICE_PROVIDER: ['name', 'service', 'address', 'price', 'phone']
};

const SKILL_KEYWORDS = [
  { pattern: /\b(paint(?:ing|er)?|banna|rang)\b/i, label: 'Painting' },
  { pattern: /\b(plumb(?:ing|er)?|pipe|nall|tap)\b/i, label: 'Plumbing' },
  { pattern: /\b(electric(?:al|ian)?|current|wire|light)\b/i, label: 'Electrical Work' },
  { pattern: /\b(clean(?:ing|er)?|swachh|kasa|house\s*clean)\b/i, label: 'House Cleaning' },
  { pattern: /\b(carpent(?:ry|er)?|wood|mara|furniture)\b/i, label: 'Carpentry' },
  { pattern: /\b(cater(?:ing|er)?|cook(?:ing)?|food|adige)\b/i, label: 'Catering' },
  { pattern: /\b(event\s*helpers?|event|function|stage)\b/i, label: 'Event Helpers' },
  { pattern: /\b(construct(?:ion)?|mason|goundi|coolie|building)\b/i, label: 'Construction' },
  { pattern: /\b(deliver(?:y)?|courier|parcel|zomato|swiggy)\b/i, label: 'Delivery' },
  { pattern: /\b(driv(?:er|ing)|auto|cab|car)\b/i, label: 'Driver' },
  { pattern: /\b(security|guard|watchman)\b/i, label: 'Security' },
  { pattern: /\b(load(?:ing)?|unload(?:ing)?|moving|shifting)\b/i, label: 'Loading / Unloading' },
  { pattern: /\b(ac\s*repair|fridge|appliance)\b/i, label: 'Appliance Repair' }
];

export function detectMixedLanguage(text, fallbackLang = 'kanglish') {
  const lower = String(text || '').toLowerCase();
  if (!lower.trim()) return fallbackLang;

  if (/[\u0C80-\u0CFF]/.test(lower)) return 'kanglish';
  if (/[\u0900-\u097F]/.test(lower)) return 'hinglish';
  if (/[\u0C00-\u0C7F]/.test(lower)) return 'telugish';
  if (/[\u0B80-\u0BFF]/.test(lower)) return 'tamilish';

  const scores = {
    kanglish: 0,
    hinglish: 0,
    telugish: 0,
    tamilish: 0
  };

  const knTokens = [
    'nan', 'nanna', 'hesru', 'hesaru', 'nange', 'nanage', 'nimge', 'nimage', 'nimma',
    'kelsa', 'kelasa', 'beku', 'iddini', 'dalli', 'alli', 'varsha', 'eshtu', 'eradu',
    'aytu', 'sari', 'heli', 'heliri', 'alva', 'inda', 'ge', 'jan', 'jana', 'kuda',
    'athava', 'maadtira'
  ];
  const hiTokens = [
    'mera', 'naam', 'mujhe', 'chahiye', 'kaam', 'rehta', 'hu', 'hoon',
    'mein', 'saal', 'kitne', 'dono', 'batao', 'kardo', 'aapka', 'paisa', 'log'
  ];
  const teTokens = [
    'naa', 'peru', 'naku', 'kavali', 'pani', 'untanu', 'samvatsara',
    'rendu', 'cheppandi', 'nundi', 'mandi', 'meeru', 'dabbu'
  ];
  const taTokens = [
    'en', 'enakku', 'velai', 'venum', 'iruken', 'varusham', 'rendu',
    'sollunga', 'neenga', 'evlo', 'aalu'
  ];

  const words = lower.split(/[^a-z0-9]+/).filter(Boolean);
  for (const w of words) {
    if (knTokens.includes(w)) scores.kanglish += 1;
    if (hiTokens.includes(w)) scores.hinglish += 1;
    if (teTokens.includes(w)) scores.telugish += 1;
    if (taTokens.includes(w)) scores.tamilish += 1;
  }

  // Also check suffix cues like "dalli", "me", "lo", "la"
  if (/\b\w+dalli\b/.test(lower)) scores.kanglish += 2;
  if (/\b(?:lo|untanu)\b/.test(lower)) scores.telugish += 2;
  if (/\b(?:la|iruken)\b/.test(lower)) scores.tamilish += 2;

  const best = Object.entries(scores).sort((a, b) => b[1] - a[1])[0];
  if (best && best[1] > 0) return best[0];

  return fallbackLang || 'kanglish';
}

export function parseAddressComponents(text) {
  const raw = String(text || '').trim();
  if (!raw) return null;

  const pincodeMatch = raw.match(/\b([1-9]\d{5})\b/);
  const pincode = pincodeMatch ? pincodeMatch[1] : '';

  const villageMatch = raw.match(
    /([A-Za-z0-9\s]+?)\s+(?:village|grama)\b/i
  );
  const postMatch = raw.match(
    /(?:,\s*|\b)([A-Za-z0-9\s]+?)\s+(?:post|po)\b/i
  );
  const areaCueMatch = raw.match(
    /(?:location|area|address|from|at|in|live\s+in|rehta(?:\s+hu)?|iddini|untanu|iruken)\s+([A-Za-z0-9\s,.-]{3,60})/i
  );

  let village = villageMatch ? villageMatch[1].trim() : '';
  let post = postMatch ? postMatch[1].trim() : '';

  // Clean leading connector words from village/post
  village = village.replace(/^(?:at|in|from|area|location)\s+/i, '').trim();
  post = post.replace(/^(?:at|in|from|village|,)\s+/i, '').trim();

  if (!village && areaCueMatch) {
    village = areaCueMatch[1]
      .replace(/\b(me|mein|lo|la|dalli|alli|rehta|hu|hoon|iddini|untanu|iruken)\b/gi, '')
      .replace(/\b[1-9]\d{5}\b/, '')
      .split(',')[0]
      .trim();
  }

  // Fallback: if comma-separated address without explicit "village"/"post" keywords
  if (!village && raw.includes(',')) {
    const parts = raw.split(',').map((p) => p.trim()).filter(Boolean);
    if (parts[0] && !/^\d{6}$/.test(parts[0])) village = parts[0];
    if (!post && parts[1] && !/^\d{6}$/.test(parts[1])) post = parts[1];
  }

  const hasAddressSignal = Boolean(
    pincode ||
      village ||
      post ||
      /\b(from|village|post|nagar|layout|road|cross|halli|pura|pete|colony|ward|sector|block|location|area|address)\b/i.test(
        raw
      )
  );

  if (!hasAddressSignal) return null;

  return {
    fullAddress: raw,
    village: village || raw.split(',')[0].replace(/\b[1-9]\d{5}\b/, '').trim(),
    post,
    pincode
  };
}

export function extractFieldsFromSpeech(text, { role = 'WORKER', expectedField = null } = {}) {
  const raw = String(text || '').trim();
  const lower = raw.toLowerCase();
  const extracted = {};

  if (!raw) return extracted;

  // 1. Name
  const nameMatch = raw.match(
    /(?:nan\s+hesa?ru|nanna\s+hesa?ru|hesa?ru|mera\s+naam|naam|naa\s+peru|en\s+peru|peru|my\s+name\s+is|name\s+is|i\s+am(?!\s+from))\s+([A-Za-z\u0900-\u0CFF]{2,25})/i
  );
  if (nameMatch) {
    const candidate = nameMatch[1].trim();
    extracted.name = candidate.charAt(0).toUpperCase() + candidate.slice(1);
  } else if (
    expectedField === 'name' &&
    !/\d/.test(raw) &&
    raw.split(/\s+/).length <= 3 &&
    !SKILL_KEYWORDS.some((s) => s.pattern.test(raw))
  ) {
    const clean = raw.replace(/[^A-Za-z\s\u0900-\u0CFF]/g, '').trim();
    if (clean.length >= 2) {
      extracted.name = clean
        .split(/\s+/)
        .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
        .join(' ');
    }
  }

  // 2. Skill / Work / Service
  for (const item of SKILL_KEYWORDS) {
    if (item.pattern.test(lower)) {
      if (role === 'EMPLOYER') extracted.work = item.label;
      else if (role === 'SERVICE_PROVIDER') extracted.service = item.label;
      else extracted.skill = item.label;
      break;
    }
  }

  // 3. Phone (10-digit Indian mobile, handles spaces like "98765 43210")
  const digitsOnly = raw.replace(/[\s-]/g, '');
  const phoneMatch = digitsOnly.match(/(?:\+?91)?([6-9]\d{9})\b/);
  if (phoneMatch) {
    extracted.phone = phoneMatch[1];
  }

  // 4. Experience
  const expMatch = lower.match(
    /(\d+(?:\.\d+)?)\s*(?:varsha|varusham|saal|samvatsara|years?|yrs?)\b/
  );
  if (expMatch) {
    extracted.experience = `${expMatch[1]} years`;
  } else if (expectedField === 'experience') {
    const numMatch = lower.match(/\b(\d{1,2})\b/);
    if (numMatch) extracted.experience = `${numMatch[1]} years`;
    else if (/\b(fresher|new|illaa?|nahi|illa)\b/i.test(lower)) extracted.experience = 'Fresher';
  }

  // 5. Work Type (Daily / Contract / Both)
  if (/\b(eradu|dono|rendu|both)\b/i.test(lower)) {
    extracted.workType = 'Both';
  } else if (/\b(daily|dinada|roj|gig|roju)\b/i.test(lower)) {
    extracted.workType = 'Daily';
  } else if (/\b(contract|monthly|full\s*time|part\s*time)\b/i.test(lower)) {
    extracted.workType = 'Contract';
  }

  // 6. Employer Workers Count
  const workersMatch = lower.match(
    /(\d+)\s*(?:jan|jana|log|mandi|workers?|people|helpers?)\b/
  );
  if (workersMatch) {
    extracted.workers = workersMatch[1];
  } else if (expectedField === 'workers') {
    const numOnly = lower.match(/\b(\d{1,3})\b/);
    if (numOnly) extracted.workers = numOnly[1];
  }

  // 7. Date
  const dateMatch = raw.match(
    /\b((?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\s+\d{1,2}|\d{1,2}\s+(?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*|today|tomorrow|naale|kal|repu)\b/i
  );
  if (dateMatch) {
    extracted.date = dateMatch[1].trim();
  }

  // 8. Time Range (e.g. "9 AM inda 5 PM ge")
  const timeMatch = raw.match(
    /(\d{1,2}(?::\d{2})?\s*(?:am|pm)?)\s*(?:inda|to|-|se|nundi)\s*(\d{1,2}(?::\d{2})?\s*(?:am|pm)?)/i
  );
  if (timeMatch) {
    extracted.time = `${timeMatch[1].trim().toUpperCase()} - ${timeMatch[2].trim().toUpperCase()}`;
  }

  // 9. Payment / Price
  const payMatch = raw.match(
    /(?:₹|rs\.?|rupees?|rupaay)\s*(\d{2,6})|(\d{3,6})\s*(?:₹|rs\.?|rupees?|rupaay|per\s*day|per\s*job|daily)\b/i
  );
  if (payMatch) {
    const amt = payMatch[1] || payMatch[2];
    if (role === 'SERVICE_PROVIDER') extracted.price = `₹${amt}`;
    else extracted.payment = `₹${amt}`;
  } else if (expectedField === 'payment' || expectedField === 'price') {
    const amtOnly = lower.match(/\b(\d{2,6})\b/);
    if (amtOnly) {
      if (role === 'SERVICE_PROVIDER') extracted.price = `₹${amtOnly[1]}`;
      else extracted.payment = `₹${amtOnly[1]}`;
    }
  }

  // 10. Address / Location (multi-part parsing in one go)
  const parsedAddr = parseAddressComponents(raw);
  if (parsedAddr || expectedField === 'address' || expectedField === 'location') {
    const addrObj = parsedAddr || {
      fullAddress: raw,
      village: raw.split(',')[0].trim(),
      post: '',
      pincode: ''
    };
    if (role === 'EMPLOYER' && expectedField === 'location') {
      extracted.location = addrObj.village || addrObj.fullAddress;
    } else {
      extracted.address = addrObj.fullAddress;
      if (addrObj.village) extracted.village = addrObj.village;
      if (addrObj.post) extracted.post = addrObj.post;
      if (addrObj.pincode) extracted.pincode = addrObj.pincode;
      if (role === 'EMPLOYER' && !extracted.location && addrObj.village) {
        extracted.location = addrObj.village;
      }
    }
  }

  return extracted;
}

export function getNextMissingField(role, data) {
  const order = ROLE_FIELD_ORDER[role] || ROLE_FIELD_ORDER.WORKER;
  return order.find((f) => !data?.[f] || String(data[f]).trim() === '') || null;
}

export function buildAutoNextReply({
  lang = 'kanglish',
  role = 'WORKER',
  data = {},
  justFilled = {},
  nextField = null
}) {
  const name = data.name || '';
  const skillOrWork = data.skill || data.work || data.service || '';
  const greetName = name ? ` ${name}` : '';

  if (!nextField) {
    const doneReplies = {
      kanglish: `Aytu${greetName}! Nimma profile ready. Neevu apply maadbahudu.`,
      hinglish: `Ho gaya${greetName}! Aapka profile ready hai. Ab aap apply kar sakte ho.`,
      telugish: `Ayyindi${greetName}! Mee profile ready ga undi. Meeru apply cheyavachu.`,
      tamilish: `Mudinjiduchi${greetName}! Unga profile ready. Neenga apply pannalam.`,
      english: `All done${greetName}! Your profile is ready. You can apply now.`
    };
    return doneReplies[lang] || doneReplies.english;
  }

  const ackPrefix = (() => {
    if (justFilled.name && skillOrWork && nextField === 'address') {
      if (lang === 'kanglish') return `Sari ${name}. Nimage ${skillOrWork.toLowerCase()} kelasa beku, alva? `;
      if (lang === 'hinglish') return `Theek hai ${name}. Aapko ${skillOrWork} ka kaam chahiye, na? `;
      if (lang === 'telugish') return `Sare ${name}. Meeku ${skillOrWork} pani kavali, kada? `;
      if (lang === 'tamilish') return `Sari ${name}. Ungalukku ${skillOrWork} velai venum, illaya? `;
      return `Okay ${name}. You need ${skillOrWork} work. `;
    }
    if (justFilled.name && !skillOrWork && nextField === 'skill') {
      if (lang === 'kanglish') return `Sari ${name}. `;
      if (lang === 'hinglish') return `Theek hai ${name}. `;
      if (lang === 'telugish') return `Sare ${name}. `;
      if (lang === 'tamilish') return `Sari ${name}. `;
      return `Okay ${name}. `;
    }
    if (justFilled.address && nextField === 'experience') {
      if (lang === 'kanglish') return 'Olledu. ';
      if (lang === 'hinglish') return 'Accha. ';
      if (lang === 'telugish') return 'Bagundi. ';
      if (lang === 'tamilish') return 'Nallathu. ';
      return 'Good. ';
    }
    if (justFilled.experience) {
      if (lang === 'kanglish') return 'Olledu. ';
      if (lang === 'hinglish') return 'Badhiya. ';
      if (lang === 'telugish') return 'Super. ';
      if (lang === 'tamilish') return 'Super. ';
      return 'Great. ';
    }
    if (justFilled.phone) {
      return '';
    }
    return '';
  })();

  const questions = {
    name: {
      kanglish: 'Nimma hesru heli?',
      hinglish: 'Aapka naam kya hai?',
      telugish: 'Mee peru cheppandi?',
      tamilish: 'Unga peru sollunga?',
      english: 'What is your name?'
    },
    skill: {
      kanglish: 'Nimage yava kelasa beku?',
      hinglish: 'Aapko kaunsa kaam chahiye?',
      telugish: 'Meeku em pani kavali?',
      tamilish: 'Ungalukku enna velai venum?',
      english: 'What work do you need?'
    },
    work: {
      kanglish: 'Yava kelsa ge workers beku?',
      hinglish: 'Kis kaam ke liye workers chahiye?',
      telugish: 'Ye pani kosam workers kavali?',
      tamilish: 'Enna velai ku workers venum?',
      english: 'What type of work do you need workers for?'
    },
    service: {
      kanglish: 'Neevu yava service kodtira?',
      hinglish: 'Aap kaunsi service dete ho?',
      telugish: 'Meeru ye service istaru?',
      tamilish: 'Neenga enna service kodukkuringa?',
      english: 'What service do you provide?'
    },
    address: {
      kanglish: 'Nim address heli.',
      hinglish: 'Aapka address batayiye.',
      telugish: 'Mee address cheppandi.',
      tamilish: 'Unga address sollunga.',
      english: 'Please tell me your address.'
    },
    location: {
      kanglish: 'Kelsa yava area dalli ide?',
      hinglish: 'Kaam kis area mein hai?',
      telugish: 'Pani ye area lo undi?',
      tamilish: 'Velai entha area la iruku?',
      english: 'Which area is the work located in?'
    },
    experience: {
      kanglish: 'Nimage yestu varsha anubhava ide?',
      hinglish: 'Aapko kitne saal ka anubhav hai?',
      telugish: 'Meeku enni samvatsarala anubhavam undi?',
      tamilish: 'Ungalukku ethana varusham anubhavam iruku?',
      english: 'How many years of experience do you have?'
    },
    phone: {
      kanglish: 'Nimma phone number heli.',
      hinglish: 'Aapka phone number batayiye.',
      telugish: 'Mee phone number cheppandi.',
      tamilish: 'Unga phone number sollunga.',
      english: 'Please share your 10-digit phone number.'
    },
    workType: {
      kanglish: 'Daily kelsa beka, athava contract kelsa kuda maadtira?',
      hinglish: 'Daily kaam chahiye ya contract kaam bhi karoge?',
      telugish: 'Daily pani kavala, leda contract pani kuda chestara?',
      tamilish: 'Daily velai venuma, illa contract velai yum pannuvingala?',
      english: 'Do you want daily work, contract work, or both?'
    },
    workers: {
      kanglish: 'Eshtu jan workers beku?',
      hinglish: 'Kitne log chahiye?',
      telugish: 'Entha mandi workers kavali?',
      tamilish: 'Ethana aalu venum?',
      english: 'How many workers do you need?'
    },
    date: {
      kanglish: 'Yava date ge workers beku?',
      hinglish: 'Kis date ko workers chahiye?',
      telugish: 'Ye date ki workers kavali?',
      tamilish: 'Entha date ku workers venum?',
      english: 'On which date do you need the workers?'
    },
    time: {
      kanglish: 'Yava timing inda yava timing varege?',
      hinglish: 'Timing kya rahegi?',
      telugish: 'Timings enti?',
      tamilish: 'Timing enna?',
      english: 'What are the work timings?'
    },
    payment: {
      kanglish: 'Payment eshtu kodtira?',
      hinglish: 'Kitna payment doge?',
      telugish: 'Payment entha istaru?',
      tamilish: 'Evlo payment kodupinga?',
      english: 'How much payment are you offering?'
    },
    price: {
      kanglish: 'Nimma visiting charge eshtu?',
      hinglish: 'Aapka visiting charge kitna hai?',
      telugish: 'Mee visiting charge entha?',
      tamilish: 'Unga visiting charge evlo?',
      english: 'What is your service charge?'
    }
  };

  const qText = questions[nextField]?.[lang] || questions[nextField]?.english || 'Next detail please.';
  return `${ackPrefix}${qText}`;
}
