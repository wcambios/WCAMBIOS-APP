import { Hono } from 'hono';
import { cors } from 'hono/cors';
import { accountsRoutes } from './routes/accounts.routes.ts';
import { adsRoutes } from './routes/ads.routes.ts';
import { authRoutes } from './routes/auth.routes.ts';
import { binanceRoutes } from './routes/binance.routes.ts';
import { flyersRoutes } from './routes/flyers.routes.ts';
import { publicRoutes } from './routes/public.routes.ts';
import { ratesRoutes } from './routes/rates.routes.ts';
import { settingsRoutes } from './routes/settings.routes.ts';
import { runSupabaseKeepAliveIfDue, runUnstableCronTick } from './services/unstable-cron.service.ts';
import type { AppBindings } from './types.ts';

const app = new Hono<{ Bindings: AppBindings }>();

app.use(
  '/api/*',
  cors({
    origin: (origin) => origin || '*',
    allowHeaders: ['Content-Type', 'Authorization', 'X-WCAMBIOS-PIN'],
    allowMethods: ['GET', 'POST', 'PUT', 'DELETE', 'OPTIONS'],
    maxAge: 86400,
  }),
);

app.get('/health', (c) => c.json({ ok: true, service: 'wcambios-api' }));

app.route('/api/auth', authRoutes);
app.route('/api/public', publicRoutes);
app.route('/api/admin', ratesRoutes);
app.route('/api/admin/binance', binanceRoutes);
app.route('/api/admin/flyers', flyersRoutes);
app.route('/api/admin/ads', adsRoutes);
app.route('/api/admin/accounts', accountsRoutes);
app.route('/api/admin/settings', settingsRoutes);

app.notFound((c) => c.json({ error: 'Endpoint no encontrado' }, 404));

app.onError((err, c) => {
  console.error('Unhandled worker error:', err);
  return c.json({ error: 'Error interno del servidor' }, 500);
});

export default {
  fetch: app.fetch,
  async scheduled(_event: ScheduledEvent, env: AppBindings, ctx: ExecutionContext) {
    ctx.waitUntil(
      Promise.all([
        runUnstableCronTick(env).catch((err) => {
          console.error('Unstable cron error:', err);
        }),
        runSupabaseKeepAliveIfDue(env).catch((err) => {
          console.error('Supabase keep-alive error:', err);
        }),
      ]),
    );
  },
};
