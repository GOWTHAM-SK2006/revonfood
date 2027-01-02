import {
  buildProxyHeaders,
  buildUpstreamUrl,
  isBackendPath,
  isWebSocketUpgrade,
  normalizeBackendOrigin,
  rewriteUpstreamResponse,
} from "./routing.ts";

export interface Env {
  ASSETS: { fetch(request: Request): Promise<Response> };
  BACKEND_ORIGIN?: string;
}

function jsonError(status: number, detail: string): Response {
  return new Response(JSON.stringify({ status: "error", detail }), {
    status,
    headers: {
      "Content-Type": "application/json",
      "Cache-Control": "no-store",
    },
  });
}

async function proxyToBackend(request: Request, env: Env): Promise<Response> {
  const backendOrigin = normalizeBackendOrigin(env.BACKEND_ORIGIN);
  if (!backendOrigin) {
    return jsonError(503, "Backend origin is not configured.");
  }

  const clientUrl = new URL(request.url);
  const upstreamUrl = buildUpstreamUrl(request.url, backendOrigin);
  const headers = buildProxyHeaders(request.headers, clientUrl);

  try {
    if (isWebSocketUpgrade(request)) {
      // Return the upstream WebSocket upgrade response untouched so Cloudflare
      // preserves the 101 Switching Protocols socket handshake on the Free plan.
      return await fetch(upstreamUrl.toString(), {
        method: "GET",
        headers,
      });
    }

    const method = request.method.toUpperCase();
    const upstreamResponse = await fetch(upstreamUrl.toString(), {
      method,
      headers,
      body: method === "GET" || method === "HEAD" ? undefined : request.body,
      redirect: "manual",
    });

    return rewriteUpstreamResponse(upstreamResponse, clientUrl.origin, backendOrigin);
  } catch {
    return jsonError(502, "Upstream backend is temporarily unavailable. Please retry.");
  }
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url);

    if (isBackendPath(url.pathname)) {
      return proxyToBackend(request, env);
    }

    return env.ASSETS.fetch(request);
  },
};
