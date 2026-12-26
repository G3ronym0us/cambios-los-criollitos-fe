'use client';

import { useState } from 'react';
import { toast } from 'sonner';
import {
  financeService,
  type BalanceSheetRates,
  type FinanceObligation,
  type ObligationCurrency,
  type QuickEntryKind,
} from '@/services/financeService';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { FinanceSheetModal } from './FinanceSheetModal';

interface QuickEntrySheetProps {
  open: boolean;
  onClose: () => void;
  rates: BalanceSheetRates;
  obligations: FinanceObligation[];
  onSaved: () => void;
}

const KIND_OPTIONS: Array<{ kind: QuickEntryKind; label: string; defaultCur: ObligationCurrency; defaultPct: string }> = [
  { kind: 'EXCHANGE_COL', label: 'Cambio Colombia (4%)', defaultCur: 'COP', defaultPct: '4' },
  { kind: 'EXPENSE_PERSONAL', label: 'Gasto Personal', defaultCur: 'VES', defaultPct: '0' },
  { kind: 'EXCHANGE_OTHER', label: 'Otro Cambio (%)', defaultCur: 'USD', defaultPct: '3' },
  { kind: 'CUSTODY', label: 'Custodia / Préstamo', defaultCur: 'USDT', defaultPct: '0' },
];

function previewUsdt(amount: number, currency: ObligationCurrency, rates: BalanceSheetRates): number {
  if (!amount || amount <= 0) return 0;
  if (currency === 'VES') return rates.ves_per_usdt ? amount / rates.ves_per_usdt : 0;
  if (currency === 'COP') return rates.cop_per_usdt ? amount / rates.cop_per_usdt : 0;
  if (currency === 'USD_BCV') {
    if (!rates.bcv_ves_per_usd || !rates.ves_per_usdt) return 0;
    return (amount * rates.bcv_ves_per_usd) / rates.ves_per_usdt;
  }
  return amount;
}

