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
});
