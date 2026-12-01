import { sendingNumbers } from "./dashboard.js";

export const campaignTemplates = [
  { id: "product-update", name: "Product update", accountId: 1 },
  { id: "welcome", name: "Subscriber welcome", accountId: 1 },
  { id: "customer-feedback", name: "Customer feedback", accountId: 1 },
];

export const campaignNumbers = sendingNumbers.filter(({ connection }) => connection === "Connected");

export const campaignAudiences = [
  { id: "subscribers", name: "Opted-in subscribers" },
  { id: "customers", name: "Opted-in customers" },
];
