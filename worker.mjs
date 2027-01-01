import {
  CURRENCIES,
  FIELD_TYPES,
  RULE_ACTIONS,
  RULE_EVENTS,
  STAGE_COLORS,
  STAGE_KINDS,
  TEMPLATE_IDS,
  getRecipes,
  getTemplate,
} from "./templates.mjs";

const now = () => Math.floor(Date.now() / 1000),
  uid = () => crypto.randomUUID(),
  randomToken = () => uid().replaceAll("-", "") + uid().replaceAll("-", "");

const hex = (bytes) =>
  Array.from(bytes, (n) => n.toString(16).padStart(2, "0")).join("");

const unhex = (s) =>
  new Uint8Array((s.match(/.{2}/g) || []).map((b) => parseInt(b, 16)));

const sha256 = async (s) =>
  hex(
    new Uint8Array(
      await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s)),
    ),
  );

function timingSafeEqual(a, b) {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a[i] ^ b[i];
  return diff === 0;
}

async function hashPassword(password) {
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const key = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(password),
    "PBKDF2",
    false,
    ["deriveBits"],
  );
  const bits = await crypto.subtle.deriveBits(
    { name: "PBKDF2", salt, iterations: 100000, hash: "SHA-256" },
    key,
    256,
  );
  return "pbkdf2$" + hex(salt) + "$" + hex(new Uint8Array(bits));
}

async function verifyPassword(password, stored) {
  if (typeof stored !== "string") return false;
  const [alg, saltHex, hashHex] = stored.split("$");
  if (alg !== "pbkdf2" || !saltHex || !hashHex) return false;
  const key = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(password),
    "PBKDF2",
    false,
    ["deriveBits"],
  );
  const bits = await crypto.subtle.deriveBits(
    {
      name: "PBKDF2",
      salt: unhex(saltHex),
      iterations: 100000,
      hash: "SHA-256",
    },
    key,
    256,
  );
  return timingSafeEqual(new Uint8Array(bits), unhex(hashHex));
}

const json = (data, status = 200, headers = {}) =>
  Response.json(data, {
    status,
    headers: { "Cache-Control": "private, no-store", ...headers },
  });

function check(ok, message = "Invalid input", status = 400) {
  if (!ok) throw Object.assign(Error(message), { status });
}

function str(v, max = 140, optional = false) {
  check(typeof v === "string" && (optional || v.trim()) && v.length <= max);
  return v.trim();
}

function emailStr(v) {
  const e = str(v, 160).toLowerCase();
  check(/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e), "Invalid email address");
  return e;
}

function normalizeRuPhone(v) {
  const raw = String(v ?? "").trim();
  if (!raw || raw.includes("@")) return null;
  const digits = raw.replace(/\D/g, "");
  if (digits.length === 11 && (digits[0] === "7" || digits[0] === "8"))
    return "+7" + digits.slice(1);
  if (digits.length === 10 && digits[0] === "9") return "+7" + digits;
  return null;
}

function authIdStr(v) {
  const phone = normalizeRuPhone(v);
  if (phone) return "phone:" + phone;
  return emailStr(v);
}

const safeTributeUrl = (u) => {
  const s = String(u || "").trim();
  return /^https:\/\/(t\.me|web\.tribute\.tg|app\.tribute\.tg)\//.test(s) ? s : "";
};

const authProviders = (env) => ({
  sms: Boolean(env.SMSRU_API_KEY),
  telegram: Boolean(env.TELEGRAM_GATEWAY_TOKEN),
  yandex: Boolean(env.YANDEX_CLIENT_ID && env.YANDEX_CLIENT_SECRET),
  vk: Boolean(env.VK_CLIENT_ID && env.VK_CLIENT_SECRET),
  google: Boolean(env.GOOGLE_CLIENT_ID && env.GOOGLE_CLIENT_SECRET),
  apple: Boolean(
    env.APPLE_CLIENT_ID &&
      env.APPLE_TEAM_ID &&
      env.APPLE_KEY_ID &&
      env.APPLE_PRIVATE_KEY,
  ),
  tribute: Boolean(env.TRIBUTE_API_KEY),
  tributeProUrl: safeTributeUrl(env.TRIBUTE_PRO_URL),
  tributeTeamUrl: safeTributeUrl(env.TRIBUTE_TEAM_URL),
});

