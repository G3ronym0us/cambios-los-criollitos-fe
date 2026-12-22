'use client';

import { useCallback, useEffect, useState } from 'react';
import { toast } from 'sonner';
import {
  AlertTriangle,
  ArrowDownLeft,
  ArrowUpRight,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  PiggyBank,
  Plus,
  RefreshCw,
  SlidersHorizontal,
  Trash2,
  Upload,
} from 'lucide-react';
import {
  financeService,
  type FinanceMovement,
  type FinanceRule,
  type MovementChannel,
  type MovementClassification,
  type WeeklyFinanceSummary,
} from '@/services/financeService';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';

const CLASSIFICATION_OPTIONS: Array<{ value: MovementClassification; label: string; badge: string }> = [
  { value: 'EXPENSE_PERSONAL', label: 'Gasto personal', badge: 'bg-rose-500/15 text-rose-600 dark:text-rose-400' },
  { value: 'INCOME_EXCHANGE', label: 'Ganancia cambios', badge: 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400' },
  { value: 'INCOME_OTHER', label: 'Otro ingreso', badge: 'bg-teal-500/15 text-teal-600 dark:text-teal-400' },
  { value: 'BUSINESS_FLOW', label: 'Flujo de cambios', badge: 'bg-sky-500/15 text-sky-600 dark:text-sky-400' },
  { value: 'TRANSFER_INTERNAL', label: 'Transferencia interna', badge: 'bg-violet-500/15 text-violet-600 dark:text-violet-400' },
  { value: 'UNCLASSIFIED', label: 'Sin clasificar', badge: 'bg-amber-500/15 text-amber-600 dark:text-amber-400' },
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

function fmtUsdt(val: number): string {
  return `$${val.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

export default function FinancePage() {
  const [weekStart, setWeekStart] = useState<string | undefined>(undefined);
  const [summary, setSummary] = useState<WeeklyFinanceSummary | null>(null);
  const [movements, setMovements] = useState<FinanceMovement[]>([]);
  const [totalMovements, setTotalMovements] = useState(0);
  const [rules, setRules] = useState<FinanceRule[]>([]);
  const [loading, setLoading] = useState(true);
  const [syncingBinance, setSyncingBinance] = useState(false);
  const [reconciling, setReconciling] = useState(false);

  // Filters
  const [accountFilter, setAccountFilter] = useState('');
  const [classFilter, setClassFilter] = useState('');
  const [channelFilter, setChannelFilter] = useState('');
  const [search, setSearch] = useState('');

  // Panels toggles
  const [showManualForm, setShowManualForm] = useState(false);
  const [showCsvImport, setShowCsvImport] = useState(false);
  const [showRules, setShowRules] = useState(false);

  // Manual movement form
  const [mAccountUuid, setMAccountUuid] = useState('');
  const [mDirection, setMDirection] = useState<'IN' | 'OUT'>('OUT');
  const [mAmount, setMAmount] = useState('');
  const [mChannel, setMChannel] = useState<MovementChannel>('CARD_POS');
  const [mClass, setMClass] = useState<MovementClassification>('EXPENSE_PERSONAL');
  const [mCategory, setMCategory] = useState('');
  const [mDesc, setMDesc] = useState('');

  // CSV import state
  const [csvAccountUuid, setCsvAccountUuid] = useState('');
  const [csvText, setCsvText] = useState('');

  // New rule state
  const [rName, setRName] = useState('');
  const [rKeyword, setRKeyword] = useState('');
  const [rClass, setRClass] = useState<MovementClassification>('EXPENSE_PERSONAL');
  const [rCategory, setRCategory] = useState('');

  const loadAll = useCallback(async () => {
    const [sumRes, rulesRes] = await Promise.all([
      financeService.getWeeklySummary(weekStart),
      financeService.listRules(),
    ]);
    if (sumRes.success && sumRes.data) {
      setSummary(sumRes.data);
      if (!mAccountUuid && sumRes.data.accounts[0]) {
        setMAccountUuid(sumRes.data.accounts[0].uuid);
      }
      if (!csvAccountUuid) {
        const bank = sumRes.data.accounts.find((a) => a.account_type === 'BANK');
        if (bank) setCsvAccountUuid(bank.uuid);
      }
      const movRes = await financeService.listMovements({
        account_uuid: accountFilter || undefined,
        classification: classFilter || undefined,
        channel: channelFilter || undefined,
        date_from: sumRes.data.week_start,
        date_to: sumRes.data.week_end,
        search: search || undefined,
        limit: 200,
      });
      if (movRes.success && movRes.data) {
        setMovements(movRes.data.items);
        setTotalMovements(movRes.data.total);
      }
    }
    if (rulesRes.success && rulesRes.data) {
      setRules(rulesRes.data);
    }
    setLoading(false);
  }, [weekStart, accountFilter, classFilter, channelFilter, search, mAccountUuid, csvAccountUuid]);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  const handleSyncBinance = async () => {
    setSyncingBinance(true);
    const res = await financeService.syncBinance(14);
    setSyncingBinance(false);
    if (!res.success || !res.data) {
      toast.error(res.error || 'No se pudo sincronizar Binance (verifica BINANCE_API_KEY/SECRET)');
      return;
    }
    toast.success(`Binance sincronizado: ${res.data.inserted_count} movimientos nuevos (${res.data.fetched_count} leídos)`);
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

  const handleCreateManual = async () => {
    const amt = parseFloat(mAmount);
    if (!mAccountUuid || isNaN(amt) || amt <= 0) {
      toast.error('Selecciona cuenta y monto válido');
      return;
    }
    const res = await financeService.createMovement({
      account_uuid: mAccountUuid,
      direction: mDirection,
      amount: amt,
      channel: mChannel,
      classification: mClass,
      category: mCategory.trim() || undefined,
      description: mDesc.trim() || undefined,
    });
    if (!res.success) {
      toast.error(res.error || 'Error guardando movimiento');
      return;
    }
    setMAmount('');
    setMCategory('');
    setMDesc('');
    setShowManualForm(false);
    toast.success('Movimiento registrado');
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
    toast.success(`Importados ${res.data.inserted_count} nuevos movimientos (${res.data.fetched_count} filas leídas)`);
    void loadAll();
  };

  const handleReclassify = async (
    mov: FinanceMovement,
    classification: MovementClassification
  ) => {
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

  if (loading || !summary) {
    return (
      <div className="p-6 text-sm text-muted-foreground">
        Cargando tu resumen financiero semanal...
      </div>
    );
  }

  const maxDaily = Math.max(
    1,
    ...summary.daily.map((d) => Math.max(d.income_usdt, d.expenses_usdt))
  );

  return (
    <div className="mx-auto max-w-6xl space-y-6 p-4 md:p-6">
      {/* Header & Week Switcher */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="flex items-center gap-2 text-2xl font-semibold">
            <PiggyBank className="h-6 w-6" />
            Mis Finanzas (USDT)
          </h1>
          <p className="text-sm text-muted-foreground">
            Banesco, Banco de Venezuela, Binance y ganancias por cambios consolidados en USDT.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button
            variant="outline"
            size="sm"
            onClick={() => setWeekStart(addDays(summary.week_start, -7))}
          >
            <ChevronLeft className="h-4 w-4" />
          </Button>
          <span className="rounded-md border bg-card px-3 py-1.5 text-xs font-medium">
            {summary.week_start} → {summary.week_end}
          </span>
          <Button
            variant="outline"
            size="sm"
            onClick={() => setWeekStart(addDays(summary.week_start, 7))}
          >
            <ChevronRight className="h-4 w-4" />
          </Button>
          <Button variant="ghost" size="sm" onClick={() => setWeekStart(undefined)}>
            Hoy
          </Button>
        </div>
      </div>

      {/* Health / Overspending Banner */}
      {summary.health_status === 'OVERSPENDING' ? (
        <div className="flex items-center gap-3 rounded-xl border border-rose-500/40 bg-rose-500/10 p-4 text-rose-700 dark:text-rose-300">
          <AlertTriangle className="h-5 w-5 shrink-0" />
          <div className="text-sm">
            <b>Estás gastando más de lo que generas esta semana:</b> tus gastos personales (
            {fmtUsdt(summary.total_expenses_usdt)}) superan tus ingresos (
            {fmtUsdt(summary.total_income_usdt)}) por{' '}
            <b>{fmtUsdt(Math.abs(summary.net_usdt))} USDT</b>.
          </div>
        </div>
      ) : summary.health_status === 'WARNING' ? (
        <div className="flex items-center gap-3 rounded-xl border border-amber-500/40 bg-amber-500/10 p-4 text-amber-700 dark:text-amber-300">
          <AlertTriangle className="h-5 w-5 shrink-0" />
          <div className="text-sm">
            <b>Ojo:</b> ya consumiste el {Math.round(summary.burn_ratio * 100)}% de lo que generaste
            esta semana. Te quedan <b>{fmtUsdt(summary.net_usdt)} USDT</b> netos.
          </div>
        </div>
      ) : (
        <div className="flex items-center gap-3 rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-4 text-emerald-700 dark:text-emerald-300">
          <CheckCircle2 className="h-5 w-5 shrink-0" />
          <div className="text-sm">
            <b>Semana en positivo:</b> llevas un neto de <b>+{fmtUsdt(summary.net_usdt)} USDT</b>{' '}
            (generaste {fmtUsdt(summary.total_income_usdt)} y gastaste{' '}
            {fmtUsdt(summary.total_expenses_usdt)}).
          </div>
        </div>
      )}

      {/* KPI Cards */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-xl border bg-card p-4 shadow-sm">
          <div className="text-xs text-muted-foreground">Generado (Entradas)</div>
          <div className="mt-1 text-2xl font-bold text-emerald-600 dark:text-emerald-400">
            {fmtUsdt(summary.total_income_usdt)}
          </div>
          <div className="mt-1 text-xs text-muted-foreground">
            Cambios: {fmtUsdt(summary.exchange_profits_usdt)} · Otros:{' '}
            {fmtUsdt(summary.other_income_usdt)}
          </div>
        </div>

        <div className="rounded-xl border bg-card p-4 shadow-sm">
          <div className="text-xs text-muted-foreground">Gastos Personales</div>
          <div className="mt-1 text-2xl font-bold text-rose-600 dark:text-rose-400">
            {fmtUsdt(summary.total_expenses_usdt)}
          </div>
          <div className="mt-1 text-xs text-muted-foreground">
            Flujo operativo aparte: {fmtUsdt(summary.business_flow_out_usdt)}
          </div>
        </div>

        <div className="rounded-xl border bg-card p-4 shadow-sm">
          <div className="text-xs text-muted-foreground">Balance Neto Semanal</div>
          <div
            className={`mt-1 text-2xl font-bold ${
              summary.net_usdt >= 0
                ? 'text-emerald-600 dark:text-emerald-400'
                : 'text-rose-600 dark:text-rose-400'
            }`}
          >
            {summary.net_usdt >= 0 ? '+' : ''}
            {fmtUsdt(summary.net_usdt)}
          </div>
          <div className="mt-1 text-xs text-muted-foreground">
            Burn rate: {Math.round(summary.burn_ratio * 100)}%
          </div>
        </div>

        <div className="rounded-xl border bg-card p-4 shadow-sm">
          <div className="text-xs text-muted-foreground">Pendientes por clasificar</div>
          <div className="mt-1 text-2xl font-bold text-amber-600 dark:text-amber-400">
            {summary.unclassified_count}
          </div>
          <button
            type="button"
            className="mt-1 text-xs text-primary hover:underline"
            onClick={() =>
              setClassFilter((prev) => (prev === 'UNCLASSIFIED' ? '' : 'UNCLASSIFIED'))
            }
          >
            {classFilter === 'UNCLASSIFIED' ? 'Ver todos' : 'Filtrar sin clasificar →'}
          </button>
        </div>
      </div>

      {/* Action Bar */}
      <div className="flex flex-wrap gap-2">
        <Button size="sm" disabled={syncingBinance} onClick={() => void handleSyncBinance()}>
          <RefreshCw className={`mr-1.5 h-4 w-4 ${syncingBinance ? 'animate-spin' : ''}`} />
          {syncingBinance ? 'Sincronizando Binance...' : 'Sincronizar Binance'}
        </Button>
        <Button size="sm" variant="secondary" disabled={reconciling} onClick={() => void handleReconcile()}>
          <RefreshCw className={`mr-1.5 h-4 w-4 ${reconciling ? 'animate-spin' : ''}`} />
          {reconciling ? 'Cruzando...' : 'Cruzar Binance ↔ Bancos'}
        </Button>
        <Button size="sm" variant="outline" onClick={() => setShowCsvImport((v) => !v)}>
          <Upload className="mr-1.5 h-4 w-4" />
          Importar CSV (Banesco / BDV)
        </Button>
        <Button size="sm" variant="outline" onClick={() => setShowManualForm((v) => !v)}>
          <Plus className="mr-1.5 h-4 w-4" />
          Registrar movimiento
        </Button>
        <Button size="sm" variant="outline" onClick={() => setShowRules((v) => !v)}>
          <SlidersHorizontal className="mr-1.5 h-4 w-4" />
          Reglas automáticas ({rules.length})
        </Button>
      </div>

      {/* Collapsible CSV Import */}
      {showCsvImport && (
        <section className="rounded-xl border bg-card p-4 space-y-3">
          <div className="text-sm font-semibold">Importar estado de cuenta CSV (Banesco / BDV)</div>
          <div className="flex flex-wrap gap-2 items-center">
            <select
              className="rounded-md border bg-background px-3 py-1.5 text-sm"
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
                if (!file) return;
                file.text().then(setCsvText);
              }}
            />
          </div>
          <textarea
            rows={4}
            className="w-full rounded-md border bg-background p-2 font-mono text-xs"
            placeholder="O pega aquí las filas del CSV exportado de Banesco Online o BDVenlínea..."
            value={csvText}
            onChange={(e) => setCsvText(e.target.value)}
          />
          <div className="flex justify-end gap-2">
            <Button size="sm" variant="ghost" onClick={() => setShowCsvImport(false)}>
              Cancelar
            </Button>
            <Button size="sm" onClick={() => void handleImportCsv()}>
              Importar movimientos
            </Button>
          </div>
        </section>
      )}

      {/* Collapsible Manual Movement */}
      {showManualForm && (
        <section className="rounded-xl border bg-card p-4 space-y-3">
          <div className="text-sm font-semibold">Registrar movimiento manual</div>
          <div className="grid gap-2 sm:grid-cols-3">
            <select
              className="rounded-md border bg-background px-3 py-1.5 text-sm"
              value={mAccountUuid}
              onChange={(e) => setMAccountUuid(e.target.value)}
            >
              {summary.accounts.map((a) => (
                <option key={a.uuid} value={a.uuid}>
                  {a.label} ({a.currency})
                </option>
              ))}
            </select>
            <select
              className="rounded-md border bg-background px-3 py-1.5 text-sm"
              value={mDirection}
              onChange={(e) => setMDirection(e.target.value as 'IN' | 'OUT')}
            >
              <option value="OUT">Salida (Gasto / Pago)</option>
              <option value="IN">Entrada (Ingreso)</option>
            </select>
            <Input
              type="number"
              step="any"
              placeholder="Monto en moneda de la cuenta"
              value={mAmount}
              onChange={(e) => setMAmount(e.target.value)}
            />
            <select
              className="rounded-md border bg-background px-3 py-1.5 text-sm"
              value={mChannel}
              onChange={(e) => setMChannel(e.target.value as MovementChannel)}
            >
              {Object.entries(CHANNEL_LABELS).map(([k, lbl]) => (
                <option key={k} value={k}>
                  {lbl}
                </option>
              ))}
            </select>
            <select
              className="rounded-md border bg-background px-3 py-1.5 text-sm"
              value={mClass}
              onChange={(e) => setMClass(e.target.value as MovementClassification)}
            >
              {CLASSIFICATION_OPTIONS.map((o) => (
                <option key={o.value} value={o.value}>
                  {o.label}
                </option>
              ))}
            </select>
            <Input
              placeholder="Categoría (ej. Comida, Salud)"
              value={mCategory}
              onChange={(e) => setMCategory(e.target.value)}
            />
          </div>
          <Input
            placeholder="Descripción opcional"
            value={mDesc}
            onChange={(e) => setMDesc(e.target.value)}
          />
          <div className="flex justify-end gap-2">
            <Button size="sm" variant="ghost" onClick={() => setShowManualForm(false)}>
              Cancelar
            </Button>
            <Button size="sm" onClick={() => void handleCreateManual()}>
              Guardar
            </Button>
          </div>
        </section>
      )}

      {/* Collapsible Rules */}
      {showRules && (
        <section className="rounded-xl border bg-card p-4 space-y-3">
          <div className="text-sm font-semibold">Reglas automáticas de clasificación</div>
          <div className="grid gap-2 sm:grid-cols-4">
            <Input
              placeholder="Nombre (ej. Farmatodo)"
              value={rName}
              onChange={(e) => setRName(e.target.value)}
            />
            <Input
              placeholder="Palabra clave (ej. farmatodo)"
              value={rKeyword}
              onChange={(e) => setRKeyword(e.target.value)}
            />
            <select
              className="rounded-md border bg-background px-3 py-1.5 text-sm"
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
              <Input
                placeholder="Categoría"
                value={rCategory}
                onChange={(e) => setRCategory(e.target.value)}
              />
              <Button size="sm" onClick={() => void handleCreateRule()}>
                Crear
              </Button>
            </div>
          </div>
          {rules.length > 0 && (
            <ul className="space-y-1.5 text-xs">
              {rules.map((r) => (
                <li
                  key={r.uuid}
                  className="flex items-center justify-between rounded border px-3 py-1.5"
                >
                  <span>
                    <b>{r.name}</b> — si contiene <code>{r.keyword || '*'}</code> →{' '}
                    <b>{r.classification}</b> {r.category ? `(${r.category})` : ''}
                  </span>
                  <button
                    type="button"
                    className="text-destructive hover:opacity-80"
                    onClick={() => void handleDeleteRule(r.uuid)}
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </li>
              ))}
            </ul>
          )}
        </section>
      )}

      {/* Daily Chart + Category Breakdown + Accounts */}
      <div className="grid gap-4 lg:grid-cols-3">
        <section className="rounded-xl border bg-card p-4 shadow-sm lg:col-span-2 space-y-3">
          <h2 className="text-sm font-semibold">Ingresos vs. Gastos diarios (USDT)</h2>
          <div className="grid grid-cols-7 gap-2 items-end h-44 pt-4">
            {summary.daily.map((d) => {
              const incH = Math.round((d.income_usdt / maxDaily) * 100);
              const expH = Math.round((d.expenses_usdt / maxDaily) * 100);
              return (
                <div key={d.date} className="flex flex-col items-center gap-1 h-full justify-end">
                  <div className="flex items-end gap-1 h-32 w-full justify-center">
                    <div
                      title={`Ingresos: ${fmtUsdt(d.income_usdt)}`}
                      className="w-3.5 rounded-t bg-emerald-500/80 transition-all"
                      style={{ height: `${Math.max(incH, d.income_usdt > 0 ? 6 : 2)}%` }}
                    />
                    <div
                      title={`Gastos: ${fmtUsdt(d.expenses_usdt)}`}
                      className="w-3.5 rounded-t bg-rose-500/80 transition-all"
                      style={{ height: `${Math.max(expH, d.expenses_usdt > 0 ? 6 : 2)}%` }}
                    />
                  </div>
                  <span className="text-xs font-medium">{d.label}</span>
                  <span className="text-[10px] text-muted-foreground">
                    {d.net_usdt >= 0 ? '+' : ''}
                    {d.net_usdt.toFixed(0)}
                  </span>
                </div>
              );
            })}
          </div>
        </section>

        <section className="rounded-xl border bg-card p-4 shadow-sm space-y-4">
          <div>
            <h2 className="text-sm font-semibold mb-2">Cuentas conectadas</h2>
            <div className="space-y-2">
              {summary.accounts.map((acc) => (
                <div
                  key={acc.uuid}
                  className="flex items-center justify-between rounded-lg border px-3 py-2 text-xs"
                >
                  <div>
                    <div className="font-medium">{acc.label}</div>
                    <div className="text-muted-foreground">{acc.provider}</div>
                  </div>
                  <div className="text-right font-mono">
                    {acc.current_balance != null ? (
                      <>
                        <div>
                          {acc.current_balance.toLocaleString('es-VE', {
                            maximumFractionDigits: 2,
                          })}{' '}
                          {acc.currency}
                        </div>
                        {acc.current_balance_usdt != null && acc.currency !== 'USDT' && (
                          <div className="text-[10px] text-muted-foreground">
                            ≈ {fmtUsdt(acc.current_balance_usdt)}
                          </div>
                        )}
                      </>
                    ) : (
                      <span className="text-muted-foreground">Sin saldo</span>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </div>

          {summary.expenses_by_category.length > 0 && (
            <div>
              <h2 className="text-sm font-semibold mb-2">Gastos por categoría</h2>
              <div className="space-y-1.5 text-xs">
                {summary.expenses_by_category.map((c) => (
                  <div key={c.category} className="flex items-center justify-between">
                    <span className="truncate">{c.category}</span>
                    <span className="font-mono font-medium">{fmtUsdt(c.amount_usdt)}</span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </section>
      </div>

      {/* Movements Table */}
      <section className="rounded-xl border bg-card p-4 shadow-sm space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-sm font-semibold">
            Movimientos de la semana ({totalMovements})
          </h2>
          <div className="flex flex-wrap gap-2">
            <select
              className="rounded-md border bg-background px-2.5 py-1 text-xs"
              value={accountFilter}
              onChange={(e) => setAccountFilter(e.target.value)}
            >
              <option value="">Todas las cuentas</option>
              {summary.accounts.map((a) => (
                <option key={a.uuid} value={a.uuid}>
                  {a.label}
                </option>
              ))}
            </select>
            <select
              className="rounded-md border bg-background px-2.5 py-1 text-xs"
              value={classFilter}
              onChange={(e) => setClassFilter(e.target.value)}
            >
              <option value="">Todas las clasificaciones</option>
              {CLASSIFICATION_OPTIONS.map((o) => (
                <option key={o.value} value={o.value}>
                  {o.label}
                </option>
              ))}
            </select>
            <select
              className="rounded-md border bg-background px-2.5 py-1 text-xs"
              value={channelFilter}
              onChange={(e) => setChannelFilter(e.target.value)}
            >
              <option value="">Todos los canales</option>
              {Object.entries(CHANNEL_LABELS).map(([k, lbl]) => (
                <option key={k} value={k}>
                  {lbl}
                </option>
              ))}
            </select>
            <Input
              className="h-8 w-44 text-xs"
              placeholder="Buscar descripción/ref..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>
        </div>

        {movements.length === 0 ? (
          <p className="py-6 text-center text-xs text-muted-foreground">
            No hay movimientos registrados para estos filtros esta semana. Sincroniza Binance, corre el script local de Banesco/BDV o importa un CSV.
          </p>
        ) : (
          <div className="overflow-x-auto">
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
                    <td className="py-2 pr-3 whitespace-nowrap text-muted-foreground">
                      {new Date(m.occurred_at).toLocaleDateString('es-VE', {
                        day: '2-digit',
                        month: '2-digit',
                      })}
                    </td>
                    <td className="py-2 pr-3 whitespace-nowrap">
                      <div className="font-medium">{m.account_label}</div>
                      <div className="text-[10px] text-muted-foreground">
                        {CHANNEL_LABELS[m.channel] ?? m.channel}
                      </div>
                    </td>
                    <td className="py-2 pr-3 max-w-xs truncate" title={m.description || ''}>
                      <div>{m.description || m.counterparty || '—'}</div>
                      {m.reference && (
                        <div className="text-[10px] text-muted-foreground font-mono">
                          Ref: {m.reference}
                        </div>
                      )}
                    </td>
                    <td className="py-2 pr-3 whitespace-nowrap text-right font-mono">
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
                        {m.amount.toLocaleString('es-VE', { maximumFractionDigits: 2 })} {m.currency}
                      </span>
                    </td>
                    <td className="py-2 pr-3 whitespace-nowrap text-right font-mono font-medium">
                      {fmtUsdt(m.amount_usdt)}
                    </td>
                    <td className="py-2">
                      <select
                        className="rounded border bg-background px-2 py-1 text-xs"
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
        )}
      </section>
    </div>
  );
}
