import React, { useState, useEffect } from 'react';
import { useAuth } from './context/AuthContext';
import { useLanguage } from './context/LanguageContext';
import { AndroidDeviceFrame } from './components/AndroidDeviceFrame';
import { AppHeader } from './components/AppHeader';
import { AndroidBottomNav } from './components/AndroidBottomNav';
import { markMessageNotificationsRead, markActivityNotificationsRead } from './services/firestoreService';
import { stopSpeaking } from './utils/voiceAssistant';

// Modals
import { LocationPickerModal } from './components/LocationPickerModal';
import { LanguageModal } from './components/LanguageModal';
import { DemoSwitcherModal } from './components/DemoSwitcherModal';

// Onboarding Screens
import { LanguageSelectScreen } from './screens/LanguageSelectScreen';
import { CommonRegisterScreen } from './screens/CommonRegisterScreen';
import { RoleSelectScreen, SubOptionsScreen } from './screens/RoleSelectScreen';
import { WorkerRegisterScreen } from './screens/worker/WorkerRegisterScreen';
import { EmployerRegisterScreen } from './screens/employer/EmployerRegisterScreen';
import { CustomerRegisterScreen } from './screens/customer/CustomerRegisterScreen';
import { ProviderRegisterScreen } from './screens/provider/ProviderRegisterScreen';

// Dashboards & Features
import { WorkerDashboard } from './screens/worker/WorkerDashboard';
import { JobsListScreen } from './screens/worker/JobsListScreen';
import { EmployerDashboard } from './screens/employer/EmployerDashboard';
import { PostJobScreen } from './screens/employer/PostJobScreen';
import { JobApplicantsScreen } from './screens/employer/JobApplicantsScreen';

import { CustomerDashboard } from './screens/customer/CustomerDashboard';
import { RequestServiceScreen } from './screens/customer/RequestServiceScreen';

import { ProviderDashboard } from './screens/provider/ProviderDashboard';
import { ChatScreen } from './screens/chat/ChatScreen';
import { ActivityScreen } from './screens/activity/ActivityScreen';
import { ProfileScreen } from './screens/profile/ProfileScreen';
import { AdminDashboard } from './screens/admin/AdminDashboard';
import { NotificationsScreen } from './screens/notifications/NotificationsScreen';

