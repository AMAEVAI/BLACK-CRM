# BLACK CRM — Stage 1 Multi-Tenant SaaS MVP Design

**Date:** 2027-01-01  
**Status:** Approved for planning  
**Scope:** Stage 1 only (multi-tenant core, email/password auth, workspace isolation, business customization, industry templates, EN/RU localization). Stripe subscription billing (Stage 2), encrypted per-tenant integration credentials (Stage 3), and commercial visual redesign/landing page (Stage 4) are explicitly deferred.

## 1. Goals & Non-Goals

### Goals
- Transform single-tenant `BLACK CRM` into a multi-tenant SaaS where each customer signs up with email and password, gets an isolated business workspace, invites teammates, and adapts the CRM to their business.
- Preserve the existing lightweight Cloudflare Workers + D1 + vanilla JS stack with zero new runtime dependencies.
- Keep local macOS Demo mode isolated from live tenant data.
- Support switchable English (`en`) and Russian (`ru`) UI across all built-in screens, navigation, forms, and templates.
- Prepare `workspaces` columns (`plan`, `sub_status`) for Stage 2 Stripe Billing without requiring a destructive migration later.

### Non-Goals (Stage 1)
- No Stripe Checkout, Billing Portal, webhooks, or plan-limit enforcement.
- No outbound email delivery (invite links are copied and shared manually).
- No per-tenant encrypted `STRIPE_KEY`/`HUBSPOT_TOKEN`/`SLACK_WEBHOOK`/`CF_AI_TOKEN` vault (global env bindings remain disabled/read-only per existing server config until Stage 3).
- No password-reset email flow (deferred with outbound email).
- No visual redesign of the Nexus-inspired layout (deferred to Stage 4 before commercial resale).
- No legacy `OWNER_KEY` authentication (replaced completely by email/password + workspaces).

## 2. File Topology

Flat topology, zero unnecessary abstractions:

| File | Responsibility |
| --- | --- |
| `schema.sql` | Full multi-tenant D1/SQLite schema with `workspace_id` on every tenant table and tenant-scoped automation triggers. |
| `templates.mjs` | 4 industry templates (`agency`, `saas`, `ecommerce`, `blank`) defining localized stage lists, default currency, custom field schemas, and starter automation rules. |
| `worker.mjs` | Request routing, WebCrypto `PBKDF2-SHA256` password hashing, session/cookie auth, strict `workspace_id` scoping, CRUD + custom field validation, invite lifecycle, workspace switching/settings, cron scheduling. |
| `demo.mjs` | Virtual demo workspace (`workspace_id = 'demo'`) seeded in memory for local macOS Demo mode. |
| `local.mjs` | Unchanged local Node SQLite runner except passing schema/demo cleanly without `OWNER_KEY` requirement. |
| `public/i18n.js` | EN/RU dictionary and `t(key, vars)` helper plus currency formatter (`Intl.NumberFormat`). |
| `public/app.js` | Auth screens (Sign in / Sign up with workspace template wizard / Invite acceptance), header `EN | RU` switcher, workspace switcher, Business Setup UI (currency, stages editor, custom fields editor), dynamic custom field inputs and rendering. |
| `public/style.css` | Minimal additions for auth tabs, template picker cards, workspace switcher, stage/field editors, and language toggle. |
| `test.mjs` | Automated server tests covering multi-tenant isolation, triggers, auth, invites, customization validation, currency, and demo isolation. |

## 3. Database Schema (`schema.sql`)

Because the remote D1 database `black-crm` is newly created and empty, `schema.sql` defines the clean Stage 1 schema directly.

