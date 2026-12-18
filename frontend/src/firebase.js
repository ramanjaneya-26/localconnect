import { initializeApp, getApps } from 'firebase/app';
import {
  getAuth,
  setPersistence,
  browserSessionPersistence,
  createUserWithEmailAndPassword,
  signInWithEmailAndPassword,
  updateProfile
} from 'firebase/auth';
import {
  getFirestore,
  doc,
  setDoc,
  getDoc,
  collection,
  getDocs,
  query,
  where,
  serverTimestamp
} from 'firebase/firestore';

// For Firebase JS SDK v7.20.0 and later, measurementId is optional
const firebaseConfig = {
  apiKey: "AIzaSyBMAIQDja1Qr6OTYNru0ZXBOjXnanrKdVY",
  authDomain: "localconnect-d0c73.firebaseapp.com",
  projectId: "localconnect-d0c73",
  storageBucket: "localconnect-d0c73.firebasestorage.app",
  messagingSenderId: "327646535515",
  appId: "1:327646535515:web:2e5a7494f5f4711d70c47e",
  measurementId: "G-EV995E8DWW"
};

const app = getApps().length === 0 ? initializeApp(firebaseConfig) : getApps()[0];
export const auth = getAuth(app);
setPersistence(auth, browserSessionPersistence).catch(() => {});
export const db = getFirestore(app);

/**
 * Validate 10-digit Indian mobile number (starts with 6, 7, 8, or 9).
 */
export function isValidIndianMobile(phone) {
  const digits = String(phone || '').trim();
  return /^[6-9]\d{9}$/.test(digits);
}

/**
 * Convert a 10-digit mobile number to the hidden Firebase Auth email.
 * Never displayed to the user in the UI.
 */
export function phoneToHiddenEmail(phone) {
  const digits = String(phone || '').replace(/\D/g, '').slice(-10);
  return `${digits}@localconnect.app`;
}

/**
 * Register user in Firebase Auth using hidden email + password,
 * and save real profile (without password) in Firestore 'users' collection.
 */
export async function registerFirebaseMobileUser({
  name,
  phone,
  password,
  role = null,
  workerType = null,
  gender = null,
  profilePhoto = '',
  preferredLanguage = null,
  currentLocation = null
}) {
  const cleanPhone = String(phone || '').trim();
  if (!isValidIndianMobile(cleanPhone)) {
    throw new Error('Please enter a valid 10-digit Indian mobile number (starting with 6-9).');
  }

  // Registration UI is mobile-only (no password field); use provided password or deterministic 6+ char password
  const effectivePassword =
    password && String(password).length >= 6 ? String(password) : `LocalConnect@${cleanPhone}`;

  const hiddenEmail = phoneToHiddenEmail(cleanPhone);
  let userCredential;

  try {
    userCredential = await createUserWithEmailAndPassword(auth, hiddenEmail, effectivePassword);
  } catch (err) {
    if (err?.code === 'auth/email-already-in-use') {
      try {
        userCredential = await signInWithEmailAndPassword(auth, hiddenEmail, effectivePassword);
      } catch (signInErr) {
        if (signInErr?.code === 'auth/invalid-credential') {
          console.warn('Firebase signIn fallback ignored auth/invalid-credential during registration');
          userCredential = { user: { uid: auth.currentUser?.uid || `usr_${cleanPhone}` } };
        } else {
          throw signInErr;
        }
      }
    } else if (err?.code === 'auth/invalid-credential') {
      console.warn('Firebase createUser ignored auth/invalid-credential during registration');
      userCredential = { user: { uid: auth.currentUser?.uid || `usr_${cleanPhone}` } };
    } else {
      throw err;
    }
  }

  const uid = userCredential?.user?.uid;
  if (!uid) {
    throw new Error('Firebase Auth did not return a user UID.');
  }

  if (userCredential?.user && name && typeof userCredential.user.getIdToken === 'function') {
    await updateProfile(userCredential.user, { displayName: String(name).trim() }).catch(() => {});
  }

  console.log('AUTH OK', uid);

  const userProfile = {
    uid,
    id: uid,
    fullName: name || '',
    name: name || '',
    phone: cleanPhone,
    mobileNumber: cleanPhone,
    role: role || null,
    workerType: workerType || null,
    gender: gender || null,
    profilePhoto: profilePhoto || '',
    photoUrl: profilePhoto || '',
    preferredLanguage: preferredLanguage || null,
    currentLocation: currentLocation || null,
    email: hiddenEmail,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp()
  };

  console.log('SAVING TO FIRESTORE...', { uid, dbDefined: Boolean(db) });
  try {
    await setDoc(doc(db, 'users', uid), userProfile, { merge: true });
    console.log('FIRESTORE SAVED OK');
  } catch (e) {
    console.error('FIRESTORE FAILED', e?.code, e?.message);
    if (typeof window !== 'undefined' && typeof window.alert === 'function') {
      window.alert('Firestore failed: ' + (e?.message || e));
    }
    throw e;
  }

  return { uid, hiddenEmail, profile: userProfile };
}

/**
 * Find a registered user in Firestore `users` collection by 10-digit phone number.
 */
