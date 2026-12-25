import { z } from 'zod';

export const CountryCodeSchema = z.enum(['CL', 'VE', 'CO', 'PE', 'AR', 'EC', 'US', 'PA', 'ES']);
export const OperationModeSchema = z.enum(['SEND_ORIGIN', 'RECEIVE_USD', 'RECEIVE_DEST']);
export const CalcRegimeSchema = z.enum(['VE_DUAL', 'STANDARD_FIAT', 'USD_INVERTED']);
export const CalcModeSchema = z.enum(['MULTIPLY', 'DIVIDE']);

export const PublicQuoteRequestSchema = z.object({
  originCode: CountryCodeSchema,
  destCode: CountryCodeSchema,
  mode: OperationModeSchema,
  amount: z.number().positive().max(1_000_000_000),
});

export const UsdtPriceRowSchema = z.object({
  code: CountryCodeSchema,
  minSendAmount: z.number().nonnegative(),
  usdtSpread: z.number(),
  usdtBuyPrice: z.number().nonnegative(),
  usdtSellPrice: z.number().nonnegative(),
});

export const MatrixRouteInputSchema = z.object({
  id: z.string().min(3),
  individualProfitPct: z.number().min(0).max(0.99),
  decimals: z.number().int().min(0).max(8),
  manualRate: z.number().positive().nullable(),
  calcMode: CalcModeSchema.optional(),
});

export const RouteCalcModeUpdateSchema = z.object({
  calcMode: CalcModeSchema,
});

export const PartialSyncDecisionSchema = z.object({
  code: CountryCodeSchema,
  action: z.enum(['accept', 'keep_previous']),
});

export const PartialSyncResolveSchema = z.object({
  pin: z.string().length(6),
  decisions: z.array(PartialSyncDecisionSchema).min(1),
});

export const MatrixUpdatePayloadSchema = z.object({
  generalProfitPct: z.number().min(0).max(0.99).nullable(),
  routes: z.array(MatrixRouteInputSchema).min(1),
  publishToCalculator: z.boolean().default(false),
  pin: z.string().length(6).optional(),
});

export const PinBodySchema = z.object({
  pin: z.string().length(6),
});

export const UnstableActivateSchema = z.object({
  pin: z.string().length(6),
  intervalMinutes: z.union([z.literal(5), z.literal(10), z.literal(15), z.literal(30)]),
});

export const AccountSaveSchema = z.object({
  id: z.string().min(4).optional(),
  title: z.string().trim().min(3).max(120),
  accountNumber: z.string().default(''),
  documentNumber: z.string().default(''),
  holderName: z.string().default(''),
  bankName: z.string().default(''),
  accountType: z.string().default(''),
});

export const DollarOverrideSchema = z.object({
  countryCode: CountryCodeSchema,
  parallelRate: z.number().positive(),
  officialRate: z.number().positive(),
  euroRate: z.number().nonnegative().optional(),
  manualOverride: z.boolean(),
});

export const RechargePlanUpdateSchema = z.object({
  plans: z.array(
    z.object({
      id: z.number().int().positive().optional(),
      carrier: z.enum(['MOVISTAR', 'DIGITEL', 'MOVILNET']),
      amountBs: z.number().positive(),
      fixedMarkupClp: z.number().nonnegative(),
      roundStepClp: z.number().positive(),
      showInFlyer: z.boolean(),
      sortOrder: z.number().int(),
    }),
  ),
});

export const P2PFilterUpdateSchema = z.object({
  filters: z.array(
    z.object({
      code: CountryCodeSchema,
      minSendAmount: z.number().positive(),
      p2pPages: z.number().int().min(1).max(30),
      p2pPayTypes: z.string(),
      p2pDecimals: z.number().int().min(0).max(6),
      p2pSigma: z.number().positive().max(5),
    }),
  ),
});

export type PublicQuoteRequest = z.infer<typeof PublicQuoteRequestSchema>;
export type UsdtPriceRow = z.infer<typeof UsdtPriceRowSchema>;
export type MatrixUpdatePayload = z.infer<typeof MatrixUpdatePayloadSchema>;
export type AccountSaveInput = z.infer<typeof AccountSaveSchema>;

export * from './creative-schemas.ts';
