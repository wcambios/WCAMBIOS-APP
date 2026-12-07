import type { CountryCode } from '@wcambios/domain';
import type { AppBindings } from '../types.ts';

async function sha256(text: string): Promise<Uint8Array> {
  const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
  return new Uint8Array(buf);
}

export async function secureEquals(a: string, b: string): Promise<boolean> {
  if (!a || !b) return false;
  const [ha, hb] = await Promise.all([sha256(a), sha256(b)]);
  if (ha.length !== hb.length) return false;
  let diff = 0;
  for (let i = 0; i < ha.length; i++) {
    diff |= ha[i] ^ hb[i];
  }
  return diff === 0;
}

export async function verifyGeneralPin(env: AppBindings, pin: string): Promise<boolean> {
  return secureEquals(pin.trim(), String(env.PIN_GENERAL || '').trim());
}

export async function verifyCountryCalculatorPin(
  env: AppBindings,
  originCode: CountryCode,
  pin: string,
): Promise<boolean> {
  const expected = originCode === 'PE' ? env.PIN_PERU : env.PIN_GENERAL;
  return secureEquals(pin.trim(), String(expected || '').trim());
}
