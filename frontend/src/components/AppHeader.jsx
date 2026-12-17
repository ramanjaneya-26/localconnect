import React, { useState, useEffect } from 'react';
import { MapPin, Globe, ArrowLeftRight, Bell, Mic, ArrowLeft } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useLanguage } from '../context/LanguageContext';
import { subscribeNotifications, getWorkerStats } from '../services/firestoreService';
import { NewUserBadge } from './NewUserBadge';

export function AppHeader({
  onOpenLocationModal,
  onOpenLanguageModal,
  onOpenDemoSwitcher,
  onOpenNotifications,
  onOpenProfile,
  showBack = false,
  onBack
}) {
  const { currentUser, activeRole, switchRole, currentGps } = useAuth();
  const { currentLang, t, voiceEnabled, toggleVoice } = useLanguage();
  const [unreadCount, setUnreadCount] = useState(0);
  const [avatarLoadError, setAvatarLoadError] = useState(false);
  const [completedCount, setCompletedCount] = useState(0);

  const avatarPhoto = currentUser?.profilePhoto || currentUser?.photoUrl || '';
  const avatarInitial = (currentUser?.fullName || currentUser?.name || 'U').trim().charAt(0).toUpperCase();
  const unifiedCompletedCount = Math.max(0, Number(currentUser?.completedCount || 0), completedCount);

  useEffect(() => {
    setAvatarLoadError(false);
  }, [avatarPhoto]);

  const userId = currentUser?.uid || currentUser?.firebaseUid || currentUser?.id;

  useEffect(() => {
    if (!userId) {
      setUnreadCount(0);
      setCompletedCount(0);
      return;
    }
    getWorkerStats(userId)
      .then((st) => setCompletedCount(Number(st?.totalCompleted || 0)))
      .catch(() => setCompletedCount(0));
    const unsub = subscribeNotifications(userId, (list) => {
      setUnreadCount(list.filter((n) => !n.read).length);
    });
    return () => unsub();
  }, [userId]);

  const getRoleBadge = (role) => {
    switch (role) {
      case 'WORKER':
        return { label: t('header.roles.WORKER'), bg: 'bg-emerald-100 text-emerald-800 border-emerald-300' };
      case 'EMPLOYER':
        return { label: t('header.roles.EMPLOYER'), bg: 'bg-blue-100 text-blue-800 border-blue-300' };
      case 'CUSTOMER':
        return { label: t('header.roles.CUSTOMER'), bg: 'bg-amber-100 text-amber-800 border-amber-300' };
      case 'SERVICE_PROVIDER':
        return { label: t('header.roles.SERVICE_PROVIDER'), bg: 'bg-purple-100 text-purple-800 border-purple-300' };
      case 'ADMIN':
        return { label: t('header.roles.ADMIN'), bg: 'bg-rose-100 text-rose-800 border-rose-300' };
      default:
        return { label: role || t('header.roles.WORKER'), bg: 'bg-emerald-100 text-emerald-800 border-emerald-300' };
    }
  };

  const badge = getRoleBadge(activeRole);

  return (
    <header className="bg-white border-b border-slate-200 sticky top-0 z-40 px-3 py-2.5 shadow-sm">
      <div className="flex items-center justify-between gap-2">
        {/* Back Button (all inner pages) + Brand & GPS Location */}
        <div className="flex items-center gap-2 min-w-0">
          {showBack && onBack && (
            <button
              type="button"
              onClick={onBack}
              className="min-w-[44px] min-h-[44px] rounded-xl bg-slate-100 hover:bg-slate-200 active:scale-95 text-slate-800 flex items-center justify-center border border-slate-200 shrink-0"
              title="Back"
            >
              <ArrowLeft size={20} />
            </button>
          )}
          <div className="flex flex-col min-w-0">
          <div className="flex items-center gap-1.5">
            <span className="font-extrabold text-green-700 text-lg tracking-tight">LocalConnect</span>
            <span className="text-[11px] font-bold text-amber-600 bg-amber-50 px-1.5 py-0.5 rounded border border-amber-200">
              {t('header.brandCity')}
            </span>
          </div>

          <button
            onClick={onOpenLocationModal}
            className="flex items-center gap-1 text-[11px] text-slate-600 hover:text-green-700 font-medium text-left truncate max-w-[190px] mt-0.5"
            title="Click to change GPS location"
          >
            <MapPin size={12} className="text-red-500 shrink-0" />
            <span className="truncate">{currentGps?.address || 'Bangalore, Karnataka'}</span>
            <span className="text-[10px] text-green-600 font-bold underline">{t('header.change')}</span>
          </button>
          </div>
        </div>

        {/* Right Actions */}
        <div className="flex items-center gap-1.5">
          {/* Top Header Voice Button */}
          <button
            type="button"
            onClick={toggleVoice}
            className={`flex items-center gap-1 px-2 py-1 rounded-lg text-[11px] font-black border transition-all ${
              voiceEnabled
                ? 'bg-amber-400 text-slate-950 border-amber-500 shadow-xs'
                : 'bg-slate-100 hover:bg-slate-200 text-slate-700 border-slate-200'
            }`}
            title="Toggle AI Voice Assistant"
          >
            <Mic size={13} className={voiceEnabled ? 'animate-pulse text-red-600' : 'text-slate-600'} />
            <span>Voice: {voiceEnabled ? 'ON' : 'OFF'}</span>
          </button>

          {/* Notifications Bell */}
          <button
            onClick={onOpenNotifications}
            className="relative p-1.5 bg-slate-100 hover:bg-slate-200 text-slate-800 rounded-lg border border-slate-200"
            title="Notifications"
          >
            <Bell size={15} className="text-slate-700" />
            {unreadCount > 0 && (
              <span className="absolute -top-1 -right-1 min-w-[16px] h-4 px-1 bg-red-600 text-white text-[9px] font-black rounded-full flex items-center justify-center">
                {unreadCount > 9 ? '9+' : unreadCount}
              </span>
            )}
          </button>

          {/* Language Selector Button */}
          <button
            onClick={onOpenLanguageModal}
            className="flex items-center gap-1 px-2 py-1 bg-slate-100 hover:bg-slate-200 text-slate-800 rounded-lg text-xs font-bold transition-all border border-slate-200"
            title="Change Language"
          >
            <Globe size={13} className="text-green-600" />
            <span>{currentLang.toUpperCase()}</span>
          </button>

          {/* Quick Demo Switcher */}
          <button
            onClick={onOpenDemoSwitcher}
            className="flex items-center gap-1 px-2 py-1 bg-green-50 hover:bg-green-100 text-green-800 rounded-lg text-xs font-bold border border-green-200"
            title={t('header.role')}
          >
            <ArrowLeftRight size={13} />
            <span className="hidden sm:inline">{t('header.role')}</span>
          </button>

          {/* User Profile Avatar - Clickable to open My Profile */}
          <button
            type="button"
            onClick={onOpenProfile}
            title="View My Profile"
            className="flex items-center rounded-full focus:outline-none focus:ring-2 focus:ring-green-500 cursor-pointer"
          >
            {avatarPhoto && !avatarLoadError ? (
              <img
                src={avatarPhoto}
                alt={currentUser?.fullName || 'Profile'}
                onError={() => setAvatarLoadError(true)}
                className="w-8 h-8 rounded-full object-cover border-2 border-green-600"
              />
            ) : (
              <div className="w-8 h-8 rounded-full bg-slate-200 text-slate-700 font-black text-xs flex items-center justify-center border-2 border-green-600">
                {avatarInitial}
              </div>
            )}
          </button>
        </div>
      </div>

      {/* Role Pill Banner + Multi-Role Switcher */}
      <div className="mt-2 flex items-center justify-between gap-2 text-xs pt-1.5 border-t border-slate-100">
        <div className="flex items-center gap-1.5 min-w-0">
          <span className="text-[11px] text-slate-500 shrink-0">{t('header.activeUser')}</span>
          <span className="font-bold text-slate-800 truncate">{currentUser?.fullName || 'User'}</span>
          <NewUserBadge completedCount={unifiedCompletedCount} compact showTrusted={false} />
        </div>
        {Array.isArray(currentUser?.roles) && currentUser.roles.length > 1 ? (
          <div className="flex items-center gap-1 flex-wrap justify-end">
            {currentUser.roles.map((r) => {
              const isAct = r === activeRole;
              return (
                <button
                  key={r}
                  type="button"
                  onClick={() => switchRole(r)}
                  className={`text-[10px] font-extrabold px-2 py-0.5 rounded-full border transition-all ${
                    isAct
                      ? 'bg-slate-900 text-white border-slate-900'
                      : 'bg-slate-100 text-slate-600 border-slate-200 hover:bg-slate-200'
                  }`}
                >
                  {r === 'SERVICE_PROVIDER' ? 'Service Provider' : r}
                </button>
              );
            })}
          </div>
        ) : (
          <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full border ${badge.bg}`}>
            {badge.label}
          </span>
        )}
      </div>
    </header>
  );
}