### Identity & Tenant Tables
```sql
CREATE TABLE IF NOT EXISTS users(
  id TEXT PRIMARY KEY,
  email TEXT UNIQUE NOT NULL,
  name TEXT NOT NULL,
  password_hash TEXT NOT NULL,
  locale TEXT NOT NULL DEFAULT 'en' CHECK(locale IN ('en','ru')),
  created INTEGER NOT NULL DEFAULT(unixepoch())
);

CREATE TABLE IF NOT EXISTS workspaces(
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  slug TEXT UNIQUE NOT NULL,
  currency TEXT NOT NULL DEFAULT 'USD' CHECK(currency IN ('USD','EUR','GBP','RUB','KZT','AED')),
  template TEXT NOT NULL DEFAULT 'blank',
  stages_json TEXT NOT NULL,
  fields_json TEXT NOT NULL,
  plan TEXT NOT NULL DEFAULT 'trial',
  sub_status TEXT NOT NULL DEFAULT 'trialing',
  created INTEGER NOT NULL DEFAULT(unixepoch())
);

CREATE TABLE IF NOT EXISTS memberships(
  id TEXT PRIMARY KEY,
  workspace_id TEXT NOT NULL,
  user_id TEXT NOT NULL,
  role TEXT NOT NULL CHECK(role IN ('Owner','Editor','Viewer')),
  created INTEGER NOT NULL DEFAULT(unixepoch()),
  UNIQUE(workspace_id, user_id)
);
CREATE INDEX IF NOT EXISTS memberships_by_user ON memberships(user_id);

CREATE TABLE IF NOT EXISTS invites(
  token_hash TEXT PRIMARY KEY,
  workspace_id TEXT NOT NULL,
  email TEXT NOT NULL,
  role TEXT NOT NULL CHECK(role IN ('Editor','Viewer')),
  expires INTEGER NOT NULL,
  created_by TEXT NOT NULL,
  created INTEGER NOT NULL DEFAULT(unixepoch())
);
CREATE INDEX IF NOT EXISTS invites_by_workspace ON invites(workspace_id);

CREATE TABLE IF NOT EXISTS sessions(
  token_hash TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  workspace_id TEXT NOT NULL,
  expires INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS sessions_by_user ON sessions(user_id);
```

### Tenant-Scoped Business Tables
Every business table includes `workspace_id TEXT NOT NULL` and indexes lead with `workspace_id`:
- `accounts(id PK, workspace_id, name, email, health, notes, meta DEFAULT '{}', source, updated, version)` + index `(workspace_id, updated)`
- `deals(id PK, workspace_id, account, name, cents, stage, close_day, meta DEFAULT '{}', version)` + index `(workspace_id, close_day)`
- `contacts(id PK, workspace_id, account, name, position, email, phone)` + index `(workspace_id, account)`
- `activity(id PK, workspace_id, account, kind, body, author, created)` + index `(workspace_id, account, created)`
- `payments(id PK, workspace_id, account, cents, currency, day, source, memo)` + index `(workspace_id, day)`
- `rules(id PK, workspace_id, name, event, threshold, action, review, active)` + index `(workspace_id)`
- `jobs(id PK, workspace_id, name, action, status, created, actor, started)` + index `(workspace_id, status, created)`
- `tasks(id PK, workspace_id, name, status, created)` + index `(workspace_id, status, created)`
- `followups(task PK, workspace_id, account, due, priority)` + index `(workspace_id, due)`
- `reports(id PK, workspace_id, name, content, created)` + index `(workspace_id, created)`
- `chats(id PK, workspace_id, member, question, answer, created)` + index `(workspace_id, member, created)`
- `config(workspace_id PK, weekly DEFAULT 0, sync DEFAULT 0)`
- `quota(bucket PK, n)` — bucket keys prefixed with `<window>:<scope>:<id>` (e.g. `login:<ipHash>`, `ask:<workspaceId>:<userId>`, `sync:<workspaceId>`).

### Tenant-Scoped Triggers
All three automation triggers strictly filter `rules` by `workspace_id = NEW.workspace_id` and copy `NEW.workspace_id` into `jobs`:
- `account_added`: `AFTER INSERT ON accounts` matching `active=1 AND event='Created' AND workspace_id=NEW.workspace_id AND NEW.health<threshold`
- `health_changed`: `AFTER UPDATE OF health ON accounts` matching `active=1 AND event='Decline' AND workspace_id=NEW.workspace_id AND NEW.health<threshold AND (OLD.health>=threshold OR OLD.health IS NULL)`
- `account_unrated`: `AFTER INSERT ON accounts WHEN NEW.health IS NULL` matching `active=1 AND event='Created' AND workspace_id=NEW.workspace_id AND threshold=101`

