import React, { createContext, useContext, useState, useEffect } from 'react';
import { onAuthStateChanged, signOut } from 'firebase/auth';
import { getLocalDemoUsers, upsertLocalDemoUser } from '../services/api';
import {
  auth,
  saveUserProfileToFirestore,
  getUserProfileFromFirestore,
  findFirestoreUserByPhone,
  resetMobilePassword,
  registerFirebaseMobileUser,
  loginFirebaseMobileUser,
  phoneToHiddenEmail
} from '../firebase';
import {
  saveWorkerProfile,
  saveEmployerProfile,
  saveServiceProviderProfile,
  getWorkerStats
} from '../services/firestoreService';

const AuthContext = createContext();

export const BENGALURU_LOCATIONS = [
  { name: 'Koramangala 4th Block', latitude: 12.9352, longitude: 77.6245 },
  { name: 'Indiranagar 100ft Road', latitude: 12.9784, longitude: 77.6408 },
  { name: 'HSR Layout Sector 2', latitude: 12.9121, longitude: 77.6446 },
  { name: 'Whitefield Main Road', latitude: 12.9698, longitude: 77.7500 },
  { name: 'Electronic City Phase 1', latitude: 12.8399, longitude: 77.6770 },
  { name: 'Jayanagar 4th Block', latitude: 12.9308, longitude: 77.5838 },
  { name: 'Marathahalli Bridge', latitude: 12.9591, longitude: 77.6974 },
];

function resolveWorkerType(user, workerProfile, firestoreUser) {
  if (user?.workerType) return user.workerType;
  if (firestoreUser?.workerType) return firestoreUser.workerType;
  if (workerProfile?.workerType) return workerProfile.workerType;
  if (workerProfile?.workType === 'PART_FULL_TIME') return 'part_full_time';
  if (workerProfile?.workType === 'GIG_WORK') return 'gig';
  if (user?.id) {
    const saved = localStorage.getItem(`localconnect_workerType_${user.id}`);
    if (saved) return saved;
  }
  const role = user?.activeRole || user?.roles?.[0];
  if (role === 'SERVICE_PROVIDER') return 'service_provider';
  if (role === 'WORKER') return 'gig';
  return null;
}

