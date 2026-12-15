'use client';

import { useRef, useState } from 'react';
import { History, RotateCcw, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Drawer, DrawerContent, DrawerTitle } from '@/components/ui/drawer';
import { RangeCalendar } from '@/components/shared/RangeCalendar';
import { useDismiss } from '@/hooks/useDismiss';
import { useIsMobile } from '@/hooks/useIsMobile';
import { localDateTimeToIso, type useHistoricalRate } from '@/hooks/useHistoricalRate';
import { shortDay, toISO } from '@/lib/dateRange';
import { cn } from '@/lib/utils';

function currentTimeHHMM(): string {
  const now = new Date();
  const hh = String(now.getHours()).padStart(2, '0');
  const mm = String(now.getMinutes()).padStart(2, '0');
  return `${hh}:${mm}`;
}

function daysAgoISO(days: number): string {
  const d = new Date();
  d.setDate(d.getDate() - days);
  return toISO(d);
}

function dateAndTimeFromIso(iso: string): { date: string; time: string } {
  const d = new Date(iso);
  return {
    date: toISO(d),
    time: `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`,
  };
}

const QUICK_DAYS = [
  { label: 'Hoy', daysAgo: 0 },
  { label: 'Ayer', daysAgo: 1 },
  { label: 'Hace 7 días', daysAgo: 7 },
];

