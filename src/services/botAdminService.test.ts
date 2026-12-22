import { describe, expect, it, vi, beforeEach } from 'vitest';
import { botAdminService } from './botAdminService';
import { httpClient } from '@/utils/httpInterceptor';

vi.mock('@/utils/httpInterceptor', () => ({
  httpClient: {
    get: vi.fn(),
    patch: vi.fn(),
    post: vi.fn(),
    delete: vi.fn(),
  },
}));

describe('botAdminService', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('calls GET /admin/bot/config', async () => {
    vi.mocked(httpClient.get).mockResolvedValue({ success: true, data: {} as never });
    await botAdminService.getConfig();
    expect(httpClient.get).toHaveBeenCalledWith('/admin/bot/config');
  });

  it('calls PATCH /admin/bot/config with update payload', async () => {
    vi.mocked(httpClient.patch).mockResolvedValue({ success: true, data: {} as never });
    await botAdminService.updateConfig({
      monitor_mode: 'allowlist',
      allowed_phones: [{ phone: '573001234567', label: 'Dionis' }],
      monitor_groups: false,
    });
    expect(httpClient.patch).toHaveBeenCalledWith('/admin/bot/config', {
      monitor_mode: 'allowlist',
      allowed_phones: [{ phone: '573001234567', label: 'Dionis' }],
      monitor_groups: false,
    });
  });

  it('calls POST /admin/bot/actions for reset_session', async () => {
    vi.mocked(httpClient.post).mockResolvedValue({
      success: true,
      data: { pending_command: 'reset_session' },
    });
    await botAdminService.triggerAction('reset_session');
    expect(httpClient.post).toHaveBeenCalledWith('/admin/bot/actions', {
      action: 'reset_session',
    });
  });

  it('adds and deletes partner extra phones', async () => {
    vi.mocked(httpClient.post).mockResolvedValue({ success: true, data: {} as never });
    vi.mocked(httpClient.delete).mockResolvedValue({ success: true });

    await botAdminService.addPartnerPhone('u-1', '+57 300 999 8888', 'Nuevo');
    expect(httpClient.post).toHaveBeenCalledWith('/admin/bot/partners/u-1/phones', {
      phone: '+57 300 999 8888',
      label: 'Nuevo',
    });

    await botAdminService.deletePartnerPhone('u-1', 'p-1');
    expect(httpClient.delete).toHaveBeenCalledWith('/admin/bot/partners/u-1/phones/p-1');
  });
});
