'use client';

import { useState } from 'react';
import { toast } from 'sonner';
import { Plus, Trash2 } from 'lucide-react';
import {
  financeService,
  type FinanceObligation,
  type ObligationCurrency,
  type ObligationSide,
} from '@/services/financeService';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { FinanceSheetModal } from './FinanceSheetModal';

interface ObligationsTabProps {
  obligations: FinanceObligation[];
  hideAmounts: boolean;
  onRefresh: () => void;
}

function fmtUsd(val: number, hide: boolean): string {
  if (hide) return '•••••';
  return `$${Math.abs(val).toLocaleString('es-VE', {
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

export function ObligationsTab({ obligations, hideAmounts, onRefresh }: ObligationsTabProps) {
  const [filter, setFilter] = useState<'ALL' | ObligationSide>('ALL');

  // Adjust sheet
  const [adjTarget, setAdjTarget] = useState<FinanceObligation | null>(null);
  const [adjMode, setAdjMode] = useState<'SUB' | 'ADD'>('SUB');
  const [adjAmt, setAdjAmt] = useState('');
  const [adjNote, setAdjNote] = useState('');
  const [savingAdj, setSavingAdj] = useState(false);

  // New obligation sheet
  const [creating, setCreating] = useState(false);
  const [newSide, setNewSide] = useState<ObligationSide>('LIABILITY');
  const [newPerson, setNewPerson] = useState('');
  const [newCur, setNewCur] = useState<ObligationCurrency>('USDT');
  const [newAmt, setNewAmt] = useState('');
  const [newNote, setNewNote] = useState('');
  const [savingNew, setSavingNew] = useState(false);

  const visible = obligations.filter((o) => filter === 'ALL' || o.side === filter);

  const handleToggleActive = async (ob: FinanceObligation) => {
    const res = await financeService.updateObligation(ob.uuid, { is_active: !ob.is_active });
    if (!res.success) {
      toast.error(res.error || 'No se pudo actualizar');
      return;
    }
    onRefresh();
  };

  const handleApplyAdjust = async () => {
    if (!adjTarget) return;
    const val = parseFloat(adjAmt);
    if (isNaN(val) || val <= 0) {
      toast.error('Ingresa un monto mayor a 0');
      return;
    }
    const delta = adjMode === 'SUB' ? -val : val;
    setSavingAdj(true);
    const res = await financeService.adjustObligation(adjTarget.uuid, {
      delta,
      note: adjNote.trim() || undefined,
    });
    setSavingAdj(false);
    if (!res.success) {
      toast.error(res.error || 'Error aplicando ajuste');
      return;
    }
    toast.success(`Saldo de ${adjTarget.person_name} actualizado`);
    setAdjTarget(null);
    setAdjAmt('');
    setAdjNote('');
    onRefresh();
  };

  const handleCreate = async () => {
    const val = parseFloat(newAmt);
    if (!newPerson.trim() || isNaN(val) || val < 0) {
      toast.error('Ingresa nombre y monto válido');
      return;
    }
    setSavingNew(true);
    const res = await financeService.createObligation({
      side: newSide,
      person_name: newPerson.trim(),
      currency: newCur,
      amount: val,
      notes: newNote.trim() || undefined,
    });
    setSavingNew(false);
    if (!res.success) {
      toast.error(res.error || 'Error creando registro');
      return;
    }
    toast.success(`${newPerson.trim()} agregado`);
    setNewPerson('');
    setNewAmt('');
    setNewNote('');
    setCreating(false);
    onRefresh();
  };

  const handleDelete = async (ob: FinanceObligation) => {
    const res = await financeService.deleteObligation(ob.uuid);
    if (!res.success) {
      toast.error(res.error || 'No se pudo eliminar');
      return;
    }
    toast.success(`${ob.person_name} eliminado`);
    onRefresh();
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="inline-flex rounded-xl border bg-card p-1 text-xs gap-1">
          {(
            [
              ['ALL', 'Todos'],
              ['LIABILITY', 'Custodias / Debo'],
              ['RECEIVABLE', 'Por Cobrar'],
            ] as const
          ).map(([val, lbl]) => (
            <button
              key={val}
              type="button"
              onClick={() => setFilter(val)}
              className={`min-h-[36px] rounded-lg px-3 font-semibold transition ${
                filter === val
                  ? 'bg-primary text-primary-foreground'
                  : 'text-muted-foreground hover:text-foreground'
              }`}
            >
              {lbl}
            </button>
          ))}
        </div>

        <Button
          type="button"
          size="sm"
          onClick={() => setCreating(true)}
          className="min-h-[44px] rounded-xl text-xs font-semibold"
        >
          <Plus className="mr-1.5 h-4 w-4" />
          Nuevo Tercero
        </Button>
      </div>

      {visible.length === 0 ? (
        <div className="rounded-2xl border bg-card p-8 text-center text-xs text-muted-foreground">
          No hay registros en esta vista. Usa &ldquo;Nuevo Tercero&rdquo; para agregar una custodia o cuenta por cobrar.
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
          {visible.map((ob) => {
            const isRec = ob.side === 'RECEIVABLE';
            return (
              <div
                key={ob.uuid}
                className={`rounded-2xl border bg-card p-4 shadow-sm flex flex-col justify-between gap-3 ${
                  ob.is_active ? '' : 'opacity-50'
                }`}
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span
                        className={`text-xs px-2 py-0.5 rounded-full font-semibold ${
                          isRec
                            ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400'
                            : 'bg-rose-500/15 text-rose-600 dark:text-rose-400'
                        }`}
                      >
                        {isRec ? 'Por Cobrar' : 'Custodia / Debo'}
                      </span>
                      <span className="text-xs font-mono text-muted-foreground">{ob.currency}</span>
                    </div>
                    <div className="text-base font-bold mt-1.5 truncate">{ob.person_name}</div>
                    {ob.notes && <div className="text-xs text-muted-foreground mt-0.5">{ob.notes}</div>}
                    {ob.currency === 'USD_BCV' && ob.ves_equivalent != null && !hideAmounts && (
                      <div className="text-xs font-mono text-muted-foreground mt-1">
                        ≈ {ob.ves_equivalent.toLocaleString('es-VE', { maximumFractionDigits: 2 })} Bs (BCV)
                      </div>
                    )}
                  </div>

                  <div className="text-right shrink-0">
                    <div className="text-base font-extrabold font-mono tabular-nums">
                      {fmtNative(ob.amount, ob.currency, hideAmounts)}
                    </div>
                    <div className="text-xs font-mono text-muted-foreground">
                      ≈ {fmtUsd(ob.amount_usdt, hideAmounts)} USDT
                    </div>
                  </div>
                </div>

                {ob.recent_adjustments.length > 0 && (
                  <div className="rounded-xl bg-muted/40 px-3 py-2 text-[11px] text-muted-foreground space-y-0.5">
                    {ob.recent_adjustments.slice(0, 2).map((a) => (
                      <div key={a.uuid} className="flex items-center justify-between gap-2">
                        <span className="truncate">{a.note || 'Ajuste'}</span>
                        <span className="font-mono shrink-0">
                          {a.delta >= 0 ? '+' : ''}
                          {a.delta.toLocaleString('es-VE', { maximumFractionDigits: 2 })}
                        </span>
                      </div>
                    ))}
                  </div>
                )}

                <div className="flex items-center justify-between gap-2 pt-3 border-t">
                  <label className="flex items-center gap-2 text-xs text-muted-foreground cursor-pointer min-h-[40px]">
                    <input
                      type="checkbox"
                      checked={ob.is_active}
                      onChange={() => void handleToggleActive(ob)}
                      className="h-4 w-4 accent-primary"
                    />
                    Incluir en balance
                  </label>
                  <div className="flex items-center gap-1.5">
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      onClick={() => {
                        setAdjTarget(ob);
                        setAdjMode('SUB');
                        setAdjAmt('');
                        setAdjNote('');
                      }}
                      className="min-h-[40px] rounded-xl text-xs font-semibold"
                    >
                      Abonar / Ajustar
                    </Button>
                    <button
                      type="button"
                      aria-label={`Eliminar ${ob.person_name}`}
                      onClick={() => void handleDelete(ob)}
                      className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl text-muted-foreground hover:text-destructive hover:bg-destructive/10 transition"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Adjust Sheet */}
      <FinanceSheetModal
        open={Boolean(adjTarget)}
        onClose={() => setAdjTarget(null)}
        title={adjTarget ? `Ajustar · ${adjTarget.person_name}` : ''}
        subtitle={
          adjTarget
            ? `Saldo actual: ${fmtNative(adjTarget.amount, adjTarget.currency, false)}`
            : undefined
        }
      >
        {adjTarget && (
          <div className="space-y-3.5">
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setAdjMode('SUB')}
                className={`min-h-[44px] rounded-xl border px-3 text-xs font-semibold ${
                  adjMode === 'SUB'
                    ? 'border-primary bg-primary/15 text-primary'
                    : 'border-border bg-background text-muted-foreground'
                }`}
              >
                Reducir (Entregué / Pagó)
              </button>
              <button
                type="button"
                onClick={() => setAdjMode('ADD')}
                className={`min-h-[44px] rounded-xl border px-3 text-xs font-semibold ${
                  adjMode === 'ADD'
                    ? 'border-primary bg-primary/15 text-primary'
                    : 'border-border bg-background text-muted-foreground'
                }`}
              >
                Aumentar saldo
              </button>
            </div>
            <div>
              <label htmlFor="adj-amt" className="block text-xs font-medium text-muted-foreground mb-1">
                Monto ({adjTarget.currency})
              </label>
              <Input
                id="adj-amt"
                type="number"
                step="any"
                inputMode="decimal"
                placeholder="0.00"
                value={adjAmt}
                onChange={(e) => setAdjAmt(e.target.value)}
                className="h-12 font-mono text-lg font-bold"
              />
            </div>
            <div>
              <label htmlFor="adj-note" className="block text-xs font-medium text-muted-foreground mb-1">
                Nota (opcional)
              </label>
              <Input
                id="adj-note"
                placeholder="Ej. Entrega en efectivo / Binance Pay / Pago Móvil"
                value={adjNote}
                onChange={(e) => setAdjNote(e.target.value)}
                className="h-11"
              />
            </div>
            <Button
              type="button"
              disabled={savingAdj}
              onClick={() => void handleApplyAdjust()}
              className="h-11 w-full rounded-xl text-sm font-semibold"
            >
              {savingAdj ? 'Aplicando...' : 'Aplicar movimiento'}
            </Button>
          </div>
        )}
      </FinanceSheetModal>

      {/* New Obligation Sheet */}
      <FinanceSheetModal
        open={creating}
        onClose={() => setCreating(false)}
        title="Nuevo Tercero (Custodia / Por Cobrar)"
        subtitle="Soporta USDT, USD físico, USD a BCV (recalcula en vivo), COP y Bs"
      >
        <div className="space-y-3.5">
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => setNewSide('LIABILITY')}
              className={`min-h-[44px] rounded-xl border px-3 text-xs font-semibold ${
                newSide === 'LIABILITY'
                  ? 'border-primary bg-primary/15 text-primary'
                  : 'border-border bg-background text-muted-foreground'
              }`}
            >
              Custodia / Debo
            </button>
            <button
              type="button"
              onClick={() => setNewSide('RECEIVABLE')}
              className={`min-h-[44px] rounded-xl border px-3 text-xs font-semibold ${
                newSide === 'RECEIVABLE'
                  ? 'border-primary bg-primary/15 text-primary'
                  : 'border-border bg-background text-muted-foreground'
              }`}
            >
              Por Cobrar (Me debe)
            </button>
          </div>
          <div>
            <label htmlFor="nob-person" className="block text-xs font-medium text-muted-foreground mb-1">
              Persona
            </label>
            <Input
              id="nob-person"
              placeholder="Ej. Héctor, Brayan, Alberto, Fabiola, Dionis"
              value={newPerson}
              onChange={(e) => setNewPerson(e.target.value)}
              className="h-11"
            />
          </div>
          <div className="grid grid-cols-2 gap-2.5">
            <div>
              <label htmlFor="nob-cur" className="block text-xs font-medium text-muted-foreground mb-1">
                Moneda
              </label>
              <select
                id="nob-cur"
                value={newCur}
                onChange={(e) => setNewCur(e.target.value as ObligationCurrency)}
                className="h-11 w-full rounded-xl border bg-background px-3 text-sm"
              >
                <option value="USDT">USDT</option>
                <option value="USD">USD Físico</option>
                <option value="USD_BCV">USD a tasa BCV</option>
                <option value="COP">COP (Pesos)</option>
                <option value="VES">VES (Bolívares)</option>
              </select>
            </div>
            <div>
              <label htmlFor="nob-amt" className="block text-xs font-medium text-muted-foreground mb-1">
                Monto
              </label>
              <Input
                id="nob-amt"
                type="number"
                step="any"
                inputMode="decimal"
                placeholder="0.00"
                value={newAmt}
                onChange={(e) => setNewAmt(e.target.value)}
                className="h-11 font-mono font-bold"
              />
            </div>
          </div>
          <div>
            <label htmlFor="nob-note" className="block text-xs font-medium text-muted-foreground mb-1">
              Nota
            </label>
            <Input
              id="nob-note"
              placeholder="Motivo o referencia"
              value={newNote}
              onChange={(e) => setNewNote(e.target.value)}
              className="h-11"
            />
          </div>
          <Button
            type="button"
            disabled={savingNew}
            onClick={() => void handleCreate()}
            className="h-11 w-full rounded-xl text-sm font-semibold"
          >
            {savingNew ? 'Guardando...' : 'Guardar tercero'}
          </Button>
        </div>
      </FinanceSheetModal>
    </div>
  );
}
