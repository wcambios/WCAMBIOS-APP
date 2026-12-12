import { Hono } from 'hono';
import { requireAdminAuth } from '../middlewares/master-auth.ts';
import { verifyGeneralPin } from '../middlewares/pin-guard.ts';
import { setSystemState } from '../repositories/history.repo.ts';
import { getFlyerBinary, putFlyerBinary } from '../repositories/kv-cache.repo.ts';
import { getFlyersPayloadData } from '../services/flyers-data.service.ts';
import type { AppBindings } from '../types.ts';

export const flyersRoutes = new Hono<{ Bindings: AppBindings }>();

const SLUG_TITLES: Record<string, string> = {
  chile: 'Enviando desde Chile',
  venezuela: 'Enviando desde Venezuela',
  colombia: 'Enviando desde Colombia',
  peru: 'Enviando desde Perú',
  'a-venezuela': 'Tasas a Venezuela',
  'recarga-venezuela': 'Recarga celular Chile a Venezuela',
};

flyersRoutes.use('*', requireAdminAuth);

flyersRoutes.get('/data', async (c) => {
  const data = await getFlyersPayloadData(c.env);
  return c.json(data);
});

flyersRoutes.put('/:slug', async (c) => {
  const pin = c.req.header('X-WCAMBIOS-PIN') || '';
  if (!pin || !(await verifyGeneralPin(c.env, pin))) {
    return c.json({ error: 'PIN general incorrecto o faltante' }, 403);
  }
  const slug = c.req.param('slug');
  if (!SLUG_TITLES[slug]) {
    return c.json({ error: 'Slug de publicidad desconocido' }, 400);
  }
  const buf = await c.req.arrayBuffer();
  if (buf.byteLength < 1024 || buf.byteLength > 5 * 1024 * 1024) {
    return c.json({ error: 'Tamaño de PNG inválido' }, 400);
  }
  const meta = await putFlyerBinary(c.env.KV, slug, SLUG_TITLES[slug], buf);
  await setSystemState(c.env.DB, 'last_flyers_at', String(meta.updatedAt), meta.updatedAt);
  return c.json({ ok: true, meta });
});

flyersRoutes.get('/:slug/image', async (c) => {
  const slug = c.req.param('slug');
  const buf = await getFlyerBinary(c.env.KV, slug);
  if (!buf) {
    return c.json({ error: 'Imagen no generada aún' }, 404);
  }
  return new Response(buf, {
    headers: {
      'Content-Type': 'image/png',
      'Cache-Control': 'no-cache',
    },
  });
});
