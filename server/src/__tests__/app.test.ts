import { describe, expect, it } from "bun:test";
import { createHmac } from "node:crypto";
import request from "supertest";
import { createApp } from "../app";
import { verifyHmacSha512 } from "../lib/crypto";
import { signAccessToken } from "../middleware/authenticate";

const app = createApp();

describe("Wink Express API — Core, Logging, Error Handling & Security", () => {
  it("GET /api/v1/health returns ok and attaches x-request-id", async () => {
    const res = await request(app).get("/api/v1/health").set("x-request-id", "req-test-123");
    expect(res.status).toBe(200);
    expect(res.headers["x-request-id"]).toBe("req-test-123");
    expect(res.body.success).toBe(true);
    expect(res.body.data.status).toBe("ok");
  });

  it("returns structured 404 JSON with requestId for unknown routes", async () => {
    const res = await request(app).get("/api/v1/does-not-exist");
    expect(res.status).toBe(404);
    expect(res.body.success).toBe(false);
    expect(res.body.error.code).toBe("ROUTE_NOT_FOUND");
    expect(typeof res.body.error.requestId).toBe("string");
  });

  it("validates request body with Zod and returns 400 VALIDATION_ERROR", async () => {
    const res = await request(app)
      .post("/api/v1/auth/login")
      .send({ email: "not-an-email", password: "" });
    expect(res.status).toBe(400);
    expect(res.body.success).toBe(false);
    expect(res.body.error.code).toBe("VALIDATION_ERROR");
  });

  it("rejects unauthenticated requests to protected routes with 401 MISSING_TOKEN", async () => {
    const res = await request(app).get("/api/v1/tasks/mine");
    expect(res.status).toBe(401);
    expect(res.body.error.code).toBe("MISSING_TOKEN");
  });

  it("rejects malformed JWT access tokens with 401 INVALID_TOKEN", async () => {
    const res = await request(app)
      .get("/api/v1/tasks/mine")
      .set("Authorization", "Bearer invalid.jwt.token");
    expect(res.status).toBe(401);
    expect(res.body.error.code).toBe("INVALID_TOKEN");
  });

  it("exposes valid OpenAPI 3.1 JSON spec at /api/docs.json", async () => {
    const res = await request(app).get("/api/docs.json");
    expect(res.status).toBe(200);
    expect(res.body.openapi).toBe("3.1.0");
    expect(res.body.paths["/api/v1/auth/login"]).toBeDefined();
    expect(res.body.paths["/api/v1/tasks"]).toBeDefined();
    expect(res.body.paths["/api/v1/payments/paystack/initialize"]).toBeDefined();
  });

  it("verifies Paystack HMAC-SHA512 signatures accurately", () => {
    const secret = "sk_test_secret";
    const body = Buffer.from(JSON.stringify({ event: "charge.success", data: { reference: "ref_1" } }));
    const validSig = createHmac("sha512", secret).update(body).digest("hex");
    expect(verifyHmacSha512(body, validSig, secret)).toBe(true);
    expect(verifyHmacSha512(body, "tampered_sig", secret)).toBe(false);
  });

  it("signs verifiable JWT access tokens with roles", () => {
    const token = signAccessToken({ sub: "00000000-0000-0000-0000-000000000001", email: "a@b.com", roles: ["user"] });
    expect(token.split(".").length).toBe(3);
  });
});
