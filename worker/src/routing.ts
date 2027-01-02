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

const STRIPPED_REQUEST_HEADERS: ReadonlySet<string> = new Set([
  "host",
  "cf-connecting-ip",
  "cf-ipcountry",
  "cf-ray",
  "cf-visitor",
]);

export function isBackendPath(pathname: string): boolean {
  if (BACKEND_EXACT_PATHS.has(pathname)) return true;
  return BACKEND_PREFIXES.some((prefix) => pathname.startsWith(prefix));
}

export function isWebSocketUpgrade(request: Request): boolean {
  return (request.headers.get("Upgrade") ?? "").toLowerCase() === "websocket";
}

export function normalizeBackendOrigin(raw?: string): string | null {
  const trimmed = (raw ?? "").trim();
  if (!trimmed) return null;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== "https:" && parsed.protocol !== "http:") {
      return null;
    }
    return parsed.origin;
  } catch {
    return null;
  }
}

export function buildUpstreamUrl(requestUrl: string, backendOrigin: string): URL {
  const incoming = new URL(requestUrl);
  const target = new URL(backendOrigin);
  target.pathname = incoming.pathname;
  target.search = incoming.search;
  target.hash = "";
  return target;
}

export function buildProxyHeaders(incoming: Headers, clientUrl: URL): Headers {
  const headers = new Headers();
  incoming.forEach((value, key) => {
    if (!STRIPPED_REQUEST_HEADERS.has(key.toLowerCase())) {
      headers.append(key, value);
    }
  });
  headers.set("X-Forwarded-Proto", clientUrl.protocol.replace(":", ""));
  headers.set("X-Forwarded-Host", clientUrl.host);
  const clientIp = incoming.get("CF-Connecting-IP");
  if (clientIp && !headers.has("X-Forwarded-For")) {
    headers.set("X-Forwarded-For", clientIp);
  }
  return headers;
}

export function rewriteUpstreamResponse(
  response: Response,
  clientOrigin: string,
  backendOrigin: string
): Response {
  const location = response.headers.get("Location");
  if (!location || !location.startsWith(backendOrigin)) {
    return response;
  }
  const headers = new Headers(response.headers);
  headers.set("Location", `${clientOrigin}${location.slice(backendOrigin.length)}`);
  return new Response(response.body, {
    status: response.status,
    statusText: response.statusText,
    headers,
  });
}
