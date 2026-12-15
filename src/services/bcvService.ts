import { httpClient } from '@/utils/httpInterceptor';

export type BcvCurrency = 'USD' | 'EUR';

interface BCVResponse {
  currency: string;
  rate: number;
  source: string;
  fetched_at: string;
}

interface BCVRate {
  rate: number;
  lastUpdated: string;
}

/**
 * Tasas oficiales del BCV que sirve el backend.
 *
 * Antes se consultaba ve.dolarapi.com directo desde el navegador, pero esa API
 * solo entrega el valor de hoy: para cotizar un monto de ayer hace falta la
 * serie que el backend ya persiste en `bcv_rates` (y que refresca cada 5 min).
 */
const DOLAR_API_URLS: Record<BcvCurrency, string> = {
  USD: 'https://ve.dolarapi.com/v1/dolares/oficial',
  EUR: 'https://ve.dolarapi.com/v1/euros/oficial',
};

interface DolarApiResponse {
  promedio?: number;
  fechaActualizacion?: string;
}

class BCVService {
  private static instance: BCVService;
  private cache: Partial<Record<BcvCurrency, { value: BCVRate; expiresAt: number }>> = {};
  private readonly CACHE_DURATION = 5 * 60 * 1000; // 5 minutos

  static getInstance(): BCVService {
    if (!BCVService.instance) {
      BCVService.instance = new BCVService();
    }
    return BCVService.instance;
  }

  getBCVRate(): Promise<BCVRate | null> {
    return this.getRate('USD');
  }

  getEuroRate(): Promise<BCVRate | null> {
    return this.getRate('EUR');
  }

  private async fetchFallbackRate(currency: BcvCurrency): Promise<BCVRate | null> {
    try {
      const response = await fetch(DOLAR_API_URLS[currency]);
      if (!response.ok) return null;
      const data: DolarApiResponse = await response.json();
      if (typeof data.promedio !== 'number' || !Number.isFinite(data.promedio) || data.promedio <= 0) {
        return null;
      }
      return {
        rate: data.promedio,
        lastUpdated: data.fechaActualizacion || new Date().toISOString(),
      };
    } catch {
      return null;
    }
  }

  async getRate(currency: BcvCurrency): Promise<BCVRate | null> {
    const cached = this.cache[currency];
    if (cached && Date.now() < cached.expiresAt) {
      return cached.value;
    }

    const result = await httpClient.get<BCVResponse>(`/bcv?currency=${currency}`);
    if (result.success && result.data) {
      const value: BCVRate = {
        rate: result.data.rate,
        lastUpdated: result.data.fetched_at,
      };
      this.cache[currency] = { value, expiresAt: Date.now() + this.CACHE_DURATION };
      return value;
    }

    // Fallback directo a ve.dolarapi.com si /bcv no responde (ej. backend desactualizado o caído)
    const fallback = await this.fetchFallbackRate(currency);
    if (fallback) {
      this.cache[currency] = { value: fallback, expiresAt: Date.now() + this.CACHE_DURATION };
      return fallback;
    }

    return cached?.value ?? null;
  }

  /**
   * Tasa que REGÍA en `at` (ISO-8601), no la de hoy: cotizar hacia atrás con
   * el BCV actual cambia el trato del comprobante.
   */
  async getHistoricalBCVRate(at: string, currency: BcvCurrency = 'USD'): Promise<BCVRate | null> {
    const params = new URLSearchParams({ at, currency });
    const result = await httpClient.get<BCVResponse>(`/bcv/historical?${params}`);
    if (!result.success || !result.data) {
      return null;
    }
    return {
      rate: result.data.rate,
      lastUpdated: result.data.fetched_at,
    };
  }

  calculateBCVEquivalent(vesAmount: number, bcvRate: number): number {
    return vesAmount / bcvRate;
  }
}

export default BCVService;