### Foreign Integrity & Isolation Rules
- Every query against a tenant table includes `AND workspace_id = ?`.
- All IDs remain random UUIDs (`crypto.randomUUID()`), never user-supplied keys that could collide across tenants.
- Any attempt to reference, update, or delete another workspace's record returns `404` or `409` without leaking whether the ID exists.
- `schedule(env)` iterates over `config` rows with `workspace_id`, processing weekly reports, syncs, and up to 8 queued jobs per workspace (total bounded per cron tick).

## 4. Authentication & Authorization

### Password Hashing
- WebCrypto `PBKDF2` with `SHA-256`, 100,000 iterations, random 16-byte salt per user, 32-byte derived key.
- Stored format: `pbkdf2$<saltHex>$<hashHex>`.
- Verified via constant-time byte XOR comparison (never `===` on raw secrets).

### Session Cookie
- Cookie name: `__Host-black` on HTTPS, `black` on HTTP localhost/127.0.0.1.
- Flags: `Path=/; HttpOnly; SameSite=Strict; Max-Age=43200` (`+ Secure` on HTTPS).
- Database stores `SHA-256(token)` in `sessions.token_hash`.
- On every authenticated request, join `sessions`, `users`, `memberships`, and `workspaces` matching `s.token_hash = ? AND s.expires > ? AND m.workspace_id = s.workspace_id AND m.user_id = s.user_id`. Revoking a membership immediately invalidates access to that workspace.

### Public & Auth Endpoints
All mutations require `POST`, `Origin === url.origin`, `Content-Type: application/json`, and body `<= 250000` bytes.
- `POST /api/signup` `{ name, email, password, workspaceName, template, currency, locale }` — rate-limited (`10/min` per IP). Validates email format/uniqueness, password length `8..128`, template in `['agency','saas','ecommerce','blank']`, currency in supported list. Atomically creates `user`, `workspace`, `Owner` membership, `config`, starter template rules, and `session`.
- `POST /api/login` `{ email, password }` — rate-limited (`20/min` per IP). Always returns generic `401 Invalid email or password` on failure. Selects the user's first membership workspace (if none exists, returns `403`).
- `POST /api/logout` — deletes current session and clears cookie.
- `GET /api/invite/info?token=...` — returns non-sensitive `{ workspaceName, role, email }` if invite exists and is unexpired; otherwise `404`.
- `POST /api/invite/accept` `{ token, name?, password? }` — rate-limited (`20/min` per IP). Works for:
  - Logged-in user: email must match `invite.email` (or case-insensitive match). Adds membership (if not already member), deletes invite, switches current session to invited workspace.
  - New guest user: requires `name` and `password`, creates user using `invite.email`, creates membership, deletes invite, creates session.
  - Existing logged-out user: returns `401` instructing them to sign in first with that email.

### Workspace & Team Endpoints (Authenticated)
- `GET /api/state` — returns `{ me, workspace, workspaces, demo, canDemo, accounts, deals, contacts, activity, payments, tasks, jobs, rules, reports, chats, team, invites, config, stats, features, canConnect, stripeTest }`. `team` and `invites` are returned only to `Owner`.
- `POST /api/workspace` `{ name, template, currency }` — creates a new isolated workspace, assigns caller as `Owner`, seeds `config` and template rules, and switches current session to the new workspace.
- `POST /api/workspace/switch` `{ workspaceId }` — verifies caller has membership in `workspaceId` and updates `sessions.workspace_id`.
- `POST /api/workspace/settings` `{ name, currency, stages, fields }` *(Owner only)* — validates and updates workspace configuration.
- `POST /api/profile` `{ name, locale }` — updates caller display name and language preference (`en`/`ru`).
- `POST /api/invite` `{ email, role }` *(Owner only)* — validates `Editor`/`Viewer`, generates 32-byte random token, stores `SHA-256(token)` with 7-day expiry, returns `{ token, url }` once.
- `POST /api/invite/revoke` `{ tokenHash }` *(Owner only)* — deletes pending invite in current workspace.
- `POST /api/revoke` `{ id }` *(Owner only)* — deletes target membership (`id` = `user_id`), cannot revoke self or another `Owner`, deletes that user's sessions pointing to this workspace and chats in this workspace.

