try {
  localStorage.removeItem("ui_theme");
  localStorage.removeItem("ui_mode");
  localStorage.removeItem("ui_blur");
} catch {}

const $ = (q) => document.querySelector(q),
  app = $("#app"),
  modal = $("dialog"),
  t = (k, v) => window.I18N.t(k, v);

const slugs = [
  "briefing",
  "insights",
  "metrics",
  "ask-black",
  "agents",
  "automations",
  "reports",
  "settings",
  "clients",
  "debtors",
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
const CURRENCIES = ["USD", "EUR", "GBP", "RUB", "KZT", "AED"];
const TEMPLATE_IDS = [
  "installments",
  "fashion",
  "auto_sales",
  "auto_service",
  "agency",
  "saas",
  "ecommerce",
  "blank",
];
const LP_TEMPLATES = [
  "installments",
  "fashion",
  "auto_sales",
  "auto_service",
  "agency",
  "saas",
];

const TEMPLATE_UI = {
  installments: {
    ru: { nav1: "Рассрочки", board: "Договоры рассрочки", newDeal: "Оформить рассрочку", newClient: "Добавить клиента", clients: "Клиенты", dealPh: "Например: iPhone 16 Pro · 12 мес." },
    en: { nav1: "Installments", board: "Installment contracts", newDeal: "New contract", newClient: "Add client", clients: "Clients", dealPh: "e.g. iPhone 16 Pro · 12 mo" },
  },
  fashion: {
    ru: { nav1: "Заказы", board: "Воронка заказов", newDeal: "Новый заказ", newClient: "Добавить покупателя", clients: "Покупатели", dealPh: "Например: Пальто шерсть S · СДЭК" },
    en: { nav1: "Orders", board: "Order board", newDeal: "New order", newClient: "Add buyer", clients: "Buyers", dealPh: "e.g. Wool Coat S · Express" },
  },
  auto_sales: {
    ru: { nav1: "Авто и сделки", board: "Продажи автомобилей", newDeal: "Добавить авто-сделку", newClient: "Добавить покупателя", clients: "Покупатели", dealPh: "Например: Toyota Camry 2021" },
    en: { nav1: "Vehicles", board: "Vehicle sales pipeline", newDeal: "New vehicle deal", newClient: "Add buyer", clients: "Buyers", dealPh: "e.g. Toyota Camry 2021" },
  },
  auto_service: {
    ru: { nav1: "Заказ-наряды", board: "Посты и ремонт", newDeal: "Новый заказ-наряд", newClient: "Добавить автовладельца", clients: "Автовладельцы", dealPh: "Например: Audi Q7 · ТО + тормоза" },
    en: { nav1: "Repair orders", board: "Service bays", newDeal: "New repair order", newClient: "Add owner", clients: "Car owners", dealPh: "e.g. Audi Q7 · Service + brakes" },
  },
  agency: {
    ru: { nav1: "Проекты", board: "Воронка проектов", newDeal: "Новый проект", newClient: "Добавить клиента", clients: "Клиенты", dealPh: "Например: Редизайн сайта" },
    en: { nav1: "Projects", board: "Project pipeline", newDeal: "New project", newClient: "Add client", clients: "Clients", dealPh: "e.g. Website redesign" },
  },
  saas: {
    ru: { nav1: "Воронка", board: "B2B-воронка", newDeal: "Новая сделка", newClient: "Добавить аккаунт", clients: "Аккаунты", dealPh: "Например: Pro · 25 мест" },
    en: { nav1: "Pipeline", board: "Sales pipeline", newDeal: "New deal", newClient: "Add account", clients: "Accounts", dealPh: "e.g. Pro · 25 seats" },
  },
  ecommerce: {
    ru: { nav1: "Заказы", board: "Заказы магазина", newDeal: "Новый заказ", newClient: "Добавить покупателя", clients: "Покупатели", dealPh: "Например: Заказ #1042" },
    en: { nav1: "Orders", board: "Store orders", newDeal: "New order", newClient: "Add buyer", clients: "Buyers", dealPh: "e.g. Order #1042" },
  },
  blank: {
    ru: { nav1: "Сделки и задачи", board: "Воронка сделок", newDeal: "Добавить сделку", newClient: "Добавить клиента", clients: "Клиенты", dealPh: "Название сделки" },
    en: { nav1: "Deals & Tasks", board: "Sales pipeline", newDeal: "Add deal", newClient: "Add client", clients: "Clients", dealPh: "Deal name" },
  },
};
const tu = (k) => {
  const custom = db?.workspace?.cfg?.labels?.[k];
  if (custom) return custom;
  const tpl = db?.workspace?.template || "blank";
  const lang = I18N.get() === "ru" ? "ru" : "en";
  return TEMPLATE_UI[tpl]?.[lang]?.[k] || TEMPLATE_UI.blank[lang][k];
};
const useHealth = () => db?.workspace?.cfg?.use_health !== false;
const memberName = (id) =>
  id ? db?.members?.find((m) => m.id === id)?.name || "" : "";
const memberOpts = () => [
  ["", "Без ответственного"],
  ...(db?.members || []).map((m) => [m.id, m.name]),
];
let dealFilter = "all",
  clientAssignee = "all",
  clientFieldFilters = {};
const pageName = (i) =>
  i === 8
    ? tu("clients")
    : i === 9
      ? isInstallmentMode()
        ? t("inst_debtors").split(" ")[0]
        : t("at_risk")
      : i === 1 && db
        ? tu("nav1")
        : t("nav_" + i);
const esc = (v) =>
  String(v ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
const num = (n) =>
  Number(n).toLocaleString(I18N.get() === "ru" ? "ru-RU" : "en-US", {
    maximumFractionDigits: 2,
  });
const money = (cents, cur = db?.workspace?.currency || "USD") =>
  I18N.money(cents, cur);
const usd = (cents, cur) => money(cents, cur);

const I = (name, size = 16) =>
  window.ICONS?.[name]
    ? `<svg class="ico" viewBox="0 0 24 24" width="${size}" height="${size}" fill="none" aria-hidden="true">${window.ICONS[name]}</svg>`
    : `<i data-lucide="${name}" width="${size}" height="${size}"></i>`;
const B = (text, action, icon = "", cls = "", title = "") =>
  `<button type="button" class="${cls}" data-a="${action}" ${title ? 'title="' + esc(title) + '" aria-label="' + esc(title) + '"' : ""}>${icon ? I(icon) : ""}${text}</button>`;
const link = (a, title = "Details") => B("", a, "arrow-up-right", "square", title);
const head = (title, a = "", sub = "") =>
  `<div class="row"><div><h3>${title}</h3>${sub ? `<small>${sub}</small>` : ""}</div><div class="tools">${a}</div></div>`;
const card = (title, body, a = "", sub = "", cls = "") =>
  `<section class="${cls}">${title ? head(title, a, sub) : ""}${body}</section>`;
const pill = (v, c = "") =>
  `<span class="pill ${c || { Done: "green", Running: "purple", Pending: "orange", Failed: "red", Risk: "red", Rejected: "red", Ready: "green", Live: "green" }[v] || ""}">${esc(v)}</span>`;
const toggle = (on, a) =>
  B("", a, "", "switch " + (on ? "on" : ""), on ? "Disable" : "Enable");
const avatar = () =>
  `<span class="avatar">${esc(
    (db?.name || "?")
      .split(" ")
      .map((s) => s[0] || "")
      .join("")
      .slice(0, 2)
      .toUpperCase(),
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
const langSwitch = () => "";

let timer;
function toast(text) {
  $("#toast").textContent = text;
  clearTimeout(timer);
  timer = setTimeout(() => ($("#toast").textContent = ""), 3200);
}

function popup(title, body, cb, ok = t("save")) {
  modal.innerHTML =
    head(esc(title), B("", "close", "x", "square", t("close"))) +
    (cb
      ? `<form>${body}<button class="dark">${esc(ok)}</button></form>`
      : body);
  modal.showModal();
  modal.scrollTop = 0;
  refresh();
  if (cb)
    modal.querySelector("form").onsubmit = (e) => {
      e.preventDefault();
      const form = e.target;
      const data = Object.fromEntries(new FormData(form));
      form.querySelectorAll('input[type="checkbox"]').forEach((el) => {
        data[el.name] = el.checked;
      });
      modal.close();
      guard(() => cb(data, form));
    };
}

function download(name, data) {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([data]));
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}
function csv(data) {
  download(
    "black-crm.csv",
    data
      .map((row) =>
        row
          .map(
            (v) =>
              '"' +
              String(v ?? "")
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
  jobFilter = "All",
  payQuery = "",
  payMode = "actual",
  schedFilter = "unpaid",
  profitMode = "cash",
  lpPreset = "installments",
  dragDeal = null,
  authMode = "landing",
  signupTpl = "installments",
  inviteToken = location.pathname.startsWith("/invite/")
    ? location.pathname.slice(8).split("/")[0]
    : "",
  inviteInfo = null;

let db,
  owner,
  write,
  page = 0,
  expanded = window.innerWidth > 900,
  days = 30,
  day = 0,
  rule = 0,
  report = 0,
  chat = 0,
  query = "",
  busy = false;

const today = (ago = 0) =>
  new Date(Date.now() - ago * 86400000).toISOString().slice(0, 10);
const when = (ts) =>
  new Date(ts * 1000).toLocaleString(I18N.get() === "ru" ? "ru-RU" : "en-US");
const stLabel = (s) => t("st_" + s);
const actLabel = (a) => t("act_" + a);
const statusPill = (s) =>
  pill(
    stLabel(s),
    { Pending: "orange", Queued: "blue", Running: "purple", Done: "green", Failed: "red", Rejected: "red" }[s] || "",
  );
const control = (txt, a, i, c = "") => (write ? B(txt, a, i, c) : "");
const admin = (...args) => (owner ? B(...args) : "");
const stagesList = () => db?.workspace?.stages || [];
const stageById = (id) =>
  stagesList().find((s) => s.id === id) || {
    id,
    name: id,
    kind: "open",
    color: "purple",
  };
const fieldDefs = (entity) => db?.workspace?.fields?.[entity] || [];

function templateCards(selected) {
  return `<div class="tpl-grid">${TEMPLATE_IDS.map((id) =>
    B(
      `<b>${esc(t("tpl_" + id))}</b><small>${esc(t("tpl_" + id + "_desc"))}</small>`,
      "picktpl:" + id,
      "",
      "tpl-card" + (selected === id ? " chosen" : ""),
    ),
  ).join("")}</div>`;
}

function showInvite(message = "") {
  db = null;
  modal.close();
  if (!inviteInfo) {
    app.innerHTML = `<div class="login"><section class="auth-wide"><div class="auth-top"><img src="/black.svg" width="42" alt="BLACK">${langSwitch()}</div><h1>${esc(t("invite_title"))}</h1><p id="error">${esc(message || t("invite_invalid"))}</p>${B(esc(t("sign_in")), "clearinvite", "arrow-right", "dark")}</section></div>`;
    refresh();
    return;
  }
  app.innerHTML = `<div class="login"><section class="auth-wide"><div class="auth-top"><img src="/black.svg" width="42" alt="BLACK">${langSwitch()}</div><h1>${esc(inviteInfo.isPartner ? "Приглашение партнёру" : t("invite_title"))}</h1><p>${esc(t("invite_sub", { workspace: inviteInfo.workspaceName, role: t("role_" + inviteInfo.role) || inviteInfo.role }))}</p><form id="inviteForm">${inviteInfo.isPartner ? field(t("email"), "email", "", "email", 'autocomplete="email"') : field(t("email"), "email", inviteInfo.email, "email", "disabled")}${field(t("your_name"), "name", "", "text", 'maxlength="60"')}${field(t("password"), "password", "", "password", 'minlength="8" maxlength="128" autocomplete="new-password"')}<button class="dark">${esc(t("invite_accept"))} ${I("arrow-right")}</button></form><p id="error">${esc(message)}</p><small>${esc(t("invite_login_hint"))}</small>${B(esc(t("sign_in")), "authmode:login", "", "plain")}</section></div>`;
  refresh();
}

function empty(text, action = "") {
  return `<div class="empty">${I("layers", 26)}<p>${text}</p>${action}</div>`;
}
function lpPreviewData(id, ru) {
  const data = {
    installments: {
      ws: ru ? "Рассрочка Про" : "Installments Desk",
      cur: ru ? "₽" : "$",
      metrics: ru
        ? [["Портфель", "4 820 000 ₽"], ["Активных", "64"], ["Просрочка", "2"]]
        : [["Portfolio", "$84,200"], ["Active plans", "64"], ["Overdue", "2"]],
      lanes: ru
        ? [
            ["Заявка", "2", [["iPhone 16 Pro", "12 мес. · взнос 20 000 ₽", "129 000 ₽"], ["Спальня Nordic", "6 мес. · поручитель", "185 000 ₽"]]],
            ["Выплачивает", "3", [["MacBook Air M3", "Платёж 14 янв.", "118 000 ₽"], ["Диван Oslo", "Платёж 18 янв.", "94 000 ₽"]]],
            ["Закрыта", "1", [["Samsung S24", "Оплачено полностью", "89 000 ₽"]]],
          ]
        : [
            ["Application", "2", [["iPhone 16 Pro", "12 mo · $200 down", "$1,290"], ["Sofa Nordic", "6 mo · guarantor", "$1,850"]]],
            ["Paying", "3", [["MacBook Air M3", "Due Jan 14", "$1,180"], ["Dining Set", "Due Jan 18", "$940"]]],
            ["Paid off", "1", [["Galaxy S24", "Settled in full", "$890"]]],
          ],
    },
    fashion: {
      ws: ru ? "Бутик Lumiere" : "Lumiere Apparel",
      cur: ru ? "₽" : "$",
      metrics: ru
        ? [["За 30 дней", "940 500 ₽"], ["Заказы", "118"], ["Повторных", "41%"]]
        : [["30d sales", "$18,900"], ["Orders", "118"], ["Repeat", "41%"]],
      lanes: ru
        ? [
            ["Запрос", "2", [["Пальто шерсть S", "Instagram · Москва", "16 900 ₽"], ["Набор ухода SPF", "Telegram · СПб", "6 400 ₽"]]],
            ["Сборка", "2", [["Кроссовки Runner", "СДЭК · 42 размер", "12 500 ₽"], ["Платье Linen", "Постоянный клиент", "14 200 ₽"]]],
            ["Выкуплен", "1", [["Сыворотка C+", "Оплачено картой", "4 900 ₽"]]],
          ]
        : [
            ["Inquiry", "2", [["Wool Coat S", "Instagram · NYC", "$220"], ["SPF Skincare Set", "WhatsApp · LA", "$86"]]],
            ["Packing", "2", [["Runner 42", "Express courier", "$165"], ["Linen Dress", "Repeat buyer", "$180"]]],
            ["Delivered", "1", [["Vitamin C Serum", "Paid online", "$64"]]],
          ],
    },
    auto_sales: {
      ws: ru ? "Автомаркет" : "Apex Motors",
      cur: ru ? "₽" : "$",
      metrics: ru
        ? [["В сделках", "14.2M ₽"], ["Осмотров", "9"], ["Продано", "4"]]
        : [["Open value", "$214,000"], ["Viewings", "9"], ["Sold", "4"]],
      lanes: ru
        ? [
            ["Заявка", "2", [["Toyota Camry 2021", "42 тыс. км · наличные", "2 850 000 ₽"], ["BMW X3 2020", "Рассрочка · трейд-ин", "3 690 000 ₽"]]],
            ["Задаток", "1", [["Kia K5 2022", "VIN проверен · 50k задаток", "2 490 000 ₽"]]],
            ["Продано", "1", [["Hyundai Tucson", "Выдано 28 дек.", "2 920 000 ₽"]]],
          ]
        : [
            ["Lead", "2", [["Toyota Camry '21", "26k mi · cash", "$28,500"], ["BMW X3 '20", "Finance · trade-in", "$36,900"]]],
            ["Deposit", "1", [["Kia K5 '22", "VIN cleared · $1k hold", "$24,900"]]],
            ["Sold", "1", [["Hyundai Tucson", "Delivered Dec 28", "$29,200"]]],
          ],
    },
    auto_service: {
      ws: ru ? "Гараж №1" : "Garage One",
      cur: ru ? "₽" : "$",
      metrics: ru
        ? [["В работе", "7 авто"], ["Выручка", "680 000 ₽"], ["ТО в янв.", "19"]]
        : [["In bay", "7 cars"], ["30d revenue", "$14,800"], ["Service due", "19"]],
      lanes: ru
        ? [
            ["Диагностика", "2", [["Audi Q7 · A777AA", "Подвеска · 118k км", "24 000 ₽"], ["VW Polo · E412KX", "Ошибка двигателя", "8 500 ₽"]]],
            ["В работе", "2", [["Mercedes E200", "Запчасти пришли", "46 000 ₽"], ["Skoda Octavia", "ТО-60 + тормоза", "31 000 ₽"]]],
            ["Готово", "1", [["Lexus RX350", "Ожидает выдачи", "52 000 ₽"]]],
          ]
        : [
            ["Diagnostics", "2", [["Audi Q7 · K92-AX", "Suspension · 73k mi", "$640"], ["VW Golf · B41-TZ", "Check engine scan", "$180"]]],
            ["In repair", "2", [["Mercedes E200", "Parts arrived", "$1,250"], ["Skoda Octavia", "Service + brakes", "$820"]]],
            ["Ready", "1", [["Lexus RX350", "Waiting pickup", "$1,140"]]],
          ],
    },
    agency: {
      ws: ru ? "Студия Форма" : "Forma Studio",
      cur: ru ? "₽" : "$",
      metrics: ru
        ? [["В работе", "2.1M ₽"], ["Проекты", "11"], ["Ретейнеры", "6"]]
        : [["Pipeline", "$46,500"], ["Projects", "11"], ["Retainers", "6"]],
      lanes: ru
        ? [
            ["Бриф", "2", [["Редизайн сайта", "Проект · финтех", "420 000 ₽"], ["Таргет + CRM", "Ретейнер · 3 мес.", "180 000 ₽"]]],
            ["Договор", "1", [["Брендбук Loft", "Согласование счёта", "350 000 ₽"]]],
            ["Успех", "1", [["Запуск e-com", "Предоплата 50%", "540 000 ₽"]]],
          ]
        : [
            ["Discovery", "2", [["Web redesign", "Project · fintech", "$14,000"], ["Growth retainer", "3 mo · paid ads", "$6,500"]]],
            ["Contract", "1", [["Brand system", "Invoice review", "$9,800"]]],
            ["Won", "1", [["Store launch", "50% deposit paid", "$16,200"]]],
          ],
    },
    saas: {
      ws: "Metric Cloud",
      cur: "$",
      metrics: [["MRR", "$48,200"], ["Accounts", "32"], ["Health", "94"]],
      lanes: [
        ["Demo", "2", [["Aster Works", "Pro · 25 seats", "$1,900/mo"], ["Vela Labs", "Enterprise · Annual", "$4,800/mo"]]],
        ["Trial", "2", [["Orbit Supply", "Day 9 of 14", "$950/mo"], ["Tideway", "Security review", "$2,400/mo"]]],
        ["Won", "1", [["Cedar Data", "Annual invoice", "$11,400"]]],
      ],
    },
  };
  return data[id] || data.installments;
}

function lpSpark(id) {
  const series = {
    installments: [38, 44, 52, 49, 63, 71, 68, 84, 79, 92],
    fashion: [28, 56, 42, 68, 51, 79, 64, 73, 88, 95],
    auto_sales: [45, 30, 62, 55, 80, 48, 70, 86, 60, 91],
    auto_service: [50, 58, 54, 65, 62, 74, 70, 78, 84, 89],
    agency: [32, 40, 38, 60, 56, 72, 69, 82, 85, 90],
    saas: [22, 31, 39, 48, 56, 64, 73, 80, 88, 96],
  }[id] || [35, 45, 55, 60, 72, 78, 85, 90];
  const w = 100, h = 24, step = w / (series.length - 1);
  const pts = series.map((v, i) => `${(i * step).toFixed(1)},${(h - 2 - (v / 100) * (h - 5)).toFixed(1)}`);
  const area = `M0,${h} L${pts.join(" L")} L${w},${h} Z`;
  return `<svg class="lp-spark" viewBox="0 0 ${w} ${h}" preserveAspectRatio="none" aria-hidden="true">
    <path d="${area}" fill="#111318" fill-opacity=".06"/>
    <polyline points="${pts.join(" ")}" fill="none" stroke="#111318" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/>
  </svg>`;
}

function lpWinFoot(id) {
  return (
    {
      installments: "Калькулятор без % · График платежей · Напоминания WhatsApp · Договор PDF",
      fashion: "Каналы продаж · Размеры и артикулы · Повторные клиенты · Доставка",
      auto_sales: "VIN и пробег · Задаток и трейд-ин · Тип оплаты · Быстрые статусы",
      auto_service: "Госномер / VIN · Запчасти · Статус ремонта · Следующее ТО",
      agency: "Бриф и КП · Договоры и ретейнеры · Команда · Отчёты PDF",
      saas: "Демо и триал · Места и тарифы · Рейтинг клиентов · Роли и доступ",
    }[id] || ""
  );
}

function landing() {
  db = null;
  modal.close();
  const ru = I18N.get() === "ru";
  const pv = lpPreviewData(lpPreset, ru);
  const laneDots = ["#7c7f8a", "#2563eb", "#16a34a"];
  const plans = [
    [t("lp_plan_free"), ru ? "0 ₽" : "$0", ru ? "1 бизнес · Ядро CRM" : "1 workspace · Core CRM", false],
    [t("lp_plan_pro"), (ru ? "1 900 ₽" : "$19") + t("lp_mo"), ru ? "5 мест · Правила и PDF" : "5 seats · Rules & PDF", true],
    [t("lp_plan_team"), (ru ? "4 900 ₽" : "$49") + t("lp_mo"), ru ? "Безлимит · AI и API" : "Unlimited · AI & API", false],
  ];
  app.innerHTML = `<div class="lp">
    <div class="lp-top-wrap">
      <header class="lp-top">
        <div class="lp-brand"><img src="/black.svg" width="26" alt="BLACK"><span>BLACK CRM</span></div>
        <div class="tools">${langSwitch()}${B(esc(t("lp_cta_login")), "authmode:login", "", "lp-ghost")}${B(esc(t("lp_cta_start")), "authmode:signup", "", "lp-primary")}</div>
      </header>
    </div>

    <div class="lp-body">
      <div class="lp-main">
        <div class="lp-left">
          <div class="lp-copy">
            <h1>${esc(t("lp_title"))}</h1>
            <p>${esc(t("lp_sub"))}</p>
            <div class="lp-ctas">${B(esc(t("lp_cta_start")), "starttpl:" + lpPreset, "", "lp-primary lp-lg")}${B(esc(t("lp_cta_login")), "authmode:login", "", "lp-outline lp-lg")}</div>
          </div>

          <div class="lp-niche-tabs" role="tablist">
            ${LP_TEMPLATES.map((id) =>
              B(
                esc(t("tpl_" + id)),
                "lppreset:" + id,
                "",
                id === lpPreset ? "active" : "",
              ),
            ).join("")}
          </div>

          <div class="lp-steps">
            <div><span class="num">01</span><b>${esc(t("lp_step1_t"))}</b><small>${esc(t("lp_step1_d"))}</small></div>
            <div><span class="num">02</span><b>${esc(t("lp_step2_t"))}</b><small>${esc(t("lp_step2_d"))}</small></div>
            <div><span class="num">03</span><b>${esc(t("lp_step3_t"))}</b><small>${esc(t("lp_step3_d"))}</small></div>
          </div>
        </div>

        <div class="lp-win" aria-label="Workspace preview">
          <div class="lp-chrome">
            <div class="lp-dots"><i></i><i></i><i></i></div>
            <div class="lp-addr"><span class="lp-dot"></span><b>${esc(pv.ws)}</b><span>/</span><small>${esc(t("tpl_" + lpPreset))}</small></div>
            ${B(esc(t("lp_use_tpl")), "starttpl:" + lpPreset, "", "lp-win-cta")}
          </div>
          <div class="lp-win-metrics">
            ${pv.metrics.map(([k, v], i) => `<div class="lp-m-cell"><div class="lp-m-top"><small>${esc(k)}</small>${i === 0 ? lpSpark(lpPreset) : ""}</div><b>${esc(v)}</b></div>`).join("")}
          </div>
          <div class="lp-win-board">
            ${pv.lanes
              .map(
                ([name, cnt, cards], li) => `<div class="lp-win-lane">
                  <div class="lp-win-lane-h"><span class="lp-lh-l"><i class="lp-ldot" style="background:${laneDots[li] || "#7c7f8a"}"></i>${esc(name)}</span><em>${esc(cnt)}</em></div>
                  ${cards
                    .map(
                      ([title, meta, amt], idx) =>
                        `<div class="lp-win-card" style="--d:${(li * 2 + idx) * 40}ms">
                          <b>${esc(title)}</b>
                          <small>${esc(meta)}</small>
                          <div class="lp-wc-foot"><strong>${esc(amt)}</strong><span class="lp-wc-bar"><i style="width:${li === 2 ? 100 : li === 1 ? (idx === 0 ? 66 : 50) : 20}%"></i></span></div>
                        </div>`,
                    )
                    .join("")}
                </div>`,
              )
              .join("")}
          </div>
          <div class="lp-win-foot">${esc(lpWinFoot(lpPreset))}</div>
        </div>
      </div>
    </div>

    <div class="lp-bar-wrap">
      <footer class="lp-bar">
        <div class="lp-bar-plans">
          ${plans
            .map(
              ([n, price, desc, feat]) =>
                `<button type="button" class="lp-tier ${feat ? "featured" : ""}" data-a="starttpl:${esc(lpPreset)}"><span><b>${esc(n)}</b><small>${esc(desc)}</small></span><em>${esc(price)}</em></button>`,
            )
            .join("")}
        </div>
        <div class="lp-bar-meta">
          <span>${esc(t("lp_plan_note"))}</span>
          <small>${esc(t("lp_meta_left"))}</small>
        </div>
      </footer>
    </div>
  </div>`;
  refresh();
}

let authProvidersState = {
  sms: false,
  telegram: false,
  yandex: false,
  vk: false,
  google: false,
  apple: false,
  tribute: false,
  tributeProUrl: "",
  tributeTeamUrl: "",
};
let otpState = { phone: "", channel: "sms", sent: false };

function formatLoginId(v) {
  const s = String(v || "");
  if (s.startsWith("phone:+7") && s.length === 18) {
    const d = s.slice(8);
    return `+7 (${d.slice(0, 3)}) ${d.slice(3, 6)}-${d.slice(6, 8)}-${d.slice(8, 10)}`;
  }
  return s;
}

function openLegalDoc(kind) {
  const isPrivacy = kind === "privacy";
  popup(
    isPrivacy
      ? "Политика конфиденциальности (152-ФЗ)"
      : "Пользовательское соглашение / Оферта",
    isPrivacy
      ? `<div class="legal-txt">
          <p><b>Оператор персональных данных:</b> укажите наименование компании / ИП, ИНН, ОГРН и контактный email перед приёмом реальных клиентов.</p>
          <p><b>Какие данные обрабатываются:</b> имя, номер телефона или email, название бизнеса, а также данные клиентов и сделок, которые вы самостоятельно загружаете в CRM.</p>
          <p><b>Цели обработки:</b> регистрация и авторизация в сервисе, работа изолированного рабочего пространства, отправка сервисных уведомлений и напоминаний по вашему запросу.</p>
          <p><b>Хранение и защита:</b> пароли хранятся в виде криптографического хеша PBKDF2-SHA256, доступ изолирован по workspace, сессии передаются через HttpOnly-cookie по HTTPS.</p>
          <p><b>Права пользователя:</b> вы вправе запросить выгрузку, исправление или удаление своих персональных данных в любое время через поддержку оператора.</p>
        </div>`
      : `<div class="legal-txt">
          <p><b>Сервис:</b> BLACK CRM — облачная система учёта клиентов, сделок и оплат (SaaS).</p>
          <p><b>Реквизиты поставщика:</b> заполните ИНН, ОГРН, адрес и email поддержки перед запуском платных подписок.</p>
          <p><b>Регистрация и доступ:</b> пользователь обязуется указывать достоверные данные и сохранять конфиденциальность пароля или кода подтверждения.</p>
          <p><b>Ответственность за данные клиентов:</b> владелец рабочего пространства самостоятельно отвечает за наличие согласий своих клиентов на обработку ПДн и отправку сообщений в WhatsApp / SMS.</p>
          <p><b>Тарифы и возврат:</b> базовый режим предоставляется бесплатно; платные функции (при их подключении) регулируются выбранным тарифом.</p>
        </div>`,
  );
}

function login(message = "") {
  if (inviteToken && inviteInfo && authMode === "invite") {
    showInvite(message);
    return;
  }
  if (!message && authMode === "landing") {
    landing();
    return;
  }
  if (authMode === "landing") authMode = "login";
  db = null;
  modal.close();
  const isSignup = authMode === "signup";
  const isOtp = authMode === "otp";
  const oauthBlock = isOtp
    ? ""
    : `<div class="auth-sep"><span>или войдите через</span></div>
       <div class="auth-oauth">
         <button type="button" class="oauth-btn oauth-google" data-a="oauth:google"><span class="oa-badge"><svg viewBox="0 0 24 24" width="14" height="14" aria-hidden="true"><path fill="#4285F4" d="M21.8 12.2c0-.7-.1-1.4-.2-2H12v3.8h5.5a4.7 4.7 0 0 1-2 3.1v2.6h3.2c1.9-1.8 3.1-4.4 3.1-7.5z"/><path fill="#34A853" d="M12 22c2.8 0 5.1-.9 6.8-2.4l-3.2-2.6c-.9.6-2.1 1-3.6 1-2.8 0-5.1-1.9-6-4.4H2.7v2.7A10 10 0 0 0 12 22z"/><path fill="#FBBC05" d="M6 13.6a6 6 0 0 1 0-3.2V7.7H2.7a10 10 0 0 0 0 8.6L6 13.6z"/><path fill="#EA4335" d="M12 6c1.5 0 2.9.5 4 1.5l3-3A10 10 0 0 0 2.7 7.7L6 10.4C6.9 7.9 9.2 6 12 6z"/></svg></span>Google${authProvidersState.google ? "" : " <em>скоро</em>"}</button>
         <button type="button" class="oauth-btn oauth-apple" data-a="oauth:apple"><span class="oa-badge"><svg viewBox="0 0 24 24" width="14" height="14" fill="currentColor" aria-hidden="true"><path d="M16.4 12.7c0-2 1.6-3 1.7-3.1-.9-1.4-2.4-1.6-2.9-1.6-1.2-.1-2.4.7-3 .7-.6 0-1.6-.7-2.6-.7-1.3 0-2.6.8-3.3 2-1.4 2.4-.4 6 1 8 .7.9 1.5 2 2.5 2 1 0 1.4-.6 2.6-.6 1.2 0 1.5.6 2.6.6 1.1 0 1.8-1 2.4-1.9.8-1.1 1.1-2.2 1.1-2.3 0 0-2.1-.8-2.1-3zM14.4 6.6c.6-.7 1-1.7.9-2.6-.8 0-1.9.6-2.5 1.3-.5.6-1 1.6-.9 2.5.9.1 1.9-.5 2.5-1.2z"/></svg></span>Apple${authProvidersState.apple ? "" : " <em>скоро</em>"}</button>
         <button type="button" class="oauth-btn oauth-ya" data-a="oauth:yandex"><span class="oa-badge">Я</span>Яндекс ID${authProvidersState.yandex ? "" : " <em>скоро</em>"}</button>
         <button type="button" class="oauth-btn oauth-vk" data-a="oauth:vk"><span class="oa-badge">VK</span>VK ID${authProvidersState.vk ? "" : " <em>скоро</em>"}</button>
       </div>`;
  const consentHtml = `<label class="auth-consent"><input type="checkbox" name="consent" required><span>Я даю согласие на обработку персональных данных (152-ФЗ / GDPR) и принимаю <button type="button" class="link-btn" data-a="legal:privacy">Политику конфиденциальности</button> и <button type="button" class="link-btn" data-a="legal:terms">Оферту</button>.</span></label>`;
  const pwField = (label, name, ac) =>
    `<label>${esc(label)}<span class="pw-wrap"><input name="${name}" type="password" autocomplete="${ac}" ${ac === "new-password" ? 'minlength="8" maxlength="128"' : ""} required><button type="button" class="pw-eye" data-a="togglepw" aria-label="Показать пароль">${I("eye", 16)}</button></span></label>`;
  const formHtml = isSignup
    ? `<form id="signup">${field(t("your_name"), "name", "", "text", 'maxlength="60" placeholder="Например: Ислам"')}${field("Телефон (+7) или email", "email", "", "text", 'autocomplete="username" placeholder="+7 999 123-45-67 или you@company.ru"')}${pwField(t("password"), "password", "new-password")}${field(t("business_name"), "workspaceName", "", "text", 'maxlength="80" placeholder="Название компании или магазина"')}${select(t("currency"), "currency", CURRENCIES, "RUB")}<label>${esc(t("template"))}</label>${templateCards(signupTpl)}${consentHtml}<button class="dark">${esc(t("create_workspace"))} ${I("arrow-right")}</button></form>`
    : isOtp
      ? `<form id="otpForm">
          <div class="auth-ch">
            <button type="button" data-a="otpch:sms" class="${otpState.channel === "sms" ? "active" : ""}">SMS-код${authProvidersState.sms ? "" : " · нет ключа"}</button>
            <button type="button" data-a="otpch:telegram" class="${otpState.channel === "telegram" ? "active" : ""}">Telegram${authProvidersState.telegram ? "" : " · нет ключа"}</button>
          </div>
          ${!authProvidersState[otpState.channel] ? `<small class="auth-hint">${otpState.channel === "sms" ? "Для реальной отправки SMS добавьте секрет <b>SMSRU_API_KEY</b> в Cloudflare Worker." : "Для отправки в Telegram добавьте секрет <b>TELEGRAM_GATEWAY_TOKEN</b> в Cloudflare Worker."}</small>` : ""}
          ${field("Российский телефон (+7)", "phone", otpState.phone, "tel", 'autocomplete="tel" placeholder="+7 999 123-45-67"')}
          ${
            otpState.sent
              ? `${field("Код из 6 цифр", "code", "", "text", 'inputmode="numeric" maxlength="6" autocomplete="one-time-code" placeholder="123456"')}${consentHtml}<div class="tools"><button type="submit" class="dark">Войти по коду ${I("arrow-right")}</button><button type="button" data-a="otpreset">Другой номер</button></div>`
              : `<button type="submit" class="dark">Получить код ${I("arrow-right")}</button>`
          }
        </form>`
      : `<form id="login">${field("Телефон (+7) или email", "email", "", "text", 'autocomplete="username" placeholder="+7 999 123-45-67 или you@company.ru"')}${pwField(t("password"), "password", "current-password")}<button class="dark">${esc(t("sign_in"))} ${I("arrow-right")}</button></form>`;

  app.innerHTML = `<div class="login"><section class="auth-wide ${isSignup ? "auth-signup" : ""}"><div class="auth-top"><div class="auth-brand"><img src="/black.svg" width="28" height="28" alt=""><span>BLACK CRM</span></div>${B(esc(t("back")), "authmode:landing", "arrow-left", "auth-back")}</div><p class="auth-sub">${esc(isSignup ? t("auth_sub_signup") : isOtp ? "Быстрый вход по коду на российский номер" : t("auth_sub_login"))}</p><div class="auth-tabs">${B("Войти", "authmode:login", "", authMode === "login" ? "active" : "")}${B("Регистрация", "authmode:signup", "", isSignup ? "active" : "")}${B("По коду", "authmode:otp", "", isOtp ? "active" : "")}</div>${formHtml}<p id="error">${esc(message)}</p>${oauthBlock}<div class="auth-legal-foot"><button type="button" class="link-btn" data-a="legal:privacy">Политика (152-ФЗ)</button><span>·</span><button type="button" class="link-btn" data-a="legal:terms">Оферта</button></div></section></div>`;
  refresh();
}

async function request(path, data, demo = db?.demo) {
  const isAuth =
    path === "login" ||
    path === "signup" ||
    path === "logout" ||
    path.startsWith("auth/") ||
    path.startsWith("invite/");
  const r = await fetch(
    "/api/" + (demo && !isAuth ? "demo/" : "") + path,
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
    if (path === "login" || path === "invite/accept")
      throw Error(I18N.err(x.error));
    login("");
    return null;
  }
  if (!r.ok) throw Error(I18N.err(x.error));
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

let builderAutoShown = "";
const CRM_MODULES = [
  ["briefing", "house", "Сводка", "Главный экран с цифрами и быстрыми действиями"],
  ["clients", "users", "Клиенты", "Карточки клиентов, контакты, импорт и экспорт"],
  ["deals", "sparkles", "Сделки и воронка", "Канбан-доска по этапам и задачи команды"],
  ["payments", "chart-column", "Оплаты и выручка", "Журнал поступлений, график по дням и CSV"],
  ["debtors", "triangle-alert", "Просрочки / Риски", "Контроль должников, обещаний оплаты и рисков"],
  ["installments", "circle-dollar-sign", "Рассрочка", "Калькулятор, график платежей, договора и WhatsApp"],
  ["reports", "folder-closed", "Отчёты", "Сводные отчёты и выгрузка данных"],
  ["automations", "workflow", "Автоматизация", "Правила, сценарии и напоминания клиентам"],
  ["agents", "bot", "Согласования", "Очередь проверок перед запуском правил"],
  ["ask", "message-circle", "AI-помощник", "Ответы и аналитика по вашей базе"],
];
const PAGE_MOD = {
  0: "briefing",
  1: "deals",
  2: "payments",
  3: "ask",
  4: "agents",
  5: "automations",
  6: "reports",
  8: "clients",
  9: "debtors",
};
const BUILDER_PRESETS = [
  ["min", "Минимум", ["briefing", "clients", "deals"]],
  ["sales", "Продажи и оплаты", ["briefing", "clients", "deals", "payments", "reports", "automations"]],
  ["inst", "С рассрочкой", ["briefing", "clients", "deals", "payments", "debtors", "installments", "automations", "reports"]],
  ["all", "Всё включено", CRM_MODULES.map((m) => m[0])],
];
const FIELD_CHIPS = [
  ["account", "phone", "Телефон", "text"],
  ["account", "city", "Город", "text"],
  ["account", "messenger", "WhatsApp / Telegram", "text"],
  ["account", "source", "Источник", "select", ["Instagram", "Telegram", "WhatsApp", "Сайт", "Рекомендация"]],
  ["deal", "product", "Товар / услуга", "text"],
  ["deal", "delivery", "Адрес доставки", "text"],
  ["deal", "vehicle", "Авто / госномер", "text"],
  ["deal", "months", "Срок (мес.)", "number"],
  ["deal", "next_due", "Дата платежа", "date"],
];
const hasMod = (id) => {
  const mods = db?.workspace?.cfg?.modules;
  return !Array.isArray(mods) || mods.includes(id);
};
const firstEnabledPage = () => {
  for (const p of [0, 8, 1, 2, 9, 6, 5, 4, 3]) {
    if (hasMod(PAGE_MOD[p])) return p;
  }
  return 7;
};

modal.addEventListener("close", () => modal.classList.remove("builder-dlg"));

async function load(demo = db?.demo || false) {
  let x = await request("state", undefined, demo);
  if (!x) return;
  I18N.set("ru");
  db = x;
  db.name = x.me.name;
  owner = x.me.role === "Owner";
  write = x.me.role !== "Viewer";
  if (page !== 7 && PAGE_MOD[page] && !hasMod(PAGE_MOD[page])) {
    page = firstEnabledPage();
  }
  render();
  if (
    !db.demo &&
    owner &&
    db.workspace.template === "blank" &&
    db.workspace.cfg?.builder_done === false &&
    builderAutoShown !== db.workspace.id &&
    !modal.open
  ) {
    builderAutoShown = db.workspace.id;
    openBuilder(true);
  }
}

async function commit(path, data = {}, after) {
  const result = await request(path, data);
  if (!result) return;
  if (path === "logout") {
    inviteToken = "";
    history.replaceState(null, "", "/");
    login();
    return;
  }
  if (path === "report") report = 0;
  if (path === "ask") chat = 0;
  await load();
  if (!db) return;
  if (result.url) {
    return popup(
      t("invite_created"),
      `<p>${esc(t("invite_once"))}</p><code id="invurl">${esc(result.url)}</code>${B(esc(t("copy_link")), "copylink", "copy", "dark")}`,
    );
  }
  if (after) after(result);
  if (!["login", "signup"].includes(path)) toast(t("updated"));
}

function go(i) {
  if (i !== 7 && PAGE_MOD[i] && !hasMod(PAGE_MOD[i])) i = firstEnabledPage();
  page = i;
  query = "";
  if (window.innerWidth <= 900) expanded = false;
  location.hash = slugs[i];
  render();
  window.scrollTo(0, 0);
}
function route() {
  page = Math.max(
    0,
    slugs.findIndex((n) => location.hash === "#" + n),
  );
  if (db) render();
}

function render() {
  const ru = I18N.get() === "ru";
  const inst = installmentStats();
  const isInst = isInstallmentMode();
  const navBtn = (label, act, ic, active = false, badge = 0, badgeCls = "") => {
    const tip = badge > 0 ? `${label} · ${badge}` : label;
    return `<button type="button" class="nav-it ${active ? "active" : ""}" data-a="${act}" data-tip="${esc(tip)}" aria-label="${esc(tip)}">${I(ic, 17)}${
      expanded
        ? `<span class="nav-txt">${esc(label)}</span>${badge > 0 ? `<em class="nav-badge ${badgeCls}">${badge}</em>` : ""}`
        : badge > 0
          ? `<i class="nav-dot ${badgeCls}"></i>`
          : ""
    }</button>`;
  };

  const mainGroup = [
    hasMod("briefing") ? navBtn(pageName(0), "go:0", icons[0], page === 0) : "",
    hasMod("clients") ? navBtn(tu("clients"), "go:8", "users", page === 8) : "",
    hasMod("deals") ? navBtn(pageName(1), "go:1", icons[1], page === 1) : "",
    hasMod("payments") ? navBtn(pageName(2), "go:2", icons[2], page === 2) : "",
    hasMod("debtors")
      ? isInstallmentMode()
        ? navBtn(pageName(9), "go:9", "calendar-clock", page === 9, inst.overdueRows.length, "red")
        : navBtn(pageName(9), "go:9", "triangle-alert", page === 9, risk().length, "red")
      : "",
    hasMod("reports") ? navBtn(pageName(6), "go:6", icons[6], page === 6) : "",
  ]
    .filter(Boolean)
    .join("");

  const toolsGroup = [
    isInst ? navBtn(t("calc_btn"), "opencalc", "circle-dollar-sign", false) : "",
    hasMod("automations") ? navBtn(pageName(5), "go:5", icons[5], page === 5) : "",
    hasMod("agents") ? navBtn(pageName(4), "go:4", icons[4], page === 4, pending().length, "orange") : "",
    hasMod("ask") ? navBtn(pageName(3), "go:3", icons[3], page === 3) : "",
  ]
    .filter(Boolean)
    .join("");

  const add = control(esc(tu("newClient")), "account", "plus", "dark"),
    pay = control(esc(t("record_payment")), "payment", "credit-card", "dark"),
    generate = control(esc(t("generate_report")), "generate", "file-plus", "dark");
  const actions = [
    add +
      B(esc(tu("clients")), "clients", "users") +
      B(esc(t("days_n", { n: days })), "range", "calendar-days"),
    control(esc(tu("newDeal")), "deal", "briefcase-business", "dark") +
      control(esc(t("new_task")), "task", "plus") +
      B(esc(t("export")), "csv", "download"),
    pay +
      B(esc(t("days_n", { n: days })), "range", "calendar-days") +
      B("CSV", "payments", "download"),
    "",
    admin(esc(t("process_queue")), "drain", "play", "dark") +
      B(esc(t("refresh")), "refresh", "refresh-cw"),
    admin(esc(t("auto_run_now")), "runauto", "play") +
      admin(esc(t("new_workflow")), "newrule", "plus", "dark"),
    generate + B(esc(t("download_csv")), "reportsCSV", "download"),
    (db.demo
      ? B(esc(t("reset_demo")), "resetdemo", "rotate-ccw")
      : B(esc(t("profile")), "profile", "user-round")) +
      B(esc(t("sign_out")), "logout", "log-out", "dark"),
    B(esc(t("export")), "accountsCSV", "download") +
      control(esc(t("import")), "import", "upload") +
      add,
    isInstallmentMode() ? B(esc(t("calc_btn")), "opencalc", "circle-dollar-sign") : "",
  ];
  const titles = [
    t("welcome", { name: db.name.split(" ")[0] }),
    pageName(1),
    t("revenue_analytics"),
    pageName(3),
    pageName(4),
    pageName(5),
    pageName(6),
    t("workspace_settings"),
    tu("clients"),
    pageName(9),
  ];
  app.innerHTML = `<aside class="k-side ${expanded ? "wide" : ""}">
    <button type="button" class="k-brand" data-a="${db.demo ? "go:0" : "workspaces"}" data-tip="${esc(db.workspace.name)}" aria-label="${esc(db.workspace.name)}">
      <img width="30" src="/black.svg" alt="BLACK">
      ${expanded ? `<span class="k-brand-txt"><b>BLACK CRM</b><small>${esc(db.workspace.name)}</small></span>` : ""}
    </button>
    <nav class="k-nav">
      ${mainGroup}
      ${toolsGroup ? (expanded ? `<div class="nav-grp">${ru ? "Инструменты" : "Tools"}</div>` : '<div class="nav-sep"></div>') : ""}
      ${toolsGroup}
      <button type="button" class="nav-it mob-only ${page === 7 ? "active" : ""}" data-a="go:7" data-tip="${esc(pageName(7))}" aria-label="${esc(pageName(7))}">${I(icons[7], 17)}</button>
    </nav>
    <div class="push"></div>
    <div class="k-foot">
      ${navBtn(t("help"), "help", "circle-help", false)}
      ${navBtn(pageName(7), "go:7", icons[7], page === 7)}
      <button type="button" class="k-user" data-a="profile" data-tip="${esc(db.name + " · " + (t("role_" + db.me.role) || db.me.role))}" aria-label="${esc(t("profile"))}">
        ${avatar()}
        ${expanded ? `<span class="k-user-txt"><b>${esc(db.name)}</b><small>${esc(t("role_" + db.me.role) || db.me.role)}</small></span>` : ""}
      </button>
    </div>
  </aside>
<main><header class="row"><div class="tools">${B("", "expand", "panel-left", "square", "Toggle navigation")}<span class="crumb">${esc(t("overview"))}　/　<b>${esc(pageName(page))}</b></span>${db.demo ? "" : B(esc(db.workspace.name), "workspaces", "building-2", "ws-pill", t("switch_workspace"))}${B(esc(t("search_placeholder")) + " <kbd>⌘K</kbd>", "search", "search", "search", "Search")}</div><div class="tools">${isInstallmentMode() ? B(esc(t("calc_btn")), "opencalc", "circle-dollar-sign") : ""}${langSwitch()}${db.canDemo ? B(esc(t(db.demo ? "demo" : "live")), "space", "layers", db.demo ? "demo" : "live") : ""}${B("", "alerts", "bell", pending().length || db.tasks.some(overdue) ? "round notify" : "round", "Notifications")}${hasMod("ask") ? B(esc(t("ask_black")) + " <kbd>⌘J</kbd>", "go:3", "sparkles", "ai") : ""}${B(avatar(), "profile", "", "portrait", t("profile"))}</div></header>
${page === 3 ? "" : `<div class="row title"><h1>${esc(titles[page])}</h1><div class="tools">${actions[page]}</div></div>`}
<article class="p${page}">${[brief, insights, metrics, ask, agents, flows, reports, settings, clientsPage, debtorsPage][page]()}</article></main>`;
  refresh();
  if (write)
    document.querySelectorAll(".deal").forEach((el) => (el.draggable = true));
}

function kpis(rows, glow = false) {
  return `<div class="four">${rows.map(([title, v, a, d, ic], i) => `<button class="kpi ${glow ? "glow" : ""}" style="--h:${hues[i]}" data-a="${a}"><div class="row"><b>${I(ic || ["circle-dollar-sign", "users", "briefcase-business", "check-square"][i])}${esc(title)}</b>${I("arrow-up-right")}</div><div class="row"><strong>${v}</strong>${pill(d)}</div></button>`).join("")}</div>`;
}

function isInstallmentMode() {
  return (
    db?.workspace?.template === "installments" ||
    (Array.isArray(db?.workspace?.cfg?.modules) &&
      db.workspace.cfg.modules.includes("installments"))
  );
}

function addMonths(dateStr, m) {
  const [y, mo, d] = dateStr.split("-").map(Number);
  const dt = new Date(Date.UTC(y, mo - 1 + m, 1));
  const last = new Date(Date.UTC(dt.getUTCFullYear(), dt.getUTCMonth() + 1, 0)).getUTCDate();
  dt.setUTCDate(Math.min(d, last));
  return dt.toISOString().slice(0, 10);
}

function wsCfg() {
  return (
    db?.workspace?.cfg || {
      rounding: 0,
      quiet_enabled: false,
      quiet_from: 21,
      quiet_to: 9,
      off_days: [],
      requisites: [],
      withdrawn_cents: 0,
    }
  );
}

function rotateReq(seed = 0) {
  const list = wsCfg().requisites || [];
  if (!list.length) return "";
  return list[Math.abs(seed) % list.length];
}

function waReminderText(client, n, item, amountStr, date, seed = 0) {
  const base = t("inst_wa_msg", { client, n, item, amount: amountStr, date });
  const req = rotateReq(seed);
  return req ? `${base}\n${t("pay_to_req")} ${req}` : base;
}

function buildSchedule(totalCents, downCents, months, firstDue, roundStep = 0) {
  const balance = Math.max(0, totalCents - downCents);
  const stepCents = roundStep > 0 ? roundStep * 100 : 0;
  let regular = Math.floor(balance / months);
  if (stepCents > 0 && months > 1) {
    regular = Math.ceil(regular / stepCents) * stepCents;
    if (regular * (months - 1) >= balance) regular = Math.floor(balance / months);
  }
  let left = balance;
  return Array.from({ length: months }, (_, i) => {
    const isLast = i === months - 1;
    const cents = isLast ? Math.max(0, left) : Math.min(left, regular);
    left -= cents;
    return {
      n: i + 1,
      due: addMonths(firstDue, i),
      cents,
      paid_cents: 0,
      paid_day: null,
      promise_day: null,
      promise_note: "",
    };
  });
}

function daysBetween(a, b) {
  return Math.round((Date.parse(b) - Date.parse(a)) / 86400000);
}

function installmentStats() {
  const nowDay = today();
  const limit30 = today(-30);
  let activeCount = 0,
    balanceCents = 0,
    due30Cents = 0,
    overdueCents = 0;
  const overdueRows = [];
  for (const deal of db?.deals || []) {
    const plan = deal.meta?._plan;
    if (!plan?.schedule) continue;
    const acc = db.accounts.find((a) => a.id === deal.account);
    let unpaidInDeal = 0;
    plan.schedule.forEach((row, index) => {
      const rem = row.cents - (row.paid_cents || 0);
      if (rem <= 0) return;
      unpaidInDeal += rem;
      balanceCents += rem;
      if (row.due < nowDay) {
        overdueCents += rem;
        const lateDays = daysBetween(row.due, nowDay);
        overdueRows.push({
          deal,
          account: acc,
          row,
          index,
          remaining: rem,
          daysLate: lateDays,
          riskScore: rem * lateDays,
        });
      } else if (row.due <= limit30) {
        due30Cents += rem;
      }
    });
    if (unpaidInDeal > 0) activeCount++;
  }
  // Sort by Khyro risk formula: overdue amount × days late
  overdueRows.sort((a, b) => b.riskScore - a.riskScore);
  return { activeCount, balanceCents, due30Cents, overdueCents, overdueRows };
}

function waLink(rawPhone, text) {
  let digits = String(rawPhone || "").replace(/\D+/g, "");
  if (digits.length === 11 && digits.startsWith("8")) digits = "7" + digits.slice(1);
  if (!digits) return "";
  return `https://wa.me/${digits}?text=${encodeURIComponent(text)}`;
}

function dealPhone(deal, acc) {
  const c = db.contacts.find((x) => x.account === acc?.id && x.phone);
  return acc?.meta?.phone || c?.phone || deal.meta?._plan?.guarantor_phone || "";
}
const axis = (xs) =>
  `<div class="axis">${xs.map((x) => `<small>${x}</small>`).join("")}</div>`;
function distribution(rows) {
  return `<div class="legend">${rows.map(([n, label, c]) => `<div style="--c:${colors[c]}"><b>${num(n)}</b><small>${esc(label)}</small></div>`).join("")}</div><div class="strip">${rows.map(([n, , c]) => `<i style="background:${colors[c]};flex:${n}"></i>`).join("")}</div>`;
}

function fmtShortDate(iso) {
  try {
    return new Date(iso + "T00:00:00Z").toLocaleDateString(
      I18N.get() === "ru" ? "ru-RU" : "en-US",
      { day: "numeric", month: "short", timeZone: "UTC" },
    );
  } catch {
    return iso;
  }
}

function payCountLabel(n) {
  if (I18N.get() === "ru") {
    const m10 = n % 10,
      m100 = n % 100;
    const word =
      m10 === 1 && m100 !== 11
        ? "оплата"
        : m10 >= 2 && m10 <= 4 && (m100 < 10 || m100 >= 20)
          ? "оплаты"
          : "оплат";
    return n + " " + word;
  }
  return n + " " + (n === 1 ? "payment" : "payments");
}

function periodSwitch() {
  return `<div class="seg">${[7, 30, 90]
    .map((n, i) =>
      B(n + (I18N.get() === "ru" ? " д" : "d"), "period:" + i, "", days === n ? "dark" : ""),
    )
    .join("")}</div>`;
}

function trend() {
  const raw = Array.from({ length: days }, (_, i) => ({
    date: today(days - i - 1),
    value: 0,
    count: 0,
  }));
  let prev = 0;
  for (const x of db.payments) {
    const age = Math.round(
      (Date.parse(today()) - Date.parse(x.day)) / 86400000,
    );
    if (age >= 0 && age < days) {
      const slot = raw[days - 1 - age];
      slot.value += x.cents;
      slot.count++;
    } else if (age >= days && age < days * 2) prev += x.cents;
  }

  // Group 90d into 18 clean 5-day bars so columns always look substantial
  const step = days === 90 ? 5 : 1;
  const buckets = [];
  for (let i = 0; i < raw.length; i += step) {
    const slice = raw.slice(i, i + step);
    const val = slice.reduce((s, r) => s + r.value, 0);
    const cnt = slice.reduce((s, r) => s + r.count, 0);
    buckets.push({
      start: slice[0].date,
      end: slice.at(-1).date,
      value: val,
      count: cnt,
      dayIndex: raw.length - 1 - (i + slice.length - 1),
      containsDay:
        days - 1 - day >= i && days - 1 - day < i + slice.length,
    });
  }

  const max = Math.max(0, ...buckets.map((b) => b.value)),
    scale = max || 10000,
    total = raw.reduce((s, x) => s + x.value, 0),
    selected = raw[days - 1 - day] || raw.at(-1),
    mean = Math.round(total / days),
    ru = I18N.get() === "ru";

  const W = 600,
    H = 180,
    padT = 14,
    padB = 4,
    innerH = H - padT - padB,
    slotW = W / buckets.length,
    barW = Math.min(28, Math.max(6, slotW * 0.62));

  const barsSvg = buckets
    .map((b, i) => {
      const cx = i * slotW + slotW / 2;
      const x = cx - barW / 2;
      if (!b.value) {
        return `<rect x="${x.toFixed(1)}" y="${H - padB - 3}" width="${barW.toFixed(1)}" height="3" rx="1.5" fill="#eaecf0" class="rc-bar zero"/>`;
      }
      const h = Math.max(8, (b.value / scale) * innerH);
      const y = H - padB - h;
      return `<rect x="${x.toFixed(1)}" y="${y.toFixed(1)}" width="${barW.toFixed(1)}" height="${h.toFixed(1)}" rx="5" fill="${b.containsDay ? "url(#rcBarActive)" : "#cbd2e1"}" class="rc-bar has"/>`;
    })
    .join("");

  const midLabel = fmtShortDate(raw[Math.floor(raw.length / 2)].date);

  return {
    total,
    prev,
    chart: `<div class="revenue">
      <div class="detail">
        <div class="detail-top">
          <small>${esc(fmtShortDate(selected.date))}</small>
          <strong>${usd(selected.value)}</strong>
          <small>${esc(payCountLabel(selected.count))}</small>
        </div>
        <div class="detail-stats">
          <div><small>${ru ? "За период" : "Period total"}</small><b>${usd(total)}</b></div>
          <div><small>${ru ? "В среднем/день" : "Daily avg"}</small><b>${usd(mean)}</b></div>
        </div>
      </div>
      <div class="rc-wrap">
        <div class="rc-body">
          <div class="rc-y">
            <small>${max ? esc(usd(max)) : ""}</small>
            <small>${max ? esc(usd(Math.round(max / 2))) : ""}</small>
            <small>${esc(usd(0))}</small>
          </div>
          <div class="rc-stage">
            <svg class="rc-svg" viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" aria-hidden="true">
              <defs>
                <linearGradient id="rcBarActive" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stop-color="#111318"/>
                  <stop offset="100%" stop-color="#3a3f4b"/>
                </linearGradient>
              </defs>
              <line x1="0" y1="${padT}" x2="${W}" y2="${padT}" stroke="#eceef2" stroke-dasharray="4 4" stroke-width="1"/>
              <line x1="0" y1="${padT + innerH / 2}" x2="${W}" y2="${padT + innerH / 2}" stroke="#eceef2" stroke-dasharray="4 4" stroke-width="1"/>
              <line x1="0" y1="${H - padB}" x2="${W}" y2="${H - padB}" stroke="#d8dbe2" stroke-width="1"/>
              ${barsSvg}
            </svg>
            <div class="rc-hits">
              ${buckets
                .map(
                  (b) =>
                    `<button type="button" data-a="day:${b.dayIndex}" title="${esc((b.start === b.end ? fmtShortDate(b.start) : fmtShortDate(b.start) + " – " + fmtShortDate(b.end)) + " · " + usd(b.value))}" aria-label="${esc(fmtShortDate(b.end))}"></button>`,
                )
                .join("")}
            </div>
          </div>
        </div>
        <div class="rc-x">
          <small>${esc(fmtShortDate(raw[0].date))}</small>
          <small>${esc(midLabel)}</small>
          <small>${esc(fmtShortDate(raw.at(-1).date))}</small>
        </div>
      </div>
    </div>`,
  };
}

function grid(headers, rows, message = t("no_records")) {
  if (!rows.length) return empty(esc(message));
  return `<div class="scroll"><table><thead><tr>${headers.map((h) => "<th>" + esc(h) + "</th>").join("")}</tr></thead><tbody>${rows.map((row) => "<tr>" + row.map((x) => "<td>" + x + "</td>").join("") + "</tr>").join("")}</tbody></table></div>`;
}
const pending = () => db.jobs.filter((j) => j.status === "Pending");
const risk = () =>
  db.accounts.filter((a) => a.health !== null && a.health < 60);
const score = () => db.stats.score ?? "—";

function jobs(max, items = db.jobs, actions = false) {
  return grid(
    [
      t("col_type"),
      t("col_action"),
      t("col_status"),
      t("col_time"),
      ...(actions ? [""] : []),
    ],
    items.slice(0, max).map((j) => {
      const idx = db.jobs.indexOf(j);
      const row = [
        esc(actLabel(j.action)),
        B(esc(j.name), "job:" + idx, "", "plain"),
        statusPill(j.status),
        when(j.created),
      ];
      if (actions) {
        row.push(
          owner
            ? `<div class="tools">${
                ["Pending", "Failed"].includes(j.status) && j.action !== "Sync"
                  ? B(esc(t("approve")), "approve:" + idx, "check", "dark mini-act") +
                    B(esc(t("reject")), "reject:" + idx, "x", "mini-act")
                  : ""
              }${B("", "deljob:" + idx, "trash", "square mini-act", t("delete"))}</div>`
            : "",
        );
      }
      return row;
    }),
  );
}

function brief() {
  const s = db.stats,
    tr = trend(),
    h = db.accounts.filter((x) => x.health >= 80).length;
  const openIds = new Set(stagesList().filter((st) => st.kind === "open").map((st) => st.id));
  const pipeSum = db.deals
    .filter((d) => openIds.has(d.stage))
    .reduce((sum, d) => sum + d.cents, 0);
  const inst = installmentStats();
  const tplId = db?.workspace?.template || "blank";
  const ru = I18N.get() === "ru";
  let topKpis;
  if (tplId === "installments") {
    topKpis = [
      [t("inst_overdue"), usd(inst.overdueCents), "debtors", inst.overdueRows.length + "", "triangle-alert"],
      [t("inst_due_30"), usd(inst.due30Cents), "go:1", t("days_n", { n: 30 }), "calendar-clock"],
      [t("inst_portfolio"), usd(inst.balanceCents), "go:1", inst.activeCount + " " + tu("nav1").toLowerCase(), "briefcase-business"],
      [t("net_payments"), usd(tr.total), "go:2", t("days_n", { n: days }), "circle-dollar-sign"],
    ];
  } else if (tplId === "fashion") {
    const vips = db.accounts.filter((a) => a.meta?.vip === true).length;
    topKpis = [
      [t("net_payments"), usd(tr.total), "go:2", t("days_n", { n: days }), "circle-dollar-sign"],
      [tu("clients"), num(s.accounts), "clients", t("all"), "users"],
      [ru ? "Заказы в работе" : "Open orders", usd(pipeSum), "go:1", db.deals.filter((d) => openIds.has(d.stage)).length + "", "briefcase-business"],
      [ru ? "Постоянные" : "Repeat buyers", num(vips), "clients", "VIP", "check-square"],
    ];
  } else if (tplId === "auto_service") {
    const readyId = stagesList().find((st) => st.id === "ready")?.id;
    const readyN = readyId ? db.deals.filter((d) => d.stage === readyId).length : 0;
    topKpis = [
      [t("net_payments"), usd(tr.total), "go:2", t("days_n", { n: days }), "circle-dollar-sign"],
      [ru ? "Авто в базе" : "Vehicles", num(s.accounts), "clients", t("all"), "users"],
      [ru ? "В ремонте" : "In bay", db.deals.filter((d) => openIds.has(d.stage)).length, "go:1", usd(pipeSum), "briefcase-business"],
      [ru ? "Готово к выдаче" : "Ready pickup", readyN, "go:1", ru ? "выдача" : "ready", "check-square"],
    ];
  } else {
    topKpis = [
      [
        t("net_payments"),
        usd(tr.total),
        "go:2",
        tr.prev
          ? (tr.total >= tr.prev ? "+" : "") +
            ((tr.total / tr.prev - 1) * 100).toFixed(1) +
            "%"
          : t("days_n", { n: days }),
        "circle-dollar-sign",
      ],
      [tu("clients"), num(s.accounts), "clients", t("all"), "users"],
      [ru ? tu("nav1") : t("open_pipeline"), usd(pipeSum), "go:1", db.deals.filter((d) => openIds.has(d.stage)).length + "", "briefcase-business"],
      [
        t("open_tasks"),
        s.openTasks,
        "go:1",
        db.tasks.filter(overdue).length + " " + t("late"),
        "check-square",
      ],
    ];
  }
  return (
    (write
      ? `<div class="quick-bar">${B(esc(tu("newClient")), "account", "user-plus", "dark")}${B(esc(tu("newDeal")), "deal", "briefcase-business")}${B(esc(t("record_payment")), "payment", "credit-card")}${B(esc(t("new_task")), "task", "check-square")}${isInstallmentMode() ? B(esc(t("inst_debtors")), "debtors", "calendar-clock") : ""}${owner ? B(esc(t("new_workflow")), "go:5", "workflow") : ""}</div>`
      : "") +
    kpis(topKpis) +
    `<div class="grid">
${card(t("revenue_overview"), tr.chart, control(esc(t("record_payment")), "payment", "plus") + link("go:2"), esc(db.workspace.currency))}
${card(
  t("account_health"),
  `<strong>${s.rated} <small>${esc(t("rated_of", { total: s.accounts }))}</small></strong>${distribution(
    [
      [h, t("healthy"), "green"],
      [s.rated - h - s.risk, t("watch"), "orange"],
      [s.risk, t("at_risk"), "red"],
    ],
  )}`,
  link("clients"),
)}
${card(t("agent_activity"), jobs(5), B(esc(t("view_all")), "go:4"))}
${card(t("portfolio_score"), `<strong>${score()} <small>${esc(s.rated ? t("avg_rating") : t("no_rated"))}</small></strong><div class="meter"><div style="width:${s.score || 0}%"></div></div>${axis([0, 50, 100])}`, link("clients"))}</div>`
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
            x.health ?? t("unrated"),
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
    .join("") || empty(esc(t("no_records")));

function insights() {
  const s = db.stats;
  const inst = installmentStats();
  const rowKpis = isInstallmentMode()
    ? [
        [t("inst_overdue"), inst.overdueRows.length, "debtors", usd(inst.overdueCents), "triangle-alert"],
        [t("inst_due_30"), usd(inst.due30Cents), "debtors", t("days_n", { n: 30 }), "calendar-clock"],
        [t("inst_active"), inst.activeCount, "go:1", usd(inst.balanceCents), "briefcase-business"],
        [t("open_tasks"), s.openTasks, "tasks", t("tasks"), "check-square"],
      ]
    : useHealth()
      ? [
          [t("at_risk"), risk().length, "risk", t("accounts"), "triangle-alert"],
          [t("unrated"), s.accounts - s.rated, "unrated", t("review"), "users"],
          [t("pending_approvals"), pending().length, "go:4", t("agents"), "shield"],
          [t("open_tasks"), s.openTasks, "tasks", t("tasks"), "check-square"],
        ]
      : [
          [tu("clients"), db.accounts.length, "go:8", t("all"), "users"],
          [tu("deals") || tu("nav1"), db.deals.length, "go:1", usd(db.deals.reduce((n, d) => n + d.cents, 0)), "briefcase-business"],
          [t("pending_approvals"), pending().length, "go:4", t("agents"), "shield"],
          [t("open_tasks"), s.openTasks, "tasks", t("tasks"), "check-square"],
        ];
  const sideCard = isInstallmentMode()
    ? card(
        t("inst_debtors"),
        inst.overdueRows.slice(0, 10).map((row) =>
          B(
            `<span>${esc(row.account?.name || "—")}<small>${esc(row.deal.name)} · ${esc(t("inst_days_late", { n: row.daysLate }))}</small></span>${pill(usd(row.remaining), "red")}`,
            "deal:" + db.deals.indexOf(row.deal),
            "",
            "line row",
          ),
        ).join("") || empty(esc(t("all_clear"))),
        link("debtors"),
        usd(inst.overdueCents),
      )
    : useHealth()
      ? card(t("needs_attention"), accountList(risk().slice(0, 12)), link("risk"), esc(t("health_below")))
      : card(
          "Недавние оплаты",
          db.payments.slice(0, 8).map((p) =>
            `<div class="row line"><span>${esc(db.accounts.find((a) => a.id === p.account)?.name || "—")}<small>${esc(p.day)}</small></span>${pill(usd(p.cents, p.currency || db.workspace.currency), "green")}</div>`,
          ).join("") || empty(esc(t("no_records"))),
          link("go:2"),
        );
  return (
    kpis(rowKpis) +
    pipeline() +
    `<div class="grid">${card(t("tasks"), taskTable(), taskButtons() + '<input class="find" placeholder="' + esc(t("search_tasks")) + '" value="' + esc(query) + '">')}${sideCard}</div>`
  );
}

function pipeline() {
  const stages = stagesList();
  const cardFields = fieldDefs("deal").filter((f) => f.show_card);
  const filteredDeals = db.deals.filter((d) =>
    dealFilter === "all"
      ? true
      : dealFilter === "mine"
        ? d.assignee === db.me.id
        : dealFilter === "none"
          ? !d.assignee
          : d.assignee === dealFilter,
  );
  const amount = (items) => usd(items.reduce((sum, d) => sum + d.cents, 0));
  const openIds = new Set(stages.filter((s) => s.kind === "open").map((s) => s.id));
  const open = filteredDeals.filter((d) => openIds.has(d.stage));
  const nowDay = today();
  const board = stages
    .map((stage) => {
      const items = filteredDeals.filter((x) => x.stage === stage.id);
      return `<div class="lane" data-stage="${esc(stage.id)}" data-color="${esc(stage.color)}"><div class="row"><b class="lane-title"><i class="stage-dot"></i>${esc(stage.name)}</b>${pill(items.length, stage.color)}</div><p>${amount(items)}</p>${items.map((x) => {
        const plan = x.meta?._plan;
        let badge = "";
        if (plan?.schedule) {
          const paid = plan.schedule.filter((r) => (r.paid_cents || 0) >= r.cents).length;
          const late = plan.schedule.some((r) => (r.paid_cents || 0) < r.cents && r.due < nowDay);
          badge = `<span class="deal-badge ${late ? "late" : ""}">${paid}/${plan.schedule.length}${late ? " · " + esc(t("inst_late_st")) : ""}</span>`;
        }
        const extra = cardFields
          .map((f) => {
            const val = x.meta?.[f.key];
            if (val === undefined || val === "" || (Array.isArray(val) && !val.length)) return "";
            const txt =
              f.type === "boolean"
                ? val ? f.label : ""
                : Array.isArray(val)
                  ? val.join(", ")
                  : String(val);
            return txt ? `<small class="card-meta">${esc(txt)}</small>` : "";
          })
          .join("");
        const mName = memberName(x.assignee);
        const lostTag = x.lost_reason ? `<small class="card-meta">${esc(x.lost_reason)}</small>` : "";
        return B(
          esc(x.name) +
            "<small>" +
            esc(db.accounts.find((a) => a.id === x.account)?.name || t("unassigned")) +
            "</small><small>" +
            usd(x.cents) +
            " · " +
            x.close_day +
            (mName ? " · " + esc(mName) : "") +
            "</small>" +
            extra +
            lostTag +
            badge,
          "deal:" + db.deals.indexOf(x),
          "",
          "deal",
        );
      }).join("")}${write ? B(esc(t("add")), "dealstage:" + stage.id, "plus", "lane-add") : ""}</div>`;
    })
    .join("");
  const filterBar =
    (db.members?.length || 0) > 1
      ? `<select class="mini-select" id="dealOwnerFilter" aria-label="Ответственный">
          <option value="all" ${dealFilter === "all" ? "selected" : ""}>Все сделки</option>
          <option value="mine" ${dealFilter === "mine" ? "selected" : ""}>Мои</option>
          <option value="none" ${dealFilter === "none" ? "selected" : ""}>Без ответств.</option>
          ${db.members.map((m) => `<option value="${esc(m.id)}" ${dealFilter === m.id ? "selected" : ""}>${esc(m.name)}</option>`).join("")}
        </select>`
      : "";
  return card(
    tu("board"),
    '<div class="board">' + board + "</div>",
    filterBar +
      (owner ? B("Настроить", "openbuilder", "sliders-horizontal") : "") +
      B(esc(t("export")), "dealCSV", "download"),
    esc(t("pipeline_sub", { amount: amount(open) })),
  );
}

const filters = ["Open", "Overdue", "Done", "All"];
const filterLabels = () => [t("open"), t("overdue"), t("done"), t("all")];
const overdue = (x) => x.status === "Open" && x.due && x.due < today();
function taskButtons() {
  return (
    '<div class="seg">' +
    list(filterLabels(), filters.indexOf(taskFilter), "taskfilter") +
    "</div>"
  );
}
function taskTable() {
  return (
    '<div id="tasktable">' +
    grid(
      [t("task"), t("close_date"), t("col_priority"), ""],
      db.tasks.flatMap((x, i) =>
        (taskFilter === "All" ||
          taskFilter === x.status ||
          (taskFilter === "Overdue" && overdue(x))) &&
        (
          x.name +
          " " +
          (db.accounts.find((a) => a.id === x.account)?.name || "")
        )
          .toLowerCase()
          .includes(query.toLowerCase())
          ? [
              [
                B(
                  esc(x.name) +
                    "<small>" +
                    esc(
                      db.accounts.find((a) => a.id === x.account)?.name ||
                        stLabel(x.status),
                    ) +
                    "</small>",
                  "edittask:" + i,
                  "",
                  "tasklink",
                ),
                pill(
                  x.due || t("no_date"),
                  overdue(x) ? "red" : x.due === today() ? "orange" : "",
                ),
                pill(
                  x.priority === "High" ? t("prio_high") : t("prio_normal"),
                  x.priority === "High" ? "purple" : "",
                ),
                `<div class="tools">${control(
                  esc(x.status === "Open" ? t("complete") : t("reopen")),
                  "status:" + i,
                  "check",
                  "mini-act",
                )}${admin("", "deltask:" + i, "trash", "square mini-act", t("delete"))}</div>`,
              ],
            ]
          : [],
      ),
    ) +
    "</div>"
  );
}

function payTable() {
  const q = payQuery.toLowerCase();
  const rows = db.payments.flatMap((x, i) => {
    const accName = db.accounts.find((a) => a.id === x.account)?.name || "";
    if (q && !(accName + " " + x.memo + " " + x.day + " " + x.source).toLowerCase().includes(q))
      return [];
    return [[
      x.day,
      esc(accName || "—"),
      esc(x.source),
      esc(x.memo),
      usd(x.cents, x.currency || db.workspace.currency),
      x.source === "Manual"
        ? admin(esc(t("remove")), "delpayment:" + i, "trash", "mini-act")
        : "",
    ]];
  });
  return (
    '<div id="paytable">' +
    grid([t("col_date"), t("accounts"), t("col_source"), t("reference"), t("value"), ""], rows) +
    "</div>"
  );
}

function profitCard() {
  if (!owner) return "";
  const plans = db.deals.filter((d) => d.meta?._plan && d.meta._plan.cost_cents !== undefined);
  if (!plans.length) return "";
  const nowDay = today();
  let cashMarkup = 0,
    dealsMarkup = 0,
    schedMarkup = 0,
    tiedCost = 0;
  for (const d of plans) {
    const p = d.meta._plan;
    const total = p.cost_cents + p.markup_cents;
    if (total <= 0) continue;
    const ratio = p.markup_cents / total;
    dealsMarkup += p.markup_cents;
    const schedPaid = (p.schedule || []).reduce((s, r) => s + (r.paid_cents || 0), 0);
    const totalCollected = p.down_cents + schedPaid;
    cashMarkup += Math.round(totalCollected * ratio);
    const dueToDate =
      p.down_cents +
      (p.schedule || [])
        .filter((r) => r.due <= nowDay)
        .reduce((s, r) => s + r.cents, 0);
    schedMarkup += Math.round(dueToDate * ratio);
    const unpaid = Math.max(0, total - totalCollected);
    tiedCost += Math.round(unpaid * (1 - ratio));
  }
  const withdrawn = wsCfg().withdrawn_cents || 0;
  const shownMarkup =
    profitMode === "deals" ? dealsMarkup : profitMode === "sched" ? schedMarkup : cashMarkup;
  const withdrawable = Math.max(0, cashMarkup - withdrawn);
  return card(
    t("profit_title"),
    `<div class="profit-grid">
      <div class="profit-tile hi"><small>${esc(t("profit_withdrawable"))}</small><b>${usd(withdrawable)}</b></div>
      <div class="profit-tile"><small>${esc(t("profit_earned"))}</small><b>${usd(shownMarkup)}</b></div>
      <div class="profit-tile"><small>${esc(t("profit_invested"))}</small><b>${usd(tiedCost)}</b></div>
      <div class="profit-tile"><small>${esc(t("profit_withdrawn"))}</small><b>${usd(withdrawn)}</b></div>
    </div>`,
    `<div class="seg">${[
      ["cash", t("profit_m_cash")],
      ["deals", t("profit_m_deals")],
      ["sched", t("profit_m_sched")],
    ]
      .map(([id, lbl]) => B(esc(lbl), "profitmode:" + id, "", profitMode === id ? "dark" : ""))
      .join("")}</div>` + B(esc(t("profit_withdraw_btn")), "withdraw", "credit-card", "mini-act"),
  );
}

function scheduleLedger() {
  const nowDay = today();
  const in7 = today(-7);
  const items = [];
  for (const deal of db.deals) {
    const plan = deal.meta?._plan;
    if (!plan?.schedule) continue;
    const acc = db.accounts.find((a) => a.id === deal.account);
    plan.schedule.forEach((row, idx) => {
      const rem = row.cents - (row.paid_cents || 0);
      const isPaid = rem <= 0;
      const isLate = !isPaid && row.due < nowDay;
      const isToday = !isPaid && row.due === nowDay;
      const is7 = !isPaid && row.due >= nowDay && row.due <= in7;
      if (schedFilter === "unpaid" && isPaid) return;
      if (schedFilter === "today" && !isToday) return;
      if (schedFilter === "late" && !isLate) return;
      if (schedFilter === "7d" && !is7) return;
      if (schedFilter === "paid" && !isPaid) return;
      items.push({ deal, acc, row, idx, rem, isPaid, isLate, isToday });
    });
  }
  items.sort((a, b) => a.row.due.localeCompare(b.row.due));
  const dIdxOf = (deal) => db.deals.indexOf(deal);
  const rows = items.map((x, seed) => {
    const st = x.isPaid
      ? pill(t("inst_paid_st"), "green")
      : x.isLate
        ? pill(t("inst_days_late", { n: daysBetween(x.row.due, nowDay) }), "red")
        : x.isToday
          ? pill(t("pay_f_today"), "orange")
          : x.row.paid_cents > 0
            ? pill(t("inst_partial_st"), "orange")
            : pill(t("inst_wait_st"), "blue");
    const wa = !x.isPaid
      ? waLink(
          dealPhone(x.deal, x.acc),
          waReminderText(x.acc?.name || "", x.row.n, x.deal.name, usd(x.rem), x.row.due, seed),
        )
      : "";
    return [
      x.row.due,
      B(esc(x.acc?.name || "—") + "<small>" + esc(x.deal.name) + "</small>", "deal:" + dIdxOf(x.deal), "", "tasklink"),
      "#" + x.row.n + "/" + x.deal.meta._plan.schedule.length,
      usd(x.row.cents),
      usd(x.row.paid_cents || 0),
      st,
      !x.isPaid && write
        ? `<div class="tools">${B(esc(t("inst_accept_pay")), "instpay:" + dIdxOf(x.deal) + ":" + x.idx, "check", "dark mini-act")}${B("", "instmove:" + dIdxOf(x.deal) + ":" + x.idx, "calendar-days", "square mini-act", t("inst_reschedule"))}${wa ? `<a class="wa-link" href="${esc(wa)}" target="_blank" rel="noreferrer">${esc(t("inst_whatsapp"))}</a>` : ""}</div>`
        : esc(x.row.paid_day || ""),
    ];
  });
  return grid([t("col_date"), t("accounts"), "#", t("value"), t("inst_paid"), t("col_status"), ""], rows);
}

function metrics() {
  const { total, prev, chart } = trend();
  const hasPlans = db.deals.some((d) => d.meta?._plan?.schedule);
  const modeTabs = hasPlans
    ? `<div class="seg">${B(esc(t("pay_tab_actual")), "paymode:actual", "", payMode === "actual" ? "dark" : "")}${B(esc(t("pay_tab_schedule")), "paymode:schedule", "", payMode === "schedule" ? "dark" : "")}</div>`
    : "";
  const schedFiltersBar = `<div class="seg">${[
    ["unpaid", t("pay_f_unpaid")],
    ["today", t("pay_f_today")],
    ["late", t("pay_f_late")],
    ["7d", t("pay_f_7d")],
    ["paid", t("pay_f_paid")],
  ]
    .map(([id, lbl]) => B(esc(lbl), "schedfilter:" + id, "", schedFilter === id ? "dark" : ""))
    .join("")}</div>`;
  return (
    profitCard() +
    (payMode === "schedule" && hasPlans
      ? card(t("inst_schedule"), scheduleLedger(), modeTabs + schedFiltersBar)
      : `<div class="grid metric">${card(t("daily_payments"), chart, periodSwitch(), esc(t("days_n", { n: days }) + " · " + db.workspace.currency))}${card(t("period_comparison"), `<strong>${usd(total)}</strong><p>${esc(t("prev_period", { n: days, amount: usd(prev) }))}</p>${pill(prev ? (((total - prev) * 100) / prev).toFixed(1) + "%" : t("no_base"), total >= prev ? "green" : "orange")}`)}</div>` +
        card(
          t("payment_ledger"),
          payTable(),
          modeTabs +
            '<input class="find payfind" placeholder="' + esc(t("search_payments")) + '" value="' + esc(payQuery) + '">' +
            control(esc(t("record_payment")), "payment", "plus", "dark"),
          esc(t("all_time", { amount: usd(db.stats.totalCents) })),
        ))
  );
}

function ask() {
  const x = db.chats[chat];
  const chips = [
    "ask_chip_rev",
    "ask_chip_deals",
    "ask_chip_risk",
    "ask_chip_late",
    "ask_chip_top",
  ];
  const hint = db.demo
    ? t("ask_demo_hint")
    : db.features.AI
      ? t("ask_hint")
      : t("ask_local_hint");
  return `<div class="split">${card(t("ask_black"), control(esc(t("new_question")), "newchat", "plus", "dark line") + db.chats.map((c, i) => `<div class="row entry ${i === chat ? "active" : ""}">${B(esc(c.question), "chat:" + i, "message-circle", "item")}${B("", "delchat:" + i, "trash", "square mini-act", t("delete"))}</div>`).join(""), "", esc(t("private_history")), "side")}
 <section class="chat"><div class="conversation">${x ? `<div class="bubble">${esc(x.question)}</div><div class="reply"><h3>${I("sparkles")} ${esc(t("ask_black"))}</h3><p>${esc(x.answer)}</p><small>${when(x.created)}</small></div>` : empty(esc(t("ask_empty")))}</div>
 ${write ? '<div class="chips">' + chips.map((ck) => B(esc(t(ck)), "askchip:" + ck)).join("") + '</div><form id="ask"><textarea required maxlength="1500" placeholder="' + esc(t("ask_placeholder")) + '" aria-label="Question"></textarea><div class="row"><small>' + esc(hint) + '</small><button class="dark" aria-label="Send">' + I("arrow-up") + "</button></div></form>" : empty(esc(t("no_records")))}</section></div>`;
}

const jobFilters = ["All", "Pending", "Done", "Failed"];
const jobFilterLabels = () => [t("all"), t("pending"), t("done"), t("errors")];

function agents() {
  const filtered = db.jobs.filter((j) => jobFilter === "All" || j.status === jobFilter);
  return `<div class="grid">${card(
    t("run_history"),
    jobs(300, filtered, true),
    '<div class="seg">' + list(jobFilterLabels(), jobFilters.indexOf(jobFilter), "jobfilter") + "</div>",
  )}<div class="stack">${card(
    t("approval_inbox"),
    pending()
      .map((x) => {
        const idx = db.jobs.indexOf(x);
        return `<div class="row entry">${B(esc(x.name), "job:" + idx, "shield", "item")}${owner ? B(esc(t("approve")), "approve:" + idx, "check", "dark mini-act") + B("", "reject:" + idx, "x", "square mini-act", t("reject")) : ""}</div>`;
      })
      .join("") || empty(esc(t("all_clear"))),
  )}${card(
    t("active_workflows"),
    db.rules
      .filter((x) => x.active)
      .map((x) => B(esc(x.name), "go:5", "workflow", "line"))
      .join("") || empty(esc(t("no_active_workflows"))),
    link("go:5"),
  )}</div></div>`;
}

function reminderInfo(j) {
  if (!j.actor?.startsWith("wa:")) return null;
  const [, dealId, idxStr, kind] = j.actor.split(":");
  const deal = db.deals.find((d) => d.id === dealId);
  const idx = Number(idxStr);
  const row = deal?.meta?._plan?.schedule?.[idx];
  const acc = db.accounts.find((a) => a.id === deal?.account);
  if (!deal || !row) return null;
  const rem = row.cents - (row.paid_cents || 0);
  if (rem <= 0) return null;
  const phone = dealPhone(deal, acc);
  const text = waReminderText(acc?.name || "", row.n, deal.name, usd(rem), row.due, idx);
  return { deal, acc, row, rem, phone, text, wa: waLink(phone, text), late: kind === "late" };
}

function flows() {
  const recipes = db.recipes || [];
  const remJobs = db.jobs.filter((j) => j.action === "Reminder" && j.status === "Pending");
  const remCards = remJobs
    .map((j) => {
      const idx = db.jobs.indexOf(j);
      const info = reminderInfo(j);
      return `<div class="rem-card">
        <div>
          <div class="row"><b>${esc(info ? (info.acc?.name || "—") + " · " + info.deal.name : j.name)}</b>${info ? pill(info.late ? t("inst_late_st") : t("inst_wait_st"), info.late ? "red" : "orange") : ""}</div>
          <small>${esc(info ? info.text : j.name)}</small>
        </div>
        <div class="tools">
          ${info?.wa ? `<a class="wa-link" href="${esc(info.wa)}" target="_blank" rel="noreferrer">${esc(t("inst_whatsapp"))}</a>` : ""}
          ${info ? B(esc(t("rem_copy")), "copyrem:" + idx, "copy", "mini-act") : ""}
          ${owner ? B(esc(t("rem_mark_sent")), "marksent:" + idx, "check", "dark mini-act") : ""}
        </div>
      </div>`;
    })
    .join("");
  const remBlock = card(
    t("rem_queue_title"),
    remCards ? `<div class="rem-list">${remCards}</div>` : empty(esc(t("rem_empty"))),
    owner ? B(esc(t("auto_run_now")), "runauto", "refresh-cw", "mini-act") : "",
    esc(t("rem_queue_sub")),
  );

  const recipeBlock = owner
    ? card(
        t("recipes_title"),
        `<div class="recipe-grid">${recipes
          .map((rc, i) => {
            const exists = db.rules.some(
              (r) =>
                r.event === rc.event &&
                r.threshold === rc.threshold &&
                r.action === rc.action,
            );
            return `<div class="recipe-card"><div><b>${esc(rc.title)}</b><small>${esc(rc.desc)}</small></div>${
              exists
                ? pill("✓ " + t("auto_enabled"), "green")
                : B(esc(t("add")), "recipe:" + i, "plus", "dark")
            }</div>`;
          })
          .join("")}</div>`,
        "",
        esc(t("recipes_sub")),
      )
    : "";

  const x = db.rules[rule] || db.rules[0];
  if (!x)
    return (
      remBlock +
      recipeBlock +
      card(
        "",
        empty(
          esc(t("no_active_workflows")),
          admin(esc(t("new_workflow")), "newrule", "plus", "dark"),
        ),
      )
    );
  const idx = db.rules.indexOf(x);
  const targetStageName = x.target ? stageById(x.target)?.name || x.target : "любой этап";
  const whenText =
    {
      Created: t("rule_when_created"),
      Decline: t("rule_when_decline"),
      PaymentSoon: t("rule_when_soon"),
      PaymentOverdue: t("rule_when_overdue"),
      StageEnter: "Сделка перешла на этап",
      DealStale: "Сделка без движения",
      PaymentReceived: "Получена оплата",
    }[x.event] || x.event;
  const ifText =
    x.event === "PaymentSoon"
      ? t("rule_if_soon", { n: x.threshold })
      : x.event === "PaymentOverdue"
        ? t("rule_if_overdue", { n: x.threshold })
        : x.event === "StageEnter"
          ? targetStageName
          : x.event === "DealStale"
            ? `${x.threshold} дн. · ${targetStageName}`
            : x.event === "PaymentReceived"
              ? x.action === "MoveStage" && x.target
                ? "Перевести → " + targetStageName
                : "Каждая оплата"
              : x.threshold === 101
                ? t("rule_if_all")
                : t("rule_if_below", { n: x.threshold });
  const revText =
    x.action === "Reminder"
      ? t("rule_review_rem")
      : x.action === "MoveStage"
        ? "Автоматически"
        : x.review
          ? t("rule_review_yes")
          : t("rule_review_no");
  const nodes = [
    [t("rule_when"), whenText],
    [t("rule_if"), ifText],
    [t("rule_review"), revText],
    [t("rule_then"), x.action === "MoveStage" ? "Сменить этап → " + targetStageName : actLabel(x.action)],
  ];
  return (
    remBlock +
    recipeBlock +
    `<div class="split">${card(
      t("workflows"),
      db.rules
        .map(
          (r, i) =>
            `<div class="row entry ${r === x ? "active" : ""}">${B(esc(r.name), "rule:" + i, "", "item") + (owner ? toggle(r.active, "flip:" + i) + B("", "delrule:" + i, "trash", "square mini-act", t("delete")) : pill(r.active ? t("on") : t("off")))}</div>`,
        )
        .join(""),
      admin(esc(t("add")), "newrule", "plus", "dark mini-act"),
      "",
      "side",
    )}
 ${card(
   esc(x.name),
   '<div class="tree">' +
     nodes
       .map(
         ([k, v], i) =>
           `<div class="node"><div class="box">${I(["zap", "git-branch", "shield", "play"][i])}<div><small>${esc(k)}</small>${esc(v)}</div></div></div>`,
       )
       .join("") +
     link("go:4", t("nav_4")) +
     "</div>",
   admin(esc(t("edit")), "editrule:" + idx, "pencil") +
     admin(esc(t("delete")), "delrule:" + idx, "trash") +
     pill(x.active ? t("on") : t("off"), x.active ? "green" : ""),
   "",
   "canvas",
 )}</div>`
  );
}

function reports() {
  const x = db.reports[report] || db.reports[0],
    s = x && JSON.parse(x.content),
    rIdx = x ? db.reports.indexOf(x) : -1;
  return `<div class="grid reports">${card(
    x ? esc(x.name) : t("nav_6"),
    x
      ? '<div class="doc">' +
          I("files", 55) +
          "</div>" +
          [
            [t("report_total"), usd(s.totalCents)],
            [t("days_n", { n: 30 }), usd(s.last30Cents)],
            [t("accounts"), s.accounts],
            [t("at_risk"), s.risk],
            [t("portfolio_score"), s.score ?? "—"],
            [t("open_tasks"), s.openTasks],
          ]
            .map(([k, v]) => head(esc(k), pill(v)))
            .join("") +
          `<div class="tools">${B(esc(t("print_pdf")), "print", "printer", "dark")}${admin(esc(t("delete")), "delreport:" + rIdx, "trash")}</div>`
      : empty(esc(t("no_records")), control(esc(t("generate_report")), "generate", "plus", "dark")),
    "",
    x ? when(x.created) : "",
    "summary",
  )}
 ${card(
   t("report_archive"),
   grid(
     [t("col_report"), t("col_created"), ...(owner ? [""] : [])],
     db.reports.map((r, i) => [
       B(esc(r.name), "report:" + i, "file", "plain"),
       when(r.created),
       ...(owner ? [B("", "delreport:" + i, "trash", "square mini-act", t("delete"))] : []),
     ]),
   ),
   pill(db.config.weekly ? t("weekly_on") : t("manual")),
 )}</div>`;
}

function settings() {
  if (db.demo)
    return (
      '<div class="two">' +
      card(
        t("demo"),
        `<p>${esc(t("demo_banner"))}</p>` +
          B("Live", "space", "arrow-right", "dark") +
          B(esc(t("reset_demo")), "resetdemo", "rotate-ccw"),
      ) +
      card(
        t("business_setup"),
        `<p>${esc(db.workspace.name)} · ${esc(db.workspace.currency)} · ${stagesList().length}</p>`,
      ) +
      "</div>"
    );
  const activeMods = Array.isArray(db.workspace.cfg?.modules)
    ? db.workspace.cfg.modules
    : CRM_MODULES.map((m) => m[0]);
  const hasAnyProvider =
    db.canConnect || Object.values(db.features || {}).some(Boolean);
  const intakeUrl = db.workspace.intake_token
    ? location.origin + "/lead/" + db.workspace.intake_token
    : "";
  const webhookUrl = db.workspace.intake_token
    ? location.origin + "/api/intake/" + db.workspace.intake_token
    : "";
  return `<div class="two"><div class="stack">
 ${owner ? card(
   "Конструктор CRM",
   `<p>Единая настройка под ваш бизнес: разделы, названия («Клиенты / Ученики»), этапы воронки, поля карточек и таблиц, права менеджеров и рейтинг.</p>
   <div class="tools">${pill(db.workspace.currency, "blue")}${pill("Этапов: " + stagesList().length, "purple")}${pill("Полей: " + (fieldDefs("account").length + fieldDefs("deal").length))}${db.workspace.cfg?.own_only ? pill("Только свои сделки", "orange") : ""}${useHealth() ? "" : pill("Без рейтинга")}</div>
   <div class="bld-active-pills">${CRM_MODULES.filter(([id]) => activeMods.includes(id)).map(([, , lbl]) => pill(lbl, "blue")).join("")}</div>
   ${B("Открыть конструктор", "openbuilder", "layout-grid", "dark")}`,
   "",
   `${esc(db.workspace.name)} · ${activeMods.length} из ${CRM_MODULES.length} разделов`,
   "summary",
 ) : ""}
 ${owner ? card(
   "Форма заявок и Webhook",
   `<p>Принимайте заявки с сайта, рекламы или бота прямо в первый этап воронки — без ручного ввода.</p>
   <div class="row"><small>Публичная форма</small>${toggle(!!db.workspace.cfg?.intake_enabled, "intake:toggle")}</div>
   ${intakeUrl ? `<div class="intake-box"><small>Ссылка на форму:</small><div class="tools"><code class="intake-url">${esc(intakeUrl)}</code><a class="btn-link" href="${esc(intakeUrl)}" target="_blank" rel="noreferrer">Открыть</a>${B("Коп.", "intake:copyform", "copy", "mini-act")}</div><small>Webhook (POST JSON):</small><div class="tools"><code class="intake-url">${esc(webhookUrl)}</code>${B("Коп.", "intake:copyhook", "copy", "mini-act")}${B("Новый ключ", "intake:regen", "refresh-cw", "mini-act")}</div></div>` : `<small>Включите переключатель выше, чтобы получить ссылку на форму и webhook.</small>`}`,
   "",
   db.workspace.cfg?.intake_enabled ? "Приём заявок включён" : "Выключено",
   "summary",
 ) : ""}
 ${owner ? card(
   "Тариф и оплата (Telegram Tribute)",
   `<p>Оплата подписки для клиентов из России (карты РФ / СБП) и Европы (Visa / Mastercard, EUR / USD) через <b>Telegram Tribute</b>.</p>
   <div class="tools">${pill("Тариф: " + db.workspace.plan, db.workspace.plan === "trial" ? "purple" : "green")}${pill(db.workspace.sub_status === "active" ? "Активна" : db.workspace.sub_status === "canceled" ? "Отменена" : "Пробный", db.workspace.sub_status === "active" ? "green" : db.workspace.sub_status === "canceled" ? "red" : "orange")}</div>
   <div class="tools" style="margin-top:10px">
     ${authProvidersState.tributeProUrl ? `<a class="btn-link dark" href="${esc(authProvidersState.tributeProUrl)}" target="_blank" rel="noreferrer">Оплатить Pro (РФ / Европа)</a>` : B("Оплатить Pro (РФ / Европа)", "tributeinfo:pro", "credit-card", "dark")}
     ${authProvidersState.tributeTeamUrl ? `<a class="btn-link" href="${esc(authProvidersState.tributeTeamUrl)}" target="_blank" rel="noreferrer">Оплатить Team</a>` : B("Оплатить Team", "tributeinfo:team", "credit-card")}
   </div>
   ${authProvidersState.tribute ? "" : `<small style="display:block;margin-top:8px">Webhook: <code>${esc(location.origin)}/api/webhooks/tribute</code> · добавьте секреты <b>TRIBUTE_API_KEY</b>, <b>TRIBUTE_PRO_URL</b>, <b>TRIBUTE_TEAM_URL</b>.</small>`}`,
   "",
   "Подписка SaaS · РФ и Европа",
   "summary",
 ) : ""}
 ${owner ? card(
   t("apply_preset"),
   `<div class="preset-grid">${TEMPLATE_IDS.map((id) =>
     B(
       `<b>${esc(t("tpl_" + id))}</b><small>${esc(t("tpl_" + id + "_desc"))}</small>`,
       "applytpl:" + id,
       "",
       "preset-btn" + (db.workspace.template === id ? " current" : ""),
     ),
   ).join("")}</div>`,
   "",
   esc(t("apply_preset_sub")),
   "summary",
 ) : ""}
 ${owner && isInstallmentMode() ? card(
   t("cfg_title"),
   `<p>${esc(t("cfg_sub"))}</p><small>${esc(t("calc_rounding"))}: ${wsCfg().rounding ? wsCfg().rounding + " " + esc(db.workspace.currency) : esc(t("calc_round_none"))} · ${esc(t("cfg_reqs"))}: ${wsCfg().requisites.length}${wsCfg().quiet_enabled ? ` · ${wsCfg().quiet_from}:00–${wsCfg().quiet_to}:00 UTC` : ""}</small>` +
     B(esc(t("manage_setup")), "editcfg", "sliders-horizontal", "dark"),
   "",
   "",
   "summary",
 ) : ""}
 ${card(t("scheduled_jobs"), (hasAnyProvider ? head(esc(t("sync_sources")), owner ? toggle(db.config.sync, "config:sync") : pill(db.config.sync ? t("on") : t("off")), esc(t("every_15m"))) : "") + head(esc(t("weekly_snapshot")), owner ? toggle(db.config.weekly, "config:weekly") : pill(db.config.weekly ? t("on") : t("off")), esc(t("weekly_sub"))), "", "", "summary")}
</div><div class="stack">
 ${card(t("my_profile"), head(esc(db.name), pill(t("role_" + db.me.role) || db.me.role)) + `<small>${esc(formatLoginId(db.me.email))}</small>`, B(esc(t("edit")), "profile", "pencil") + B(esc(t("sign_out")), "logout", "log-out"))}
 ${owner ? card("Ссылка для партнёра", `<p>Одноразовая ссылка без ввода email — партнёр сам создаст вход и увидит CRM изнутри (действует 7 дней).</p><div class="tools">${B("Ссылка: только просмотр", "partnerlink:Viewer", "copy", "dark")}${B("Ссылка: редактор", "partnerlink:Editor", "copy")}</div>`, "", "Гостевой / партнёрский доступ", "summary") : ""}
 ${owner ? card(t("team_access"), db.team.map((m, i) => head(esc(m.name) + `<small>${esc(m.email)}</small>`, pill(t("role_" + m.role) || m.role) + (m.id === db.me.id || m.role === "Owner" ? "" : B(esc(t("revoke")), "revoke:" + i, "x", "mini-act")))).join("") + (db.invites.length ? `<hr><small>${esc(t("pending_invites"))}</small>` + db.invites.map((inv, i) => head(esc(inv.email === "*partner*" ? "Партнёрская ссылка" : inv.email), pill(t("role_" + inv.role) || inv.role, "orange") + B(esc(t("revoke")), "revokeinv:" + i, "x", "mini-act"))).join("") : ""), B(esc(t("invite_member")), "invite", "plus", "dark"), esc(t("team_sub")), "summary") : ""}
 ${hasAnyProvider ? card(
   t("data_sources"),
   Object.entries(db.features)
     .filter(([, on]) => on || db.canConnect)
     .map(([k, on]) =>
       head(
         k === "AI" ? "Workers AI" : k,
         pill(on ? (k === "Stripe" && db.stripeTest ? t("test_key") : t("configured")) : t("off"), on ? "green" : "") +
           (on && ["Stripe", "HubSpot"].includes(k)
             ? admin(esc(t("sync_btn")), "sync:" + k, "refresh-cw", "mini-act")
             : ""),
       ),
     )
     .join(""),
   "",
   "",
   "summary",
 ) : ""}
 ${card(t("accounts"), B(esc(t("export")) + " CSV", "accountsCSV", "download") + B(esc(t("import")), "import", "upload") + B(esc(t("manage")), "clients", "users") + B(esc(t("new_workspace")), "newws", "plus"))}
</div></div>`;
}

function select(label, name, items, v) {
  return `<label>${esc(label)}<select name="${name}">${items
    .map((item) => {
      const [key, label] = Array.isArray(item) ? item : [item, item];
      return `<option value="${esc(key)}" ${key === v ? "selected" : ""}>${esc(label)}</option>`;
    })
    .join("")}</select></label>`;
}

const FIELD_TYPE_OPTIONS = [
  ["text", "Текст"],
  ["textarea", "Абзац"],
  ["phone", "Телефон"],
  ["number", "Число"],
  ["date", "Дата"],
  ["select", "Список"],
  ["multiselect", "Мультивыбор"],
  ["boolean", "Да / Нет"],
];

function renderCustomInputs(entity, meta = {}) {
  const defs = fieldDefs(entity);
  if (!defs.length) return "";
  return `<div class="detail-block"><small>${esc(t("custom_fields"))}</small>${defs
    .map((f) => {
      const val = meta?.[f.key] ?? (f.type === "multiselect" ? [] : "");
      const name = "meta__" + f.key;
      const req = f.required ? "required" : "";
      if (f.type === "select")
        return `<label>${esc(f.label)}<select name="${name}" ${req}><option value="">—</option>${f.options.map((o) => `<option value="${esc(o)}" ${o === val ? "selected" : ""}>${esc(o)}</option>`).join("")}</select></label>`;
      if (f.type === "multiselect") {
        const picked = new Set(Array.isArray(val) ? val : []);
        return `<div class="ms-field"><small>${esc(f.label)}</small><div class="ms-chips">${f.options.map((o) => `<label class="ms-chip"><input type="checkbox" name="${name}" value="${esc(o)}" ${picked.has(o) ? "checked" : ""}>${esc(o)}</label>`).join("")}</div></div>`;
      }
      if (f.type === "textarea")
        return `<label>${esc(f.label)}<textarea name="${name}" rows="3" maxlength="2000" ${req}>${esc(val)}</textarea></label>`;
      if (f.type === "boolean")
        return `<label class="check-line"><input type="checkbox" name="${name}" ${val === true ? "checked" : ""}>${esc(f.label)}</label>`;
      const type = f.type === "number" ? "number" : f.type === "date" ? "date" : f.type === "phone" ? "tel" : "text";
      return `<label>${esc(f.label)}<input name="${name}" type="${type}" ${f.type === "number" ? 'step="any"' : ""} value="${esc(val)}" ${req}></label>`;
    })
    .join("")}</div>`;
}

function collectMeta(entity, form) {
  const defs = fieldDefs(entity);
  const meta = {};
  for (const f of defs) {
    if (f.type === "multiselect") {
      const els = form.querySelectorAll(`[name="meta__${CSS.escape(f.key)}"]`);
      const arr = [...els].filter((el) => el.checked).map((el) => el.value);
      if (arr.length) meta[f.key] = arr;
      continue;
    }
    const el = form.elements["meta__" + f.key];
    if (!el) continue;
    if (f.type === "boolean") {
      meta[f.key] = !!el.checked;
    } else if (f.type === "number") {
      if (el.value !== "") meta[f.key] = Number(el.value);
    } else {
      if (el.value.trim() !== "") meta[f.key] = el.value.trim();
    }
  }
  return meta;
}

function renderMetaSummary(entity, meta = {}) {
  const defs = fieldDefs(entity).filter((f) => {
    const v = meta[f.key];
    return v !== undefined && v !== "" && !(Array.isArray(v) && !v.length);
  });
  if (!defs.length) return "";
  return `<div class="meta-grid">${defs
    .map(
      (f) =>
        `<div class="meta-item"><small>${esc(f.label)}</small><b>${esc(
          f.type === "boolean"
            ? meta[f.key] ? t("yes") : t("no")
            : Array.isArray(meta[f.key])
              ? meta[f.key].join(", ")
              : meta[f.key],
        )}</b></div>`,
    )
    .join("")}</div>`;
}

function openBuilder(firstRun = false) {
  const curMods = Array.isArray(db.workspace.cfg?.modules)
    ? [...db.workspace.cfg.modules]
    : ["briefing", "clients", "deals", "payments", "reports"];
  const mods = new Set(curMods);
  const stages = db.workspace.stages.map((s) => ({ ...s }));
  const fields = {
    account: db.workspace.fields.account.map((f) => ({ ...f })),
    deal: db.workspace.fields.deal.map((f) => ({ ...f })),
  };
  const recipeIds = new Set();
  let curName = db.workspace.name;
  let curCurrency = db.workspace.currency;
  let curUseHealth = db.workspace.cfg?.use_health !== false;
  let curOwnOnly = !!db.workspace.cfg?.own_only;
  const labels = { ...(db.workspace.cfg?.labels || {}) };
  const colorMeta = [
    ["purple", "Фиолетовый", "#7c5cff"],
    ["blue", "Синий", "#2f7df6"],
    ["orange", "Оранжевый", "#f59e0b"],
    ["green", "Зелёный", "#16a34a"],
    ["red", "Красный", "#ef4444"],
  ];
  const slugId = (prefix, label) =>
    (String(label || "")
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "_")
      .replace(/^_|_$/g, "")
      .slice(0, 20) || prefix) +
    "_" +
    Math.random().toString(36).slice(2, 6);

  const hasField = (ent, key) => fields[ent].some((f) => f.key === key);

  const move = (arr, idx, dir) => {
    const target = idx + dir;
    if (target < 0 || target >= arr.length) return;
    [arr[idx], arr[target]] = [arr[target], arr[idx]];
  };

  const paint = () => {
    const syncDraft = () => {
      const form = $("#builderForm");
      if (!form) return;
      curName = form.name.value;
      curCurrency = form.currency.value;
      curUseHealth = !!form.use_health?.checked;
      curOwnOnly = !!form.own_only?.checked;
      for (const k of ["clients", "newClient", "deals", "newDeal"]) {
        if (form.elements["lbl_" + k]) labels[k] = form.elements["lbl_" + k].value.trim();
      }
      form.querySelectorAll("[data-si]").forEach((row) => {
        const s = stages[Number(row.dataset.si)];
        if (!s) return;
        s.name = row.querySelector('[data-sf="name"]').value;
        s.kind = row.querySelector('[data-sf="kind"]').value;
      });
      form.querySelectorAll("[data-fi]").forEach((row) => {
        const f = fields[row.dataset.ent]?.[Number(row.dataset.fi)];
        if (!f) return;
        f.label = row.querySelector('[data-ff="label"]').value;
        f.type = row.querySelector('[data-ff="type"]').value;
        f.required = row.querySelector('[data-ff="required"]').checked;
        f.show_card = !!row.querySelector('[data-ff="show_card"]')?.checked;
        f.show_table = !!row.querySelector('[data-ff="show_table"]')?.checked;
        if (f.type === "select" || f.type === "multiselect")
          f.options = row
            .querySelector('[data-ff="options"]')
            .value.split(",")
            .map((x) => x.trim())
            .filter(Boolean);
        else delete f.options;
      });
    };

    const showStages = mods.has("deals") || mods.has("installments");
    const showAuto = mods.has("automations");
    const stageRow = (s, i) =>
      `<div class="setup-row" data-si="${i}" data-color="${esc(s.color)}">
        <div class="move-btns"><button type="button" class="square mini-act" data-smov="${i}:-1" title="Вверх">↑</button><button type="button" class="square mini-act" data-smov="${i}:1" title="Вниз">↓</button></div>
        <input data-sf="name" value="${esc(s.name)}" maxlength="40" placeholder="Название этапа" required>
        <select data-sf="kind">${["open", "won", "lost"].map((k) => `<option value="${k}" ${s.kind === k ? "selected" : ""}>${esc(t("kind_" + k))}</option>`).join("")}</select>
        <div class="color-swatches" role="radiogroup" aria-label="Цвет этапа">
          ${colorMeta.map(([cid, label, hex]) => `<button type="button" class="swatch ${s.color === cid ? "on" : ""}" style="--sw:${hex}" data-scol="${i}:${cid}" title="${label}" aria-label="${label}"></button>`).join("")}
        </div>
        <button type="button" class="square" data-sdel="${i}">${I("trash")}</button>
      </div>`;
    const fieldRow = (entity, f, i) =>
      `<div class="field-row bld-field-row" data-ent="${entity}" data-fi="${i}">
        <div class="move-btns"><button type="button" class="square mini-act" data-fmov="${entity}:${i}:-1" title="Вверх">↑</button><button type="button" class="square mini-act" data-fmov="${entity}:${i}:1" title="Вниз">↓</button></div>
        <input data-ff="label" value="${esc(f.label)}" maxlength="48" placeholder="Название поля" required>
        <select data-ff="type">${FIELD_TYPE_OPTIONS.map(([tp, lbl]) => `<option value="${tp}" ${f.type === tp ? "selected" : ""}>${esc(lbl)}</option>`).join("")}</select>
        <input data-ff="options" value="${esc((f.options || []).join(", "))}" placeholder="Варианты через запятую" ${f.type === "select" || f.type === "multiselect" ? "" : "disabled"}>
        <div class="bld-flags">
          <label class="check-line" title="Обязательное поле"><input type="checkbox" data-ff="required" ${f.required ? "checked" : ""}>Обяз.</label>
          ${entity === "deal" ? `<label class="check-line" title="Показывать на карточке канбана"><input type="checkbox" data-ff="show_card" ${f.show_card ? "checked" : ""}>Карт.</label>` : `<label class="check-line" title="Колонка в таблице клиентов"><input type="checkbox" data-ff="show_table" ${f.show_table ? "checked" : ""}>Табл.</label>`}
        </div>
        <button type="button" class="square" data-fdel="${entity}:${i}">${I("trash")}</button>
      </div>`;

    modal.classList.add("builder-dlg");
    modal.innerHTML =
      head(
        firstRun ? "Соберите свою CRM" : "Конструктор CRM",
        B("", "close", "x", "square", t("close")),
      ) +
      `<form class="setup-form" id="builderForm">
        <p class="bld-lead">${firstRun ? "Вы выбрали «Пустую CRM». Отметьте нужные разделы, названия, этапы и поля — всё лишнее скроется, а поменять набор можно в любой момент в Настройках." : "Единая настройка под ваш бизнес: разделы, словарь, этапы, поля карточек и права команды."}</p>
        <div class="two">
          ${field("Название бизнеса", "name", curName, "text", 'maxlength="80"')}
          ${select("Валюта", "currency", CURRENCIES, curCurrency)}
        </div>
        <div class="bld-toggles">
          <label class="check-line"><input type="checkbox" name="use_health" ${curUseHealth ? "checked" : ""}>Показывать рейтинг клиентов (0–100) и риски</label>
          <label class="check-line"><input type="checkbox" name="own_only" ${curOwnOnly ? "checked" : ""}>Менеджеры видят только свои клиенты и сделки</label>
        </div>
        <details class="k-more">
          <summary>Свои названия разделов (например: Ученики, Записи, Заказ-наряды)</summary>
          <div class="k-more-body inst-grid">
            <label>Клиенты (мн. число)<input name="lbl_clients" maxlength="32" value="${esc(labels.clients || "")}" placeholder="По умолчанию: Клиенты"></label>
            <label>Кнопка нового клиента<input name="lbl_newClient" maxlength="32" value="${esc(labels.newClient || "")}" placeholder="Добавить клиента"></label>
            <label>Сделки (мн. число)<input name="lbl_deals" maxlength="32" value="${esc(labels.deals || "")}" placeholder="Сделки"></label>
            <label>Кнопка новой сделки<input name="lbl_newDeal" maxlength="32" value="${esc(labels.newDeal || "")}" placeholder="Новая сделка"></label>
          </div>
        </details>
        <div class="detail-block">
          ${head("1. Разделы CRM", `<small>${mods.size} из ${CRM_MODULES.length}</small>`)}
          <div class="bld-presets">
            ${BUILDER_PRESETS.map(([pid, label]) => `<button type="button" data-bpreset="${pid}">${esc(label)}</button>`).join("")}
          </div>
          <div class="bld-grid">
            ${CRM_MODULES.map(([id, ic, title, desc]) => {
              const on = mods.has(id);
              return `<button type="button" class="bld-card ${on ? "on" : ""}" data-bmod="${id}" aria-pressed="${on}">
                <span class="bld-ic">${I(ic, 18)}</span>
                <span class="bld-txt"><b>${esc(title)}</b><small>${esc(desc)}</small></span>
                <span class="bld-chk">${on ? I("check", 14) : ""}</span>
              </button>`;
            }).join("")}
          </div>
        </div>
        ${showStages ? `<div class="detail-block">
          ${head("2. Этапы воронки", '<button type="button" id="bldAddStage">' + I("plus") + "Добавить этап</button>")}
          ${stages.map(stageRow).join("")}
        </div>` : ""}
        <div class="detail-block">
          ${head(showStages ? "3. Поля карточек" : "2. Поля карточек", '<div class="tools"><button type="button" id="bldAddAcc">' + I("plus") + 'Поле клиента</button><button type="button" id="bldAddDeal">' + I("plus") + "Поле сделки</button></div>")}
          <small>Быстро добавить готовые поля (до 15 на каждую сущность):</small>
          <div class="bld-chips">
            ${FIELD_CHIPS.map(([ent, key, label], idx) => `<button type="button" class="${hasField(ent, key) ? "on" : ""}" data-bchip="${idx}">${hasField(ent, key) ? "✓ " : "+ "}${esc(label)} <em>${ent === "account" ? "клиент" : "сделка"}</em></button>`).join("")}
          </div>
          ${fields.account.length ? `<small class="bld-sub">Клиент (${fields.account.length}/15)</small>${fields.account.map((f, i) => fieldRow("account", f, i)).join("")}` : ""}
          ${fields.deal.length ? `<small class="bld-sub">Сделка (${fields.deal.length}/15)</small>${fields.deal.map((f, i) => fieldRow("deal", f, i)).join("")}` : ""}
          ${!fields.account.length && !fields.deal.length ? "<small>Пока нет доп. полей — выберите готовые выше или добавьте своё.</small>" : ""}
        </div>
        ${showAuto && (db.recipes || []).length ? `<div class="detail-block">
          ${head((showStages ? "4" : "3") + ". Стартовые автоматизации", "<small>По желанию</small>")}
          <div class="bld-recipes">
            ${(db.recipes || []).map((rc) => `<label class="bld-rc"><input type="checkbox" data-brc="${esc(rc.id)}" ${recipeIds.has(rc.id) ? "checked" : ""}><span><b>${esc(rc.title)}</b><small>${esc(rc.desc)}</small></span></label>`).join("")}
          </div>
        </div>` : ""}
        <div class="bld-foot">
          ${firstRun ? '<button type="button" id="bldSkip">Пропустить (базовый набор)</button>' : '<button type="button" data-a="close">Отмена</button>'}
          <button type="submit" class="dark">${firstRun ? "Собрать CRM" : "Сохранить конфигурацию"}</button>
        </div>
      </form>`;
    if (!modal.open) modal.showModal();
    refresh();

    modal.querySelectorAll("[data-bmod]").forEach((btn) => {
      btn.onclick = () => {
        syncDraft();
        const id = btn.dataset.bmod;
        if (mods.has(id)) {
          if (mods.size <= 1) return toast("Оставьте хотя бы один раздел");
          mods.delete(id);
          if (id === "installments") mods.delete("debtors");
        } else {
          mods.add(id);
          if (id === "installments") {
            mods.add("deals");
            mods.add("payments");
            mods.add("debtors");
          }
        }
        paint();
      };
    });
    modal.querySelectorAll("[data-bpreset]").forEach((btn) => {
      btn.onclick = () => {
        syncDraft();
        const p = BUILDER_PRESETS.find((x) => x[0] === btn.dataset.bpreset);
        if (!p) return;
        mods.clear();
        p[2].forEach((m) => mods.add(m));
        paint();
      };
    });
    modal.querySelectorAll("[data-bchip]").forEach((btn) => {
      btn.onclick = () => {
        syncDraft();
        const [ent, key, label, type, options] = FIELD_CHIPS[Number(btn.dataset.bchip)];
        const existingIdx = fields[ent].findIndex((f) => f.key === key);
        if (existingIdx >= 0) fields[ent].splice(existingIdx, 1);
        else if (fields[ent].length < 15)
          fields[ent].push(
            options
              ? { key, label, type, options: [...options], required: false, show_card: ent === "deal", show_table: ent === "account" }
              : { key, label, type, required: false, show_card: ent === "deal", show_table: ent === "account" },
          );
        else toast("Максимум 15 полей");
        paint();
      };
    });
    modal.querySelectorAll("[data-brc]").forEach((chk) => {
      chk.onchange = () => {
        if (chk.checked) recipeIds.add(chk.dataset.brc);
        else recipeIds.delete(chk.dataset.brc);
      };
    });
    const addStageBtn = $("#bldAddStage");
    if (addStageBtn)
      addStageBtn.onclick = () => {
        syncDraft();
        if (stages.length >= 12) return toast("Максимум 12 этапов");
        stages.push({
          id: slugId("stage", "new"),
          name: "Новый этап",
          kind: "open",
          color: "blue",
        });
        paint();
      };
    $("#bldAddAcc").onclick = () => {
      syncDraft();
      if (fields.account.length >= 15) return toast("Максимум 15 полей");
      fields.account.push({
        key: slugId("acc", "field"),
        label: "Поле клиента",
        type: "text",
        required: false,
        show_table: false,
      });
      paint();
    };
    $("#bldAddDeal").onclick = () => {
      syncDraft();
      if (fields.deal.length >= 15) return toast("Максимум 15 полей");
      fields.deal.push({
        key: slugId("deal", "field"),
        label: "Поле сделки",
        type: "text",
        required: false,
        show_card: false,
      });
      paint();
    };
    modal.querySelectorAll("[data-smov]").forEach((btn) => {
      btn.onclick = () => {
        syncDraft();
        const [idx, dir] = btn.dataset.smov.split(":").map(Number);
        move(stages, idx, dir);
        paint();
      };
    });
    modal.querySelectorAll("[data-fmov]").forEach((btn) => {
      btn.onclick = () => {
        syncDraft();
        const [ent, idx, dir] = btn.dataset.fmov.split(":");
        move(fields[ent], Number(idx), Number(dir));
        paint();
      };
    });
    modal.querySelectorAll("[data-scol]").forEach((btn) => {
      btn.onclick = () => {
        syncDraft();
        const [idx, color] = btn.dataset.scol.split(":");
        stages[Number(idx)].color = color;
        paint();
      };
    });
    modal.querySelectorAll("[data-sdel]").forEach((btn) => {
      btn.onclick = () => {
        syncDraft();
        if (stages.length <= 3) return toast("Нужно минимум 3 этапа");
        stages.splice(Number(btn.dataset.sdel), 1);
        paint();
      };
    });
    modal.querySelectorAll("[data-fdel]").forEach((btn) => {
      btn.onclick = () => {
        syncDraft();
        const [ent, idx] = btn.dataset.fdel.split(":");
        fields[ent].splice(Number(idx), 1);
        paint();
      };
    });
    modal.querySelectorAll('[data-ff="type"]').forEach((sel) => {
      sel.onchange = () => {
        syncDraft();
        paint();
      };
    });
    const skipBtn = $("#bldSkip");
    if (skipBtn)
      skipBtn.onclick = () => {
        modal.close();
        commit("workspace/cfg", {
          modules: [...mods],
          builder_done: true,
        });
      };
    $("#builderForm").onsubmit = (e) => {
      e.preventDefault();
      syncDraft();
      if (stages.length < 3) return toast("Нужно минимум 3 этапа");
      if (!stages.some((s) => s.kind === "open"))
        return toast("Нужен хотя бы один рабочий этап");
      if (!stages.some((s) => s.kind === "won"))
        return toast("Нужен хотя бы один этап успеха");
      if (!stages.some((s) => s.kind === "lost"))
        return toast("Нужен хотя бы один этап отказа");
      const cleanLabels = {};
      for (const [k, v] of Object.entries(labels)) {
        if (v && v.trim()) cleanLabels[k] = v.trim();
      }
      modal.close();
      commit(
        "workspace/settings",
        {
          name: curName.trim() || db.workspace.name,
          currency: curCurrency,
          stages,
          fields,
          cfg: {
            modules: [...mods],
            builder_done: true,
            use_health: curUseHealth,
            own_only: curOwnOnly,
            labels: cleanLabels,
          },
          recipe_ids: [...recipeIds],
        },
        () => {
          page = firstEnabledPage();
          location.hash = slugs[page];
          render();
        },
      );
    };
  };
  paint();
}

function confirmAction(title, text, path, data) {
  popup(
    title,
    "<p>" + esc(text) + "</p>",
    () => commit(path, data),
    t("confirm"),
  );
}

let clientTab = "all",
  clientQuery = "",
  debtorTab = "all";

function clientsPage() {
  const ru = I18N.get() === "ru";
  const showH = useHealth();
  const tableFields = fieldDefs("account").filter((f) => f.show_table && f.key !== "phone");
  const filterFields = fieldDefs("account").filter((f) => f.type === "select" || f.type === "boolean");
  const listFor = (f) =>
    !showH
      ? db.accounts
      : f === "risk"
        ? risk()
        : f === "unrated"
          ? db.accounts.filter((a) => a.health === null)
          : db.accounts;
  const items = listFor(clientTab).filter((a) => {
    if (
      clientAssignee === "mine" && a.assignee !== db.me.id ||
      clientAssignee === "none" && a.assignee ||
      clientAssignee !== "all" && clientAssignee !== "mine" && clientAssignee !== "none" && a.assignee !== clientAssignee
    ) return false;
    for (const [fk, fv] of Object.entries(clientFieldFilters)) {
      if (!fv) continue;
      const actual = a.meta?.[fk];
      if (fv === "__yes" && actual !== true) return false;
      if (fv === "__no" && actual === true) return false;
      if (fv !== "__yes" && fv !== "__no" && actual !== fv) return false;
    }
    const hay = [
      a.name,
      a.phone,
      a.email,
      ...Object.values(a.meta || {}).map((v) => (Array.isArray(v) ? v.join(" ") : String(v))),
    ]
      .join(" ")
      .toLowerCase();
    return hay.includes(clientQuery.toLowerCase());
  });
  const rows = items.map((a) => {
    const idx = db.accounts.indexOf(a);
    const phone =
      a.phone ||
      a.meta?.phone ||
      db.contacts.find((c) => c.account === a.id && c.phone)?.phone ||
      a.email ||
      "—";
    const deals = db.deals.filter((d) => d.account === a.id);
    const paid = db.payments
      .filter((p) => p.account === a.id)
      .reduce((s, p) => s + p.cents, 0);
    const nowDay = today();
    let owed = 0,
      late = 0,
      nextDue = "";
    for (const d of deals) {
      const sch = d.meta?._plan?.schedule || [];
      for (const r of sch) {
        const rem = r.cents - (r.paid_cents || 0);
        if (rem <= 0) continue;
        owed += rem;
        if (r.due < nowDay) late += rem;
        if (!nextDue || r.due < nextDue) nextDue = r.due;
      }
    }
    const hp =
      a.health === null
        ? pill(t("unrated"))
        : pill(a.health, a.health < 60 ? "red" : a.health >= 80 ? "green" : "orange");
    const extraCols = tableFields.map((f) => {
      const val = a.meta?.[f.key];
      if (val === undefined || val === "") return "—";
      if (f.type === "boolean") return val ? t("yes") : t("no");
      return esc(Array.isArray(val) ? val.join(", ") : val);
    });
    if (isInstallmentMode()) {
      return [
        B(esc(a.name), "account:" + idx, "", "plain"),
        esc(phone),
        deals.length + "",
        usd(owed),
        late ? pill(usd(late), "red") : "—",
        nextDue ? esc(nextDue) : "—",
        ...extraCols,
      ];
    }
    return [
      B(esc(a.name), "account:" + idx, "", "plain"),
      esc(phone),
      deals.length + "",
      usd(paid),
      ...(showH ? [hp] : []),
      ...extraCols,
      esc(memberName(a.assignee) || a.source),
    ];
  });
  const cols = isInstallmentMode()
    ? [tu("clients"), t("phone"), tu("nav1"), t("inst_left"), t("inst_overdue"), ru ? "След. платёж" : "Next due", ...tableFields.map((f) => esc(f.label))]
    : [tu("clients"), t("phone") + " / Email", tu("nav1"), t("net_payments"), ...(showH ? [ru ? "Рейтинг" : "Rating"] : []), ...tableFields.map((f) => esc(f.label)), (db.members?.length || 0) > 1 ? "Ответств." : t("col_source")];
  const extraFilters = [
    (db.members?.length || 0) > 1
      ? `<select class="mini-select" data-clif="assignee"><option value="all" ${clientAssignee === "all" ? "selected" : ""}>Все сотрудники</option><option value="mine" ${clientAssignee === "mine" ? "selected" : ""}>Мои</option><option value="none" ${clientAssignee === "none" ? "selected" : ""}>Без ответств.</option>${db.members.map((m) => `<option value="${esc(m.id)}" ${clientAssignee === m.id ? "selected" : ""}>${esc(m.name)}</option>`).join("")}</select>`
      : "",
    ...filterFields.slice(0, 3).map((f) =>
      f.type === "boolean"
        ? `<select class="mini-select" data-clif="f:${esc(f.key)}"><option value="">${esc(f.label)}: все</option><option value="__yes" ${clientFieldFilters[f.key] === "__yes" ? "selected" : ""}>Да</option><option value="__no" ${clientFieldFilters[f.key] === "__no" ? "selected" : ""}>Нет</option></select>`
        : `<select class="mini-select" data-clif="f:${esc(f.key)}"><option value="">${esc(f.label)}: все</option>${f.options.map((o) => `<option value="${esc(o)}" ${clientFieldFilters[f.key] === o ? "selected" : ""}>${esc(o)}</option>`).join("")}</select>`,
    ),
  ].filter(Boolean).join("");
  return card(
    "",
    `<div class="k-toolbar">
      <div class="cli-search">${I("search", 15)}<input class="clifind" value="${esc(clientQuery)}" placeholder="${esc(ru ? "Имя, телефон, email…" : "Name, phone, email…")}"></div>
      ${extraFilters ? `<div class="tools">${extraFilters}</div>` : ""}
      ${showH ? `<div class="seg cli-tabs">
        ${B(t("all") + " · " + db.accounts.length, "clitab:all", "", clientTab === "all" ? "dark" : "")}
        ${B(t("at_risk") + " · " + risk().length, "clitab:risk", "", clientTab === "risk" ? "dark" : "")}
        ${B(t("unrated") + " · " + db.accounts.filter((a) => a.health === null).length, "clitab:unrated", "", clientTab === "unrated" ? "dark" : "")}
      </div>` : ""}
    </div>
    <div id="clitable">${grid(cols, rows, t("no_records"))}</div>`,
  );
}

function debtorsPage() {
  const nowDay = today();
  if (!isInstallmentMode()) {
    return card(
      t("at_risk"),
      accountList(risk()),
      control(esc(tu("newClient")), "account", "plus", "dark"),
      esc(t("health_below")),
    );
  }
  const all = installmentStats().overdueRows;
  const nCall = all.filter((x) => !x.row.promise_day).length;
  const nProm = all.filter((x) => x.row.promise_day && x.row.promise_day >= nowDay).length;
  const nBrk = all.filter((x) => x.row.promise_day && x.row.promise_day < nowDay).length;
  const list = all.filter((x) => {
    const pd = x.row.promise_day;
    if (debtorTab === "call") return !pd;
    if (debtorTab === "promised") return pd && pd >= nowDay;
    if (debtorTab === "broken") return pd && pd < nowDay;
    return true;
  });
  const rows = list.map((item, seed) => {
    const dIdx = db.deals.indexOf(item.deal);
    const phone = dealPhone(item.deal, item.account);
    const wa = waLink(
      phone,
      waReminderText(item.account?.name || "", item.row.n, item.deal.name, usd(item.remaining), item.row.due, seed),
    );
    const pd = item.row.promise_day;
    const pBadge = pd
      ? pill((pd < nowDay ? t("deb_broken") : t("deb_promised")) + " " + pd, pd < nowDay ? "red" : "blue")
      : "—";
    return [
      B(esc(item.account?.name || "—") + "<small>" + esc(item.deal.name) + "</small>", "deal:" + dIdx, "", "tasklink"),
      esc(phone || "—"),
      pill(t("inst_days_late", { n: item.daysLate }), "red"),
      pBadge,
      "<b>" + usd(item.remaining) + "</b>",
      `<div class="tools">${wa ? `<a class="wa-link" href="${esc(wa)}" target="_blank" rel="noreferrer">${esc(t("inst_whatsapp"))}</a>` : ""}${write ? B(esc(t("deb_promise_btn")), "instpromise:" + dIdx + ":" + item.index, "calendar-days", "mini-act") + B(esc(t("inst_accept_pay")), "instpay:" + dIdx + ":" + item.index, "check", "dark mini-act") : ""}</div>`,
    ];
  });
  return card(
    "",
    `<div class="k-toolbar">
      <div class="seg cli-tabs">
        ${B(t("deb_all") + " · " + all.length, "debtab:all", "", debtorTab === "all" ? "dark" : "")}
        ${B(t("deb_call") + " · " + nCall, "debtab:call", "", debtorTab === "call" ? "dark" : "")}
        ${B(t("deb_promised") + " · " + nProm, "debtab:promised", "", debtorTab === "promised" ? "dark" : "")}
        ${B(t("deb_broken") + " · " + nBrk, "debtab:broken", "", debtorTab === "broken" ? "dark" : "")}
      </div>
      <small>${esc(t("inst_overdue"))}: <b>${usd(installmentStats().overdueCents)}</b></small>
    </div>` + grid([t("accounts"), t("phone"), t("inst_overdue"), t("deb_promise_title"), t("value"), ""], rows, t("all_clear")),
  );
}

function openAccountForm(x) {
  const ru = I18N.get() === "ru";
  const showH = useHealth();
  const restDefs = fieldDefs("account").filter((f) => f.key !== "phone");
  const restInputs = restDefs.length ? renderCustomInputs("account", x?.meta).replace(/<div class="detail-block">.*?<\/div>/, "") : "";
  const extraInputs = restDefs
    .map((f) => {
      const val = x?.meta?.[f.key] ?? (f.type === "multiselect" ? [] : "");
      const name = "meta__" + f.key;
      const req = f.required ? "required" : "";
      if (f.type === "select")
        return `<label>${esc(f.label)}<select name="${name}" ${req}><option value="">—</option>${f.options.map((o) => `<option value="${esc(o)}" ${o === val ? "selected" : ""}>${esc(o)}</option>`).join("")}</select></label>`;
      if (f.type === "multiselect") {
        const picked = new Set(Array.isArray(val) ? val : []);
        return `<div class="ms-field"><small>${esc(f.label)}</small><div class="ms-chips">${f.options.map((o) => `<label class="ms-chip"><input type="checkbox" name="${name}" value="${esc(o)}" ${picked.has(o) ? "checked" : ""}>${esc(o)}</label>`).join("")}</div></div>`;
      }
      if (f.type === "textarea")
        return `<label>${esc(f.label)}<textarea name="${name}" rows="3" maxlength="2000" ${req}>${esc(val)}</textarea></label>`;
      if (f.type === "boolean")
        return `<label class="check-line"><input type="checkbox" name="${name}" ${val === true ? "checked" : ""}>${esc(f.label)}</label>`;
      return `<label>${esc(f.label)}<input name="${name}" type="${f.type === "number" ? "number" : f.type === "date" ? "date" : f.type === "phone" ? "tel" : "text"}" value="${esc(val)}" ${req}></label>`;
    })
    .join("");
  const phoneVal = x?.phone || x?.meta?.phone || "";
  popup(
    x ? t("edit_account") : tu("newClient"),
    `<small class="k-sub">${ru ? "Достаточно имени — остальные данные можно заполнить позже." : "Name is enough — you can add details anytime."}</small>
     <div class="inst-grid">
       ${field(t("company"), "name", x?.name, "text", 'maxlength="140"')}
       <label>${esc(t("phone"))}<input name="phone" type="tel" placeholder="+7 (999) 123-45-67" value="${esc(phoneVal)}"></label>
     </div>
     ${(db.members?.length || 0) > 1 ? select("Ответственный", "assignee", memberOpts(), x?.assignee || "") : ""}
     <details class="k-more" ${x ? "open" : ""}>
       <summary>${ru ? "Email, заметки и доп. поля" : "Email, notes & extra fields"}</summary>
       <div class="k-more-body">
         <div class="inst-grid">
           <label>${esc(t("contact_email"))}<input type="email" name="email" value="${esc(x?.email || "")}" maxlength="160"></label>
           ${showH ? `<label>${esc(t("health_label"))}<input name="health" type="number" min="0" max="100" value="${esc(x?.health ?? "")}"></label>` : ""}
         </div>
         ${extraInputs}
         <label>${esc(t("notes"))}<textarea name="notes" rows="3" maxlength="2000">${esc(x?.notes || "")}</textarea></label>
       </div>
     </details>
     ${x ? `<div class="tools">${admin(esc(t("delete")), "delaccount:" + db.accounts.indexOf(x), "trash")}${B(esc(t("record_payment")), "payment:" + db.accounts.indexOf(x), "credit-card")}</div>` : ""}`,
    (d, form) => {
      const meta = collectMeta("account", form);
      if (fieldDefs("account").some((f) => f.key === "phone") && d.phone) {
        meta.phone = d.phone.trim();
      }
      return commit("account", {
        name: d.name,
        phone: d.phone || "",
        email: d.email || "",
        notes: d.notes || "",
        health: !showH || d.health === "" || d.health === undefined ? (x?.health ?? null) : Number(d.health),
        assignee: d.assignee !== undefined ? d.assignee || null : x?.assignee || null,
        meta,
        id: x?.id,
        version: x?.version,
      });
    },
    x ? t("save") : tu("newClient"),
  );
}
function clients(kind = "clients") {
  clientTab = kind === "risk" ? "risk" : kind === "unrated" ? "unrated" : "all";
  return go(8);
}


function openDebtors() {
  let tab = "all";
  const nowDay = today();
  const paint = () => {
    const inst = installmentStats();
    const list = inst.overdueRows.filter((x) => {
      const pd = x.row.promise_day;
      if (tab === "call") return !pd;
      if (tab === "promised") return pd && pd >= nowDay;
      if (tab === "broken") return pd && pd < nowDay;
      return true;
    });
    const rows = list.map((item, seed) => {
      const phone = dealPhone(item.deal, item.account);
      const wa = waLink(
        phone,
        waReminderText(
          item.account?.name || "",
          item.row.n,
          item.deal.name,
          usd(item.remaining),
          item.row.due,
          seed,
        ),
      );
      const dIdx = db.deals.indexOf(item.deal);
      const pd = item.row.promise_day;
      const pBadge = pd
        ? pill(
            (pd < nowDay ? t("deb_broken") : t("deb_promised")) + " " + pd,
            pd < nowDay ? "red" : "blue",
          )
        : "";
      return [
        B(
          esc(item.account?.name || "—") + "<small>" + esc(item.deal.name) + "</small>",
          "deal:" + dIdx,
          "",
          "tasklink",
        ),
        pill(item.row.due, "red") + " " + pBadge,
        pill(t("inst_days_late", { n: item.daysLate }), "red"),
        usd(item.remaining),
        `<div class="tools">${
          wa ? `<a class="wa-link" href="${esc(wa)}" target="_blank" rel="noreferrer">${esc(t("inst_whatsapp"))}</a>` : ""
        }${write ? B(esc(t("deb_promise_btn")), "instpromise:" + dIdx + ":" + item.index, "calendar-days", "mini-act") + B(esc(t("inst_accept_pay")), "instpay:" + dIdx + ":" + item.index, "check", "dark mini-act") : ""}</div>`,
      ];
    });
    const body = $("#debList");
    if (body)
      body.innerHTML = grid(
        [t("accounts"), t("col_date"), t("inst_overdue"), t("value"), ""],
        rows,
        t("all_clear"),
      );
    refresh();
  };
  const all = installmentStats().overdueRows;
  const nCall = all.filter((x) => !x.row.promise_day).length;
  const nProm = all.filter((x) => x.row.promise_day && x.row.promise_day >= nowDay).length;
  const nBrk = all.filter((x) => x.row.promise_day && x.row.promise_day < nowDay).length;
  popup(
    t("inst_debtors") + " · " + usd(installmentStats().overdueCents),
    `<div class="cli-modal">
      <div class="seg cli-tabs">
        <button type="button" data-dt="all" class="dark">${esc(t("deb_all"))} · ${all.length}</button>
        <button type="button" data-dt="call">${esc(t("deb_call"))} · ${nCall}</button>
        <button type="button" data-dt="promised">${esc(t("deb_promised"))} · ${nProm}</button>
        <button type="button" data-dt="broken">${esc(t("deb_broken"))} · ${nBrk}</button>
      </div>
      <div id="debList"></div>
    </div>`,
  );
  modal.querySelectorAll("[data-dt]").forEach((btn) => {
    btn.onclick = () => {
      tab = btn.dataset.dt;
      modal.querySelectorAll("[data-dt]").forEach((b) =>
        b.classList.toggle("dark", b === btn),
      );
      paint();
    };
  });
  paint();
}

function openCalculator() {
  let cost = 100000,
    markupPct = 20,
    downPct = 20,
    months = 12,
    roundStep = wsCfg().rounding || 100,
    clientMode = false;
  const paint = () => {
    const costC = Math.round(cost * 100);
    const markupC = Math.round((costC * markupPct) / 100);
    const totalC = costC + markupC;
    const downC = Math.round((totalC * downPct) / 100);
    const sched = buildSchedule(totalC, downC, months, addMonths(today(), 1), roundStep);
    const monthlyC = sched[0]?.cents || 0;
    modal.innerHTML =
      head(
        esc(t("calc_btn")),
        `<button type="button" id="calcToggle" class="${clientMode ? "dark" : ""}">${esc(t("calc_client_mode"))}</button>` +
          B("", "close", "x", "square", t("close")),
      ) +
      `<div class="calc-view ${clientMode ? "calc-client" : ""}">
        ${clientMode ? `<small>${esc(t("calc_hide_hint"))}</small>` : ""}
        <div class="inst-grid">
          <label class="cost-only">${esc(t("inst_cost"))} (${esc(db.workspace.currency)})<input id="cCost" type="number" min="0" step="100" value="${cost}"></label>
          <label class="cost-only">${esc(t("inst_markup"))} (%)<input id="cMarkup" type="number" min="0" max="200" step="1" value="${markupPct}"><div class="pill-row">${[10, 15, 20, 25, 30].map((v) => `<button type="button" data-mk="${v}" class="${markupPct === v ? "dark" : ""}">${v}%</button>`).join("")}</div></label>
          <label>${esc(t("inst_down"))} (%)<input id="cDown" type="number" min="0" max="90" step="1" value="${downPct}"><div class="pill-row">${[0, 10, 20, 30, 50].map((v) => `<button type="button" data-dw="${v}" class="${downPct === v ? "dark" : ""}">${v}%</button>`).join("")}</div></label>
          <label>${esc(t("inst_months"))}<input id="cMo" type="number" min="1" max="60" value="${months}"><div class="pill-row">${[3, 6, 12, 24, 36].map((v) => `<button type="button" data-mo="${v}" class="${months === v ? "dark" : ""}">${v}</button>`).join("")}</div></label>
          <label class="cost-only">${esc(t("calc_rounding"))}<select id="cRound">${[0, 50, 100, 500].map((v) => `<option value="${v}" ${roundStep === v ? "selected" : ""}>${v ? v + " " + esc(db.workspace.currency) : esc(t("calc_round_none"))}</option>`).join("")}</select></label>
        </div>
        <div class="inst-summary">
          <div><small>${esc(t("inst_total"))}</small><b>${usd(totalC)}</b></div>
          <div><small>${esc(t("inst_down"))}</small><b>${usd(downC)}</b></div>
          <div><small>${esc(t("inst_monthly"))}</small><b>${usd(monthlyC)}</b></div>
        </div>
        <small>${esc(t("inst_no_penalties"))}</small>
        <div class="scroll" style="max-height:220px">${grid(["#", t("col_date"), t("value")], sched.map((r) => ["#" + r.n, r.due, usd(r.cents)]))}</div>
        ${write && db.accounts.length ? `<button type="button" id="cMakeDeal" class="dark">${esc(t("calc_create_deal"))}</button>` : ""}
      </div>`;
    if (!modal.open) modal.showModal();
    refresh();
    $("#calcToggle").onclick = () => {
      clientMode = !clientMode;
      paint();
    };
    const bindNum = (id, fn) => {
      const el = $(id);
      if (el) el.onchange = () => { fn(Number(el.value || 0)); paint(); };
    };
    bindNum("#cCost", (v) => (cost = Math.max(0, v)));
    bindNum("#cMarkup", (v) => (markupPct = Math.max(0, v)));
    bindNum("#cDown", (v) => (downPct = Math.max(0, Math.min(90, v))));
    bindNum("#cMo", (v) => (months = Math.max(1, Math.min(60, Math.round(v)))));
    bindNum("#cRound", (v) => (roundStep = v));
    modal.querySelectorAll("[data-mk]").forEach((b) => (b.onclick = () => { markupPct = Number(b.dataset.mk); paint(); }));
    modal.querySelectorAll("[data-dw]").forEach((b) => (b.onclick = () => { downPct = Number(b.dataset.dw); paint(); }));
    modal.querySelectorAll("[data-mo]").forEach((b) => (b.onclick = () => { months = Number(b.dataset.mo); paint(); }));
    const mk = $("#cMakeDeal");
    if (mk)
      mk.onclick = () => {
        modal.close();
        openDealForm(null, "", "", {
          cost_cents: costC,
          markup_cents: markupC,
          down_cents: downC,
          months,
          first_due: addMonths(today(), 1),
          roundStep,
        });
      };
  };
  paint();
}

function openCfgModal() {
  const c = wsCfg();
  popup(
    t("cfg_title"),
    `<label>${esc(t("calc_rounding"))}<select name="rounding">${[0, 50, 100, 500].map((v) => `<option value="${v}" ${c.rounding === v ? "selected" : ""}>${v ? v + " " + esc(db.workspace.currency) : esc(t("calc_round_none"))}</option>`).join("")}</select></label>
     <label>${esc(t("cfg_reqs"))}<textarea name="requisites" rows="4" placeholder="Сбер · +7 900 111-22-33&#10;Т-Банк · +7 900 444-55-66">${esc((c.requisites || []).join("\n"))}</textarea></label>
     <div class="quiet-row">
       <label class="check-line"><input type="checkbox" name="quiet_enabled" ${c.quiet_enabled ? "checked" : ""}>${esc(t("cfg_quiet"))}</label>
       <input type="number" name="quiet_from" min="0" max="23" value="${c.quiet_from}"> –
       <input type="number" name="quiet_to" min="0" max="23" value="${c.quiet_to}">
     </div>
     <label>${esc(t("cfg_off_days"))}<div class="dow-row">${[0, 1, 2, 3, 4, 5, 6].map((d) => `<label><input type="checkbox" name="dow_${d}" ${c.off_days.includes(d) ? "checked" : ""}>${esc(t("dow_" + d))}</label>`).join("")}</div></label>`,
    (d) => {
      const off_days = [0, 1, 2, 3, 4, 5, 6].filter((n) => d["dow_" + n]);
      const requisites = (d.requisites || "")
        .split("\n")
        .map((s) => s.trim())
        .filter(Boolean);
      return commit("workspace/cfg", {
        rounding: Number(d.rounding || 0),
        requisites,
        quiet_enabled: !!d.quiet_enabled,
        quiet_from: Number(d.quiet_from || 21),
        quiet_to: Number(d.quiet_to || 9),
        off_days,
      });
    },
    t("cfg_save"),
  );
}

function installmentView(deal) {
  const dIdx = db.deals.indexOf(deal);
  const acc = db.accounts.find((a) => a.id === deal.account);
  const plan = deal.meta?._plan;
  if (!plan?.schedule) return openDealForm(deal);
  const nowDay = today();
  const paidSched = plan.schedule.reduce((s, r) => s + (r.paid_cents || 0), 0);
  const totalSched = plan.schedule.reduce((s, r) => s + r.cents, 0);
  const left = Math.max(0, totalSched - paidSched);
  const pct = totalSched ? Math.round((paidSched / totalSched) * 100) : 100;
  const phone = dealPhone(deal, acc);
  const rows = plan.schedule.map((row, idx) => {
    const rem = row.cents - (row.paid_cents || 0);
    const late = rem > 0 && row.due < nowDay;
    const status =
      rem <= 0
        ? pill(t("inst_paid_st"), "green")
        : late
          ? pill(t("inst_days_late", { n: daysBetween(row.due, nowDay) }), "red")
          : (row.paid_cents || 0) > 0
            ? pill(t("inst_partial_st"), "orange")
            : pill(t("inst_wait_st"), "blue");
    const msg = t("inst_wa_msg", {
      client: acc?.name || "",
      n: row.n,
      item: deal.name,
      amount: usd(rem),
      date: row.due,
    });
    const wa = rem > 0 ? waLink(phone, msg) : "";
    return [
      "#" + row.n,
      row.due,
      usd(row.cents),
      usd(row.paid_cents || 0),
      status,
      rem > 0 && write
        ? `<div class="tools">${B(esc(t("inst_accept_pay")), "instpay:" + dIdx + ":" + idx, "check", "dark mini-act")}${B("", "instmove:" + dIdx + ":" + idx, "calendar-days", "square mini-act", t("inst_reschedule"))}${wa ? `<a class="wa-link" href="${esc(wa)}" target="_blank" rel="noreferrer">${esc(t("inst_whatsapp"))}</a>` : ""}</div>`
        : esc(row.paid_day || ""),
    ];
  });

  popup(
    deal.name,
    `<div class="contract-view">
      ${head(
        esc(acc?.name || t("unassigned")),
        pill(stageById(deal.stage).name, stageById(deal.stage).color) +
          B(esc(t("inst_print_contract")), "printcontract:" + dIdx, "printer") +
          control(esc(t("edit")), "editdeal:" + dIdx, "pencil"),
      )}
      <div class="inst-summary">
        <div><small>${esc(t("inst_total"))}</small><b>${usd(plan.cost_cents !== undefined ? plan.cost_cents + plan.markup_cents : deal.cents)}</b></div>
        <div><small>${esc(t("inst_down"))}</small><b>${usd(plan.down_cents)}</b></div>
        <div><small>${esc(t("inst_paid"))} / ${esc(t("inst_left"))}</small><b>${usd(paidSched)} / ${usd(left)}</b></div>
      </div>
      <div class="inst-progress"><i style="width:${pct}%"></i></div>
      <small>${esc(t("inst_no_penalties"))}${plan.guarantor ? " · " + esc(t("inst_guarantor")) + ": " + esc(plan.guarantor) + (plan.guarantor_phone ? " (" + esc(plan.guarantor_phone) + ")" : "") : ""}</small>
      <div class="detail-block">${head(t("inst_schedule"), pill(pct + "%", pct === 100 ? "green" : "blue"))}${grid(["#", t("col_date"), t("value"), t("inst_paid"), t("col_status"), ""], rows)}</div>
    </div>`,
  );
}

function printContract(deal) {
  const acc = db.accounts.find((a) => a.id === deal.account);
  const plan = deal.meta?._plan;
  if (!plan) return;
  let el = document.querySelector(".contract-print");
  if (!el) {
    el = document.createElement("div");
    el.className = "contract-print";
    document.body.appendChild(el);
  }
  const total = plan.cost_cents !== undefined ? plan.cost_cents + plan.markup_cents : deal.cents;
  const priceLine =
    plan.cost_cents !== undefined
      ? `<b>${esc(t("inst_cost"))}:</b> ${usd(plan.cost_cents)} · <b>${esc(t("inst_markup"))}:</b> ${usd(plan.markup_cents)} · `
      : "";
  el.innerHTML = `<h2>${esc(t("inst_contract_title"))} · ${esc(deal.name)}</h2>
    <p><b>${esc(t("inst_seller"))}:</b> ${esc(db.workspace.name)} &nbsp; | &nbsp; <b>${esc(t("inst_buyer"))}:</b> ${esc(acc?.name || "—")}</p>
    ${plan.guarantor ? `<p><b>${esc(t("inst_guarantor"))}:</b> ${esc(plan.guarantor)} ${esc(plan.guarantor_phone || "")}</p>` : ""}
    <p>${priceLine}<b>${esc(t("inst_total"))}:</b> ${usd(total)} · <b>${esc(t("inst_down"))}:</b> ${usd(plan.down_cents)} · <b>${esc(t("inst_remainder"))}:</b> ${usd(total - plan.down_cents)}</p>
    <p>${esc(t("inst_no_penalties"))}</p>
    <table><thead><tr><th>#</th><th>${esc(t("col_date"))}</th><th>${esc(t("value"))}</th><th>${esc(t("inst_paid"))}</th></tr></thead>
    <tbody>${plan.schedule.map((r) => `<tr><td>${r.n}</td><td>${r.due}</td><td>${usd(r.cents)}</td><td>${usd(r.paid_cents || 0)}</td></tr>`).join("")}</tbody></table>
    <div class="cp-sigs"><div>${esc(t("inst_sig_seller"))}</div><div>${esc(t("inst_sig_buyer"))}</div><div>${esc(t("inst_sig_guarantor"))}</div></div>`;
  document.body.classList.add("printing-contract");
  window.print();
  setTimeout(() => document.body.classList.remove("printing-contract"), 400);
}

function openContractStudio(dItem, defaultStage = "", defaultAccount = "", preset = null) {
  const ru = I18N.get() === "ru";
  const existingPlan = dItem?.meta?._plan || null;
  let name = dItem?.name || "";
  let account = dItem?.account || defaultAccount || db.accounts[0]?.id || "";
  let stage = defaultStage || dItem?.stage || stagesList()[0]?.id || "";
  let close_day = dItem?.close_day || today();
  let cost = preset ? preset.cost_cents / 100 : existingPlan?.cost_cents !== undefined ? existingPlan.cost_cents / 100 : dItem ? dItem.cents / 100 : 0;
  let markupMode = "pct";
  let markupVal = preset && preset.cost_cents ? Math.round((preset.markup_cents / preset.cost_cents) * 100) : existingPlan?.markup_cents && existingPlan?.cost_cents ? Math.round((existingPlan.markup_cents / existingPlan.cost_cents) * 100) : 20;
  let downMode = "pct";
  let downVal = 20;
  if (preset && preset.cost_cents + preset.markup_cents > 0) {
    downMode = "abs";
    downVal = preset.down_cents / 100;
  } else if (existingPlan) {
    downMode = "abs";
    downVal = existingPlan.down_cents / 100;
  }
  let months = preset ? preset.months : existingPlan ? existingPlan.months : 12;
  let firstDue = preset?.first_due || existingPlan?.first_due || addMonths(today(), 1);
  let roundStep = preset?.roundStep ?? wsCfg().rounding ?? 100;
  let guarantor = existingPlan?.guarantor || "";
  let guarantorPhone = existingPlan?.guarantor_phone || "";

  const compute = () => {
    const costC = Math.round(Math.max(0, cost) * 100);
    const markupC = markupMode === "pct" ? Math.round((costC * Math.max(0, markupVal)) / 100) : Math.round(Math.max(0, markupVal) * 100);
    const totalC = costC + markupC;
    const downC = downMode === "pct" ? Math.round((totalC * Math.min(90, Math.max(0, downVal))) / 100) : Math.min(totalC, Math.round(Math.max(0, downVal) * 100));
    const sched = buildSchedule(totalC, downC, Math.max(1, Math.min(60, months)), firstDue, roundStep);
    return { costC, markupC, totalC, downC, remC: Math.max(0, totalC - downC), monthlyC: sched[0]?.cents || 0, sched };
  };

  const paint = () => {
    const c = compute();
    const missing = [];
    if (!account) missing.push(ru ? "клиент" : "client");
    if (!name.trim()) missing.push(ru ? "название товара" : "item name");
    if (c.costC <= 0) missing.push(ru ? "цена товара" : "item price");
    modal.innerHTML =
      head(esc(dItem ? t("edit_deal") : tu("newDeal")), B("", "close", "x", "square", t("close"))) +
      `<div class="cs-grid">
        <div class="cs-left">
          <div class="cs-sec">
            <h4>${ru ? "Участники" : "Parties"}</h4>
            <div class="inst-grid">
              <label>${esc(tu("clients"))}<select id="csAcc">${db.accounts.map((a) => `<option value="${esc(a.id)}" ${a.id === account ? "selected" : ""}>${esc(a.name)}</option>`).join("")}</select></label>
              <label>${esc(t("inst_guarantor"))}<input id="csGuar" value="${esc(guarantor)}" placeholder="${ru ? "Необязательно" : "Optional"}"></label>
            </div>
            <label>${esc(t("inst_guarantor_phone"))}<input id="csGPh" value="${esc(guarantorPhone)}" placeholder="+7 ..."></label>
          </div>
          <div class="cs-sec">
            <h4>${ru ? "Товар и стоимость" : "Item & price"}</h4>
            <div class="inst-grid">
              <label>${esc(t("opportunity"))}<input id="csName" value="${esc(name)}" placeholder="${esc(tu("dealPh"))}"></label>
              <label>${esc(t("inst_cost"))} (${esc(db.workspace.currency)})<input id="csCost" type="number" min="0" step="100" value="${cost || ""}"></label>
            </div>
          </div>
          <div class="cs-sec">
            <h4>${ru ? "Условия рассрочки" : "Terms"}</h4>
            <div class="cs-terms">
              <div>
                <div class="row"><small>${esc(t("inst_markup"))}</small><div class="seg cs-seg"><button type="button" data-mm="pct" class="${markupMode === "pct" ? "dark" : ""}">%</button><button type="button" data-mm="abs" class="${markupMode === "abs" ? "dark" : ""}">${esc(db.workspace.currency)}</button></div></div>
                <input id="csMarkup" type="number" min="0" step="1" value="${markupVal}">
                ${markupMode === "pct" ? `<div class="pill-row">${[10, 15, 20, 25, 30].map((v) => `<button type="button" data-pm="${v}" class="${markupVal === v ? "dark" : ""}">${v}%</button>`).join("")}</div>` : ""}
              </div>
              <div>
                <small>${esc(t("inst_months"))}</small>
                <input id="csMo" type="number" min="1" max="60" value="${months}">
                <div class="pill-row">${[3, 6, 12, 24, 36].map((v) => `<button type="button" data-mo="${v}" class="${months === v ? "dark" : ""}">${v}</button>`).join("")}</div>
              </div>
              <div>
                <div class="row"><small>${esc(t("inst_down"))}</small><div class="seg cs-seg"><button type="button" data-dm="pct" class="${downMode === "pct" ? "dark" : ""}">%</button><button type="button" data-dm="abs" class="${downMode === "abs" ? "dark" : ""}">${esc(db.workspace.currency)}</button></div></div>
                <input id="csDown" type="number" min="0" step="1" value="${downVal}">
                ${downMode === "pct" ? `<div class="pill-row">${[0, 10, 20, 30, 50].map((v) => `<button type="button" data-pd="${v}" class="${downVal === v ? "dark" : ""}">${v}%</button>`).join("")}</div>` : ""}
              </div>
            </div>
            <div class="inst-grid" style="margin-top:10px">
              <label>${esc(t("inst_first_due"))}<input id="csDue" type="date" value="${esc(firstDue)}"></label>
              <label>${esc(t("stage"))}<select id="csStage">${stagesList().map((st) => `<option value="${esc(st.id)}" ${st.id === stage ? "selected" : ""}>${esc(st.name)}</option>`).join("")}</select></label>
            </div>
          </div>
        </div>
        <aside class="cs-right">
          <small>${esc(t("inst_monthly"))}</small>
          <strong class="cs-big">${c.totalC > 0 ? usd(c.monthlyC) : "—"}</strong>
          <div class="cs-line"><span>${esc(t("inst_cost"))}</span><b>${usd(c.costC)}</b></div>
          <div class="cs-line"><span>${esc(t("inst_markup"))}</span><b>${usd(c.markupC)}</b></div>
          <div class="cs-line"><span>${esc(t("inst_total"))}</span><b>${usd(c.totalC)}</b></div>
          <div class="cs-line"><span>${esc(t("inst_down"))}</span><b>${usd(c.downC)}</b></div>
          <div class="cs-line"><span>${esc(t("inst_remainder"))}</span><b>${usd(c.remC)}</b></div>
          <label class="cs-round">${esc(t("calc_rounding"))}<select id="csRnd">${[0, 50, 100, 500].map((v) => `<option value="${v}" ${roundStep === v ? "selected" : ""}>${v ? v + " " + esc(db.workspace.currency) : esc(t("calc_round_none"))}</option>`).join("")}</select></label>
          ${missing.length ? `<div class="cs-miss">${ru ? "Осталось:" : "Missing:"} ${esc(missing.join(", "))}</div>` : `<div class="cs-mini-sched">${c.sched.slice(0, 4).map((r) => `<div class="cs-line"><span>#${r.n} · ${r.due}</span><b>${usd(r.cents)}</b></div>`).join("")}${c.sched.length > 4 ? `<small>+${c.sched.length - 4} ${ru ? "плат." : "more"}</small>` : ""}</div>`}
          <button type="button" id="csSave" class="dark" ${missing.length ? "disabled" : ""}>${esc(dItem ? t("save") : t("calc_create_deal"))}</button>
        </aside>
      </div>`;
    if (!modal.open) modal.showModal();
    refresh();
    const bind = (id, fn, ev = "onchange") => { const el = $(id); if (el) el[ev] = () => { fn(el.value); paint(); }; };
    bind("#csAcc", (v) => (account = v));
    bind("#csGuar", (v) => (guarantor = v));
    bind("#csGPh", (v) => (guarantorPhone = v));
    bind("#csName", (v) => (name = v));
    bind("#csCost", (v) => (cost = Number(v || 0)));
    bind("#csMarkup", (v) => (markupVal = Number(v || 0)));
    bind("#csMo", (v) => (months = Math.max(1, Math.min(60, Math.round(Number(v || 1))))));
    bind("#csDown", (v) => (downVal = Number(v || 0)));
    bind("#csDue", (v) => (firstDue = v));
    bind("#csStage", (v) => (stage = v));
    bind("#csRnd", (v) => (roundStep = Number(v || 0)));
    modal.querySelectorAll("[data-mm]").forEach((b) => (b.onclick = () => { markupMode = b.dataset.mm; paint(); }));
    modal.querySelectorAll("[data-dm]").forEach((b) => (b.onclick = () => { downMode = b.dataset.dm; paint(); }));
    modal.querySelectorAll("[data-pm]").forEach((b) => (b.onclick = () => { markupVal = Number(b.dataset.pm); paint(); }));
    modal.querySelectorAll("[data-pd]").forEach((b) => (b.onclick = () => { downVal = Number(b.dataset.pd); paint(); }));
    modal.querySelectorAll("[data-mo]").forEach((b) => (b.onclick = () => { months = Number(b.dataset.mo); paint(); }));
    $("#csSave").onclick = () => {
      const f = compute();
      const reuse =
        existingPlan &&
        existingPlan.cost_cents === f.costC &&
        existingPlan.markup_cents === f.markupC &&
        existingPlan.down_cents === f.downC &&
        existingPlan.months === months &&
        existingPlan.first_due === firstDue;
      modal.close();
      guard(() =>
        commit("deal", {
          account,
          name: name.trim(),
          stage,
          close_day,
          cents: f.totalC,
          id: dItem?.id,
          version: dItem?.version,
          meta: {
            ...(dItem?.meta || {}),
            _plan: {
              cost_cents: f.costC,
              markup_cents: f.markupC,
              down_cents: f.downC,
              months,
              first_due: firstDue,
              guarantor: guarantor.trim(),
              guarantor_phone: guarantorPhone.trim(),
              schedule: reuse ? existingPlan.schedule : f.sched,
            },
          },
        }),
      );
    };
  };
  paint();
}

function openDealForm(dItem, defaultStage = "", defaultAccount = "", preset = null) {
  if ((isInstallmentMode() || dItem?.meta?._plan || preset) && (!dItem || dItem.meta?._plan?.cost_cents !== undefined)) {
    return openContractStudio(dItem, defaultStage, defaultAccount, preset);
  }
  const existingPlan = dItem?.meta?._plan || null;
  const showCalc = isInstallmentMode() || !!existingPlan || !!preset;
  const costVal = preset
    ? preset.cost_cents / 100
    : existingPlan?.cost_cents !== undefined
      ? existingPlan.cost_cents / 100
      : dItem
        ? dItem.cents / 100
        : "";
  const markupVal = preset
    ? preset.markup_cents / 100
    : existingPlan?.markup_cents !== undefined
      ? existingPlan.markup_cents / 100
      : 0;
  const downVal = preset ? preset.down_cents / 100 : existingPlan ? existingPlan.down_cents / 100 : 0;
  const monthsVal = preset ? preset.months : existingPlan ? existingPlan.months : 6;
  const firstDueVal = preset?.first_due || existingPlan?.first_due || addMonths(today(), 1);
  const roundStep = preset?.roundStep ?? wsCfg().rounding ?? 0;
  const calcHtml = showCalc
    ? `<div class="inst-box">
        <label class="check-line"><input type="checkbox" name="_use_plan" ${existingPlan || isInstallmentMode() ? "checked" : ""}>${esc(t("inst_enable"))}</label>
        <div class="inst-grid">
          <label>${esc(t("inst_cost"))} (${esc(db.workspace.currency)})<input name="_cost" type="number" min="0" step="0.01" value="${esc(costVal)}"></label>
          <label>${esc(t("inst_markup"))} (${esc(db.workspace.currency)})<input name="_markup" type="number" min="0" step="0.01" value="${esc(markupVal)}"></label>
          <label>${esc(t("inst_down"))} (${esc(db.workspace.currency)})<input name="_down" type="number" min="0" step="0.01" value="${esc(downVal)}"></label>
          <label>${esc(t("inst_months"))}<input name="_months" type="number" min="1" max="60" value="${esc(monthsVal)}"></label>
          <label>${esc(t("inst_first_due"))}<input name="_first_due" type="date" value="${esc(firstDueVal)}"></label>
          <label>${esc(t("inst_guarantor"))}<input name="_guarantor" maxlength="140" value="${esc(existingPlan?.guarantor || "")}"></label>
          <label>${esc(t("inst_guarantor_phone"))}<input name="_guarantor_phone" maxlength="50" value="${esc(existingPlan?.guarantor_phone || "")}"></label>
        </div>
        <div class="inst-summary" id="instLive">
          <div><small>${esc(t("inst_total"))}</small><b>—</b></div>
          <div><small>${esc(t("inst_remainder"))}</small><b>—</b></div>
          <div><small>${esc(t("inst_monthly"))}</small><b>—</b></div>
        </div>
      </div>`
    : "";

  const initialStage = defaultStage || dItem?.stage || stagesList()[0]?.id;
  const initKind = stageById(initialStage)?.kind;
  const dealItems = Array.isArray(dItem?.meta?._items)
    ? dItem.meta._items.map((it) => ({ ...it }))
    : [];
  const dealPayments = dItem
    ? db.payments.filter((p) => p.deal === dItem.id)
    : [];
  const paidSum = dealPayments.reduce((s, p) => s + p.cents, 0);

  const itemsBlock = !showCalc
    ? `<details class="k-more" ${dealItems.length ? "open" : ""}>
        <summary>Позиции / услуги (<span id="dealItemsCount">${dealItems.length}</span>)</summary>
        <div class="k-more-body">
          <div id="dealItemsList"></div>
          <button type="button" id="addDealItem" class="mini-act">${I("plus")}Добавить позицию</button>
        </div>
      </details>`
    : "";
  const paidBlock =
    dItem && !showCalc
      ? `<div class="detail-block">
          ${head("Оплаты по сделке", control("Добавить оплату", "paymentdeal:" + db.deals.indexOf(dItem), "plus"))}
          <div class="row"><small>Оплачено: <b>${usd(paidSum)}</b></small><small>Остаток: <b>${usd(Math.max(0, dItem.cents - paidSum))}</b></small></div>
          ${dealPayments.map((p) => `<div class="row"><small>${esc(p.day)}${p.memo ? " · " + esc(p.memo) : ""}</small><b>${usd(p.cents, p.currency || db.workspace.currency)}</b></div>`).join("")}
        </div>`
      : "";

  popup(
    dItem ? t("edit_deal") : tu("newDeal"),
    field(t("opportunity"), "name", dItem?.name, "text", `placeholder="${esc(tu("dealPh"))}"`) +
      select(
        t("accounts"),
        "account",
        db.accounts.map((acc) => [acc.id, acc.name]),
        dItem ? dItem.account : defaultAccount,
      ) +
      ((db.members?.length || 0) > 1 ? select("Ответственный", "assignee", memberOpts(), dItem?.assignee || "") : "") +
      (showCalc
        ? ""
        : field(
            t("value") + " · " + db.workspace.currency,
            "value",
            dItem ? dItem.cents / 100 : "",
            "number",
            'min="0" step=".01"',
          )) +
      select(
        t("stage"),
        "stage",
        stagesList().map((st) => [st.id, st.name]),
        initialStage,
      ) +
      `<label id="lostReasonWrap" style="display:${initKind === "lost" ? "grid" : "none"}">Причина отказа<input name="lost_reason" maxlength="240" value="${esc(dItem?.lost_reason || "")}" placeholder="Дорого, выбрали других, нет ответа…"></label>` +
      field(t("close_date"), "close_day", dItem?.close_day || today(), "date") +
      itemsBlock +
      calcHtml +
      renderCustomInputs("deal", dItem?.meta) +
      paidBlock +
      (dItem ? admin(esc(t("delete")), "deldeal:" + db.deals.indexOf(dItem), "trash") : ""),
    (d, form) => {
      const meta = collectMeta("deal", form);
      let cents = Math.round(Number(d.value || 0) * 100);
      if (!showCalc && dealItems.length) {
        const cleanItems = dealItems
          .map((it) => ({
            name: String(it.name || "").trim(),
            qty: Number(it.qty || 1),
            price_cents: Math.round(Number(it.price || 0) * 100),
          }))
          .filter((it) => it.name);
        if (cleanItems.length) {
          meta._items = cleanItems;
          if (!cents) {
            cents = cleanItems.reduce((s, it) => s + Math.round(it.qty * it.price_cents), 0);
          }
        }
      }
      if (showCalc && form.elements._use_plan?.checked) {
        const costC = Math.round(Number(form.elements._cost.value || 0) * 100);
        const markupC = Math.round(Number(form.elements._markup.value || 0) * 100);
        const downC = Math.round(Number(form.elements._down.value || 0) * 100);
        const months = Math.max(1, Math.min(60, Math.round(Number(form.elements._months.value || 1))));
        const firstDue = form.elements._first_due.value || addMonths(today(), 1);
        cents = costC + markupC;
        const reuse =
          existingPlan &&
          existingPlan.cost_cents === costC &&
          existingPlan.markup_cents === markupC &&
          existingPlan.down_cents === downC &&
          existingPlan.months === months &&
          existingPlan.first_due === firstDue;
        meta._plan = {
          cost_cents: costC,
          markup_cents: markupC,
          down_cents: downC,
          months,
          first_due: firstDue,
          guarantor: form.elements._guarantor.value.trim(),
          guarantor_phone: form.elements._guarantor_phone.value.trim(),
          schedule: reuse
            ? existingPlan.schedule
            : buildSchedule(cents, downC, months, firstDue, roundStep),
        };
      }
      return commit("deal", {
        account: d.account,
        name: d.name,
        stage: d.stage,
        close_day: d.close_day,
        cents,
        assignee: d.assignee !== undefined ? d.assignee || null : dItem?.assignee || null,
        lost_reason: d.lost_reason || "",
        meta,
        id: dItem?.id,
        version: dItem?.version,
      });
    },
  );
  const dForm = modal.querySelector("form");
  const stSel = dForm?.elements?.stage;
  if (stSel) {
    stSel.addEventListener("change", () => {
      const wrap = $("#lostReasonWrap");
      if (wrap) wrap.style.display = stageById(stSel.value)?.kind === "lost" ? "grid" : "none";
    });
  }
  if (!showCalc && $("#dealItemsList")) {
    const paintItems = () => {
      const listEl = $("#dealItemsList");
      const cntEl = $("#dealItemsCount");
      if (cntEl) cntEl.textContent = String(dealItems.length);
      listEl.innerHTML = dealItems
        .map(
          (it, idx) => `<div class="item-row" data-di="${idx}">
            <input data-df="name" value="${esc(it.name || "")}" placeholder="Товар / услуга">
            <input data-df="qty" type="number" min="0.01" step="any" value="${esc(it.qty ?? 1)}" placeholder="Кол-во">
            <input data-df="price" type="number" min="0" step="0.01" value="${esc(it.price ?? (it.price_cents ? it.price_cents / 100 : ""))}" placeholder="Цена">
            <button type="button" class="square mini-act" data-ddel="${idx}">${I("trash")}</button>
          </div>`,
        )
        .join("");
      refresh();
      const recalc = () => {
        const sum = dealItems.reduce((s, it) => s + Number(it.qty || 1) * Number(it.price || 0), 0);
        if (dealItems.length && dForm.elements.value) dForm.elements.value.value = sum.toFixed(2);
      };
      listEl.querySelectorAll("[data-di]").forEach((row) => {
        const idx = Number(row.dataset.di);
        row.querySelectorAll("[data-df]").forEach((inp) => {
          inp.oninput = () => {
            dealItems[idx][inp.dataset.df] = inp.value;
            recalc();
          };
        });
      });
      listEl.querySelectorAll("[data-ddel]").forEach((btn) => {
        btn.onclick = () => {
          dealItems.splice(Number(btn.dataset.ddel), 1);
          paintItems();
          recalc();
        };
      });
    };
    $("#addDealItem").onclick = () => {
      dealItems.push({ name: "", qty: 1, price: "" });
      paintItems();
    };
    paintItems();
  }
  if (showCalc) {
    const form = modal.querySelector("form");
    const updateLive = () => {
      const c = Math.round(Number(form.elements._cost.value || 0) * 100);
      const mk = Math.round(Number(form.elements._markup.value || 0) * 100);
      const dw = Math.round(Number(form.elements._down.value || 0) * 100);
      const mo = Math.max(1, Math.round(Number(form.elements._months.value || 1)));
      const tot = c + mk;
      const rem = Math.max(0, tot - dw);
      const live = $("#instLive");
      if (live) {
        const bs = live.querySelectorAll("b");
        bs[0].textContent = usd(tot);
        bs[1].textContent = usd(rem);
        bs[2].textContent = usd(Math.round(rem / mo));
      }
    };
    form.addEventListener("input", updateLive);
    updateLive();
  }
}

async function action(key) {
  const [a, s] = key.split(":"),
    i = Number(s),
    x = db?.accounts?.[i],
    r = db?.rules?.[i],
    j = db?.jobs?.[i];

  if (a === "lang") {
    I18N.set(s);
    if (db && !db.demo) {
      await request("profile", { locale: s });
      db.me.locale = s;
    }
    if (db) render();
    else login();
    return;
  }
  if (a === "togglepw") {
    const inp = b.closest(".pw-wrap")?.querySelector("input");
    if (!inp) return;
    const show = inp.type === "password";
    inp.type = show ? "text" : "password";
    b.innerHTML = I(show ? "eye-off" : "eye", 16);
    b.setAttribute("aria-label", show ? "Скрыть пароль" : "Показать пароль");
    refresh();
    return;
  }
  if (a === "legal") {
    openLegalDoc(s);
    return;
  }
  if (a === "tributeinfo") {
    return popup(
      "Подключение оплаты Telegram Tribute",
      `<div class="legal-txt">
        <p><b>Telegram Tribute</b> принимает оплату и от клиентов из России (карты РФ, СБП), и из Европы (Visa / Mastercard в EUR и USD).</p>
        <p>1. Создайте подписки <b>Pro</b> и <b>Team</b> в <b>@tribute</b> (Telegram).</p>
        <p>2. Скопируйте API-ключ и ссылки на оплату, затем добавьте в секреты Cloudflare Worker:</p>
        <code>TRIBUTE_API_KEY<br>TRIBUTE_PRO_URL<br>TRIBUTE_TEAM_URL</code>
        <p>3. Укажите Webhook URL в настройках Tribute:</p>
        <code>${esc(location.origin)}/api/webhooks/tribute</code>
        <p>После оплаты тариф workspace обновится автоматически по подписанному webhook (<code>trbt-signature</code>).</p>
      </div>`,
    );
  }
  if (a === "oauth") {
    if (!authProvidersState[s]) {
      const secretsMap = {
        yandex: "YANDEX_CLIENT_ID и YANDEX_CLIENT_SECRET",
        vk: "VK_CLIENT_ID и VK_CLIENT_SECRET",
        google: "GOOGLE_CLIENT_ID и GOOGLE_CLIENT_SECRET",
        apple: "APPLE_CLIENT_ID, APPLE_TEAM_ID, APPLE_KEY_ID и APPLE_PRIVATE_KEY",
      };
      const labelMap = {
        yandex: "Яндекс ID",
        vk: "VK ID",
        google: "Google",
        apple: "Apple",
      };
      const msg = `${labelMap[s] || s} ещё не подключён: добавьте секреты ${secretsMap[s] || ""} в Cloudflare Worker.`;
      const err = $("#error");
      if (err) err.textContent = msg;
      else toast(msg);
      return;
    }
    location.href = "/api/auth/oauth/" + s;
    return;
  }
  if (a === "otpch") {
    otpState.channel = s;
    otpState.sent = false;
    login();
    return;
  }
  if (a === "otpreset") {
    otpState.sent = false;
    login();
    return;
  }
  if (a === "authmode") {
    authMode = s;
    otpState.sent = false;
    login();
    return;
  }
  if (a === "lppreset") {
    lpPreset = s;
    landing();
    return;
  }
  if (a === "starttpl") {
    signupTpl = s;
    authMode = "signup";
    login();
    return;
  }
  if (a === "picktpl") {
    signupTpl = s;
    const form = $("#signup");
    const vals = form ? Object.fromEntries(new FormData(form)) : {};
    login();
    const next = $("#signup");
    if (next)
      for (const [k, v] of Object.entries(vals))
        if (next.elements[k]) next.elements[k].value = v;
    return;
  }
  if (a === "clearinvite") {
    inviteToken = "";
    inviteInfo = null;
    authMode = "login";
    history.replaceState(null, "", "/");
    login();
    return;
  }
  if (a === "copylink") {
    await navigator.clipboard?.writeText($("#invurl")?.textContent || "");
    toast(t("copied"));
    return;
  }


  modal.close();
  switch (a) {
    case "space": {
      const target = !db.demo;
      await load(target);
      if (!db) return;
      report = rule = chat = day = 0;
      taskFilter = "Open";
      days = 30;
      go(0);
      return;
    }
    case "workspaces":
      return popup(
        t("switch_workspace"),
        db.workspaces
          .map((w) =>
            B(
              `<span>${esc(w.name)}<small>${esc(t("tpl_" + (w.template || "blank")))} · ${esc(w.currency)} · ${esc(t("role_" + w.role) || w.role)}</small></span>`,
              "switchws:" + w.id,
              w.id === db.workspace.id ? "check" : "building-2",
              "line" + (w.id === db.workspace.id ? " active" : ""),
            ),
          )
          .join("") + B(esc(t("new_workspace")), "newws", "plus", "dark line"),
      );
    case "switchws":
      if (s === db.workspace.id) return;
      return commit("workspace/switch", { workspaceId: s }, () => go(0));
    case "newws": {
      let chosen = "blank";
      const show = (vals = {}) => {
        popup(
          t("new_workspace"),
          field(t("business_name"), "name", vals.name || "", "text", 'maxlength="80"') +
            select(t("currency"), "currency", CURRENCIES, vals.currency || db.workspace.currency) +
            select(
              t("template"),
              "template",
              TEMPLATE_IDS.map((id) => [id, t("tpl_" + id)]),
              chosen,
            ),
          (d) => commit("workspace", d, () => go(0)),
          t("create_workspace"),
        );
      };
      show();
      return;
    }
    case "openbuilder":
    case "bizsetup":
      return openBuilder(false);
    case "intake": {
      if (s === "toggle") {
        const res = await request("workspace/intake", {
          enabled: !db.workspace.cfg?.intake_enabled,
        });
        if (!res) return;
        await load();
        return toast(res.enabled ? "Форма заявок включена" : "Форма заявок выключена");
      }
      if (s === "regen") {
        const res = await request("workspace/intake", {
          enabled: true,
          regenerate: true,
        });
        if (!res) return;
        await load();
        return toast("Ссылка и ключ обновлены");
      }
      if (s === "copyform" || s === "copyhook") {
        const url =
          location.origin +
          (s === "copyform" ? "/lead/" : "/api/intake/") +
          db.workspace.intake_token;
        await navigator.clipboard?.writeText(url).catch(() => {});
        return toast("Скопировано");
      }
      return;
    }
    case "applytpl": {
      const ru = I18N.get() === "ru";
      const preview = {
        installments: ru
          ? "Этапы: Заявка → Проверка → Одобрено → Выплачивает → Закрыта / Отказ. Поля: телефон, поручитель, город, товар, взнос, срок, следующий платёж."
          : "Stages: Application → Verification → Approved → Paying → Paid off / Defaulted. Fields: phone, guarantor, city, item, down payment, term, next due.",
        fashion: ru
          ? "Этапы: Запрос → Подтверждён → Сборка / доставка → Выкуплен / Возврат. Поля: канал, размер/тип, город, постоянный, товар/артикул, доставка."
          : "Stages: Inquiry → Confirmed → Packing → Delivered / Return. Fields: channel, size/skin type, city, repeat buyer, SKU, delivery.",
        auto_sales: ru
          ? "Этапы: Заявка → Осмотр / тест-драйв → Задаток / торг → Продано / Отказ. Поля: телефон, бюджет, тип оплаты, марка и модель, год, VIN, пробег."
          : "Stages: Lead → Viewing → Deposit → Sold / Lost. Fields: phone, budget, payment type, make & model, year, VIN, mileage.",
        auto_service: ru
          ? "Этапы: Запись → Диагностика → В работе → Готово → Выдано / Отмена. Поля: телефон, авто, госномер/VIN, работы, пробег, следующее ТО, запчасти."
          : "Stages: Booked → Diagnostics → In repair → Ready → Handed over / Cancelled. Fields: phone, vehicle, plate/VIN, work, mileage, next service, parts.",
        agency: ru
          ? "Этапы: Лид → Бриф → КП → Договор → Успех / Отказ. Поля: ниша, сайт, формат, услуга."
          : "Stages: Lead → Discovery → Proposal → Contract → Won / Lost. Fields: industry, website, format, service.",
        saas: ru
          ? "Этапы: Лид → Демо → Триал → Согласование → Успех / Отказ. Поля: тариф, места, сайт, оплата."
          : "Stages: Lead → Demo → Trial → Negotiation → Won / Lost. Fields: plan interest, seats, website, billing.",
        ecommerce: ru
          ? "Этапы: Новый → Квалифицирован → Счёт → Оплачен / Отказ. Поля: канал, город, объём заказов, доставка."
          : "Stages: New → Qualified → Quote → Paid / Lost. Fields: channel, city, order volume, delivery.",
        blank: ru
          ? "Этапы: Лид → Квалифицирован → Предложение → Успех / Отказ. Без лишних полей."
          : "Stages: Lead → Qualified → Proposal → Won / Lost. No extra fields.",
      }[s];
      return popup(
        t("tpl_" + s),
        `<p>${esc(preview)}</p>
        <div class="tpl-choice">
          <button type="button" class="dark" data-a="createfromtpl:${esc(s)}">${esc(ru ? "Создать чистый бизнес (отдельные клиенты и деньги)" : "Create clean workspace (separate data)")}</button>
          <button type="button" data-a="reconfigtpl:${esc(s)}">${esc(ru ? "Перенастроить текущий бизнес" : "Reconfigure current workspace")}</button>
        </div>
        <small>${esc(ru ? "Рекомендуем создать отдельный бизнес: так данные из текущего шаблона не смешаются с новым. Переключаться между ними можно сверху в шапке." : "Recommended: create a separate workspace so clients and payments stay completely isolated. Switch anytime from the top bar.")}</small>`,
      );
    }
    case "createfromtpl":
      return commit(
        "workspace",
        {
          name: t("tpl_" + s),
          template: s,
          currency: db.workspace.currency,
        },
        () => go(0),
      );
    case "reconfigtpl":
      return commit("workspace/template", { template: s }, () => go(1));
    case "recipe": {
      const rc = (db.recipes || [])[i];
      if (!rc) return;
      return commit("rule", {
        name: rc.title,
        event: rc.event,
        threshold: rc.threshold,
        action: rc.action,
        review: rc.review,
      });
    }
    case "jobfilter":
      jobFilter = jobFilters[i];
      break;
    case "askchip":
      return commit("ask", { q: t(s) });
    case "delchat":
      return commit("delete", { kind: "chat", id: db.chats[i].id }, () => {
        chat = 0;
      });
    case "deljob":
      return confirmAction(
        t("delete"),
        t("confirm_del_generic", { name: db.jobs[i].name }),
        "delete",
        { kind: "job", id: db.jobs[i].id },
      );
    case "delreport":
      return confirmAction(
        t("delete"),
        t("confirm_del_generic", { name: db.reports[i].name }),
        "delete",
        { kind: "report", id: db.reports[i].id },
      );
    case "delactivity": {
      const ev = db.activity[i];
      const acc = db.accounts.find((a) => a.id === ev.account);
      return commit("delete", { kind: "activity", id: ev.id }, () => {
        if (acc) accountView(acc);
      });
    }
    case "resetdemo":
      return confirmAction(t("reset_demo"), "Reset sample data?", "resetDemo", {});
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
        t("my_profile"),
        field(t("display_name"), "name", db.name, "text", 'maxlength="60"') +
          B(esc(t("sign_out")), "logout", "log-out"),
        (d) => commit("profile", { name: d.name, locale: "ru" }),
      );
    case "help":
      return popup(
        "BLACK CRM",
        "<p>⌘K Search　⌘J Ask Black</p>" +
          B(esc(t("business_setup")), "go:7", "sliders-horizontal"),
      );
    case "search":
      popup(
        t("search_placeholder"),
        '<input id="lookup" placeholder="' + esc(t("search_placeholder")) + '"><div id="matches"></div>',
      );
      $("#lookup").oninput = (e) => {
        const q = e.target.value.toLowerCase();
        $("#matches").innerHTML =
          slugs
            .map((_, k) =>
              (!PAGE_MOD[k] || hasMod(PAGE_MOD[k])) &&
              pageName(k).toLowerCase().includes(q)
                ? B(esc(pageName(k)), "go:" + k, icons[k], "line")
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
                    .flatMap((item, idx) =>
                      [item.name, item.email, item.phone]
                        .join(" ")
                        .toLowerCase()
                        .includes(q)
                        ? [B(esc(item.name), act + ":" + idx, icon, "line")]
                        : [],
                    )
                    .slice(0, 5)
                    .join(""),
                )
                .join("")
            : "") +
          accountList(
            db.accounts
              .filter((a) => a.name.toLowerCase().includes(q))
              .slice(0, 10),
          );
        refresh();
      };
      $("#lookup").dispatchEvent(new Event("input"));
      return;
    case "alerts":
      return popup(
        t("needs_attention"),
        B(pending().length + " " + t("pending_approvals"), "go:4", "shield", "line") +
          B(db.tasks.filter(overdue).length + " " + t("overdue"), "late", "calendar-clock", "line") +
          B(risk().length + " " + t("at_risk"), "risk", "triangle-alert", "line"),
      );
    case "late":
      taskFilter = "Overdue";
      return go(1);
    case "clients":
    case "risk":
    case "unrated":
      return clients(a);
    case "clitab":
      clientTab = s;
      break;
    case "debtab":
      debtorTab = s;
      break;
    case "account":
      if (x) return accountView(x);
    case "editaccount":
      if (!write)
        return popup(x.name, `<p>${esc(x.email)}<br>${esc(x.notes)}</p>`);
      return openAccountForm(x);
    case "dealCSV":
      return csv([
        ["Deal", "Account", "Amount", "Currency", "Stage", "Close date"],
        ...db.deals.map((d) => [
          d.name,
          db.accounts.find((a) => a.id === d.account)?.name || "",
          d.cents / 100,
          db.workspace.currency,
          stageById(d.stage).name,
          d.close_day,
        ]),
      ]);
    case "deldeal":
      return confirmAction(t("delete"), db.deals[i].name, "delete", {
        kind: "deal",
        id: db.deals[i].id,
      });
    case "debtors":
      return openDebtors();
    case "opencalc":
      return openCalculator();
    case "editcfg":
      return openCfgModal();
    case "paymode":
      payMode = s;
      break;
    case "schedfilter":
      schedFilter = s;
      break;
    case "profitmode":
      profitMode = s;
      break;
    case "withdraw":
      return popup(
        t("profit_withdraw_btn"),
        field(db.workspace.currency, "value", "", "number", 'min="0.01" step="0.01"'),
        (d) =>
          commit("workspace/cfg", {
            withdrawn_cents:
              (wsCfg().withdrawn_cents || 0) + Math.round(Number(d.value || 0) * 100),
          }),
      );
    case "instpromise": {
      const [, ds, rs] = key.split(":");
      const deal = db.deals[Number(ds)];
      const idx = Number(rs);
      const row = deal?.meta?._plan?.schedule?.[idx];
      if (!row) return;
      return popup(
        t("deb_promise_title") + " · #" + row.n,
        `<label>${esc(t("deb_promise_date"))}<input type="date" name="promise_day" value="${esc(row.promise_day || today(-3))}"></label>` +
          `<label>${esc(t("deb_promise_note"))}<input name="note" maxlength="160" value="${esc(row.promise_note || "")}"></label>`,
        (d) =>
          commit(
            "installment/promise",
            { dealId: deal.id, index: idx, promise_day: d.promise_day || null, note: d.note },
            () => openDebtors(),
          ),
      );
    }
    case "printcontract":
      return printContract(db.deals[i]);
    case "instpay": {
      const [, ds, rs] = key.split(":");
      const deal = db.deals[Number(ds)];
      const idx = Number(rs);
      const row = deal?.meta?._plan?.schedule?.[idx];
      if (!row) return;
      const rem = row.cents - (row.paid_cents || 0);
      return popup(
        t("inst_accept_pay") + " · #" + row.n,
        field(
          db.workspace.currency,
          "value",
          rem / 100,
          "number",
          `min="0.01" max="${rem / 100}" step="0.01"`,
        ) +
          field(t("received_date"), "day", today(), "date", `max="${today()}"`) +
          field(t("reference"), "memo", `${deal.name} · #${row.n}/${deal.meta._plan.schedule.length}`),
        (d) =>
          commit(
            "installment/pay",
            {
              dealId: deal.id,
              index: idx,
              cents: Math.round(Number(d.value) * 100),
              day: d.day,
              memo: d.memo,
            },
            () => {
              const updated = db.deals.find((x) => x.id === deal.id);
              if (updated) installmentView(updated);
            },
          ),
      );
    }
    case "instmove": {
      const [, ds, rs] = key.split(":");
      const deal = db.deals[Number(ds)];
      const idx = Number(rs);
      const row = deal?.meta?._plan?.schedule?.[idx];
      if (!row) return;
      return popup(
        t("inst_reschedule") + " · #" + row.n,
        field(t("col_date"), "due", row.due, "date"),
        (d) =>
          commit(
            "installment/reschedule",
            { dealId: deal.id, index: idx, due: d.due },
            () => {
              const updated = db.deals.find((x) => x.id === deal.id);
              if (updated) installmentView(updated);
            },
          ),
      );
    }
    case "editdeal":
      return openDealForm(db.deals[i]);
    case "accountdeal":
    case "dealstage":
    case "deal": {
      const dItem = a === "deal" ? db.deals[i] : null;
      if (!write)
        return popup(
          dItem.name,
          esc(stageById(dItem.stage).name) +
            " · " +
            usd(dItem.cents) +
            " · " +
            dItem.close_day,
        );
      if (!db.accounts.length)
        return popup(
          t("new_account"),
          control(esc(t("new_account")), "account", "plus", "dark"),
        );
      if (a === "deal" && dItem?.meta?._plan) return installmentView(dItem);
      return openDealForm(dItem, a === "dealstage" ? s : "", x?.id || "");
    }
    case "payment":
    case "paymentdeal": {
      const preDeal = a === "paymentdeal" ? db.deals[i] : null;
      const preAccId = preDeal ? preDeal.account : x?.id;
      if (!db.accounts.length)
        return popup(
          t("new_account"),
          control(esc(t("new_account")), "account", "plus", "dark"),
        );
      const dealOptsFor = (accId) => [
        ["", "Без привязки к сделке"],
        ...db.deals
          .filter((d) => !accId || d.account === accId)
          .map((d) => [d.id, d.name + " · " + usd(d.cents)]),
      ];
      popup(
        t("record_payment"),
        select(
          t("accounts"),
          "account",
          db.accounts.map((acc) => [acc.id, acc.name]),
          preAccId,
        ) +
          select(
            "Сделка (необязательно)",
            "deal",
            dealOptsFor(preAccId || db.accounts[0]?.id),
            preDeal?.id || "",
          ) +
          field(db.workspace.currency, "value", "", "number", 'min="0.01" step=".01"') +
          field(t("received_date"), "day", today(), "date", 'max="' + today() + '"') +
          field(t("reference"), "memo"),
        (d) =>
          commit("payment", {
            account: d.account,
            deal: d.deal || null,
            day: d.day,
            memo: d.memo,
            cents: Math.round(d.value * 100),
          }),
      );
      const pf = modal.querySelector("form");
      pf?.elements?.account?.addEventListener("change", () => {
        const dl = pf.elements.deal;
        if (!dl) return;
        dl.innerHTML = dealOptsFor(pf.elements.account.value)
          .map(([k, v]) => `<option value="${esc(k)}">${esc(v)}</option>`)
          .join("");
      });
      return;
    }
    case "delaccount":
      return confirmAction(
        t("delete"),
        t("confirm_del_client", { name: x.name }),
        "delete",
        { kind: "account", id: x.id },
      );
    case "delpayment":
      return confirmAction(t("remove"), db.payments[i].memo, "delete", {
        kind: "payment",
        id: db.payments[i].id,
      });
    case "range":
      return popup(
        t("period"),
        list(
          [t("days_n", { n: 7 }), t("days_n", { n: 30 }), t("days_n", { n: 90 })],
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
      const tk = a === "edittask" ? db.tasks[i] : null;
      if (!write)
        return popup(tk.name, esc(tk.due || t("no_date")) + " · " + esc(tk.status));
      return popup(
        tk ? t("edit_task") : t("new_task"),
        field(t("task"), "name", tk?.name) +
          select(
            t("accounts"),
            "account",
            [["", t("unassigned")], ...db.accounts.map((v) => [v.id, v.name])],
            tk ? tk.account : x?.id,
          ) +
          `<label>${esc(t("close_date"))}<input type="date" name="due" value="${esc(tk?.due || "")}"></label>` +
          select(
            t("col_priority"),
            "priority",
            [
              ["Normal", t("prio_normal")],
              ["High", t("prio_high")],
            ],
            tk?.priority,
          ) +
          ((db.members?.length || 0) > 1 ? select("Ответственный", "assignee", memberOpts(), tk?.assignee || "") : "") +
          (tk ? control(esc(t("delete")), "deltask:" + i, "trash") : ""),
        (d) =>
          commit("task", { ...d, assignee: d.assignee !== undefined ? d.assignee || null : tk?.assignee || null, id: tk?.id }, () => {
            if (!tk) {
              taskFilter = "Open";
              query = "";
              render();
            }
            if (a === "accounttask") accountView(x);
          }),
      );
    }
    case "deltask":
      return confirmAction(t("delete"), db.tasks[i].name, "delete", {
        kind: "task",
        id: db.tasks[i].id,
      });
    case "contact":
    case "newcontact": {
      const c = a === "contact" ? db.contacts[i] : null,
        account = c ? db.accounts.find((acc) => acc.id === c.account) : x;
      if (!write)
        return popup(c.name, esc([c.position, c.phone, c.email].join(" · ")));
      return popup(
        c ? t("edit") : t("contact"),
        field(t("full_name"), "name", c?.name) +
          [
            ["position", t("position")],
            ["email", t("email")],
            ["phone", t("phone")],
          ]
            .map(
              ([k, lbl]) =>
                "<label>" +
                esc(lbl) +
                '<input name="' +
                k +
                '" type="' +
                (k === "email" ? "email" : "text") +
                '" value="' +
                esc(c?.[k] || "") +
                '"></label>',
            )
            .join("") +
          (c ? control(esc(t("remove")), "delcontact:" + i, "trash") : ""),
        (d) =>
          commit("contact", { ...d, id: c?.id, account: account.id }, () =>
            accountView(account),
          ),
      );
    }
    case "delcontact":
      return confirmAction(t("remove"), db.contacts[i].name, "delete", {
        kind: "contact",
        id: db.contacts[i].id,
      });
    case "activity":
      return popup(
        t("log"),
        select(
          t("col_type"),
          "kind",
          [
            ["Call", t("act_Call")],
            ["Meeting", t("act_Meeting")],
            ["Email", t("act_Email")],
            ["Note", t("act_Note")],
          ],
        ) +
          '<textarea required name="body" maxlength="2000" rows="5" placeholder="' +
          esc(t("note_ph")) +
          '"></textarea>',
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
        actLabel(j.action) + " · " + stLabel(j.status),
        `<p>${esc(j.name)}</p><small>${when(j.created)} · ${esc(j.actor)}</small>` +
          (owner
            ? `<div class="tools">${
                ["Pending", "Failed"].includes(j.status) && j.action !== "Sync"
                  ? B(esc(t("approve")), "approve:" + i, "check", "dark") +
                    B(esc(t("reject")), "reject:" + i, "x")
                  : ""
              }${B(esc(t("delete")), "deljob:" + i, "trash")}</div>`
            : ""),
      );
    case "runauto": {
      const res = await request("automations/run", {});
      if (!res) return;
      await load();
      toast(t("auto_ran", { n: res.created }));
      return;
    }
    case "copyrem": {
      const info = reminderInfo(db.jobs[i]);
      if (info) {
        await navigator.clipboard?.writeText(info.text);
        toast(t("copied"));
      }
      return;
    }
    case "marksent":
      return commit("decision", { id: db.jobs[i].id, status: "Done" });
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
    case "editrule": {
      popup(
        r ? t("edit_workflow") : t("new_workflow"),
        field(t("col_action"), "name", r?.name, "text", `placeholder="${esc(t("rule_title_ph"))}"`) +
          select(
            t("rule_when"),
            "event",
            [
              ["StageEnter", "Сделка перешла на этап"],
              ["DealStale", "Сделка без движения (дней)"],
              ["PaymentReceived", "Получена оплата"],
              ["PaymentSoon", t("rule_when_soon")],
              ["PaymentOverdue", t("rule_when_overdue")],
              ["Created", t("rule_when_created")],
              ["Decline", t("rule_when_decline")],
            ],
            r?.event || "StageEnter",
          ) +
          `<div id="ruleTargetWrap">${select(
            "Целевой этап (необязательно)",
            "target",
            [["", "Любой этап"], ...stagesList().map((st) => [st.id, st.name])],
            r?.target || "",
          )}</div>` +
          field(t("rule_thresh_soon"), "threshold", r?.threshold ?? 3, "number", 'min="1" max="365"') +
          select(
            t("rule_then"),
            "action",
            [
              ["Task", t("act_Task")],
              ["MoveStage", "Перевести сделку на этап"],
              ["Reminder", t("act_Reminder")],
              ["Report", t("act_Report")],
              ["Slack", t("act_Slack")],
            ],
            r?.action || "Task",
          ) +
          select(
            t("rule_review"),
            "review",
            [
              [0, t("rule_review_no")],
              [1, t("rule_review_yes")],
            ],
            r?.review ?? 0,
          ) +
          (r ? B(esc(t("delete")), "delrule:" + i, "trash") : ""),
        (d) =>
          commit(
            "rule",
            { ...d, id: r?.id, target: d.target || "", threshold: +d.threshold, review: +d.review },
            () => {
              rule = r ? i : 0;
              render();
            },
          ),
      );
      const rf = modal.querySelector("form");
      const syncLbl = () => {
        const ev = rf.elements.event.value;
        const act = rf.elements.action.value;
        const threshLabel = rf.elements.threshold.closest("label");
        const targetWrap = $("#ruleTargetWrap");
        const needThresh = ["PaymentSoon", "PaymentOverdue", "DealStale", "Created", "Decline"].includes(ev);
        if (threshLabel) {
          threshLabel.style.display = needThresh ? "grid" : "none";
          threshLabel.firstChild.textContent =
            ev === "PaymentSoon"
              ? t("rule_thresh_soon")
              : ev === "PaymentOverdue"
                ? t("rule_thresh_overdue")
                : ev === "DealStale"
                  ? "Дней без движения"
                  : t("rule_threshold_label");
        }
        if (targetWrap) {
          targetWrap.style.display =
            ["StageEnter", "DealStale"].includes(ev) || act === "MoveStage" ? "block" : "none";
        }
      };
      rf.elements.event.addEventListener("change", syncLbl);
      rf.elements.action.addEventListener("change", syncLbl);
      syncLbl();
      return;
    }
    case "delrule":
      rule = 0;
      return confirmAction(t("delete"), r.name, "delete", {
        kind: "rule",
        id: r.id,
      });
    case "flip":
      return commit("toggle", { id: r.id });
    case "generate":
      return popup(
        t("generate_report"),
        field(t("report_title"), "name", t("nav_6") + " · " + today()),
        (d) => commit("report", d, () => go(6)),
      );
    case "report":
      report = i;
      break;
    case "print":
      return print();
    case "partnerlink":
      return commit("invite/partner", { role: s || "Viewer" });
    case "invite":
      return popup(
        t("invite_member"),
        field(t("email"), "email", "", "email") +
          select(t("role"), "role", [
            ["Editor", t("role_Editor")],
            ["Viewer", t("role_Viewer")],
          ]),
        (d) => commit("invite", d),
        t("invite_member"),
      );
    case "revokeinv":
      return confirmAction(
        t("revoke"),
        db.invites[i].email,
        "invite/revoke",
        { tokenHash: db.invites[i].token_hash },
      );
    case "revoke":
      return confirmAction(t("revoke"), db.team[i].name, "revoke", {
        id: db.team[i].id,
      });
    case "sync":
      return confirmAction("Sync " + s + "?", s, "sync", { provider: s });
    case "config":
      return commit("config", { ...db.config, [s]: 1 - db.config[s] });
    case "logout":
      return commit("logout");
    case "accountsCSV":
      return csv([
        ["Name", "Email", "Health", "Notes"],
        ...db.accounts.map((acc) => [acc.name, acc.email, acc.health ?? "", acc.notes]),
      ]);
    case "import":
      return popup(
        t("import"),
        `<p>Поддерживаются <b>,</b> и <b>;</b>, заголовки на русском/английском (<code>Имя / Name</code>, <code>Телефон / Phone</code>, <code>Email</code>, <code>Рейтинг / Health</code>, <code>Заметки / Notes</code>) и ваши доп. поля. До 200 строк.</p>
         <input required name="file" type="file" accept=".csv">
         <label class="check-line"><input type="checkbox" name="dedupe" checked>Пропускать дубликаты по телефону и email</label>`,
        async (d, form) => {
          const parsed = parseCSVSmart(await d.file.text());
          const res = await request("import", {
            rows: parsed,
            dedupe: !!form.elements.dedupe?.checked,
          });
          if (!res) return;
          await load();
          toast(`Импортировано: ${res.added}${res.skipped ? `, пропущено дублей: ${res.skipped}` : ""}`);
        },
        t("import"),
      );
    case "payments":
      return csv([
        ["Date", "Source", "Reference", "Amount", "Currency"],
        ...db.payments.map((p) => [
          p.day,
          p.source,
          p.memo,
          p.cents / 100,
          p.currency || db.workspace.currency,
        ]),
      ]);
    case "csv":
      return csv([
        ["Task", "Status", "Account", "Priority", "Due"],
        ...db.tasks.map((tk) => [
          tk.name,
          tk.status,
          db.accounts.find((v) => v.id === tk.account)?.name || "",
          tk.priority,
          tk.due || "",
        ]),
      ]);
    case "reportsCSV":
      return csv([
        ["Report", "Time", "Accounts", "Risk", "Total cents", "Last 30 cents"],
        ...db.reports.map((rep) => {
          const st = JSON.parse(rep.content);
          return [
            rep.name,
            when(rep.created),
            st.accounts,
            st.risk,
            st.totalCents,
            st.last30Cents,
          ];
        }),
      ]);
    default:
      return;
  }
  render();
}

function parseCSVSmart(raw) {
  raw = raw.replace(/^\uFEFF/, "").replace(/\r\n/g, "\n").trim();
  if (!raw) throw Error("Файл пустой");
  const firstLine = raw.split("\n")[0];
  const sep = (firstLine.match(/;/g) || []).length > (firstLine.match(/,/g) || []).length ? ";" : ",";
  const rows = [];
  let row = [], v = "", quote = false;
  const s = raw + "\n";
  for (let i = 0; i < s.length; i++) {
    const c = s[i];
    if (c === '"') {
      if (quote && s[i + 1] === '"') { v += c; i++; }
      else quote = !quote;
    } else if (!quote && (c === sep || c === "\n")) {
      row.push(v.trim());
      v = "";
      if (c === "\n") {
        if (row.some((cell) => cell !== "")) rows.push(row);
        row = [];
      }
    } else v += c;
  }
  if (quote || rows.length < 2) throw Error("Неверный формат CSV (нужен заголовок и строки).");
  const headers = rows.shift().map((h) => h.toLowerCase().trim());
  const accDefs = fieldDefs("account");
  const mapCol = (h) => {
    if (["name", "имя", "клиент", "компания", "client", "company"].includes(h)) return "name";
    if (["phone", "телефон", "тел", "whatsapp", "tel"].includes(h)) return "phone";
    if (["email", "почта", "e-mail"].includes(h)) return "email";
    if (["health", "рейтинг", "оценка", "score"].includes(h)) return "health";
    if (["notes", "note", "заметки", "комментарий"].includes(h)) return "notes";
    const cf = accDefs.find((f) => f.key.toLowerCase() === h || f.label.toLowerCase() === h);
    return cf ? "meta:" + cf.key : null;
  };
  const cols = headers.map(mapCol);
  if (!cols.includes("name")) throw Error("Добавьте колонку Name или Имя");
  return rows.slice(0, 200).map((r) => {
    const obj = { name: "", phone: "", email: "", health: null, notes: "", meta: {} };
    cols.forEach((target, idx) => {
      const val = r[idx] ?? "";
      if (!target || val === "") return;
      if (target.startsWith("meta:")) {
        const key = target.slice(5);
        const def = accDefs.find((f) => f.key === key);
        if (def?.type === "number") obj.meta[key] = Number(val);
        else if (def?.type === "boolean") obj.meta[key] = /^(1|true|yes|да)$/i.test(val);
        else if (def?.type === "multiselect") obj.meta[key] = val.split("|").map((x) => x.trim()).filter(Boolean);
        else obj.meta[key] = val;
      } else if (target === "health") {
        obj.health = /^\d{1,3}$/.test(val) ? Number(val) : null;
      } else obj[target] = val;
    });
    return obj;
  });
}

function parseCSV(raw) {
  return parseCSVSmart(raw);
}

document.onclick = (e) => {
  const btn = e.target.closest("[data-a]");
  if (btn) guard(() => action(btn.dataset.a));
};

app.onsubmit = (e) => {
  e.preventDefault();
  const f = e.target;
  guard(async () => {
    if (f.id === "login") {
      const ok = await request("login", {
        email: f.email.value,
        password: f.password.value,
      });
      if (!ok) return;
      if (inviteToken) {
        await request("invite/accept", { token: inviteToken });
        inviteToken = "";
        inviteInfo = null;
        history.replaceState(null, "", "/");
      }
      await load();
    } else if (f.id === "signup") {
      const ok = await request("signup", {
        name: f.name.value,
        email: f.email.value,
        password: f.password.value,
        workspaceName: f.workspaceName.value,
        currency: f.currency.value,
        template: signupTpl,
        locale: I18N.get(),
        consent: Boolean(f.consent?.checked),
      });
      if (ok) await load();
    } else if (f.id === "otpForm") {
      otpState.phone = f.phone.value;
      if (!otpState.sent) {
        const res = await request("auth/otp/send", {
          phone: f.phone.value,
          channel: otpState.channel,
        });
        if (res?.ok) {
          otpState.sent = true;
          login();
          toast("Код отправлен на " + otpState.phone);
        }
      } else {
        const ok = await request("auth/otp/verify", {
          phone: f.phone.value,
          code: f.code.value,
          consent: Boolean(f.consent?.checked),
        });
        if (ok) {
          otpState.sent = false;
          await load();
        }
      }
    } else if (f.id === "inviteForm") {
      const ok = await request("invite/accept", {
        token: inviteToken,
        email: f.email.value,
        name: f.name.value,
        password: f.password.value,
        locale: "ru",
      });
      if (ok) {
        inviteToken = "";
        inviteInfo = null;
        history.replaceState(null, "", "/");
        await load();
      }
    } else if (f.id === "ask") {
      await commit("ask", { q: f.querySelector("textarea").value });
    }
  });
};

document.oninput = (e) => {
  if (e.target.matches(".payfind")) {
    payQuery = e.target.value;
    $("#paytable").outerHTML = payTable();
    refresh();
  } else if (e.target.matches(".clifind")) {
    clientQuery = e.target.value;
    const pos = e.target.selectionStart;
    render();
    const inp = $(".clifind");
    if (inp) {
      inp.focus();
      inp.setSelectionRange(pos, pos);
    }
  } else if (e.target.matches(".find")) {
    query = e.target.value;
    $("#tasktable").outerHTML = taskTable();
    refresh();
  }
};
document.onchange = (e) => {
  if (e.target.id === "dealOwnerFilter") {
    dealFilter = e.target.value;
    render();
  } else if (e.target.dataset?.clif) {
    const k = e.target.dataset.clif;
    if (k === "assignee") clientAssignee = e.target.value;
    else if (k.startsWith("f:")) clientFieldFilters[k.slice(2)] = e.target.value;
    render();
  }
};
document.onkeydown = (e) => {
  if (!db) return;
  if ((e.metaKey || e.ctrlKey) && ["k", "j"].includes(e.key)) {
    e.preventDefault();
    guard(() => action(e.key === "k" ? "search" : "go:3"));
  }
  if (
    !e.metaKey &&
    !e.ctrlKey &&
    !e.altKey &&
    e.key.toLowerCase() === "p" &&
    !e.target.closest("input,textarea,select") &&
    !modal.open &&
    write &&
    db.accounts.length
  ) {
    e.preventDefault();
    guard(() => action("payment"));
  }
  if (e.key === "Enter" && e.target.closest("#ask") && !e.shiftKey) {
    e.preventDefault();
    $("#ask").requestSubmit();
  }
};
window.onhashchange = route;
route();

function accountView(record) {
  const a = db.accounts.find((x) => x.id === record.id);
  if (!a) return;
  const i = db.accounts.indexOf(a),
    belongs = (x) => x.account === a.id;
  const payments = db.payments.filter(belongs),
    deals = db.deals.filter(belongs),
    tasks = db.tasks.filter(belongs),
    contacts = db.contacts.filter(belongs);
  const section = (title, body, button = "") =>
    '<div class="detail-block">' +
    head(esc(title), button) +
    (body || `<small>${esc(t("no_entries"))}</small>`) +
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
        esc([a.phone, a.email].filter(Boolean).join(" · ") || a.source),
        (useHealth()
          ? pill(
              "Health " + (a.health ?? "—"),
              a.health === null ? "" : a.health < 60 ? "red" : "green",
            )
          : memberName(a.assignee) ? pill(memberName(a.assignee), "blue") : "") +
          control(esc(t("edit")), "editaccount:" + i, "pencil"),
      ) +
      "<p>" +
      esc(a.notes) +
      "</p>" +
      renderMetaSummary("account", a.meta) +
      '<div class="row summaryline"><div><small>' +
      esc(t("net_payments")) +
      "</small><strong>" +
      usd(payments.reduce((n, p) => n + p.cents, 0)) +
      "</strong></div>" +
      control(esc(t("payment")), "payment:" + i, "plus") +
      '</div><div class="two"><div>' +
      section(
        t("people"),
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
        control(esc(t("contact")), "newcontact:" + i, "plus"),
      ) +
      section(
        t("deals"),
        deals
          .map((d) =>
            entry(
              d.name,
              stageById(d.stage).name + " · " + usd(d.cents),
              "deal:" + db.deals.indexOf(d),
              "briefcase-business",
            ),
          )
          .join(""),
        control(esc(t("deal")), "accountdeal:" + i, "plus"),
      ) +
      section(
        t("follow_ups"),
        tasks
          .map((tk) =>
            entry(
              tk.name,
              tk.status + " · " + (tk.due || t("no_date")),
              "edittask:" + db.tasks.indexOf(tk),
              "calendar-days",
            ),
          )
          .join(""),
        control(esc(t("task")), "accounttask:" + i, "plus"),
      ) +
      "</div><div>" +
      section(
        t("activity"),
        db.activity
          .filter(belongs)
          .map(
            (ev) =>
              '<div class="event">' +
              head(
                pill(t("act_" + ev.kind) || ev.kind, "purple"),
                control("", "delactivity:" + db.activity.indexOf(ev), "trash", "square mini-act", t("delete")),
              ) +
              "<p>" +
              esc(ev.body) +
              "</p><small>" +
              esc(ev.author) +
              " · " +
              when(ev.created) +
              "</small></div>",
          )
          .join(""),
        control(esc(t("log")), "activity:" + i, "plus"),
      ) +
      section(
        t("payment_history"),
        payments
          .map(
            (p) =>
              '<p class="row">' +
              esc(p.day) +
              "<b>" +
              usd(p.cents, p.currency || db.workspace.currency) +
              "</b></p>",
          )
          .join(""),
      ) +
      "</div></div></div>",
  );
}

