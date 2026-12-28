import { beforeEach, describe, expect, it, vi } from 'vitest';
import { financeService } from './financeService';
import { httpClient } from '@/utils/httpInterceptor';

vi.mock('@/utils/httpInterceptor', () => ({
  httpClient: {
    get: vi.fn(),
    post: vi.fn(),
    patch: vi.fn(),
    delete: vi.fn(),
  },
}));

describe('financeService', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('requests weekly summary with optional week_start', async () => {
    vi.mocked(httpClient.get).mockResolvedValue({ success: true, data: {} as never });
    await financeService.getWeeklySummary('2026-12-21');
    expect(httpClient.get).toHaveBeenCalledWith('/admin/finance/summary?week_start=2026-12-21');
  });

  it('triggers binance sync and csv import', async () => {
    vi.mocked(httpClient.post).mockResolvedValue({ success: true, data: {} as never });
    await financeService.syncBinance(7);
    expect(httpClient.post).toHaveBeenCalledWith('/admin/finance/sync/binance?days=7', {});

    await financeService.importCsv('acc-1', 'Fecha;Monto\n22/12/2026;-100');
    expect(httpClient.post).toHaveBeenCalledWith('/admin/finance/movements/import', {
      account_uuid: 'acc-1',
      csv_content: 'Fecha;Monto\n22/12/2026;-100',
    });
  });

  it('reclassifies a movement via PATCH', async () => {
    vi.mocked(httpClient.patch).mockResolvedValue({ success: true, data: {} as never });
    await financeService.updateMovement('mov-1', {
      classification: 'EXPENSE_PERSONAL',
      category: 'Comida',
    });
    expect(httpClient.patch).toHaveBeenCalledWith('/admin/finance/movements/mov-1', {
      classification: 'EXPENSE_PERSONAL',
      category: 'Comida',
    });
  });

  it('passes pagination and filter query params to listMovements', async () => {
    vi.mocked(httpClient.get).mockResolvedValue({ success: true, data: { items: [], total: 0 } });
    await financeService.listMovements({
      classification: 'EXPENSE_PERSONAL',
      page: 2,
      limit: 20,
    });
    expect(httpClient.get).toHaveBeenCalledWith(
      '/admin/finance/movements?classification=EXPENSE_PERSONAL&page=2&limit=20'
    );
  });

  it('calls balance sheet, obligations, snapshots, and quick-entry endpoints', async () => {
    vi.mocked(httpClient.get).mockResolvedValue({ success: true, data: {} as never });
    vi.mocked(httpClient.post).mockResolvedValue({ success: true, data: {} as never });
    vi.mocked(httpClient.patch).mockResolvedValue({ success: true, data: {} as never });

    await financeService.getBalanceSheet();
    expect(httpClient.get).toHaveBeenCalledWith('/admin/finance/balance-sheet');

    await financeService.updateAccount('acc-cash', { current_balance: 380 });
    expect(httpClient.patch).toHaveBeenCalledWith('/admin/finance/accounts/acc-cash', {
      current_balance: 380,
    });

    await financeService.createObligation({
      side: 'LIABILITY',
      person_name: 'Fabiola',
      currency: 'USD_BCV',
      amount: 509,
    });
    expect(httpClient.post).toHaveBeenCalledWith('/admin/finance/obligations', {
      side: 'LIABILITY',
      person_name: 'Fabiola',
      currency: 'USD_BCV',
      amount: 509,
    });

    await financeService.adjustObligation('ob-1', { delta: -50, note: 'Abono' });
    expect(httpClient.post).toHaveBeenCalledWith('/admin/finance/obligations/ob-1/adjust', {
      delta: -50,
      note: 'Abono',
    });

    await financeService.createSnapshot('Corte 26-dic');
    expect(httpClient.post).toHaveBeenCalledWith('/admin/finance/snapshots', {
      label: 'Corte 26-dic',
    });

    await financeService.createQuickEntry({
      kind: 'EXCHANGE_COL',
      currency: 'COP',
      amount: 100000,
      my_profit_pct: 4,
      partner_profit_pct: 4,
    });
    expect(httpClient.post).toHaveBeenCalledWith('/admin/finance/quick-entry', {
      kind: 'EXCHANGE_COL',
      currency: 'COP',
      amount: 100000,
      my_profit_pct: 4,
      partner_profit_pct: 4,
    });
  });
});
