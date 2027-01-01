# Tutor Marketplace: Architecture & Requirements

> Students find tutors and request lessons in specific time slots. Tutors accept or reject, and can upgrade to Premium. Roles: **Student** (customer), **Tutor** (vendor), **Admin**.

**Stack:** Next.js (App Router) · ShadCN · Motion · Express (TypeScript) · MongoDB · Better Auth · Stripe · ImgBB · Zod · pino

---

## Table of Contents

1. [Actors & Use Cases](#1-actors--use-cases)
2. [Requirements](#2-requirements)
3. [Business Rules](#3-business-rules)
4. [Assumptions & Open Decisions](#4-assumptions--open-decisions)
5. [System Architecture](#5-system-architecture)
6. [Data Model](#6-data-model)
7. [Lesson State Machine & Guard](#7-lesson-state-machine--guard)
8. [Core Flows](#8-core-flows)
9. [API Specification](#9-api-specification)
10. [RBAC Matrix](#10-rbac-matrix)
11. [Stripe Billing Design](#11-stripe-billing-design)
12. [Cross-Cutting Concerns](#12-cross-cutting-concerns)
13. [Systems Challenges: Design & Proof Map](#13-systems-challenges-design--proof-map)
14. [Repository Layout](#14-repository-layout)
15. [Deployment](#15-deployment)
16. [Definition of Done](#16-definition-of-done)
17. [Known Risks](#17-known-risks)

---

## 1. Actors & Use Cases

| Actor | Type | Goals |
|---|---|---|
| Student | Primary | Browse and search offerings, book a time slot, cancel, review a completed lesson |
| Tutor | Primary | Publish offerings, accept/reject/complete lessons, upgrade to Premium, manage billing |
| Admin | Primary | Block/unblock users, moderate offerings, view platform stats |
| Stripe | External system | Hosts checkout and billing portal, sends webhooks |
| ImgBB | External system | Stores offering images |

### Use case summary

| # | Use case | Actor |
|---|---|---|
| UC-1 | Register / sign in | All |
| UC-2 | Browse, search, filter offerings | Student |
| UC-3 | Request a lesson for a time slot | Student |
| UC-4 | Cancel a lesson | Student |
| UC-5 | Review a completed lesson | Student |
| UC-6 | Create / edit / deactivate offerings | Tutor |
| UC-7 | Accept / reject / complete lessons | Tutor |
| UC-8 | Upgrade to Premium (Stripe Checkout) | Tutor |
| UC-9 | Manage / cancel subscription (Stripe portal) | Tutor |
| UC-10 | Block users, moderate offerings | Admin |
| UC-11 | Process Stripe webhooks | System |

---

## 2. Requirements

### 2.1 Functional

| ID | Requirement |
|---|---|
| FR-1 | Users authenticate and are assigned exactly one role |
| FR-2 | Tutors CRUD their own offerings (title, subject, level, hourly rate, mode, location, images) |
| FR-3 | Students browse offerings with text search, subject filter, price range, sorting, cursor pagination |
| FR-4 | Students request a lesson (start/end time, optional note); price is snapshotted at request time |
| FR-5 | Lessons follow the state machine in section 7 |
| FR-6 | Students review a completed lesson once; the offering's rating aggregate updates atomically |
| FR-7 | Tutors subscribe to Premium via Stripe Checkout and manage it via the Stripe billing portal |
| FR-8 | Webhooks keep plan state in sync with Stripe |
| FR-9 | Each role has its own dashboard; the API enforces role access |
| FR-10 | Admins can block users; blocked users cannot sign in or act |

### 2.2 Non-functional

| ID | Category | Requirement |
|---|---|---|
| NFR-1 | Consistency | Lesson transitions are atomic; concurrent accept + reject yields exactly one winner |
| NFR-2 | Consistency | No overlapping bookings for a tutor or a student |
| NFR-3 | Idempotency | Re-delivered Stripe events never double-apply |
| NFR-4 | Performance | Browse and search stay index-backed at 10k+ offerings; no `skip` on deep pages |
| NFR-5 | Security | Role checks in the API (never only in the UI); Zod validation on every body; sign-in rate limited |
| NFR-6 | Observability | Every log line carries a `requestId` |
| NFR-7 | Reliability | Downgrade never deletes data |
| NFR-8 | Maintainability | One transition guard, one error handler, one validation layer |

---

## 3. Business Rules

| ID | Rule |
|---|---|
| BR-1 | Free tutor: max **3 active offerings**. Premium: unlimited |
| BR-2 | Free tutor: max **10 accepted lessons per calendar month** (time-window quota). Premium: unlimited |
| BR-3 | A student cannot book their own offering |
| BR-4 | A student cannot hold two overlapping lessons (pending/accepted) |
| BR-5 | A tutor cannot have two overlapping lessons (pending/accepted) |
| BR-6 | Only a student with a `completed` lesson can review it, once per lesson |
| BR-7 | `accepted` lessons can be cancelled by the student only if `startAt - now >= 24h` |
| BR-8 | Downgrade deactivates all active offerings except the **oldest 3**; nothing is deleted |
| BR-9 | Blocked users cannot authenticate or perform actions |
| BR-10 | `priceCents` on a lesson is a snapshot and never changes if the offering's rate changes later |

**Overlap predicate** (BR-4, BR-5): two intervals overlap iff `existing.startAt < new.endAt AND existing.endAt > new.startAt`. Adjacent intervals (one ends exactly when the other starts) are allowed.

---

## 4. Assumptions & Open Decisions

The spec leaves these open. These are the decisions this design makes; change them here first if you disagree.

| ID | Question | Decision |
|---|---|---|
| A-1 | Who marks a lesson `completed`? | The tutor, only when `now >= endAt` |
| A-2 | Can a student cancel a `pending` lesson? | Yes, any time. The 24h rule applies only to `accepted` |
| A-3 | Which timezone defines "calendar month"? | UTC. All timestamps are stored in UTC |
| A-4 | What does the monthly quota count? | Lessons with status `accepted` or `completed` whose `startAt` falls in the month. Cancelled lessons free the slot |
| A-5 | `lessons.priceCents` formula | `round(hourlyRateCents * durationMinutes / 60)` |
| A-6 | Are lesson payments handled in-app? | No. Stripe is used only for the Premium subscription |
| A-7 | `offerings.status` vs `isActive` | `status` is admin moderation (`pending` / `approved` / `rejected`). `isActive` is the tutor/plan toggle. Visible in browse only if `approved AND isActive`. "Active offering" for BR-1 means `isActive = true` |
| A-8 | What happens to existing `accepted` lessons on downgrade or block? | They stay valid. Downgrade only affects offerings and future acceptance |
| A-9 | Payment failure behavior | Keep Premium; Stripe retries, and `customer.subscription.deleted` triggers the downgrade |
| A-10 | Duration limits | Lesson length 30 min to 4 h; start must be in the future |

---

## 5. System Architecture

### 5.1 Container view

```mermaid
flowchart LR
  subgraph Client
    B["Browser: Next.js + ShadCN + Motion"]
  end

  subgraph Server["Express API (TypeScript)"]
    direction TB
    RID["requestId + pino-http"]
    RL["Rate limiter (sign-in)"]
    AUTH["Better Auth session"]
    RBAC["requireRole()"]
    ZOD["Zod validate()"]
    CT["Controllers"]
    SV["Services: lessonGuard, quota, billing, offerings"]
    EH["Central error handler"]
    RID --> RL --> AUTH --> RBAC --> ZOD --> CT --> SV
    CT -.-> EH
  end

  DB[("MongoDB")]
  ST["Stripe"]
  IMG["ImgBB"]

  B -->|"REST / JSON"| RID
  B -->|"image upload"| IMG
  B -->|"redirect: Checkout / Portal"| ST
  ST -->|"webhook (raw body, signed)"| RID
  SV --> DB
  SV -->|"create session / portal"| ST
```

### 5.2 Layering rules

| Layer | Responsibility | Must not |
|---|---|---|
| Routes | Map URL + method to middleware chain + controller | Contain logic |
| Middleware | requestId, auth, role, validation, rate limit | Touch the database (except loading the session user) |
| Controllers | Parse validated input, call a service, shape the response | Contain business rules |
| Services | Business rules, transitions, quota, billing | Know about `req` / `res` |
| Models | Schemas, indexes | Contain business rules |
| Error handler | Map `AppError` subclasses to HTTP responses | Leak stack traces in production |

### 5.3 Frontend structure (Next.js)

| Area | Routes | Access |
|---|---|---|
| Public | `/`, `/offerings`, `/offerings/[id]`, `/sign-in`, `/sign-up` | Anyone |
| Student dashboard | `/dashboard/student/*` (my lessons, bookings, reviews) | `student` |
| Tutor dashboard | `/dashboard/tutor/*` (offerings, incoming lessons, billing) | `tutor` |
| Admin dashboard | `/dashboard/admin/*` (users, offerings, stats) | `admin` |

Next.js middleware redirects wrong-role users for UX, but the **API is the source of truth** for access control.

---

## 6. Data Model

```mermaid
erDiagram
  USERS ||--o{ OFFERINGS : "tutor owns"
  USERS ||--o{ LESSONS : "student books"
  USERS ||--o{ LESSONS : "tutor teaches"
  OFFERINGS ||--o{ LESSONS : "booked as"
  LESSONS ||--o| REVIEWS : "reviewed once"
  OFFERINGS ||--o{ REVIEWS : "rating aggregate"
  USERS ||--o{ TRANSACTIONS : "tutor pays"

  USERS {
    ObjectId _id PK
    string name
    string email UK
    string image
    string role
    boolean isBlocked
    string plan
    string stripeCustomerId
    date currentPeriodEnd
  }
  OFFERINGS {
    ObjectId _id PK
    ObjectId tutorId FK
    string title
    string subject
    string level
    int hourlyRateCents
    string mode
    string location
    string[] images
    string status
    boolean isActive
    double ratingAvg
    int ratingCount
    date createdAt
  }
  LESSONS {
    ObjectId _id PK
    ObjectId offeringId FK
    ObjectId tutorId FK
    ObjectId studentId FK
    date startAt
    date endAt
    string note
    string status
    int priceCents
  }
  REVIEWS {
    ObjectId _id PK
    ObjectId lessonId UK
    ObjectId studentId FK
    ObjectId offeringId FK
    int rating
    string comment
  }
  TRANSACTIONS {
    ObjectId _id PK
    ObjectId tutorId FK
    string plan
    int amountCents
    string stripeSessionId UK
    string stripeSubscriptionId
    string status
  }
  STRIPE_EVENTS {
    string eventId UK
    string type
    date processedAt
  }
```

### 6.1 Field notes

| Collection | Field | Notes |
|---|---|---|
| users | `role` | `student` \| `tutor` \| `admin`; set at sign-up (admin seeded manually) |
| users | `plan` | `free` \| `premium` |
| users | `currentPeriodEnd` | Updated by `invoice.paid` |
| offerings | `hourlyRateCents` | Integer cents; never floats |
| offerings | `mode` | `online` \| `in-person`; `location` required when in-person |
| offerings | `ratingAvg`, `ratingCount` | Denormalized aggregate, updated atomically (section 8.3) |
| lessons | `status` | `pending` \| `accepted` \| `rejected` \| `cancelled` \| `completed` |
| lessons | `tutorId` | Denormalized from the offering so overlap queries need no join |
| lessons | `priceCents` | Snapshot (BR-10) |
| reviews | `lessonId` | Unique index enforces one review per lesson |
| transactions | `stripeSessionId` | Unique index; idempotency backstop |
| stripe_events | `eventId` | Unique index; primary idempotency guard |

### 6.2 Index plan

| Collection | Index | Serves |
|---|---|---|
| users | `{ email: 1 }` unique | Sign-in lookup |
| users | `{ stripeCustomerId: 1 }` sparse | Webhook lookup |
| offerings | `{ status: 1, isActive: 1, subject: 1, hourlyRateCents: 1, _id: 1 }` | Browse + filter + price + cursor |
| offerings | `{ status: 1, isActive: 1, ratingAvg: -1, _id: -1 }` | Sort by rating |
| offerings | `{ status: 1, isActive: 1, createdAt: -1, _id: -1 }` | Sort by newest |
| offerings | text index on `title`, `subject` | `q=` search |
| offerings | `{ tutorId: 1, isActive: 1, createdAt: 1 }` | Active count (BR-1), downgrade (BR-8) |
| lessons | `{ tutorId: 1, status: 1, startAt: 1, endAt: 1 }` | Tutor overlap check, monthly quota |
| lessons | `{ studentId: 1, status: 1, startAt: 1, endAt: 1 }` | Student overlap check, student dashboard |
| reviews | `{ lessonId: 1 }` unique | BR-6 |
| reviews | `{ offeringId: 1, _id: -1 }` | Offering review list |
| transactions | `{ stripeSessionId: 1 }` unique | Idempotency |
| stripe_events | `{ eventId: 1 }` unique | Idempotency |

---

## 7. Lesson State Machine & Guard

### 7.1 Diagram

```mermaid
stateDiagram-v2
  [*] --> pending
  pending --> accepted: tutor
  pending --> rejected: tutor
  pending --> cancelled: student
  accepted --> completed: tutor, after endAt
  accepted --> cancelled: student, 24h+ before start
  rejected --> [*]
  cancelled --> [*]
  completed --> [*]
```

`rejected`, `cancelled`, and `completed` are terminal.

### 7.2 Transition table (the single source of truth)

| From | To | Allowed actor | Extra guard |
|---|---|---|---|
| pending | accepted | tutor (owner) | Tutor quota not exceeded (BR-2); no overlap with other accepted lessons |
| pending | rejected | tutor (owner) | none |
| pending | cancelled | student (owner) | none |
| accepted | completed | tutor (owner) | `now >= endAt` |
| accepted | cancelled | student (owner) | `startAt - now >= 24h` (BR-7) |

Every other (from, to) pair is invalid.

### 7.3 Guard function

All lesson endpoints call this one function instead of scattering `if` statements:

```ts
type Status = 'pending' | 'accepted' | 'rejected' | 'cancelled' | 'completed';
type Actor = 'student' | 'tutor';

interface Rule {
  actor: Actor;
  guard?: (lesson: Lesson, now: Date) => string | null; // returns error message or null
}

const TRANSITIONS: Record<Status, Partial<Record<Status, Rule>>> = {
  pending: {
    accepted: { actor: 'tutor' },
    rejected: { actor: 'tutor' },
    cancelled: { actor: 'student' },
  },
  accepted: {
    completed: {
      actor: 'tutor',
      guard: (l, now) => (now >= l.endAt ? null : 'Lesson has not ended yet'),
    },
    cancelled: {
      actor: 'student',
      guard: (l, now) =>
        l.startAt.getTime() - now.getTime() >= 24 * 3600_000
          ? null
          : 'Cancellation closes 24h before start',
    },
  },
  rejected: {},
  cancelled: {},
  completed: {},
};

export function assertCanTransition(
  lesson: Lesson,
  to: Status,
  actor: Actor,
  actorId: string,
  now = new Date(),
): void {
  const rule = TRANSITIONS[lesson.status]?.[to];
  if (!rule) throw new ConflictError(`Cannot move ${lesson.status} -> ${to}`);

  const ownerId = actor === 'tutor' ? lesson.tutorId : lesson.studentId;
  if (rule.actor !== actor || String(ownerId) !== actorId) throw new ForbiddenError();

  const problem = rule.guard?.(lesson, now);
  if (problem) throw new ConflictError(problem);
}
```

### 7.4 Atomic apply (challenge 2)

The guard validates against a snapshot, but the write itself must be conditional on the status the guard saw:

```ts
const updated = await Lesson.findOneAndUpdate(
  { _id: lessonId, status: expectedFrom },   // compare-and-set
  { $set: { status: to } },
  { new: true },
);
if (!updated) throw new ConflictError('Lesson state changed, retry');  // 409
```

Never do read, then check, then `save()`. A null result means someone else won the race.

---

## 8. Core Flows

### 8.1 Book a lesson (`POST /lessons`)

1. Validate body with Zod (`offeringId`, `startAt`, `endAt`, `note`); enforce A-10.
2. Load the offering; it must be `approved` and `isActive`, and its tutor must not be blocked.
3. Reject if `offering.tutorId === student._id` (BR-3).
4. **Tutor overlap check** (BR-5): any `pending`/`accepted` lesson for `tutorId` with `startAt < new.endAt AND endAt > new.startAt`.
5. **Student overlap check** (BR-4): same query on `studentId`.
6. Compute `priceCents` (A-5) and insert with status `pending`.
7. Return 201. On overlap: 409.

### 8.2 Accept a lesson (`PATCH /lessons/:id/status`)

1. Load lesson; `assertCanTransition(lesson, 'accepted', 'tutor', tutorId)`.
2. If tutor is `free`: count `accepted` + `completed` lessons for the tutor with `startAt` in the lesson's UTC calendar month; if `>= 10`, 409 (BR-2).
3. Re-check overlap against the tutor's other `accepted` lessons (excluding this one).
4. Compare-and-set update (section 7.4).

### 8.3 Review a lesson (`POST /lessons/:id/review`)

1. Lesson must be `completed` and `studentId` must match the caller (BR-6).
2. In a **MongoDB transaction** (Atlas replica set):
   - insert the review (unique `lessonId` catches duplicates, mapped to 409)
   - update the offering aggregate with a single-document pipeline update:

```ts
await Offering.updateOne({ _id: offeringId }, [
  {
    $set: {
      ratingAvg: {
        $divide: [
          { $add: [{ $multiply: ['$ratingAvg', '$ratingCount'] }, rating] },
          { $add: ['$ratingCount', 1] },
        ],
      },
      ratingCount: { $add: ['$ratingCount', 1] },
    },
  },
]);
```

A single-document update is atomic, so concurrent reviews cannot lose increments.

### 8.4 Browse (`GET /offerings`)

Query params: `q`, `subject`, `minPrice`, `maxPrice`, `sort` (`newest` | `price_asc` | `price_desc` | `rating`), `cursor`, `limit`.

- Base filter: `status: 'approved'`, `isActive: true`.
- **Keyset pagination:** the cursor is base64 JSON of `{ sortValue, _id }` from the last item. The next page filters with `(sortField, _id) > (sortValue, lastId)` using an `$or`, with the sort direction matching the index.
- Response: `{ items, nextCursor }` where `nextCursor` is `null` on the last page.
- When `q` is present, apply the text filter and keep the chosen sort. Relevance ranking is intentionally not combined with keyset pagination.

---

## 9. API Specification

Base path: `/api`. All bodies are JSON validated by Zod. Errors use the shape in section 12.1.

### 9.1 Auth & profile

| Method | Path | Auth | Notes |
|---|---|---|---|
| ALL | `/auth/*` | Public | Handled by Better Auth; sign-in is rate limited |
| GET | `/users/me` | Any | Current user, plan, `currentPeriodEnd` |
| PATCH | `/users/me` | Any | Update name, image |

### 9.2 Offerings

| Method | Path | Role | Notes |
|---|---|---|---|
| GET | `/offerings?q=&subject=&minPrice=&maxPrice=&sort=&cursor=` | Public | Keyset pagination |
| GET | `/offerings/:id` | Public | Detail + rating aggregate |
| GET | `/offerings/mine` | tutor | Tutor's own offerings, all statuses |
| POST | `/offerings` | tutor | Enforces BR-1 for free tutors |
| PATCH | `/offerings/:id` | tutor (owner) | Activating re-checks BR-1 |
| DELETE | `/offerings/:id` | tutor (owner) | Blocked if it has `pending`/`accepted` lessons |

### 9.3 Lessons

| Method | Path | Role | Notes |
|---|---|---|---|
| POST | `/lessons` | student | Section 8.1 |
| GET | `/lessons/mine` | student, tutor | Role-scoped list (student: as student; tutor: as tutor) |
| PATCH | `/lessons/:id/status` | tutor (owner) | Body: `{ status: 'accepted' \| 'rejected' \| 'completed' }` |
| PATCH | `/lessons/:id/cancel` | student (owner) | Pending anytime; accepted if >= 24h before start |
| POST | `/lessons/:id/review` | student (owner) | Body: `{ rating: 1..5, comment }` |

### 9.4 Payments

| Method | Path | Role | Notes |
|---|---|---|---|
| POST | `/payments/checkout` | tutor | Creates a Stripe Checkout Session (subscription mode); returns URL |
| POST | `/payments/portal` | tutor | Creates a billing portal session; returns URL |
| POST | `/payments/webhook` | Stripe signature | Raw body; section 11 |

### 9.5 Admin

| Method | Path | Role | Notes |
|---|---|---|---|
| GET | `/admin/users` | admin | Paginated |
| PATCH | `/admin/users/:id/block` | admin | Body: `{ isBlocked: boolean }` |
| GET | `/admin/offerings` | admin | Moderation queue |
| PATCH | `/admin/offerings/:id/status` | admin | `approved` \| `rejected` |
| GET | `/admin/stats` | admin | Users, lessons by status, active Premium tutors |

### 9.6 Status code convention

| Code | Meaning | Class |
|---|---|---|
| 400 | Validation failed | `ValidationError` |
| 401 | Not authenticated | `UnauthorizedError` |
| 403 | Wrong role, not owner, blocked | `ForbiddenError` |
| 404 | Resource missing | `NotFoundError` |
| 409 | Overlap, invalid transition, state race, quota, duplicate | `ConflictError` |
| 429 | Rate limited | rate limiter |

---

## 10. RBAC Matrix

| Route group | Public | Student | Tutor | Admin |
|---|---|---|---|---|
| `GET /offerings`, `GET /offerings/:id` | ✅ | ✅ | ✅ | ✅ |
| `POST/PATCH/DELETE /offerings`, `GET /offerings/mine` | ❌ | ❌ | ✅ (own) | ❌ |
| `POST /lessons` | ❌ | ✅ | ❌ | ❌ |
| `GET /lessons/mine` | ❌ | ✅ | ✅ | ❌ |
| `PATCH /lessons/:id/status` | ❌ | ❌ | ✅ (own) | ❌ |
| `PATCH /lessons/:id/cancel` | ❌ | ✅ (own) | ❌ | ❌ |
| `POST /lessons/:id/review` | ❌ | ✅ (own) | ❌ | ❌ |
| `POST /payments/checkout`, `/payments/portal` | ❌ | ❌ | ✅ | ❌ |
| `POST /payments/webhook` | Stripe signature only | | | |
| `/admin/*` | ❌ | ❌ | ❌ | ✅ |

**Enforcement order** on every protected route: `requestId` then `session` then `isBlocked` check then `requireRole(...)` then `ownership check in service`.

**Bypass test script** (done-when requirement): for each row above, call the endpoint with a session cookie of the wrong role and assert 401/403. Keep it as `scripts/rbac-check.sh` using curl.

---

## 11. Stripe Billing Design

### 11.1 Flow

```mermaid
sequenceDiagram
  participant T as Tutor (browser)
  participant A as Express API
  participant S as Stripe
  participant DB as MongoDB

  T->>A: POST /payments/checkout
  A->>S: create Checkout Session (subscription)
  A-->>T: session URL
  T->>S: pay on Stripe-hosted page
  S->>A: webhook checkout.session.completed
  A->>DB: insert stripe_events (unique eventId)
  A->>DB: user.plan = premium, write transaction
  S->>A: webhook invoice.paid (each renewal)
  A->>DB: update currentPeriodEnd
  T->>A: POST /payments/portal
  A-->>T: portal URL (cancel / update card)
  S->>A: webhook customer.subscription.deleted
  A->>DB: user.plan = free, deactivate offerings beyond oldest 3
```

### 11.2 Event handling

| Event | Action |
|---|---|
| `checkout.session.completed` | Save `stripeCustomerId`; set `plan = premium`; insert a `transactions` row (unique `stripeSessionId`) with `status: 'paid'` |
| `invoice.paid` | Look up user by `stripeCustomerId`; update `currentPeriodEnd`; keep `plan = premium` |
| `invoice.payment_failed` | Log with context; do **not** downgrade (A-9). Stripe's retry schedule ends in `customer.subscription.deleted` |
| `customer.subscription.deleted` | Set `plan = free`; run the downgrade routine (11.3) |

### 11.3 Downgrade routine (BR-8)

1. Find the tutor's offerings with `isActive: true`, sorted by `createdAt` ascending.
2. Keep the first 3 active; `updateMany` `{ isActive: false }` on the rest.
3. Do not delete any offering, and do not touch existing lessons (A-8).
4. The same routine is safe to run twice (idempotent).

### 11.4 Webhook handler rules

| Rule | Why |
|---|---|
| Mount `express.raw({ type: 'application/json' })` on the webhook route **before** `express.json()` | Signature verification needs the exact raw bytes |
| Verify with `stripe.webhooks.constructEvent` using the signing secret | Rejects forged requests (400) |
| Insert `eventId` into `stripe_events` **before** acting; duplicate-key error returns 200 | Idempotency (challenge 3) |
| If processing throws after the insert, delete the `stripe_events` row and return 500 | Otherwise a failed event is marked processed and Stripe's retry is ignored |
| Unique `stripeSessionId` on `transactions` | Second line of defense |
| Respond 2xx quickly; keep handlers short | Stripe times out slow endpoints |

---

## 12. Cross-Cutting Concerns

### 12.1 Error handling

One hierarchy, one handler:

```ts
class AppError extends Error {
  constructor(public status: number, message: string, public code: string, public details?: unknown) {
    super(message);
  }
}
class ValidationError extends AppError { constructor(d?: unknown) { super(400, 'Validation failed', 'VALIDATION_ERROR', d); } }
class UnauthorizedError extends AppError { constructor() { super(401, 'Not authenticated', 'UNAUTHORIZED'); } }
class ForbiddenError extends AppError { constructor() { super(403, 'Forbidden', 'FORBIDDEN'); } }
class NotFoundError extends AppError { constructor(what = 'Resource') { super(404, `${what} not found`, 'NOT_FOUND'); } }
class ConflictError extends AppError { constructor(msg: string) { super(409, msg, 'CONFLICT'); } }
```

Standard response body:

```json
{ "error": { "code": "CONFLICT", "message": "Cannot move rejected -> accepted", "requestId": "..." } }
```

The handler maps `AppError` to its status, maps unknown errors to 500 (generic message, full detail only in logs), and always includes `requestId`.

### 12.2 Validation

A `validate(schema)` middleware parses `body`, `query`, and `params` with Zod and replaces them with the parsed values. Failures throw `ValidationError` with the Zod issues in `details`. **No controller reads unvalidated input.**

### 12.3 Logging & request IDs

- `pino-http` with `genReqId`: reuse an incoming `x-request-id` or generate a UUID.
- Echo the ID back as an `x-request-id` response header.
- Services receive `req.log` (a child logger) so every line, including service-level ones, carries `requestId`.
- Never log passwords, session tokens, or full Stripe payloads.

### 12.4 Rate limiting

`express-rate-limit` on the sign-in path (for example, 5 attempts per 15 minutes per IP + email). Exceeding returns 429 with a `Retry-After` header. Webhook and read endpoints are excluded from this limiter.

### 12.5 Security checklist

| Item | Approach |
|---|---|
| Access control | Server-side `requireRole` plus ownership checks |
| Blocked users | Checked on every authenticated request, not just at sign-in |
| Input | Zod everywhere; Mongo operators in input rejected (strict schemas, no `$` keys) |
| Secrets | Env vars only; separate test and live Stripe keys |
| CORS | Allow only the web app origin; credentials enabled |
| Cookies | `httpOnly`, `secure` in production, `sameSite` set |

---

## 13. Systems Challenges: Design & Proof Map

| # | Challenge | Design | Where | Proof artifact |
|---|---|---|---|---|
| 1 | Interval overlap | Query using the overlap predicate on `(tutorId, status, startAt, endAt)`; same for students | `lessons.service` | `tests/overlap.test.ts`: adjacent (allowed), contained, partial overlap, identical |
| 2 | Atomic transitions | Compare-and-set `findOneAndUpdate({ _id, status: expected })`; null means 409 | `lessonGuard` + `lessons.service` | `scripts/race-test.ts`: fire accept and reject in parallel 50 times; exactly one wins each round |
| 3 | Webhook idempotency | Unique `eventId` inserted before acting; unique `stripeSessionId` | `payments.webhook` | Use `stripe events resend` 3 times for the same event; show one transaction row and one plan change |
| 4 | Indexes + pagination | Compound browse indexes, text index, keyset cursor | `offerings.service` | Seed 10k offerings; `explain()` output showing IXSCAN; timing of skip vs cursor at page 400 |
| 5 | Plumbing | Zod on every body, `AppError` classes into one handler, `requestId` in pino, sign-in rate limit | `middleware/*` | Wrong-password spam returns 429; log sample showing `requestId` on every line |

### 13.1 Test matrices to include in the README

**Challenge 1: overlap**

| Case | Existing | New | Expected |
|---|---|---|---|
| Adjacent (new after) | 10:00-11:00 | 11:00-12:00 | Allowed |
| Adjacent (new before) | 10:00-11:00 | 09:00-10:00 | Allowed |
| Contained | 10:00-12:00 | 10:30-11:30 | 409 |
| Container | 10:30-11:30 | 10:00-12:00 | 409 |
| Partial (start inside) | 10:00-11:00 | 10:30-11:30 | 409 |
| Partial (end inside) | 10:00-11:00 | 09:30-10:30 | 409 |
| Identical | 10:00-11:00 | 10:00-11:00 | 409 |
| Cancelled/rejected existing | 10:00-11:00 (cancelled) | 10:00-11:00 | Allowed |

**Challenge 4: pagination comparison**

| Strategy | Page | Docs examined | Time |
|---|---|---|---|
| `skip/limit` | 400 | record from `explain('executionStats')` | record |
| Cursor (keyset) | 400 | record from `explain('executionStats')` | record |

---

## 14. Repository Layout

```
tutor-marketplace/
├── apps/
│   ├── web/                      # Next.js
│   │   ├── app/
│   │   │   ├── (public)/
│   │   │   └── dashboard/{student,tutor,admin}/
│   │   ├── components/
│   │   └── lib/                  # api client, auth client
│   └── api/                      # Express
│       └── src/
│           ├── app.ts
│           ├── server.ts
│           ├── config/           # env (validated with Zod), db, stripe
│           ├── middleware/       # requestId, auth, requireRole, validate, rateLimit, errorHandler
│           ├── errors/           # AppError hierarchy
│           ├── modules/
│           │   ├── offerings/    # routes, controller, service, schema, model
│           │   ├── lessons/      # + lessonGuard.ts (transition table)
│           │   ├── reviews/
│           │   ├── payments/     # checkout, portal, webhook, downgrade
│           │   ├── admin/
│           │   └── users/
│           └── lib/              # pagination (cursor encode/decode), time helpers
├── scripts/                      # seed-10k.ts, race-test.ts, rbac-check.sh
├── Architecture.md
└── README.md                     # includes proof for challenges 1-5
```

---

## 15. Deployment

| Piece | Suggested host | Notes |
|---|---|---|
| Web | Vercel | Env: API base URL |
| API | Render / Railway | Env: Mongo URI, Better Auth secret, Stripe keys, webhook secret, ImgBB key, web origin |
| Database | MongoDB Atlas | Replica set (needed for transactions in section 8.3) |
| Stripe | Test mode | Local: `stripe listen --forward-to localhost:PORT/api/payments/webhook`; deployed: register the production webhook URL and use its signing secret |

Deployment checklist:

- [ ] Env vars validated at startup (fail fast)
- [ ] All indexes created (`autoIndex` on for dev; explicit `createIndexes` script for prod)
- [ ] Webhook endpoint registered with the 4 required event types
- [ ] Admin user seeded
- [ ] CORS origin matches the deployed web URL

---

## 16. Definition of Done

- [ ] All three dashboards (student, tutor, admin) work end to end
- [ ] Role URLs cannot be bypassed (wrong-role curl tests pass: `scripts/rbac-check.sh`)
- [ ] Challenges 1 to 5 each have proof in the README
- [ ] Downgrade verified: 5 active offerings becomes 3 active, none deleted
- [ ] Monthly quota verified: the 11th acceptance for a free tutor returns 409; Premium is unlimited
- [ ] Deployed, with the live URL in the README

---

## 17. Known Risks

| Risk | Impact | Mitigation |
|---|---|---|
| Overlap check at booking is check-then-insert, so two simultaneous requests can both pass | Rare double booking | Accept-time re-check against `accepted` lessons (section 8.2) makes the tutor unable to confirm both; optionally serialize per tutor with a transaction |
| Monthly quota count is not atomic with the status update | Two concurrent accepts could exceed 10 | Optional hardening: a `tutor_monthly_usage { tutorId, month, count }` document incremented with a conditional `findOneAndUpdate({ count: { $lt: 10 } })`, decremented on cancel |
| Webhook handler crashes after marking the event processed | Lost update | Delete the `stripe_events` row on failure and return 500 (section 11.4) |
| Text search plus keyset pagination | No relevance-ranked deep paging | Documented limitation; sort by chosen field when `q` is set |
| Better Auth session role drift (role changed or user blocked mid-session) | Stale permissions | Load `role` and `isBlocked` from the database on each request rather than trusting the cookie payload |
