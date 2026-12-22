'use client';

import { useCallback, useEffect, useState } from 'react';
import QRCode from 'qrcode';
import { toast } from 'sonner';
import {
  Bot,
  Pause,
  Play,
  Plus,
  QrCode,
  RefreshCw,
  ShieldCheck,
  Trash2,
  Users,
  Wifi,
  WifiOff,
} from 'lucide-react';
import {
  botAdminService,
  type AdminBotConfig,
  type AllowedPhoneEntry,
  type BotConnectionStatus,
  type BotMonitorMode,
} from '@/services/botAdminService';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { useConfirm } from '@/hooks/useConfirm';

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

  // Editable draft for chat monitoring
  const [monitorMode, setMonitorMode] = useState<BotMonitorMode>('allowlist');
  const [allowedPhones, setAllowedPhones] = useState<AllowedPhoneEntry[]>([]);
  const [monitorGroups, setMonitorGroups] = useState(false);
  const [dirty, setDirty] = useState(false);

  // Add allowed phone form
  const [newPhone, setNewPhone] = useState('');
  const [newLabel, setNewLabel] = useState('');

  // Partner extra phone form (keyed by user_uuid)
  const [partnerDrafts, setPartnerDrafts] = useState<Record<string, { phone: string; label: string }>>({});
  const [partnerBusy, setPartnerBusy] = useState<string | null>(null);

  // Rendered QR data URL
  const [qrDataUrl, setQrDataUrl] = useState<string | null>(null);

  const loadConfig = useCallback(async (syncDraft = false) => {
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
      setAllowedPhones(data.allowed_phones);
      setMonitorGroups(data.monitor_groups);
    }
    setLoading(false);
  }, [dirty]);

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
        : 'Reconexión solicitada al bot.'
    );
    void loadConfig(false);
  };

  const handleAddAllowedPhone = () => {
    const digits = newPhone.replace(/\D+/g, '');
    if (digits.length < 6) {
      toast.error('Ingresa un número válido con código de país (ej. 573001234567)');
      return;
    }
    if (allowedPhones.some((p) => p.phone === digits)) {
      toast.info('Ese número ya está en la lista');
      return;
    }
    setAllowedPhones((prev) => [...prev, { phone: digits, label: newLabel.trim() || null }]);
    setNewPhone('');
    setNewLabel('');
    setDirty(true);
  };

  const handleRemoveAllowedPhone = (phone: string) => {
    setAllowedPhones((prev) => prev.filter((p) => p.phone !== phone));
    setDirty(true);
  };

  const handleQuickMonitorPhone = async (phone: string, label: string) => {
    const digits = phone.replace(/\D+/g, '');
    if (!digits) return;
    if (allowedPhones.some((p) => p.phone === digits)) {
      toast.info('Ese número ya está en los chats monitoreados');
      return;
    }
    const nextList = [...allowedPhones, { phone: digits, label }];
    setAllowedPhones(nextList);
    setMonitorMode('allowlist');
    setSaving(true);
    const res = await botAdminService.updateConfig({
      monitor_mode: 'allowlist',
      allowed_phones: nextList,
      monitor_groups: monitorGroups,
    });
    setSaving(false);
    if (!res.success || !res.data) {
      toast.error(res.error || 'No se pudo guardar la lista');
      return;
    }
    setConfig(res.data);
    setDirty(false);
    toast.success(`Ahora el bot monitoreará ${label} (${digits})`);
  };

  const handleSaveMonitoring = async () => {
    setSaving(true);
    const res = await botAdminService.updateConfig({
      monitor_mode: monitorMode,
      allowed_phones: allowedPhones,
      monitor_groups: monitorGroups,
    });
    setSaving(false);
    if (!res.success || !res.data) {
      toast.error(res.error || 'Error guardando configuración');
      return;
    }
    setConfig(res.data);
    setAllowedPhones(res.data.allowed_phones);
    setDirty(false);
    toast.success('Configuración guardada. El bot la aplica en ≤15 s.');
  };

  const handleAddPartnerPhone = async (userUuid: string) => {
    const draft = partnerDrafts[userUuid] || { phone: '', label: '' };
    const digits = draft.phone.replace(/\D+/g, '');
    if (digits.length < 6) {
      toast.error('Ingresa un número válido con código de país');
      return;
    }
    setPartnerBusy(userUuid);
    const res = await botAdminService.addPartnerPhone(userUuid, digits, draft.label);
    setPartnerBusy(null);
    if (!res.success) {
      toast.error(res.error || 'No se pudo agregar el número al socio');
      return;
    }
    setPartnerDrafts((prev) => ({ ...prev, [userUuid]: { phone: '', label: '' } }));
    toast.success('Número adicional guardado. El bot reconocerá ambos números como socio.');
    void loadConfig(false);
  };

  const handleDeletePartnerPhone = async (userUuid: string, phoneUuid: string) => {
    setPartnerBusy(userUuid);
    const res = await botAdminService.deletePartnerPhone(userUuid, phoneUuid);
    setPartnerBusy(null);
    if (!res.success) {
      toast.error(res.error || 'No se pudo eliminar el número');
      return;
    }
    toast.success('Número adicional eliminado');
    void loadConfig(false);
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

  return (
    <div className="mx-auto max-w-4xl space-y-6 p-4 md:p-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="flex items-center gap-2 text-2xl font-semibold">
            <Bot className="h-6 w-6" />
            Bot de WhatsApp
          </h1>
          <p className="text-sm text-muted-foreground">
            Vincula la sesión por QR, pausa el bot y controla exactamente qué chats monitorea.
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
            <div className="flex items-center gap-2">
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

      {/* 2. Monitoreo de chats */}
      <section className="rounded-xl border bg-card p-5 shadow-sm space-y-4">
        <div className="flex items-center gap-2">
          <ShieldCheck className="h-5 w-5 text-primary" />
          <h2 className="text-base font-semibold">Monitoreo de chats</h2>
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
            <div className="font-medium text-sm">Solo chats permitidos (recomendado)</div>
            <p className="mt-1 text-xs text-muted-foreground">
              El bot ignora todos los chats y números desconocidos excepto los que agregues abajo y tu chat propio de operador.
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
              Comportamiento completo: escucha todos los clientes, socios y números nuevos.
            </p>
          </button>
        </div>

        {monitorMode === 'allowlist' && (
          <div className="space-y-3 rounded-lg border bg-muted/20 p-4">
            <div className="text-sm font-medium">Teléfonos permitidos</div>
            {allowedPhones.length === 0 ? (
              <p className="text-xs text-muted-foreground">
                No hay ningún chat en la lista. Agrega el número de Dionis (con código de país, sin +) para empezar a monitorearlo.
              </p>
            ) : (
              <ul className="space-y-2">
                {allowedPhones.map((entry) => (
                  <li
                    key={entry.phone}
                    className="flex items-center justify-between rounded-md border bg-background px-3 py-2 text-sm"
                  >
                    <div>
                      <span className="font-mono font-medium">+{entry.phone}</span>
                      {entry.label && (
                        <span className="ml-2 text-xs text-muted-foreground">
                          ({entry.label})
                        </span>
                      )}
                    </div>
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => handleRemoveAllowedPhone(entry.phone)}
                    >
                      <Trash2 className="h-4 w-4 text-destructive" />
                    </Button>
                  </li>
                ))}
              </ul>
            )}

            <div className="flex flex-col gap-2 sm:flex-row">
              <Input
                placeholder="Teléfono (ej. 573001234567)"
                value={newPhone}
                onChange={(e) => setNewPhone(e.target.value)}
              />
              <Input
                placeholder="Etiqueta opcional (ej. Dionis nuevo)"
                value={newLabel}
                onChange={(e) => setNewLabel(e.target.value)}
              />
              <Button type="button" variant="secondary" onClick={handleAddAllowedPhone}>
                <Plus className="mr-1.5 h-4 w-4" />
                Agregar
              </Button>
            </div>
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
            {dirty ? 'Tienes cambios sin guardar.' : 'Los cambios aplican en el bot en ≤15 segundos.'}
          </span>
          <Button disabled={saving} onClick={() => void handleSaveMonitoring()}>
            {saving ? 'Guardando...' : 'Guardar cambios'}
          </Button>
        </div>
      </section>

      {/* 3. Socios y números adicionales */}
      <section className="rounded-xl border bg-card p-5 shadow-sm space-y-4">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <Users className="h-5 w-5 text-primary" />
            <h2 className="text-base font-semibold">Socios y números adicionales</h2>
          </div>
          <p className="text-xs text-muted-foreground">
            Si un socio (como Dionis) escribe desde otro número, agrégalo aquí para que el bot reconozca ambos números como el mismo socio (VIA_PARTNER).
          </p>
        </div>

        {!config?.partners?.length ? (
          <p className="text-xs text-muted-foreground">No hay socios registrados en fondos activos.</p>
        ) : (
          <div className="space-y-3">
            {config.partners.map((partner) => {
              const draft = partnerDrafts[partner.user_uuid] || { phone: '', label: '' };
              return (
                <div
                  key={partner.user_uuid}
                  className="rounded-lg border p-4 space-y-3"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <span className="font-medium text-sm">{partner.username}</span>
                      <span className="ml-2 text-xs text-muted-foreground">
                        {partner.group_name}
                      </span>
                    </div>
                    {partner.primary_phone && (
                      <div className="flex items-center gap-2 text-xs">
                        <span className="font-mono text-muted-foreground">
                          Principal: +{partner.primary_phone}
                        </span>
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() =>
                            void handleQuickMonitorPhone(partner.primary_phone!, partner.username)
                          }
                        >
                          Monitorear
                        </Button>
                      </div>
                    )}
                  </div>

                  {partner.extra_phones.length > 0 && (
                    <div className="flex flex-wrap gap-2">
                      {partner.extra_phones.map((ep) => (
                        <div
                          key={ep.uuid}
                          className="flex items-center gap-1.5 rounded-full border bg-muted/40 px-3 py-1 text-xs"
                        >
                          <span className="font-mono">+{ep.phone}</span>
                          {ep.label && <span className="text-muted-foreground">({ep.label})</span>}
                          <button
                            type="button"
                            className="ml-1 text-primary hover:underline"
                            onClick={() =>
                              void handleQuickMonitorPhone(
                                ep.phone,
                                `${partner.username}${ep.label ? ` - ${ep.label}` : ''}`
                              )
                            }
                          >
                            Monitorear
                          </button>
                          <button
                            type="button"
                            disabled={partnerBusy === partner.user_uuid}
                            className="ml-1 text-destructive hover:opacity-80"
                            onClick={() => void handleDeletePartnerPhone(partner.user_uuid, ep.uuid)}
                            title="Quitar número adicional"
                          >
                            ×
                          </button>
                        </div>
                      ))}
                    </div>
                  )}

                  <div className="flex flex-col gap-2 sm:flex-row">
                    <Input
                      placeholder="Agregar número adicional (ej. 57300...)"
                      value={draft.phone}
                      onChange={(e) =>
                        setPartnerDrafts((prev) => ({
                          ...prev,
                          [partner.user_uuid]: { ...draft, phone: e.target.value },
                        }))
                      }
                    />
                    <Input
                      placeholder="Etiqueta (ej. Número nuevo)"
                      value={draft.label}
                      onChange={(e) =>
                        setPartnerDrafts((prev) => ({
                          ...prev,
                          [partner.user_uuid]: { ...draft, label: e.target.value },
                        }))
                      }
                    />
                    <Button
                      type="button"
                      variant="secondary"
                      disabled={partnerBusy === partner.user_uuid}
                      onClick={() => void handleAddPartnerPhone(partner.user_uuid)}
                    >
                      <Plus className="mr-1.5 h-4 w-4" />
                      Agregar alias
                    </Button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
