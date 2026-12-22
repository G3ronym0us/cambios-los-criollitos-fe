'use client';

import { useState } from 'react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import type { CurrencyPairData } from '@/types/admin';
import type { PhoneClientCreate } from '@/types/client';

const NO_PAIR = '__none__';

interface NewClientDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  pairs: CurrencyPairData[];
  onCreatePhoneClient: (data: PhoneClientCreate) => Promise<boolean>;
  onCreateEntity: (displayName: string, groupJid: string | null) => Promise<boolean>;
}

export function NewClientDialog({
  open,
  onOpenChange,
  pairs,
  onCreatePhoneClient,
  onCreateEntity,
}: NewClientDialogProps) {
  const [kind, setKind] = useState<'whatsapp' | 'entity'>('whatsapp');

  // WhatsApp client fields
  const [phone, setPhone] = useState('');
  const [waName, setWaName] = useState('');
  const [pairUuid, setPairUuid] = useState<string>(NO_PAIR);
  const [isTracked, setIsTracked] = useState(true);

  // Entity fields
  const [entityName, setEntityName] = useState('');
  const [groupJid, setGroupJid] = useState('');

  const [submitting, setSubmitting] = useState(false);

  const reset = () => {
    setPhone('');
    setWaName('');
    setPairUuid(NO_PAIR);
    setIsTracked(true);
    setEntityName('');
    setGroupJid('');
  };

  const submit = async () => {
    if (kind === 'whatsapp') {
      const digits = phone.replace(/\D+/g, '');
      if (digits.length < 6 || digits.length > 20) {
        toast.error('Ingresa un teléfono válido con código de país (ej. 573001234567)');
        return;
      }
      setSubmitting(true);
      const ok = await onCreatePhoneClient({
        phone: digits,
        display_name: waName.trim() || null,
        preferred_pair_uuid: pairUuid === NO_PAIR ? null : pairUuid,
        is_tracked: isTracked,
      });
      setSubmitting(false);
      if (ok) {
        reset();
        onOpenChange(false);
      }
      return;
    }

    if (!entityName.trim()) {
      toast.error('Ponle un nombre al negocio');
      return;
    }
    setSubmitting(true);
    const ok = await onCreateEntity(entityName.trim(), groupJid.trim() || null);
    setSubmitting(false);
    if (ok) {
      reset();
      onOpenChange(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Nuevo cliente</DialogTitle>
          <DialogDescription>
            Registra un cliente de WhatsApp (con teléfono, par por defecto y seguimiento) o una
            entidad sin teléfono propio.
          </DialogDescription>
        </DialogHeader>

        <Tabs value={kind} onValueChange={(v) => setKind(v as 'whatsapp' | 'entity')}>
          <TabsList className="grid w-full grid-cols-2">
            <TabsTrigger value="whatsapp">Cliente WhatsApp</TabsTrigger>
            <TabsTrigger value="entity">Entidad (sin tel.)</TabsTrigger>
          </TabsList>
        </Tabs>

        {kind === 'whatsapp' ? (
          <div className="space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="new-client-phone">Teléfono WhatsApp *</Label>
              <Input
                id="new-client-phone"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="Ej. 573159998877 (con código de país)"
                inputMode="tel"
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="new-client-name">Nombre (opcional)</Label>
              <Input
                id="new-client-name"
                value={waName}
                onChange={(e) => setWaName(e.target.value)}
                placeholder="Ej. Carlos Gómez"
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="new-client-pair">Par por defecto (opcional)</Label>
              <Select
                value={pairUuid}
                onValueChange={(v) => setPairUuid(v || NO_PAIR)}
              >
                <SelectTrigger id="new-client-pair" className="h-10 w-full">
                  <SelectValue placeholder="Sin par preferido" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value={NO_PAIR}>Sin par preferido</SelectItem>
                  {pairs.map((p) => (
                    <SelectItem key={p.uuid} value={p.uuid}>
                      {p.pair_symbol}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <label className="flex min-h-11 items-center justify-between gap-3 rounded-lg border border-border bg-muted/40 px-3 py-2.5 cursor-pointer">
              <div className="min-w-0">
                <p className="text-sm font-medium text-foreground">Activar en el bot (Seguido)</p>
                <p className="text-xs text-muted-foreground">
                  El bot escuchará sus mensajes y aplicará su par por defecto.
                </p>
              </div>
              <Switch checked={isTracked} onCheckedChange={setIsTracked} />
            </label>
          </div>
        ) : (
          <div className="space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="entity-name">Nombre del negocio *</Label>
              <Input
                id="entity-name"
                value={entityName}
                onChange={(e) => setEntityName(e.target.value)}
                placeholder="Bodegón X"
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="entity-group">Grupo de WhatsApp (opcional)</Label>
              <Input
                id="entity-group"
                value={groupJid}
                onChange={(e) => setGroupJid(e.target.value)}
                placeholder="1203630000000@g.us"
              />
              <p className="text-xs text-muted-foreground">
                Si mandas los comprobantes a un grupo, pégalo aquí y el préstamo lo propondrá solo
                cuando registres un pago de ese grupo.
              </p>
            </div>
          </div>
        )}

        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)} disabled={submitting}>
            Cancelar
          </Button>
          <Button onClick={() => void submit()} disabled={submitting}>
            {submitting ? 'Creando…' : 'Crear cliente'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