export default function HistoricalRateControl({
  history,
}: {
  history: ReturnType<typeof useHistoricalRate>;
}) {
  const isMobile = useIsMobile();
  const containerRef = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);
  const [date, setDate] = useState(() => toISO(new Date()));
  const [time, setTime] = useState(() => currentTimeHHMM());
  const [calendarKey, setCalendarKey] = useState(0);

  useDismiss(containerRef, open && !isMobile, () => setOpen(false));

  const formatDate = (value: string) =>
    new Date(value).toLocaleString('es-ES', { dateStyle: 'short', timeStyle: 'short' });

  const openPicker = () => {
    if (history.at) {
      const parsed = dateAndTimeFromIso(history.at);
      setDate(parsed.date);
      setTime(parsed.time);
    } else {
      setDate(toISO(new Date()));
      setTime(currentTimeHHMM());
    }
    setCalendarKey((k) => k + 1);
    setOpen(true);
  };

  const togglePicker = () => (open ? setOpen(false) : openPicker());

  const handlePreset = (daysAgo: number) => {
    setDate(daysAgoISO(daysAgo));
    setCalendarKey((k) => k + 1);
  };

  const handleSubmit = (event: React.FormEvent) => {
    event.preventDefault();
    const combined = `${date}T${time}`;
    let isValid = false;
    try {
      localDateTimeToIso(combined);
      isValid = true;
    } catch {
      isValid = false;
    }
    history.load(combined);
    if (isValid) {
      setOpen(false);
    }
  };

  const handleReset = () => {
    history.reset();
    setOpen(false);
  };

  const pickerPanel = (
    <form noValidate onSubmit={handleSubmit} className="flex flex-col gap-3">
      <div className="flex flex-wrap gap-1.5">
        {QUICK_DAYS.map((preset) => {
          const target = daysAgoISO(preset.daysAgo);
          const active = date === target;
          return (
            <button
              key={preset.label}
              type="button"
              onClick={() => handlePreset(preset.daysAgo)}
              className={cn(
                'rounded-full px-2.5 py-1 text-xs font-semibold transition-colors',
                active
                  ? 'bg-primary/15 text-primary'
                  : 'bg-muted text-muted-foreground hover:bg-muted/70',
              )}
            >
              {preset.label}
            </button>
          );
        })}
      </div>

      <RangeCalendar
        key={calendarKey}
        mode="single"
        value={{ from: date, to: date }}
        onChange={(range) => {
          if (range.from) setDate(range.from);
        }}
      />

      <div className="flex items-center justify-between gap-3 rounded-lg border border-border bg-muted/40 px-3 py-2">
        <label htmlFor="historical-time" className="text-xs font-medium text-foreground">
          Hora local
        </label>
        <input
          id="historical-time"
          type="time"
          value={time}
          onChange={(e) => setTime(e.target.value)}
          className="min-h-9 rounded-md border border-input bg-card px-2.5 py-1 text-sm font-semibold tabular-nums text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        />
      </div>

      {history.error && (
        <p
          role="alert"
          className="rounded-lg border border-destructive/30 bg-destructive/10 px-3 py-2 text-xs text-destructive"
        >
          {history.error}
        </p>
      )}

      <div className="flex items-center justify-between gap-2 border-t border-border pt-2.5">
        {history.at ? (
          <Button type="button" variant="outline" size="sm" onClick={handleReset} className="h-9">
            <RotateCcw className="h-3.5 w-3.5" aria-hidden />
            Tasa actual
          </Button>
        ) : (
          <span className="text-xs text-muted-foreground">
            {date ? `${shortDay(date)}, ${time}` : 'Elige fecha'}
          </span>
        )}
        <Button type="submit" size="sm" disabled={history.loading} aria-busy={history.loading} className="h-9">
          {history.loading ? 'Consultando…' : 'Cargar tasa histórica'}
        </Button>
      </div>
    </form>
  );

  const activeDateLabel = history.at ? formatDate(history.at) : '';

  return (
    <section aria-label="Consulta de tasa histórica" className="mb-2.5 sm:mb-4">
      <div ref={containerRef} className="relative">
        {history.at ? (
          <div className="rounded-lg border border-primary/30 bg-primary/5 px-3 py-2">
            <div className="flex items-center justify-between gap-2">
              <button
                type="button"
                onClick={togglePicker}
                aria-haspopup="dialog"
                aria-expanded={open}
                aria-label="Cambiar fecha y hora"
                className="flex min-w-0 items-center gap-1.5 text-left text-xs font-semibold text-primary transition-opacity hover:opacity-80 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring sm:text-sm"
              >
                <History className="h-3.5 w-3.5 shrink-0" aria-hidden />
                <span className="truncate">Histórico · {activeDateLabel}</span>
              </button>
              <button
                type="button"
                onClick={handleReset}
                aria-label="Volver a tasa actual"
                className="inline-flex shrink-0 items-center gap-1 rounded-md border border-border bg-card px-2 py-1 text-xs font-medium text-muted-foreground transition-colors hover:bg-accent hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                <span>Actual</span>
                <X className="h-3 w-3" aria-hidden />
              </button>
            </div>
            <div role="status" aria-live="polite" className="mt-1 text-[11px] text-muted-foreground sm:text-xs">
              {history.loading ? (
                <span>Buscando la tasa de este par…</span>
              ) : history.rate ? (
                <span>
                  Tasa registrada el {formatDate(history.rate.created_at)} · BCV de esa fecha
                </span>
              ) : null}
            </div>
          </div>
        ) : (
          <div className="flex items-center justify-between gap-2 px-0.5">
            <span className="flex items-center gap-1.5 text-xs text-muted-foreground">
              <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" aria-hidden />
              Tasa actual
            </span>
            <button
              type="button"
              onClick={togglePicker}
              aria-haspopup="dialog"
              aria-expanded={open}
              aria-label="Consultar tasa histórica"
              className={cn(
                'inline-flex min-h-8 items-center gap-1.5 rounded-full border border-border bg-muted/40 px-3 py-1 text-xs font-medium text-primary transition-colors hover:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
                open && !isMobile && 'border-primary',
              )}
            >
              <History className="h-3.5 w-3.5" aria-hidden />
              <span>Histórico</span>
            </button>
          </div>
        )}

        {!open && history.error && (
          <p
            role="alert"
            className="mt-2 rounded-lg border border-destructive/30 bg-card px-3 py-2 text-xs text-destructive"
          >
            {history.error}
          </p>
        )}

        {isMobile ? (
          <Drawer open={open} onOpenChange={setOpen}>
            <DrawerContent>
              <DrawerTitle className="mb-3 text-sm font-bold text-foreground">
                Consultar tasa histórica
              </DrawerTitle>
              {pickerPanel}
            </DrawerContent>
          </Drawer>
        ) : open ? (
          <div
            role="dialog"
            aria-label="Consultar tasa histórica"
            className="absolute right-0 top-[calc(100%+6px)] z-20 w-80 rounded-xl border border-border bg-popover p-3.5 shadow-lg"
          >
            {pickerPanel}
          </div>
        ) : null}
      </div>
    </section>
  );
}
