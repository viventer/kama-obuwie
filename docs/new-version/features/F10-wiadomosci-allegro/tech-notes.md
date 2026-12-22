# F10: technical notes

Facts and contract notes from wave 0 (A1, 2026-12-19, corrected after the contract review R1, 2026-12-21). Behaviour is in [spec.md](spec.md), the work split in [implementation.md](implementation.md).

Each fact has a source: **[sandbox]** tried with the AL1 sandbox account, **[docs]** from `developer.allegro.pl` (swagger and tutorials), not tried, **[code]** read in the repository or in `node_modules`.

## 1. Answers to the questions of wave 0

| Question | Answer |
|---|---|
| Does „Zadaj pytanie” arrive in `/messaging/threads`? | Not confirmed. A message has the type `ASK_QUESTION` [docs], which suggests it does; the docs do not say it outright. Needs a test buyer |
| Order of the return request and the decision, what the buyer sees | Not stated anywhere, not tried. The contract follows the spec: first the request (message), the decision after the shoes arrive |
| Is `text` required with `RETURN_ALLEGRO_FREE_RETURN`? | Yes: without `text` every type gets 400, also this one, contrary to the docs. An empty string passes the shape validation (then 404, the claim did not exist); whether a real claim takes it is unknown. The client always sends a text [sandbox] |
| Where are the sending and the delivery of the return parcel of a claim? | Not stated anywhere, not tried. Nothing in the issue schema holds them. The contract has no field for it |
| Can test cases be created? | **Not with AL1 alone**, see §2. K17 stays unverified until there is a test buyer |
| Characters of the ids | Threads: base62-like or UUID; messages and issues: UUID [docs]. `threadIdOf` encodes every other character, so a key always fits F0 |
| Shapes of the answers | Both lists are empty on the sandbox, so the schemas follow the swagger. They accept unknown enum values and extra fields; an entry that does not fit is left out and counted in `unreadable` |

## 2. Test buyer: what the owner has to do

`POST /messaging/messages` to our own login gives 422 „order must not be null”, and there is no endpoint that opens a thread or a claim for a seller. [sandbox]

1. Create a private account on `https://allegro.pl.allegrosandbox.pl` (an e-mail other than the one of AL1).
2. Open one active AL1 offer and send a question from it („Zadaj pytanie”).
3. Buy one pair from AL1 and pay (the sandbox payment is simulated).
4. In „Moje zakupy” report a problem with the purchase, then, separately, a claim with a photo.

Discussions of the old type (`/sale/issues`, `DISPUTE`) can probably not be created any more: purchase problems since 2026-10-28 are only in `/messaging` [docs].

## 3. Allegro API

Messaging:
- `GET /messaging/threads`: at most 20 a page (21 gives 422), repeated `type` and `status` work, an unknown thread is 404 `THREAD_NOT_FOUND`. [sandbox]
- The list is sorted by the last message and holds neither its author, nor its id, nor the offer. The sync therefore needs one read of messages for each changed thread. [docs]
- Author of a message: the `USER` role says nothing about the side, compare the login with ours. [docs]
- Thread closed by Allegro: 409 `THREAD_CLOSED_FOR_NEW_MESSAGES`. One write a second for a user. Text up to 2000 characters. Attachments are readable for 6 months. [docs]
- Attachments: declare (`POST`, 201), then `PUT`. **The `PUT` works on the API host** (`/messaging/message-attachments/{id}`, 200). The upload host from the `Location` header refused the same request with 406 or 415. `.txt` gives 415 `UNSUPPORTED_MIME_TYPE`. [sandbox]

