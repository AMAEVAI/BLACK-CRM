const $ = (q) => document.querySelector(q),
  app = $("#app"),
  modal = $("dialog");
const names = [
  "Briefing",
  "Insights",
  "Metrics",
  "Ask Black",
  "Agents",
  "Automations",
  "Reports",
  "Settings",
];
const icons = [
  "house",
  "sparkles",
  "chart-column",
  "message-circle",
  "bot",
  "workflow",
  "folder-closed",
  "settings",
];
const hues = ["#a88afa", "#57ccff", "#ed8eef", "#ffad68"];
const colors = {
  green: "#46c477",
  orange: "#f99736",
  red: "#f26570",
  blue: "#6595ff",
  purple: "#8a70ff",
};
const esc = (v) =>
  String(v)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
const num = (n) =>
    Number(n).toLocaleString("en-US", { maximumFractionDigits: 2 }),
  money = (n) => "$" + num(n);
const I = (name, size = 16) =>
  `<i data-lucide="${name}" width="${size}" height="${size}"></i>`;
const B = (text, action, icon = "", cls = "", title = "") =>
  `<button type="button" class="${cls}" data-a="${action}" ${title ? 'title="' + title + '" aria-label="' + title + '"' : ""}>${icon ? I(icon) : ""}${text}</button>`;
const link = (a, t = "Details") => B("", a, "arrow-up-right", "square", t);
const head = (t, a = "", sub = "") =>
  `<div class="row"><div><h3>${t}</h3>${sub ? `<small>${sub}</small>` : ""}</div><div class="tools">${a}</div></div>`;
const card = (t, body, a = "", sub = "", cls = "") =>
  `<section class="${cls}">${t ? head(t, a, sub) : ""}${body}</section>`;
const pill = (v, c = "") =>
  `<span class="pill ${c || { Done: "green", Running: "purple", "Needs approval": "orange", Error: "red", Risk: "red", Opportunity: "green", Anomaly: "orange", Trend: "blue", "Needs action": "purple", Approved: "green", Ready: "green", Scheduled: "blue" }[v] || ""}">${esc(v)}</span>`;
const toggle = (on, a) =>
  B("", a, "", "switch " + (on ? "on" : ""), on ? "Disable" : "Enable");
const avatar = () =>
  `<span class="avatar">${esc(
    db.name
      .split(" ")
      .map((s) => s[0])
      .join("")
      .slice(0, 2),
  )}</span>`;
const list = (items, selected, action) =>
  items
    .map((v, i) =>
      B(esc(v), action + ":" + i, "", selected === i ? "dark" : ""),
    )
    .join("");
const field = (label, key, v = "", type = "text", extra = "") =>
  `<label>${label}<input required name="${key}" type="${type}" value="${esc(v)}" ${extra}></label>`;
const refresh = () => lucide.createIcons({ attrs: { "stroke-width": 1.65 } });
let timer;
function toast(t) {
  $("#toast").textContent = t;
  clearTimeout(timer);
  timer = setTimeout(() => ($("#toast").textContent = ""), 3200);
}
function popup(title, body, cb, ok = "Save") {
  modal.innerHTML =
    head(esc(title), B("", "close", "x", "square", "Close")) +
    (cb ? `<form>${body}<button class="dark">${ok}</button></form>` : body);
  modal.showModal();
  modal.scrollTop = 0;
  refresh();
  if (cb)
    modal.querySelector("form").onsubmit = (e) => {
      e.preventDefault();
      const data = Object.fromEntries(new FormData(e.target));
      modal.close();
      guard(() => cb(data));
    };
}
function download(name, data) {
  let a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([data]));
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}
function csv(data) {
  download(
    "black.csv",
    data
      .map((row) =>
        row
          .map(
            (v) =>
              '"' +
              String(v)
                .replace(/^[=+@\-]/, "'$&")
                .replaceAll('"', '""') +
              '"',
          )
          .join(","),
      )
      .join("\r\n"),
  );
}

let taskFilter = "Open",
  dragDeal = null;
let db,
  owner,
  write,
  page = 0,
  expanded = false,
  days = 30,
  day = 0,
  rule = 0,
  report = 0,
  chat = 0,
  query = "",
  busy = false;
const today = (ago = 0) =>
  new Date(Date.now() - ago * 86400000).toISOString().slice(0, 10);
const when = (t) => new Date(t * 1000).toLocaleString();
const usd = (n) => money(n / 100);
const empty = (text, action = "") =>
  `<div class="empty">${I("layers", 26)}<p>${text}</p>${action}</div>`;
const control = (t, a, i, c = "") => (write ? B(t, a, i, c) : "");
const admin = (...args) => (owner ? B(...args) : "");
function login(message = "") {
  db = null;
  modal.close();
  app.innerHTML = `<div class="login"><section><img src="black.svg" width="46" alt="BLACK"><h1>BLACK CRM</h1><p>Sign in to your private workspace.</p><form id="login"><input type="hidden" name="username" value="black" autocomplete="username">${field("Access key", "key", "", "password", 'autocomplete="current-password"')}<button class="dark">Sign in ${I("arrow-right")}</button></form><p id="error">${esc(message)}</p><small>Use the key issued by your workspace owner.</small></section></div>`;
  refresh();
}
async function request(path, data, demo = db?.demo) {
  const r = await fetch(
    "/api/" +
      (demo && path !== "logout" && path !== "login" ? "demo/" : "") +
      path,
    data
      ? {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(data),
        }
      : { cache: "no-store" },
  );
  if (!r.headers.get("Content-Type")?.includes("application/json"))
    throw Error("Start the BLACK CRM server first.");
  const x = await r.json();
  if (r.status === 401) {
    login(path === "login" ? x.error : "");
    return null;
  }
  if (!r.ok) throw Error(x.error);
  return x;
}
async function guard(fn) {
  if (busy) return;
  busy = true;
  document.body.classList.add("loading");
  try {
    await fn();
  } catch (err) {
    if (!db) login(err.message);
    else toast(err.message);
  } finally {
    busy = false;
    document.body.classList.remove("loading");
  }
}
async function load(demo = db?.demo || false) {
  let x = await request("state", undefined, demo);
  if (
    !db &&
    x?.canDemo &&
    (localStorage.getItem("space") === "demo" ||
      (!localStorage.getItem("space") &&
        window.webkit?.messageHandlers?.printPage))
  ) {
    x = await request("state", undefined, true);
  }
  if (!x) return;
  db = x;
  db.name = x.me.name;
  owner = x.me.role === "Owner";
  write = x.me.role !== "Viewer";
  render();
}
async function commit(path, data = {}, after) {
  const result = await request(path, data);
  if (!result) return;
  if (path === "logout") {
    login();
    return;
  }
  if (path === "report") report = 0;
  if (path === "ask") chat = 0;
  await load();
  if (!db) return;
  if (result.key)
    return popup(
      "Copy the personal key now",
      "<p>Shown once. Share privately with the intended member.</p><code>" +
        esc(result.key) +
        "</code>",
    );
  if (after) after();
  if (path !== "login") toast("Updated");
}
function go(i) {
  page = i;
  query = "";
  expanded = false;
  location.hash = names[i].toLowerCase().replace(" ", "-");
  render();
  window.scrollTo(0, 0);
}
function route() {
  page = Math.max(
    0,
    names.findIndex(
      (n) => location.hash === "#" + n.toLowerCase().replace(" ", "-"),
    ),
  );
  if (db) render();
}

