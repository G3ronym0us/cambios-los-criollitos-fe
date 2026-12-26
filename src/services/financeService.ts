import { httpClient } from '@/utils/httpInterceptor';

export type AccountType = 'BANK' | 'CRYPTO' | 'CASH' | 'WALLET';
export type ObligationSide = 'RECEIVABLE' | 'LIABILITY';
export type ObligationCurrency = 'USDT' | 'USD' | 'USD_BCV' | 'VES' | 'COP';
export type QuickEntryKind = 'EXCHANGE_COL' | 'EXCHANGE_OTHER' | 'EXPENSE_PERSONAL' | 'CUSTODY';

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
  account_type: AccountType;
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

export interface FinanceObligationAdjustment {
  uuid: string;
  delta: number;
  previous_amount: number;
  new_amount: number;
  note?: string | null;
  created_at: string;
}

export interface FinanceObligation {
  uuid: string;
  side: ObligationSide;
  person_name: string;
  currency: ObligationCurrency;
  amount: number;
  amount_usdt: number;
  rate_used?: number | null;
  ves_equivalent?: number | null;
  pocket: string;
  notes?: string | null;
  is_active: boolean;
  updated_at?: string | null;
  recent_adjustments: FinanceObligationAdjustment[];
}

export interface BalanceSheetAccountItem {
  uuid: string;
  provider: string;
  account_type: AccountType;
  label: string;
  currency: string;
  pocket: string;
  origin: 'AUTO' | 'MANUAL';
  current_balance: number;
  current_balance_usdt: number;
  last_synced_at?: string | null;
  is_active: boolean;
}

export interface BalanceSheetPocketItem {
  pocket: string;
  label: string;
  available_usdt: number;
  liability_usdt: number;
  net_usdt: number;
  coverage_pct: number;
  status: 'OK' | 'DEFICIT';
}

export interface BalanceSheetAlertItem {
  tone: 'error' | 'warning' | 'info';
  title: string;
  message: string;
}

export interface BalanceSheetRates {
  ves_per_usdt?: number | null;
  cop_per_usdt?: number | null;
  bcv_ves_per_usd?: number | null;
}

export interface FinanceBalanceSheet {
  liquid_usdt: number;
  receivables_usdt: number;
  liabilities_usdt: number;
  gross_assets_usdt: number;
  net_worth_usdt: number;
  rates: BalanceSheetRates;
  pockets: BalanceSheetPocketItem[];
  alerts: BalanceSheetAlertItem[];
  accounts: BalanceSheetAccountItem[];
  obligations: FinanceObligation[];
}

export interface FinanceSnapshot {
  uuid: string;
  label: string;
  snapshot_at: string;
  liquid_usdt: number;
  receivables_usdt: number;
  liabilities_usdt: number;
  net_worth_usdt: number;
  ves_rate?: number | null;
  cop_rate?: number | null;
  bcv_rate?: number | null;
}

export interface FinanceQuickEntryResponse {
  kind: QuickEntryKind;
  volume_usdt: number;
  my_profit_usdt: number;
  partner_profit_usdt: number;
  created_movement_uuids: string[];
  updated_obligation_uuid?: string | null;
}

export const financeService = {
  async getWeeklySummary(weekStart?: string) {
    const qs = weekStart ? `?week_start=${encodeURIComponent(weekStart)}` : '';
    return httpClient.get<WeeklyFinanceSummary>(`/admin/finance/summary${qs}`);
  },

  async getBalanceSheet() {
    return httpClient.get<FinanceBalanceSheet>('/admin/finance/balance-sheet');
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
    account_type: AccountType;
    label: string;
    currency: string;
    account_number_last4?: string;
    current_balance?: number;
  }) {
    return httpClient.post<FinanceAccount>('/admin/finance/accounts', payload);
  },

  async updateAccount(
    uuid: string,
    payload: {
      label?: string;
      account_number_last4?: string;
      current_balance?: number;
      is_active?: boolean;
    }
  ) {
    return httpClient.patch<FinanceAccount>(`/admin/finance/accounts/${uuid}`, payload);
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

  async createQuickEntry(payload: {
    kind: QuickEntryKind;
    currency: ObligationCurrency;
    amount: number;
    my_profit_pct?: number;
    partner_profit_pct?: number;
    description?: string;
    category?: string;
    account_uuid?: string;
    obligation_uuid?: string;
    obligation_direction?: 'ADD' | 'SUB';
  }) {
    return httpClient.post<FinanceQuickEntryResponse>('/admin/finance/quick-entry', payload);
  },

  async listObligations(activeOnly = false) {
    return httpClient.get<FinanceObligation[]>(
      `/admin/finance/obligations${activeOnly ? '?active_only=true' : ''}`
    );
  },

  async createObligation(payload: {
    side: ObligationSide;
    person_name: string;
    currency: ObligationCurrency;
    amount: number;
    pocket?: string;
    notes?: string;
  }) {
    return httpClient.post<FinanceObligation>('/admin/finance/obligations', payload);
  },

  async updateObligation(
    uuid: string,
    payload: {
      person_name?: string;
      currency?: ObligationCurrency;
      amount?: number;
      notes?: string;
      is_active?: boolean;
    }
  ) {
    return httpClient.patch<FinanceObligation>(`/admin/finance/obligations/${uuid}`, payload);
  },

  async adjustObligation(uuid: string, payload: { delta: number; note?: string }) {
    return httpClient.post<FinanceObligation>(`/admin/finance/obligations/${uuid}/adjust`, payload);
  },

  async deleteObligation(uuid: string) {
    return httpClient.delete<void>(`/admin/finance/obligations/${uuid}`);
  },

  async listSnapshots(limit = 30) {
    return httpClient.get<FinanceSnapshot[]>(`/admin/finance/snapshots?limit=${limit}`);
  },

  async createSnapshot(label?: string) {
    return httpClient.post<FinanceSnapshot>('/admin/finance/snapshots', { label });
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
