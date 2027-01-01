import assert from "node:assert/strict";
import test from "node:test";
import {
  buildContainerEnv,
  isBackendPath,
  isWebSocketUpgrade,
  parseContainerPort,
  parseIdleTimeoutMs,
  prepareForwardedRequest,
  validateInstanceSize,
} from "./routing.ts";

test("routes API, WebSocket, health, and OpenAPI paths to FastAPI container", () => {
  for (const path of [
    "/api",
    "/api/v1/home",
    "/api/v1/auth/login",
    "/api/v1/payments/razorpay/webhook",
    "/ws",
    "/ws/orders/order-123",
    "/ws/admin",
    "/ws/delivery",
    "/ws/restaurant/rest-1",
    "/ws/notifications",
    "/health",
    "/docs",
    "/docs/oauth2-redirect",
    "/redoc",
    "/openapi.json",
  ]) {
    assert.equal(isBackendPath(path), true, `Expected backend path: ${path}`);
  }
});

test("keeps React SPA and static assets on Workers Static Assets", () => {
  for (const path of [
    "/",
    "/discover",
    "/orders",
    "/offers",
    "/account",
    "/admin",
    "/admin/orders",
    "/restaurant",
    "/restaurant/menu",
    "/delivery",
    "/assets/index-12345.js",
    "/images/hero-biryani.jpg",
    "/apiary",
  ]) {
    assert.equal(isBackendPath(path), false, `Expected static/SPA path: ${path}`);
  }
});

test("buildContainerEnv preserves PG* secrets, forces empty CORS in prod, and drops unknown bindings", () => {
  const env = buildContainerEnv(
    {
      ENVIRONMENT: "production",
      PORT: "8000",
      PGHOST: "aws-1-eu-west-1.pooler.supabase.com",
      PGPORT: "5432",
      PGDATABASE: "postgres",
      PGUSER: "postgres.example",
      PGPASSWORD: "test@password",
      SECRET_KEY: "s".repeat(40),
      REDIS_URL: "",
      RAZORPAY_KEY_ID: undefined,
      ASSETS: { fetch() {} },
      UNRELATED_BINDING: "should-not-leak",
    },
    "https://revon.example.workers.dev"
  );

  assert.equal(env.PGHOST, "aws-1-eu-west-1.pooler.supabase.com");
  assert.equal(env.PGPORT, "5432");
  assert.equal(env.PGDATABASE, "postgres");
  assert.equal(env.PGUSER, "postgres.example");
  assert.equal(env.PGPASSWORD, "test@password");
  assert.equal(env.CORS_ORIGINS, "");
  assert.equal(env.PUBLIC_APP_URL, "https://revon.example.workers.dev");
  assert.equal("REDIS_URL" in env, false);
  assert.equal("RAZORPAY_KEY_ID" in env, false);
  assert.equal("ASSETS" in env, false);
  assert.equal("UNRELATED_BINDING" in env, false);
});

test("validates container instance sizes, ports, and idle timeouts safely", () => {
  assert.equal(validateInstanceSize("standard-1"), "standard-1");
  assert.equal(validateInstanceSize("invalid-size"), "basic");
  assert.equal(parseContainerPort("8000"), 8000);
  assert.equal(parseContainerPort("99999"), 8000);
  assert.equal(parseIdleTimeoutMs("300000"), 300000);
  assert.equal(parseIdleTimeoutMs("100"), 600000);
  assert.equal(parseIdleTimeoutMs("99999999"), 600000);
});

test("forwards X-Forwarded headers for HTTP and preserves raw WebSocket upgrade requests", () => {
  const httpReq = new Request("https://revon.example.workers.dev/api/v1/home", {
    headers: { Authorization: "Bearer tok123" },
  });
  const forwarded = prepareForwardedRequest(httpReq);
  assert.equal(forwarded.headers.get("X-Forwarded-Proto"), "https");
  assert.equal(forwarded.headers.get("X-Forwarded-Host"), "revon.example.workers.dev");
  assert.equal(forwarded.headers.get("Authorization"), "Bearer tok123");

  const wsReq = new Request("https://revon.example.workers.dev/ws/orders/1?token=abc", {
    headers: { Upgrade: "websocket", Connection: "Upgrade" },
  });
  assert.equal(isWebSocketUpgrade(wsReq), true);
  assert.equal(prepareForwardedRequest(wsReq), wsReq);
});

