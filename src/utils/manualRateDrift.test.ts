import { describe, expect, it } from 'vitest';
import { getDriftedManualRates } from './manualRateDrift';
import type { ExchangeRateResponse } from '@/types/currency';

function makeRate(overrides: Partial<ExchangeRateResponse> = {}): ExchangeRateResponse {
  return {
    uuid: 'rate-1',
    currency_pair_uuid: 'pair-1',
    pair_symbol: 'USDT-VES',
    pair_type: 'base',
    from_currency: 'USDT',
    to_currency: 'VES',
    rate: 100,
    base_rate: 100,
    source: 'binance_p2p',
    is_active: true,
    percentage: 0,
    inverse_percentage: false,
    created_at: '2026-01-01T00:00:00Z',
    updated_at: null,
    is_manual: false,
    manual_rate: null,
    automatic_rate: 100,
    ...overrides,
  };
}

describe('getDriftedManualRates', () => {
  it('ignora tasas que no están en modo manual', () => {
    const rates = [
      makeRate({ is_manual: false, manual_rate: 100, automatic_rate: 120 }),
    ];
    expect(getDriftedManualRates(rates)).toEqual([]);
  });

  it('ignora tasas manuales sin tasa automática válida o por debajo del umbral de 1%', () => {
    const rates = [
      makeRate({ currency_pair_uuid: 'p1', is_manual: true, manual_rate: 100, automatic_rate: null }),
      makeRate({ currency_pair_uuid: 'p2', is_manual: true, manual_rate: 100, automatic_rate: 0 }),
      makeRate({ currency_pair_uuid: 'p3', is_manual: true, manual_rate: 100, automatic_rate: 100.99 }),
    ];
    expect(getDriftedManualRates(rates)).toEqual([]);
  });

  it('detecta divergencias positivas y negativas, clasifica severidad y ordena de mayor a menor', () => {
    const rates = [
      makeRate({
        currency_pair_uuid: 'pair-brl',
        from_currency: 'BRL',
        to_currency: 'USDT',
        is_manual: true,
        manual_rate: 5.55,
        automatic_rate: 5.45, // -1.80% -> warning
      }),
      makeRate({
        currency_pair_uuid: 'pair-ves',
        from_currency: 'USDT',
        to_currency: 'VES',
        is_manual: true,
        manual_rate: 100,
        automatic_rate: 104, // +4.00% -> critical
      }),
    ];

    const result = getDriftedManualRates(rates);
    expect(result).toHaveLength(2);
    expect(result[0].currencyPairUuid).toBe('pair-ves');
    expect(result[0].diffPercentage).toBeCloseTo(4, 2);
    expect(result[0].severity).toBe('critical');

    expect(result[1].currencyPairUuid).toBe('pair-brl');
    expect(result[1].diffPercentage).toBeCloseTo(-1.8018, 2);
    expect(result[1].severity).toBe('warning');
  });

  it('incluye tasas exactamente en el umbral de 1%', () => {
    const rates = [
      makeRate({
        currency_pair_uuid: 'pair-edge',
        is_manual: true,
        manual_rate: 100,
        automatic_rate: 101,
      }),
    ];
    const result = getDriftedManualRates(rates);
    expect(result).toHaveLength(1);
    expect(result[0].severity).toBe('warning');
  });
});