### Existing CRM Endpoints (All Tenant-Scoped)
Existing routes (`/api/account`, `/api/import`, `/api/deal`, `/api/payment`, `/api/contact`, `/api/activity`, `/api/task`, `/api/status`, `/api/report`, `/api/ask`, `/api/delete`, `/api/rule`, `/api/toggle`, `/api/decision`, `/api/drain`, `/api/config`, `/api/sync`) keep their contracts with these additions:
- `account` and `deal` accept `meta` (object validated against workspace `fields_json`).
- `deal.stage` validated against workspace `stages_json` ids instead of a hardcoded list.
- `payment.currency` automatically stored as `workspace.currency`.
- `overview(db, workspaceId)` computes stats strictly inside `workspaceId`.
- `delete` supports `kind` in `['account','contact','deal','task','payment','rule']`, always constrained by `workspace_id`.
- Demo mode (`/api/demo/...`) remains gated by `typeof env.demoSpace === 'function'` (local Mac app only) using an isolated in-memory workspace `workspace_id = 'demo'`.

## 5. Business Customization Model

### Supported Currencies
`USD`, `EUR`, `GBP`, `RUB`, `KZT`, `AED`. Displayed via `Intl.NumberFormat(locale, { style: 'currency', currency })`. Changing workspace currency affects display and newly created payments; existing payment rows retain their recorded `currency` column (and mixed-currency totals show workspace currency label clearly).

### Pipeline Stages (`stages_json`)
Array of 3..12 stage objects:
```json
[
  { "id": "lead", "name": "Lead", "kind": "open", "color": "purple" },
  { "id": "qualified", "name": "Qualified", "kind": "open", "color": "blue" },
  { "id": "proposal", "name": "Proposal", "kind": "open", "color": "orange" },
  { "id": "won", "name": "Won", "kind": "won", "color": "green" },
  { "id": "lost", "name": "Lost", "kind": "lost", "color": "red" }
]
```
Validation rules on save:
- `id`: unique slug `/^[a-z0-9_-]{1,32}$/`.
- `name`: non-empty string, `<= 40` chars.
- `kind`: `'open' | 'won' | 'lost'`. Must have at least 1 `open`, 1 `won`, and 1 `lost` stage.
- `color`: `'purple' | 'blue' | 'orange' | 'green' | 'red'`.
- Deletion guard: cannot remove a stage if any deal in this workspace currently references `deal.stage === stage.id` (returns `409`).

### Custom Fields (`fields_json`)
Object with arrays for `account` and `deal` (max 15 fields each):
```json
{
  "account": [
    { "key": "industry", "label": "Industry", "type": "text", "required": false }
  ],
  "deal": [
    { "key": "source", "label": "Source", "type": "select", "options": ["Inbound", "Outbound", "Referral"], "required": false }
  ]
}
```
Validation rules for field definitions:
- `key`: unique per entity, `/^[a-z0-9_]{1,32}$/`.
- `label`: non-empty string, `<= 48` chars.
- `type`: `'text' | 'number' | 'date' | 'select' | 'boolean'`.
- `options`: required non-empty array of strings (`1..20` items, each `<= 48` chars) when `type === 'select'`.
- `required`: boolean.

Validation rules for record `meta` values on save:
- Unknown keys not present in `fields_json` are rejected or dropped (rejecting unknown keys keeps API strict; removing a field from `fields_json` ignores stale stored keys during display).
- `required` fields must be present and non-empty (for `boolean`, value must be `true`/`false`).
- `text`: string `<= 300` chars. `number`: finite number. `date`: valid `YYYY-MM-DD`. `select`: must be in `options`. `boolean`: strict boolean.

