import { AdCampaignSchema } from '@wcambios/domain';
import { Hono } from 'hono';
import { z } from 'zod';
import { requireAdminAuth } from '../middlewares/master-auth.ts';
import { verifyGeneralPin } from '../middlewares/pin-guard.ts';
import {
  deleteAdCampaign,
  duplicateAdCampaign,
  finalizeAdCampaignRenders,
  getAdCatalog,
  isValidAdAssetKey,
  isValidAdId,
  putAdAssetBinary,
  putAdCampaignRender,
  putAdCampaignRenderBinaryOnly,
  reorderAdCampaigns,
  restoreDefaultNativeCampaigns,
  updateAdVisibility,
  upsertAdCampaign,
} from '../repositories/ads-kv.repo.ts';
import { setSystemState } from '../repositories/history.repo.ts';
import { buildAndStorePublicSnapshot } from '../services/rates-publisher.service.ts';
import type { AppBindings } from '../types.ts';

export const adsRoutes = new Hono<{ Bindings: AppBindings }>();

adsRoutes.use('*', requireAdminAuth);

const VisibilityPatchSchema = z.object({
  showAdmin: z.boolean().optional(),
  showClient: z.boolean().optional(),
});

const FinalizeRendersSchema = z.object({
  items: z
    .array(
      z.object({
        id: z.string().min(3).max(64),
        renderUpdatedAt: z.number().finite().positive(),
        renderSizeBytes: z.number().int().min(256).max(8 * 1024 * 1024),
      }),
    )
    .min(1),
});

const ReorderSchema = z.object({
  orderedIds: z.array(z.string().min(3).max(64)).min(1),
});

adsRoutes.get('/', async (c) => {
  const catalog = await getAdCatalog(c.env.KV);
  return c.json({ campaigns: catalog.campaigns });
});

adsRoutes.put('/asset/:assetKey', async (c) => {
  const pin = c.req.header('X-WCAMBIOS-PIN') || '';
  if (!pin || !(await verifyGeneralPin(c.env, pin))) {
    return c.json({ error: 'PIN general incorrecto o faltante' }, 403);
  }
  const assetKey = c.req.param('assetKey');
  if (!isValidAdAssetKey(assetKey)) {
    return c.json({ error: 'Identificador de imagen de publicidad inválido' }, 400);
  }
  const rawType = (c.req.header('Content-Type') || '').toLowerCase();
  const contentType: 'image/webp' | 'image/png' | null = rawType.includes('image/webp')
    ? 'image/webp'
    : rawType.includes('image/png')
      ? 'image/png'
      : null;
  if (!contentType) {
    return c.json({ error: 'Formato inválido: usa PNG o WebP' }, 400);
  }
  const buf = await c.req.arrayBuffer();
  if (buf.byteLength < 128 || buf.byteLength > 4 * 1024 * 1024) {
    return c.json({ error: 'Tamaño de imagen inválido (máximo 4 MB)' }, 400);
  }
  const saved = await putAdAssetBinary(c.env.KV, assetKey, contentType, buf);
  return c.json({ ok: true, ...saved });
});

adsRoutes.put('/reorder', async (c) => {
  const body = await c.req.json().catch(() => null);
  const parsed = ReorderSchema.safeParse(body);
  if (!parsed.success) {
    return c.json({ error: 'Orden de publicidades inválido' }, 400);
  }
  const catalog = await reorderAdCampaigns(c.env.KV, parsed.data.orderedIds);
  return c.json({ ok: true, campaigns: catalog.campaigns });
});

adsRoutes.post('/restore-defaults', async (c) => {
  const pin = c.req.header('X-WCAMBIOS-PIN') || '';
  if (!pin || !(await verifyGeneralPin(c.env, pin))) {
    return c.json({ error: 'PIN general incorrecto o faltante' }, 403);
  }
  const catalog = await restoreDefaultNativeCampaigns(c.env.KV);
  return c.json({ ok: true, campaigns: catalog.campaigns });
});

