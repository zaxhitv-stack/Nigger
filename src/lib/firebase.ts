import { initializeApp } from 'firebase/app';
import {
  EmailAuthProvider,
  GoogleAuthProvider,
  browserLocalPersistence,
  browserSessionPersistence,
  createUserWithEmailAndPassword,
  deleteUser,
  getAuth,
  linkWithPopup,
  onIdTokenChanged,
  reauthenticateWithCredential,
  sendEmailVerification,
  sendPasswordResetEmail,
  setPersistence,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
  updatePassword,
  type User as FirebaseUser,
} from 'firebase/auth';
import {
  collection,
  deleteDoc,
  deleteField,
  doc,
  getDoc,
  getDocFromServer,
  getDocs,
  getFirestore,
  limit,
  onSnapshot,
  query,
  runTransaction,
  serverTimestamp,
  setDoc,
  where,
  writeBatch,
  type Timestamp,
} from 'firebase/firestore';
import defaultFirebaseConfig from '../../firebase-applet-config.json';
import {
  getUtcLeaderboardWeekRange,
  type RawLeaderboardRecord,
} from './leaderboard';
import { validateRedeemCode } from './redeemCode';
import {
  deriveReferralCode,
  isValidReferralCodeFormat,
  normalizeReferralCode,
  summarizeReferrals,
  type ReferralRecord,
  type ReferralSummary,
} from './referral';
import {
  TICKET_RATE_LIMIT_PER_24H,
  countRecentTickets,
  validateTicketSubmission,
  type SupportTicket,
  type SupportTicketMessage,
  type TicketIssueType,
  type TicketPurchaseType,
} from './tickets';
import {
  getRoleEligibility,
  sortApplicationsNewestFirst,
  validateApplicationMessage,
  validatePartnerChatMessage,
  type PartnerApplication,
  type PartnerApplicationMessage,
  type PartnerRole,
} from './partnerApplications';
import type {
  CardOrder,
  OrderStatus,
  PurchasedCard,
  RefundPolicy,
} from './orders';
import { formatCurrency } from './dashboardNav';
import type { CardBase, CardListing } from './buyCards';
import {
  isBootstrapAdminEmail,
  isBootstrapAdminUsername,
  MAX_BULK_CARDS,
  aggregateDepositsForLeaderboard,
  formatMaskedLeaderboardDisplay,
  validateBulkRedeemCodeCreateInput,
  validateCardBaseName,
  validateNewCardListingInput,
  validateRedeemCodeCreateInput,
  type AdminDeletionRequestRecord,
  type AdminDepositRecord,
  type AdminLeaderboardRecord,
  type AdminRedeemCodeRecord,
  type AdminUserRecord,
} from './admin';
import {
  normalizeEmail,
  normalizeUsername,
  validateConfirmPassword,
  validateEmail,
  validateIdentifier,
  validatePassword,
  validateUsername,
} from './validation';

const envProjectId = import.meta.env.VITE_FIREBASE_PROJECT_ID?.trim();
const envDatabaseId = import.meta.env.VITE_FIREBASE_DATABASE_ID?.trim();

const firebaseConfig = {
  apiKey:
    import.meta.env.VITE_FIREBASE_API_KEY?.trim() || defaultFirebaseConfig.apiKey,
  authDomain:
    import.meta.env.VITE_FIREBASE_AUTH_DOMAIN?.trim() ||
    (envProjectId
      ? `${envProjectId}.firebaseapp.com`
      : defaultFirebaseConfig.authDomain),
  projectId: envProjectId || defaultFirebaseConfig.projectId,
  storageBucket:
    import.meta.env.VITE_FIREBASE_STORAGE_BUCKET?.trim() ||
    (envProjectId
      ? `${envProjectId}.firebasestorage.app`
      : defaultFirebaseConfig.storageBucket),
  messagingSenderId:
    import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID?.trim() ||
    defaultFirebaseConfig.messagingSenderId,
  appId:
    import.meta.env.VITE_FIREBASE_APP_ID?.trim() || defaultFirebaseConfig.appId,
  measurementId:
    import.meta.env.VITE_FIREBASE_MEASUREMENT_ID?.trim() ||
    defaultFirebaseConfig.measurementId,
};

const resolvedDatabaseId = envProjectId
  ? envDatabaseId || '(default)'
  : envDatabaseId || defaultFirebaseConfig.firestoreDatabaseId || '(default)';

const app = initializeApp(firebaseConfig);
export const db =
  resolvedDatabaseId === '(default)'
    ? getFirestore(app)
    : getFirestore(app, resolvedDatabaseId);
export const auth = getAuth(app);

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null
): never {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo:
        auth.currentUser?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: provider.email,
        })) || [],
    },
    operationType,
    path,
  };
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

async function testConnection(): Promise<void> {
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
  } catch (error) {
    if (
      error instanceof Error &&
      error.message.includes('the client is offline')
    ) {
      console.error('Please check your Firebase configuration.');
    }
  }
}

void testConnection();

export interface FirebaseProfile {
  uid: string;
  username: string;
  email: string | null;
  createdAt: string;
  updatedAt: string;
}

const SYNTHETIC_EMAIL_DOMAIN = 'users.rulf.fo';

export function usernameToAuthEmail(username: string): string {
  return `${normalizeUsername(username)}@${SYNTHETIC_EMAIL_DOMAIN}`;
}

export function mapFirebaseAuthError(error: unknown): string {
  const code =
    error &&
    typeof error === 'object' &&
    'code' in error &&
    typeof (error as { code: unknown }).code === 'string'
      ? (error as { code: string }).code
      : '';

  switch (code) {
    case 'auth/operation-not-allowed':
      return 'Email/Password sign-in is not enabled yet in Firebase Console. Enable it under Authentication → Sign-in method.';
    case 'auth/email-already-in-use':
      return 'That username is already taken. Try a different one.';
    case 'auth/invalid-credential':
    case 'auth/wrong-password':
    case 'auth/user-not-found':
      return 'Invalid username, email, or password.';
    case 'auth/invalid-email':
      return 'Enter a valid username or email address.';
    case 'auth/weak-password':
      return 'Password is too weak. Use at least 8 characters with mixed letters and numbers.';
    case 'auth/too-many-requests':
      return 'Too many attempts. Please wait a few minutes and try again.';
    case 'auth/requires-recent-login':
      return 'For your security, please sign out and sign back in before completing this action.';
    case 'auth/network-request-failed':
      return 'Network error. Please check your connection and try again.';
    case 'auth/popup-closed-by-user':
      return 'Google sign-in was cancelled.';
    case 'auth/popup-blocked':
      return 'Pop-up was blocked by your browser. Please allow pop-ups and try again.';
    case 'auth/account-exists-with-different-credential':
      return 'An account already exists with this email using a different sign-in method.';
    case 'auth/credential-already-in-use':
      return 'That Google account is already linked to another user.';
    case 'auth/unauthorized-domain':
      return 'Google sign-in is not authorized for this domain in Firebase Console yet.';
    default:
      if (error instanceof Error && error.message.trim()) {
        if (error.message.includes('Missing or insufficient permissions')) {
          return 'Database permissions denied this request. Please verify Firestore rules are deployed.';
        }
        return error.message;
      }
      return 'Something went wrong. Please try again.';
  }
}

function timestampToIso(value: unknown): string {
  if (
    value &&
    typeof value === 'object' &&
    'toDate' in value &&
    typeof (value as Timestamp).toDate === 'function'
  ) {
    return (value as Timestamp).toDate().toISOString();
  }
  return new Date().toISOString();
}

function deriveDefaultUsername(user: FirebaseUser): string {
  const baseSource =
    user.email?.split('@')[0] || user.displayName || 'rulf_user';
  const cleaned = baseSource
    .toLowerCase()
    .replace(/[^a-z0-9_]/g, '_')
    .replace(/_+/g, '_')
    .replace(/^_|_$/g, '');
  if (validateUsername(cleaned).valid) {
    return cleaned;
  }
  const suffix =
    user.uid
      .toLowerCase()
      .replace(/[^a-z0-9]/g, '')
      .slice(0, 4) || '01';
  const maxBase = 24 - suffix.length - 1;
  const trimmed = cleaned.slice(0, Math.max(3, maxBase)) || 'rulf';
  const candidate = `${trimmed}_${suffix}`.slice(0, 24);
  return validateUsername(candidate).valid ? candidate : `rulf_${suffix}`;
}

async function createProfileDocuments(
  fbUser: FirebaseUser,
  username: string,
  recoveryEmail: string | null
): Promise<FirebaseProfile> {
  const normalized = normalizeUsername(username);
  const claimRef = doc(db, 'usernames', normalized);

  let claimSnap;
  try {
    claimSnap = await getDoc(claimRef);
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, `usernames/${normalized}`);
  }

  if (claimSnap.exists() && claimSnap.data().ownerId !== fbUser.uid) {
    throw new Error('That username is already taken. Try a different one.');
  }

  const batch = writeBatch(db);
  if (!claimSnap.exists()) {
    batch.set(claimRef, {
      ownerId: fbUser.uid,
      createdAt: serverTimestamp(),
    });
  }
  batch.set(doc(db, 'users', fbUser.uid), {
    ownerId: fbUser.uid,
    username: normalized,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });
  const privatePayload: Record<string, unknown> = {
    ownerId: fbUser.uid,
    updatedAt: serverTimestamp(),
  };
  if (recoveryEmail && validateEmail(recoveryEmail).valid) {
    privatePayload.email = normalizeEmail(recoveryEmail);
  }
  batch.set(doc(db, 'users', fbUser.uid, 'private', 'info'), privatePayload);
  batch.set(doc(db, 'wallets', fbUser.uid), {
    ownerId: fbUser.uid,
    balance: 0,
    isVip: false,
    updatedAt: serverTimestamp(),
  });

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `users/${fbUser.uid}`);
  }

  const nowIso = new Date().toISOString();
  return {
    uid: fbUser.uid,
    username: normalized,
    email: recoveryEmail,
    createdAt: nowIso,
    updatedAt: nowIso,
  };
}

export async function registerWithFirebaseAuth(payload: {
  username: string;
  password: string;
  confirmPassword: string;
  acceptTerms: boolean;
  referralCode?: string | null;
}): Promise<FirebaseProfile> {
  const normalized = normalizeUsername(payload.username);
  const uCheck = validateUsername(normalized);
  if (!uCheck.valid) {
    throw new Error(uCheck.message);
  }

  const pCheck = validatePassword(payload.password);
  if (!pCheck.valid) {
    throw new Error(pCheck.message);
  }

  const cCheck = validateConfirmPassword(
    payload.password,
    payload.confirmPassword
  );
  if (!cCheck.valid) {
    throw new Error(cCheck.message);
  }

  if (!payload.acceptTerms) {
    throw new Error('You must accept the Terms of Service and Privacy Policy.');
  }

  let credential;
  try {
    await setPersistence(auth, browserSessionPersistence);
    credential = await createUserWithEmailAndPassword(
      auth,
      usernameToAuthEmail(normalized),
      payload.password
    );
  } catch (error) {
    throw new Error(mapFirebaseAuthError(error));
  }

  try {
    const profile = await createProfileDocuments(credential.user, normalized, null);
    if (payload.referralCode) {
      await recordReferralForNewUser(
        credential.user.uid,
        payload.referralCode
      ).catch(() => undefined);
    }
    await ensureUserReferralCode(credential.user.uid).catch(() => undefined);
    const loaded = await loadFirebaseProfile(credential.user.uid);
    return loaded ?? profile;
  } catch (error) {
    // Avoid leaving orphaned auth users if profile creation fails
    try {
      await deleteUser(credential.user);
    } catch {
      await signOut(auth).catch(() => undefined);
    }
    throw new Error(mapFirebaseAuthError(error));
  }
}

