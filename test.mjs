import test from "node:test";
import assert from "node:assert/strict";
import worker, { schedule } from "./worker.mjs";
import { database } from "./local.mjs";
import { seedDemo } from "./demo.mjs";

const origin = "https://crm.test";

async function setup(t, extraEnv = {}) {
  let demoDb;
  const env = {
    DB: database(),
    ...extraEnv,
    demoSpace(reset = false) {
      if (reset || !demoDb) {
        const fresh = seedDemo(database);
        demoDb?.close();
        demoDb = fresh;
      }
      return demoDb;
    },
  };
  t.after(() => {
    demoDb?.close();
    env.DB.close();
  });

  function browser() {
    let cookie = "";
    return async (path, d, status = 200, from = origin) => {
      const req = new Request(origin + "/api/" + path, {
        method: d !== undefined && d !== null ? "POST" : "GET",
        headers: { origin: from, cookie, "content-type": "application/json" },
        body: d !== undefined && d !== null ? JSON.stringify(d) : undefined,
      });
      const r = await worker.fetch(req, env);
      const body = await r.json();
      assert.equal(r.status, status, path + " " + JSON.stringify(body.error));
      if (r.headers.has("set-cookie")) {
        const header = r.headers.get("set-cookie");
        assert.match(header, /HttpOnly; SameSite=Strict;.*Secure/);
        cookie = header.split(";")[0];
      }
      return body;
    };
  }

  async function signup(overrides = {}) {
    const api = browser();
    const email = overrides.email || "owner@example.test";
    const password = overrides.password || "strongpass123";
    await api("signup", {
      name: overrides.name || "Owner",
      email,
      password,
      workspaceName: overrides.workspaceName || "Acme Co",
      template: overrides.template || "blank",
      currency: overrides.currency || "USD",
      locale: overrides.locale || "en",
      consent: overrides.consent !== undefined ? overrides.consent : true,
    });
    return { api, email, password };
  }

  return { browser, signup, env };
}

test("Signup, login validation, CSRF origin check and logout", async (t) => {
  const { browser, signup } = await setup(t);
  const guest = browser();
  await guest("state", null, 401);
  await guest(
    "signup",
    {
      name: "A",
      email: "bad@example.test",
      password: "short",
      workspaceName: "Test",
    },
    400,
  );
  const { api, email, password } = await signup({
    email: "alice@example.test",
    workspaceName: "Alice Studio",
    template: "agency",
    currency: "EUR",
    locale: "ru",
  });
  await guest(
    "signup",
    {
      name: "Dup",
      email,
      password,
      workspaceName: "Dup",
      consent: true,
    },
    409,
  );
  await api("task", { name: "CSRF" }, 403, "https://evil.test");
  const st = await api("state");
  assert.equal(st.workspace.name, "Alice Studio");
  assert.equal(st.workspace.currency, "EUR");
  assert.equal(st.workspace.template, "agency");
  assert.equal(st.me.locale, "ru");
  assert.equal(st.rules.length, 1);

  await api("logout", {});
  await api("state", null, 401);
  await api("login", { email, password: "wrongpassword" }, 401);
  await api("login", { email, password });
  assert.equal((await api("state")).workspace.name, "Alice Studio");
});

test("Complete multi-tenant isolation across records and automation triggers", async (t) => {
  const { signup } = await setup(t);
  const { api: a } = await signup({
    email: "a@biz.test",
    workspaceName: "Biz A",
  });
  const { api: b } = await signup({
    email: "b@biz.test",
    workspaceName: "Biz B",
  });

  await a("rule", {
    name: "Alert A",
    event: "Created",
    threshold: 101,
    action: "Task",
    review: 1,
  });
  await a("account", { name: "Client A", health: 40, notes: "secret-a" });
  const sa = await a("state");
  assert.equal(sa.accounts.length, 1);
  assert.equal(sa.jobs.length, 1);
  const accA = sa.accounts[0];

  await b("account", { name: "Client B", health: 90, notes: "secret-b" });
  const sb = await b("state");
  assert.equal(sb.accounts.length, 1);
  assert.equal(sb.accounts[0].name, "Client B");
  assert.equal(sb.jobs.length, 0);
  assert.equal(sb.rules.length, 0);

  // B cannot modify, attach, or delete A's account/jobs/rules
  await b("account", { ...accA, name: "Hacked", health: 10 }, 409);
  await b(
    "deal",
    {
      account: accA.id,
      name: "Cross deal",
      cents: 1000,
      stage: "lead",
      close_day: "2027-02-01",
    },
    400,
  );
  await b("payment", {
    account: accA.id,
    cents: 500,
    day: new Date().toISOString().slice(0, 10),
  }, 400);
  await b("decision", { id: sa.jobs[0].id, status: "Queued" }, 409);
  await b("toggle", { id: sa.rules[0].id }, 404);
  await b("delete", { kind: "account", id: accA.id });
  assert.equal((await a("state")).accounts.length, 1);
});

