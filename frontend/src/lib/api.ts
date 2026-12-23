const rawApiUrl = (import.meta.env.VITE_API_URL || '').trim().replace(/\/+$/, '');
const API_ORIGIN = rawApiUrl.replace(/\/api\/v1$/, '');
const API_BASE = API_ORIGIN ? `${API_ORIGIN}/api/v1` : '/api/v1';

export function getToken(): string | null {
  return localStorage.getItem('revon_token');
}

export function getRefreshToken(): string | null {
  return localStorage.getItem('revon_refresh_token');
}

export function setTokens(access: string | null, refresh?: string | null) {
  if (access) localStorage.setItem('revon_token', access);
  else localStorage.removeItem('revon_token');

  if (refresh === null) localStorage.removeItem('revon_refresh_token');
  else if (typeof refresh === 'string') localStorage.setItem('revon_refresh_token', refresh);
}

export function getWsUrl(path: string): string {
  const normalizedPath = path.startsWith('/') ? path : `/${path}`;
  const token = getToken();
  const sep = normalizedPath.includes('?') ? '&' : '?';
  const authedPath = token ? `${normalizedPath}${sep}token=${encodeURIComponent(token)}` : normalizedPath;

  if (API_ORIGIN) {
    const wsOrigin = API_ORIGIN.replace(/^http:/i, 'ws:').replace(/^https:/i, 'wss:');
    return `${wsOrigin}${authedPath}`;
  }
  const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
  return `${protocol}//${window.location.host}${authedPath}`;
}

export function openReconnectingSocket(
  path: string,
  onMessage: (data: unknown) => void,
  onReconnect?: () => void
): () => void {
  let closed = false;
  let retryMs = 1000;
  let ws: WebSocket | null = null;
  let pingTimer: number | null = null;
  let retryTimer: number | null = null;
  let hasConnectedOnce = false;

  const connect = () => {
    if (closed || !getToken()) return;
    ws = new WebSocket(getWsUrl(path));
    ws.onopen = () => {
      retryMs = 1000;
      if (hasConnectedOnce && onReconnect) onReconnect();
      hasConnectedOnce = true;
      pingTimer = window.setInterval(() => {
        if (ws?.readyState === WebSocket.OPEN) ws.send('ping');
      }, 25000);
    };
    ws.onmessage = (evt) => {
      if (evt.data === 'pong') return;
      try {
        onMessage(JSON.parse(evt.data));
      } catch {
        // Ignore malformed payloads
      }
    };
    ws.onclose = () => {
      if (pingTimer) window.clearInterval(pingTimer);
      if (!closed) {
        retryTimer = window.setTimeout(connect, retryMs);
        retryMs = Math.min(retryMs * 2, 15000);
      }
    };
  };

  connect();
  return () => {
    closed = true;
    if (pingTimer) window.clearInterval(pingTimer);
    if (retryTimer) window.clearTimeout(retryTimer);
    ws?.close();
  };
}

let refreshingPromise: Promise<boolean> | null = null;

async function tryRefreshToken(): Promise<boolean> {
  if (refreshingPromise) return refreshingPromise;
  refreshingPromise = (async () => {
    const refresh = getRefreshToken();
    try {
      const res = await fetch(`${API_BASE}/auth/refresh`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ refresh_token: refresh }),
      });
      if (!res.ok) {
        setTokens(null, null);
        return false;
      }
      const data = await res.json();
      setTokens(data.access_token, data.refresh_token);
      return true;
    } catch {
      return false;
    } finally {
      refreshingPromise = null;
    }
  })();
  return refreshingPromise;
}

async function request<T>(path: string, options: RequestInit = {}, retry = true): Promise<T> {
  const token = getToken();
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...((options.headers as Record<string, string>) || {}),
  };
  if (token) headers.Authorization = `Bearer ${token}`;

  const res = await fetch(`${API_BASE}${path}`, {
    ...options,
    headers,
    credentials: 'include',
  });

  if (res.status === 401 && retry && !path.startsWith('/auth/login') && !path.startsWith('/auth/refresh')) {
    const refreshed = await tryRefreshToken();
    if (refreshed) return request<T>(path, options, false);
  }

  if (!res.ok) {
    const err = await res.json().catch(() => ({ detail: 'Request failed' }));
    throw new Error(typeof err.detail === 'string' ? err.detail : 'Request failed');
  }
  return res.json();
}

export const api = {
  get: <T>(path: string) => request<T>(path),
  post: <T>(path: string, body: unknown) =>
    request<T>(path, { method: 'POST', body: JSON.stringify(body) }),
  patch: <T>(path: string, body: unknown) =>
    request<T>(path, { method: 'PATCH', body: JSON.stringify(body) }),
  put: <T>(path: string, body: unknown) =>
    request<T>(path, { method: 'PUT', body: JSON.stringify(body) }),
  del: <T>(path: string) => request<T>(path, { method: 'DELETE' }),
};