Issues (discussions and claims):
- `GET /sale/issues`: limit 100, repeated `status` works, an unknown one is 404 `POST_PURCHASE_ISSUE_NOT_FOUND`. `GET /sale/disputes` is 404. [sandbox]
- `POST /sale/issues/{id}/message`: missing `type` 400, unknown `type` 400 `INVALID_MESSAGE_TYPE`. The length and the missing label are not checked before the claim is looked up. [sandbox]
- `POST /sale/issues/{id}/status`: `message` is required; a partial refund without an amount is 400 `PARTIAL_REFUND_MISSING_PRICE`. [sandbox]
- Attachments: up to 2 MiB (one byte more gives 422); declare, `PUT`, `GET` all work. [sandbox]
- The list is ordered by the opening date, descending, and has no id of the last message: the sync reads the chat. The order of the chat is not documented, sort by date. `openedDate` is the last opening or reopening. [docs]
- `returnRequired` null means not decided. `END_REQUEST` is only for discussions. Reason codes of claims differ from the subtypes in `/messaging`. [docs]
- `offer.id` can be null, `offer.quantity` is the number of claimed pieces. An issue has its own `attachments` and a `chat.initialMessage`; whether the chat repeats that message is not documented, compare the ids. [docs]
- Read limits are not documented.

Refunds and parcels (`refunds.ts`, `tracking.ts`), read on the sandbox on 2026-12-21:
- `GET /payments/refunds?payment.id=`: 200, one refund for a payment that has one, an empty list for an unknown payment, also for an id that is not a UUID. All 17 refunds of the account fit the schema: line items of both types (`AMOUNT` with `value`, `QUANTITY` with `quantity`), all with the status `SUCCESS`. [sandbox]
- The client leaves out `CANCELED` and `VALIDATE_FAILED`. Line items have the ids of the order's line items, which give the sizes. [docs] With `unreadable` above 0 the refunds are unknown (null), not „none”.
- The only number of a refund is its UUID `id`, so the texts and the view have none (owner, 2026-12-21). [sandbox]
- `GET /order/carriers/{carrierId}/tracking?waybill=`: an unknown parcel and also an unknown carrier give 200 with `trackingDetails: null`, contrary to the docs (400). **So a wrong carrier id looks like „no data”.** [sandbox] The account has no sent order, so a parcel with statuses was not seen. 21 parcels give 400. [sandbox] Codes: `PENDING`, `IN_TRANSIT`, `RELEASED_FOR_DELIVERY`, `AVAILABLE_FOR_PICKUP`, `NOTICE_LEFT`, `ISSUE`, `DELIVERED`, `RETURNED`. [docs]
- Parcels made in the panel straight in InPost have `carrier: "Inpost"` in the order; Allegro calls the carrier `INPOST`, so S1 has to translate it. A parcel sent from Sales Center is not in our order at all.

Left on the sandbox account: a few unused attachment declarations with a 1×1 PNG. Nothing was sent to anybody.

## 4. Zero Data Retention

- F10 tasks send `zeroDataRetention: true`. ZDR for a single request works on every Vercel plan, also Hobby, with **purchased** AI Gateway credits and at no extra cost (vercel.com docs, 2026-12-17, checked by the coordinator). Free credits give 403, and a model without a provider that offers ZDR gives 400 (F0 [tech-notes](../F0-fundament-ai/tech-notes.md)).
- The older text in `node_modules/@ai-sdk/gateway/docs` names only the Pro and Enterprise plans.
- **Dev goes without ZDR (owner, 2026-12-21).** With `AI_TEXT_MODEL` outside production the call has no `zeroDataRetention`, only `disallowPromptTraining` (`devTextModel` in `src/integrations/ai/client.ts`). So on dev use only made-up conversations. With `NODE_ENV` or `NEXT_PUBLIC_NODE_ENV` equal to `production` ZDR always stays, also when somebody sets the variable. [code]
- The `dev-testing` backend is a production build (`NODE_ENV=production`), so ZDR stays there and F10 proposals need purchased credits. [code]
- Before production: confirm that the credits are purchased. No change of the plan is needed. No real model call was made in this wave.

## 5. The contract, for S1, AI1, U1 and P1

