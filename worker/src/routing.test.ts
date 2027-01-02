import assert from "node:assert/strict";
import test from "node:test";
import {
  buildProxyHeaders,
  buildUpstreamUrl,
  isBackendPath,
  isWebSocketUpgrade,
  normalizeBackendOrigin,
  rewriteUpstreamResponse,
} from "./routing.ts";

test("routes API, WebSocket, health, and OpenAPI paths to Railway backend", () => {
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

test("keeps React SPA and static assets on Cloudflare Workers Static Assets", () => {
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

test("validates and normalizes BACKEND_ORIGIN safely", () => {
  assert.equal(
    normalizeBackendOrigin("https://revonfood-production.up.railway.app/"),
    "https://revonfood-production.up.railway.app"
  );
  assert.equal(
    normalizeBackendOrigin("https://revonfood-production.up.railway.app/api/v1"),
    "https://revonfood-production.up.railway.app"
  );
  assert.equal(normalizeBackendOrigin(""), null);
  assert.equal(normalizeBackendOrigin("ftp://example.com"), null);
  assert.equal(normalizeBackendOrigin("not-a-url"), null);
});

test("builds upstream URL preserving path and query parameters", () => {
  const target = buildUpstreamUrl(
    "https://revonfood.example.workers.dev/api/v1/restaurants?q=biryani&veg=true#top",
    "https://revonfood-production.up.railway.app"
  );
  assert.equal(
    target.toString(),
    "https://revonfood-production.up.railway.app/api/v1/restaurants?q=biryani&veg=true"
  );
});

test("strips Host/CF headers, sets forwarding headers, and preserves Auth/Cookie/WebSocket headers", () => {
  const incoming = new Headers({
    Host: "revonfood.example.workers.dev",
    "CF-Connecting-IP": "203.0.113.10",
    "CF-Ray": "abc123",
    Authorization: "Bearer tok123",
    Cookie: "revon_refresh=xyz",
    Upgrade: "websocket",
    Connection: "Upgrade",
  });
  const headers = buildProxyHeaders(
    incoming,
    new URL("https://revonfood.example.workers.dev/ws/orders/1?token=abc")
  );
  assert.equal(headers.has("host"), false);
  assert.equal(headers.has("cf-ray"), false);
  assert.equal(headers.has("cf-connecting-ip"), false);
  assert.equal(headers.get("X-Forwarded-Proto"), "https");
  assert.equal(headers.get("X-Forwarded-Host"), "revonfood.example.workers.dev");
  assert.equal(headers.get("X-Forwarded-For"), "203.0.113.10");
  assert.equal(headers.get("Authorization"), "Bearer tok123");
  assert.equal(headers.get("Cookie"), "revon_refresh=xyz");
  assert.equal(
    isWebSocketUpgrade(new Request("https://revonfood.example.workers.dev/ws", { headers })),
    true
  );
});

test("rewrites upstream Location redirects back to Cloudflare origin while keeping non-redirects intact", () => {
  const redirectRes = new Response(null, {
    status: 307,
    headers: {
      Location: "https://revonfood-production.up.railway.app/api/v1/items/",
      "Set-Cookie": "revon_refresh=abc; HttpOnly; SameSite=Lax",
    },
  });
  const rewritten = rewriteUpstreamResponse(
    redirectRes,
    "https://revonfood.example.workers.dev",
    "https://revonfood-production.up.railway.app"
  );
  assert.equal(
    rewritten.headers.get("Location"),
    "https://revonfood.example.workers.dev/api/v1/items/"
  );
  assert.equal(
    rewritten.headers.get("Set-Cookie"),
    "revon_refresh=abc; HttpOnly; SameSite=Lax"
  );

  const okRes = new Response('{"ok":true}', { status: 200 });
  assert.equal(
    rewriteUpstreamResponse(
      okRes,
      "https://revonfood.example.workers.dev",
      "https://revonfood-production.up.railway.app"
    ),
    okRes
  );
});