function timingSafeHexEqual(a, b) {
  if (typeof a !== "string" || typeof b !== "string" || a.length !== b.length)
    return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

async function hmacSha256Hex(secret, message) {
  const key = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  const sig = await crypto.subtle.sign(
    "HMAC",
    key,
    new TextEncoder().encode(message),
  );
  return [...new Uint8Array(sig)]
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

function pemToArrayBuffer(pem) {
  const clean = String(pem)
    .replace(/\\n/g, "\n")
    .replace(/-----BEGIN [A-Z ]+-----|-----END [A-Z ]+|\s+/g, "");
  const bin = atob(clean);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return bytes.buffer;
}

async function appleClientSecret(env) {
  const header = b64url(
    new TextEncoder().encode(JSON.stringify({ alg: "ES256", kid: env.APPLE_KEY_ID })),
  );
  const iat = now();
  const payload = b64url(
    new TextEncoder().encode(
      JSON.stringify({
        iss: env.APPLE_TEAM_ID,
        iat,
        exp: iat + 300,
        aud: "https://appleid.apple.com",
        sub: env.APPLE_CLIENT_ID,
      }),
    ),
  );
  const data = `${header}.${payload}`;
  const key = await crypto.subtle.importKey(
    "pkcs8",
    pemToArrayBuffer(env.APPLE_PRIVATE_KEY),
    { name: "ECDSA", namedCurve: "P-256" },
    false,
    ["sign"],
  );
  const sig = await crypto.subtle.sign(
    { name: "ECDSA", hash: "SHA-256" },
    key,
    new TextEncoder().encode(data),
  );
  return `${data}.${b64url(new Uint8Array(sig))}`;
}

function decodeJwtPayload(jwt) {
  const parts = String(jwt || "").split(".");
  if (parts.length !== 3) return null;
  const b64 = parts[1].replaceAll("-", "+").replaceAll("_", "/");
  const padded = b64 + "=".repeat((4 - (b64.length % 4)) % 4);
  try {
    return JSON.parse(atob(padded));
  } catch {
    return null;
  }
}

async function oauthFinish(db, cookieHeader, clearCookies, extEmail, extName) {
  const user = await db.get("SELECT id FROM users WHERE email=?", extEmail);
  const token = randomToken();
  if (!user) {
    const userId = uid();
    const wsId = uid();
    const passwordHash = await hashPassword(randomToken() + randomToken());
    await db.batch([
      db.stmt(
        "INSERT INTO users(id,email,name,password_hash,locale) VALUES(?,?,?,?,?)",
        userId,
        extEmail,
        extName,
        passwordHash,
        "ru",
      ),
      ...createWorkspaceStmts(db, {
        wsId,
        userId,
        name: "Мой бизнес",
        templateId: "blank",
        currency: "RUB",
        locale: "ru",
      }),
      db.stmt(
        "INSERT INTO sessions(token_hash,user_id,workspace_id,expires) VALUES(?,?,?,?)",
        await sha256(token),
        userId,
        wsId,
        now() + 43200,
      ),
    ]);
  } else {
    const membership = await db.get(
      "SELECT workspace_id FROM memberships WHERE user_id=? ORDER BY created,rowid LIMIT 1",
      user.id,
    );
    if (!membership) return redirectRes("/?auth_error=no_workspace", clearCookies);
    await db.run(
      "INSERT INTO sessions(token_hash,user_id,workspace_id,expires) VALUES(?,?,?,?)",
      await sha256(token),
      user.id,
      membership.workspace_id,
      now() + 43200,
    );
  }
  return redirectRes("/", [
    ...clearCookies,
    cookieHeader(token, 43200)["Set-Cookie"],
  ]);
}

function randomOtp() {
  const buf = new Uint32Array(1);
  crypto.getRandomValues(buf);
  return String(buf[0] % 1000000).padStart(6, "0");
}

function b64url(bytes) {
  return btoa(String.fromCharCode(...bytes))
    .replaceAll("+", "-")
    .replaceAll("/", "_")
    .replaceAll("=", "");
}

async function pkceChallenge(verifier) {
  const digest = await crypto.subtle.digest(
    "SHA-256",
    new TextEncoder().encode(verifier),
  );
  return b64url(new Uint8Array(digest));
}

function getCookie(req, name) {
  return (
    req.headers
      .get("Cookie")
      ?.split(/;\s*/)
      .find((x) => x.startsWith(name + "="))
      ?.slice(name.length + 1) || ""
  );
}

function redirectRes(to, extraCookies = []) {
  const headers = new Headers({ Location: to });
  for (const c of extraCookies) headers.append("Set-Cookie", c);
  return new Response(null, { status: 302, headers });
}

function passwordStr(v) {
  check(
    typeof v === "string" && v.length >= 8 && v.length <= 128,
    "Password must be 8 to 128 characters",
  );
  return v;
}

function integer(v, max, min = 0) {
  check(Number.isSafeInteger(v) && v >= min && v <= max);
  return v;
}

function pick(v, opts, message = "Invalid input") {
  check(opts.includes(v), message);
  return v;
}

function validDate(v) {
  return (
    typeof v === "string" &&
    /^\d{4}-\d{2}-\d{2}$/.test(v) &&
    Number.isFinite(Date.parse(v)) &&
    new Date(v).toISOString().slice(0, 10) === v
  );
}

function slugify(name) {
  const base =
    name
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .slice(0, 32) || "workspace";
  return base + "-" + uid().slice(0, 6);
}

function sql(env) {
  const stmt = (q, ...args) => env.DB.prepare(q).bind(...args);
  return {
    stmt,
    get: (...a) => stmt(...a).first(),
    all: async (...a) => (await stmt(...a).all()).results,
    run: (...a) => stmt(...a).run(),
    batch: (a) => env.DB.batch(a),
  };
}

const globalIntegrationsAllowed = (e) =>
  !!(e.vault || e.ALLOW_GLOBAL_INTEGRATIONS === "1");

const features = (e) => ({
  Stripe: globalIntegrationsAllowed(e) && !!e.STRIPE_KEY,
  HubSpot: globalIntegrationsAllowed(e) && !!e.HUBSPOT_TOKEN,
  Slack: globalIntegrationsAllowed(e) && !!e.SLACK_WEBHOOK,
  AI: !!e.AI || !!(e.CF_ACCOUNT_ID && e.CF_AI_TOKEN),
});

const model = "@cf/meta/llama-3.3-70b-instruct-fp8-fast";

function validateStages(raw) {
  check(
    Array.isArray(raw) && raw.length >= 3 && raw.length <= 12,
    "Define 3 to 12 pipeline stages",
  );
  const seen = new Set();
  const out = raw.map((s) => {
    check(s && typeof s === "object" && !Array.isArray(s), "Invalid stage");
    const id = str(s.id, 32);
    check(/^[a-z0-9_-]{1,32}$/.test(id), "Invalid stage ID");
    check(!seen.has(id), "Duplicate stage ID");
    seen.add(id);
    return {
      id,
      name: str(s.name, 40),
      kind: pick(s.kind, STAGE_KINDS, "Invalid stage kind"),
      color: pick(s.color, STAGE_COLORS, "Invalid stage color"),
    };
  });
  for (const kind of STAGE_KINDS)
    check(
      out.some((s) => s.kind === kind),
      "Pipeline needs at least one open, won and lost stage",
    );
  return out;
}

function validateFields(raw) {
  check(raw && typeof raw === "object" && !Array.isArray(raw), "Invalid fields");
  const out = {};
  for (const entity of ["account", "deal"]) {
    const arr = raw[entity] ?? [];
    check(
      Array.isArray(arr) && arr.length <= 15,
      "Maximum 15 custom fields per entity",
    );
    const seen = new Set();
    out[entity] = arr.map((f) => {
      check(f && typeof f === "object" && !Array.isArray(f), "Invalid field");
      const key = str(f.key, 32);
      check(/^[a-z0-9_]{1,32}$/.test(key), "Invalid field key");
      check(!seen.has(key), "Duplicate field key");
      seen.add(key);
      const type = pick(f.type, FIELD_TYPES, "Invalid field type");
      const def = {
        key,
        label: str(f.label, 48),
        type,
        required: !!f.required,
        show_card: !!f.show_card,
        show_table: !!f.show_table,
      };
      if (type === "select" || type === "multiselect") {
        check(
          Array.isArray(f.options) &&
            f.options.length >= 1 &&
            f.options.length <= 20,
          "Select field needs 1 to 20 options",
        );
        def.options = [
          ...new Set(f.options.map((o) => str(String(o), 48))),
        ];
      }
      return def;
    });
  }
  return out;
}

const MODULE_IDS = [
  "briefing",
  "clients",
  "deals",
  "payments",
  "debtors",
  "installments",
  "reports",
  "automations",
  "agents",
  "ask",
];

function validateCfg(raw) {
  const src = raw && typeof raw === "object" && !Array.isArray(raw) ? raw : {};
  const rounding = pick(Number(src.rounding ?? 0), [0, 50, 100, 500], "Invalid rounding step");
  const quiet_enabled = !!src.quiet_enabled;
  const quiet_from = integer(Number(src.quiet_from ?? 21), 23, 0);
  const quiet_to = integer(Number(src.quiet_to ?? 9), 23, 0);
  const off_days = Array.isArray(src.off_days)
    ? [...new Set(src.off_days.map((n) => integer(Number(n), 6, 0)))]
    : [];
  const requisites = Array.isArray(src.requisites)
    ? src.requisites
        .slice(0, 20)
        .map((r) => str(String(r), 160))
        .filter(Boolean)
    : [];
  const withdrawn_cents = integer(Number(src.withdrawn_cents ?? 0), 99999999999, 0);
  let modules = null;
  if (Array.isArray(src.modules)) {
    const valid = [...new Set(src.modules.filter((m) => MODULE_IDS.includes(m)))];
    modules = valid.length ? valid : ["briefing"];
  }
  const builder_done = src.builder_done === undefined ? true : !!src.builder_done;
  const use_health = src.use_health === undefined ? true : !!src.use_health;
  const own_only = !!src.own_only;
  const intake_enabled = !!src.intake_enabled;
  const rawLabels =
    src.labels && typeof src.labels === "object" && !Array.isArray(src.labels)
      ? src.labels
      : {};
  const labels = {};
  for (const k of ["clients", "newClient", "deals", "newDeal"]) {
    if (typeof rawLabels[k] === "string" && rawLabels[k].trim()) {
      labels[k] = rawLabels[k].trim().slice(0, 32);
    }
  }
  return {
    rounding,
    quiet_enabled,
    quiet_from,
    quiet_to,
    off_days,
    requisites,
    withdrawn_cents,
    modules,
    builder_done,
    use_health,
    own_only,
    intake_enabled,
    labels,
  };
}

function validateItems(raw) {
  if (!Array.isArray(raw)) return [];
  check(raw.length <= 50, "Maximum 50 line items per deal");
  return raw.map((it) => {
    check(it && typeof it === "object", "Invalid line item");
    const name = str(String(it.name || ""), 140);
    const qty = Number(it.qty ?? 1);
    check(Number.isFinite(qty) && qty > 0 && qty <= 10000, "Invalid quantity");
    const price_cents = integer(Number(it.price_cents ?? 0), 99999999999, 0);
    return { name, qty, price_cents };
  });
}

function validatePlan(raw) {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null;
  const cost = integer(raw.cost_cents ?? 0, 99999999999, 0);
  const markup = integer(raw.markup_cents ?? 0, 99999999999, 0);
  const down = integer(raw.down_cents ?? 0, 99999999999, 0);
  const months = integer(raw.months ?? 1, 60, 1);
  const total = cost + markup;
  check(down <= total, "Down payment cannot exceed total");
  const first_due = str(raw.first_due || "", 10);
  check(validDate(first_due), "Invalid first payment date");
  check(Array.isArray(raw.schedule) && raw.schedule.length >= 1 && raw.schedule.length <= 60, "Invalid payment schedule");
  const schedule = raw.schedule.map((row, idx) => {
    check(row && typeof row === "object", "Invalid schedule row");
    const due = str(row.due || "", 10);
    check(validDate(due), "Invalid installment date");
    const cents = integer(row.cents, 99999999999, 0);
    const paid_cents = integer(row.paid_cents ?? 0, cents, 0);
    const paid_day = row.paid_day ? str(row.paid_day, 10) : null;
    check(!paid_day || validDate(paid_day), "Invalid paid date");
    const promise_day = row.promise_day ? str(row.promise_day, 10) : null;
    check(!promise_day || validDate(promise_day), "Invalid promise date");
    const promise_note = row.promise_note ? str(String(row.promise_note), 160, true) : "";
    return {
      n: idx + 1,
      due,
      cents,
      paid_cents,
      paid_day,
      promise_day,
      promise_note,
    };
  });
  return {
    cost_cents: cost,
    markup_cents: markup,
    down_cents: down,
    months,
    first_due,
    guarantor: str(raw.guarantor || "", 140, true),
    guarantor_phone: str(raw.guarantor_phone || "", 50, true),
    schedule,
  };
}

function validateMeta(raw, defs, allowPlan = false) {
  if (raw === undefined || raw === null) raw = {};
  check(
    typeof raw === "object" && !Array.isArray(raw),
    "Invalid custom fields data",
  );
  const byKey = new Map(defs.map((d) => [d.key, d]));
  for (const k of Object.keys(raw))
    check(
      byKey.has(k) || (allowPlan && (k === "_plan" || k === "_items")),
      "Unknown custom field: " + k,
    );
  const out = {};
  for (const def of defs) {
    const v = raw[def.key];
    const empty =
      v === undefined ||
      v === null ||
      (def.type === "multiselect" && Array.isArray(v) && v.length === 0) ||
      (def.type !== "boolean" && typeof v === "string" && v.trim() === "");
    if (empty) {
      check(!def.required, "Required field missing: " + def.label);
      continue;
    }
    if (def.type === "text") {
      check(typeof v === "string" && v.length <= 300, "Invalid value: " + def.label);
      out[def.key] = v.trim();
    } else if (def.type === "textarea") {
      check(typeof v === "string" && v.length <= 2000, "Invalid value: " + def.label);
      out[def.key] = v.trim();
    } else if (def.type === "phone") {
      check(typeof v === "string" && v.length <= 50, "Invalid phone: " + def.label);
      out[def.key] = v.trim();
    } else if (def.type === "number") {
      check(
        typeof v === "number" && Number.isFinite(v) && Math.abs(v) <= 1e12,
        "Invalid number: " + def.label,
      );
      out[def.key] = v;
    } else if (def.type === "date") {
      check(validDate(v), "Invalid date: " + def.label);
      out[def.key] = v;
    } else if (def.type === "select") {
      check(
        typeof v === "string" && def.options.includes(v),
        "Invalid option: " + def.label,
      );
      out[def.key] = v;
    } else if (def.type === "multiselect") {
      check(
        Array.isArray(v) &&
          v.length <= 20 &&
          v.every((item) => typeof item === "string" && def.options.includes(item)),
        "Invalid options: " + def.label,
      );
      out[def.key] = [...new Set(v)];
    } else if (def.type === "boolean") {
      check(typeof v === "boolean", "Invalid checkbox: " + def.label);
      out[def.key] = v;
    }
  }
  if (allowPlan && raw._plan) out._plan = validatePlan(raw._plan);
  if (allowPlan && raw._items) {
    const items = validateItems(raw._items);
    if (items.length) out._items = items;
  }
  return JSON.stringify(out);
}

function parseWorkspace(row) {
  if (!row) return null;
  const rawFields = JSON.parse(row.fields_json || "{}");
  const cfg = validateCfg(rawFields._cfg);
  return {
    id: row.id,
    name: row.name,
    slug: row.slug,
    currency: row.currency,
    template: row.template,
    stages: JSON.parse(row.stages_json),
    fields: { account: rawFields.account || [], deal: rawFields.deal || [] },
    cfg,
    intake_token: row.intake_token || "",
    plan: row.plan,
    sub_status: row.sub_status,
    created: row.created,
  };
}

async function validAssignee(db, wsId, val, demo = false) {
  if (!val) return null;
  const userId = str(val, 100);
  if (demo) return userId;
  const m = await db.get(
    "SELECT user_id FROM memberships WHERE workspace_id=? AND user_id=?",
    wsId,
    userId,
  );
  check(m, "Invalid assignee");
  return userId;
}

const canAccessAssigned = (assignee, me, owner, ws) =>
  owner || !ws.cfg.own_only || !assignee || assignee === me.id;

async function runStageRules(db, env, wsId, deal, prevStage, locale = "ru") {
  if (prevStage === deal.stage) return;
  const rules = await db.all(
    "SELECT * FROM rules WHERE workspace_id=? AND active=1 AND event='StageEnter'",
    wsId,
  );
  if (!rules.length) return;
  const wsRow = await db.get("SELECT stages_json FROM workspaces WHERE id=?", wsId);
  const stages = JSON.parse(wsRow?.stages_json || "[]");
  const stName = stages.find((s) => s.id === deal.stage)?.name || deal.stage;
  let fired = 0;
  for (const r of rules) {
    if (r.target && r.target !== deal.stage) continue;
    const status = r.review ? "Pending" : "Queued";
    const actor =
      r.action === "Task"
        ? `ref:${deal.account || ""}:${new Date().toISOString().slice(0, 10)}:Normal`
        : "";
    await db.run(
      "INSERT INTO jobs(id,workspace_id,name,action,status,actor) VALUES(?,?,?,?,?,?)",
      uid(),
      wsId,
      `${r.name} · ${deal.name} → ${stName}`,
      r.action === "MoveStage" ? "Task" : r.action,
      status,
      actor,
    );
    fired++;
  }
  if (fired) await drain(db, env, wsId);
}

async function runPaymentRules(db, env, wsId, payment, locale = "ru") {
  const rules = await db.all(
    "SELECT * FROM rules WHERE workspace_id=? AND active=1 AND event='PaymentReceived'",
    wsId,
  );
  if (!rules.length) return;
  const wsRow = await db.get("SELECT currency,stages_json FROM workspaces WHERE id=?", wsId);
  const stages = JSON.parse(wsRow?.stages_json || "[]");
  const fmt = (payment.cents / 100).toLocaleString(locale === "ru" ? "ru-RU" : "en-US", {
    maximumFractionDigits: 2,
  }) + " " + (wsRow?.currency || "RUB");
  for (const r of rules) {
    if (r.action === "MoveStage" && payment.deal && r.target) {
      const targetStage = stages.find((s) => s.id === r.target);
      if (targetStage) {
        const closedAt = targetStage.kind === "open" ? null : now();
        await db.run(
          "UPDATE deals SET stage=?,updated=unixepoch(),closed_at=?,version=version+1 WHERE id=? AND workspace_id=?",
          targetStage.id,
          closedAt,
          payment.deal,
          wsId,
        );
      }
      continue;
    }
    const status = r.review ? "Pending" : "Queued";
    await db.run(
      "INSERT INTO jobs(id,workspace_id,name,action,status,actor) VALUES(?,?,?,?,?,?)",
      uid(),
      wsId,
      `${r.name} · ${fmt}`,
      r.action === "MoveStage" ? "Task" : r.action,
      status,
      r.action === "Task" ? `ref:${payment.account || ""}:${payment.day}:Normal` : "",
    );
  }
  await drain(db, env, wsId);
}

function createWorkspaceStmts(db, { wsId, userId, name, templateId, currency, locale }) {
  const tpl = getTemplate(templateId, locale);
  const wsCurrency = currency || tpl.currency;
  const initFields =
    tpl.id === "blank"
      ? {
          ...tpl.fields,
          _cfg: {
            modules: ["briefing", "clients", "deals", "payments", "reports"],
            builder_done: false,
          },
        }
      : tpl.fields;
  const stmts = [
    db.stmt(
      "INSERT INTO workspaces(id,name,slug,currency,template,stages_json,fields_json) VALUES(?,?,?,?,?,?,?)",
      wsId,
      name,
      slugify(name),
      wsCurrency,
      tpl.id,
      JSON.stringify(tpl.stages),
      JSON.stringify(initFields),
    ),
    db.stmt(
      "INSERT INTO memberships(id,workspace_id,user_id,role) VALUES(?,?,?,'Owner')",
      uid(),
      wsId,
      userId,
    ),
    db.stmt("INSERT INTO config(workspace_id) VALUES(?)", wsId),
  ];
  for (const r of tpl.rules) {
    stmts.push(
      db.stmt(
        "INSERT INTO rules(id,workspace_id,name,event,threshold,action,review,active) VALUES(?,?,?,?,?,?,?,1)",
        uid(),
        wsId,
        r.name,
        r.event,
        r.threshold,
        r.action,
        r.review,
      ),
    );
  }
  return stmts;
}

async function limit(db, name, max, seconds) {
  const row = await db.get(
    "INSERT INTO quota VALUES(?,1) ON CONFLICT(bucket) DO UPDATE SET n=n+1 RETURNING n",
    Math.floor(now() / seconds) * seconds + ":" + name,
  );
  check(row.n <= max, "Too many requests. Try again later.", 429);
}

async function overview(db, wsId) {
  const [accounts, payments, open] = await Promise.all([
    db.get(
      "SELECT count(*) AS accounts,count(health) AS rated,round(avg(health)) AS score,count(CASE WHEN health<60 THEN 1 END) AS risk FROM accounts WHERE workspace_id=?",
      wsId,
    ),
    db.get(
      "SELECT coalesce(sum(cents),0) AS totalCents,coalesce(sum(CASE WHEN day>=date('now','-29 days') THEN cents END),0) AS last30Cents FROM payments WHERE workspace_id=?",
      wsId,
    ),
    db.get(
      "SELECT count(*) AS openTasks FROM tasks WHERE workspace_id=? AND status='Open'",
      wsId,
    ),
  ]);
  return { ...accounts, ...payments, ...open };
}

async function report(db, wsId, id, name) {
  const s = await overview(db, wsId);
  await db.run(
    "INSERT OR IGNORE INTO reports(id,workspace_id,name,content) VALUES(?,?,?,?)",
    id,
    wsId,
    name,
    JSON.stringify(s),
  );
}

async function remote(env, url, init) {
  const res = await (env.transport || fetch)(url, {
    ...init,
    redirect: "error",
    signal: AbortSignal.timeout(18000),
  });
  check(res.ok, "Provider returned HTTP " + res.status, 502);
  return res;
}

async function ai(env, db, wsId, q) {
  const probe = !db;
  check(features(env).AI, "Workers AI is not configured", 503);
  const input = {
    messages: probe
      ? [{ role: "user", content: "Reply OK" }]
      : [
          {
            role: "system",
            content:
              "You are BLACK CRM. Answer in the user language. Use only these verified aggregate workspace statistics. Money is in minor units (cents). Never claim access to specific customers, or perform actions. State limitations. " +
              JSON.stringify(await overview(db, wsId)),
          },
          { role: "user", content: q },
        ],
    max_tokens: probe ? 12 : 700,
  };
  const result = env.AI
    ? await env.AI.run(env.AI_MODEL || model, input)
    : (
        await (
          await remote(
            env,
            "https://api.cloudflare.com/client/v4/accounts/" +
              encodeURIComponent(env.CF_ACCOUNT_ID) +
              "/ai/run/" +
              (env.AI_MODEL || model),
            {
              method: "POST",
              headers: {
                Authorization: "Bearer " + env.CF_AI_TOKEN,
                "Content-Type": "application/json",
              },
              body: JSON.stringify(input),
            },
          )
        ).json()
      ).result;
  return str(result?.response, 20000);
}

const providerKeys = {
  Stripe: ["STRIPE_KEY"],
  HubSpot: ["HUBSPOT_TOKEN"],
  Slack: ["SLACK_WEBHOOK"],
  AI: ["CF_AI_TOKEN", "CF_ACCOUNT_ID"],
};

export function applyConnections(env, records) {
  for (const [provider, keys] of Object.entries(providerKeys)) {
    if (!Object.hasOwn(records, provider)) continue;
    for (const k of keys) env[k] = records[provider]?.[k] || "";
  }
}

async function connection(env, d) {
  check(env.vault, "Open BLACK CRM for Mac in Live mode", 403);
  const provider = pick(d.provider, Object.keys(providerKeys));
  const mode = pick(d.mode, ["save", "test", "remove"]);
  const [secret, account] = providerKeys[provider];
  if (mode === "remove") {
    await env.vault.save(provider, null);
    return;
  }
  const candidate = Object.create(env);
  const values = {};
  if (mode === "save") {
    values[secret] = str(d.secret, 2048);
    check(
      /^[!-~]+$/.test(values[secret]),
      "Check the key for spaces or invalid characters",
    );
    if (provider === "Stripe")
      check(
        /^rk_(test|live)_[a-zA-Z0-9_]+$/.test(values[secret]),
        "Use a restricted Stripe key (rk_live_ or rk_test_)",
      );
    if (account) {
      values[account] = str(d.account, 32);
      check(
        /^[a-f0-9]{32}$/i.test(values[account]),
        "Enter a 32-character Cloudflare Account ID",
      );
    }
    Object.assign(candidate, values);
  }
  check(features(candidate)[provider], "Connect this service first");
  try {
    if (provider === "Slack")
      await slack(candidate, "BLACK CRM · Connection test");
    else if (provider === "AI") await ai(candidate, null, null);
    else {
      const stripe = provider === "Stripe";
      const url = stripe
        ? "https://api.stripe.com/v1/charges?limit=1"
        : "https://api.hubapi.com/crm/v3/objects/companies?limit=1&properties=name";
      const res = await remote(candidate, url, {
        headers: { Authorization: "Bearer " + candidate[secret] },
      });
      const data = await res.json();
      check(Array.isArray(stripe ? data.data : data.results));
    }
  } catch (e) {
    check(
      false,
      (e.status ? e.message : "Connection failed") +
        ". Check credentials, permissions and network.",
      502,
    );
  }
  if (mode === "save") await env.vault.save(provider, values);
}

async function slack(env, text) {
  check(
    /^https:\/\/hooks\.slack\.com\/services\/[A-Za-z0-9_/-]+$/.test(
      env.SLACK_WEBHOOK,
    ),
    "Slack webhook is missing or invalid",
    503,
  );
  const res = await remote(env, env.SLACK_WEBHOOK, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      text: text
        .replaceAll("&", "&amp;")
        .replaceAll("<", "&lt;")
        .replaceAll(">", "&gt;"),
      mrkdwn: false,
      unfurl_links: false,
      unfurl_media: false,
    }),
  });
  check(
    (await res.text()).trim() === "ok",
    "Slack delivery was not confirmed",
    502,
  );
}