### Industry Templates (`templates.mjs`)
4 built-in templates with localized labels (`en` / `ru`):
1. **`agency`** (Agency & Services / Агентство и услуги): `USD`/`RUB`, stages `Lead → Discovery → Proposal → Contract → Won / Lost`, account fields (`industry`, `website`, `retainer_type`), deal fields (`service_line`), starter rule (*New account follow-up*).
2. **`saas`** (B2B SaaS): stages `Lead → Demo → Trial → Negotiation → Won / Lost`, account fields (`plan_interest`, `seats`, `website`), deal fields (`billing_cycle`), starter rule (*Low health risk alert*).
3. **`ecommerce`** (E-commerce & Retail / Продажи и ритейл): stages `New → Qualified → Quote → Paid / Lost`, account fields (`sales_channel`, `city`, `order_volume`), deal fields (`delivery_method`), starter rule (*New client onboarding*).
4. **`blank`** (Blank CRM / Пустая CRM): standard `Lead → Qualified → Proposal → Won / Lost`, no custom fields, no starter rules.

## 6. Localization (`public/i18n.js`)

- Switcher `EN | RU` placed in the auth screen header and main topbar.
- Language source priority: `users.locale` (after login) → `localStorage.getItem('lang')` → browser language (`ru` if starts with `ru`, else `en`).
- Changing language while signed in updates `localStorage` immediately, persists to `POST /api/profile`, and re-renders UI instantly.
- User-entered data (account names, custom stage names, custom field labels, notes, deals) is never translated or altered.
- API returns short, clear English messages; `public/i18n.js` maps known error strings to Russian when `locale === 'ru'` (with fallback to original message).

## 7. Security & Error Handling

- Strict `workspace_id` isolation enforced on every query and mutation.
- Rate limits: `signup` 10/min/IP, `login` 20/min/IP, `invite/accept` 20/min/IP, `ask` 30/hr/user+workspace, `sync` 15/hr/workspace.
- CSRF mitigation: `SameSite=Strict` cookies + `Origin === url.origin` + `Content-Type: application/json`.
- XSS mitigation: all dynamic text (including custom field labels, values, stage names, workspace names) passed through `esc()`.
- CSV export: preserves formula-injection neutralization (`'`).
- Optimistic concurrency: `version` checks retained on `accounts` and `deals`.
- Clean HTTP status codes: `400` validation, `401` unauthenticated/bad credentials, `403` wrong role/origin, `404` missing/cross-tenant resource, `409` version or stage-in-use conflict, `429` rate limited.

## 8. Testing & Rollout Plan

1. **Automated unit/integration tests (`test.mjs`):**
   - Signup & login for Workspace A and Workspace B; weak password / duplicate email rejection.
   - Strict isolation matrix: A cannot read, update, delete, or trigger jobs on B's `accounts`, `deals`, `contacts`, `activity`, `payments`, `tasks`, `rules`, `reports`, `chats`, `invites`.
   - Workspace switching and creating a second workspace by the same user.
   - Business customization: saving currency, custom stages (including blocking deletion of a stage with active deals), custom field definitions, and validating `meta` values (`required`, `select`, `number`, `date`, `boolean`).
   - Invite lifecycle: Owner creates invite → new guest accepts → gains `Editor` role → cannot call `Owner` routes → cannot reuse consumed token → Owner revokes membership → access immediately `401`/`403`.
   - Local Mac Demo mode isolation.
2. **Dry-run build:** `npm run build` (`wrangler deploy --dry-run`).
3. **Browser smoke test:** `npm run browser` updated or verified for signup, onboarding template selection, custom fields, stage editing, and EN/RU switching.
4. **Cloudflare D1 reset & deploy:** Apply updated `schema.sql` cleanly to empty remote `black-crm` D1 (replacing the old single-tenant tables since there are 0 customer rows), commit/push, and deploy Worker.
