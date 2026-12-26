'use client';

import { useState } from 'react';
import { toast } from 'sonner';
import {
  AlertTriangle,
  Banknote,
  ChevronRight,
  Landmark,
  Plus,
  RefreshCw,
  Wallet,
} from 'lucide-react';
import {
  financeService,
  type AccountType,
  type BalanceSheetAccountItem,
  type FinanceBalanceSheet,
} from '@/services/financeService';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { FinanceSheetModal } from './FinanceSheetModal';

interface BalanceSheetTabProps {
  balanceSheet: FinanceBalanceSheet;
  hideAmounts: boolean;
  syncingBinance: boolean;
  onSyncBinance: () => void;
  onRefresh: () => void;
}

function fmtUsd(val: number, hide: boolean, signed = false): string {
  if (hide) return '•••••';
  const sign = signed ? (val >= 0 ? '+' : '-') : val < 0 ? '-' : '';
  return `${sign}$${Math.abs(val).toLocaleString('es-VE', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

function fmtNative(val: number, currency: string, hide: boolean): string {
  if (hide) return '•••••';
  const num = val.toLocaleString('es-VE', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  if (currency === 'VES') return `${num} Bs`;
  if (currency === 'COP') return `${num} COP`;
  if (currency === 'USDT') return `${num} USDT`;
  if (currency === 'USD_BCV') return `$${num} BCV`;
  return `$${num}`;
}

export function BalanceSheetTab({
  balanceSheet,
  hideAmounts,
  syncingBinance,
  onSyncBinance,
  onRefresh,
}: BalanceSheetTabProps) {
  const [editingAcc, setEditingAcc] = useState<BalanceSheetAccountItem | null>(null);
  const [editBal, setEditBal] = useState('');
  const [savingEdit, setSavingEdit] = useState(false);

  const [addingAcc, setAddingAcc] = useState(false);
  const [newLabel, setNewLabel] = useState('');
  const [newType, setNewType] = useState<AccountType>('WALLET');
  const [newCurrency, setNewCurrency] = useState('USDT');
  const [newBalance, setNewBalance] = useState('0');
  const [savingNew, setSavingNew] = useState(false);

  const gross = Math.max(0.01, balanceSheet.gross_assets_usdt);
  const cashTotal = balanceSheet.accounts
    .filter((a) => a.pocket === 'CASH' || a.pocket === 'USD_DIG')
    .reduce((s, a) => s + a.current_balance_usdt, 0);
  const bsTotal = balanceSheet.accounts
    .filter((a) => a.pocket === 'BS')
    .reduce((s, a) => s + a.current_balance_usdt, 0);
  const usdtTotal = balanceSheet.accounts
    .filter((a) => a.pocket === 'USDT')
    .reduce((s, a) => s + a.current_balance_usdt, 0);

  const donutSegs = [
    { label: 'Por Cobrar', value: balanceSheet.receivables_usdt, colorClass: 'stroke-emerald-500', dotClass: 'bg-emerald-500' },
    { label: 'Efectivo / USD', value: cashTotal, colorClass: 'stroke-sky-500', dotClass: 'bg-sky-500' },
    { label: 'Bancos Bs', value: bsTotal, colorClass: 'stroke-amber-500', dotClass: 'bg-amber-500' },
    { label: 'Crypto / USDT', value: usdtTotal, colorClass: 'stroke-violet-500', dotClass: 'bg-violet-500' },
  ];
  const radius = 46;
  const circ = 2 * Math.PI * radius;
  let runningOffset = 0;

  const hasDeficit = balanceSheet.pockets.some((p) => p.status === 'DEFICIT');

  const openEdit = (acc: BalanceSheetAccountItem) => {
    setEditingAcc(acc);
    setEditBal(String(acc.current_balance));
  };

  const handleSaveBalance = async () => {
    if (!editingAcc) return;
    const val = parseFloat(editBal);
    if (isNaN(val)) {
      toast.error('Ingresa un monto válido');
      return;
    }
    setSavingEdit(true);
    const res = await financeService.updateAccount(editingAcc.uuid, { current_balance: val });
    setSavingEdit(false);
    if (!res.success) {
      toast.error(res.error || 'No se pudo actualizar el saldo');
      return;
    }
    toast.success(`Saldo de ${editingAcc.label} actualizado`);
    setEditingAcc(null);
    onRefresh();
  };

  const handleCreateAccount = async () => {
    if (!newLabel.trim()) {
      toast.error('Ingresa un nombre para la cuenta');
      return;
    }
    const bal = parseFloat(newBalance) || 0;
    const providerKey = newLabel
      .trim()
      .toUpperCase()
      .replace(/[^A-Z0-9]+/g, '_')
      .slice(0, 28) || 'MANUAL';
    setSavingNew(true);
    const res = await financeService.createAccount({
      provider: providerKey,
      account_type: newType,
      label: newLabel.trim(),
      currency: newCurrency,
      current_balance: bal,
    });
    setSavingNew(false);
    if (!res.success) {
      toast.error(res.error || 'No se pudo crear la cuenta');
      return;
    }
    toast.success(`Cuenta "${newLabel.trim()}" agregada`);
    setNewLabel('');
    setNewBalance('0');
    setAddingAcc(false);
    onRefresh();
  };

  return (
    <div className="space-y-5">
      {/* Hero Net Worth + Donut Composition */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        <div className="lg:col-span-7 rounded-2xl border bg-card p-5 shadow-sm flex flex-col justify-between gap-4">
          <div className="space-y-1.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                Patrimonio Neto Real
              </span>
              <span
                className={`text-xs px-2.5 py-0.5 rounded-full font-semibold ${
                  hasDeficit
                    ? 'bg-rose-500/15 text-rose-600 dark:text-rose-400'
                    : 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400'
                }`}
              >
                {hasDeficit ? 'Atención: bolsillo con déficit' : 'Bolsillos cubiertos'}
              </span>
            </div>
            <div
              className={`text-3xl sm:text-4xl font-extrabold font-mono tabular-nums tracking-tight ${
                balanceSheet.net_worth_usdt >= 0
                  ? 'text-emerald-600 dark:text-emerald-400'
                  : 'text-rose-600 dark:text-rose-400'
              }`}
            >
              {fmtUsd(balanceSheet.net_worth_usdt, hideAmounts, true)}
              {!hideAmounts && <span className="ml-1.5 text-lg font-semibold opacity-80">USDT</span>}
            </div>
            <p className="text-xs text-muted-foreground">
              Activos líquidos + Por cobrar − Custodias y compromisos con terceros
            </p>
          </div>

          <div className="grid grid-cols-3 gap-2 pt-3 border-t">
            <div className="rounded-xl border bg-background p-2.5">
              <div className="text-xs text-muted-foreground truncate">Liquidez</div>
              <div className="text-sm sm:text-base font-bold font-mono tabular-nums mt-0.5">
                {fmtUsd(balanceSheet.liquid_usdt, hideAmounts)}
              </div>
            </div>
            <div className="rounded-xl border bg-background p-2.5">
              <div className="text-xs text-muted-foreground truncate">Por Cobrar</div>
              <div className="text-sm sm:text-base font-bold font-mono tabular-nums mt-0.5 text-emerald-600 dark:text-emerald-400">
                {fmtUsd(balanceSheet.receivables_usdt, hideAmounts)}
              </div>
            </div>
            <div className="rounded-xl border bg-background p-2.5">
              <div className="text-xs text-muted-foreground truncate">Custodias</div>
              <div className="text-sm sm:text-base font-bold font-mono tabular-nums mt-0.5 text-rose-600 dark:text-rose-400">
                {hideAmounts ? '•••••' : `-${fmtUsd(balanceSheet.liabilities_usdt, false)}`}
              </div>
            </div>
          </div>
        </div>

        {/* SVG Donut Card */}
        <div className="lg:col-span-5 rounded-2xl border bg-card p-5 shadow-sm flex items-center justify-between gap-4">
          <div className="relative h-28 w-28 sm:h-32 sm:w-32 shrink-0 flex items-center justify-center">
            <svg viewBox="0 0 120 120" className="h-full w-full -rotate-90" role="img" aria-label="Composición de activos">
              <circle cx="60" cy="60" r={radius} fill="none" className="stroke-border" strokeWidth="14" />
              {donutSegs.map((seg) => {
                const frac = Math.max(0, seg.value / gross);
                const dash = frac * circ;
                const offset = runningOffset;
                runningOffset += dash;
                if (frac < 0.003) return null;
                return (
                  <circle
                    key={seg.label}
                    cx="60"
                    cy="60"
                    r={radius}
                    fill="none"
                    className={seg.colorClass}
                    strokeWidth="14"
                    strokeDasharray={`${dash.toFixed(2)} ${circ.toFixed(2)}`}
                    strokeDashoffset={(-offset).toFixed(2)}
                  />
                );
              })}
            </svg>
            <div className="absolute inset-0 flex flex-col items-center justify-center text-center pointer-events-none">
              <span className="text-[11px] text-muted-foreground">Bruto</span>
              <span className="text-xs sm:text-sm font-bold font-mono tabular-nums">
                {fmtUsd(balanceSheet.gross_assets_usdt, hideAmounts)}
              </span>
            </div>
          </div>

          <div className="flex-1 space-y-2 text-xs min-w-0">
            {donutSegs.map((seg) => {
              const pct = Math.round((seg.value / gross) * 100);
              return (
                <div key={seg.label} className="flex items-center justify-between gap-2">
                  <span className="flex items-center gap-1.5 truncate">
                    <span className={`h-2.5 w-2.5 rounded-full shrink-0 ${seg.dotClass}`} />
                    <span className="truncate text-muted-foreground">{seg.label}</span>
                  </span>
                  <span className="font-mono tabular-nums font-semibold shrink-0">{pct}%</span>
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {/* Pocket Deficit Alerts */}
      {balanceSheet.alerts.length > 0 && (
        <div className="space-y-2">
          {balanceSheet.alerts.map((al, idx) => (
            <div
              key={idx}
              className={`rounded-2xl border p-3.5 flex items-start gap-3 text-xs sm:text-sm ${
                al.tone === 'error'
                  ? 'border-rose-500/40 bg-rose-500/10 text-rose-700 dark:text-rose-300'
                  : 'border-amber-500/40 bg-amber-500/10 text-amber-700 dark:text-amber-300'
              }`}
            >
              <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" aria-hidden="true" />
              <div className="min-w-0">
                <div className="font-bold">{al.title}</div>
                <div className="text-xs opacity-90 mt-0.5">{al.message}</div>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Salud por Bolsillo */}
      <div className="space-y-2.5">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-bold">Salud por Bolsillo</h2>
          <span className="text-xs text-muted-foreground">Disponible vs Custodias</span>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          {balanceSheet.pockets.map((pk) => {
            const ok = pk.status === 'OK';
            return (
              <div key={pk.pocket} className="rounded-2xl border bg-card p-4 shadow-sm space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-muted-foreground">{pk.label}</span>
                  <span
                    className={`text-xs px-2 py-0.5 rounded-full font-semibold ${
                      ok
                        ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400'
                        : 'bg-rose-500/15 text-rose-600 dark:text-rose-400'
                    }`}
                  >
                    {ok ? 'Cubierto' : 'Déficit'}
                  </span>
                </div>
                <div
                  className={`text-xl font-extrabold font-mono tabular-nums ${
                    ok ? 'text-emerald-600 dark:text-emerald-400' : 'text-rose-600 dark:text-rose-400'
                  }`}
                >
                  {fmtUsd(pk.net_usdt, hideAmounts, true)}
                </div>
                <div className="h-2 w-full rounded-full bg-muted overflow-hidden">
                  <div
                    className={`h-full rounded-full transition-all ${ok ? 'bg-emerald-500' : 'bg-rose-500'}`}
                    style={{ width: `${pk.coverage_pct}%` }}
                  />
                </div>
                <div className="flex justify-between text-xs text-muted-foreground">
                  <span>
                    Disponible:{' '}
                    <strong className="font-mono text-foreground">{fmtUsd(pk.available_usdt, hideAmounts)}</strong>
                  </span>
                  <span>
                    Custodia:{' '}
                    <strong className="font-mono text-foreground">{fmtUsd(pk.liability_usdt, hideAmounts)}</strong>
                  </span>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Accounts List (Touch-friendly rows) */}
      <div className="rounded-2xl border bg-card shadow-sm overflow-hidden">
        <div className="p-4 border-b flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-sm font-bold">Mis Cuentas y Efectivo</h2>
            <p className="text-xs text-muted-foreground">Toca cualquier cuenta para ajustar su saldo</p>
          </div>
          <div className="flex items-center gap-2">
            <Button
              type="button"
              size="sm"
              variant="outline"
              disabled={syncingBinance}
              onClick={onSyncBinance}
              className="min-h-[40px] rounded-xl text-xs"
            >
              <RefreshCw className={`mr-1.5 h-3.5 w-3.5 ${syncingBinance ? 'animate-spin' : ''}`} />
              Binance
            </Button>
            <Button
              type="button"
              size="sm"
              variant="secondary"
              onClick={() => setAddingAcc(true)}
              className="min-h-[40px] rounded-xl text-xs"
            >
              <Plus className="mr-1 h-3.5 w-3.5" />
              Cuenta
            </Button>
          </div>
        </div>

        <div className="divide-y">
          {balanceSheet.accounts.map((acc) => {
            const Icon = acc.pocket === 'CASH' ? Banknote : acc.pocket === 'USDT' ? Wallet : Landmark;
            return (
              <button
                key={acc.uuid}
                type="button"
                onClick={() => openEdit(acc)}
                className="w-full text-left p-4 flex items-center justify-between gap-3 hover:bg-muted/40 active:bg-muted/60 transition min-h-[64px]"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <div className="h-10 w-10 rounded-xl border bg-background flex items-center justify-center text-primary shrink-0">
                    <Icon className="h-4 w-4" aria-hidden="true" />
                  </div>
                  <div className="min-w-0">
                    <div className="text-sm font-semibold truncate">{acc.label}</div>
                    <div className="flex items-center gap-2 mt-0.5 text-xs text-muted-foreground">
                      <span
                        className={`px-1.5 py-0.5 rounded font-medium ${
                          acc.origin === 'AUTO'
                            ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400'
                            : 'bg-secondary text-secondary-foreground'
                        }`}
                      >
                        {acc.origin === 'AUTO' ? 'Auto' : 'Manual'}
                      </span>
                      <span className="font-mono truncate">
                        {fmtNative(acc.current_balance, acc.currency, hideAmounts)}
                      </span>
                    </div>
                  </div>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <div className="text-right">
                    <div className="text-sm font-bold font-mono tabular-nums">
                      {fmtUsd(acc.current_balance_usdt, hideAmounts)}
                    </div>
                    <div className="text-xs text-primary">Editar</div>
                  </div>
                  <ChevronRight className="h-4 w-4 text-muted-foreground" aria-hidden="true" />
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {/* Edit Account Balance Sheet */}
      <FinanceSheetModal
        open={Boolean(editingAcc)}
        onClose={() => setEditingAcc(null)}
        title={editingAcc ? `Actualizar ${editingAcc.label}` : ''}
        subtitle={editingAcc ? `Moneda: ${editingAcc.currency}` : undefined}
      >
        {editingAcc && (
          <div className="space-y-4">
            <div>
              <label htmlFor="edit-acc-bal" className="block text-xs font-medium text-muted-foreground mb-1">
                Saldo actual ({editingAcc.currency})
              </label>
              <Input
                id="edit-acc-bal"
                type="number"
                step="any"
                inputMode="decimal"
                value={editBal}
                onChange={(e) => setEditBal(e.target.value)}
                className="h-12 font-mono text-lg font-bold"
              />
            </div>
            <Button
              type="button"
              disabled={savingEdit}
              onClick={() => void handleSaveBalance()}
              className="h-11 w-full rounded-xl text-sm font-semibold"
            >
              {savingEdit ? 'Guardando...' : 'Guardar saldo'}
            </Button>
          </div>
        )}
      </FinanceSheetModal>

      {/* Add Account Sheet */}
      <FinanceSheetModal
        open={addingAcc}
        onClose={() => setAddingAcc(false)}
        title="Nueva Cuenta o Billetera"
        subtitle="Efectivo físico, Binance puente, Kraken, Zelle, PayPal, etc."
      >
        <div className="space-y-3.5">
          <div>
            <label htmlFor="new-acc-label" className="block text-xs font-medium text-muted-foreground mb-1">
              Nombre
            </label>
            <Input
              id="new-acc-label"
              placeholder="Ej. Efectivo USD Físico, Zelle, Kraken"
              value={newLabel}
              onChange={(e) => setNewLabel(e.target.value)}
              className="h-11"
            />
          </div>
          <div className="grid grid-cols-2 gap-2.5">
            <div>
              <label htmlFor="new-acc-type" className="block text-xs font-medium text-muted-foreground mb-1">
                Tipo
              </label>
              <select
                id="new-acc-type"
                value={newType}
                onChange={(e) => setNewType(e.target.value as AccountType)}
                className="h-11 w-full rounded-xl border bg-background px-3 text-sm"
              >
                <option value="CASH">Efectivo Físico</option>
                <option value="WALLET">Wallet / Zelle / PayPal</option>
                <option value="CRYPTO">Crypto / Exchange</option>
                <option value="BANK">Banco</option>
              </select>
            </div>
            <div>
              <label htmlFor="new-acc-cur" className="block text-xs font-medium text-muted-foreground mb-1">
                Moneda
              </label>
              <select
                id="new-acc-cur"
                value={newCurrency}
                onChange={(e) => setNewCurrency(e.target.value)}
                className="h-11 w-full rounded-xl border bg-background px-3 text-sm"
              >
                <option value="USD">USD</option>
                <option value="USDT">USDT</option>
                <option value="VES">VES (Bs)</option>
                <option value="COP">COP</option>
              </select>
            </div>
          </div>
          <div>
            <label htmlFor="new-acc-bal" className="block text-xs font-medium text-muted-foreground mb-1">
              Saldo actual
            </label>
            <Input
              id="new-acc-bal"
              type="number"
              step="any"
              inputMode="decimal"
              value={newBalance}
              onChange={(e) => setNewBalance(e.target.value)}
              className="h-11 font-mono text-base font-bold"
            />
          </div>
          <Button
            type="button"
            disabled={savingNew}
            onClick={() => void handleCreateAccount()}
            className="h-11 w-full rounded-xl text-sm font-semibold"
          >
            {savingNew ? 'Agregando...' : 'Agregar cuenta'}
          </Button>
        </div>
      </FinanceSheetModal>
    </div>
  );
}
