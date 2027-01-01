export type ContainerInstanceSize =
  | "lite"
  | "basic"
  | "standard-1"
  | "standard-2"
  | "standard-3"
  | "standard-4";

const ALLOWED_INSTANCE_SIZES: ReadonlySet<string> = new Set([
  "lite",
  "basic",
  "standard-1",
  "standard-2",
  "standard-3",
  "standard-4",
]);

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
 * Explicit allow-list of environment variables and secrets forwarded from
 * Cloudflare Workers into the Python FastAPI Container.
 * Never logs or leaks secret values, and prevents arbitrary Worker bindings
 * from entering the container environment.
 */
export const CONTAINER_ENV_KEYS: readonly string[] = [
  "ENVIRONMENT",
  "PORT",
  "AUTO_SEED",
  "ALLOW_DEMO_LOGIN",
  "CORS_ORIGINS",
  "PUBLIC_APP_URL",
  "DB_POOL_SIZE",
  "DB_MAX_OVERFLOW",
  // Database credentials (Supabase PostgreSQL via Session Pooler, SSL required)
  "PGHOST",
  "PGPORT",
  "PGDATABASE",
  "PGUSER",
  "PGPASSWORD",
  "PGSSLMODE",
  "DATABASE_URL",
  // App secrets & optional third-party providers
  "SECRET_KEY",
  "REDIS_URL",
  "RAZORPAY_KEY_ID",
  "RAZORPAY_KEY_SECRET",
  "RAZORPAY_WEBHOOK_SECRET",
  "GOOGLE_MAPS_API_KEY",
  "MSG91_AUTH_KEY",
  "MSG91_SENDER_ID",
  "MSG91_OTP_TEMPLATE_ID",
  "RESEND_API_KEY",
  "EMAIL_FROM",
  "FCM_SERVER_KEY",
  "CLOUDINARY_URL",
  "S3_BUCKET",
  "S3_REGION",
  "SENTRY_DSN",
  // India compliance metadata
  "COMPANY_LEGAL_NAME",
  "COMPANY_GSTIN",
  "COMPANY_ADDRESS",
  "GRIEVANCE_OFFICER_NAME",
  "GRIEVANCE_OFFICER_EMAIL",
  "GRIEVANCE_OFFICER_PHONE",
];

export function isBackendPath(pathname: string): boolean {
  if (BACKEND_EXACT_PATHS.has(pathname)) return true;
  return BACKEND_PREFIXES.some((prefix) => pathname.startsWith(prefix));
}

export function isWebSocketUpgrade(request: Request): boolean {
  return (request.headers.get("Upgrade") ?? "").toLowerCase() === "websocket";
}

export function validateInstanceSize(raw?: string): ContainerInstanceSize {
  const normalized = (raw ?? "").trim().toLowerCase();
  if (ALLOWED_INSTANCE_SIZES.has(normalized)) {
    return normalized as ContainerInstanceSize;
  }
  return "basic";
}

export function parseContainerPort(raw?: string): number {
  const parsed = Number.parseInt((raw ?? "").trim(), 10);
  if (Number.isInteger(parsed) && parsed >= 1 && parsed <= 65535) {
    return parsed;
  }
  return 8000;
}

export function parseIdleTimeoutMs(raw?: string): number {
  const parsed = Number.parseInt((raw ?? "").trim(), 10);
  // Cloudflare Durable Object Container API requires > 0 and <= 21,600,000 ms (6 hours).
  if (Number.isInteger(parsed) && parsed >= 60_000 && parsed <= 21_600_000) {
    return parsed;
  }
  return 600_000;
}

export function buildContainerEnv(
  source: Record<string, unknown>,
  fallbackOrigin?: string
): Record<string, string> {
  const result: Record<string, string> = {};
  for (const key of CONTAINER_ENV_KEYS) {
    const val = source[key];
    if (typeof val === "string" && val.length > 0) {
      result[key] = val;
    }
  }
  // Explicitly preserve empty CORS_ORIGINS in single-origin production so FastAPI
  // does not fall back to local Vite dev origins (http://localhost:5173).
  if ((result.ENVIRONMENT ?? "production").toLowerCase() === "production") {
    result.CORS_ORIGINS = typeof source.CORS_ORIGINS === "string" ? source.CORS_ORIGINS : "";
  }
  if (!result.PUBLIC_APP_URL && fallbackOrigin) {
    result.PUBLIC_APP_URL = fallbackOrigin;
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

