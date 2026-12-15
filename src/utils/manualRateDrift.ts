import type { ExchangeRateResponse } from '@/types/currency';

/**
 * Umbral mínimo de diferencia porcentual entre la tasa manual y la automática
 * para considerarla desfasada. Coincide con `RATE_DIVERGENCE_THRESHOLD` (1.0%) en backend.
 */
export const MANUAL_RATE_DRIFT_THRESHOLD_PCT = 1.0;

export type DriftSeverity = 'warning' | 'critical';

export interface DriftedManualRate {
  rate: ExchangeRateResponse;
  currencyPairUuid: string;
  fromCurrency: string;
  toCurrency: string;
  manualRate: number;
  automaticRate: number;
  /** Diferencia con signo: positivo si la automática subió por encima de la manual. */
  diffPercentage: number;
  absDiffPercentage: number;
  severity: DriftSeverity;
}

/**
 * Devuelve las tasas activas en modo manual cuya tasa automática se alejó al menos
 * `thresholdPct` %, ordenadas de mayor a menor desviación absoluta.
 */
export function getDriftedManualRates(
  rates: ExchangeRateResponse[],
  thresholdPct: number = MANUAL_RATE_DRIFT_THRESHOLD_PCT,
): DriftedManualRate[] {
  const byPair = new Map<string, DriftedManualRate>();

  for (const rate of rates) {
    if (!rate.is_manual) continue;
    if (!rate.currency_pair_uuid) continue;

    const manualRate = rate.manual_rate ?? rate.rate;
    const automaticRate = rate.automatic_rate;
    if (
      manualRate == null ||
      automaticRate == null ||
      !Number.isFinite(manualRate) ||
      !Number.isFinite(automaticRate) ||
      manualRate <= 0 ||
      automaticRate <= 0
    ) {
      continue;
    }

    const diffPercentage = ((automaticRate - manualRate) / manualRate) * 100;
    const absDiffPercentage = Math.abs(diffPercentage);

    if (absDiffPercentage < thresholdPct) continue;

    const entry: DriftedManualRate = {
      rate,
      currencyPairUuid: rate.currency_pair_uuid,
      fromCurrency: rate.from_currency,
      toCurrency: rate.to_currency,
      manualRate,
      automaticRate,
      diffPercentage,
      absDiffPercentage,
      severity: absDiffPercentage >= 3 ? 'critical' : 'warning',
    };

    const existing = byPair.get(rate.currency_pair_uuid);
    if (!existing || entry.absDiffPercentage > existing.absDiffPercentage) {
      byPair.set(rate.currency_pair_uuid, entry);
    }
  }

  return Array.from(byPair.values()).sort(
    (a, b) => b.absDiffPercentage - a.absDiffPercentage,
  );
}
