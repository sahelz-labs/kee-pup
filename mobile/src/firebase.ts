import AsyncStorage from '@react-native-async-storage/async-storage';
import { getApps, initializeApp } from 'firebase/app';
import * as FirebaseAuthModule from 'firebase/auth';
import { getFirestore } from 'firebase/firestore';
import { FIREBASE_CONFIG } from './config';

const app = getApps().length > 0 ? getApps()[0] : initializeApp(FIREBASE_CONFIG);

let authInstance: FirebaseAuthModule.Auth;
try {
  const maybeGetRnPersistence = (
    FirebaseAuthModule as unknown as {
      getReactNativePersistence?: (storage: typeof AsyncStorage) => FirebaseAuthModule.Persistence;
    }
  ).getReactNativePersistence;

  if (typeof maybeGetRnPersistence === 'function') {
    authInstance = FirebaseAuthModule.initializeAuth(app, {
      persistence: maybeGetRnPersistence(AsyncStorage),
    });
  } else {
    authInstance = FirebaseAuthModule.getAuth(app);
  }
} catch {
  authInstance = FirebaseAuthModule.getAuth(app);
}

export const auth = authInstance;
export const db = getFirestore(app, FIREBASE_CONFIG.firestoreDatabaseId);
