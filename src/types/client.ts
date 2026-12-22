import type { OperationData } from './operation';

// Cliente del bot (whatsapp_clients) visto como "cliente" del negocio.
// No confundir con UserData (operadores/socios del sistema, con login y rol).

export interface ClientPhone {
  uuid: string;
  phone: string;
  label: string | null;
  is_primary: boolean;
  created_at: string | null;
}

export interface ClientPhoneCreate {
  phone: string;
  label?: string | null;
  is_primary?: boolean;
}

export interface ClientPhoneUpdate {
  label?: string | null;
  is_primary?: boolean;
}

export interface PhoneClientCreate {
  phone: string;
  display_name?: string | null;
  preferred_pair_uuid?: string | null;
  is_tracked?: boolean;
}

export interface ClientData {
  uuid: string;
  phone: string;
  display_name: string | null;
  preferred_pair_uuid: string | null;
  preferred_pair_symbol: string | null;
  is_tracked: boolean;
  is_blocked: boolean;
  is_usdt_authorized: boolean;
  /**
   * Intermediario que fija la tasa a la que le compramos.
   *
   * Con esto puesto, un número suelto que caiga cerca de la tasa del par se lee como TASA y
   * no como monto — sin ello el bot cotizaba 935 y 940 dólares que nadie había pedido—. La
   * tasa vale para su próximo cambio y caduca a los 30 minutos.
   */
  is_rate_setter: boolean;
  // Cuenta de pago predeterminada del cliente (bloque de datos + moneda fiat).
  default_payment_info: string | null;
  default_payment_currency: string | null;
  // Grupo de WhatsApp vinculado; solo lo llevan los clientes-entidad.
  linked_group_jid: string | null;
  // Teléfonos asociados (principal + adicionales).
  phones?: ClientPhone[];
  // Grupo del fondo si este cliente corresponde a un socio activo.
  partner_group_name?: string | null;
  // Saldo a favor en USD (ledger de abonos); 0 si no tiene.
  balance: number;
  /**
   * Deuda por entregar, agrupada por par, resuelta por el servidor.
   *
   * Sólo cuenta lo que de verdad se debe: falta cobertura de salida **y** el dinero del
   * cliente ya entró. Los montos van en la moneda del valor del trato; `payout_*` es el
   * equivalente en la moneda de pago y se enseña con «≈».
   */
  pending_by_pair?: ClientPendingByPair[] | null;
  last_seen_at: string | null;
  created_at: string | null;
  updated_at: string | null;
}

// Movimiento del ledger de saldo a favor (CREDIT = deja plata en cuenta, DEBIT = abono).
export interface BalanceEntry {
  uuid: string;
  client_uuid: string | null;
  entry_type: 'CREDIT' | 'DEBIT';
  amount: number;
  currency: string;
  incoming_payment_id: number | null;
  operation_uuid: string | null;
  operation_rate_used: number | null;
  operation_to_amount: number | null;
  notes: string | null;
  created_by_username: string | null;
  created_at: string;
}

export interface BalanceSummary {
  client_uuid: string;
  client_phone: string;
  balance: number;
  currency: string;
  entries: BalanceEntry[];
}

export interface BalanceAdjust {
  entry_type: 'CREDIT' | 'DEBIT';
  amount: number;
  notes?: string | null;
}

export type LoanPreferredValue = 'FIAT' | 'USDT' | 'BCV';
export type LoanStatus = 'OPEN' | 'PARTIAL' | 'PAID' | 'CANCELLED';

export interface LoanRepayment {
  uuid: string;
  preferred_amount: number;
  fiat_amount: number;
  fiat_currency: string;
  usdt_amount: number;
  usdt_rate: number;
  bcv_amount: number | null;
  bcv_rate: number | null;
  notes: string | null;
  created_by_username: string | null;
  created_at: string;
}

export interface LoanData {
  uuid: string;
  client_uuid: string;
  // Vacío cuando el préstamo se dio de alta a mano, sin comprobante que lo respalde.
  outgoing_payment_id: number | null;
  fiat_amount: number;
  fiat_currency: string;
  usdt_amount: number;
  usdt_rate: number;
  bcv_amount: number | null;
  bcv_rate: number | null;
  valuation_at: string;
  manual_values: boolean;
  preferred_value: LoanPreferredValue;
  preferred_currency: string;
  principal_amount: number;
  outstanding_amount: number;
  current_fiat_due: number | null;
  current_preferred_rate: number | null;
  status: LoanStatus;
  notes: string | null;
  created_by_username: string | null;
  created_at: string;
  updated_at: string | null;
  repayments: LoanRepayment[];
}

export interface LoanTotals {
  by_reference: { currency: string; amount: number }[];
  usdt_total: number | null;
  warnings: string[];
}

export interface ClientLoansSummary {
  client_uuid: string;
  loans: LoanData[];
  totals: LoanTotals;
}

// Equivalencias de un préstamo dado de alta a mano, con las tasas de la fecha indicada.
export interface ManualLoanValuation {
  fiat_amount: number;
  fiat_currency: string;
  usdt_amount: number | null;
  usdt_rate: number | null;
  bcv_amount: number | null;
  bcv_rate: number | null;
  valuation_at: string;
  warnings: string[];
}

