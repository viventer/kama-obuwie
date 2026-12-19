import "server-only";

import {
  createInpostReturn,
  type InpostReturn,
} from "@/integrations/inpost/returns";
import {
  getParcelDates,
  MAX_TRACKING_NUMBERS,
  type ParcelDates,
} from "@/integrations/inpost/tracking";
import { toGrosze } from "@/lib/money";
import { requireOrder } from "@/modules/orders/server/queries";
import { type Actor, authorize } from "@/server/auth/permissions";
import { isInpostGlobalConfigured } from "@/server/env";
import { AppError, logError } from "@/server/errors";
import { adminDB } from "@/server/firebase";
import { redis } from "@/server/redis";
import { suggestRefund } from "../refund-amount";
import type {
  HistoryActor,
  ReturnOperationResult,
  StoredStoreReturn,
  StoreReturn,
} from "../schemas";
import type { StoreReturnStatus } from "../status";
import { changeReturnIf } from "./change-if";
import {
  buildReturnEmail,
  sendNewCodeEmail,
  sendReturnCreatedEmail,
} from "./emails";
import { getPricedLines } from "./order-lines";
import { saveRefreshedAt } from "./refresh-state";
import {
  changeReturn,
  RETURNS,
  readReturnsOfOrders,
  requireReturn,
  toHistoryActor,
} from "./return-document";

const DAY_MS = 24 * 60 * 60 * 1000;

/** A code is valid for 14 days: the time the law gives to send the goods back (spec §7). */
const CODE_DAYS = 14;

/** A parcel that comes after the code expired is still looked for this long after its last day. */
const EXPIRED_TRACKING_DAYS = 30;

/** Longer than a request to InPost with its token, so the lock of a click that works never runs out under it. */
const NEW_CODE_LOCK_S = 60;
/** After a code was made the lock stays a moment: the second click of a double click comes after the first has ended. */
const NEW_CODE_COOLDOWN_S = 15;

const SYSTEM = { kind: "SYSTEM" } as const;

// ---------- Codes ----------

/**
 * Creates a return in InPost valid for 14 days and adds its code to `inpost`, status CREATED. Called by `submitReturn`
 * and `sendNewCode`; private, it sends no e-mail. InPost is asked once: without an answer nothing is repeated and
 * `issued` is false, because a second request could make a second code (spec §8). It never throws for InPost.
 * A first code that failed leaves NEEDS_CHECK with NO_CODE, a new code that failed leaves the status as it was.
 */
export async function issueCode(
  storeReturn: StoredStoreReturn,
): Promise<{ issued: boolean; storeReturn: StoredStoreReturn }> {
  const first = storeReturn.inpost.length === 0;
  let code: InpostReturn;
  try {
    code = await createInpostReturn({
      sender: toSender(storeReturn.customer),
      orderNumber: storeReturn.orderNumber,
      expiresAt: new Date(Date.now() + CODE_DAYS * DAY_MS).toISOString(),
    });
  } catch (error) {
    // The one request is over, whatever came of it. No second one: it could make a second code.
    logError("returns.issueCode", error, storeReturn.id);
    await recordHistory(
      storeReturn.id,
      first
        ? "InPost nie wydał kodu nadania."
        : "InPost nie wydał nowego kodu nadania.",
    );
    return { issued: false, storeReturn };
  }

  try {
    const saved = await saveCode(storeReturn.id, code, first);
    return { issued: true, storeReturn: saved };
  } catch (error) {
    // InPost has the code and we do not. Only the shipment id is logged, the code is private. The next click makes a new
    // one; the unused one costs nothing (spec §7).
    logError("returns.issueCode.save", error, storeReturn.id);
    return { issued: false, storeReturn };
  }
}

/** InPost needs a phone in E.164 and takes the name of the sender as two fields. */
function toSender({ email, name, phoneNumber }: StoreReturn["customer"]) {
  const digits = (phoneNumber ?? "").replace(/\D/g, "");
  const phone =
    digits.startsWith("48") && digits.length >= 11
      ? `+${digits}`
      : `+48${digits}`;
  if (!/^\+\d{11,15}$/.test(phone)) {
    // The text is for the log: the number itself never goes there.
    throw new AppError("INVALID", "Zwrot nie ma poprawnego numeru telefonu.");
  }
  const [firstName, ...rest] = name.trim().split(/\s+/);
  const lastName = rest.join(" ");
  return {
    email,
    phone,
    ...(firstName && { firstName }),
    ...(lastName && { lastName }),
  };
}