- **Page (U1):** `getThreadList` and `getThread` → `getProposals(actor, [replySubjectKey])` from `ai/server/queries` → `getReplyVersions(actor, versions)`. The page composes them, because F10 may not import `ai`. Details are matched by `n`, so call `router.refresh()` when a new version arrives.
- **Claim dialog (U1):** every change of a choice is another `claimSubjectKey`; use `useFirstRead` for a key that may already have a proposal.
- **`lastSeenMessageId`** goes with every sending and decides about duplicates (K9): our own later message with the same text means an earlier try arrived; a later message of the buyer gives `NEW_MESSAGE`. „Wyślij mimo to” sends again with the new id. There is no separate flag.
- **`readThreadContext(actor, threadId)`** (`server/context.ts`) is the only reader of the offer, the order and the refunds, for actions and the sync. The page uses `readPageContext(threadId)`, wrapped in React `cache()` with the actor of the session, so `getThread` and `getReplyVersions` of one page read Allegro once. Neither throws because of Allegro: what cannot be read is null. `cache()` works only while a page is rendered, not in actions.
- **`lastMessage*`** of a thread is the last message of the buyer or ours. Entries of Allegro count only when neither has written. So do not compare `lastMessageAt` with the date in the Allegro list to find changed threads, use the time of the last sync. `lastSeenMessageId` is the newest message of anybody.
- **Variants from data (AI1):** `order.refundState` and `refunds[].sizes`, never the Polish `status` and `scope`. `FULL` means that the refunds reach `order.total` with the delivery.
- **Claim texts:** `ReplyVariant.claim` is `{ resolution, stage }`, the stage comes from `claimStageOf`. After a return, also one asked for with template D, the decision uses template C.
- **`requestReply`** saves GENERATING with the key before it calls `requestProposal`, otherwise a quick result finds no thread.
- **`isSubjectKeyOf`** checks that a proposal sent back by the browser belongs to the thread. The keys are `thread_{threadId}_m_{messageId}_reply` and `thread_{threadId}_claim_…`.
- **Errors of Allegro:** every read that fails or cannot be understood is an `AllegroError`, never a `ZodError`. After a write only an `AllegroError` with status 0 or 5xx means „unknown”; another `AppError` (a refused token) means that nothing was sent.
- **Unknown outcome:** when Allegro did not say whether it took a message or a decision and the conversation or the status does not tell either, `sendMessage` and `acceptClaim` return `{ status: "UNKNOWN_OUTCOME", checkHref }`, not an error. `checkHref` is Sales Center: no address of one conversation is documented. The screen offers no second try then. A decision whose outcome is unknown after a message already sent stays `UNFINISHED`: „Dokończ” reads the status first.
- **Statistics once per message:** a `replyLog` entry has the id `{threadId}_{message id}` (`_decision` for a decision without a message), written with `create`. A try that finds its message already in Allegro, also after the sync saved it or the buyer wrote again, writes nothing a second time and does not accept the proposal again.
- **Proposal of a claim:** counts only when its key is `claimSubjectKey(thread, choices)` of the sent choices; any other is `MANUAL` and is not accepted.
- **Return reminder (K10):** comes from `claimProgress` and `decisionDueDate` (`returnReminderOf` in `outgoing.ts`). Every message of ours in an undecided claim with a requested return puts the thread into REMINDER 2 working days before the due date; a message of the buyer brings it back to TO_REPLY as usual, and our reply to it sets the reminder again.
- **Unreadable messages (K1):** a thread with messages that could not be read never leaves TO_REPLY because of the readable rest, and waits in `lastSync.retry` for the next run.
- **One sync at a time:** Redis lock `customerService:syncLock` (NX, 6 minutes). A run that finds it returns `skipped` and leaves `lastSync` as it was. The sending lock of a thread lives 10 minutes.
- **Own-way return address:** `{sposob_odeslania}` for RETURN_REQUIRED_CUSTOM is the whole sentence with `returnsAddress` of `src/lib/constants.ts`, so the model only copies it (`F10.claim` v2).
- **`claimProgress`** keeps the choices of every acceptance and every return request sent from the panel, saved once the message got through (owner, 2026-12-21). RETURN_NOT_REQUIRED without `decidedAt` is „Dokończ”, which takes only the thread id. A return asked for in Sales Center with the decision from the panel keeps the resolution and the amount with `returnMethod: null` (owner, 2026-12-22). A claim decided in Sales Center has none, and its refund is `UNKNOWN` (scene `decidedInSalesCenter`). A cash-on-delivery order gets `BY_TRANSFER`: the money goes back by a transfer the panel does not see.
- **A message after a lost save:** when `claimProgress` is missing but Allegro shows `returnRequired` as a boolean, a request was sent and its save was lost: a new message with a return method is refused, only the decision (`returnMethod: null`) goes. **[docs] only**, that a message of a return type sets `returnRequired`; try it on the sandbox with a test buyer.
- **Template D** (defect within 30 days) keeps its promise of a full refund after the shoes arrive (owner, 2026-12-22); the guard against promises in a return request (`DECISION_PROMISE` in `tasks/claim.ts`) is only for template C.
- **`hasOurReply`**: the 24 hours of a discussion count only while it is false.
- **`firstBuyerMessageAt`** of a claim is `openedDate`.
- **`replyLog`** `MANUAL` keeps the template and the variant of the proposal that was there.
- **Buyer's files** come through `readAttachmentAction`, without a new route.
- **Indicator (P1), solution of R1:** a new field `customerService: IndicatorView | null` in the answer of `GET /api/background-actions`, read through `useBackgroundActions()`. No second poll. P1 does it.
- **AI rules (AI1):** area `replies` of F12 with `tone` and `company`; there is no page or collection for them in F10. AI1 adds the labels in `src/modules/ai/server/rulesCatalog.ts` and the tasks in `src/modules/ai/server/tasks.ts`. `SPEC_FIELDS` in `rulesRegistry.test.ts` does not have `replies` yet.
- **Fixtures:** `fixtures.ts` has one scene for every state of mockup D; states of the browser alone (loading, an open dialog, a result of sending) are in `ui`.
- **Addresses:** refund form `/admin-panel/orders/allegro/send-refund/{orderId}`, connecting the account `/admin-auth/allegro-connect`, Sales Center `https://salescenter.allegro.com` with `.allegrosandbox.pl` added on the sandbox.

