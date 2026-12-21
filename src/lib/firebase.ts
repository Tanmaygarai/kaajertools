import { FirebaseApp, initializeApp } from 'firebase/app';
import { Auth, GoogleAuthProvider, getAuth } from 'firebase/auth';
import { Firestore, doc, getDocFromServer, getFirestore } from 'firebase/firestore';

export const BOOTSTRAPPED_ADMIN_EMAIL = 'quicktakeiqchannel@gmail.com';
export const BOOTSTRAPPED_ADMIN_EMAILS = [
  'quicktakeiqchannel@gmail.com',
  'garai.com2006@gmail.com',
] as const;

export function isBootstrappedAdminEmail(email?: string | null): boolean {
  if (!email) return false;
  const lower = email.trim().toLowerCase();
  return BOOTSTRAPPED_ADMIN_EMAILS.some((e) => e.toLowerCase() === lower);
}

const apiKey = (import.meta.env.VITE_FIREBASE_API_KEY || '').trim();
const customDatabaseId = (import.meta.env.VITE_FIREBASE_DATABASE_ID || '').trim();

export const FIREBASE_PUBLIC_CONFIG = {
  apiKey,
  authDomain: 'kaajertools.firebaseapp.com',
  projectId: 'kaajertools',
  storageBucket: 'kaajertools.firebasestorage.app',
  messagingSenderId: '968808315689',
  appId: '1:968808315689:web:09cfb4834ce3763d4dd538',
  measurementId: 'G-W6F0RWZ9QK',
};

export let isFirebaseConfigured = Boolean(apiKey);

let app: FirebaseApp | null = null;
let db: Firestore | null = null;
let auth: Auth | null = null;
let googleProvider: GoogleAuthProvider | null = null;

function initFirebaseWithKey(key: string): boolean {
  const cleanKey = key.trim();
  if (!cleanKey) return false;
  if (app && db && auth) {
    isFirebaseConfigured = true;
    return true;
  }
  app = initializeApp({ ...FIREBASE_PUBLIC_CONFIG, apiKey: cleanKey });
  db = customDatabaseId ? getFirestore(app, customDatabaseId) : getFirestore(app);
  auth = getAuth(app);
  googleProvider = new GoogleAuthProvider();
  googleProvider.setCustomParameters({ prompt: 'select_account' });
  isFirebaseConfigured = true;
  return true;
}

if (apiKey) {
  initFirebaseWithKey(apiKey);
}

let runtimeInitPromise: Promise<boolean> | null = null;

export async function ensureFirebaseInitialized(): Promise<boolean> {
  if (isFirebaseConfigured && db && auth) return true;
  if (runtimeInitPromise) return runtimeInitPromise;

  runtimeInitPromise = (async () => {
    try {
      const res = await fetch('/api/public-config');
      if (!res.ok) return false;
      const data = (await res.json()) as { firebaseApiKey?: string };
      if (data.firebaseApiKey) {
        return initFirebaseWithKey(data.firebaseApiKey);
      }
    } catch {
      // ignore if offline
    }
    return false;
  })();

  return runtimeInitPromise;
}

export { app, auth, db, googleProvider };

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
  const currentUser = auth?.currentUser;
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: currentUser?.uid ?? null,
      email: currentUser?.email ?? null,
      emailVerified: currentUser?.emailVerified ?? null,
      isAnonymous: currentUser?.isAnonymous ?? null,
      tenantId: currentUser?.tenantId ?? null,
      providerInfo:
        currentUser?.providerData?.map((provider) => ({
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

let connectionTested = false;

export async function testConnection(): Promise<void> {
  if (!db || connectionTested) return;
  connectionTested = true;
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.error('Please check your Firebase configuration (client is offline).');
    }
  }
}

void testConnection();
