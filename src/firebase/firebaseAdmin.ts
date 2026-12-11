import {
  cert,
  getApps,
  initializeApp,
  ServiceAccount,
} from "firebase-admin/app";
import { getAuth } from "firebase-admin/auth";
import { getFirestore, initializeFirestore } from "firebase-admin/firestore";
import { getStorage } from "firebase-admin/storage";
import {
  assertEmulatorsOnlyWithDemoProject,
  getFirebaseEnv,
} from "@/server/env";

assertEmulatorsOnlyWithDemoProject();

const {
  NEXT_PUBLIC_FIREBASE_PROJECT_ID,
  NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET,
  FIREBASE_PRIVATE_KEY,
  FIREBASE_CLIENT_EMAIL,
  FIRESTORE_DATABASE_ID,
} = getFirebaseEnv();

const serviceAccount = {
  type: "service_account",
  project_id: NEXT_PUBLIC_FIREBASE_PROJECT_ID,
  private_key: FIREBASE_PRIVATE_KEY.replace(/\\n/g, "\n"),
  client_email: FIREBASE_CLIENT_EMAIL,
} as ServiceAccount;

const adminApp = !getApps().length
  ? initializeApp({
      credential: cert(serviceAccount),
      storageBucket: NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET,
    })
  : getApps()[0];

// Dev environments may use their own named database in the dev project.
const adminDB = FIRESTORE_DATABASE_ID
  ? getFirestore(adminApp, FIRESTORE_DATABASE_ID)
  : getFirestore(adminApp);
const adminAuth = getAuth(adminApp);
const adminStorage = getStorage(adminApp);

export { adminApp, adminAuth, adminDB, adminStorage };
