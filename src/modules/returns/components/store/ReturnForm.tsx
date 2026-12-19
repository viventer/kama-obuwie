"use client";

import { LoaderCircleIcon } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  type FormEvent,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
// biome-ignore lint/plugin: the store keeps @/components/ui, the rule exempts only the storefront and checkout modules
import { Button } from "@/components/ui/button";
// biome-ignore lint/plugin: the store keeps @/components/ui, the rule exempts only the storefront and checkout modules
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { isValidBankAccount } from "@/modules/returns/bank-account";
import type { CustomerOrder } from "@/modules/returns/schemas";
import { MailLink, TEXT_LINK } from "./Contact";
import {
  ACCOUNT,
  ACCOUNT_WRONG,
  accountDigits,
  buildSubmitInput,
  type FormErrors,
  formatAccountInput,
  groupAccount,
  initialSelections,
  NONE_CHOSEN,
  OWNER,
  previewRefund,
  quantityKey,
  reasonKey,
  type Selection,
  type Selections,
  validateForm,
} from "./form-logic";
import { formatDay, pairs, zloty } from "./format";
import LineCard, { editButtonId, reasonItemId } from "./LineCard";
import { Notice } from "./Notice";
import { type PostResult, postJson, readId } from "./post-json";

type Failure = "conflict" | "limit" | "offline" | "invalid" | "error";

const ORDERS_ADDRESS = "/info/returns/form/orders?all=1";

/** What the customer is told when the order did not go through. */
function failureOf(result: PostResult): Failure {
  if (!result.reached) return "offline";
  if (result.status === 409) return "conflict";
  if (result.status === 429) return "limit";
  return result.status === 400 ? "invalid" : "error";
}

/**
 * F8 K1. "Produkty" with the summary. The amount on the page comes from `previewRefund` and only informs: the server
 * counts the money again. Posts to `/api/returns`, then opens `/info/returns/form/done/<returnId>`. 401 means that the
 * session has ended.
 */
