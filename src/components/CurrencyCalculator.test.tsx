// @vitest-environment jsdom
import React from 'react';
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import CurrencyCalculator from './CurrencyCalculator';
import { ratesService } from '@/services/ratesService';
import type { ExchangeRateResponse } from '@/types/currency';

const bcv = vi.hoisted(() => ({
  historical: { USD: 240 as number | null, EUR: null as number | null },
  calls: [] as Array<{ at: string; currency: 'USD' | 'EUR' }>,
}));

vi.mock('@/services/ratesService', () => ({ ratesService: { getHistoricalRate: vi.fn() } }));
vi.mock('@/services/adminService', () => ({ adminService: { updatePairPercentage: vi.fn() } }));
vi.mock('@/services/bcvService', () => {
  const service = {
    getBCVRate: async () => ({ rate: 30, lastUpdated: '' }),
    getEuroRate: async () => null,
    getHistoricalBCVRate: async (at: string, currency: 'USD' | 'EUR' = 'USD') => {
      bcv.calls.push({ at, currency });
      const rate = bcv.historical[currency];
      return rate == null ? null : { rate, lastUpdated: at };
    },
  };
  return { default: { getInstance: () => service } };
});
const rates = [{
  currency_pair_uuid: 'pair-a', from_currency: 'ZELLE', to_currency: 'VES',
  rate: 50, base_rate: 50, percentage: 0, inverse_percentage: false,
  created_at: '2026-01-01T00:00:00Z',
}, {
  currency_pair_uuid: 'pair-b', from_currency: 'VES', to_currency: 'ZELLE',
  rate: 0.02, percentage: 0, inverse_percentage: false,
}] as ExchangeRateResponse[];
const historic = { ...rates[0], rate: 40, created_at: '2025-06-10T10:00:00Z' };
const request = vi.mocked(ratesService.getHistoricalRate);
afterEach(() => {
  cleanup();
  vi.resetAllMocks();
  bcv.historical = { USD: 240, EUR: null };
  bcv.calls = [];
});
const yesterdayIsoAt = (hhmm: string) => {
  const d = new Date();
  d.setDate(d.getDate() - 1);
  const yyyy = d.getFullYear();
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const dd = String(d.getDate()).padStart(2, '0');
  return new Date(`${yyyy}-${mm}-${dd}T${hhmm}`).toISOString();
};
const changeDate = () => {
  fireEvent.click(screen.getByRole('button', { name: 'Consultar tasa histórica' }));
  fireEvent.click(screen.getByRole('button', { name: 'Ayer' }));
  fireEvent.change(screen.getByLabelText('Hora local'), { target: { value: '14:30' } });
  return yesterdayIsoAt('14:30');
};
const amount = (container: HTMLElement, side: string) => container.querySelector<HTMLInputElement>(`#amount-${side}`)!;
const bcvAmount = (container: HTMLElement) => container.querySelector<HTMLInputElement>('#amount-bcv');

