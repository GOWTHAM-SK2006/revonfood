import assert from "node:assert/strict";
import test from "node:test";
import {
  buildContainerEnv,
  isBackendPath,
  isWebSocketUpgrade,
  parseContainerPort,
  prepareForwardedRequest,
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

test("buildContainerEnv forwards only minimal settings and auto-derives origin and same-origin CORS", () => {
  const env = buildContainerEnv(
    {
      ENVIRONMENT: "production",
      PORT: "8000",
      AUTO_SEED: "false",
      ALLOW_DEMO_LOGIN: "false",
      PGHOST: "aws-1-eu-west-1.pooler.supabase.com",
      PGPORT: "5432",
      PGDATABASE: "postgres",
      PGUSER: "postgres.example",
      PGPASSWORD: "test@password",
      SECRET_KEY: "s".repeat(40),
      ASSETS: { fetch() {} },
      UNRELATED_BINDING: "should-not-leak",
    },
    "https://revon.example.workers.dev"
  );

  assert.deepEqual(Object.keys(env).sort(), [
    "ALLOW_DEMO_LOGIN",
    "AUTO_SEED",
    "CORS_ORIGINS",
    "ENVIRONMENT",
    "PGDATABASE",
    "PGHOST",
    "PGPASSWORD",
    "PGPORT",
    "PGUSER",
    "PORT",
    "PUBLIC_APP_URL",
    "SECRET_KEY",
  ]);
  assert.equal(env.CORS_ORIGINS, "");
  assert.equal(env.PUBLIC_APP_URL, "https://revon.example.workers.dev");
});

test("parseContainerPort falls back safely to 8000", () => {
  assert.equal(parseContainerPort("8000"), 8000);
  assert.equal(parseContainerPort("99999"), 8000);
  assert.equal(parseContainerPort("invalid"), 8000);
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