export default function ReturnForm({
  order,
  hasOtherOrders,
}: {
  order: CustomerOrder;
  hasOtherOrders: boolean;
}) {
  const router = useRouter();
  const [initial] = useState(() => initialSelections(order));
  const [selections, setSelections] = useState<Selections>(initial);
  // Lines whose list of reasons is open. A list folds after a click and opens again with "Zmień".
  const [expanded, setExpanded] = useState<ReadonlySet<string>>(
    () => new Set(Object.keys(initial)),
  );
  const [note, setNote] = useState("");
  const [noteOpen, setNoteOpen] = useState(false);
  const [account, setAccount] = useState("");
  const [owner, setOwner] = useState(order.customerName);
  const [errors, setErrors] = useState<FormErrors>({});
  const [failure, setFailure] = useState<Failure | null>(null);
  const [sending, setSending] = useState(false);

  const busy = useRef(false);
  const arrow = useRef(false);
  const form = useRef<HTMLFormElement>(null);
  const accountField = useRef<HTMLInputElement>(null);
  const noticeBox = useRef<HTMLDivElement>(null);
  const caret = useRef<number | null>(null);
  // What gets the focus after the next render: an element id, or a request to look for the first mistake.
  const pendingFocus = useRef<string | "errors" | "notice" | null>(null);

  useLayoutEffect(() => {
    if (caret.current === null) return;
    accountField.current?.setSelectionRange(caret.current, caret.current);
    caret.current = null;
  });

  useEffect(() => {
    const target = pendingFocus.current;
    if (!target) return;
    pendingFocus.current = null;
    if (target === "notice") return noticeBox.current?.focus();
    if (target !== "errors") {
      return document.getElementById(target)?.focus({ preventScroll: true });
    }
    const invalid = form.current?.querySelector<HTMLElement>(
      '[aria-invalid="true"]',
    );
    const field =
      invalid?.getAttribute("role") === "radiogroup"
        ? invalid.querySelector<HTMLElement>('[role="radio"]')
        : invalid;
    field?.focus({ preventScroll: true });
    field?.scrollIntoView({ block: "center", behavior: "smooth" });
  });

  const guard = {
    onKeyDown: ({ key }: { key: string }) => {
      if (key.startsWith("Arrow")) arrow.current = true;
    },
    onKeyUp: () => {
      arrow.current = false;
    },
  };

  const clearErrors = (...keys: string[]) =>
    setErrors((current) => {
      const next = { ...current };
      for (const key of keys) delete next[key];
      return next;
    });

  const setOpen = (lineItemId: string, open: boolean) =>
    setExpanded((current) => {
      const next = new Set(current);
      if (open) next.add(lineItemId);
      else next.delete(lineItemId);
      return next;
    });

  function toggle(lineItemId: string, available: number, on: boolean) {
    setSelections((current) => {
      const next = { ...current };
      if (on) {
        next[lineItemId] = {
          quantity: available === 1 ? 1 : null,
          reason: null,
        };
      } else delete next[lineItemId];
      return next;
    });
    setOpen(lineItemId, on);
    clearErrors(NONE_CHOSEN, quantityKey(lineItemId), reasonKey(lineItemId));
  }

  function change(lineItemId: string, patch: Partial<Selection>) {
    setSelections((current) => ({
      ...current,
      [lineItemId]: {
        ...(current[lineItemId] ?? { quantity: null, reason: null }),
        ...patch,
      },
    }));
    clearErrors(
      ...(patch.quantity ? [quantityKey(lineItemId)] : []),
      ...(patch.reason ? [reasonKey(lineItemId)] : []),
    );
  }

  function picked(lineItemId: string, patch: Partial<Selection>) {
    change(lineItemId, patch);
    if (arrow.current) return;
    const next = { ...selections[lineItemId], ...patch };
    if (next.quantity && next.reason) {
      setOpen(lineItemId, false);
      pendingFocus.current = editButtonId(lineItemId);
    }
  }

  function reopen(lineItemId: string) {
    setOpen(lineItemId, true);
    const reason = selections[lineItemId]?.reason;
    if (reason) pendingFocus.current = reasonItemId(lineItemId, reason);
  }

  const values = { selections, note, account, owner };
  const preview = previewRefund(order, selections);
  const chosen = order.items.filter(({ lineItemId }) => selections[lineItemId]);
  const digits = accountDigits(account);
  const accountComplete = digits.length === 26;
  const accountWrong = accountComplete && !isValidBankAccount(digits);

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (busy.current) return;
    const found = validateForm(order, values);
    setErrors(found);
    setFailure(null);
    if (Object.keys(found).length > 0) {
      pendingFocus.current = "errors";
      return;
    }
    busy.current = true;
    setSending(true);
    const result = await postJson(
      "/api/returns",
      buildSubmitInput(order, values),
    );
    const returnId =
      result.reached && result.status === 201
        ? readId(result.body, "returnId")
        : null;
    if (returnId) {
      // Stays blocked until the page with the code replaces this one.
      return router.push(`/info/returns/form/done/${returnId}`);
    }
    if (result.reached && result.status === 401) {
      return router.replace("/info/returns/form?problem=session");
    }
    busy.current = false;
    setSending(false);
    if (result.reached && result.status === 409) router.refresh();
    setFailure(failureOf(result));
    pendingFocus.current = "notice";
  }

  const failureNotice = failure && (
    <Notice
      ref={noticeBox}
      tabIndex={-1}
      tone="error"
      title={
        {
          conflict: "Te buty są już zgłoszone",
          limit: "Za dużo prób",
          offline: "Nie udało się wysłać zgłoszenia",
          invalid: "Nie udało się przyjąć zgłoszenia",
          error: "Coś poszło nie tak",
        }[failure]
      }
      action={
        failure === "conflict" && (
          <Button asChild variant="outline" className="h-11">
            <Link href={ORDERS_ADDRESS} prefetch={false}>
              Wróć do zamówień
            </Link>
          </Button>
        )
      }
    >
      <p>
        {
          {
            conflict:
              "Być może to Twoje zgłoszenie sprzed chwili. Kod nadania znajdziesz w e-mailu albo przy zamówieniu.",
            limit: "Spróbuj ponownie za 15 minut albo napisz:",
            offline:
              "Sprawdź połączenie z internetem i kliknij przycisk jeszcze raz. Jeśli zgłoszenie jednak do nas dotarło, kod nadania znajdziesz w e-mailu.",
            invalid:
              "Sprawdź zaznaczone buty i dane, a potem spróbuj jeszcze raz. Jeśli to się powtarza, napisz:",
            error: "Spróbuj ponownie za chwilę. Jeśli to się powtarza, napisz:",
          }[failure]
        }
        {(failure === "limit" ||
          failure === "invalid" ||
          failure === "error") && (
          <>
            {" "}
            <MailLink />
          </>
        )}
      </p>
    </Notice>
  );

  const firstOpen = order.items.find(({ available }) => available > 0);
  const single = order.items.length === 1 && order.items[0]?.available === 1;

  return (
    <form
      ref={form}
      onSubmit={submit}
      noValidate
      aria-busy={sending}
      className="grid gap-6 lg:max-w-[68rem] lg:grid-cols-[minmax(0,1fr)_24rem] lg:gap-10"
    >
      <div inert={sending} className="grid min-w-0 content-start gap-6">
        <div>
          <h1 className="text-2xl leading-8 font-medium">
            {single ? "Zwracasz te buty?" : "Które buty zwracasz?"}
          </h1>
          <div className="mt-1 flex flex-wrap items-baseline justify-between gap-x-4 gap-y-0.5">
            <span>
              Zamówienie <b>{order.number}</b>
              {order.deliveredAt
                ? `, odebrane ${formatDay(order.deliveredAt)}`
                : ""}
            </span>
            {hasOtherOrders && (
              <Link
                href={ORDERS_ADDRESS}
                prefetch={false}
                className={`${TEXT_LINK} text-sm`}
              >
                Inne zamówienia
              </Link>
            )}
          </div>
        </div>
        <div className="grid gap-4">
          <ul className="grid gap-4">
            {order.items.map((item) => (
              <LineCard
                key={item.lineItemId}
                item={item}
                selection={selections[item.lineItemId]}
                expanded={expanded.has(item.lineItemId)}
                errors={errors}
                tickInvalid={
                  Boolean(errors[NONE_CHOSEN]) &&
                  item.lineItemId === firstOpen?.lineItemId
                }
                guard={guard}
                onToggle={(on) => toggle(item.lineItemId, item.available, on)}
                onChange={(patch) => change(item.lineItemId, patch)}
                onPicked={(patch) => picked(item.lineItemId, patch)}
                onReopen={() => reopen(item.lineItemId)}
              />
            ))}
          </ul>
          {errors[NONE_CHOSEN] && (
            <p id="none-error" className="text-sm text-destructive">
              {errors[NONE_CHOSEN]}
            </p>
          )}
          {noteOpen ? (
            <div className="grid gap-2">
              <Label htmlFor="return-note" className="text-base">
                Opis{" "}
                <span className="font-normal text-muted-foreground">
                  (opcjonalnie)
                </span>
              </Label>
              <Textarea
                id="return-note"
                name="description"
                value={note}
                onChange={(event) => setNote(event.target.value)}
                maxLength={500}
                className="min-h-24 text-base"
              />
            </div>
          ) : (
            <p>
              <button
                type="button"
                className={TEXT_LINK}
                onClick={() => {
                  setNoteOpen(true);
                  pendingFocus.current = "return-note";
                }}
              >
                Dodaj opis
              </button>{" "}
              <span className="text-muted-foreground">(opcjonalnie)</span>
            </p>
          )}
        </div>
        {order.cashOnDelivery && (
          <section className="grid gap-4">
            <div>
              <h2 className="text-lg leading-6 font-medium">
                Na jakie konto oddać pieniądze?
              </h2>
              <p className="text-sm text-muted-foreground">
                Płatność była przy odbiorze, więc oddamy ją przelewem.
              </p>
            </div>
            <div className="grid gap-2">
              <Label htmlFor="return-account" className="text-base">
                Numer konta
              </Label>
              <Input
                ref={accountField}
                id="return-account"
                inputMode="numeric"
                autoComplete="off"
                className="h-11 max-w-none text-base"
                value={account}
                onChange={(event) => {
                  const next = formatAccountInput(
                    event.target.value,
                    event.target.selectionStart ?? event.target.value.length,
                  );
                  caret.current = next.cursor;
                  setAccount(next.value);
                  clearErrors(ACCOUNT);
                }}
                aria-invalid={Boolean(errors[ACCOUNT]) || accountWrong}
                aria-describedby="return-account-hint"
              />
              {errors[ACCOUNT] || accountWrong ? (
                <p
                  id="return-account-hint"
                  className="text-sm text-destructive"
                >
                  {errors[ACCOUNT] ?? ACCOUNT_WRONG}
                </p>
              ) : (
                <p
                  id="return-account-hint"
                  className="text-sm text-muted-foreground"
                >
                  {accountComplete
                    ? "Numer ma 26 cyfr i wygląda dobrze."
                    : `Polski numer konta, 26 cyfr.${digits ? ` Wpisano ${digits.length}.` : ""}`}
                </p>
              )}
            </div>
            <div className="grid gap-2">
              <Label htmlFor="return-owner" className="text-base">
                Właściciel konta
              </Label>
              <Input
                id="return-owner"
                autoComplete="name"
                className="h-11 max-w-none text-base"
                value={owner}
                onChange={(event) => {
                  setOwner(event.target.value);
                  clearErrors(OWNER);
                }}
                aria-invalid={Boolean(errors[OWNER])}
                aria-describedby={
                  errors[OWNER] ? "return-owner-error" : undefined
                }
              />
              {errors[OWNER] && (
                <p id="return-owner-error" className="text-sm text-destructive">
                  {errors[OWNER]}
                </p>
              )}
            </div>
          </section>
        )}
      </div>

      <aside
        aria-labelledby="return-summary"
        className="grid content-start gap-4 rounded-xs bg-card p-4 pt-5 lg:sticky lg:top-40 lg:self-start"
      >
        <h2 id="return-summary" className="text-lg leading-6 font-medium">
          Podsumowanie
        </h2>
        {chosen.length === 0 ? (
          <p className="text-muted-foreground">
            Zaznacz buty, które zwracasz. Tu zobaczysz kwotę zwrotu.
          </p>
        ) : (
          <>
            <div className="grid gap-2">
              {chosen.map((item) => {
                const quantity = selections[item.lineItemId]?.quantity;
                return (
                  <div
                    key={item.lineItemId}
                    className="flex justify-between gap-4"
                  >
                    <span>
                      {item.name}
                      {item.size ? `, ${item.size}` : ""}
                      {quantity && quantity > 1 ? `, ${pairs(quantity)}` : ""}
                    </span>
                    <span className="whitespace-nowrap">
                      {quantity ? (
                        zloty(item.price * quantity)
                      ) : (
                        <span className="text-muted-foreground">
                          wybierz liczbę par
                        </span>
                      )}
                    </span>
                  </div>
                );
              })}
              {preview.delivery > 0 ? (
                <div className="flex justify-between gap-4">
                  <span>Dostawa</span>
                  <span className="whitespace-nowrap">
                    {zloty(preview.delivery)}
                  </span>
                </div>
              ) : (
                order.delivery > 0 && (
                  <p className="text-sm text-muted-foreground">
                    Koszt dostawy oddajemy przy zwrocie całego zamówienia.
                  </p>
                )
              )}
              <div
                aria-live="polite"
                aria-atomic
                className="flex justify-between gap-4 border-t-2 pt-3 text-xl font-medium"
              >
                <span>Oddamy</span>
                <span className="whitespace-nowrap">
                  {preview.total > 0 ? zloty(preview.total) : "–"}
                </span>
              </div>
            </div>
            <dl className="grid gap-3">
              <div>
                <dt className="text-sm text-muted-foreground">
                  Pieniądze wrócą
                </dt>
                <dd className="break-words">
                  {order.cashOnDelivery ? (
                    accountComplete && !accountWrong ? (
                      <>
                        na konto:
                        <br />
                        {groupAccount(digits)}
                        <br />
                        {owner}
                      </>
                    ) : (
                      "na podane konto bankowe"
                    )
                  ) : (
                    "przez Przelewy24, tak jak przy płatności"
                  )}
                </dd>
              </div>
              <div>
                <dt className="text-sm text-muted-foreground">
                  Kod nadania wyślemy też na
                </dt>
                <dd className="break-words">{order.email}</dd>
              </div>
            </dl>
          </>
        )}
        {failureNotice}
        <Button
          type="submit"
          variant="important"
          size="lg"
          className="h-12 w-full text-[1.0625rem]"
          disabled={sending}
        >
          {sending ? (
            <>
              <LoaderCircleIcon aria-hidden className="animate-spin" />
              Tworzymy kod nadania…
            </>
          ) : (
            "Potwierdzam zwrot"
          )}
        </Button>
        {Object.keys(errors).length > 0 ? (
          <p role="alert" className="text-sm text-destructive">
            Uzupełnij lub popraw miejsca zaznaczone na czerwono.
          </p>
        ) : (
          <p className="text-sm text-muted-foreground">
            {sending
              ? "To potrwa kilka sekund. Nie zamykaj strony."
              : "Klikając, odstępujesz od umowy kupna tych butów."}
          </p>
        )}
      </aside>
    </form>
  );
}
