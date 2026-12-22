'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import QRCode from 'qrcode';
import { toast } from 'sonner';
import {
  ArrowRight,
  Bot,
  Pause,
  Play,
  QrCode,
  RefreshCw,
  ShieldCheck,
  Users,
  Wifi,
  WifiOff,
} from 'lucide-react';
import {
  botAdminService,
  type AdminBotConfig,
  type BotConnectionStatus,
  type BotMonitorMode,
} from '@/services/botAdminService';
import { Button, buttonVariants } from '@/components/ui/button';
import { useConfirm } from '@/hooks/useConfirm';
import { cn } from '@/lib/utils';

const STATUS_META: Record<
  BotConnectionStatus,
  { label: string; badgeClass: string }
> = {
  CONNECTED: {
    label: 'Conectado',
    badgeClass: 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 border-emerald-500/30',
  },
  QR_READY: {
    label: 'Esperando escaneo QR',
    badgeClass: 'bg-amber-500/15 text-amber-600 dark:text-amber-400 border-amber-500/30',
  },
  CONNECTING: {
    label: 'Conectando...',
    badgeClass: 'bg-sky-500/15 text-sky-600 dark:text-sky-400 border-sky-500/30',
  },
  DISCONNECTED: {
    label: 'Desconectado',
    badgeClass: 'bg-rose-500/15 text-rose-600 dark:text-rose-400 border-rose-500/30',
  },
  OFFLINE: {
    label: 'Sin conexión (bot apagado)',
    badgeClass: 'bg-muted text-muted-foreground border-border',
  },
};

function formatRelativeTime(iso?: string | null): string {
  if (!iso) return 'Sin reporte';
  const diffSec = Math.max(0, Math.floor((Date.now() - new Date(iso).getTime()) / 1000));
  if (diffSec < 60) return `hace ${diffSec}s`;
  const min = Math.floor(diffSec / 60);
  if (min < 60) return `hace ${min} min`;
  const hrs = Math.floor(min / 60);
  return `hace ${hrs} h`;
}