// Alta de un préstamo sin comprobante que lo respalde.
export interface ManualLoanCreate {
  preferred_value: LoanPreferredValue;
  fiat_currency: string;
  fiat_amount: number;
  valuation_at: string;
  usdt_amount?: number | null;
  bcv_amount?: number | null;
  notes?: string | null;
}

// Cuenta de pago guardada de un cliente. `alias` es el nombre del beneficiario
// ("Yelitza Bolívar"); null en la cuenta predeterminada, que es la que se usa cuando el
// cliente cotiza sin nombrar a nadie.
export interface ClientAccount {
  uuid: string;
  alias: string | null;
  payment_info: string;
  currency: string;
  is_default: boolean;
  is_confirmed: boolean;
  source: 'MESSAGE' | 'RECEIPT' | 'MANUAL';
  last_used_at: string | null;
  created_at: string | null;
  updated_at: string | null;
}

export interface ClientAccountCreate {
  alias?: string | null;
  payment_info: string;
  currency: string;
  is_default?: boolean;
}

export interface ClientAccountUpdate {
  alias?: string | null;
  payment_info?: string;
  currency?: string;
  is_default?: boolean;
  is_confirmed?: boolean;
}

// Lo que le debemos al cliente en un par: el trozo de sus operaciones que ningún
// comprobante de salida cubre todavía. Los montos van en la moneda del VALOR del trato
// (`OperationData.currency`, el lado que entrega el cliente), que es la unidad de
// `pending_amount`; `payout_*` es el equivalente en la moneda con la que se paga, derivado
// de la tasa cotizada — se muestra con "≈", no se suma ni se ordena por él.
export interface ClientPendingByPair {
  pair_symbol: string;
  /**
   * El par se cambia en efectivo: aquí no hay comprobante entrante ni lo habrá, y por eso
   * cuenta como deuda sin exigirlo. Lo que hay que enseñar es lo contrario de lo normal —
   * en un par de efectivo esto es lo que el cliente NOS debe.
   */
  settles_in_cash: boolean;
  currency: string;
  amount: number;
  operations: number;
  /** La operación más vieja sin cubrir, para medir cuánto lleva esperando. */
  oldest_at: string | null;
  payout_currency: string | null;
  payout_amount: number | null;
}

/**
 * Lo pendiente de un cliente según el servidor (`GET /clients/{uuid}/pending`): agregado por
 * par y la cola operación a operación, de la más vieja a la más nueva.
 */
export interface ClientPending {
  by_pair: ClientPendingByPair[];
  operations: (OperationData & { outstanding_amount: number; pending_since: string | null })[];
}

/**
 * Una entrega marcada desde el perfil: un lote de operaciones dadas por entregadas en
 * efectivo, de una vez y con rastro.
 *
 * No es contable — el dinero sigue viviendo en el `uncovered_amount` de cada operación,
 * igual que cuando se declara desde el panel de cobertura. Esto guarda quién marcó qué,
 * cuándo, y qué había antes, que es lo único que permite deshacerlo de verdad.
 *
 * Deshacer no borra el lote: lo marca (`undone_at`). Un error revertido sigue siendo
 * auditable, y por eso no hay límite de tiempo para deshacer.
 */
export interface PendingDeliveryItem {
  uuid: string;
  operation_uuid: string | null;
  pair_symbol: string | null;
  amount: number;
  currency: string | null;
  previous_uncovered: number | null;
  previous_uncovered_reason: string | null;
  operation_created_at?: string | null;
  operation_from_amount?: number | null;
  operation_to_amount?: number | null;
  /** Deshecha sola, sin el resto del lote. */
  undone_at?: string | null;
}

export interface PendingDelivery {
  uuid: string;
  client_uuid: string | null;
  note: string | null;
  /** Lo entregado en el lote entero, sumando sus operaciones. */
  amount: number;
  /** Cuántas operaciones lleva el lote: deshacerlo las devuelve TODAS a pendiente. */
  operations: number;
  created_by_username: string | null;
  created_at: string;
  undone_at: string | null;
  undone_by_username: string | null;
  items: PendingDeliveryItem[];
}

/** Una operación del lote a entregar. Sin `amount` se entrega todo lo que le falte. */
export interface PendingDeliveryInput {
  operation_uuid: string;
  amount?: number;
}

export interface ClientListResponse {
  items: ClientData[];
  total: number;
  skip: number;
  limit: number;
}

export interface ClientUpdate {
  display_name?: string | null;
  is_tracked?: boolean;
  is_blocked?: boolean;
  is_usdt_authorized?: boolean;
  is_rate_setter?: boolean;
  preferred_pair_uuid?: string | null;
  default_payment_info?: string | null;
  default_payment_currency?: string | null;
  // Grupo vinculado de una entidad; enviar null para desvincular.
  linked_group_jid?: string | null;
}

export interface ClientFilters {
  skip?: number;
  limit?: number;
  search?: string;
  is_blocked?: boolean;
  is_tracked?: boolean;
  /** Solo los que tienen algo sin entregar. Ver `docs/api/clients-pending.md`. */
  has_pending?: boolean;
  /** Símbolo del par ("USD/VES") al que acotar `has_pending` y `pending_by_pair`. */
  pair?: string;
}
