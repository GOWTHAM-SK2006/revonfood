import { DurableObject } from "cloudflare:workers";
import {
  buildContainerEnv,
  isBackendPath,
  parseContainerPort,
  prepareForwardedRequest,
} from "./routing.ts";

interface ContainerTcpPort {
  fetch(input: Request | string, init?: RequestInit): Promise<Response>;
}

interface ContainerHandle {
  readonly running: boolean;
  readonly images: { base: unknown };
  start(options: {
    image: unknown;
    instance?: string;
    enableInternet?: boolean;
    env?: Record<string, string>;
  }): void;
  setInactivityTimeout(durationMs: number): void | Promise<void>;
  getTcpPort(port: number): ContainerTcpPort;
  monitor(): Promise<void>;
}

export interface Env {
  ASSETS: { fetch(request: Request): Promise<Response> };
  REVON_BACKEND: {
    idFromName(name: string): unknown;
    get(id: unknown): { fetch(request: Request): Promise<Response> };
  };
  // Minimal non-secret runtime settings (auto-synced from wrangler.jsonc)
  ENVIRONMENT?: string;
  PORT?: string;
  AUTO_SEED?: string;
  ALLOW_DEMO_LOGIN?: string;
  // Required Cloudflare Secrets (Supabase PostgreSQL + JWT signing key)
  PGHOST?: string;
  PGPORT?: string;
  PGDATABASE?: string;
  PGUSER?: string;
  PGPASSWORD?: string;
  SECRET_KEY?: string;
}

// Valid Cloudflare Container preset (1/4 vCPU, 1 GiB RAM, 4 GB disk)
const CONTAINER_INSTANCE_SIZE = "basic";
// 10 minutes idle timeout (valid range: > 0 and <= 21,600,000 ms / 6 hours)
const CONTAINER_IDLE_TIMEOUT_MS = 600_000;
const READINESS_POLL_INTERVAL_MS = 400;
const READINESS_MAX_ATTEMPTS = 100; // ~40s max cold-start wait

export class RevonBackendContainer extends DurableObject<Env> {
  private monitoring?: Promise<void>;

  private get container(): ContainerHandle {
    const handle = (this.ctx as unknown as { container?: ContainerHandle }).container;
    if (!handle) {
      throw new Error("Container runtime is unavailable on this Durable Object");
    }
    return handle;
  }

  constructor(ctx: DurableObjectState, env: Env) {
    super(ctx, env);
    const maybeContainer = (ctx as unknown as { container?: ContainerHandle }).container;
    if (maybeContainer?.running) {
      void ctx.blockConcurrencyWhile(async () => {
        await maybeContainer.setInactivityTimeout(CONTAINER_IDLE_TIMEOUT_MS);
      });
      this.observeExit();
    }
  }

  private observeExit(): void {
    if (this.monitoring) return;
    this.monitoring = this.container
      .monitor()
      .then(() => {
        console.log("REVON backend container exited cleanly");
      })
      .catch(() => {
        console.error("REVON backend container exited unexpectedly");
      })
      .finally(() => {
        this.monitoring = undefined;
      });
    this.ctx.waitUntil(this.monitoring);
  }

  private async ensureRunning(port: number, requestOrigin: string): Promise<void> {
    const container = this.container;

    if (!container.running) {
      const envVars = buildContainerEnv(
        this.env as unknown as Record<string, unknown>,
        requestOrigin
      );
      container.start({
        image: container.images.base,
        instance: CONTAINER_INSTANCE_SIZE,
        // Required so FastAPI can connect out to Supabase PostgreSQL over TLS :5432
        enableInternet: true,
        env: envVars,
      });
      await container.setInactivityTimeout(CONTAINER_IDLE_TIMEOUT_MS);
      this.observeExit();
    } else {
      await container.setInactivityTimeout(CONTAINER_IDLE_TIMEOUT_MS);
    }

    const tcpPort = container.getTcpPort(port);
    for (let attempt = 0; attempt < READINESS_MAX_ATTEMPTS; attempt++) {
      try {
        const res = await tcpPort.fetch("http://container/health");
        if (res.ok) return;
      } catch {
        // Process is still booting; retry shortly.
      }
      await new Promise((resolve) => setTimeout(resolve, READINESS_POLL_INTERVAL_MS));
    }

    throw new Error(`Backend container did not become healthy on port ${port}`);
  }

  async fetch(request: Request): Promise<Response> {
    const port = parseContainerPort(this.env.PORT);
    const origin = new URL(request.url).origin;

    try {
      await this.ctx.blockConcurrencyWhile(() => this.ensureRunning(port, origin));
      const tcpPort = this.container.getTcpPort(port);
      return await tcpPort.fetch(prepareForwardedRequest(request));
    } catch {
      return new Response(
        JSON.stringify({
          status: "unavailable",
          detail: "Backend service is starting up or temporarily unavailable. Please retry.",
        }),
        {
          status: 503,
          headers: { "Content-Type": "application/json", "Cache-Control": "no-store" },
        }
      );
    }
  }
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url);

    if (isBackendPath(url.pathname)) {
      const id = env.REVON_BACKEND.idFromName("primary");
      const stub = env.REVON_BACKEND.get(id);
      return stub.fetch(request);
    }

    return env.ASSETS.fetch(request);
  },
};