async function execute(db, env, wsId, id) {
  const job = await db.get(
    "UPDATE jobs SET status='Running',started=unixepoch() WHERE id=? AND workspace_id=? AND status='Queued' RETURNING *",
    id,
    wsId,
  );
  if (!job) return;
  try {
    if (job.action === "Slack") await slack(env, job.name);
    else if (job.action === "Reminder") {
      // Client reminder stays Pending until owner clicks WhatsApp / Mark sent
      await db.run(
        "UPDATE jobs SET status='Pending' WHERE id=? AND workspace_id=?",
        id,
        wsId,
      );
      return;
    } else if (job.action === "Task") {
      const ref = job.actor?.startsWith("ref:") ? job.actor.slice(4).split(":") : [];
      const accountId = ref[0] || null;
      const due = ref[1] || new Date().toISOString().slice(0, 10);
      const priority = ref[2] === "High" ? "High" : "Normal";
      await db.batch([
        db.stmt(
          "INSERT OR IGNORE INTO tasks(id,workspace_id,name) VALUES(?,?,?)",
          job.id,
          wsId,
          job.name.slice(0, 300),
        ),
        db.stmt(
          "INSERT OR IGNORE INTO followups(task,workspace_id,account,due,priority) VALUES(?,?,?,?,?)",
          job.id,
          wsId,
          accountId,
          validDate(due) ? due : null,
          priority,
        ),
      ]);
    } else await report(db, wsId, job.id, job.name);
    await db.run(
      "UPDATE jobs SET status='Done' WHERE id=? AND workspace_id=?",
      id,
      wsId,
    );
  } catch {
    await db.run(
      "UPDATE jobs SET status='Failed' WHERE id=? AND workspace_id=?",
      id,
      wsId,
    );
  }
}

async function runReminders(db, env, wsId, locale = "ru", force = true) {
  const ru = locale === "ru";
  const wsRow = await db.get("SELECT currency,fields_json FROM workspaces WHERE id=?", wsId);
  const cfg = validateCfg(JSON.parse(wsRow?.fields_json || "{}")._cfg);
  if (!force) {
    const dt = new Date();
    const hour = dt.getUTCHours();
    const dow = dt.getUTCDay(); // 0=Sun..6=Sat
    if (cfg.off_days.includes(dow)) return { created: 0, skipped: "off_day" };
    if (cfg.quiet_enabled) {
      const inQuiet =
        cfg.quiet_from > cfg.quiet_to
          ? hour >= cfg.quiet_from || hour < cfg.quiet_to
          : hour >= cfg.quiet_from && hour < cfg.quiet_to;
      if (inQuiet) return { created: 0, skipped: "quiet_hours" };
    }
  }
  const rules = await db.all(
    "SELECT * FROM rules WHERE workspace_id=? AND active=1 AND event IN ('PaymentSoon','PaymentOverdue','DealStale')",
    wsId,
  );
  if (!rules.length) return { created: 0 };
  const stages = JSON.parse((await db.get("SELECT stages_json FROM workspaces WHERE id=?", wsId))?.stages_json || "[]");
  const openIds = new Set(stages.filter((s) => s.kind === "open").map((s) => s.id));
  const currency = wsRow?.currency || "RUB";
  const deals = await db.all(
    "SELECT * FROM deals WHERE workspace_id=?",
    wsId,
  );
  const accounts = new Map(
    (await db.all("SELECT id,name,meta FROM accounts WHERE workspace_id=?", wsId)).map((a) => [a.id, a]),
  );
  const todayStr = new Date().toISOString().slice(0, 10);
  const todayMs = Date.parse(todayStr);
  const fmt = (cents) =>
    (cents / 100).toLocaleString(ru ? "ru-RU" : "en-US", {
      maximumFractionDigits: 2,
    }) +
    " " +
    currency;
  let created = 0;

  for (const deal of deals) {
    const acc = accounts.get(deal.account);
    const clientName = acc?.name || (ru ? "Клиент" : "Client");
    // Stalled deal rule check
    if (openIds.has(deal.stage) && deal.updated) {
      const idleDays = Math.floor((now() - deal.updated) / 86400);
      for (const rule of rules) {
        if (rule.event !== "DealStale") continue;
        if (rule.target && rule.target !== deal.stage) continue;
        if (idleDays < rule.threshold) continue;
        const jobId = `rem:${rule.id}:${deal.id}:stale:${todayStr}`;
        const label = `${rule.name} · ${deal.name} (${clientName}, ${idleDays} ${ru ? "дн." : "d"})`;
        const res = await db.run(
          "INSERT OR IGNORE INTO jobs(id,workspace_id,name,action,status,actor) VALUES(?,?,?,?,?,?)",
          jobId,
          wsId,
          label,
          rule.action === "MoveStage" ? "Task" : rule.action,
          rule.review ? "Pending" : "Queued",
          `ref:${deal.account || ""}:${todayStr}:High`,
        );
        if (res.meta.changes) created++;
      }
    }
    const plan = JSON.parse(deal.meta || "{}")._plan;
    if (!plan?.schedule) continue;
    for (let idx = 0; idx < plan.schedule.length; idx++) {
      const row = plan.schedule[idx];
      const rem = row.cents - (row.paid_cents || 0);
      if (rem <= 0) continue;
      const diff = Math.round((Date.parse(row.due) - todayMs) / 86400000);
      for (const rule of rules) {
        if (rule.event === "DealStale") continue;
        let match = false;
        let label = "";
        let jobId = "";
        let actor = "";
        if (rule.event === "PaymentSoon" && diff >= 0 && diff <= rule.threshold) {
          match = true;
          jobId = `rem:${rule.id}:${deal.id}:${idx}:${row.due}:soon`;
          label =
            rule.action === "Reminder"
              ? `${deal.name} #${row.n} · ${clientName} · ${fmt(rem)} · ${row.due}`
              : `${rule.name} · ${clientName} (${deal.name}, ${fmt(rem)}, ${row.due})`;
          actor =
            rule.action === "Reminder"
              ? `wa:${deal.id}:${idx}:soon`
              : `ref:${deal.account || ""}:${row.due}:Normal`;
        } else if (rule.event === "PaymentOverdue" && diff <= -rule.threshold) {
          match = true;
          const lateDays = -diff;
          jobId = `rem:${rule.id}:${deal.id}:${idx}:${row.due}:${todayStr}`;
          label =
            rule.action === "Reminder"
              ? `${deal.name} #${row.n} · ${clientName} · ${fmt(rem)} · ${row.due}`
              : `${rule.name} · ${clientName} (${deal.name}, ${fmt(rem)}, ${ru ? "проср. " + lateDays + " дн." : lateDays + "d late"})`;
          actor =
            rule.action === "Reminder"
              ? `wa:${deal.id}:${idx}:late`
              : `ref:${deal.account || ""}:${todayStr}:High`;
        }
        if (!match) continue;
        const initialStatus =
          rule.action === "Reminder" || rule.review ? "Pending" : "Queued";
        const res = await db.run(
          "INSERT OR IGNORE INTO jobs(id,workspace_id,name,action,status,actor) VALUES(?,?,?,?,?,?)",
          jobId,
          wsId,
          label,
          rule.action,
          initialStatus,
          actor,
        );
        if (res.meta.changes) created++;
      }
    }
  }
  await drain(db, env, wsId);
  return { created };
}

async function drain(db, env, wsId) {
  for (const j of await db.all(
    "SELECT id FROM jobs WHERE workspace_id=? AND status='Queued' ORDER BY created,rowid LIMIT 8",
    wsId,
  ))
    await execute(db, env, wsId, j.id);
}

async function sync(db, env, wsId, provider) {
  const stripe = provider === "Stripe";
  check(features(env)[provider], provider + " is not configured", 503);
  let cursor = "",
    count = 0,
    skipped = 0;
  for (let page = 0; page < 20; page++) {
    const url = stripe
      ? "https://api.stripe.com/v1/charges?limit=100" +
        (cursor ? "&starting_after=" + encodeURIComponent(cursor) : "")
      : "https://api.hubapi.com/crm/v3/objects/companies?properties=name,domain&limit=100" +
        (cursor ? "&after=" + encodeURIComponent(cursor) : "");
    const data = await (
      await remote(env, url, {
        headers: {
          Authorization:
            "Bearer " + (stripe ? env.STRIPE_KEY : env.HUBSPOT_TOKEN),
        },
      })
    ).json();
    const rows = stripe ? data.data : data.results;
    check(Array.isArray(rows), "Unexpected provider response", 502);
    const batch = [];
    for (const item of rows) {
      if (stripe) {
        if (
          item.currency !== "usd" ||
          item.status !== "succeeded" ||
          !item.captured
        ) {
          skipped++;
          continue;
        }
        const cents = integer(
          item.amount_captured - item.amount_refunded,
          99999999999,
        );
        batch.push(
          db.stmt(
            "INSERT INTO payments(id,workspace_id,account,cents,currency,day,source,memo) VALUES(?,?,NULL,?,'USD',?,'Stripe',?) ON CONFLICT(id) DO UPDATE SET cents=excluded.cents WHERE payments.workspace_id=excluded.workspace_id AND payments.cents<>excluded.cents",
            wsId + ":stripe:" + str(item.id),
            wsId,
            cents,
            new Date(item.created * 1000).toISOString().slice(0, 10),
            item.id,
          ),
        );
      } else {
        const name = (item.properties?.name || item.properties?.domain || "")
          .trim()
          .slice(0, 140);
        if (!name) {
          skipped++;
          continue;
        }
        batch.push(
          db.stmt(
            "INSERT INTO accounts(id,workspace_id,name,email,notes,meta,source) VALUES(?,?,?,'','','{}','HubSpot') ON CONFLICT(id) DO UPDATE SET name=excluded.name,updated=unixepoch(),version=accounts.version+1 WHERE accounts.workspace_id=excluded.workspace_id AND accounts.name<>excluded.name",
            wsId + ":hub:" + str(item.id),
            wsId,
            name,
          ),
        );
      }
    }
    if (batch.length) {
      await db.batch(batch);
      count += batch.length;
    }
    cursor = stripe
      ? data.has_more
        ? rows.at(-1)?.id
        : ""
      : data.paging?.next?.after;
    if (!cursor) break;
  }
  const note =
    provider +
    " · " +
    count +
    " processed, " +
    skipped +
    " skipped" +
    (cursor ? " · first 2,000 only" : "");
  await db.run(
    "INSERT INTO jobs(id,workspace_id,name,action,status) VALUES(?,?,?,'Sync','Done')",
    uid(),
    wsId,
    note,
  );
  return note;
}

export async function schedule(env) {
  const db = sql(env);
  await db.run(
    "UPDATE jobs SET status='Failed' WHERE status='Running' AND started<unixepoch()-600",
  );
  await db.run("DELETE FROM sessions WHERE expires<=?", now());
  await db.run("DELETE FROM invites WHERE expires<=?", now());
  await db.run(
    "DELETE FROM quota WHERE CAST(substr(bucket,1,instr(bucket,':')-1) AS INTEGER) < ?",
    now() - 172800,
  );
  const configs = await db.all("SELECT * FROM config");
  const week = await db.get("SELECT date('now','-6 days','weekday 1') AS day");
  for (const config of configs) {
    const wsId = config.workspace_id;
    if (config.weekly) {
      await report(
        db,
        wsId,
        wsId + ":week:" + week.day,
        "Week of " + week.day + " · opening snapshot",
      );
    }
    if (config.sync)
      for (const p of ["Stripe", "HubSpot"])
        if (features(env)[p]) {
          try {
            await sync(db, env, wsId, p);
          } catch {
            await db.run(
              "INSERT INTO jobs(id,workspace_id,name,action,status) VALUES(?,?,?,'Sync','Failed')",
              uid(),
              wsId,
              p + " · check credentials and limits",
            );
          }
        }
    await runReminders(db, env, wsId, "ru", false);
    await drain(db, env, wsId);
  }
}