## 6. Differences from the plan and the spec

- `replySubjectKey` and `claimSubjectKey` are in `proposalKeys.ts`, not `server/proposals.ts`: the browser needs them.
- `applyReplyResult` is in `server/reply-result.ts`, otherwise the task and the proposals would import each other.
- More files: `templateFields.ts` (K15, K18), `server/context.ts`, `server/threads.ts`, `integrations/allegro/customer-service.ts`.
- The AI output is an object with `answer` inside, because models refuse a union at the root.
- A variant has its own `updatedBy` and `updatedAt`, a `rule` next to `selection`, and `claim` (which choices of the dialog it belongs to). Mockup D shows the author and the statistics for each variant.
- The `replies` model (Sol, fallback Sonnet 5.5) is already in `src/server/ai/models.ts`; the task files do not compile without it.
- Labels that mockup D does not have: Model, Długość wkładki, Numer przesyłki, Kwota częściowa, Sposób odesłania.
- `data/names.ts`: dane.gov.pl, dataset 1667, as of 2026-01-20. The plan has only the 1% rule. **Added: names with fewer than 500 people are left out**, to keep the file small (10.5 KB); such a buyer gets „Państwo”. A name with over 1% of its people in the other list is left out. 643 female and 666 male.

## 7. Gaps, to be decided

- The refund form does not take an amount. The owner decided to fill it in after F8 is merged (2026-12-21); until then it is typed by hand (`returns/server/service`).
- Whether a message of a return type sets `returnRequired` in Allegro (the guard after a lost save) is known from the docs only.
- A decision without a return sends two texts (the message and `status.message`). The buyer may see two similar messages; check it on a real claim.
- The limit of 2000 characters in the panel is also used for issues, where Allegro allows 20000.
