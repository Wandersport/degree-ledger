import type { CurrencyCode } from './types.ts';

export const MIN_EXCHANGE_RATE = 0.1;
export const MAX_EXCHANGE_RATE = 10;
export const DEFAULT_EXCHANGE_RATE = 1.08;

export function clampExchangeRate(rate: number): number {
  if (!Number.isFinite(rate)) return DEFAULT_EXCHANGE_RATE;
  return Math.min(MAX_EXCHANGE_RATE, Math.max(MIN_EXCHANGE_RATE, rate));
}

export function eurToDisplay(
  amountEur: number,
  currency: CurrencyCode,
  usdPerEur: number,
): number {
  if (!Number.isFinite(amountEur)) return 0;
  const safeRate = clampExchangeRate(usdPerEur);
  return currency === 'USD' ? amountEur * safeRate : amountEur;
}

export function displayToEur(
  amountDisplay: number,
  currency: CurrencyCode,
  usdPerEur: number,
): number {
  if (!Number.isFinite(amountDisplay)) return 0;
  const safeRate = clampExchangeRate(usdPerEur);
  return currency === 'USD' ? amountDisplay / safeRate : amountDisplay;
}

export function currencySymbol(currency: CurrencyCode): string {
  return currency === 'USD' ? '$' : '\u20AC';
}

export function formatEditableMoney(
  amountEur: number,
  currency: CurrencyCode,
  usdPerEur: number,
): string {
  const value = eurToDisplay(amountEur, currency, usdPerEur);
  if (!Number.isFinite(value)) return '0';
  const roundedCents = Math.round((value + (value >= 0 ? 1e-12 : -1e-12)) * 100) / 100;
  const normalized = Object.is(roundedCents, -0) || Math.abs(roundedCents) < 1e-9 ? 0 : roundedCents;
  if (Math.abs(normalized - Math.round(normalized)) < 1e-9) {
    return String(Math.round(normalized));
  }
  return normalized.toFixed(2);
}

export function formatMoney(
  amountEur: number,
  currency: CurrencyCode,
  usdPerEur: number,
  options?: { signed?: boolean; compact?: boolean; decimals?: number },
): string {
  const value = eurToDisplay(amountEur, currency, usdPerEur);
  const abs = Math.abs(value);
  const decimals = options?.decimals ?? 0;
  const symbol = currencySymbol(currency);

  if (options?.compact) {
    if (abs >= 1_000_000) {
      const sign = value < 0 ? '-' : options?.signed && value > 0 ? '+' : '';
      return `${sign}${symbol}${(abs / 1_000_000).toFixed(1)}M`;
    }
    if (abs >= 1_000) {
      const k = abs / 1_000;
      const fixed = k >= 100 ? k.toFixed(0) : k.toFixed(1).replace(/\.0$/, '');
      const sign = value < 0 ? '-' : options?.signed && value > 0 ? '+' : '';
      return `${sign}${symbol}${fixed}k`;
    }
  }

  const formatted = new Intl.NumberFormat('en-US', {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  }).format(abs);
  const isZero = Number(formatted.replace(/,/g, '')) === 0;
  const sign = isZero ? '' : value < 0 ? '-' : options?.signed && value > 0 ? '+' : '';
  return `${sign}${symbol}${formatted}`;
}

export function formatPercent(value: number, decimals = 1): string {
  if (!Number.isFinite(value)) return '0%';
  return `${value.toFixed(decimals)}%`;
}

export function formatExchangeRate(rate: number): string {
  const safe = clampExchangeRate(rate);
  const rounded2 = Number(safe.toFixed(2));
  if (Math.abs(safe - rounded2) < 1e-9) {
    return safe.toFixed(2);
  }
  return String(Number(safe.toFixed(4)));
}

export function formatYears(value: number | null): string {
  if (value === null || !Number.isFinite(value)) return '30+ yrs';
  if (value <= 0.05) return 'At grad';
  return `${value.toFixed(1)} yrs`;
}
