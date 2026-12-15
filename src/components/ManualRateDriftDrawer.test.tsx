// @vitest-environment jsdom
import React from 'react';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import ManualRateDriftDrawer from './ManualRateDriftDrawer';
import { adminService } from '@/services/adminService';
import type { DriftedManualRate } from '@/utils/manualRateDrift';
import type { ExchangeRateResponse } from '@/types/currency';

vi.mock('@/services/adminService', () => ({
  adminService: {
    setManualRate: vi.fn(),
    disableManualRate: vi.fn(),
  },
}));

vi.mock('sonner', () => ({
  toast: {
    success: vi.fn(),
    error: vi.fn(),
    warning: vi.fn(),
  },
}));

function makeDrifted(
  uuid: string,
  from: string,
  to: string,
  manualRate: number,
  automaticRate: number,
): DriftedManualRate {
  const diffPercentage = ((automaticRate - manualRate) / manualRate) * 100;
  const absDiffPercentage = Math.abs(diffPercentage);
  return {
    rate: {
      uuid: `rate-${uuid}`,
      currency_pair_uuid: uuid,
      pair_symbol: `${from}-${to}`,
      pair_type: 'base',
      from_currency: from,
      to_currency: to,
      rate: manualRate,
      source: 'binance_p2p',
      is_active: true,
      percentage: 0,
      inverse_percentage: false,
      created_at: '2026-01-01T00:00:00Z',
      updated_at: null,
      is_manual: true,
      manual_rate: manualRate,
      automatic_rate: automaticRate,
    } as ExchangeRateResponse,
    currencyPairUuid: uuid,
    fromCurrency: from,
    toCurrency: to,
    manualRate,
    automaticRate,
    diffPercentage,
    absDiffPercentage,
    severity: absDiffPercentage >= 3 ? 'critical' : 'warning',
  };
}

const sampleItems: DriftedManualRate[] = [
  makeDrifted('pair-ves', 'USDT', 'VES', 924, 955.4),
  makeDrifted('pair-brl', 'BRL', 'USDT', 5.55, 5.45),
];

afterEach(() => {
  cleanup();
  vi.resetAllMocks();
});

describe('ManualRateDriftDrawer', () => {
  it('iguala una tasa manual a la automática con un toque', async () => {
    const onRatesChanged = vi.fn().mockResolvedValue(undefined);
    const onOpenChange = vi.fn();
    vi.mocked(adminService.setManualRate).mockResolvedValue({ success: true });

    render(
      <ManualRateDriftDrawer
        open
        onOpenChange={onOpenChange}
        driftedRates={[sampleItems[0]]}
        onRatesChanged={onRatesChanged}
      />,
    );

    fireEvent.click(screen.getByRole('button', { name: /Igualar a/i }));

    await waitFor(() => {
      expect(adminService.setManualRate).toHaveBeenCalledWith('pair-ves', 955.4);
    });
    expect(onRatesChanged).toHaveBeenCalledTimes(1);
    expect(onOpenChange).toHaveBeenCalledWith(false);
  });

  it('permite escribir un precio manual personalizado y valida valores mayores a 0', async () => {
    const onRatesChanged = vi.fn().mockResolvedValue(undefined);
    vi.mocked(adminService.setManualRate).mockResolvedValue({ success: true });

    render(
      <ManualRateDriftDrawer
        open
        onOpenChange={vi.fn()}
        driftedRates={[sampleItems[0]]}
        onRatesChanged={onRatesChanged}
      />,
    );

    fireEvent.click(screen.getByRole('button', { name: 'Escribir' }));
    const input = screen.getByLabelText('Nuevo precio manual para USDT/VES');

    // Valor inválido no llama al API
    fireEvent.change(input, { target: { value: '0' } });
    fireEvent.click(screen.getByRole('button', { name: 'Guardar' }));
    expect(screen.getByRole('alert').textContent).toContain('mayor a 0');
    expect(adminService.setManualRate).not.toHaveBeenCalled();

    // Valor válido actualiza el precio
    fireEvent.change(input, { target: { value: '950.5' } });
    fireEvent.click(screen.getByRole('button', { name: 'Guardar' }));

    await waitFor(() => {
      expect(adminService.setManualRate).toHaveBeenCalledWith('pair-ves', 950.5);
    });
    expect(onRatesChanged).toHaveBeenCalledTimes(1);
  });

  it('permite volver a modo automático desde el botón Auto', async () => {
    const onRatesChanged = vi.fn().mockResolvedValue(undefined);
    vi.mocked(adminService.disableManualRate).mockResolvedValue({ success: true });

    render(
      <ManualRateDriftDrawer
        open
        onOpenChange={vi.fn()}
        driftedRates={[sampleItems[0]]}
        onRatesChanged={onRatesChanged}
      />,
    );

    fireEvent.click(screen.getByRole('button', { name: 'Volver USDT/VES a automático' }));

    await waitFor(() => {
      expect(adminService.disableManualRate).toHaveBeenCalledWith('pair-ves');
    });
    expect(onRatesChanged).toHaveBeenCalledTimes(1);
  });

  it('iguala todos los pares desfasados cuando hay más de uno', async () => {
    const onRatesChanged = vi.fn().mockResolvedValue(undefined);
    const onOpenChange = vi.fn();
    vi.mocked(adminService.setManualRate).mockResolvedValue({ success: true });

    render(
      <ManualRateDriftDrawer
        open
        onOpenChange={onOpenChange}
        driftedRates={sampleItems}
        onRatesChanged={onRatesChanged}
      />,
    );

    fireEvent.click(screen.getByRole('button', { name: 'Igualar todos a Binance' }));

    await waitFor(() => {
      expect(adminService.setManualRate).toHaveBeenCalledTimes(2);
    });
    expect(adminService.setManualRate).toHaveBeenNthCalledWith(1, 'pair-ves', 955.4);
    expect(adminService.setManualRate).toHaveBeenNthCalledWith(2, 'pair-brl', 5.45);
    expect(onRatesChanged).toHaveBeenCalledTimes(1);
    expect(onOpenChange).toHaveBeenCalledWith(false);
  });
});