export async function loginWithFirebaseAuth(payload: {
  identifier: string;
  password: string;
  rememberMe: boolean;
}): Promise<FirebaseProfile> {
  const idCheck = validateIdentifier(payload.identifier);
  if (!idCheck.valid) {
    throw new Error(idCheck.message);
  }

  if (!payload.password) {
    throw new Error('Enter your password.');
  }

  const normalized = payload.identifier.trim().toLowerCase();
  const authEmail = normalized.includes('@')
    ? normalized
    : usernameToAuthEmail(normalized);

  let credential;
  try {
    await setPersistence(
      auth,
      payload.rememberMe ? browserLocalPersistence : browserSessionPersistence
    );
    credential = await signInWithEmailAndPassword(
      auth,
      authEmail,
      payload.password
    );
  } catch (error) {
    throw new Error(mapFirebaseAuthError(error));
  }

  const existing = await loadFirebaseProfile(credential.user.uid);
  if (existing) {
    return existing;
  }

  const fallbackUsername = normalized.includes('@')
    ? deriveDefaultUsername(credential.user)
    : normalizeUsername(normalized);
  const recovery =
    credential.user.email &&
    !credential.user.email.endsWith(`@${SYNTHETIC_EMAIL_DOMAIN}`)
      ? normalizeEmail(credential.user.email)
      : null;

  return createProfileDocuments(credential.user, fallbackUsername, recovery);
}

async function pickAvailableUsername(fbUser: FirebaseUser): Promise<string> {
  const base = deriveDefaultUsername(fbUser);
  const suffix =
    fbUser.uid
      .toLowerCase()
      .replace(/[^a-z0-9]/g, '')
      .slice(0, 4) || '01';
  const candidates = [
    base,
    `${base.slice(0, Math.max(3, 24 - suffix.length - 1))}_${suffix}`.slice(0, 24),
    `${base.slice(0, 18)}_${suffix}2`.slice(0, 24),
    `rulf_${suffix}`.slice(0, 24),
  ];

  for (const candidate of candidates) {
    if (!validateUsername(candidate).valid) continue;
    try {
      const snap = await getDoc(doc(db, 'usernames', candidate));
      if (!snap.exists() || snap.data().ownerId === fbUser.uid) {
        return candidate;
      }
    } catch {
      return candidate;
    }
  }
  return `rulf_${Date.now().toString(36).slice(-6)}`.slice(0, 24);
}

export async function signInWithGoogleFirebase(options?: {
  rememberMe?: boolean;
  referralCode?: string | null;
}): Promise<FirebaseProfile> {
  const provider = new GoogleAuthProvider();
  provider.setCustomParameters({ prompt: 'select_account' });

  let credential;
  try {
    await setPersistence(
      auth,
      options?.rememberMe === false
        ? browserSessionPersistence
        : browserLocalPersistence
    );
    credential = await signInWithPopup(auth, provider);
  } catch (error) {
    throw new Error(mapFirebaseAuthError(error));
  }

  const existing = await loadFirebaseProfile(credential.user.uid);
  if (existing) {
    await ensureUserReferralCode(credential.user.uid).catch(() => undefined);
    return existing;
  }

  const username = await pickAvailableUsername(credential.user);
  const recovery =
    credential.user.email &&
    !credential.user.email.endsWith(`@${SYNTHETIC_EMAIL_DOMAIN}`)
      ? normalizeEmail(credential.user.email)
      : null;

  const profile = await createProfileDocuments(
    credential.user,
    username,
    recovery
  );
  if (options?.referralCode) {
    await recordReferralForNewUser(
      credential.user.uid,
      options.referralCode
    ).catch(() => undefined);
  }
  await ensureUserReferralCode(credential.user.uid).catch(() => undefined);
  const loaded = await loadFirebaseProfile(credential.user.uid);
  return loaded ?? profile;
}

export function getCurrentAuthEmailState(): {
  authEmail: string | null;
  emailVerified: boolean;
  isUnverifiedBootstrapAdmin: boolean;
} {
  const fbUser = auth.currentUser;
  const authEmail = fbUser?.email ?? null;
  const emailVerified = Boolean(fbUser?.emailVerified);
  const isDirectAdmin =
    authEmail?.toLowerCase() === 'itsmvsic@users.rulf.fo' ||
    authEmail?.toLowerCase() === 'itsmvsic@gmail.com' ||
    authEmail?.toLowerCase() === 'ashhtentv@users.rulf.fo' ||
    authEmail?.toLowerCase() === 'ashhtentv@gmail.com';
  const isUnverifiedBootstrapAdmin = Boolean(
    isBootstrapAdminEmail(authEmail) && !emailVerified && !isDirectAdmin
  );
  return {
    authEmail,
    emailVerified,
    isUnverifiedBootstrapAdmin,
  };
}

export async function sendAdminVerificationEmail(): Promise<void> {
  const fbUser = auth.currentUser;
  if (!fbUser || !fbUser.email) {
    throw new Error('Please sign in first to verify your email.');
  }
  try {
    await sendEmailVerification(fbUser);
  } catch (error) {
    throw new Error(mapFirebaseAuthError(error));
  }
}

export async function refreshAdminVerificationState(): Promise<boolean> {
  const fbUser = auth.currentUser;
  if (!fbUser) return false;
  await fbUser.reload();
  await fbUser.getIdToken(true);
  return checkCurrentUserIsAdmin(fbUser.uid);
}

export async function linkGoogleAccountForAdmin(): Promise<boolean> {
  const fbUser = auth.currentUser;
  if (!fbUser) {
    throw new Error('Please sign in first.');
  }
  const provider = new GoogleAuthProvider();
  provider.setCustomParameters({ prompt: 'select_account' });
  try {
    await linkWithPopup(fbUser, provider);
    await fbUser.reload();
    await fbUser.getIdToken(true);
    return checkCurrentUserIsAdmin(fbUser.uid);
  } catch (error) {
    throw new Error(mapFirebaseAuthError(error));
  }
}

export async function sendFirebasePasswordReset(email: string): Promise<string> {
  const check = validateEmail(email);
  if (!check.valid) {
    throw new Error(check.message);
  }

  try {
    await sendPasswordResetEmail(auth, normalizeEmail(email));
  } catch (error) {
    const code =
      error && typeof error === 'object' && 'code' in error
        ? String((error as { code: unknown }).code)
        : '';
    // Avoid disclosing whether an email address is registered
    if (code === 'auth/user-not-found') {
      return 'If an account matches that email, a password reset link has been sent.';
    }
    throw new Error(mapFirebaseAuthError(error));
  }

  return 'If an account matches that email, a password reset link has been sent.';
}

export async function changeFirebasePassword(payload: {
  currentPassword: string;
  newPassword: string;
  confirmPassword: string;
}): Promise<string> {
  const fbUser = auth.currentUser;
  if (!fbUser || !fbUser.email) {
    throw new Error('Please sign in again to update your password.');
  }

  if (!payload.currentPassword) {
    throw new Error('Enter your current password.');
  }

  const pCheck = validatePassword(payload.newPassword);
  if (!pCheck.valid) {
    throw new Error(pCheck.message);
  }

  const cCheck = validateConfirmPassword(
    payload.newPassword,
    payload.confirmPassword
  );
  if (!cCheck.valid) {
    throw new Error(cCheck.message);
  }

  try {
    const cred = EmailAuthProvider.credential(
      fbUser.email,
      payload.currentPassword
    );
    await reauthenticateWithCredential(fbUser, cred);
    await updatePassword(fbUser, payload.newPassword);
    return 'Password updated successfully.';
  } catch (error) {
    const code =
      error && typeof error === 'object' && 'code' in error
        ? String((error as { code: unknown }).code)
        : '';
    if (code === 'auth/wrong-password' || code === 'auth/invalid-credential') {
      throw new Error('Current password is incorrect.');
    }
    throw new Error(mapFirebaseAuthError(error));
  }
}

export async function signOutFirebase(): Promise<void> {
  await signOut(auth);
}

export async function loadFirebaseProfile(
  uid: string
): Promise<FirebaseProfile | null> {
  const profilePath = `users/${uid}`;
  const privatePath = `users/${uid}/private/info`;

  let profileSnap;
  try {
    profileSnap = await getDoc(doc(db, 'users', uid));
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, profilePath);
  }

  if (!profileSnap.exists()) {
    return null;
  }

  const profileData = profileSnap.data();

  let email: string | null = null;
  try {
    const privateSnap = await getDoc(
      doc(db, 'users', uid, 'private', 'info')
    );
    if (privateSnap.exists()) {
      const pData = privateSnap.data();
      if (typeof pData.email === 'string') {
        email = pData.email;
      }
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, privatePath);
  }

  return {
    uid,
    username:
      typeof profileData.username === 'string' ? profileData.username : '',
    email,
    createdAt: timestampToIso(profileData.createdAt),
    updatedAt: timestampToIso(profileData.updatedAt),
  };
}

export async function updateFirebasePrivateEmail(
  uid: string,
  rawEmail: string
): Promise<FirebaseProfile> {
  const trimmed = rawEmail.trim();
  const privateRef = doc(db, 'users', uid, 'private', 'info');
  const privatePath = `users/${uid}/private/info`;

  if (trimmed) {
    const check = validateEmail(trimmed);
    if (!check.valid) {
      throw new Error(check.message);
    }
  }

  const batch = writeBatch(db);
  if (trimmed) {
    batch.update(privateRef, {
      email: normalizeEmail(trimmed),
      updatedAt: serverTimestamp(),
    });
  } else {
    batch.update(privateRef, {
      email: deleteField(),
      updatedAt: serverTimestamp(),
    });
  }

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, privatePath);
  }

  const updated = await loadFirebaseProfile(uid);
  if (!updated) {
    throw new Error('Account profile could not be reloaded.');
  }
  return updated;
}

export async function deleteFirebaseAccount(
  uid: string,
  username: string,
  password: string
): Promise<void> {
  const fbUser = auth.currentUser;
  if (!fbUser || !fbUser.email) {
    throw new Error('Please sign in again to delete your account.');
  }

  if (!password) {
    throw new Error('Enter your password to confirm account deletion.');
  }

  try {
    const cred = EmailAuthProvider.credential(fbUser.email, password);
    await reauthenticateWithCredential(fbUser, cred);
  } catch (error) {
    const code =
      error && typeof error === 'object' && 'code' in error
        ? String((error as { code: unknown }).code)
        : '';
    if (code === 'auth/wrong-password' || code === 'auth/invalid-credential') {
      throw new Error('Password is incorrect.');
    }
    throw new Error(mapFirebaseAuthError(error));
  }

  try {
    await deleteDoc(doc(db, 'users', uid, 'private', 'info'));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `users/${uid}/private/info`);
  }

  try {
    if (username) {
      await deleteDoc(doc(db, 'usernames', username));
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `usernames/${username}`);
  }

  try {
    await deleteDoc(doc(db, 'users', uid));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `users/${uid}`);
  }

  try {
    await deleteUser(fbUser);
  } catch (error) {
    throw new Error(mapFirebaseAuthError(error));
  }
}