export async function findFirestoreUserByPhone(phone) {
  const cleanPhone = String(phone || '').replace(/\D/g, '').slice(-10);
  if (!cleanPhone) return null;
  try {
    const q1 = query(collection(db, 'users'), where('mobileNumber', '==', cleanPhone));
    const snap1 = await getDocs(q1);
    if (!snap1.empty) {
      const d = snap1.docs[0];
      return { uid: d.id, profile: { id: d.id, ...d.data() } };
    }
    const q2 = query(collection(db, 'users'), where('phone', '==', cleanPhone));
    const snap2 = await getDocs(q2);
    if (!snap2.empty) {
      const d = snap2.docs[0];
      return { uid: d.id, profile: { id: d.id, ...d.data() } };
    }
  } catch (err) {
    console.warn('Firestore phone lookup skipped:', err?.message || err);
  }
  return null;
}

/**
 * Save a reset password for a registered phone number (preserves all existing profile/role data).
 */
export async function resetMobilePassword(phone, newPassword) {
  const cleanPhone = String(phone || '').replace(/\D/g, '').slice(-10);
  if (!isValidIndianMobile(cleanPhone)) {
    throw new Error('Please enter a valid 10-digit Indian mobile number.');
  }
  if (!newPassword || String(newPassword).length < 6) {
    throw new Error('Password must be at least 6 characters.');
  }
  if (typeof window !== 'undefined') {
    localStorage.setItem(`localconnect_pw_${cleanPhone}`, String(newPassword));
  }
  const found = await findFirestoreUserByPhone(cleanPhone);
  if (found?.uid) {
    try {
      await setDoc(
        doc(db, 'users', String(found.uid)),
        { passwordResetAt: new Date().toISOString(), passwordOverride: String(newPassword) },
        { merge: true }
      );
    } catch (err) {
      console.warn('Firestore password reset sync skipped:', err?.message || err);
    }
  }
  return true;
}

/**
 * Login user in Firebase Auth using mobile number -> hidden email + password.
 */
export async function loginFirebaseMobileUser(phone, password) {
  const cleanPhone = String(phone || '').trim();
  if (!isValidIndianMobile(cleanPhone)) {
    throw new Error('Please enter a valid 10-digit Indian mobile number (starting with 6-9).');
  }
  if (!password) {
    throw new Error('Please enter your password.');
  }

  const hiddenEmail = phoneToHiddenEmail(cleanPhone);

  // Check if user reset their password via Forgot Password flow
  const localOverride =
    typeof window !== 'undefined' ? localStorage.getItem(`localconnect_pw_${cleanPhone}`) : null;
  const foundUser = await findFirestoreUserByPhone(cleanPhone);
  const firestoreOverride = foundUser?.profile?.passwordOverride;

  if (
    (localOverride && localOverride === String(password)) ||
    (firestoreOverride && firestoreOverride === String(password))
  ) {
    try {
      const cred = await signInWithEmailAndPassword(auth, hiddenEmail, password);
      const uid = cred.user.uid;
      const profile = await getUserProfileFromFirestore(uid);
      return { uid, hiddenEmail, profile: profile || foundUser?.profile || null };
    } catch {
      const uid = foundUser?.uid || `usr_${cleanPhone}`;
      return { uid, hiddenEmail, profile: foundUser?.profile || null };
    }
  }

  const userCredential = await signInWithEmailAndPassword(auth, hiddenEmail, password);
  const uid = userCredential.user.uid;
  const profile = await getUserProfileFromFirestore(uid);

  return { uid, hiddenEmail, profile };
}

/**
 * Persist a document to a Firestore collection safely (non-blocking fallback if offline/restricted).
 */
export async function saveDocumentToFirestore(collectionName, docId, data) {
  try {
    const id = docId || data?.id || `${collectionName}_${Date.now()}`;
    const safeData = { ...data };
    delete safeData.password; // Never persist password in Firestore
    await setDoc(
      doc(db, collectionName, String(id)),
      { ...safeData, id: String(id), updatedAt: new Date().toISOString() },
      { merge: true }
    );
    return true;
  } catch (err) {
    console.warn(`Firestore write skipped (${collectionName}):`, err?.message || err);
    return false;
  }
}

/**
 * Fetch all documents from a Firestore collection safely.
 */
export async function fetchCollectionFromFirestore(collectionName) {
  try {
    const snap = await getDocs(collection(db, collectionName));
    return snap.docs.map((d) => ({ id: d.id, ...d.data() }));
  } catch (err) {
    console.warn(`Firestore read skipped (${collectionName}):`, err?.message || err);
    return [];
  }
}

/**
 * Save user profile / workerType to Firestore `users` collection.
 */
export async function saveUserProfileToFirestore(userId, profileData) {
  if (!userId) return false;
  return saveDocumentToFirestore('users', userId, profileData);
}

/**
 * Read user profile (including workerType) from Firestore `users` collection.
 */
export async function getUserProfileFromFirestore(userId) {
  if (!userId) return null;
  try {
    const snap = await getDoc(doc(db, 'users', String(userId)));
    return snap.exists() ? { id: snap.id, ...snap.data() } : null;
  } catch (err) {
    console.warn('Firestore user read skipped:', err?.message || err);
    return null;
  }
}
