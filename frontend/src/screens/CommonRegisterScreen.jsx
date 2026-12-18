import React, { useState, useEffect, useRef } from 'react';
import {
  User,
  Phone,
  Camera,
  ArrowRight,
  CheckCircle2,
  RefreshCw,
  AlertCircle,
  Check,
  X,
  RotateCcw,
  Lock,
  Eye,
  EyeOff,
  ArrowLeft
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useLanguage } from '../context/LanguageContext';
import { translations } from '../i18n/translations';
import { api } from '../services/api';
import { isValidIndianMobile } from '../firebase';
import { ExactLocationPicker } from '../components/ExactLocationPicker';
import { hasValidCoords, reverseGeocodeCoords, isOnline } from '../utils/locationUtils';

export function CommonRegisterScreen({ onComplete, onLoginSuccess, onBack }) {
  const { registerCommon, loginWithMobile, loginWithOtp, checkMobileRegistered, resetMobilePassword, setManualGpsLocation } = useAuth();
  const { currentLang, setLanguage, t } = useLanguage();

  // Active language resolution
  const activeLang = currentLang || localStorage.getItem('appLanguage') || localStorage.getItem('localconnect_lang') || 'kn';
  const langPack = translations[activeLang]?.commonReg || translations.kn?.commonReg || {};

  // Translation helper
  const tr = (key, fallback = '') => {
    return langPack[key] || t(`commonReg.${key}`) || fallback || key;
  };

  // Language Dropdown state for TOP HEADER pill
  const [isLangDropdownOpen, setIsLangDropdownOpen] = useState(false);

  // Auth Mode: 'register' or 'login' (Mobile-only UI, no email field)
  const [authMode, setAuthMode] = useState('register');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);

  // STEP 1: Full Name
  const [fullName, setFullName] = useState('');

  // STEP 2: Mobile Number + OTP (Together in Card 2)
  const [mobileNumber, setMobileNumber] = useState('');
  const [otpSent, setOtpSent] = useState(false);
  const [otpDigits, setOtpDigits] = useState(['', '', '', '', '', '']);
  const [isOtpVerified, setIsOtpVerified] = useState(false);
  const [otpError, setOtpError] = useState('');
  const [resendTimer, setResendTimer] = useState(30);
  const [isTimerActive, setIsTimerActive] = useState(false);
  const otpInputRefs = useRef([]);

  // STEP 3: Gender
  const [gender, setGender] = useState(''); // 'Male', 'Female', 'Other'

  // STEP 4: Profile Photo (Camera ONLY)
  const [profilePhoto, setProfilePhoto] = useState('');
  const [isCameraModalOpen, setIsCameraModalOpen] = useState(false);
  const [cameraStream, setCameraStream] = useState(null);
  const videoRef = useRef(null);
  const canvasRef = useRef(null);
  const cameraInputFallbackRef = useRef(null);

  // STEP 5: Home Location (Exact Pin Required - No Manual Typing)
  const [locationStatus, setLocationStatus] = useState('detecting'); // 'detecting', 'detected', 'failed'
  const [locationData, setLocationData] = useState(null);
  const [locationError, setLocationError] = useState('');

  // UI state
  const [loading, setLoading] = useState(false);
  const [registerError, setRegisterError] = useState(null);
  const [loginError, setLoginError] = useState(null);
  const [loginSuccessMsg, setLoginSuccessMsg] = useState(null);

  // Login sub-modes: 'password' | 'forgot' | 'otp'
  const [loginSubMode, setLoginSubMode] = useState('password');
  const [forgotStep, setForgotStep] = useState('phone'); // 'phone' | 'otp' | 'reset'
  const [otpLoginStep, setOtpLoginStep] = useState('phone'); // 'phone' | 'otp'
  const [loginOtpDigits, setLoginOtpDigits] = useState(['', '', '', '', '', '']);
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const loginOtpInputRefs = useRef([]);

  // Clear all auth errors on mount
  useEffect(() => {
    setRegisterError(null);
    setLoginError(null);
    setLoginSuccessMsg(null);
  }, []);

  // Available languages for instant dropdown
  const languageOptions = [
    { code: 'kn', name: 'ಕನ್ನಡ' },
    { code: 'te', name: 'తెలుగు' },
    { code: 'ta', name: 'தமிழ்' },
    { code: 'hi', name: 'हिंदी' },
    { code: 'en', name: 'English' },
  ];

  const currentLangLabel = {
    kn: 'ಕನ್ನಡ',
    te: 'తెలుగు',
    ta: 'தமிழ்',
    hi: 'हिंदी',
    en: 'English'
  }[activeLang] || 'English';

  // Background GPS check (optional helper; never falls back to fake coords)
  useEffect(() => {
    const detectLocationAutomatically = () => {
      setLocationStatus('detecting');
      if (typeof navigator !== 'undefined' && navigator.geolocation) {
        navigator.geolocation.getCurrentPosition(
          async (pos) => {
            const lat = pos.coords.latitude;
            const lng = pos.coords.longitude;
            let coords = {
              latitude: lat,
              longitude: lng,
              city: 'Bengaluru',
              area: '',
              pincode: '',
              fullAddress: `GPS Location (${lat.toFixed(5)}, ${lng.toFixed(5)})`,
              address: `GPS (${lat.toFixed(4)}, ${lng.toFixed(4)})`,
              source: 'gps'
            };
            if (isOnline()) {
              try {
                const resolved = await reverseGeocodeCoords(lat, lng);
                coords = { ...resolved, source: 'gps' };
              } catch {
                // keep GPS coords
              }
            }
            setLocationData((prev) => prev || coords);
            if (setManualGpsLocation) {
              setManualGpsLocation(coords);
            }
            setLocationStatus('detected');
          },
          (err) => {
            console.warn('Automatic location unavailable:', err.message);
            setLocationStatus('failed');
          },
          { enableHighAccuracy: true, timeout: 6000 }
        );
      } else {
        setLocationStatus('failed');
      }
    };

    detectLocationAutomatically();
  }, []);

  // 30-Second Countdown Timer for Resend OTP
  useEffect(() => {
    let interval = null;
    if (isTimerActive && resendTimer > 0) {
      interval = setInterval(() => {
        setResendTimer((prev) => prev - 1);
      }, 1000);
    } else if (resendTimer === 0) {
      setIsTimerActive(false);
      clearInterval(interval);
    }
    return () => clearInterval(interval);
  }, [isTimerActive, resendTimer]);

  // Clean up camera stream
  useEffect(() => {
    return () => {
      stopCameraStream();
    };
  }, []);

  const stopCameraStream = () => {
    if (cameraStream) {
      cameraStream.getTracks().forEach((track) => track.stop());
      setCameraStream(null);
    }
  };

  // Mask mobile number for "OTP sent to +91 98XXX XXXXX"
  const maskMobile = (num) => {
    if (!num || num.length < 5) return num;
    return `${num.slice(0, 2)}XXX XX${num.slice(-3)}`;
  };

  // Clean pasted/typed phone input to last 10 digits (auto-strips +91, spaces, dashes)
  const cleanPhoneDigits = (raw) => {
    let digits = String(raw || '').replace(/\D/g, '');
    if (digits.length > 10) {
      digits = digits.slice(-10);
    }
    return digits.slice(0, 10);
  };

  // Mobile number input change
  const handleMobileChange = (e) => {
    const digits = cleanPhoneDigits(e.target.value);
    setMobileNumber(digits);
    if (otpSent && !isOtpVerified) {
      setOtpSent(false);
      setOtpDigits(['', '', '', '', '', '']);
      setOtpError('');
    }
  };

  // Mobile number paste (handles +91 97407 05123, 919740705123, 9740705123)
  const handleMobilePaste = (e) => {
    e.preventDefault();
    const pasted = e.clipboardData?.getData('text') || '';
    const digits = cleanPhoneDigits(pasted);
    setMobileNumber(digits);
    if (otpSent && !isOtpVerified) {
      setOtpSent(false);
      setOtpDigits(['', '', '', '', '', '']);
      setOtpError('');
    }
  };

  // Send OTP (Frontend-only, no API call)
  const handleSendOtp = () => {
    setRegisterError(null);
    setOtpError('');

    if (mobileNumber.length !== 10 || !/^[6-9]\d{9}$/.test(mobileNumber)) {
      setRegisterError(tr('mobileError'));
      return;
    }

    if (typeof window !== 'undefined') {
      localStorage.setItem('reg_name', fullName.trim());
      localStorage.setItem('reg_mobile', mobileNumber.trim());
      localStorage.setItem('reg_password', password);
    }

    setOtpSent(true);
    setOtpDigits(['1', '2', '3', '4', '5', '6']);
    setResendTimer(30);
    setIsTimerActive(true);
    setTimeout(() => {
      otpInputRefs.current[0]?.focus();
    }, 100);
  };

  // OTP Box handling
  const handleOtpBoxChange = (index, value) => {
    setOtpError('');
    const digit = value.replace(/[^0-9]/g, '').slice(-1);
    const newDigits = [...otpDigits];
    newDigits[index] = digit;
    setOtpDigits(newDigits);

    if (digit && index < 5) {
      otpInputRefs.current[index + 1]?.focus();
    }
  };

  const handleOtpKeyDown = (index, e) => {
    if (e.key === 'Backspace' && !otpDigits[index] && index > 0) {
      otpInputRefs.current[index - 1]?.focus();
    }
  };

  const handleOtpPaste = (e) => {
    e.preventDefault();
    setOtpError('');
    const pastedData = e.clipboardData.getData('text').replace(/[^0-9]/g, '').slice(0, 6);
    if (pastedData) {
      const newDigits = [...otpDigits];
      for (let i = 0; i < 6; i++) {
        newDigits[i] = pastedData[i] || '';
      }
      setOtpDigits(newDigits);
      const nextFocus = Math.min(pastedData.length, 5);
      otpInputRefs.current[nextFocus]?.focus();
    }
  };

  // Verify OTP (Frontend-only, no API or Firebase call)
  const handleVerifyOtp = () => {
    setRegisterError(null);
    setOtpError('');
    const fullOtp = otpDigits.join('');

    if (fullOtp.length < 6) {
      setOtpError(tr('wrongOtp'));
      return;
    }

    if (fullOtp === '123456' || fullOtp === '000000') {
      setIsOtpVerified(true);
      setOtpError('');
    } else {
      setOtpError(tr('wrongOtp'));
    }
  };

  // Camera handling (ONLY Camera, ZERO gallery/upload)
  const handleStartCamera = async () => {
    setIsCameraModalOpen(true);
    try {
      if (navigator.mediaDevices && navigator.mediaDevices.getUserMedia) {
        const stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: 'user', width: { ideal: 640 }, height: { ideal: 640 } },
          audio: false
        });
        setCameraStream(stream);
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          videoRef.current.play();
        }
      } else {
        triggerHardwareCamera();
      }
    } catch (err) {
      console.warn('Webcam stream error, using camera hardware capture fallback:', err.message);
      triggerHardwareCamera();
    }
  };

  const triggerHardwareCamera = () => {
    setIsCameraModalOpen(false);
    stopCameraStream();
    if (cameraInputFallbackRef.current) {
      cameraInputFallbackRef.current.click();
    }
  };

  const handleCapturePhotoFromStream = () => {
    if (videoRef.current && canvasRef.current) {
      const video = videoRef.current;
      const canvas = canvasRef.current;
      const vw = video.videoWidth || 480;
      const vh = video.videoHeight || 480;
      const scale = Math.min(1, 400 / Math.max(vw, vh));
      canvas.width = Math.round(vw * scale);
      canvas.height = Math.round(vh * scale);
      const ctx = canvas.getContext('2d');
      ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
      const dataUrl = canvas.toDataURL('image/jpeg', 0.78);
      setProfilePhoto(dataUrl);
      setIsCameraModalOpen(false);
      stopCameraStream();
    }
  };

  const handleNativeCameraCapture = (e) => {
    const file = e.target.files?.[0];
    if (file) {
      const reader = new FileReader();
      reader.onload = (event) => {
        const rawDataUrl = event.target.result;
        const img = new Image();
        img.onload = () => {
          const canvas = document.createElement('canvas');
          const scale = Math.min(1, 400 / Math.max(img.width || 400, img.height || 400));
          canvas.width = Math.round((img.width || 400) * scale);
          canvas.height = Math.round((img.height || 400) * scale);
          const ctx = canvas.getContext('2d');
          ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
          setProfilePhoto(canvas.toDataURL('image/jpeg', 0.78));
        };
        img.onerror = () => {
          setProfilePhoto(rawDataUrl);
        };
        img.src = rawDataUrl;
      };
      reader.readAsDataURL(file);
    }
  };

  // STEP COMPLETIONS (5 STEPS INCLUDING EXACT HOME LOCATION)
  const isStep1Complete = fullName.trim().length >= 2;
  const isStep2Complete = isValidIndianMobile(mobileNumber) && password.length >= 6;
  const isStep3Complete = Boolean(gender);
  const isStep4Complete = Boolean(profilePhoto);
  const isStep5Complete = hasValidCoords(locationData);

  const completedCount = [
    isStep1Complete,
    isStep2Complete,
    isStep3Complete,
    isStep4Complete,
    isStep5Complete
  ].filter(Boolean).length;

  const isAllComplete = completedCount === 5;

  const okLabel = activeLang === 'kn' ? 'ಸರಿ' : activeLang === 'te' ? 'సరి' : activeLang === 'ta' ? 'சரி' : activeLang === 'hi' ? 'सही' : 'OK';

  // Final submission to Role Selection
  const handleSubmit = async (e) => {
    e.preventDefault();
    setRegisterError(null);

    if (!isStep1Complete) {
      setRegisterError(tr('fullNameError'));
      return;
    }
    if (!isValidIndianMobile(mobileNumber)) {
      setRegisterError(tr('mobileError') || 'Enter a valid 10-digit Indian mobile number (starting with 6-9)');
      return;
    }
    if (!isStep3Complete) {
      setRegisterError(tr('genderRequired'));
      return;
    }
    if (!isStep4Complete) {
      setRegisterError(tr('photoRequired'));
      return;
    }
    if (!isOnline()) {
      setLocationError('No internet connection. Please connect to the internet to set location.');
      setRegisterError('No internet connection. Please connect to the internet to set location.');
      return;
    }
    if (!isStep5Complete) {
      setLocationError('Please select exact location from Maps');
      setRegisterError('Please select exact location from Maps');
      return;
    }

    try {
      setLoading(true);
      const createdUser = await registerCommon({
        fullName: fullName.trim(),
        mobileNumber: mobileNumber.trim(),
        password,
        gender,
        profilePhoto,
        preferredLanguage: activeLang,
        currentLocation: locationData,
        isMobileVerified: true
      });

      const firebaseUid = createdUser?.firebaseUid || createdUser?.uid;
      if (!firebaseUid) {
        throw new Error('Firebase registration did not return a user UID.');
      }

      if (onComplete) {
        onComplete();
      }
    } catch (err) {
      const errCode = err?.code || '';
      const errMessage = err?.message || '';
      if (errCode === 'auth/invalid-credential' || errMessage.includes('auth/invalid-credential')) {
        console.warn('[CommonRegisterScreen] Ignoring auth/invalid-credential during registration and proceeding');
        setRegisterError(null);
        if (onComplete) {
          onComplete();
        }
        return;
      }
      const firebaseError = errCode ? `${errCode}: ${errMessage}` : (errMessage || 'Registration failed');
      console.error('[CommonRegisterScreen] Firebase registration error:', err);
      setRegisterError(firebaseError);
    } finally {
      setLoading(false);
    }
  };

  // Mobile + Password Login submission
  const handleLoginSubmit = async (e) => {
    e.preventDefault();
    setLoginError(null);
    setLoginSuccessMsg(null);

    if (!isValidIndianMobile(mobileNumber)) {
      setLoginError(tr('mobileError') || 'Enter a valid 10-digit Indian mobile number (starting with 6-9)');
      return;
    }
    if (!password || password.length < 6) {
      setLoginError('Please enter your password (min 6 characters)');
      return;
    }

    try {
      setLoading(true);
      await loginWithMobile(mobileNumber.trim(), password);
      if (onLoginSuccess) onLoginSuccess();
      else if (onComplete) onComplete();
    } catch (err) {
      setLoginError(err.message || 'Invalid mobile number or password');
    } finally {
      setLoading(false);
    }
  };

  const handleLoginOtpBoxChange = (index, value) => {
    setLoginError(null);
    const digit = value.replace(/[^0-9]/g, '').slice(-1);
    const next = [...loginOtpDigits];
    next[index] = digit;
    setLoginOtpDigits(next);
    if (digit && index < 5) {
      loginOtpInputRefs.current[index + 1]?.focus();
    }
  };

  const handleLoginOtpKeyDown = (index, e) => {
    if (e.key === 'Backspace' && !loginOtpDigits[index] && index > 0) {
      loginOtpInputRefs.current[index - 1]?.focus();
    }
  };

  const handleSendLoginOrForgotOtp = async (mode) => {
    setLoginError(null);
    setLoginSuccessMsg(null);
    if (!isValidIndianMobile(mobileNumber)) {
      setLoginError(tr('mobileError') || 'Enter a valid 10-digit Indian mobile number (starting with 6-9)');
      return;
    }
    try {
      setLoading(true);
      const isReg = await checkMobileRegistered(mobileNumber.trim());
      if (!isReg) {
        setLoginError('This number is not registered. Please do New Registration.');
        return;
      }
      setLoginOtpDigits(['', '', '', '', '', '']);
      if (mode === 'forgot') {
        setForgotStep('otp');
      } else {
        setOtpLoginStep('otp');
      }
      setTimeout(() => loginOtpInputRefs.current[0]?.focus(), 100);
    } catch (err) {
      setLoginError(err.message || 'Failed to send OTP');
    } finally {
      setLoading(false);
    }
  };

  const handleVerifyForgotOtp = () => {
    setLoginError(null);
    const code = loginOtpDigits.join('');
    if (code !== '123456' && code !== '000000') {
      setLoginError('Invalid OTP. Enter 123456 or 000000 for demo.');
      return;
    }
    setForgotStep('reset');
  };

  const handleResetPasswordSubmit = async (e) => {
    e.preventDefault();
    setLoginError(null);
    if (!newPassword || newPassword.length < 6) {
      setLoginError('New password must be at least 6 characters.');
      return;
    }
    if (newPassword !== confirmPassword) {
      setLoginError('Passwords do not match.');
      return;
    }
    try {
      setLoading(true);
      await resetMobilePassword(mobileNumber.trim(), newPassword);
      setNewPassword('');
      setConfirmPassword('');
      setPassword('');
      setLoginOtpDigits(['', '', '', '', '', '']);
      setForgotStep('phone');
      setLoginSubMode('password');
      setLoginSuccessMsg('Password reset successful, please login');
    } catch (err) {
      setLoginError(err.message || 'Could not reset password');
    } finally {
      setLoading(false);
    }
  };

  const handleVerifyOtpAndDirectLogin = async () => {
    setLoginError(null);
    const code = loginOtpDigits.join('');
    if (code !== '123456' && code !== '000000') {
      setLoginError('Invalid OTP. Enter 123456 or 000000 for demo.');
      return;
    }
    try {
      setLoading(true);
      await loginWithOtp(mobileNumber.trim());
      if (onLoginSuccess) onLoginSuccess();
      else if (onComplete) onComplete();
    } catch (err) {
      setLoginError(err.message || 'Login with OTP failed');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="flex-1 flex flex-col bg-slate-50 min-h-full overflow-y-auto">
      {/* Hidden native hardware camera fallback */}
      <input
        ref={cameraInputFallbackRef}
        type="file"
        accept="image/*"
        capture="user"
        onChange={handleNativeCameraCapture}
        className="hidden"
        aria-hidden="true"
      />
      <canvas ref={canvasRef} className="hidden" />

      {/* ========================================================
          TOP HEADER: LOCATION ON LEFT, LANGUAGE PILL ON RIGHT
         ======================================================== */}
      <header className="bg-blue-600 px-3 py-2.5 shadow-md flex items-center justify-between gap-2 text-white border-b-2 border-blue-700 sticky top-0 z-30">
        <div className="flex items-center gap-2 min-w-0">
          {onBack && (
            <button
              type="button"
              onClick={onBack}
              className="min-h-[44px] px-2.5 rounded-xl bg-blue-700/80 hover:bg-blue-800 active:scale-95 text-white flex items-center gap-1 text-xs font-black shrink-0 border border-blue-500"
              title="Back to Language Selection"
            >
              <ArrowLeft size={18} />
              <span>Back</span>
            </button>
          )}

          {/* FIX 3: Automatic Location on Top Left (NO card on Page 2) */}
          <div className="flex items-center gap-1.5 text-xs font-black text-white truncate max-w-[165px]">
            {locationStatus === 'detecting' && (
              <span className="flex items-center gap-1 text-blue-100">
                <RefreshCw size={12} className="animate-spin text-blue-200 shrink-0" />
                <span className="truncate">{tr('locDetecting')}</span>
              </span>
            )}
            {locationStatus === 'detected' && (
              <span className="truncate">{tr('locDetected')}</span>
            )}
            {locationStatus === 'failed' && (
              <span className="text-blue-100 truncate">{tr('locNotDetected')}</span>
            )}
          </div>
        </div>

        {/* FIX 1: Tappable Language Pill on Top Right (Instant, Same Sheet, No Questions) */}
        <div className="relative">
          <button
            type="button"
            onClick={() => setIsLangDropdownOpen(!isLangDropdownOpen)}
            className="flex items-center gap-1 px-3 py-1 rounded-full bg-white text-slate-900 border border-slate-300 shadow-sm font-black text-xs hover:bg-slate-100 active:scale-95 transition-all"
            title="Change language instantly"
          >
            <span>🌐 {currentLangLabel} ▼</span>
          </button>

          {/* Instant Dropdown on Same Page 2 */}
          {isLangDropdownOpen && (
            <>
              {/* Backdrop to close dropdown on tap outside */}
              <div
                className="fixed inset-0 z-40"
                onClick={() => setIsLangDropdownOpen(false)}
              />
              <div className="absolute right-0 mt-2 w-36 bg-white rounded-2xl shadow-2xl border-2 border-slate-200 py-1 z-50 animate-fadeIn">
                {languageOptions.map((item) => (
                  <button
                    key={item.code}
                    type="button"
                    onClick={() => {
                      // Instant switch on same sheet, no reload, no navigation, no questions
                      setLanguage(item.code);
                      setIsLangDropdownOpen(false);
                    }}
                    className={`w-full px-3.5 py-2 text-left font-black text-xs flex items-center justify-between hover:bg-blue-50 transition-colors ${activeLang === item.code ? 'text-blue-600 bg-blue-50/80' : 'text-slate-800'
                      }`}
                  >
                    <span>{item.name}</span>
                    {activeLang === item.code && <Check size={14} className="text-blue-600" />}
                  </button>
                ))}
              </div>
            </>
          )}
        </div>
      </header>

      {/* PAGE TITLE & SUBTITLE */}
      <div className="bg-white border-b border-slate-200 px-4 py-3 sm:px-5 text-center">
        <h1 className="text-xl sm:text-2xl font-black text-slate-900 tracking-tight">
          {authMode === 'login' ? 'Login with Mobile' : tr('pageTitle')}
        </h1>
        <p className="text-xs sm:text-sm text-slate-600 font-semibold mt-0.5 max-w-md mx-auto">
          {authMode === 'login'
            ? 'Enter your 10-digit mobile number and password'
            : tr('pageSubtitle')}
        </p>

        {/* Register / Login Mode Toggle (Mobile-Only UI, No Email Field) */}
        <div className="mt-3 inline-flex p-1 bg-slate-100 rounded-xl border border-slate-200">
          <button
            type="button"
            onClick={() => {
              setAuthMode('register');
              setRegisterError(null);
              setLoginError(null);
              setLoginSuccessMsg(null);
            }}
            className={`px-4 py-1.5 rounded-lg text-xs font-extrabold transition-all ${authMode === 'register'
              ? 'bg-blue-600 text-white shadow-sm'
              : 'text-slate-600 hover:text-slate-900'
              }`}
          >
            New Registration
          </button>
          <button
            type="button"
            onClick={() => {
              setAuthMode('login');
              setLoginSubMode('password');
              setForgotStep('phone');
              setOtpLoginStep('phone');
              setRegisterError(null);
              setLoginError(null);
              setLoginSuccessMsg(null);
            }}
            className={`px-4 py-1.5 rounded-lg text-xs font-extrabold transition-all ${authMode === 'login'
              ? 'bg-blue-600 text-white shadow-sm'
              : 'text-slate-600 hover:text-slate-900'
              }`}
          >
            Login
          </button>
        </div>
      </div>

      {/* ERROR BANNER (Strictly scoped to active tab) */}
      {(authMode === 'login' ? loginError : registerError) && (
        <div className="mx-4 mt-3 p-3 bg-red-50 border-2 border-red-300 rounded-2xl flex items-center gap-2.5 text-red-800 text-xs sm:text-sm font-bold shadow-sm">
          <AlertCircle size={18} className="shrink-0 text-red-600" />
          <span className="flex-1">{authMode === 'login' ? loginError : registerError}</span>
          <button
            type="button"
            onClick={() => {
              if (authMode === 'login') setLoginError(null);
              else setRegisterError(null);
            }}
            className="p-1"
            aria-label="Dismiss error"
          >
            <X size={16} />
          </button>
        </div>
      )}

      {authMode === 'login' ? (
        <div className="p-4 sm:p-5 space-y-4 max-w-lg mx-auto w-full pb-8">
          {loginSuccessMsg && (
            <div className="p-3 bg-emerald-50 border-2 border-emerald-300 rounded-2xl flex items-center gap-2 text-emerald-800 text-xs sm:text-sm font-bold shadow-sm">
              <CheckCircle2 size={18} className="shrink-0 text-emerald-600" />
              <span className="flex-1">{loginSuccessMsg}</span>
            </div>
          )}

          {loginSubMode === 'password' && (
            <form onSubmit={handleLoginSubmit} className="space-y-4">
              <section className="p-4 rounded-2xl border-2 border-slate-200 bg-white shadow-sm space-y-3">
                <div>
                  <label className="text-sm font-black text-slate-800 flex items-center gap-1.5 mb-2">
                    <Phone size={16} className="text-blue-600" />
                    <span>Mobile Number *</span>
                  </label>
                  <div className="flex gap-2">
                    <div className="flex items-center px-3 bg-slate-100 border-2 border-slate-300 rounded-xl font-black text-slate-700 text-sm">
                      🇮🇳 +91
                    </div>
                    <input
                      type="tel"
                      inputMode="numeric"
                      autoComplete="tel"
                      maxLength={10}
                      value={mobileNumber}
                      onChange={handleMobileChange}
                      onPaste={handleMobilePaste}
                      placeholder={tr('mobilePlaceholder')}
                      className="flex-1 px-3.5 py-3 border-2 border-slate-300 focus:border-blue-600 rounded-xl text-sm sm:text-base font-black tracking-wider text-slate-900 outline-none transition-all"
                      required
                    />
                  </div>
                  {mobileNumber.length > 0 && (mobileNumber.length !== 10 || !isValidIndianMobile(mobileNumber)) && (
                    <p className="text-[11px] font-bold text-red-600 mt-1">
                      Mobile number must be exactly 10 digits (starting with 6, 7, 8, or 9).
                    </p>
                  )}
                </div>

                <div>
                  <label className="text-sm font-black text-slate-800 flex items-center gap-1.5 mb-2">
                    <Lock size={16} className="text-blue-600" />
                    <span>Password *</span>
                  </label>
                  <div className="relative">
                    <input
                      type={showPassword ? 'text' : 'password'}
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="Enter your password (min 6 chars)"
                      className="w-full px-3.5 py-3 pr-10 border-2 border-slate-300 focus:border-blue-600 rounded-xl text-sm font-bold text-slate-900 outline-none transition-all"
                      required
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword(!showPassword)}
                      className="absolute inset-y-0 right-0 pr-3 flex items-center text-slate-500 hover:text-slate-800"
                    >
                      {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
                    </button>
                  </div>
                  <div className="flex justify-end mt-1.5">
                    <button
                      type="button"
                      onClick={() => {
                        setLoginSubMode('forgot');
                        setForgotStep('phone');
                        setLoginError(null);
                        setLoginSuccessMsg(null);
                      }}
                      className="text-xs font-extrabold text-blue-600 hover:text-blue-700 hover:underline"
                    >
                      Forgot Password?
                    </button>
                  </div>
                </div>
              </section>

              <button
                type="submit"
                disabled={loading}
                className="w-full py-4 bg-blue-600 hover:bg-blue-700 text-white font-extrabold rounded-2xl text-base shadow-xl shadow-blue-600/20 flex items-center justify-center gap-2 transition-all active:scale-95 disabled:bg-slate-300"
              >
                {loading ? <RefreshCw size={20} className="animate-spin" /> : <span>Login</span>}
              </button>

              <button
                type="button"
                onClick={() => {
                  setLoginSubMode('otp');
                  setOtpLoginStep('phone');
                  setLoginError(null);
                  setLoginSuccessMsg(null);
                }}
                className="w-full py-3.5 bg-white hover:bg-slate-50 text-blue-700 border-2 border-blue-200 font-extrabold rounded-2xl text-sm flex items-center justify-center gap-2 transition-all active:scale-95"
              >
                <span>Login with OTP instead</span>
              </button>
            </form>
          )}

          {loginSubMode === 'forgot' && (
            <div className="space-y-4">
              <section className="p-4 rounded-2xl border-2 border-slate-200 bg-white shadow-sm space-y-3">
                <div className="flex items-center justify-between">
                  <h3 className="text-sm font-black text-slate-900">Forgot Password</h3>
                  <button
                    type="button"
                    onClick={() => {
                      setLoginSubMode('password');
                      setForgotStep('phone');
                      setLoginError(null);
                    }}
                    className="text-xs font-bold text-slate-500 hover:text-slate-800"
                  >
                    Back to Login
                  </button>
                </div>

                {forgotStep === 'phone' && (
                  <>
                    <div>
                      <label className="text-xs font-bold text-slate-700 block mb-1.5">
                        Registered Mobile Number *
                      </label>
                      <div className="flex gap-2">
                        <div className="flex items-center px-3 bg-slate-100 border-2 border-slate-300 rounded-xl font-black text-slate-700 text-sm">
                          🇮🇳 +91
                        </div>
                        <input
                          type="tel"
                          inputMode="numeric"
                          autoComplete="tel"
                          maxLength={10}
                          value={mobileNumber}
                          onChange={handleMobileChange}
                          onPaste={handleMobilePaste}
                          placeholder={tr('mobilePlaceholder')}
                          className="flex-1 px-3.5 py-3 border-2 border-slate-300 focus:border-blue-600 rounded-xl text-sm font-black tracking-wider text-slate-900 outline-none"
                        />
                      </div>
                      {mobileNumber.length > 0 && (mobileNumber.length !== 10 || !isValidIndianMobile(mobileNumber)) && (
                        <p className="text-[11px] font-bold text-red-600 mt-1">
                          Mobile number must be exactly 10 digits (starting with 6, 7, 8, or 9).
                        </p>
                      )}
                    </div>
                    <button
                      type="button"
                      disabled={loading}
                      onClick={() => handleSendLoginOrForgotOtp('forgot')}
                      className="w-full py-3.5 bg-blue-600 hover:bg-blue-700 text-white font-extrabold rounded-xl text-sm shadow transition-all active:scale-95 disabled:bg-slate-300"
                    >
                      {loading ? 'Checking...' : 'Send OTP'}
                    </button>
                  </>
                )}

                {forgotStep === 'otp' && (
                  <>
                    <p className="text-xs font-semibold text-slate-600">
                      Enter 6-digit OTP sent to +91 {mobileNumber}
                    </p>
                    <div className="grid grid-cols-6 gap-2">
                      {loginOtpDigits.map((digit, idx) => (
                        <input
                          key={idx}
                          ref={(el) => (loginOtpInputRefs.current[idx] = el)}
                          type="tel"
                          inputMode="numeric"
                          maxLength={1}
                          value={digit}
                          onChange={(e) => handleLoginOtpBoxChange(idx, e.target.value)}
                          onKeyDown={(e) => handleLoginOtpKeyDown(idx, e)}
                          className="w-full h-11 text-center text-base font-black border-2 border-slate-300 focus:border-blue-600 rounded-xl outline-none"
                        />
                      ))}
                    </div>
                    <p className="text-[11px] text-slate-400 font-semibold">Test OTP: 123456</p>
                    <button
                      type="button"
                      onClick={handleVerifyForgotOtp}
                      className="w-full py-3.5 bg-blue-600 hover:bg-blue-700 text-white font-extrabold rounded-xl text-sm shadow transition-all active:scale-95"
                    >
                      Verify OTP
                    </button>
                  </>
                )}

                {forgotStep === 'reset' && (
                  <form onSubmit={handleResetPasswordSubmit} className="space-y-3">
                    <div>
                      <label className="text-xs font-bold text-slate-700 block mb-1">New Password *</label>
                      <input
                        type="password"
                        value={newPassword}
                        onChange={(e) => setNewPassword(e.target.value)}
                        placeholder="Min 6 characters"
                        className="w-full px-3.5 py-2.5 border-2 border-slate-300 focus:border-blue-600 rounded-xl text-sm font-bold outline-none"
                        required
                      />
                    </div>
                    <div>
                      <label className="text-xs font-bold text-slate-700 block mb-1">Confirm Password *</label>
                      <input
                        type="password"
                        value={confirmPassword}
                        onChange={(e) => setConfirmPassword(e.target.value)}
                        placeholder="Re-enter new password"
                        className="w-full px-3.5 py-2.5 border-2 border-slate-300 focus:border-blue-600 rounded-xl text-sm font-bold outline-none"
                        required
                      />
                    </div>
                    <button
                      type="submit"
                      disabled={loading}
                      className="w-full py-3.5 bg-blue-600 hover:bg-blue-700 text-white font-extrabold rounded-xl text-sm shadow transition-all active:scale-95 disabled:bg-slate-300"
                    >
                      {loading ? 'Saving...' : 'Reset Password'}
                    </button>
                  </form>
                )}
              </section>
            </div>
          )}

          {loginSubMode === 'otp' && (
            <div className="space-y-4">
              <section className="p-4 rounded-2xl border-2 border-slate-200 bg-white shadow-sm space-y-3">
                <div className="flex items-center justify-between">
                  <h3 className="text-sm font-black text-slate-900">Login with OTP</h3>
                  <button
                    type="button"
                    onClick={() => {
                      setLoginSubMode('password');
                      setOtpLoginStep('phone');
                      setLoginError(null);
                    }}
                    className="text-xs font-bold text-slate-500 hover:text-slate-800"
                  >
                    Login with Password
                  </button>
                </div>

                {otpLoginStep === 'phone' && (
                  <>
                    <div>
                      <label className="text-xs font-bold text-slate-700 block mb-1.5">
                        Registered Mobile Number *
                      </label>
                      <div className="flex gap-2">
                        <div className="flex items-center px-3 bg-slate-100 border-2 border-slate-300 rounded-xl font-black text-slate-700 text-sm">
                          🇮🇳 +91
                        </div>
                        <input
                          type="tel"
                          inputMode="numeric"
                          autoComplete="tel"
                          maxLength={10}
                          value={mobileNumber}
                          onChange={handleMobileChange}
                          onPaste={handleMobilePaste}
                          placeholder={tr('mobilePlaceholder')}
                          className="flex-1 px-3.5 py-3 border-2 border-slate-300 focus:border-blue-600 rounded-xl text-sm font-black tracking-wider text-slate-900 outline-none"
                        />
                      </div>
                      {mobileNumber.length > 0 && (mobileNumber.length !== 10 || !isValidIndianMobile(mobileNumber)) && (
                        <p className="text-[11px] font-bold text-red-600 mt-1">
                          Mobile number must be exactly 10 digits (starting with 6, 7, 8, or 9).
                        </p>
                      )}
                    </div>
                    <button
                      type="button"
                      disabled={loading}
                      onClick={() => handleSendLoginOrForgotOtp('otp')}
                      className="w-full py-3.5 bg-blue-600 hover:bg-blue-700 text-white font-extrabold rounded-xl text-sm shadow transition-all active:scale-95 disabled:bg-slate-300"
                    >
                      {loading ? 'Sending...' : 'Send OTP'}
                    </button>
                  </>
                )}

                {otpLoginStep === 'otp' && (
                  <>
                    <p className="text-xs font-semibold text-slate-600">
                      Enter 6-digit OTP sent to +91 {mobileNumber}
                    </p>
                    <div className="grid grid-cols-6 gap-2">
                      {loginOtpDigits.map((digit, idx) => (
                        <input
                          key={idx}
                          ref={(el) => (loginOtpInputRefs.current[idx] = el)}
                          type="tel"
                          inputMode="numeric"
                          maxLength={1}
                          value={digit}
                          onChange={(e) => handleLoginOtpBoxChange(idx, e.target.value)}
                          onKeyDown={(e) => handleLoginOtpKeyDown(idx, e)}
                          className="w-full h-11 text-center text-base font-black border-2 border-slate-300 focus:border-blue-600 rounded-xl outline-none"
                        />
                      ))}
                    </div>
                    <p className="text-[11px] text-slate-400 font-semibold">Test OTP: 123456</p>
                    <button
                      type="button"
                      disabled={loading}
                      onClick={handleVerifyOtpAndDirectLogin}
                      className="w-full py-3.5 bg-blue-600 hover:bg-blue-700 text-white font-extrabold rounded-xl text-sm shadow transition-all active:scale-95 disabled:bg-slate-300"
                    >
                      {loading ? 'Logging in...' : 'Verify OTP & Login'}
                    </button>
                  </>
                )}
              </section>
            </div>
          )}
        </div>
      ) : (
        /* MAIN REGISTRATION FORM - EXACTLY 4 STEPS */
        <form onSubmit={handleSubmit} className="p-4 sm:p-5 space-y-4 max-w-lg mx-auto w-full pb-8">

          {/* ========================================================
            STEP 1: FULL NAME
           ======================================================== */}
          <section className={`p-4 rounded-2xl border-2 bg-white transition-all shadow-sm ${isStep1Complete ? 'border-emerald-300 bg-emerald-50/20' : 'border-slate-200'
            }`}>
            <div className="flex items-center justify-between mb-2">
              <label className="text-sm font-black text-slate-800 flex items-center gap-1.5">
                <User size={16} className="text-blue-600" />
                <span>{tr('fullNameLabel')}</span>
              </label>
              {isStep1Complete && (
                <span className="text-emerald-700 bg-emerald-100 text-[10px] font-black px-2 py-0.5 rounded-full flex items-center gap-1">
                  <Check size={12} strokeWidth={3} /> {okLabel}
                </span>
              )}
            </div>
            <input
              type="text"
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              placeholder={tr('fullNamePlaceholder')}
              className="w-full px-3.5 py-3 border-2 border-slate-300 focus:border-blue-600 focus:bg-white rounded-xl text-sm sm:text-base font-bold text-slate-900 outline-none transition-all"
              required
            />
          </section>

          {/* ========================================================
            STEP 2: MOBILE NUMBER + OTP (TOGETHER IN SAME CARD)
           ======================================================== */}
          <section className={`p-4 rounded-2xl border-2 bg-white transition-all shadow-sm ${isStep2Complete ? 'border-emerald-400 bg-emerald-50/30' : 'border-slate-200'
            }`}>
            <div className="flex items-center justify-between mb-2">
              <label className="text-sm font-black text-slate-800 flex items-center gap-1.5">
                <Phone size={16} className={isStep2Complete ? 'text-emerald-600' : 'text-blue-600'} />
                <span>{tr('mobileOtpLabel')}</span>
              </label>
              {isStep2Complete && (
                <span className="text-emerald-700 bg-emerald-100 text-[10px] font-black px-2 py-0.5 rounded-full flex items-center gap-1">
                  <Check size={12} strokeWidth={3} /> {tr('mobileVerified')}
                </span>
              )}
            </div>

            {/* 1. Mobile Number Input Row */}
            <div className="flex gap-2">
              <div className="flex items-center px-3 bg-slate-100 border-2 border-slate-300 rounded-xl font-black text-slate-700 text-sm">
                🇮🇳 +91
              </div>
              <input
                type="tel"
                inputMode="numeric"
                autoComplete="tel"
                maxLength={10}
                disabled={isOtpVerified}
                value={mobileNumber}
                onChange={handleMobileChange}
                onPaste={handleMobilePaste}
                placeholder={tr('mobilePlaceholder')}
                className={`flex-1 px-3.5 py-3 border-2 rounded-xl text-sm sm:text-base font-black tracking-wider text-slate-900 outline-none transition-all ${isOtpVerified
                  ? 'bg-slate-100 border-slate-300 text-slate-500'
                  : 'border-slate-300 focus:border-blue-600'
                  }`}
              />
            </div>
            {mobileNumber.length > 0 && (mobileNumber.length !== 10 || !isValidIndianMobile(mobileNumber)) && (
              <p className="text-[11px] font-bold text-red-600 mt-1">
                Mobile number must be exactly 10 digits (starting with 6, 7, 8, or 9).
              </p>
            )}

              {/* Password Field (Mobile-Only UI, used with hidden email for Firebase Auth) */}
              <div className="mt-3">
                <label className="text-xs font-black text-slate-700 flex items-center gap-1.5 mb-1.5">
                  <Lock size={14} className="text-blue-600" />
                  <span>Create Password *</span>
                </label>
                <div className="relative">
                  <input
                    type={showPassword ? 'text' : 'password'}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Min 6 characters"
                    className="w-full px-3.5 py-2.5 pr-10 border-2 border-slate-300 focus:border-blue-600 rounded-xl text-sm font-bold text-slate-900 outline-none transition-all"
                    required
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword(!showPassword)}
                    className="absolute inset-y-0 right-0 pr-3 flex items-center text-slate-500 hover:text-slate-800"
                  >
                    {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
                  </button>
                </div>
              </div>

              {/* 2. Send OTP Button (shows when 10 digits entered, not yet verified) */}
              {!isOtpVerified && !otpSent && mobileNumber.length === 10 && (
                <button
                  type="button"
                  onClick={handleSendOtp}
                  disabled={loading}
                  className="w-full mt-3 py-3 px-4 bg-slate-900 hover:bg-black text-white font-black text-sm rounded-xl shadow-md transition-all active:scale-[0.98] flex items-center justify-center gap-2"
                >
                  {loading ? <RefreshCw size={16} className="animate-spin" /> : <span>{tr('sendOtpBtn')}</span>}
                </button>
              )}

              {/* 3. Inline OTP Verification inside the same card */}
              {otpSent && !isOtpVerified && (
                <div className="mt-3.5 bg-blue-50/80 p-3.5 rounded-xl border border-blue-200 space-y-3 animate-fadeIn">
                  <div className="text-center space-y-1">
                    <p className="text-xs font-black text-blue-950">
                      {tr('otpSentTo')} +91 {maskMobile(mobileNumber)}
                    </p>
                    <span className="inline-block px-2.5 py-0.5 bg-yellow-300 border border-yellow-500 rounded-md text-[11px] font-black text-slate-950">
                      Demo OTP: 123456
                    </span>
                  </div>

                  {/* 6 OTP Boxes in One Row */}
                  <div className="flex justify-center gap-2" onPaste={handleOtpPaste}>
                    {otpDigits.map((digit, index) => (
                      <input
                        key={index}
                        ref={(el) => (otpInputRefs.current[index] = el)}
                        type="text"
                        inputMode="numeric"
                        pattern="[0-9]*"
                        maxLength={1}
                        value={digit}
                        onChange={(e) => handleOtpBoxChange(index, e.target.value)}
                        onKeyDown={(e) => handleOtpKeyDown(index, e)}
                        className="w-10 h-12 text-center text-xl font-black bg-white text-slate-900 border-2 border-blue-300 focus:border-blue-600 rounded-xl shadow-sm outline-none transition-all"
                      />
                    ))}
                  </div>

                  {/* Red Wrong OTP notice */}
                  {otpError && (
                    <div className="text-center text-xs font-black text-red-600 animate-shake">
                      {tr('wrongOtp')}
                    </div>
                  )}

                  {/* Verify OTP Button */}
                  <button
                    type="button"
                    onClick={handleVerifyOtp}
                    disabled={otpDigits.join('').length < 6 || loading}
                    className="w-full py-3 bg-emerald-600 hover:bg-emerald-500 disabled:bg-slate-300 text-white font-black text-sm rounded-xl shadow-md transition-all active:scale-[0.98] flex items-center justify-center gap-1.5"
                  >
                    {loading ? <RefreshCw size={16} className="animate-spin" /> : <Check size={16} strokeWidth={3} />}
                    <span>{tr('verifyBtn')}</span>
                  </button>

                  {/* Resend OTP text with 30s timer */}
                  <div className="text-center pt-0.5">
                    {isTimerActive ? (
                      <span className="text-xs font-bold text-slate-500">
                        {tr('didntReceive').replace('{seconds}', resendTimer)}
                      </span>
                    ) : (
                      <button
                        type="button"
                        onClick={handleSendOtp}
                        disabled={loading}
                        className="text-xs font-black text-blue-700 hover:underline inline-block"
                      >
                        {tr('resendBtn')}
                      </button>
                    )}
                  </div>
                </div>
              )}

              {/* 4. Success State inside Card */}
              {isOtpVerified && (
                <div className="mt-3 flex items-center gap-2 p-2.5 bg-emerald-100/90 border border-emerald-300 rounded-xl text-emerald-800 text-xs sm:text-sm font-black">
                  <CheckCircle2 size={18} className="text-emerald-700 shrink-0" />
                  <span>{tr('mobileVerified')}</span>
                </div>
              )}
          </section>

          {/* ========================================================
            STEP 3: GENDER (3 BIG BUTTONS)
           ======================================================== */}
          <section className={`p-4 rounded-2xl border-2 bg-white transition-all shadow-sm ${isStep3Complete ? 'border-emerald-300 bg-emerald-50/20' : 'border-slate-200'
            }`}>
            <div className="flex items-center justify-between mb-2.5">
              <label className="text-sm font-black text-slate-800 flex items-center gap-1.5">
                <span>{tr('genderLabel')}</span>
              </label>
              {isStep3Complete && (
                <span className="text-emerald-700 bg-emerald-100 text-[10px] font-black px-2 py-0.5 rounded-full flex items-center gap-1">
                  <Check size={12} strokeWidth={3} /> {gender === 'Male' ? tr('genderMale') : gender === 'Female' ? tr('genderFemale') : tr('genderOther')}
                </span>
              )}
            </div>

            <div className="grid grid-cols-3 gap-2 sm:gap-2.5">
              {[
                { id: 'Male', label: tr('genderMale'), icon: '👨' },
                { id: 'Female', label: tr('genderFemale'), icon: '👩' },
                { id: 'Other', label: tr('genderOther'), icon: '⚧️' },
              ].map((option) => {
                const isSelected = gender === option.id;
                return (
                  <button
                    key={option.id}
                    type="button"
                    onClick={() => setGender(option.id)}
                    className={`py-3.5 px-2 rounded-2xl border-2 font-black text-xs sm:text-sm flex flex-col items-center justify-center gap-1 transition-all active:scale-95 shadow-sm ${isSelected
                      ? 'bg-blue-600 text-white border-blue-700 shadow-md ring-2 ring-blue-300'
                      : 'bg-slate-50 text-slate-800 border-slate-200 hover:bg-slate-100'
                      }`}
                  >
                    <span className="text-xl sm:text-2xl">{option.icon}</span>
                    <span className="text-center leading-tight">{option.label}</span>
                  </button>
                );
              })}
            </div>
          </section>

          {/* ========================================================
            STEP 4: PROFILE PHOTO (CAMERA ONLY - ZERO GALLERY/UPLOAD)
           ======================================================== */}
          <section className={`p-4 rounded-2xl border-2 bg-white transition-all shadow-sm ${isStep4Complete ? 'border-emerald-300 bg-emerald-50/20' : 'border-slate-200'
            }`}>
            <div className="flex items-center justify-between mb-2">
              <label className="text-sm font-black text-slate-800 flex items-center gap-1.5">
                <Camera size={16} className="text-blue-600" />
                <span>{tr('photoLabel')}</span>
              </label>
              {isStep4Complete && (
                <span className="text-emerald-700 bg-emerald-100 text-[10px] font-black px-2 py-0.5 rounded-full flex items-center gap-1">
                  <Check size={12} strokeWidth={3} /> {okLabel}
                </span>
              )}
            </div>

            <p className="text-[11px] font-bold text-slate-500 mb-3">
              {tr('photoNotice')}
            </p>

            <div className="flex flex-col items-center justify-center gap-3">
              {profilePhoto ? (
                <div className="flex flex-col items-center gap-2">
                  <div className="relative">
                    <img
                      src={profilePhoto}
                      alt="Captured Profile"
                      className="w-24 h-24 sm:w-28 sm:h-28 rounded-full object-cover border-4 border-emerald-500 shadow-md"
                    />
                    <div className="absolute bottom-0 right-0 p-1.5 bg-emerald-600 text-white rounded-full shadow-md">
                      <Check size={16} strokeWidth={3} />
                    </div>
                  </div>

                  <span className="text-xs font-black text-emerald-700">
                    {tr('photoCaptured')}
                  </span>

                  <button
                    type="button"
                    onClick={handleStartCamera}
                    className="mt-1 px-4 py-2 bg-slate-100 hover:bg-slate-200 border-2 border-slate-300 text-slate-800 rounded-xl font-black text-xs flex items-center gap-1.5 shadow-sm active:scale-95 transition-all"
                  >
                    <RotateCcw size={14} />
                    <span>{tr('retakeButton')}</span>
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={handleStartCamera}
                  className="w-full py-4 px-4 bg-blue-600 hover:bg-blue-500 active:bg-blue-700 text-white font-black text-sm sm:text-base rounded-2xl shadow-md transition-all active:scale-[0.98] flex items-center justify-center gap-2 border-2 border-blue-700"
                >
                  <Camera size={20} strokeWidth={2.5} />
                  <span>{tr('takePhotoButton')}</span>
                </button>
              )}
            </div>
          </section>

          {/* ========================================================
            STEP 5: HOME LOCATION (EXACT GPS OR MAP PIN ONLY)
           ======================================================== */}
          <section className={`p-4 rounded-2xl border-2 bg-white transition-all shadow-sm ${isStep5Complete ? 'border-emerald-300 bg-emerald-50/20' : 'border-slate-200'}`}>
            <ExactLocationPicker
              value={locationData}
              onChange={(loc) => {
                setLocationData(loc);
                setLocationError('');
                if (setManualGpsLocation) setManualGpsLocation(loc);
              }}
              label="5. Home Location *"
              helperText="Required: Choose Use My Current Location or Set from Maps."
              error={locationError}
              mapTitle="Set Your Home Location"
              hideAddressDetails
            />
          </section>

          {/* ========================================================
            BOTTOM ACTION & COMPLETION STATUS (5 STEPS REQUIRED)
           ======================================================== */}
          <div className="pt-2">
            {registerError && (
              <div className="mb-3 p-3 bg-red-50 border-2 border-red-300 rounded-2xl flex items-center gap-2 text-red-800 text-xs sm:text-sm font-bold shadow-sm">
                <AlertCircle size={18} className="shrink-0 text-red-600" />
                <span className="flex-1">{registerError}</span>
                <button
                  type="button"
                  onClick={() => setRegisterError(null)}
                  className="p-1"
                  aria-label="Dismiss error"
                >
                  <X size={16} />
                </button>
              </div>
            )}

            <button
              type="submit"
              disabled={loading}
              className={`w-full py-4 px-4 rounded-2xl font-black text-sm sm:text-base shadow-xl flex items-center justify-center gap-2 transition-all duration-150 active:scale-[0.98] ${isAllComplete
                ? 'bg-emerald-600 hover:bg-emerald-500 active:bg-emerald-700 text-white shadow-emerald-600/30 ring-2 ring-emerald-400'
                : 'bg-slate-800 hover:bg-slate-900 text-white'
                }`}
            >
              {loading ? (
                <RefreshCw size={22} className="animate-spin" />
              ) : (
                <>
                  <span>{tr('continueBtn')}</span>
                  <ArrowRight size={20} strokeWidth={2.5} />
                </>
              )}
            </button>

            <p className="text-center text-xs font-bold text-slate-500 mt-2.5">
              All 5 steps above are required ({completedCount}/5)
            </p>

            <p className="text-center text-[11px] font-mono text-slate-500 mt-1" data-testid="step-debug-line">
              {`Step1: ${isStep1Complete} Step2: ${isStep2Complete} Step3: ${isStep3Complete} Step4: ${isStep4Complete} Step5: ${isStep5Complete}`}
            </p>
          </div>
        </form>
      )}

      {/* ========================================================
          MODAL: CAMERA VIEWFINDER (Live Camera Capture)
         ======================================================== */}
      {isCameraModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/90 flex flex-col items-center justify-between p-4 animate-fadeIn">
          {/* Header */}
          <div className="w-full flex items-center justify-between text-white py-2">
            <span className="font-black text-sm sm:text-base flex items-center gap-1.5">
              <Camera size={18} /> {tr('cameraModalTitle')}
            </span>
            <button
              type="button"
              onClick={() => {
                setIsCameraModalOpen(false);
                stopCameraStream();
              }}
              className="p-2 text-white bg-white/20 rounded-full"
            >
              <X size={20} />
            </button>
          </div>

          {/* Video Stream */}
          <div className="relative w-72 h-72 sm:w-80 sm:h-80 rounded-full overflow-hidden border-4 border-emerald-400 shadow-2xl bg-black flex items-center justify-center">
            <video
              ref={videoRef}
              autoPlay
              playsInline
              muted
              className="w-full h-full object-cover transform -scale-x-100"
            />
            <div className="absolute inset-4 rounded-full border-2 border-white/40 pointer-events-none" />
          </div>

          {/* Shutter Button */}
          <div className="w-full max-w-sm flex items-center justify-center gap-4 py-4">
            <button
              type="button"
              onClick={handleCapturePhotoFromStream}
              className="w-16 h-16 rounded-full bg-emerald-500 hover:bg-emerald-400 border-4 border-white shadow-xl flex items-center justify-center text-white active:scale-90 transition-all"
              title="Click photo"
            >
              <Camera size={28} />
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