/**
 * Saves the code. The code is already made, so a failure of the database is tried again, unlike the request to InPost.
 * A conflict is not: the return has moved on (a decision, a refund) and no longer takes a code.
 */
async function saveCode(
  returnId: string,
  code: InpostReturn,
  first: boolean,
): Promise<StoredStoreReturn> {
  const createdAt = new Date().toISOString();
  const text = first
    ? "Utworzono kod nadania w InPost."
    : "Utworzono nowy kod nadania w InPost.";
  for (let attempt = 1; ; attempt += 1) {
    try {
      return await changeReturn(
        returnId,
        (current) =>
          // An attempt whose answer was lost may have been saved.
          current.inpost.some(
            ({ shipmentId }) => shipmentId === code.shipmentId,
          )
            ? {}
            : {
                status: "CREATED",
                problem: null,
                inpost: [
                  ...current.inpost,
                  {
                    shipmentId: code.shipmentId,
                    code: code.code,
                    trackingNumber: code.trackingNumber,
                    expiresAt: code.expiresAt,
                    createdAt,
                  },
                ],
              },
        { by: SYSTEM, text },
      );
    } catch (error) {
      if (error instanceof AppError || attempt >= 3) throw error;
    }
  }
}

/** A note for the employee. Never fails the operation it describes. */
async function recordHistory(
  returnId: string,
  text: string,
  by: HistoryActor = SYSTEM,
): Promise<void> {
  try {
    await changeReturn(returnId, () => ({}), { by, text });
  } catch (error) {
    logError("returns.recordHistory", error, returnId);
  }
}

/**
 * "Wyślij nowy kod" and "Utwórz kod i wyślij klientowi". For CREATED, EXPIRED and NEEDS_CHECK with NO_CODE. The old
 * parcel stays in `inpost` and is tracked too. Sends the first code with the confirmation, a later one as a new code; an
 * e-mail that failed is a warning and an entry in the history. Two clicks at once give one code: CREATED allows another
 * CREATED, so the status does not stop the second one. Take a lock in Redis for this return before InPost is asked; the
 * second click gets CONFLICT.
 * Errors: NOT_FOUND, CONFLICT in another status or during another click, EXTERNAL when InPost gave no code.
 */
export async function sendNewCode(
  actor: Actor,
  { returnId }: { returnId: string },
): Promise<ReturnOperationResult> {
  authorize(actor, "panel.access");
  await requireNewCodeAllowed(returnId);
  if (!isInpostGlobalConfigured()) {
    throw new AppError("CONFLICT", "Kody InPost nie są skonfigurowane.");
  }

  const lock = `returns:new-code:${returnId}`;
  const taken = await redis.set(lock, "1", { nx: true, ex: NEW_CODE_LOCK_S });
  if (!taken) {
    throw new AppError(
      "CONFLICT",
      "Kod jest właśnie tworzony. Odśwież stronę za chwilę.",
    );
  }
  let made = false;
  try {
    // The status could change while the lock was taken.
    const current = await requireNewCodeAllowed(returnId);
    const order = await requireOrder(actor, current.orderId);
    const first = current.inpost.length === 0;

    const { issued, storeReturn } = await issueCode(current);
    if (!issued) {
      throw new AppError(
        "EXTERNAL",
        "InPost nie wydał kodu. Spróbuj ponownie za chwilę.",
      );
    }
    made = true;

    const warnings: string[] = [];
    const by = await toHistoryActor(actor);
    const parcel = storeReturn.inpost.at(-1);
    if (!parcel) throw new Error("A saved code is missing");
    try {
      const email = {
        ...buildReturnEmail(storeReturn, order),
        ...suggestRefund(
          getPricedLines(
            order,
            await readReturnsOfOrders([order.id]),
            storeReturn.id,
          ),
          storeReturn.items,
          toGrosze(order.delivery?.cost?.amount ?? "0"),
        ),
        code: parcel.code,
        codeExpiresAt: parcel.expiresAt,
      };
      if (first) {
        await sendReturnCreatedEmail({
          ...email,
          submittedAt: storeReturn.createdAt,
        });
      } else {
        await sendNewCodeEmail(email);
      }
      await recordHistory(
        returnId,
        first ? "Kod wysłany do klienta." : "Nowy kod wysłany do klienta.",
        by,
      );
    } catch {
      // A failed e-mail may name the address, so only the fact is logged.
      logError(
        "returns.sendNewCode.email",
        new Error("The e-mail with the code was not sent"),
        returnId,
      );
      warnings.push(
        "Kod został utworzony, ale nie udało się wysłać go klientowi. Przekaż mu go inaczej.",
      );
      await recordHistory(
        returnId,
        "Nie udało się wysłać klientowi maila z kodem.",
        by,
      );
    }
    return { status: storeReturn.status, warnings };
  } finally {
    if (made) await redis.expire(lock, NEW_CODE_COOLDOWN_S);
    else await redis.del(lock);
  }
}