function render() {
  let nav = (i) =>
    B(
      expanded ? names[i] : "",
      "go:" + i,
      icons[i],
      page === i ? "active" : "",
      names[i],
    );
  const add = control("New account", "account", "plus", "dark"),
    pay = control("Record payment", "payment", "credit-card", "dark"),
    generate = control("Generate report", "generate", "file-plus", "dark");
  const actions = [
    add +
      B("Accounts", "clients", "users") +
      B(days + " days", "range", "calendar-days"),
    control("New deal", "deal", "briefcase-business", "dark") +
      control("New task", "task", "plus") +
      B("Export", "csv", "download"),
    pay +
      B(days + " days", "range", "calendar-days") +
      B("CSV", "payments", "download"),
    "",
    admin("Process queue", "drain", "play", "dark") +
      B("Refresh", "refresh", "refresh-cw"),
    admin("New workflow", "newrule", "plus", "dark"),
    generate + B("Download CSV", "reportsCSV", "download"),
    (db.demo
      ? B("Reset demo", "resetdemo", "rotate-ccw")
      : B("Profile", "profile", "user-round")) +
      B("Sign out", "logout", "log-out", "dark"),
  ];
  app.innerHTML = `<aside class="${expanded ? "wide" : ""}"><img width="38" src="black.svg" alt="Black CRM">${names
    .slice(0, 7)
    .map((_, i) => nav(i))
    .join(
      "",
    )}<div class="push"></div>${B(expanded ? "Help" : "", "help", "circle-help", "", "Help") + nav(7) + B(avatar(), "profile", "", "portrait", "Profile")}</aside>
<main><header class="row"><div class="tools">${B("", "expand", "panel-left", "square", "Toggle navigation")}<span class="crumb">Overview　/　<b>${names[page]}</b></span>${B("Search accounts, deals and contacts… <kbd>⌘K</kbd>", "search", "search", "search", "Search")}</div><div class="tools">${(db.canDemo ? B(db.demo ? "Demo" : "Live", "space", "layers", db.demo ? "demo" : "live", db.demo ? "Demo · Click to return to Live" : "Live · Click to explore Demo") : B("", "help", "info", "round", "Workspace info")) + B("", "alerts", "bell", pending().length || db.tasks.some(overdue) ? "round notify" : "round", "Notifications") + B("Ask Black <kbd>⌘J</kbd>", "go:3", "sparkles", "ai") + B(avatar(), "profile", "", "portrait", "Edit profile")}</div></header>
${page === 3 ? "" : `<div class="row title"><h1>${page === 0 ? "Welcome, " + esc(db.name.split(" ")[0]) : page === 2 ? "Revenue analytics" : page === 7 ? "Workspace settings" : names[page]}</h1><div class="tools">${actions[page]}</div></div>`}
<article class="p${page}">${[brief, insights, metrics, ask, agents, flows, reports, settings][page]()}</article></main>`;
  refresh();
  if (write)
    document.querySelectorAll(".deal").forEach((el) => (el.draggable = true));
}
function kpis(rows, glow = false) {
  return `<div class="four">${rows.map(([t, v, a, d], i) => `<button class="kpi ${glow ? "glow" : ""}" style="--h:${hues[i]}" data-a="${a}"><div class="row"><b>${I(["circle-dollar-sign", "users", "triangle-alert", "sparkles"][i])}${t}</b>${I("arrow-up-right")}</div><div class="row"><strong>${v}</strong>${pill(d)}</div></button>`).join("")}</div>`;
}
const axis = (xs) =>
  `<div class="axis">${xs.map((x) => `<small>${x}</small>`).join("")}</div>`;
function distribution(rows) {
  return `<div class="legend">${rows.map(([n, t, c]) => `<div style="--c:${colors[c]}"><b>${num(n)}</b><small>${t}</small></div>`).join("")}</div><div class="strip">${rows.map(([n, t, c]) => `<i style="background:${colors[c]};flex:${n}"></i>`).join("")}</div>`;
}

function trend() {
  let points = Array.from({ length: days }, (_, i) => ({
      date: today(days - i - 1),
      value: 0,
    })),
    prev = 0;
  for (const x of db.payments) {
    const age = Math.round(
      (Date.parse(today()) - Date.parse(x.day)) / 86400000,
    );
    if (age >= 0 && age < days) points[days - 1 - age].value += x.cents;
    else if (age >= days && age < days * 2) prev += x.cents;
  }
  const max = Math.max(1, ...points.map((x) => x.value)),
    total = points.reduce((s, x) => s + x.value, 0),
    selected = points[days - 1 - day],
    mean = total / days,
    count = db.payments.filter((t) => t.day === selected.date).length;
  return {
    total,
    prev,
    chart: `<div class="revenue"><div class="detail">${selected.date}<strong>${usd(selected.value)}</strong><small>${count} payment${count === 1 ? "" : "s"} · USD</small></div><div class="plot"><div class="bars day">${total ? '<div class="average" style="bottom:' + (100 * mean) / max + '%"><span>Avg ' + usd(Math.round(mean)) + "</span></div>" : ""}${points.map(({ date, value }, i) => B(`<i style="height:${Math.max(1, (100 * value) / max)}%"></i>`, "day:" + (days - 1 - i), "", date === selected.date ? "chosen" : "", date + " · " + usd(value))).join("")}</div>${axis([points[0].date, points[Math.floor(days / 2)].date, today()])}</div></div>`,
  };
}
function grid(headers, rows, message = "No records yet") {
  if (!rows.length) return empty(message);
  return `<div class="scroll"><table><thead><tr>${headers.map((h) => "<th>" + h + "</th>").join("")}</tr></thead><tbody>${rows.map((row) => "<tr>" + row.map((x) => "<td>" + x + "</td>").join("") + "</tr>").join("")}</tbody></table></div>`;
}
const pending = () => db.jobs.filter((j) => j.status === "Pending");
const risk = () =>
  db.accounts.filter((a) => a.health !== null && a.health < 60);
