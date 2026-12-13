import React from 'react';
import { Globe, ChevronRight, X } from 'lucide-react';
import { useLanguage } from '../context/LanguageContext';

export function LanguageModal({ isOpen, onClose }) {
  const { currentLang, setLanguage } = useLanguage();

  if (!isOpen) return null;

  const languageOptions = [
    {
      number: '1',
      code: 'kn',
      native: 'ಕನ್ನಡ',
      english: 'Kannada',
      bgClass: 'bg-yellow-400 hover:bg-yellow-300 text-slate-950 border-yellow-500',
      arrowColor: 'text-slate-950'
    },
    {
      number: '2',
      code: 'te',
      native: 'తెలుగు',
      english: 'Telugu',
      bgClass: 'bg-blue-600 hover:bg-blue-500 text-white border-blue-700',
      arrowColor: 'text-white'
    },
    {
      number: '3',
      code: 'ta',
      native: 'தமிழ்',
      english: 'Tamil',
      bgClass: 'bg-orange-500 hover:bg-orange-400 text-white border-orange-600',
      arrowColor: 'text-white'
    },
    {
      number: '4',
      code: 'hi',
      native: 'हिन्दी',
      english: 'Hindi',
      bgClass: 'bg-purple-600 hover:bg-purple-500 text-white border-purple-700',
      arrowColor: 'text-white'
    },
    {
      number: '5',
      code: 'en',
      native: 'English',
      english: 'English',
      bgClass: 'bg-green-600 hover:bg-green-500 text-white border-green-700',
      arrowColor: 'text-white'
    }
  ];

  return (
    <div className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4 backdrop-blur-sm animate-fadeIn">
      <div className="bg-white rounded-3xl w-full max-w-sm overflow-hidden shadow-2xl border border-slate-200">
        <div className="bg-blue-600 px-5 py-4 text-white flex items-center justify-between">
          <div>
            <h3 className="font-black text-base">ಭಾಷೆ ಆರಿಸಿ • Select Language</h3>
            <p className="text-[11px] text-blue-100 font-semibold">LocalConnect • Work Near You</p>
          </div>
          <button onClick={onClose} className="p-1 hover:bg-blue-700 rounded-full">
            <X size={20} />
          </button>
        </div>

        <div className="p-4 space-y-2.5">
          {languageOptions.map((item) => (
            <button
              key={item.code}
              onClick={() => {
                setLanguage(item.code);
                onClose();
              }}
              className={`w-full py-3 px-3.5 rounded-2xl border-2 flex items-center justify-between shadow-sm transition-all active:scale-[0.98] ${item.bgClass}`}
            >
              <div className="w-9 h-9 rounded-full bg-black text-white flex items-center justify-center font-black text-base shrink-0">
                {item.number}
              </div>

              <div className="flex-1 text-center px-2">
                <span className="text-lg font-black block leading-tight">
                  {item.native}
                </span>
                {item.native !== item.english && (
                  <span className="text-[11px] font-bold block opacity-90">
                    {item.english}
                  </span>
                )}
              </div>

              <div className={`shrink-0 ${item.arrowColor}`}>
                <ChevronRight size={22} strokeWidth={3} />
              </div>
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