/** The return, when it takes a code: CREATED, EXPIRED, or a return that never got one. */
async function requireNewCodeAllowed(
  returnId: string,
): Promise<StoredStoreReturn> {
  const storeReturn = await requireReturn(returnId);
  const { status, problem } = storeReturn;
  if (
    status === "CREATED" ||
    status === "EXPIRED" ||
    (status === "NEEDS_CHECK" && problem === "NO_CODE")
  ) {
    return storeReturn;
  }
  throw new AppError(
    "CONFLICT",
    "Dla tego zwrotu nie można teraz utworzyć nowego kodu.",
  );
}

// ---------- Tracking ----------

/** Statuses that wait for the parcel. Later ones were decided by an employee or follow the delivery. */
const TRACKED = ["CREATED", "SENT", "EXPIRED"] as const;
type Tracked = (typeof TRACKED)[number];

type Reached = "SENT" | "DELIVERED";

const isTracked = (status: StoreReturnStatus): status is Tracked =>
  (TRACKED as readonly string[]).includes(status);

/** A return only goes forward. Waiting for the parcel and expired are the same step. */
const STEP: Record<StoreReturnStatus, number> = {
  CREATED: 0,
  EXPIRED: 0,
  SENT: 1,
  DELIVERED: 2,
  REFUND_PENDING: 3,
  DONE: 3,
  HELD: 3,
  REJECTED: 3,
  NEEDS_CHECK: 3,
};

/**
 * "Odśwież statusy" and the job. Asks InPost about every parcel of the returns in CREATED and SENT, and in EXPIRED until
 * 30 days after the newest `expiresAt`, because a parcel can arrive after the code expired. 10 numbers per request. Moves
 * them to SENT or DELIVERED. The first parcel that moves decides. An empty answer means no events.
 * A return whose status changed while InPost was asked is skipped: an employee was faster, and that is no error.
 * Saves the time with `saveRefreshedAt` only when InPost answered every request.
 * `delivered`: the order numbers of the returns that have just become DELIVERED, for the message in the panel.
 * Errors: CONFLICT without the InPost keys ("Śledzenie paczek InPost nie jest skonfigurowane."), EXTERNAL when InPost
 * failed; what was read before stays saved.
 */
export async function refreshParcels(
  actor: Actor,
): Promise<{ checked: number; changed: number; delivered: string[] }> {
  authorize(actor, "panel.access");
  if (!isInpostGlobalConfigured()) {
    throw new AppError(
      "CONFLICT",
      "Śledzenie paczek InPost nie jest skonfigurowane.",
    );
  }

  const returns = await readTracked(Date.now());
  const checked = new Set<string>();
  const delivered: string[] = [];
  let changed = 0;
  let failure: unknown;
  // A failed request or save does not stop the others: what InPost answered is saved, and the first failure is thrown.
  for (const batch of toBatches(returns)) {
    try {
      const dates = await getParcelDates(
        batch.map(({ trackingNumber }) => trackingNumber),
      );
      for (const id of new Set(batch.map((entry) => entry.storeReturn.id))) {
        checked.add(id);
      }
      for (const [storeReturn, found] of groupByReturn(batch, dates)) {
        const moved = await applyParcelDates(storeReturn, found);
        if (!moved) continue;
        changed += 1;
        if (moved === "DELIVERED") delivered.push(storeReturn.orderNumber);
      }
    } catch (error) {
      logError("returns.refreshParcels", error);
      failure ??= error;
    }
  }
  if (failure) throw failure;
  await saveRefreshedAt();
  return { checked: checked.size, changed, delivered };
}

/** Returns that wait for a parcel. An expired one only for a while after its code ran out. */
async function readTracked(now: number): Promise<StoredStoreReturn[]> {
  const { docs } = await adminDB
    .collection(RETURNS)
    .where("status", "in", [...TRACKED])
    .get();
  return docs
    .map((doc) => ({ ...(doc.data() as StoreReturn), id: doc.id }))
    .filter(
      (storeReturn) =>
        storeReturn.status !== "EXPIRED" ||
        now < newestExpiry(storeReturn) + EXPIRED_TRACKING_DAYS * DAY_MS,
    );
}

