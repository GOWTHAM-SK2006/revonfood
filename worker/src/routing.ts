const BACKEND_EXACT_PATHS: ReadonlySet<string> = new Set([
  "/api",
  "/ws",
  "/health",
  "/docs",
  "/redoc",
  "/openapi.json",
]);

const BACKEND_PREFIXES: readonly string[] = [
  "/api/",
  "/ws/",
  "/docs/",
  "/redoc/",
];

/**
 * Minimal allow-list of environment variables and secrets forwarded from
 * Cloudflare Workers into the Python FastAPI Container.
 */
export const CONTAINER_ENV_KEYS: readonly string[] = [
  "ENVIRONMENT",
  "PORT",
  "AUTO_SEED",
  "ALLOW_DEMO_LOGIN",
  "PGHOST",
  "PGPORT",
  "PGDATABASE",
  "PGUSER",
  "PGPASSWORD",
  "SECRET_KEY",
];

export function isBackendPath(pathname: string): boolean {
  if (BACKEND_EXACT_PATHS.has(pathname)) return true;
  return BACKEND_PREFIXES.some((prefix) => pathname.startsWith(prefix));
}

export function isWebSocketUpgrade(request: Request): boolean {
  return (request.headers.get("Upgrade") ?? "").toLowerCase() === "websocket";
}

export function parseContainerPort(raw?: string): number {
  const parsed = Number.parseInt((raw ?? "").trim(), 10);
  if (Number.isInteger(parsed) && parsed >= 1 && parsed <= 65535) {
    return parsed;
  }
  return 8000;
}

export function buildContainerEnv(
  source: Record<string, unknown>,
  requestOrigin?: string
): Record<string, string> {
  const result: Record<string, string> = {};
  for (const key of CONTAINER_ENV_KEYS) {
    const val = source[key];
    if (typeof val === "string" && val.length > 0) {
      result[key] = val;
    }
  }
  // Automatically enforce same-origin mode (no CORS headers) and derive the public URL.
  if ((result.ENVIRONMENT ?? "production").toLowerCase() === "production") {
    result.CORS_ORIGINS = "";
  }
  if (requestOrigin) {
    result.PUBLIC_APP_URL = requestOrigin;
  }
  return result;
}

export function prepareForwardedRequest(request: Request): Request {
  // Preserve raw WebSocket upgrade requests intact so Cloudflare proxies WS metadata cleanly.
  if (isWebSocketUpgrade(request)) {
    return request;
  }
  const url = new URL(request.url);
  const headers = new Headers(request.headers);
  if (!headers.has("X-Forwarded-Proto")) {
    headers.set("X-Forwarded-Proto", url.protocol.replace(":", ""));
  }
  if (!headers.has("X-Forwarded-Host")) {
    headers.set("X-Forwarded-Host", url.host);
  }
  return new Request(request, { headers });
}