async function api(req, env) {
  const url = new URL(req.url),
    demo = url.pathname.startsWith("/api/demo/"),
    path = url.pathname.slice(demo ? 10 : 5);
  let db = sql(env);
  const secure = url.protocol === "https:",
    cookie = secure ? "__Host-black" : "black";
  check(
    secure || ["localhost", "127.0.0.1"].includes(url.hostname),
    "HTTPS required",
    403,
  );
  let d = {};
  const cookieHeader = (token, age) => ({
    "Set-Cookie":
      cookie +
      "=" +
      token +
      "; Path=/; HttpOnly; SameSite=Strict; Max-Age=" +
      age +
      (secure ? "; Secure" : ""),
  });

  // Public inbound lead intake (form/webhook) — token in URL authorizes workspace creation
  if (!demo && path.startsWith("intake/") && req.method === "POST") {
    const token = path.slice(7).trim();
    check(/^[a-f0-9]{24,80}$/.test(token), "Invalid intake token", 404);
    const ipHash = await sha256(req.headers.get("CF-Connecting-IP") || "local");
    await limit(db, "intake:" + ipHash, 30, 60);
    const wsRow = await db.get(
      "SELECT * FROM workspaces WHERE intake_token=?",
      token,
    );
    const ws = parseWorkspace(wsRow);
    check(ws && ws.cfg.intake_enabled, "Lead form is disabled", 404);
    let body = {};
    const ct = req.headers.get("Content-Type") || "";
    const rawText = await req.text();
    check(rawText.length <= 50000, "Payload too large", 413);
    if (ct.includes("application/json")) {
      body = JSON.parse(rawText || "{}");
    } else if (ct.includes("application/x-www-form-urlencoded")) {
      const sp = new URLSearchParams(rawText);
      body = Object.fromEntries(sp.entries());
    } else {
      check(false, "Unsupported content type", 415);
    }
    const leadName = str(body.name || body.client || "", 140);
    const phone = str(body.phone || "", 50, true);
    const email = str(body.email || "", 160, true);
    const notes = str(body.notes || body.message || body.comment || "", 2000, true);
    const dealName = str(body.deal || body.item || body.product || ("Заявка · " + leadName), 140);
    const amountRaw = Number(body.amount || 0);
    const cents = Number.isFinite(amountRaw) && amountRaw >= 0 ? Math.min(Math.round(amountRaw * 100), 99999999999) : 0;
    const accMetaObj = {};
    if (phone && ws.fields.account.some((f) => f.key === "phone")) accMetaObj.phone = phone;
    if (body.meta && typeof body.meta === "object" && !Array.isArray(body.meta)) {
      for (const f of ws.fields.account) {
        if (body.meta[f.key] !== undefined && body.meta[f.key] !== "") accMetaObj[f.key] = body.meta[f.key];
      }
    }
    // Validate strictly only known non-required mismatches gracefully for public form
    const accId = uid();
    const dealId = uid();
    const firstOpen = ws.stages.find((s) => s.kind === "open") || ws.stages[0];
    const todayStr = new Date().toISOString().slice(0, 10);
    await db.batch([
      db.stmt(
        "INSERT INTO accounts(id,workspace_id,name,email,phone,health,notes,meta,source) VALUES(?,?,?,?,?,NULL,?,?,'Web Form')",
        accId,
        ws.id,
        leadName,
        email,
        phone,
        notes,
        JSON.stringify(accMetaObj),
      ),
      db.stmt(
        "INSERT INTO deals(id,workspace_id,account,name,cents,stage,close_day,meta,created,updated) VALUES(?,?,?,?,?,?,?,'{}',unixepoch(),unixepoch())",
        dealId,
        ws.id,
        accId,
        dealName,
        cents,
        firstOpen.id,
        todayStr,
      ),
    ]);
    await runStageRules(db, env, ws.id, { id: dealId, account: accId, name: dealName, stage: firstOpen.id }, "", "ru");
    await drain(db, env, ws.id);
    return json({ ok: true, id: dealId });
  }

  // Telegram Tribute server-to-server webhook (HMAC-SHA256 verified over raw body)
  if (!demo && path === "webhooks/tribute" && req.method === "POST") {
    check(env.TRIBUTE_API_KEY, "TRIBUTE_API_KEY is not configured", 501);
    const rawBody = await req.text();
    check(rawBody.length <= 250000, "Payload too large", 413);
    const receivedSig = (req.headers.get("trbt-signature") || "").toLowerCase();
    const expectedSig = await hmacSha256Hex(env.TRIBUTE_API_KEY, rawBody);
    check(
      receivedSig && timingSafeHexEqual(receivedSig, expectedSig),
      "Invalid Tribute signature",
      401,
    );
    let evt;
    try {
      evt = JSON.parse(rawBody);
    } catch {
      check(false, "Invalid JSON", 400);
    }
    const eventId = String(evt?.event_id || evt?.created_at || "");
    if (eventId) {
      const seen = await db.get(
        "SELECT id FROM webhook_events WHERE id=?",
        "tribute:" + eventId,
      );
      if (seen) return json({ ok: true, duplicate: true });
      await db.run(
        "INSERT INTO webhook_events(id,provider) VALUES(?,?)",
        "tribute:" + eventId,
        "tribute",
      );
    }
    const name = String(evt?.name || "");
    const payload = evt?.payload || {};
    const email = String(payload.email || "").trim().toLowerCase();
    const tgId = payload.telegram_user_id ? String(payload.telegram_user_id) : "";
    const lookupKeys = [
      ...(email ? [email] : []),
      ...(tgId ? [`tg:${tgId}@tg.local`] : []),
    ];
    let wsId = null;
    for (const k of lookupKeys) {
      const u = await db.get("SELECT id FROM users WHERE email=?", k);
      if (u) {
        const m = await db.get(
          "SELECT workspace_id FROM memberships WHERE user_id=? AND role='Owner' ORDER BY created,rowid LIMIT 1",
          u.id,
        );
        if (m) {
          wsId = m.workspace_id;
          break;
        }
      }
    }
    if (wsId) {
      const itemLabel = String(
        payload.subscription_name || payload.product_name || "",
      );
      const isTeam =
        /team|команд/i.test(itemLabel) ||
        (env.TRIBUTE_TEAM_ID &&
          String(payload.subscription_id) === String(env.TRIBUTE_TEAM_ID));
      if (
        ["new_subscription", "renewed_subscription", "new_digital_product"].includes(
          name,
        )
      ) {
        await db.run(
          "UPDATE workspaces SET plan=?,sub_status='active' WHERE id=?",
          isTeam ? "team" : "pro",
          wsId,
        );
      } else if (name === "cancelled_subscription") {
        await db.run(
          "UPDATE workspaces SET sub_status='canceled' WHERE id=?",
          wsId,
        );
      }
    }
    return json({ ok: true, event: name, matched: Boolean(wsId) });
  }

  // Sign in with Apple cross-origin form_post callback (protected by oauth_state cookie)
  if (!demo && path === "auth/oauth/apple/callback" && req.method === "POST") {
    const clearCookies = [
      `oauth_state=; Path=/api/auth/oauth/apple/callback; HttpOnly; SameSite=None; Max-Age=0${secure ? "; Secure" : ""}`,
    ];
    const formText = await req.text();
    const form = new URLSearchParams(formText);
    const code = form.get("code") || "";
    const state = form.get("state") || "";
    const expectedState = getCookie(req, "oauth_state");
    if (!code || !state || state !== expectedState) {
      return redirectRes("/?auth_error=oauth_state", clearCookies);
    }
    try {
      const clientSecret = await appleClientSecret(env);
      const tokRes = await fetch("https://appleid.apple.com/auth/token", {
        method: "POST",
        headers: { "Content-Type": "application/x-www-form-urlencoded" },
        body: new URLSearchParams({
          grant_type: "authorization_code",
          code,
          redirect_uri: `${url.origin}/api/auth/oauth/apple/callback`,
          client_id: env.APPLE_CLIENT_ID,
          client_secret: clientSecret,
        }),
      });
      const tok = await tokRes.json();
      if (!tokRes.ok || !tok.id_token) throw new Error("apple_token");
      const claims = decodeJwtPayload(tok.id_token);
      if (
        !claims?.sub ||
        claims.iss !== "https://appleid.apple.com" ||
        claims.aud !== env.APPLE_CLIENT_ID ||
        Number(claims.exp) <= now()
      ) {
        throw new Error("apple_claims");
      }
      let userName = "Пользователь Apple";
      try {
        const uRaw = form.get("user");
        if (uRaw) {
          const uObj = JSON.parse(uRaw);
          const fn = `${uObj?.name?.firstName || ""} ${uObj?.name?.lastName || ""}`.trim();
          if (fn) userName = fn.slice(0, 60);
        }
      } catch {}
      const extEmail = String(
        claims?.email || `apple:${claims?.sub}@apple.local`,
      ).toLowerCase();
      return await oauthFinish(db, cookieHeader, clearCookies, extEmail, userName);
    } catch {
      return redirectRes("/?auth_error=oauth_failed", clearCookies);
    }
  }

  if (req.method !== "GET") {
    check(
      req.method === "POST" &&
        req.headers.get("Origin") === url.origin &&
        req.headers.get("Content-Type") === "application/json",
      "Invalid origin or request type",
      403,
    );
    const body = await req.text();
    check(body.length <= 250000);
    try {
      d = JSON.parse(body);
    } catch {
      check(false);
    }
    check(d && typeof d === "object" && !Array.isArray(d));
  } else {
    check(
      [
        "state",
        "invite/info",
        "auth/providers",
        "auth/oauth/yandex",
        "auth/oauth/yandex/callback",
        "auth/oauth/vk",
        "auth/oauth/vk/callback",
        "auth/oauth/google",
        "auth/oauth/google/callback",
        "auth/oauth/apple",
      ].includes(path),
      "Method not allowed",
      405,
    );
  }

  const rawToken = getCookie(req, cookie);
  const sessionHash = rawToken ? await sha256(rawToken) : "";

  if (!demo && path === "auth/providers") {
    return json(authProviders(env));
  }

  if (
    !demo &&
    ["auth/oauth/yandex", "auth/oauth/vk", "auth/oauth/google", "auth/oauth/apple"].includes(
      path,
    )
  ) {
    const provider = path.split("/").pop();
    const providers = authProviders(env);
    if (!providers[provider]) {
      return redirectRes("/?auth_error=" + provider + "_unconfigured");
    }
    const stToken = randomToken();
    const sameSite = provider === "apple" ? "None" : "Lax";
    const stateCookie = `oauth_state=${stToken}; Path=/api/auth/oauth/${provider}/callback; HttpOnly; SameSite=${sameSite}; Max-Age=600${secure ? "; Secure" : ""}`;
    const callback = `${url.origin}/api/auth/oauth/${provider}/callback`;
    if (provider === "yandex") {
      const authUrl = new URL("https://oauth.yandex.ru/authorize");
      authUrl.searchParams.set("response_type", "code");
      authUrl.searchParams.set("client_id", env.YANDEX_CLIENT_ID);
      authUrl.searchParams.set("redirect_uri", callback);
      authUrl.searchParams.set("state", stToken);
      return redirectRes(authUrl.toString(), [stateCookie]);
    }
    if (provider === "google") {
      const authUrl = new URL("https://accounts.google.com/o/oauth2/v2/auth");
      authUrl.searchParams.set("response_type", "code");
      authUrl.searchParams.set("client_id", env.GOOGLE_CLIENT_ID);
      authUrl.searchParams.set("redirect_uri", callback);
      authUrl.searchParams.set("scope", "openid email profile");
      authUrl.searchParams.set("state", stToken);
      authUrl.searchParams.set("prompt", "select_account");
      return redirectRes(authUrl.toString(), [stateCookie]);
    }
    if (provider === "apple") {
      const authUrl = new URL("https://appleid.apple.com/auth/authorize");
      authUrl.searchParams.set("response_type", "code");
      authUrl.searchParams.set("response_mode", "form_post");
      authUrl.searchParams.set("client_id", env.APPLE_CLIENT_ID);
      authUrl.searchParams.set("redirect_uri", callback);
      authUrl.searchParams.set("scope", "name email");
      authUrl.searchParams.set("state", stToken);
      return redirectRes(authUrl.toString(), [stateCookie]);
    }
    const verifier = b64url(crypto.getRandomValues(new Uint8Array(32)));
    const challenge = await pkceChallenge(verifier);
    const pkceCookie = `oauth_pkce=${verifier}; Path=/api/auth/oauth/vk/callback; HttpOnly; SameSite=Lax; Max-Age=600${secure ? "; Secure" : ""}`;
    const authUrl = new URL("https://id.vk.com/authorize");
    authUrl.searchParams.set("response_type", "code");
    authUrl.searchParams.set("client_id", env.VK_CLIENT_ID);
    authUrl.searchParams.set("redirect_uri", callback);
    authUrl.searchParams.set("state", stToken);
    authUrl.searchParams.set("code_challenge", challenge);
    authUrl.searchParams.set("code_challenge_method", "S256");
    authUrl.searchParams.set("scope", "email");
    return redirectRes(authUrl.toString(), [stateCookie, pkceCookie]);
  }

  if (
    !demo &&
    [
      "auth/oauth/yandex/callback",
      "auth/oauth/vk/callback",
      "auth/oauth/google/callback",
    ].includes(path)
  ) {
    const provider = path.includes("/yandex/")
      ? "yandex"
      : path.includes("/google/")
        ? "google"
        : "vk";
    const clearCookies = [
      `oauth_state=; Path=/api/auth/oauth/${provider}/callback; HttpOnly; SameSite=Lax; Max-Age=0${secure ? "; Secure" : ""}`,
      ...(provider === "vk"
        ? [
            `oauth_pkce=; Path=/api/auth/oauth/vk/callback; HttpOnly; SameSite=Lax; Max-Age=0${secure ? "; Secure" : ""}`,
          ]
        : []),
    ];
    const code = url.searchParams.get("code") || "";
    const state = url.searchParams.get("state") || "";
    const expectedState = getCookie(req, "oauth_state");
    if (!code || !state || state !== expectedState) {
      return redirectRes("/?auth_error=oauth_state", clearCookies);
    }
    const callback = `${url.origin}/api/auth/oauth/${provider}/callback`;
    let extEmail = "";
    let extName = "";
    try {
      if (provider === "yandex") {
        const tokRes = await fetch("https://oauth.yandex.ru/token", {
          method: "POST",
          headers: { "Content-Type": "application/x-www-form-urlencoded" },
          body: new URLSearchParams({
            grant_type: "authorization_code",
            code,
            client_id: env.YANDEX_CLIENT_ID,
            client_secret: env.YANDEX_CLIENT_SECRET,
          }),
        });
        const tok = await tokRes.json();
        if (!tok.access_token) throw new Error("token");
        const profRes = await fetch("https://login.yandex.ru/info?format=json", {
          headers: { Authorization: "OAuth " + tok.access_token },
        });
        const prof = await profRes.json();
        extEmail = (prof.default_email || `yandex:${prof.id}@yandex.local`).toLowerCase();
        extName = String(prof.display_name || prof.real_name || prof.login || "Пользователь").slice(0, 60);
      } else if (provider === "google") {
        const tokRes = await fetch("https://oauth2.googleapis.com/token", {
          method: "POST",
          headers: { "Content-Type": "application/x-www-form-urlencoded" },
          body: new URLSearchParams({
            grant_type: "authorization_code",
            code,
            client_id: env.GOOGLE_CLIENT_ID,
            client_secret: env.GOOGLE_CLIENT_SECRET,
            redirect_uri: callback,
          }),
        });
        const tok = await tokRes.json();
        if (!tok.access_token) throw new Error("token");
        const profRes = await fetch("https://www.googleapis.com/oauth2/v3/userinfo", {
          headers: { Authorization: "Bearer " + tok.access_token },
        });
        const prof = await profRes.json();
        if (!prof.email || prof.email_verified === false) throw new Error("email");
        extEmail = String(prof.email).toLowerCase();
        extName = String(prof.name || prof.given_name || "Пользователь Google").slice(0, 60);
      } else {
        const deviceId = url.searchParams.get("device_id") || "";
        const verifier = getCookie(req, "oauth_pkce");
        const tokRes = await fetch("https://id.vk.com/oauth2/auth", {
          method: "POST",
          headers: { "Content-Type": "application/x-www-form-urlencoded" },
          body: new URLSearchParams({
            grant_type: "authorization_code",
            code,
            code_verifier: verifier,
            client_id: env.VK_CLIENT_ID,
            device_id: deviceId,
            redirect_uri: callback,
            state,
          }),
        });
        const tok = await tokRes.json();
        if (!tok.access_token) throw new Error("token");
        const profRes = await fetch("https://id.vk.com/oauth2/user_info", {
          method: "POST",
          headers: { "Content-Type": "application/x-www-form-urlencoded" },
          body: new URLSearchParams({
            client_id: env.VK_CLIENT_ID,
            access_token: tok.access_token,
          }),
        });
        const prof = await profRes.json();
        const u = prof.user || {};
        extEmail = (u.email || `vk:${u.user_id || tok.user_id}@vk.local`).toLowerCase();
        extName = `${u.first_name || ""} ${u.last_name || ""}`.trim().slice(0, 60) || "Пользователь VK";
      }
    } catch {
      return redirectRes("/?auth_error=oauth_failed", clearCookies);
    }
    return await oauthFinish(db, cookieHeader, clearCookies, extEmail, extName);
  }

  if (!demo && path === "invite/info") {
    const token = str(url.searchParams.get("token") || "", 128);
    const inv = await db.get(
      "SELECT i.email,i.role,w.name AS workspaceName FROM invites i JOIN workspaces w ON w.id=i.workspace_id WHERE i.token_hash=? AND i.expires>?",
      await sha256(token),
      now(),
    );
    check(inv, "Invite is invalid or expired", 404);
    const isPartner = inv.email === "*partner*";
    return json({
      workspaceName: inv.workspaceName,
      role: inv.role,
      email: isPartner ? "" : inv.email,
      isPartner,
    });
  }

  const ipHash = () =>
    sha256(req.headers.get("CF-Connecting-IP") || "local");

  if (!demo && path === "auth/otp/send") {
    const phone = normalizeRuPhone(d.phone);
    check(phone, "Укажите российский номер в формате +7 999 123-45-67");
    const channel = pick(d.channel || "sms", ["sms", "telegram"]);
    if (channel === "sms") {
      check(
        env.SMSRU_API_KEY,
        "SMS-шлюз не подключён. Добавьте секрет SMSRU_API_KEY в Cloudflare Worker.",
        501,
      );
    } else {
      check(
        env.TELEGRAM_GATEWAY_TOKEN,
        "Telegram Gateway не подключён. Добавьте секрет TELEGRAM_GATEWAY_TOKEN в Cloudflare Worker.",
        501,
      );
    }
    await limit(db, "otpip:" + (await ipHash()), 10, 600);
    await limit(db, "otp:" + phone, 3, 600);
    const code = randomOtp();
    const expires = now() + 300;
    const codeHash = await sha256(`${code}:${phone}:${expires}`);
    if (channel === "sms") {
      const to = phone.replace("+", "");
      const params = new URLSearchParams({
        api_id: env.SMSRU_API_KEY,
        to,
        msg: `Код входа в BLACK CRM: ${code}`,
        json: "1",
      });
      const clientIp = req.headers.get("CF-Connecting-IP");
      if (clientIp) params.set("ip", clientIp);
      if (env.SMSRU_FROM) params.set("from", env.SMSRU_FROM);
      if (env.SMSRU_TEST === "1") params.set("test", "1");
      const resp = await fetch("https://sms.ru/sms/send", {
        method: "POST",
        headers: { "Content-Type": "application/x-www-form-urlencoded" },
        body: params,
      });
      const out = await resp.json();
      const smsItem = out?.sms?.[to];
      const smsErr = (sc) =>
        ({
          201: "Недостаточно средств на балансе SMS.ru.",
          202: "Неверно указан номер телефона.",
          204: "Имя отправителя (SMSRU_FROM) не одобрено в SMS.ru.",
          206: "Превышен дневной лимит SMS на этот номер.",
          301: "Неверный API-ключ SMS.ru.",
          401: "Ошибка авторизации SMS.ru.",
        })[sc] || "Не удалось отправить SMS (код SMS.ru: " + (sc ?? "?") + ").";
      check(
        out?.status === "OK" && smsItem?.status === "OK",
        smsErr(smsItem?.status_code ?? out?.status_code),
        502,
      );
    } else {
      const resp = await fetch("https://gatewayapi.telegram.org/sendVerificationMessage", {
        method: "POST",
        headers: {
          Authorization: "Bearer " + env.TELEGRAM_GATEWAY_TOKEN,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          phone_number: phone,
          code,
          ttl: 300,
        }),
      });
      const out = await resp.json();
      check(out?.ok, "Не удалось отправить код в Telegram Gateway.", 502);
    }
    await db.run(
      "INSERT INTO auth_codes(phone,code_hash,expires,attempts,channel,created) VALUES(?,?,?,0,?,?) ON CONFLICT(phone) DO UPDATE SET code_hash=excluded.code_hash,expires=excluded.expires,attempts=0,channel=excluded.channel,created=excluded.created",
      phone,
      codeHash,
      expires,
      channel,
      now(),
    );
    return json({ ok: true, channel, expires });
  }

  if (!demo && path === "auth/otp/verify") {
    await limit(db, "otpver:" + (await ipHash()), 20, 600);
    const phone = normalizeRuPhone(d.phone);
    check(phone, "Неверный номер телефона");
    const code = String(d.code || "").replace(/\D/g, "");
    check(code.length === 6, "Введите 6-значный код");
    const row = await db.get(
      "SELECT phone,code_hash,expires,attempts FROM auth_codes WHERE phone=?",
      phone,
    );
    check(row && row.expires > now(), "Код истёк. Запросите новый.", 401);
    check(row.attempts < 5, "Слишком много попыток. Запросите новый код.", 429);
    const expected = await sha256(`${code}:${phone}:${row.expires}`);
    if (expected !== row.code_hash) {
      await db.run(
        "UPDATE auth_codes SET attempts=attempts+1 WHERE phone=?",
        phone,
      );
      check(false, "Неверный код", 401);
    }
    await db.run("DELETE FROM auth_codes WHERE phone=?", phone);
    const loginId = "phone:" + phone;
    let user = await db.get("SELECT id FROM users WHERE email=?", loginId);
    const token = randomToken();
    if (!user) {
      check(
        d.consent === true,
        "Нужно согласие на обработку персональных данных (152-ФЗ)",
      );
      const userId = uid(),
        wsId = uid(),
        name = String(d.name || "").trim().slice(0, 60) || "Клиент",
        wsName = String(d.workspaceName || "").trim().slice(0, 80) || "Мой бизнес",
        passwordHash = await hashPassword(randomToken() + randomToken());
      await db.batch([
        db.stmt(
          "INSERT INTO users(id,email,name,password_hash,locale) VALUES(?,?,?,?,?)",
          userId,
          loginId,
          name,
          passwordHash,
          "ru",
        ),
        ...createWorkspaceStmts(db, {
          wsId,
          userId,
          name: wsName,
          templateId: "blank",
          currency: "RUB",
          locale: "ru",
        }),
        db.stmt(
          "INSERT INTO sessions(token_hash,user_id,workspace_id,expires) VALUES(?,?,?,?)",
          await sha256(token),
          userId,
          wsId,
          now() + 43200,
        ),
      ]);
      return json({ ok: true, isNew: true }, 200, cookieHeader(token, 43200));
    }
    const membership = await db.get(
      "SELECT workspace_id FROM memberships WHERE user_id=? ORDER BY created,rowid LIMIT 1",
      user.id,
    );
    check(membership, "No active workspace access", 403);
    await db.run(
      "INSERT INTO sessions(token_hash,user_id,workspace_id,expires) VALUES(?,?,?,?)",
      await sha256(token),
      user.id,
      membership.workspace_id,
      now() + 43200,
    );
    return json({ ok: true, isNew: false }, 200, cookieHeader(token, 43200));
  }

  if (!demo && path === "signup") {
    await limit(db, "signup:" + (await ipHash()), 10, 60);
    const name = str(d.name, 60);
    const email = authIdStr(d.email || d.phone);
    const password = passwordStr(d.password);
    const wsName = str(d.workspaceName, 80);
    const templateId = pick(d.template || "blank", TEMPLATE_IDS);
    const locale = pick(d.locale || "en", ["en", "ru"]);
    check(
      d.consent === true,
      "Нужно согласие на обработку персональных данных (152-ФЗ)",
    );
    const currency = d.currency
      ? pick(d.currency, CURRENCIES, "Unsupported currency")
      : undefined;
    check(
      !(await db.get("SELECT id FROM users WHERE email=?", email)),
      email.startsWith("phone:")
        ? "Этот номер телефона уже зарегистрирован"
        : "Email is already registered",
      409,
    );
    const userId = uid(),
      wsId = uid(),
      token = randomToken(),
      passwordHash = await hashPassword(password);
    await db.batch([
      db.stmt(
        "INSERT INTO users(id,email,name,password_hash,locale) VALUES(?,?,?,?,?)",
        userId,
        email,
        name,
        passwordHash,
        locale,
      ),
      ...createWorkspaceStmts(db, {
        wsId,
        userId,
        name: wsName,
        templateId,
        currency,
        locale,
      }),
      db.stmt(
        "INSERT INTO sessions(token_hash,user_id,workspace_id,expires) VALUES(?,?,?,?)",
        await sha256(token),
        userId,
        wsId,
        now() + 43200,
      ),
    ]);
    return json({ ok: true }, 200, cookieHeader(token, 43200));
  }

  if (!demo && path === "login") {
    await limit(db, "login:" + (await ipHash()), 20, 60);
    const email = authIdStr(d.email || d.phone);
    const password = str(d.password, 128);
    const user = await db.get(
      "SELECT id,password_hash FROM users WHERE email=?",
      email,
    );
    check(
      user && (await verifyPassword(password, user.password_hash)),
      "Неверный телефон/email или пароль",
      401,
    );
    const membership = await db.get(
      "SELECT workspace_id FROM memberships WHERE user_id=? ORDER BY created,rowid LIMIT 1",
      user.id,
    );
    check(membership, "No active workspace access", 403);
    const token = randomToken();
    await db.run(
      "INSERT INTO sessions(token_hash,user_id,workspace_id,expires) VALUES(?,?,?,?)",
      await sha256(token),
      user.id,
      membership.workspace_id,
      now() + 43200,
    );
    return json({ ok: true }, 200, cookieHeader(token, 43200));
  }

  if (!demo && path === "logout") {
    if (sessionHash)
      await db.run("DELETE FROM sessions WHERE token_hash=?", sessionHash);
    return json({}, 200, cookieHeader("", 0));
  }

  const loadSession = async () =>
    sessionHash
      ? db.get(
          "SELECT u.id,u.email,u.name,u.locale,m.role,m.workspace_id FROM sessions s JOIN users u ON u.id=s.user_id JOIN memberships m ON m.user_id=s.user_id AND m.workspace_id=s.workspace_id WHERE s.token_hash=? AND s.expires>?",
          sessionHash,
          now(),
        )
      : null;

  if (!demo && path === "invite/accept") {
    await limit(db, "invite:" + (await ipHash()), 20, 60);
    const token = str(d.token, 128);
    const tokenHash = await sha256(token);
    const inv = await db.get(
      "SELECT * FROM invites WHERE token_hash=? AND expires>?",
      tokenHash,
      now(),
    );
    check(inv, "Invite is invalid or expired", 404);
    const isPartner = inv.email === "*partner*";
    const current = await loadSession();
    if (current) {
      check(
        isPartner || current.email.toLowerCase() === inv.email.toLowerCase(),
        "Sign in with the invited email address",
        403,
      );
      await db.batch([
        db.stmt(
          "INSERT OR IGNORE INTO memberships(id,workspace_id,user_id,role) VALUES(?,?,?,?)",
          uid(),
          inv.workspace_id,
          current.id,
          inv.role,
        ),
        db.stmt("DELETE FROM invites WHERE token_hash=?", tokenHash),
        db.stmt(
          "UPDATE sessions SET workspace_id=? WHERE token_hash=?",
          inv.workspace_id,
          sessionHash,
        ),
      ]);
      return json({ ok: true });
    }
    const targetEmail = isPartner ? emailStr(d.email) : inv.email.toLowerCase();
    const existing = await db.get(
      "SELECT id FROM users WHERE email=?",
      targetEmail,
    );
    check(!existing, "Account exists. Sign in first to accept this invite.", 401);
    const userId = uid();
    const sessionToken = randomToken();
    const passwordHash = await hashPassword(passwordStr(d.password));
    const locale = pick(d.locale || "ru", ["en", "ru"]);
    await db.batch([
      db.stmt(
        "INSERT INTO users(id,email,name,password_hash,locale) VALUES(?,?,?,?,?)",
        userId,
        targetEmail,
        str(d.name, 60),
        passwordHash,
        locale,
      ),
      db.stmt(
        "INSERT OR IGNORE INTO memberships(id,workspace_id,user_id,role) VALUES(?,?,?,?)",
        uid(),
        inv.workspace_id,
        userId,
        inv.role,
      ),
      db.stmt("DELETE FROM invites WHERE token_hash=?", tokenHash),
      db.stmt(
        "INSERT INTO sessions(token_hash,user_id,workspace_id,expires) VALUES(?,?,?,?)",
        await sha256(sessionToken),
        userId,
        inv.workspace_id,
        now() + 43200,
      ),
    ]);
    return json({ ok: true }, 200, cookieHeader(sessionToken, 43200));
  }

  let me = await loadSession();
  check(me, "Sign in to continue", 401);
  let wsId = me.workspace_id;
  let owner = me.role === "Owner";

  const canDemo = typeof env.demoSpace === "function";
  if (demo) {
    check(canDemo, "Demo unavailable", 403);
    check(
      ![
        "invite",
        "invite/revoke",
        "revoke",
        "profile",
        "config",
        "sync",
        "workspace",
        "workspace/switch",
        "workspace/settings",
      ].includes(path),
      "Disabled in demo mode",
      403,
    );
    const reset = path === "resetDemo";
    env = { DB: env.demoSpace(reset) };
    if (reset) return json({});
    db = sql(env);
    wsId = "demo";
    me = {
      id: "demo-owner",
      email: "mira@demo.local",
      role: "Owner",
      name: "Mira Chen",
      locale: me.locale || "en",
      workspace_id: "demo",
    };
    owner = true;
  }

  const wsRow = await db.get("SELECT * FROM workspaces WHERE id=?", wsId);
  const ws = parseWorkspace(wsRow);
  check(ws, "Workspace not found", 404);

  if (path === "state") {
    const [
      accounts,
      deals,
      payments,
      tasks,
      jobs,
      rules,
      reports,
      chats,
      team,
      invites,
      config,
      stats,
      contacts,
      activity,
      workspaces,
    ] = await Promise.all([
      db.all(
        "SELECT * FROM accounts WHERE workspace_id=? ORDER BY updated DESC,rowid DESC",
        wsId,
      ),
      db.all(
        "SELECT * FROM deals WHERE workspace_id=? ORDER BY close_day,rowid DESC",
        wsId,
      ),
      db.all(
        "SELECT * FROM payments WHERE workspace_id=? ORDER BY day DESC,rowid DESC",
        wsId,
      ),
      db.all(
        "SELECT t.*,f.account,f.due,coalesce(f.priority,'Normal') priority FROM tasks t LEFT JOIN followups f ON f.task=t.id AND f.workspace_id=t.workspace_id WHERE t.workspace_id=? ORDER BY t.status='Open' DESC,f.due IS NULL,f.due,t.created DESC,t.rowid DESC",
        wsId,
      ),
      db.all(
        "SELECT * FROM jobs WHERE workspace_id=? ORDER BY status='Pending' DESC,created DESC,rowid DESC LIMIT 300",
        wsId,
      ),
      db.all(
        "SELECT * FROM rules WHERE workspace_id=? ORDER BY rowid DESC",
        wsId,
      ),
      db.all(
        "SELECT * FROM reports WHERE workspace_id=? ORDER BY created DESC,rowid DESC LIMIT 200",
        wsId,
      ),
      db.all(
        "SELECT * FROM chats WHERE workspace_id=? AND member=? ORDER BY created DESC,rowid DESC LIMIT 80",
        wsId,
        me.id,
      ),
      owner
        ? db.all(
            "SELECT u.id,u.name,u.email,m.role FROM memberships m JOIN users u ON u.id=m.user_id WHERE m.workspace_id=? ORDER BY m.role='Owner' DESC,u.name",
            wsId,
          )
        : [],
      owner && !demo
        ? db.all(
            "SELECT token_hash,email,role,expires,created FROM invites WHERE workspace_id=? AND expires>? ORDER BY created DESC",
            wsId,
            now(),
          )
        : [],
      db.get("SELECT * FROM config WHERE workspace_id=?", wsId),
      overview(db, wsId),
      db.all(
        "SELECT * FROM contacts WHERE workspace_id=? ORDER BY name",
        wsId,
      ),
      db.all(
        "SELECT * FROM activity WHERE workspace_id=? ORDER BY created DESC,rowid DESC",
        wsId,
      ),
      demo
        ? [{ id: "demo", name: ws.name, role: "Owner" }]
        : db.all(
            "SELECT w.id,w.name,w.currency,w.template,m.role FROM memberships m JOIN workspaces w ON w.id=m.workspace_id WHERE m.user_id=? ORDER BY m.created,m.rowid",
            me.id,
          ),
    ]);
    const members = demo
      ? [{ id: "demo-owner", name: "Mira Chen", role: "Owner" }]
      : await db.all(
          "SELECT u.id,u.name,m.role FROM memberships m JOIN users u ON u.id=m.user_id WHERE m.workspace_id=? ORDER BY m.role='Owner' DESC,u.name",
          wsId,
        );
    const visAccounts = accounts.filter((a) =>
      canAccessAssigned(a.assignee, me, owner, ws),
    );
    const visAccIds = new Set(visAccounts.map((a) => a.id));
    const visDeals = deals.filter(
      (t) =>
        canAccessAssigned(t.assignee, me, owner, ws) &&
        (!t.account || visAccIds.has(t.account) || t.assignee === me.id),
    );
    const visDealIds = new Set(visDeals.map((t) => t.id));
    const visTasks = tasks.filter((tk) =>
      canAccessAssigned(tk.assignee, me, owner, ws),
    );
    const visContacts =
      !owner && ws.cfg.own_only
        ? contacts.filter((c) => visAccIds.has(c.account))
        : contacts;
    const visActivity =
      !owner && ws.cfg.own_only
        ? activity.filter((ev) => visAccIds.has(ev.account))
        : activity;
    const visPayments =
      !owner && ws.cfg.own_only
        ? payments.filter(
            (p) =>
              (!p.account && !p.deal) ||
              (p.account && visAccIds.has(p.account)) ||
              (p.deal && visDealIds.has(p.deal)),
          )
        : payments;
    return json({
      me: { id: me.id, name: me.name, email: me.email, role: me.role, locale: me.locale },
      workspace: ws,
      workspaces,
      members,
      demo,
      canDemo,
      contacts: visContacts,
      activity: visActivity,
      accounts: visAccounts.map((a) => ({ ...a, meta: JSON.parse(a.meta || "{}") })),
      deals: visDeals.map((t) => {
        const meta = JSON.parse(t.meta || "{}");
        // Hide wholesale cost & markup from non-owner staff
        if (!owner && meta._plan) {
          const { cost_cents, markup_cents, ...safePlan } = meta._plan;
          meta._plan = safePlan;
        }
        return { ...t, meta };
      }),
      payments: visPayments,
      tasks: visTasks,
      jobs,
      rules,
      reports,
      chats,
      team,
      invites,
      config: config || { workspace_id: wsId, weekly: 0, sync: 0 },
      recipes: getRecipes(me.locale || "en"),
      stats,
      features: features(env),
      canConnect: owner && !!env.vault,
      keychainLocked: owner && !!env.keychainLocked,
      stripeTest: globalIntegrationsAllowed(env) && !!env.STRIPE_KEY?.startsWith("rk_test_"),
    });
  }

  if (path === "profile") {
    const name = d.name !== undefined ? str(d.name, 60) : me.name;
    const locale = d.locale !== undefined ? pick(d.locale, ["en", "ru"]) : me.locale;
    await db.run(
      "UPDATE users SET name=?,locale=? WHERE id=?",
      name,
      locale,
      me.id,
    );
    return json({});
  }

  if (path === "workspace/switch") {
    const target = str(d.workspaceId, 80);
    const ok = await db.get(
      "SELECT id FROM memberships WHERE workspace_id=? AND user_id=?",
      target,
      me.id,
    );
    check(ok, "Workspace access denied", 403);
    await db.run(
      "UPDATE sessions SET workspace_id=? WHERE token_hash=?",
      target,
      sessionHash,
    );
    return json({});
  }

  if (path === "workspace") {
    const wsName = str(d.name, 80);
    const templateId = pick(d.template || "blank", TEMPLATE_IDS);
    const currency = d.currency
      ? pick(d.currency, CURRENCIES, "Unsupported currency")
      : undefined;
    const newWsId = uid();
    await db.batch([
      ...createWorkspaceStmts(db, {
        wsId: newWsId,
        userId: me.id,
        name: wsName,
        templateId,
        currency,
        locale: me.locale || "en",
      }),
      db.stmt(
        "UPDATE sessions SET workspace_id=? WHERE token_hash=?",
        newWsId,
        sessionHash,
      ),
    ]);
    return json({ id: newWsId });
  }

  check(me.role !== "Viewer", "Read-only access", 403);
  const id = d.id ? str(d.id, 160) : uid();

  if (path === "import") {
    check(
      Array.isArray(d.rows) && d.rows.length > 0 && d.rows.length <= 200,
      "Import 1 to 200 rows",
    );
    const dedupe = !!d.dedupe;
    const seenEmail = new Set();
    const seenPhone = new Set();
    const normPhone = (p) => String(p || "").replace(/\D/g, "");
    if (dedupe) {
      const existing = await db.all(
        "SELECT email,phone,meta FROM accounts WHERE workspace_id=?",
        wsId,
      );
      for (const a of existing) {
        if (a.email) seenEmail.add(a.email.toLowerCase());
        const ph = normPhone(a.phone || JSON.parse(a.meta || "{}").phone);
        if (ph.length >= 6) seenPhone.add(ph);
      }
    }
    const stmts = [];
    let skipped = 0;
    for (const row of d.rows) {
      let name, email = "", phone = "", health = null, notes = "", metaObj = {};
      if (Array.isArray(row)) {
        check(row.length === 4 && /^\d{0,3}$/.test(row[2]), "Invalid CSV row");
        name = str(row[0]);
        email = str(row[1], 160, true);
        health = row[2] === "" ? null : integer(+row[2], 100);
        notes = str(row[3], 2000, true);
      } else if (row && typeof row === "object") {
        name = str(String(row.name || ""), 140);
        email = str(String(row.email || ""), 160, true);
        phone = str(String(row.phone || ""), 50, true);
        health =
          row.health === "" || row.health === null || row.health === undefined
            ? null
            : integer(Number(row.health), 100);
        notes = str(String(row.notes || ""), 2000, true);
        if (row.meta && typeof row.meta === "object" && !Array.isArray(row.meta)) {
          metaObj = row.meta;
        }
        if (phone && !metaObj.phone && ws.fields.account.some((f) => f.key === "phone")) {
          metaObj = { ...metaObj, phone };
        }
      } else {
        check(false, "Invalid CSV row");
      }
      if (dedupe) {
        const em = email.toLowerCase();
        const ph = normPhone(phone || metaObj.phone);
        if ((em && seenEmail.has(em)) || (ph.length >= 6 && seenPhone.has(ph))) {
          skipped++;
          continue;
        }
        if (em) seenEmail.add(em);
        if (ph.length >= 6) seenPhone.add(ph);
      }
      const metaJson = validateMeta(metaObj, ws.fields.account);
      stmts.push(
        db.stmt(
          "INSERT INTO accounts(id,workspace_id,name,email,phone,health,notes,meta,source,assignee) VALUES(?,?,?,?,?,?,?,?,'CSV',?)",
          uid(),
          wsId,
          name,
          email,
          phone || (JSON.parse(metaJson).phone || ""),
          health,
          notes,
          metaJson,
          owner ? null : me.id,
        ),
      );
    }
    if (stmts.length) await db.batch(stmts);
    await drain(db, env, wsId);
    return json({ added: stmts.length, skipped });
  } else if (path === "account") {
    const health =
      d.health === null || d.health === undefined || d.health === ""
        ? null
        : integer(d.health, 100);
    const metaJson = validateMeta(d.meta, ws.fields.account);
    const metaObj = JSON.parse(metaJson);
    const phone = str(d.phone || metaObj.phone || "", 50, true);
    const assignee =
      d.assignee !== undefined
        ? await validAssignee(db, wsId, d.assignee, demo)
        : owner
          ? null
          : me.id;
    const fields = [
      str(d.name),
      str(d.email || "", 160, true),
      phone,
      health,
      str(d.notes || "", 2000, true),
      metaJson,
      assignee,
    ];
    if (d.id) {
      if (!owner && ws.cfg.own_only) {
        const cur = await db.get(
          "SELECT assignee FROM accounts WHERE id=? AND workspace_id=?",
          id,
          wsId,
        );
        check(!cur || canAccessAssigned(cur.assignee, me, owner, ws), "Assigned to another member", 403);
      }
      const result = await db.run(
        "UPDATE accounts SET name=?,email=?,phone=?,health=?,notes=?,meta=?,assignee=?,updated=unixepoch(),version=version+1 WHERE id=? AND workspace_id=? AND version=?",
        ...fields,
        id,
        wsId,
        integer(d.version, 1e9),
      );
      check(result.meta.changes, "Account changed or not found. Refresh first.", 409);
    } else
      await db.run(
        "INSERT INTO accounts(id,workspace_id,name,email,phone,health,notes,meta,assignee,source) VALUES(?,?,?,?,?,?,?,?,?,'Manual')",
        id,
        wsId,
        ...fields,
      );
    await drain(db, env, wsId);
  } else if (path === "deal") {
    const stageIds = ws.stages.map((s) => s.id);
    const meta = validateMeta(d.meta, ws.fields.deal, true);
    const nextStage = pick(d.stage, stageIds, "Invalid pipeline stage");
    const stageObj = ws.stages.find((s) => s.id === nextStage);
    const lostReason = stageObj?.kind === "lost" ? str(d.lost_reason || "", 240, true) : "";
    const assignee =
      d.assignee !== undefined
        ? await validAssignee(db, wsId, d.assignee, demo)
        : owner
          ? null
          : me.id;
    const values = [
      str(d.account),
      str(d.name),
      integer(d.cents, 99999999999),
      nextStage,
      str(d.close_day),
      meta,
      assignee,
      lostReason,
    ];
    check(
      await db.get(
        "SELECT id FROM accounts WHERE id=? AND workspace_id=?",
        values[0],
        wsId,
      ),
      "Select a valid account",
    );
    check(validDate(d.close_day), "Invalid close date");
    let prevStage = "";
    if (d.id) {
      const cur = await db.get(
        "SELECT stage,assignee,closed_at FROM deals WHERE id=? AND workspace_id=?",
        id,
        wsId,
      );
      if (cur && !owner && ws.cfg.own_only) {
        check(canAccessAssigned(cur.assignee, me, owner, ws), "Assigned to another member", 403);
      }
      prevStage = cur?.stage || "";
      const closedAt =
        stageObj?.kind === "open"
          ? null
          : cur?.closed_at || now();
      const result = await db.run(
        "UPDATE deals SET account=?,name=?,cents=?,stage=?,close_day=?,meta=?,assignee=?,lost_reason=?,closed_at=?,updated=unixepoch(),version=version+1 WHERE id=? AND workspace_id=? AND version=?",
        ...values,
        closedAt,
        id,
        wsId,
        integer(d.version, 1e9),
      );
      check(result.meta.changes, "Deal changed or not found. Refresh first.", 409);
    } else {
      const closedAt = stageObj?.kind === "open" ? null : now();
      await db.run(
        "INSERT INTO deals(id,workspace_id,account,name,cents,stage,close_day,meta,assignee,lost_reason,closed_at,created,updated) VALUES(?,?,?,?,?,?,?,?,?,?,?,unixepoch(),unixepoch())",
        id,
        wsId,
        ...values,
        closedAt,
      );
    }
    await runStageRules(
      db,
      env,
      wsId,
      { id, account: values[0], name: values[1], stage: nextStage },
      prevStage,
      me.locale || "ru",
    );
    await runReminders(db, env, wsId, me.locale || "en");
  } else if (path === "installment/pay") {
    const dealId = str(d.dealId, 80);
    const index = integer(d.index, 59, 0);
    const payDay = str(d.day, 10);
    check(validDate(payDay) && payDay <= new Date().toISOString().slice(0, 10), "Invalid payment date");
    const deal = await db.get(
      "SELECT * FROM deals WHERE id=? AND workspace_id=?",
      dealId,
      wsId,
    );
    check(deal, "Deal not found", 404);
    const meta = JSON.parse(deal.meta || "{}");
    const plan = meta._plan;
    check(plan && Array.isArray(plan.schedule) && plan.schedule[index], "Installment not found", 404);
    const row = plan.schedule[index];
    const remaining = row.cents - (row.paid_cents || 0);
    check(remaining > 0, "Installment already paid", 409);
    const cents = integer(d.cents, remaining, 1);
    row.paid_cents = (row.paid_cents || 0) + cents;
    row.paid_day = payDay;
    const allPaid = plan.schedule.every((r) => (r.paid_cents || 0) >= r.cents);
    const wonStage = ws.stages.find((s) => s.kind === "won")?.id;
    const nextStage = allPaid && wonStage ? wonStage : deal.stage;
    const memo = str(d.memo || `${deal.name} · #${row.n}/${plan.schedule.length}`, 160);
    const res = await db.batch([
      db.stmt(
        "UPDATE deals SET meta=?,stage=?,version=version+1 WHERE id=? AND workspace_id=? AND version=?",
        JSON.stringify(meta),
        nextStage,
        dealId,
        wsId,
        deal.version,
      ),
      db.stmt(
        "INSERT INTO payments(id,workspace_id,account,deal,cents,currency,day,source,memo) VALUES(?,?,?,?,?,?,?,'Installment',?)",
        uid(),
        wsId,
        deal.account,
        dealId,
        cents,
        ws.currency,
        payDay,
        memo,
      ),
    ]);
    check(res[0].meta.changes, "Deal changed. Refresh first.", 409);
  } else if (path === "installment/reschedule") {
    const dealId = str(d.dealId, 80);
    const index = integer(d.index, 59, 0);
    const newDue = str(d.due, 10);
    check(validDate(newDue), "Invalid due date");
    const deal = await db.get(
      "SELECT * FROM deals WHERE id=? AND workspace_id=?",
      dealId,
      wsId,
    );
    check(deal, "Deal not found", 404);
    const meta = JSON.parse(deal.meta || "{}");
    const plan = meta._plan;
    check(plan && Array.isArray(plan.schedule) && plan.schedule[index], "Installment not found", 404);
    plan.schedule[index].due = newDue;
    const res = await db.run(
      "UPDATE deals SET meta=?,version=version+1 WHERE id=? AND workspace_id=? AND version=?",
      JSON.stringify(meta),
      dealId,
      wsId,
      deal.version,
    );
    check(res.meta.changes, "Deal changed. Refresh first.", 409);
    await runReminders(db, env, wsId, me.locale || "en");
  } else if (path === "installment/promise") {
    const dealId = str(d.dealId, 160);
    const index = integer(d.index, 59, 0);
    const promiseDay = d.promise_day ? str(d.promise_day, 10) : null;
    check(!promiseDay || validDate(promiseDay), "Invalid promise date");
    const promiseNote = str(d.note || "", 160, true);
    const deal = await db.get(
      "SELECT * FROM deals WHERE id=? AND workspace_id=?",
      dealId,
      wsId,
    );
    check(deal, "Deal not found", 404);
    const meta = JSON.parse(deal.meta || "{}");
    const plan = meta._plan;
    check(plan && Array.isArray(plan.schedule) && plan.schedule[index], "Installment not found", 404);
    plan.schedule[index].promise_day = promiseDay;
    plan.schedule[index].promise_note = promiseNote;
    const res = await db.run(
      "UPDATE deals SET meta=?,version=version+1 WHERE id=? AND workspace_id=? AND version=?",
      JSON.stringify(meta),
      dealId,
      wsId,
      deal.version,
    );
    check(res.meta.changes, "Deal changed. Refresh first.", 409);
  } else if (path === "payment") {
    check(
      validDate(d.day) && d.day <= new Date().toISOString().slice(0, 10),
      "Invalid payment date",
    );
    check(
      await db.get(
        "SELECT id FROM accounts WHERE id=? AND workspace_id=?",
        str(d.account),
        wsId,
      ),
      "Select an account",
    );
    let dealId = null;
    if (d.deal) {
      const dealRow = await db.get(
        "SELECT id FROM deals WHERE id=? AND workspace_id=?",
        str(d.deal, 80),
        wsId,
      );
      check(dealRow, "Deal not found", 404);
      dealId = dealRow.id;
    }
    const cents = integer(d.cents, 99999999999, 1);
    await db.run(
      "INSERT INTO payments(id,workspace_id,account,deal,cents,currency,day,source,memo) VALUES(?,?,?,?,?,?,?,'Manual',?)",
      uid(),
      wsId,
      d.account,
      dealId,
      cents,
      ws.currency,
      d.day,
      str(d.memo || "", 160, true),
    );
    await runPaymentRules(
      db,
      env,
      wsId,
      { account: d.account, deal: dealId, cents, day: d.day },
      me.locale || "ru",
    );
  } else if (["contact", "activity", "task"].includes(path)) {
    const account = d.account ? str(d.account) : null;
    if (account || path !== "task")
      check(
        account &&
          (await db.get(
            "SELECT id FROM accounts WHERE id=? AND workspace_id=?",
            account,
            wsId,
          )),
        "Account not found",
        404,
      );
    if (path === "contact") {
      const fields = [
        account,
        str(d.name),
        str(d.position || "", 100, true),
        str(d.email || "", 160, true),
        str(d.phone || "", 50, true),
      ];
      check(fields[3] || fields[4], "Provide a phone number or email");
      if (d.id) {
        const res = await db.run(
          "UPDATE contacts SET account=?,name=?,position=?,email=?,phone=? WHERE id=? AND workspace_id=?",
          ...fields,
          id,
          wsId,
        );
        check(res.meta.changes, "Contact not found", 404);
      } else
        await db.run(
          "INSERT INTO contacts(id,workspace_id,account,name,position,email,phone) VALUES(?,?,?,?,?,?,?)",
          id,
          wsId,
          ...fields,
        );
    } else if (path === "activity") {
      await db.run(
        "INSERT INTO activity(id,workspace_id,account,kind,body,author) VALUES(?,?,?,?,?,?)",
        uid(),
        wsId,
        account,
        pick(d.kind, ["Email", "Call", "Meeting", "Note"]),
        str(d.body, 2000),
        me.name,
      );
    } else {
      const due = d.due || null;
      check(!due || validDate(due), "Invalid due date");
      const assignee =
        d.assignee !== undefined
          ? await validAssignee(db, wsId, d.assignee, demo)
          : owner
            ? null
            : me.id;
      if (d.id) {
        const cur = await db.get(
          "SELECT id,assignee FROM tasks WHERE id=? AND workspace_id=?",
          id,
          wsId,
        );
        check(cur, "Task not found", 404);
        if (!owner && ws.cfg.own_only) {
          check(canAccessAssigned(cur.assignee, me, owner, ws), "Assigned to another member", 403);
        }
      }
      await db.batch([
        d.id
          ? db.stmt(
              "UPDATE tasks SET name=?,assignee=? WHERE id=? AND workspace_id=?",
              str(d.name, 300),
              assignee,
              id,
              wsId,
            )
          : db.stmt(
              "INSERT INTO tasks(id,workspace_id,name,assignee) VALUES(?,?,?,?)",
              id,
              wsId,
              str(d.name, 300),
              assignee,
            ),
        db.stmt(
          "INSERT OR REPLACE INTO followups(task,workspace_id,account,due,priority) VALUES(?,?,?,?,?)",
          id,
          wsId,
          account,
          due,
          pick(d.priority || "Normal", ["Normal", "High"]),
        ),
      ]);
    }
  } else if (
    path === "delete" &&
    ["contact", "activity", "task", "chat"].includes(d.kind)
  ) {
    if (d.kind === "contact")
      await db.run(
        "DELETE FROM contacts WHERE id=? AND workspace_id=?",
        id,
        wsId,
      );
    else if (d.kind === "activity")
      await db.run(
        "DELETE FROM activity WHERE id=? AND workspace_id=?",
        id,
        wsId,
      );
    else if (d.kind === "task") {
      if (!owner && ws.cfg.own_only) {
        const cur = await db.get(
          "SELECT assignee FROM tasks WHERE id=? AND workspace_id=?",
          id,
          wsId,
        );
        check(!cur || canAccessAssigned(cur.assignee, me, owner, ws), "Assigned to another member", 403);
      }
      await db.batch([
        db.stmt(
          "DELETE FROM followups WHERE task=? AND workspace_id=?",
          id,
          wsId,
        ),
        db.stmt(
          "DELETE FROM tasks WHERE id=? AND workspace_id=?",
          id,
          wsId,
        ),
      ]);
    } else if (d.kind === "chat")
      await db.run(
        "DELETE FROM chats WHERE id=? AND workspace_id=? AND member=?",
        id,
        wsId,
        me.id,
      );
  } else if (path === "status") {
    const res = await db.run(
      "UPDATE tasks SET status=? WHERE id=? AND workspace_id=?",
      pick(d.status, ["Open", "Done"]),
      id,
      wsId,
    );
    check(res.meta.changes, "Task not found", 404);
  } else if (path === "report") await report(db, wsId, uid(), str(d.name));
  else if (path === "ask") {
    await limit(db, "ask:" + wsId + ":" + me.id, 30, 3600);
    const q = str(d.q, 1500),
      answer =
        !demo && features(env).AI
          ? await ai(env, db, wsId, q)
          : await sampleAnswer(db, wsId, ws, q, me.locale || "en");
    await db.run(
      "INSERT INTO chats(id,workspace_id,member,question,answer) VALUES(?,?,?,?,?)",
      uid(),
      wsId,
      me.id,
      q,
      answer,
    );
  } else {
    check(owner, "Owner access required", 403);
    switch (path) {
      case "workspace/template": {
        const tplId = pick(d.template, TEMPLATE_IDS);
        const tpl = getTemplate(tplId, me.locale || "en");
        const oldKindById = new Map(ws.stages.map((s) => [s.id, s.kind]));
        const newIds = new Set(tpl.stages.map((s) => s.id));
        const fallback = {
          open: tpl.stages.find((s) => s.kind === "open").id,
          won: tpl.stages.find((s) => s.kind === "won").id,
          lost: tpl.stages.find((s) => s.kind === "lost").id,
        };
        const dealRows = await db.all(
          "SELECT id,stage FROM deals WHERE workspace_id=?",
          wsId,
        );
        const stmts = [];
        for (const dr of dealRows) {
          if (!newIds.has(dr.stage)) {
            const mapped = fallback[oldKindById.get(dr.stage) || "open"] || fallback.open;
            stmts.push(
              db.stmt(
                "UPDATE deals SET stage=?,version=version+1 WHERE id=? AND workspace_id=?",
                mapped,
                dr.id,
                wsId,
              ),
            );
          }
        }
        const nextCfg =
          tpl.id === "blank"
            ? {
                ...ws.cfg,
                modules:
                  ws.cfg.modules || [
                    "briefing",
                    "clients",
                    "deals",
                    "payments",
                    "reports",
                  ],
                builder_done: false,
              }
            : { ...ws.cfg, modules: null, builder_done: true };
        stmts.push(
          db.stmt(
            "UPDATE workspaces SET template=?,stages_json=?,fields_json=? WHERE id=?",
            tpl.id,
            JSON.stringify(tpl.stages),
            JSON.stringify({ ...tpl.fields, _cfg: nextCfg }),
            wsId,
          ),
        );
        const existingRules = await db.all(
          "SELECT event,threshold,action FROM rules WHERE workspace_id=?",
          wsId,
        );
        for (const r of tpl.rules) {
          const dup = existingRules.some(
            (er) =>
              er.event === r.event &&
              er.threshold === r.threshold &&
              er.action === r.action,
          );
          if (!dup) {
            stmts.push(
              db.stmt(
                "INSERT INTO rules(id,workspace_id,name,event,threshold,action,review,active) VALUES(?,?,?,?,?,?,?,1)",
                uid(),
                wsId,
                r.name,
                r.event,
                r.threshold,
                r.action,
                r.review,
              ),
            );
          }
        }
        await db.batch(stmts);
        await runReminders(db, env, wsId, me.locale || "en");
        break;
      }
      case "workspace/cfg": {
        const nextCfg = validateCfg({ ...ws.cfg, ...d });
        await db.run(
          "UPDATE workspaces SET fields_json=? WHERE id=?",
          JSON.stringify({ ...ws.fields, _cfg: nextCfg }),
          wsId,
        );
        break;
      }
      case "workspace/intake": {
        const enabled = d.enabled !== undefined ? !!d.enabled : ws.cfg.intake_enabled;
        let token = ws.intake_token;
        if (!token || d.regenerate) {
          token = randomToken().slice(0, 32);
        }
        const nextCfg = validateCfg({ ...ws.cfg, intake_enabled: enabled });
        await db.run(
          "UPDATE workspaces SET intake_token=?,fields_json=? WHERE id=?",
          token,
          JSON.stringify({ ...ws.fields, _cfg: nextCfg }),
          wsId,
        );
        return json({
          enabled,
          token,
          formUrl: url.origin + "/lead/" + token,
          webhookUrl: url.origin + "/api/intake/" + token,
        });
      }
      case "workspace/settings": {
        const name = str(d.name, 80);
        const currency = pick(d.currency, CURRENCIES, "Unsupported currency");
        const stages = validateStages(d.stages);
        const fields = validateFields(d.fields);
        const nextCfg = d.cfg ? validateCfg({ ...ws.cfg, ...d.cfg }) : ws.cfg;
        const allowed = new Set(stages.map((s) => s.id));
        const usedStages = await db.all(
          "SELECT DISTINCT stage FROM deals WHERE workspace_id=?",
          wsId,
        );
        for (const row of usedStages)
          check(
            allowed.has(row.stage),
            "Move deals before deleting stage: " + row.stage,
            409,
          );
        const stmts = [
          db.stmt(
            "UPDATE workspaces SET name=?,currency=?,stages_json=?,fields_json=? WHERE id=?",
            name,
            currency,
            JSON.stringify(stages),
            JSON.stringify({ ...fields, _cfg: nextCfg }),
            wsId,
          ),
        ];
        if (Array.isArray(d.recipe_ids) && d.recipe_ids.length) {
          const allRecipes = getRecipes(me.locale || "en");
          const existingRules = await db.all(
            "SELECT event,threshold,action FROM rules WHERE workspace_id=?",
            wsId,
          );
          for (const rid of d.recipe_ids) {
            const rc = allRecipes.find((r) => r.id === rid);
            if (!rc) continue;
            const dup = existingRules.some(
              (er) =>
                er.event === rc.event &&
                er.threshold === rc.threshold &&
                er.action === rc.action,
            );
            if (!dup) {
              stmts.push(
                db.stmt(
                  "INSERT INTO rules(id,workspace_id,name,event,threshold,action,review,active) VALUES(?,?,?,?,?,?,?,1)",
                  uid(),
                  wsId,
                  rc.title,
                  rc.event,
                  rc.threshold,
                  rc.action,
                  rc.review,
                ),
              );
              existingRules.push({
                event: rc.event,
                threshold: rc.threshold,
                action: rc.action,
              });
            }
          }
        }
        await db.batch(stmts);
        if (Array.isArray(d.recipe_ids) && d.recipe_ids.length) {
          await runReminders(db, env, wsId, me.locale || "en");
        }
        break;
      }
      case "connection":
        await limit(db, "connection:" + wsId, 30, 60);
        await connection(env, d);
        break;
      case "invite/partner": {
        const role = pick(d.role || "Viewer", ["Viewer", "Editor"]);
        const token = randomToken();
        await db.run(
          "INSERT INTO invites(token_hash,workspace_id,email,role,expires,created_by) VALUES(?,?,?,?,?,?)",
          await sha256(token),
          wsId,
          "*partner*",
          role,
          now() + 7 * 86400,
          me.id,
        );
        return json({ token, role, url: url.origin + "/invite/" + token });
      }
      case "invite": {
        const email = emailStr(d.email);
        const role = pick(d.role, ["Editor", "Viewer"]);
        const already = await db.get(
          "SELECT m.id FROM memberships m JOIN users u ON u.id=m.user_id WHERE m.workspace_id=? AND u.email=?",
          wsId,
          email,
        );
        check(!already, "User is already a member", 409);
        const token = randomToken();
        await db.run(
          "INSERT INTO invites(token_hash,workspace_id,email,role,expires,created_by) VALUES(?,?,?,?,?,?)",
          await sha256(token),
          wsId,
          email,
          role,
          now() + 7 * 86400,
          me.id,
        );
        return json({ token, url: url.origin + "/invite/" + token });
      }
      case "invite/revoke": {
        const tokenHash = str(d.tokenHash, 128);
        await db.run(
          "DELETE FROM invites WHERE token_hash=? AND workspace_id=?",
          tokenHash,
          wsId,
        );
        break;
      }
      case "revoke": {
        check(id !== me.id, "Cannot revoke your own access");
        const target = await db.get(
          "SELECT role FROM memberships WHERE workspace_id=? AND user_id=?",
          wsId,
          id,
        );
        check(target, "Member not found", 404);
        check(target.role !== "Owner", "Cannot revoke workspace owner", 403);
        await db.batch([
          db.stmt(
            "DELETE FROM memberships WHERE workspace_id=? AND user_id=?",
            wsId,
            id,
          ),
          db.stmt(
            "DELETE FROM sessions WHERE workspace_id=? AND user_id=?",
            wsId,
            id,
          ),
          db.stmt(
            "DELETE FROM chats WHERE workspace_id=? AND member=?",
            wsId,
            id,
          ),
        ]);
        break;
      }
      case "delete":
        if (d.kind === "payment")
          await db.run(
            "DELETE FROM payments WHERE id=? AND workspace_id=? AND source='Manual'",
            id,
            wsId,
          );
        else if (d.kind === "account")
          await db.batch([
            db.stmt(
              "UPDATE payments SET account=NULL WHERE account=? AND workspace_id=?",
              id,
              wsId,
            ),
            db.stmt(
              "UPDATE deals SET account=NULL,version=version+1 WHERE account=? AND workspace_id=?",
              id,
              wsId,
            ),
            db.stmt(
              "DELETE FROM contacts WHERE account=? AND workspace_id=?",
              id,
              wsId,
            ),
            db.stmt(
              "DELETE FROM activity WHERE account=? AND workspace_id=?",
              id,
              wsId,
            ),
            db.stmt(
              "UPDATE followups SET account=NULL WHERE account=? AND workspace_id=?",
              id,
              wsId,
            ),
            db.stmt(
              "DELETE FROM accounts WHERE id=? AND workspace_id=?",
              id,
              wsId,
            ),
          ]);
        else if (d.kind === "contact")
          await db.run(
            "DELETE FROM contacts WHERE id=? AND workspace_id=?",
            id,
            wsId,
          );
        else if (d.kind === "task")
          await db.batch([
            db.stmt(
              "DELETE FROM followups WHERE task=? AND workspace_id=?",
              id,
              wsId,
            ),
            db.stmt(
              "DELETE FROM tasks WHERE id=? AND workspace_id=?",
              id,
              wsId,
            ),
          ]);
        else if (d.kind === "deal")
          await db.run(
            "DELETE FROM deals WHERE id=? AND workspace_id=?",
            id,
            wsId,
          );
        else if (d.kind === "rule")
          await db.run(
            "DELETE FROM rules WHERE id=? AND workspace_id=?",
            id,
            wsId,
          );
        else if (d.kind === "report")
          await db.run(
            "DELETE FROM reports WHERE id=? AND workspace_id=?",
            id,
            wsId,
          );
        else if (d.kind === "job")
          await db.run(
            "DELETE FROM jobs WHERE id=? AND workspace_id=?",
            id,
            wsId,
          );
        else if (d.kind === "activity")
          await db.run(
            "DELETE FROM activity WHERE id=? AND workspace_id=?",
            id,
            wsId,
          );
        else if (d.kind === "chat")
          await db.run(
            "DELETE FROM chats WHERE id=? AND workspace_id=? AND member=?",
            id,
            wsId,
            me.id,
          );
        else check(false);
        break;
      case "rule": {
        const action = pick(d.action, RULE_ACTIONS);
        const event = pick(d.event, RULE_EVENTS);
        check(
          action !== "Slack" || features(env).Slack,
          "Configure Slack first",
        );
        const maxThresh = event === "DealStale" ? 365 : 101;
        const threshold = integer(d.threshold ?? 1, maxThresh, 1);
        const target = str(d.target || "", 40, true);
        if (target) {
          check(
            ws.stages.some((s) => s.id === target),
            "Invalid target stage",
          );
        }
        const review =
          action === "Slack"
            ? 1
            : action === "Reminder" || action === "MoveStage"
              ? 0
              : integer(d.review, 1);
        if (d.id) {
          const existing = await db.get(
            "SELECT id FROM rules WHERE id=? AND workspace_id=?",
            id,
            wsId,
          );
          check(existing, "Rule not found", 404);
          await db.run(
            "UPDATE rules SET name=?,event=?,target=?,threshold=?,action=?,review=? WHERE id=? AND workspace_id=?",
            str(d.name),
            event,
            target,
            threshold,
            action,
            review,
            id,
            wsId,
          );
        } else {
          await db.run(
            "INSERT INTO rules(id,workspace_id,name,event,target,threshold,action,review) VALUES(?,?,?,?,?,?,?,?)",
            id,
            wsId,
            str(d.name),
            event,
            target,
            threshold,
            action,
            review,
          );
        }
        await runReminders(db, env, wsId, me.locale || "en");
        break;
      }
      case "toggle": {
        const res = await db.run(
          "UPDATE rules SET active=1-active WHERE id=? AND workspace_id=?",
          id,
          wsId,
        );
        check(res.meta.changes, "Rule not found", 404);
        await runReminders(db, env, wsId, me.locale || "en");
        break;
      }
      case "automations/run": {
        const result = await runReminders(db, env, wsId, me.locale || "en");
        return json(result);
      }
      case "decision": {
        const state = pick(d.status, ["Rejected", "Queued", "Done"]);
        const result = await db.run(
          "UPDATE jobs SET status=?,actor=? WHERE id=? AND workspace_id=? AND status IN ('Pending','Failed') AND action<>'Sync'",
          state,
          me.name,
          id,
          wsId,
        );
        check(result.meta.changes, "Already handled", 409);
        if (state === "Queued") await execute(db, env, wsId, id);
        break;
      }
      case "sync":
        await limit(db, "sync:" + wsId, 15, 3600);
        await sync(db, env, wsId, pick(d.provider, ["Stripe", "HubSpot"]));
        await drain(db, env, wsId);
        break;
      case "config":
        await db.run(
          "INSERT INTO config(workspace_id,weekly,sync) VALUES(?,?,?) ON CONFLICT(workspace_id) DO UPDATE SET weekly=excluded.weekly,sync=excluded.sync",
          wsId,
          integer(d.weekly, 1),
          integer(d.sync, 1),
        );
        break;
      case "drain":
        await drain(db, env, wsId);
        break;
      default:
        check(false, "Unknown action", 404);
    }
  }
  return json({});
}

