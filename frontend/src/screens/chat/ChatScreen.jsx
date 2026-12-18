import React, { useState, useEffect, useMemo } from 'react';
import { Send, ShieldAlert, MessageSquare, ChevronLeft, CheckCircle2, User } from 'lucide-react';
import { doc, getDoc, onSnapshot, setDoc, serverTimestamp } from 'firebase/firestore';
import { db } from '../../firebase';
import { useAuth } from '../../context/AuthContext';
import { useLanguage } from '../../context/LanguageContext';
import { WorkOtpChatCard } from '../../components/WorkOtpChatCard';
import { ClickableMapLocation, GetDirectionsButton } from '../../components/ClickableMapLocation';
import {
  subscribeUserChatThreads,
  subscribeThreadMessages,
  sendThreadMessage,
  markThreadAsRead,
  subscribeNotifications,
  isChatMessageNotification,
  getApplicationForChatThread,
  saveWorkerProfile
} from '../../services/firestoreService';
import { confirmPaymentByWorker } from '../../services/paymentService';

function formatDmTimeShort(iso) {
  if (!iso) return '';
  const ts = new Date(iso).getTime();
  if (Number.isNaN(ts)) return '';
  const diffSec = Math.max(0, Math.floor((Date.now() - ts) / 1000));
  if (diffSec < 60) return 'now';
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin}m`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr}h`;
  const diffDay = Math.floor(diffHr / 24);
  if (diffDay === 1) return 'yesterday';
  return `${diffDay}d`;
}

