import { Hono } from 'hono';
import { AccountSaveSchema, PinBodySchema } from '@wcambios/domain';
import { requireAdminAuth } from '../middlewares/master-auth.ts';
import { verifyGeneralPin } from '../middlewares/pin-guard.ts';
import { deleteAllSavedAccounts, getSavedAccounts } from '../repositories/history.repo.ts';
import type { AppBindings } from '../types.ts';

export const accountsRoutes = new Hono<{ Bindings: AppBindings }>();

accountsRoutes.use('*', requireAdminAuth);

accountsRoutes.get('/', async (c) => {
  const accounts = await getSavedAccounts(c.env.DB);
  return c.json({ accounts });
});

accountsRoutes.post('/', async (c) => {
  const body = await c.req.json().catch(() => null);
  const parsed = AccountSaveSchema.safeParse(body);
  if (!parsed.success) {
    return c.json({ error: 'Datos de cuenta inválidos', details: parsed.error.flatten() }, 400);
  }

  const id = parsed.data.id || crypto.randomUUID();
  const createdAt = new Date().toLocaleString('es-CL', { timeZone: 'America/Santiago' });
  const title = parsed.data.title.toUpperCase();

  await c.env.DB
    .prepare(
      `INSERT OR REPLACE INTO saved_accounts
       (id, title, account_number, document_number, holder_name, bank_name, account_type, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
    )
    .bind(
      id,
      title,
      parsed.data.accountNumber,
      parsed.data.documentNumber,
      parsed.data.holderName,
      parsed.data.bankName,
      parsed.data.accountType,
      createdAt,
    )
    .run();

  const accounts = await getSavedAccounts(c.env.DB);
  return c.json({ ok: true, id, accounts });
});

accountsRoutes.delete('/', async (c) => {
  const body = await c.req.json().catch(() => null);
  const parsed = PinBodySchema.safeParse(body);
  if (!parsed.success || !(await verifyGeneralPin(c.env, parsed.data.pin))) {
    return c.json({ error: 'PIN general incorrecto' }, 403);
  }
  await deleteAllSavedAccounts(c.env.DB);
  return c.json({ ok: true, accounts: [] });
});

accountsRoutes.delete('/:id', async (c) => {
  const id = c.req.param('id');
  await c.env.DB.prepare('DELETE FROM saved_accounts WHERE id = ?').bind(id).run();
  const accounts = await getSavedAccounts(c.env.DB);
  return c.json({ ok: true, accounts });
});