export function AuthProvider({ children }) {
  const [currentUser, setCurrentUser] = useState(null);
  const [activeRole, setActiveRole] = useState(null);
  const [workerType, setWorkerType] = useState(() => localStorage.getItem('localconnect_workerType') || null);
  const [roleProfiles, setRoleProfiles] = useState({});
  const [demoUsers, setDemoUsers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [currentGps, setCurrentGps] = useState({
    address: 'Koramangala 4th Block, Bengaluru',
    latitude: 12.9352,
    longitude: 77.6245
  });

  // Load active user via Firebase onAuthStateChanged + localStorage demo users
  useEffect(() => {
    loadDemoUsers();
    detectDeviceGps();
    let cancelled = false;
    let unsubAuth = () => {};

    (async () => {
      const isActiveSession =
        typeof window !== 'undefined' && sessionStorage.getItem('localconnect_active_session');
      if (!isActiveSession) {
        if (typeof window !== 'undefined') {
          sessionStorage.setItem('localconnect_active_session', '1');
        }
        localStorage.removeItem('localconnect_userid');
        localStorage.removeItem('localconnect_firebase_uid');
        localStorage.removeItem('localconnect_workerType');
        await signOut(auth).catch(() => {});
      }
      if (cancelled) return;
      unsubAuth = onAuthStateChanged(auth, async (fbUser) => {
        if (fbUser?.uid) {
          localStorage.setItem('localconnect_firebase_uid', fbUser.uid);
          await loadUser(fbUser.uid);
        } else {
          await loadUser();
        }
      });
    })();

    return () => {
      cancelled = true;
      unsubAuth();
    };
  }, []);

  const loadDemoUsers = () => {
    const users = getLocalDemoUsers();
    const cleaned = users.filter((u) => {
      const role = String(u?.activeRole || u?.role || '').toUpperCase();
      return !u?.isGuest && role !== 'GUEST' && role !== 'USER';
    });
    if (cleaned.length !== users.length) {
      try {
        localStorage.setItem('localconnect_demo_users', JSON.stringify(cleaned));
      } catch {}
    }
    setDemoUsers(cleaned);
  };

  const VALID_ROLES = new Set(['WORKER', 'EMPLOYER', 'CUSTOMER', 'SERVICE_PROVIDER', 'ADMIN']);

  const loadUser = async (userIdToLoad = null) => {
    try {
      setLoading(true);
      const savedUserId = userIdToLoad || localStorage.getItem('localconnect_userid');
      if (!savedUserId) {
        setCurrentUser(null);
        setActiveRole(null);
        return;
      }
      const localUsers = getLocalDemoUsers();
      const localUser = localUsers.find((u) => u.id === savedUserId || u.firebaseUid === savedUserId) || null;
      const firestoreUser = await getUserProfileFromFirestore(savedUserId);
      const baseUser = firestoreUser
        ? { ...(localUser || {}), ...firestoreUser, id: firestoreUser.id || localUser?.id || savedUserId }
        : localUser || null;

      if (!baseUser) {
        localStorage.removeItem('localconnect_userid');
        setCurrentUser(null);
        setActiveRole(null);
        return;
      }

      const rawRole = String(baseUser.activeRole || baseUser.role || '').toUpperCase();
      const hasPhone = Boolean(baseUser.mobileNumber || baseUser.phone);
      // Force-invalidate legacy guest / anonymous / phone-less accounts
      if (baseUser.isGuest || rawRole === 'GUEST' || rawRole === 'USER' || !hasPhone) {
        localStorage.removeItem('localconnect_userid');
        localStorage.removeItem('localconnect_firebase_uid');
        localStorage.removeItem('localconnect_workerType');
        signOut(auth).catch(() => {});
        setCurrentUser(null);
        setActiveRole(null);
        return;
      }

      if (baseUser) {
        const resolvedRoles = (Array.isArray(baseUser.roles)
          ? baseUser.roles
          : baseUser.role
          ? [baseUser.role]
          : []
        ).filter((r) => VALID_ROLES.has(String(r || '').toUpperCase()));
        const candidateActive = baseUser.activeRole || baseUser.role || resolvedRoles[0] || null;
        const resolvedActiveRole = VALID_ROLES.has(String(candidateActive || '').toUpperCase())
          ? String(candidateActive).toUpperCase()
          : null;
        const resolvedType = resolveWorkerType(baseUser, null, firestoreUser);
        const statsDoc = await getWorkerStats(baseUser.id || savedUserId).catch(() => null);
        const unifiedCompleted = Math.max(
          0,
          Number(
            firestoreUser?.completedCount ??
              baseUser.completedCount ??
              baseUser.completedJobs ??
              baseUser.statistics?.totalCompleted ??
              0
          ),
          Number(statsDoc?.totalCompleted || 0)
        );
        const mergedUser = {
          ...baseUser,
          profilePhoto: firestoreUser?.profilePhoto || firestoreUser?.photoUrl || baseUser.profilePhoto || baseUser.photoUrl || '',
          completedCount: unifiedCompleted,
          isNewUser: unifiedCompleted < 15,
          roles: resolvedRoles,
          activeRole: resolvedActiveRole,
          ...(resolvedType ? { workerType: resolvedType } : {})
        };
        setCurrentUser(mergedUser);
        setActiveRole(resolvedActiveRole);
        if (resolvedType) {
          setWorkerType(resolvedType);
          localStorage.setItem('localconnect_workerType', resolvedType);
          localStorage.setItem(`localconnect_workerType_${mergedUser.id}`, resolvedType);
        }
        localStorage.setItem('localconnect_userid', mergedUser.id);
        if (mergedUser.currentLocation) {
          setCurrentGps(mergedUser.currentLocation);
        }
      }
    } catch (err) {
      console.warn('Could not load user profile:', err.message);
    } finally {
      setLoading(false);
    }
  };

  const detectDeviceGps = () => {
    if (navigator.geolocation) {
      navigator.geolocation.getCurrentPosition(
        (pos) => {
          setCurrentGps({
            address: 'Bengaluru (Current GPS)',
            latitude: pos.coords.latitude,
            longitude: pos.coords.longitude
          });
        },
        (err) => {
          console.info('GPS permission defaulted to Koramangala, Bengaluru center:', err.message);
        },
        { enableHighAccuracy: true, timeout: 5000 }
      );
    }
  };

  const setManualGpsLocation = (loc) => {
    setCurrentGps(loc);
    if (currentUser) {
      currentUser.currentLocation = loc;
    }
  };

  // Step 1: Register Common Details (Mobile-only UI -> Real Firebase Auth + Firestore 'users/{uid}')
  const registerCommon = async (data) => {
    const { password, ...safeData } = data;
    const firebaseResult = await registerFirebaseMobileUser({
      name: safeData.fullName,
      phone: safeData.mobileNumber,
      password,
      gender: safeData.gender,
      profilePhoto: safeData.profilePhoto || '',
      preferredLanguage: safeData.preferredLanguage,
      currentLocation: safeData.currentLocation || currentGps
    });

    if (!firebaseResult?.uid) {
      throw new Error('Firebase registration failed: no UID returned.');
    }

    const uid = firebaseResult.uid;
    const hiddenEmail = firebaseResult.hiddenEmail;
    localStorage.setItem('localconnect_firebase_uid', uid);

    const userWithEmail = upsertLocalDemoUser({
      id: uid,
      uid,
      firebaseUid: uid,
      fullName: safeData.fullName,
      mobileNumber: safeData.mobileNumber,
      gender: safeData.gender,
      profilePhoto: safeData.profilePhoto || '',
      preferredLanguage: safeData.preferredLanguage || 'kn',
      currentLocation: safeData.currentLocation || currentGps,
      email: hiddenEmail,
      roles: [],
      activeRole: null,
      workerType: null
    });

    setCurrentUser(userWithEmail);
    localStorage.setItem('localconnect_userid', userWithEmail.id);
    loadDemoUsers();
    return userWithEmail;
  };

  // Check if a 10-digit mobile number is already registered in localStorage or Firestore
  const checkMobileRegistered = async (phone) => {
    const cleanPhone = String(phone || '').replace(/\D/g, '').slice(-10);
    if (!cleanPhone) return false;
    const localUsers = getLocalDemoUsers();
    const inLocal = localUsers.some((u) => u.mobileNumber === cleanPhone);
    if (inLocal) return true;
    const firestoreFound = await findFirestoreUserByPhone(cleanPhone);
    return Boolean(firestoreFound);
  };

  // Mobile + Password Login (converts phone to hidden email for signInWithEmailAndPassword)
  const loginWithMobile = async (phone, password) => {
    const { uid, hiddenEmail, profile } = await loginFirebaseMobileUser(phone, password);
    localStorage.setItem('localconnect_firebase_uid', uid);

    const cleanPhone = String(phone || '').trim();
    const localUsers = getLocalDemoUsers();
    let matchedUser = localUsers.find((u) => u.mobileNumber === cleanPhone);

    if (!matchedUser) {
      matchedUser = upsertLocalDemoUser({
        id: uid,
        uid,
        firebaseUid: uid,
        fullName: profile?.fullName || profile?.name || 'LocalConnect User',
        mobileNumber: cleanPhone,
        gender: profile?.gender || 'Male',
        profilePhoto: profile?.profilePhoto || profile?.photoUrl || '',
        preferredLanguage: profile?.preferredLanguage || localStorage.getItem('appLanguage') || 'en',
        currentLocation: profile?.currentLocation || currentGps,
        roles: Array.isArray(profile?.roles) ? profile.roles : (profile?.role ? [profile.role] : []),
        activeRole: profile?.activeRole || profile?.role || null,
        workerType: profile?.workerType || null
      });
      loadDemoUsers();
    }

    if (matchedUser) {
      const resolvedWorkerType = profile?.workerType || matchedUser.workerType || null;
      if (resolvedWorkerType) {
        setWorkerType(resolvedWorkerType);
        localStorage.setItem('localconnect_workerType', resolvedWorkerType);
        localStorage.setItem(`localconnect_workerType_${matchedUser.id}`, resolvedWorkerType);
      }
      await loadUser(matchedUser.id);
    }

    return { uid, hiddenEmail, profile, user: matchedUser };
  };

  // Direct Login with OTP (no password needed, preserves all existing user data)
  const loginWithOtp = async (phone) => {
    const cleanPhone = String(phone || '').replace(/\D/g, '').slice(-10);
    const localUsers = getLocalDemoUsers();
    let matchedUser = localUsers.find((u) => u.mobileNumber === cleanPhone);
    const firestoreFound = await findFirestoreUserByPhone(cleanPhone);
    const profile = firestoreFound?.profile || null;
    const uid = firestoreFound?.uid || matchedUser?.firebaseUid || matchedUser?.id;

    if (!matchedUser && !profile) {
      throw new Error('This number is not registered. Please do New Registration.');
    }

    if (uid) {
      localStorage.setItem('localconnect_firebase_uid', uid);
    }

    if (!matchedUser && profile) {
      matchedUser = upsertLocalDemoUser({
        ...profile,
        id: profile.id || uid,
        uid,
        firebaseUid: uid,
        mobileNumber: cleanPhone
      });
      loadDemoUsers();
    }

    if (matchedUser) {
      const resolvedWorkerType = profile?.workerType || matchedUser.workerType || null;
      if (resolvedWorkerType) {
        setWorkerType(resolvedWorkerType);
        localStorage.setItem('localconnect_workerType', resolvedWorkerType);
        localStorage.setItem(`localconnect_workerType_${matchedUser.id}`, resolvedWorkerType);
      }
      await loadUser(matchedUser.id);
    }

    return { uid, profile, user: matchedUser };
  };

  // Step 2: Register a Role
  const registerRole = async (role, roleDetails = {}) => {
    if (!currentUser) throw new Error('Complete basic registration first');
    const resolvedWorkerType =
      roleDetails?.workerType ||
      (role === 'SERVICE_PROVIDER' ? 'service_provider' : role === 'WORKER' ? 'gig' : null);
    const enrichedDetails = resolvedWorkerType
      ? { ...roleDetails, workerType: resolvedWorkerType }
      : roleDetails;

    const existingRoles = Array.isArray(currentUser.roles) ? currentUser.roles : [];
    const nextRoles = existingRoles.includes(role) ? existingRoles : [...existingRoles, role];
    const updatedUser = upsertLocalDemoUser({
      ...currentUser,
      roles: nextRoles,
      activeRole: role,
      ...(resolvedWorkerType ? { workerType: resolvedWorkerType } : {})
    });

    setCurrentUser(updatedUser);
    setActiveRole(role);
    if (resolvedWorkerType) {
      setWorkerType(resolvedWorkerType);
      localStorage.setItem('localconnect_workerType', resolvedWorkerType);
      localStorage.setItem(`localconnect_workerType_${updatedUser.id}`, resolvedWorkerType);
    }

    const uid = updatedUser.firebaseUid || updatedUser.uid || auth.currentUser?.uid || updatedUser.id;
    const hiddenEmail = phoneToHiddenEmail(updatedUser.mobileNumber || updatedUser.phone);
    const firestorePayload = {
      name: updatedUser.fullName || updatedUser.name || '',
      fullName: updatedUser.fullName || updatedUser.name || '',
      phone: updatedUser.mobileNumber || updatedUser.phone || '',
      ...(updatedUser.profilePhoto ? { profilePhoto: updatedUser.profilePhoto, photoUrl: updatedUser.profilePhoto } : {}),
      role,
      roles: nextRoles,
      workerType: resolvedWorkerType || null,
      email: hiddenEmail,
      roleDetails: enrichedDetails,
      ...(role === 'EMPLOYER' ? { employerProfile: enrichedDetails } : {}),
      ...(role === 'WORKER' ? { workerProfile: enrichedDetails } : {}),
      ...(role === 'SERVICE_PROVIDER' ? { serviceProviderProfile: enrichedDetails } : {})
    };

    await saveUserProfileToFirestore(uid, firestorePayload);
    if (updatedUser.id && updatedUser.id !== uid) {
      await saveUserProfileToFirestore(updatedUser.id, firestorePayload);
    }

    // Save to dedicated role profile collection in Firestore
    try {
      if (role === 'WORKER') {
        const regName = typeof window !== 'undefined' ? localStorage.getItem('reg_name') || '' : '';
        const regMobile = typeof window !== 'undefined' ? localStorage.getItem('reg_mobile') || '' : '';
        const workerFullName = updatedUser.fullName || updatedUser.name || regName || '';
        const workerPhone = updatedUser.mobileNumber || updatedUser.phone || regMobile || '';
        await saveWorkerProfile(uid, {
          ...enrichedDetails,
          name: workerFullName,
          fullName: workerFullName,
          mobile: workerPhone,
          phone: workerPhone,
          ...(updatedUser.profilePhoto ? { profilePhoto: updatedUser.profilePhoto, photoUrl: updatedUser.profilePhoto } : {}),
          email: updatedUser.email || hiddenEmail || ''
        });
      } else if (role === 'EMPLOYER') {
        await saveEmployerProfile(uid, {
          ...enrichedDetails,
          organisationName: enrichedDetails.organisationName || enrichedDetails.companyName || enrichedDetails.orgName || '',
          location: enrichedDetails.hiringLocation || enrichedDetails.location || currentUser?.currentLocation?.address || ''
        });
      } else if (role === 'SERVICE_PROVIDER') {
        await saveServiceProviderProfile(uid, {
          ...enrichedDetails,
          name: updatedUser.fullName || updatedUser.name || '',
          phone: updatedUser.mobileNumber || updatedUser.phone || '',
          ...(updatedUser.profilePhoto ? { profilePhoto: updatedUser.profilePhoto, photoUrl: updatedUser.profilePhoto } : {})
        });
      }
    } catch (profErr) {
      console.warn('Role profile Firestore save warning:', profErr?.message || profErr);
    }

    loadDemoUsers();
    return { user: updatedUser };
  };

  // Switch Active Role (One account can use BOTH sides without second registration)
  const switchRole = async (targetRole, targetWorkerType = null) => {
    if (!currentUser) return;

    const existingRoles = Array.isArray(currentUser.roles) ? currentUser.roles : [];
    const nextRoles = existingRoles.includes(targetRole) ? existingRoles : [...existingRoles, targetRole];
    const nextUser = upsertLocalDemoUser({
      ...currentUser,
      roles: nextRoles,
      activeRole: targetRole
    });

    setCurrentUser(nextUser);
    setActiveRole(targetRole);

    if (targetRole === 'SERVICE_PROVIDER') {
      setWorkerType('service_provider');
      localStorage.setItem('localconnect_workerType', 'service_provider');
    } else if (targetRole === 'WORKER') {
      const remembered =
        targetWorkerType ||
        nextUser.workerType ||
        localStorage.getItem(`localconnect_workerType_${nextUser.id}`) ||
        'gig';
      setWorkerType(remembered);
      localStorage.setItem('localconnect_workerType', remembered);
    }

    const uid = nextUser.firebaseUid || nextUser.uid || auth.currentUser?.uid || nextUser.id;
    saveUserProfileToFirestore(uid, {
      role: targetRole,
      roles: nextRoles,
      ...(targetWorkerType ? { workerType: targetWorkerType } : {})
    }).catch(() => {});
  };

  // Switch Demo User
  const switchDemoUser = async (userId) => {
    await loadUser(userId);
  };

  const logout = () => {
    localStorage.removeItem('localconnect_userid');
    localStorage.removeItem('localconnect_firebase_uid');
    localStorage.removeItem('localconnect_workerType');
    signOut(auth).catch(() => {});
    setCurrentUser(null);
    setActiveRole(null);
    setWorkerType(null);
    setRoleProfiles({});
  };

  return (
    <AuthContext.Provider
      value={{
        currentUser,
        activeRole,
        workerType,
        roleProfiles,
        loading,
        currentGps,
        demoUsers,
        setManualGpsLocation,
        detectDeviceGps,
        registerCommon,
        registerRole,
        loginWithMobile,
        loginWithOtp,
        checkMobileRegistered,
        resetMobilePassword,
        switchRole,
        switchDemoUser,
        loadUser,
        logout
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
}

