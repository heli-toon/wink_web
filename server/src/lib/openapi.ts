import { OpenAPIRegistry, OpenApiGeneratorV31, extendZodWithOpenApi } from "@asteasolutions/zod-to-openapi";
import { z } from "zod";
import { loginSchema, registerSchema, refreshSchema } from "../modules/auth/auth.schemas";
import { createTaskSchema, createProposalSchema, decideProposalSchema } from "../modules/tasks/tasks.schemas";
import { initializePaystackSchema, createPayoutAccountSchema, requestPayoutSchema } from "../modules/payments/payments.schemas";

extendZodWithOpenApi(z);

const registry = new OpenAPIRegistry();

registry.registerComponent("securitySchemes", "bearerAuth", {
  type: "http",
  scheme: "bearer",
  bearerFormat: "JWT",
});

// Core Auth, Tasks, and Payments contracts documented for Web + Mobile SDK generation
registry.registerPath({
  method: "get",
  path: "/api/v1/health",
  tags: ["System"],
  summary: "Liveness probe",
  responses: { 200: { description: "API is alive" } },
});

registry.registerPath({
  method: "post",
  path: "/api/v1/auth/register",
  tags: ["Auth"],
  summary: "Register a new user account",
  request: { body: { content: { "application/json": { schema: registerSchema } } } },
  responses: { 201: { description: "Account created with access & refresh tokens" } },
});

registry.registerPath({
  method: "post",
  path: "/api/v1/auth/login",
  tags: ["Auth"],
  summary: "Sign in with email & password",
  request: { body: { content: { "application/json": { schema: loginSchema } } } },
  responses: { 200: { description: "Authenticated session tokens" } },
});

registry.registerPath({
  method: "post",
  path: "/api/v1/auth/refresh",
  tags: ["Auth"],
  summary: "Rotate refresh token",
  request: { body: { content: { "application/json": { schema: refreshSchema } } } },
  responses: { 200: { description: "New access and refresh tokens" } },
});

registry.registerPath({
  method: "get",
  path: "/api/v1/tasks",
  tags: ["Tasks"],
  summary: "Browse open tasks with search, category, currency, and geo-radius filters",
  responses: { 200: { description: "Paginated task list" } },
});

registry.registerPath({
  method: "post",
  path: "/api/v1/tasks",
  tags: ["Tasks"],
  summary: "Publish a new task",
  security: [{ bearerAuth: [] }],
  request: { body: { content: { "application/json": { schema: createTaskSchema } } } },
  responses: { 201: { description: "Created task" } },
});

registry.registerPath({
  method: "post",
  path: "/api/v1/tasks/{id}/requests",
  tags: ["Proposals"],
  summary: "Submit a bid/proposal on an open task",
  security: [{ bearerAuth: [] }],
  request: { body: { content: { "application/json": { schema: createProposalSchema } } } },
  responses: { 201: { description: "Proposal created" } },
});

registry.registerPath({
  method: "patch",
  path: "/api/v1/requests/{id}/decide",
  tags: ["Proposals"],
  summary: "Accept, reject, shortlist, or withdraw a proposal",
  security: [{ bearerAuth: [] }],
  request: { body: { content: { "application/json": { schema: decideProposalSchema } } } },
  responses: { 200: { description: "Proposal decision applied" } },
});

registry.registerPath({
  method: "post",
  path: "/api/v1/payments/paystack/initialize",
  tags: ["Payments"],
  summary: "Initialize Paystack checkout to fund task escrow (GHS or USD)",
  security: [{ bearerAuth: [] }],
  request: { body: { content: { "application/json": { schema: initializePaystackSchema } } } },
  responses: { 200: { description: "Paystack authorization URL & reference" } },
});

registry.registerPath({
  method: "post",
  path: "/api/v1/payments/payout-accounts",
  tags: ["Payments"],
  summary: "Add a Bank or Mobile Money payout account",
  security: [{ bearerAuth: [] }],
  request: { body: { content: { "application/json": { schema: createPayoutAccountSchema } } } },
  responses: { 201: { description: "Payout account added" } },
});

registry.registerPath({
  method: "post",
  path: "/api/v1/payments/payouts",
  tags: ["Payments"],
  summary: "Withdraw available worker wallet balance via Paystack Transfers",
  security: [{ bearerAuth: [] }],
  request: { body: { content: { "application/json": { schema: requestPayoutSchema } } } },
  responses: { 201: { description: "Withdrawal queued" } },
});

export function generateOpenApiDocument() {
  const generator = new OpenApiGeneratorV31(registry.definitions);
  return generator.generateDocument({
    openapi: "3.1.0",
    info: {
      title: "Wink Marketplace API",
      version: "1.0.0",
      description:
        "Express + PostgreSQL backend API for Wink Web & Mobile Apps. Supports GHS/USD escrow, Paystack payments, Socket.IO realtime messaging, disputes, and moderation.",
    },
    servers: [{ url: "/" }],
  });
}