adsRoutes.post('/renders/finalize', async (c) => {
  const pin = c.req.header('X-WCAMBIOS-PIN') || '';
  if (!pin || !(await verifyGeneralPin(c.env, pin))) {
    return c.json({ error: 'PIN general incorrecto o faltante' }, 403);
  }
  const body = await c.req.json().catch(() => null);
  const parsed = FinalizeRendersSchema.safeParse(body);
  if (!parsed.success) {
    return c.json({ error: 'Lista de renders inválida' }, 400);
  }
  const now = Date.now();
  const catalog = await finalizeAdCampaignRenders(c.env.KV, parsed.data.items, now);
  await Promise.all([
    setSystemState(c.env.DB, 'last_flyers_at', String(now), now),
    setSystemState(c.env.DB, 'ads_context_updated_at', String(now), now),
  ]);
  await buildAndStorePublicSnapshot(c.env.DB, c.env.KV);
  return c.json({ ok: true, campaigns: catalog.campaigns, lastFlyersAt: now });
});

adsRoutes.put('/:id/render', async (c) => {
  const pin = c.req.header('X-WCAMBIOS-PIN') || '';
  if (!pin || !(await verifyGeneralPin(c.env, pin))) {
    return c.json({ error: 'PIN general incorrecto o faltante' }, 403);
  }
  const id = c.req.param('id');
  if (!isValidAdId(id)) {
    return c.json({ error: 'Identificador de publicidad inválido' }, 400);
  }
  const buf = await c.req.arrayBuffer();
  if (buf.byteLength < 256 || buf.byteLength > 8 * 1024 * 1024) {
    return c.json({ error: 'Tamaño de PNG inválido (máximo 8 MB)' }, 400);
  }
  if (c.req.query('skipFinalize') === '1') {
    const rendered = await putAdCampaignRenderBinaryOnly(c.env.KV, id, buf);
    if (!rendered) {
      return c.json({ error: 'Publicidad no encontrada' }, 404);
    }
    return c.json({ ok: true, ...rendered });
  }
  const catalog = await putAdCampaignRender(c.env.KV, id, buf);
  if (!catalog) {
    return c.json({ error: 'Publicidad no encontrada' }, 404);
  }
  const now = Date.now();
  await Promise.all([
    setSystemState(c.env.DB, 'last_flyers_at', String(now), now),
    setSystemState(c.env.DB, 'ads_context_updated_at', String(now), now),
  ]);
  await buildAndStorePublicSnapshot(c.env.DB, c.env.KV);
  return c.json({ ok: true, campaigns: catalog.campaigns, lastFlyersAt: now });
});

adsRoutes.put('/:id/visibility', async (c) => {
  const id = c.req.param('id');
  const body = await c.req.json().catch(() => null);
  const parsed = VisibilityPatchSchema.safeParse(body);
  if (!parsed.success) {
    return c.json({ error: 'Visibilidad inválida' }, 400);
  }
  const catalog = await updateAdVisibility(c.env.KV, id, parsed.data);
  if (!catalog) {
    return c.json({ error: 'Publicidad no encontrada' }, 404);
  }
  return c.json({ ok: true, campaigns: catalog.campaigns });
});

adsRoutes.put('/:id', async (c) => {
  const pin = c.req.header('X-WCAMBIOS-PIN') || '';
  if (!pin || !(await verifyGeneralPin(c.env, pin))) {
    return c.json({ error: 'PIN general incorrecto o faltante' }, 403);
  }
  const id = c.req.param('id');
  const body = await c.req.json().catch(() => null);
  const parsed = AdCampaignSchema.safeParse({ ...(body || {}), id });
  if (!parsed.success) {
    return c.json({ error: 'Publicidad inválida', details: parsed.error.flatten() }, 400);
  }
  const catalog = await upsertAdCampaign(c.env.KV, parsed.data);
  return c.json({ ok: true, campaigns: catalog.campaigns });
});

adsRoutes.post('/:id/duplicate', async (c) => {
  const id = c.req.param('id');
  const result = await duplicateAdCampaign(c.env.KV, id);
  if (!result) {
    return c.json({ error: 'Publicidad no encontrada' }, 404);
  }
  return c.json({ ok: true, campaigns: result.catalog.campaigns, duplicatedId: result.duplicatedId });
});

adsRoutes.delete('/:id', async (c) => {
  const pin = c.req.header('X-WCAMBIOS-PIN') || '';
  if (!pin || !(await verifyGeneralPin(c.env, pin))) {
    return c.json({ error: 'PIN general incorrecto o faltante' }, 403);
  }
  const id = c.req.param('id');
  const catalog = await deleteAdCampaign(c.env.KV, id);
  if (!catalog) {
    return c.json({ error: 'Publicidad no encontrada' }, 404);
  }
  return c.json({ ok: true, campaigns: catalog.campaigns });
});
