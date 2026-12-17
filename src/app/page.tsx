"use client";

import React, { useState, useEffect, useCallback, useMemo } from 'react';
import Link from 'next/link';
import { AlertTriangle, ChevronRight, RefreshCw, Settings } from 'lucide-react';
import { useAuth } from '@/contexts/AuthContext';
import { useNotifications } from '@/contexts/NotificationContext';
import CurrencyCalculator from '../components/CurrencyCalculator';
import ManualRateDriftDrawer from '../components/ManualRateDriftDrawer';
import { Button } from '@/components/ui/button';
import Image from 'next/image';
import { EmptyState } from '@/components/shared/EmptyState';
import { LogoLoader } from '@/components/shared/LogoLoader';
import { ratesService } from '@/services/ratesService';
import { ExchangeRateResponse } from '@/types/currency';
import { Role } from '@/utils/enums';
import { getDriftedManualRates } from '@/utils/manualRateDrift';
import { cn } from '@/lib/utils';

const ExchangeRatesDashboard = () => {
  const { user } = useAuth();
  const { refresh: refreshNotifications } = useNotifications();
  const [rates, setRates] = useState<ExchangeRateResponse[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string>();
  const [driftDrawerOpen, setDriftDrawerOpen] = useState(false);

  const isPrivileged = user?.role === Role.MODERATOR || user?.role === Role.ROOT;

  const driftedManualRates = useMemo(
    () => (isPrivileged ? getDriftedManualRates(rates) : []),
    [isPrivileged, rates],
  );

  const hasCriticalDrift = driftedManualRates.some((item) => item.severity === 'critical');

  const fetchRates = useCallback(async () => {
    setLoading(true);
    setError(undefined);
    const result = await ratesService.getAllActiveRates();
    if (result.success && result.data) {
      setRates(result.data);
    } else {
      setError(result.error || 'Error al cargar las tasas de cambio');
    }
    setLoading(false);
  }, []);

  const handleManualRatesChanged = useCallback(async () => {
    await fetchRates();
    if (user?.role === Role.ROOT) {
      void refreshNotifications();
    }
  }, [fetchRates, refreshNotifications, user?.role]);

  // Cargar datos al iniciar
  useEffect(() => {
    fetchRates();
  }, [fetchRates]);

  return (
    <div className="min-h-screen bg-background">
      {/* Header compacto */}
      <header className="sticky top-0 z-10 border-b border-border bg-background/80 backdrop-blur-sm">
        <div className="mx-auto max-w-7xl px-3 py-2 sm:px-6 sm:py-4 lg:px-8">
          <div className="flex items-center justify-between gap-2 sm:gap-3">
            <div className="flex min-w-0 items-center gap-2.5 sm:gap-4">
              <Image
                src="/logo.svg"
                alt="Cambios Los Criollitos"
                width={40}
                height={40}
                className="h-8 w-8 shrink-0 sm:h-10 sm:w-10"
              />
              <div className="min-w-0">
                <h1 className="truncate text-base font-bold leading-tight text-foreground sm:text-xl lg:text-2xl">
                  Cambios Los Criollitos
                </h1>
                <p className="hidden text-xs text-muted-foreground sm:block sm:text-sm">
                  Tasas de cambio en tiempo real
                </p>
              </div>
            </div>

            <div className="flex shrink-0 items-center gap-1.5 sm:gap-3">
              {driftedManualRates.length > 0 && (
                <button
                  type="button"
                  onClick={() => setDriftDrawerOpen(true)}
                  title="Revisar precios manuales alejados"
                  aria-label={`Revisar ${driftedManualRates.length} ${driftedManualRates.length === 1 ? 'precio manual desfasado' : 'precios manuales desfasados'}`}
                  className={cn(
                    'inline-flex min-h-11 items-center gap-1.5 rounded-lg border px-2.5 py-2 text-xs font-semibold transition-colors sm:px-3 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2',
                    hasCriticalDrift
                      ? 'border-destructive/40 bg-destructive/10 text-destructive hover:bg-destructive/15'
                      : 'border-amber-500/40 bg-amber-500/15 text-amber-700 hover:bg-amber-500/20 dark:text-amber-400',
                  )}
                >
                  <span
                    aria-hidden
                    className={cn(
                      'h-2 w-2 rounded-full animate-pulse',
                      hasCriticalDrift ? 'bg-destructive' : 'bg-amber-500',
                    )}
                  />
                  <span className="tabular-nums">{driftedManualRates.length}</span>
                  <span className="hidden sm:inline">
                    {driftedManualRates.length === 1 ? 'desfasada' : 'desfasadas'}
                  </span>
                </button>
              )}

              <button
                onClick={fetchRates}
                disabled={loading}
                title="Actualizar tasas"
                aria-label="Actualizar tasas"
                className="flex min-h-11 min-w-11 items-center justify-center gap-2 rounded-lg bg-primary/10 p-2 text-primary transition-colors hover:bg-primary/15 disabled:opacity-50 sm:px-4 sm:py-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
              >
                <RefreshCw className={cn('h-5 w-5', loading && 'animate-spin')} aria-hidden />
                <span className="hidden font-medium sm:inline">
                  {loading ? 'Actualizando...' : 'Actualizar'}
                </span>
              </button>

              <Link
                href="/admin"
                title="Abrir administración"
                aria-label="Abrir administración"
                className="flex min-h-11 min-w-11 items-center justify-center gap-2 rounded-lg bg-secondary p-2 text-secondary-foreground transition-colors hover:bg-secondary/80 sm:px-4 sm:py-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
              >
                <Settings className="h-5 w-5" aria-hidden />
                <span className="hidden font-medium sm:inline">Admin</span>
              </Link>
            </div>
          </div>
        </div>
      </header>

      {/* Contenido principal - Solo calculadora */}
      <div className="mx-auto w-full max-w-7xl px-3 py-3 sm:px-6 sm:py-8 lg:px-8 lg:py-12">
        <div className="mx-auto max-w-4xl space-y-2.5 sm:space-y-4">
          {driftedManualRates.length > 0 && (
            <button
              type="button"
              onClick={() => setDriftDrawerOpen(true)}
              className={cn(
                'flex w-full items-center justify-between gap-3 rounded-xl border px-3.5 py-2.5 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2',
                hasCriticalDrift
                  ? 'border-destructive/35 bg-destructive/10 hover:bg-destructive/15'
                  : 'border-amber-500/35 bg-amber-500/10 hover:bg-amber-500/15',
              )}
            >
              <div className="flex min-w-0 items-center gap-2.5">
                <AlertTriangle
                  aria-hidden
                  className={cn(
                    'h-4 w-4 shrink-0',
                    hasCriticalDrift ? 'text-destructive' : 'text-amber-600 dark:text-amber-400',
                  )}
                />
                <span className="truncate text-xs font-medium text-foreground sm:text-sm">
                  {driftedManualRates.length}{' '}
                  {driftedManualRates.length === 1
                    ? 'precio manual alejado'
                    : 'precios manuales alejados'}{' '}
                  de Binance (
                  {driftedManualRates
                    .map((item) => `${item.fromCurrency}→${item.toCurrency}`)
                    .join(', ')}
                  )
                </span>
              </div>
              <span className="inline-flex shrink-0 items-center gap-0.5 text-xs font-semibold text-primary">
                Actualizar
                <ChevronRight className="h-3.5 w-3.5" aria-hidden />
              </span>
            </button>
          )}

          {loading && rates.length === 0 ? (
            <div className="flex min-h-64 items-center justify-center">
              <LogoLoader label="Cargando tasas..." />
            </div>
          ) : error && rates.length === 0 ? (
            <EmptyState
              icon={AlertTriangle}
              title="No se pudieron cargar las tasas"
              description={error}
              className="mx-auto w-full max-w-md"
              actions={
                <Button variant="outline" size="lg" onClick={fetchRates} className="min-h-11">
                  <RefreshCw className="h-4 w-4" aria-hidden />
                  Reintentar
                </Button>
              }
            />
          ) : (
            <CurrencyCalculator rates={rates} user={user} onRateUpdated={fetchRates} />
          )}
        </div>
      </div>

      {isPrivileged && (
        <ManualRateDriftDrawer
          open={driftDrawerOpen}
          onOpenChange={setDriftDrawerOpen}
          driftedRates={driftedManualRates}
          onRatesChanged={handleManualRatesChanged}
        />
      )}
    </div>
  );
};

export default ExchangeRatesDashboard;
