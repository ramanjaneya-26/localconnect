import React, { useState, useEffect } from 'react';
import { ArrowRight, Check, ChevronDown, MapPin, Globe, ArrowLeft, AlertCircle } from 'lucide-react';
import { useLanguage } from '../context/LanguageContext';
import { translations } from '../i18n/translations';

const LANG_OPTIONS = [
  { code: 'kn', label: 'ಕನ್ನಡ' },
  { code: 'te', label: 'తెలుగు' },
  { code: 'ta', label: 'தமிழ்' },
  { code: 'hi', label: 'हिन्दी' },
  { code: 'en', label: 'English' }
];

// ==================== PAGE 4: CHOOSE SIDE (2 Cards) ====================
export function RoleSelectScreen({ onSelectSide, onBack }) {
  const { currentLang, setLanguage } = useLanguage();
  const activeLang = currentLang || localStorage.getItem('appLanguage') || 'kn';
  const pack = translations[activeLang]?.chooseSide || translations.en?.chooseSide || {};
  const tr = (key) => pack[key] || translations.en?.chooseSide?.[key] || key;

  const [selected, setSelected] = useState(null); // 'NEED_WORK' or 'NEED_WORKERS'
  const [isLangDropdownOpen, setIsLangDropdownOpen] = useState(false);

  const cards = [
    {
      id: 'NEED_WORK',
      emoji: '👷',
      titleKey: 'needWorkTitle',
      subKey: 'needWorkSub',
      color: 'from-emerald-500 to-emerald-600',
      bgLight: 'bg-emerald-50'
    },
    {
      id: 'NEED_WORKERS',
      emoji: '🏗️',
      titleKey: 'needWorkersTitle',
      subKey: 'needWorkersSub',
      color: 'from-blue-500 to-blue-600',
      bgLight: 'bg-blue-50'
    }
  ];

  return (
    <div className="flex-1 flex flex-col h-full bg-white">
      {/* TOP HEADER - Back + Location + Language Pill */}
      <div className="bg-gradient-to-r from-blue-700 to-blue-800 px-3 py-2.5 flex items-center justify-between gap-2 relative">
        <div className="flex items-center gap-2 min-w-0">
          {onBack && (
            <button
              type="button"
              onClick={onBack}
              className="min-h-[44px] px-2.5 rounded-xl bg-white/15 hover:bg-white/25 active:scale-95 text-white flex items-center gap-1 text-xs font-black shrink-0"
              title="Back to Language Selection"
            >
              <ArrowLeft size={18} />
              <span>Back</span>
            </button>
          )}
          <div className="flex items-center gap-1.5 text-white/90 text-xs truncate">
            <MapPin size={14} className="shrink-0" />
            <span className="truncate">Bangalore, Karnataka</span>
          </div>
        </div>
        <button
          onClick={() => setIsLangDropdownOpen(!isLangDropdownOpen)}
          className="flex items-center gap-1 bg-white/20 text-white px-3 py-1.5 rounded-full text-xs font-medium"
        >
          <Globe size={13} />
          <span>{LANG_OPTIONS.find(l => l.code === activeLang)?.label || 'ಕನ್ನಡ'}</span>
          <ChevronDown size={13} />
        </button>

        {/* Language Dropdown - instant switch on SAME sheet */}
        {isLangDropdownOpen && (
          <div className="absolute right-4 top-12 bg-white rounded-xl shadow-2xl border border-slate-200 z-50 overflow-hidden min-w-[160px]">
            {LANG_OPTIONS.map((item) => (
              <button
                key={item.code}
                onClick={() => { setLanguage(item.code); setIsLangDropdownOpen(false); }}
                className={`w-full text-left px-4 py-2.5 text-sm flex items-center justify-between hover:bg-blue-50 transition-colors ${
                  activeLang === item.code ? 'bg-blue-50 text-blue-700 font-bold' : 'text-slate-700'
                }`}
              >
                <span>{item.label}</span>
                {activeLang === item.code && <Check size={16} className="text-blue-600" />}
              </button>
            ))}
          </div>
        )}
      </div>

      {/* CONTENT */}
      <div className="flex-1 flex flex-col p-5 overflow-y-auto">
        {/* Title */}
        <div className="text-center mb-6">
          <h2 className="text-2xl font-black text-slate-900">{tr('heading')}</h2>
          <p className="text-sm text-slate-500 mt-1">{tr('subHeading')}</p>
        </div>

        {/* 2 Big Cards */}
        <div className="space-y-4 flex-1">
          {cards.map((card) => {
            const isSelected = selected === card.id;
            return (
              <button
                key={card.id}
                onClick={() => setSelected(card.id)}
                className={`w-full text-left p-5 rounded-2xl border-2 transition-all active:scale-[0.98] flex items-center gap-4 ${
                  isSelected
                    ? 'border-blue-500 bg-blue-50 shadow-lg shadow-blue-100'
                    : 'border-slate-200 bg-white hover:border-slate-300 shadow-sm'
                }`}
              >
                {/* Emoji Icon */}
                <div className={`w-16 h-16 rounded-2xl bg-gradient-to-br ${card.color} flex items-center justify-center text-3xl shrink-0 shadow-md`}>
                  {card.emoji}
                </div>

                {/* Text */}
                <div className="flex-1 min-w-0">
                  <h3 className="text-lg font-extrabold text-slate-900 leading-tight">
                    {tr(card.titleKey)}
                  </h3>
                  <p className="text-xs text-slate-500 mt-1 leading-relaxed">
                    {tr(card.subKey)}
                  </p>
                </div>

                {/* Selection indicator */}
                <div className="shrink-0">
                  {isSelected ? (
                    <div className="w-7 h-7 rounded-full bg-green-500 flex items-center justify-center">
                      <Check size={16} className="text-white" />
                    </div>
                  ) : (
                    <ArrowRight size={20} className="text-slate-400" />
                  )}
                </div>
              </button>
            );
          })}
        </div>

        {/* Continue Button */}
        <button
          onClick={() => {
            if (selected) {
              localStorage.setItem('selectedSide', selected);
              onSelectSide(selected);
            }
          }}
          disabled={!selected}
          className={`w-full py-4 rounded-2xl text-base font-bold mt-6 transition-all ${
            selected
              ? 'bg-gradient-to-r from-blue-600 to-blue-700 text-white shadow-lg shadow-blue-200 active:scale-[0.98]'
              : 'bg-slate-200 text-slate-400 cursor-not-allowed'
          }`}
        >
          {tr('continueBtn')} →
        </button>
      </div>
    </div>
  );
}

