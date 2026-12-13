import React, { useState, useEffect } from 'react';
import { useAuth } from './context/AuthContext';
import { useLanguage } from './context/LanguageContext';
import { AndroidDeviceFrame } from './components/AndroidDeviceFrame';
import { AppHeader } from './components/AppHeader';
import { AndroidBottomNav } from './components/AndroidBottomNav';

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
  const { currentUser, activeRole } = useAuth();
  const { currentLang, setLanguage } = useLanguage();

  // Navigation states
  const [activeTab, setActiveTab] = useState('home'); // 'home', 'find', 'activity', 'messages', 'profile', 'admin'
  const [subScreen, setSubScreen] = useState(null); // 'post_job', 'job_applicants', 'request_service', null
  const [selectedJobId, setSelectedJobId] = useState(null);
  const [preferredJobFilter, setPreferredJobFilter] = useState(null);

  // Reset explicit post-registration filter override when switching accounts
  useEffect(() => {
    setPreferredJobFilter(null);
  }, [currentUser?.id]);

  // Reset to home tab whenever activeRole changes so role-specific views update cleanly
  useEffect(() => {
    setActiveTab('home');
    setSubScreen(null);
  }, [activeRole]);

  // Onboarding flow state
  // 'lang_select' is the VERY FIRST page on launch (cannot be skipped)
  const [onboardingStep, setOnboardingStep] = useState('lang_select');
  const [langReturnTo, setLangReturnTo] = useState(null); // null | 'app' | 'common_reg'
  const [pendingRoleForOnboarding, setPendingRoleForOnboarding] = useState(null);
  const [selectedSide, setSelectedSide] = useState(null); // 'NEED_WORK' or 'NEED_WORKERS'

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
            onNavigateToPostJob={() => setSubScreen('post_job')}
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
          onDone={() => setSubScreen(null)}
          onBack={() => setSubScreen(null)}
        />
      );
    }

    if (subScreen === 'job_applicants') {
      return (
        <JobApplicantsScreen
          jobId={selectedJobId}
          onBack={() => {
            setSubScreen(null);
            setSelectedJobId(null);
          }}
          onApplicantConfirmed={() => {}}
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

    if (subScreen === 'notifications') {
      return <NotificationsScreen onBack={() => setSubScreen(null)} />;
    }

    // 2. Main Tab Views
    switch (activeTab) {
      case 'home':
        return renderDashboardByRole();

      case 'find':
        if (activeRole === 'EMPLOYER') {
          return (
            <PostJobScreen
              onDone={() => setActiveTab('home')}
              onBack={() => setActiveTab('home')}
            />
          );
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
              onBack={() => setActiveTab('home')}
              onOpenChat={() => setActiveTab('messages')}
            />
          );
        }

      case 'activity':
        return <ActivityScreen onOpenChat={() => setActiveTab('messages')} />;

      case 'messages':
        return (
          <ChatScreen
            contextId="job_001"
            receiverId="usr_rajesh_builder"
            receiverName="Rajesh Kumar"
            title="Commercial Site Concrete & Helpers"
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
      {/* ONBOARDING FLOW OVERLAY */}
      {onboardingStep === 'lang_select' ? (
        <LanguageSelectScreen
          onSelectLanguage={(langCode) => {
            // Save in localStorage as 'appLanguage' AND in LanguageContext
            localStorage.setItem('appLanguage', langCode);
            localStorage.setItem('localconnect_lang', langCode);
            if (setLanguage) {
              setLanguage(langCode);
            }
            if (langReturnTo === 'app') {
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
      ) : onboardingStep === 'role_select' ? (
        <RoleSelectScreen
          onBack={() => setOnboardingStep('lang_select')}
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
              setLangReturnTo('app');
              setOnboardingStep('lang_select');
            }}
            onOpenDemoSwitcher={() => setIsDemoSwitcherOpen(true)}
            onOpenNotifications={() => setSubScreen('notifications')}
            onOpenProfile={() => {
              setSubScreen(null);
              setActiveTab('profile');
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
              setSubScreen(null);
              setActiveTab(tab);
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