const escHtml = (v) =>
  String(v ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");

async function leadFormResponse(url, env) {
  const token = url.pathname.slice(6).replace(/\/$/, "");
  if (!/^[a-f0-9]{24,80}$/.test(token)) {
    return new Response("Form not found", { status: 404 });
  }
  const db = sql(env);
  const wsRow = await db.get(
    "SELECT * FROM workspaces WHERE intake_token=?",
    token,
  );
  const ws = parseWorkspace(wsRow);
  if (!ws || !ws.cfg.intake_enabled) {
    return new Response("Lead form is disabled", { status: 404 });
  }
  const html = `<!doctype html><html lang="ru"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Заявка · ${escHtml(ws.name)}</title>
<style>body{margin:0;min-height:100vh;display:grid;place-items:center;padding:24px;background:#f6f7fb;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',sans-serif;color:#111}
.card{width:100%;max-width:440px;background:#fff;border:1px solid #e7e9f0;border-radius:18px;padding:28px;box-shadow:0 12px 36px rgba(15,23,42,.06)}
h1{margin:0 0 6px;font-size:22px}p{margin:0 0 20px;color:#64748b;font-size:14px}
label{display:grid;gap:6px;margin-bottom:14px;font-size:13px;font-weight:500}
input,textarea{font:inherit;padding:11px 12px;border:1px solid #d9dde7;border-radius:10px;outline:none;background:#fafbfe}
input:focus,textarea:focus{border-color:#111;background:#fff}
button{width:100%;padding:12px;border:0;border-radius:10px;background:#111;color:#fff;font:inherit;font-weight:600;cursor:pointer}
.ok{display:none;margin-top:14px;padding:12px;border-radius:10px;background:#ecfdf5;color:#065f46;font-size:14px}
</style></head><body><div class="card"><h1>${escHtml(ws.name)}</h1><p>Оставьте контакты — мы свяжемся с вами в ближайшее время.</p>
<form id="f"><label>Ваше имя *<input name="name" required maxlength="140" placeholder="Имя или компания"></label>
<label>Телефон *<input name="phone" required maxlength="50" placeholder="+7 (999) 123-45-67"></label>
<label>Email<input name="email" type="email" maxlength="160" placeholder="name@example.com"></label>
<label>Что интересует?<input name="deal" maxlength="140" placeholder="Товар, услуга или вопрос"></label>
<label>Комментарий<textarea name="notes" rows="3" maxlength="2000"></textarea></label>
<button type="submit">Отправить заявку</button><div class="ok" id="ok">Спасибо! Заявка получена.</div></form></div>
<script>document.getElementById('f').onsubmit=async e=>{e.preventDefault();const f=e.target;const b=f.querySelector('button');b.disabled=true;try{const r=await fetch('/api/intake/${escHtml(token)}',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(Object.fromEntries(new FormData(f).entries()))});if(!r.ok)throw new Error((await r.json()).error||'Ошибка');f.reset();document.getElementById('ok').style.display='block';}catch(err){alert(err.message);}finally{b.disabled=false;}};</script></body></html>`;
  return new Response(html, {
    headers: {
      "Content-Type": "text/html; charset=utf-8",
      "Cache-Control": "no-store",
      "Content-Security-Policy":
        "default-src 'self'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; frame-ancestors 'none'; base-uri 'none'",
    },
  });
}

export default {
  scheduled: (_event, env, ctx) => ctx.waitUntil(schedule(env)),
  async fetch(req, env) {
    const url = new URL(req.url);
    if (!url.pathname.startsWith("/api/")) {
      if (url.pathname.startsWith("/lead/")) return leadFormResponse(url, env);
      if (url.pathname.startsWith("/invite/"))
        return env.ASSETS.fetch(new Request(new URL("/", url)));
      return env.ASSETS.fetch(req);
    }
    try {
      return await api(req, env);
    } catch (e) {
      return json(
        {
          error: e.status
            ? e.message
            : "Request failed. Verify configuration and connectivity.",
        },
        e.status || 500,
      );
    }
  },
};

async function sampleAnswer(db, wsId, ws, q, locale = "en") {
  const ru = locale === "ru" || /[а-яё]/i.test(q);
  const fmt = (cents) =>
    (cents / 100).toLocaleString(ru ? "ru-RU" : "en-US", {
      maximumFractionDigits: 2,
    }) +
    " " +
    ws.currency;
  const s = await overview(db, wsId);
  if (/overdue|late|task|просроч|задач/i.test(q)) {
    const overdue = await db.all(
      "SELECT t.name,f.due FROM tasks t JOIN followups f ON f.task=t.id AND f.workspace_id=t.workspace_id WHERE t.workspace_id=? AND t.status='Open' AND f.due<date('now') ORDER BY f.due LIMIT 8",
      wsId,
    );
    if (!overdue.length)
      return ru
        ? `Просроченных задач нет. Всего открытых задач: ${s.openTasks}.`
        : `No overdue tasks. Open tasks total: ${s.openTasks}.`;
    return (
      (ru ? `Просрочено задач: ${overdue.length}. ` : `Overdue tasks: ${overdue.length}. `) +
      overdue.map((t) => `${t.name} (${t.due})`).join(", ")
    );
  }
  if (/risk|health|debt|риск|долг|проблем/i.test(q)) {
    const list = await db.all(
      "SELECT name,health FROM accounts WHERE workspace_id=? AND health<60 ORDER BY health LIMIT 8",
      wsId,
    );
    if (!list.length)
      return ru
        ? `Клиентов в зоне риска (рейтинг ниже 60) нет. Всего клиентов: ${s.accounts}.`
        : `No accounts at risk (health below 60). Total accounts: ${s.accounts}.`;
    return (
      (ru
        ? `Клиентов в зоне риска: ${s.risk}. `
        : `${s.risk} accounts are at risk. `) +
      list.map((t) => `${t.name} (${t.health})`).join(", ")
    );
  }
  if (/deal|pipeline|сдел[а-яё]*|воронк|продаж/i.test(q)) {
    const openIds = ws.stages
      .filter((st) => st.kind === "open")
      .map((st) => "'" + st.id.replace(/[^a-z0-9_-]/g, "") + "'")
      .join(",");
    const x = await db.get(
      "SELECT count(*) n,coalesce(sum(cents),0) value FROM deals WHERE workspace_id=?" +
        (openIds ? " AND stage IN (" + openIds + ")" : ""),
      wsId,
    );
    return ru
      ? `Открытых сделок: ${x.n} на сумму ${fmt(x.value)}. Оплаты учитываются отдельно в разделе Метрики.`
      : `${x.n} open deals worth ${fmt(x.value)}. Actual payments are tracked separately in Metrics.`;
  }
  if (/top|best|лучш|топ/i.test(q)) {
    const top = await db.all(
      "SELECT a.name,sum(p.cents) total FROM payments p JOIN accounts a ON a.id=p.account AND a.workspace_id=p.workspace_id WHERE p.workspace_id=? GROUP BY a.id ORDER BY total DESC LIMIT 5",
      wsId,
    );
    if (!top.length)
      return ru
        ? "Платежей с привязкой к клиентам пока нет."
        : "No client payments recorded yet.";
    return (
      (ru ? "Топ клиентов по оплатам: " : "Top clients by payments: ") +
      top.map((t) => `${t.name} — ${fmt(t.total)}`).join(", ")
    );
  }
  return ru
    ? `За 30 дней поступило: ${fmt(s.last30Cents)}. Всего за всё время: ${fmt(s.totalCents)}. Клиентов: ${s.accounts}, в зоне риска: ${s.risk}, открытых задач: ${s.openTasks}. Спросите про «сделки», «риски», «просроченные задачи» или «топ клиентов».`
    : `Last 30 days: ${fmt(s.last30Cents)}. All time: ${fmt(s.totalCents)}. Accounts: ${s.accounts}, at risk: ${s.risk}, open tasks: ${s.openTasks}. Try asking about "pipeline", "risk", "overdue tasks", or "top clients".`;
}