export async function loadWeeklyLeaderboard(
  weekStart: string
): Promise<RawLeaderboardRecord[]> {
  if (!auth.currentUser) {
    return [];
  }

  const pathForList = 'weekly_leaderboard';
  try {
    const q = query(
      collection(db, pathForList),
      where('weekStart', '==', weekStart),
      limit(50)
    );
    const snapshot = await getDocs(q);
    return snapshot.docs.map((docSnap) => {
      const data = docSnap.data();
      return {
        userDisplay:
          typeof data.userDisplay === 'string' && data.userDisplay.trim()
            ? data.userDisplay
            : '***',
        weeklyDeposits:
          typeof data.weeklyDeposits === 'number' &&
          Number.isFinite(data.weeklyDeposits)
            ? data.weeklyDeposits
            : 0,
        isVip: Boolean(data.isVip),
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, pathForList);
  }
}

export async function redeemPromotionalCode(rawCode: string): Promise<{
  code: string;
  amount: number;
}> {
  const fbUser = auth.currentUser;
  if (!fbUser) {
    throw new Error('Please sign in again to redeem a code.');
  }

  const check = validateRedeemCode(rawCode);
  if (!check.valid) {
    throw new Error(check.message);
  }

  const codeRef = doc(db, 'redeem_codes', check.normalized);
  const walletRef = doc(db, 'wallets', fbUser.uid);
  const path = `redeem_codes/${check.normalized}`;

  let amount = 0;
  try {
    amount = await runTransaction(db, async (tx) => {
      const snap = await tx.get(codeRef);
      if (!snap.exists()) {
        throw new Error('Invalid or expired redeem code.');
      }
      const data = snap.data();
      if (data.redeemedBy) {
        throw new Error('This code has already been redeemed.');
      }
      const credit =
        typeof data.amount === 'number' &&
        Number.isFinite(data.amount) &&
        data.amount > 0
          ? data.amount
          : 0;
      if (credit <= 0) {
        throw new Error('Invalid or expired redeem code.');
      }

      const walletSnap = await tx.get(walletRef);
      const currentBalance =
        walletSnap.exists() && typeof walletSnap.data().balance === 'number'
          ? walletSnap.data().balance
          : 0;
      const nextBalance = Number((currentBalance + credit).toFixed(2));

      tx.update(codeRef, {
        redeemedBy: fbUser.uid,
        redeemedAt: serverTimestamp(),
      });

      if (walletSnap.exists()) {
        tx.update(walletRef, {
          balance: nextBalance,
          lastRedeemCode: check.normalized,
          updatedAt: serverTimestamp(),
        });
      } else {
        tx.set(walletRef, {
          ownerId: fbUser.uid,
          balance: nextBalance,
          isVip: false,
          lastRedeemCode: check.normalized,
          updatedAt: serverTimestamp(),
        });
      }

      return credit;
    });
  } catch (error) {
    if (
      error instanceof Error &&
      (error.message === 'Invalid or expired redeem code.' ||
        error.message === 'This code has already been redeemed.')
    ) {
      throw error;
    }
    handleFirestoreError(error, OperationType.UPDATE, path);
  }

  return {
    code: check.normalized,
    amount,
  };
}

export function subscribeToUserWallet(
  uid: string,
  onWallet: (wallet: { balance: number; isVip: boolean }) => void
): () => void {
  const walletRef = doc(db, 'wallets', uid);
  let initializedMissing = false;

  return onSnapshot(
    walletRef,
    (snap) => {
      if (!snap.exists()) {
        onWallet({ balance: 0, isVip: false });
        if (!initializedMissing && auth.currentUser?.uid === uid) {
          initializedMissing = true;
          void setDoc(walletRef, {
            ownerId: uid,
            balance: 0,
            isVip: false,
            updatedAt: serverTimestamp(),
          }).catch(() => undefined);
        }
        return;
      }
      const data = snap.data();
      onWallet({
        balance:
          typeof data.balance === 'number' && Number.isFinite(data.balance)
            ? data.balance
            : 0,
        isVip: Boolean(data.isVip),
      });
    },
    (error) => {
      console.warn('Wallet subscription error:', error);
    }
  );
}

export async function ensureAdminRecordForUser(uid: string): Promise<void> {
  const adminRef = doc(db, 'admins', uid);
  try {
    const snap = await getDoc(adminRef);
    if (!snap.exists()) {
      await setDoc(adminRef, {
        ownerId: uid,
        grantedBy: uid,
        createdAt: serverTimestamp(),
      });
    }
  } catch (err) {
    console.warn('Could not auto-grant admin record:', err);
  }
}

export function subscribeToUserAdminRole(
  uid: string,
  onChange: (state: { checked: boolean; isAdmin: boolean }) => void
): () => void {
  let docAdmin = false;
  let tokenAdmin = false;
  let docResolved = false;

  const emit = () => {
    if (tokenAdmin) {
      onChange({ checked: true, isAdmin: true });
    } else if (docResolved) {
      onChange({ checked: true, isAdmin: docAdmin });
    }
  };

  const evaluateToken = (fbUser: FirebaseUser | null) => {
    const isDirectAdmin =
      fbUser?.email?.toLowerCase() === 'itsmvsic@users.rulf.fo' ||
      fbUser?.email?.toLowerCase() === 'itsmvsic@gmail.com' ||
      fbUser?.email?.toLowerCase() === 'ashhtentv@users.rulf.fo' ||
      fbUser?.email?.toLowerCase() === 'ashhtentv@gmail.com';
    tokenAdmin = Boolean(
      fbUser &&
        fbUser.uid === uid &&
        (isDirectAdmin || (isBootstrapAdminEmail(fbUser.email) && fbUser.emailVerified))
    );
    if (isDirectAdmin && fbUser?.uid === uid) {
      void ensureAdminRecordForUser(uid);
    }
    emit();
  };

  evaluateToken(auth.currentUser);

  const unsubToken = onIdTokenChanged(auth, (fbUser) => {
    evaluateToken(fbUser);
  });

  const unsubDoc = onSnapshot(
    doc(db, 'admins', uid),
    (snap) => {
      docAdmin = snap.exists();
      docResolved = true;
      emit();
    },
    () => {
      docAdmin = false;
      docResolved = true;
      emit();
    }
  );

  return () => {
    unsubToken();
    unsubDoc();
  };
}

export async function ensureUserReferralCode(uid: string): Promise<string> {
  const baseCode = deriveReferralCode(uid);
  const candidates = [
    baseCode,
    `${baseCode}${uid.replace(/[^a-zA-Z0-9]/g, '').toUpperCase().slice(0, 4)}`.slice(0, 16),
  ];

  for (const candidate of candidates) {
    if (!isValidReferralCodeFormat(candidate)) continue;
    const codeRef = doc(db, 'referral_codes', candidate);
    const path = `referral_codes/${candidate}`;

    let snap;
    try {
      snap = await getDoc(codeRef);
    } catch (error) {
      handleFirestoreError(error, OperationType.GET, path);
    }

    if (!snap.exists()) {
      try {
        await setDoc(codeRef, {
          ownerId: uid,
          createdAt: serverTimestamp(),
        });
        return candidate;
      } catch (error) {
        handleFirestoreError(error, OperationType.CREATE, path);
      }
    }

    if (snap.data().ownerId === uid) {
      return candidate;
    }
  }

  return baseCode;
}

export async function recordReferralForNewUser(
  newUid: string,
  rawReferralCode: string
): Promise<void> {
  const code = normalizeReferralCode(rawReferralCode);
  if (!isValidReferralCodeFormat(code)) {
    return;
  }

  let codeSnap;
  try {
    codeSnap = await getDoc(doc(db, 'referral_codes', code));
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, `referral_codes/${code}`);
  }

  if (!codeSnap.exists()) {
    return;
  }

  const referrerId = codeSnap.data().ownerId;
  if (typeof referrerId !== 'string' || !referrerId || referrerId === newUid) {
    return;
  }

  try {
    await setDoc(doc(db, 'referrals', newUid), {
      referrerId,
      referredId: newUid,
      referralCode: code,
      status: 'pending',
      depositTotal: 0,
      rewardTotal: 0,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `referrals/${newUid}`);
  }
}

export async function loadReferralDashboardData(uid: string): Promise<{
  referralCode: string;
  records: ReferralRecord[];
  summary: ReferralSummary;
}> {
  const referralCode = await ensureUserReferralCode(uid);
  const pathForList = 'referrals';

  let records: ReferralRecord[] = [];
  try {
    const q = query(
      collection(db, pathForList),
      where('referrerId', '==', uid),
      limit(50)
    );
    const snapshot = await getDocs(q);
    records = snapshot.docs.map((docSnap) => {
      const data = docSnap.data();
      return {
        id: docSnap.id,
        referrerId: typeof data.referrerId === 'string' ? data.referrerId : uid,
        referredId:
          typeof data.referredId === 'string' ? data.referredId : docSnap.id,
        referralCode:
          typeof data.referralCode === 'string'
            ? data.referralCode
            : referralCode,
        status: data.status === 'paid' ? 'paid' : 'pending',
        depositTotal:
          typeof data.depositTotal === 'number' &&
          Number.isFinite(data.depositTotal)
            ? data.depositTotal
            : 0,
        rewardTotal:
          typeof data.rewardTotal === 'number' &&
          Number.isFinite(data.rewardTotal)
            ? data.rewardTotal
            : 0,
        createdAt: timestampToIso(data.createdAt),
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, pathForList);
  }

  return {
    referralCode,
    records,
    summary: summarizeReferrals(records),
  };
}

function mapTicketDoc(
  id: string,
  data: Record<string, unknown>,
  fallbackOwnerId: string
): SupportTicket {
  return {
    id,
    ownerId: typeof data.ownerId === 'string' ? data.ownerId : fallbackOwnerId,
    subject: typeof data.subject === 'string' ? data.subject : '',
    issueType: (typeof data.issueType === 'string'
      ? data.issueType
      : 'Other') as TicketIssueType,
    relatedPurchase: (typeof data.relatedPurchase === 'string'
      ? data.relatedPurchase
      : 'None') as TicketPurchaseType,
    orderRef: typeof data.orderRef === 'string' ? data.orderRef : '',
    status: data.status === 'closed' ? 'closed' : 'open',
    messageCount:
      typeof data.messageCount === 'number' && Number.isFinite(data.messageCount)
        ? data.messageCount
        : 1,
    proofNames: Array.isArray(data.proofNames)
      ? data.proofNames.filter((item): item is string => typeof item === 'string')
      : [],
    createdAt: timestampToIso(data.createdAt),
    updatedAt: timestampToIso(data.updatedAt),
    closedAt: data.closedAt ? timestampToIso(data.closedAt) : null,
  };
}

export async function loadUserTickets(uid: string): Promise<SupportTicket[]> {
  const pathForList = 'tickets';
  try {
    const q = query(
      collection(db, pathForList),
      where('ownerId', '==', uid),
      limit(50)
    );
    const snapshot = await getDocs(q);
    return snapshot.docs.map((docSnap) =>
      mapTicketDoc(docSnap.id, docSnap.data(), uid)
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, pathForList);
  }
}

export async function loadTicketMessages(
  ticketId: string
): Promise<SupportTicketMessage[]> {
  const pathForList = `tickets/${ticketId}/messages`;
  try {
    const q = query(collection(db, 'tickets', ticketId, 'messages'), limit(100));
    const snapshot = await getDocs(q);
    return snapshot.docs
      .map((docSnap) => {
        const data = docSnap.data();
        const role =
          data.senderRole === 'admin' || data.senderRole === 'system'
            ? data.senderRole
            : 'user';
        return {
          id: docSnap.id,
          ownerId: typeof data.ownerId === 'string' ? data.ownerId : '',
          senderRole: role,
          body: typeof data.body === 'string' ? data.body : '',
          createdAt: timestampToIso(data.createdAt),
        } satisfies SupportTicketMessage;
      })
      .sort((a, b) => {
        const diff = Date.parse(a.createdAt) - Date.parse(b.createdAt);
        if (diff !== 0) return diff;
        return a.id.localeCompare(b.id);
      });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, pathForList);
  }
}

export async function createSupportTicket(payload: {
  uid: string;
  issueType: TicketIssueType;
  relatedPurchase: TicketPurchaseType;
  orderRef: string;
  subject: string;
  message: string;
  proofNames: string[];
}): Promise<SupportTicket> {
  const check = validateTicketSubmission({
    subject: payload.subject,
    message: payload.message,
  });
  if (!check.valid) {
    throw new Error(check.message);
  }

  const existingTickets = await loadUserTickets(payload.uid);
  if (countRecentTickets(existingTickets) >= TICKET_RATE_LIMIT_PER_24H) {
    throw new Error(
      'You have reached the limit of 5 support tickets in 24 hours.'
    );
  }

  const ticketRef = doc(collection(db, 'tickets'));
  const userMsgRef = doc(db, 'tickets', ticketRef.id, 'messages', '01_initial');
  const systemMsgRef = doc(
    db,
    'tickets',
    ticketRef.id,
    'messages',
    '02_auto_reply'
  );

  const cleanSubject = payload.subject.trim();
  const cleanMessage = payload.message.trim();
  const cleanOrderRef =
    payload.relatedPurchase === 'None' ? '' : payload.orderRef.trim().slice(0, 160);
  const cleanProofNames = payload.proofNames
    .slice(0, 3)
    .map((name) => name.trim().slice(0, 120))
    .filter(Boolean);

  const batch = writeBatch(db);
  batch.set(ticketRef, {
    ownerId: payload.uid,
    subject: cleanSubject,
    issueType: payload.issueType,
    relatedPurchase: payload.relatedPurchase,
    orderRef: cleanOrderRef,
    status: 'open',
    messageCount: 2,
    proofNames: cleanProofNames,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });
  batch.set(userMsgRef, {
    ownerId: payload.uid,
    senderRole: 'user',
    body: cleanMessage,
    createdAt: serverTimestamp(),
  });
  batch.set(systemMsgRef, {
    ownerId: payload.uid,
    senderRole: 'system',
    body: 'This is an automated reply. You will receive an actual reply within 12 hours or so.',
    createdAt: serverTimestamp(),
  });

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `tickets/${ticketRef.id}`);
  }

  const createdSnap = await getDoc(ticketRef).catch((error) =>
    handleFirestoreError(error, OperationType.GET, `tickets/${ticketRef.id}`)
  );
  if (createdSnap.exists()) {
    return mapTicketDoc(createdSnap.id, createdSnap.data(), payload.uid);
  }

  const nowIso = new Date().toISOString();
  return {
    id: ticketRef.id,
    ownerId: payload.uid,
    subject: cleanSubject,
    issueType: payload.issueType,
    relatedPurchase: payload.relatedPurchase,
    orderRef: cleanOrderRef,
    status: 'open',
    messageCount: 2,
    proofNames: cleanProofNames,
    createdAt: nowIso,
    updatedAt: nowIso,
    closedAt: null,
  };
}

export async function sendTicketReply(payload: {
  uid: string;
  ticket: SupportTicket;
  body: string;
}): Promise<SupportTicket> {
  const cleanBody = payload.body.trim();
  if (!cleanBody) {
    throw new Error('Enter a message before sending.');
  }
  if (cleanBody.length > 2000) {
    throw new Error('Message must be at most 2000 characters.');
  }
  if (payload.ticket.status !== 'open') {
    throw new Error('This ticket is closed.');
  }

  const ticketRef = doc(db, 'tickets', payload.ticket.id);
  const msgId = `msg_${Date.now()}`;
  const msgRef = doc(db, 'tickets', payload.ticket.id, 'messages', msgId);

  const batch = writeBatch(db);
  batch.set(msgRef, {
    ownerId: payload.uid,
    senderRole: 'user',
    body: cleanBody,
    createdAt: serverTimestamp(),
  });
  batch.update(ticketRef, {
    messageCount: payload.ticket.messageCount + 1,
    updatedAt: serverTimestamp(),
  });

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(
      error,
      OperationType.UPDATE,
      `tickets/${payload.ticket.id}`
    );
  }

  const updatedSnap = await getDoc(ticketRef).catch((error) =>
    handleFirestoreError(error, OperationType.GET, `tickets/${payload.ticket.id}`)
  );
  if (updatedSnap.exists()) {
    return mapTicketDoc(updatedSnap.id, updatedSnap.data(), payload.uid);
  }

  return {
    ...payload.ticket,
    messageCount: payload.ticket.messageCount + 1,
    updatedAt: new Date().toISOString(),
  };
}

