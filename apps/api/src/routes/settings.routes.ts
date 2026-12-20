import { Hono } from 'hono';
import { z } from 'zod';
import {
  BrandSplashLayoutUpdateSchema,
  CountryCodeSchema,
  DollarOverrideSchema,
  P2PFilterUpdateSchema,
  RechargePlanUpdateSchema,
} from '@wcambios/domain';
import { requireAdminAuth } from '../middlewares/master-auth.ts';
import { verifyGeneralPin } from '../middlewares/pin-guard.ts';
import {
  deleteAllSplashAssets,
  deleteBrandLogo,
  isValidSplashAssetSlot,
  putBrandLogoBinary,
  putSplashAssetBinary,
  saveBrandSplashConfig,
} from '../repositories/kv-cache.repo.ts';
import {
  getAllCountries,
  getAllReferenceDollars,
  getAllRoutes,
  getFlyerCountryNotes,
  getMobileRecharges,
} from '../repositories/rates.repo.ts';
import { setSystemState } from '../repositories/history.repo.ts';
import { getBinanceRelayOptions, recalculateRoutesFromD1 } from '../services/binance-p2p.service.ts';
import { refreshReferenceDollars } from '../services/dollar-feeds.service.ts';
import { buildAndStorePublicSnapshot } from '../services/rates-publisher.service.ts';
import type { AppBindings } from '../types.ts';

export const settingsRoutes = new Hono<{ Bindings: AppBindings }>();

settingsRoutes.use('*', requireAdminAuth);

settingsRoutes.get('/', async (c) => {
  const [referenceDollars, mobileRecharges, countries, flyerNotes] = await Promise.all([
    getAllReferenceDollars(c.env.DB),
    getMobileRecharges(c.env.DB),
    getAllCountries(c.env.DB),
    getFlyerCountryNotes(c.env.DB),
  ]);
  return c.json({ referenceDollars, mobileRecharges, countries, flyerNotes });
});

settingsRoutes.post('/dollars/refresh', async (c) => {
  const refreshOutcome = await refreshReferenceDollars(c.env.DB, getBinanceRelayOptions(c.env));
  const now = Date.now();
  await setSystemState(c.env.DB, 'ads_context_updated_at', String(now), now);
  await buildAndStorePublicSnapshot(c.env.DB, c.env.KV);
  const referenceDollars = await getAllReferenceDollars(c.env.DB);
  return c.json({ ok: true, referenceDollars, warnings: refreshOutcome.warnings });
});

settingsRoutes.put('/dollars', async (c) => {
  const body = await c.req.json().catch(() => null);
  const parsed = DollarOverrideSchema.safeParse(body);
  if (!parsed.success) {
    return c.json({ error: 'Datos de dólar inválidos', details: parsed.error.flatten() }, 400);
  }
  const now = Date.now();
  await c.env.DB
    .prepare(
      `UPDATE reference_dollars
       SET parallel_rate = ?, official_rate = ?, euro_rate = COALESCE(?, euro_rate), manual_override = ?, updated_at = ?
       WHERE country_code = ?`,
    )
    .bind(
      parsed.data.parallelRate,
      parsed.data.officialRate,
      parsed.data.euroRate ?? null,
      parsed.data.manualOverride ? 1 : 0,
      now,
      parsed.data.countryCode,
    )
    .run();

  await setSystemState(c.env.DB, 'ads_context_updated_at', String(now), now);
  await buildAndStorePublicSnapshot(c.env.DB, c.env.KV);
  const referenceDollars = await getAllReferenceDollars(c.env.DB);
  return c.json({ ok: true, referenceDollars });
});

