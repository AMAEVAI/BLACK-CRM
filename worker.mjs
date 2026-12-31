const now = () => Math.floor(Date.now() / 1000),
  uid = () => crypto.randomUUID(),
  key = () => uid().replaceAll("-", "") + uid().replaceAll("-", "");
const hash = async (s) =>
  Array.from(
    new Uint8Array(
      await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s)),
    ),
    (n) => n.toString(16).padStart(2, "0"),
  ).join("");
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
function integer(v, max, min = 0) {
  check(Number.isSafeInteger(v) && v >= min && v <= max);
  return v;
}
function pick(v, opts) {
  check(opts.includes(v));
  return v;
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
const features = (e) => ({
  Stripe: !!e.STRIPE_KEY,
  HubSpot: !!e.HUBSPOT_TOKEN,
  Slack: !!e.SLACK_WEBHOOK,
  AI: !!e.AI || !!(e.CF_ACCOUNT_ID && e.CF_AI_TOKEN),
});
const model = "@cf/meta/llama-3.3-70b-instruct-fp8-fast";
async function limit(db, name, max, seconds) {
  const row = await db.get(
    "INSERT INTO quota VALUES(?,1) ON CONFLICT(bucket) DO UPDATE SET n=n+1 RETURNING n",
    Math.floor(now() / seconds) * seconds + ":" + name,
  );
  check(row.n <= max, "Too many requests. Try again later.", 429);
}
async function overview(db) {
  const [accounts, payments, open] = await Promise.all([
    db.get(
      "SELECT count(*) AS accounts,count(health) AS rated,round(avg(health)) AS score,count(CASE WHEN health<60 THEN 1 END) AS risk FROM accounts",
    ),
    db.get(
      "SELECT coalesce(sum(cents),0) AS totalCents,coalesce(sum(CASE WHEN day>=date('now','-29 days') THEN cents END),0) AS last30Cents FROM payments",
    ),
    db.get("SELECT count(*) AS openTasks FROM tasks WHERE status='Open'"),
  ]);
  return { ...accounts, ...payments, ...open };
}
async function report(db, id, name) {
  const s = await overview(db);
  await db.run(
    "INSERT OR IGNORE INTO reports(id,name,content) VALUES(?,?,?)",
    id,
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
async function ai(env, db, q) {
  const probe = !db;
  check(features(env).AI, "Workers AI is not configured", 503);
  const input = {
    messages: probe
      ? [{ role: "user", content: "Reply OK" }]
      : [
          {
            role: "system",
            content:
              "You are BLACK CRM. Answer in the user language. Use only these verified aggregate workspace statistics. Money is in USD cents. Never claim access to specific customers, or perform actions. State limitations. " +
              JSON.stringify(await overview(db)),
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
    else if (provider === "AI") await ai(candidate, null);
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
async function execute(db, env, id) {
  const job = await db.get(
    "UPDATE jobs SET status='Running',started=unixepoch() WHERE id=? AND status='Queued' RETURNING *",
    id,
  );
  if (!job) return;
  try {
    if (job.action === "Slack") await slack(env, job.name);
    else if (job.action === "Task")
      await db.run(
        "INSERT OR IGNORE INTO tasks(id,name) VALUES(?,?)",
        job.id,
        job.name,
      );
    else await report(db, job.id, job.name);
    await db.run("UPDATE jobs SET status='Done' WHERE id=?", id);
  } catch {
    await db.run("UPDATE jobs SET status='Failed' WHERE id=?", id);
  }
}
async function drain(db, env) {
  for (const j of await db.all(
    "SELECT id FROM jobs WHERE status='Queued' ORDER BY created,rowid LIMIT 8",
  ))
    await execute(db, env, j.id);
}
async function sync(db, env, provider) {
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
            "INSERT INTO payments VALUES(?,NULL,?,?,'Stripe',?) ON CONFLICT(id) DO UPDATE SET cents=excluded.cents WHERE payments.cents<>excluded.cents",
            "stripe:" + str(item.id),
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
            "INSERT INTO accounts(id,name,email,notes,source) VALUES(?,?,'','','HubSpot') ON CONFLICT(id) DO UPDATE SET name=excluded.name,updated=unixepoch(),version=accounts.version+1 WHERE accounts.name<>excluded.name",
            "hub:" + str(item.id),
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
    "INSERT INTO jobs(id,name,action,status) VALUES(?,?,'Sync','Done')",
    uid(),
    note,
  );
  return note;
}
export async function schedule(env) {
  const db = sql(env),
    config = await db.get("SELECT * FROM config WHERE id=1");
  await db.run(
    "UPDATE jobs SET status='Failed' WHERE status='Running' AND started<unixepoch()-600",
  );
  await db.run("DELETE FROM sessions WHERE expires<=?", now());
  await db.run(
    "DELETE FROM quota WHERE CAST(substr(bucket,1,instr(bucket,':')-1) AS INTEGER) < ?",
    now() - 172800,
  );
  if (config.weekly) {
    const week = await db.get(
      "SELECT date('now','-6 days','weekday 1') AS day",
    );
    await report(
      db,
      "week:" + week.day,
      "Week of " + week.day + " · opening snapshot",
    );
  }
  if (config.sync)
    for (const p of ["Stripe", "HubSpot"])
      if (features(env)[p]) {
        try {
          await sync(db, env, p);
        } catch {
          await db.run(
            "INSERT INTO jobs(id,name,action,status) VALUES(?,?,'Sync','Failed')",
            uid(),
            p + " · check credentials and limits",
          );
        }
      }
  await drain(db, env);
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
  } else check(path === "state", "Method not allowed", 405);
  const session = await hash(
    req.headers
      .get("Cookie")
      ?.split(/;\s*/)
      .find((x) => x.startsWith(cookie + "="))
      ?.slice(cookie.length + 1) || "",
  );
  const headers = (token, age) => ({
    "Set-Cookie":
      cookie +
      "=" +
      token +
      "; Path=/; HttpOnly; SameSite=Strict; Max-Age=" +
      age +
      (secure ? "; Secure" : ""),
  });
  if (!demo && path === "login") {
    await limit(
      db,
      "login:" + (await hash(req.headers.get("CF-Connecting-IP") || "local")),
      20,
      60,
    );
    const digest = await hash(str(d.key, 256));
    let m = await db.get(
      "SELECT id FROM members WHERE digest=? AND id<>'owner'",
      digest,
    );
    if (
      !m &&
      env.OWNER_KEY?.length >= 40 &&
      digest === (await hash(env.OWNER_KEY))
    ) {
      await db.run(
        "INSERT INTO members VALUES('owner','Owner','Owner',?) ON CONFLICT(id) DO UPDATE SET digest=excluded.digest",
        digest,
      );
      m = await db.get("SELECT id FROM members WHERE digest=?", digest);
    }
    check(m, "Invalid access key", 401);
    const token = key();
    await db.run(
      "INSERT INTO sessions VALUES(?,?,?,?)",
      await hash(token),
      m.id,
      now() + 43200,
      digest,
    );
    return json({}, 200, headers(token, 43200));
  }
  if (!demo && path === "logout") {
    await db.run("DELETE FROM sessions WHERE token=?", session);
    return json({}, 200, headers("", 0));
  }
  let me = await db.get(
    "SELECT m.id,m.name,m.role FROM members m JOIN sessions s ON s.member=m.id WHERE s.token=? AND s.expires>? AND s.digest=m.digest AND (m.id<>? OR m.digest=?)",
    session,
    now(),
    "owner",
    await hash(env.OWNER_KEY || ""),
  );
  check(me, "Sign in to continue", 401);
  const owner = me.role === "Owner";

  const canDemo = owner && typeof env.demoSpace === "function";
  if (demo) {
    check(canDemo, "Demo unavailable", 403);
    check(
      !["member", "revoke", "profile", "config", "sync"].includes(path),
      "Disabled in demo mode",
      403,
    );
    const reset = path === "resetDemo";
    env = { DB: env.demoSpace(reset) };
    if (reset) return json({});
    db = sql(env);
    me = { id: "owner", role: "Owner", name: "Mira Chen" };
  }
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
      config,
      stats,
    ] = await Promise.all([
      db.all("SELECT * FROM accounts ORDER BY updated DESC,rowid DESC"),
      db.all("SELECT * FROM deals ORDER BY close_day,rowid DESC"),
      db.all("SELECT * FROM payments ORDER BY day DESC,rowid DESC"),
      db.all(
        "SELECT t.*,f.account,f.due,coalesce(f.priority,'Normal') priority FROM tasks t LEFT JOIN followups f ON f.task=t.id ORDER BY t.status='Open' DESC,f.due IS NULL,f.due,t.created DESC,t.rowid DESC",
      ),
      db.all(
        "SELECT * FROM jobs ORDER BY status='Pending' DESC,created DESC,rowid DESC LIMIT 300",
      ),
      db.all("SELECT * FROM rules ORDER BY rowid DESC"),
      db.all(
        "SELECT * FROM reports ORDER BY created DESC,rowid DESC LIMIT 200",
      ),
      db.all(
        "SELECT * FROM chats WHERE member=? ORDER BY created DESC,rowid DESC LIMIT 80",
        me.id,
      ),
      owner ? db.all("SELECT id,name,role FROM members") : [],
      db.get("SELECT * FROM config WHERE id=1"),
      overview(db),
    ]);
    return json({
      me,
      demo,
      canDemo,
      contacts: await db.all("SELECT * FROM contacts ORDER BY name"),
      activity: await db.all(
        "SELECT * FROM activity ORDER BY created DESC,rowid DESC",
      ),
      accounts,
      deals,
      payments,
      tasks,
      jobs,
      rules,
      reports,
      chats,
      team,
      config,
      stats,
      features: features(env),
      canConnect: owner && !!env.vault,
      keychainLocked: owner && !!env.keychainLocked,
      stripeTest: !!env.STRIPE_KEY?.startsWith("rk_test_"),
    });
  }
  if (path === "profile") {
    await db.run(
      "UPDATE members SET name=? WHERE id=?",
      str(d.name, 60),
      me.id,
    );
    return json({});
  }
  check(me.role !== "Viewer", "Read-only access", 403);
  const id = d.id ? str(d.id) : uid();
  if (path === "import") {
    check(
      Array.isArray(d.rows) && d.rows.length > 0 && d.rows.length <= 200,
      "Import 1 to 200 rows",
    );
    await db.batch(
      d.rows.map((row) => {
        check(
          Array.isArray(row) && row.length === 4 && /^\d{0,3}$/.test(row[2]),
          "Invalid CSV row",
        );
        return db.stmt(
          "INSERT INTO accounts(id,name,email,health,notes,source) VALUES(?,?,?,?,?,'CSV')",
          uid(),
          str(row[0]),
          str(row[1], 160, true),
          row[2] === "" ? null : integer(+row[2], 100),
          str(row[3], 2000, true),
        );
      }),
    );
    await drain(db, env);
  } else if (path === "account") {
    const fields = [
      str(d.name),
      str(d.email || "", 160, true),
      integer(d.health, 100),
      str(d.notes || "", 2000, true),
    ];
    if (d.id) {
      const result = await db.run(
        "UPDATE accounts SET name=?,email=?,health=?,notes=?,updated=unixepoch(),version=version+1 WHERE id=? AND version=?",
        ...fields,
        id,
        integer(d.version, 1e9),
      );
      check(result.meta.changes, "Account changed. Refresh first.", 409);
    } else
      await db.run(
        "INSERT INTO accounts(id,name,email,health,notes,source) VALUES(?,?,?,?,?,'Manual')",
        id,
        ...fields,
      );
    await drain(db, env);
  } else if (path === "deal") {
    const values = [
      str(d.account),
      str(d.name),
      integer(d.cents, 99999999999),
      pick(d.stage, ["Lead", "Qualified", "Proposal", "Won", "Lost"]),
      str(d.close_day),
    ];
    check(
      await db.get("SELECT id FROM accounts WHERE id=?", values[0]),
      "Select a valid account",
    );
    check(
      /^\d{4}-\d{2}-\d{2}$/.test(d.close_day) &&
        Number.isFinite(Date.parse(d.close_day)) &&
        new Date(d.close_day).toISOString().slice(0, 10) === d.close_day,
    );
    if (d.id) {
      let result = await db.run(
        "UPDATE deals SET account=?,name=?,cents=?,stage=?,close_day=?,version=version+1 WHERE id=? AND version=?",
        ...values,
        id,
        integer(d.version, 1e9),
      );
      check(result.meta.changes, "Deal changed. Refresh first.", 409);
    } else
      await db.run(
        "INSERT INTO deals(id,account,name,cents,stage,close_day) VALUES(?,?,?,?,?,?)",
        id,
        ...values,
      );
  } else if (path === "payment") {
    check(
      /^\d{4}-\d\d-\d\d$/.test(d.day) &&
        Number.isFinite(Date.parse(d.day)) &&
        new Date(d.day).toISOString().slice(0, 10) === d.day &&
        d.day <= new Date().toISOString().slice(0, 10),
    );
    check(
      await db.get("SELECT id FROM accounts WHERE id=?", str(d.account)),
      "Select an account",
    );
    await db.run(
      "INSERT INTO payments VALUES(?,?,?,?,'Manual',?)",
      uid(),
      d.account,
      integer(d.cents, 99999999999, 1),
      d.day,
      str(d.memo || "", 160, true),
    );
  } else if (["contact", "activity", "task"].includes(path)) {
    const account = d.account ? str(d.account) : null;
    if (account || path !== "task")
      check(
        account &&
          (await db.get("SELECT id FROM accounts WHERE id=?", account)),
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
      if (d.id)
        await db.run(
          "UPDATE contacts SET account=?,name=?,position=?,email=?,phone=? WHERE id=?",
          ...fields,
          id,
        );
      else
        await db.run("INSERT INTO contacts VALUES(?,?,?,?,?,?)", id, ...fields);
    } else if (path === "activity") {
      await db.run(
        "INSERT INTO activity(id,account,kind,body,author) VALUES(?,?,?,?,?)",
        uid(),
        account,
        pick(d.kind, ["Email", "Call", "Meeting", "Note"]),
        str(d.body, 2000),
        me.name,
      );
    } else {
      const due = d.due || null;
      check(
        !due ||
          (typeof due === "string" &&
            /^\d{4}-\d{2}-\d{2}$/.test(due) &&
            Number.isFinite(Date.parse(due)) &&
            new Date(due).toISOString().slice(0, 10) === due),
        "Invalid due date",
      );
      if (d.id)
        check(
          await db.get("SELECT id FROM tasks WHERE id=?", id),
          "Task not found",
          404,
        );
      await db.batch([
        d.id
          ? db.stmt("UPDATE tasks SET name=? WHERE id=?", str(d.name, 300), id)
          : db.stmt(
              "INSERT INTO tasks(id,name) VALUES(?,?)",
              id,
              str(d.name, 300),
            ),
        db.stmt(
          "INSERT OR REPLACE INTO followups VALUES(?,?,?,?)",
          id,
          account,
          due,
          pick(d.priority || "Normal", ["Normal", "High"]),
        ),
      ]);
    }
  } else if (path === "status")
    await db.run(
      "UPDATE tasks SET status=? WHERE id=?",
      pick(d.status, ["Open", "Done"]),
      id,
    );
  else if (path === "report") await report(db, uid(), str(d.name));
  else if (path === "ask") {
    await limit(db, "ask:" + me.id, 30, 3600);
    const q = str(d.q, 1500),
      answer = demo ? await sampleAnswer(db, q) : await ai(env, db, q);
    await db.run(
      "INSERT INTO chats(id,member,question,answer) VALUES(?,?,?,?)",
      uid(),
      me.id,
      q,
      answer,
    );
  } else {
    check(owner, "Owner access required", 403);
    switch (path) {
      case "connection":
        await limit(db, "connection", 30, 60);
        await connection(env, d);
        break;
      case "member": {
        const token = key();
        await db.run(
          "INSERT INTO members VALUES(?,?,?,?)",
          uid(),
          str(d.name, 60),
          pick(d.role, ["Editor", "Viewer"]),
          await hash(token),
        );
        return json({ key: token });
      }
      case "revoke":
        check(id !== "owner");
        await db.batch([
          db.stmt("DELETE FROM members WHERE id=?", id),
          db.stmt("DELETE FROM sessions WHERE member=?", id),
          db.stmt("DELETE FROM chats WHERE member=?", id),
        ]);
        break;
      case "delete":
        if (d.kind === "payment")
          await db.run(
            "DELETE FROM payments WHERE id=? AND source='Manual'",
            id,
          );
        else if (d.kind === "account")
          await db.batch([
            db.stmt("UPDATE payments SET account=NULL WHERE account=?", id),
            db.stmt(
              "UPDATE deals SET account=NULL,version=version+1 WHERE account=?",
              id,
            ),
            db.stmt("DELETE FROM contacts WHERE account=?", id),
            db.stmt("DELETE FROM activity WHERE account=?", id),
            db.stmt("UPDATE followups SET account=NULL WHERE account=?", id),
            db.stmt("DELETE FROM accounts WHERE id=?", id),
          ]);
        else if (d.kind === "contact")
          await db.run("DELETE FROM contacts WHERE id=?", id);
        else if (d.kind === "task")
          await db.batch([
            db.stmt("DELETE FROM followups WHERE task=?", id),
            db.stmt("DELETE FROM tasks WHERE id=?", id),
          ]);
        else if (d.kind === "deal")
          await db.run("DELETE FROM deals WHERE id=?", id);
        else if (d.kind === "rule")
          await db.run("DELETE FROM rules WHERE id=?", id);
        else check(false);
        break;
      case "rule": {
        const action = pick(d.action, ["Task", "Slack", "Report"]);
        check(
          action !== "Slack" || features(env).Slack,
          "Configure Slack first",
        );
        await db.run(
          "INSERT INTO rules(id,name,event,threshold,action,review) VALUES(?,?,?,?,?,?) ON CONFLICT(id) DO UPDATE SET name=excluded.name,event=excluded.event,threshold=excluded.threshold,action=excluded.action,review=excluded.review",
          id,
          str(d.name),
          pick(d.event, ["Created", "Decline"]),
          integer(d.threshold, 101, 1),
          action,
          action === "Slack" ? 1 : integer(d.review, 1),
        );
        break;
      }
      case "toggle":
        await db.run("UPDATE rules SET active=1-active WHERE id=?", id);
        break;
      case "decision": {
        const state = pick(d.status, ["Rejected", "Queued"]);
        const result = await db.run(
          "UPDATE jobs SET status=?,actor=? WHERE id=? AND status IN ('Pending','Failed') AND action<>'Sync'",
          state,
          me.name,
          id,
        );
        check(result.meta.changes, "Already handled", 409);
        if (state === "Queued") await execute(db, env, id);
        break;
      }
      case "sync":
        await limit(db, "sync", 15, 3600);
        await sync(db, env, pick(d.provider, ["Stripe", "HubSpot"]));
        await drain(db, env);
        break;
      case "config":
        await db.run(
          "UPDATE config SET weekly=?,sync=? WHERE id=1",
          integer(d.weekly, 1),
          integer(d.sync, 1),
        );
        break;
      case "drain":
        await drain(db, env);
        break;
      default:
        check(false, "Unknown action", 404);
    }
  }
  return json({});
}
export default {
  scheduled: (_event, env, ctx) => ctx.waitUntil(schedule(env)),
  async fetch(req, env) {
    if (!new URL(req.url).pathname.startsWith("/api/"))
      return env.ASSETS.fetch(req);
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

async function sampleAnswer(db, q) {
  const s = await overview(db);
  if (/risk|health|риск/i.test(q)) {
    const list = await db.all(
      "SELECT name,health FROM accounts WHERE health<60 ORDER BY health LIMIT 8",
    );
    return (
      s.risk +
      " accounts are at risk. " +
      list.map((t) => t.name + " (" + t.health + ")").join(", ")
    );
  }
  if (/deal|pipeline|сделк/i.test(q)) {
    const x = await db.get(
      "SELECT count(*) n,coalesce(sum(cents),0) value FROM deals WHERE stage NOT IN ('Won','Lost')",
    );
    return (
      x.n +
      " open deals worth $" +
      (x.value / 100).toLocaleString("en-US") +
      "."
    );
  }
  return (
    "Last 30 days: $" +
    (s.last30Cents / 100).toLocaleString("en-US") +
    " in payments. " +
    s.accounts +
    " accounts, " +
    s.risk +
    " at risk and " +
    s.openTasks +
    " open tasks. Try asking about pipeline or risk."
  );
}