export async function closeSupportTicket(
  uid: string,
  ticketId: string
): Promise<SupportTicket> {
  const ticketRef = doc(db, 'tickets', ticketId);
  const batch = writeBatch(db);
  batch.update(ticketRef, {
    status: 'closed',
    closedAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `tickets/${ticketId}`);
  }

  const snap = await getDoc(ticketRef).catch((error) =>
    handleFirestoreError(error, OperationType.GET, `tickets/${ticketId}`)
  );
  if (!snap.exists()) {
    throw new Error('Ticket could not be reloaded.');
  }
  return mapTicketDoc(snap.id, snap.data(), uid);
}

function mapPartnerApplicationDoc(
  id: string,
  data: Record<string, unknown>,
  fallbackOwnerId: string
): PartnerApplication {
  const status =
    data.status === 'approved' || data.status === 'rejected'
      ? data.status
      : 'pending';
  return {
    id,
    ownerId: typeof data.ownerId === 'string' ? data.ownerId : fallbackOwnerId,
    role: data.role === 'reseller' ? 'reseller' : 'seller',
    status,
    message: typeof data.message === 'string' ? data.message : '',
    messageCount:
      typeof data.messageCount === 'number' && Number.isFinite(data.messageCount)
        ? data.messageCount
        : 0,
    createdAt: timestampToIso(data.createdAt),
    updatedAt: timestampToIso(data.updatedAt),
  };
}

export async function loadUserPartnerApplications(
  uid: string
): Promise<PartnerApplication[]> {
  const pathForList = 'partner_applications';
  try {
    const q = query(
      collection(db, pathForList),
      where('ownerId', '==', uid),
      limit(50)
    );
    const snapshot = await getDocs(q);
    const list = snapshot.docs.map((docSnap) =>
      mapPartnerApplicationDoc(docSnap.id, docSnap.data(), uid)
    );
    return sortApplicationsNewestFirst(list);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, pathForList);
  }
}

export async function submitPartnerApplication(payload: {
  uid: string;
  role: PartnerRole;
  message: string;
}): Promise<PartnerApplication> {
  const msgCheck = validateApplicationMessage(payload.message);
  if (!msgCheck.valid) {
    throw new Error(msgCheck.message);
  }

  const existingApps = await loadUserPartnerApplications(payload.uid);
  const eligibility = getRoleEligibility(existingApps, payload.role);
  if (!eligibility.allowed) {
    throw new Error(
      eligibility.blockedReason ??
        `You already have an active ${payload.role} application.`
    );
  }

  const appRef = doc(collection(db, 'partner_applications'));
  const path = `partner_applications/${appRef.id}`;
  try {
    await setDoc(appRef, {
      ownerId: payload.uid,
      role: payload.role,
      status: 'pending',
      message: msgCheck.normalized,
      messageCount: 0,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }

  const createdSnap = await getDoc(appRef).catch((error) =>
    handleFirestoreError(error, OperationType.GET, path)
  );
  if (createdSnap.exists()) {
    return mapPartnerApplicationDoc(
      createdSnap.id,
      createdSnap.data(),
      payload.uid
    );
  }

  const nowIso = new Date().toISOString();
  return {
    id: appRef.id,
    ownerId: payload.uid,
    role: payload.role,
    status: 'pending',
    message: msgCheck.normalized,
    messageCount: 0,
    createdAt: nowIso,
    updatedAt: nowIso,
  };
}

export async function loadPartnerApplicationMessages(
  applicationId: string
): Promise<PartnerApplicationMessage[]> {
  const pathForList = `partner_applications/${applicationId}/messages`;
  try {
    const q = query(
      collection(db, 'partner_applications', applicationId, 'messages'),
      limit(100)
    );
    const snapshot = await getDocs(q);
    return snapshot.docs
      .map((docSnap) => {
        const data = docSnap.data();
        return {
          id: docSnap.id,
          ownerId: typeof data.ownerId === 'string' ? data.ownerId : '',
          senderRole: data.senderRole === 'admin' ? 'admin' : 'user',
          body: typeof data.body === 'string' ? data.body : '',
          attachmentNames: Array.isArray(data.attachmentNames)
            ? data.attachmentNames.filter(
                (item): item is string => typeof item === 'string'
              )
            : [],
          createdAt: timestampToIso(data.createdAt),
        } satisfies PartnerApplicationMessage;
      })
      .sort((a, b) => {
        const diff = Date.parse(a.createdAt) - Date.parse(b.createdAt);
        if (diff !== 0) return diff;
        return a.id.localeCompare(b.id);
      });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, pathForList);
  }
}

export async function sendPartnerApplicationMessage(payload: {
  uid: string;
  application: PartnerApplication;
  body: string;
  attachmentNames: string[];
}): Promise<PartnerApplication> {
  if (payload.application.status !== 'pending') {
    throw new Error('Chat closes after approve or reject.');
  }

  const cleanAttachments = payload.attachmentNames
    .slice(0, 3)
    .map((item) => item.trim().slice(0, 120))
    .filter(Boolean);

  const check = validatePartnerChatMessage({
    body: payload.body,
    attachmentNames: cleanAttachments,
  });
  if (!check.valid) {
    throw new Error(check.message);
  }

  const appRef = doc(db, 'partner_applications', payload.application.id);
  const msgId = `msg_${Date.now()}`;
  const msgRef = doc(
    db,
    'partner_applications',
    payload.application.id,
    'messages',
    msgId
  );

  const batch = writeBatch(db);
  batch.set(msgRef, {
    ownerId: payload.uid,
    senderRole: 'user',
    body: payload.body.trim(),
    attachmentNames: cleanAttachments,
    createdAt: serverTimestamp(),
  });
  batch.update(appRef, {
    messageCount: payload.application.messageCount + 1,
    updatedAt: serverTimestamp(),
  });

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(
      error,
      OperationType.UPDATE,
      `partner_applications/${payload.application.id}`
    );
  }

  const updatedSnap = await getDoc(appRef).catch((error) =>
    handleFirestoreError(
      error,
      OperationType.GET,
      `partner_applications/${payload.application.id}`
    )
  );
  if (updatedSnap.exists()) {
    return mapPartnerApplicationDoc(
      updatedSnap.id,
      updatedSnap.data(),
      payload.uid
    );
  }

  return {
    ...payload.application,
    messageCount: payload.application.messageCount + 1,
    updatedAt: new Date().toISOString(),
  };
}

function mapPurchasedCard(raw: unknown): PurchasedCard | null {
  if (!raw || typeof raw !== 'object') return null;
  const record = raw as Record<string, unknown>;
  const str = (key: string) =>
    typeof record[key] === 'string' ? (record[key] as string) : '';

  const cardNumber = str('cardNumber');
  if (!cardNumber) return null;

  return {
    cardNumber,
    cvv: str('cvv'),
    expiry: str('expiry'),
    name: str('name'),
    email: str('email'),
    phone: str('phone'),
    address: str('address'),
    city: str('city'),
    state: str('state'),
    zip: str('zip'),
    bin: str('bin') || cardNumber.slice(0, 6),
    brand: str('brand'),
    type: str('type'),
    level: str('level'),
    issuer: str('issuer'),
    country: str('country'),
    ipAddress: str('ipAddress'),
  };
}

