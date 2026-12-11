"use client";

import { signInWithPopup } from "firebase/auth";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import Loader from "@/components/admin/Loader";
import GoogleIcon from "@/components/icons/GoogleIcon";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { useToast } from "@/hooks/useToast";
import { auth, googleAuthProvider } from "@/lib/firebase-client";

export default function LoginForm({ isLoggedIn }: { isLoggedIn: boolean }) {
  const { showToast } = useToast();
  const router = useRouter();

  useEffect(() => {
    if (!isLoggedIn) return;
    // Deferred, because a toast shown before the Toaster in the root layout mounts is lost.
    const timer = setTimeout(() => {
      router.replace("/admin-panel");
      showToast("Jesteś już zalogowany.");
    });
    return () => clearTimeout(timer);
  }, [isLoggedIn]);

  const [isLoading, setIsLoading] = useState(false);

  const handleGoogleSignIn = async () => {
    try {
      const result = await signInWithPopup(auth, googleAuthProvider);
      setIsLoading(true);
      const user = result.user;
      if (!user) throw new Error("Brak użytkownika po logowaniu");

      const token = await user.getIdToken(true);
      const refreshToken = user.refreshToken;

      const response = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ idToken: token, refreshToken }),
      });
      if (!response.ok) throw new Error(`HTTP ${response.status}`);

      router.replace("/admin-panel");
      showToast("Pomyślnie zalogowano.", "success");
    } catch (error) {
      console.error(error);
      showToast("Błąd logowania.", "error");

      setIsLoading(false);
    }
  };

  if (isLoading || isLoggedIn) {
    return <Loader />;
  }

  return (
    <Card className="w-full max-w-[600px]">
      <CardHeader>
        <CardTitle className="text-text">Zaloguj się</CardTitle>
        <CardDescription>
          Logowanie jest wymagane aby uzyskać dostęp do admin panelu.
        </CardDescription>
      </CardHeader>
      <CardContent className="my-2">
        <button
          type="button"
          onClick={handleGoogleSignIn}
          className="text-l border-[0.1rem] border-solid border-primary flex items-center gap-2 px-3 py-2 rounded-md hover:border-accent text-text"
        >
          <GoogleIcon className="w-5 h-5" />
          Kontynuuj przez Google
        </button>
      </CardContent>
    </Card>
  );
}
