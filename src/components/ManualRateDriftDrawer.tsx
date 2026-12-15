'use client';

import React, { useEffect, useState } from 'react';
import { AlertTriangle, ArrowRight, Check, Pencil, RotateCcw } from 'lucide-react';
import { toast } from 'sonner';
import {
  SidePanel,
  SidePanelBody,
  SidePanelDescription,
  SidePanelHeader,
  SidePanelTitle,
} from '@/components/shared/SidePanel';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { adminService } from '@/services/adminService';
import type { DriftedManualRate } from '@/utils/manualRateDrift';
import { cn } from '@/lib/utils';

interface ManualRateDriftDrawerProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  driftedRates: DriftedManualRate[];
  onRatesChanged: () => Promise<void> | void;
}

function formatRate(value: number): string {
  return value.toLocaleString('es-ES', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 4,
  });
}

export default function ManualRateDriftDrawer({
  open,
  onOpenChange,
  driftedRates,
  onRatesChanged,
}: ManualRateDriftDrawerProps) {
  const [editingPairUuid, setEditingPairUuid] = useState<string | null>(null);
  const [customValue, setCustomValue] = useState<string>('');
  const [busyPairUuid, setBusyPairUuid] = useState<string | null>(null);
  const [syncingAll, setSyncingAll] = useState(false);
  const [pairError, setPairError] = useState<Record<string, string>>({});

  useEffect(() => {
    if (!open) {
      setEditingPairUuid(null);
      setCustomValue('');
      setPairError({});
    }
  }, [open]);

  const startEditing = (item: DriftedManualRate) => {
    setEditingPairUuid(item.currencyPairUuid);
    setCustomValue(String(item.automaticRate));
    setPairError((prev) => {
      const next = { ...prev };
      delete next[item.currencyPairUuid];
      return next;
    });
  };

  const cancelEditing = () => {
    setEditingPairUuid(null);
    setCustomValue('');
  };

  const handleSetManual = async (
    item: DriftedManualRate,
    nextRate: number,
    successLabel: string,
  ) => {
    if (!Number.isFinite(nextRate) || nextRate <= 0) {
      setPairError((prev) => ({
        ...prev,
        [item.currencyPairUuid]: 'Ingresa un número mayor a 0',
      }));
      return;
    }

    setBusyPairUuid(item.currencyPairUuid);
    setPairError((prev) => {
      const next = { ...prev };
      delete next[item.currencyPairUuid];
      return next;
    });

    const result = await adminService.setManualRate(item.currencyPairUuid, nextRate);
    setBusyPairUuid(null);

    if (!result.success) {
      const message = result.error || 'No se pudo actualizar la tasa manual';
      setPairError((prev) => ({ ...prev, [item.currencyPairUuid]: message }));
      toast.error(message);
      return;
    }

    if (editingPairUuid === item.currencyPairUuid) {
      setEditingPairUuid(null);
      setCustomValue('');
    }

    toast.success(successLabel);
    const remaining = driftedRates.length - 1;
    await onRatesChanged();
    if (remaining <= 0) {
      onOpenChange(false);
    }
  };

  const handleDisableManual = async (item: DriftedManualRate) => {
    setBusyPairUuid(item.currencyPairUuid);
    setPairError((prev) => {
      const next = { ...prev };
      delete next[item.currencyPairUuid];
      return next;
    });

    const result = await adminService.disableManualRate(item.currencyPairUuid);
    setBusyPairUuid(null);

    if (!result.success) {
      const message = result.error || 'No se pudo volver a modo automático';
      setPairError((prev) => ({ ...prev, [item.currencyPairUuid]: message }));
      toast.error(message);
      return;
    }

    if (editingPairUuid === item.currencyPairUuid) {
      setEditingPairUuid(null);
      setCustomValue('');
    }

    toast.success(`${item.fromCurrency} → ${item.toCurrency} volvió a modo automático`);
    const remaining = driftedRates.length - 1;
    await onRatesChanged();
    if (remaining <= 0) {
      onOpenChange(false);
    }
  };

  const handleSyncAll = async () => {
    if (driftedRates.length === 0) return;
    setSyncingAll(true);
    setPairError({});

    let succeeded = 0;
    const errors: Record<string, string> = {};

    for (const item of driftedRates) {
      const result = await adminService.setManualRate(
        item.currencyPairUuid,
        item.automaticRate,
      );
      if (result.success) {
        succeeded += 1;
      } else {
        errors[item.currencyPairUuid] = result.error || 'Error al actualizar';
      }
    }

    setSyncingAll(false);
    setPairError(errors);

    if (succeeded > 0) {
      await onRatesChanged();
    }

    const failedCount = Object.keys(errors).length;
    if (failedCount === 0) {
      toast.success(
        `${succeeded} ${succeeded === 1 ? 'precio manual igualado' : 'precios manuales igualados'} a Binance`,
      );
      onOpenChange(false);
    } else if (succeeded > 0) {
      toast.warning(`Se actualizaron ${succeeded}, pero ${failedCount} fallaron`);
    } else {
      toast.error('No se pudieron actualizar los precios manuales');
    }
  };

  const isGlobalBusy = syncingAll || busyPairUuid !== null;

  return (
    <SidePanel open={open} onOpenChange={onOpenChange}>
      <SidePanelHeader>
        <SidePanelTitle className="text-base font-semibold text-foreground">
          Precios manuales desfasados
        </SidePanelTitle>
        <SidePanelDescription className="mt-1 text-xs text-muted-foreground">
          Iguala al valor automático con un toque, escribe tu precio o vuelve a modo automático.
        </SidePanelDescription>
      </SidePanelHeader>

      {driftedRates.length > 1 && (
        <div className="flex shrink-0 items-center justify-between gap-2 border-b border-border bg-muted/40 px-4 py-2.5 sm:px-5">
          <span className="text-xs text-muted-foreground">
            {driftedRates.length} pares pendientes
          </span>
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={isGlobalBusy}
            onClick={handleSyncAll}
            className="h-8 border-primary/40 bg-primary/10 text-xs font-semibold text-primary hover:bg-primary/15 hover:text-primary"
          >
            {syncingAll ? 'Actualizando...' : 'Igualar todos a Binance'}
          </Button>
        </div>
      )}

      <SidePanelBody>
        {driftedRates.length === 0 ? (
          <div className="flex flex-col items-center justify-center gap-2 py-10 text-center">
            <div className="flex h-10 w-10 items-center justify-center rounded-full bg-emerald-500/15 text-emerald-600 dark:text-emerald-400">
              <Check className="h-5 w-5" aria-hidden />
            </div>
            <p className="text-sm font-medium text-foreground">
              Todos los precios manuales están al día
            </p>
          </div>
        ) : (
          driftedRates.map((item) => {
            const isEditing = editingPairUuid === item.currencyPairUuid;
            const isBusy = syncingAll || busyPairUuid === item.currencyPairUuid;
            const sign = item.diffPercentage > 0 ? '+' : '';
            const severityBadgeClass =
              item.severity === 'critical'
                ? 'border-destructive/30 bg-destructive/15 text-destructive'
                : 'border-amber-500/30 bg-amber-500/15 text-amber-700 dark:text-amber-400';

            return (
              <div
                key={item.currencyPairUuid}
                className="space-y-3 rounded-xl border border-border bg-card p-3.5"
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5 text-sm font-bold text-foreground">
                    <span>{item.fromCurrency}</span>
                    <ArrowRight className="h-3.5 w-3.5 text-muted-foreground" aria-hidden />
                    <span>{item.toCurrency}</span>
                  </div>
                  <span
                    className={cn(
                      'inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-xs font-semibold tabular-nums',
                      severityBadgeClass,
                    )}
                  >
                    <AlertTriangle className="h-3 w-3" aria-hidden />
                    {sign}
                    {item.diffPercentage.toFixed(2)}%
                  </span>
                </div>

                <div className="grid grid-cols-2 gap-2 text-xs">
                  <div className="rounded-lg border border-border bg-muted/40 px-2.5 py-1.5">
                    <p className="text-muted-foreground">Manual actual</p>
                    <p className="mt-0.5 text-sm font-bold tabular-nums text-foreground">
                      {formatRate(item.manualRate)}
                    </p>
                  </div>
                  <div className="rounded-lg border border-border bg-muted/40 px-2.5 py-1.5">
                    <p className="text-muted-foreground">Automático</p>
                    <p className="mt-0.5 text-sm font-bold tabular-nums text-primary">
                      {formatRate(item.automaticRate)}
                    </p>
                  </div>
                </div>

                {pairError[item.currencyPairUuid] && (
                  <p role="alert" className="text-xs text-destructive">
                    {pairError[item.currencyPairUuid]}
                  </p>
                )}

                {isEditing ? (
                  <div className="space-y-2 pt-0.5">
                    <div className="flex items-center gap-2">
                      <Input
                        type="number"
                        inputMode="decimal"
                        step="0.0001"
                        min="0"
                        value={customValue}
                        disabled={isBusy}
                        aria-label={`Nuevo precio manual para ${item.fromCurrency}/${item.toCurrency}`}
                        onChange={(e) => setCustomValue(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') {
                            e.preventDefault();
                            handleSetManual(
                              item,
                              parseFloat(customValue),
                              `${item.fromCurrency} → ${item.toCurrency} actualizado a ${customValue}`,
                            );
                          } else if (e.key === 'Escape') {
                            cancelEditing();
                          }
                        }}
                        className="h-10 font-semibold tabular-nums"
                        autoFocus
                      />
                      <Button
                        type="button"
                        disabled={isBusy}
                        onClick={() =>
                          handleSetManual(
                            item,
                            parseFloat(customValue),
                            `${item.fromCurrency} → ${item.toCurrency} actualizado a ${customValue}`,
                          )
                        }
                        className="h-10 shrink-0"
                      >
                        {isBusy ? 'Guardando...' : 'Guardar'}
                      </Button>
                    </div>
                    <div className="flex items-center justify-between text-xs">
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => handleDisableManual(item)}
                        className="text-muted-foreground underline underline-offset-2 transition-colors hover:text-foreground disabled:opacity-50"
                      >
                        Volver a modo automático
                      </button>
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={cancelEditing}
                        className="text-muted-foreground transition-colors hover:text-foreground disabled:opacity-50"
                      >
                        Cancelar
                      </button>
                    </div>
                  </div>
                ) : (
                  <div className="flex items-center gap-2">
                    <Button
                      type="button"
                      size="sm"
                      disabled={isGlobalBusy}
                      onClick={() =>
                        handleSetManual(
                          item,
                          item.automaticRate,
                          `${item.fromCurrency} → ${item.toCurrency} igualado a ${formatRate(item.automaticRate)}`,
                        )
                      }
                      className="min-h-9 flex-1 text-xs font-semibold tabular-nums"
                    >
                      {isBusy ? 'Guardando...' : `Igualar a ${formatRate(item.automaticRate)}`}
                    </Button>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      disabled={isGlobalBusy}
                      onClick={() => startEditing(item)}
                      className="min-h-9 text-xs"
                    >
                      <Pencil className="h-3.5 w-3.5" aria-hidden />
                      Escribir
                    </Button>
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      disabled={isGlobalBusy}
                      onClick={() => handleDisableManual(item)}
                      title="Desactivar modo manual y volver a automático"
                      aria-label={`Volver ${item.fromCurrency}/${item.toCurrency} a automático`}
                      className="min-h-9 px-2.5 text-xs text-muted-foreground hover:text-foreground"
                    >
                      <RotateCcw className="h-3.5 w-3.5" aria-hidden />
                      Auto
                    </Button>
                  </div>
                )}
              </div>
            );
          })
        )}
      </SidePanelBody>
    </SidePanel>
  );
}