// ==================== PAGE 4: SUB-OPTIONS (Single-select radio) ====================
export function SubOptionsScreen({ side: propSide, onComplete, onBack }) {
  const side = propSide || localStorage.getItem('selectedSide') || 'NEED_WORKERS';
  const { currentLang, setLanguage } = useLanguage();
  const activeLang = currentLang || localStorage.getItem('appLanguage') || 'kn';
  const pack = translations[activeLang]?.subOptions || translations.en?.subOptions || {};
  const tr = (key) => pack[key] || translations.en?.subOptions?.[key] || key;

  const [selected, setSelected] = useState(null); // single value, not array
  const [error, setError] = useState('');
  const [isLangDropdownOpen, setIsLangDropdownOpen] = useState(false);

  // Define the 3 options based on which side user picked
  const workerOptions = [
    {
      id: 'GIG_WORK',
      emoji: '💰',
      titleKey: 'gigWorkTitle',
      subKey: 'gigWorkSub',
      color: 'from-amber-500 to-amber-600'
    },
    {
      id: 'PART_FULL_TIME',
      emoji: '🏭',
      titleKey: 'partTimeTitle',
      subKey: 'partTimeSub',
      color: 'from-indigo-500 to-indigo-600'
    },
    {
      id: 'OFFER_SERVICE',
      emoji: '🔧',
      titleKey: 'offerServiceTitle',
      subKey: 'offerServiceSub',
      color: 'from-purple-500 to-purple-600'
    }
  ];

  const employerOptions = [
    {
      id: 'HIRE_GIG',
      emoji: '👥',
      titleKey: 'hireGigTitle',
      subKey: 'hireGigSub',
      color: 'from-amber-500 to-amber-600'
    },
    {
      id: 'HIRE_FULL_TIME',
      emoji: '🏢',
      titleKey: 'hireFullTimeTitle',
      subKey: 'hireFullTimeSub',
      color: 'from-indigo-500 to-indigo-600'
    },
    {
      id: 'BOOK_SERVICE',
      emoji: '📱',
      titleKey: 'bookServiceTitle',
      subKey: 'bookServiceSub',
      color: 'from-teal-500 to-teal-600'
    }
  ];

  const options = side === 'NEED_WORK' ? workerOptions : employerOptions;

  const heading = side === 'NEED_WORK' ? tr('workerHeading') : tr('employerHeading');

  const handleContinue = () => {
    if (!selected) {
      setError('Please select one service');
      return;
    }
    setError('');
    localStorage.setItem('selectedSubOption', selected);
    // Determine role based on single selection
    let role = 'WORKER';
    if (side === 'NEED_WORK') {
      if (selected === 'OFFER_SERVICE') role = 'SERVICE_PROVIDER';
      else role = 'WORKER';
    } else {
      if (selected === 'BOOK_SERVICE') role = 'CUSTOMER';
      else role = 'EMPLOYER';
    }
    localStorage.setItem('selectedRole', role);
    localStorage.setItem('selectedSide', side);
    onComplete(role, selected);
  };

  return (
    <div className="flex-1 flex flex-col h-full bg-white">
      {/* TOP HEADER - Back + Location + Language Pill */}
      <div className="bg-gradient-to-r from-blue-700 to-blue-800 px-3 py-2.5 flex items-center justify-between gap-2 relative">
        <div className="flex items-center gap-2 min-w-0">
          {onBack && (
            <button
              type="button"
              onClick={onBack}
              className="min-h-[44px] px-2.5 rounded-xl bg-white/15 hover:bg-white/25 active:scale-95 text-white flex items-center gap-1 text-xs font-black shrink-0"
              title="Back to Language Selection"
            >
              <ArrowLeft size={18} />
              <span>Back</span>
            </button>
          )}
          <div className="flex items-center gap-1.5 text-white/90 text-xs truncate">
            <MapPin size={14} className="shrink-0" />
            <span className="truncate">Bangalore, Karnataka</span>
          </div>
        </div>
        <button
          onClick={() => setIsLangDropdownOpen(!isLangDropdownOpen)}
          className="flex items-center gap-1 bg-white/20 text-white px-3 py-1.5 rounded-full text-xs font-medium"
        >
          <Globe size={13} />
          <span>{LANG_OPTIONS.find(l => l.code === activeLang)?.label || 'ಕನ್ನಡ'}</span>
          <ChevronDown size={13} />
        </button>

        {isLangDropdownOpen && (
          <div className="absolute right-4 top-12 bg-white rounded-xl shadow-2xl border border-slate-200 z-50 overflow-hidden min-w-[160px]">
            {LANG_OPTIONS.map((item) => (
              <button
                key={item.code}
                onClick={() => { setLanguage(item.code); setIsLangDropdownOpen(false); }}
                className={`w-full text-left px-4 py-2.5 text-sm flex items-center justify-between hover:bg-blue-50 transition-colors ${
                  activeLang === item.code ? 'bg-blue-50 text-blue-700 font-bold' : 'text-slate-700'
                }`}
              >
                <span>{item.label}</span>
                {activeLang === item.code && <Check size={16} className="text-blue-600" />}
              </button>
            ))}
          </div>
        )}
      </div>

      {/* CONTENT */}
      <div className="flex-1 flex flex-col p-5 overflow-y-auto">
        {/* Back Button */}
        <button
          onClick={onBack}
          className="flex items-center gap-1 text-blue-600 text-sm font-medium mb-3 self-start"
        >
          <ArrowLeft size={16} />
          <span>{tr('backBtn')}</span>
        </button>

        {/* Title */}
        <div className="text-center mb-5">
          <h2 className="text-xl font-black text-slate-900">{heading}</h2>
          <p className="text-xs text-slate-500 mt-1">{tr('selectOneLabel')}</p>
        </div>

        {/* 3 Option Cards - SINGLE SELECT RADIO */}
        <div className="space-y-3 flex-1">
          {options.map((opt) => {
            const isSelected = selected === opt.id;
            return (
              <button
                key={opt.id}
                type="button"
                onClick={() => {
                  setSelected(opt.id);
                  if (error) setError('');
                }}
                className={`w-full text-left p-4 rounded-2xl border-2 transition-all active:scale-[0.98] flex items-center gap-3 ${
                  isSelected
                    ? 'border-blue-500 bg-blue-50 shadow-md shadow-blue-100'
                    : 'border-slate-200 bg-white hover:border-slate-300 shadow-sm'
                }`}
              >
                {/* Radio Circle */}
                <div className={`w-6 h-6 rounded-full border-2 flex items-center justify-center shrink-0 bg-white transition-all ${
                  isSelected
                    ? 'border-blue-600'
                    : 'border-slate-300'
                }`}>
                  {isSelected && <div className="w-3 h-3 rounded-full bg-blue-600" />}
                </div>

                {/* Emoji Icon */}
                <div className={`w-12 h-12 rounded-xl bg-gradient-to-br ${opt.color} flex items-center justify-center text-2xl shrink-0 shadow`}>
                  {opt.emoji}
                </div>

                {/* Text */}
                <div className="flex-1 min-w-0">
                  <h3 className="text-base font-extrabold text-slate-900 leading-tight">
                    {tr(opt.titleKey)}
                  </h3>
                  <p className="text-[11px] text-slate-500 mt-0.5 leading-relaxed">
                    {tr(opt.subKey)}
                  </p>
                </div>
              </button>
            );
          })}
        </div>

        {/* Error Message */}
        {error && (
          <div className="mt-4 p-3 bg-red-50 border border-red-200 text-red-600 rounded-xl text-xs font-bold text-center flex items-center justify-center gap-1.5">
            <AlertCircle size={16} className="text-red-500 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        {/* Continue Button */}
        <button
          type="button"
          onClick={handleContinue}
          className="w-full py-4 rounded-2xl text-base font-bold mt-5 transition-all bg-gradient-to-r from-blue-600 to-blue-700 text-white shadow-lg shadow-blue-200 active:scale-[0.98]"
        >
          {tr('continueBtn')} →
        </button>
      </div>
    </div>
  );
}
