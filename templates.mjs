export const CURRENCIES = ["USD", "EUR", "GBP", "RUB", "KZT", "AED"];
export const STAGE_KINDS = ["open", "won", "lost"];
export const STAGE_COLORS = ["purple", "blue", "orange", "green", "red"];
export const FIELD_TYPES = ["text", "number", "date", "select", "boolean"];

const pick = (locale, en, ru) => (locale === "ru" ? ru : en);

export const TEMPLATE_IDS = [
  "installments",
  "fashion",
  "auto_sales",
  "auto_service",
  "agency",
  "saas",
  "ecommerce",
  "blank",
];

export function getRecipes(locale = "en") {
  return [
    {
      id: "welcome_task",
      title: pick(locale, "Call every new client", "Напомнить позвонить новому клиенту"),
      desc: pick(
        locale,
        "Automatically creates a follow-up task when a new client is added.",
        "Автоматически создаёт задачу при добавлении нового клиента.",
      ),
      event: "Created",
      threshold: 101,
      action: "Task",
      review: 0,
    },
    {
      id: "risk_alert",
      title: pick(locale, "Alert when client rating drops", "Сигнал, если клиент уходит в риск"),
      desc: pick(
        locale,
        "Creates an approval task if a client health rating falls below 60.",
        "Создаёт задачу на проверку, когда рейтинг клиента падает ниже 60.",
      ),
      event: "Decline",
      threshold: 60,
      action: "Task",
      review: 1,
    },
    {
      id: "new_client_report",
      title: pick(locale, "Save snapshot on critical drop", "Снимок показателей при падении ниже 50"),
      desc: pick(
        locale,
        "Captures a PDF-ready business report when health drops below 50.",
        "Сохраняет отчёт с показателями, если рейтинг стал ниже 50.",
      ),
      event: "Decline",
      threshold: 50,
      action: "Report",
      review: 0,
    },
    {
      id: "vip_check",
      title: pick(locale, "Review low-score new leads", "Проверить нового клиента с низким баллом"),
      desc: pick(
        locale,
        "Queues a task for your approval if a new client starts below 70.",
        "Ставит задачу на согласование, если новый клиент добавлен с баллом ниже 70.",
      ),
      event: "Created",
      threshold: 70,
      action: "Task",
      review: 1,
    },
  ];
}