const score = () => db.stats.score ?? "—";
function jobs(max) {
  return grid(
    ["Agent", "Action", "Status", "Time"],
    db.jobs
      .slice(0, max)
      .map((j, i) => [
        esc(j.action),
        B(esc(j.name), "job:" + i, "", "plain"),
        pill(
          j.status,
          j.status === "Pending"
            ? "orange"
            : j.status === "Failed"
              ? "red"
              : "",
        ),
        when(j.created),
      ]),
    "Activity appears here when a workflow runs or a source syncs.",
  );
}
function brief() {
  const s = db.stats,
    t = trend(),
    h = db.accounts.filter((x) => x.health >= 80).length;
  return (
    kpis(
      [
        [
          "Net payments",
          usd(t.total),
          "go:2",
          t.prev
            ? (t.total >= t.prev ? "+" : "") +
              ((t.total / t.prev - 1) * 100).toFixed(1) +
              "%"
            : days + "d",
        ],
        ["Active accounts", num(s.accounts), "clients", "All"],
        ["At risk", s.risk, "risk", "< 60"],
        [
          "Open tasks",
          s.openTasks,
          "go:1",
          db.tasks.filter(overdue).length + " late",
        ],
      ],
      true,
    ) +
    `<div class="grid">
${card("Revenue overview", t.chart, control("Record payment", "payment", "plus") + link("go:2"), "Net of refunds · USD")}
${card(
  "Account health snapshot",
  `<strong>${s.rated} <small>rated of ${s.accounts}</small></strong>${distribution(
    [
      [h, "Healthy", "green"],
      [s.rated - h - s.risk, "Watch", "orange"],
      [s.risk, "At risk", "red"],
    ],
  )}`,
  link("clients"),
)}
${card("Agent activity", jobs(4), B("View all ↗", "go:4"))}
${card("Portfolio health score", `<strong>${score()} <small>${s.rated ? "Average rating" : "No rated accounts"}</small></strong><div class="meter"><div style="width:${s.score || 0}%"></div></div>${axis([0, 50, 100])}`, link("clients"))}</div>`
  );
}
const accountList = (items) =>
  items
    .map((x) =>
      B(
        "<span>" +
          esc(x.name) +
          "</span>" +
          pill(
            x.health ?? "Unrated",
            x.health === null
              ? ""
              : x.health < 60
                ? "red"
                : x.health >= 80
                  ? "green"
                  : "orange",
          ),
        "account:" + db.accounts.indexOf(x),
        "",
        "line row",
      ),
    )
    .join("") || empty("No matching accounts");
