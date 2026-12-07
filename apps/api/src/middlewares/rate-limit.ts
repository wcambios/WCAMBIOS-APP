import type { Context, Next } from 'hono';

const buckets = new Map<string, { count: number; resetAt: number }>();

export function rateLimitPublic(maxRequests = 120, windowMs = 60_000) {
  return async (c: Context, next: Next) => {
    const ip = c.req.header('CF-Connecting-IP') || c.req.header('x-forwarded-for') || 'local';
    const now = Date.now();
    const entry = buckets.get(ip);
    if (!entry || entry.resetAt <= now) {
      buckets.set(ip, { count: 1, resetAt: now + windowMs });
    } else if (entry.count >= maxRequests) {
      return c.json({ error: 'Demasiadas solicitudes. Intenta en unos segundos.' }, 429);
    } else {
      entry.count += 1;
    }
    await next();
  };
}