app.ondragstart = (e) => {
  const el = e.target.closest(".deal");
  if (!el || !write) return;
  dragDeal = db.deals[Number(el.dataset.a.split(":")[1])];
  e.dataTransfer.effectAllowed = "move";
  e.dataTransfer.setData("text/plain", dragDeal.name);
};
app.ondragover = (e) => {
  const lane = e.target.closest(".lane");
  if (!dragDeal || !lane) return;
  e.preventDefault();
  document
    .querySelectorAll(".lane")
    .forEach((l) => l.classList.toggle("drop", l === lane));
};
app.ondragend = () => {
  dragDeal = null;
  document.querySelectorAll(".drop").forEach((l) => l.classList.remove("drop"));
};
app.ondrop = (e) => {
  const stage = e.target.closest(".lane")?.dataset.stage;
  if (!dragDeal || !stage) return;
  e.preventDefault();
  const dItem = dragDeal;
  app.ondragend();
  if (dItem.stage !== stage)
    guard(() =>
      commit("deal", {
        id: dItem.id,
        account: dItem.account,
        name: dItem.name,
        cents: dItem.cents,
        stage,
        close_day: dItem.close_day,
        assignee: dItem.assignee || null,
        lost_reason: dItem.lost_reason || "",
        meta: dItem.meta,
        version: dItem.version,
      }),
    );
};

