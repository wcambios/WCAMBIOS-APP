import { Hono } from 'hono';
import { z } from 'zod';
import { CountryCodeSchema } from '@wcambios/domain';
import { requireAdminAuth, signAdminJwt } from '../middlewares/master-auth.ts';
import { secureEquals, verifyCountryCalculatorPin, verifyGeneralPin } from '../middlewares/pin-guard.ts';
import type { AppBindings } from '../types.ts';

export const authRoutes = new Hono<{ Bindings: AppBindings }>();

const LoginSchema = z.object({
  masterKey: z.string().min(1),
});

const VerifyPinSchema = z.object({
  pin: z.string().length(6),
  originCode: CountryCodeSchema.optional(),
});

authRoutes.post('/login', async (c) => {
  const body = await c.req.json().catch(() => null);
  const parsed = LoginSchema.safeParse(body);
  if (!parsed.success) {
    return c.json({ error: 'Clave maestra requerida' }, 400);
  }
  const ok = await secureEquals(parsed.data.masterKey.trim(), String(c.env.MASTER_ADMIN_KEY || '').trim());
  if (!ok) {
    return c.json({ error: 'Clave maestra incorrecta' }, 401);
  }
  const token = await signAdminJwt(c.env.JWT_SECRET);
  return c.json({ ok: true, token });
});

authRoutes.get('/verify', requireAdminAuth, (c) => {
  return c.json({ ok: true, role: 'admin' });
});

authRoutes.post('/verify-pin', requireAdminAuth, async (c) => {
  const body = await c.req.json().catch(() => null);
  const parsed = VerifyPinSchema.safeParse(body);
  if (!parsed.success) {
    return c.json({ error: 'PIN de 6 dígitos inválido' }, 400);
  }
  const ok = parsed.data.originCode
    ? await verifyCountryCalculatorPin(c.env, parsed.data.originCode, parsed.data.pin)
    : await verifyGeneralPin(c.env, parsed.data.pin);
  if (!ok) {
    return c.json({ ok: false, error: 'PIN incorrecto' }, 403);
  }
  return c.json({ ok: true });
});