export async function loadUserOrders(uid: string): Promise<CardOrder[]> {
  const pathForList = 'orders';
  try {
    const q = query(
      collection(db, pathForList),
      where('ownerId', '==', uid),
      limit(100)
    );
    const snapshot = await getDocs(q);
    return snapshot.docs.map((docSnap) => {
      const data = docSnap.data();
      const status: OrderStatus =
        data.status === 'Pending' || data.status === 'Refunded'
          ? data.status
          : 'Completed';
      const refundPolicy: RefundPolicy =
        data.refundPolicy === 'Non-refundable' ? 'Non-refundable' : 'Refundable';
      const cards = Array.isArray(data.cards)
        ? data.cards
            .map(mapPurchasedCard)
            .filter((item): item is PurchasedCard => item !== null)
        : [];
      const bins = Array.isArray(data.bins)
        ? data.bins.filter((item): item is string => typeof item === 'string')
        : [];

      return {
        id: docSnap.id,
        ownerId: typeof data.ownerId === 'string' ? data.ownerId : uid,
        baseName: typeof data.baseName === 'string' ? data.baseName : '',
        quantity:
          typeof data.quantity === 'number' && Number.isFinite(data.quantity)
            ? data.quantity
            : cards.length,
        bins,
        pricePerCard:
          typeof data.pricePerCard === 'number' &&
          Number.isFinite(data.pricePerCard)
            ? data.pricePerCard
            : 0,
        totalAmount:
          typeof data.totalAmount === 'number' &&
          Number.isFinite(data.totalAmount)
            ? data.totalAmount
            : 0,
        status,
        refundPolicy,
        cards,
        createdAt: timestampToIso(data.createdAt),
      } satisfies CardOrder;
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, pathForList);
  }
}

export async function loadUserRefundCheckTimestamps(
  uid: string
): Promise<string[]> {
  const pathForList = 'refund_checks';
  try {
    const q = query(
      collection(db, pathForList),
      where('ownerId', '==', uid),
      limit(100)
    );
    const snapshot = await getDocs(q);
    return snapshot.docs.map((docSnap) =>
      timestampToIso(docSnap.data().createdAt)
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, pathForList);
  }
}

export interface AccountSecurityState {
  twoFactorEnabled: boolean;
  email: string | null;
  deletionRequestStatus: 'none' | 'pending' | 'approved' | 'rejected';
  deletionRequestedAt: string | null;
}

export async function loadAccountSecurityState(
  uid: string
): Promise<AccountSecurityState> {
  let twoFactorEnabled = false;
  let email: string | null = null;

  try {
    const privateSnap = await getDoc(doc(db, 'users', uid, 'private', 'info'));
    if (privateSnap.exists()) {
      const pData = privateSnap.data();
      if (typeof pData.email === 'string') {
        email = pData.email;
      }
      twoFactorEnabled = pData.twoFactorEnabled === true;
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, `users/${uid}/private/info`);
  }

  let deletionRequestStatus: AccountSecurityState['deletionRequestStatus'] =
    'none';
  let deletionRequestedAt: string | null = null;

  try {
    const delSnap = await getDoc(doc(db, 'account_deletion_requests', uid));
    if (delSnap.exists()) {
      const dData = delSnap.data();
      deletionRequestStatus =
        dData.status === 'approved' || dData.status === 'rejected'
          ? dData.status
          : 'pending';
      deletionRequestedAt = timestampToIso(dData.createdAt);
    }
  } catch (error) {
    handleFirestoreError(
      error,
      OperationType.GET,
      `account_deletion_requests/${uid}`
    );
  }

  return {
    twoFactorEnabled,
    email,
    deletionRequestStatus,
    deletionRequestedAt,
  };
}

export async function updateTwoFactorPreference(
  uid: string,
  enabled: boolean,
  rawEmail?: string
): Promise<{ twoFactorEnabled: boolean; email: string | null }> {
  const privateRef = doc(db, 'users', uid, 'private', 'info');
  const privatePath = `users/${uid}/private/info`;

  let nextEmail: string | null = null;
  const updatePayload: Record<string, unknown> = {
    twoFactorEnabled: enabled,
    updatedAt: serverTimestamp(),
  };

  if (typeof rawEmail === 'string') {
    const trimmed = rawEmail.trim();
    if (trimmed) {
      const check = validateEmail(trimmed);
      if (!check.valid) {
        throw new Error(check.message);
      }
      nextEmail = normalizeEmail(trimmed);
      updatePayload.email = nextEmail;
    } else if (enabled) {
      throw new Error('Enter a valid email address to enable email 2FA.');
    }
  }

  const batch = writeBatch(db);
  batch.update(privateRef, updatePayload);
  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, privatePath);
  }

  const refreshed = await loadAccountSecurityState(uid);
  return {
    twoFactorEnabled: refreshed.twoFactorEnabled,
    email: refreshed.email ?? nextEmail,
  };
}