export function QuickEntrySheet({
  open,
  onClose,
  rates,
  obligations,
  onSaved,
}: QuickEntrySheetProps) {
  const [kind, setKind] = useState<QuickEntryKind>('EXCHANGE_COL');
  const [currency, setCurrency] = useState<ObligationCurrency>('COP');
  const [amount, setAmount] = useState('');
  const [myPct, setMyPct] = useState('4');
  const [category, setCategory] = useState('');
  const [description, setDescription] = useState('');
  const [obligationUuid, setObligationUuid] = useState('');
  const [obligationDir, setObligationDir] = useState<'SUB' | 'ADD'>('SUB');
  const [saving, setSaving] = useState(false);

  const numAmt = parseFloat(amount) || 0;
  const numPct = parseFloat(myPct) || 0;
  const volUsdt = previewUsdt(numAmt, currency, rates);
  const myProfit = kind === 'EXCHANGE_COL' || kind === 'EXCHANGE_OTHER' ? volUsdt * (numPct / 100) : 0;
  const dionisProfit = kind === 'EXCHANGE_COL' ? volUsdt * 0.04 : 0;

  const chips =
    currency === 'COP'
      ? [50000, 100000, 200000, 500000]
      : currency === 'VES'
      ? [5000, 10000, 20000, 50000]
      : [10, 20, 50, 100];

  const handleKindChange = (opt: (typeof KIND_OPTIONS)[number]) => {
    setKind(opt.kind);
    setCurrency(opt.defaultCur);
    setMyPct(opt.defaultPct);
  };

  const handleSave = async () => {
    if (numAmt <= 0) {
      toast.error('Ingresa un monto mayor a 0');
      return;
    }
    setSaving(true);
    const res = await financeService.createQuickEntry({
      kind,
      currency,
      amount: numAmt,
      my_profit_pct: kind === 'EXCHANGE_COL' || kind === 'EXCHANGE_OTHER' ? numPct : 0,
      partner_profit_pct: kind === 'EXCHANGE_COL' ? 4 : 0,
      category: category.trim() || undefined,
      description: description.trim() || undefined,
      obligation_uuid: kind === 'CUSTODY' && obligationUuid ? obligationUuid : undefined,
      obligation_direction: kind === 'CUSTODY' ? obligationDir : undefined,
    });
    setSaving(false);
    if (!res.success || !res.data) {
      toast.error(res.error || 'No se pudo guardar el registro');
      return;
    }
    if (kind === 'EXCHANGE_COL' || kind === 'EXCHANGE_OTHER') {
      toast.success(`Cambio guardado · Tu ganancia: +$${res.data.my_profit_usdt.toFixed(2)} USDT`);
    } else if (kind === 'EXPENSE_PERSONAL') {
      toast.success(`Gasto personal registrado (-$${res.data.volume_usdt.toFixed(2)} USDT)`);
    } else {
      toast.success('Movimiento de custodia registrado');
    }
    setAmount('');
    setDescription('');
    setCategory('');
    onClose();
    onSaved();
  };

  return (
    <FinanceSheetModal
      open={open}
      onClose={onClose}
      title="Registrar movimiento de hoy"
      subtitle="Separa automáticamente cambios, tu ganancia neta, gastos y custodias"
    >
      <div className="space-y-3.5">
        {/* Kind Selector */}
        <div className="grid grid-cols-2 gap-2">
          {KIND_OPTIONS.map((opt) => {
            const active = kind === opt.kind;
            return (
              <button
                key={opt.kind}
                type="button"
                onClick={() => handleKindChange(opt)}
                className={`min-h-[44px] rounded-xl border px-3 py-2 text-xs font-semibold transition ${
                  active
                    ? 'border-primary bg-primary/15 text-primary'
                    : 'border-border bg-background text-muted-foreground hover:text-foreground'
                }`}
              >
                {opt.label}
              </button>
            );
          })}
        </div>

        {/* Currency + Amount */}
        <div className="grid grid-cols-2 gap-2.5">
          <div>
            <label htmlFor="qe-currency" className="block text-xs font-medium text-muted-foreground mb-1">
              Moneda
            </label>
            <select
              id="qe-currency"
              value={currency}
              onChange={(e) => setCurrency(e.target.value as ObligationCurrency)}
              className="h-11 w-full rounded-xl border bg-background px-3 text-sm"
            >
              <option value="COP">COP (Pesos)</option>
              <option value="VES">VES (Bolívares)</option>
              <option value="USDT">USDT</option>
              <option value="USD">USD Físico</option>
              <option value="USD_BCV">USD a BCV</option>
            </select>
          </div>
          <div>
            <label htmlFor="qe-amount" className="block text-xs font-medium text-muted-foreground mb-1">
              Monto
            </label>
            <Input
              id="qe-amount"
              type="number"
              step="any"
              inputMode="decimal"
              placeholder="0"
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              className="h-11 font-mono text-base font-bold"
            />
          </div>
        </div>

        {/* Quick Preset Chips */}
        <div className="flex flex-wrap gap-1.5">
          {chips.map((v) => (
            <button
              key={v}
              type="button"
              onClick={() => setAmount(String(v))}
              className="min-h-[36px] rounded-lg border bg-background px-3 text-xs font-mono hover:border-primary transition"
            >
              {currency === 'COP' ? `${v / 1000}k` : v.toLocaleString('es-VE')}
            </button>
          ))}
        </div>

        {/* Profit % for Exchange */}
        {(kind === 'EXCHANGE_COL' || kind === 'EXCHANGE_OTHER') && (
          <div>
            <label htmlFor="qe-pct" className="block text-xs font-medium text-muted-foreground mb-1">
              Tu porcentaje de ganancia (%)
            </label>
            <Input
              id="qe-pct"
              type="number"
              step="0.5"
              inputMode="decimal"
              value={myPct}
              onChange={(e) => setMyPct(e.target.value)}
              className="h-11 font-mono"
            />
          </div>
        )}

        {/* Custody Obligation Link */}
        {kind === 'CUSTODY' && obligations.length > 0 && (
          <div className="space-y-2">
            <label htmlFor="qe-ob" className="block text-xs font-medium text-muted-foreground">
              Vincular a tercero (ajusta saldo automáticamente)
            </label>
            <select
              id="qe-ob"
              value={obligationUuid}
              onChange={(e) => {
                const u = e.target.value;
                setObligationUuid(u);
                const found = obligations.find((o) => o.uuid === u);
                if (found) setCurrency(found.currency);
              }}
              className="h-11 w-full rounded-xl border bg-background px-3 text-sm"
            >
              <option value="">Sin vincular (solo movimiento)</option>
              {obligations.map((o) => (
                <option key={o.uuid} value={o.uuid}>
                  {o.person_name} ({o.side === 'LIABILITY' ? 'Custodia' : 'Por cobrar'} · {o.amount} {o.currency})
                </option>
              ))}
            </select>
            {obligationUuid && (
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setObligationDir('SUB')}
                  className={`min-h-[44px] rounded-xl border px-2 text-xs font-semibold ${
                    obligationDir === 'SUB'
                      ? 'border-primary bg-primary/15 text-primary'
                      : 'border-border bg-background text-muted-foreground'
                  }`}
                >
                  Reducir saldo (Entregué/Pagó)
                </button>
                <button
                  type="button"
                  onClick={() => setObligationDir('ADD')}
                  className={`min-h-[44px] rounded-xl border px-2 text-xs font-semibold ${
                    obligationDir === 'ADD'
                      ? 'border-primary bg-primary/15 text-primary'
                      : 'border-border bg-background text-muted-foreground'
                  }`}
                >
                  Aumentar saldo
                </button>
              </div>
            )}
          </div>
        )}

        {/* Live Calculation Preview */}
        <div className="rounded-xl border bg-muted/40 p-3 text-xs space-y-1">
          {kind === 'EXCHANGE_COL' && (
            <>
              <div className="flex justify-between">
                <span className="text-muted-foreground">Volumen equiv.:</span>
                <span className="font-mono font-semibold">${volUsdt.toFixed(2)} USDT</span>
              </div>
              <div className="flex justify-between">
                <span className="text-muted-foreground">Parte Dionis (4%):</span>
                <span className="font-mono">${dionisProfit.toFixed(2)} USDT</span>
              </div>
              <div className="flex justify-between font-bold text-emerald-600 dark:text-emerald-400">
                <span>Tu ganancia neta ({numPct}%):</span>
                <span className="font-mono">+${myProfit.toFixed(2)} USDT</span>
              </div>
            </>
          )}
          {kind === 'EXCHANGE_OTHER' && (
            <div className="flex justify-between font-bold text-emerald-600 dark:text-emerald-400">
              <span>Tu ganancia neta ({numPct}%):</span>
              <span className="font-mono">+${myProfit.toFixed(2)} USDT</span>
            </div>
          )}
          {kind === 'EXPENSE_PERSONAL' && (
            <div className="flex justify-between font-bold text-rose-600 dark:text-rose-400">
              <span>Impacto en gastos personales:</span>
              <span className="font-mono">-${volUsdt.toFixed(2)} USDT</span>
            </div>
          )}
          {kind === 'CUSTODY' && (
            <div className="text-muted-foreground">
              Neutro en P&amp;L semanal · Equiv. <strong className="font-mono text-foreground">${volUsdt.toFixed(2)} USDT</strong>
            </div>
          )}
        </div>

        {/* Category + Description */}
        {kind === 'EXPENSE_PERSONAL' && (
          <div>
            <label htmlFor="qe-cat" className="block text-xs font-medium text-muted-foreground mb-1">
              Categoría
            </label>
            <Input
              id="qe-cat"
              placeholder="Ej. Comida, Gasolina, Casa, Salud"
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              className="h-11"
            />
          </div>
        )}
        <div>
          <label htmlFor="qe-desc" className="block text-xs font-medium text-muted-foreground mb-1">
            Descripción (opcional)
          </label>
          <Input
            id="qe-desc"
            placeholder="Detalle o referencia rápida"
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            className="h-11"
          />
        </div>

        <Button
          type="button"
          disabled={saving}
          onClick={() => void handleSave()}
          className="h-11 w-full rounded-xl text-sm font-semibold"
        >
          {saving ? 'Guardando...' : 'Guardar registro'}
        </Button>
      </div>
    </FinanceSheetModal>
  );
}