test("Business customization: stages, deletion guard, currency and custom fields", async (t) => {
  const { signup } = await setup(t);
  const { api } = await signup({
    email: "owner@saas.test",
    workspaceName: "SaaS Inc",
    template: "saas",
    currency: "RUB",
  });

  const s0 = await api("state");
  assert.equal(s0.workspace.currency, "RUB");

  // Create account with invalid select option -> 400
  await api(
    "account",
    {
      name: "Beta",
      health: 80,
      meta: { plan_interest: "InvalidPlan" },
    },
    400,
  );
  // Unknown custom field -> 400
  await api(
    "account",
    {
      name: "Beta",
      health: 80,
      meta: { unknown_key: "x" },
    },
    400,
  );
  await api("account", {
    name: "Beta",
    health: 80,
    meta: { plan_interest: "Pro", seats: 12 },
  });
  const acc = (await api("state")).accounts[0];
  assert.equal(acc.meta.plan_interest, "Pro");
  assert.equal(acc.meta.seats, 12);

  await api("deal", {
    account: acc.id,
    name: "Expansion",
    cents: 500000,
    stage: "demo",
    close_day: "2027-03-01",
    meta: { billing_cycle: "Annual" },
  });

  // Cannot remove stage "demo" while a deal uses it
  const ws = (await api("state")).workspace;
  await api(
    "workspace/settings",
    {
      name: "SaaS Inc v2",
      currency: "KZT",
      stages: ws.stages.filter((x) => x.id !== "demo"),
      fields: ws.fields,
    },
    409,
  );

  // Add required custom field & keep "demo" stage
  const nextFields = {
    account: [
      ...ws.fields.account,
      { key: "tax_id", label: "Tax ID", type: "text", required: true },
    ],
    deal: ws.fields.deal,
  };
  await api("workspace/settings", {
    name: "SaaS Inc v2",
    currency: "KZT",
    stages: ws.stages,
    fields: nextFields,
  });
  await api("account", { name: "Missing Tax", health: 70, meta: {} }, 400);
  await api("account", {
    name: "With Tax",
    health: 70,
    meta: { tax_id: "12345" },
  });
  await api("payment", {
    account: acc.id,
    cents: 25000,
    day: new Date().toISOString().slice(0, 10),
  });
  const after = await api("state");
  assert.equal(after.workspace.name, "SaaS Inc v2");
  assert.equal(after.workspace.currency, "KZT");
  assert.equal(after.payments[0].currency, "KZT");
});

test("Invite lifecycle, RBAC, workspace creation and switching", async (t) => {
  const { browser, signup } = await setup(t);
  const { api: owner } = await signup({
    email: "boss@team.test",
    workspaceName: "Main Biz",
  });

  const inv = await owner("invite", {
    email: "editor@team.test",
    role: "Editor",
  });
  assert.ok(inv.token);
  const guest = browser();
  const info = await guest("invite/info?token=" + inv.token);
  assert.equal(info.workspaceName, "Main Biz");
  assert.equal(info.role, "Editor");

  await guest("invite/accept", {
    token: inv.token,
    name: "Ed",
    password: "editorpassword1",
  });
  // Token cannot be reused
  await guest("invite/info?token=" + inv.token, null, 404);

  // Editor can create tasks, cannot change workspace settings or invite
  await guest("task", { name: "Follow up" });
  await guest("invite", { email: "x@y.test", role: "Viewer" }, 403);
  await guest(
    "workspace/settings",
    { name: "Hack", currency: "USD", stages: [], fields: { account: [], deal: [] } },
    403,
  );

  // Owner creates a second workspace and switches back
  const second = await owner("workspace", {
    name: "Second Biz",
    template: "ecommerce",
    currency: "EUR",
  });
  const ws2State = await owner("state");
  assert.equal(ws2State.workspace.id, second.id);
  assert.equal(ws2State.workspaces.length, 2);
  assert.equal(ws2State.tasks.length, 0);

  const mainId = ws2State.workspaces.find((w) => w.name === "Main Biz").id;
  await owner("workspace/switch", { workspaceId: mainId });
  assert.equal((await owner("state")).tasks.length, 1);

  // Revoke editor -> immediately loses access
  const edId = (await owner("state")).team.find(
    (m) => m.email === "editor@team.test",
  ).id;
  await owner("revoke", { id: edId });
  await guest("state", null, 401);
});

test("Local demo mode stays completely isolated from live tenant data", async (t) => {
  const { signup } = await setup(t);
  const { api } = await signup({
    email: "live@biz.test",
    workspaceName: "Real Biz",
  });
  await api("account", { name: "Real Client", health: 91 });

  const demoRes = await api("demo/state");
  assert.equal(demoRes.demo, true);
  assert.equal(demoRes.accounts.length, 32);
  assert.equal(demoRes.deals.length, 15);
  await api("demo/account", { name: "Temp Demo", health: 50 });
  assert.equal((await api("demo/state")).accounts.length, 33);
  await api("demo/resetDemo", {});
  assert.equal((await api("demo/state")).accounts.length, 32);

  // Live workspace untouched
  const live = await api("state");
  assert.equal(live.accounts.length, 1);
  assert.equal(live.accounts[0].name, "Real Client");
});