function insights() {
  const s = db.stats;
  return (
    kpis(
      [
        ["At risk", risk().length, "risk", "Accounts"],
        ["Unrated", s.accounts - s.rated, "unrated", "Review"],
        ["Pending approvals", pending().length, "go:4", "Agents"],
        ["Open tasks", s.openTasks, "tasks", "Tasks"],
      ],
      true,
    ) +
    pipeline() +
    `<div class="grid">${card("Tasks", taskTable(), taskButtons() + '<input class="find" placeholder="Search tasks…" value="' + esc(query) + '">')}${card("Needs attention", accountList(risk().slice(0, 12)), link("risk"), "Health below 60")}</div>`
  );
}
const stages = ["Lead", "Qualified", "Proposal", "Won", "Lost"];
function pipeline() {
  const amount = (items) => usd(items.reduce((sum, d) => sum + d.cents, 0));
  const open = db.deals.filter((t) => !["Won", "Lost"].includes(t.stage));
  const board = stages
    .map((stage, i) => {
      const items = db.deals.filter((x) => x.stage === stage);
      return `<div class="lane" data-stage="${stage}"><div class="row"><b>${stage}</b>${pill(items.length, ["purple", "blue", "orange", "green", "red"][i])}</div><p>${amount(items)}</p>${items.map((t) => B(esc(t.name) + "<small>" + esc(db.accounts.find((a) => a.id === t.account)?.name || "Unassigned") + "</small><small>" + usd(t.cents) + " · " + t.close_day + "</small>", "deal:" + db.deals.indexOf(t), "", "deal")).join("")}</div>`;
    })
    .join("");
  return card(
    "Sales pipeline",
    '<div class="board">' + board + "</div>",
    B("Export", "dealCSV", "download"),
    amount(open) + " open · Won deals are separate from received payments",
  );
}
const filters = ["Open", "Overdue", "Done", "All"];
const overdue = (t) => t.status === "Open" && t.due && t.due < today();
function taskButtons() {
  return (
    '<div class="seg">' +
    list(filters, filters.indexOf(taskFilter), "taskfilter") +
    "</div>"
  );
}
function taskTable() {
  return (
    '<div id="tasktable">' +
    grid(
      ["Task / account", "Due", "Priority", ""],
      db.tasks.flatMap((t, i) =>
        (taskFilter === "All" ||
          taskFilter === t.status ||
          (taskFilter === "Overdue" && overdue(t))) &&
        (
          t.name +
          " " +
          (db.accounts.find((x) => x.id === t.account)?.name || "")
        )
          .toLowerCase()
          .includes(query.toLowerCase())
          ? [
              [
                B(
                  esc(t.name) +
                    "<small>" +
                    esc(
                      db.accounts.find((x) => x.id === t.account)?.name ||
                        t.status,
                    ) +
                    "</small>",
                  "edittask:" + i,
                  "",
                  "tasklink",
                ),
                pill(
                  t.due || "No date",
                  overdue(t) ? "red" : t.due === today() ? "orange" : "",
                ),
                pill(t.priority, t.priority === "High" ? "purple" : ""),
                control(
                  t.status === "Open" ? "Complete" : "Reopen",
                  "status:" + i,
                  "check",
                ),
              ],
            ]
          : [],
      ),
      "No matching tasks",
    ) +
    "</div>"
  );
}
function metrics() {
  let { total, prev, chart } = trend();
  return (
    `<div class="grid metric">${card("Daily net payments", chart, link("range"), days + " days · USD")}${card("Period comparison", `<strong>${usd(total)}</strong><p>Previous ${days} days · ${usd(prev)}</p>${pill(prev ? (((total - prev) * 100) / prev).toFixed(1) + "%" : "No comparison base", total >= prev ? "green" : "orange")}`)}</div>` +
    card(
      "Payment ledger",
      grid(
        ["Date", "Account", "Source", "Reference", "Net USD", ""],
        db.payments.map((t, i) => [
          t.day,
          esc(db.accounts.find((a) => a.id === t.account)?.name || "—"),
          t.source,
          esc(t.memo),
          usd(t.cents),
          t.source === "Manual"
            ? admin("Remove", "delpayment:" + i, "trash")
            : "",
        ]),
      ),
      "",
      "All time · " + usd(db.stats.totalCents),
    )
  );
}
function ask() {
  const x = db.chats[chat];
  return `<div class="split">${card("Ask Black", control("New question", "newchat", "plus", "dark line") + db.chats.map((c, i) => B(esc(c.question), "chat:" + i, "message-circle", "line " + (i === chat ? "active" : ""))).join(""), "", "Private history", "side")}
 <section class="chat"><div class="conversation">${x ? `<div class="bubble">${esc(x.question)}</div><div class="reply"><h3>${I("sparkles")} Black</h3><p>${esc(x.answer)}</p><small>${when(x.created)} · ${db.demo ? "Demo · Local summary" : "Workspace aggregates · Workers AI"}</small></div>` : empty("Ask about revenue, account health or outstanding tasks.")}</div>
 ${(db.features.AI || db.demo) && write ? '<form id="ask"><textarea required maxlength="1500" placeholder="Ask your workspace analyst…" aria-label="Question"></textarea><div class="row"><small>' + (db.demo ? "Local demo · Try revenue, risk or pipeline" : "Question and totals are sent to Workers AI") + '</small><button class="dark" aria-label="Send">' + I("arrow-up") + "</button></div></form>" : empty(write ? "Configure Workers AI to start asking questions." : "Viewer access", link("go:7"))}</section></div>`;
}
function agents() {
  return `<div class="grid">${card("Run history", jobs(300), pill(pending().length + " pending", "orange"), "Latest 300 · pending approvals first")}<div class="stack">${card(
    "Approval inbox",
    pending()
      .map((t) => B(esc(t.name), "job:" + db.jobs.indexOf(t), "shield", "line"))
      .join("") || empty("All clear"),
  )}${card(
    "Active workflows",
    db.rules
      .filter((t) => t.active)
      .map((t) => B(esc(t.name), "go:5", "workflow", "line"))
      .join("") || empty("No active workflows"),
    link("go:5"),
  )}</div></div>`;
}
function flows() {
  let x = db.rules[rule] || db.rules[0];
  if (!x)
    return card(
      "",
      empty(
        "Create a rule to assign follow-ups, generate reports or request a Slack notification.",
        admin("Create workflow", "newrule", "plus", "dark"),
      ),
    );
  let nodes = [
    [
      "Trigger",
      x.event === "Created" ? "New account" : "Health drops across threshold",
    ],
    [
      "Condition",
      x.threshold === 101
        ? "Any score including unrated on creation"
        : "Health below " + x.threshold,
    ],
    ["Review", x.review ? "Owner approval" : "Automatic"],
    ["Action", x.action],
  ];
  return `<div class="split">${card("Workflows", db.rules.map((r, i) => `<div class="row entry ${r === x ? "active" : ""}">${B(esc(r.name), "rule:" + i, "", "item") + (owner ? toggle(r.active, "flip:" + i) : pill(r.active ? "Active" : "Paused"))}</div>`).join(""), "", "", "side")}
 ${card(esc(x.name), '<div class="tree">' + nodes.map(([t, v], i) => `<div class="node"><div class="box">${I(["zap", "git-branch", "shield", "play"][i])}<div><small>${t}</small>${v}</div></div></div>`).join("") + link("go:4", "History") + "</div>", admin("Edit", "editrule:" + db.rules.indexOf(x), "pencil") + pill(x.active ? "Live" : "Paused"), "", "canvas")}</div>`;
}
function reports() {
  const x = db.reports[report] || db.reports[0],
    s = x && JSON.parse(x.content);
  return `<div class="grid reports">${card(
    x ? esc(x.name) : "Snapshot",
    x
      ? '<div class="doc">' +
          I("files", 55) +
          "</div>" +
          [
            ["Total net", usd(s.totalCents)],
            ["Last 30 days", usd(s.last30Cents)],
            ["Accounts", s.accounts],
            ["At risk", s.risk],
            ["Health score", s.score ?? "—"],
            ["Open tasks", s.openTasks],
          ]
            .map(([k, v]) => head(k, pill(v)))
            .join("") +
          B("Print PDF", "print", "printer", "dark")
      : empty("Create a report to freeze current totals."),
    "",
    x ? when(x.created) : "",
    "summary",
  )}
 ${card(
   "Report archive",
   grid(
     ["Report", "Created"],
     db.reports.map((r, i) => [
       B(esc(r.name), "report:" + i, "file", "plain"),
       when(r.created),
     ]),
   ),
   pill(db.config.weekly ? "Weekly on" : "Manual"),
 )}</div>`;
}
function settings() {
  if (db.demo)
    return (
      '<div class="two">' +
      card(
        "Demo workspace",
        "<p>Fictional customers and payments. Changes stay here until you reset the demo or quit the server. Your live workspace stays separate.</p>" +
          B("Return to live", "space", "arrow-right", "dark") +
          B("Reset demo", "resetdemo", "rotate-ccw"),
      ) +
      card(
        "Local only",
        "<p>External services, team keys and scheduled sync are disabled. Ask Black calculates sample results locally. Test approval workflows under Agents.</p>" +
          B("Connect services in Live", "liveSettings", "plug", "dark") +
          B("View rules", "go:5", "workflow"),
      ) +
      "</div>"
    );
  return `<div class="two"><div class="stack">${card(
    "Data sources",
    Object.entries(db.features)
      .map(([k, on]) =>
        head(
          k === "AI" ? "Workers AI" : k,
          pill(
            on
              ? k === "Stripe" && db.stripeTest
                ? "Test key"
                : "Configured"
              : "Off",
            on ? "green" : "",
          ) +
            (on && ["Stripe", "HubSpot"].includes(k)
              ? admin("Sync", "sync:" + k, "refresh-cw")
              : "") +
            (db.canConnect
              ? B(
                  on ? "Manage" : "Connect",
                  "provider:" + k,
                  on ? "settings" : "plug",
                  on ? "" : "dark",
                )
              : link("provider:" + k)),
        ),
      )
      .join(""),
    "",
    db.keychainLocked
      ? "Unlock macOS Keychain and restart BLACK CRM."
      : db.canConnect
        ? "macOS Keychain · Only the owner can manage connections"
        : "Server credentials · check sync results under Agents",
    "summary",
  )}
 ${card("Scheduled jobs", head("Sync configured sources", owner ? toggle(db.config.sync, "config:sync") : pill(db.config.sync ? "On" : "Off"), "Every 15 minutes") + head("Weekly snapshot", owner ? toggle(db.config.weekly, "config:weekly") : pill(db.config.weekly ? "On" : "Off"), "First run of the week · UTC"), "", "", "summary")}</div><div class="stack">
 ${card("My profile", head(esc(db.name), pill(db.me.role)), B("Sign out", "logout", "log-out"))}
 ${owner ? card("Team access", db.team.map((t, i) => head(esc(t.name), pill(t.role) + (t.role === "Owner" ? "" : B("Revoke", "revoke:" + i, "x")))).join(""), B("Add member", "member", "plus", "dark"), "Personal keys · 12-hour sessions", "summary") : ""}
 ${card("Accounts", B("Export CSV", "accountsCSV", "download") + B("Manage", "clients", "users"))}</div></div>`;
}

