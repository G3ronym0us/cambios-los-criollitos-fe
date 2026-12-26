'use client';

import { Camera } from 'lucide-react';
import { type FinanceSnapshot } from '@/services/financeService';
import { Button } from '@/components/ui/button';

interface SnapshotsTabProps {
  snapshots: FinanceSnapshot[];
  hideAmounts: boolean;
  savingSnapshot: boolean;
  onCreateSnapshot: () => void;
}

function fmtUsd(val: number, hide: boolean, signed = false): string {
  if (hide) return '•••••';
  const sign = signed ? (val >= 0 ? '+' : '-') : val < 0 ? '-' : '';
  return `${sign}$${Math.abs(val).toLocaleString('es-VE', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

export function SnapshotsTab({
  snapshots,
  hideAmounts,
  savingSnapshot,
  onCreateSnapshot,
}: SnapshotsTabProps) {
  const orderedAsc = [...snapshots].reverse();
  const maxAbs = Math.max(1, ...snapshots.map((s) => Math.abs(s.net_worth_usdt)));

  return (
    <div className="space-y-4">
      <div className="rounded-2xl border bg-card p-4 sm:p-5 shadow-sm space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-sm sm:text-base font-bold">Evolución del Patrimonio Neto</h2>
            <p className="text-xs text-muted-foreground mt-0.5">
              Guarda un corte al cierre del día o semana para medir si tu capital real crece.
            </p>
          </div>
          <Button
            type="button"
            size="sm"
            disabled={savingSnapshot}
            onClick={onCreateSnapshot}
            className="min-h-[44px] rounded-xl text-xs font-semibold"
          >
            <Camera className="mr-1.5 h-4 w-4" />
            {savingSnapshot ? 'Guardando...' : 'Guardar corte de hoy'}
          </Button>
        </div>

        {orderedAsc.length === 0 ? (
          <p className="py-6 text-center text-xs text-muted-foreground">
            Todavía no hay cortes guardados. Pulsa &ldquo;Guardar corte de hoy&rdquo; para fijar tu punto de partida.
          </p>
        ) : (
          <div className="space-y-3">
            {orderedAsc.map((s) => {
              const pct = Math.max(10, Math.round((Math.abs(s.net_worth_usdt) / maxAbs) * 100));
              const pos = s.net_worth_usdt >= 0;
              return (
                <div key={s.uuid} className="space-y-1">
                  <div className="flex items-center justify-between text-xs gap-2">
                    <span className="font-semibold truncate">{s.label}</span>
                    <span
                      className={`font-mono font-bold tabular-nums shrink-0 ${
                        pos ? 'text-emerald-600 dark:text-emerald-400' : 'text-rose-600 dark:text-rose-400'
                      }`}
                    >
                      {fmtUsd(s.net_worth_usdt, hideAmounts, true)}
                    </span>
                  </div>
                  <div className="h-3 w-full rounded-full bg-muted overflow-hidden">
                    <div
                      className={`h-full rounded-full transition-all ${pos ? 'bg-emerald-500' : 'bg-rose-500'}`}
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Snapshot Detail Cards */}
      <div className="space-y-2.5">
        {snapshots.map((s, idx) => {
          const older = snapshots[idx + 1];
          const delta = older ? s.net_worth_usdt - older.net_worth_usdt : null;
          return (
            <div key={s.uuid} className="rounded-2xl border bg-card p-4 shadow-sm space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <div className="text-sm font-bold truncate">{s.label}</div>
                  <div className="text-xs text-muted-foreground">
                    {new Date(s.snapshot_at).toLocaleString('es-VE', {
                      dateStyle: 'medium',
                      timeStyle: 'short',
                    })}
                  </div>
                </div>
                <span
                  className={`text-xs font-mono font-bold px-2.5 py-1 rounded-full shrink-0 ${
                    delta === null
                      ? 'bg-muted text-muted-foreground'
                      : delta >= 0
                      ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400'
                      : 'bg-rose-500/15 text-rose-600 dark:text-rose-400'
                  }`}
                >
                  {delta === null ? 'Corte base' : fmtUsd(delta, hideAmounts, true)}
                </span>
              </div>

              <div className="grid grid-cols-3 gap-2 text-xs pt-2.5 border-t">
                <div>
                  <div className="text-muted-foreground">Liquidez</div>
                  <div className="font-mono font-semibold">{fmtUsd(s.liquid_usdt, hideAmounts)}</div>
                </div>
                <div>
                  <div className="text-muted-foreground">Por Cobrar</div>
                  <div className="font-mono font-semibold text-emerald-600 dark:text-emerald-400">
                    {fmtUsd(s.receivables_usdt, hideAmounts)}
                  </div>
                </div>
                <div>
                  <div className="text-muted-foreground">Custodias</div>
                  <div className="font-mono font-semibold text-rose-600 dark:text-rose-400">
                    {hideAmounts ? '•••••' : `-${fmtUsd(s.liabilities_usdt, false)}`}
                  </div>
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
