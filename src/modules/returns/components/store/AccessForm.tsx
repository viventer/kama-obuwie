"use client";

import { LoaderCircleIcon, MailIcon } from "lucide-react";
import { useRouter } from "next/navigation";
import { type FormEvent, useEffect, useRef, useState } from "react";
// biome-ignore lint/plugin: the store keeps @/components/ui, the rule exempts only the storefront and checkout modules
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
// biome-ignore lint/plugin: the store keeps @/components/ui, the rule exempts only the storefront and checkout modules
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Separator } from "@/components/ui/separator";
import { ContactHelp, MailLink } from "./Contact";
import {
  checkAccessFields,
  EMAIL_INCOMPLETE,
  normalizeOrderNumber,
} from "./form-logic";
import { Notice } from "./Notice";
import { postJson, readId } from "./post-json";

type Problem = "mismatch" | "limit" | "offline" | "error";
type Focus = "number" | "email" | "notice" | "sent";

const FIELD = "h-11 max-w-none text-base";

/**
 * "Potwierdzenie zamówienia": the order number with the e-mail, or "Nie mam numeru zamówienia" with the e-mail alone.
 * The customer's mistakes are shown at the fields. What the server refuses (429, 400) never says which part was wrong.
 * `linkExpired` is the same card after a link that was used or has expired, `sessionEnded` after an hour of nothing.
 */