function select(label, name, items, v) {
  return `<label>${label}<select name="${name}">${items
    .map((item) => {
      const [key, label] = Array.isArray(item) ? item : [item, item];
      return `<option value="${esc(key)}" ${key === v ? "selected" : ""}>${esc(label)}</option>`;
    })
    .join("")}</select></label>`;
}
function confirmAction(title, text, path, data) {
  popup(title, "<p>" + esc(text) + "</p>", () => commit(path, data), "Confirm");
}
function clients(kind) {
  const items =
    kind === "risk"
      ? risk()
      : kind === "unrated"
        ? db.accounts.filter((a) => a.health === null)
        : db.accounts;
  popup(
    "Accounts · " + items.length,
    control("New account", "account", "plus", "dark") +
      B("Export", "accountsCSV", "download") +
      control("Import", "import", "upload") +
      '<input id="lookup" placeholder="Search name or email"><div id="matches">' +
      accountList(items) +
      "</div>",
  );
  $("#lookup").oninput = (e) =>
    ($("#matches").innerHTML = accountList(
      items.filter((t) =>
        (t.name + " " + t.email)
          .toLowerCase()
          .includes(e.target.value.toLowerCase()),
      ),
    ));
}
const help = {
  Stripe:
    "Use a restricted key with Charges read permission. Imports the most recent 2,000 charges. Only captured USD payments less refunds are included. No payment is initiated.",
  HubSpot:
    "Use a HubSpot service key or private app token with crm.objects.companies.read. Sync imports up to 2,000 companies. The next sync overwrites company names from HubSpot.",
  Slack:
    "Set SLACK_WEBHOOK to an incoming webhook. Slack rules require explicit owner approval for each message. Confirm the destination channel before approval.",
  AI: "Set CF_ACCOUNT_ID and CF_AI_TOKEN with Workers AI access on the server. Questions and revenue aggregates go to Cloudflare. Answers cannot execute actions.",
};
const setupLinks = {
  Stripe: [
    "Restricted key",
    "https://dashboard.stripe.com/apikeys",
    "Create a restricted key with Charges → Read. Use rk_live_ for real payments. Test imports also enter this workspace.",
  ],
  HubSpot: [
    "Service key or private app token",
    "https://developers.hubspot.com/docs/apps/developer-platform/build-apps/authentication/overview",
    "In HubSpot, open Development → Keys → Service keys. Create a key with crm.objects.companies.read.",
  ],
  Slack: [
    "Incoming webhook URL",
    "https://docs.slack.dev/messaging/sending-messages-using-incoming-webhooks/",
    "Enable incoming webhooks for a Slack app and choose a channel. Each check sends “BLACK CRM · Connection test” to that channel.",
  ],
  AI: [
    "Workers AI API token",
    "https://developers.cloudflare.com/workers-ai/get-started/rest-api/",
    "Copy your Cloudflare Account ID and create a Workers AI token. Each check runs a short prompt without CRM data. Usage charges may apply.",
  ],
};
function connectService(provider) {
  const [label, url, guide] = setupLinks[provider];
  const connected = db.features[provider],
    slack = provider === "Slack";
  const name = provider === "AI" ? "Workers AI" : provider;
  const saveText = slack ? "Send test & save" : "Verify & save";
  popup(
    name,
    `<form autocomplete="off">
    <p>${esc(guide)} <a href="${url}" rel="noreferrer">Open setup ↗</a></p>
    ${connected ? '<div class="tools">' + B(slack ? "Send test" : "Test connection", "checkSaved", "refresh-cw") + B("Disconnect", "disconnect:" + provider, "unlink") + "</div>" : ""}
    ${provider === "AI" ? '<label>Account ID<input required name="account" maxlength="32" pattern="[a-fA-F0-9]{32}" placeholder="32 hexadecimal characters" spellcheck="false"></label>' : ""}
    <label>${connected ? "New " : ""}${label}<input required type="password" autocomplete="off" spellcheck="false" name="secret" maxlength="2048" placeholder="Paste here"></label>
    <small>Saved in macOS Keychain after verification. ${["Stripe", "HubSpot"].includes(provider) ? (db.config.sync ? "Scheduled sync is on. The next run will import records." : "Choose Sync after connecting to import records.") : ""}</small>
    <strong role="status" aria-live="polite"></strong>
    <button class="dark">${saveText}</button></form>`,
  );
  const form = modal.querySelector("form"),
    status = form.querySelector("[role=status]");
  modal.addEventListener("close", () => form.reset(), { once: true });
  const run = (mode) =>
    guard(async () => {
      status.textContent = "Checking " + name + "…";
      const fields =
        mode === "save" ? Object.fromEntries(new FormData(form)) : {};
      form
        .querySelectorAll("button,input")
        .forEach((el) => (el.disabled = true));
      try {
        if (!(await request("connection", { provider, mode, ...fields })))
          return;
        if (mode === "test") {
          status.textContent = name + " verified successfully.";
          return;
        }
        modal.close();
        await load();
        toast(name + " connected");
      } catch (e) {
        status.textContent = e.message;
      } finally {
        form
          .querySelectorAll("button,input")
          .forEach((el) => (el.disabled = false));
      }
    });
  form.onsubmit = (e) => {
    e.preventDefault();
    run("save");
  };
  if (connected)
    form.querySelector('[data-a="checkSaved"]').onclick = (e) => {
      e.stopPropagation();
      run("test");
    };
}
async function action(key) {
  const [a, s] = key.split(":"),
    i = Number(s),
    x = db.accounts[i],
    r = db.rules[i],
    j = db.jobs[i];
  modal.close();
  switch (a) {
    case "liveSettings":
    case "space": {
      const target = !db.demo;
      await load(target);
      if (!db) return;
      localStorage.setItem("space", target ? "demo" : "live");
      report = rule = chat = day = 0;
      taskFilter = "Open";
      days = 30;
      go(a === "liveSettings" ? 7 : 0);
      return toast(
        target ? "Demo · Sample data, local only" : "Live workspace",
      );
    }
    case "resetdemo":
      return popup(
        "Reset sample data?",
        "Your edits to the demo will be discarded. Live records will stay unchanged.",
        () =>
          commit("resetDemo", {}, () => {
            report = chat = rule = 0;
            go(0);
          }),
        "Reset demo",
      );
    case "go":
      if (i === 1) taskFilter = "Open";
      return go(i);
    case "expand":
      expanded = !expanded;
      break;
    case "refresh":
      return load();
    case "profile":
      if (db.demo) return go(7);
      return popup(
        "My profile",
        field("Display name", "name", db.name) +
          B("Sign out", "logout", "log-out"),
        (d) => commit("profile", d),
      );
    case "help":
      return popup(
        "BLACK CRM",
        "<p>⌘K Search　⌘J Ask Black</p><p>Amounts are in USD. Revenue includes manual entries and captured Stripe payments net of refunds. Avoid entering the same payment twice.</p>" +
          B("Data sources", "go:7", "database"),
      );
    case "search":
      popup(
        "Search workspace",
        '<input id="lookup" placeholder="Search accounts or pages"><div id="matches"></div>',
      );
      $("#lookup").oninput = (e) => {
        let q = e.target.value.toLowerCase();
        $("#matches").innerHTML =
          names
            .map((n, k) =>
              n.toLowerCase().includes(q)
                ? B(n, "go:" + k, icons[k], "line")
                : "",
            )
            .join("") +
          (q
            ? [
                ["contacts", "contact", "user"],
                ["deals", "deal", "briefcase-business"],
                ["tasks", "edittask", "check"],
              ]
                .map(([table, act, icon]) =>
                  db[table]
                    .flatMap((t, i) =>
                      [t.name, t.email, t.phone]
                        .join(" ")
                        .toLowerCase()
                        .includes(q)
                        ? [B(esc(t.name), act + ":" + i, icon, "line")]
                        : [],
                    )
                    .slice(0, 5)
                    .join(""),
                )
                .join("")
            : "") +
          accountList(
            db.accounts
              .filter((t) => t.name.toLowerCase().includes(q))
              .slice(0, 10),
          );
        refresh();
      };
      $("#lookup").dispatchEvent(new Event("input"));
      return;
    case "alerts":
      return popup(
        "Needs attention",
        B(pending().length + " pending approvals", "go:4", "shield", "line") +
          B(
            db.tasks.filter(overdue).length + " overdue tasks",
            "late",
            "calendar-clock",
            "line",
          ) +
          B(
            risk().length + " accounts at risk",
            "risk",
            "triangle-alert",
            "line",
          ),
      );
    case "late":
      taskFilter = "Overdue";
      return go(1);
    case "clients":
    case "risk":
    case "unrated":
      return clients(a);
    case "account":
      if (x) return accountView(x);
    case "editaccount":
      if (!write)
        return popup(x.name, `<p>${esc(x.email)}<br>${esc(x.notes)}</p>`);
      return popup(
        x ? "Edit account" : "New account",
        field("Company", "name", x?.name, "text", 'maxlength="140"') +
          `<label>Contact email<input type="email" name="email" value="${esc(x?.email || "")}" maxlength="160"></label>` +
          field(
            "Health · 0 to 100",
            "health",
            x?.health ?? "",
            "number",
            'min="0" max="100"',
          ) +
          `<label>Notes<textarea name="notes" maxlength="2000">${esc(x?.notes || "")}</textarea></label>` +
          (x
            ? admin("Delete account", "delaccount:" + i, "trash") +
              B("Record payment", "payment:" + i, "credit-card")
            : ""),
        (d) =>
          commit("account", {
            ...d,
            health: +d.health,
            id: x?.id,
            version: x?.version,
          }),
      );
    case "dealCSV":
      return csv([
        ["Deal", "Account", "Amount", "Stage", "Close date"],
        ...db.deals.map((t) => [
          t.name,
          db.accounts.find((a) => a.id === t.account)?.name || "",
          t.cents / 100,
          t.stage,
          t.close_day,
        ]),
      ]);
    case "deldeal":
      return confirmAction("Remove deal?", db.deals[i].name, "delete", {
        kind: "deal",
        id: db.deals[i].id,
      });
    case "accountdeal":
    case "deal": {
      let t = a === "accountdeal" ? null : db.deals[i];
      if (!write)
        return popup(
          t.name,
          esc(t.stage) + " · " + usd(t.cents) + " · " + t.close_day,
        );
      if (!db.accounts.length)
        return popup(
          "Create an account first",
          control("New account", "account", "plus", "dark"),
        );
      return popup(
        t ? "Edit deal" : "New deal",
        field("Opportunity", "name", t?.name) +
          select(
            "Account",
            "account",
            db.accounts.map((a) => [a.id, a.name]),
            t ? t.account : x?.id,
          ) +
          field(
            "Value · USD",
            "value",
            t ? t.cents / 100 : "",
            "number",
            'min="0" step=".01"',
          ) +
          select("Stage", "stage", stages, t?.stage) +
          field("Close date", "close_day", t?.close_day || today(), "date") +
          (t ? admin("Delete deal", "deldeal:" + i, "trash") : ""),
        (d) =>
          commit("deal", {
            ...d,
            id: t?.id,
            version: t?.version,
            cents: Math.round(d.value * 100),
          }),
      );
    }
    case "payment":
      if (!db.accounts.length)
        return popup(
          "Create an account first",
          control("New account", "account", "plus", "dark"),
        );
      return popup(
        "Record payment",
        select(
          "Account",
          "account",
          db.accounts.map((t) => [t.id, t.name]),
          x?.id,
        ) +
          field("USD", "value", "", "number", 'min="0.01" step=".01"') +
          field("Received", "day", today(), "date", 'max="' + today() + '"') +
          field("Reference", "memo") +
          "<small>Ledger entry only. No charge is issued.</small>",
        (d) => commit("payment", { ...d, cents: Math.round(d.value * 100) }),
      );
    case "delaccount":
      return confirmAction(
        "Delete account?",
        x.name +
          " and its contacts and activity will be removed. Payments, tasks and deals will be retained.",
        "delete",
        { kind: "account", id: x.id },
      );
    case "delpayment":
      return confirmAction("Remove payment?", db.payments[i].memo, "delete", {
        kind: "payment",
        id: db.payments[i].id,
      });
    case "range":
      return popup(
        "Reporting period",
        list(
          ["7 days", "30 days", "90 days"],
          [7, 30, 90].indexOf(days),
          "period",
        ),
      );
    case "period":
      days = [7, 30, 90][i];
      day = 0;
      break;
    case "day":
      day = i;
      break;
    case "tasks":
      taskFilter = "Open";
      query = "";
      break;
    case "taskfilter":
      taskFilter = filters[i];
      break;
    case "task":
    case "edittask":
    case "accounttask": {
      const t = a === "edittask" ? db.tasks[i] : null;
      if (!write)
        return popup(
          t.name,
          esc(t.due || "No due date") + " · " + esc(t.status),
        );
      return popup(
        t ? "Edit task" : "New task",
        field("Follow-up", "name", t?.name) +
          select(
            "Account",
            "account",
            [["", "Unassigned"], ...db.accounts.map((v) => [v.id, v.name])],
            t ? t.account : x?.id,
          ) +
          '<label>Due date<input type="date" name="due" value="' +
          esc(t?.due || "") +
          '"></label>' +
          select("Priority", "priority", ["Normal", "High"], t?.priority) +
          (t ? admin("Delete task", "deltask:" + i, "trash") : ""),
        (d) =>
          commit("task", { ...d, id: t?.id }, () => {
            if (!t) {
              taskFilter = "Open";
              query = "";
              render();
            }
            if (a === "accounttask") accountView(x);
          }),
      );
    }
    case "deltask":
      return confirmAction("Delete task?", db.tasks[i].name, "delete", {
        kind: "task",
        id: db.tasks[i].id,
      });
    case "contact":
    case "newcontact": {
      const c = a === "contact" ? db.contacts[i] : null,
        account = c ? db.accounts.find((t) => t.id === c.account) : x;
      if (!write)
        return popup(c.name, esc([c.position, c.phone, c.email].join(" · ")));
      return popup(
        c ? "Edit contact" : "New contact",
        field("Full name", "name", c?.name) +
          ["position", "email", "phone"]
            .map(
              (k) =>
                "<label>" +
                k.toUpperCase() +
                '<input name="' +
                k +
                '" type="' +
                (k === "email" ? "email" : "text") +
                '" value="' +
                esc(c?.[k] || "") +
                '"></label>',
            )
            .join("") +
          "<small>Provide a phone number or email address.</small>" +
          (c ? admin("Remove contact", "delcontact:" + i, "trash") : ""),
        (d) =>
          commit("contact", { ...d, id: c?.id, account: account.id }, () =>
            accountView(account),
          ),
      );
    }
    case "delcontact":
      return confirmAction("Remove contact?", db.contacts[i].name, "delete", {
        kind: "contact",
        id: db.contacts[i].id,
      });
    case "activity":
      return popup(
        "Log activity",
        select("Type", "kind", ["Call", "Meeting", "Email", "Note"]) +
          '<textarea required name="body" maxlength="2000" rows="5" placeholder="Outcome and next steps"></textarea>',
        (d) =>
          commit("activity", { ...d, account: x.id }, () => accountView(x)),
      );
    case "status":
      return commit("status", {
        id: db.tasks[i].id,
        status: db.tasks[i].status === "Open" ? "Done" : "Open",
      });
    case "chat":
      chat = i;
      break;
    case "newchat":
      chat = -1;
      break;
    case "job":
      return popup(
        j.action + " · " + j.status,
        `<p>${esc(j.name)}</p><small>${when(j.created)} · ${esc(j.actor)}</small>` +
          (owner &&
          ["Pending", "Failed"].includes(j.status) &&
          j.action !== "Sync"
            ? "<p>" +
              (j.action === "Slack"
                ? "Sends this message to the configured Slack channel. A retry may duplicate a previous delivery."
                : "Process this action?") +
              "</p>" +
              B(
                j.action === "Slack" ? "Send to Slack" : "Approve",
                "approve:" + i,
                "check",
                "dark",
              ) +
              B("Reject", "reject:" + i, "x")
            : ""),
      );
    case "approve":
    case "reject":
      return commit("decision", {
        id: j.id,
        status: a === "approve" ? "Queued" : "Rejected",
      });
    case "drain":
      return commit("drain");
    case "rule":
      rule = i;
      break;
    case "newrule":
    case "editrule":
      return popup(
        "Workflow",
        field("Action title", "name", r?.name) +
          select("Event", "event", ["Created", "Decline"], r?.event) +
          field(
            "Health below · 101 includes all new accounts",
            "threshold",
            r?.threshold ?? 60,
            "number",
            'min="1" max="101"',
          ) +
          select("Action", "action", ["Task", "Report", "Slack"], r?.action) +
          select(
            "Review",
            "review",
            [
              [1, "Require approval"],
              [0, "Automatic"],
            ],
            r?.review ?? 1,
          ) +
          "<small>Slack always requires owner approval. The title and account name form the message.</small>" +
          (r ? B("Delete", "delrule:" + i, "trash") : ""),
        (d) =>
          commit(
            "rule",
            { ...d, id: r?.id, threshold: +d.threshold, review: +d.review },
            () => {
              rule = r ? i : 0;
              render();
            },
          ),
      );
    case "delrule":
      rule = 0;
      return confirmAction(
        "Delete workflow?",
        r.name + " · existing jobs remain available.",
        "delete",
        { kind: "rule", id: r.id },
      );
    case "flip":
      return commit("toggle", { id: r.id });
    case "generate":
      return popup(
        "New snapshot",
        field("Report title", "name", "Revenue · " + today()),
        (d) => commit("report", d, () => go(6)),
      );
    case "report":
      report = i;
      break;
    case "print":
      return print();
    case "member":
      return popup(
        "Add member",
        field("Display name", "name") +
          select("Access", "role", ["Viewer", "Editor"]) +
          "<small>The new access key is displayed once.</small>",
        (d) => commit("member", d),
      );
    case "revoke":
      return confirmAction(
        "Revoke access?",
        db.team[i].name + " will lose access and private chat history.",
        "revoke",
        { id: db.team[i].id },
      );
    case "disconnect":
      return confirmAction(
        "Disconnect " + (s === "AI" ? "Workers AI" : s) + "?",
        "Stops future calls from this app. Imported records stay in BLACK CRM. Revoke the credential separately at the provider if needed.",
        "connection",
        { provider: s, mode: "remove" },
      );
    case "provider":
      if (db.canConnect) return connectService(s);
      return popup(s, "<p>" + esc(help[s]) + "</p>");
    case "sync":
      return confirmAction(
        "Sync " + s + "?",
        help[s] + " This may trigger workflows.",
        "sync",
        { provider: s },
      );
    case "config":
      return confirmAction(
        "Update schedule?",
        s === "sync"
          ? "Change automatic provider sync. Imports may trigger active workflows."
          : "Change weekly report generation.",
        "config",
        { ...db.config, [s]: 1 - db.config[s] },
      );
    case "logout":
      return commit("logout");
    case "accountsCSV":
      return csv([
        ["Name", "Email", "Health", "Notes"],
        ...db.accounts.map((t) => [t.name, t.email, t.health ?? "", t.notes]),
      ]);
    case "import":
      return popup(
        "Import new accounts",
        '<p>Name,Email,Health,Notes · Up to 200 rows. Creates new records and triggers workflows.</p><input required name="file" type="file" accept=".csv">',
        async (d) => commit("import", { rows: parseCSV(await d.file.text()) }),
        "Import",
      );
    case "payments":
      return csv([
        ["Date", "Source", "Reference", "Net USD"],
        ...db.payments.map((t) => [t.day, t.source, t.memo, t.cents / 100]),
      ]);
    case "csv":
      return csv([
        ["Task", "Status", "Account", "Priority", "Due"],
        ...db.tasks.map((t) => [
          t.name,
          t.status,
          db.accounts.find((v) => v.id === t.account)?.name || "",
          t.priority,
          t.due || "",
        ]),
      ]);
    case "reportsCSV":
      return csv([
        [
          "Report",
          "Time",
          "Accounts",
          "Risk",
          "Total cents",
          "Last 30 days cents",
        ],
        ...db.reports.map((t) => {
          const s = JSON.parse(t.content);
          return [
            t.name,
            when(t.created),
            s.accounts,
            s.risk,
            s.totalCents,
            s.last30Cents,
          ];
        }),
      ]);
    default:
      return;
  }
  render();
}
function parseCSV(raw) {
  let rows = [],
    row = [],
    v = "",
    quote = false;
  raw = raw.replace(/\r\n/g, "\n").trim() + "\n";
  for (let i = 0; i < raw.length; i++) {
    let c = raw[i];
    if (c === '"') {
      if (quote && raw[i + 1] === '"') {
        v += c;
        i++;
      } else quote = !quote;
    } else if (!quote && (c === "," || c === "\n")) {
      row.push(v);
      v = "";
      if (c === "\n") {
        rows.push(row);
        row = [];
      }
    } else v += c;
  }
  if (
    quote ||
    rows.shift()?.join(",").toLowerCase() !== "name,email,health,notes"
  )
    throw Error("Use the accounts CSV header.");
  return rows;
}
document.onclick = (e) => {
  let t = e.target.closest("[data-a]");
  if (t) guard(() => action(t.dataset.a));
};
app.onsubmit = (e) => {
  e.preventDefault();
  const f = e.target;
  guard(() =>
    f.id === "login"
      ? commit("login", { key: f.key.value })
      : commit("ask", { q: f.querySelector("textarea").value }),
  );
};
document.oninput = (e) => {
  if (e.target.matches(".find")) {
    query = e.target.value;
    $("#tasktable").outerHTML = taskTable();
    refresh();
  }
};
document.onkeydown = (e) => {
  if (!db) return;
  if ((e.metaKey || e.ctrlKey) && ["k", "j"].includes(e.key)) {
    e.preventDefault();
    guard(() => action(e.key === "k" ? "search" : "go:3"));
  }
  if (e.key === "Enter" && e.target.closest("#ask") && !e.shiftKey) {
    e.preventDefault();
    $("#ask").requestSubmit();
  }
};
window.onhashchange = route;
route();
if (location.protocol === "file:")
  login("Open Start BLACK CRM.command, then visit http://127.0.0.1:8789");
