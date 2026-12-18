import React, { useState, useEffect } from 'react';
import {
  Bell,
  ChevronLeft,
  CheckCheck,
  Briefcase,
  Wrench,
  CheckCircle2,
  MessageSquare,
  RefreshCw,
  ArrowRight
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import {
  subscribeNotifications,
  fetchUserNotifications,
  markNotificationRead,
  markActivityNotificationsRead,
  isChatMessageNotification,
  resolveNotificationDeepLink
} from '../../services/firestoreService';

export function NotificationsScreen({ onBack, onNavigate }) {
  const { currentUser } = useAuth();
  const userId = currentUser?.uid || currentUser?.firebaseUid || currentUser?.id;
  const [notifications, setNotifications] = useState([]);
  const [refreshing, setRefreshing] = useState(false);
  const [navigatingId, setNavigatingId] = useState(null);
  const [toastMsg, setToastMsg] = useState('');

  useEffect(() => {
    const unsub = subscribeNotifications(userId, setNotifications);
    return () => unsub();
  }, [userId]);

  const handleRefresh = async () => {
    if (!userId) return;
    try {
      setRefreshing(true);
      const fresh = await fetchUserNotifications(userId);
      setNotifications(fresh);
    } catch (err) {
      console.warn('Refresh notifications error:', err?.message || err);
    } finally {
      setRefreshing(false);
    }
  };

  const handleNotificationClick = async (n) => {
    const id = n.notificationId || n.id;
    const isUnread = !n.read && !n.isRead;
    if (isUnread) {
      setNotifications((prev) =>
        prev.map((item) =>
          (item.notificationId || item.id) === id
            ? { ...item, read: true, isRead: true }
            : item
        )
      );
      markNotificationRead(id).catch(() => {});
    }

    try {
      setNavigatingId(id);
      setToastMsg('');
      const route = await resolveNotificationDeepLink(n, userId);
      if (route.kind === 'general') {
        setToastMsg('Job not found / may have been deleted');
        return;
      }
      if (onNavigate) {
        onNavigate(route);
      }
    } catch (err) {
      setToastMsg(err?.message || 'Could not open notification');
    } finally {
      setNavigatingId(null);
    }
  };

  const activityNotifications = notifications.filter((n) => !isChatMessageNotification(n));
  const unreadCount = activityNotifications.filter((n) => !n.read && !n.isRead).length;

  return (
    <div className="flex-1 flex flex-col p-4 bg-slate-50 overflow-y-auto pb-12">
      <div className="flex items-center justify-between mb-3 pb-2 border-b border-slate-200">
        <div className="flex items-center gap-2">
          <button onClick={onBack} className="p-1.5 hover:bg-slate-200 rounded-lg">
            <ChevronLeft size={20} />
          </button>
          <div>
            <h2 className="font-black text-base text-slate-900">
              Activity {unreadCount > 0 ? `(${unreadCount})` : ''}
            </h2>
            <p className="text-[11px] text-slate-500">Tap any activity to view details</p>
          </div>
        </div>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={handleRefresh}
            disabled={refreshing}
            title="Refresh notifications"
            className="p-2 bg-white border border-slate-200 hover:bg-slate-100 text-slate-600 rounded-xl"
          >
            <RefreshCw size={14} className={refreshing ? 'animate-spin' : ''} />
          </button>

          {unreadCount > 0 && (
            <button
              type="button"
              onClick={() => markActivityNotificationsRead(userId)}
              className="px-3 py-1.5 bg-blue-50 text-blue-700 border border-blue-200 rounded-xl text-xs font-bold flex items-center gap-1"
            >
              <CheckCheck size={14} /> Mark all read
            </button>
          )}
        </div>
      </div>

      {toastMsg && (
        <div className="mb-3 p-3 bg-amber-50 border border-amber-200 text-amber-800 rounded-xl text-xs font-bold">
          {toastMsg}
        </div>
      )}

      {activityNotifications.length === 0 ? (
        <div className="bg-white rounded-2xl p-8 text-center border border-slate-200 space-y-2 mt-4">
          <Bell size={32} className="mx-auto text-slate-300" />
          <p className="font-bold text-sm text-slate-700">No activity yet</p>
          <p className="text-xs text-slate-500">
            Updates on job applications and service bookings will appear here.
          </p>
        </div>
      ) : (
        <div className="space-y-2.5">
          {activityNotifications.map((n) => {
            const id = n.notificationId || n.id;
            const isUnread = !n.read && !n.isRead;
            const typeLower = String(n.type || '').toLowerCase();
            const isMsg = typeLower === 'new_message' || Boolean(n.chatId);
            const isJob = typeLower.includes('job') || typeLower.includes('application');
            const isBooking = typeLower.includes('booking');
            const isBusy = navigatingId === id;

            return (
              <button
                key={id}
                type="button"
                onClick={() => handleNotificationClick(n)}
                className={`w-full text-left p-3.5 rounded-2xl border transition-all flex items-center gap-3 cursor-pointer hover:border-blue-300 active:scale-[0.99] ${
                  isUnread
                    ? 'bg-blue-50/80 border-blue-200 shadow-sm'
                    : 'bg-white border-slate-200'
                }`}
              >
                <div
                  className={`p-2 rounded-xl shrink-0 ${
                    isMsg
                      ? 'bg-indigo-100 text-indigo-700'
                      : isJob
                      ? 'bg-emerald-100 text-emerald-700'
                      : isBooking
                      ? 'bg-amber-100 text-amber-700'
                      : 'bg-blue-100 text-blue-700'
                  }`}
                >
                  {isMsg ? (
                    <MessageSquare size={16} />
                  ) : isJob ? (
                    <Briefcase size={16} />
                  ) : isBooking ? (
                    <Wrench size={16} />
                  ) : (
                    <CheckCircle2 size={16} />
                  )}
                </div>
                <div className="flex-1 min-w-0">
                  <p className={`text-xs ${isUnread ? 'text-slate-900 font-bold' : 'text-slate-700 font-medium'}`}>
                    {n.message}
                  </p>
                  {n.createdAtIso && (
                    <span className="text-[10px] text-slate-400 mt-1 block">
                      {new Date(n.createdAtIso).toLocaleString()}
                    </span>
                  )}
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  {isUnread && <span className="w-2.5 h-2.5 rounded-full bg-blue-600" />}
                  <span className="inline-flex items-center gap-0.5 text-[11px] font-black text-blue-600">
                    {isBusy ? '...' : 'View'} <ArrowRight size={12} />
                  </span>
                </div>
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