export function getTemplate(id, locale = "en") {
  const ru = locale === "ru";
  switch (id) {
    case "installments":
      return {
        id: "installments",
        name: pick(locale, "Installments", "Рассрочки"),
        currency: ru ? "RUB" : "USD",
        stages: [
          { id: "lead", name: pick(locale, "Application", "Заявка"), kind: "open", color: "purple" },
          { id: "scoring", name: pick(locale, "Verification", "Проверка"), kind: "open", color: "blue" },
          { id: "approved", name: pick(locale, "Approved", "Одобрено"), kind: "open", color: "orange" },
          { id: "active", name: pick(locale, "Paying", "Выплачивает"), kind: "open", color: "blue" },
          { id: "won", name: pick(locale, "Paid off", "Закрыта"), kind: "won", color: "green" },
          { id: "lost", name: pick(locale, "Defaulted", "Отказ / долг"), kind: "lost", color: "red" },
        ],
        fields: {
          account: [
            { key: "phone", label: pick(locale, "Phone", "Телефон"), type: "text", required: false },
            { key: "guarantor", label: pick(locale, "Guarantor", "Поручитель"), type: "text", required: false },
            { key: "city", label: pick(locale, "City", "Город"), type: "text", required: false },
          ],
          deal: [
            { key: "item", label: pick(locale, "Item / Product", "Товар / объект"), type: "text", required: false },
            { key: "down_payment", label: pick(locale, "Down payment", "Первый взнос"), type: "number", required: false },
            { key: "months", label: pick(locale, "Term (months)", "Срок (мес.)"), type: "number", required: false },
            { key: "next_due", label: pick(locale, "Next payment", "Следующий платёж"), type: "date", required: false },
          ],
        },
        rules: [
          {
            name: pick(locale, "Verify new installment client", "Проверить нового клиента по рассрочке"),
            event: "Created",
            threshold: 101,
            action: "Task",
            review: 0,
          },
          {
            name: pick(locale, "Overdue risk follow-up", "Контроль просрочки клиента"),
            event: "Decline",
            threshold: 60,
            action: "Task",
            review: 1,
          },
        ],
      };
    case "fashion":
      return {
        id: "fashion",
        name: pick(locale, "Clothing & Beauty", "Одежда и косметика"),
        currency: ru ? "RUB" : "USD",
        stages: [
          { id: "new", name: pick(locale, "Inquiry", "Запрос"), kind: "open", color: "purple" },
          { id: "confirmed", name: pick(locale, "Confirmed", "Подтверждён"), kind: "open", color: "blue" },
          { id: "packing", name: pick(locale, "Packing / Ship", "Сборка / доставка"), kind: "open", color: "orange" },
          { id: "won", name: pick(locale, "Delivered", "Выкуплен"), kind: "won", color: "green" },
          { id: "lost", name: pick(locale, "Return / Cancel", "Возврат / отмена"), kind: "lost", color: "red" },
        ],
        fields: {
          account: [
            {
              key: "channel",
              label: pick(locale, "Channel", "Канал"),
              type: "select",
              options: ru ? ["Instagram", "Telegram", "WhatsApp", "Сайт", "Магазин"] : ["Instagram", "Telegram", "WhatsApp", "Website", "Store"],
              required: false,
            },
            { key: "size_pref", label: pick(locale, "Size / Skin type", "Размер / тип"), type: "text", required: false },
            { key: "city", label: pick(locale, "City", "Город"), type: "text", required: false },
            { key: "vip", label: pick(locale, "Repeat buyer", "Постоянный"), type: "boolean", required: false },
          ],
          deal: [
            { key: "product", label: pick(locale, "Item / SKU", "Товар / артикул"), type: "text", required: false },
            { key: "delivery", label: pick(locale, "Delivery", "Доставка"), type: "text", required: false },
          ],
        },
        rules: [
          {
            name: pick(locale, "Welcome new buyer", "Приветствие нового покупателя"),
            event: "Created",
            threshold: 101,
            action: "Task",
            review: 0,
          },
        ],
      };
    case "auto_sales":
      return {
        id: "auto_sales",
        name: pick(locale, "Auto Sales", "Автобизнес"),
        currency: ru ? "RUB" : "USD",
        stages: [
          { id: "lead", name: pick(locale, "Lead", "Заявка"), kind: "open", color: "purple" },
          { id: "viewing", name: pick(locale, "Viewing / Drive", "Осмотр / тест-драйв"), kind: "open", color: "blue" },
          { id: "deal", name: pick(locale, "Deposit / Terms", "Задаток / торг"), kind: "open", color: "orange" },
          { id: "won", name: pick(locale, "Sold", "Продано"), kind: "won", color: "green" },
          { id: "lost", name: pick(locale, "Lost", "Отказ"), kind: "lost", color: "red" },
        ],
        fields: {
          account: [
            { key: "phone", label: pick(locale, "Phone", "Телефон"), type: "text", required: false },
            { key: "budget", label: pick(locale, "Budget", "Бюджет"), type: "number", required: false },
            {
              key: "pay_type",
              label: pick(locale, "Payment type", "Тип оплаты"),
              type: "select",
              options: ru ? ["Наличные", "Рассрочка", "Кредит", "Трейд-ин"] : ["Cash", "Installments", "Finance", "Trade-in"],
              required: false,
            },
          ],
          deal: [
            { key: "car_model", label: pick(locale, "Make & model", "Марка и модель"), type: "text", required: false },
            { key: "car_year", label: pick(locale, "Year", "Год"), type: "number", required: false },
            { key: "vin", label: pick(locale, "VIN", "VIN"), type: "text", required: false },
            { key: "mileage", label: pick(locale, "Mileage", "Пробег"), type: "number", required: false },
          ],
        },
        rules: [
          {
            name: pick(locale, "Call buyer & book viewing", "Позвонить клиенту и назначить осмотр"),
            event: "Created",
            threshold: 101,
            action: "Task",
            review: 0,
          },
        ],
      };
    case "auto_service":
      return {
        id: "auto_service",
        name: pick(locale, "Auto Service / Garage", "Автосервис / Гараж"),
        currency: ru ? "RUB" : "USD",
        stages: [
          { id: "booked", name: pick(locale, "Booked", "Запись"), kind: "open", color: "purple" },
          { id: "diagnostics", name: pick(locale, "Diagnostics", "Диагностика"), kind: "open", color: "blue" },
          { id: "repair", name: pick(locale, "In repair", "В работе"), kind: "open", color: "orange" },
          { id: "ready", name: pick(locale, "Ready", "Готово к выдаче"), kind: "open", color: "purple" },
          { id: "won", name: pick(locale, "Handed over", "Выдано и оплачено"), kind: "won", color: "green" },
          { id: "lost", name: pick(locale, "Cancelled", "Отмена"), kind: "lost", color: "red" },
        ],
        fields: {
          account: [
            { key: "phone", label: pick(locale, "Phone", "Телефон"), type: "text", required: false },
            { key: "car", label: pick(locale, "Vehicle", "Автомобиль"), type: "text", required: false },
            { key: "plate", label: pick(locale, "Plate / VIN", "Госномер / VIN"), type: "text", required: false },
          ],
          deal: [
            { key: "work_desc", label: pick(locale, "Work / Issue", "Работы / поломка"), type: "text", required: false },
            { key: "mileage", label: pick(locale, "Mileage", "Пробег"), type: "number", required: false },
            { key: "next_service", label: pick(locale, "Next service", "Следующее ТО"), type: "date", required: false },
            { key: "parts_ordered", label: pick(locale, "Parts ordered", "Запчасти заказаны"), type: "boolean", required: false },
          ],
        },
        rules: [
          {
            name: pick(locale, "Confirm service booking", "Подтвердить запись в сервис"),
            event: "Created",
            threshold: 101,
            action: "Task",
            review: 0,
          },
        ],
      };
    case "agency":
      return {
        id: "agency",
        name: pick(locale, "Agency & Services", "Агентство и услуги"),
        currency: ru ? "RUB" : "USD",
        stages: [
          { id: "lead", name: pick(locale, "Lead", "Лид"), kind: "open", color: "purple" },
          { id: "discovery", name: pick(locale, "Discovery", "Бриф"), kind: "open", color: "blue" },
          { id: "proposal", name: pick(locale, "Proposal", "КП"), kind: "open", color: "orange" },
          { id: "contract", name: pick(locale, "Contract", "Договор"), kind: "open", color: "purple" },
          { id: "won", name: pick(locale, "Won", "Успех"), kind: "won", color: "green" },
          { id: "lost", name: pick(locale, "Lost", "Отказ"), kind: "lost", color: "red" },
        ],
        fields: {
          account: [
            { key: "industry", label: pick(locale, "Industry", "Ниша"), type: "text", required: false },
            { key: "website", label: pick(locale, "Website", "Сайт"), type: "text", required: false },
            {
              key: "retainer_type",
              label: pick(locale, "Format", "Формат"),
              type: "select",
              options: ru ? ["Проект", "Ретейнер", "Консалтинг"] : ["Project", "Retainer", "Consulting"],
              required: false,
            },
          ],
          deal: [
            { key: "service_line", label: pick(locale, "Service", "Услуга"), type: "text", required: false },
          ],
        },
        rules: [
          {
            name: pick(locale, "New client kickoff", "Запуск нового клиента"),
            event: "Created",
            threshold: 101,
            action: "Task",
            review: 0,
          },
        ],
      };
    case "saas":
      return {
        id: "saas",
        name: pick(locale, "B2B SaaS", "B2B SaaS"),
        currency: "USD",
        stages: [
          { id: "lead", name: pick(locale, "Lead", "Лид"), kind: "open", color: "purple" },
          { id: "demo", name: pick(locale, "Demo", "Демо"), kind: "open", color: "blue" },
          { id: "trial", name: pick(locale, "Trial", "Триал"), kind: "open", color: "orange" },
          { id: "negotiation", name: pick(locale, "Negotiation", "Согласование"), kind: "open", color: "purple" },
          { id: "won", name: pick(locale, "Won", "Успех"), kind: "won", color: "green" },
          { id: "lost", name: pick(locale, "Lost", "Отказ"), kind: "lost", color: "red" },
        ],
        fields: {
          account: [
            {
              key: "plan_interest",
              label: pick(locale, "Plan interest", "Тариф"),
              type: "select",
              options: ["Starter", "Pro", "Enterprise"],
              required: false,
            },
            { key: "seats", label: pick(locale, "Seats", "Места"), type: "number", required: false },
            { key: "website", label: pick(locale, "Website", "Сайт"), type: "text", required: false },
          ],
          deal: [
            {
              key: "billing_cycle",
              label: pick(locale, "Billing", "Оплата"),
              type: "select",
              options: ru ? ["Ежемесячно", "Ежегодно"] : ["Monthly", "Annual"],
              required: false,
            },
          ],
        },
        rules: [
          {
            name: pick(locale, "Low health alert", "Риск оттока клиента"),
            event: "Decline",
            threshold: 60,
            action: "Task",
            review: 1,
          },
        ],
      };
    case "ecommerce":
      return {
        id: "ecommerce",
        name: pick(locale, "Online Store", "Интернет-магазин"),
        currency: ru ? "RUB" : "USD",
        stages: [
          { id: "new", name: pick(locale, "New", "Новый"), kind: "open", color: "purple" },
          { id: "qualified", name: pick(locale, "Qualified", "Квалифицирован"), kind: "open", color: "blue" },
          { id: "quote", name: pick(locale, "Quote", "Счёт"), kind: "open", color: "orange" },
          { id: "won", name: pick(locale, "Paid", "Оплачен"), kind: "won", color: "green" },
          { id: "lost", name: pick(locale, "Lost", "Отказ"), kind: "lost", color: "red" },
        ],
        fields: {
          account: [
            {
              key: "sales_channel",
              label: pick(locale, "Channel", "Канал"),
              type: "select",
              options: ru ? ["Сайт", "Маркетплейс", "Telegram", "Рекомендация"] : ["Website", "Marketplace", "Social", "Referral"],
              required: false,
            },
            { key: "city", label: pick(locale, "City", "Город"), type: "text", required: false },
            { key: "order_volume", label: pick(locale, "Order volume", "Объём заказов"), type: "number", required: false },
          ],
          deal: [
            { key: "delivery_method", label: pick(locale, "Delivery", "Доставка"), type: "text", required: false },
          ],
        },
        rules: [
          {
            name: pick(locale, "New buyer follow-up", "Связаться с новым клиентом"),
            event: "Created",
            threshold: 101,
            action: "Task",
            review: 0,
          },
        ],
      };
    default:
      return {
        id: "blank",
        name: pick(locale, "Blank CRM", "Пустая CRM"),
        currency: "USD",
        stages: [
          { id: "lead", name: pick(locale, "Lead", "Лид"), kind: "open", color: "purple" },
          { id: "qualified", name: pick(locale, "Qualified", "Квалифицирован"), kind: "open", color: "blue" },
          { id: "proposal", name: pick(locale, "Proposal", "Предложение"), kind: "open", color: "orange" },
          { id: "won", name: pick(locale, "Won", "Успех"), kind: "won", color: "green" },
          { id: "lost", name: pick(locale, "Lost", "Отказ"), kind: "lost", color: "red" },
        ],
        fields: { account: [], deal: [] },
        rules: [],
      };
  }
}
