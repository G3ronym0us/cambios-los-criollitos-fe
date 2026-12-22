import { httpClient } from '@/utils/httpInterceptor';

export type MovementDirection = 'IN' | 'OUT';
export type MovementChannel =
  | 'PAGO_MOVIL'
  | 'TRANSFER'
  | 'CARD_POS'
  | 'BINANCE_P2P'
  | 'BINANCE_DEPOSIT'
  | 'BINANCE_WITHDRAW'
  | 'BINANCE_PAY'
  | 'FEE'
  | 'OTHER';

export type MovementClassification =
  | 'EXPENSE_PERSONAL'
  | 'INCOME_EXCHANGE'
  | 'INCOME_OTHER'
  | 'BUSINESS_FLOW'
  | 'TRANSFER_INTERNAL'
  | 'UNCLASSIFIED';

export interface FinanceAccount {
  uuid: string;
  provider: string;
  account_type: 'BANK' | 'CRYPTO';
  label: string;
  currency: string;
  account_number_last4?: string | null;
  current_balance?: number | null;
  current_balance_usdt?: number | null;
  last_synced_at?: string | null;
  is_active: boolean;
}

export interface FinanceMovement {
  uuid: string;
  account_uuid: string;
  account_label: string;
  provider: string;
  external_id: string;
  occurred_at: string;
  direction: MovementDirection;
  amount: number;
  currency: string;
  amount_usdt: number;
  usdt_rate_used?: number | null;
  channel: MovementChannel;
  classification: MovementClassification;
  category?: string | null;
  description?: string | null;
  counterparty?: string | null;
  reference?: string | null;
  matched_operation_uuid?: string | null;
  is_manual: boolean;
  classification_locked: boolean;
}

export interface WeeklyDailyBucket {
  date: string;
  label: string;
  income_usdt: number;
  expenses_usdt: number;
  net_usdt: number;
}

export interface WeeklyFinanceSummary {
  week_start: string;
  week_end: string;
  currency: string;
  exchange_profits_usdt: number;
  other_income_usdt: number;
  total_income_usdt: number;
  total_expenses_usdt: number;
  net_usdt: number;
  burn_ratio: number;
  health_status: 'HEALTHY' | 'WARNING' | 'OVERSPENDING';
  business_flow_in_usdt: number;
  business_flow_out_usdt: number;
  unclassified_count: number;
  daily: WeeklyDailyBucket[];
  expenses_by_category: Array<{ category: string; amount_usdt: number }>;
  accounts: FinanceAccount[];
}

export interface FinanceRule {
  uuid: string;
  name: string;
  provider?: string | null;
  channel?: string | null;
  direction?: string | null;
  keyword?: string | null;
  classification: MovementClassification;
  category?: string | null;
  priority: number;
  is_active: boolean;
}

export interface FinanceSyncResult {
  account_uuid: string;
  fetched_count: number;
  inserted_count: number;
}

export const financeService = {
  async getWeeklySummary(weekStart?: string) {
    const qs = weekStart ? `?week_start=${encodeURIComponent(weekStart)}` : '';
    return httpClient.get<WeeklyFinanceSummary>(`/admin/finance/summary${qs}`);
  },

  async listMovements(params: {
    account_uuid?: string;
    classification?: string;
    channel?: string;
    date_from?: string;
    date_to?: string;
    search?: string;
    page?: number;
    limit?: number;
  }) {
    const q = new URLSearchParams();
    Object.entries(params).forEach(([k, v]) => {
      if (v !== undefined && v !== null && v !== '') q.set(k, String(v));
    });
    const qs = q.toString();
    return httpClient.get<{ items: FinanceMovement[]; total: number }>(
      `/admin/finance/movements${qs ? `?${qs}` : ''}`
    );
  },

  async createAccount(payload: {
    provider: string;
    account_type: 'BANK' | 'CRYPTO';
    label: string;
    currency: string;
    account_number_last4?: string;
  }) {
    return httpClient.post<FinanceAccount>('/admin/finance/accounts', payload);
  },

  async createMovement(payload: {
    account_uuid: string;
    direction: MovementDirection;
    amount: number;
    channel: MovementChannel;
    classification: MovementClassification;
    category?: string;
    description?: string;
  }) {
    return httpClient.post<FinanceMovement>('/admin/finance/movements', payload);
  },

  async updateMovement(
    uuid: string,
    payload: {
      classification?: MovementClassification;
      category?: string;
      description?: string;
    }
  ) {
    return httpClient.patch<FinanceMovement>(`/admin/finance/movements/${uuid}`, payload);
  },

  async importCsv(accountUuid: string, csvContent: string) {
    return httpClient.post<FinanceSyncResult>('/admin/finance/movements/import', {
      account_uuid: accountUuid,
      csv_content: csvContent,
    });
  },

  async syncBinance(days = 14) {
    return httpClient.post<FinanceSyncResult>(`/admin/finance/sync/binance?days=${days}`, {});
  },

  async reconcile(days = 30) {
    return httpClient.post<{
      matched_count: number;
      matched_usdt_total: number;
      pairs: Array<{
        binance_uuid: string;
        bank_uuid: string;
        bank_provider: string;
        amount_usdt: number;
        amount_ves: number;
        occurred_at: string;
      }>;
    }>(`/admin/finance/reconcile?days=${days}`, {});
  },

  async listRules() {
    return httpClient.get<FinanceRule[]>('/admin/finance/rules');
  },

  async createRule(payload: {
    name: string;
    provider?: string | null;
    channel?: string | null;
    direction?: string | null;
    keyword?: string | null;
    classification: MovementClassification;
    category?: string | null;
  }) {
    return httpClient.post<FinanceRule>('/admin/finance/rules', payload);
  },

  async deleteRule(uuid: string) {
    return httpClient.delete<void>(`/admin/finance/rules/${uuid}`);
  },
};
