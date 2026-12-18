import React, { useState, useEffect } from 'react';
import { Home, Search, ClipboardList, MessageSquare, User, ShieldCheck, Bell } from 'lucide-react';
import { useLanguage } from '../context/LanguageContext';
import { useAuth } from '../context/AuthContext';
import { subscribeNotifications, isChatMessageNotification } from '../services/firestoreService';

export function AndroidBottomNav({ activeTab, onSelectTab }) {
  const { t } = useLanguage();
  const { activeRole, currentUser } = useAuth();
  const [unreadMessagesCount, setUnreadMessagesCount] = useState(0);
  const [unreadAllCount, setUnreadAllCount] = useState(0);

  const userId = currentUser?.uid || currentUser?.firebaseUid || currentUser?.id;

  useEffect(() => {
    if (!userId) {
      setUnreadMessagesCount(0);
      setUnreadAllCount(0);
      return;
    }
    const unsub = subscribeNotifications(userId, (list) => {
      const unreadAll = (list || []).filter((n) => !n?.read && !n?.isRead);
      const msgCount = unreadAll.filter((n) => isChatMessageNotification(n)).length;
      const activityCount = unreadAll.filter((n) => !isChatMessageNotification(n)).length;
      setUnreadAllCount(activityCount);
      setUnreadMessagesCount(msgCount);
    });
    return () => {
      if (typeof unsub === 'function') unsub();
    };
  }, [userId]);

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
          { id: 'messages', label: 'Chat', icon: MessageSquare },
          { id: 'profile', label: t('nav.profile'), icon: User },
        ]
      : activeRole === 'EMPLOYER'
      ? [
          { id: 'home', label: t('nav.home'), icon: Home },
          { id: 'notifications', label: 'Activity', icon: Bell },
          { id: 'activity', label: t('nav.myJobs'), icon: ClipboardList },
          { id: 'messages', label: 'Chat', icon: MessageSquare },
          { id: 'profile', label: t('nav.profile'), icon: User },
        ]
      : [
          { id: 'home', label: t('nav.home'), icon: Home },
          { id: 'find', label: t('nav.findWork'), icon: Search },
          { id: 'notifications', label: 'Activity', icon: Bell },
          { id: 'activity', label: t('nav.myJobs'), icon: ClipboardList },
          { id: 'messages', label: 'Chat', icon: MessageSquare },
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
              className={`relative p-1 rounded-xl transition-all ${
                isActive ? 'bg-green-100 text-green-700' : 'bg-transparent'
              }`}
            >
              <Icon size={20} strokeWidth={isActive ? 2.5 : 2} />
              {item.id === 'notifications' && unreadAllCount > 0 && (
                <span className="absolute -top-1 -right-1.5 min-w-[16px] h-4 px-1 bg-red-600 text-white text-[9px] font-black rounded-full flex items-center justify-center">
                  {unreadAllCount > 9 ? '9+' : unreadAllCount}
                </span>
              )}
              {item.id === 'messages' && unreadMessagesCount > 0 && (
                <span className="absolute -top-1 -right-1.5 min-w-[16px] h-4 px-1 bg-red-600 text-white text-[9px] font-black rounded-full flex items-center justify-center">
                  {unreadMessagesCount > 9 ? '9+' : unreadMessagesCount}
                </span>
              )}
            </div>
            <span className="text-[10px] mt-0.5 tracking-tight truncate max-w-[75px] text-center">
              {item.id === 'notifications' && unreadAllCount > 0
                ? `${item.label} (${unreadAllCount})`
                : item.id === 'messages' && unreadMessagesCount > 0
                ? `${item.label} (${unreadMessagesCount})`
                : item.label}
            </span>
          </button>
        );
      })}
    </nav>
  );
}