async function boot() {
  try {
    const p = await fetch("/api/auth/providers", { cache: "no-store" });
    if (p.ok) authProvidersState = await p.json();
  } catch {}
  const params = new URLSearchParams(location.search);
  const authErr = params.get("auth_error");
  if (authErr) {
    const map = {
      yandex_unconfigured: "Яндекс ID ещё не настроен (добавьте YANDEX_CLIENT_ID и YANDEX_CLIENT_SECRET).",
      vk_unconfigured: "VK ID ещё не настроен (добавьте VK_CLIENT_ID и VK_CLIENT_SECRET).",
      google_unconfigured: "Google Sign-In ещё не настроен (добавьте GOOGLE_CLIENT_ID и GOOGLE_CLIENT_SECRET).",
      apple_unconfigured: "Sign in with Apple ещё не настроен (добавьте APPLE_CLIENT_ID, APPLE_TEAM_ID, APPLE_KEY_ID, APPLE_PRIVATE_KEY).",
      oauth_state: "Сессия входа истекла. Попробуйте снова.",
      oauth_failed: "Не удалось завершить вход через внешний сервис.",
      no_workspace: "Для этого аккаунта нет активного пространства.",
    };
    history.replaceState(null, "", "/");
    authMode = "login";
    login(map[authErr] || "Ошибка авторизации.");
    return;
  }
  if (inviteToken) {
    try {
      inviteInfo = await request("invite/info?token=" + encodeURIComponent(inviteToken));
      authMode = "invite";
    } catch (e) {
      inviteInfo = null;
      showInvite(e.message);
      return;
    }
  }
  await load();
}
guard(boot);
