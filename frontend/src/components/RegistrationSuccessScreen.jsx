import React from 'react';
import { CheckCircle2, Briefcase, Home } from 'lucide-react';
import { useLanguage } from '../context/LanguageContext';

export function RegistrationSuccessScreen({ workerType, onViewJobs, onGoHome }) {
  const { t } = useLanguage();

  const roleBadge =
    workerType === 'part_full_time'
      ? 'Part / Full Time Worker'
      : workerType === 'service_provider'
      ? 'Service Provider'
      : 'Gig Worker';

  return (
    <div className="flex-1 flex flex-col p-6 bg-white justify-between overflow-y-auto animate-fadeIn">
      <div className="flex-1 flex flex-col items-center justify-center text-center px-2">
        {/* Big Green Tick */}
        <div className="w-24 h-24 rounded-full bg-emerald-100 border-4 border-emerald-200 text-emerald-600 flex items-center justify-center mb-5 shadow-lg shadow-emerald-100">
          <CheckCircle2 size={54} strokeWidth={2.5} />
        </div>

        <span className="text-[11px] font-extrabold text-emerald-800 bg-emerald-100 px-3 py-1 rounded-full uppercase tracking-wider mb-3">
          {roleBadge}
        </span>

        {/* Title */}
        <h2 className="text-2xl font-black text-slate-900 leading-snug">
          {t('forms.profileCreatedSuccessTitle') || 'You have successfully created your profile'}
        </h2>

        {/* Subtitle */}
        <p className="text-sm text-slate-500 mt-2 max-w-xs leading-relaxed">
          {t('forms.profileCreatedSuccessSubtitle') || 'Your profile is live. You can now view jobs.'}
        </p>
      </div>

      {/* 2 Action Buttons */}
      <div className="pt-6 space-y-3">
        <button
          type="button"
          onClick={onViewJobs}
          className="w-full py-4 bg-emerald-600 hover:bg-emerald-700 text-white font-extrabold rounded-2xl text-sm shadow-xl shadow-emerald-600/20 flex items-center justify-center gap-2 transition-all active:scale-95"
        >
          <Briefcase size={18} />
          <span>{t('forms.nowViewJobsBtn') || 'Now View the Jobs'}</span>
        </button>

        <button
          type="button"
          onClick={onGoHome}
          className="w-full py-3.5 bg-slate-100 hover:bg-slate-200 text-slate-800 border border-slate-300 font-extrabold rounded-2xl text-xs flex items-center justify-center gap-2 transition-all active:scale-95"
        >
          <Home size={16} />
          <span>{t('forms.goToHomeBtn') || 'Go to Home'}</span>
        </button>
      </div>
    </div>
  );
}
