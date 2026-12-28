'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { toast } from 'sonner';
import {
  AlertTriangle,
  ArrowDownLeft,
  ArrowUpRight,
  Calendar,
  Camera,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Eye,
  EyeOff,
  PiggyBank,
  Plus,
  RefreshCw,
  SlidersHorizontal,
  Trash2,
  TrendingUp,
  Upload,
  Users,
  Wallet,
} from 'lucide-react';
import {
  financeService,
  type FinanceBalanceSheet,
  type FinanceMovement,
  type FinanceRule,
  type FinanceSnapshot,
  type MovementChannel,
  type MovementClassification,
  type WeeklyFinanceSummary,
} from '@/services/financeService';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { BalanceSheetTab } from './_components/BalanceSheetTab';
import { ObligationsTab } from './_components/ObligationsTab';
import { SnapshotsTab } from './_components/SnapshotsTab';
import { QuickEntrySheet } from './_components/QuickEntrySheet';

type ActiveTab = 'patrimonio' | 'terceros' | 'diario' | 'cortes';

const CLASSIFICATION_OPTIONS: Array<{ value: MovementClassification; label: string }> = [
  { value: 'EXPENSE_PERSONAL', label: 'Gasto personal' },
  { value: 'INCOME_EXCHANGE', label: 'Ganancia cambios' },
  { value: 'INCOME_OTHER', label: 'Otro ingreso' },
  { value: 'BUSINESS_FLOW', label: 'Flujo de cambios' },
  { value: 'TRANSFER_INTERNAL', label: 'Transferencia / Custodia' },
  { value: 'UNCLASSIFIED', label: 'Sin clasificar' },
];

const CHANNEL_LABELS: Record<MovementChannel, string> = {
  PAGO_MOVIL: 'Pago Móvil',
  TRANSFER: 'Transferencia',
  CARD_POS: 'Tarjeta / POS',
  BINANCE_P2P: 'Binance P2P',
  BINANCE_DEPOSIT: 'Depósito Binance',
  BINANCE_WITHDRAW: 'Retiro Binance',
  BINANCE_PAY: 'Binance Pay',
  FEE: 'Comisión',
  OTHER: 'Otro',
};

function addDays(isoDate: string, days: number): string {
  const [y, m, d] = isoDate.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + days));
  return dt.toISOString().slice(0, 10);
}