describe('pantalla de la calculadora histórica', () => {
  it('mantiene el formulario recogido hasta que el administrador elige consultar el histórico', async () => {
    await act(async () => { render(<CurrencyCalculator rates={rates} user={{ role: 'ROOT' }} />); });
    expect(screen.queryByLabelText('Hora local')).toBeNull();
    expect(screen.getByRole('button', { name: 'Consultar tasa histórica' }).getAttribute('aria-expanded')).toBe('false');
    fireEvent.click(screen.getByRole('button', { name: 'Consultar tasa histórica' }));
    expect(screen.getByLabelText('Hora local')).toBeTruthy();
  });
  it.each([null, { role: 'USER' }])('oculta la consulta para visitantes y usuarios: %s', async user => {
    await act(async () => { render(<CurrencyCalculator rates={rates} user={user} />); });
    expect(screen.queryByRole('button', { name: 'Consultar tasa histórica' })).toBeNull();
  });

  it.each(['ROOT', 'MODERATOR'])('permite consultar al rol %s y conserva el monto al volver a actual', async role => {
    request.mockResolvedValue({ success: true, data: historic });
    const { container } = render(<CurrencyCalculator rates={rates} user={{ role }} />);
    fireEvent.change(amount(container, 'from'), { target: { value: '100' } });
    changeDate();
    fireEvent.click(screen.getByRole('button', { name: 'Cargar tasa histórica' }));
    await waitFor(() => expect(amount(container, 'to')?.value).toBe('4000'));
    expect(amount(container, 'from').value).toBe('100');
    expect(screen.queryByText('Porcentaje de ganancia')).toBeNull();
    // El BCV acompaña a la tasa histórica: 4000 VES / 240 = 16,67 $BCV.
    await waitFor(() => expect(bcvAmount(container)?.value).toBe('16.67'));
    expect(screen.getAllByText('1 $BCV = 240.00 VES').length).toBeGreaterThan(0);
    expect(screen.getByText(/Tasa registrada el/)).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Volver a tasa actual' }));
    await waitFor(() => expect(amount(container, 'to')?.value).toBe('5000'));
    // De vuelta a la tasa actual, el equivalente usa el BCV vigente (5000 / 30).
    await waitFor(() => expect(bcvAmount(container)?.value).toBe('166.67'));
    expect(screen.getByText('Porcentaje de ganancia')).toBeTruthy();
  });

  it('consulta el BCV de la misma fecha que la tasa del par', async () => {
    request.mockResolvedValue({ success: true, data: historic });
    render(<CurrencyCalculator rates={rates} user={{ role: 'ROOT' }} />);
    const iso = changeDate();
    fireEvent.click(screen.getByRole('button', { name: 'Cargar tasa histórica' }));

    await waitFor(() => expect(bcv.calls.length).toBeGreaterThan(0));
    expect(bcv.calls).toEqual(expect.arrayContaining([
      { at: iso, currency: 'USD' },
      { at: iso, currency: 'EUR' },
    ]));
  });

  it('sin BCV registrado a esa fecha oculta el equivalente sin romper la cotización', async () => {
    bcv.historical.USD = null;
    request.mockResolvedValue({ success: true, data: historic });
    const { container } = render(<CurrencyCalculator rates={rates} user={{ role: 'ROOT' }} />);
    fireEvent.change(amount(container, 'from'), { target: { value: '100' } });
    changeDate();
    fireEvent.click(screen.getByRole('button', { name: 'Cargar tasa histórica' }));

    await waitFor(() => expect(amount(container, 'to')?.value).toBe('4000'));
    expect(screen.queryByLabelText('Equivalente en $BCV')).toBeNull();
    expect(screen.getByText(/Tasa registrada el/)).toBeTruthy();
  });

  it('conserva el monto a recibir cuando fue el último editado', async () => {
    request.mockResolvedValue({ success: true, data: historic });
    const { container } = render(<CurrencyCalculator rates={rates} user={{ role: 'ROOT' }} />);
    fireEvent.change(amount(container, 'to'), { target: { value: '4000' } });
    changeDate();
    fireEvent.click(screen.getByRole('button', { name: 'Cargar tasa histórica' }));
    await waitFor(() => expect(amount(container, 'from')?.value).toBe('100'));
    expect(amount(container, 'to').value).toBe('4000');
  });

  it('sin historial no muestra ni permite compartir la cotización actual', async () => {
    request.mockResolvedValue({ success: false, error: 'No hay historial para esta fecha' });
    const { container } = render(<CurrencyCalculator rates={rates} user={{ role: 'ROOT' }} />);
    changeDate();
    fireEvent.click(screen.getByRole('button', { name: 'Cargar tasa histórica' }));
    await screen.findByText('No hay historial para esta fecha');
    expect(amount(container, 'to')).toBeNull();
    expect(screen.queryByRole('button', { name: 'Compartir' })).toBeNull();
    expect(screen.queryByText('Porcentaje de ganancia')).toBeNull();
  });

  it('al intercambiar monedas consulta el historial del nuevo par para el mismo instante', async () => {
    request.mockResolvedValueOnce({ success: true, data: historic });
    request.mockResolvedValueOnce({ success: true, data: { ...rates[1], rate: 0.025, created_at: historic.created_at } });
    const { container } = render(<CurrencyCalculator rates={rates} user={{ role: 'ROOT' }} />);
    const iso = changeDate();
    fireEvent.click(screen.getByRole('button', { name: 'Cargar tasa histórica' }));
    await waitFor(() => expect(amount(container, 'to')?.value).toBe('40'));
    fireEvent.click(screen.getByRole('button', { name: 'Intercambiar monedas' }));
    await waitFor(() => expect(request).toHaveBeenLastCalledWith('pair-b', iso));
    await waitFor(() => expect(amount(container, 'to')?.value).toBe('0.03'));
  });
});
