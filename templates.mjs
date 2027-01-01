export const CURRENCIES = ["USD", "EUR", "GBP", "RUB", "KZT", "AED"];
export const STAGE_KINDS = ["open", "won", "lost"];
export const STAGE_COLORS = ["purple", "blue", "orange", "green", "red"];
export const FIELD_TYPES = ["text", "number", "date", "select", "boolean"];

const pick = (locale, en, ru) => (locale === "ru" ? ru : en);

export const TEMPLATE_IDS = ["agency", "saas", "ecommerce", "blank"];

export function getTemplate(id, locale = "en") {
  const ru = locale === "ru";
  switch (id) {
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
        name: pick(locale, "E-commerce & Retail", "Продажи и ритейл"),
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
