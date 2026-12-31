import test from "node:test";
import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import worker, { schedule } from "./worker.mjs";
import { database } from "./local.mjs";
const origin = "https://crm.test";
async function setup(t) {
  const env = { DB: database(), OWNER_KEY: randomBytes(32).toString("hex") };
  t.after(() => env.DB.close());
  function browser() {
    let cookie = "";
    return async (path, d, status = 200, from = origin) => {
      const req = new Request(origin + "/api/" + path, {
        method: d ? "POST" : "GET",
        headers: { origin: from, cookie, "content-type": "application/json" },
        body: d ? JSON.stringify(d) : undefined,
      });
      const r = await worker.fetch(req, env);
      let body = await r.json();
      assert.equal(r.status, status, path + " " + JSON.stringify(body.error));
      if (r.headers.has("set-cookie")) {
        const header = r.headers.get("set-cookie");
        assert.match(header, /HttpOnly; SameSite=Strict;.*Secure/);
        cookie = header.split(";")[0];
      }
      return body;
    };
  }
  const api = browser();
  await api("state", null, 401);
  await api("login", { key: env.OWNER_KEY });
  return { api, browser, env };
}
test("Empty workspace, login, roles, origin, revocation and key rotation", async (t) => {
  const { api, browser, env } = await setup(t);
  const initial = await api("state");
  assert.equal(initial.stats.accounts, 0);
  for (const x of ["tasks", "rules", "payments", "reports", "jobs", "chats"])
    assert.deepEqual(initial[x], []);
  await api("member", { name: "User", role: "Owner" }, 400);
  await api(
    "member",
    { name: "User", role: "Viewer" },
    403,
    "https://other.test",
  );
  const viewer = browser(),
    editor = browser();
  await viewer("login", { key: "bad" }, 401);
  await viewer("login", await api("member", { name: "V", role: "Viewer" }));
  await editor("login", await api("member", { name: "E", role: "Editor" }));
  await viewer("task", { name: "Forbidden" }, 403);
  await editor("task", { name: "Allowed" });
  await editor("member", { name: "E", role: "Editor" }, 403);
  assert.equal((await viewer("state")).team.length, 0);
  await api("revoke", { id: (await viewer("state")).me.id });
  await viewer("state", null, 401);
  await editor("logout", {});
  await editor("state", null, 401);
  const old = env.OWNER_KEY;
  env.OWNER_KEY = randomBytes(32).toString("hex");
  await api("state", null, 401);
  await api("login", { key: old }, 401);
  await api("login", { key: env.OWNER_KEY });
});
test("Accounts, import, optimistic updates, payments, tasks and report snapshot", async (t) => {
  const { api } = await setup(t);
  await api("account", { name: "QA", health: 101 }, 400);
  await api("import", {
    rows: [
      ["QA", "", "85", ""],
      ["Check", "", "55", ""],
    ],
  });
  let s = await api("state");
  assert.equal(s.stats.risk, 1);
  let a = s.accounts[0];
  await api("account", { ...a, health: 90 });
  await api("account", { ...a, health: 90 }, 409);
  await api("payment", { account: a.id, cents: 1000, day: "2025-02-31" }, 400);
  await api("payment", {
    account: a.id,
    cents: 1000,
    day: new Date().toISOString().slice(0, 10),
  });
  await api("report", { name: "Review" });
  s = await api("state");
  assert.equal(s.stats.last30Cents, 1000);
  await api("delete", { kind: "payment", id: s.payments[0].id });
  s = await api("state");
  assert.equal(s.stats.totalCents, 0);
  assert.equal(JSON.parse(s.reports[0].content).totalCents, 1000);
  await api("delete", { kind: "account", id: a.id });
  assert.equal((await api("state")).stats.accounts, 1);
});
test("Rules trigger only on threshold crossing, approval is idempotent and weekly snapshots are unique", async (t) => {
  const { api, env } = await setup(t);
  const rule = {
    name: "Review",
    threshold: 60,
    event: "Decline",
    action: "Task",
    review: 1,
  };
  await api("rule", rule);
  await api("rule", {
    ...rule,
    event: "Created",
    action: "Report",
    review: 0,
    threshold: 101,
  });
  await api("account", { name: "QA", health: 80 });
  let s = await api("state");
  assert.equal(s.reports.length, 1);
  await api("account", { ...s.accounts[0], health: 50 });
  s = await api("state");
  await api("account", { ...s.accounts[0], health: 49 });
  const decision = { id: s.jobs[0].id, status: "Queued" };
  await api("decision", decision);
  await api("decision", decision, 409);
  s = await api("state");
  assert.equal(s.tasks.length, 1);
  assert.equal(s.jobs.length, 2);
  await api("status", { id: s.tasks[0].id, status: "Done" });
  await api("config", { weekly: 1, sync: 0 });
  await schedule(env);
  await schedule(env);
  s = await api("state");
  assert.equal(s.stats.openTasks, 0);
  assert.equal(s.reports.length, 2);
});
test("Stripe pagination, currency, refunds, HubSpot upsert, Slack approval, failure and retry", async (t) => {
  const { api, env } = await setup(t);
  await api("sync", { provider: "Stripe" }, 503);
  let slack = 0,
    refund = 0,
    company = "A";
  Object.assign(env, {
    STRIPE_KEY: "test",
    HUBSPOT_TOKEN: "test",
    SLACK_WEBHOOK: "https://hooks.slack.com/services/TEST/TEST/TEST",
    transport: async (url, init) => {
      if (url.startsWith("https://api.stripe.com/v1/charges?")) {
        if (url.includes("starting_after="))
          return Response.json({
            data: [{ id: "2", currency: "eur" }],
            has_more: false,
          });
        return Response.json({
          data: [
            {
              id: "1",
              amount_captured: 500,
              amount_refunded: refund,
              currency: "usd",
              status: "succeeded",
              captured: true,
              created: 1700000000,
            },
          ],
          has_more: true,
        });
      }
      if (url.startsWith("https://api.hubapi.com/crm/v3/objects/companies?"))
        return Response.json({
          results: [{ id: "12", properties: { name: company } }],
        });
      assert.equal(url, env.SLACK_WEBHOOK);
      assert.equal(JSON.parse(init.body).mrkdwn, false);
      slack++;
      return slack === 1
        ? new Response("error", { status: 500 })
        : new Response("ok");
    },
  });
  await api("rule", {
    name: "Review",
    event: "Created",
    threshold: 101,
    action: "Slack",
    review: 0,
  });
  for (let i = 0; i < 2; i++) {
    for (const provider of ["Stripe", "HubSpot"])
      await api("sync", { provider });
    refund = 200;
    company = "B";
  }
  let s = await api("state");
  assert.equal(s.stats.totalCents, 300);
  assert.equal(s.payments.length, 1);
  assert.equal(s.accounts.length, 1);
  assert.equal(s.accounts[0].name, "B");
  assert.equal(slack, 0);
  const d = { id: s.jobs[0].id, status: "Queued" };
  await api("decision", d);
  assert.equal(
    (await api("state")).jobs.find((j) => j.id === d.id).status,
    "Failed",
  );
  await api("decision", d);
  await api("decision", d, 409);
  assert.equal(slack, 2);
});
test("Workers AI uses server aggregates, fails closed, isolates conversations", async (t) => {
  const { api, browser, env } = await setup(t);
  await api("ask", { q: "Revenue?" }, 503);
  env.AI = {
    run: async (model, input) => {
      assert.match(model, /^@cf/);
      assert.match(input.messages[0].content, /totalCents/);
      assert.doesNotMatch(JSON.stringify(input), /secret-note/);
      return { response: "No revenue yet" };
    },
  };
  await api("account", { name: "QA", health: 92, notes: "secret-note" });
  await api("ask", { q: "Revenue?" });
  assert.equal((await api("state")).chats.length, 1);
  let e = browser();
  await e("login", await api("member", { name: "E", role: "Editor" }));
  assert.equal((await e("state")).chats.length, 0);
  env.AI = null;
  env.CF_ACCOUNT_ID = "test";
  env.CF_AI_TOKEN = "test";
  env.transport = async (url) => {
    assert.match(url, /api.cloudflare.com/);
    return Response.json({ result: { response: "OK" } });
  };
  await api("ask", { q: "Totals" });
  assert.equal((await api("state")).chats[0].answer, "OK");
});
test("Pipeline stages and received payments are independent", async (t) => {
  const { api } = await setup(t);
  await api("account", { name: "Account", health: 75 });
  const account = (await api("state")).accounts[0].id;
  const offer = {
    name: "Service",
    account,
    stage: "Lead",
    close_day: "2027-01-01",
    cents: 10000,
  };
  await api("deal", offer);
  const deal = (await api("state")).deals[0];
  await api("deal", { ...deal, stage: "Won" });
  await api("deal", { ...deal, stage: "Lost" }, 409);
  const s = await api("state");
  assert.equal(s.deals[0].stage, "Won");
  assert.equal(s.stats.totalCents, 0);
  await api("delete", { kind: "deal", id: deal.id });
  assert.equal((await api("state")).deals.length, 0);
});
test("Import rejects malformed rows atomically and invalid dates are rejected", async (t) => {
  const { api } = await setup(t);
  await api(
    "import",
    {
      rows: [
        ["A", "", "80", ""],
        ["B", "", "200", ""],
      ],
    },
    400,
  );
  assert.equal((await api("state")).accounts.length, 0);
  await api(
    "deal",
    {
      account: "missing",
      name: "X",
      stage: "Won",
      cents: 100,
      close_day: "2026-03-01",
    },
    400,
  );
});
test("Linked people, activity, dates and orphan protection", async (t) => {
  const { api } = await setup(t);
  await api("account", { name: "Client", health: 90 });
  const account = (await api("state")).accounts[0].id;
  const contact = { account, name: "Sam", email: "sam@example.com" };
  await api("contact", contact);
  await api("activity", { account, kind: "Call", body: "Plan kickoff" });
  await api(
    "task",
    { account, name: "Book meeting", priority: "High", due: "2026-02-29" },
    400,
  );
  await api("task", {
    account,
    name: "Book meeting",
    priority: "High",
    due: "2027-01-03",
  });
  let s = await api("state");
  assert.equal(s.contacts[0].email, contact.email);
  assert.equal(s.activity[0].body, "Plan kickoff");
  assert.equal(s.tasks[0].due, "2027-01-03");
  await api("task", { ...s.tasks[0], name: "Updated", due: "2027-01-06" });
  await api("delete", { kind: "account", id: account });
  s = await api("state");
  assert.equal(s.activity.length + s.contacts.length, 0);
  assert.equal(s.tasks[0].name, "Updated");
  assert.equal(s.tasks[0].account, null);
  await api("contact", contact, 404);
});
test("Demo requires an owner, has no external access and cannot change live data", async (t) => {
  const { api, browser, env } = await setup(t);
  const { seedDemo } = await import("./demo.mjs");
  let sample;
  env.demoSpace = (reset) => {
    if (!sample || reset) {
      sample?.close();
      sample = seedDemo(database);
    }
    return sample;
  };
  t.after(() => sample?.close());
  env.STRIPE_KEY = "test";
  env.transport = () => assert.fail("External request");
  await browser()("demo/state", null, 401);
  const viewer = browser();
  await viewer("login", await api("member", { role: "Viewer", name: "Team" }));
  await viewer("demo/state", null, 403);
  await api("account", { name: "Private", health: 95 });
  let x = await api("demo/state");
  assert.equal(x.accounts.length, 32);
  assert.equal(x.payments.length, 90);
  assert.equal(x.deals.length, 15);
  assert.equal(x.contacts.length, 38);
  assert.ok(x.demo && !Object.values(x.features).some(Boolean));
  await api("demo/sync", { provider: "Stripe" }, 403);
  await api("demo/ask", { q: "pipeline" });
  await api("demo/account", { name: "New", health: 90 });
  assert.equal((await api("demo/state")).accounts.length, 33);
  await api("demo/resetDemo", {});
  assert.equal((await api("demo/state")).accounts.length, 32);
  const live = await api("state");
  assert.deepEqual(
    live.accounts.map((a) => a.name),
    ["Private"],
  );
  assert.equal(live.chats.length, 0);
});
test("Owner connections verify before saving, hide secrets and reject unauthorized changes", async (t) => {
  const { api, env, browser } = await setup(t);
  const { applyConnections } = await import("./worker.mjs");
  const saved = {};
  env.vault = {
    save(provider, values) {
      saved[provider] = values;
      applyConnections(env, saved);
    },
  };
  let calls = 0;
  env.transport = async (url, init) => {
    calls++;
    assert.equal(init.redirect, "error");
    if (url.includes("slack.com")) {
      assert.equal(JSON.parse(init.body).text, "BLACK CRM · Connection test");
      return new Response("ok");
    }
    if (init.headers.Authorization.includes("bad"))
      return new Response("private", { status: 401 });
    if (url.includes("cloudflare.com")) {
      assert.deepEqual(JSON.parse(init.body).messages, [
        { role: "user", content: "Reply OK" },
      ]);
      assert.match(url, /accounts\/a{32}\/ai\/run/);
      return Response.json({ result: { response: "OK" } });
    }
    assert.match(url, /limit=1(&|$)/);
    return Response.json(
      url.includes("stripe") ? { data: [] } : { results: [] },
    );
  };
  const editor = browser();
  await editor(
    "login",
    await api("member", { role: "Editor", name: "Teammate" }),
  );
  const d = { mode: "save", provider: "Stripe", secret: "rk_test_example" };
  await editor("connection", d, 403);
  env.demoSpace = () => env.DB;
  await api("demo/connection", d, 403);
  await api(
    "connection",
    { ...d, provider: "Slack", secret: "https://other.invalid/private" },
    502,
  );
  assert.equal(calls, 0);
  for (const [provider, secret] of Object.entries({
    Stripe: d.secret,
    HubSpot: "private_token",
    Slack: "https://hooks.slack.com/services/A/B/C",
    AI: "private_ai",
  })) {
    await api("connection", {
      mode: "save",
      provider,
      secret,
      account: "a".repeat(32),
    });
    const state = await api("state");
    assert.ok(state.features[provider]);
    assert.ok(!JSON.stringify(state).includes(secret));
    await api("connection", { mode: "test", provider });
  }
  assert.equal(calls, 8);
  await api("connection", { ...d, secret: "rk_test_bad" }, 502);
  assert.equal(env.STRIPE_KEY, d.secret);
  await api("connection", { mode: "remove", provider: "Stripe" });
  assert.equal((await api("state")).features.Stripe, false);
  const restored = { STRIPE_KEY: "legacy" };
  applyConnections(restored, JSON.parse(JSON.stringify(saved)));
  assert.equal(restored.STRIPE_KEY, "");
  assert.equal(restored.HUBSPOT_TOKEN, "private_token");
});
