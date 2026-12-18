import React, { createContext, useContext, useState, useEffect } from 'react';
import { translations } from '../i18n/translations';

const LanguageContext = createContext();

export const SUPPORTED_LANGUAGES = [
  { code: 'kn', name: 'ಕನ್ನಡ', label: 'Kannada (Primary)', nativeWelcome: 'ನಿಮ್ಮ ಭಾಷೆಯನ್ನು ಆಯ್ಕೆಮಾಡಿ' },
  { code: 'en', name: 'English', label: 'English', nativeWelcome: 'Select your preferred language' },
  { code: 'te', name: 'తెలుగు', label: 'Telugu', nativeWelcome: 'మీ భాషను ఎంచుకోండి' },
  { code: 'hi', name: 'हिन्दी', label: 'Hindi', nativeWelcome: 'अपनी भाषा चुनें' },
  { code: 'ta', name: 'தமிழ்', label: 'Tamil', nativeWelcome: 'உங்கள் மொழியைத் தேர்ந்தெடுக்கவும்' },
];

export function LanguageProvider({ children }) {
  // Check 'appLanguage' first as requested, fallback to 'localconnect_lang' or 'kn'
  const [currentLang, setCurrentLang] = useState(() => {
    return localStorage.getItem('appLanguage') || localStorage.getItem('localconnect_lang') || 'kn';
  });
  const [voiceEnabled, setVoiceEnabledState] = useState(() => {
    return localStorage.getItem('localconnect_voice_enabled') === 'true';
  });

  const setVoiceEnabled = (val) => {
    const boolVal = Boolean(val);
    localStorage.setItem('localconnect_voice_enabled', String(boolVal));
    setVoiceEnabledState(boolVal);
  };

  const toggleVoice = () => {
    setVoiceEnabled(!voiceEnabled);
  };

  const setLanguage = (langCode) => {
    if (!langCode) return;
    localStorage.setItem('appLanguage', langCode);
    localStorage.setItem('localconnect_lang', langCode);
    setCurrentLang(langCode);
    document.documentElement.lang = langCode;
  };

  useEffect(() => {
    const active = currentLang || 'kn';
    localStorage.setItem('appLanguage', active);
    localStorage.setItem('localconnect_lang', active);
    document.documentElement.lang = active;
  }, [currentLang]);

  // Nested translation helper: t('worker.dashboardTitle')
  const t = (path, fallback = '') => {
    const keys = path.split('.');
    const activeCode = currentLang || localStorage.getItem('appLanguage') || 'kn';
    let current = translations[activeCode] || translations.kn;

    for (const key of keys) {
      if (current && current[key] !== undefined) {
        current = current[key];
      } else {
        // Fallback to English, then Kannada, then fallback param
        let fallbackVal = translations.en;
        for (const fKey of keys) {
          if (fallbackVal && fallbackVal[fKey] !== undefined) {
            fallbackVal = fallbackVal[fKey];
          } else {
            fallbackVal = null;
            break;
          }
        }
        return fallbackVal || fallback || path;
      }
    }
    return current;
  };

  return (
    <LanguageContext.Provider
      value={{
        currentLang,
        setLanguage,
        t,
        languages: SUPPORTED_LANGUAGES,
        voiceEnabled,
        setVoiceEnabled,
        toggleVoice
      }}
    >
      {children}
    </LanguageContext.Provider>
  );
}

export function useLanguage() {
  const context = useContext(LanguageContext);
  if (!context) {
    throw new Error('useLanguage must be used within a LanguageProvider');
  }
  return context;
}