export function ChatScreen({ initialThread = null, onClearInitialThread }) {
  const { currentUser } = useAuth();
  const { currentLang } = useLanguage();
  const isKn = currentLang === 'kn';

  const currentUserId = String(currentUser?.uid || currentUser?.firebaseUid || currentUser?.id || '');
  const currentUserName = currentUser?.fullName || currentUser?.name || 'User';

  const [threads, setThreads] = useState([]);
  const [loadingThreads, setLoadingThreads] = useState(true);
  const [activeThread, setActiveThread] = useState(initialThread || null);
  const [unreadThreadIds, setUnreadThreadIds] = useState(new Set());
  const [userPhotos, setUserPhotos] = useState({});
  const [messages, setMessages] = useState([]);
  const [threadApp, setThreadApp] = useState(null);
  const [threadJob, setThreadJob] = useState(null);
  const [inputText, setInputText] = useState('');
  const [sending, setSending] = useState(false);

  useEffect(() => {
    if (initialThread) {
      setActiveThread(initialThread);
    }
  }, [initialThread]);

  useEffect(() => {
    if (!currentUserId) {
      setThreads([]);
      setUnreadThreadIds(new Set());
      setLoadingThreads(false);
      return;
    }
    setLoadingThreads(true);
    const unsub = subscribeUserChatThreads(currentUserId, (list) => {
      setThreads(list);
      setLoadingThreads(false);
    });
    const unsubNotif = subscribeNotifications(currentUserId, (notifs) => {
      const ids = new Set();
      (notifs || []).forEach((n) => {
        if (n?.read || n?.isRead) return;
        if (!isChatMessageNotification(n)) return;
        const cid = n?.chatId || n?.relatedId;
        if (cid) ids.add(String(cid));
      });
      setUnreadThreadIds(ids);
    });
    return () => {
      unsub();
      if (typeof unsubNotif === 'function') unsubNotif();
    };
  }, [currentUserId]);

  useEffect(() => {
    const missingIds = new Set();
    threads.forEach((t) => {
      const otherId = String(t.employerId) === currentUserId ? String(t.workerId || '') : String(t.employerId || '');
      if (otherId && userPhotos[otherId] === undefined) {
        missingIds.add(otherId);
      }
    });
    if (missingIds.size === 0) return;
    missingIds.forEach((uid) => {
      getDoc(doc(db, 'users', uid))
        .then((snap) => {
          const d = snap.exists() ? snap.data() : {};
          const photo = d?.profilePhoto || d?.photoUrl || '';
          setUserPhotos((prev) => ({ ...prev, [uid]: photo }));
        })
        .catch(() => {
          setUserPhotos((prev) => ({ ...prev, [uid]: '' }));
        });
    });
  }, [threads, currentUserId, userPhotos]);

  useEffect(() => {
    const tid = activeThread?.threadId || activeThread?.id;
    if (!tid) {
      setMessages([]);
      setThreadApp(null);
      setThreadJob(null);
      return;
    }
    if (currentUserId) {
      markThreadAsRead(tid, currentUserId).catch(() => {});
    }
    const unsub = subscribeThreadMessages(tid, setMessages);
    let unsubApp = null;
    getApplicationForChatThread(activeThread)
      .then((res) => {
        if (!res?.application) return;
        setThreadApp(res.application);
        setThreadJob(res.job || null);
        const appId = res.application.applicationId || res.application.id;
        if (appId) {
          unsubApp = onSnapshot(doc(db, 'JobApplications', String(appId)), (snap) => {
            if (snap.exists()) {
              setThreadApp({ id: snap.id, ...snap.data() });
            }
          });
        }
      })
      .catch(() => {});

    return () => {
      unsub();
      if (unsubApp) unsubApp();
    };
  }, [activeThread?.threadId, activeThread?.id]);

  const getOtherPartyName = (thread) => {
    if (!thread) return 'User';
    if (String(thread.employerId) === currentUserId) {
      return thread.workerName || 'Worker';
    }
    return thread.employerName || 'Employer';
  };

  const handleBackToList = () => {
    setActiveThread(null);
    if (onClearInitialThread) onClearInitialThread();
  };

  const handleSendMessage = async (e) => {
    e.preventDefault();
    const tid = activeThread?.threadId || activeThread?.id;
    if (!inputText.trim() || !tid || !currentUserId) return;

    try {
      setSending(true);
      await sendThreadMessage({
        threadId: tid,
        senderId: currentUserId,
        senderName: currentUserName,
        text: inputText.trim()
      });
      setInputText('');
    } catch (err) {
      console.warn('Send message error:', err?.message || err);
    } finally {
      setSending(false);
    }
  };

  const sortedThreads = useMemo(() => {
    const isThreadUnread = (t) => {
      const tid = String(t?.threadId || t?.id || '');
      const unreadArr = Array.isArray(t?.unreadFor) ? t.unreadFor.map(String) : [];
      return unreadArr.includes(currentUserId) || unreadThreadIds.has(tid);
    };
    return [...threads].sort((a, b) => {
      const ua = isThreadUnread(a) ? 0 : 1;
      const ub = isThreadUnread(b) ? 0 : 1;
      if (ua !== ub) return ua - ub;
      const ta = new Date(a.lastMessageAt || 0).getTime() || 0;
      const tb = new Date(b.lastMessageAt || 0).getTime() || 0;
      return tb - ta;
    });
  }, [threads, currentUserId, unreadThreadIds]);

  // 1. Thread List View (Instagram DM style)
  if (!activeThread) {
    return (
      <div className="flex-1 flex flex-col bg-white h-full overflow-hidden">
        <div className="bg-white border-b border-slate-200 px-4 py-3 flex items-center justify-between">
          <h2 className="font-black text-base text-slate-900">
            {isKn ? 'ಚಾಟ್ (Chat)' : 'Chat'}
          </h2>
          <span className="text-xs font-bold text-slate-500">
            {threads.length} {threads.length === 1 ? 'Chat' : 'Chats'}
          </span>
        </div>

        <div className="flex-1 overflow-y-auto divide-y divide-slate-100">
          {loadingThreads ? (
            <div className="text-center py-12 text-xs text-slate-400">
              Loading chats...
            </div>
          ) : sortedThreads.length === 0 ? (
            <div className="p-8 text-center space-y-2 mt-4">
              <MessageSquare size={32} className="mx-auto text-slate-300" />
              <p className="font-black text-sm text-slate-700">
                {isKn ? 'ಇನ್ನೂ ಯಾವುದೇ ಸಂದೇಶಗಳಿಲ್ಲ' : 'No messages yet'}
              </p>
              <p className="text-xs text-slate-500">
                Chats appear here automatically when a worker is accepted for a job.
              </p>
            </div>
          ) : (
            sortedThreads.map((thread) => {
              const otherName = getOtherPartyName(thread);
              const otherId = String(thread.employerId) === currentUserId ? String(thread.workerId || '') : String(thread.employerId || '');
              const otherPhoto = userPhotos[otherId] || '';
              const tid = String(thread.threadId || thread.id);
              const unreadArr = Array.isArray(thread.unreadFor) ? thread.unreadFor.map(String) : [];
              const isUnread = unreadArr.includes(currentUserId) || unreadThreadIds.has(tid);
              const timeShort = formatDmTimeShort(thread.lastMessageAt);
              const seenShort = formatDmTimeShort(thread.seenAt || thread.lastMessageAt);

              return (
                <button
                  key={tid}
                  type="button"
                  onClick={() => {
                    markThreadAsRead(tid, currentUserId).catch(() => {});
                    setActiveThread(thread);
                  }}
                  className="w-full text-left bg-white px-4 py-3 hover:bg-slate-50 active:bg-slate-100 transition-colors flex items-center gap-3"
                >
                  {otherPhoto ? (
                    <img
                      src={otherPhoto}
                      alt={otherName}
                      className="w-12 h-12 rounded-full object-cover border border-slate-200 shrink-0"
                    />
                  ) : (
                    <div className="w-12 h-12 rounded-full bg-slate-200 text-slate-500 flex items-center justify-center shrink-0">
                      <User size={22} />
                    </div>
                  )}

                  <div className="flex-1 min-w-0">
                    <h3 className={`text-sm text-slate-900 truncate ${isUnread ? 'font-black' : 'font-semibold'}`}>
                      {otherName}
                    </h3>
                    <p className={`text-xs truncate mt-0.5 ${isUnread ? 'font-bold text-slate-900' : 'text-slate-500'}`}>
                      {isUnread
                        ? `${thread.lastMessage || 'New message'}${timeShort ? ` • ${timeShort}` : ''}`
                        : thread.seenAt
                        ? `Seen ${seenShort === 'now' ? 'just now' : seenShort === 'yesterday' ? 'yesterday' : `${seenShort} ago`}`
                        : `${thread.lastMessage || 'Start conversation'}${timeShort ? ` • ${timeShort}` : ''}`}
                    </p>
                    <p className="text-[11px] text-slate-400 truncate mt-0.5">
                      {thread.jobTitle || 'Job'}
                    </p>
                  </div>

                  {isUnread && (
                    <span
                      className="w-2.5 h-2.5 rounded-full bg-blue-600 shrink-0"
                      aria-label="Unread message"
                    />
                  )}
                </button>
              );
            })
          )}
        </div>
      </div>
    );
  }

  const otherName = getOtherPartyName(activeThread);
  const isWorkerInThread = String(currentUserId) === String(activeThread.workerId || '');
  const appStatusLower = String(threadApp?.status || '').toLowerCase();
  const isOtpActive =
    Boolean(threadApp?.otp) &&
    threadApp?.otpStatus === 'active' &&
    appStatusLower === 'accepted';
  const isWorkCompleted = appStatusLower === 'completed';
  const isWorkStarted =
    !isWorkCompleted &&
    (threadApp?.otpStatus === 'verified' ||
      appStatusLower === 'started' ||
      appStatusLower === 'verified');

  // 2. Active Conversation View
  return (
    <div className="flex-1 flex flex-col bg-slate-100 h-full overflow-hidden">
      {/* Chat Top Banner */}
      <div className="bg-white border-b border-slate-200 px-3 py-3 flex items-center justify-between shadow-xs">
        <div className="flex items-center gap-2 min-w-0">
          <button
            type="button"
            onClick={handleBackToList}
            className="p-1.5 hover:bg-slate-100 rounded-lg text-slate-700 shrink-0"
          >
            <ChevronLeft size={20} />
          </button>
          <div className="w-10 h-10 rounded-full bg-green-100 text-green-800 font-extrabold flex items-center justify-center border shrink-0">
            {otherName.trim().charAt(0).toUpperCase()}
          </div>
          <div className="min-w-0">
            <h3 className="font-extrabold text-sm text-slate-900 leading-tight truncate">
              {otherName}
            </h3>
            <span className="text-[10px] text-slate-500 font-medium block truncate">
              {activeThread.jobTitle || 'Job Chat'}
            </span>
          </div>
        </div>
        <span className="text-[10px] font-bold text-green-700 bg-green-50 px-2 py-0.5 rounded-full border border-green-200 shrink-0">
          {isKn ? 'ದೃಢಪಟ್ಟ ಚಾಟ್' : 'Verified Chat'}
        </span>
      </div>

      {/* Safety Notice */}
      <div className="bg-amber-50 px-3 py-1.5 border-b border-amber-200 text-[10px] text-amber-900 flex items-center gap-1.5">
        <ShieldAlert size={14} className="text-amber-600 shrink-0" />
        <span>{isKn ? 'ಸುರಕ್ಷತೆಗಾಗಿ: ಪಾವತಿಗಳನ್ನು ಕೇವಲ LocalConnect ಅಪ್ಲಿಕೇಶನ್ ಮೂಲಕವೇ ಮಾಡಿ.' : 'For your safety: Make all payments only through the LocalConnect app.'}</span>
      </div>

      {/* Exact Meeting Point & Google Maps Directions */}
      {(threadJob?.location || threadJob?.workplaceAddress || threadJob?.latitude) && (
        <div className="bg-white px-3 py-2 border-b border-slate-200 flex items-center justify-between gap-2 text-xs">
          <div className="min-w-0 flex-1">
            <span className="text-[10px] font-black uppercase text-slate-400 block">Meeting Point</span>
            <ClickableMapLocation
              location={threadJob.workplaceAddress || threadJob.location || ''}
              latitude={threadJob.latitude ?? threadJob.lat}
              longitude={threadJob.longitude ?? threadJob.lng}
              fallback="Exact Pin"
              truncate
              className="font-bold text-xs"
            />
          </div>
          <GetDirectionsButton
            latitude={threadJob.latitude ?? threadJob.lat}
            longitude={threadJob.longitude ?? threadJob.lng}
            fallbackLocation={threadJob.workplaceAddress || threadJob.location || ''}
            label="Get Directions"
            className="shrink-0"
          />
        </div>
      )}

      {/* Messages Scroll Area */}
      <div className="flex-1 p-4 overflow-y-auto space-y-3">
        {/* Top Work-Day OTP Card (Worker ONLY, never shown to Employer) */}
        {isWorkerInThread && isOtpActive && (
          <WorkOtpChatCard
            otp={threadApp.otp}
            jobTitle={activeThread.jobTitle || threadJob?.title || 'Job'}
            workerPhone={threadApp?.workerPhone || currentUser?.mobileNumber || currentUser?.phone || ''}
            initialHasWhatsApp={currentUser?.hasWhatsApp !== undefined ? Boolean(currentUser.hasWhatsApp) : true}
            onChangeHasWhatsApp={(nextVal) => {
              if (!currentUserId) return;
              setDoc(doc(db, 'users', String(currentUserId)), { hasWhatsApp: nextVal, updatedAt: serverTimestamp() }, { merge: true }).catch(() => {});
              saveWorkerProfile(currentUserId, { hasWhatsApp: nextVal }).catch(() => {});
            }}
          />
        )}

        {isWorkStarted && (
          <div className="bg-emerald-50 border border-emerald-300 rounded-2xl p-3 flex items-center justify-center gap-2 text-emerald-800 text-xs font-black">
            <CheckCircle2 size={16} className="text-emerald-600 shrink-0" />
            <span>
              Work Started{threadApp?.workStartedTimeLabel ? ` at ${threadApp.workStartedTimeLabel}` : ''}
            </span>
          </div>
        )}

        {isWorkCompleted && (
          <div className="bg-emerald-50 border border-emerald-300 rounded-2xl p-3 flex items-center justify-center gap-2 text-emerald-900 text-xs font-black">
            <CheckCircle2 size={16} className="text-emerald-600 shrink-0" />
            <span>
              ✓ Work Completed{threadApp?.completedTimeLabel ? ` at ${threadApp.completedTimeLabel}` : ''}
            </span>
          </div>
        )}

        {isWorkerInThread &&
          String(threadApp?.paymentStatus || '').toLowerCase() === 'waiting_for_worker_confirmation' && (
          <div className="bg-amber-50 border-2 border-amber-400 rounded-2xl p-3.5 space-y-2 shadow-sm">
            <p className="text-xs font-black text-slate-900">
              {otherName} says he paid ₹{threadApp.paymentAmount} by {threadApp.paymentMethod}. Did you receive?
            </p>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => confirmPaymentByWorker({ application: threadApp, workerId: currentUserId, received: true })}
                className="py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-black"
              >
                ✅ Yes, Received
              </button>
              <button
                type="button"
                onClick={() =>
                  confirmPaymentByWorker({
                    application: threadApp,
                    workerId: currentUserId,
                    received: false,
                    disputeReason: 'Not Paid'
                  })
                }
                className="py-2.5 bg-red-600 hover:bg-red-700 text-white rounded-xl text-xs font-black"
              >
                ❌ No, Not Received
              </button>
            </div>
          </div>
        )}

        {messages.length === 0 ? (
          <div className="text-center py-12 text-xs text-slate-400">
            {isKn ? 'ಯಾವುದೇ ಸಂದೇಶಗಳಿಲ್ಲ. ಸಂಭಾಷಣೆ ಪ್ರಾರಂಭಿಸಿ.' : 'No messages yet. Start the conversation.'}
          </div>
        ) : (
          messages.map((msg) => {
            if (msg.isOtpCard) {
              if (!isWorkerInThread) {
                return (
                  <div key={msg.id} className="flex justify-center">
                    <span className="px-3 py-1.5 rounded-xl bg-slate-100 border border-slate-200 text-slate-600 text-[11px] font-bold text-center">
                      🔐 Work-day OTP sent to worker (ask worker for code)
                    </span>
                  </div>
                );
              }
              if (isOtpActive) {
                return (
                  <WorkOtpChatCard
                    key={msg.id}
                    otp={msg.otp || threadApp?.otp}
                    jobTitle={msg.jobTitle || activeThread.jobTitle || 'Job'}
                    workerPhone={threadApp?.workerPhone || currentUser?.mobileNumber || currentUser?.phone || ''}
                    initialHasWhatsApp={currentUser?.hasWhatsApp !== undefined ? Boolean(currentUser.hasWhatsApp) : true}
                    onChangeHasWhatsApp={(nextVal) => {
                      if (!currentUserId) return;
                      setDoc(doc(db, 'users', String(currentUserId)), { hasWhatsApp: nextVal, updatedAt: serverTimestamp() }, { merge: true }).catch(() => {});
                      saveWorkerProfile(currentUserId, { hasWhatsApp: nextVal }).catch(() => {});
                    }}
                  />
                );
              }
              return null;
            }
            if (msg.isSystem || msg.senderId === 'system') {
              return (
                <div key={msg.id} className="flex justify-center">
                  <span className="px-3 py-1 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-800 text-[11px] font-bold text-center">
                    {msg.text}
                  </span>
                </div>
              );
            }
            const isMe = String(msg.senderId) === currentUserId;
            return (
              <div
                key={msg.id}
                className={`flex flex-col ${isMe ? 'items-end' : 'items-start'}`}
              >
                <div
                  className={`max-w-[78%] px-3.5 py-2.5 rounded-2xl text-xs font-medium shadow-xs leading-relaxed ${
                    isMe
                      ? 'bg-green-600 text-white rounded-br-xs'
                      : 'bg-white text-slate-800 rounded-bl-xs border border-slate-200'
                  }`}
                >
                  {!isMe && (
                    <span className="text-[10px] font-bold block text-green-700 mb-0.5">
                      {msg.senderName}
                    </span>
                  )}
                  {msg.text}
                </div>
                <span className="text-[9px] text-slate-400 mt-1 px-1">
                  {msg.timestamp ? new Date(msg.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : ''}
                </span>
              </div>
            );
          })
        )}
      </div>

      {/* Input Field */}
      <form onSubmit={handleSendMessage} className="bg-white border-t border-slate-200 p-2.5 flex items-center gap-2">
        <input
          type="text"
          value={inputText}
          onChange={(e) => setInputText(e.target.value)}
          placeholder={isKn ? 'ಸಂದೇಶ ಬರೆಯಿರಿ (Type message)...' : 'Type a message...'}
          className="flex-1 px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs focus:outline-none focus:border-green-600"
        />
        <button
          type="submit"
          disabled={sending || !inputText.trim()}
          className="p-2.5 bg-green-600 hover:bg-green-700 disabled:bg-slate-300 text-white rounded-xl transition-all active:scale-95 shrink-0"
        >
          <Send size={16} />
        </button>
      </form>
    </div>
  );
}