export default function App() {
  const { currentUser, activeRole, loading: authLoading } = useAuth();
  const { currentLang, setLanguage } = useLanguage();

  // Navigation states
  const [activeTab, setActiveTab] = useState('home'); // 'home', 'find', 'activity', 'messages', 'profile', 'admin'
  const [subScreen, setSubScreen] = useState(null); // 'post_job', 'job_applicants', 'request_service', null
  const [selectedJobId, setSelectedJobId] = useState(null);
  const [highlightApplicantId, setHighlightApplicantId] = useState(null);
  const [autoRateApplicantId, setAutoRateApplicantId] = useState(null);
  const [editingJob, setEditingJob] = useState(null);
  const [selectedChatThread, setSelectedChatThread] = useState(null);
  const [deepLinkJobId, setDeepLinkJobId] = useState(null);
  const [deepLinkToast, setDeepLinkToast] = useState('');
  const [preferredJobFilter, setPreferredJobFilter] = useState(null);

  // Reset explicit post-registration filter override and chat selection when switching accounts
  useEffect(() => {
    setPreferredJobFilter(null);
    setSelectedChatThread(null);
  }, [currentUser?.id]);

  // Reset to home tab whenever activeRole changes so role-specific views update cleanly
  useEffect(() => {
    setActiveTab('home');
    setSubScreen(null);
  }, [activeRole]);

  // Onboarding flow state
  // App opens directly on Login / Register screen when unauthenticated (no Guest mode)
  const [onboardingStep, setOnboardingStep] = useState('lang_select');
  const [langReturnTo, setLangReturnTo] = useState(null); // null | 'app' | 'lang_select'
  const [pendingRoleForOnboarding, setPendingRoleForOnboarding] = useState(null);
  const [selectedSide, setSelectedSide] = useState(null); // 'NEED_WORK' or 'NEED_WORKERS'

  const VALID_APP_ROLES = ['WORKER', 'EMPLOYER', 'CUSTOMER', 'SERVICE_PROVIDER', 'ADMIN'];
  const hasValidRole = Boolean(activeRole && VALID_APP_ROLES.includes(String(activeRole).toUpperCase()));

  // Route Guard / Auth Guard: block unauthenticated or role-less users from entering app
  useEffect(() => {
    if (authLoading) return;
    if (!currentUser) {
      if (onboardingStep !== 'lang_select' && onboardingStep !== 'common_reg') {
        setOnboardingStep('common_reg');
      }
      return;
    }
    if (!hasValidRole) {
      const inRoleFlow =
        onboardingStep === 'lang_select' ||
        onboardingStep === 'role_select' ||
        onboardingStep === 'sub_options' ||
        (onboardingStep && onboardingStep.startsWith('role_reg_'));
      if (!inRoleFlow) {
        setOnboardingStep('role_select');
      }
      return;
    }
    // Authenticated user with valid role: allow normal app if we were on common_reg
    if (onboardingStep === 'common_reg') {
      setOnboardingStep(null);
    }
  }, [authLoading, currentUser, hasValidRole, onboardingStep]);

  // Modals state
  const [isLocationModalOpen, setIsLocationModalOpen] = useState(false);
  const [isLangModalOpen, setIsLangModalOpen] = useState(false);
  const [isDemoSwitcherOpen, setIsDemoSwitcherOpen] = useState(false);

  // Handle back button on Android navigation bar
  const handleAndroidBack = () => {
    const backEvent = new CustomEvent('localconnect:android-back', { cancelable: true });
    window.dispatchEvent(backEvent);
    if (backEvent.defaultPrevented) {
      return;
    }

    if (subScreen) {
      setSubScreen(null);
      setSelectedJobId(null);
    } else if (onboardingStep === 'sub_options') {
      setOnboardingStep('role_select');
    } else if (onboardingStep && onboardingStep.startsWith('role_reg_')) {
      setOnboardingStep('sub_options');
    } else if (onboardingStep === 'role_select' || onboardingStep === 'common_reg') {
      setOnboardingStep('lang_select');
    } else if (onboardingStep === 'lang_select' && langReturnTo === 'app') {
      setLangReturnTo(null);
      setOnboardingStep(null);
    } else if (activeTab !== 'home') {
      setActiveTab('home');
    }
  };

  // Render role dashboard
  const renderDashboardByRole = () => {
    switch (activeRole) {
      case 'WORKER':
        return (
          <WorkerDashboard
            onNavigateToFind={() => setActiveTab('find')}
            onNavigateToActivity={() => setActiveTab('activity')}
            onOpenChat={() => setActiveTab('messages')}
          />
        );
      case 'EMPLOYER':
        return (
          <EmployerDashboard
            onNavigateToPostJob={() => {
              setEditingJob(null);
              setSubScreen('post_job');
            }}
            onEditJob={(job) => {
              setEditingJob(job);
              setSubScreen('post_job');
            }}
            onViewApplicants={(jobId) => {
              setSelectedJobId(jobId);
              setSubScreen('job_applicants');
            }}
            onOpenChat={() => setActiveTab('messages')}
          />
        );
      case 'CUSTOMER':
        return (
          <CustomerDashboard
            onNavigateToRequestService={() => setSubScreen('request_service')}
            onOpenChat={() => setActiveTab('messages')}
          />
        );
      case 'SERVICE_PROVIDER':
        return (
          <ProviderDashboard
            onOpenChat={() => setActiveTab('messages')}
          />
        );
      case 'ADMIN':
        return <AdminDashboard />;
      default:
        return (
          <WorkerDashboard
            onNavigateToFind={() => setActiveTab('find')}
            onNavigateToActivity={() => setActiveTab('activity')}
            onOpenChat={() => setActiveTab('messages')}
          />
        );
    }
  };

  // Render Main Content
  const renderScreenContent = () => {
    // 1. Sub-screens take priority
    if (subScreen === 'post_job') {
      return (
        <PostJobScreen
          editingJob={editingJob}
          onDone={() => {
            setEditingJob(null);
            setSubScreen(null);
          }}
          onBack={() => {
            setEditingJob(null);
            setSubScreen(null);
          }}
        />
      );
    }

    if (subScreen === 'job_applicants') {
      return (
        <JobApplicantsScreen
          jobId={selectedJobId}
          highlightApplicantId={highlightApplicantId}
          autoRateApplicantId={autoRateApplicantId}
          onClearAutoRate={() => setAutoRateApplicantId(null)}
          onBack={() => {
            setSubScreen(null);
            setSelectedJobId(null);
            setHighlightApplicantId(null);
            setAutoRateApplicantId(null);
          }}
          onApplicantConfirmed={() => { }}
          onOpenChat={(thread) => {
            setSelectedChatThread(thread || null);
            setSubScreen(null);
            setActiveTab('messages');
          }}
        />
      );
    }

    if (subScreen === 'request_service') {
      return (
        <RequestServiceScreen
          onDone={() => setSubScreen(null)}
          onBack={() => setSubScreen(null)}
        />
      );
    }

    const handleNotificationNavigate = (route) => {
      if (!route) return;
      if (route.kind === 'worker_job') {
        setDeepLinkToast('');
        setDeepLinkJobId(route.jobId);
        setSubScreen(null);
        setActiveTab('find');
      } else if (route.kind === 'worker_jobs_list') {
        setDeepLinkJobId(null);
        setDeepLinkToast('Job not found / may have been deleted');
        setSubScreen(null);
        setActiveTab('find');
      } else if (route.kind === 'employer_rate_worker') {
        setSelectedJobId(route.jobId);
        setHighlightApplicantId(route.applicationId || null);
        setAutoRateApplicantId(route.applicationId || null);
        setSubScreen('job_applicants');
      } else if (route.kind === 'employer_applicants') {
        setSelectedJobId(route.jobId);
        setHighlightApplicantId(route.applicationId || null);
        setSubScreen('job_applicants');
      } else if (route.kind === 'employer_home') {
        setSubScreen(null);
        setActiveTab('home');
      } else if (route.kind === 'chat') {
        setSelectedChatThread(route.thread || null);
        setSubScreen(null);
        setActiveTab('messages');
      }
    };

    if (subScreen === 'notifications') {
      return (
        <NotificationsScreen
          onBack={() => setSubScreen(null)}
          onNavigate={handleNotificationNavigate}
        />
      );
    }

    // 2. Main Tab Views
    switch (activeTab) {
      case 'home':
        return renderDashboardByRole();

      case 'notifications':
        return (
          <NotificationsScreen
            onBack={() => setActiveTab('home')}
            onNavigate={handleNotificationNavigate}
          />
        );

      case 'find':
        if (activeRole === 'EMPLOYER') {
          return renderDashboardByRole();
        } else if (activeRole === 'CUSTOMER') {
          return (
            <RequestServiceScreen
              onDone={() => setActiveTab('home')}
              onBack={() => setActiveTab('home')}
            />
          );
        } else if (activeRole === 'SERVICE_PROVIDER') {
          return (
            <ProviderDashboard
              onOpenChat={() => setActiveTab('messages')}
            />
          );
        } else {
          return (
            <JobsListScreen
              defaultFilter={preferredJobFilter}
              initialJobId={deepLinkJobId}
              initialToast={deepLinkToast}
              onClearInitialJob={() => {
                setDeepLinkJobId(null);
                setDeepLinkToast('');
              }}
              onBack={() => setActiveTab('home')}
              onOpenProfile={() => setActiveTab('profile')}
              onOpenChat={(thread) => {
                setSelectedChatThread(thread || null);
                setActiveTab('messages');
              }}
            />
          );
        }

      case 'activity':
        return <ActivityScreen onOpenChat={() => setActiveTab('messages')} onBack={() => setActiveTab('home')} />;

      case 'messages':
        return (
          <ChatScreen
            initialThread={selectedChatThread}
            onClearInitialThread={() => setSelectedChatThread(null)}
          />
        );

      case 'profile':
        return (
          <ProfileScreen
            onBack={() => setActiveTab('home')}
            onAddRole={(role) => {
              setPendingRoleForOnboarding(role);
              setOnboardingStep(`role_reg_${role}`);
            }}
            onOpenLanguageModal={() => {
              setLangReturnTo('app');
              setOnboardingStep('lang_select');
            }}
            onOpenDemoSwitcher={() => setIsDemoSwitcherOpen(true)}
          />
        );

      case 'admin':
        return <AdminDashboard />;

      default:
        return renderDashboardByRole();
    }
  };

  return (
    <AndroidDeviceFrame onBack={handleAndroidBack}>
      {/* ONBOARDING & AUTH GUARD OVERLAY */}
      {!currentUser && onboardingStep !== 'lang_select' ? (
        <CommonRegisterScreen
          onBack={() => {
            setLangReturnTo('common_reg');
            setOnboardingStep('lang_select');
          }}
          onComplete={() => setOnboardingStep('role_select')}
          onLoginSuccess={() => {
            setOnboardingStep(null);
            setActiveTab('home');
          }}
        />
      ) : onboardingStep === 'lang_select' ? (
        <LanguageSelectScreen
          onSelectLanguage={(langCode) => {
            // Save in localStorage as 'appLanguage' AND in LanguageContext
            localStorage.setItem('appLanguage', langCode);
            localStorage.setItem('localconnect_lang', langCode);
            if (setLanguage) {
              setLanguage(langCode);
            }
            if (langReturnTo === 'app' || currentUser) {
              setLangReturnTo(null);
              setOnboardingStep(null);
            } else {
              // Navigate directly to CommonRegisterScreen (Page 2)
              setOnboardingStep('common_reg');
            }
          }}
        />
      ) : onboardingStep === 'common_reg' ? (
        <CommonRegisterScreen
          onBack={() => {
            setLangReturnTo('common_reg');
            setOnboardingStep('lang_select');
          }}
          onComplete={() => setOnboardingStep('role_select')}
          onLoginSuccess={() => {
            setOnboardingStep(null);
            setActiveTab('home');
          }}
        />
      ) : onboardingStep === 'role_select' || (currentUser && !hasValidRole && onboardingStep !== 'sub_options' && !(onboardingStep && onboardingStep.startsWith('role_reg_'))) ? (
        <RoleSelectScreen
          onSelectSide={(side) => {
            setSelectedSide(side);
            setOnboardingStep('sub_options');
          }}
        />
      ) : onboardingStep === 'sub_options' ? (
        <SubOptionsScreen
          side={selectedSide}
          onComplete={(role, subOptions) => {
            setPendingRoleForOnboarding(role);
            setOnboardingStep(`role_reg_${role}`);
          }}
          onBack={() => setOnboardingStep('role_select')}
        />
      ) : onboardingStep === 'role_reg_WORKER' ? (
        <WorkerRegisterScreen
          onViewJobs={(wt) => {
            setPreferredJobFilter(wt);
            setOnboardingStep(null);
            setActiveTab('find');
          }}
          onGoHome={() => {
            setPreferredJobFilter(null);
            setOnboardingStep(null);
            setActiveTab('home');
          }}
          onComplete={(dest, wt) => {
            setOnboardingStep(null);
            if (dest === 'jobs') {
              setPreferredJobFilter(wt || null);
              setActiveTab('find');
            } else {
              setActiveTab('home');
            }
          }}
          onBack={() => setOnboardingStep('sub_options')}
        />
      ) : onboardingStep === 'role_reg_EMPLOYER' ? (
        <EmployerRegisterScreen
          onComplete={() => {
            setOnboardingStep(null);
            setActiveTab('home');
          }}
          onBack={() => setOnboardingStep('sub_options')}
        />
      ) : onboardingStep === 'role_reg_CUSTOMER' ? (
        <CustomerRegisterScreen
          onComplete={() => {
            setOnboardingStep(null);
            setActiveTab('home');
          }}
          onBack={() => setOnboardingStep('sub_options')}
        />
      ) : onboardingStep === 'role_reg_SERVICE_PROVIDER' ? (
        <ProviderRegisterScreen
          onViewJobs={(wt) => {
            setPreferredJobFilter(wt || 'service_provider');
            setOnboardingStep(null);
            setActiveTab('find');
          }}
          onGoHome={() => {
            setPreferredJobFilter(null);
            setOnboardingStep(null);
            setActiveTab('home');
          }}
          onComplete={(dest, wt) => {
            setOnboardingStep(null);
            if (dest === 'jobs') {
              setPreferredJobFilter(wt || 'service_provider');
              setActiveTab('find');
            } else {
              setActiveTab('home');
            }
          }}
          onBack={() => setOnboardingStep('sub_options')}
        />
      ) : (
        /* NORMAL APPLICATION SHELL */
        <div className="flex-1 flex flex-col h-full overflow-hidden">
          {/* Android Top App Bar */}
          <AppHeader
            onOpenLocationModal={() => setIsLocationModalOpen(true)}
            onOpenLanguageModal={() => {
              stopSpeaking();
              setLangReturnTo('app');
              setOnboardingStep('lang_select');
            }}
            onOpenNotifications={() => {
              stopSpeaking();
              setSubScreen('notifications');
            }}
            onOpenProfile={() => {
              stopSpeaking();
              setSubScreen(null);
              setActiveTab('profile');
            }}
            onVoiceAction={(targetRole) => {
              if (targetRole === 'WORKER') {
                if (switchRole) switchRole('WORKER');
                setSubScreen(null);
                setActiveTab('find');
              } else if (targetRole === 'EMPLOYER') {
                if (switchRole) switchRole('EMPLOYER');
                setSubScreen('post_job');
              }
            }}
            showBack={activeTab !== 'home' || Boolean(subScreen)}
            onBack={() => {
              if (subScreen) {
                setSubScreen(null);
                setSelectedJobId(null);
              } else if (activeTab !== 'home') {
                setActiveTab('home');
              }
            }}
          />

          {/* Main Scrollable Screen Content */}
          <main className="flex-1 overflow-y-auto">
            {renderScreenContent()}
          </main>

          {/* Android Bottom Navigation Bar */}
          <AndroidBottomNav
            activeTab={activeTab}
            onSelectTab={(tab) => {
              stopSpeaking();
              setSubScreen(null);
              setActiveTab(tab);
              if (tab === 'notifications') {
                const uid = currentUser?.uid || currentUser?.firebaseUid || currentUser?.id;
                if (uid) {
                  markActivityNotificationsRead(uid).catch(() => {});
                }
              }
              if (tab === 'messages') {
                const uid = currentUser?.uid || currentUser?.firebaseUid || currentUser?.id;
                if (uid) {
                  markMessageNotificationsRead(uid).catch(() => {});
                }
              }
            }}
          />
        </div>
      )}

      {/* Global Modals */}
      <LocationPickerModal
        isOpen={isLocationModalOpen}
        onClose={() => setIsLocationModalOpen(false)}
      />

      <LanguageModal
        isOpen={isLangModalOpen}
        onClose={() => setIsLangModalOpen(false)}
      />

      <DemoSwitcherModal
        isOpen={isDemoSwitcherOpen}
        onClose={() => setIsDemoSwitcherOpen(false)}
        onStartNewRegistration={() => setOnboardingStep('lang_select')}
      />
    </AndroidDeviceFrame>
  );
}