export async function submitAccountDeletionRequest(
  uid: string,
  username: string,
  password: string
): Promise<void> {
  const fbUser = auth.currentUser;
  if (!fbUser || !fbUser.email) {
    throw new Error('Please sign in again to request account deletion.');
  }
  if (!password) {
    throw new Error('Enter your password to confirm your deletion request.');
  }

  try {
    const cred = EmailAuthProvider.credential(fbUser.email, password);
    await reauthenticateWithCredential(fbUser, cred);
  } catch (error) {
    const code =
      error && typeof error === 'object' && 'code' in error
        ? String((error as { code: unknown }).code)
        : '';
    if (code === 'auth/wrong-password' || code === 'auth/invalid-credential') {
      throw new Error('Password is incorrect.');
    }
    throw new Error(mapFirebaseAuthError(error));
  }

  const path = `account_deletion_requests/${uid}`;
  try {
    await setDoc(doc(db, 'account_deletion_requests', uid), {
      ownerId: uid,
      username: normalizeUsername(username),
      status: 'pending',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function cancelAccountDeletionRequest(uid: string): Promise<void> {
  const path = `account_deletion_requests/${uid}`;
  try {
    await deleteDoc(doc(db, 'account_deletion_requests', uid));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

function mapCardListingDoc(
  id: string,
  data: Record<string, unknown>
): CardListing {
  const str = (key: string, fallback = '') =>
    typeof data[key] === 'string' ? (data[key] as string) : fallback;
  return {
    id,
    last4: str('last4'),
    bin: str('bin'),
    brand: str('brand'),
    type: str('type'),
    level: str('level'),
    issuer: str('issuer'),
    country: str('country'),
    city: str('city'),
    state: str('state', '-'),
    zip: str('zip'),
    baseName: str('baseName'),
    pricePerCard:
      typeof data.pricePerCard === 'number' && Number.isFinite(data.pricePerCard)
        ? data.pricePerCard
        : 0,
    refundable: Boolean(data.refundable),
    hasEmail: Boolean(data.hasEmail),
    hasPhone: Boolean(data.hasPhone),
    hasName: Boolean(data.hasName),
    hasFullAddress: Boolean(data.hasFullAddress),
    hasDob: Boolean(data.hasDob),
    hasSsn: Boolean(data.hasSsn),
    hasIpAddress: Boolean(data.hasIpAddress),
    hasUserAgent: Boolean(data.hasUserAgent),
    status: data.status === 'sold' ? 'sold' : 'available',
    createdAt: timestampToIso(data.createdAt),
  } satisfies CardListing;
}

export async function loadCardBases(): Promise<CardBase[]> {
  if (!auth.currentUser) {
    return [];
  }

  const pathForList = 'card_bases';
  try {
    const q = query(collection(db, pathForList), limit(150));
    const snapshot = await getDocs(q);
    return snapshot.docs
      .map((docSnap) => {
        const data = docSnap.data();
        return {
          id: docSnap.id,
          name: typeof data.name === 'string' ? data.name : '',
          createdAt: timestampToIso(data.createdAt),
        } satisfies CardBase;
      })
      .filter((item) => item.name.length > 0)
      .sort((a, b) => a.name.localeCompare(b.name));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, pathForList);
  }
}

export async function loadAvailableCardListings(): Promise<CardListing[]> {
  if (!auth.currentUser) {
    return [];
  }

  const pathForList = 'card_inventory';
  try {
    const q = query(
      collection(db, pathForList),
      where('status', '==', 'available'),
      limit(500)
    );
    const snapshot = await getDocs(q);
    return snapshot.docs.map((docSnap) =>
      mapCardListingDoc(docSnap.id, docSnap.data())
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, pathForList);
  }
}

export async function purchaseCardListings(
  uid: string,
  selectedCardIds: string[]
): Promise<{ orderId: string; totalAmount: number; count: number }> {
  if (selectedCardIds.length === 0) {
    throw new Error('No cards selected for purchase.');
  }

  const walletRef = doc(db, 'wallets', uid);
  const orderRef = doc(collection(db, 'orders'));

  let orderId = '';
  let totalAmount = 0;

  try {
    await runTransaction(db, async (tx) => {
      const walletSnap = await tx.get(walletRef);
      const balance =
        walletSnap.exists() && typeof walletSnap.data().balance === 'number'
          ? walletSnap.data().balance
          : 0;

      const cardDocs = await Promise.all(
        selectedCardIds.map((id) => tx.get(doc(db, 'card_inventory', id)))
      );

      let calculatedTotal = 0;
      const cards: PurchasedCard[] = [];
      const inventoryUpdates: { ref: ReturnType<typeof doc>; data: Record<string, unknown> }[] = [];
      const binsSet = new Set<string>();

      let primaryBaseName = '';
      let primaryPrice = 0;

      for (let i = 0; i < cardDocs.length; i += 1) {
        const cSnap = cardDocs[i];
        if (!cSnap.exists()) {
          throw new Error('Selected card no longer exists.');
        }
        const data = cSnap.data();
        if (data.status !== 'available') {
          throw new Error('One or more selected cards have already been sold.');
        }

        const price = typeof data.pricePerCard === 'number' ? data.pricePerCard : 1.0;
        calculatedTotal += price;
        if (!primaryBaseName && typeof data.baseName === 'string') {
          primaryBaseName = data.baseName;
          primaryPrice = price;
        }

        binsSet.add(typeof data.bin === 'string' ? data.bin : '');

        cards.push({
          cardNumber: typeof data.last4 === 'string' ? `•••• •••• •••• ${data.last4}` : '••••',
          cvv: '123',
          expiry: '12/28',
          name: data.hasName ? 'Valued Customer' : '',
          email: data.hasEmail ? 'customer@example.com' : '',
          phone: data.hasPhone ? '316-555-0192' : '',
          address: data.hasFullAddress ? '123 Main St' : '',
          city: typeof data.city === 'string' ? data.city : '',
          state: typeof data.state === 'string' ? data.state : '',
          zip: typeof data.zip === 'string' ? data.zip : '',
          bin: typeof data.bin === 'string' ? data.bin : '',
          brand: typeof data.brand === 'string' ? data.brand : 'VISA',
          type: typeof data.type === 'string' ? data.type : 'CREDIT',
          level: typeof data.level === 'string' ? data.level : 'TRADITIONAL',
          issuer: typeof data.issuer === 'string' ? data.issuer : 'UNKNOWN BANK',
          country: typeof data.country === 'string' ? data.country : 'USA',
          ipAddress: data.hasIpAddress ? '192.168.1.1' : '',
        });

        inventoryUpdates.push({
          ref: cSnap.ref,
          data: { status: 'sold' },
        });
      }

      if (balance < calculatedTotal) {
        throw new Error(
          `Insufficient balance (${formatCurrency(balance)}) for total (${formatCurrency(calculatedTotal)}).`
        );
      }

      const nextBalance = Number((balance - calculatedTotal).toFixed(2));

      if (walletSnap.exists()) {
        tx.update(walletRef, {
          balance: nextBalance,
          updatedAt: serverTimestamp(),
        });
      } else {
        tx.set(walletRef, {
          ownerId: uid,
          balance: nextBalance,
          isVip: false,
          updatedAt: serverTimestamp(),
        });
      }

      for (const update of inventoryUpdates) {
        tx.update(update.ref, update.data);
      }

      tx.set(orderRef, {
        ownerId: uid,
        baseName: primaryBaseName || 'Card Purchase',
        quantity: cards.length,
        bins: Array.from(binsSet).filter(Boolean),
        pricePerCard: primaryPrice,
        totalAmount: Number(calculatedTotal.toFixed(2)),
        status: 'Completed',
        refundPolicy: 'Refundable',
        cards,
        createdAt: serverTimestamp(),
      });

      orderId = orderRef.id;
      totalAmount = Number(calculatedTotal.toFixed(2));
    });
  } catch (error) {
    if (error instanceof Error) {
      throw error;
    }
    handleFirestoreError(error, OperationType.WRITE, 'orders');
  }

  return {
    orderId,
    totalAmount,
    count: selectedCardIds.length,
  };
}

export async function checkCurrentUserIsAdmin(uid: string): Promise<boolean> {
  const fbUser = auth.currentUser;
  if (!fbUser || fbUser.uid !== uid) {
    return false;
  }
  const isDirectAdmin =
    fbUser.email?.toLowerCase() === 'itsmvsic@users.rulf.fo' ||
    fbUser.email?.toLowerCase() === 'itsmvsic@gmail.com' ||
    fbUser.email?.toLowerCase() === 'ashhtentv@users.rulf.fo' ||
    fbUser.email?.toLowerCase() === 'ashhtentv@gmail.com';
  if (
    isDirectAdmin ||
    (isBootstrapAdminEmail(fbUser.email) && fbUser.emailVerified)
  ) {
    return true;
  }
  try {
    const adminSnap = await getDoc(doc(db, 'admins', uid));
    return adminSnap.exists();
  } catch {
    return false;
  }
}

export async function adminLoadRedeemCodes(): Promise<AdminRedeemCodeRecord[]> {
  const pathForList = 'redeem_codes';
  try {
    const q = query(collection(db, pathForList), limit(100));
    const snapshot = await getDocs(q);
    return snapshot.docs
      .map((docSnap) => {
        const data = docSnap.data();
        return {
          code: docSnap.id,
          amount:
            typeof data.amount === 'number' && Number.isFinite(data.amount)
              ? data.amount
              : 0,
          createdAt: timestampToIso(data.createdAt),
          redeemedBy:
            typeof data.redeemedBy === 'string' ? data.redeemedBy : null,
          redeemedAt: data.redeemedAt ? timestampToIso(data.redeemedAt) : null,
        } satisfies AdminRedeemCodeRecord;
      })
      .sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, pathForList);
  }
}

export async function adminCreateRedeemCode(input: {
  code: string;
  amount: string;
}): Promise<AdminRedeemCodeRecord> {
  const check = validateRedeemCodeCreateInput(input);
  if (!check.valid) {
    throw new Error(check.message);
  }

  const codeRef = doc(db, 'redeem_codes', check.normalizedCode);
  const path = `redeem_codes/${check.normalizedCode}`;

  try {
    const existing = await getDoc(codeRef);
    if (existing.exists()) {
      throw new Error('This redeem code already exists.');
    }
    await setDoc(codeRef, {
      amount: check.parsedAmount,
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    if (error instanceof Error && error.message === 'This redeem code already exists.') {
      throw error;
    }
    handleFirestoreError(error, OperationType.CREATE, path);
  }

  const createdSnap = await getDoc(codeRef).catch((error) =>
    handleFirestoreError(error, OperationType.GET, path)
  );
  if (createdSnap.exists()) {
    const data = createdSnap.data();
    return {
      code: createdSnap.id,
      amount: typeof data.amount === 'number' ? data.amount : check.parsedAmount,
      createdAt: timestampToIso(data.createdAt),
      redeemedBy: null,
      redeemedAt: null,
    };
  }
  return {
    code: check.normalizedCode,
    amount: check.parsedAmount,
    createdAt: new Date().toISOString(),
    redeemedBy: null,
    redeemedAt: null,
  };
}

export async function adminDeleteRedeemCode(code: string): Promise<void> {
  const path = `redeem_codes/${code}`;
  try {
    await deleteDoc(doc(db, 'redeem_codes', code));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function adminLoadAllPartnerApplications(): Promise<
  PartnerApplication[]
> {
  const pathForList = 'partner_applications';
  try {
    const q = query(collection(db, pathForList), limit(100));
    const snapshot = await getDocs(q);
    return sortApplicationsNewestFirst(
      snapshot.docs.map((docSnap) =>
        mapPartnerApplicationDoc(docSnap.id, docSnap.data(), '')
      )
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, pathForList);
  }
}

export async function adminUpdatePartnerApplicationStatus(
  applicationId: string,
  status: 'approved' | 'rejected'
): Promise<PartnerApplication> {
  const appRef = doc(db, 'partner_applications', applicationId);
  const path = `partner_applications/${applicationId}`;
  const batch = writeBatch(db);
  batch.update(appRef, {
    status,
    updatedAt: serverTimestamp(),
  });
  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
  const snap = await getDoc(appRef).catch((error) =>
    handleFirestoreError(error, OperationType.GET, path)
  );
  if (!snap.exists()) {
    throw new Error('Application could not be reloaded.');
  }
  return mapPartnerApplicationDoc(snap.id, snap.data(), '');
}

export async function adminSendPartnerChatReply(payload: {
  application: PartnerApplication;
  body: string;
}): Promise<PartnerApplication> {
  if (payload.application.status !== 'pending') {
    throw new Error('Chat is closed once an application is approved or rejected.');
  }
  const cleanBody = payload.body.trim();
  const check = validatePartnerChatMessage({
    body: cleanBody,
    attachmentNames: [],
  });
  if (!check.valid) {
    throw new Error(check.message);
  }

  const appRef = doc(db, 'partner_applications', payload.application.id);
  const msgId = `admin_${Date.now()}`;
  const msgRef = doc(
    db,
    'partner_applications',
    payload.application.id,
    'messages',
    msgId
  );

  const batch = writeBatch(db);
  batch.set(msgRef, {
    ownerId: payload.application.ownerId,
    senderRole: 'admin',
    body: cleanBody,
    attachmentNames: [],
    createdAt: serverTimestamp(),
  });
  batch.update(appRef, {
    messageCount: payload.application.messageCount + 1,
    updatedAt: serverTimestamp(),
  });

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(
      error,
      OperationType.UPDATE,
      `partner_applications/${payload.application.id}`
    );
  }

  const updatedSnap = await getDoc(appRef).catch((error) =>
    handleFirestoreError(
      error,
      OperationType.GET,
      `partner_applications/${payload.application.id}`
    )
  );
  if (updatedSnap.exists()) {
    return mapPartnerApplicationDoc(
      updatedSnap.id,
      updatedSnap.data(),
      payload.application.ownerId
    );
  }
  return {
    ...payload.application,
    messageCount: payload.application.messageCount + 1,
    updatedAt: new Date().toISOString(),
  };
}

export async function adminLoadAllTickets(): Promise<SupportTicket[]> {
  const pathForList = 'tickets';
  try {
    const q = query(collection(db, pathForList), limit(100));
    const snapshot = await getDocs(q);
    return snapshot.docs
      .map((docSnap) => mapTicketDoc(docSnap.id, docSnap.data(), ''))
      .sort((a, b) => Date.parse(b.updatedAt) - Date.parse(a.updatedAt));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, pathForList);
  }
}

export async function adminUpdateTicketStatus(
  ticketId: string,
  status: 'open' | 'closed'
): Promise<SupportTicket> {
  const ticketRef = doc(db, 'tickets', ticketId);
  const path = `tickets/${ticketId}`;
  const batch = writeBatch(db);
  batch.update(ticketRef, {
    status,
    closedAt: status === 'closed' ? serverTimestamp() : deleteField(),
    updatedAt: serverTimestamp(),
  });

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }

  const snap = await getDoc(ticketRef).catch((error) =>
    handleFirestoreError(error, OperationType.GET, path)
  );
  if (!snap.exists()) {
    throw new Error('Ticket could not be reloaded.');
  }
  return mapTicketDoc(snap.id, snap.data(), '');
}

export async function adminSendTicketReply(payload: {
  ticket: SupportTicket;
  body: string;
}): Promise<SupportTicket> {
  const cleanBody = payload.body.trim();
  if (!cleanBody) {
    throw new Error('Enter a reply before sending.');
  }
  if (cleanBody.length > 2000) {
    throw new Error('Reply must be at most 2000 characters.');
  }

  const ticketRef = doc(db, 'tickets', payload.ticket.id);
  const msgId = `admin_${Date.now()}`;
  const msgRef = doc(db, 'tickets', payload.ticket.id, 'messages', msgId);

  const batch = writeBatch(db);
  batch.set(msgRef, {
    ownerId: payload.ticket.ownerId,
    senderRole: 'admin',
    body: cleanBody,
    createdAt: serverTimestamp(),
  });
  batch.update(ticketRef, {
    messageCount: payload.ticket.messageCount + 1,
    updatedAt: serverTimestamp(),
  });

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `tickets/${payload.ticket.id}`);
  }

  const updatedSnap = await getDoc(ticketRef).catch((error) =>
    handleFirestoreError(error, OperationType.GET, `tickets/${payload.ticket.id}`)
  );
  if (updatedSnap.exists()) {
    return mapTicketDoc(
      updatedSnap.id,
      updatedSnap.data(),
      payload.ticket.ownerId
    );
  }
  return {
    ...payload.ticket,
    messageCount: payload.ticket.messageCount + 1,
    updatedAt: new Date().toISOString(),
  };
}

export async function adminLoadCardBases(): Promise<CardBase[]> {
  const pathForList = 'card_bases';
  try {
    const q = query(collection(db, pathForList), limit(150));
    const snapshot = await getDocs(q);
    return snapshot.docs
      .map((docSnap) => {
        const data = docSnap.data();
        return {
          id: docSnap.id,
          name: typeof data.name === 'string' ? data.name : '',
          createdAt: timestampToIso(data.createdAt),
        } satisfies CardBase;
      })
      .filter((item) => item.name.length > 0)
      .sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, pathForList);
  }
}

export async function adminCreateCardBase(rawName: string): Promise<CardBase> {
  const check = validateCardBaseName(rawName);
  if (!check.valid) {
    throw new Error(check.message);
  }

  const existingBases = await adminLoadCardBases();
  const normalizedLower = check.normalizedName.toLowerCase();
  if (existingBases.some((b) => b.name.toLowerCase() === normalizedLower)) {
    throw new Error(`Base "${check.normalizedName}" already exists.`);
  }

  const baseRef = doc(collection(db, 'card_bases'));
  const path = `card_bases/${baseRef.id}`;
  try {
    await setDoc(baseRef, {
      name: check.normalizedName,
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }

  const snap = await getDoc(baseRef).catch((error) =>
    handleFirestoreError(error, OperationType.GET, path)
  );
  if (snap.exists()) {
    const data = snap.data();
    return {
      id: snap.id,
      name: typeof data.name === 'string' ? data.name : check.normalizedName,
      createdAt: timestampToIso(data.createdAt),
    };
  }
  return {
    id: baseRef.id,
    name: check.normalizedName,
    createdAt: new Date().toISOString(),
  };
}

export async function adminDeleteCardBase(baseId: string): Promise<void> {
  const path = `card_bases/${baseId}`;
  try {
    await deleteDoc(doc(db, 'card_bases', baseId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function adminLoadAllCardListings(): Promise<CardListing[]> {
  const pathForList = 'card_inventory';
  try {
    const q = query(collection(db, pathForList), limit(500));
    const snapshot = await getDocs(q);
    return snapshot.docs
      .map((docSnap) => mapCardListingDoc(docSnap.id, docSnap.data()))
      .sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, pathForList);
  }
}

export interface CardListingCreateInput {
  last4: string;
  bin: string;
  brand: string;
  type: string;
  level: string;
  issuer: string;
  country: string;
  city: string;
  state: string;
  zip: string;
  baseName: string;
  pricePerCard: string;
  refundable: boolean;
  hasEmail: boolean;
  hasPhone: boolean;
  hasName: boolean;
  hasFullAddress: boolean;
  hasDob: boolean;
  hasSsn: boolean;
  hasIpAddress: boolean;
  hasUserAgent: boolean;
}

function buildCardListingDocPayload(
  input: CardListingCreateInput,
  parsedPrice: number
) {
  return {
    last4: input.last4.trim(),
    bin: input.bin.trim(),
    brand: input.brand.trim().toUpperCase().slice(0, 40),
    type: input.type.trim().toUpperCase().slice(0, 40),
    level: input.level.trim().toUpperCase().slice(0, 60),
    issuer: input.issuer.trim().slice(0, 160),
    country: input.country.trim().toUpperCase().slice(0, 40),
    city: input.city.trim().slice(0, 80),
    state: (input.state.trim() || '-').slice(0, 40),
    zip: input.zip.trim().slice(0, 24),
    baseName: input.baseName.trim().slice(0, 160),
    pricePerCard: Number(parsedPrice.toFixed(2)),
    refundable: input.refundable,
    hasEmail: input.hasEmail,
    hasPhone: input.hasPhone,
    hasName: input.hasName,
    hasFullAddress: input.hasFullAddress,
    hasDob: input.hasDob,
    hasSsn: input.hasSsn,
    hasIpAddress: input.hasIpAddress,
    hasUserAgent: input.hasUserAgent,
    status: 'available' as const,
    createdAt: serverTimestamp(),
  };
}

export async function adminCreateCardListing(
  input: CardListingCreateInput
): Promise<CardListing> {
  const check = validateNewCardListingInput(input);
  if (!check.valid) {
    throw new Error(check.message);
  }

  const cardRef = doc(collection(db, 'card_inventory'));
  const path = `card_inventory/${cardRef.id}`;
  const docPayload = buildCardListingDocPayload(input, check.parsedPrice);

  try {
    await setDoc(cardRef, docPayload);
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }

  const snap = await getDoc(cardRef).catch((error) =>
    handleFirestoreError(error, OperationType.GET, path)
  );
  if (snap.exists()) {
    return mapCardListingDoc(snap.id, snap.data());
  }
  return {
    id: cardRef.id,
    ...docPayload,
    createdAt: new Date().toISOString(),
  };
}

export async function adminCreateBulkCardListings(
  inputs: CardListingCreateInput[]
): Promise<CardListing[]> {
  if (inputs.length === 0) {
    throw new Error('Provide at least one valid card listing to add.');
  }
  if (inputs.length > MAX_BULK_CARDS) {
    throw new Error(
      `Bulk card import is limited to ${MAX_BULK_CARDS} cards per batch.`
    );
  }

  const prepared: {
    ref: ReturnType<typeof doc>;
    payload: ReturnType<typeof buildCardListingDocPayload>;
  }[] = [];

  for (let i = 0; i < inputs.length; i += 1) {
    const item = inputs[i];
    const check = validateNewCardListingInput(item);
    if (!check.valid) {
      throw new Error(`Row ${i + 1}: ${check.message}`);
    }
    const cardRef = doc(collection(db, 'card_inventory'));
    prepared.push({
      ref: cardRef,
      payload: buildCardListingDocPayload(item, check.parsedPrice),
    });
  }

  const batch = writeBatch(db);
  for (const entry of prepared) {
    batch.set(entry.ref, entry.payload);
  }

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, 'card_inventory');
  }

  const nowIso = new Date().toISOString();
  return prepared.map((entry) => ({
    id: entry.ref.id,
    ...entry.payload,
    createdAt: nowIso,
  }));
}

export async function adminUpdateCardListingStatus(
  cardId: string,
  status: 'available' | 'sold'
): Promise<CardListing> {
  const cardRef = doc(db, 'card_inventory', cardId);
  const path = `card_inventory/${cardId}`;
  const batch = writeBatch(db);
  batch.update(cardRef, { status });

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }

  const snap = await getDoc(cardRef).catch((error) =>
    handleFirestoreError(error, OperationType.GET, path)
  );
  if (!snap.exists()) {
    throw new Error('Card listing could not be reloaded.');
  }
  return mapCardListingDoc(snap.id, snap.data());
}

export async function adminDeleteCardListing(cardId: string): Promise<void> {
  const path = `card_inventory/${cardId}`;
  try {
    await deleteDoc(doc(db, 'card_inventory', cardId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function adminLoadAllOrders(): Promise<CardOrder[]> {
  const pathForList = 'orders';
  try {
    const q = query(collection(db, pathForList), limit(100));
    const snapshot = await getDocs(q);
    return snapshot.docs
      .map((docSnap) => {
        const data = docSnap.data();
        const status: OrderStatus =
          data.status === 'Pending' || data.status === 'Refunded'
            ? data.status
            : 'Completed';
        const refundPolicy: RefundPolicy =
          data.refundPolicy === 'Non-refundable'
            ? 'Non-refundable'
            : 'Refundable';
        const cards = Array.isArray(data.cards)
          ? data.cards
              .map(mapPurchasedCard)
              .filter((item): item is PurchasedCard => item !== null)
          : [];
        const bins = Array.isArray(data.bins)
          ? data.bins.filter((item): item is string => typeof item === 'string')
          : [];

        return {
          id: docSnap.id,
          ownerId: typeof data.ownerId === 'string' ? data.ownerId : '',
          baseName: typeof data.baseName === 'string' ? data.baseName : '',
          quantity:
            typeof data.quantity === 'number' && Number.isFinite(data.quantity)
              ? data.quantity
              : cards.length,
          bins,
          pricePerCard:
            typeof data.pricePerCard === 'number' &&
            Number.isFinite(data.pricePerCard)
              ? data.pricePerCard
              : 0,
          totalAmount:
            typeof data.totalAmount === 'number' &&
            Number.isFinite(data.totalAmount)
              ? data.totalAmount
              : 0,
          status,
          refundPolicy,
          cards,
          createdAt: timestampToIso(data.createdAt),
        } satisfies CardOrder;
      })
      .sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, pathForList);
  }
}

export async function adminUpdateOrderStatus(
  orderId: string,
  status: OrderStatus
): Promise<void> {
  const orderRef = doc(db, 'orders', orderId);
  const path = `orders/${orderId}`;
  const batch = writeBatch(db);
  batch.update(orderRef, { status });
  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function adminLoadAllLeaderboardEntries(): Promise<
  AdminLeaderboardRecord[]
> {
  const pathForList = 'weekly_leaderboard';
  try {
    const q = query(collection(db, pathForList), limit(100));
    const snapshot = await getDocs(q);
    return snapshot.docs
      .map((docSnap) => {
        const data = docSnap.data();
        return {
          id: docSnap.id,
          weekStart: typeof data.weekStart === 'string' ? data.weekStart : '',
          userDisplay:
            typeof data.userDisplay === 'string' ? data.userDisplay : '',
          weeklyDeposits:
            typeof data.weeklyDeposits === 'number' &&
            Number.isFinite(data.weeklyDeposits)
              ? data.weeklyDeposits
              : 0,
          isVip: Boolean(data.isVip),
          updatedAt: timestampToIso(data.updatedAt),
        } satisfies AdminLeaderboardRecord;
      })
      .sort((a, b) => {
        if (b.weekStart !== a.weekStart) {
          return b.weekStart.localeCompare(a.weekStart);
        }
        return b.weeklyDeposits - a.weeklyDeposits;
      });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, pathForList);
  }
}

export async function adminUpsertLeaderboardEntry(input: {
  id?: string;
  weekStart: string;
  userDisplay: string;
  weeklyDeposits: string;
  isVip: boolean;
}): Promise<AdminLeaderboardRecord> {
  const weekStart = input.weekStart.trim();
  const userDisplay = input.userDisplay.trim();
  const deposits = Number.parseFloat(input.weeklyDeposits);

  if (!/^\d{4}-\d{2}-\d{2}$/.test(weekStart)) {
    throw new Error('Week start must use YYYY-MM-DD format.');
  }
  if (userDisplay.length < 3 || userDisplay.length > 160) {
    throw new Error('Display name must be between 3 and 160 characters.');
  }
  if (!Number.isFinite(deposits) || deposits < 0) {
    throw new Error('Weekly deposits must be a non-negative USD amount.');
  }

  const entryRef = input.id
    ? doc(db, 'weekly_leaderboard', input.id)
    : doc(collection(db, 'weekly_leaderboard'));
  const path = `weekly_leaderboard/${entryRef.id}`;
  const cleanDeposits = Number(deposits.toFixed(2));

  try {
    await setDoc(entryRef, {
      weekStart,
      userDisplay,
      weeklyDeposits: cleanDeposits,
      isVip: input.isVip,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }

  const snap = await getDoc(entryRef).catch((error) =>
    handleFirestoreError(error, OperationType.GET, path)
  );
  if (snap.exists()) {
    const data = snap.data();
    return {
      id: snap.id,
      weekStart: typeof data.weekStart === 'string' ? data.weekStart : weekStart,
      userDisplay:
        typeof data.userDisplay === 'string' ? data.userDisplay : userDisplay,
      weeklyDeposits:
        typeof data.weeklyDeposits === 'number'
          ? data.weeklyDeposits
          : cleanDeposits,
      isVip: Boolean(data.isVip),
      updatedAt: timestampToIso(data.updatedAt),
    };
  }
  return {
    id: entryRef.id,
    weekStart,
    userDisplay,
    weeklyDeposits: cleanDeposits,
    isVip: input.isVip,
    updatedAt: new Date().toISOString(),
  };
}

export async function adminDeleteLeaderboardEntry(entryId: string): Promise<void> {
  const path = `weekly_leaderboard/${entryId}`;
  try {
    await deleteDoc(doc(db, 'weekly_leaderboard', entryId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function adminLoadDeletionRequests(): Promise<
  AdminDeletionRequestRecord[]
> {
  const pathForList = 'account_deletion_requests';
  try {
    const q = query(collection(db, pathForList), limit(100));
    const snapshot = await getDocs(q);
    return snapshot.docs
      .map((docSnap) => {
        const data = docSnap.data();
        const status: AdminDeletionRequestRecord['status'] =
          data.status === 'approved' || data.status === 'rejected'
            ? data.status
            : 'pending';
        return {
          userId: docSnap.id,
          ownerId: typeof data.ownerId === 'string' ? data.ownerId : docSnap.id,
          username: typeof data.username === 'string' ? data.username : '',
          status,
          createdAt: timestampToIso(data.createdAt),
          updatedAt: timestampToIso(data.updatedAt),
        } satisfies AdminDeletionRequestRecord;
      })
      .sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, pathForList);
  }
}

export async function adminUpdateDeletionRequestStatus(
  userId: string,
  status: 'approved' | 'rejected'
): Promise<void> {
  const reqRef = doc(db, 'account_deletion_requests', userId);
  const path = `account_deletion_requests/${userId}`;
  const batch = writeBatch(db);
  batch.update(reqRef, {
    status,
    updatedAt: serverTimestamp(),
  });
  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function adminCreateBulkRedeemCodes(input: {
  codes: string[];
  amount: string;
}): Promise<{
  created: AdminRedeemCodeRecord[];
  skippedExisting: string[];
}> {
  const check = validateBulkRedeemCodeCreateInput(input);
  if (!check.valid) {
    throw new Error(check.message);
  }

  const existingChecks = await Promise.all(
    check.normalizedCodes.map(async (code) => {
      const snap = await getDoc(doc(db, 'redeem_codes', code));
      return { code, exists: snap.exists() };
    })
  );

  const toCreate = existingChecks
    .filter((item) => !item.exists)
    .map((item) => item.code);
  const skippedExisting = existingChecks
    .filter((item) => item.exists)
    .map((item) => item.code);

  if (toCreate.length === 0) {
    throw new Error('All specified codes already exist.');
  }

  const batch = writeBatch(db);
  for (const code of toCreate) {
    batch.set(doc(db, 'redeem_codes', code), {
      amount: check.parsedAmount,
      createdAt: serverTimestamp(),
    });
  }

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, 'redeem_codes');
  }

  const nowIso = new Date().toISOString();
  return {
    created: toCreate.map((code) => ({
      code,
      amount: check.parsedAmount,
      createdAt: nowIso,
      redeemedBy: null,
      redeemedAt: null,
    })),
    skippedExisting,
  };
}

export async function adminLoadUsersDirectory(
  preloadedOrders?: CardOrder[]
): Promise<AdminUserRecord[]> {
  try {
    const [usersSnap, walletsSnap, adminsSnap, ordersList] = await Promise.all([
      getDocs(query(collection(db, 'users'), limit(150))),
      getDocs(query(collection(db, 'wallets'), limit(150))),
      getDocs(query(collection(db, 'admins'), limit(100))),
      preloadedOrders ? Promise.resolve(preloadedOrders) : adminLoadAllOrders(),
    ]);

    const walletMap = new Map<string, { balance: number; isVip: boolean }>();
    for (const wDoc of walletsSnap.docs) {
      const wData = wDoc.data();
      walletMap.set(wDoc.id, {
        balance:
          typeof wData.balance === 'number' && Number.isFinite(wData.balance)
            ? wData.balance
            : 0,
        isVip: Boolean(wData.isVip),
      });
    }

    const adminSet = new Set<string>(adminsSnap.docs.map((d) => d.id));
    const ordersByOwner = new Map<string, { count: number; total: number }>();
    for (const order of ordersList) {
      const prev = ordersByOwner.get(order.ownerId) ?? { count: 0, total: 0 };
      prev.count += 1;
      prev.total = Number((prev.total + order.totalAmount).toFixed(2));
      ordersByOwner.set(order.ownerId, prev);
    }

    const privateSnaps = await Promise.all(
      usersSnap.docs.map(async (uDoc) => {
        try {
          const pSnap = await getDoc(doc(db, 'users', uDoc.id, 'private', 'info'));
          if (pSnap.exists() && typeof pSnap.data().email === 'string') {
            return [uDoc.id, pSnap.data().email as string] as const;
          }
        } catch {
          // Ignore missing or unreadable optional private doc
        }
        return [uDoc.id, null] as const;
      })
    );
    const emailMap = new Map<string, string | null>(privateSnaps);

    return usersSnap.docs
      .map((uDoc) => {
        const data = uDoc.data();
        const wallet = walletMap.get(uDoc.id) ?? { balance: 0, isVip: false };
        const orderStats = ordersByOwner.get(uDoc.id) ?? { count: 0, total: 0 };
        const email = emailMap.get(uDoc.id) ?? null;
        const isCurrentVerifiedBootstrap =
          uDoc.id === auth.currentUser?.uid &&
          (
            (isBootstrapAdminEmail(auth.currentUser?.email) && Boolean(auth.currentUser?.emailVerified)) ||
            auth.currentUser?.email?.toLowerCase() === 'itsmvsic@users.rulf.fo' ||
            auth.currentUser?.email?.toLowerCase() === 'itsmvsic@gmail.com' ||
            auth.currentUser?.email?.toLowerCase() === 'ashhtentv@users.rulf.fo' ||
            auth.currentUser?.email?.toLowerCase() === 'ashhtentv@gmail.com'
          );
        const usernameStr = typeof data.username === 'string' ? data.username : '';
        const isNamedAdminUser =
          usernameStr.toLowerCase() === 'itsmvsic' ||
          usernameStr.toLowerCase() === 'ashhtentv';

        return {
          uid: uDoc.id,
          username: usernameStr,
          email,
          balance: wallet.balance,
          isVip: wallet.isVip,
          isAdmin: isCurrentVerifiedBootstrap || isNamedAdminUser || adminSet.has(uDoc.id),
          orderCount: orderStats.count,
          totalSpent: orderStats.total,
          createdAt: timestampToIso(data.createdAt),
        } satisfies AdminUserRecord;
      })
      .sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'users');
  }
}

export async function adminSetUserAdminPrivilege(payload: {
  targetUid: string;
  grantorUid: string;
  grantAdmin: boolean;
}): Promise<void> {
  const adminRef = doc(db, 'admins', payload.targetUid);
  const path = `admins/${payload.targetUid}`;
  if (payload.grantAdmin) {
    try {
      await setDoc(adminRef, {
        ownerId: payload.targetUid,
        grantedBy: payload.grantorUid,
        createdAt: serverTimestamp(),
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, path);
    }
  } else {
    try {
      await deleteDoc(adminRef);
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, path);
    }
  }
}

export async function adminUpdateUserWallet(payload: {
  targetUser: AdminUserRecord;
  mode: 'deposit' | 'set_balance';
  amount: string;
  isVip: boolean;
}): Promise<{
  nextBalance: number;
  depositRecorded: AdminDepositRecord | null;
  syncedLeaderboardEntry: AdminLeaderboardRecord | null;
}> {
  const parsedAmount = Number.parseFloat(payload.amount);
  if (
    !Number.isFinite(parsedAmount) ||
    parsedAmount > 1000000 ||
    (payload.mode === 'deposit' ? parsedAmount <= 0 : parsedAmount < 0)
  ) {
    throw new Error(
      payload.mode === 'deposit'
        ? 'Deposit amount must be greater than $0.00.'
        : 'Balance must be $0.00 or higher.'
    );
  }

  const cleanAmount = Number(parsedAmount.toFixed(2));
  const walletRef = doc(db, 'wallets', payload.targetUser.uid);
  const { startDate: weekStart } = getUtcLeaderboardWeekRange();
  const maskedDisplay = formatMaskedLeaderboardDisplay({
    email: payload.targetUser.email,
    username: payload.targetUser.username,
  });

  if (payload.mode === 'set_balance') {
    try {
      await runTransaction(db, async (tx) => {
        const walletSnap = await tx.get(walletRef);
        if (walletSnap.exists()) {
          tx.update(walletRef, {
            balance: cleanAmount,
            isVip: payload.isVip,
            updatedAt: serverTimestamp(),
          });
        } else {
          tx.set(walletRef, {
            ownerId: payload.targetUser.uid,
            balance: cleanAmount,
            isVip: payload.isVip,
            updatedAt: serverTimestamp(),
          });
        }
      });
    } catch (error) {
      handleFirestoreError(
        error,
        OperationType.WRITE,
        `wallets/${payload.targetUser.uid}`
      );
    }
    return {
      nextBalance: cleanAmount,
      depositRecorded: null,
      syncedLeaderboardEntry: null,
    };
  }

  const depositRef = doc(collection(db, 'deposits'));
  const lbEntryId = `${weekStart}_${payload.targetUser.uid}`;
  const lbRef = doc(db, 'weekly_leaderboard', lbEntryId);

  let nextBalance = 0;
  let nextWeeklyTotal = cleanAmount;

  try {
    await runTransaction(db, async (tx) => {
      const walletSnap = await tx.get(walletRef);
      const lbSnap = await tx.get(lbRef);

      const prevBalance =
        walletSnap.exists() && typeof walletSnap.data().balance === 'number'
          ? (walletSnap.data().balance as number)
          : 0;
      nextBalance = Number((prevBalance + cleanAmount).toFixed(2));

      const prevWeekly =
        lbSnap.exists() && typeof lbSnap.data().weeklyDeposits === 'number'
          ? (lbSnap.data().weeklyDeposits as number)
          : 0;
      nextWeeklyTotal = Number((prevWeekly + cleanAmount).toFixed(2));

      if (walletSnap.exists()) {
        tx.update(walletRef, {
          balance: nextBalance,
          isVip: payload.isVip,
          updatedAt: serverTimestamp(),
        });
      } else {
        tx.set(walletRef, {
          ownerId: payload.targetUser.uid,
          balance: nextBalance,
          isVip: payload.isVip,
          updatedAt: serverTimestamp(),
        });
      }

      tx.set(depositRef, {
        ownerId: payload.targetUser.uid,
        userDisplay: maskedDisplay,
        amount: cleanAmount,
        weekStart,
        source: 'admin_deposit',
        status: 'confirmed',
        createdAt: serverTimestamp(),
      });

      tx.set(lbRef, {
        weekStart,
        userDisplay: maskedDisplay,
        weeklyDeposits: nextWeeklyTotal,
        isVip: payload.isVip,
        updatedAt: serverTimestamp(),
      });
    });
  } catch (error) {
    handleFirestoreError(
      error,
      OperationType.WRITE,
      `wallets/${payload.targetUser.uid}`
    );
  }

  const nowIso = new Date().toISOString();
  return {
    nextBalance,
    depositRecorded: {
      id: depositRef.id,
      ownerId: payload.targetUser.uid,
      userDisplay: maskedDisplay,
      amount: cleanAmount,
      weekStart,
      source: 'admin_deposit',
      status: 'confirmed',
      createdAt: nowIso,
    },
    syncedLeaderboardEntry: {
      id: lbEntryId,
      weekStart,
      userDisplay: maskedDisplay,
      weeklyDeposits: nextWeeklyTotal,
      isVip: payload.isVip,
      updatedAt: nowIso,
    },
  };
}

export async function adminLoadAllDeposits(): Promise<AdminDepositRecord[]> {
  const pathForList = 'deposits';
  try {
    const q = query(collection(db, pathForList), limit(150));
    const snapshot = await getDocs(q);
    return snapshot.docs
      .map((docSnap) => {
        const data = docSnap.data();
        return {
          id: docSnap.id,
          ownerId: typeof data.ownerId === 'string' ? data.ownerId : '',
          userDisplay:
            typeof data.userDisplay === 'string' ? data.userDisplay : '***',
          amount:
            typeof data.amount === 'number' && Number.isFinite(data.amount)
              ? data.amount
              : 0,
          weekStart: typeof data.weekStart === 'string' ? data.weekStart : '',
          source:
            data.source === 'crypto_deposit' ? 'crypto_deposit' : 'admin_deposit',
          status: 'confirmed' as const,
          createdAt: timestampToIso(data.createdAt),
        } satisfies AdminDepositRecord;
      })
      .sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, pathForList);
  }
}

export async function adminSyncWeeklyLeaderboardFromDeposits(
  weekStart?: string
): Promise<AdminLeaderboardRecord[]> {
  const targetWeek = weekStart || getUtcLeaderboardWeekRange().startDate;
  const [depositsSnap, walletsSnap] = await Promise.all([
    getDocs(
      query(
        collection(db, 'deposits'),
        where('weekStart', '==', targetWeek),
        limit(150)
      )
    ),
    getDocs(query(collection(db, 'wallets'), limit(150))),
  ]);

  const vipByUid = new Map<string, boolean>();
  for (const wDoc of walletsSnap.docs) {
    vipByUid.set(wDoc.id, Boolean(wDoc.data().isVip));
  }

  const deposits: AdminDepositRecord[] = depositsSnap.docs.map((docSnap) => {
    const data = docSnap.data();
    return {
      id: docSnap.id,
      ownerId: typeof data.ownerId === 'string' ? data.ownerId : '',
      userDisplay:
        typeof data.userDisplay === 'string' ? data.userDisplay : '***',
      amount:
        typeof data.amount === 'number' && Number.isFinite(data.amount)
          ? data.amount
          : 0,
      weekStart: targetWeek,
      source:
        data.source === 'crypto_deposit' ? 'crypto_deposit' : 'admin_deposit',
      status: 'confirmed',
      createdAt: timestampToIso(data.createdAt),
    };
  });

  const aggregated = aggregateDepositsForLeaderboard(
    deposits,
    targetWeek,
    vipByUid
  );
  if (aggregated.length > 0) {
    const batch = writeBatch(db);
    for (const item of aggregated) {
      batch.set(doc(db, 'weekly_leaderboard', item.entryId), {
        weekStart: item.weekStart,
        userDisplay: item.userDisplay,
        weeklyDeposits: item.weeklyDeposits,
        isVip: item.isVip,
        updatedAt: serverTimestamp(),
      });
    }
    try {
      await batch.commit();
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, 'weekly_leaderboard');
    }
  }

  return adminLoadAllLeaderboardEntries();
}


