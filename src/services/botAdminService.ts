import { httpClient } from '@/utils/httpInterceptor';

export type BotMonitorMode = 'allowlist' | 'all';
export type BotCommand = 'reconnect' | 'reset_session';
export type BotConnectionStatus =
  | 'CONNECTED'
  | 'QR_READY'
  | 'CONNECTING'
  | 'DISCONNECTED'
  | 'OFFLINE';

export interface AllowedPhoneEntry {
  phone: string;
  label?: string | null;
}

export interface PartnerExtraPhone {
  uuid: string;
  phone: string;
  label?: string | null;
}

export interface PartnerSummary {
  user_uuid: string;
  username: string;
  group_name: string;
  primary_phone?: string | null;
  extra_phones: PartnerExtraPhone[];
}

export interface MonitoredClientPhone {
  uuid: string;
  phone: string;
  label?: string | null;
  is_primary: boolean;
}

export interface MonitoredClientSummary {
  uuid: string;
  display_name?: string | null;
  primary_phone: string;
  phones: MonitoredClientPhone[];
  preferred_pair_symbol?: string | null;
  partner_username?: string | null;
  partner_group_name?: string | null;
}

export interface AdminBotConfig {
  is_paused: boolean;
  monitor_mode: BotMonitorMode;
  allowed_phones: AllowedPhoneEntry[];
  monitored_clients: MonitoredClientSummary[];
  monitor_groups: boolean;
  connection_status: BotConnectionStatus;
  effective_status: BotConnectionStatus;
  qr_code?: string | null;
  qr_updated_at?: string | null;
  connected_phone?: string | null;
  last_heartbeat_at?: string | null;
  pending_command?: BotCommand | null;
  updated_at?: string | null;
  partners: PartnerSummary[];
}

export interface AdminBotConfigUpdate {
  is_paused?: boolean;
  monitor_mode?: BotMonitorMode;
  allowed_phones?: AllowedPhoneEntry[];
  monitor_groups?: boolean;
}

export const botAdminService = {
  async getConfig() {
    return httpClient.get<AdminBotConfig>('/admin/bot/config');
  },

  async updateConfig(payload: AdminBotConfigUpdate) {
    return httpClient.patch<AdminBotConfig>('/admin/bot/config', payload);
  },

  async triggerAction(action: BotCommand) {
    return httpClient.post<{ pending_command: BotCommand }>('/admin/bot/actions', { action });
  },

  async addPartnerPhone(userUuid: string, phone: string, label?: string) {
    return httpClient.post<PartnerExtraPhone>(`/admin/bot/partners/${userUuid}/phones`, {
      phone,
      label: label?.trim() || null,
    });
  },

  async deletePartnerPhone(userUuid: string, phoneUuid: string) {
    return httpClient.delete<void>(`/admin/bot/partners/${userUuid}/phones/${phoneUuid}`);
  },
};
