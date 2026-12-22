'use client';

import { useState } from 'react';
import { Phone, Plus, Star, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { useConfirm } from '@/hooks/useConfirm';
import type { ClientData, ClientPhone } from '@/types/client';

interface ClientPhonesCardProps {
  client: ClientData;
  busy: boolean;
  onAddPhone: (phone: string, label?: string) => Promise<boolean>;
  onSetPrimary: (phoneUuid: string) => Promise<boolean>;
  onDeletePhone: (phoneUuid: string) => Promise<boolean>;
}

export function ClientPhonesCard({
  client,
  busy,
  onAddPhone,
  onSetPrimary,
  onDeletePhone,
}: ClientPhonesCardProps) {
  const confirm = useConfirm();
  const [newPhone, setNewPhone] = useState('');
  const [newLabel, setNewLabel] = useState('');

  const phones: ClientPhone[] =
    client.phones && client.phones.length > 0
      ? client.phones
      : [
          {
            uuid: client.uuid,
            phone: client.phone.replace(/@c\.us$/, ''),
            label: null,
            is_primary: true,
            created_at: client.created_at,
          },
        ];

  const handleAdd = async () => {
    const digits = newPhone.replace(/\D+/g, '');
    if (digits.length < 6 || digits.length > 20) {
      toast.error('Ingresa un número válido con código de país (ej. 573159998877)');
      return;
    }
    const ok = await onAddPhone(digits, newLabel.trim() || undefined);
    if (ok) {
      setNewPhone('');
      setNewLabel('');
    }
  };

  const handleDelete = async (entry: ClientPhone) => {
    const ok = await confirm({
      title: '¿Quitar teléfono adicional?',
      description: `El bot dejará de asociar +${entry.phone} a ${client.display_name || client.phone}.`,
      confirmText: 'Sí, quitar',
      variant: 'destructive',
    });
    if (!ok) return;
    await onDeletePhone(entry.uuid);
  };

  return (
    <Card>
      <CardContent className="space-y-4 p-4 sm:p-6">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <Phone className="h-4 w-4 text-primary" />
            <h3 className="text-sm font-semibold text-foreground">Teléfonos de WhatsApp</h3>
          </div>
          <p className="text-xs text-muted-foreground">
            Todos estos números comparten el mismo par por defecto, permisos, libreta de cuentas
            {client.partner_group_name ? ` y el rol de socio (${client.partner_group_name})` : ''}.
          </p>
        </div>

        <ul className="space-y-2">
          {phones.map((entry) => (
            <li
              key={entry.uuid}
              className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-border bg-muted/40 px-3 py-2 text-sm"
            >
              <div className="flex flex-wrap items-center gap-2 min-w-0">
                <span className="font-mono font-medium text-foreground">+{entry.phone}</span>
                {entry.is_primary ? (
                  <span className="inline-flex items-center rounded-full bg-primary/15 px-2 py-0.5 text-xs font-medium text-primary">
                    Principal
                  </span>
                ) : null}
                {entry.label ? (
                  <span className="text-xs text-muted-foreground">({entry.label})</span>
                ) : null}
              </div>

              {!entry.is_primary ? (
                <div className="flex items-center gap-1">
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    disabled={busy}
                    onClick={() => void onSetPrimary(entry.uuid)}
                    title="Marcar como teléfono principal"
                  >
                    <Star className="mr-1 h-3.5 w-3.5" />
                    Principal
                  </Button>
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    disabled={busy}
                    onClick={() => void handleDelete(entry)}
                    title="Quitar teléfono adicional"
                  >
                    <Trash2 className="h-4 w-4 text-destructive" />
                  </Button>
                </div>
              ) : (
                <span className="text-xs text-muted-foreground">Identificador base</span>
              )}
            </li>
          ))}
        </ul>

        <div className="flex flex-col gap-2 sm:flex-row">
          <Input
            placeholder="Agregar teléfono (ej. 573159998877)"
            value={newPhone}
            disabled={busy}
            inputMode="tel"
            onChange={(e) => setNewPhone(e.target.value)}
          />
          <Input
            placeholder="Etiqueta opcional (ej. Número nuevo Colombia)"
            value={newLabel}
            disabled={busy}
            onChange={(e) => setNewLabel(e.target.value)}
          />
          <Button
            type="button"
            variant="secondary"
            disabled={busy}
            onClick={() => void handleAdd()}
            className="shrink-0"
          >
            <Plus className="mr-1.5 h-4 w-4" />
            Agregar teléfono
          </Button>
        </div>
      </CardContent>
    </Card>
  );
}