export default function BotAdminPage() {
  const confirm = useConfirm();
  const [config, setConfig] = useState<AdminBotConfig | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [actionBusy, setActionBusy] = useState(false);

  // Editable draft for chat monitoring mode
  const [monitorMode, setMonitorMode] = useState<BotMonitorMode>('allowlist');
  const [monitorGroups, setMonitorGroups] = useState(false);
  const [dirty, setDirty] = useState(false);

  // Rendered QR data URL
  const [qrDataUrl, setQrDataUrl] = useState<string | null>(null);

  const loadConfig = useCallback(
    async (syncDraft = false) => {
      const res = await botAdminService.getConfig();
      if (!res.success || !res.data) {
        if (syncDraft) toast.error(res.error || 'No se pudo cargar la configuración del bot');
        setLoading(false);
        return;
      }
      const data = res.data;
      setConfig(data);
      if (syncDraft || !dirty) {
        setMonitorMode(data.monitor_mode);
        setMonitorGroups(data.monitor_groups);
      }
      setLoading(false);
    },
    [dirty],
  );

  useEffect(() => {
    void loadConfig(true);
  }, [loadConfig]);

  // Poll live status + QR every 4s while tab is open
  useEffect(() => {
    const id = setInterval(() => {
      void loadConfig(false);
    }, 4000);
    return () => clearInterval(id);
  }, [loadConfig]);

  // Render QR string into crisp data URL
  useEffect(() => {
    let active = true;
    const rawQr = config?.effective_status === 'QR_READY' ? config.qr_code : null;
    if (!rawQr) {
      setQrDataUrl(null);
      return;
    }
    QRCode.toDataURL(rawQr, { width: 260, margin: 2 })
      .then((url) => {
        if (active) setQrDataUrl(url);
      })
      .catch(() => {
        if (active) setQrDataUrl(null);
      });
    return () => {
      active = false;
    };
  }, [config?.effective_status, config?.qr_code]);

  const handleTogglePause = async () => {
    if (!config) return;
    setSaving(true);
    const nextPaused = !config.is_paused;
    const res = await botAdminService.updateConfig({ is_paused: nextPaused });
    setSaving(false);
    if (!res.success || !res.data) {
      toast.error(res.error || 'Error al cambiar estado de pausa');
      return;
    }
    setConfig(res.data);
    toast.success(nextPaused ? 'Bot pausado (aplica en ≤15 s)' : 'Bot reanudado (aplica en ≤15 s)');
  };

  const handleAction = async (action: 'reconnect' | 'reset_session') => {
    if (action === 'reset_session') {
      const ok = await confirm({
        title: '¿Forzar nuevo código QR?',
        description:
          'Esto cerrará la sesión actual de WhatsApp en el servidor y generará un QR nuevo para escanear desde tu teléfono.',
        confirmText: 'Sí, generar nuevo QR',
        variant: 'destructive',
      });
      if (!ok) return;
    }
    setActionBusy(true);
    const res = await botAdminService.triggerAction(action);
    setActionBusy(false);
    if (!res.success) {
      toast.error(res.error || 'No se pudo enviar la acción al bot');
      return;
    }
    toast.success(
      action === 'reset_session'
        ? 'Solicitud enviada. El nuevo QR aparecerá aquí en unos segundos.'
        : 'Reconexión solicitada al bot.',
    );
    void loadConfig(false);
  };

  const handleSaveMonitoring = async () => {
    setSaving(true);
    const res = await botAdminService.updateConfig({
      monitor_mode: monitorMode,
      monitor_groups: monitorGroups,
    });
    setSaving(false);
    if (!res.success || !res.data) {
      toast.error(res.error || 'Error guardando configuración');
      return;
    }
    setConfig(res.data);
    setDirty(false);
    toast.success('Configuración guardada. El bot la aplica en ≤15 s.');
  };

  if (loading) {
    return (
      <div className="p-6 text-sm text-muted-foreground">
        Cargando estado del bot de WhatsApp...
      </div>
    );
  }

  const effectiveStatus = config?.effective_status ?? 'OFFLINE';
  const statusMeta = STATUS_META[effectiveStatus];
  const monitoredClients = config?.monitored_clients ?? [];

  return (
    <div className="mx-auto max-w-4xl space-y-6 p-4 md:p-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="flex items-center gap-2 text-2xl font-semibold">
            <Bot className="h-6 w-6" />
            Bot de WhatsApp
          </h1>
          <p className="text-sm text-muted-foreground">
            Vincula la sesión por QR, pausa el bot y controla el modo de monitoreo.
          </p>
        </div>
        <Button variant="outline" size="sm" onClick={() => void loadConfig(false)}>
          <RefreshCw className="mr-2 h-4 w-4" />
          Actualizar
        </Button>
      </div>

      {/* 1. Estado de conexión y QR */}
      <section className="rounded-xl border bg-card p-5 shadow-sm space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              {effectiveStatus === 'CONNECTED' ? (
                <Wifi className="h-5 w-5 text-emerald-500" />
              ) : (
                <WifiOff className="h-5 w-5 text-muted-foreground" />
              )}
              <span className="font-medium">Estado de conexión</span>
              <span
                className={`rounded-full border px-2.5 py-0.5 text-xs font-medium ${statusMeta.badgeClass}`}
              >
                {statusMeta.label}
              </span>
              {config?.is_paused && (
                <span className="rounded-full border border-amber-500/40 bg-amber-500/10 px-2.5 py-0.5 text-xs font-medium text-amber-600 dark:text-amber-400">
                  Pausado
                </span>
              )}
            </div>
            <p className="text-xs text-muted-foreground">
              {config?.connected_phone ? `Teléfono vinculado: +${config.connected_phone} · ` : ''}
              Último reporte: {formatRelativeTime(config?.last_heartbeat_at)}
              {config?.pending_command ? ` · Comando pendiente: ${config.pending_command}` : ''}
            </p>
          </div>

          <div className="flex flex-wrap gap-2">
            <Button
              variant={config?.is_paused ? 'default' : 'outline'}
              size="sm"
              disabled={saving || !config}
              onClick={() => void handleTogglePause()}
            >
              {config?.is_paused ? (
                <>
                  <Play className="mr-1.5 h-4 w-4" /> Reanudar
                </>
              ) : (
                <>
                  <Pause className="mr-1.5 h-4 w-4" /> Pausar
                </>
              )}
            </Button>
            <Button
              variant="outline"
              size="sm"
              disabled={actionBusy}
              onClick={() => void handleAction('reconnect')}
            >
              <RefreshCw className="mr-1.5 h-4 w-4" />
              Reconectar
            </Button>
            <Button
              variant="destructive"
              size="sm"
              disabled={actionBusy}
              onClick={() => void handleAction('reset_session')}
            >
              <QrCode className="mr-1.5 h-4 w-4" />
              Forzar nuevo QR
            </Button>
          </div>
        </div>

        {effectiveStatus === 'QR_READY' && qrDataUrl && (
          <div className="flex flex-col items-center gap-3 rounded-lg border bg-muted/30 p-5 text-center">
            <img
              src={qrDataUrl}
              alt="Código QR de WhatsApp"
              className="h-64 w-64 rounded-lg bg-white p-2 shadow"
            />
            <div className="space-y-1">
              <p className="text-sm font-medium">
                Escanea con WhatsApp: Configuración → Dispositivos vinculados → Vincular
              </p>
              <p className="text-xs text-muted-foreground">
                Esta pantalla se actualiza automáticamente cada 4 segundos.
              </p>
            </div>
          </div>
        )}
      </section>

      {/* 2. Monitoreo de chats (sincronizado con /admin/clients) */}
      <section className="rounded-xl border bg-card p-5 shadow-sm space-y-4">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <ShieldCheck className="h-5 w-5 text-primary" />
            <h2 className="text-base font-semibold">Monitoreo de chats</h2>
          </div>
          <p className="text-xs text-muted-foreground">
            La lista de clientes escuchados, sus teléfonos adicionales y sus pares por defecto se
            gestionan directamente en{' '}
            <Link href="/admin/clients" className="font-medium text-primary hover:underline">
              Clientes
            </Link>
            .
          </p>
        </div>

        <div className="grid gap-3 sm:grid-cols-2">
          <button
            type="button"
            onClick={() => {
              setMonitorMode('allowlist');
              setDirty(true);
            }}
            className={`rounded-lg border p-3.5 text-left transition ${
              monitorMode === 'allowlist'
                ? 'border-primary bg-primary/5 ring-1 ring-primary'
                : 'hover:bg-muted/40'
            }`}
          >
            <div className="font-medium text-sm">Solo clientes activos (recomendado)</div>
            <p className="mt-1 text-xs text-muted-foreground">
              El bot solo escucha a los clientes con seguimiento activo en <strong>Clientes</strong>{' '}
              (incluyendo sus teléfonos adicionales) y tu chat de operador.
            </p>
          </button>

          <button
            type="button"
            onClick={() => {
              setMonitorMode('all');
              setDirty(true);
            }}
            className={`rounded-lg border p-3.5 text-left transition ${
              monitorMode === 'all'
                ? 'border-primary bg-primary/5 ring-1 ring-primary'
                : 'hover:bg-muted/40'
            }`}
          >
            <div className="font-medium text-sm">Todos los chats</div>
            <p className="mt-1 text-xs text-muted-foreground">
              Comportamiento completo: escucha todos los clientes, socios y números nuevos no
              bloqueados.
            </p>
          </button>
        </div>

        {monitorMode === 'allowlist' && (
          <div className="space-y-3 rounded-lg border bg-muted/20 p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Users className="h-4 w-4 text-primary" />
                <span className="text-sm font-medium">
                  Clientes que el bot está escuchando ahora ({monitoredClients.length})
                </span>
              </div>
              <Link
                href="/admin/clients?tracked=1"
                className={cn(buttonVariants({ variant: 'outline', size: 'sm' }), 'gap-1.5')}
              >
                Gestionar en Clientes
                <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            </div>

            {monitoredClients.length === 0 ? (
              <p className="text-xs text-muted-foreground">
                No hay ningún cliente activo en el bot. Entra a{' '}
                <Link href="/admin/clients" className="font-medium text-primary hover:underline">
                  Clientes
                </Link>{' '}
                y activa <strong>Escuchado / Seguido por el bot</strong> en el cliente que quieras
                monitorear.
              </p>
            ) : (
              <ul className="space-y-2">
                {monitoredClients.map((client) => (
                  <li
                    key={client.uuid}
                    className="flex flex-wrap items-center justify-between gap-2 rounded-md border bg-background px-3 py-2.5 text-sm"
                  >
                    <div className="min-w-0 space-y-1">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="font-medium text-foreground">
                          {client.display_name || `+${client.primary_phone}`}
                        </span>
                        {client.partner_group_name ? (
                          <span className="rounded-full bg-primary/10 px-2 py-0.5 text-xs font-medium text-primary">
                            Socio · {client.partner_group_name}
                          </span>
                        ) : null}
                        {client.preferred_pair_symbol ? (
                          <span className="rounded-full border px-2 py-0.5 font-mono text-xs text-muted-foreground">
                            {client.preferred_pair_symbol}
                          </span>
                        ) : (
                          <span className="rounded-full border border-amber-500/40 bg-amber-500/10 px-2 py-0.5 text-xs text-amber-600 dark:text-amber-400">
                            Sin par por defecto
                          </span>
                        )}
                      </div>
                      <div className="flex flex-wrap gap-x-3 gap-y-0.5 font-mono text-xs text-muted-foreground">
                        {client.phones.map((p) => (
                          <span key={p.uuid}>
                            +{p.phone}
                            {p.label ? (
                              <span className="ml-1 font-sans">({p.label})</span>
                            ) : null}
                          </span>
                        ))}
                      </div>
                    </div>

                    <Link
                      href={`/admin/clients/${client.uuid}`}
                      className="text-xs font-medium text-primary hover:underline shrink-0"
                    >
                      Abrir ficha →
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </div>
        )}

        <label className="flex items-center gap-2.5 text-sm cursor-pointer">
          <input
            type="checkbox"
            className="h-4 w-4 rounded border-border"
            checked={monitorGroups}
            onChange={(e) => {
              setMonitorGroups(e.target.checked);
              setDirty(true);
            }}
          />
          <span>Monitorear grupos de fondo (@g.us)</span>
        </label>

        <div className="flex items-center justify-between pt-2">
          <span className="text-xs text-muted-foreground">
            {dirty
              ? 'Tienes cambios sin guardar.'
              : 'Los cambios aplican en el bot en ≤15 segundos.'}
          </span>
          <Button disabled={saving} onClick={() => void handleSaveMonitoring()}>
            {saving ? 'Guardando...' : 'Guardar cambios'}
          </Button>
        </div>
      </section>
    </div>
  );
}
