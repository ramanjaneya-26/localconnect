import React, { useState, useEffect } from 'react';
import { Send, ShieldAlert, User, Clock, MessageSquare, ChevronLeft } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useLanguage } from '../../context/LanguageContext';
import { api } from '../../services/api';

export function ChatScreen({ contextId, receiverId, receiverName, title }) {
  const { currentUser } = useAuth();
  const { currentLang } = useLanguage();
  const isKn = currentLang === 'kn';
  const [messages, setMessages] = useState([]);
  const [inputText, setInputText] = useState('');
  const [loading, setLoading] = useState(false);

  const activeContextId = contextId || 'job_001';

  useEffect(() => {
    loadMessages();
    const timer = setInterval(loadMessages, 4000);
    return () => clearInterval(timer);
  }, [activeContextId]);

  const loadMessages = async () => {
    try {
      const res = await api.getMessages(activeContextId);
      setMessages(res.messages || []);
    } catch (e) {
      console.warn('Chat load err:', e.message);
    }
  };

  const handleSendMessage = async (e) => {
    e.preventDefault();
    if (!inputText.trim()) return;

    try {
      setLoading(true);
      await api.sendMessage({
        contextType: 'JOB',
        contextId: activeContextId,
        senderId: currentUser.id,
        receiverId: receiverId || 'usr_rajesh_builder',
        text: inputText.trim()
      });
      setInputText('');
      await loadMessages();
    } catch (err) {
      alert(err.message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="flex-1 flex flex-col bg-slate-100 h-full overflow-hidden">
      {/* Chat Top Banner */}
      <div className="bg-white border-b border-slate-200 px-4 py-3 flex items-center justify-between shadow-xs">
        <div className="flex items-center gap-2.5">
          <div className="w-10 h-10 rounded-full bg-green-100 text-green-800 font-extrabold flex items-center justify-center border">
            {receiverName ? receiverName[0] : 'U'}
          </div>
          <div>
            <h3 className="font-extrabold text-sm text-slate-900 leading-tight">
              {receiverName || 'Rajesh Kumar (Employer)'}
            </h3>
            <span className="text-[10px] text-slate-500 font-medium">
              {isKn ? 'ಸಂಪರ್ಕ:' : 'Context:'} {title || 'Commercial Site Helpers'}
            </span>
          </div>
        </div>
        <span className="text-[10px] font-bold text-green-700 bg-green-50 px-2 py-0.5 rounded-full border border-green-200">
          {isKn ? 'ದೃಢಪಟ್ಟ ಚಾಟ್' : 'Verified Chat'}
        </span>
      </div>

      {/* Safety Notice */}
      <div className="bg-amber-50 px-3 py-1.5 border-b border-amber-200 text-[10px] text-amber-900 flex items-center gap-1.5">
        <ShieldAlert size={14} className="text-amber-600 shrink-0" />
        <span>{isKn ? 'ಸುರಕ್ಷತೆಗಾಗಿ: ಪಾವತಿಗಳನ್ನು ಕೇವಲ LocalConnect ಅಪ್ಲಿಕೇಶನ್ ಮೂಲಕವೇ ಮಾಡಿ.' : 'For your safety: Make all payments only through the LocalConnect app.'}</span>
      </div>

      {/* Messages Scroll Area */}
      <div className="flex-1 p-4 overflow-y-auto space-y-3">
        {messages.length === 0 ? (
          <div className="text-center py-12 text-xs text-slate-400">
            {isKn ? 'ಯಾವುದೇ ಸಂದೇಶಗಳಿಲ್ಲ. ಸಂಭಾಷಣೆ ಪ್ರಾರಂಭಿಸಿ.' : 'No messages yet. Start the conversation.'}
          </div>
        ) : (
          messages.map((msg) => {
            const isMe = msg.senderId === currentUser.id;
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
                  {new Date(msg.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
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
          disabled={loading || !inputText.trim()}
          className="p-2.5 bg-green-600 hover:bg-green-700 disabled:bg-slate-300 text-white rounded-xl transition-all active:scale-95 shrink-0"
        >
          <Send size={16} />
        </button>
      </form>
    </div>
  );
}

