import {
  buildRechargeSlideColumns,
  formatNumberCommaRaw,
  getChileNowParts,
  type CountryCode,
} from '@wcambios/domain';
import { getAllRoutes, getFlyerCountryNotes, getMobileRecharges } from '../repositories/rates.repo.ts';
import { getFlyersMetadata } from '../repositories/kv-cache.repo.ts';
import type { AppBindings } from '../types.ts';

const FLYER_COUNTRIES: Array<{
  origin: 'CL' | 'VE' | 'CO' | 'PE';
  slug: string;
  dests: CountryCode[];
}> = [
  { origin: 'CL', slug: 'chile', dests: ['VE', 'CO', 'PE', 'AR', 'EC', 'US', 'PA'] },
  { origin: 'VE', slug: 'venezuela', dests: ['CL', 'CO', 'PE', 'AR', 'EC', 'US', 'PA'] },
  { origin: 'CO', slug: 'colombia', dests: ['VE', 'CL', 'PE', 'AR', 'EC', 'US', 'PA'] },
  { origin: 'PE', slug: 'peru', dests: ['VE', 'CL', 'CO', 'AR', 'EC', 'US', 'PA'] },
];

export async function getFlyersPayloadData(env: AppBindings) {
  const [routes, notesMap, recharges, storedMeta] = await Promise.all([
    getAllRoutes(env.DB),
    getFlyerCountryNotes(env.DB),
    getMobileRecharges(env.DB),
    getFlyersMetadata(env.KV),
  ]);

  const routeMap = new Map(routes.map((r) => [r.id, r]));
  const { title, dateLabel } = getChileNowParts();

  const countryFlyers = FLYER_COUNTRIES.map((cfg) => {
    const notes = notesMap[cfg.origin] || { noteBox1: '', noteBox2: '' };
    const rates = cfg.dests.map((destCode) => {
      const r = routeMap.get(`${cfg.origin}_${destCode}`);
      const val = r?.published_rate ?? r?.draft_rate ?? 0;
      return {
        destCode,
        rate: val,
        formattedRate: formatNumberCommaRaw(val),
        decimals: r?.decimals ?? 2,
      };
    });
    return {
      slug: cfg.slug,
      originCode: cfg.origin,
      rates,
      noteBox1: notes.noteBox1,
      noteBox2: notes.noteBox2,
    };
  });

  const clVeRate = routeMap.get('CL_VE')?.published_rate ?? routeMap.get('CL_VE')?.draft_rate ?? 0.948;
  const coVeRate = routeMap.get('CO_VE')?.published_rate ?? routeMap.get('CO_VE')?.draft_rate ?? 0;
  const peVeRate = routeMap.get('PE_VE')?.published_rate ?? routeMap.get('PE_VE')?.draft_rate ?? 0;

  const rechargeColumns = buildRechargeSlideColumns(recharges, clVeRate);

  return {
    title,
    dateLabel,
    countryFlyers,
    rechargeSlide: {
      slug: 'recarga-venezuela',
      clVeRate,
      columns: rechargeColumns,
    },
    aVenezuelaSlide: {
      slug: 'a-venezuela',
      coVeRate,
      clVeRate,
      peVeRate,
      formatted: {
        CO_VE: formatNumberCommaRaw(coVeRate),
        CL_VE: formatNumberCommaRaw(clVeRate),
        PE_VE: formatNumberCommaRaw(peVeRate),
      },
    },
    storedMetadata: storedMeta,
  };
}