settingsRoutes.put('/brand/logo', async (c) => {
  const pin = c.req.header('X-WCAMBIOS-PIN') || '';
  if (!pin || !(await verifyGeneralPin(c.env, pin))) {
    return c.json({ error: 'PIN general incorrecto o faltante' }, 403);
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
  if (buf.byteLength < 256 || buf.byteLength > 2 * 1024 * 1024) {
    return c.json({ error: 'Tamaño de logo inválido (máximo 2 MB)' }, 400);
  }
  const meta = await putBrandLogoBinary(c.env.KV, contentType, buf);
  return c.json({ ok: true, brandLogoUpdatedAt: meta.logoUpdatedAt });
});

settingsRoutes.delete('/brand/logo', async (c) => {
  const pin = c.req.header('X-WCAMBIOS-PIN') || '';
  if (!pin || !(await verifyGeneralPin(c.env, pin))) {
    return c.json({ error: 'PIN general incorrecto o faltante' }, 403);
  }
  await deleteBrandLogo(c.env.KV);
  return c.json({ ok: true, brandLogoUpdatedAt: 0 });
});

settingsRoutes.put('/brand/splash-asset/:slot', async (c) => {
  const pin = c.req.header('X-WCAMBIOS-PIN') || '';
  if (!pin || !(await verifyGeneralPin(c.env, pin))) {
    return c.json({ error: 'PIN general incorrecto o faltante' }, 403);
  }
  const slot = c.req.param('slot');
  if (!isValidSplashAssetSlot(slot)) {
    return c.json({ error: 'Tipo de imagen splash inválido' }, 400);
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
  const saved = await putSplashAssetBinary(c.env.KV, slot, contentType, buf);
  return c.json({ ok: true, slot, ...saved });
});

settingsRoutes.put('/brand/splash-config', async (c) => {
  const pin = c.req.header('X-WCAMBIOS-PIN') || '';
  if (!pin || !(await verifyGeneralPin(c.env, pin))) {
    return c.json({ error: 'PIN general incorrecto o faltante' }, 403);
  }
  const body = await c.req.json().catch(() => null);
  const parsed = BrandSplashLayoutUpdateSchema.safeParse(body);
  if (!parsed.success) {
    return c.json({ error: 'Configuración de splash inválida', details: parsed.error.flatten() }, 400);
  }
  const brandSplash = await saveBrandSplashConfig(c.env.KV, {
    version: 2,
    mobileRenderUpdatedAt: parsed.data.mobileRenderUpdatedAt,
    desktopRenderUpdatedAt: parsed.data.desktopRenderUpdatedAt,
    mobile: parsed.data.mobile,
    desktop: parsed.data.desktop,
  });
  return c.json({ ok: true, brandSplash });
});

settingsRoutes.delete('/brand/splash', async (c) => {
  const pin = c.req.header('X-WCAMBIOS-PIN') || '';
  if (!pin || !(await verifyGeneralPin(c.env, pin))) {
    return c.json({ error: 'PIN general incorrecto o faltante' }, 403);
  }
  const brandSplash = await deleteAllSplashAssets(c.env.KV);
  return c.json({ ok: true, brandSplash });
});

settingsRoutes.put('/recharges', async (c) => {
  const body = await c.req.json().catch(() => null);
  const parsed = RechargePlanUpdateSchema.safeParse(body);
  if (!parsed.success) {
    return c.json({ error: 'Planes de recarga inválidos', details: parsed.error.flatten() }, 400);
  }
  const statements: D1PreparedStatement[] = [c.env.DB.prepare('DELETE FROM mobile_recharges')];
  for (const p of parsed.data.plans) {
    statements.push(
      c.env.DB
        .prepare(
          `INSERT INTO mobile_recharges (carrier, amount_bs, fixed_markup_clp, round_step_clp, show_in_flyer, sort_order)
           VALUES (?, ?, ?, ?, ?, ?)`,
        )
        .bind(p.carrier, p.amountBs, p.fixedMarkupClp, p.roundStepClp, p.showInFlyer ? 1 : 0, p.sortOrder),
    );
  }
  await c.env.DB.batch(statements);
  const now = Date.now();
  await setSystemState(c.env.DB, 'ads_context_updated_at', String(now), now);
  await buildAndStorePublicSnapshot(c.env.DB, c.env.KV);
  const mobileRecharges = await getMobileRecharges(c.env.DB);
  return c.json({ ok: true, mobileRecharges });
});

settingsRoutes.put('/p2p-filters', async (c) => {
  const body = await c.req.json().catch(() => null);
  const parsed = P2PFilterUpdateSchema.safeParse(body);
  if (!parsed.success) {
    return c.json({ error: 'Filtros P2P inválidos', details: parsed.error.flatten() }, 400);
  }
  const now = Date.now();
  const statements = parsed.data.filters.map((f) =>
    c.env.DB
      .prepare(
        `UPDATE countries
         SET min_send_amount = ?, p2p_pages = ?, p2p_pay_types = ?, p2p_decimals = ?, p2p_sigma = ?, updated_at = ?
         WHERE code = ?`,
      )
      .bind(f.minSendAmount, f.p2pPages, f.p2pPayTypes, f.p2pDecimals, f.p2pSigma, now, f.code),
  );
  await c.env.DB.batch(statements);
  await recalculateRoutesFromD1(c.env.DB, now);
  const [countries, routes] = await Promise.all([getAllCountries(c.env.DB), getAllRoutes(c.env.DB)]);
  return c.json({ ok: true, countries, routes });
});

const FlyerNotesSchema = z.object({
  noteBox1: z.string().max(400),
  noteBox2: z.string().max(400),
});

settingsRoutes.put('/flyer-notes/:originCode', async (c) => {
  const originParsed = CountryCodeSchema.safeParse(c.req.param('originCode'));
  if (!originParsed.success) {
    return c.json({ error: 'País inválido' }, 400);
  }
  const body = await c.req.json().catch(() => null);
  const parsed = FlyerNotesSchema.safeParse(body);
  if (!parsed.success) {
    return c.json({ error: 'Notas inválidas' }, 400);
  }
  await c.env.DB
    .prepare('INSERT OR REPLACE INTO flyer_country_notes (origin_code, note_box_1, note_box_2) VALUES (?, ?, ?)')
    .bind(originParsed.data, parsed.data.noteBox1, parsed.data.noteBox2)
    .run();
  const now = Date.now();
  await setSystemState(c.env.DB, 'ads_context_updated_at', String(now), now);
  await buildAndStorePublicSnapshot(c.env.DB, c.env.KV);
  const flyerNotes = await getFlyerCountryNotes(c.env.DB);
  return c.json({ ok: true, flyerNotes });
});
