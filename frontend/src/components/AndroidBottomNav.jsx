import React from 'react';
import { Home, Search, ClipboardList, MessageSquare, User, ShieldCheck } from 'lucide-react';
import { useLanguage } from '../context/LanguageContext';
import { useAuth } from '../context/AuthContext';

export function AndroidBottomNav({ activeTab, onSelectTab }) {
  const { t } = useLanguage();
  const { activeRole, currentUser } = useAuth();

  const getFindLabel = () => {
    if (activeRole === 'WORKER') return t('nav.findWork');
    if (activeRole === 'EMPLOYER') return t('nav.workers');
    if (activeRole === 'CUSTOMER') return t('nav.services');
    if (activeRole === 'SERVICE_PROVIDER') return 'Service Bookings';
    return t('nav.findWork');
  };

  const navItems =
    activeRole === 'SERVICE_PROVIDER' || activeRole === 'CUSTOMER'
      ? [
          { id: 'home', label: t('nav.home'), icon: Home },
          { id: 'find', label: getFindLabel(), icon: Search },
          { id: 'messages', label: t('nav.messages'), icon: MessageSquare },
          { id: 'profile', label: t('nav.profile'), icon: User },
        ]
      : [
          { id: 'home', label: t('nav.home'), icon: Home },
          { id: 'find', label: getFindLabel(), icon: Search },
          { id: 'activity', label: t('nav.myJobs'), icon: ClipboardList },
          { id: 'messages', label: t('nav.messages'), icon: MessageSquare },
          { id: 'profile', label: t('nav.profile'), icon: User },
        ];

  if (currentUser?.roles?.includes('ADMIN') || activeRole === 'ADMIN') {
    navItems.push({ id: 'admin', label: t('nav.admin'), icon: ShieldCheck });
  }

  return (
    <nav className="bg-white border-t border-slate-200 px-2 py-1.5 flex items-center justify-around sticky bottom-0 z-40 shadow-md">
      {navItems.map((item) => {
        const Icon = item.icon;
        const isActive = activeTab === item.id;
        return (
          <button
            key={item.id}
            onClick={() => onSelectTab(item.id)}
            className={`flex flex-col items-center justify-center flex-1 py-1 transition-all rounded-xl ${
              isActive
                ? 'text-green-700 font-bold scale-105'
                : 'text-slate-500 hover:text-slate-800 font-medium'
            }`}
          >
            <div
              className={`p-1 rounded-xl transition-all ${
                isActive ? 'bg-green-100 text-green-700' : 'bg-transparent'
              }`}
            >
              <Icon size={20} strokeWidth={isActive ? 2.5 : 2} />
            </div>
            <span className="text-[10px] mt-0.5 tracking-tight truncate max-w-[65px] text-center">
              {item.label}
            </span>
          </button>
        );
      })}
    </nav>
  );
}

