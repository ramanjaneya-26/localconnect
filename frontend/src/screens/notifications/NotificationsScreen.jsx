import React, { useState, useEffect } from 'react';
import { Bell, ChevronLeft, CheckCheck, Briefcase, Wrench, CheckCircle2 } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import {
  subscribeNotifications,
  markNotificationRead,
  markAllNotificationsRead
} from '../../services/firestoreService';

export function NotificationsScreen({ onBack }) {
  const { currentUser } = useAuth();
  const userId = currentUser?.uid || currentUser?.firebaseUid || currentUser?.id;
  const [notifications, setNotifications] = useState([]);

  useEffect(() => {
    const unsub = subscribeNotifications(userId, setNotifications);
    return () => unsub();
  }, [userId]);

  const unreadCount = notifications.filter((n) => !n.read).length;

  return (
    <div className="flex-1 flex flex-col p-4 bg-slate-50 overflow-y-auto pb-12">
      <div className="flex items-center justify-between mb-3 pb-2 border-b border-slate-200">
        <div className="flex items-center gap-2">
          <button onClick={onBack} className="p-1.5 hover:bg-slate-200 rounded-lg">
            <ChevronLeft size={20} />
          </button>
          <div>
            <h2 className="font-black text-base text-slate-900">
              Notifications {unreadCount > 0 ? `(${unreadCount})` : ''}
            </h2>
            <p className="text-[11px] text-slate-500">Real-time updates from Firestore</p>
          </div>
        </div>

        {unreadCount > 0 && (
          <button
            type="button"
            onClick={() => markAllNotificationsRead(userId)}
            className="px-3 py-1.5 bg-blue-50 text-blue-700 border border-blue-200 rounded-xl text-xs font-bold flex items-center gap-1"
          >
            <CheckCheck size={14} /> Mark all read
          </button>
        )}
      </div>

      {notifications.length === 0 ? (
        <div className="bg-white rounded-2xl p-8 text-center border border-slate-200 space-y-2 mt-4">
          <Bell size={32} className="mx-auto text-slate-300" />
          <p className="font-bold text-sm text-slate-700">No notifications yet</p>
          <p className="text-xs text-slate-500">
            Updates on job applications and service bookings will appear here.
          </p>
        </div>
      ) : (
        <div className="space-y-2.5">
          {notifications.map((n) => {
            const id = n.notificationId || n.id;
            const isJob = (n.type || '').includes('JOB') || (n.type || '').includes('APPLICATION');
            const isBooking = (n.type || '').includes('BOOKING');
            return (
              <button
                key={id}
                type="button"
                onClick={() => !n.read && markNotificationRead(id)}
                className={`w-full text-left p-3.5 rounded-2xl border transition-all flex items-start gap-3 ${
                  n.read
                    ? 'bg-white border-slate-200'
                    : 'bg-blue-50/70 border-blue-200 shadow-sm'
                }`}
              >
                <div
                  className={`p-2 rounded-xl shrink-0 ${
                    isJob
                      ? 'bg-emerald-100 text-emerald-700'
                      : isBooking
                      ? 'bg-amber-100 text-amber-700'
                      : 'bg-blue-100 text-blue-700'
                  }`}
                >
                  {isJob ? <Briefcase size={16} /> : isBooking ? <Wrench size={16} /> : <CheckCircle2 size={16} />}
                </div>
                <div className="flex-1 min-w-0">
                  <p className={`text-xs ${n.read ? 'text-slate-700 font-medium' : 'text-slate-900 font-bold'}`}>
                    {n.message}
                  </p>
                  {n.createdAtIso && (
                    <span className="text-[10px] text-slate-400 mt-1 block">
                      {new Date(n.createdAtIso).toLocaleString()}
                    </span>
                  )}
                </div>
                {!n.read && <span className="w-2.5 h-2.5 rounded-full bg-blue-600 shrink-0 mt-1" />}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
