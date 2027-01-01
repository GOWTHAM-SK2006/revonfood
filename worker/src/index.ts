import { DurableObject } from "cloudflare:workers";
import {
  buildContainerEnv,
  isBackendPath,
  parseContainerPort,
  parseIdleTimeoutMs,
  prepareForwardedRequest,
  validateInstanceSize,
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
  ENVIRONMENT?: string;
  PORT?: string;
  AUTO_SEED?: string;
  ALLOW_DEMO_LOGIN?: string;
  CORS_ORIGINS?: string;
  PUBLIC_APP_URL?: string;
  DB_POOL_SIZE?: string;
  DB_MAX_OVERFLOW?: string;
  CONTAINER_INSTANCE_SIZE?: string;
  CONTAINER_IDLE_TIMEOUT_MS?: string;
  // Cloudflare Secrets (configured via `wrangler secret put` or Dashboard)
  PGHOST?: string;
  PGPORT?: string;
  PGDATABASE?: string;
  PGUSER?: string;
  PGPASSWORD?: string;
  PGSSLMODE?: string;
  DATABASE_URL?: string;
  SECRET_KEY?: string;
  REDIS_URL?: string;
  RAZORPAY_KEY_ID?: string;
  RAZORPAY_KEY_SECRET?: string;
  RAZORPAY_WEBHOOK_SECRET?: string;
  GOOGLE_MAPS_API_KEY?: string;
  MSG91_AUTH_KEY?: string;
  MSG91_SENDER_ID?: string;
  MSG91_OTP_TEMPLATE_ID?: string;
  RESEND_API_KEY?: string;
  EMAIL_FROM?: string;
  FCM_SERVER_KEY?: string;
  CLOUDINARY_URL?: string;
  S3_BUCKET?: string;
  S3_REGION?: string;
  SENTRY_DSN?: string;
  COMPANY_LEGAL_NAME?: string;
  COMPANY_GSTIN?: string;
  COMPANY_ADDRESS?: string;
  GRIEVANCE_OFFICER_NAME?: string;
  GRIEVANCE_OFFICER_EMAIL?: string;
  GRIEVANCE_OFFICER_PHONE?: string;
}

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
      const idleMs = parseIdleTimeoutMs(env.CONTAINER_IDLE_TIMEOUT_MS);
      void ctx.blockConcurrencyWhile(async () => {
        await maybeContainer.setInactivityTimeout(idleMs);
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

  private async ensureRunning(port: number, fallbackOrigin: string): Promise<void> {
    const container = this.container;
    const idleMs = parseIdleTimeoutMs(this.env.CONTAINER_IDLE_TIMEOUT_MS);

    if (!container.running) {
      const envVars = buildContainerEnv(
        this.env as unknown as Record<string, unknown>,
        fallbackOrigin
      );
      const instanceSize = validateInstanceSize(this.env.CONTAINER_INSTANCE_SIZE);
      container.start({
        image: container.images.base,
        instance: instanceSize,
        // Required so FastAPI can reach Supabase PostgreSQL, Redis, Razorpay, and Maps APIs
        enableInternet: true,
        env: envVars,
      });
      await container.setInactivityTimeout(idleMs);
      this.observeExit();
    } else {
      await container.setInactivityTimeout(idleMs);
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