else guard(load);

function accountView(record) {
  const a = db.accounts.find((t) => t.id === record.id);
  if (!a) return;
  const i = db.accounts.indexOf(a),
    belongs = (t) => t.account === a.id;
  const payments = db.payments.filter(belongs),
    deals = db.deals.filter(belongs),
    tasks = db.tasks.filter(belongs),
    contacts = db.contacts.filter(belongs);
  const section = (title, body, button = "") =>
    '<div class="detail-block">' +
    head(title, button) +
    (body || "<small>No entries yet</small>") +
    "</div>";
  const entry = (name, hint, act, icon) =>
    B(
      "<span>" + esc(name) + "<small>" + esc(hint) + "</small></span>",
      act,
      icon,
      "line",
    );
  popup(
    a.name,
    '<div class="record">' +
      head(
        esc(a.email || a.source),
        pill(
          "Health " + (a.health ?? "—"),
          a.health === null ? "" : a.health < 60 ? "red" : "green",
        ) + control("Edit", "editaccount:" + i, "pencil"),
      ) +
      "<p>" +
      esc(a.notes) +
      '</p><div class="row summaryline"><div><small>Net payments</small><strong>' +
      usd(payments.reduce((n, t) => n + t.cents, 0)) +
      "</strong></div>" +
      control("Payment", "payment:" + i, "plus") +
      "</div>" +
      '<div class="two"><div>' +
      section(
        "People",
        contacts
          .map((c) =>
            entry(
              c.name,
              [c.position, c.phone, c.email].filter(Boolean).join(" · "),
              "contact:" + db.contacts.indexOf(c),
              "user-round",
            ),
          )
          .join(""),
        control("Contact", "newcontact:" + i, "plus"),
      ) +
      section(
        "Deals",
        deals
          .map((t) =>
            entry(
              t.name,
              t.stage + " · " + usd(t.cents),
              "deal:" + db.deals.indexOf(t),
              "briefcase-business",
            ),
          )
          .join(""),
        control("Deal", "accountdeal:" + i, "plus"),
      ) +
      section(
        "Follow-ups",
        tasks
          .map((t) =>
            entry(
              t.name,
              t.status + " · " + (t.due || "No date"),
              "edittask:" + db.tasks.indexOf(t),
              "calendar-days",
            ),
          )
          .join(""),
        control("Task", "accounttask:" + i, "plus"),
      ) +
      "</div><div>" +
      section(
        "Activity",
        db.activity
          .filter(belongs)
          .map(
            (t) =>
              '<div class="event">' +
              pill(t.kind, "purple") +
              "<p>" +
              esc(t.body) +
              "</p><small>" +
              esc(t.author) +
              " · " +
              when(t.created) +
              "</small></div>",
          )
          .join(""),
        control("Log", "activity:" + i, "plus"),
      ) +
      section(
        "Payment history",
        payments
          .map(
            (t) =>
              '<p class="row">' +
              esc(t.day) +
              "<b>" +
              usd(t.cents) +
              "</b></p>",
          )
          .join(""),
      ) +
      "</div></div></div>",
  );
}
app.ondragstart = (e) => {
  const card = e.target.closest(".deal");
  if (!card || !write) return;
  dragDeal = db.deals[Number(card.dataset.a.split(":")[1])];
  e.dataTransfer.effectAllowed = "move";
  e.dataTransfer.setData("text/plain", dragDeal.name);
};
app.ondragover = (e) => {
  const lane = e.target.closest(".lane");
  if (!dragDeal || !lane) return;
  e.preventDefault();
  document
    .querySelectorAll(".lane")
    .forEach((t) => t.classList.toggle("drop", t === lane));
};
app.ondragend = () => {
  dragDeal = null;
  document.querySelectorAll(".drop").forEach((t) => t.classList.remove("drop"));
};
app.ondrop = (e) => {
  const stage = e.target.closest(".lane")?.dataset.stage;
  if (!dragDeal || !stage) return;
  e.preventDefault();
  const t = dragDeal;
  app.ondragend();
  if (t.stage !== stage) guard(() => commit("deal", { ...t, stage }));
};
