import type { NextFunction, Request, Response } from 'express';

export interface RateLimitOptions {
  /** Max requests per client within `windowMs`. */
  perClient: number;
  windowMs: number;
  /** Max requests per client per UTC day (0 disables). */
  perClientDaily: number;
  /** Max requests across all clients per UTC day (0 disables). */
  globalDaily: number;
  now?: () => number;
}

interface Counter {
  windowStart: number;
  windowCount: number;
  day: string;
  dayCount: number;
}

function utcDay(ms: number): string {
  return new Date(ms).toISOString().slice(0, 10);
}

/**
 * Small in-memory rate limiter for the paid TTS endpoint. It keeps the
 * Gemini quota from being drained by anyone who finds the URL. State is
 * per server instance, which is enough for a single Cloud Run container;
 * use a shared store (Redis, Firestore) if the app scales out.
 */
export function createRateLimiter(options: RateLimitOptions) {
  const now = options.now ?? Date.now;
  const clients = new Map<string, Counter>();
  let globalDay = utcDay(now());
  let globalCount = 0;

  function check(clientId: string): { ok: true } | { ok: false; retryAfterSeconds: number; code: string } {
    const t = now();
    const day = utcDay(t);

    if (day !== globalDay) {
      globalDay = day;
      globalCount = 0;
      clients.clear();
    }

    let c = clients.get(clientId);
    if (!c) {
      c = { windowStart: t, windowCount: 0, day, dayCount: 0 };
      clients.set(clientId, c);
    }
    if (t - c.windowStart >= options.windowMs) {
      c.windowStart = t;
      c.windowCount = 0;
    }

    const secondsToTomorrow = Math.ceil((Date.parse(`${day}T00:00:00Z`) + 86_400_000 - t) / 1000);

    if (options.globalDaily > 0 && globalCount >= options.globalDaily) {
      return { ok: false, retryAfterSeconds: secondsToTomorrow, code: 'GLOBAL_DAILY_LIMIT' };
    }
    if (options.perClientDaily > 0 && c.dayCount >= options.perClientDaily) {
      return { ok: false, retryAfterSeconds: secondsToTomorrow, code: 'DAILY_LIMIT' };
    }
    if (c.windowCount >= options.perClient) {
      const retry = Math.ceil((c.windowStart + options.windowMs - t) / 1000);
      return { ok: false, retryAfterSeconds: Math.max(1, retry), code: 'RATE_LIMITED' };
    }

    c.windowCount += 1;
    c.dayCount += 1;
    globalCount += 1;
    return { ok: true };
  }

  function middleware(req: Request, res: Response, next: NextFunction) {
    const result = check(req.ip || req.socket.remoteAddress || 'unknown');
    if (result.ok) {
      next();
      return;
    }
    res.setHeader('Retry-After', String(result.retryAfterSeconds));
    res.status(429).json({
      error: 'Too many generation requests. Please wait and try again.',
      code: result.code,
      retryAfterSeconds: result.retryAfterSeconds,
    });
  }

  return { check, middleware };
}

export function envInt(name: string, fallback: number): number {
  const n = Number.parseInt(process.env[name] ?? '', 10);
  return Number.isFinite(n) && n >= 0 ? n : fallback;
}
