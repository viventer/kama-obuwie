"use client";

import { LoaderCircleIcon } from "lucide-react";
import { useRouter } from "next/navigation";
import { useLayoutEffect, useRef, useState } from "react";
// biome-ignore lint/plugin: the store keeps @/components/ui, the rule exempts only the storefront and checkout modules
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import AccessForm from "./AccessForm";
import { MailLink } from "./Contact";
import { Notice } from "./Notice";
import { postJson } from "./post-json";

type Problem = "limit" | "offline" | "error";

const KEPT = "returnLinkToken";

function readKeptToken(): string | null {
  try {
    return window.sessionStorage.getItem(KEPT);
  } catch {
    return null;
  }
}

function keepToken(token: string | null) {
  try {
    if (token) window.sessionStorage.setItem(KEPT, token);
    else window.sessionStorage.removeItem(KEPT);
  } catch {
    // Private mode: the reload then asks for a new link.
  }
}

/**
 * F8 K1. The address from the e-mail is `/info/returns/form/link#<token>`. The token is read from the address and
 * removed from it as soon as the page is in the browser, so it does not stay in the history and an analytics script that
 * starts later does not see it. Only the click on the button sends it (`/api/returns/link/open`), never the load of the
 * page: mail scanners open links and would use it up.
 */
export default function OpenLink() {
  const router = useRouter();
  const [token, setToken] = useState<string | null | undefined>(undefined);
  const [problem, setProblem] = useState<Problem | null>(null);
  const [sending, setSending] = useState(false);
  const [expired, setExpired] = useState(false);
  const busy = useRef(false);

  useLayoutEffect(() => {
    const fromAddress = window.location.hash.replace(/^#/, "");
    // A reload after "Brak połączenia" must not lose a link that was not used up: the tab keeps it until the click works.
    const kept = fromAddress || readKeptToken();
    if (fromAddress) keepToken(fromAddress);
    setToken(kept);
    if (window.location.hash) {
      // Keeps the state of the router: it is part of `history.state`.
      window.history.replaceState(
        window.history.state,
        "",
        `${window.location.pathname}${window.location.search}`,
      );
    }
  }, []);

  async function open() {
    if (!token || busy.current) return;
    busy.current = true;
    setSending(true);
    setProblem(null);
    const result = await postJson("/api/returns/link/open", { token });
    if (result.reached && result.status === 204) {
      // The link is used up now, so the token is of no use to anybody.
      keepToken(null);
      return router.replace("/info/returns/form/orders");
    }
    busy.current = false;
    setSending(false);
    if (result.reached && result.status === 400) {
      keepToken(null);
      setToken(null);
      return setExpired(true);
    }
    setProblem(
      !result.reached ? "offline" : result.status === 429 ? "limit" : "error",
    );
  }

  // No token in the address (the link was cut, or it was opened a second time after the click): same card as an expired link.
  if (expired || token === null) return <AccessForm linkExpired />;

  return (
    <Card className="gap-4 py-5">
      <CardContent className="space-y-4 px-5">
        <div className="space-y-1">
          <h1 className="text-2xl leading-8 font-medium">Zgłoś zwrot</h1>
          <p className="text-muted-foreground">
            Kliknij przycisk, a pokażemy Twoje zamówienia. Z linku można
            skorzystać raz, w ciągu 30 minut.
          </p>
        </div>
        {problem && (
          <Notice
            tone="error"
            title={
              {
                limit: "Za dużo prób",
                offline: "Brak połączenia",
                error: "Coś poszło nie tak",
              }[problem]
            }
          >
            <p>
              {
                {
                  limit: "Spróbuj ponownie za 15 minut albo napisz:",
                  offline:
                    "Sprawdź połączenie z internetem i kliknij przycisk jeszcze raz. Link nadal działa.",
                  error:
                    "Kliknij przycisk jeszcze raz. Jeśli to się powtarza, napisz:",
                }[problem]
              }
              {problem !== "offline" && (
                <>
                  {" "}
                  <MailLink />
                </>
              )}
            </p>
          </Notice>
        )}
        <Button
          type="button"
          variant="important"
          size="lg"
          className="h-12 w-full text-base"
          disabled={token === undefined || sending || problem === "limit"}
          onClick={open}
        >
          {sending && <LoaderCircleIcon aria-hidden className="animate-spin" />}
          {sending ? "Sprawdzamy…" : "Wybierz zamówienie do zwrotu"}
        </Button>
      </CardContent>
    </Card>
  );
}
