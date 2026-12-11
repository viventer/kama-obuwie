import { Analytics, getAnalytics, settings } from "firebase/analytics";
import { FirebaseApp, getApps, initializeApp } from "firebase/app";
import { GoogleAuthProvider, getAuth } from "firebase/auth";
import { getFirestore } from "firebase/firestore";
import { getStorage } from "firebase/storage";
import { publicEnv } from "@/lib/public-env";

const firebaseConfig = publicEnv.firebase;

const app: FirebaseApp = !getApps().length
  ? initializeApp(firebaseConfig)
  : getApps()[0];

const db = getFirestore(app);

const auth = getAuth(app);
const googleAuthProvider = new GoogleAuthProvider();
googleAuthProvider.setCustomParameters({
  prompt: "select_account",
});
const storage = getStorage(app);
let analytics: Analytics | null = null;
if (typeof window !== "undefined") {
  // Firebase replaces window.gtag with a wrapper that drops the field name
  // in gtag("set", <field>, <value>). A dedicated name leaves the snippet
  // gtag intact; dataLayer stays shared.
  settings({ gtagName: "gtagFirebase" });
  analytics = getAnalytics(app);
}

export { analytics, app, auth, db, googleAuthProvider, storage };