/** The last day of the newest code, in ms. Minus infinity for a return without a code. */
export function newestExpiry({ inpost }: Pick<StoreReturn, "inpost">): number {
  return Math.max(
    Number.NEGATIVE_INFINITY,
    ...inpost.map(({ expiresAt }) => Date.parse(expiresAt)),
  );
}

type Entry = { storeReturn: StoredStoreReturn; trackingNumber: string };

/**
 * Tracking numbers in groups of at most 10, with the parcels of one return together as far as possible: both of its
 * numbers are then answered, or neither.
 */
function toBatches(returns: StoredStoreReturn[]): Entry[][] {
  const batches: Entry[][] = [];
  let batch: Entry[] = [];
  for (const storeReturn of returns) {
    const entries = storeReturn.inpost.map(({ trackingNumber }) => ({
      storeReturn,
      trackingNumber,
    }));
    if (
      entries.length <= MAX_TRACKING_NUMBERS &&
      batch.length + entries.length > MAX_TRACKING_NUMBERS
    ) {
      batches.push(batch);
      batch = [];
    }
    for (const entry of entries) {
      if (batch.length === MAX_TRACKING_NUMBERS) {
        batches.push(batch);
        batch = [];
      }
      batch.push(entry);
    }
  }
  if (batch.length > 0) batches.push(batch);
  return batches;
}

function groupByReturn(
  batch: Entry[],
  dates: Map<string, ParcelDates>,
): Map<StoredStoreReturn, Map<string, ParcelDates>> {
  const grouped = new Map<StoredStoreReturn, Map<string, ParcelDates>>();
  for (const { storeReturn, trackingNumber } of batch) {
    const found = dates.get(trackingNumber);
    if (!found) continue; // no events yet
    const forReturn = grouped.get(storeReturn) ?? new Map();
    forReturn.set(trackingNumber, found);
    grouped.set(storeReturn, forReturn);
  }
  return grouped;
}

/**
 * Writes what InPost reported on the parcels and moves the return forward. Returns the new status when it moved. Event
 * order does not matter: a delivery without a sending moves to DELIVERED, a late sending of another parcel changes only
 * its date, and nothing moves a return back. A return that changed in the meantime is skipped.
 */
async function applyParcelDates(
  stale: StoredStoreReturn,
  found: Map<string, ParcelDates>,
): Promise<Reached | null> {
  const expected = merge(stale, found);
  if (!expected.dirty && !expected.target) return null;
  const moved = await changeReturnIf(
    stale.id,
    (current) => {
      if (!isTracked(current.status)) return null;
      const now = merge(current, found);
      // What was saved or moved by another refresh in the meantime is not written again, with a second history entry.
      if (now.target !== expected.target) return null;
      return now.target
        ? { inpost: now.inpost, status: now.target, problem: null }
        : { inpost: now.inpost };
    },
    expected.target
      ? {
          by: SYSTEM,
          text:
            expected.target === "DELIVERED"
              ? "InPost: paczka dotarła do nas."
              : "InPost: paczka nadana.",
        }
      : undefined,
  );
  return moved ? expected.target : null;
}

/** Fills the dates that are missing, and says where the return should be now. `dirty`: something is new. */
function merge(
  current: Pick<StoreReturn, "inpost" | "status">,
  found: Map<string, ParcelDates>,
) {
  let dirty = false;
  const inpost = current.inpost.map((parcel) => {
    const dates = found.get(parcel.trackingNumber);
    if (!dates) return parcel;
    const next = { ...parcel };
    if (!parcel.sentAt && dates.sentAt) {
      next.sentAt = dates.sentAt;
      dirty = true;
    }
    if (!parcel.deliveredAt && dates.deliveredAt) {
      next.deliveredAt = dates.deliveredAt;
      dirty = true;
    }
    return next;
  });
  const reached: Reached | null = inpost.some(({ deliveredAt }) => deliveredAt)
    ? "DELIVERED"
    : inpost.some(({ sentAt }) => sentAt)
      ? "SENT"
      : null;
  const target =
    reached &&
    reached !== current.status &&
    STEP[reached] > STEP[current.status]
      ? reached
      : null;
  return { inpost, target, dirty };
}
