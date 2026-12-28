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

export function roundHalfAway(value: number, decimals = 0): number {
  if (!Number.isFinite(value) || value === 0) return 0;
  const factor = 10 ** decimals;
  const scaled = Math.abs(value) * factor;
  if (!Number.isFinite(scaled) || scaled >= 1e15) {
    return value === 0 ? 0 : value;
  }
  // Relative epsilon prevents IEEE-754 drift (e.g., FX round-trips) from rounding .5 down.
  const eps = Math.max(1e-12, scaled * 1e-12);
  const rounded = Math.floor(scaled + 0.5 + eps) / factor;
  if (rounded === 0) return 0;
  return value < 0 ? -rounded : rounded;
}

export function formatEditableMoney(
  amountEur: number,
  currency: CurrencyCode,
  usdPerEur: number,
): string {
  const value = eurToDisplay(amountEur, currency, usdPerEur);
  if (!Number.isFinite(value)) return '0';
  const roundedCents = roundHalfAway(value, 2);
  if (roundedCents === 0) return '0';
  if (Math.abs(roundedCents - Math.round(roundedCents)) < 1e-9) {
    return String(Math.round(roundedCents));
  }
  return roundedCents.toFixed(2);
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
      const scaled = roundHalfAway(abs / 1_000_000, 1);
      const sign = scaled === 0 ? '' : value < 0 ? '-' : options?.signed && value > 0 ? '+' : '';
      return `${sign}${symbol}${scaled.toFixed(1)}M`;
    }
    if (abs >= 1_000) {
      const k = abs / 1_000;
      const kDecimals = k >= 100 ? 0 : 1;
      const roundedK = roundHalfAway(k, kDecimals);
      const fixed = kDecimals === 0 ? roundedK.toFixed(0) : roundedK.toFixed(1).replace(/\.0$/, '');
      const sign = roundedK === 0 ? '' : value < 0 ? '-' : options?.signed && value > 0 ? '+' : '';
      return `${sign}${symbol}${fixed}k`;
    }
  }

  const roundedAbs = roundHalfAway(abs, decimals);
  const formatted = new Intl.NumberFormat('en-US', {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  }).format(roundedAbs);
  const isZero = roundedAbs === 0;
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
