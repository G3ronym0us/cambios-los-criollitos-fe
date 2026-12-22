'use client';

import { Suspense, useState } from 'react';
import { Plus } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { LoadingState } from '@/components/shared/LoadingState';
import { ClientsFilters } from './_components/ClientsFilters';
import { ClientsList } from './_components/ClientsList';
import { ClientsPendingSummary } from './_components/ClientsPendingSummary';
import { NewClientDialog } from './_components/NewClientDialog';
import { useClients } from './_hooks/useClients';

/**
 * El directorio de clientes: un solo panel —cabecera, filtros, resumen y filas—.
 *
 * Es una lista y no una rejilla de tarjetas porque con cientos de clientes lo que se hace
 * aquí es barrer buscando a uno; en filas caben tres veces más por pantalla. El censo de
 * bloqueados y seguidos que había arriba tampoco cambiaba lo que haces: cada cliente lleva
 * su insignia en la fila.
 */
function ClientsAdminContent() {
  const { state, actions } = useClients();
  const [newClientOpen, setNewClientOpen] = useState(false);

  return (
    <div className="space-y-4">
      <NewClientDialog
        open={newClientOpen}
        onOpenChange={setNewClientOpen}
        pairs={state.activePairs}
        onCreatePhoneClient={actions.createPhoneClient}
        onCreateEntity={actions.createEntity}
      />

      <Card className="overflow-hidden py-0">
        <header className="flex flex-col gap-3 border-b border-border px-4 py-4 sm:flex-row sm:items-start sm:justify-between sm:px-5">
          <div className="min-w-0">
            <h1 className="text-lg font-bold text-foreground sm:text-xl">Clientes</h1>
            <p className="mt-0.5 text-sm text-muted-foreground">
              Clientes del bot de WhatsApp: teléfonos, par por defecto, seguimiento y bloqueos.
              {state.total > 0 ? <> · {state.total} en total</> : null}
            </p>
          </div>
          <Button className="shrink-0" onClick={() => setNewClientOpen(true)}>
            <Plus className="h-4 w-4" />
            Nuevo cliente
          </Button>
        </header>

        <ClientsFilters
          filters={state.filters}
          hasActiveFilters={state.hasActiveFilters}
          pairs={state.pairs}
          onChange={actions.setFilters}
          onReset={actions.resetFilters}
        />

        {/* Siempre: lleva los botones de orden, que no pueden depender de que alguien
            deba dinero. El resumen de deuda de dentro sí es condicional. */}
        <ClientsPendingSummary
          clients={state.pendingSummary.clients}
          shown={state.clients.length}
          totals={state.pendingSummary.totals}
          label={state.pendingSummary.label}
          sort={state.sort}
          onSort={actions.setSort}
        />

        <ClientsList
          clients={state.clients}
          loading={state.loading}
          error={state.error}
          hasActiveFilters={state.hasActiveFilters}
          hiddenCount={state.hiddenCount}
          onResetFilters={actions.resetFilters}
          onRetry={actions.reload}
        />
      </Card>
    </div>
  );
}

// useSearchParams (el `?pending=1` que llega desde la home) exige un boundary de Suspense
// al prerenderizar.
export default function ClientsAdminPage() {
  return (
    <Suspense fallback={<LoadingState label="Cargando clientes..." fullHeight />}>
      <ClientsAdminContent />
    </Suspense>
  );
}