function fmtUsdt(val: number, hide = false): string {
  if (hide) return '•••••';
  return `$${val.toLocaleString('es-VE', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

function buildPageWindow(page: number, totalPages: number): number[] {
  const span = 5;
  const start = Math.max(1, Math.min(page - Math.floor(span / 2), totalPages - span + 1));
  const end = Math.min(totalPages, start + span - 1);
  return Array.from({ length: end - start + 1 }, (_, i) => start + i);
}

const PAGE_SIZE_OPTIONS = [10, 20, 50, 100] as const;

export default function FinancePage() {
  const [activeTab, setActiveTab] = useState<ActiveTab>('patrimonio');
  const [hideAmounts, setHideAmounts] = useState(false);
  const [quickOpen, setQuickOpen] = useState(false);

  const [weekStart, setWeekStart] = useState<string | undefined>(undefined);
  const [balanceSheet, setBalanceSheet] = useState<FinanceBalanceSheet | null>(null);
  const [snapshots, setSnapshots] = useState<FinanceSnapshot[]>([]);
  const [summary, setSummary] = useState<WeeklyFinanceSummary | null>(null);
  const [movements, setMovements] = useState<FinanceMovement[]>([]);
  const [totalMovements, setTotalMovements] = useState(0);
  const [rules, setRules] = useState<FinanceRule[]>([]);
  const [loading, setLoading] = useState(true);

  const [syncingBinance, setSyncingBinance] = useState(false);
  const [reconciling, setReconciling] = useState(false);
  const [savingSnapshot, setSavingSnapshot] = useState(false);

  // Weekly Movements Filters & Pagination
  const [accountFilter, setAccountFilter] = useState('');
  const [classFilter, setClassFilter] = useState('');
  const [channelFilter, setChannelFilter] = useState('');
  const [search, setSearch] = useState('');
  const [movScope, setMovScope] = useState<'week' | 'all'>('week');
  const [movPage, setMovPage] = useState(1);
  const [movPageSize, setMovPageSize] = useState<number>(20);
  const [loadingMovements, setLoadingMovements] = useState(false);
  const movReqSeqRef = useRef(0);

  // Collapsible tools inside Diario tab
  const [showCsvImport, setShowCsvImport] = useState(false);
  const [showRules, setShowRules] = useState(false);
  const [csvAccountUuid, setCsvAccountUuid] = useState('');
  const [csvText, setCsvText] = useState('');

  // New rule state
  const [rName, setRName] = useState('');
  const [rKeyword, setRKeyword] = useState('');
  const [rClass, setRClass] = useState<MovementClassification>('EXPENSE_PERSONAL');
  const [rCategory, setRCategory] = useState('');

  const loadCore = useCallback(async () => {
    const [bsRes, snapsRes, sumRes, rulesRes] = await Promise.all([
      financeService.getBalanceSheet(),
      financeService.listSnapshots(30),
      financeService.getWeeklySummary(weekStart),
      financeService.listRules(),
    ]);

    if (bsRes.success && bsRes.data) {
      setBalanceSheet(bsRes.data);
    }
    if (snapsRes.success && snapsRes.data) {
      setSnapshots(snapsRes.data);
    }
    if (sumRes.success && sumRes.data) {
      setSummary(sumRes.data);
      if (!csvAccountUuid) {
        const bank = sumRes.data.accounts.find((a) => a.account_type === 'BANK');
        if (bank) setCsvAccountUuid(bank.uuid);
      }
    }
    if (rulesRes.success && rulesRes.data) {
      setRules(rulesRes.data);
    }
    setLoading(false);
  }, [weekStart, csvAccountUuid]);

  const summaryWeekStart = summary?.week_start;
  const summaryWeekEnd = summary?.week_end;

  const loadMovements = useCallback(async () => {
    if (movScope === 'week' && (!summaryWeekStart || !summaryWeekEnd)) return;
    const reqId = ++movReqSeqRef.current;
    setLoadingMovements(true);
    const movRes = await financeService.listMovements({
      account_uuid: accountFilter || undefined,
      classification: classFilter || undefined,
      channel: channelFilter || undefined,
      date_from: movScope === 'week' ? summaryWeekStart : undefined,
      date_to: movScope === 'week' ? summaryWeekEnd : undefined,
      search: search.trim() || undefined,
      page: movPage,
      limit: movPageSize,
    });
    if (reqId !== movReqSeqRef.current) return;
    setLoadingMovements(false);
    if (movRes.success && movRes.data) {
      const nextTotal = movRes.data.total;
      const maxPage = Math.max(1, Math.ceil(nextTotal / movPageSize));
      if (movPage > maxPage) {
        setMovPage(maxPage);
        return;
      }
      setMovements(movRes.data.items);
      setTotalMovements(nextTotal);
    }
  }, [
    movScope,
    summaryWeekStart,
    summaryWeekEnd,
    accountFilter,
    classFilter,
    channelFilter,
    search,
    movPage,
    movPageSize,
  ]);

  const loadAll = useCallback(async () => {
    await Promise.all([loadCore(), loadMovements()]);
  }, [loadCore, loadMovements]);

  useEffect(() => {
    void loadCore();
  }, [loadCore]);

  useEffect(() => {
    void loadMovements();
  }, [loadMovements]);

  useEffect(() => {
    setMovPage(1);
  }, [weekStart, movScope, accountFilter, classFilter, channelFilter, search, movPageSize]);

  const handleSyncBinance = async () => {
    setSyncingBinance(true);
    const res = await financeService.syncBinance(14);
    setSyncingBinance(false);
    if (!res.success || !res.data) {
      toast.error(res.error || 'No se pudo sincronizar Binance desde el servidor (usa el sync local en tu PC)');
      return;
    }
    toast.success(`Binance sincronizado: ${res.data.inserted_count} nuevos (${res.data.fetched_count} leídos)`);
    void loadAll();
  };

  const handleReconcile = async () => {
    setReconciling(true);
    const res = await financeService.reconcile(30);
    setReconciling(false);
    if (!res.success || !res.data) {
      toast.error(res.error || 'Error al cruzar Binance con bancos');
      return;
    }
    toast.success(
      res.data.matched_count > 0
        ? `Cruzados ${res.data.matched_count} pares Binance ↔ Banco (${fmtUsdt(res.data.matched_usdt_total)} USDT)`
        : 'No hay nuevos pares pendientes por cruzar'
    );
    void loadAll();
  };

  const handleCreateSnapshot = async () => {
    setSavingSnapshot(true);
    const res = await financeService.createSnapshot();
    setSavingSnapshot(false);
    if (!res.success) {
      toast.error(res.error || 'No se pudo guardar el corte');
      return;
    }
    toast.success('Corte de patrimonio guardado');
    setActiveTab('cortes');
    void loadAll();
  };

  const handleImportCsv = async () => {
    if (!csvAccountUuid || !csvText.trim()) {
      toast.error('Selecciona el banco y pega o carga el archivo CSV');
      return;
    }
    const res = await financeService.importCsv(csvAccountUuid, csvText);
    if (!res.success || !res.data) {
      toast.error(res.error || 'Error importando estado de cuenta');
      return;
    }
    setCsvText('');
    setShowCsvImport(false);
    toast.success(`Importados ${res.data.inserted_count} nuevos movimientos`);
    void loadAll();
  };

  const handleReclassify = async (mov: FinanceMovement, classification: MovementClassification) => {
    const res = await financeService.updateMovement(mov.uuid, { classification });
    if (!res.success) {
      toast.error(res.error || 'No se pudo actualizar');
      return;
    }
    toast.success('Clasificación actualizada');
    void loadAll();
  };

  const handleCreateRule = async () => {
    if (!rName.trim() || !rKeyword.trim()) {
      toast.error('Ingresa nombre y palabra clave');
      return;
    }
    const res = await financeService.createRule({
      name: rName.trim(),
      keyword: rKeyword.trim(),
      classification: rClass,
      category: rCategory.trim() || null,
    });
    if (!res.success) {
      toast.error(res.error || 'No se pudo crear la regla');
      return;
    }
    setRName('');
    setRKeyword('');
    setRCategory('');
    toast.success('Regla creada');
    void loadAll();
  };

  const handleDeleteRule = async (uuid: string) => {
    const res = await financeService.deleteRule(uuid);
    if (!res.success) {
      toast.error(res.error || 'Error eliminando regla');
      return;
    }
    void loadAll();
  };

  if (loading || !summary || !balanceSheet) {
    return (
      <div className="mx-auto max-w-6xl p-6 space-y-4">
        <div className="h-8 w-48 rounded-lg bg-muted animate-pulse" />
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
          <div className="lg:col-span-7 h-44 rounded-2xl bg-muted animate-pulse" />
          <div className="lg:col-span-5 h-44 rounded-2xl bg-muted animate-pulse" />
        </div>
      </div>
    );
  }

  const maxDaily = Math.max(
    1,
    ...summary.daily.map((d) => Math.max(d.income_usdt, d.expenses_usdt))
  );

  const ratesLabel = [
    balanceSheet.rates.ves_per_usdt ? `${balanceSheet.rates.ves_per_usdt.toLocaleString('es-VE', { maximumFractionDigits: 1 })} Bs` : null,
    balanceSheet.rates.cop_per_usdt ? `${balanceSheet.rates.cop_per_usdt.toLocaleString('es-VE', { maximumFractionDigits: 0 })} COP` : null,
    balanceSheet.rates.bcv_ves_per_usd ? `BCV ${balanceSheet.rates.bcv_ves_per_usd.toLocaleString('es-VE', { maximumFractionDigits: 2 })}` : null,
  ]
    .filter(Boolean)
    .join(' · ');

  return (
    <div className="mx-auto max-w-6xl pb-28 sm:pb-10">
      {/* Sticky App Header */}
      <header className="sticky top-0 z-20 bg-background/95 backdrop-blur border-b px-4 sm:px-6 py-3 flex items-center justify-between gap-3">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="h-9 w-9 rounded-xl bg-primary/15 text-primary flex items-center justify-center shrink-0">
            <PiggyBank className="h-5 w-5" aria-hidden="true" />
          </div>
          <div className="min-w-0">
            <h1 className="text-base sm:text-xl font-bold tracking-tight truncate">Mis Finanzas</h1>
            {ratesLabel && (
              <p className="text-xs text-muted-foreground font-mono truncate">{ratesLabel}</p>
            )}
          </div>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={() => setHideAmounts((v) => !v)}
            aria-label={hideAmounts ? 'Mostrar montos' : 'Ocultar montos'}
            title={hideAmounts ? 'Mostrar montos' : 'Ocultar montos'}
            className="min-h-[44px] min-w-[44px] rounded-xl border bg-card flex items-center justify-center text-muted-foreground hover:text-foreground transition"
          >
            {hideAmounts ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
          </button>

          <Button
            type="button"
            size="sm"
            onClick={() => setQuickOpen(true)}
            className="hidden sm:inline-flex min-h-[44px] rounded-xl text-xs font-semibold"
          >
            <Plus className="mr-1.5 h-4 w-4" />
            Registrar
          </Button>
          <Button
            type="button"
            size="sm"
            variant="outline"
            disabled={savingSnapshot}
            onClick={() => void handleCreateSnapshot()}
            className="hidden sm:inline-flex min-h-[44px] rounded-xl text-xs"
          >
            <Camera className="mr-1.5 h-4 w-4" />
            Guardar corte
          </Button>
        </div>
      </header>

      {/* Desktop Segmented Navigation */}
      <div className="hidden sm:block px-6 pt-4">
        <nav className="inline-flex rounded-xl border bg-card p-1 gap-1" role="tablist">
          {(
            [
              { id: 'patrimonio', label: 'Balance y Patrimonio', icon: Wallet },
              { id: 'terceros', label: 'Terceros y Custodias', icon: Users },
              { id: 'diario', label: 'Control Diario y Flujo', icon: TrendingUp },
              { id: 'cortes', label: 'Cortes Históricos', icon: Calendar },
            ] as const
          ).map((t) => {
            const Icon = t.icon;
            const active = activeTab === t.id;
            return (
              <button
                key={t.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setActiveTab(t.id)}
                className={`min-h-[40px] rounded-lg px-4 text-xs font-semibold flex items-center gap-2 transition ${
                  active
                    ? 'bg-primary text-primary-foreground shadow-sm'
                    : 'text-muted-foreground hover:text-foreground'
                }`}
              >
                <Icon className="h-4 w-4" aria-hidden="true" />
                {t.label}
              </button>
            );
          })}
        </nav>
      </div>

      {/* Main Content */}
      <main className="p-4 sm:p-6 space-y-5">
        {activeTab === 'patrimonio' && (
          <BalanceSheetTab
            balanceSheet={balanceSheet}
            hideAmounts={hideAmounts}
            syncingBinance={syncingBinance}
            onSyncBinance={() => void handleSyncBinance()}
            onRefresh={() => void loadAll()}
          />
        )}

        {activeTab === 'terceros' && (
          <ObligationsTab
            obligations={balanceSheet.obligations}
            hideAmounts={hideAmounts}
            onRefresh={() => void loadAll()}
          />
        )}

        {activeTab === 'diario' && (
          <div className="space-y-5">
            {/* Week Switcher + Health */}
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-1.5">
                <Button
                  variant="outline"
                  size="sm"
                  className="min-h-[40px] min-w-[40px] rounded-xl"
                  onClick={() => setWeekStart(addDays(summary.week_start, -7))}
                  aria-label="Semana anterior"
                >
                  <ChevronLeft className="h-4 w-4" />
                </Button>
                <span className="rounded-xl border bg-card px-3 py-2 text-xs font-medium font-mono">
                  {summary.week_start} → {summary.week_end}
                </span>
                <Button
                  variant="outline"
                  size="sm"
                  className="min-h-[40px] min-w-[40px] rounded-xl"
                  onClick={() => setWeekStart(addDays(summary.week_start, 7))}
                  aria-label="Semana siguiente"
                >
                  <ChevronRight className="h-4 w-4" />
                </Button>
                <Button
                  variant="ghost"
                  size="sm"
                  className="min-h-[40px] rounded-xl text-xs"
                  onClick={() => setWeekStart(undefined)}
                >
                  Hoy
                </Button>
              </div>

              <Button
                size="sm"
                onClick={() => setQuickOpen(true)}
                className="min-h-[40px] rounded-xl text-xs font-semibold"
              >
                <Plus className="mr-1.5 h-4 w-4" />
                Registrar Cambio / Gasto
              </Button>
            </div>

            {/* Weekly Status Banner */}
            {summary.health_status === 'OVERSPENDING' ? (
              <div className="flex items-start gap-3 rounded-2xl border border-rose-500/40 bg-rose-500/10 p-4 text-rose-700 dark:text-rose-300 text-xs sm:text-sm">
                <AlertTriangle className="h-5 w-5 shrink-0 mt-0.5" aria-hidden="true" />
                <div>
                  <b>Gastos superan ingresos esta semana:</b> tus gastos personales (
                  {fmtUsdt(summary.total_expenses_usdt, hideAmounts)}) superan tus ganancias (
                  {fmtUsdt(summary.total_income_usdt, hideAmounts)}) por{' '}
                  <b>{fmtUsdt(Math.abs(summary.net_usdt), hideAmounts)} USDT</b>.
                </div>
              </div>
            ) : (
              <div className="flex items-start gap-3 rounded-2xl border border-emerald-500/30 bg-emerald-500/10 p-4 text-emerald-700 dark:text-emerald-300 text-xs sm:text-sm">
                <CheckCircle2 className="h-5 w-5 shrink-0 mt-0.5" aria-hidden="true" />
                <div>
                  <b>Semana en positivo:</b> llevas{' '}
                  <b>
                    {hideAmounts ? '•••••' : `+${fmtUsdt(summary.net_usdt)} USDT`}
                  </b>{' '}
                  netos (ganancia {fmtUsdt(summary.total_income_usdt, hideAmounts)} · gastos{' '}
                  {fmtUsdt(summary.total_expenses_usdt, hideAmounts)}).
                </div>
              </div>
            )}

            {/* 4 Weekly KPIs */}
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
              <div className="rounded-2xl border bg-card p-4 shadow-sm">
                <div className="text-xs text-muted-foreground">Tu Ganancia (4% / %)</div>
                <div className="mt-1 text-xl sm:text-2xl font-bold font-mono text-emerald-600 dark:text-emerald-400">
                  {fmtUsdt(summary.total_income_usdt, hideAmounts)}
                </div>
                <div className="mt-1 text-[11px] text-muted-foreground">
                  Cambios: {fmtUsdt(summary.exchange_profits_usdt, hideAmounts)}
                </div>
              </div>

              <div className="rounded-2xl border bg-card p-4 shadow-sm">
                <div className="text-xs text-muted-foreground">Gastos Personales</div>
                <div className="mt-1 text-xl sm:text-2xl font-bold font-mono text-rose-600 dark:text-rose-400">
                  {fmtUsdt(summary.total_expenses_usdt, hideAmounts)}
                </div>
                <div className="mt-1 text-[11px] text-muted-foreground">
                  Flujo operativo: {fmtUsdt(summary.business_flow_out_usdt, hideAmounts)}
                </div>
              </div>

              <div className="rounded-2xl border bg-card p-4 shadow-sm">
                <div className="text-xs text-muted-foreground">Neto Semanal</div>
                <div
                  className={`mt-1 text-xl sm:text-2xl font-bold font-mono ${
                    summary.net_usdt >= 0
                      ? 'text-emerald-600 dark:text-emerald-400'
                      : 'text-rose-600 dark:text-rose-400'
                  }`}
                >
                  {hideAmounts
                    ? '•••••'
                    : `${summary.net_usdt >= 0 ? '+' : '-'}${fmtUsdt(Math.abs(summary.net_usdt))}`}
                </div>
                <div className="mt-1 text-[11px] text-muted-foreground">
                  Burn rate: {Math.round(summary.burn_ratio * 100)}%
                </div>
              </div>

              <div className="rounded-2xl border bg-card p-4 shadow-sm">
                <div className="text-xs text-muted-foreground">Sin clasificar</div>
                <div className="mt-1 text-xl sm:text-2xl font-bold font-mono text-amber-600 dark:text-amber-400">
                  {summary.unclassified_count}
                </div>
                <button
                  type="button"
                  className="mt-1 text-xs text-primary hover:underline"
                  onClick={() =>
                    setClassFilter((prev) => (prev === 'UNCLASSIFIED' ? '' : 'UNCLASSIFIED'))
                  }
                >
                  {classFilter === 'UNCLASSIFIED' ? 'Ver todos' : 'Filtrar →'}
                </button>
              </div>
            </div>

            {/* Daily Chart */}
            <section className="rounded-2xl border bg-card p-4 shadow-sm space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-sm font-bold">Ganancias vs. Gastos diarios (USDT)</h2>
                <div className="flex flex-wrap gap-1.5">
                  <Button size="sm" variant="outline" disabled={reconciling} onClick={() => void handleReconcile()} className="rounded-xl text-xs">
                    <RefreshCw className={`mr-1.5 h-3.5 w-3.5 ${reconciling ? 'animate-spin' : ''}`} />
                    Cruzar P2P ↔ Banco
                  </Button>
                  <Button size="sm" variant="outline" onClick={() => setShowCsvImport((v) => !v)} className="rounded-xl text-xs">
                    <Upload className="mr-1.5 h-3.5 w-3.5" />
                    CSV
                  </Button>
                  <Button size="sm" variant="outline" onClick={() => setShowRules((v) => !v)} className="rounded-xl text-xs">
                    <SlidersHorizontal className="mr-1.5 h-3.5 w-3.5" />
                    Reglas ({rules.length})
                  </Button>
                </div>
              </div>

              <div className="grid grid-cols-7 gap-2 items-end h-40 pt-3">
                {summary.daily.map((d) => {
                  const incH = Math.round((d.income_usdt / maxDaily) * 100);
                  const expH = Math.round((d.expenses_usdt / maxDaily) * 100);
                  return (
                    <div key={d.date} className="flex flex-col items-center gap-1 h-full justify-end">
                      <div className="flex items-end gap-1 h-28 w-full justify-center">
                        <div
                          title={`Ingresos: ${fmtUsdt(d.income_usdt)}`}
                          className="w-3 sm:w-4 rounded-t bg-emerald-500/85 transition-all"
                          style={{ height: `${Math.max(incH, d.income_usdt > 0 ? 8 : 2)}%` }}
                        />
                        <div
                          title={`Gastos: ${fmtUsdt(d.expenses_usdt)}`}
                          className="w-3 sm:w-4 rounded-t bg-rose-500/85 transition-all"
                          style={{ height: `${Math.max(expH, d.expenses_usdt > 0 ? 8 : 2)}%` }}
                        />
                      </div>
                      <span className="text-xs font-medium">{d.label}</span>
                    </div>
                  );
                })}
              </div>
            </section>

            {/* Collapsible CSV Import */}
            {showCsvImport && (
              <section className="rounded-2xl border bg-card p-4 space-y-3">
                <div className="text-sm font-bold">Importar estado de cuenta CSV (Banesco / BDV)</div>
                <div className="flex flex-wrap gap-2 items-center">
                  <select
                    className="h-10 rounded-xl border bg-background px-3 text-xs"
                    value={csvAccountUuid}
                    onChange={(e) => setCsvAccountUuid(e.target.value)}
                  >
                    {summary.accounts.map((a) => (
                      <option key={a.uuid} value={a.uuid}>
                        {a.label} ({a.provider})
                      </option>
                    ))}
                  </select>
                  <input
                    type="file"
                    accept=".csv,.txt,.tsv"
                    className="text-xs"
                    onChange={(e) => {
                      const file = e.target.files?.[0];
                      if (file) file.text().then(setCsvText);
                    }}
                  />
                </div>
                <textarea
                  rows={4}
                  className="w-full rounded-xl border bg-background p-2.5 font-mono text-xs"
                  placeholder="Pega aquí las filas del CSV..."
                  value={csvText}
                  onChange={(e) => setCsvText(e.target.value)}
                />
                <div className="flex justify-end gap-2">
                  <Button size="sm" variant="ghost" onClick={() => setShowCsvImport(false)}>
                    Cancelar
                  </Button>
                  <Button size="sm" onClick={() => void handleImportCsv()}>
                    Importar
                  </Button>
                </div>
              </section>
            )}

            {/* Collapsible Rules */}
            {showRules && (
              <section className="rounded-2xl border bg-card p-4 space-y-3">
                <div className="text-sm font-bold">Reglas automáticas de clasificación</div>
                <div className="grid gap-2 sm:grid-cols-4">
                  <Input placeholder="Nombre" value={rName} onChange={(e) => setRName(e.target.value)} className="h-10" />
                  <Input placeholder="Palabra clave" value={rKeyword} onChange={(e) => setRKeyword(e.target.value)} className="h-10" />
                  <select
                    className="h-10 rounded-xl border bg-background px-3 text-xs"
                    value={rClass}
                    onChange={(e) => setRClass(e.target.value as MovementClassification)}
                  >
                    {CLASSIFICATION_OPTIONS.map((o) => (
                      <option key={o.value} value={o.value}>
                        {o.label}
                      </option>
                    ))}
                  </select>
                  <div className="flex gap-2">
                    <Input placeholder="Categoría" value={rCategory} onChange={(e) => setRCategory(e.target.value)} className="h-10" />
                    <Button size="sm" className="h-10" onClick={() => void handleCreateRule()}>
                      Crear
                    </Button>
                  </div>
                </div>
                {rules.length > 0 && (
                  <ul className="space-y-1.5 text-xs">
                    {rules.map((r) => (
                      <li key={r.uuid} className="flex items-center justify-between rounded-xl border px-3 py-2">
                        <span className="truncate">
                          <b>{r.name}</b> · <code>{r.keyword || '*'}</code> → <b>{r.classification}</b>
                        </span>
                        <button
                          type="button"
                          aria-label={`Eliminar regla ${r.name}`}
                          className="min-h-[36px] min-w-[36px] flex items-center justify-center text-destructive hover:opacity-80"
                          onClick={() => void handleDeleteRule(r.uuid)}
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
              </section>
            )}

            {/* Movements Section (Cards on Mobile, Table on Desktop) */}
            <section className="rounded-2xl border bg-card p-4 shadow-sm space-y-3">
              <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
                <div className="flex flex-wrap items-center gap-2">
                  <h2 className="text-sm font-bold">Movimientos ({totalMovements})</h2>
                  <div className="inline-flex rounded-lg border bg-background p-0.5 text-[11px]">
                    <button
                      type="button"
                      onClick={() => setMovScope('week')}
                      className={`rounded-md px-2.5 py-1 font-semibold transition ${
                        movScope === 'week'
                          ? 'bg-primary text-primary-foreground'
                          : 'text-muted-foreground hover:text-foreground'
                      }`}
                    >
                      Esta semana
                    </button>
                    <button
                      type="button"
                      onClick={() => setMovScope('all')}
                      className={`rounded-md px-2.5 py-1 font-semibold transition ${
                        movScope === 'all'
                          ? 'bg-primary text-primary-foreground'
                          : 'text-muted-foreground hover:text-foreground'
                      }`}
                    >
                      Todo
                    </button>
                  </div>
                </div>
                <div className="grid grid-cols-2 sm:flex sm:flex-wrap gap-2">
                  <select
                    className="h-9 rounded-xl border bg-background px-2.5 text-xs"
                    value={accountFilter}
                    onChange={(e) => setAccountFilter(e.target.value)}
                  >
                    <option value="">Todas cuentas</option>
                    {summary.accounts.map((a) => (
                      <option key={a.uuid} value={a.uuid}>
                        {a.label}
                      </option>
                    ))}
                  </select>
                  <select
                    className="h-9 rounded-xl border bg-background px-2.5 text-xs"
                    value={classFilter}
                    onChange={(e) => setClassFilter(e.target.value)}
                  >
                    <option value="">Clasificación</option>
                    {CLASSIFICATION_OPTIONS.map((o) => (
                      <option key={o.value} value={o.value}>
                        {o.label}
                      </option>
                    ))}
                  </select>
                  <select
                    className="h-9 rounded-xl border bg-background px-2.5 text-xs"
                    value={channelFilter}
                    onChange={(e) => setChannelFilter(e.target.value)}
                  >
                    <option value="">Canal</option>
                    {Object.entries(CHANNEL_LABELS).map(([k, lbl]) => (
                      <option key={k} value={k}>
                        {lbl}
                      </option>
                    ))}
                  </select>
                  <Input
                    className="h-9 sm:w-44 text-xs"
                    placeholder="Buscar ref / texto..."
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                  />
                </div>
              </div>

              {movements.length === 0 ? (
                <p className="py-8 text-center text-xs text-muted-foreground">
                  {loadingMovements
                    ? 'Cargando movimientos...'
                    : movScope === 'week'
                    ? 'No hay movimientos para estos filtros en esta semana.'
                    : 'No hay movimientos para estos filtros.'}
                </p>
              ) : (
                <div className={loadingMovements ? 'opacity-60 transition-opacity' : 'transition-opacity'}>
                  {/* Mobile Cards (<768px) */}
                  <div className="md:hidden space-y-2.5">
                    {movements.map((m) => (
                      <div key={m.uuid} className="rounded-xl border bg-background p-3.5 space-y-2">
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <div className="text-xs text-muted-foreground">
                              {new Date(m.occurred_at).toLocaleDateString('es-VE', { day: '2-digit', month: '2-digit' })} ·{' '}
                              {m.account_label} · {CHANNEL_LABELS[m.channel] ?? m.channel}
                            </div>
                            <div className="text-sm font-semibold truncate mt-0.5">
                              {m.description || m.counterparty || 'Sin descripción'}
                            </div>
                          </div>
                          <div className="text-right shrink-0 font-mono">
                            <div
                              className={`text-sm font-bold ${
                                m.direction === 'IN'
                                  ? 'text-emerald-600 dark:text-emerald-400'
                                  : 'text-rose-600 dark:text-rose-400'
                              }`}
                            >
                              {hideAmounts
                                ? '•••••'
                                : `${m.direction === 'IN' ? '+' : '-'}${m.amount.toLocaleString('es-VE', {
                                    maximumFractionDigits: 2,
                                  })} ${m.currency}`}
                            </div>
                            <div className="text-xs text-muted-foreground">
                              {fmtUsdt(m.amount_usdt, hideAmounts)}
                            </div>
                          </div>
                        </div>

                        <select
                          className="h-10 w-full rounded-xl border bg-card px-3 text-xs"
                          value={m.classification}
                          onChange={(e) =>
                            void handleReclassify(m, e.target.value as MovementClassification)
                          }
                        >
                          {CLASSIFICATION_OPTIONS.map((opt) => (
                            <option key={opt.value} value={opt.value}>
                              {opt.label}
                            </option>
                          ))}
                        </select>
                      </div>
                    ))}
                  </div>

                  {/* Desktop Table (>=768px) */}
                  <div className="hidden md:block overflow-x-auto">
                    <table className="w-full text-left text-xs">
                      <thead className="border-b text-muted-foreground">
                        <tr>
                          <th className="py-2 pr-3">Fecha</th>
                          <th className="py-2 pr-3">Cuenta / Canal</th>
                          <th className="py-2 pr-3">Descripción</th>
                          <th className="py-2 pr-3 text-right">Monto</th>
                          <th className="py-2 pr-3 text-right">USDT</th>
                          <th className="py-2">Clasificación</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y">
                        {movements.map((m) => (
                          <tr key={m.uuid} className="hover:bg-muted/30">
                            <td className="py-2.5 pr-3 whitespace-nowrap text-muted-foreground">
                              {new Date(m.occurred_at).toLocaleDateString('es-VE', {
                                day: '2-digit',
                                month: '2-digit',
                              })}
                            </td>
                            <td className="py-2.5 pr-3 whitespace-nowrap">
                              <div className="font-medium">{m.account_label}</div>
                              <div className="text-[11px] text-muted-foreground">
                                {CHANNEL_LABELS[m.channel] ?? m.channel}
                              </div>
                            </td>
                            <td className="py-2.5 pr-3 max-w-xs truncate" title={m.description || ''}>
                              <div>{m.description || m.counterparty || '—'}</div>
                              {m.reference && (
                                <div className="text-[11px] text-muted-foreground font-mono">
                                  Ref: {m.reference}
                                </div>
                              )}
                            </td>
                            <td className="py-2.5 pr-3 whitespace-nowrap text-right font-mono">
                              <span
                                className={`inline-flex items-center gap-0.5 ${
                                  m.direction === 'IN'
                                    ? 'text-emerald-600 dark:text-emerald-400'
                                    : 'text-rose-600 dark:text-rose-400'
                                }`}
                              >
                                {m.direction === 'IN' ? (
                                  <ArrowDownLeft className="h-3 w-3" />
                                ) : (
                                  <ArrowUpRight className="h-3 w-3" />
                                )}
                                {hideAmounts
                                  ? '•••••'
                                  : `${m.amount.toLocaleString('es-VE', { maximumFractionDigits: 2 })} ${m.currency}`}
                              </span>
                            </td>
                            <td className="py-2.5 pr-3 whitespace-nowrap text-right font-mono font-medium">
                              {fmtUsdt(m.amount_usdt, hideAmounts)}
                            </td>
                            <td className="py-2.5">
                              <select
                                className="rounded-lg border bg-background px-2.5 py-1.5 text-xs"
                                value={m.classification}
                                onChange={(e) =>
                                  void handleReclassify(m, e.target.value as MovementClassification)
                                }
                              >
                                {CLASSIFICATION_OPTIONS.map((opt) => (
                                  <option key={opt.value} value={opt.value}>
                                    {opt.label}
                                  </option>
                                ))}
                              </select>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>

                  {/* Pagination Footer (Mobile + Desktop) */}
                  {(() => {
                    const totalPages = Math.max(1, Math.ceil(totalMovements / movPageSize));
                    const fromIdx = (movPage - 1) * movPageSize + 1;
                    const toIdx = Math.min(movPage * movPageSize, totalMovements);
                    return (
                      <div className="mt-4 pt-3 border-t flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                        <div className="flex flex-wrap items-center justify-between sm:justify-start gap-2 text-xs text-muted-foreground">
                          <span>
                            Viendo <strong className="text-foreground">{fromIdx}–{toIdx}</strong> de{' '}
                            <strong className="text-foreground">{totalMovements}</strong>
                          </span>
                          <label className="inline-flex items-center gap-1.5">
                            <span>Mostrar</span>
                            <select
                              aria-label="Movimientos por página"
                              className="h-8 rounded-lg border bg-background px-2 text-xs text-foreground"
                              value={movPageSize}
                              onChange={(e) => setMovPageSize(Number(e.target.value))}
                            >
                              {PAGE_SIZE_OPTIONS.map((n) => (
                                <option key={n} value={n}>
                                  {n}
                                </option>
                              ))}
                            </select>
                          </label>
                        </div>

                        {totalPages > 1 && (
                          <div className="flex items-center justify-between sm:justify-end gap-1.5">
                            <Button
                              type="button"
                              variant="outline"
                              size="sm"
                              className="min-h-[44px] sm:min-h-0 sm:h-9 rounded-xl px-3 text-xs"
                              disabled={movPage <= 1 || loadingMovements}
                              onClick={() => setMovPage((p) => Math.max(1, p - 1))}
                            >
                              <ChevronLeft className="h-4 w-4 mr-1" />
                              Anterior
                            </Button>

                            <span className="sm:hidden text-xs font-mono text-muted-foreground px-2">
                              {movPage} / {totalPages}
                            </span>

                            <div className="hidden sm:flex items-center gap-1">
                              {buildPageWindow(movPage, totalPages).map((p) => (
                                <Button
                                  key={p}
                                  type="button"
                                  variant={p === movPage ? 'default' : 'outline'}
                                  size="sm"
                                  disabled={loadingMovements}
                                  aria-current={p === movPage ? 'page' : undefined}
                                  className={`h-9 w-9 p-0 rounded-xl text-xs font-mono ${
                                    p === movPage ? 'pointer-events-none' : ''
                                  }`}
                                  onClick={() => setMovPage(p)}
                                >
                                  {p}
                                </Button>
                              ))}
                            </div>

                            <Button
                              type="button"
                              variant="outline"
                              size="sm"
                              className="min-h-[44px] sm:min-h-0 sm:h-9 rounded-xl px-3 text-xs"
                              disabled={movPage >= totalPages || loadingMovements}
                              onClick={() => setMovPage((p) => Math.min(totalPages, p + 1))}
                            >
                              Siguiente
                              <ChevronRight className="h-4 w-4 ml-1" />
                            </Button>
                          </div>
                        )}
                      </div>
                    );
                  })()}
                </div>
              )}
            </section>
          </div>
        )}

        {activeTab === 'cortes' && (
          <SnapshotsTab
            snapshots={snapshots}
            hideAmounts={hideAmounts}
            savingSnapshot={savingSnapshot}
            onCreateSnapshot={() => void handleCreateSnapshot()}
          />
        )}
      </main>

      {/* Mobile Fixed Bottom Navigation + Center Thumb-Zone FAB */}
      <nav
        aria-label="Navegación móvil de finanzas"
        className="sm:hidden fixed bottom-0 left-0 right-0 z-30 border-t bg-card/95 backdrop-blur px-2 pt-1.5 pb-[max(0.5rem,env(safe-area-inset-bottom))] flex items-center justify-around gap-1"
      >
        {(
          [
            { id: 'patrimonio', label: 'Balance', icon: Wallet },
            { id: 'terceros', label: 'Terceros', icon: Users },
          ] as const
        ).map((t) => {
          const Icon = t.icon;
          const active = activeTab === t.id;
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => setActiveTab(t.id)}
              className={`flex-1 min-h-[48px] rounded-xl flex flex-col items-center justify-center gap-0.5 text-[11px] font-medium transition ${
                active ? 'text-primary bg-primary/10' : 'text-muted-foreground'
              }`}
            >
              <Icon className="h-5 w-5" aria-hidden="true" />
              <span>{t.label}</span>
            </button>
          );
        })}

        <button
          type="button"
          aria-label="Registrar cambio o gasto rápido"
          onClick={() => setQuickOpen(true)}
          className="h-12 w-12 -mt-5 rounded-2xl bg-primary text-primary-foreground shadow-lg flex items-center justify-center shrink-0 active:scale-95 transition"
        >
          <Plus className="h-6 w-6" aria-hidden="true" />
        </button>

        {(
          [
            { id: 'diario', label: 'Diario', icon: TrendingUp },
            { id: 'cortes', label: 'Cortes', icon: Calendar },
          ] as const
        ).map((t) => {
          const Icon = t.icon;
          const active = activeTab === t.id;
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => setActiveTab(t.id)}
              className={`flex-1 min-h-[48px] rounded-xl flex flex-col items-center justify-center gap-0.5 text-[11px] font-medium transition ${
                active ? 'text-primary bg-primary/10' : 'text-muted-foreground'
              }`}
            >
              <Icon className="h-5 w-5" aria-hidden="true" />
              <span>{t.label}</span>
            </button>
          );
        })}
      </nav>

      {/* Quick Entry Slide-up Sheet */}
      <QuickEntrySheet
        open={quickOpen}
        onClose={() => setQuickOpen(false)}
        rates={balanceSheet.rates}
        obligations={balanceSheet.obligations}
        onSaved={() => void loadAll()}
      />
    </div>
  );
}
