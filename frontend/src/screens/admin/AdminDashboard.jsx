import React, { useState, useEffect } from 'react';
import { ShieldCheck, Users, Briefcase, Wrench, DollarSign, AlertTriangle, Settings, RefreshCw, Ban, CheckCircle } from 'lucide-react';
import { api } from '../../services/api';
import { useLanguage } from '../../context/LanguageContext';

export function AdminDashboard() {
  const { currentLang } = useLanguage();
  const isKn = currentLang === 'kn';
  const [stats, setStats] = useState(null);
  const [users, setUsers] = useState([]);
  const [config, setConfig] = useState(null);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState('stats'); // 'stats' | 'users' | 'config'

  // Editable config state
  const [commissionPercent, setCommissionPercent] = useState(5);
  const [jobPostingFee, setJobPostingFee] = useState(49);
  const [subscriptionFee, setSubscriptionFee] = useState(199);
  const [savingConfig, setSavingConfig] = useState(false);

  useEffect(() => {
    loadAdminData();
  }, []);

  const loadAdminData = async () => {
    try {
      setLoading(true);
      const [statsRes, usersRes, configRes] = await Promise.all([
        api.getAdminStats(),
        api.getAdminUsers(),
        api.getAdminConfig()
      ]);
      setStats(statsRes);
      setUsers(usersRes.users || []);
      setConfig(configRes);
      setCommissionPercent(configRes.platformCommissionPercent || 5);
      setJobPostingFee(configRes.jobPostingFee || 49);
      setSubscriptionFee(configRes.monthlyWorkerSubscription || 199);
    } catch (err) {
      console.warn('Admin load err:', err.message);
    } finally {
      setLoading(false);
    }
  };

  const handleToggleSuspend = async (userId) => {
    try {
      await api.toggleSuspendUser(userId);
      await loadAdminData();
    } catch (e) {
      alert(e.message);
    }
  };

  const handleSaveConfig = async (e) => {
    e.preventDefault();
    try {
      setSavingConfig(true);
      await api.updateAdminConfig({
        platformCommissionPercent: parseFloat(commissionPercent),
        jobPostingFee: parseFloat(jobPostingFee),
        monthlyWorkerSubscription: parseFloat(subscriptionFee)
      });
      alert(isKn ? 'ವೇದಿಕೆ ಶುಲ್ಕಗಳನ್ನು ಯಶಸ್ವಿಯಾಗಿ ನವೀಕರಿಸಲಾಗಿದೆ (Platform charges updated)!' : 'Platform charges updated successfully!');
      await loadAdminData();
    } catch (err) {
      alert(err.message);
    } finally {
      setSavingConfig(false);
    }
  };

  return (
    <div className="p-4 space-y-4">
      {/* Top Banner */}
      <div className="bg-gradient-to-r from-rose-700 to-pink-800 rounded-2xl p-4 text-white shadow-md flex items-center justify-between">
        <div className="flex items-center gap-2.5">
          <div className="p-2 bg-white/20 rounded-xl">
            <ShieldCheck size={24} />
          </div>
          <div>
            <h2 className="font-extrabold text-base leading-tight">
              {isKn ? 'ಆಡಳಿತಾಧಿಕಾರಿ ನಿಯಂತ್ರಣ ಫಲಕ' : 'Admin Control Panel'}
            </h2>
            <p className="text-xs text-rose-200">LocalConnect Platform Administration</p>
          </div>
        </div>
        <button
          onClick={loadAdminData}
          className="p-2 bg-white/20 hover:bg-white/30 rounded-xl transition-all"
          title="Refresh"
        >
          <RefreshCw size={16} />
        </button>
      </div>

      {/* Tabs */}
      <div className="flex bg-slate-100 p-1 rounded-2xl gap-1 text-xs font-bold">
        <button
          onClick={() => setActiveTab('stats')}
          className={`flex-1 py-2 rounded-xl transition-all ${
            activeTab === 'stats' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-500'
          }`}
        >
          {isKn ? 'ಅಂಕಿಅಂಶ (Overview)' : 'Overview'}
        </button>
        <button
          onClick={() => setActiveTab('users')}
          className={`flex-1 py-2 rounded-xl transition-all ${
            activeTab === 'users' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-500'
          }`}
        >
          {isKn ? 'ಬಳಕೆದಾರರು' : 'Users'} ({users.length})
        </button>
        <button
          onClick={() => setActiveTab('config')}
          className={`flex-1 py-2 rounded-xl transition-all ${
            activeTab === 'config' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-500'
          }`}
        >
          {isKn ? 'ಶುಲ್ಕ ನಿಯಂತ್ರಣ (Charges)' : 'Charges'}
        </button>
      </div>

      {/* TAB 1: OVERVIEW & STATS */}
      {activeTab === 'stats' && stats && (
        <div className="space-y-3">
          {/* Revenue Box */}
          <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-xs">
            <span className="text-xs font-bold text-slate-500 block mb-1">
              {isKn ? 'ಆರ್ಥಿಕ ವ್ಯವಹಾರಗಳ ಸಾರಾಂಶ (Financial Metrics)' : 'Financial Metrics'}
            </span>
            <div className="grid grid-cols-2 gap-2 text-center mt-2">
              <div className="bg-emerald-50 p-2.5 rounded-xl border border-emerald-200">
                <span className="text-[10px] text-emerald-700 font-bold block">{isKn ? 'ಒಟ್ಟು ವಹಿವಾಟು' : 'Total Payments'}</span>
                <span className="font-extrabold text-base text-emerald-900">
                  ₹{stats.finance?.totalPayments || 0}
                </span>
              </div>
              <div className="bg-blue-50 p-2.5 rounded-xl border border-blue-200">
                <span className="text-[10px] text-blue-700 font-bold block">{isKn ? 'ವೇದಿಕೆ ಶುಲ್ಕ ಗಳಿಕೆ' : 'Platform Fees'}</span>
                <span className="font-extrabold text-base text-blue-900">
                  ₹{stats.finance?.totalPlatformFees || 0}
                </span>
              </div>
            </div>
          </div>

          {/* User Breakdown */}
          <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-xs">
            <span className="text-xs font-bold text-slate-800 block mb-2">
              {isKn ? 'ಬಳಕೆದಾರರ ವಿವರ (Users Breakdown)' : 'Users Breakdown'}
            </span>
            <div className="grid grid-cols-4 gap-1.5 text-center text-xs">
              <div className="bg-slate-50 p-2 rounded-xl border">
                <span className="text-[10px] text-slate-500 block">{isKn ? 'ಕಾರ್ಮಿಕರು' : 'Workers'}</span>
                <span className="font-extrabold text-sm">{stats.users?.workers}</span>
              </div>
              <div className="bg-slate-50 p-2 rounded-xl border">
                <span className="text-[10px] text-slate-500 block">{isKn ? 'ಮಾಲೀಕರು' : 'Employers'}</span>
                <span className="font-extrabold text-sm">{stats.users?.employers}</span>
              </div>
              <div className="bg-slate-50 p-2 rounded-xl border">
                <span className="text-[10px] text-slate-500 block">{isKn ? 'ಗ್ರಾಹಕರು' : 'Customers'}</span>
                <span className="font-extrabold text-sm">{stats.users?.customers}</span>
              </div>
              <div className="bg-slate-50 p-2 rounded-xl border">
                <span className="text-[10px] text-slate-500 block">{isKn ? 'ಸೇವೆಗಳು' : 'Providers'}</span>
                <span className="font-extrabold text-sm">{stats.users?.providers}</span>
              </div>
            </div>
          </div>

          {/* Jobs & Services */}
          <div className="grid grid-cols-2 gap-3">
            <div className="bg-white p-3.5 rounded-2xl border border-slate-200">
              <span className="text-[11px] font-bold text-slate-500 block">{isKn ? 'ಕೆಲಸದ ಪ್ರಕಟಣೆಗಳು' : 'Job Posts'}</span>
              <div className="text-lg font-black text-slate-800 mt-1">
                {stats.jobs?.active} <span className="text-xs font-normal text-slate-500">{isKn ? 'ಸಕ್ರಿಯ' : 'Active'}</span>
              </div>
              <span className="text-[10px] text-emerald-600 font-semibold block mt-0.5">
                {stats.jobs?.completed} {isKn ? 'ಪೂರ್ಣಗೊಂಡಿದೆ' : 'Completed'}
              </span>
            </div>

            <div className="bg-white p-3.5 rounded-2xl border border-slate-200">
              <span className="text-[11px] font-bold text-slate-500 block">{isKn ? 'ಸೇವಾ ವಿನಂತಿಗಳು' : 'Service Requests'}</span>
              <div className="text-lg font-black text-slate-800 mt-1">
                {stats.services?.active} <span className="text-xs font-normal text-slate-500">{isKn ? 'ಸಕ್ರಿಯ' : 'Active'}</span>
              </div>
              <span className="text-[10px] text-emerald-600 font-semibold block mt-0.5">
                {stats.services?.completed} {isKn ? 'ಪೂರ್ಣಗೊಂಡಿದೆ' : 'Completed'}
              </span>
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: USERS MANAGEMENT & SUSPEND CAPABILITY */}
      {activeTab === 'users' && (
        <div className="space-y-2.5">
          {users.map((u) => (
            <div
              key={u.id}
              className="bg-white p-3 rounded-2xl border border-slate-200 flex items-center justify-between gap-2 shadow-xs"
            >
              <div className="flex items-center gap-2.5 min-w-0">
                {u.profilePhoto ? (
                  <img
                    src={u.profilePhoto}
                    alt={u.fullName}
                    className="w-10 h-10 rounded-full object-cover border shrink-0"
                  />
                ) : (
                  <div className="w-10 h-10 rounded-full bg-slate-200 text-slate-700 font-black text-sm flex items-center justify-center border shrink-0">
                    {(u.fullName || 'U').trim().charAt(0).toUpperCase()}
                  </div>
                )}
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5">
                    <h4 className="font-bold text-xs text-slate-900 truncate">{u.fullName}</h4>
                    {u.isSuspended && (
                      <span className="text-[9px] font-bold text-rose-700 bg-rose-50 px-1.5 py-0.2 rounded border border-rose-200">
                        {isKn ? 'ಅಮಾನತು (Suspended)' : 'Suspended'}
                      </span>
                    )}
                  </div>
                  <span className="text-[10px] text-slate-500 block truncate">
                    +91 {u.mobileNumber} | {u.roles?.join(', ')}
                  </span>
                </div>
              </div>

              <button
                onClick={() => handleToggleSuspend(u.id)}
                className={`px-3 py-1.5 rounded-xl text-[11px] font-bold transition-all border shrink-0 ${
                  u.isSuspended
                    ? 'bg-green-50 text-green-700 border-green-300 hover:bg-green-100'
                    : 'bg-rose-50 text-rose-700 border-rose-300 hover:bg-rose-100'
                }`}
              >
                {u.isSuspended ? (isKn ? 'ಸಕ್ರಿಯಗೊಳಿಸಿ (Activate)' : 'Activate') : (isKn ? 'ಅಮಾನತು (Suspend)' : 'Suspend')}
              </button>
            </div>
          ))}
        </div>
      )}

      {/* TAB 3: CONFIGURABLE CHARGES (SECTION 7 COMPLIANCE) */}
      {activeTab === 'config' && (
        <form onSubmit={handleSaveConfig} className="bg-white p-4 rounded-2xl border border-slate-200 shadow-xs space-y-3.5">
          <div>
            <h3 className="font-black text-sm text-slate-900">
              {isKn ? 'ವೇದಿಕೆ ಶುಲ್ಕ ನಿರ್ವಹಣೆ (Configurable Platform Charges)' : 'Configurable Platform Charges'}
            </h3>
            <p className="text-[11px] text-slate-500 mt-0.5">
              {isKn
                ? 'ನಿಯಮಗಳು: ಯಾವುದೇ ಶುಲ್ಕವನ್ನು ಹಾರ್ಡ್‌ಕೋಡ್ ಮಾಡದೆ ಅಡ್ಮಿನ್ ಮೂಲಕ ಬದಲಾಯಿಸಬಹುದು.'
                : 'Charges can be updated dynamically by the admin without hardcoding.'}
            </p>
          </div>

          <div>
            <label className="text-xs font-bold text-slate-800 block mb-1">
              {isKn ? 'ವೇದಿಕೆ ಕಮಿಷನ್ ಶೇಕಡಾವಾರು (Platform Commission %)' : 'Platform Commission %'}
            </label>
            <div className="relative">
              <input
                type="number"
                min={0}
                max={30}
                step={0.5}
                value={commissionPercent}
                onChange={(e) => setCommissionPercent(e.target.value)}
                className="w-full px-3 py-2 border-2 border-slate-200 rounded-xl focus:border-rose-600 focus:outline-none text-xs font-bold"
                required
              />
              <span className="absolute inset-y-0 right-0 pr-3 flex items-center font-bold text-slate-400 text-xs">%</span>
            </div>
          </div>

          <div>
            <label className="text-xs font-bold text-slate-800 block mb-1">
              {isKn ? 'ಕೆಲಸ ಪ್ರಕಟಣೆ ಶುಲ್ಕ (Job Posting Fee in ₹)' : 'Job Posting Fee (₹)'}
            </label>
            <div className="relative">
              <span className="absolute inset-y-0 left-0 pl-3 flex items-center font-bold text-slate-400 text-xs">₹</span>
              <input
                type="number"
                min={0}
                max={1000}
                value={jobPostingFee}
                onChange={(e) => setJobPostingFee(e.target.value)}
                className="w-full pl-7 pr-3 py-2 border-2 border-slate-200 rounded-xl focus:border-rose-600 focus:outline-none text-xs font-bold"
                required
              />
            </div>
          </div>

          <div>
            <label className="text-xs font-bold text-slate-800 block mb-1">
              {isKn ? 'ಕಾರ್ಮಿಕರ ಮಾಸಿಕ ಪ್ರೀಮಿಯಂ ಚಂದಾದಾರಿಕೆ (Worker Monthly Subscription in ₹)' : 'Worker Monthly Subscription (₹)'}
            </label>
            <div className="relative">
              <span className="absolute inset-y-0 left-0 pl-3 flex items-center font-bold text-slate-400 text-xs">₹</span>
              <input
                type="number"
                min={0}
                max={2000}
                value={subscriptionFee}
                onChange={(e) => setSubscriptionFee(e.target.value)}
                className="w-full pl-7 pr-3 py-2 border-2 border-slate-200 rounded-xl focus:border-rose-600 focus:outline-none text-xs font-bold"
                required
              />
            </div>
          </div>

          <button
            type="submit"
            disabled={savingConfig}
            className="w-full py-3 bg-rose-600 hover:bg-rose-700 disabled:bg-slate-300 text-white font-bold rounded-xl text-xs shadow-md transition-all flex items-center justify-center gap-1.5"
          >
            {savingConfig ? (
              <RefreshCw size={14} className="animate-spin" />
            ) : (
              <Settings size={14} />
            )}
            {isKn ? 'ಶುಲ್ಕಗಳನ್ನು ಉಳಿಸಿ (Save Platform Charges)' : 'Save Platform Charges'}
          </button>
        </form>
      )}
    </div>
  );
}