export default function AccessForm({
  sessionEnded = false,
  linkExpired = false,
  titleAs: Title = "h2",
}: {
  sessionEnded?: boolean;
  linkExpired?: boolean;
  /** The page that holds the card decides which heading level is right. */
  titleAs?: "h1" | "h2";
}) {
  const router = useRouter();
  const [byNumber, setByNumber] = useState(!linkExpired);
  const [orderNumber, setOrderNumber] = useState("");
  const [email, setEmail] = useState("");
  const [errors, setErrors] = useState<{ number?: string; email?: string }>({});
  const [problem, setProblem] = useState<Problem | null>(null);
  const [expired, setExpired] = useState(linkExpired);
  const [ended, setEnded] = useState(sessionEnded);
  const [sending, setSending] = useState(false);
  const [sentTo, setSentTo] = useState<string | null>(null);
  const [resent, setResent] = useState(false);

  // One request at a time: state changes after the next render, so a quick second click would pass it.
  const busy = useRef(false);
  const numberField = useRef<HTMLInputElement>(null);
  const emailField = useRef<HTMLInputElement>(null);
  const notice = useRef<HTMLDivElement>(null);
  const sentTitle = useRef<HTMLHeadingElement>(null);
  const pendingFocus = useRef<Focus | null>(null);

  useEffect(() => {
    const focus = pendingFocus.current;
    if (!focus) return;
    pendingFocus.current = null;
    const fields = {
      number: numberField,
      email: emailField,
      notice,
      sent: sentTitle,
    };
    fields[focus].current?.focus();
  });

  const limited = problem === "limit";
  const mismatch = problem === "mismatch";

  function show(next: Problem) {
    setProblem(next);
    pendingFocus.current = "notice";
  }

  function start(): boolean {
    if (busy.current) return false;
    busy.current = true;
    setSending(true);
    setProblem(null);
    setEnded(false);
    return true;
  }

  function finish() {
    busy.current = false;
    setSending(false);
  }

  /** Answers of both endpoints that mean the same everywhere. */
  function refused(status: number | null) {
    show(status === 429 ? "limit" : status === null ? "offline" : "error");
    finish();
  }

  async function openOrder(typedNumber: string, typedEmail: string) {
    const result = await postJson("/api/returns/order", {
      orderNumber: typedNumber,
      email: typedEmail,
    });
    if (!result.reached) return refused(null);
    const orderId =
      result.status === 200 ? readId(result.body, "orderId") : null;
    if (orderId) {
      // Stays blocked until the next page replaces this one.
      return router.push(`/info/returns/form/orders/${orderId}`);
    }
    if (result.status === 400) {
      show("mismatch");
      return finish();
    }
    return refused(result.status);
  }

  async function sendLink(typedEmail: string, again = false) {
    const result = await postJson("/api/returns/link", { email: typedEmail });
    if (!result.reached) return refused(null);
    if (result.status === 204) {
      setSentTo(typedEmail);
      setResent(again);
      setExpired(false);
      pendingFocus.current = again ? null : "sent";
      return finish();
    }
    if (result.status === 400) {
      setErrors({ email: EMAIL_INCOMPLETE });
      pendingFocus.current = "email";
      return finish();
    }
    return refused(result.status);
  }

  function submit(event: FormEvent) {
    event.preventDefault();
    if (limited || busy.current) return;
    const found = checkAccessFields(byNumber, orderNumber, email);
    setErrors(found);
    if (found.number || found.email) {
      setProblem(null);
      pendingFocus.current = found.number ? "number" : "email";
      return;
    }
    if (!start()) return;
    const typedEmail = email.trim().toLowerCase();
    if (byNumber) {
      void openOrder(normalizeOrderNumber(orderNumber), typedEmail);
    } else {
      void sendLink(typedEmail);
    }
  }

  function switchTo(number: boolean) {
    setByNumber(number);
    setProblem(null);
    setErrors({});
    setEnded(false);
    if (number) setExpired(false);
    pendingFocus.current = number ? "number" : "email";
  }

  function sendLinkAfterMismatch() {
    if (!start()) return;
    setByNumber(false);
    void sendLink(email.trim().toLowerCase());
  }

  function sendLinkAgain() {
    if (sentTo && start()) void sendLink(sentTo, true);
  }

  const problemNotice = problem && (
    <Notice
      ref={notice}
      tabIndex={-1}
      tone="error"
      title={
        {
          mismatch: "Nie znaleźliśmy takiego zamówienia",
          limit: "Za dużo prób",
          offline: "Brak połączenia",
          error: "Coś poszło nie tak",
        }[problem]
      }
      action={
        mismatch && (
          <Button
            type="button"
            variant="important"
            className="h-11"
            disabled={sending}
            onClick={sendLinkAfterMismatch}
          >
            Wyślij mi link na ten e-mail
          </Button>
        )
      }
    >
      <p>
        {
          {
            mismatch:
              "Sprawdź numer i e-mail. Oba muszą być takie jak w wiadomości z potwierdzeniem zamówienia.",
            limit: "Spróbuj ponownie za 15 minut albo napisz:",
            offline:
              "Nic nie zostało wysłane. Sprawdź połączenie z internetem i spróbuj jeszcze raz.",
            error: "Spróbuj ponownie za chwilę. Jeśli to się powtarza, napisz:",
          }[problem]
        }
        {(problem === "limit" || problem === "error") && (
          <>
            {" "}
            <MailLink />
          </>
        )}
      </p>
    </Notice>
  );

  if (sentTo) {
    return (
      <Card className="gap-4 py-5">
        <CardContent className="space-y-4 px-5">
          <div className="flex items-center gap-3">
            <MailIcon aria-hidden className="size-7 shrink-0" />
            <Title
              ref={sentTitle}
              tabIndex={-1}
              className="text-2xl leading-8 font-medium outline-none"
            >
              Sprawdź pocztę
            </Title>
          </div>
          <p role="status">
            Jeśli mamy zamówienia na ten adres, wysłaliśmy{" "}
            {resent ? "nowy " : ""}link:
            <br />
            <b className="break-words">{sentTo}</b>
          </p>
          <p>
            Otwórz wiadomość „Twój link do zgłoszenia zwrotu” i kliknij
            przycisk. Link działa raz, przez 30 minut.
          </p>
          <Separator />
          <div className="space-y-3">
            <p>
              <b>Nie ma wiadomości?</b> Zajrzyj do folderu Spam. Sprawdź też,
              czy to adres podany przy zakupie.
            </p>
            {problemNotice}
            <div className="flex flex-wrap gap-2">
              <Button
                type="button"
                variant="outline"
                className="h-11"
                onClick={() => {
                  setSentTo(null);
                  setProblem(null);
                  setByNumber(false);
                  pendingFocus.current = "email";
                }}
              >
                Zmień adres
              </Button>
              <Button
                type="button"
                variant="outline"
                className="h-11"
                disabled={resent || sending}
                onClick={sendLinkAgain}
              >
                {sending ? (
                  <LoaderCircleIcon aria-hidden className="animate-spin" />
                ) : null}
                {resent ? "Wysłano ponownie" : "Wyślij ponownie"}
              </Button>
            </div>
          </div>
        </CardContent>
      </Card>
    );
  }

  const numberDescribedBy = [
    errors.number && "return-number-error",
    "return-number-hint",
  ]
    .filter(Boolean)
    .join(" ");

  return (
    <div className="space-y-6">
      <form onSubmit={submit} noValidate aria-busy={sending}>
        <Card className="gap-4 py-5">
          <CardContent className="space-y-4 px-5">
            <div className="space-y-1">
              <Title className="text-2xl leading-8 font-medium">
                {expired ? "Wyślij nowy link" : "Zgłoś zwrot"}
              </Title>
              {!expired && (
                <p className="text-muted-foreground">
                  {byNumber
                    ? "Podaj numer zamówienia i e-mail z zakupu."
                    : "Podaj e-mail z zakupu. Wyślemy Ci link do Twoich zamówień."}
                </p>
              )}
            </div>
            {ended && (
              <Notice tone="warn" title="Sesja wygasła">
                <p>
                  Ze względów bezpieczeństwa formularz jest otwarty przez
                  godzinę. Podaj dane jeszcze raz, żeby kontynuować.
                </p>
              </Notice>
            )}
            {expired && (
              <Notice tone="warn" title="Ten link już nie działa">
                <p>
                  Każdy link działa raz, przez 30 minut. Wpisz swój e-mail, a
                  wyślemy nowy.
                </p>
              </Notice>
            )}
            {problemNotice}
            {byNumber && (
              <div className="space-y-2">
                <Label htmlFor="return-number" className="text-base">
                  Numer zamówienia
                </Label>
                <Input
                  ref={numberField}
                  id="return-number"
                  name="orderNumber"
                  className={`${FIELD} uppercase`}
                  value={orderNumber}
                  onChange={(event) => setOrderNumber(event.target.value)}
                  maxLength={10}
                  autoCapitalize="characters"
                  autoComplete="off"
                  spellCheck={false}
                  readOnly={sending}
                  disabled={limited}
                  aria-invalid={Boolean(errors.number) || mismatch}
                  aria-describedby={numberDescribedBy}
                />
                {errors.number && (
                  <p
                    id="return-number-error"
                    className="text-sm text-destructive"
                  >
                    {errors.number}
                  </p>
                )}
                <p
                  id="return-number-hint"
                  className="text-sm text-muted-foreground"
                >
                  Na przykład A1BCD24. Jest w wiadomości z potwierdzeniem
                  zamówienia.
                </p>
              </div>
            )}
            <div className="space-y-2">
              <Label htmlFor="return-email" className="text-base">
                E-mail
              </Label>
              <Input
                ref={emailField}
                id="return-email"
                name="email"
                type="email"
                inputMode="email"
                autoComplete="email"
                className={FIELD}
                value={email}
                onChange={(event) => setEmail(event.target.value)}
                readOnly={sending}
                disabled={limited}
                aria-invalid={Boolean(errors.email) || mismatch}
                aria-describedby={
                  errors.email ? "return-email-error" : undefined
                }
              />
              {errors.email && (
                <p id="return-email-error" className="text-sm text-destructive">
                  {errors.email}
                </p>
              )}
            </div>
            <Button
              type="submit"
              variant="important"
              size="lg"
              className="h-12 w-full text-base"
              disabled={limited || sending}
            >
              {sending && (
                <LoaderCircleIcon aria-hidden className="animate-spin" />
              )}
              {byNumber
                ? sending
                  ? "Sprawdzamy…"
                  : "Pokaż zamówienie"
                : sending
                  ? "Wysyłamy…"
                  : expired
                    ? "Wyślij nowy link"
                    : "Wyślij link"}
            </Button>
            {!limited && !mismatch && (
              <Button
                type="button"
                variant="outline"
                className="h-11 w-full"
                disabled={sending}
                onClick={() => switchTo(!byNumber)}
              >
                {byNumber
                  ? "Nie mam numeru zamówienia"
                  : "Mam numer zamówienia"}
              </Button>
            )}
          </CardContent>
        </Card>
      </form>
      {mismatch && (
        <div className="space-y-4">
          <p>
            Buty kupione na Allegro? Zwrot zgłosisz w Allegro, w szczegółach
            zakupu.
          </p>
          <ContactHelp lead="Nadal nie działa?" />
        </div>
      )}
    </div>
  );
}