test("Schedule runs per workspace and AI stays scoped to aggregates", async (t) => {
  const { signup, env } = await setup(t, {
    AI: {
      run: async (_model, input) => {
        assert.match(input.messages[0].content, /accounts":1/);
        assert.doesNotMatch(JSON.stringify(input), /private-note/);
        return { response: "1 account tracked" };
      },
    },
  });
  const { api: a } = await signup({
    email: "sched-a@biz.test",
    workspaceName: "Sched A",
  });
  const { api: b } = await signup({
    email: "sched-b@biz.test",
    workspaceName: "Sched B",
  });
  await a("account", { name: "One", health: 80, notes: "private-note" });
  await a("config", { weekly: 1, sync: 0 });
  await schedule(env);
  await schedule(env);
  assert.equal((await a("state")).reports.length, 1);
  assert.equal((await b("state")).reports.length, 0);

  await a("ask", { q: "Summary?" });
  assert.equal((await a("state")).chats[0].answer, "1 account tracked");
  assert.equal((await b("state")).chats.length, 0);
});

test("Universal presets, recipes, built-in assistant and deleting reports/jobs/chats/activity", async (t) => {
  const { signup } = await setup(t);
  const { api } = await signup({
    email: "auto@shop.test",
    workspaceName: "Garage Pro",
    template: "auto_service",
    currency: "RUB",
    locale: "ru",
  });
  let s = await api("state");
  assert.ok(s.recipes.length >= 4);
  assert.equal(s.workspace.template, "auto_service");
  assert.ok(s.workspace.stages.some((st) => st.id === "diagnostics"));

  await api("account", { name: "Ivan", health: 45, meta: { car: "BMW X5" } });
  const acc = (await api("state")).accounts[0];
  await api("deal", {
    account: acc.id,
    name: "ТО",
    cents: 150000,
    stage: "diagnostics",
    close_day: "2027-02-01",
    meta: { parts_ordered: true },
  });
  // Switch preset cleanly: replaces stages & fields, safely maps existing deals to matching stage kind
  await api("workspace/template", { template: "installments" });
  s = await api("state");
  assert.equal(s.workspace.template, "installments");
  assert.ok(!s.workspace.stages.some((st) => st.id === "diagnostics"));
  assert.ok(s.workspace.stages.some((st) => st.id === "active"));
  assert.ok(s.workspace.fields.account.some((f) => f.key === "guarantor"));
  assert.ok(!s.workspace.fields.account.some((f) => f.key === "plate"));
  assert.equal(s.deals.length, 1);
  assert.equal(s.deals[0].stage, "lead");

  // Built-in assistant answers without external Workers AI
  await api("ask", { q: "Кто в зоне риска?" });
  await api("ask", { q: "Сколько открытых сделок?" });
  s = await api("state");
  assert.match(s.chats[0].answer, /Открытых сделок: 1/);
  assert.match(s.chats[1].answer, /Ivan/);

  // Delete chat, activity, report, and job
  await api("activity", { account: acc.id, kind: "Call", body: "Confirmed" });
  await api("report", { name: "Snap" });
  s = await api("state");
  await api("delete", { kind: "chat", id: s.chats[0].id });
  await api("delete", { kind: "activity", id: s.activity[0].id });
  await api("delete", { kind: "report", id: s.reports[0].id });
  await api("delete", { kind: "job", id: s.jobs[0].id });
  s = await api("state");
  assert.equal(s.chats.length, 1);
  assert.equal(s.activity.length, 0);
  assert.equal(s.reports.length, 0);
  assert.equal(s.jobs.length, 0);
});

test("Installment plans: calculator schedule, partial/full pay, auto-close, reschedule & isolation", async (t) => {
  const { signup } = await setup(t);
  const { api: a } = await signup({
    email: "inst-a@biz.test",
    workspaceName: "Rassrochka A",
    template: "installments",
    currency: "RUB",
    locale: "ru",
  });
  const { api: b } = await signup({
    email: "inst-b@biz.test",
    workspaceName: "Rassrochka B",
    template: "installments",
    currency: "RUB",
    locale: "ru",
  });
  await a("account", { name: "Ali", health: 85, meta: { phone: "+79001112233" } });
  const acc = (await a("state")).accounts[0];
  const today = new Date().toISOString().slice(0, 10);

  // Down payment exceeding total rejected
  await a(
    "deal",
    {
      account: acc.id,
      name: "Bad",
      cents: 100000,
      stage: "active",
      close_day: today,
      meta: {
        _plan: {
          cost_cents: 80000,
          markup_cents: 20000,
          down_cents: 150000,
          months: 2,
          first_due: today,
          schedule: [
            { n: 1, due: today, cents: 0, paid_cents: 0 },
            { n: 2, due: today, cents: 0, paid_cents: 0 },
          ],
        },
      },
    },
    400,
  );

  await a("deal", {
    account: acc.id,
    name: "iPhone 16 Pro",
    cents: 12000000,
    stage: "active",
    close_day: today,
    meta: {
      _plan: {
        cost_cents: 10000000,
        markup_cents: 2000000,
        down_cents: 2000000,
        months: 2,
        first_due: "2026-12-01",
        guarantor: "Said",
        guarantor_phone: "+79009998877",
        schedule: [
          { n: 1, due: "2026-12-01", cents: 5000000, paid_cents: 0 },
          { n: 2, due: "2027-01-01", cents: 5000000, paid_cents: 0 },
        ],
      },
    },
  });
  let deal = (await a("state")).deals[0];

  // Cross-tenant cannot pay or reschedule
  await b("installment/pay", { dealId: deal.id, index: 0, cents: 100000, day: today }, 404);
  await b("installment/reschedule", { dealId: deal.id, index: 1, due: "2027-02-01" }, 404);

  // Reschedule installment #2 only
  await a("installment/reschedule", { dealId: deal.id, index: 1, due: "2027-02-15" });
  deal = (await a("state")).deals[0];
  assert.equal(deal.meta._plan.schedule[0].due, "2026-12-01");
  assert.equal(deal.meta._plan.schedule[1].due, "2027-02-15");

  // Partial pay #1, cannot overpay remaining
  await a("installment/pay", { dealId: deal.id, index: 0, cents: 2000000, day: today });
  await a("installment/pay", { dealId: deal.id, index: 0, cents: 4000000, day: today }, 400);
  assert.equal((await a("state")).deals[0].stage, "active");

  // Finish #1 and #2 -> auto-moves to won
  await a("installment/pay", { dealId: deal.id, index: 0, cents: 3000000, day: today });
  await a("installment/pay", { dealId: deal.id, index: 1, cents: 5000000, day: today });
  const sa = await a("state");
  assert.equal(sa.deals[0].stage, "won");
  assert.equal(sa.payments.length, 3);
  assert.equal(sa.stats.totalCents, 10000000);
});

test("Synchronous reminders: PaymentSoon, PaymentOverdue, idempotency & urgent task creation", async (t) => {
  const { signup } = await setup(t);
  const { api: a } = await signup({
    email: "rem-a@biz.test",
    workspaceName: "Rem A",
    template: "installments",
    currency: "RUB",
    locale: "ru",
  });
  const { api: b } = await signup({
    email: "rem-b@biz.test",
    workspaceName: "Rem B",
    template: "installments",
    currency: "RUB",
    locale: "ru",
  });

  await a("account", { name: "Murad", health: 80, meta: { phone: "+79001112233" } });
  const acc = (await a("state")).accounts[0];
  const day = (offset) =>
    new Date(Date.now() + offset * 86400000).toISOString().slice(0, 10);

  // Deal with 1 overdue row (-3 days) and 1 upcoming row (+2 days)
  await a("deal", {
    account: acc.id,
    name: "MacBook Pro",
    cents: 20000000,
    stage: "active",
    close_day: day(30),
    meta: {
      _plan: {
        cost_cents: 18000000,
        markup_cents: 2000000,
        down_cents: 0,
        months: 2,
        first_due: day(-3),
        schedule: [
          { n: 1, due: day(-3), cents: 10000000, paid_cents: 0 },
          { n: 2, due: day(2), cents: 10000000, paid_cents: 0 },
        ],
      },
    },
  });

  let sa = await a("state");
  const remJob = sa.jobs.find((j) => j.action === "Reminder" && j.status === "Pending");
  assert.ok(remJob, "Expected a pending client reminder job");
  assert.match(remJob.actor, /^wa:/);
  // Urgent overdue task created synchronously and linked to client
  const urgentTask = sa.tasks.find((tk) => tk.priority === "High" && tk.account === acc.id);
  assert.ok(urgentTask, "Expected High priority overdue task linked to Murad");

  // Running again creates 0 duplicates
  const rerun = await a("automations/run", {});
  assert.equal(rerun.created, 0);

  // Cross-tenant B creates 0 reminders from A's deals
  const bRun = await b("automations/run", {});
  assert.equal(bRun.created, 0);

  // Mark reminder sent -> status becomes Done
  await a("decision", { id: remJob.id, status: "Done" });
  sa = await a("state");
  assert.equal(sa.jobs.find((j) => j.id === remJob.id).status, "Done");
});

test("Khyro parity: promises, requisites/quiet cfg, RBAC cost hiding & withdrawals", async (t) => {
  const { browser, signup } = await setup(t);
  const { api: owner } = await signup({
    email: "khyro@biz.test",
    workspaceName: "Khyro Parity",
    template: "installments",
    currency: "RUB",
    locale: "ru",
  });
  const inv = await owner("invite", { email: "mgr@biz.test", role: "Editor" });
  const mgr = browser();
  await mgr("invite/accept", {
    token: inv.token,
    name: "Manager",
    password: "managerpass123",
  });

  // Editor cannot change workspace cfg (requisites / quiet hours / withdrawals)
  await mgr("workspace/cfg", { rounding: 100 }, 403);
  await owner("workspace/cfg", {
    rounding: 100,
    requisites: ["Сбер +79001112233", "Т-Банк +79004445566"],
    quiet_enabled: true,
    quiet_from: 21,
    quiet_to: 9,
    off_days: [5],
    withdrawn_cents: 500000,
  });

  await owner("account", { name: "Rustam", health: 75 });
  const acc = (await owner("state")).accounts[0];
  const today = new Date().toISOString().slice(0, 10);
  await owner("deal", {
    account: acc.id,
    name: "Laptop",
    cents: 12000000,
    stage: "active",
    close_day: today,
    meta: {
      _plan: {
        cost_cents: 10000000,
        markup_cents: 2000000,
        down_cents: 2000000,
        months: 2,
        first_due: "2026-12-01",
        schedule: [
          { n: 1, due: "2026-12-01", cents: 5000000, paid_cents: 0 },
          { n: 2, due: "2027-01-01", cents: 5000000, paid_cents: 0 },
        ],
      },
    },
  });

  // Owner sees wholesale cost & markup; Editor NEVER sees them
  const oDeal = (await owner("state")).deals[0];
  const mDeal = (await mgr("state")).deals[0];
  assert.equal(oDeal.meta._plan.cost_cents, 10000000);
  assert.equal(oDeal.meta._plan.markup_cents, 2000000);
  assert.equal(mDeal.meta._plan.cost_cents, undefined);
  assert.equal(mDeal.meta._plan.markup_cents, undefined);

  // Manager records payment promise
  await mgr("installment/promise", {
    dealId: mDeal.id,
    index: 0,
    promise_day: "2027-01-10",
    note: "Will pay after salary",
  });
  const after = (await owner("state")).deals[0];
  assert.equal(after.meta._plan.schedule[0].promise_day, "2027-01-10");
  assert.equal(after.meta._plan.schedule[0].promise_note, "Will pay after salary");
  const ws = (await owner("state")).workspace;
  assert.equal(ws.cfg.rounding, 100);
  assert.equal(ws.cfg.requisites.length, 2);
  assert.deepEqual(ws.cfg.off_days, [5]);
  assert.equal(ws.cfg.withdrawn_cents, 500000);
});

test("Partner invite link: owner-only, any-email guest accept, read-only & single-use", async (t) => {
  const { browser, signup } = await setup(t);
  const { api: owner } = await signup({
    email: "owner-p@biz.test",
    workspaceName: "Partner Biz",
    template: "installments",
    currency: "RUB",
    locale: "ru",
  });

  const pInv = await owner("invite/partner", { role: "Viewer" });
  assert.ok(pInv.token);
  assert.match(pInv.url, /\/invite\//);

  const partner = browser();
  const info = await partner("invite/info?token=" + pInv.token);
  assert.equal(info.isPartner, true);
  assert.equal(info.email, "");
  assert.equal(info.role, "Viewer");
  assert.equal(info.workspaceName, "Partner Biz");

  await partner("invite/accept", {
    token: pInv.token,
    email: "guest-partner@example.test",
    name: "Partner Guest",
    password: "partnerpass123",
    locale: "ru",
  });

  // Single-use token invalidated
  await partner("invite/info?token=" + pInv.token, null, 404);
  await partner("invite/accept", { token: pInv.token }, 404);

  // Viewer can inspect workspace, cannot mutate or mint links
  const st = await partner("state");
  assert.equal(st.workspace.name, "Partner Biz");
  assert.equal(st.me.role, "Viewer");
  await partner("task", { name: "Blocked" }, 403);
  await partner("invite/partner", { role: "Viewer" }, 403);

  // Logged-in user can accept an Editor partner link without matching email
  const other = browser();
  await other("signup", {
    name: "Existing",
    email: "existing@example.test",
    password: "existingpass123",
    workspaceName: "Other Co",
    consent: true,
  });
  const eInv = await owner("invite/partner", { role: "Editor" });
  await other("invite/accept", { token: eInv.token });
  const oState = await other("state");
  assert.equal(oState.workspace.name, "Partner Biz");
  assert.equal(oState.me.role, "Editor");
});

test("Blank CRM constructor: auto-triggers builder, persists modules/fields/recipes & resets on preset", async (t) => {
  const { signup } = await setup(t);
  const { api } = await signup({
    email: "builder@biz.test",
    workspaceName: "My Custom CRM",
    template: "blank",
    currency: "RUB",
    locale: "ru",
  });

  let st = await api("state");
  assert.equal(st.workspace.template, "blank");
  assert.equal(st.workspace.cfg.builder_done, false);
  assert.deepEqual(st.workspace.cfg.modules, [
    "briefing",
    "clients",
    "deals",
    "payments",
    "reports",
  ]);

  // Save custom configuration from builder (including starter automation recipe)
  await api("workspace/settings", {
    name: "My Custom CRM",
    currency: "RUB",
    stages: st.workspace.stages,
    fields: {
      account: [{ key: "phone", label: "Телефон", type: "text", required: false }],
      deal: [{ key: "product", label: "Товар / услуга", type: "text", required: false }],
    },
    cfg: {
      modules: ["briefing", "clients", "deals", "installments", "automations"],
      builder_done: true,
    },
    recipe_ids: ["pay_soon_wa", "pay_soon_wa"],
  });

  st = await api("state");
  assert.equal(st.workspace.cfg.builder_done, true);
  assert.deepEqual(st.workspace.cfg.modules, [
    "briefing",
    "clients",
    "deals",
    "installments",
    "automations",
  ]);
  assert.equal(st.workspace.fields.account.length, 1);
  assert.equal(st.workspace.fields.deal.length, 1);
  // Deduplicated starter rule
  assert.equal(st.rules.filter((r) => r.event === "PaymentSoon").length, 1);

  // Reconfigure to a ready preset -> restores all default sections (modules: null)
  await api("workspace/template", { template: "fashion" });
  st = await api("state");
  assert.equal(st.workspace.template, "fashion");
  assert.equal(st.workspace.cfg.modules, null);
  assert.equal(st.workspace.cfg.builder_done, true);
});

test("Russian auth: +7 phone signup/login, 152-FZ consent, OTP & OAuth provider checks", async (t) => {
  const { browser, env } = await setup(t);
  const client = browser();

  // Providers report false without secrets
  const prov = await client("auth/providers");
  assert.deepEqual(prov, {
    sms: false,
    telegram: false,
    yandex: false,
    vk: false,
    google: false,
    apple: false,
    tribute: false,
    tributeProUrl: "",
    tributeTeamUrl: "",
  });

  // Signup blocked without 152-FZ consent
  await client(
    "signup",
    {
      name: "Иван",
      email: "+7 (999) 123-45-67",
      password: "strongpass123",
      workspaceName: "АвтоМастер",
      template: "blank",
      currency: "RUB",
      locale: "ru",
      consent: false,
    },
    400,
  );

  // Signup with Russian phone formats cleanly
  await client("signup", {
    name: "Иван",
    email: "8 999 123-45-67",
    password: "strongpass123",
    workspaceName: "АвтоМастер",
    template: "blank",
    currency: "RUB",
    locale: "ru",
    consent: true,
  });
  let st = await client("state");
  assert.equal(st.me.email, "phone:+79991234567");
  assert.equal(st.workspace.cfg.builder_done, false);

  // Login works with normalized phone format (+7...)
  await client("logout", {});
  await client("login", {
    email: "+7 999 123 45 67",
    password: "strongpass123",
  });
  st = await client("state");
  assert.equal(st.workspace.name, "АвтоМастер");

  // Unconfigured OTP returns honest 501
  await client(
    "auth/otp/send",
    { phone: "+7 900 111-22-33", channel: "sms" },
    501,
  );

  // Unconfigured OAuth redirects cleanly to ?auth_error=...
  const rUn = await worker.fetch(new Request(origin + "/api/auth/oauth/yandex"), env);
  assert.equal(rUn.status, 302);
  assert.match(rUn.headers.get("location"), /auth_error=yandex_unconfigured/);

  // Configured OAuth redirects to oauth.yandex.ru with CSRF state cookie
  const rCfg = await worker.fetch(new Request(origin + "/api/auth/oauth/yandex"), {
    ...env,
    YANDEX_CLIENT_ID: "ya-id",
    YANDEX_CLIENT_SECRET: "ya-secret",
  });
  assert.equal(rCfg.status, 302);
  assert.match(rCfg.headers.get("location"), /^https:\/\/oauth\.yandex\.ru\/authorize/);
  assert.match(rCfg.headers.get("set-cookie"), /oauth_state=/);

  // Google & Apple OAuth redirects
  const gUn = await worker.fetch(new Request(origin + "/api/auth/oauth/google"), env);
  assert.equal(gUn.status, 302);
  assert.match(gUn.headers.get("location"), /auth_error=google_unconfigured/);

  const gCfg = await worker.fetch(new Request(origin + "/api/auth/oauth/google"), {
    ...env,
    GOOGLE_CLIENT_ID: "g-id",
    GOOGLE_CLIENT_SECRET: "g-sec",
  });
  assert.equal(gCfg.status, 302);
  assert.match(gCfg.headers.get("location"), /^https:\/\/accounts\.google\.com\/o\/oauth2\/v2\/auth/);

  const aCfg = await worker.fetch(new Request(origin + "/api/auth/oauth/apple"), {
    ...env,
    APPLE_CLIENT_ID: "com.blackcrm.web",
    APPLE_TEAM_ID: "TEAM123",
    APPLE_KEY_ID: "KEY123",
    APPLE_PRIVATE_KEY: "dummy-pem",
  });
  assert.equal(aCfg.status, 302);
  assert.match(aCfg.headers.get("location"), /^https:\/\/appleid\.apple\.com\/auth\/authorize/);
  assert.match(aCfg.headers.get("set-cookie"), /SameSite=None/);

  // Apple callback rejects mismatched state (CSRF)
  const aBad = await worker.fetch(
    new Request(origin + "/api/auth/oauth/apple/callback", {
      method: "POST",
      headers: { "content-type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({ code: "c", state: "wrong" }),
    }),
    env,
  );
  assert.equal(aBad.status, 302);
  assert.match(aBad.headers.get("location"), /auth_error=oauth_state/);
});

test("Telegram Tribute webhook: HMAC verification, idempotency & plan activation/cancel", async (t) => {
  const { signup, env } = await setup(t, { TRIBUTE_API_KEY: "trbt-secret-123" });
  const { api } = await signup({
    email: "eu@company.eu",
    workspaceName: "Euro Shop",
    currency: "EUR",
    locale: "ru",
  });

  const sign = async (body, secret) => {
    const k = await crypto.subtle.importKey(
      "raw",
      new TextEncoder().encode(secret),
      { name: "HMAC", hash: "SHA-256" },
      false,
      ["sign"],
    );
    const sig = await crypto.subtle.sign("HMAC", k, new TextEncoder().encode(body));
    return [...new Uint8Array(sig)].map((b) => b.toString(16).padStart(2, "0")).join("");
  };

  const raw = JSON.stringify({
    name: "new_subscription",
    event_id: 9001,
    payload: { email: "eu@company.eu", subscription_name: "BLACK CRM Pro" },
  });

  // Invalid signature rejected
  const badRes = await worker.fetch(
    new Request(origin + "/api/webhooks/tribute", {
      method: "POST",
      headers: { "content-type": "application/json", "trbt-signature": "deadbeef" },
      body: raw,
    }),
    env,
  );
  assert.equal(badRes.status, 401);

  // Valid signature activates Pro
  const okSig = await sign(raw, "trbt-secret-123");
  const okRes = await worker.fetch(
    new Request(origin + "/api/webhooks/tribute", {
      method: "POST",
      headers: { "content-type": "application/json", "trbt-signature": okSig },
      body: raw,
    }),
    env,
  );
  assert.equal(okRes.status, 200);
  const okJson = await okRes.json();
  assert.equal(okJson.matched, true);
  let st = await api("state");
  assert.equal(st.workspace.plan, "pro");
  assert.equal(st.workspace.sub_status, "active");

  // Duplicate event_id ignored idempotently
  const dupRes = await worker.fetch(
    new Request(origin + "/api/webhooks/tribute", {
      method: "POST",
      headers: { "content-type": "application/json", "trbt-signature": okSig },
      body: raw,
    }),
    env,
  );
  assert.equal((await dupRes.json()).duplicate, true);

  // Cancel event updates sub_status
  const cancelRaw = JSON.stringify({
    name: "cancelled_subscription",
    event_id: 9002,
    payload: { email: "eu@company.eu", subscription_name: "BLACK CRM Pro" },
  });
  const cancelRes = await worker.fetch(
    new Request(origin + "/api/webhooks/tribute", {
      method: "POST",
      headers: { "content-type": "application/json", "trbt-signature": await sign(cancelRaw, "trbt-secret-123") },
      body: cancelRaw,
    }),
    env,
  );
  assert.equal(cancelRes.status, 200);
  st = await api("state");
  assert.equal(st.workspace.sub_status, "canceled");
});

test("SMS.ru OTP validates per-number status, sends optional params & verifies code", async (t) => {
  const { env } = await setup(t, {
    SMSRU_API_KEY: "test-key",
    SMSRU_FROM: "BLACKCRM",
    SMSRU_TEST: "1",
  });

  const origFetch = globalThis.fetch;
  t.after(() => {
    globalThis.fetch = origFetch;
  });

  let capturedBody = "";
  let sentCode = "";
  let mode = "item_error";
  globalThis.fetch = async (url, init) => {
    assert.equal(String(url), "https://sms.ru/sms/send");
    capturedBody = init.body.toString();
    const params = new URLSearchParams(capturedBody);
    const m = (params.get("msg") || "").match(/(\d{6})/);
    if (m) sentCode = m[1];
    if (mode === "item_error") {
      return new Response(
        JSON.stringify({
          status: "OK",
          status_code: 100,
          sms: {
            "79005556677": { status: "ERROR", status_code: 201 },
          },
        }),
        { headers: { "content-type": "application/json" } },
      );
    }
    return new Response(
      JSON.stringify({
        status: "OK",
        status_code: 100,
        sms: {
          "79005556677": { status: "OK", status_code: 100, sms_id: "1-1" },
        },
      }),
      { headers: { "content-type": "application/json" } },
    );
  };

  // Case 1: top-level OK, per-number ERROR 201 -> MUST fail with 502
  const rFail = await worker.fetch(
    new Request(origin + "/api/auth/otp/send", {
      method: "POST",
      headers: {
        origin,
        "content-type": "application/json",
        "cf-connecting-ip": "1.2.3.4",
      },
      body: JSON.stringify({ phone: "+7 900 555-66-77", channel: "sms" }),
    }),
    env,
  );
  assert.equal(rFail.status, 502);
  assert.match((await rFail.json()).error, /балансе SMS\.ru/);

  // Case 2: per-number OK -> sends ip/from/test and verifies code cleanly
  mode = "ok";
  const rOk = await worker.fetch(
    new Request(origin + "/api/auth/otp/send", {
      method: "POST",
      headers: {
        origin,
        "content-type": "application/json",
        "cf-connecting-ip": "1.2.3.4",
      },
      body: JSON.stringify({ phone: "+7 900 555-66-77", channel: "sms" }),
    }),
    env,
  );
  assert.equal(rOk.status, 200);
  const p = new URLSearchParams(capturedBody);
  assert.equal(p.get("ip"), "1.2.3.4");
  assert.equal(p.get("from"), "BLACKCRM");
  assert.equal(p.get("test"), "1");
  assert.match(sentCode, /^\d{6}$/);

  const rVer = await worker.fetch(
    new Request(origin + "/api/auth/otp/verify", {
      method: "POST",
      headers: { origin, "content-type": "application/json" },
      body: JSON.stringify({
        phone: "+7 900 555-66-77",
        code: sentCode,
        consent: true,
      }),
    }),
    env,
  );
  assert.equal(rVer.status, 200);
  const vJson = await rVer.json();
  assert.equal(vJson.isNew, true);
});

test("Adaptive CRM: custom types, own_only RBAC, editor deletes, global secret gating", async (t) => {
  const { browser, signup } = await setup(t, {
    STRIPE_KEY: "rk_live_secret_global",
    SLACK_WEBHOOK: "https://hooks.slack.test/global",
  });
  const { api: owner } = await signup({
    email: "adapt@biz.test",
    workspaceName: "Auto Studio",
    template: "blank",
    currency: "RUB",
    locale: "ru",
  });

  // Global account-level secrets are hidden in multi-tenant SaaS by default
  let st = await owner("state");
  assert.equal(st.features.Stripe, false);
  assert.equal(st.features.Slack, false);

  // Configure custom labels, use_health=false, own_only=true, new field types
  await owner("workspace/settings", {
    name: "Auto Studio",
    currency: "RUB",
    stages: st.workspace.stages,
    fields: {
      account: [
        { key: "tags", label: "Теги", type: "multiselect", options: ["VIP", "Сервис", "Опт"], show_table: true },
        { key: "bio", label: "Описание", type: "textarea" },
        { key: "wa", label: "WhatsApp", type: "phone", show_table: true },
      ],
      deal: [
        { key: "plate", label: "Госномер", type: "text", show_card: true },
      ],
    },
    cfg: {
      modules: ["briefing", "clients", "deals", "payments", "automations"],
      builder_done: true,
      use_health: false,
      own_only: true,
      labels: { clients: "Автовладельцы", deals: "Заказ-наряды" },
    },
  });

  // Invite two editors
  const i1 = await owner("invite", { email: "m1@biz.test", role: "Editor" });
  const i2 = await owner("invite", { email: "m2@biz.test", role: "Editor" });
  const m1 = browser();
  const m2 = browser();
  await m1("invite/accept", { token: i1.token, name: "M1", password: "password1234" });
  await m2("invite/accept", { token: i2.token, name: "M2", password: "password1234" });

  // M1 creates client with phone, multiselect, textarea
  await m1("account", {
    name: "Sergey",
    phone: "+79001110000",
    meta: { tags: ["VIP", "VIP", "Сервис"], bio: "Long note", wa: "+79001110000" },
  });
  // M2 creates their own client
  await m2("account", { name: "Dmitry", phone: "+79002220000" });

  const s1 = await m1("state");
  const s2 = await m2("state");
  assert.equal(s1.accounts.length, 1);
  assert.equal(s1.accounts[0].name, "Sergey");
  assert.deepEqual(s1.accounts[0].meta.tags, ["VIP", "Сервис"]);
  assert.equal(s2.accounts.length, 1);
  assert.equal(s2.accounts[0].name, "Dmitry");
  assert.equal((await owner("state")).accounts.length, 2);

  // M1 cannot edit M2's client
  await m1("account", { ...s2.accounts[0], name: "Hijack" }, 403);

  // Editor can delete own task/contact/activity, NOT accounts
  await m1("contact", { account: s1.accounts[0].id, name: "Wife", phone: "+79001110001" });
  await m1("activity", { account: s1.accounts[0].id, kind: "Call", body: "Booked" });
  await m1("task", { name: "Call Sergey", account: s1.accounts[0].id });
  const s1b = await m1("state");
  await m1("delete", { kind: "contact", id: s1b.contacts[0].id });
  await m1("delete", { kind: "activity", id: s1b.activity[0].id });
  await m1("delete", { kind: "task", id: s1b.tasks[0].id });
  await m1("delete", { kind: "account", id: s1.accounts[0].id }, 403);
  const s1c = await m1("state");
  assert.equal(s1c.contacts.length, 0);
  assert.equal(s1c.activity.length, 0);
  assert.equal(s1c.tasks.length, 0);
});

test("Stage automations, deal line items, payment->MoveStage, lead intake & smart CSV dedupe", async (t) => {
  const { signup, env } = await setup(t);
  const { api: owner } = await signup({
    email: "flow@biz.test",
    workspaceName: "Flow CRM",
    template: "blank",
    currency: "RUB",
    locale: "ru",
  });

  // Rules: StageEnter -> Task, PaymentReceived -> MoveStage to won
  await owner("rule", {
    name: "On Proposal",
    event: "StageEnter",
    target: "proposal",
    threshold: 1,
    action: "Task",
    review: 0,
  });
  await owner("rule", {
    name: "Auto Win on Pay",
    event: "PaymentReceived",
    target: "won",
    threshold: 1,
    action: "MoveStage",
    review: 0,
  });

  // Smart CSV import with dedupe
  const imp = await owner("import", {
    dedupe: true,
    rows: [
      { name: "Alice", phone: "+7 (999) 111-22-33", email: "alice@x.test" },
      { name: "Alice Dup", phone: "79991112233", email: "other@x.test" },
      { name: "Bob", phone: "+79994445566", email: "" },
    ],
  });
  assert.equal(imp.added, 2);
  assert.equal(imp.skipped, 1);

  const acc = (await owner("state")).accounts.find((a) => a.name === "Alice");
  // Deal with line items
  await owner("deal", {
    account: acc.id,
    name: "Repair",
    cents: 250000,
    stage: "lead",
    close_day: "2027-02-01",
    meta: { _items: [{ name: "Oil", qty: 2, price_cents: 125000 }] },
  });
  let d = (await owner("state")).deals[0];
  assert.ok(d.created > 0);
  assert.equal(d.closed_at, null);
  assert.equal(d.meta._items.length, 1);

  // Move to proposal -> triggers StageEnter task
  await owner("deal", { ...d, stage: "proposal" });
  let st = await owner("state");
  assert.ok(st.tasks.some((tk) => tk.name.includes("On Proposal")));

  // Record payment linked to deal -> auto-moves deal to won and sets closed_at
  await owner("payment", {
    account: acc.id,
    deal: d.id,
    cents: 250000,
    day: new Date().toISOString().slice(0, 10),
    memo: "Full paid",
  });
  st = await owner("state");
  assert.equal(st.deals[0].stage, "won");
  assert.ok(st.deals[0].closed_at > 0);
  assert.equal(st.payments[0].deal, d.id);

  // Public lead intake form + webhook
  const intake = await owner("workspace/intake", { enabled: true });
  assert.ok(intake.token);

  const formRes = await worker.fetch(new Request(origin + "/lead/" + intake.token), env);
  assert.equal(formRes.status, 200);
  assert.match(await formRes.text(), /Flow CRM/);

  const hookRes = await worker.fetch(
    new Request(origin + "/api/intake/" + intake.token, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ name: "Web Lead", phone: "+79007778899", deal: "Website Inquiry", amount: 5000 }),
    }),
    env,
  );
  assert.equal(hookRes.status, 200);
  st = await owner("state");
  assert.ok(st.accounts.some((a) => a.name === "Web Lead" && a.source === "Web Form"));
  assert.ok(st.deals.some((x) => x.name === "Website Inquiry" && x.cents === 500000));
});
